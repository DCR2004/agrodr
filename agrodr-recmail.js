// AgroDR · recomendações atribuídas a pessoas: relatório em PDF (produtos, doses, datas, previsão do tempo,
// máquinas e alfaias) e e-mail pelo programa de correio do dispositivo (o AgroDR não envia e-mails sozinho).
(function () {
  'use strict';
  const AG = window.AG, AGDR = window.AGDR; if (!AG || !AGDR) return;
  const { esc, L, N, ST, toast } = AG;
  const dmy = (d) => String(d || '').slice(0, 10).split('-').reverse().join('/');
  const nf = (v, c) => (Number(v) || 0).toLocaleString('pt-PT', { maximumFractionDigits: c == null ? 3 : c });
  const nome = (col, id) => ((ST.data[col] && ST.data[col].get(id)) || {}).nome || '';

  // bloco «Atribuir a» no formulário da recomendação
  AGDR.recAtribuirHtml = (r) => {
    const sel = new Set((r && r.atribuidos) || []);
    const ts = L('trab').filter((t) => t.ativo !== 'Não' || sel.has(t.id)).sort((a, b) => String(a.nome).localeCompare(String(b.nome), 'pt'));
    return '<div class="full rec-atr"><span class="lbl2">Atribuir a (recebem o relatório por e-mail)</span><div class="chips">'
      + (ts.length ? ts.map((t) => '<label class="chip' + (sel.has(t.id) ? ' on' : '') + '" title="' + esc(t.email || 'sem e-mail na ficha do trabalhador') + '"><input type="checkbox" value="' + esc(t.id) + '"' + (sel.has(t.id) ? ' checked' : '') + ' hidden>' + esc(t.nome) + (t.email ? '' : ' <small class="mut">(sem e-mail)</small>') + '</label>').join('') : '<span class="mut">Sem trabalhadores registados.</span>')
      + '</div><label style="margin-top:6px">Outros e-mails (separados por vírgula)<input class="rec-emails" type="text" inputmode="email" value="' + esc((r && r.emails_extra) || '') + '" placeholder="tecnico@exemplo.pt"></label></div>';
  };
  document.addEventListener('change', (e) => { const c = e.target.closest && e.target.closest('.rec-atr label.chip'); if (c) c.classList.toggle('on', e.target.checked); });

  const emailsDe = (r) => [...new Set(((r.atribuidos || []).map((id) => (ST.data.trab.get(id) || {}).email).concat(String(r.emails_extra || '').split(/[,;\s]+/))).map((x) => String(x || '').trim()).filter((x) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(x)))];
  AGDR.recEmails = emailsDe;

  // relatório da recomendação (mesmo cabeçalho e rodapé dos outros relatórios)
  AGDR.recRelatorio = (r) => {
    const d = r.dados || {}, c = AG.cfg();
    const subs = (r.subs && r.subs.length ? r.subs : d.subs || []).map((id) => { const s = ST.data.sub.get(id) || {}; return [s.nome || id, s.cultura || '', s.variedade || '', N(s.area_ha)]; });
    const area = subs.reduce((t, s) => t + s[3], 0);
    const prods = (d.prods || []).map((l) => { const p = ST.data.prod.get(l.p) || {}; return [p.nome || 'Produto', p.substancia || '', l.dose != null && l.dose !== '' ? nf(l.dose) : area && N(l.q) ? nf(N(l.q) / area) : '', N(l.q) ? nf(l.q) : '', p.unidade || '', p.is_dias != null && p.is_dias !== '' ? String(p.is_dias) : '']; });
    const maqs = (d.maq || []).map((m) => [nome('maq', m.m) || 'Máquina', m.de ? 'Alfaia de ' + (nome('maq', m.de) || 'máquina') : (ST.data.maq.get(m.m) || {}).tipo || '', nome('trab', m.t), N(m.h) ? nf(m.h, 1) : '']);
    const pessoas = (r.atribuidos || []).map((id) => { const t = ST.data.trab.get(id) || {}; return [t.nome || '', t.funcao || '', t.email || '', t.num_aplicador || '']; });
    const met = ((ST.data.cfg.get('meteo') || {}).dias || []).filter((x) => x.data >= AG.hoje()).slice(0, 7);
    const jan = typeof C !== 'undefined' && C.janelas ? C.janelas({ dias: met }, c) : met.map((x) => ({ ...x, ok: true, motivos: [] }));
    const secoes = [
      { titulo: 'Recomendação', cols: [{ h: 'Campo' }, { h: 'Valor' }], rows: [['N.º', r.num || ''], ['Atividade', r.tipo || ''], ['Data da recomendação', dmy(r.data)], ['Aplicar até', r.validade ? dmy(r.validade) : 'sem prazo'], ['Técnico', r.tecnico || ''], ['Estado', r.estado || ''], ['Alvo / motivo', r.alvo || d.alvo || ''], ['Volume de calda', N(d.calda) ? nf(d.calda, 0) + ' L' + (area ? ' (' + nf(N(d.calda) / area, 0) + ' L/ha)' : '') : ''], ['Notas', r.notas || d.notas || '']].filter((x) => x[1] !== '') },
      { titulo: 'Subparcelas (' + nf(area, 2) + ' ha)', cols: [{ h: 'Subparcela' }, { h: 'Cultura' }, { h: 'Variedade' }, { h: 'Área (ha)', f: 'n2' }], rows: subs },
      { titulo: 'Produtos e doses', nota: 'Dose por hectare (ou a indicada pelo técnico) e quantidade total para a área. Respeite o rótulo e o intervalo de segurança.', cols: [{ h: 'Produto' }, { h: 'Substância ativa' }, { h: 'Dose' }, { h: 'Quantidade total' }, { h: 'Unidade' }, { h: 'IS (dias)' }], rows: prods },
      { titulo: 'Máquinas e alfaias', cols: [{ h: 'Máquina / alfaia' }, { h: 'Tipo' }, { h: 'Operador' }, { h: 'Horas previstas' }], rows: maqs },
      { titulo: 'Previsão do tempo', nota: met.length ? 'Dias bons para aplicar: sem chuva (< 1 mm), vento até ' + (N(c.vento_max) || 15) + ' km/h e máxima até ' + (N(c.temp_max) || 28) + ' °C.' : 'Sem previsão guardada: abra o Início com a localização da unidade definida para atualizar a previsão.', cols: [{ h: 'Dia' }, { h: 'Mín. (°C)' }, { h: 'Máx. (°C)' }, { h: 'Chuva (mm)' }, { h: 'Vento (km/h)' }, { h: 'Para aplicar' }], rows: jan.map((x) => [dmy(x.data), nf(x.tmin, 0), nf(x.tmax, 0), nf(x.chuva_mm, 1), nf(x.vento_kmh, 0), x.ok ? 'Bom' : 'Evitar (' + x.motivos.join(', ') + ')']) },
      { titulo: 'Pessoas atribuídas', cols: [{ h: 'Nome' }, { h: 'Função' }, { h: 'E-mail' }, { h: 'N.º de aplicador' }], rows: pessoas },
    ].filter((s) => s.rows.length || s.titulo === 'Previsão do tempo');
    return { id: 'recomendacao', titulo: 'Recomendação ' + (r.num || ''), subtitulo: [c.nome_exploracao, r.tipo, r.validade ? 'aplicar até ' + dmy(r.validade) : ''].filter(Boolean).join(' · '), gerado: new Date().toISOString(), orientacao: 'p', kpis: [], secoes, assinatura: r.tecnico || '', cab: REL.cab(ST.data.cfg.get('geral') || {}, c, c.nome_exploracao, {}) };
  };
  const textoMail = (r) => {
    const rp = AGDR.recRelatorio(r), s = (t) => rp.secoes.find((x) => x.titulo.startsWith(t));
    const linhas = ['Recomendação ' + (r.num || '') + ' · ' + (r.tipo || ''), r.validade ? 'Aplicar até ' + dmy(r.validade) : '', ''];
    const sb = s('Subparcelas'); if (sb) linhas.push('Subparcelas: ' + sb.rows.map((x) => x[0]).join(', '));
    const pr = s('Produtos'); if (pr) { linhas.push('', 'Produtos:'); pr.rows.forEach((x) => linhas.push('- ' + x[0] + (x[2] ? ': dose ' + x[2] : '') + (x[3] ? ' · total ' + x[3] + ' ' + x[4] : ''))); }
    const mq = s('Máquinas'); if (mq) linhas.push('', 'Máquinas e alfaias: ' + mq.rows.map((x) => x[0]).join(', '));
    const pv = s('Previsão'); if (pv && pv.rows.length) { linhas.push('', 'Previsão:'); pv.rows.forEach((x) => linhas.push('- ' + x[0] + ': ' + x[1] + '–' + x[2] + ' °C, chuva ' + x[3] + ' mm, vento ' + x[4] + ' km/h · ' + x[5])); }
    if (r.notas) linhas.push('', 'Notas: ' + r.notas);
    linhas.push('', 'O relatório completo vai em anexo (PDF).', r.tecnico ? r.tecnico : '');
    return linhas.filter((x, i, a) => !(x === '' && a[i - 1] === '')).join('\n').trim();
  };
  AGDR.recTextoMail = textoMail;
  // gerar o PDF e abrir o e-mail: no telemóvel partilha o PDF (anexado) com a aplicação de correio; no computador
  // descarrega o PDF e abre o programa de correio com os destinatários, o assunto e o texto (anexe o PDF).
  AGDR.recEnviar = async (id) => {
    const r = ST.data.rec.get(id); if (!r) return;
    const para = emailsDe(r);
    try {
      const rp = AGDR.recRelatorio(r); const [J, at] = await AG.libsPdf(); const blob = REL.pdf(rp, J, at).output('blob');
      const nomeF = 'recomendacao-' + String(r.num || r.id).replace(/[^\w-]+/g, '') + '.pdf';
      const assunto = 'Recomendação ' + (r.num || '') + ' · ' + (r.tipo || '') + (r.validade ? ' · aplicar até ' + dmy(r.validade) : '');
      const corpo = textoMail(r);
      if (navigator.canShare) { const f = new File([blob], nomeF, { type: 'application/pdf' }); if (navigator.canShare({ files: [f] }) && /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent)) { try { await navigator.share({ files: [f], title: assunto, text: (para.length ? 'Para: ' + para.join(', ') + '\n\n' : '') + corpo }); await AG.gravar('rec', { ...r, enviada_em: new Date().toISOString(), enviada_para: para }); return; } catch (e) { if (e && e.name === 'AbortError') return; } } }
      await AG.descarregar(nomeF, blob);
      if (!para.length) toast('O PDF foi descarregado. Indique o e-mail das pessoas (ficha do trabalhador ou «Outros e-mails») para abrir a mensagem.');
      else { location.href = 'mailto:' + para.map(encodeURIComponent).join(',') + '?subject=' + encodeURIComponent(assunto) + '&body=' + encodeURIComponent(corpo + '\n\n(Anexe o ficheiro ' + nomeF + ', que foi descarregado.)'); await AG.gravar('rec', { ...r, enviada_em: new Date().toISOString(), enviada_para: para }); }
    } catch (e) { toast('Não foi possível preparar o envio: ' + (e.message || e)); }
  };
  AG.ACTS['rec-mail'] = (b) => AGDR.recEnviar(b.dataset.id);
})();
