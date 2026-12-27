// AgroDR · ficha das entidades (clientes, fornecedores, prestadores…): NIF que preenche os dados e contactos por área.
// O NIF é validado pelo dígito de controlo e consultado no VIES (Comissão Europeia) através da função «nif» do servidor;
// sem essa função, usa o que o AgroDR já conhece desse NIF (outras fichas e documentos) e indica o sítio do VIES.
(function () {
  'use strict';
  const AGDR = (window.AGDR = window.AGDR || {});
  const AG = window.AG; if (!AG) return;
  const { esc, L, SCH, toast } = AG;
  AGDR.AREAS_CONTACTO = ['Geral', 'Administração', 'Financeiro', 'Comercial', 'Técnico', 'Logística', 'Outro'];

  // NIF português: 9 dígitos, prefixo válido e dígito de controlo (módulo 11)
  AGDR.nifValido = (nif) => {
    const n = String(nif || '').replace(/\D/g, '');
    if (!/^[125689]\d{8}$|^(45|70|71|72|74|75|77|79|90|91|98|99)\d{7}$/.test(n)) return false;
    let s = 0; for (let i = 0; i < 8; i++) s += Number(n[i]) * (9 - i);
    const r = 11 - (s % 11); return (r >= 10 ? 0 : r) === Number(n[8]);
  };
  // morada do VIES: «RUA X N 12\nLISBOA\n1249-300 LISBOA» → morada, código postal e localidade
  AGDR.partirMorada = (txt) => {
    const ls = String(txt || '').split(/\n|,\s*(?=\d{4}-\d{3})/).map((x) => x.trim()).filter(Boolean);
    let cp = '', loc = ''; const i = ls.findIndex((x) => /^\d{4}-\d{3}\b/.test(x));
    if (i >= 0) { const m = ls[i].match(/^(\d{4}-\d{3})\s*(.*)$/); cp = m[1]; loc = m[2]; ls.splice(i, 1); }
    const cap = (x) => x.toLowerCase().replace(/(^|[\s\-'(])([a-zà-ú])/g, (a, b, c) => b + c.toUpperCase()).replace(/\b(De|Da|Do|Das|Dos|E)\b/g, (w) => w.toLowerCase());
    return { morada: cap(ls.join(', ')), cp, localidade: cap(loc) };
  };
  AGDR.consultarNif = async (nif) => {
    const n = String(nif || '').replace(/\D/g, '');
    if (!AGDR.nifValido(n)) return { erro: 'O NIF ' + (n || '') + ' não é válido (confirme os 9 dígitos).' };
    const r = { nif: n };
    // 1) o que o AgroDR já sabe deste NIF
    const e = L('ent').find((x) => String(x.nif || '').replace(/\D/g, '') === n);
    if (e) Object.assign(r, { existe: e, nome: e.nome, morada: e.morada, cp: e.cp, localidade: e.localidade });
    else { const d = L('doc').find((x) => String(x.nif || '').replace(/\D/g, '') === n && x.entidade); if (d) r.nome = d.entidade; }
    // 2) VIES, pela função do servidor (só com sessão iniciada e a função publicada)
    const k = AG.bdCli && AG.bdCli();
    if (k && k.sessao && k.funcao) {
      try {
        const v = await k.funcao('nif', { nif: n });
        if (v && v.valido) { const m = AGDR.partirMorada(v.morada); Object.assign(r, { nome: v.nome || r.nome, morada: m.morada || r.morada, cp: m.cp || r.cp, localidade: m.localidade || r.localidade, fonte: 'VIES' }); }
        else if (v && v.valido === false) r.vies = 'O VIES não tem este NIF registado para IVA (particulares e entidades sem IVA não aparecem).';
      } catch (er) { r.vies = 'A consulta ao VIES não está disponível agora.'; }
    } else r.vies = 'Consulta automática ao VIES disponível com a sessão iniciada.';
    return r;
  };

  // ---------- controlos da ficha ----------
  AG.ctlExtra = AG.ctlExtra || {};
  AG.ctlExtra.nifbox = (k, lbl, v) => (!INTL.eDe('PT') ? '<label>' + esc(lbl) + '<input name="' + esc(k) + '" value="' + esc(v || '') + '" maxlength="20" autocomplete="off"></label>' : '<label>' + esc(lbl) + '<span class="nif-b"><input name="' + esc(k) + '" value="' + esc(v || '') + '" inputmode="numeric" maxlength="15" autocomplete="off"><button type="button" class="b s" data-act="ent-nif" title="Preenche o nome e a morada a partir do NIF">Preencher</button></span><small class="mut nif-msg"></small></label>');
  const linhaCt = (c) => '<div class="ct-l"><select data-ct="area">' + AGDR.AREAS_CONTACTO.map((a) => '<option' + (a === (c.area || 'Geral') ? ' selected' : '') + '>' + a + '</option>').join('') + '</select><input data-ct="nome" placeholder="Nome" value="' + esc(c.nome || '') + '"><input data-ct="telefone" type="tel" placeholder="Telefone" value="' + esc(c.telefone || '') + '"><input data-ct="email" type="email" placeholder="E-mail" value="' + esc(c.email || '') + '"><button type="button" class="b s x" data-act="ct-tirar" aria-label="Tirar contacto">×</button></div>';
  AG.ctlExtra.contactos = (k, lbl, v, o) => {
    let xs = Array.isArray(v) ? v : []; if (!xs.length && o && o.contacto) xs = [{ area: 'Geral', nome: o.contacto, telefone: '', email: '' }];
    return '<div class="full ct-box"><span class="lbl2">' + esc(lbl) + '</span><div class="ct-ls">' + xs.map(linhaCt).join('') + '</div><button type="button" class="b s" data-act="ct-mais">+ Adicionar contacto</button><input type="hidden" name="' + esc(k) + '" value="' + esc(JSON.stringify(xs)) + '"></div>';
  };
  const sincCt = (box) => { const xs = [...box.querySelectorAll('.ct-l')].map((l) => { const g = (n) => l.querySelector('[data-ct="' + n + '"]').value.trim(); return { area: g('area'), nome: g('nome'), telefone: g('telefone'), email: g('email') }; }).filter((c) => c.nome || c.telefone || c.email); box.querySelector('input[type=hidden]').value = JSON.stringify(xs); };
  AG.ACTS['ct-mais'] = (b) => { const box = b.closest('.ct-box'); box.querySelector('.ct-ls').insertAdjacentHTML('beforeend', linhaCt({})); const ls = box.querySelectorAll('.ct-l'); ls[ls.length - 1].querySelector('[data-ct="nome"]').focus(); };
  AG.ACTS['ct-tirar'] = (b) => { const box = b.closest('.ct-box'); b.closest('.ct-l').remove(); sincCt(box); };
  document.addEventListener('input', (e) => { const box = e.target.closest && e.target.closest('.ct-box'); if (box) sincCt(box); });
  document.addEventListener('change', (e) => { const box = e.target.closest && e.target.closest('.ct-box'); if (box) sincCt(box); });

  AG.ACTS['ent-nif'] = async (b) => {
    const f = b.closest('form'), i = f.querySelector('[name="nif"]'), msg = b.closest('label').querySelector('.nif-msg');
    b.disabled = true; msg.textContent = 'A consultar…';
    const r = await AGDR.consultarNif(i.value); b.disabled = false;
    if (r.erro) { msg.textContent = r.erro; msg.className = 'nif-msg neg'; return; }
    const put = (k, v) => { const x = f.querySelector('[name="' + k + '"]'); if (x && v && !x.value.trim()) { x.value = v; x.dispatchEvent(new Event('input', { bubbles: true })); } };
    i.value = r.nif; put('nome', r.nome); put('morada', r.morada); put('cp', r.cp); put('localidade', r.localidade); put('pais', r.fonte ? 'Portugal' : '');
    const id = f.querySelector('[name="id"]'), dup = r.existe && (!id || id.value !== r.existe.id);
    msg.className = 'nif-msg ' + (dup ? 'neg' : 'mut');
    msg.textContent = (dup ? 'Já existe a entidade «' + r.existe.nome + '» com este NIF. ' : '') + (r.fonte ? 'Dados do VIES (Comissão Europeia). ' : r.nome ? 'Dados de registos anteriores do AgroDR. ' : 'NIF válido. ') + (r.vies || '');
  };

  // ficha completa da entidade
  SCH.ent = { t: 'Entidade', f: [['nome', 'Nome', 'text', 1], ['funcoes', 'Funções (pode ter várias)', 'funcoes'], ['nif', 'NIF', 'nifbox'], ['aut_venda', 'N.º de autorização de venda de fitofarmacêuticos'], ['telefone', 'Telefone', 'tel'], ['email', 'E-mail', 'email'], ['web', 'Sítio na Internet', 'url'], ['morada', 'Morada'], ['cp', 'Código postal'], ['localidade', 'Localidade'], ['pais', 'País'], ['iban', 'IBAN (para pagamentos)'], ['contactos', 'Contactos na empresa (administração, financeiro…)', 'contactos'], ['notas', 'Notas', 'textarea']] };
  const antes = AG.antesGravarGen;
  AG.antesGravarGen = (col, o) => {
    if (antes) antes(col, o);
    if (col === 'ent') {
      if (typeof o.contactos === 'string') { try { o.contactos = JSON.parse(o.contactos || '[]'); } catch (e) { o.contactos = []; } }
      if (o.nif) o.nif = String(o.nif).replace(/\s/g, '');
      if (INTL.eDe('PT') && o.nif && /^\d{9}$/.test(o.nif) && !AGDR.nifValido(o.nif)) toast('Atenção: o NIF ' + o.nif + ' não passa a verificação do dígito de controlo.');
      if (Array.isArray(o.contactos) && o.contactos.length) delete o.contacto;
    }
  };
  document.head.insertAdjacentHTML('beforeend', '<style>.nif-b{display:flex;gap:6px;align-items:stretch}.nif-b input{flex:1;min-width:0}.nif-b .b{white-space:nowrap}.nif-msg{display:block;font-size:12.5px;margin-top:4px;min-height:0}.ct-ls{display:flex;flex-direction:column;gap:6px;margin:4px 0 8px}.ct-l{display:grid;grid-template-columns:150px 1.2fr 1fr 1.3fr auto;gap:6px;align-items:center}.ct-l .x{min-height:0;padding:6px 10px}@media(max-width:700px){.ct-l{grid-template-columns:1fr 1fr}.ct-l .x{justify-self:end}}</style>');
})();
