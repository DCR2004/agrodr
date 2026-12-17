-- Testes dos utilizadores, perfis, auditoria e administração (correr depois de auth-stub.sql e db/schema.sql).
\set ON_ERROR_STOP 0
\set QUIET 1
insert into auth.users (id, email, raw_user_meta_data) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'admin@x.pt', '{"nome":"Ana","apelido":"Admin","termos":true}'),
  ('aaaaaaaa-0000-0000-0000-000000000002', 'produtor@x.pt', '{"nome":"Rui","telefone":"912345678"}'),
  ('aaaaaaaa-0000-0000-0000-000000000003', 'tecnico@x.pt', '{}') on conflict do nothing;
insert into auth.sessions (user_id) values ('aaaaaaaa-0000-0000-0000-000000000002');
insert into auth.refresh_tokens (user_id, token) values ('aaaaaaaa-0000-0000-0000-000000000002', 't');
select 'U1 o perfil nasce com a conta (nome e telefone do registo)' as teste, (select nome = 'Rui' and telefone = '912345678' from public.perfis where user_id = 'aaaaaaaa-0000-0000-0000-000000000002') as ok;
select 'U2 aceitação dos termos guardada' as teste, (select aceitou_termos_em is not null from public.perfis where user_id = 'aaaaaaaa-0000-0000-0000-000000000001') as ok;
-- o produtor vê e muda só o seu perfil
set role authenticated; select set_config('request.jwt.claim.sub', 'aaaaaaaa-0000-0000-0000-000000000002', false);
select 'U3 cada um só vê o seu perfil' as teste, (select count(*) from public.perfis) = 1 as ok;
update public.perfis set localidade = 'Vila Verde', empresa = 'Quinta do Rui', empresa_nif = '501964843' where user_id = 'aaaaaaaa-0000-0000-0000-000000000002';
update public.perfis set nome = 'Intruso' where user_id = 'aaaaaaaa-0000-0000-0000-000000000003';
\echo 'U4 (espera erro de permissão): o próprio não se reativa nem muda trocar_senha'
update public.perfis set ativo = true, trocar_senha = false where user_id = 'aaaaaaaa-0000-0000-0000-000000000002';
\echo 'U5 (espera erro): NIF inválido'
update public.perfis set empresa_nif = 'abc' where user_id = 'aaaaaaaa-0000-0000-0000-000000000002';
select 'U6 meu_perfil devolve o perfil e as explorações' as teste, (public.meu_perfil()->>'empresa') = 'Quinta do Rui' and (public.meu_perfil()->>'admin')::boolean = false as ok;
insert into public.exploracoes (nome) values ('Quinta do Rui');
\echo 'U7 (espera erro): quem não é administrador não lista utilizadores'
select * from public.admin_utilizadores();
reset role;
select 'U8 a alteração ao perfil de outro não passou' as teste, (select nome from public.perfis where user_id = 'aaaaaaaa-0000-0000-0000-000000000003') is null as ok;
-- administrador
set role authenticated; select set_config('request.jwt.claim.sub', 'aaaaaaaa-0000-0000-0000-000000000001', false);
select public.reclamar_admin();
select 'U9 o administrador vê todos os perfis e explorações' as teste, (select count(*) from public.admin_utilizadores()) = 3 and (select perfil->>'empresa' from public.admin_utilizadores() where email = 'produtor@x.pt') = 'Quinta do Rui' as ok;
select public.admin_perfil('aaaaaaaa-0000-0000-0000-000000000003', '{"nome":"Tiago","telefone":"961111111","ativo":false,"email":"x@y"}');
reset role;
select 'U10 o administrador corrige o perfil (só os campos do perfil)' as teste, (select nome = 'Tiago' and ativo and email = 'tecnico@x.pt' from public.perfis where user_id = 'aaaaaaaa-0000-0000-0000-000000000003') as ok;
set role authenticated; select set_config('request.jwt.claim.sub', 'aaaaaaaa-0000-0000-0000-000000000001', false);
select public.admin_senha_temporaria('aaaaaaaa-0000-0000-0000-000000000002', 'Temporaria2026');
\echo 'U11 (espera erro): palavra-passe temporária fraca'
select public.admin_senha_temporaria('aaaaaaaa-0000-0000-0000-000000000002', 'curta');
reset role;
select 'U12 a palavra-passe fica cifrada (bcrypt), obriga a mudar e fecha as sessões' as teste,
  (select encrypted_password like '$2%' and encrypted_password = crypt('Temporaria2026', encrypted_password) from auth.users where id = 'aaaaaaaa-0000-0000-0000-000000000002')
  and (select trocar_senha from public.perfis where user_id = 'aaaaaaaa-0000-0000-0000-000000000002')
  and not exists (select 1 from auth.sessions where user_id = 'aaaaaaaa-0000-0000-0000-000000000002')
  and not exists (select 1 from auth.refresh_tokens where user_id = 'aaaaaaaa-0000-0000-0000-000000000002') as ok;
set role authenticated; select set_config('request.jwt.claim.sub', 'aaaaaaaa-0000-0000-0000-000000000001', false);
select public.registar_apoio((select id from public.exploracoes where nome = 'Quinta do Rui'));
select public.admin_suspender('aaaaaaaa-0000-0000-0000-000000000002', true);
\echo 'U13 (espera erro): o administrador não se suspende a si próprio'
select public.admin_suspender('aaaaaaaa-0000-0000-0000-000000000001', true);
select 'U14 estado do sistema' as teste, (public.admin_sistema()->>'utilizadores')::int = 3 and (public.admin_sistema()->>'suspensos')::int = 1 as ok;
select 'U15 auditoria regista as ações do administrador' as teste, (select count(*) from public.admin_auditoria(50) where acao in ('palavra-passe temporária definida', 'modo de apoio', 'conta suspensa', 'perfil alterado pelo administrador')) = 4 as ok;
reset role;
select 'U16 suspensa: banida no Supabase Auth' as teste, (select banned_until > now() from auth.users where id = 'aaaaaaaa-0000-0000-0000-000000000002') as ok;
-- conta suspensa não vê dados, mesmo com sessão aberta
set role authenticated; select set_config('request.jwt.claim.sub', 'aaaaaaaa-0000-0000-0000-000000000002', false);
select 'U17 conta suspensa deixa de ver a sua exploração' as teste, (select count(*) from public.exploracoes where nome = 'Quinta do Rui') = 0 and not public.conta_ativa() as ok;
reset role;
set role authenticated; select set_config('request.jwt.claim.sub', 'aaaaaaaa-0000-0000-0000-000000000001', false);
select public.admin_suspender('aaaaaaaa-0000-0000-0000-000000000002', false);
reset role;
set role authenticated; select set_config('request.jwt.claim.sub', 'aaaaaaaa-0000-0000-0000-000000000002', false);
select 'U18 o dono vê na auditoria o modo de apoio na sua exploração' as teste, (select count(*) from public.auditoria where acao = 'modo de apoio') = 1 as ok;
\echo 'U19 (espera erro de permissão): ninguém escreve na auditoria diretamente'
insert into public.auditoria (acao) values ('falsa');
\echo 'U20 (espera erro de permissão): auditar não é chamável'
select public.auditar('falsa');
select public.convidar((select id from public.exploracoes where nome = 'Quinta do Rui'), 'tecnico@x.pt', 'editor');
select 'U21 equipa com nomes e papéis' as teste, (select count(*) from public.equipa((select id from public.exploracoes where nome = 'Quinta do Rui')) where nome = 'Tiago' and papel = 'editor') = 1 as ok;
\echo 'U22 (espera erro): não fica sem dono'
select public.equipa_papel((select id from public.exploracoes where nome = 'Quinta do Rui'), 'aaaaaaaa-0000-0000-0000-000000000002', 'editor');
select public.equipa_papel((select id from public.exploracoes where nome = 'Quinta do Rui'), 'aaaaaaaa-0000-0000-0000-000000000003', 'dono');
\echo 'U23 (espera erro): apagar a conta pede o e-mail'
select public.apagar_minha_conta('errado');
select public.apagar_minha_conta('produtor@x.pt');
reset role;
select 'U24 apagar a conta passa a exploração ao outro dono' as teste, (select criado_por = 'aaaaaaaa-0000-0000-0000-000000000003' from public.exploracoes where nome = 'Quinta do Rui')
  and not exists (select 1 from auth.users where id = 'aaaaaaaa-0000-0000-0000-000000000002') as ok;
