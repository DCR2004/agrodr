// AgroDR — cópias de segurança: regras e programa do Google Drive (sem ecrã, para poder ser testado).
(function (raiz) {
  const CP = {};
  const H = 3600000;
  const quando = (x) => (x ? new Date(x).getTime() : 0);
  // Situação das cópias no servidor e no Drive. d = resposta de admin_copias().
  CP.situacao = (d) => {
    const agora = quando(d.agora) || Date.now(), xs = (d.copias || []).slice().sort((a, b) => quando(b.em) - quando(a.em));
    const prontas = xs.filter((x) => x.estado === 'pronta'), ult = prontas[0] || null;
    // uma cópia que ficou a meio há mais de 15 minutos também falhou
    const falha = xs.find((x) => (x.estado === 'falhou' || (x.estado === 'a fazer' && agora - quando(x.em) > H / 4)) && (!ult || quando(x.em) > quando(ult.em))) || null;
    const anterior = prontas[1], menos = !!(ult && anterior && Number(anterior.registos) > 2 * Number(ult.registos));
    const servidor = !ult ? { n: 'no', t: falha ? 'A última tentativa falhou' : 'Ainda não há nenhuma cópia' }
      : agora - quando(ult.em) > 32 * H ? { n: 'no', t: 'A última cópia já tem mais de um dia' }
      : menos ? { n: 'av', t: 'A última cópia tem menos de metade dos registos da anterior' }
      : falha ? { n: 'av', t: 'A última tentativa falhou' } : { n: 'ok', t: 'Em dia' };
    const v = d.drive || {}, e = v.estado || {};
    const drive = !v.ligado ? { n: 'av', t: 'Por ligar' }
      : !v.em ? { n: 'av', t: 'À espera da primeira cópia' }
      : e.ok === false ? { n: 'no', t: 'A última cópia falhou' }
      : agora - quando(v.em) > 50 * H ? { n: 'no', t: 'Sem notícias há mais de dois dias' }
      : e.faltam ? { n: 'av', t: 'Faltam ' + e.faltam + (e.faltam === 1 ? ' anexo' : ' anexos') } : { n: 'ok', t: 'Em dia' };
    return { prontas, ultima: ult, falha, servidor, drive, noDrive: (nome) => !!(v.ligado && (e.copias || []).includes(nome)) };
  };

  // Programa que corre na conta Google do administrador (Google Apps Script). A chave só serve para ler as cópias.
  CP.programa = (endereco, chave) => `// AgroDR: guarda as cópias de segurança no seu Google Drive, todos os dias.
// Não partilhe este programa: a chave dá acesso às cópias. Para a trocar, use AgroDR > Administração > Cópias de segurança.
const ENDERECO = ${JSON.stringify(String(endereco))};
const CHAVE = ${JSON.stringify(String(chave))};
const PASTA = 'AgroDR - cópias de segurança';

// Execute esta função uma vez: marca a tarefa diária e faz já a primeira cópia.
function instalar() {
  ScriptApp.getProjectTriggers().forEach((t) => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('copiar').timeBased().everyDays(1).atHour(5).create();
  copiar();
}

function copiar() {
  const tranca = LockService.getScriptLock();
  if (!tranca.tryLock(2000)) return; // já está uma cópia a decorrer
  const inicio = Date.now();
  try {
    const r = pedir({ acao: 'drive' });
    const raiz = pastaRaiz(), pc = subpasta(raiz, 'Cópias'), pa = subpasta(raiz, 'Anexos');

    // 1. cópias: traz as que faltam e confirma a impressão digital de cada uma
    const la = ficheiros(pc);
    r.copias.forEach((c) => {
      if (la[c.nome] && la[c.nome].getSize() === c.bytes) return;
      const b = UrlFetchApp.fetch(c.url).getBlob().setName(c.nome);
      const h = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, b.getBytes()).map((x) => ('0' + (x & 255).toString(16)).slice(-2)).join('');
      if (h !== c.sha256) throw new Error('A cópia ' + c.nome + ' chegou estragada.');
      la[c.nome] = pc.createFile(b);
    });
    // 2. apaga as antigas (vão para o lixo do Drive), mas nunca deixa menos de 3
    const ficam = r.copias.map((c) => c.nome);
    const nomes = Object.keys(la).filter((n) => n.indexOf('agrodr-copia-') === 0).sort();
    let quantas = nomes.length;
    nomes.forEach((n) => { if (ficam.indexOf(n) < 0 && quantas > 3) { la[n].setTrashed(true); delete la[n]; quantas--; } });

    // 3. anexos: cada ficheiro guarda-se uma vez, numa pasta por unidade de exploração
    const pastas = {}, novos = [];
    r.anexos.forEach((a) => {
      const i = a.caminho.indexOf('/'), dir = i < 0 ? 'outros' : a.caminho.slice(0, i), nome = a.caminho.slice(i + 1);
      const p = pastas[dir] || (pastas[dir] = (() => { const d = subpasta(pa, dir); return { d: d, f: ficheiros(d) }; })());
      const f = p.f[nome];
      if (!f || (a.bytes && f.getSize() !== a.bytes)) novos.push({ caminho: a.caminho, nome: nome, pasta: p, velho: f });
    });
    let faltam = novos.length, falhou = '';
    for (let i = 0; i < novos.length && Date.now() - inicio < 240000; i += 10) { // o Google dá 6 minutos a cada execução
      const lote = novos.slice(i, i + 10), url = {};
      pedir({ acao: 'anexos', caminhos: lote.map((x) => x.caminho) }).anexos.forEach((x) => { url[x.caminho] = x.url; });
      const vai = lote.filter((x) => { if (!url[x.caminho]) falhou = 'Anexo por copiar: ' + x.caminho; return url[x.caminho]; });
      UrlFetchApp.fetchAll(vai.map((x) => ({ url: url[x.caminho], muteHttpExceptions: true }))).forEach((q, j) => {
        if (q.getResponseCode() !== 200) { falhou = 'Anexo por copiar: ' + vai[j].caminho; return; }
        vai[j].pasta.d.createFile(q.getBlob().setName(vai[j].nome));
        if (vai[j].velho) vai[j].velho.setTrashed(true);
        faltam--;
      });
    }
    // se o tempo não chegou, continua daqui a um minuto
    ScriptApp.getProjectTriggers().filter((t) => t.getHandlerFunction() === 'continuar').forEach((t) => ScriptApp.deleteTrigger(t));
    if (faltam > 0 && !falhou) ScriptApp.newTrigger('continuar').timeBased().after(60000).create();

    pedir({ acao: 'drive_estado', estado: { ok: true, copias: Object.keys(la).filter((n) => ficam.indexOf(n) >= 0), anexos: r.anexos.length - faltam, faltam: faltam, erro: falhou, pasta: raiz.getUrl() } });
    console.log('Feito: ' + ficam.length + ' cópias e ' + (r.anexos.length - faltam) + ' de ' + r.anexos.length + ' anexos em «' + PASTA + '».');
  } catch (e) {
    try { pedir({ acao: 'drive_estado', estado: { ok: false, erro: String((e && e.message) || e) } }); } catch (x) { console.warn(x); }
    throw e; // o Google avisa-o por e-mail quando a tarefa falha
  } finally { tranca.releaseLock(); }
}
function continuar() { copiar(); }

function pedir(corpo) {
  const r = UrlFetchApp.fetch(ENDERECO, { method: 'post', contentType: 'application/json', headers: { 'x-copia-chave': CHAVE }, payload: JSON.stringify(corpo), muteHttpExceptions: true });
  let j = {}; try { j = JSON.parse(r.getContentText()); } catch (e) { /* resposta que não é do AgroDR */ }
  if (r.getResponseCode() !== 200) throw new Error(j.erro || 'O AgroDR respondeu ' + r.getResponseCode() + '.');
  return j;
}
function pastaRaiz() { // guarda a identificação da pasta, para poder mudar-lhe o nome ou o sítio
  const g = PropertiesService.getScriptProperties(), id = g.getProperty('pasta');
  if (id) { try { const p = DriveApp.getFolderById(id); if (!p.isTrashed()) return p; } catch (e) { /* foi apagada: cria outra */ } }
  const p = DriveApp.createFolder(PASTA); g.setProperty('pasta', p.getId()); return p;
}
function subpasta(p, nome) { const xs = p.getFoldersByName(nome); while (xs.hasNext()) { const x = xs.next(); if (!x.isTrashed()) return x; } return p.createFolder(nome); }
function ficheiros(p) { const m = {}, xs = p.getFiles(); while (xs.hasNext()) { const f = xs.next(); if (!f.isTrashed()) m[f.getName()] = f; } return m; }
`;

  if (typeof module !== 'undefined' && module.exports) module.exports = CP; else raiz.CP = CP;
})(typeof window !== 'undefined' ? window : globalThis);
