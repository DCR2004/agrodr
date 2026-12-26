// AgroDR · mudança de preços e custos por hora
// Quando o operador muda um valor que entra no custo dos registos (custo por hora de um trabalhador,
// de uma operação, de uma máquina ou alfaia, o custo por hora pré-definido da mão de obra, ou o preço de
// referência de um produto), o AgroDR pergunta onde vale o novo valor:
//   • só nos registos futuros (os registos já feitos ficam com o valor antigo);
//   • só nos registos já feitos (os futuros continuam com o valor antigo);
//   • em ambos.
// Só se pergunta quando há registos cujo custo muda. Pode escolher-se uma data a partir da qual vale a mudança.
(function () {
  'use strict';
  const AG = window.AG; if (!AG || typeof C === 'undefined') return;
  const N = (x) => C.N(x), vazio = (x) => C.vazio(x);
  const r4 = (x) => Math.round(x * 10000) / 10000;
  const igual = (a, b) => Math.abs(N(a) - N(b)) < 0.00005;
  const eur = (v) => (AG.eur2 || AG.eur)(v);
  const esc = AG.esc;
  const cfgGeral = () => (AG.ST.data.cfg && AG.ST.data.cfg.get('geral')) || {};
  // campos que mudam o custo por hora de uma máquina ou alfaia
  const CAMPOS_MAQ = ['custo_hora', 'alugado', 'prestacao', 'horas_ano', 'preco_aquisicao', 'valor_residual', 'vida_anos', 'amortizacao', 'consumo', 'preco_comb'];
  const NOMES = { trab: 'o custo por hora do trabalhador', oper: 'o custo por hora da operação', maq: 'o custo por hora', cfg: 'o custo por hora pré-definido da mão de obra', prod: 'o preço de referência do produto' };

  // estado com o registo novo no lugar do antigo
  function comNovo(S, col, o) {
    const T = { ...S };
    if (col === 'cfg') return T;
    T[col] = (S[col] || []).filter((x) => x.id !== o.id).concat([o]);
    return T;
  }

  // linhas cujo custo muda: [{ a, tipo:'trab'|'maq'|'prod', i, antes, depois, proprio }]
  function linhasAfetadas(col, velho, novo) {
    const S = AG.S(), cfgA = cfgGeral(), cfgN = col === 'cfg' ? novo : cfgA;
    const S2 = comNovo(S, col, novo);
    const ixA = C.index(S), ixN = C.index(S2);
    const out = [];
    const nomeOpV = col === 'oper' ? String((velho && velho.nome) || '').trim().toLowerCase() : '';
    const nomeOpN = col === 'oper' ? String(novo.nome || '').trim().toLowerCase() : '';
    let stA = null, stN = null;
    if (col === 'prod') { stA = C.stock(S); stN = C.stock(S2); }
    (S.atv || []).forEach((a) => {
      const op = String(a.operacao || '').trim().toLowerCase();
      if (col === 'trab' || col === 'cfg' || col === 'oper') {
        if (col === 'oper' && op !== nomeOpV && op !== nomeOpN) return;
        (a.trab || []).forEach((l, i) => {
          if (col === 'trab' && l.t !== novo.id) return;
          const semProprio = { ...l, ch: undefined };
          const antes = C.chTrab(semProprio, a, ixA, cfgA), depois = C.chTrab(semProprio, a, ixN, cfgN);
          if (igual(antes, depois)) return;
          if (vazio(l.ch)) out.push({ a, tipo: 'trab', i, antes, depois, proprio: false });
          else if (igual(l.ch, antes)) out.push({ a, tipo: 'trab', i, antes, depois, proprio: true });
        });
      }
      if (col === 'maq') {
        (a.maq || []).forEach((l, i) => {
          if (l.m !== novo.id) return;
          const antes = C.custoHoraMaq(ixA.maq[l.m]), depois = C.custoHoraMaq(ixN.maq[l.m]);
          if (igual(antes, depois)) return;
          if (vazio(l.ch)) out.push({ a, tipo: 'maq', i, antes, depois, proprio: false });
          else if (igual(l.ch, antes)) out.push({ a, tipo: 'maq', i, antes, depois, proprio: true });
        });
      }
      if (col === 'prod') {
        (a.prods || []).forEach((l, i) => {
          if (l.p !== novo.id) return;
          const sem = { ...l, pu: undefined };
          const antes = C.puProd(sem, a, stA, cfgA), depois = C.puProd(sem, a, stN, cfgA);
          if (igual(antes, depois)) return;
          if (vazio(l.pu)) out.push({ a, tipo: 'prod', i, antes, depois, proprio: false });
          else if (igual(l.pu, antes)) out.push({ a, tipo: 'prod', i, antes, depois, proprio: true });
        });
      }
    });
    return out;
  }

  function perguntar(col, velho, novo, ls) {
    return new Promise((ok) => {
      const regs = new Set(ls.map((x) => x.a.id)), seguem = ls.filter((x) => !x.proprio), proprios = ls.filter((x) => x.proprio);
      const nRegs = (xs) => new Set(xs.map((x) => x.a.id)).size;
      const vals = [...new Set(ls.map((x) => r4(x.antes) + '→' + r4(x.depois)))];
      const um = vals.length === 1 ? ls[0] : null;
      const nome = col === 'cfg' ? '' : ' «' + esc(novo.nome || '') + '»';
      const un = col === 'prod' ? ' por unidade' : ' por hora';
      const d = document.createElement('dialog'); d.id = 'dlgpreco'; d.setAttribute('aria-labelledby', 'dlgpreco-t');
      d.innerHTML = '<form method="dialog" class="dlg-preco">'
        + '<h2 id="dlgpreco-t">Onde vale o novo valor?</h2>'
        + '<p>Mudou ' + NOMES[col] + nome + (um ? ' de <b>' + eur(um.antes) + '</b> para <b>' + eur(um.depois) + '</b>' + un + ' (sem IVA)' : '') + '. Esta mudança altera o custo de <b>' + regs.size + (regs.size === 1 ? ' registo já feito' : ' registos já feitos') + '</b>.</p>'
        + '<div class="chk-grupo" role="radiogroup">'
        + '<label class="chk"><input type="radio" name="onde" value="futuros" checked> <span><b>Só nos registos futuros</b><br><span class="mut">Os registos já feitos ficam com o valor antigo.</span></span></label>'
        + '<label class="chk"><input type="radio" name="onde" value="feitos"> <span><b>Só nos registos já feitos</b><br><span class="mut">Os registos novos continuam com o valor antigo.</span></span></label>'
        + '<label class="chk"><input type="radio" name="onde" value="ambos"> <span><b>Nos registos futuros e nos já feitos</b></span></label>'
        + '</div>'
        + '<label class="dp-desde">Nos registos já feitos, só a partir de (opcional)<input type="date" name="desde"></label>'
        + (proprios.length ? '<label class="chk dp-prop"><input type="checkbox" name="proprios" checked> <span>Incluir ' + nRegs(proprios) + (nRegs(proprios) === 1 ? ' registo' : ' registos') + ' em que a linha tem o valor antigo escrito à mão ou importado</span></label>' : '')
        + '<p class="mut dp-nota">' + seguem.length + (seguem.length === 1 ? ' linha segue' : ' linhas seguem') + ' a ficha' + (proprios.length ? ' e ' + proprios.length + (proprios.length === 1 ? ' tem' : ' têm') + ' o valor antigo na própria linha' : '') + '.</p>'
        + '<div class="row" style="justify-content:flex-end;gap:8px;margin-top:12px"><button type="button" class="b" value="cancelar">Cancelar</button><button type="submit" class="b p" value="ok">Guardar</button></div>'
        + '</form>';
      document.body.appendChild(d);
      const desde = d.querySelector('.dp-desde'), prop = d.querySelector('.dp-prop');
      const mostra = () => { const v = d.querySelector('input[name="onde"]:checked').value; desde.hidden = v === 'futuros'; if (prop) prop.hidden = v === 'futuros'; };
      d.addEventListener('change', mostra); mostra();
      let feito = false;
      const fim = (r) => { if (feito) return; feito = true; try { d.close(); } catch (e) {} d.remove(); ok(r); };
      d.querySelector('button[value="cancelar"]').addEventListener('click', () => fim(null));
      d.addEventListener('cancel', (e) => { e.preventDefault(); fim(null); });
      d.querySelector('form').addEventListener('submit', (e) => {
        e.preventDefault();
        const f = e.target;
        fim({ onde: f.elements.onde.value, desde: f.elements.desde.value || '', proprios: prop ? f.elements.proprios.checked : false });
      });
      d.showModal();
    });
  }

  const CAMPO_LINHA = { trab: 'ch', maq: 'ch', prod: 'pu' };
  const LISTA = { trab: 'trab', maq: 'maq', prod: 'prods' };

  // aplica a escolha: muda as linhas dos registos e, em «só nos já feitos», repõe o valor antigo na ficha
  async function aplicar(col, velho, o, ls, esc0) {
    const { onde, desde, proprios } = esc0;
    const mudar = new Map(); // id do registo -> cópia
    const copia = (a) => { if (!mudar.has(a.id)) mudar.set(a.id, JSON.parse(JSON.stringify(a))); return mudar.get(a.id); };
    ls.forEach((x) => {
      const k = CAMPO_LINHA[x.tipo], lista = LISTA[x.tipo];
      const dentro = !desde || String(x.a.data || '') >= desde;
      if (onde === 'futuros') { if (!x.proprio) copia(x.a)[lista][x.i][k] = r4(x.antes); return; }
      // já feitos ou ambos: as linhas antes da data ficam com o valor antigo
      if (!dentro) { if (!x.proprio) copia(x.a)[lista][x.i][k] = r4(x.antes); return; }
      if (onde === 'feitos') { if (!x.proprio || proprios) copia(x.a)[lista][x.i][k] = r4(x.depois); return; }
      if (onde === 'ambos' && x.proprio && proprios) delete copia(x.a)[lista][x.i][k];
    });
    if (onde === 'feitos') {
      // a ficha fica com o valor antigo, para os registos novos
      if (col === 'maq') CAMPOS_MAQ.forEach((k) => { if (velho && k in velho) o[k] = velho[k]; else delete o[k]; });
      else if (col === 'prod') o.preco_ref = velho ? velho.preco_ref : '';
      else o.custo_hora = velho ? velho.custo_hora : '';
    }
    for (const a of mudar.values()) await AG.gravar('atv', a);
    return mudar.size;
  }

  // chamado antes de gravar uma ficha; devolve false para não gravar
  AG.antesGravarPreco = async (col, o) => {
    try {
      if (!['trab', 'oper', 'maq', 'prod', 'cfg'].includes(col)) return true;
      if (col === 'cfg' && o.id !== 'geral') return true;
      const velho = col === 'cfg' ? cfgGeral() : AG.ST.data[col] && o.id && AG.ST.data[col].get(o.id);
      if (!velho) return true; // ficha nova: não há registos com ela
      const mudou = col === 'maq' ? CAMPOS_MAQ.some((k) => String(velho[k] == null ? '' : velho[k]) !== String(o[k] == null ? '' : o[k]))
        : col === 'prod' ? String(velho.preco_ref == null ? '' : velho.preco_ref) !== String(o.preco_ref == null ? '' : o.preco_ref)
          : String(velho.custo_hora == null ? '' : velho.custo_hora) !== String(o.custo_hora == null ? '' : o.custo_hora) || (col === 'oper' && velho.nome !== o.nome);
      if (!mudou) return true;
      const ls = linhasAfetadas(col, velho, o);
      if (!ls.length) return true;
      const r = await perguntar(col, velho, o, ls);
      if (!r) { AG.toast('Não guardei: a mudança foi cancelada.'); return false; }
      const n = await aplicar(col, velho, o, ls, r);
      AG.toast(r.onde === 'futuros' ? (n ? n + (n === 1 ? ' registo já feito ficou' : ' registos já feitos ficaram') + ' com o valor antigo.' : 'O novo valor vale para os registos futuros.')
        : r.onde === 'feitos' ? (n === 1 ? '1 registo já feito atualizado' : n + ' registos já feitos atualizados') + '; os registos novos continuam com o valor antigo.'
          : 'O novo valor vale para todos os registos' + (r.desde ? ' a partir de ' + r.desde : '') + '.');
      return true;
    } catch (e) { console.error(e); return true; }
  };
  AG.precos = { linhasAfetadas, aplicar };
})();
