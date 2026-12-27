// AgroDR · limites oficiais por cultura (Definições › Automatismos › «Limites do SIFITO»).
// Cada produto ligado ao SIFITO recebe sozinho, na ficha, o intervalo de segurança, a dose máxima por hectare e o n.º máximo de
// aplicações de cada cultura da unidade (fonte: catálogo público do SIFITO, DGAV). São estes valores que os alertas, o caderno de
// campo, a colheita e a rastreabilidade usam (C.limDe em calc.js). Volta a verificar quando o catálogo muda, quando se liga um
// produto novo ou quando aparece uma cultura nova. Nunca altera um valor escrito à mão na ficha.
(function () {
  'use strict';
  const LIM = {};
  const CAMPOS = { is: 'is_dias', n: 'max_apl', ha: 'dose_max_ha' };
  const vz = (x) => x === undefined || x === null || x === '';
  // culturas da unidade: [{ k: nome usado na subparcela, s: nome no SIFITO }]
  LIM.chaves = (subs, nomes) => { const m = new Map(); (subs || []).forEach((s) => { const k = C.chaveCult(s); if (k && !m.has(k)) { const n = SF.culturaSifito(s, nomes); if (n) m.set(k, { k, s: n }); } }); return [...m.values()].sort((a, b) => a.k.localeCompare(b.k)); };
  // ficha com os limites atualizados (o mesmo objeto se nada mudou)
  LIM.ficha = (p, usos, chaves, hoje, em, sp) => {
    const lim = SF.fichaLimites(usos, chaves, p.unidade, hoje, em), o = { ...p }, antes = (p.lim && p.lim.f) || {};
    Object.entries(CAMPOS).forEach(([k, campo]) => {
      const daFicha = p[campo], doSistema = vz(daFicha) || (!vz(antes[k]) && Number(antes[k]) === Number(daFicha));
      if (doSistema && !(vz(daFicha) && vz(lim.f[k]))) o[campo] = lim.f[k];
    });
    // data limite de utilização: acompanha o SIFITO, exceto se a ficha tiver outra data escrita à mão
    if (sp && sp.lu) { if (vz(p.validade_aut) || p.validade_aut === sp.lu || p.validade_aut === (p.lim || {}).lu) { o.validade_aut = sp.lu; lim.lu = sp.lu; } } else if (sp && (p.lim || {}).lu && p.validade_aut === p.lim.lu) o.validade_aut = '';
    o.lim = lim;
    const sem = (x) => JSON.stringify([x.is_dias, x.max_apl, x.dose_max_ha].map((v) => (vz(v) ? '' : Number(v))).concat([(x.lim || {}).c || {}, (x.lim || {}).f || {}, x.validade_aut || '', (x.lim || {}).lu || '']));
    return sem(o) === sem(p) ? p : o;
  };
  LIM.assinatura = (S, em) => em + '#' + (S.sub || []).map(C.chaveCult).filter((x, i, a) => x && a.indexOf(x) === i).sort().join('|') + '#' + (S.prod || []).filter((p) => p.sifito_k).map((p) => p.id + (p.lim ? '' : '*') + (p.unidade || '')).sort().join('|');
  if (typeof module !== 'undefined' && module.exports) { module.exports = LIM; return; }
  window.LIM = LIM;
  if (!window.AG || AG.APOIO) return;
  const L = AG.L, $ = AG.$;
  let aCorrer = false, visto = '';
  // no fim fica guardado, neste dispositivo, o que já foi verificado para não repetir a leitura
  LIM.correr = async () => {
    if (aCorrer) return 0;
    const cfg = AG.cfg(); if ((cfg.auto || {}).siflim === false) return 0;
    const ps = L('prod').filter((p) => p.sifito_k); if (!ps.length || !L('sub').length) return 0;
    const dlg = $('#dlg'); if (dlg && dlg.open) return 0;
    if (window.AGDR && AGDR.podeGravar && !AGDR.podeGravar('prod', ps[0])) return 0;
    aCorrer = true; let em = '';
    try {
      em = String((await AG.sifMeta()).atualizado || '').slice(0, 10);
      const S = { prod: ps, sub: L('sub') };
      if (LIM.assinatura(S, em) === (visto || AG.ls.get('sif_lim'))) return 0;
      // primeiro recebe o que mudou noutros dispositivos, para não gravar por cima
      const c = AG.bdConf ? AG.bdConf() : {}, k = AG.bdCli && AG.bdCli();
      if (c.exp && k && k.sessao && !(await AG.bdSync(true))) return 0;
      if (AG.SIF.estado !== 'pronto') await AG.sifCarregar();
      if (AG.SIF.estado !== 'pronto') return 0;
      const chaves = LIM.chaves(L('sub'), AG.SIF.culturas.nomes), hoje = AG.hoje(); let n = 0, falhas = 0;
      for (const id of ps.map((p) => p.id)) {
        let us; const p0 = AG.ST.data.prod.get(id); if (!p0 || !p0.sifito_k) continue;
        if (!AG.SIF.idx.has(p0.sifito_k)) continue; // já não consta do catálogo: fica como está
        try { us = (await AG.sifUsos(p0.sifito_k)).usos; } catch (e) { falhas++; continue; }
        if (dlg && dlg.open) return n; // não mexe em fichas com um formulário aberto; continua mais tarde
        const p = AG.ST.data.prod.get(id); if (!p || !us.length) continue;
        const o = LIM.ficha(p, us, chaves, hoje, em, AG.SIF.idx.get(p0.sifito_k)); if (o !== p) { await AG.gravar('prod', o); n++; }
      }
      if (!falhas) { visto = LIM.assinatura({ prod: L('prod'), sub: L('sub') }, em); AG.ls.set('sif_lim', visto); }
      if (n) AG.toast(n === 1 ? 'Limites do SIFITO atualizados na ficha de 1 produto.' : 'Limites do SIFITO (intervalo de segurança, dose e n.º de aplicações) atualizados nas fichas de ' + n + ' produtos.');
      return n;
    } catch (e) { return 0; } finally { aCorrer = false; }
  };
  // tabela da ficha do produto
  const nf = (v) => (vz(v) ? '<span class="mut">sem valor</span>' : String(v).replace('.', ','));
  LIM.tabela = (p) => {
    const cs = Object.entries((p.lim && p.lim.c) || {}); if (!cs.length) return '';
    return '<div class="full"><b>Limites oficiais nas suas culturas</b><div class="scroll"><table class="lp-t stack"><thead><tr><th>Cultura</th><th class="n">Intervalo de segurança (dias)</th><th class="n">Dose máx. (' + AG.esc(p.unidade || 'un') + '/ha)</th><th class="n">Máx. de aplicações</th></tr></thead><tbody>'
      + cs.map(([k, l]) => '<tr><td>' + AG.esc(l.s || k) + '</td>' + (l.nao ? '<td colspan="3" class="neg" data-l="">Sem uso autorizado nesta cultura no SIFITO de ' + AG.esc(String(p.lim.em || '').split('-').reverse().join('/')) + '</td>' : '<td class="n">' + nf(l.is) + '</td><td class="n">' + nf(l.ha) + '</td><td class="n">' + nf(l.n) + '</td>') + '</tr>').join('')
      + '</tbody></table></div><p class="mut" style="font-size:13px;margin:4px 0 0">Preenchidos pelo catálogo do SIFITO e usados nos alertas de cada subparcela. Se escrever em baixo um valor mais exigente, vale o seu. Confirme sempre o rótulo.</p></div>';
  };
  let t = null; const daqui = (ms) => { clearTimeout(t); t = setTimeout(LIM.correr, ms); };
  AG.HOOK.gravou.push((col, id, apagado) => { if (!aCorrer && !apagado && (col === 'sub' || col === 'prod')) daqui(5000); });
  daqui(8000); setInterval(() => { if (!document.hidden) LIM.correr(); }, 90000);
})();
