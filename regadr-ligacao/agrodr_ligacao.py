#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""AgroDR — ligação segura do RegaDR (agente que corre no Raspberry Pi do RegaDR).

O que faz
  * Lê a base de dados do painel RegaDR (rega_dados.jsp, só no próprio Raspberry) e envia
    ao AgroDR um resumo: modo, setores a regar, programas, alarmes pendentes, e cada rega
    feita (setor, programa, início, fim, minutos) para o caderno de campo.
  * Sem internet, guarda tudo numa fila e envia quando a ligação voltar.
  * Comandos remotos (desligados por omissão): parar a rega, repor automático, iniciar um
    programa que já existe no painel. Só são aceites se vierem assinados por uma chave
    autorizada NESTE Raspberry (ECDSA P-256), dentro do prazo (2 minutos) e uma só vez.
    Quem os executa é o próprio painel (agrodr_ligacao.js), com todas as regras de segurança
    do RegaDR (pressostatos, relés de nível, autómatos sem comunicação…).

Segurança
  * Nunca abre portas para fora: só faz pedidos HTTPS de saída, com o certificado verificado.
  * O servidor local (para o painel) escuta só em 127.0.0.1 e só aceita o painel.
  * Nunca envia senhas nem configuração: só os campos da lista abaixo.
  * Só usa a biblioteca padrão do Python (sem pacotes de terceiros).

Uso
  agrodr_ligacao.py              corre o agente (serviço systemd agrodr-ligacao)
  agrodr_ligacao.py --verificar  mostra a configuração e testa a leitura do RegaDR e a ligação ao AgroDR
"""
import base64
import datetime
import hashlib
import json
import logging
import os
import sys
import threading
import time
import urllib.error
import urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

VERSAO = 'agrodr-ligacao 1.1.0'
CFG_PATH = os.environ.get('AGRODR_CONFIG', '/etc/agrodr-ligacao/config.json')
DIR_ESTADO = os.environ.get('AGRODR_ESTADO', '/var/lib/agrodr-ligacao')
ACOES = ('parar', 'automatico', 'programa')
PRAZO_MS = 120000          # um comando só vale 2 minutos depois de assinado
ESPERA_PAINEL_S = 120      # o painel tem 2 minutos para executar
log = logging.getLogger('agrodr')

# ---------------------------------------------------------------------------
# ECDSA P-256 (só verificação — não há segredos aqui, por isso não há riscos de tempo)
# ---------------------------------------------------------------------------
P = 0xffffffff00000001000000000000000000000000ffffffffffffffffffffffff
A = P - 3
B = 0x5ac635d8aa3a93e7b3ebbd55769886bc651d06b0cc53b0f63bce3c3e27d2604b
N = 0xffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551
G = (0x6b17d1f2e12c4247f8bce6e563a440f277037d812deb33a0f4a13945d898c296,
     0x4fe342e2fe1a7f9b8ee7eb4a7c0f9e162bce33576b315ececbb6406837bf51f5)


def _no_curva(pt):
    x, y = pt
    return 0 <= x < P and 0 <= y < P and (y * y - (x * x * x + A * x + B)) % P == 0


def _dobro(p1):
    x1, y1, z1 = p1
    if y1 == 0 or z1 == 0:
        return (0, 1, 0)
    s = (4 * x1 * y1 * y1) % P
    z2 = (z1 * z1) % P
    m = (3 * (x1 - z2) * (x1 + z2)) % P          # a = -3
    x3 = (m * m - 2 * s) % P
    y3 = (m * (s - x3) - 8 * pow(y1, 4, P)) % P
    z3 = (2 * y1 * z1) % P
    return (x3, y3, z3)


def _soma(p1, p2):
    if p1[2] == 0:
        return p2
    if p2[2] == 0:
        return p1
    x1, y1, z1 = p1
    x2, y2, z2 = p2
    z1z1, z2z2 = z1 * z1 % P, z2 * z2 % P
    u1, u2 = x1 * z2z2 % P, x2 * z1z1 % P
    s1, s2 = y1 * z2 * z2z2 % P, y2 * z1 * z1z1 % P
    if u1 == u2:
        return _dobro(p1) if s1 == s2 else (0, 1, 0)
    h, r = (u2 - u1) % P, (s2 - s1) % P
    h2 = h * h % P
    h3 = h * h2 % P
    x3 = (r * r - h3 - 2 * u1 * h2) % P
    y3 = (r * (u1 * h2 - x3) - s1 * h3) % P
    z3 = h * z1 * z2 % P
    return (x3, y3, z3)


def _mult(k, pt):
    r, q = (0, 1, 0), (pt[0], pt[1], 1)
    while k:
        if k & 1:
            r = _soma(r, q)
        q = _dobro(q)
        k >>= 1
    return r


def _afim(pt):
    if pt[2] == 0:
        return None
    zi = pow(pt[2], P - 2, P)
    return (pt[0] * zi * zi % P, pt[1] * zi * zi * zi % P)


def b64u(txt):
    txt = str(txt).strip()
    return base64.urlsafe_b64decode(txt + '=' * (-len(txt) % 4))


def verificar_assinatura(chave, mensagem, assinatura_b64u):
    """chave: {'x','y'} em base64url (JWK). assinatura: r||s (64 bytes) em base64url, como a WebCrypto."""
    try:
        q = (int.from_bytes(b64u(chave['x']), 'big'), int.from_bytes(b64u(chave['y']), 'big'))
        sig = b64u(assinatura_b64u)
    except Exception:
        return False
    if len(sig) != 64 or not _no_curva(q):
        return False
    r, s = int.from_bytes(sig[:32], 'big'), int.from_bytes(sig[32:], 'big')
    if not (1 <= r < N and 1 <= s < N):
        return False
    e = int.from_bytes(hashlib.sha256(mensagem.encode('utf-8')).digest(), 'big')
    w = pow(s, N - 2, N)
    x = _afim(_soma(_mult(e * w % N, G), _mult(r * w % N, q)))
    return x is not None and x[0] % N == r


def impressao(chave):
    """Identificador curto de uma chave pública (o mesmo que o AgroDR mostra)."""
    return 'k' + hashlib.sha256(b64u(chave['x']) + b64u(chave['y'])).hexdigest()[:16]


def canonico(pedido):
    return json.dumps(pedido, sort_keys=True, separators=(',', ':'), ensure_ascii=False)


# ---------------------------------------------------------------------------
# configuração e estado
# ---------------------------------------------------------------------------
def ler_json(caminho, omissao):
    try:
        with open(caminho, encoding='utf-8') as f:
            return json.load(f)
    except (OSError, ValueError):
        return omissao


def gravar_json(caminho, dados):
    tmp = caminho + '.tmp'
    with open(tmp, 'w', encoding='utf-8') as f:
        json.dump(dados, f, ensure_ascii=False)
        f.flush()
        os.fsync(f.fileno())
    os.replace(tmp, caminho)


def ler_config():
    c = ler_json(CFG_PATH, None)
    if not isinstance(c, dict):
        raise SystemExit('Sem configuração em ' + CFG_PATH + ' (corra o instalar_agrodr.sh com o código do AgroDR).')
    for k in ('url', 'apikey', 'token', 'dispositivo'):
        if not c.get(k):
            raise SystemExit('Falta "' + k + '" em ' + CFG_PATH)
    if not str(c['url']).startswith('https://'):
        raise SystemExit('O endereço do AgroDR tem de ser https://')
    c.setdefault('regadr', 'http://127.0.0.1:8080/ScadaBR/rega_dados.jsp')
    c.setdefault('comandos', False)
    c.setdefault('chaves', [])
    c.setdefault('porta_local', 8765)
    c.setdefault('origens_painel', ['http://localhost:8080', 'http://127.0.0.1:8080'])
    c.setdefault('intervalo', 30)
    return c


def agora_iso(ms=None):
    t = datetime.datetime.fromtimestamp((ms / 1000.0) if ms else time.time()).astimezone()
    return t.isoformat(timespec='seconds')


def chave_curta(*partes):
    return hashlib.sha1('|'.join(str(p) for p in partes).encode('utf-8')).hexdigest()[:24]


# ---------------------------------------------------------------------------
# leitura do RegaDR (só campos de uma lista fechada: nunca senhas nem configuração)
# ---------------------------------------------------------------------------
def ler_regadr(url):
    req = urllib.request.Request(url, headers={'Cache-Control': 'no-store'})
    with urllib.request.urlopen(req, timeout=8) as r:
        j = json.loads(r.read().decode('utf-8'))
    return j.get('dados') if isinstance(j, dict) and isinstance(j.get('dados'), dict) else None


def _txt(v, n=120):
    return str(v if v is not None else '')[:n]


def _num(v):
    return v if isinstance(v, (int, float)) and not isinstance(v, bool) else None


# nomes da API de integração (INTEGRACAO.md): modo automatico | manual | paragem; gravidade info | baixa | media | alta
def _modo(m):
    m = str(m or 'automatico')
    return 'paragem' if m == 'desligado' else m


def _sev(s):
    return {'info': 'info', 'aviso': 'media', 'critico': 'alta', 'baixa': 'baixa', 'media': 'media', 'alta': 'alta'}.get(str(s or '').lower(), 'media')


def resumir(d, agora_ms):
    sis = (d.get('sistemas') or [{}])
    modo = _modo((sis[0] or {}).get('modo'))
    progs = []
    for p in (d.get('programs') or [])[:200]:
        if not isinstance(p, dict):
            continue
        q = {'nome': _txt(p.get('nome'), 80), 'tipo': _txt(p.get('tipo') or 'rega', 20), 'hora': _txt(p.get('hora'), 5),
             'dias': [1 if x else 0 for x in (p.get('dias') or [])][:7], 'setores': [_txt(s, 80) for s in (p.get('seq') or [])][:60],
             'dur': _txt(p.get('dur'), 40), 'execucao': _txt(p.get('execucao'), 20), 'ativo': bool(p.get('ativo', True))}
        # painel RegaDR 2026-12-14.1 ou mais recente: suspenso até… e rega pulsada
        if _num(p.get('suspensoAte')) and p['suspensoAte'] > agora_ms:
            q['suspenso_ate'] = agora_iso(p['suspensoAte'])
        if _num(p.get('repeticoes')) and p['repeticoes'] > 1:
            q['repeticoes'] = int(p['repeticoes'])
        progs.append(q)
    em_rega = []
    for r in (d.get('execucoes') or [])[:20]:
        if not isinstance(r, dict):
            continue
        for s in (r.get('abertos') or [])[:60]:
            em_rega.append({'setor': _txt(s, 80), 'programa': _txt(r.get('programaNome') or r.get('nome'), 80), 'tipo': _txt(r.get('tipo'), 20),
                            'desde': agora_iso(r.get('inicioPasso')) if r.get('inicioPasso') else None,
                            'fim_previsto': agora_iso(r.get('inicioPasso') + r.get('duracaoMs')) if r.get('inicioPasso') and r.get('duracaoMs') else None})
    alarmes = []
    for a in (d.get('alarms') or [])[:500]:
        if isinstance(a, dict) and a.get('estado') != 'Resolvido':
            alarmes.append({'data': _txt(a.get('data'), 20), 'desc': _txt(a.get('desc'), 300), 'sev': _sev(a.get('sev')), 'origem': _txt(a.get('origem'), 40)})
            if len(alarmes) >= 30:
                break
    pausa = (d.get('funcionamento') or {}).get('pausaRega') if isinstance(d.get('funcionamento'), dict) else None
    r = {'modo': modo, 'em_rega': em_rega, 'programas': progs, 'setores': [_txt(s.get('n'), 80) for s in (d.get('sectors') or []) if isinstance(s, dict)][:200],
         'alarmes': alarmes, 'lido_em': agora_iso(agora_ms), 'agente': VERSAO}
    if isinstance(pausa, dict):   # rega em pausa no painel ("Pausar a rega")
        r['pausa'] = {'desde': agora_iso(pausa['desde']) if _num(pausa.get('desde')) else None}
    return r


class Observador:
    """Deteta o fim de cada rega por setor (para o caderno de campo), os alarmes novos e as mudanças de modo."""

    def __init__(self, caminho):
        self.caminho = caminho
        e = ler_json(caminho, {})
        self.abertos = e.get('abertos', {})
        self.alarmes = set(e.get('alarmes', []))
        self.modo = _modo(e.get('modo')) if e.get('modo') else None   # agentes antigos gravavam 'desligado'
        self.regas_vistas = e.get('regas_vistas')   # None: ainda não leu nenhum painel com regasSetores

    def gravar(self):
        gravar_json(self.caminho, {'abertos': self.abertos, 'alarmes': sorted(self.alarmes)[-1000:], 'modo': self.modo,
                                   'regas_vistas': self.regas_vistas[-1000:] if self.regas_vistas is not None else None})

    def regas_do_painel(self, regas):
        """Painel RegaDR 2026-12-18.1 ou mais recente: o próprio painel regista cada rega por setor (tempo em
        que o setor esteve mesmo aberto, já sem as pausas, e o volume). As que já existiam quando o agente as
        viu pela primeira vez não se enviam (já tinham ido pelo método antigo)."""
        ev = []
        primeira = self.regas_vistas is None
        vistas = set(self.regas_vistas or [])
        novas = []
        for r in regas[-300:]:
            if not isinstance(r, dict) or not isinstance(r.get('id'), str) or not _num(r.get('inicio')):
                continue
            rid = r['id'][:60]
            if rid in vistas:
                continue
            vistas.add(rid)
            novas.append(rid)
            minutos = round(max(0, _num(r.get('seg')) or 0) / 60.0, 1)
            if primeira or minutos < 0.2:
                continue
            fim = _num(r.get('fim')) or r['inicio']
            dados = {'setor': _txt(r.get('setor'), 80), 'programa': _txt(r.get('programa'), 80), 'origem': _txt(r.get('origem'), 20),
                     'inicio': agora_iso(r['inicio']), 'fim': agora_iso(fim), 'minutos': minutos}
            if _num(r.get('m3')) and r['m3'] > 0:
                dados['m3'] = round(r['m3'], 3)
            ev.append({'tipo': 'rega', 'chave': chave_curta('regadr', rid), 'quando': agora_iso(r['inicio']), 'dados': dados})
        self.regas_vistas = ((self.regas_vistas or []) + novas)[-1000:]
        self.abertos = {}   # o método antigo (pelos setores abertos das execuções) deixa de ser preciso
        return ev

    def eventos(self, d, agora_ms):
        ev = []
        if isinstance(d.get('regasSetores'), list):
            ev += self.regas_do_painel(d['regasSetores'])
        agora_dict = {}
        for r in ([] if isinstance(d.get('regasSetores'), list) else (d.get('execucoes') or [])):
            if not isinstance(r, dict):
                continue
            for s in (r.get('abertos') or []):
                agora_dict[str(s)] = {'desde': r.get('inicioPasso') or agora_ms, 'dur': r.get('duracaoMs'), 'programa': _txt(r.get('programaNome') or r.get('nome'), 80), 'tipo': _txt(r.get('tipo') or 'programa', 20)}
        for s, a in list(self.abertos.items()):
            n = agora_dict.get(s)
            if n and n['desde'] == a['desde']:
                continue
            fim = agora_ms
            if a.get('dur'):
                fim = min(fim, a['desde'] + a['dur'])
            minutos = round(max(0, fim - a['desde']) / 60000.0, 1)
            if minutos >= 0.2:
                ev.append({'tipo': 'rega', 'chave': chave_curta('rega', s, a['desde']), 'quando': agora_iso(a['desde']),
                           'dados': {'setor': s, 'programa': a.get('programa'), 'origem': a.get('tipo'), 'inicio': agora_iso(a['desde']), 'fim': agora_iso(fim), 'minutos': minutos}})
            del self.abertos[s]
        for s, n in agora_dict.items():
            if s not in self.abertos:
                self.abertos[s] = n
        for a in (d.get('alarms') or [])[:100]:
            if not isinstance(a, dict) or a.get('estado') == 'Resolvido' or a.get('sev') == 'info':
                continue
            k = chave_curta('alarme', a.get('data'), a.get('desc'))
            if k not in self.alarmes:
                self.alarmes.add(k)
                ev.append({'tipo': 'alarme', 'chave': k, 'quando': agora_iso(agora_ms), 'dados': {'data': _txt(a.get('data'), 20), 'desc': _txt(a.get('desc'), 300), 'sev': _sev(a.get('sev')), 'origem': _txt(a.get('origem'), 40)}})
        modo = _modo(((d.get('sistemas') or [{}])[0] or {}).get('modo'))
        if self.modo is not None and modo != self.modo:
            ev.append({'tipo': 'modo', 'chave': chave_curta('modo', modo, agora_ms), 'quando': agora_iso(agora_ms), 'dados': {'de': self.modo, 'para': modo}})
        self.modo = modo
        return ev


# ---------------------------------------------------------------------------
# comandos: validação e entrega ao painel
# ---------------------------------------------------------------------------
class Comandos:
    def __init__(self, cfg, caminho_nonces):
        self.cfg = cfg
        self.caminho = caminho_nonces
        self.nonces = ler_json(caminho_nonces, {})
        self.locais = {}          # id -> pedido à espera do painel
        self.resultados = []      # a enviar ao AgroDR
        self.trinco = threading.Lock()

    def validar(self, c, agora_srv):
        cfg = self.cfg
        if not cfg.get('comandos'):
            return 'Os comandos remotos estão desligados neste Raspberry.'
        ped = c.get('pedido')
        if not isinstance(ped, dict) or set(ped) - {'v', 'd', 'acao', 'programa', 'n', 't'}:
            return 'Pedido com campos inválidos.'
        if ped.get('v') != 1 or ped.get('d') != cfg['dispositivo'] or ped.get('acao') not in ACOES:
            return 'Pedido inválido para este sistema de rega.'
        if ped['acao'] == 'programa' and not (isinstance(ped.get('programa'), str) and 1 <= len(ped['programa']) <= 80):
            return 'Programa inválido.'
        n = ped.get('n')
        if not (isinstance(n, str) and 16 <= len(n) <= 64):
            return 'Pedido sem identificador.'
        if not isinstance(ped.get('t'), int) or abs(int(agora_srv) - ped['t']) > PRAZO_MS:
            return 'Comando fora de prazo (mais de 2 minutos).'
        if n in self.nonces:
            return 'Comando repetido (já tinha sido recebido).'
        chave = next((k for k in cfg.get('chaves', []) if k.get('id') == c.get('chave')), None)
        if not chave or impressao(chave) != chave.get('id'):
            return 'Assinado por uma chave que não está autorizada neste Raspberry.'
        if not verificar_assinatura(chave, canonico(ped), c.get('assinatura', '')):
            return 'Assinatura inválida.'
        self.nonces[n] = int(time.time())
        limite = time.time() - 3 * 86400
        self.nonces = {k: v for k, v in self.nonces.items() if v > limite}
        gravar_json(self.caminho, self.nonces)
        return None

    def receber(self, lista, agora_srv):
        for c in lista or []:
            cid = str(c.get('id', ''))[:40]
            motivo = self.validar(c, agora_srv)
            with self.trinco:
                if motivo:
                    log.warning('comando %s recusado: %s', cid, motivo)
                    self.resultados.append({'id': cid, 'estado': 'recusado', 'resultado': motivo})
                else:
                    ped = c['pedido']
                    log.info('comando %s aceite: %s %s', cid, ped['acao'], ped.get('programa', ''))
                    self.locais[cid] = {'id': cid, 'acao': ped['acao'], 'programa': ped.get('programa', ''), 'recebido': time.time()}

    def pendentes_painel(self):
        with self.trinco:
            agora = time.time()
            for cid, p in list(self.locais.items()):
                if agora - p['recebido'] > ESPERA_PAINEL_S:
                    del self.locais[cid]
                    self.resultados.append({'id': cid, 'estado': 'recusado', 'resultado': 'O painel do RegaDR não respondeu (está aberto no ecrã?).'})
            return [{k: v for k, v in p.items() if k != 'recebido'} for p in self.locais.values()]

    def resultado_painel(self, cid, estado, texto):
        with self.trinco:
            if cid not in self.locais or estado not in ('executado', 'recusado'):
                return False
            del self.locais[cid]
            self.resultados.append({'id': cid, 'estado': estado, 'resultado': str(texto or '')[:300]})
            return True

    def tirar_resultados(self):
        with self.trinco:
            r, self.resultados = self.resultados[:50], self.resultados[50:]
            return r

    def devolver(self, r):
        with self.trinco:
            self.resultados = r + self.resultados


def servidor_local(cfg, cmds):
    origens = set(cfg['origens_painel'])
    hosts = {'127.0.0.1:%d' % cfg['porta_local'], 'localhost:%d' % cfg['porta_local']}

    class H(BaseHTTPRequestHandler):
        server_version = 'agrodr'
        sys_version = ''

        def log_message(self, *a):
            pass

        def _ok_origem(self):
            o = self.headers.get('Origin')
            return (self.headers.get('Host') in hosts) and o in origens, o

        def _responder(self, codigo, corpo, origem=None):
            b = json.dumps(corpo, ensure_ascii=False).encode('utf-8')
            self.send_response(codigo)
            self.send_header('Content-Type', 'application/json; charset=utf-8')
            self.send_header('Cache-Control', 'no-store')
            if origem:
                self.send_header('Access-Control-Allow-Origin', origem)
                self.send_header('Vary', 'Origin')
            self.send_header('Content-Length', str(len(b)))
            self.end_headers()
            self.wfile.write(b)

        def do_OPTIONS(self):
            ok, o = self._ok_origem()
            if not ok:
                return self._responder(403, {'ok': False})
            self.send_response(204)
            self.send_header('Access-Control-Allow-Origin', o)
            self.send_header('Access-Control-Allow-Methods', 'GET, POST')
            self.send_header('Access-Control-Allow-Headers', 'Content-Type')
            self.send_header('Access-Control-Max-Age', '600')
            self.end_headers()

        def do_GET(self):
            ok, o = self._ok_origem()
            if not ok or self.path != '/pedidos':
                return self._responder(403, {'ok': False})
            self._responder(200, {'ok': True, 'comandos': bool(cfg.get('comandos')), 'pedidos': cmds.pendentes_painel()}, o)

        def do_POST(self):
            ok, o = self._ok_origem()
            if not ok or self.path != '/resultado':
                return self._responder(403, {'ok': False})
            try:
                n = int(self.headers.get('Content-Length', '0'))
                if n > 2000:
                    raise ValueError
                j = json.loads(self.rfile.read(n).decode('utf-8'))
                feito = cmds.resultado_painel(str(j.get('id', '')), j.get('estado'), j.get('resultado'))
            except (ValueError, AttributeError):
                return self._responder(400, {'ok': False}, o)
            self._responder(200, {'ok': feito}, o)

    srv = ThreadingHTTPServer(('127.0.0.1', int(cfg['porta_local'])), H)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv


# ---------------------------------------------------------------------------
# AgroDR (Supabase): só pedidos HTTPS de saída
# ---------------------------------------------------------------------------
def rpc(cfg, nome, corpo):
    req = urllib.request.Request(cfg['url'].rstrip('/') + '/rest/v1/rpc/' + nome, data=json.dumps(corpo, ensure_ascii=False).encode('utf-8'), method='POST',
                                 headers={'apikey': cfg['apikey'], 'Content-Type': 'application/json', 'Accept': 'application/json', 'User-Agent': VERSAO})
    try:
        with urllib.request.urlopen(req, timeout=20) as r:
            return json.loads(r.read().decode('utf-8'))
    except urllib.error.HTTPError as e:
        try:
            msg = json.loads(e.read().decode('utf-8')).get('message', '')
        except Exception:
            msg = ''
        raise RuntimeError('AgroDR respondeu %s %s' % (e.code, msg)) from None


def chaves_publicas(cfg):
    return [{'id': k.get('id'), 'nome': str(k.get('nome', ''))[:40]} for k in cfg.get('chaves', [])][:10]


def correr(cfg):
    os.makedirs(DIR_ESTADO, exist_ok=True)
    fila_path = os.path.join(DIR_ESTADO, 'fila.json')
    fila = ler_json(fila_path, [])
    obs = Observador(os.path.join(DIR_ESTADO, 'observador.json'))
    cmds = Comandos(cfg, os.path.join(DIR_ESTADO, 'nonces.json'))
    if cfg.get('comandos'):
        servidor_local(cfg, cmds)
        log.info('comandos remotos LIGADOS (%d chave(s) autorizada(s)); painel em 127.0.0.1:%s', len(cfg.get('chaves', [])), cfg['porta_local'])
    else:
        log.info('comandos remotos desligados: o AgroDR só consulta')
    ultimo_envio, espera, resumo, falhas_regadr, ja = 0, 0, None, 0, False
    while True:
        agora_ms = int(time.time() * 1000)
        try:
            d = ler_regadr(cfg['regadr'])
            if d is not None:
                falhas_regadr = 0
                resumo = resumir(d, agora_ms)
                novos = obs.eventos(d, agora_ms)
                if novos:
                    ja = True   # envia já (não espera pelo intervalo)
                    fila.extend(novos)
                    fila = fila[-3000:]
                    gravar_json(fila_path, fila)
                obs.gravar()
        except Exception as e:
            falhas_regadr += 1
            if falhas_regadr in (1, 10) or falhas_regadr % 120 == 0:
                log.warning('não consegui ler o RegaDR (%s)', e)
            if resumo is not None and falhas_regadr >= 3:
                resumo = dict(resumo, regadr_sem_resposta=True)
        ativo = bool(resumo and resumo.get('em_rega')) or bool(cmds.locais) or bool(cmds.resultados)
        intervalo = 5 if ativo else max(10, int(cfg.get('intervalo', 30)))
        if time.time() - ultimo_envio >= max(intervalo, espera) or (ja and not espera):
            ja = False
            enviar = fila[:300]
            res = cmds.tirar_resultados()
            try:
                j = rpc(cfg, 'rega_sincronizar', {'p_token': cfg['token'], 'p_estado': resumo, 'p_eventos': enviar, 'p_resultados': res,
                                                  'p_versao': VERSAO, 'p_comandos': bool(cfg.get('comandos')), 'p_chaves': chaves_publicas(cfg)})
                if enviar:
                    fila = fila[len(enviar):]
                    gravar_json(fila_path, fila)
                if espera:
                    log.info('ligação ao AgroDR reposta')
                espera = 0
                cmds.receber(j.get('comandos'), j.get('agora') or agora_ms)
            except Exception as e:
                cmds.devolver(res)
                espera = min(300, (espera or 15) * 2)
                log.warning('sem ligação ao AgroDR (%s); nova tentativa dentro de %d s; %d evento(s) em fila', e, espera, len(fila))
            ultimo_envio = time.time()
        time.sleep(5)


def verificar(cfg):
    print(VERSAO)
    print('configuração:', CFG_PATH)
    print('AgroDR:', cfg['url'], '· sistema de rega', cfg['dispositivo'])
    print('comandos remotos:', 'LIGADOS' if cfg.get('comandos') else 'desligados (o AgroDR só consulta)')
    for k in cfg.get('chaves', []):
        print('  chave autorizada:', k.get('id'), k.get('nome', ''), '(ok)' if impressao(k) == k.get('id') else '(INVÁLIDA)')
    try:
        d = ler_regadr(cfg['regadr'])
        r = resumir(d or {}, int(time.time() * 1000))
        print('[ok] RegaDR: modo %s, %d setores, %d programas, %d a regar, %d alarmes pendentes' % (r['modo'], len(r['setores']), len(r['programas']), len(r['em_rega']), len(r['alarmes'])))
    except Exception as e:
        print('[erro] não consegui ler o RegaDR em', cfg['regadr'], '-', e)
    try:
        j = rpc(cfg, 'rega_sincronizar', {'p_token': cfg['token'], 'p_versao': VERSAO, 'p_comandos': bool(cfg.get('comandos')), 'p_chaves': chaves_publicas(cfg)})
        print('[ok] ligação ao AgroDR (hora do servidor %s)' % agora_iso(j.get('agora')))
    except Exception as e:
        print('[erro] ligação ao AgroDR:', e)


if __name__ == '__main__':
    logging.basicConfig(level=logging.INFO, format='%(levelname)s %(message)s')
    cfg = ler_config()
    if '--verificar' in sys.argv:
        verificar(cfg)
    else:
        correr(cfg)
