// Imitação do Google Apps Script (Drive, pedidos HTTP, propriedades, tarefas) para testar o programa das cópias.
import { execFileSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';

export function google() {
  const M = { pastas: new Map(), props: {}, tarefas: [], pedidos: [], registo: [] };
  const it = (xs) => { let i = 0; return { hasNext: () => i < xs.length, next: () => xs[i++] }; };
  const blob = (buf, nome) => ({ _b: buf, _n: nome || '', getBytes: () => [...buf].map((x) => (x > 127 ? x - 256 : x)), setName(n) { this._n = n; return this; } });
  class Ficheiro { constructor(b) { this.b = b._b; this.n = b._n; this.lixo = false; } getName() { return this.n; } getSize() { return this.b.length; } isTrashed() { return this.lixo; } setTrashed(v) { this.lixo = v; return this; } }
  class Pasta {
    constructor(n) { this.n = n; this.id = randomUUID(); this.ps = []; this.fs = []; this.lixo = false; M.pastas.set(this.id, this); }
    getId() { return this.id; } getName() { return this.n; } getUrl() { return 'https://drive.google.com/drive/folders/' + this.id; } isTrashed() { return this.lixo; }
    createFolder(n) { const p = new Pasta(n); this.ps.push(p); return p; } getFoldersByName(n) { return it(this.ps.filter((p) => p.n === n)); }
    createFile(b) { const f = new Ficheiro(b); this.fs.push(f); return f; } getFiles() { return it(this.fs.slice()); }
  }
  const raiz = new Pasta('O meu disco');
  const http = (url, o = {}) => {
    const d = fs.mkdtempSync(path.join(os.tmpdir(), 'gas-')), sai = path.join(d, 'o'), ent = path.join(d, 'i'); fs.writeFileSync(sai, '');
    const a = ['-s', '--noproxy', '*', '-o', sai, '-w', '%{http_code}', '-X', (o.method || 'get').toUpperCase()];
    Object.entries({ ...(o.contentType ? { 'Content-Type': o.contentType } : {}), ...(o.headers || {}) }).forEach(([k, v]) => a.push('-H', k + ': ' + v));
    if (o.payload) { fs.writeFileSync(ent, o.payload); a.push('--data-binary', '@' + ent); }
    const st = Number(execFileSync('curl', [...a, url]).toString()), b = fs.readFileSync(sai); fs.rmSync(d, { recursive: true });
    M.pedidos.push({ url, st, corpo: o.payload || '' });
    if (st >= 400 && !o.muteHttpExceptions) throw new Error('Request failed returned code ' + st);
    return { getResponseCode: () => st, getContentText: () => b.toString('utf8'), getBlob: () => blob(b) };
  };
  M.http = http;
  const tarefa = (f) => { const t = { f, getHandlerFunction: () => f }; const c = { timeBased: () => c, everyDays: (n) => { t.dias = n; return c; }, atHour: (h) => { t.hora = h; return c; }, after: (ms) => { t.daqui = ms; return c; }, create: () => { M.tarefas.push(t); return t; } }; return c; };
  M.ctx = vm.createContext({
    DriveApp: { createFolder: (n) => raiz.createFolder(n), getFolderById: (id) => { if (!M.pastas.has(id)) throw new Error('não existe'); return M.pastas.get(id); } },
    UrlFetchApp: { fetch: (u, o) => M.http(u, o), fetchAll: (rs) => rs.map((r) => M.http(r.url, r)) },
    Utilities: { DigestAlgorithm: { SHA_256: 'sha256' }, computeDigest: (_a, bs) => [...createHash('sha256').update(Buffer.from(bs.map((x) => x & 255))).digest()].map((x) => (x > 127 ? x - 256 : x)) },
    PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => M.props[k] || null, setProperty: (k, v) => { M.props[k] = v; } }) },
    ScriptApp: { getProjectTriggers: () => M.tarefas.slice(), deleteTrigger: (t) => { M.tarefas = M.tarefas.filter((x) => x !== t); }, newTrigger: tarefa },
    LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock: () => {} }) },
    console: { log: (x) => M.registo.push(x), warn: (x) => M.registo.push('aviso: ' + x) },
  });
  M.raiz = raiz;
  M.carregar = (codigo) => vm.runInContext(codigo, M.ctx);
  M.correr = (f) => vm.runInContext(f + '()', M.ctx);
  M.pasta = (...ns) => ns.reduce((p, n) => p && p.ps.find((x) => x.n === n && !x.lixo), raiz);
  M.vivos = (p) => p.fs.filter((f) => !f.lixo).map((f) => f.n).sort();
  return M;
}
