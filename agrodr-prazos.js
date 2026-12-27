// AgroDR · prazos e validades (Definições › Automatismos › «Prazos e validades»):
//  · inspeção das máquinas e dos pulverizadores (validade na ficha da máquina; a inspeção dos equipamentos de
//    aplicação de produtos fitofarmacêuticos é obrigatória — Decreto-Lei n.º 86/2010);
//  · habilitação dos aplicadores de produtos fitofarmacêuticos (validade na ficha do trabalhador — Lei n.º 26/2013);
//  · certificações da unidade de produção (data de fim);
//  · faturas de compra por pagar e de venda por receber depois do vencimento.
(function () {
  'use strict';
  if (typeof C === 'undefined' || !C.alertas) return;
  const antes = C.alertas;
  const dt = (d) => String(d || '').slice(0, 10).split('-').reverse().join('/');
  const vazio = (x) => x === undefined || x === null || x === '';
  C.prazos = (S, cfg, hoje) => {
    const out = [], dias = C.N(cfg && cfg.prazo_aviso_dias) || 30, lim = C.addDays(hoje, dias);
    const ver = (data, a, nome, oQue, extra) => {
      if (vazio(data)) return;
      const d = String(data).slice(0, 10);
      if (d < hoje) out.push({ n: 'erro', a, t: nome + ': ' + oQue + ' terminou a ' + dt(d) + '.' + (extra || ''), d });
      else if (d <= lim) out.push({ n: 'aviso', a, t: nome + ': ' + oQue + ' termina a ' + dt(d) + '.' + (extra || ''), d });
    };
    (S.maq || []).filter((m) => m.visivel !== 'Não' && m.arquivado !== 'Sim').forEach((m) => ver(m.inspecao_validade, 'Máquinas', m.nome, 'a inspeção'));
    (S.trab || []).filter((t) => t.ativo !== 'Não').forEach((t) => ver(t.aplicador_validade, 'Mão de obra', t.nome, 'a habilitação de aplicador de produtos fitofarmacêuticos'));
    const g = (S.cfg || []).find((c) => c.id === 'geral') || cfg || {};
    (Array.isArray(g.certificacoes) ? g.certificacoes : []).forEach((c) => ver(c.fim, 'Unidade de produção', c.cert || 'Certificação', 'a certificação' + (c.org ? ' (' + c.org + ')' : '')));
    (S.doc || []).forEach((d) => {
      if (vazio(d.data_venc) || d.pago === 'Sim' || d.pago === '' || C.ehGuia && C.ehGuia(d) || C.ehMovStock && C.ehMovStock(d)) return;
      const v = String(d.data_venc).slice(0, 10); if (v >= hoje) return;
      const ent = d.mov === 'Entrada';
      out.push({ n: 'aviso', a: ent ? 'Compras' : 'Vendas', t: (d.tipo_doc || 'Fatura') + (d.codigo ? ' ' + d.codigo : '') + (d.entidade ? ' de ' + d.entidade : '') + ': venceu a ' + dt(v) + ' e ainda não está ' + (ent ? 'paga' : 'recebida') + '.', d: v });
    });
    return out;
  };
  C.alertas = (S, cfg, hoje, meteo) => {
    const out = antes(S, cfg, hoje, meteo);
    if (((cfg && cfg.auto) || {}).prazos === false) return out;
    try { out.push(...C.prazos(S, cfg, hoje)); } catch (e) {}
    return out;
  };
})();
