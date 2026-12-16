-- Testes da ligação aos sistemas de rega (correr depois de auth-stub.sql e db/schema.sql).
\set ON_ERROR_STOP 0
\set QUIET 1
insert into auth.users (id, email) values ('11111111-1111-1111-1111-111111111111', 'dono@x.pt'), ('22222222-2222-2222-2222-222222222222', 'leitor@x.pt'), ('33333333-3333-3333-3333-333333333333', 'outro@x.pt') on conflict do nothing;
create temp table r (k text, v text);
grant all on r to public;
set role authenticated; select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
insert into public.exploracoes (nome) values ('Teste rega');
insert into r select 'exp', id::text from public.exploracoes where nome = 'Teste rega';
select public.convidar((select v::uuid from r where k = 'exp'), 'leitor@x.pt', 'leitor');
insert into r select 'cria', public.rega_criar_dispositivo((select v::uuid from r where k = 'exp'), 'RegaDR casa', 'regadr')::text;
select 'T1 criar devolve token' as teste, ((select v from r where k='cria')::jsonb->>'token') like 'rdr_%' as ok;
select 'T2 dono lê o dispositivo (sem o token)' as teste, count(*) = 1 as ok from public.rega_dispositivos where nome = 'RegaDR casa';
reset role;
select 'T3 resumo guardado, não o token' as teste, (select token_hash from public.rega_dispositivos where nome='RegaDR casa') = public.rega_resumo((select v from r where k='cria')::jsonb->>'token') and (select token_hash from public.rega_dispositivos where nome='RegaDR casa') <> ((select v from r where k='cria')::jsonb->>'token') as ok;
set role authenticated; select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
\echo 'T4 (espera erro de permissão): ler token_hash'
select token_hash from public.rega_dispositivos;
reset role;
set role anon;
\echo 'T5 (espera erro de permissão): anónimo lê dispositivos'
select count(*) from public.rega_dispositivos;
\echo 'T6 (espera erro): token errado'
select public.rega_sincronizar('rdr_tokenerradotokenerradotokenerrado');
select 'T7 agente sincroniza com o token' as teste, (public.rega_sincronizar((select v from r where k='cria')::jsonb->>'token', '{"modo":"automatico","em_rega":[]}'::jsonb,
  '[{"tipo":"rega","chave":"e1","quando":"2026-12-16T06:00:00Z","dados":{"setor":"Setor 1","minutos":20}},{"tipo":"rega","chave":"e1","dados":{"setor":"dup"}},{"tipo":"xpto","chave":"e2","dados":{}}]'::jsonb,
  '[]'::jsonb, 'agente 1.0', true, '[{"id":"ab12cd34ef56"}]'::jsonb)->>'ok')::boolean as ok;
reset role;
select 'T8 só 1 evento (duplicado e tipo inválido ignorados)' as teste, count(*) = 1 as ok from public.rega_eventos;
set role authenticated; select set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', false);
select 'T9 leitor vê o estado' as teste, (select estado->>'modo' from public.rega_dispositivos limit 1) = 'automatico' as ok;
\echo 'T10 (espera erro): leitor envia comando'
select public.rega_enviar_comando((select id from public.rega_dispositivos limit 1), jsonb_build_object('acao','parar','d',(select id from public.rega_dispositivos limit 1)::text), repeat('a', 86), 'ab12cd34ef56');
select set_config('request.jwt.claim.sub', '33333333-3333-3333-3333-333333333333', false);
select 'T11 quem não é membro não vê nada' as teste, (select count(*) from public.rega_dispositivos) = 0 and (select count(*) from public.rega_eventos) = 0 as ok;
\echo 'T12 (espera erro): não membro cria dispositivo'
select public.rega_criar_dispositivo((select v::uuid from r where k = 'exp'), 'intruso');
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
\echo 'T13 (espera erro): ação não permitida'
select public.rega_enviar_comando((select id from public.rega_dispositivos limit 1), jsonb_build_object('acao','abrir_setor','d',(select id from public.rega_dispositivos limit 1)::text), repeat('a', 86), 'ab12cd34ef56');
\echo 'T14 (espera erro): pedido para outro dispositivo'
select public.rega_enviar_comando((select id from public.rega_dispositivos limit 1), jsonb_build_object('acao','parar','d','00000000-0000-0000-0000-000000000000'), repeat('a', 86), 'ab12cd34ef56');
insert into r select 'cmd', public.rega_enviar_comando((select id from public.rega_dispositivos limit 1), jsonb_build_object('acao','parar','d',(select id from public.rega_dispositivos limit 1)::text,'n','x1','t',1), repeat('a', 86), 'ab12cd34ef56')::text;
select 'T15 dono envia comando' as teste, (select v from r where k='cmd') is not null as ok;
reset role; set role anon;
insert into r select 'sync2', public.rega_sincronizar((select v from r where k='cria')::jsonb->>'token')::text;
select 'T16 agente recebe o comando assinado' as teste, jsonb_array_length((select v from r where k='sync2')::jsonb->'comandos') = 1 and ((select v from r where k='sync2')::jsonb->'comandos'->0->>'assinatura') = repeat('a', 86) as ok;
select 'T17 não recebe o mesmo comando duas vezes' as teste, jsonb_array_length(public.rega_sincronizar((select v from r where k='cria')::jsonb->>'token')->'comandos') = 0 as ok;
select public.rega_sincronizar((select v from r where k='cria')::jsonb->>'token', null, '[]'::jsonb, jsonb_build_array(jsonb_build_object('id', (select v from r where k='cmd'), 'estado', 'executado', 'resultado', 'Rega parada.')), 'agente 1.0', true);
reset role;
select 'T18 resultado do comando gravado' as teste, (select estado || ':' || resultado from public.rega_comandos limit 1) = 'executado:Rega parada.' as ok;
set role authenticated; select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
select public.rega_enviar_comando((select id from public.rega_dispositivos limit 1), jsonb_build_object('acao','automatico','d',(select id from public.rega_dispositivos limit 1)::text), repeat('a', 86), 'ab12cd34ef56') from generate_series(1, 5);
\echo 'T19 (espera erro): limite de 6 comandos por minuto'
select public.rega_enviar_comando((select id from public.rega_dispositivos limit 1), jsonb_build_object('acao','automatico','d',(select id from public.rega_dispositivos limit 1)::text), repeat('a', 86), 'ab12cd34ef56');
insert into r select 'renova', public.rega_renovar_token((select id from public.rega_dispositivos limit 1))::text;
reset role; set role anon;
\echo 'T20 (espera erro): o token antigo deixa de funcionar'
select public.rega_sincronizar((select v from r where k='cria')::jsonb->>'token');
select 'T21 o token novo funciona e os comandos antigos expiram' as teste, jsonb_array_length(public.rega_sincronizar((select v from r where k='renova')::jsonb->>'token')->'comandos') = 0 as ok;
reset role;
select 'T22 comandos pendentes expiraram ao renovar' as teste, count(*) = 0 as ok from public.rega_comandos where estado in ('pendente', 'entregue');
set role anon;
\echo 'T23 (espera erro): anónimo não cria dispositivos'
select public.rega_criar_dispositivo((select v::uuid from r where k = 'exp'), 'x');
\echo 'T24 (espera erro): estado gigante recusado'
select public.rega_sincronizar((select v from r where k='renova')::jsonb->>'token', jsonb_build_object('x', repeat('a', 70000)));
reset role;
