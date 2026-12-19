#!/usr/bin/env bash
# AgroDR — instalar a ligação segura do RegaDR neste Raspberry Pi.
#
#   sudo bash instalar_agrodr.sh 'AGRODR1.…'        instalar com o código dado pelo AgroDR (menu Rega)
#   sudo bash instalar_agrodr.sh --autorizar 'AGRODRK1.…'   autorizar mais um dispositivo a enviar comandos
#   sudo bash instalar_agrodr.sh --comandos nao      desligar os comandos remotos (o AgroDR só consulta)
#   sudo bash instalar_agrodr.sh --atualizar         pôr a versão nova do agente (os ficheiros desta pasta), sem mudar a configuração
#   sudo bash instalar_agrodr.sh --verificar         ver o estado da ligação
#   sudo bash instalar_agrodr.sh --remover           retirar a ligação deste Raspberry
#
# Os três ficheiros vão juntos na mesma pasta: instalar_agrodr.sh, agrodr_ligacao.py, agrodr_ligacao.js.
# Não abre nenhuma porta: o agente só faz pedidos HTTPS de saída para o AgroDR.
set -euo pipefail
umask 077
AQUI="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
DIR_APP=/opt/agrodr-ligacao
DIR_CFG=/etc/agrodr-ligacao
CFG=$DIR_CFG/config.json
PAINEL_DIR=${PAINEL_DIR:-/opt/ScadaBR/tomcat/webapps/ScadaBR}
SERVICO=/etc/systemd/system/agrodr-ligacao.service

ok()   { echo "  [ok] $*"; }
aviso(){ echo "  [aviso] $*"; }
erro() { echo "  [erro] $*" >&2; exit 1; }
[ "$(id -u)" = 0 ] || erro "Corra com sudo: sudo bash $0 …"
command -v python3 >/dev/null || erro "Falta o python3."

# lê um código AGRODR1./AGRODRK1. (base64url de JSON) e devolve o JSON validado
ler_codigo() {
  python3 -I - "$1" <<'PY'
import base64, json, re, sys
c = sys.argv[1].strip()
m = re.fullmatch(r'(AGRODR1|AGRODRK1)\.([A-Za-z0-9_-]+)', c)
if not m: sys.exit('Código inválido: deve começar por AGRODR1. ou AGRODRK1.')
j = json.loads(base64.urlsafe_b64decode(m.group(2) + '=' * (-len(m.group(2)) % 4)).decode('utf-8'))
if m.group(1) == 'AGRODR1':
    for k in ('u', 'a', 'd', 't'):
        if not isinstance(j.get(k), str) or not j[k]: sys.exit('Código incompleto (falta ' + k + ').')
    if not re.fullmatch(r'https://[a-z0-9-]+\.supabase\.co', j['u']): sys.exit('Endereço do AgroDR inesperado: ' + j['u'])
    if not re.fullmatch(r'rdr_[A-Za-z0-9_-]{40,60}', j['t']): sys.exit('Token inválido.')
    if not re.fullmatch(r'[0-9a-f-]{36}', j['d']): sys.exit('Identificador do sistema de rega inválido.')
k = j.get('k')
if k is not None:
    if not (isinstance(k, dict) and re.fullmatch(r'[A-Za-z0-9_-]{43}', str(k.get('x', ''))) and re.fullmatch(r'[A-Za-z0-9_-]{43}', str(k.get('y', '')))): sys.exit('Chave inválida no código.')
print(json.dumps(j))
PY
}

impressao() { python3 -I -B -c "import sys; sys.path.insert(0, '$DIR_APP'); import agrodr_ligacao as A, json; print(A.impressao(json.loads(sys.argv[1])))" "$1"; }

ligar_painel() {
  if [ ! -f "$PAINEL_DIR/rega_scada.html" ]; then aviso "Não encontrei o painel em $PAINEL_DIR (defina PAINEL_DIR=…)."; return; fi
  install -m 0644 -o root -g root "$AQUI/agrodr_ligacao.js" "$PAINEL_DIR/agrodr_ligacao.js"
  if grep -q 'src="agrodr_ligacao.js"' "$PAINEL_DIR/rega_scada.html"; then ok "painel já tem o agrodr_ligacao.js";
  else
    cp -p "$PAINEL_DIR/rega_scada.html" "$PAINEL_DIR/rega_scada.html.antes-agrodr"
    python3 -I - "$PAINEL_DIR/rega_scada.html" <<'PY'
import sys
p = sys.argv[1]; s = open(p, encoding='utf-8').read(); i = s.rfind('</body>')
if i < 0: sys.exit('rega_scada.html sem </body>')
open(p, 'w', encoding='utf-8').write(s[:i] + '<script src="agrodr_ligacao.js"></script>\n' + s[i:])
PY
    ok "painel ligado (cópia do original em rega_scada.html.antes-agrodr). Ao atualizar o RegaDR, corra outra vez: sudo bash $0 --comandos sim"
  fi
}

desligar_painel() {
  [ -f "$PAINEL_DIR/rega_scada.html" ] && python3 -I - "$PAINEL_DIR/rega_scada.html" <<'PY' || true
import sys
p = sys.argv[1]; s = open(p, encoding='utf-8').read(); t = '<script src="agrodr_ligacao.js"></script>\n'
if t in s: open(p, 'w', encoding='utf-8').write(s.replace(t, ''))
PY
  rm -f "$PAINEL_DIR/agrodr_ligacao.js"
}

mudar_cfg() {   # mudar_cfg <expressão python sobre c>
  python3 -I - "$CFG" "$1" "${2:-}" <<'PY'
import json, os, sys
p, expr, arg = sys.argv[1], sys.argv[2], sys.argv[3]
c = json.load(open(p, encoding='utf-8'))
exec(expr, {'c': c, 'arg': arg, 'json': json})
t = p + '.tmp'
with open(t, 'w', encoding='utf-8') as f: json.dump(c, f, ensure_ascii=False, indent=1)
os.chmod(t, 0o640); os.replace(t, p)
PY
  chown root:agrodr "$CFG"; chmod 0640 "$CFG"
}

perguntar_comandos() {
  echo
  echo "  Comandos remotos: o AgroDR poderá CRIAR, ALTERAR e APAGAR programas de rega no painel"
  echo "  (painel RegaDR 2026-12-18.3 ou mais recente) — e nada mais: não pára a rega, não muda o modo"
  echo "  nem inicia programas. Cada pedido vai assinado pela chave do dispositivo que o envia; o painel"
  echo "  aplica as regras do formulário de programas."
  read -r -p "  Permitir comandos remotos a partir do AgroDR? [s/N] " r
  [[ "$r" =~ ^[sS] ]]
}

# (2.0.1) põe em /opt/agrodr-ligacao o agrodr_ligacao.py que está junto deste instalador; a configuração não muda
atualizar_agente() {
  [ -f "$AQUI/agrodr_ligacao.py" ] || { aviso "não há agrodr_ligacao.py junto do instalador: o agente fica como está"; return 0; }
  python3 -I -c "import ast, sys; ast.parse(open(sys.argv[1], encoding='utf-8').read())" "$AQUI/agrodr_ligacao.py" || erro "o agrodr_ligacao.py desta pasta está estragado: o agente fica como está"
  install -d -m 0755 -o root -g root "$DIR_APP"
  install -m 0755 -o root -g root "$AQUI/agrodr_ligacao.py" "$DIR_APP/agrodr_ligacao.py"
  v=$(sed -n "s/^VERSAO = '\(.*\)'.*$/\1/p" "$DIR_APP/agrodr_ligacao.py" | head -n 1)
  ok "agente: ${v:-versão desconhecida}"
}

reiniciar() { systemctl daemon-reload; systemctl enable agrodr-ligacao >/dev/null 2>&1; systemctl restart agrodr-ligacao; sleep 2; systemctl is-active --quiet agrodr-ligacao && ok "serviço agrodr-ligacao a funcionar" || aviso "o serviço não arrancou: journalctl -u agrodr-ligacao -n 50"; }

case "${1:-}" in
  --verificar)
    [ -f "$CFG" ] || erro "A ligação não está instalada."
    systemctl is-active --quiet agrodr-ligacao && ok "serviço a funcionar" || aviso "serviço parado"
    sudo -u agrodr AGRODR_ESTADO=/var/lib/agrodr-ligacao python3 -I "$DIR_APP/agrodr_ligacao.py" --verificar
    exit 0 ;;
  --remover)
    systemctl disable --now agrodr-ligacao >/dev/null 2>&1 || true
    rm -f "$SERVICO"; systemctl daemon-reload
    desligar_painel; rm -rf "$DIR_APP" "$DIR_CFG" /var/lib/agrodr-ligacao
    ok "ligação ao AgroDR retirada (no AgroDR, apague também este sistema de rega)"; exit 0 ;;
  --atualizar)
    [ -f "$CFG" ] || erro "A ligação não está instalada: use primeiro o código do AgroDR (sudo bash $0 'AGRODR1.…')."
    atualizar_agente
    if python3 -I -c "import json,sys; sys.exit(0 if json.load(open(sys.argv[1])).get('comandos') else 1)" "$CFG"; then ligar_painel; fi
    reiniciar
    sudo -u agrodr AGRODR_ESTADO=/var/lib/agrodr-ligacao python3 -I "$DIR_APP/agrodr_ligacao.py" --verificar || true
    exit 0 ;;
  --comandos)
    [ -f "$CFG" ] || erro "A ligação não está instalada."
    atualizar_agente
    if [ "${2:-}" = sim ]; then
      n=$(python3 -I -c "import json,sys; print(len(json.load(open(sys.argv[1])).get('chaves', [])))" "$CFG")
      [ "$n" -gt 0 ] || erro "Nenhum dispositivo autorizado: use --autorizar 'AGRODRK1.…' (código do AgroDR)."
      perguntar_comandos || { aviso "os comandos ficam como estavam"; reiniciar; exit 0; }
      mudar_cfg "c['comandos'] = True"; ligar_painel
    else mudar_cfg "c['comandos'] = False"; desligar_painel; ok "comandos remotos desligados: o AgroDR só consulta"; fi
    reiniciar; exit 0 ;;
  --autorizar)
    [ -f "$CFG" ] || erro "A ligação não está instalada."
    j=$(ler_codigo "${2:-}") || exit 1
    k=$(python3 -I -c "import json,sys; k=json.loads(sys.argv[1]).get('k'); print(json.dumps(k) if k else '')" "$j")
    [ -n "$k" ] || erro "O código não tem chave."
    id=$(impressao "$k")
    mudar_cfg "k = json.loads(arg); k['id'] = '$id'; c['chaves'] = [x for x in c.get('chaves', []) if x.get('id') != k['id']] + [k]" "$k"
    ok "dispositivo autorizado: $id"
    if python3 -I -c "import json,sys; sys.exit(0 if json.load(open(sys.argv[1])).get('comandos') else 1)" "$CFG"; then reiniciar
    else perguntar_comandos && { mudar_cfg "c['comandos'] = True"; ligar_painel; }; reiniciar; fi
    exit 0 ;;
  AGRODR1.*) ;;
  *) sed -n '2,13p' "$0" | sed 's/^# \{0,1\}//'; exit 1 ;;
esac

echo "AgroDR — ligação segura do RegaDR"
for f in agrodr_ligacao.py agrodr_ligacao.js; do [ -f "$AQUI/$f" ] || erro "Falta o ficheiro $f junto deste instalador."; done
j=$(ler_codigo "$1") || exit 1
id -u agrodr >/dev/null 2>&1 || useradd --system --no-create-home --shell /usr/sbin/nologin agrodr
ok "utilizador de sistema agrodr (sem senha nem acesso)"
install -d -m 0755 -o root -g root "$DIR_APP"
install -m 0755 -o root -g root "$AQUI/agrodr_ligacao.py" "$DIR_APP/agrodr_ligacao.py"
install -d -m 0750 -o root -g agrodr "$DIR_CFG"
python3 -I - "$j" "$CFG" <<'PY'
import json, os, sys
j, p = json.loads(sys.argv[1]), sys.argv[2]
c = {'url': j['u'], 'apikey': j['a'], 'dispositivo': j['d'], 'token': j['t'], 'nome': j.get('n', ''), 'comandos': False, 'chaves': [],
     'regadr': 'http://127.0.0.1:8080/ScadaBR/rega_dados.jsp', 'porta_local': 8765, 'origens_painel': ['http://localhost:8080', 'http://127.0.0.1:8080'], 'intervalo': 30}
t = p + '.tmp'
with open(t, 'w', encoding='utf-8') as f: json.dump(c, f, ensure_ascii=False, indent=1)
os.chmod(t, 0o640); os.replace(t, p)
PY
chown root:agrodr "$CFG"; chmod 0640 "$CFG"
ok "configuração em $CFG (só o root e o serviço a leem)"
k=$(python3 -I -c "import json,sys; k=json.loads(sys.argv[1]).get('k'); print(json.dumps(k) if k else '')" "$j")
if [ -n "$k" ]; then
  kid=$(impressao "$k")
  mudar_cfg "k = json.loads(arg); k['id'] = '$kid'; c['chaves'] = [k]" "$k"
  if perguntar_comandos; then mudar_cfg "c['comandos'] = True"; ligar_painel; ok "comandos remotos LIGADOS para o dispositivo $kid"; else ok "comandos remotos desligados (pode ligar depois: sudo bash $0 --comandos sim)"; fi
fi
cat > "$SERVICO" <<'UNIT'
[Unit]
Description=AgroDR - ligacao segura do RegaDR
After=network-online.target
Wants=network-online.target

[Service]
Type=simple
User=agrodr
Group=agrodr
ExecStart=/usr/bin/python3 -I /opt/agrodr-ligacao/agrodr_ligacao.py
Restart=always
RestartSec=15
StateDirectory=agrodr-ligacao
StateDirectoryMode=0700
Environment=AGRODR_ESTADO=/var/lib/agrodr-ligacao
UMask=0077
NoNewPrivileges=yes
ProtectSystem=strict
ProtectHome=yes
PrivateTmp=yes
PrivateDevices=yes
ProtectKernelTunables=yes
ProtectKernelModules=yes
ProtectKernelLogs=yes
ProtectControlGroups=yes
ProtectClock=yes
ProtectHostname=yes
ProtectProc=invisible
ProcSubset=pid
RestrictAddressFamilies=AF_INET AF_INET6 AF_UNIX
RestrictNamespaces=yes
RestrictRealtime=yes
RestrictSUIDSGID=yes
LockPersonality=yes
MemoryDenyWriteExecute=yes
SystemCallArchitectures=native
SystemCallFilter=@system-service
SystemCallFilter=~@privileged @resources
CapabilityBoundingSet=
AmbientCapabilities=
ReadOnlyPaths=/etc/agrodr-ligacao

[Install]
WantedBy=multi-user.target
UNIT
chmod 0644 "$SERVICO"
reiniciar
echo
sudo -u agrodr AGRODR_ESTADO=/var/lib/agrodr-ligacao python3 -I "$DIR_APP/agrodr_ligacao.py" --verificar || true
echo
echo "Feito. No AgroDR (menu Rega) o sistema aparece «ligado» dentro de 1 minuto."
