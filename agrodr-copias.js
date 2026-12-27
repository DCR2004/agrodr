// AgroDR — administração do site: separador «Cópias de segurança».
//  · mostra as cópias diárias guardadas no servidor (as últimas 3), com «Fazer cópia agora» e «Descarregar»;
//  · liga as cópias ao Google Drive do administrador, por um programa que corre na conta Google dele (copias.js);
//  · avisa no topo da administração quando uma cópia falha ou se atrasa.
(function () {
  const AG = window.AG, AGDR = window.AGDR, CP = window.CP;
  if (!AG || !AGDR || !CP) return;
  const { esc, $, toast, fmt0 } = AG, box = AGDR.box;
  const X = { d: null, erro: '', chave: '', ocupado: '' };
  const k = () => (AG.bdCli ? AG.bdCli() : null);
  const quando = (d) => (d ? new Date(d).toLocaleString('pt-PT', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }).replace(',', '') : '—');
  const tam = (b) => (Number(b) >= 1048576 ? (Number(b) / 1048576).toLocaleString('pt-PT', { maximumFractionDigits: 1 }) + ' MB' : Math.max(1, Math.round(Number(b) / 1024)) + ' KB');
  const pill = (s) => '<span class="pill ' + s.n + '">' + esc(s.t) + '</span>';
  const ORIG = { diaria: 'Automática', pedido: 'Pedida aqui', drive: 'Pedida pelo Google Drive' };
  const GAS = 'https://script.google.com/create';

  async function carregar(c) {
    c = c || k(); if (!c || !c.sessao) return;
    try { X.d = await c.rpc('admin_copias'); X.erro = ''; } catch (e) { X.d = null; X.erro = /admin_copias/.test(e.message) ? 'Falta aplicar na base de dados o ficheiro db/2026-12-27-copias-de-seguranca.sql.' : e.message; }
  }
  const sit = () => (X.d && X.d.copias ? CP.situacao(X.d) : null);

  // Aviso no topo da administração (só quando algo está mal).
  const aviso = () => {
    const s = sit(); if (!s) return '';
    const m = s.servidor.n !== 'ok' ? 'Cópias de segurança: ' + s.servidor.t.charAt(0).toLowerCase() + s.servidor.t.slice(1) + '.' : s.drive.n === 'no' ? 'Cópias no Google Drive: ' + s.drive.t.charAt(0).toLowerCase() + s.drive.t.slice(1) + '.' : '';
    return m ? '<div class="banner" id="cop-aviso">' + esc(m) + ' <button class="b s" data-act="adm-tab" data-v="copias">Ver as cópias</button></div>' : '';
  };

  function passos() {
    return '<ol class="cop-passos"><li>Carregue em <button class="b s p" type="button" data-act="cop-copiar">Copiar o programa</button> e abra o <a href="' + GAS + '" target="_blank" rel="noopener">Google Apps Script</a> com a conta Google onde quer guardar as cópias. Use uma conta pessoal: uma conta da escola ou da empresa pode ser encerrada.</li>'
      + '<li>Apague o que lá estiver, cole o programa (Ctrl+V) e guarde (Ctrl+S).</li>'
      + '<li>Na barra de cima, escolha a função <b>instalar</b> e carregue em <b>Executar</b>.</li>'
      + '<li>O Google pede autorização para criar ficheiros no seu Drive. Se avisar que a aplicação não foi validada, abra «Avançadas» e continue: o programa é seu e corre só na sua conta.</li>'
      + '<li>Quando a execução terminar, volte aqui e carregue em <button class="b s" type="button" data-act="cop-verificar">Verificar</button>.</li></ol>'
      + '<details><summary>Ver o programa</summary><p class="mut" style="margin:8px 0">A chave que está no programa só aparece agora e só serve para ler as cópias. Não a partilhe.</p><textarea id="cop-prog" readonly rows="10" style="font-family:monospace;font-size:12px">' + esc(CP.programa(X.d.endereco, X.chave)) + '</textarea></details>';
  }

  function painel() {
    if (X.erro) return box('Cópias de segurança', '', '<p class="neg">' + esc(X.erro) + '</p>');
    const s = sit(); if (!s) return '<p class="mut">A carregar…</p>';
    const v = X.d.drive || {}, e = v.estado || {}, xs = s.prontas, inc = X.ocupado === 'fazer';
    let h = box('Cópias de segurança', 'Uma cópia de todas as contas, unidades e registos a cada 24 horas. Ficam guardadas as últimas 3',
      '<p style="margin:0 0 12px">' + pill(s.servidor) + (s.ultima ? ' Última cópia: <b>' + quando(s.ultima.em) + '</b>, com ' + fmt0.format(s.ultima.registos) + ' registos.' : '') + '</p>'
      + (s.falha ? '<p class="neg" style="margin:0 0 12px">A tentativa de ' + quando(s.falha.em) + ' falhou' + (s.falha.erro ? ': ' + esc(s.falha.erro) : ' a meio') + '. O AgroDR volta a tentar sozinho.</p>' : '')
      + (X.d.agendada ? '' : '<p class="neg" style="margin:0 0 12px">A cópia automática não está marcada no servidor.</p>')
      + (xs.length ? '<table class="stack"><thead><tr><th>Feita em</th><th class="n">Registos</th><th class="n">Unidades</th><th class="n">Contas</th><th class="n">Tamanho</th><th>Origem</th><th>Google Drive</th><th></th></tr></thead><tbody>' + xs.map((c) => '<tr><td class="d" data-l="Feita em">' + quando(c.em) + '</td><td class="n" data-l="Registos">' + fmt0.format(c.registos) + '</td><td class="n" data-l="Unidades">' + fmt0.format((c.resumo || {}).exploracoes || 0) + '</td><td class="n" data-l="Contas">' + fmt0.format((c.resumo || {}).utilizadores || 0) + '</td><td class="n" data-l="Tamanho">' + tam(c.bytes) + '</td><td data-l="Origem">' + esc(ORIG[c.origem] || c.origem) + '</td><td data-l="Google Drive">' + (s.noDrive(c.nome) ? '<span class="pill ok">Guardada</span>' : '<span class="mut">Não</span>') + '</td><td class="n"><button class="b s" data-act="cop-baixar" data-id="' + esc(c.nome) + '">Descarregar</button></td></tr>').join('') + '</tbody></table>' : '')
      + '<div class="row" style="margin-top:14px"><button class="b p" data-act="cop-fazer"' + (inc ? ' disabled' : '') + '>' + (inc ? 'A fazer a cópia…' : 'Fazer cópia agora') + '</button></div>');
    h += box('Google Drive', 'Uma segunda cópia fora do servidor, na sua conta Google, para o caso de o servidor deixar de funcionar',
      !v.ligado ? '<p style="margin:0 0 12px">' + pill(s.drive) + ' Um pequeno programa, na sua conta Google, vem buscar as cópias todos os dias. Guarda as últimas 3 e uma vez cada anexo (faturas, fotografias, análises). O AgroDR não fica com acesso ao seu Drive.</p><button class="b p" data-act="cop-ligar">Ligar ao Google Drive</button>'
        : '<p style="margin:0 0 12px">' + pill(s.drive) + (v.em ? ' Última ida: <b>' + quando(v.em) + '</b>.' + (e.ok ? ' ' + (e.copias || []).length + ((e.copias || []).length === 1 ? ' cópia' : ' cópias') + ' e ' + fmt0.format(e.anexos || 0) + ' de ' + fmt0.format((e.anexos || 0) + (e.faltam || 0)) + ' anexos guardados.' : '') : ' O programa ainda não deu notícias.') + (e.pasta ? ' <a href="' + esc(e.pasta) + '" target="_blank" rel="noopener">Abrir a pasta</a>' : '') + '</p>'
          + (e.erro ? '<p class="neg" style="margin:0 0 12px">' + esc(e.erro) + '</p>' : '')
          + (X.chave ? passos() : !v.em ? '<p class="mut" style="margin:0 0 12px">Se não chegou a instalar o programa, crie uma chave nova para voltar a ver os passos.</p>' : '')
          + '<div class="row" style="margin-top:12px"><button class="b" data-act="cop-ligar" data-troca="1">Criar uma chave nova</button><button class="b d" data-act="cop-desligar">Desligar</button></div>');
    h += box('O que a cópia guarda', '', '<ul class="mut" style="margin:0;padding-left:18px"><li>Contas e perfis, unidades de exploração, equipas e permissões, todos os registos (também os apagados), a rega e a auditoria.</li><li>As palavras-passe não vão na cópia. Depois de uma reposição, cada pessoa escolhe uma nova.</li><li>' + (X.d.anexos === 1 ? 'O anexo (1) é um ficheiro à parte' : 'Os anexos (' + fmt0.format(X.d.anexos || 0) + ') são ficheiros à parte') + ': só ficam em segurança com o Google Drive ligado, uma vez cada.</li><li>Se os dados desaparecerem de repente, a última cópia boa fica guardada até 30 dias, além das 3 mais recentes.</li><li>Para repor tudo num servidor novo, siga o ficheiro <a href="https://github.com/DCR2004/agrodr/blob/main/scripts/repor-copia.mjs" target="_blank" rel="noopener">scripts/repor-copia.mjs</a>.</li></ul>');
    return h;
  }

  const recarregar = async () => { await carregar(); AG.render(); };
  async function criarChave() {
    X.chave = await k().rpc('admin_copia_drive_chave'); await carregar(); AG.render();
  }
  async function copiarPrograma() {
    const t = CP.programa(X.d.endereco, X.chave);
    try { await navigator.clipboard.writeText(t); toast('Programa copiado. Cole-o no Google Apps Script.'); }
    catch (e) { const a = $('#cop-prog'); if (a) { a.closest('details').open = true; a.focus(); a.select(); } toast('Carregue em Ctrl+C para copiar o programa.'); }
  }
  Object.assign(AG.ACTS, {
    'cop-fazer': async () => {
      if (X.ocupado) return; X.ocupado = 'fazer'; AG.render();
      try { const r = await k().funcao('copia', { acao: 'fazer' }); toast('Cópia feita e confirmada (' + tam(r.bytes) + ').'); } catch (e) { toast('Não foi possível: ' + e.message); }
      X.ocupado = ''; await recarregar();
    },
    'cop-baixar': async (b) => { try { const r = await k().funcao('copia', { acao: 'descarregar', nome: b.dataset.id }); if (!r.url) throw new Error('a cópia já não existe'); const a = document.createElement('a'); a.href = r.url + '&download=' + encodeURIComponent(b.dataset.id); a.rel = 'noopener'; document.body.appendChild(a); a.click(); a.remove(); } catch (e) { toast('Não foi possível: ' + e.message); } },
    'cop-ligar': async (b) => {
      if (b.dataset.troca && !(await AGDR.confirmar('Criar uma chave nova?', 'O programa que está na sua conta Google deixa de funcionar até o substituir pelo novo. As cópias que já estão no Drive não se perdem.'))) return;
      try { await criarChave(); } catch (e) { toast('Não foi possível: ' + e.message); }
    },
    'cop-copiar': copiarPrograma,
    'cop-verificar': async () => { await carregar(); const s = sit(); if (s && s.drive.n === 'ok') X.chave = ''; AG.render(); toast(!s ? X.erro : (X.d.drive || {}).em ? (s.drive.n === 'ok' ? 'As cópias já estão no seu Google Drive.' : 'Google Drive: ' + s.drive.t + '.') : 'O programa ainda não deu notícias. Confirme se executou a função «instalar».'); },
    'cop-desligar': async () => { if (!(await AGDR.confirmar('Desligar o Google Drive?', 'As cópias deixam de ir para o seu Drive. As que já lá estão não se apagam.'))) return; try { toast(String(await k().rpc('admin_copia_drive_desligar'))); X.chave = ''; } catch (e) { toast('Não foi possível: ' + e.message); } await recarregar(); },
  });
  const st = document.createElement('style'); st.textContent = '.cop-passos{margin:0 0 14px;padding-left:20px;line-height:1.55}.cop-passos li{margin:0 0 8px}#cop-prog{width:100%}'; document.head.appendChild(st);
  AGDR.copias = { carregar, painel, aviso, mau: () => { const s = sit(); return !!s && (s.servidor.n !== 'ok' || s.drive.n === 'no'); } };
})();
