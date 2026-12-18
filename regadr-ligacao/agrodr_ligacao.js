// AgroDR — comandos remotos no painel RegaDR (rega_scada.html).
// Copiar para a pasta do painel (a mesma do rega_scada.html). O painel RegaDR 2026-12-18.1 ou mais
// recente carrega-o sozinho; nos mais antigos acrescenta-se, mesmo antes de </body>:
//   <script src="agrodr_ligacao.js"></script>
// O agente agrodr_ligacao.py (no mesmo Raspberry) já verificou a assinatura, o prazo e a chave
// de cada comando; aqui só se executam as três ações permitidas, pelas funções do próprio painel,
// para que se apliquem todas as regras de segurança do RegaDR. Sem o agente, não faz nada.
(function () {
  'use strict';
  if (window.__agrodrLigacao) return;   // já carregado (ex.: pelo painel e por uma linha antiga no rega_scada.html)
  window.__agrodrLigacao = true;
  var AGENTE = 'http://127.0.0.1:8765';
  var feitos = {};
  // funções e listas do painel de que precisa (se faltar alguma, não executa nada)
  function suportado() {
    return typeof definirModoSistema === 'function' && typeof modoDoSistema === 'function' && typeof executarProgramaAgendado === 'function'
      && typeof terminarExecucao === 'function' && typeof renderAlarmTable === 'function' && typeof execucoesAtivas !== 'undefined'
      && typeof programs !== 'undefined' && typeof alarms !== 'undefined';
  }
  function registar(texto) {
    try {
      var d = typeof dataHoraAgora === 'function' ? dataHoraAgora() : new Date().toLocaleString('pt-PT').slice(0, 17);
      alarms.unshift({ data: d, desc: 'Comando remoto do AgroDR: ' + texto, origem: 'AgroDR', sev: 'info', estado: 'Resolvido', cls: 'resolved' });
      renderAlarmTable();
    } catch (e) {}
  }
  function responder(id, estado, resultado) {
    feitos[id] = true;
    return fetch(AGENTE + '/resultado', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: id, estado: estado, resultado: resultado }) }).catch(function () {});
  }
  function sisId() { return (typeof sistemaAtivoId !== 'undefined' && sistemaAtivoId) || 1; }
  function executar(p) {
    // Painel RegaDR 2026-12-18.1 ou mais recente: é o próprio painel que executa os comandos, com todas as
    // suas regras (rega em pausa, programa suspenso, limpeza dos filtros, bomba ocupada, hora por confirmar)
    // e os regista no seu registo de eventos.
    if (window.regaDR && typeof window.regaDR.comandoRemoto === 'function') {
      var r = window.regaDR.comandoRemoto({ acao: p.acao, programa: p.programa });
      return [r && r.estado === 'executado' ? 'executado' : 'recusado', String((r && r.resultado) || 'O painel não respondeu ao comando.')];
    }
    if (!suportado()) return ['recusado', 'Esta versão do painel RegaDR não tem as funções necessárias.'];
    var s = sisId(), modo = modoDoSistema(s);
    if (p.acao === 'parar') {
      if (modo !== 'manual' && modo !== 'desligado') definirModoSistema(s, 'manual', 'comando remoto do AgroDR');
      execucoesAtivas.filter(function (r) { return !r.terminada && (r.sisId || 1) === s; }).forEach(function (r) { terminarExecucao(r); });
      if (typeof pararAcaoManual === 'function') { try { pararAcaoManual(); } catch (e) {} }
      registar('parar a rega (o sistema fica em Manual até repor o automático).');
      return ['executado', 'Rega parada. O sistema ficou em Manual: os programas só voltam a iniciar depois de repor o automático.'];
    }
    if (p.acao === 'automatico') {
      if (modo === 'desligado') return ['recusado', 'O sistema está Desligado (manutenção): só se liga no local.'];
      if (modo === 'automatico') return ['executado', 'O sistema já estava em Automático.'];
      definirModoSistema(s, 'automatico', 'comando remoto do AgroDR');
      registar('repor o modo automático.');
      return ['executado', 'Sistema reposto em Automático.'];
    }
    if (p.acao === 'programa') {
      if (modo !== 'automatico') return ['recusado', 'O sistema não está em Automático (está em ' + modo + '): reponha o automático primeiro.'];
      var prog = programs.find(function (x) { return x.nome === p.programa && (x.sistemaId || 1) === s; });
      if (!prog) return ['recusado', 'Não existe nenhum programa com o nome «' + p.programa + '» no painel.'];
      if (prog.ativo === false) return ['recusado', 'O programa «' + prog.nome + '» está desativado no painel.'];
      var antes = execucoesAtivas.filter(function (r) { return !r.terminada; }).length, nAl = alarms.length;
      registar('iniciar o programa «' + prog.nome + '».');
      executarProgramaAgendado(prog);
      var depois = execucoesAtivas.filter(function (r) { return !r.terminada; }).length;
      if (depois > antes) return ['executado', 'Programa «' + prog.nome + '» iniciado.'];
      var aviso = alarms.length > nAl + 1 ? alarms[0].desc : '';
      return ['recusado', 'O programa «' + prog.nome + '» não iniciou' + (aviso ? ': ' + aviso : ' (ver os alarmes no painel).')];
    }
    return ['recusado', 'Ação não permitida.'];
  }
  function ciclo() {
    // só o ecrã que comanda executa (os outros ecrãs só observam)
    if (typeof ecraComanda !== 'undefined' && !ecraComanda) return;
    fetch(AGENTE + '/pedidos', { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) {
      if (!j || !j.comandos || !Array.isArray(j.pedidos)) return;
      j.pedidos.forEach(function (p) {
        if (feitos[p.id]) return;
        var r;
        try { r = executar(p); } catch (e) { r = ['recusado', 'Erro no painel: ' + (e && e.message ? e.message : e)]; }
        responder(p.id, r[0], r[1]);
      });
    }).catch(function () {});
  }
  setInterval(ciclo, 3000);
})();
