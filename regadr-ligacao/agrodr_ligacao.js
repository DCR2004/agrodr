// AgroDR — gestão dos programas de rega no painel RegaDR (rega_scada.html), API 2.
// Copiar para a pasta do painel (a mesma do rega_scada.html): o painel RegaDR 2026-12-18.2 ou mais recente
// carrega-o sozinho. O agente agrodr_ligacao.py (no mesmo Raspberry) já verificou a assinatura, o prazo e a
// chave de cada pedido; aqui só se entrega o pedido ao painel (window.regaDR.comandoRemoto), que aplica as
// mesmas regras do formulário "Novo programa" e o regista no registo de eventos. Sem o agente, não faz nada.
// O AgroDR só gere os programas (criar, alterar, apagar): não pára a rega, não muda o modo nem inicia programas.
(function () {
  'use strict';
  if (window.__agrodrLigacao) return;   // já carregado (ex.: pelo painel e por uma linha antiga no rega_scada.html)
  window.__agrodrLigacao = true;
  var AGENTE = 'http://127.0.0.1:8765';
  var API = 2;
  var feitos = {};   // id -> [estado, resultado]: se o agente voltar a pedir (ex.: reiniciou), reenvia-se a mesma resposta
  function responder(id, estado, resultado) {
    feitos[id] = [estado, resultado];
    return fetch(AGENTE + '/resultado', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: id, estado: estado, resultado: resultado }) }).catch(function () {});
  }
  function executar(p) {
    var rd = window.regaDR;
    if (!rd || typeof rd.comandoRemoto !== 'function' || !(rd.api >= API)) return ['recusado', 'O painel RegaDR é antigo: atualize-o para 2026-12-18.2 ou mais recente (gestão de programas pelo AgroDR).'];
    // (2.0.1) o id faz o painel lembrar-se do pedido: entregue outra vez, devolve a mesma resposta sem o fazer duas vezes
    var r = rd.comandoRemoto({ id: String(p.id || ''), acao: p.acao, programa: p.programa || '', versao: p.versao || '', def: p.def });
    return [r && r.estado === 'executado' ? 'executado' : 'recusado', String((r && r.resultado) || 'O painel não respondeu ao pedido.')];
  }
  function ciclo() {
    // só o ecrã que comanda executa (os outros ecrãs só observam)
    if (typeof ecraComanda !== 'undefined' && !ecraComanda) return;
    fetch(AGENTE + '/pedidos', { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) {
      if (!j || !j.comandos || !Array.isArray(j.pedidos)) return;
      j.pedidos.forEach(function (p) {
        if (feitos[p.id]) { responder(p.id, feitos[p.id][0], feitos[p.id][1]); return; }
        var r;
        try { r = executar(p); } catch (e) { r = ['recusado', 'Erro no painel: ' + (e && e.message ? e.message : e)]; }
        responder(p.id, r[0], r[1]);
      });
    }).catch(function () {});
  }
  setInterval(ciclo, 3000);
})();
