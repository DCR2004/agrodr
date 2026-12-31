// Avisos com o AgroDR fechado: a função do servidor, com o db/schema.sql verdadeiro e aparelhos de ensaio (precisa do PostgreSQL).
// Corre dentro do e2e.mjs ou sozinho: node tests/avisos.mjs
import { join, dirname } from 'node:path';
import { servidorFalso } from './apoio/servidor-falso.mjs';
import { funcaoAvisos, aparelho } from './apoio/funcao-avisos.mjs';
const raiz = join(dirname(new URL(import.meta.url).pathname), '..');

export async function avisosServidor(ok) {
  const F = await servidorFalso(); try {
    const X = funcaoAvisos(raiz, F), ana = await F.conta('ana@x.pt', 'Pomar-1', {}), rui = await F.conta('rui@x.pt', 'Pomar-1', {}), sA = await F.sessao('ana@x.pt'), sR = await F.sessao('rui@x.pt'), A = { authorization: 'Bearer ' + sA.access_token }, R = { authorization: 'Bearer ' + sR.access_token };
    const u = async (n, d) => (await F.sql(`insert into exploracoes(nome, criado_por) values ('${n}', '${d}') returning id`)).trim(), E1 = await u('Quinta Nova', ana), E2 = await u('Vinha', ana);
    const rpc = async (h, n, b) => { const r = await F.pedir('POST', '/rest/v1/rpc/' + n, h, JSON.stringify(b || {})); return { st: r.status, j: r.body ? JSON.parse(r.body) : null }; }, hoje = (await F.sql(`select (now() at time zone 'Europe/Lisbon')::date`)).trim();
    const c1 = await X.chamar({ acao: 'chave' }, A), c2 = await X.chamar({ acao: 'chave' }, R); ok(c1.st === 200 && c1.j.chave === c2.j.chave && Buffer.from(c1.j.chave, 'base64url').length === 65, 'avisos: a chave pública é criada uma vez e é a mesma para todos'); ok((await X.chamar({ acao: 'chave' })).st === 401 && (await X.chamar({ acao: 'chave' }, { authorization: 'Bearer ' + 'x'.repeat(60) })).st === 401, 'avisos: sem sessão não responde');
    const t = await aparelho('https://fcm.googleapis.com/fcm/send/telemovel-da-ana-123'), pc = await aparelho('https://updates.push.services.mozilla.com/wpush/v2/computador-da-ana'), alheio = await aparelho('https://web.push.apple.com/iphone-do-rui-123456'); X.aparelhos.push(t, pc, alheio);
    const liga = (h, a, nivel) => rpc(h, 'avisos_ligar', { p_endereco: a.endereco, p_p256dh: a.p256dh, p_auth: a.auth, p_nome: 'Ensaio', p_hora: 0, p_fuso: 'Europe/Lisbon', p_nivel: nivel });
    await liga(A, t, 'todos'); await liga(A, pc, 'urgentes'); await liga(R, alheio, 'todos');
    const te = await X.chamar({ acao: 'teste', endereco: t.endereco, p256dh: t.p256dh, auth: t.auth, texto: 'Olá, São João' }, A); ok(te.st === 200 && t.recebidos[0].texto === 'Olá, São João' && !X.problemas.length, 'avisos: o de teste chega cifrado, com a assinatura certa ' + X.problemas.join()); ok((await X.chamar({ acao: 'teste', endereco: alheio.endereco, p256dh: alheio.p256dh, auth: alheio.auth }, A)).st === 400 && !alheio.recebidos.length, 'avisos: ninguém envia para o aparelho de outra pessoa');
    await rpc(A, 'avisos_guardar', { p_exp: E1, p_dias: [{ dia: hoje, avisos: [{ t: 'A inspeção do pulverizador acaba em 10 dias.', n: 'aviso' }, { t: 'Lembrete', n: 'info' }] }] }); await rpc(A, 'avisos_guardar', { p_exp: E2, p_dias: [{ dia: hoje, avisos: [{ t: 'Stock de Cobre abaixo do mínimo.', n: 'erro' }] }] });
    ok((await X.pedirHora()).j.enviados === 0, 'avisos: ligado depois da hora, começa no dia seguinte'); await F.sql('update avisos_aparelhos set ultimo_dia = null'); ok((await X.chamar({ acao: 'enviar' }, { 'x-avisos-chave': 'inventada'.repeat(8) })).st === 401, 'avisos: só o servidor manda enviar');
    t.recebidos.length = 0; const r = await X.pedirHora(); ok(r.j.enviados === 2 && !alheio.recebidos.length, 'avisos: entrega a cada aparelho o que é da sua conta ' + JSON.stringify(r.j)); const m = t.recebidos[0]; ok(m.titulo === 'AgroDR (3)' && /^• Vinha: Stock de Cobre/.test(m.texto) && m.url === '#alertas', 'avisos: várias unidades num só, o mais grave primeiro'); ok(pc.recebidos[0].titulo === 'AgroDR (2)' && !/Lembrete/.test(pc.recebidos[0].texto), 'avisos: «só os que pedem atenção» deixa os lembretes de fora'); ok((await X.pedirHora()).j.enviados === 0, 'avisos: cada aparelho recebe uma vez por dia');
    await F.sql('update avisos_aparelhos set ultimo_dia = null'); t.responde = 410; pc.responde = 503; const f = await X.pedirHora(), n = await F.sql(`select string_agg(nome || falhas, ',') from avisos_aparelhos where user_id = '${ana}'`); ok(f.j.fora === 1 && f.j.falhas === 1 && n === 'Ensaio1', 'avisos: um aparelho que já não existe sai da lista e uma falha tenta-se outra vez'); pc.responde = 201; ok((await X.pedirHora()).j.enviados === 1, 'avisos: a nova tentativa chega');
    ok((await F.sql('select avisos_pedir()')) !== 'pedido', 'avisos: sem nada por enviar, o servidor não faz pedidos');
  } finally { await F.fechar(); }
}
if (process.argv[1] && process.argv[1].endsWith('avisos.mjs')) { let mau = 0; await avisosServidor((c, t) => { if (!c) mau++; console.log((c ? '  ✓ ' : '  ✗ ') + t); }); process.exit(mau ? 1 : 0); }
