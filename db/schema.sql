-- AgroGestor — base de dados PostgreSQL (Supabase)
-- Correr uma vez no «SQL Editor» do projeto Supabase. Pode voltar a correr: não apaga dados.
--
-- Modelo: cada exploração tem membros (dono, editor, leitor). Todos os registos da aplicação
-- (subparcelas, atividades, produtos, compras, vendas, custos…) ficam na tabela «registos»,
-- uma linha por registo, com os campos em JSON. As vistas v_* dão tabelas com colunas para
-- consultas e relatórios em SQL. A segurança por linha (RLS) garante que cada utilizador só vê
-- as explorações de que é membro.

create extension if not exists pgcrypto;

create table if not exists public.exploracoes (
  id uuid primary key default gen_random_uuid(),
  nome text not null check (length(nome) between 1 and 120),
  criado_em timestamptz not null default now(),
  criado_por uuid not null default auth.uid() references auth.users (id) on delete cascade
);

create table if not exists public.membros (
  exploracao_id uuid not null references public.exploracoes (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  email text,
  papel text not null default 'editor' check (papel in ('dono', 'editor', 'leitor')),
  criado_em timestamptz not null default now(),
  primary key (exploracao_id, user_id)
);

create table if not exists public.registos (
  exploracao_id uuid not null references public.exploracoes (id) on delete cascade,
  colecao text not null check (colecao ~ '^[a-z]{2,12}$'),
  id text not null check (length(id) between 1 and 120),
  dados jsonb not null default '{}'::jsonb,
  atualizado timestamptz not null default now(),
  apagado boolean not null default false,
  alterado_por uuid default auth.uid(),
  servidor_em timestamptz not null default clock_timestamp(),
  primary key (exploracao_id, colecao, id)
);
create index if not exists registos_sync on public.registos (exploracao_id, servidor_em);
create index if not exists registos_colecao on public.registos (exploracao_id, colecao) where not apagado;

-- Funções de permissão (security definer para não entrar em ciclo com a RLS de «membros»).
-- Administradores: gerem toda a base de dados (utilizadores, explorações e registos).
create table if not exists public.admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  criado_em timestamptz not null default now()
);
create or replace function public.e_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admins a where a.user_id = auth.uid());
$$;

create or replace function public.e_membro(exp uuid, escrita boolean default false)
returns boolean language sql stable security definer set search_path = public as $$
  select public.e_admin() or exists (select 1 from public.membros m where m.exploracao_id = exp and m.user_id = auth.uid()
                 and (not escrita or m.papel in ('dono', 'editor')));
$$;
create or replace function public.e_dono(exp uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.e_admin() or exists (select 1 from public.membros m where m.exploracao_id = exp and m.user_id = auth.uid() and m.papel = 'dono');
$$;

create or replace function public.uuid_ou_nulo(t text) returns uuid language sql immutable as $$
  select case when t ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then t::uuid end;
$$;
grant execute on function public.uuid_ou_nulo(text) to authenticated;

-- Quem cria a exploração fica dono dela.
create or replace function public.exploracao_criada()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.membros (exploracao_id, user_id, email, papel)
  values (new.id, new.criado_por, (select email from auth.users where id = new.criado_por), 'dono')
  on conflict do nothing;
  return new;
end $$;
drop trigger if exists exploracao_criada on public.exploracoes;
create trigger exploracao_criada after insert on public.exploracoes for each row execute function public.exploracao_criada();

-- Vence a alteração mais recente; o servidor marca a hora a que recebeu cada linha.
create or replace function public.registo_antes()
returns trigger language plpgsql set search_path = public as $$
begin
  if tg_op = 'UPDATE' and old.atualizado > new.atualizado then
    return null; -- alteração mais antiga do que a guardada: ignora
  end if;
  new.servidor_em := clock_timestamp();
  new.alterado_por := auth.uid();
  return new;
end $$;
drop trigger if exists registo_antes on public.registos;
create trigger registo_antes before insert or update on public.registos for each row execute function public.registo_antes();

-- Convidar outra pessoa (que já tenha conta) para uma exploração.
create or replace function public.convidar(exp uuid, email_convidado text, papel_convidado text default 'editor')
returns text language plpgsql security definer set search_path = public as $$
declare u uuid;
begin
  if not public.e_dono(exp) then raise exception 'Só o proprietário da exploração pode convidar.'; end if;
  if papel_convidado not in ('dono', 'editor', 'leitor') then raise exception 'Papel inválido.'; end if;
  select id into u from auth.users where lower(email) = lower(email_convidado);
  if u is null then return 'Essa pessoa ainda não tem conta: peça-lhe que se registe na aplicação e volte a convidar.'; end if;
  insert into public.membros (exploracao_id, user_id, email, papel) values (exp, u, lower(email_convidado), papel_convidado)
  on conflict (exploracao_id, user_id) do update set papel = excluded.papel;
  return 'Convite feito.';
end $$;
revoke all on function public.convidar(uuid, text, text) from public, anon;
grant execute on function public.convidar(uuid, text, text) to authenticated;

-- Segurança por linha.
alter table public.exploracoes enable row level security;
alter table public.membros enable row level security;
alter table public.registos enable row level security;

drop policy if exists exp_ler on public.exploracoes;
create policy exp_ler on public.exploracoes for select to authenticated using (public.e_membro(id) or criado_por = auth.uid());
drop policy if exists exp_criar on public.exploracoes;
create policy exp_criar on public.exploracoes for insert to authenticated with check (criado_por = auth.uid());
drop policy if exists exp_mudar on public.exploracoes;
create policy exp_mudar on public.exploracoes for update to authenticated using (public.e_dono(id)) with check (public.e_dono(id));
drop policy if exists exp_apagar on public.exploracoes;
create policy exp_apagar on public.exploracoes for delete to authenticated using (public.e_dono(id));

drop policy if exists mem_ler on public.membros;
create policy mem_ler on public.membros for select to authenticated using (public.e_membro(exploracao_id));
drop policy if exists mem_apagar on public.membros;
create policy mem_apagar on public.membros for delete to authenticated using (public.e_dono(exploracao_id) or user_id = auth.uid());

drop policy if exists reg_ler on public.registos;
create policy reg_ler on public.registos for select to authenticated using (public.e_membro(exploracao_id));
drop policy if exists reg_criar on public.registos;
create policy reg_criar on public.registos for insert to authenticated with check (public.e_membro(exploracao_id, true));
drop policy if exists reg_mudar on public.registos;
create policy reg_mudar on public.registos for update to authenticated using (public.e_membro(exploracao_id, true)) with check (public.e_membro(exploracao_id, true));

grant usage on schema public to authenticated;
grant select, insert, update, delete on public.exploracoes, public.membros, public.registos to authenticated;
grant execute on function public.e_membro(uuid, boolean), public.e_dono(uuid) to authenticated;
revoke all on public.exploracoes, public.membros, public.registos from anon;

-- Conversão segura de texto para número (vírgula ou ponto decimal).
create or replace function public.num(t text) returns numeric language sql immutable as $$
  select case when replace(t, ',', '.') ~ '^\s*-?[0-9]+(\.[0-9]+)?\s*$' then replace(t, ',', '.')::numeric end;
$$;
create or replace function public.dia(t text) returns date language sql immutable as $$
  select case when t ~ '^\d{4}-\d{2}-\d{2}' then left(t, 10)::date end;
$$;

-- Vistas com colunas (respeitam a RLS de quem consulta).
create or replace view public.v_subparcelas with (security_invoker = true) as
  select exploracao_id, id, dados->>'nome' as nome, dados->>'parcela' as parcela, dados->>'cultura' as cultura,
         dados->>'variedade' as variedade, dados->>'grupo' as grupo, num(dados->>'area_ha') as area_ha,
         num(dados->>'plantas') as plantas, dados->>'parcelario' as parcelario, dados->>'cultura_sifito' as cultura_sifito, atualizado
  from public.registos where colecao = 'sub' and not apagado;

create or replace view public.v_produtos with (security_invoker = true) as
  select exploracao_id, id, dados->>'nome' as nome, dados->>'tipo' as tipo, dados->>'unidade' as unidade,
         dados->>'substancia' as substancia, dados->>'num_aut' as num_autorizacao, num(dados->>'is_dias') as is_dias,
         num(dados->>'dose_max_ha') as dose_max_ha, num(dados->>'max_apl') as max_aplicacoes, dados->>'sifito_k' as sifito, atualizado
  from public.registos where colecao = 'prod' and not apagado;

create or replace view public.v_atividades with (security_invoker = true) as
  select exploracao_id, id, dia(dados->>'data') as data, dados->>'tipo' as tipo, dados->>'operacao' as operacao,
         array(select jsonb_array_elements_text(coalesce(dados->'subs', '[]'::jsonb))) as subparcelas,
         num(dados->>'kg') as kg, dados->>'fruta' as fruta, dados->>'lote' as lote, num(dados->>'calda') as calda,
         dados->>'alvo' as alvo, num(dados->>'servico') as servico, num(dados->>'m3') as agua_m3, num(dados->>'horas_rega') as horas_rega,
         dados->>'notas' as notas, atualizado
  from public.registos where colecao = 'atv' and not apagado;

create or replace view public.v_aplicacoes with (security_invoker = true) as
  select r.exploracao_id, r.id as atividade, dia(r.dados->>'data') as data, r.dados->>'tipo' as tipo,
         l->>'p' as produto, num(l->>'q') as quantidade
  from public.registos r cross join lateral jsonb_array_elements(coalesce(r.dados->'prods', '[]'::jsonb)) l
  where r.colecao = 'atv' and not r.apagado;

create or replace view public.v_horas with (security_invoker = true) as
  select r.exploracao_id, r.id as atividade, dia(r.dados->>'data') as data, 'trabalhador' as recurso, l->>'t' as recurso_id, num(l->>'h') as horas
  from public.registos r cross join lateral jsonb_array_elements(coalesce(r.dados->'trab', '[]'::jsonb)) l where r.colecao = 'atv' and not r.apagado
  union all
  select r.exploracao_id, r.id, dia(r.dados->>'data'), 'maquina', l->>'m', num(l->>'h')
  from public.registos r cross join lateral jsonb_array_elements(coalesce(r.dados->'maq', '[]'::jsonb)) l where r.colecao = 'atv' and not r.apagado;

create or replace view public.v_vendas with (security_invoker = true) as
  select exploracao_id, id, dia(dados->>'data') as data, dados->>'doc' as documento, dados->>'cliente' as cliente,
         dados->>'fruta' as fruta, num(dados->>'kg') as kg, num(dados->>'valor') as valor, dados->>'lote' as lote, dados->>'pago' as recebido, atualizado
  from public.registos where colecao = 'venda' and not apagado;

create or replace view public.v_compras with (security_invoker = true) as
  select exploracao_id, id, dia(dados->>'data') as data, dados->>'prod' as produto, num(dados->>'q') as quantidade,
         num(dados->>'valor') as valor, dados->>'fornecedor' as fornecedor, dados->>'lote' as lote, dia(dados->>'validade') as validade, atualizado
  from public.registos where colecao = 'compra' and not apagado;

create or replace view public.v_custos with (security_invoker = true) as
  select exploracao_id, id, colecao, dia(dados->>'data') as data, dados->>'desc' as descricao, dados->>'cat' as categoria,
         num(dados->>'valor') as valor, array(select jsonb_array_elements_text(coalesce(dados->'subs', '[]'::jsonb))) as subparcelas, atualizado
  from public.registos where colecao in ('custo', 'inv', 'receita') and not apagado;

-- Resumo rápido: número de registos por coleção em cada exploração.
create or replace view public.v_resumo with (security_invoker = true) as
  select exploracao_id, colecao, count(*) as registos, max(atualizado) as ultima_alteracao
  from public.registos where not apagado group by exploracao_id, colecao;

grant execute on function public.num(text), public.dia(text) to authenticated;
grant select on public.v_subparcelas, public.v_produtos, public.v_atividades, public.v_aplicacoes, public.v_horas,
  public.v_vendas, public.v_compras, public.v_custos, public.v_resumo to authenticated;

-- Anexos: contentor privado no Supabase Storage. Cada ficheiro fica na pasta da exploração
-- (<id da exploração>/<ficheiro>) e só os membros dessa exploração o podem ler ou gravar.
do $$ begin
  if exists (select 1 from information_schema.schemata where schema_name = 'storage') then
    insert into storage.buckets (id, name, public) values ('anexos', 'anexos', false) on conflict (id) do nothing;
    drop policy if exists anexos_ler on storage.objects;
    create policy anexos_ler on storage.objects for select to authenticated
      using (bucket_id = 'anexos' and public.e_membro(public.uuid_ou_nulo((storage.foldername(name))[1])));
    drop policy if exists anexos_criar on storage.objects;
    create policy anexos_criar on storage.objects for insert to authenticated
      with check (bucket_id = 'anexos' and public.e_membro(public.uuid_ou_nulo((storage.foldername(name))[1]), true));
    drop policy if exists anexos_mudar on storage.objects;
    create policy anexos_mudar on storage.objects for update to authenticated
      using (bucket_id = 'anexos' and public.e_membro(public.uuid_ou_nulo((storage.foldername(name))[1]), true));
    drop policy if exists anexos_apagar on storage.objects;
    create policy anexos_apagar on storage.objects for delete to authenticated
      using (bucket_id = 'anexos' and public.e_membro(public.uuid_ou_nulo((storage.foldername(name))[1]), true));
  end if;
end $$;

-- ---------- Administração ----------
alter table public.admins enable row level security;
drop policy if exists adm_ler on public.admins;
create policy adm_ler on public.admins for select to authenticated using (public.e_admin() or user_id = auth.uid());
grant select on public.admins to authenticated;
grant execute on function public.e_admin() to authenticated;

-- O primeiro utilizador que o pedir fica administrador (só enquanto não houver nenhum).
create or replace function public.reclamar_admin()
returns text language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Entre primeiro na sua conta.'; end if;
  if exists (select 1 from public.admins) then
    if public.e_admin() then return 'Já é administrador.'; end if;
    raise exception 'Já existe um administrador: peça-lhe acesso.';
  end if;
  insert into public.admins (user_id) values (auth.uid());
  return 'É agora o administrador da base de dados.';
end $$;

create or replace function public.ha_admin()
returns boolean language sql stable security definer set search_path = public as $$ select exists (select 1 from public.admins); $$;

create or replace function public.exigir_admin() returns void language plpgsql stable security definer set search_path = public as $$
begin if not public.e_admin() then raise exception 'Só um administrador pode fazer isto.'; end if; end $$;

-- Utilizadores e os seus dados de acesso (as palavras-passe ficam cifradas pelo Supabase Auth e nunca são lidas).
-- (versão completa, com o perfil, mais abaixo)
drop function if exists public.admin_utilizadores();
create or replace function public.admin_utilizadores()
returns table (id uuid, email text, criado_em timestamptz, ultimo_acesso timestamptz, confirmado boolean, admin boolean, exploracoes jsonb)
language plpgsql stable security definer set search_path = public as $$
begin
  perform public.exigir_admin();
  return query
    select u.id, u.email::text, u.created_at, u.last_sign_in_at, u.email_confirmed_at is not null,
           exists (select 1 from public.admins a where a.user_id = u.id),
           coalesce((select jsonb_agg(jsonb_build_object('id', e.id, 'nome', e.nome, 'papel', m.papel) order by e.nome)
                     from public.membros m join public.exploracoes e on e.id = m.exploracao_id where m.user_id = u.id), '[]'::jsonb)
    from auth.users u order by u.created_at;
end $$;

create or replace function public.admin_exploracoes()
returns table (id uuid, nome text, criado_em timestamptz, dono text, membros bigint, registos bigint, ultima_alteracao timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  perform public.exigir_admin();
  return query
    select e.id, e.nome, e.criado_em, (select u.email::text from auth.users u where u.id = e.criado_por),
           (select count(*) from public.membros m where m.exploracao_id = e.id),
           (select count(*) from public.registos r where r.exploracao_id = e.id and not r.apagado),
           (select max(r.atualizado) from public.registos r where r.exploracao_id = e.id)
    from public.exploracoes e order by e.nome;
end $$;

create or replace function public.admin_definir_admin(alvo uuid, sim boolean)
returns text language plpgsql security definer set search_path = public as $$
begin
  perform public.exigir_admin();
  if sim then insert into public.admins (user_id) values (alvo) on conflict do nothing; return 'Administrador acrescentado.'; end if;
  if (select count(*) from public.admins) <= 1 then raise exception 'Tem de ficar pelo menos um administrador.'; end if;
  delete from public.admins where user_id = alvo; return 'Administrador retirado.';
end $$;

create or replace function public.admin_membro(exp uuid, alvo uuid, papel_novo text)
returns text language plpgsql security definer set search_path = public as $$
begin
  perform public.exigir_admin();
  if papel_novo is null or papel_novo = '' then delete from public.membros where exploracao_id = exp and user_id = alvo; return 'Acesso retirado.'; end if;
  if papel_novo not in ('dono', 'editor', 'leitor') then raise exception 'Papel inválido.'; end if;
  insert into public.membros (exploracao_id, user_id, email, papel) values (exp, alvo, (select email from auth.users where id = alvo), papel_novo)
  on conflict (exploracao_id, user_id) do update set papel = excluded.papel;
  return 'Acesso atualizado.';
end $$;

create or replace function public.admin_confirmar(alvo uuid)
returns text language plpgsql security definer set search_path = public, auth as $$
begin
  perform public.exigir_admin();
  update auth.users set email_confirmed_at = coalesce(email_confirmed_at, now()) where id = alvo;
  return 'Conta confirmada.';
end $$;

create or replace function public.admin_apagar_utilizador(alvo uuid)
returns text language plpgsql security definer set search_path = public, auth as $$
begin
  perform public.exigir_admin();
  if alvo = auth.uid() then raise exception 'Não pode apagar a sua própria conta.'; end if;
  delete from auth.users where id = alvo;
  return 'Utilizador apagado.';
end $$;

create or replace function public.admin_apagar_exploracao(exp uuid)
returns text language plpgsql security definer set search_path = public as $$
begin
  perform public.exigir_admin();
  delete from public.exploracoes where id = exp;
  return 'Exploração apagada com todos os registos.';
end $$;

revoke all on function public.reclamar_admin(), public.ha_admin(), public.exigir_admin(), public.admin_utilizadores(), public.admin_exploracoes(),
  public.admin_definir_admin(uuid, boolean), public.admin_membro(uuid, uuid, text), public.admin_confirmar(uuid),
  public.admin_apagar_utilizador(uuid), public.admin_apagar_exploracao(uuid) from public, anon;
grant execute on function public.reclamar_admin(), public.ha_admin(), public.exigir_admin(), public.admin_utilizadores(), public.admin_exploracoes(),
  public.admin_definir_admin(uuid, boolean), public.admin_membro(uuid, uuid, text), public.admin_confirmar(uuid),
  public.admin_apagar_utilizador(uuid), public.admin_apagar_exploracao(uuid) to authenticated;

-- =====================================================================================
-- Sistemas de rega ligados (RegaDR, Agrónic…)
-- Segurança:
--  * o sistema de rega nunca recebe ligações da internet: é o agente no Raspberry que
--    contacta esta base de dados (só saída, HTTPS) com um código próprio (token);
--  * o token só existe no Raspberry: aqui guarda-se apenas o seu resumo SHA-256;
--  * um token só lê e escreve o estado e os eventos do próprio sistema de rega, e só lê os
--    comandos que lhe foram enviados — nunca vê registos, utilizadores ou outras explorações;
--  * cada comando vai assinado (ECDSA P-256) por uma chave que nunca sai do dispositivo de
--    quem o envia; o Raspberry só aceita assinaturas de chaves autorizadas nele próprio,
--    por isso nem quem controlasse esta base de dados conseguiria mandar regar;
--  * só o dono da exploração envia comandos, e só parar, repor automático ou iniciar um
--    programa que já existe; o resto (configuração, senhas, setores) não sai do local.
-- =====================================================================================
create table if not exists public.rega_dispositivos (
  id uuid primary key default gen_random_uuid(),
  exploracao uuid not null references public.exploracoes (id) on delete cascade,
  nome text not null check (length(nome) between 1 and 80),
  tipo text not null default 'regadr' check (tipo in ('regadr', 'agronic', 'outro')),
  token_hash text not null unique,
  comandos boolean not null default false,
  chaves jsonb not null default '[]'::jsonb,
  estado jsonb,
  estado_em timestamptz,
  versao text,
  criado_por uuid default auth.uid(),
  criado_em timestamptz not null default now()
);
create index if not exists rega_dispositivos_exp on public.rega_dispositivos (exploracao);

create table if not exists public.rega_eventos (
  id bigserial primary key,
  dispositivo uuid not null references public.rega_dispositivos (id) on delete cascade,
  exploracao uuid not null references public.exploracoes (id) on delete cascade,
  chave text not null check (length(chave) between 1 and 120),
  tipo text not null check (tipo in ('rega', 'alarme', 'modo', 'fertirrega')),
  dados jsonb not null,
  quando timestamptz not null,
  recebido timestamptz not null default now(),
  unique (dispositivo, chave)
);
create index if not exists rega_eventos_exp on public.rega_eventos (exploracao, id);
-- RegaDR API 2: fertirregas (bases de dados criadas antes de 18-12-2026)
alter table public.rega_eventos drop constraint if exists rega_eventos_tipo_check;
alter table public.rega_eventos add constraint rega_eventos_tipo_check check (tipo in ('rega', 'alarme', 'modo', 'fertirrega'));

create table if not exists public.rega_comandos (
  id uuid primary key default gen_random_uuid(),
  dispositivo uuid not null references public.rega_dispositivos (id) on delete cascade,
  exploracao uuid not null references public.exploracoes (id) on delete cascade,
  pedido jsonb not null,
  assinatura text not null check (length(assinatura) between 40 and 200),
  chave text not null check (length(chave) between 8 and 80),
  criado_por uuid not null default auth.uid(),
  criado_em timestamptz not null default now(),
  estado text not null default 'pendente' check (estado in ('pendente', 'entregue', 'executado', 'recusado', 'expirado')),
  resultado text,
  atualizado timestamptz
);
create index if not exists rega_comandos_disp on public.rega_comandos (dispositivo, estado);

alter table public.rega_dispositivos enable row level security;
alter table public.rega_eventos enable row level security;
alter table public.rega_comandos enable row level security;
-- nada se escreve diretamente nestas tabelas: só pelas funções abaixo
revoke all on public.rega_dispositivos, public.rega_eventos, public.rega_comandos from public, anon, authenticated;
revoke all on sequence public.rega_eventos_id_seq from public, anon, authenticated;
-- o resumo do token nem sequer se lê
grant select (id, exploracao, nome, tipo, comandos, chaves, estado, estado_em, versao, criado_em) on public.rega_dispositivos to authenticated;
grant select on public.rega_eventos, public.rega_comandos to authenticated;
drop policy if exists rd_ler on public.rega_dispositivos;
create policy rd_ler on public.rega_dispositivos for select to authenticated using (public.e_membro(exploracao));
drop policy if exists re_ler on public.rega_eventos;
create policy re_ler on public.rega_eventos for select to authenticated using (public.e_membro(exploracao));
drop policy if exists rc_ler on public.rega_comandos;
create policy rc_ler on public.rega_comandos for select to authenticated using (public.e_membro(exploracao));

create or replace function public.rega_token_novo() returns text language sql volatile set search_path = public, extensions as $$
  select 'rdr_' || rtrim(translate(encode(gen_random_bytes(32), 'base64'), '+/', '-_'), '=');
$$;
create or replace function public.rega_resumo(t text) returns text language sql immutable set search_path = public, extensions as $$
  select encode(digest(coalesce(t, ''), 'sha256'), 'hex');
$$;
revoke all on function public.rega_token_novo(), public.rega_resumo(text) from public, anon, authenticated;

-- Dono da exploração: liga um sistema de rega. Devolve o token UMA vez (só fica o resumo).
create or replace function public.rega_criar_dispositivo(p_exp uuid, p_nome text, p_tipo text default 'regadr')
returns jsonb language plpgsql volatile security definer set search_path = public, extensions as $$
declare t text := public.rega_token_novo(); d uuid;
begin
  if auth.uid() is null or not public.e_dono(p_exp) then raise exception 'Só o proprietário da exploração liga sistemas de rega.'; end if;
  if p_tipo not in ('regadr', 'agronic', 'outro') then raise exception 'Tipo inválido.'; end if;
  if (select count(*) from public.rega_dispositivos where exploracao = p_exp) >= 20 then raise exception 'Máximo de 20 sistemas de rega por exploração.'; end if;
  insert into public.rega_dispositivos (exploracao, nome, tipo, token_hash) values (p_exp, left(trim(p_nome), 80), p_tipo, public.rega_resumo(t)) returning id into d;
  return jsonb_build_object('id', d, 'token', t);
end $$;

-- Dono: novo token (o anterior deixa de funcionar logo) — por exemplo depois de trocar o Raspberry.
create or replace function public.rega_renovar_token(p_disp uuid)
returns jsonb language plpgsql volatile security definer set search_path = public, extensions as $$
declare t text := public.rega_token_novo(); e uuid;
begin
  select exploracao into e from public.rega_dispositivos where id = p_disp;
  if e is null or not public.e_dono(e) then raise exception 'Sem permissão.'; end if;
  update public.rega_dispositivos set token_hash = public.rega_resumo(t), comandos = false where id = p_disp;
  update public.rega_comandos set estado = 'expirado', atualizado = now() where dispositivo = p_disp and estado in ('pendente', 'entregue');
  return jsonb_build_object('id', p_disp, 'token', t);
end $$;

create or replace function public.rega_apagar_dispositivo(p_disp uuid)
returns text language plpgsql volatile security definer set search_path = public as $$
declare e uuid;
begin
  select exploracao into e from public.rega_dispositivos where id = p_disp;
  if e is null or not public.e_dono(e) then raise exception 'Sem permissão.'; end if;
  delete from public.rega_dispositivos where id = p_disp;
  return 'Sistema de rega desligado do AgroDR.';
end $$;

-- Dono: envia um comando assinado; o Raspberry volta a verificar tudo.
--  * RegaDR (API 2, regadr-ligacao/REGADR.md): só gravar e apagar programas de rega (pedidos v 2, até 9000 bytes);
--  * outros sistemas: parar, repor automático, iniciar um programa (até 600 bytes).
create or replace function public.rega_enviar_comando(p_disp uuid, p_pedido jsonb, p_assinatura text, p_chave text)
returns uuid language plpgsql volatile security definer set search_path = public as $$
declare e uuid; c uuid; n int; tp text;
begin
  select exploracao, tipo into e, tp from public.rega_dispositivos where id = p_disp;
  if e is null or auth.uid() is null or not public.e_dono(e) then raise exception 'Só o proprietário da exploração envia comandos ao sistema de rega.'; end if;
  if jsonb_typeof(p_pedido) <> 'object' then raise exception 'Pedido inválido.'; end if;
  if tp = 'regadr' then
    if p_pedido->>'acao' not in ('programa_gravar', 'programa_apagar') then raise exception 'Ação retirada: o AgroDR só gere os programas de rega.'; end if;
    if (p_pedido->>'v') is distinct from '2' or octet_length(p_pedido::text) > 9000 then raise exception 'Pedido inválido.'; end if;
    if coalesce(length(p_pedido->>'programa'), 0) > 80 or coalesce(length(p_pedido->>'versao'), 0) > 20 then raise exception 'Programa inválido.'; end if;
    if p_pedido->>'acao' = 'programa_apagar' and coalesce(length(p_pedido->>'programa'), 0) = 0 then raise exception 'Programa inválido.'; end if;
    if p_pedido->>'acao' = 'programa_gravar' and (jsonb_typeof(p_pedido->'def') is distinct from 'string' or length(p_pedido->>'def') not between 2 and 8000) then raise exception 'Programa sem dados.'; end if;
    -- um pedido de cada vez por programa (o segundo seria recusado pelo painel, porque a versão muda)
    if coalesce(p_pedido->>'programa', '') <> '' and exists (select 1 from public.rega_comandos where dispositivo = p_disp and estado in ('pendente', 'entregue') and pedido->>'programa' = p_pedido->>'programa') then
      raise exception 'Já há um pedido à espera do RegaDR para este programa: espere pelo resultado ou cancele-o.'; end if;
  else
    if octet_length(p_pedido::text) > 600 then raise exception 'Pedido inválido.'; end if;
    if p_pedido->>'acao' not in ('parar', 'automatico', 'programa') then raise exception 'Ação não permitida.'; end if;
    if p_pedido->>'acao' = 'programa' and coalesce(length(p_pedido->>'programa'), 0) not between 1 and 80 then raise exception 'Programa inválido.'; end if;
  end if;
  if (p_pedido->>'d') is distinct from p_disp::text then raise exception 'O pedido não é para este sistema de rega.'; end if;
  select count(*) into n from public.rega_comandos where dispositivo = p_disp and criado_em > now() - interval '1 minute';
  if n >= 6 then raise exception 'Demasiados comandos seguidos: espere um minuto.'; end if;
  insert into public.rega_comandos (dispositivo, exploracao, pedido, assinatura, chave) values (p_disp, e, p_pedido, p_assinatura, p_chave) returning id into c;
  return c;
end $$;

-- Agente do sistema de rega (função pública, protegida pelo token).
-- Envia o estado e os eventos, devolve os resultados dos comandos e recebe os comandos pendentes.
create or replace function public.rega_sincronizar(p_token text, p_estado jsonb default null, p_eventos jsonb default '[]'::jsonb,
  p_resultados jsonb default '[]'::jsonb, p_versao text default null, p_comandos boolean default false, p_chaves jsonb default '[]'::jsonb)
returns jsonb language plpgsql volatile security definer set search_path = public, extensions as $$
declare d public.rega_dispositivos%rowtype; ev jsonb; r jsonb; saida jsonb;
begin
  if p_token is null or length(p_token) < 20 or length(p_token) > 100 then raise exception 'Token inválido.'; end if;
  select * into d from public.rega_dispositivos where token_hash = public.rega_resumo(p_token);
  if d.id is null then raise exception 'Sistema de rega desconhecido ou desligado do AgroDR.'; end if;
  if p_estado is not null and (jsonb_typeof(p_estado) <> 'object' or octet_length(p_estado::text) > 262144) then raise exception 'Estado demasiado grande.'; end if;
  if jsonb_typeof(coalesce(p_eventos, '[]'::jsonb)) <> 'array' or jsonb_array_length(coalesce(p_eventos, '[]'::jsonb)) > 300 then raise exception 'Eventos a mais.'; end if;
  if jsonb_typeof(coalesce(p_resultados, '[]'::jsonb)) <> 'array' or jsonb_array_length(coalesce(p_resultados, '[]'::jsonb)) > 50 then raise exception 'Resultados a mais.'; end if;
  if jsonb_typeof(coalesce(p_chaves, '[]'::jsonb)) <> 'array' or octet_length(coalesce(p_chaves, '[]'::jsonb)::text) > 4000 then raise exception 'Chaves inválidas.'; end if;
  update public.rega_dispositivos set
    estado = case when p_estado is not null then p_estado else estado end,
    estado_em = now(), versao = left(p_versao, 40), comandos = coalesce(p_comandos, false), chaves = coalesce(p_chaves, '[]'::jsonb)
  where id = d.id;
  for ev in select * from jsonb_array_elements(coalesce(p_eventos, '[]'::jsonb)) loop
    continue when jsonb_typeof(ev) <> 'object' or (ev->>'tipo') not in ('rega', 'alarme', 'modo', 'fertirrega') or coalesce(length(ev->>'chave'), 0) not between 1 and 120
      or jsonb_typeof(ev->'dados') <> 'object' or octet_length((ev->'dados')::text) > 4000;
    insert into public.rega_eventos (dispositivo, exploracao, chave, tipo, dados, quando)
    values (d.id, d.exploracao, ev->>'chave', ev->>'tipo', ev->'dados', coalesce((ev->>'quando')::timestamptz, now()))
    on conflict (dispositivo, chave) do nothing;
  end loop;
  for r in select * from jsonb_array_elements(coalesce(p_resultados, '[]'::jsonb)) loop
    continue when jsonb_typeof(r) <> 'object' or (r->>'estado') not in ('executado', 'recusado') or public.uuid_ou_nulo(r->>'id') is null;
    update public.rega_comandos set estado = r->>'estado', resultado = left(r->>'resultado', 300), atualizado = now()
    where id = public.uuid_ou_nulo(r->>'id') and dispositivo = d.id and estado in ('pendente', 'entregue');
  end loop;
  -- os pedidos de programas esperam até 7 dias (o RegaDR está quase sempre sem internet); os outros, 10 minutos
  update public.rega_comandos set estado = 'expirado', atualizado = now()
   where dispositivo = d.id and estado = 'pendente'
     and criado_em < now() - case when pedido->>'acao' in ('programa_gravar', 'programa_apagar') then interval '7 days' else interval '10 minutes' end;
  with p as (
    update public.rega_comandos set estado = 'entregue', atualizado = now()
    where dispositivo = d.id and estado = 'pendente' returning id, pedido, assinatura, chave, criado_em)
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'pedido', pedido, 'assinatura', assinatura, 'chave', chave, 'criado_em', criado_em) order by criado_em), '[]'::jsonb) into saida from p;
  return jsonb_build_object('ok', true, 'dispositivo', d.id, 'agora', (extract(epoch from now()) * 1000)::bigint, 'comandos', saida,
                            'eventos', jsonb_build_array('rega', 'alarme', 'modo', 'fertirrega'));
end $$;

-- Dono: cancela um pedido que ainda está à espera do sistema de rega (passa a expirado).
create or replace function public.rega_cancelar_comando(p_cmd uuid)
returns text language plpgsql volatile security definer set search_path = public as $$
declare e uuid;
begin
  select exploracao into e from public.rega_comandos where id = p_cmd and estado = 'pendente';
  if e is null then raise exception 'Este pedido já não está à espera (já foi entregue ao RegaDR ou terminou).'; end if;
  if auth.uid() is null or not public.e_dono(e) then raise exception 'Só o proprietário da exploração cancela pedidos.'; end if;
  update public.rega_comandos set estado = 'expirado', resultado = 'Cancelado no AgroDR.', atualizado = now() where id = p_cmd and estado = 'pendente';
  return 'Pedido cancelado.';
end $$;
revoke all on function public.rega_cancelar_comando(uuid) from public, anon;
grant execute on function public.rega_cancelar_comando(uuid) to authenticated;

revoke all on function public.rega_criar_dispositivo(uuid, text, text), public.rega_renovar_token(uuid), public.rega_apagar_dispositivo(uuid),
  public.rega_enviar_comando(uuid, jsonb, text, text), public.rega_sincronizar(text, jsonb, jsonb, jsonb, text, boolean, jsonb) from public, anon, authenticated;
grant execute on function public.rega_criar_dispositivo(uuid, text, text), public.rega_renovar_token(uuid), public.rega_apagar_dispositivo(uuid),
  public.rega_enviar_comando(uuid, jsonb, text, text) to authenticated;
grant execute on function public.rega_sincronizar(text, jsonb, jsonb, jsonb, text, boolean, jsonb) to anon, authenticated;

-- =====================================================================================
-- Utilizadores: dados pessoais e da empresa, auditoria e administração (como no Wisecrop)
--  * as palavras-passe ficam só no Supabase Auth, cifradas (bcrypt); ninguém as lê;
--  * cada utilizador vê e altera só o seu perfil; o administrador vê e ajuda todos;
--  * as colunas de controlo (ativo, trocar_senha, e-mail) só mudam por funções do servidor;
--  * tudo o que o administrador faz fica registado na auditoria, que o dono da exploração
--    também pode consultar (sabe quando o apoio entrou nos seus dados).
-- =====================================================================================
create table if not exists public.perfis (
  user_id uuid primary key references auth.users (id) on delete cascade,
  email text,
  nome text, apelido text, telefone text, data_nascimento date, pais text default 'Portugal', localidade text, profissao text, sobre text,
  empresa text, empresa_nif text, nifap text, n_aplicador text, ggn text, morada text, codigo_postal text, empresa_localidade text,
  empresa_telefone text, empresa_email text, site text, categoria text,
  idioma text default 'pt-PT', unid_temp text default '°C', unid_vento text default 'km/h',
  avisos_email boolean not null default true, recomendacoes_email boolean not null default true, convites_email boolean not null default true, novidades_email boolean not null default false,
  aceitou_termos_em timestamptz,
  ativo boolean not null default true,
  trocar_senha boolean not null default false,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

-- Valida os campos (tamanhos, NIF e e-mail) e marca a hora da alteração.
create or replace function public.perfil_antes()
returns trigger language plpgsql set search_path = public as $$
declare k text; v text;
begin
  for k, v in select key, value from jsonb_each_text(to_jsonb(new)) loop
    if v is not null and length(v) > (case when k = 'sobre' then 2000 else 200 end) then raise exception 'O campo % é demasiado longo.', k; end if;
  end loop;
  if coalesce(new.empresa_nif, '') <> '' and new.empresa_nif !~ '^[A-Z]{0,2}[0-9A-Z]{8,12}$' then raise exception 'NIF inválido.'; end if;
  if coalesce(new.empresa_email, '') <> '' and new.empresa_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'E-mail da empresa inválido.'; end if;
  new.atualizado_em := now();
  return new;
end $$;
drop trigger if exists perfil_antes on public.perfis;
create trigger perfil_antes before insert or update on public.perfis for each row execute function public.perfil_antes();

-- Cada conta nova recebe o seu perfil (com o nome e o telefone dados ao criar a conta).
create or replace function public.utilizador_criado()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.perfis (user_id, email, nome, apelido, telefone, aceitou_termos_em)
  values (new.id, new.email, left(nullif(new.raw_user_meta_data->>'nome', ''), 120), left(nullif(new.raw_user_meta_data->>'apelido', ''), 120),
          left(nullif(new.raw_user_meta_data->>'telefone', ''), 40), case when new.raw_user_meta_data ? 'termos' then now() end)
  on conflict (user_id) do nothing;
  return new;
end $$;
create or replace function public.utilizador_mudou()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.email is distinct from old.email then update public.perfis set email = new.email where user_id = new.id; update public.membros set email = new.email where user_id = new.id; end if;
  return new;
end $$;
drop trigger if exists ag_utilizador_criado on auth.users;
create trigger ag_utilizador_criado after insert on auth.users for each row execute function public.utilizador_criado();
drop trigger if exists ag_utilizador_mudou on auth.users;
create trigger ag_utilizador_mudou after update of email on auth.users for each row execute function public.utilizador_mudou();
insert into public.perfis (user_id, email) select id, email from auth.users on conflict (user_id) do nothing;

alter table public.perfis enable row level security;
drop policy if exists perfil_ler on public.perfis;
create policy perfil_ler on public.perfis for select to authenticated using (user_id = auth.uid() or public.e_admin());
drop policy if exists perfil_mudar on public.perfis;
create policy perfil_mudar on public.perfis for update to authenticated using (user_id = auth.uid() or public.e_admin()) with check (user_id = auth.uid() or public.e_admin());
revoke all on public.perfis from anon, authenticated;
grant select on public.perfis to authenticated;
grant update (nome, apelido, telefone, data_nascimento, pais, localidade, profissao, sobre, empresa, empresa_nif, nifap, n_aplicador, ggn, morada,
  codigo_postal, empresa_localidade, empresa_telefone, empresa_email, site, categoria, idioma, unid_temp, unid_vento, avisos_email,
  recomendacoes_email, convites_email, novidades_email, aceitou_termos_em) on public.perfis to authenticated;

-- Conta suspensa pelo administrador: deixa de ver ou gravar dados (mesmo com a sessão ainda aberta).
create or replace function public.conta_ativa()
returns boolean language sql stable security definer set search_path = public as $$
  select not exists (select 1 from public.perfis p where p.user_id = auth.uid() and not p.ativo);
$$;
create or replace function public.e_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select public.conta_ativa() and exists (select 1 from public.admins a where a.user_id = auth.uid());
$$;
create or replace function public.e_membro(exp uuid, escrita boolean default false)
returns boolean language sql stable security definer set search_path = public as $$
  select public.conta_ativa() and (public.e_admin() or exists (select 1 from public.membros m where m.exploracao_id = exp and m.user_id = auth.uid()
                 and (not escrita or m.papel in ('dono', 'editor'))));
$$;
create or replace function public.e_dono(exp uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.conta_ativa() and (public.e_admin() or exists (select 1 from public.membros m where m.exploracao_id = exp and m.user_id = auth.uid() and m.papel = 'dono'));
$$;
grant execute on function public.conta_ativa() to authenticated;
drop policy if exists exp_ler on public.exploracoes;
create policy exp_ler on public.exploracoes for select to authenticated using (public.conta_ativa() and (public.e_membro(id) or criado_por = auth.uid()));
drop policy if exists exp_criar on public.exploracoes;
create policy exp_criar on public.exploracoes for insert to authenticated with check (public.conta_ativa() and criado_por = auth.uid());

-- ---------- Auditoria ----------
create table if not exists public.auditoria (
  id bigint generated always as identity primary key,
  em timestamptz not null default now(),
  quem uuid default auth.uid(),
  quem_email text,
  acao text not null,
  alvo_user uuid,
  alvo_exp uuid,
  detalhe jsonb not null default '{}'::jsonb
);
create index if not exists auditoria_em on public.auditoria (em desc);
alter table public.auditoria enable row level security;
drop policy if exists aud_ler on public.auditoria;
create policy aud_ler on public.auditoria for select to authenticated using (
  public.e_admin() or alvo_user = auth.uid() or quem = auth.uid()
  or (alvo_exp is not null and exists (select 1 from public.membros m where m.exploracao_id = alvo_exp and m.user_id = auth.uid() and m.papel = 'dono')));
revoke all on public.auditoria from anon, authenticated;
grant select on public.auditoria to authenticated;
create or replace function public.auditar(p_acao text, p_user uuid default null, p_exp uuid default null, p_det jsonb default '{}'::jsonb)
returns void language sql security definer set search_path = public as $$
  insert into public.auditoria (quem, quem_email, acao, alvo_user, alvo_exp, detalhe)
  values (auth.uid(), (select email from auth.users where id = auth.uid()), left(p_acao, 60), p_user, p_exp, coalesce(p_det, '{}'::jsonb));
$$;
revoke all on function public.auditar(text, uuid, uuid, jsonb) from public, anon, authenticated;

-- Termina as sessões abertas de uma conta (o Supabase deixa de renovar o acesso).
create or replace function public.terminar_sessoes(alvo uuid)
returns void language plpgsql security definer set search_path = public, auth as $$
begin
  begin delete from auth.refresh_tokens where user_id = alvo::text; exception when undefined_table or undefined_column then null; end;
  begin delete from auth.sessions where user_id = alvo; exception when undefined_table or undefined_column then null; end;
end $$;
revoke all on function public.terminar_sessoes(uuid) from public, anon, authenticated;

-- Antes de apagar uma conta, as explorações que ela criou passam para outro dono (não se perdem).
create or replace function public.passar_exploracoes(alvo uuid)
returns void language sql security definer set search_path = public as $$
  update public.exploracoes e set criado_por = m.user_id
  from (select distinct on (exploracao_id) exploracao_id, user_id from public.membros where papel = 'dono' and user_id <> alvo order by exploracao_id, criado_em) m
  where e.criado_por = alvo and m.exploracao_id = e.id;
$$;
revoke all on function public.passar_exploracoes(uuid) from public, anon, authenticated;

-- ---------- O próprio utilizador ----------
create or replace function public.meu_perfil()
returns jsonb language plpgsql security definer set search_path = public as $$
declare p public.perfis;
begin
  if auth.uid() is null then raise exception 'Entre primeiro na sua conta.'; end if;
  insert into public.perfis (user_id, email) values (auth.uid(), (select email from auth.users where id = auth.uid())) on conflict (user_id) do nothing;
  select * into p from public.perfis where user_id = auth.uid();
  return to_jsonb(p) || jsonb_build_object('admin', public.e_admin(),
    'exploracoes', coalesce((select jsonb_agg(jsonb_build_object('id', e.id, 'nome', e.nome, 'papel', m.papel) order by e.nome)
                             from public.membros m join public.exploracoes e on e.id = m.exploracao_id where m.user_id = auth.uid()), '[]'::jsonb));
end $$;
create or replace function public.senha_trocada()
returns void language plpgsql security definer set search_path = public as $$
begin
  update public.perfis set trocar_senha = false where user_id = auth.uid();
  perform public.auditar('senha alterada pelo próprio', auth.uid());
end $$;
create or replace function public.apagar_minha_conta(confirmacao text)
returns text language plpgsql security definer set search_path = public, auth as $$
declare eu uuid := auth.uid(); mail text;
begin
  if eu is null then raise exception 'Entre primeiro na sua conta.'; end if;
  select email into mail from auth.users where id = eu;
  if lower(coalesce(confirmacao, '')) <> lower(mail) then raise exception 'Escreva o seu e-mail para confirmar.'; end if;
  if exists (select 1 from public.admins where user_id = eu) and (select count(*) from public.admins) <= 1 then raise exception 'É o único administrador: nomeie outro antes de apagar a conta.'; end if;
  perform public.passar_exploracoes(eu);
  perform public.auditar('conta apagada pelo próprio', eu, null, jsonb_build_object('email', mail));
  delete from auth.users where id = eu;
  return 'Conta apagada.';
end $$;
-- Pessoas com acesso a uma exploração (com nome e telefone), para o dono gerir a equipa.
drop function if exists public.equipa(uuid); -- a versão completa, mais abaixo, devolve outras colunas
create or replace function public.equipa(exp uuid)
returns table (user_id uuid, email text, papel text, nome text, telefone text, profissao text, desde timestamptz, ultimo_acesso timestamptz)
language plpgsql stable security definer set search_path = public, auth as $$
begin
  if not public.e_membro(exp) then raise exception 'Sem acesso a esta exploração.'; end if;
  return query select m.user_id, coalesce(u.email::text, m.email), m.papel, trim(coalesce(p.nome, '') || ' ' || coalesce(p.apelido, '')), p.telefone, p.profissao, m.criado_em, u.last_sign_in_at
    from public.membros m left join auth.users u on u.id = m.user_id left join public.perfis p on p.user_id = m.user_id
    where m.exploracao_id = exp order by m.papel, 4;
end $$;
-- O dono muda o papel de alguém da equipa ou retira-lhe o acesso (fica sempre um dono).
create or replace function public.equipa_papel(exp uuid, alvo uuid, papel_novo text)
returns text language plpgsql security definer set search_path = public as $$
begin
  if not public.e_dono(exp) then raise exception 'Só o proprietário da exploração pode mudar a equipa.'; end if;
  if coalesce(papel_novo, '') <> '' and papel_novo not in ('dono', 'editor', 'leitor') then raise exception 'Papel inválido.'; end if;
  if (coalesce(papel_novo, '') <> 'dono') and exists (select 1 from public.membros where exploracao_id = exp and user_id = alvo and papel = 'dono')
     and (select count(*) from public.membros where exploracao_id = exp and papel = 'dono') <= 1 then raise exception 'A exploração tem de ficar com pelo menos um dono.'; end if;
  if coalesce(papel_novo, '') = '' then delete from public.membros where exploracao_id = exp and user_id = alvo;
  else update public.membros set papel = papel_novo where exploracao_id = exp and user_id = alvo; end if;
  perform public.auditar(case when coalesce(papel_novo, '') = '' then 'acesso retirado' else 'papel alterado' end, alvo, exp, jsonb_build_object('papel', papel_novo));
  return case when coalesce(papel_novo, '') = '' then 'Acesso retirado.' else 'Papel alterado.' end;
end $$;

-- ---------- Administrador ----------
drop function if exists public.admin_utilizadores();
create or replace function public.admin_utilizadores()
returns table (id uuid, email text, criado_em timestamptz, ultimo_acesso timestamptz, confirmado boolean, admin boolean, suspenso boolean, trocar_senha boolean, perfil jsonb, exploracoes jsonb)
language plpgsql stable security definer set search_path = public, auth as $$
begin
  perform public.exigir_admin();
  return query
    select u.id, u.email::text, u.created_at, u.last_sign_in_at, u.email_confirmed_at is not null,
           exists (select 1 from public.admins a where a.user_id = u.id),
           coalesce(not p.ativo, false) or coalesce(u.banned_until > now(), false),
           coalesce(p.trocar_senha, false),
           coalesce(to_jsonb(p) - 'user_id', '{}'::jsonb),
           coalesce((select jsonb_agg(jsonb_build_object('id', e.id, 'nome', e.nome, 'papel', m.papel) order by e.nome)
                     from public.membros m join public.exploracoes e on e.id = m.exploracao_id where m.user_id = u.id), '[]'::jsonb)
    from auth.users u left join public.perfis p on p.user_id = u.id order by u.created_at;
end $$;

-- O administrador corrige os dados pessoais de um utilizador (só os campos do perfil).
create or replace function public.admin_perfil(alvo uuid, dados jsonb)
returns text language plpgsql security definer set search_path = public as $$
declare campos text[] := array['nome', 'apelido', 'telefone', 'data_nascimento', 'pais', 'localidade', 'profissao', 'sobre', 'empresa', 'empresa_nif', 'nifap', 'n_aplicador', 'ggn', 'morada',
  'codigo_postal', 'empresa_localidade', 'empresa_telefone', 'empresa_email', 'site', 'categoria', 'idioma', 'unid_temp', 'unid_vento'];
  atual jsonb; novo jsonb;
begin
  perform public.exigir_admin();
  if jsonb_typeof(dados) <> 'object' then raise exception 'Dados inválidos.'; end if;
  insert into public.perfis (user_id, email) values (alvo, (select email from auth.users where id = alvo)) on conflict (user_id) do nothing;
  select to_jsonb(p) into atual from public.perfis p where p.user_id = alvo;
  novo := atual || (select coalesce(jsonb_object_agg(key, case when value = '""'::jsonb then 'null'::jsonb else value end), '{}'::jsonb) from jsonb_each(dados) where key = any(campos));
  update public.perfis p set (nome, apelido, telefone, data_nascimento, pais, localidade, profissao, sobre, empresa, empresa_nif, nifap, n_aplicador, ggn, morada,
      codigo_postal, empresa_localidade, empresa_telefone, empresa_email, site, categoria, idioma, unid_temp, unid_vento)
    = (select r.nome, r.apelido, r.telefone, r.data_nascimento, r.pais, r.localidade, r.profissao, r.sobre, r.empresa, r.empresa_nif, r.nifap, r.n_aplicador, r.ggn, r.morada,
      r.codigo_postal, r.empresa_localidade, r.empresa_telefone, r.empresa_email, r.site, r.categoria, r.idioma, r.unid_temp, r.unid_vento from jsonb_populate_record(null::public.perfis, novo) r)
  where p.user_id = alvo;
  perform public.auditar('perfil alterado pelo administrador', alvo, null, jsonb_build_object('campos', (select jsonb_agg(key) from jsonb_each(dados) where key = any(campos))));
  return 'Dados do utilizador guardados.';
end $$;

-- Suspender ou reativar uma conta: deixa de entrar e perde o acesso aos dados de imediato.
create or replace function public.admin_suspender(alvo uuid, sim boolean)
returns text language plpgsql security definer set search_path = public, auth as $$
begin
  perform public.exigir_admin();
  if alvo = auth.uid() then raise exception 'Não pode suspender a sua própria conta.'; end if;
  insert into public.perfis (user_id, email) values (alvo, (select email from auth.users where id = alvo)) on conflict (user_id) do nothing;
  update public.perfis set ativo = not sim where user_id = alvo;
  update auth.users set banned_until = case when sim then 'infinity'::timestamptz else null end where id = alvo;
  if sim then perform public.terminar_sessoes(alvo); end if;
  perform public.auditar(case when sim then 'conta suspensa' else 'conta reativada' end, alvo);
  return case when sim then 'Conta suspensa: a pessoa já não entra nem vê dados.' else 'Conta reativada.' end;
end $$;

-- Palavra-passe temporária (quando a pessoa não recebe o e-mail): fica cifrada e obriga a mudá-la ao entrar.
create or replace function public.admin_senha_temporaria(alvo uuid, senha text)
returns text language plpgsql security definer set search_path = public, auth, extensions as $$
begin
  perform public.exigir_admin();
  if length(coalesce(senha, '')) < 10 or senha !~ '[A-Za-z]' or senha !~ '[0-9]' then raise exception 'A palavra-passe temporária precisa de pelo menos 10 caracteres, com letras e algarismos.'; end if;
  update auth.users set encrypted_password = crypt(senha, gen_salt('bf', 10)), updated_at = now() where id = alvo;
  if not found then raise exception 'Utilizador não encontrado.'; end if;
  insert into public.perfis (user_id, email) values (alvo, (select email from auth.users where id = alvo)) on conflict (user_id) do nothing;
  update public.perfis set trocar_senha = true where user_id = alvo;
  perform public.terminar_sessoes(alvo);
  perform public.auditar('palavra-passe temporária definida', alvo);
  return 'Palavra-passe temporária definida. A pessoa vai ter de a mudar quando entrar.';
end $$;

create or replace function public.admin_terminar_sessoes(alvo uuid)
returns text language plpgsql security definer set search_path = public as $$
begin
  perform public.exigir_admin();
  perform public.terminar_sessoes(alvo);
  perform public.auditar('sessões terminadas', alvo);
  return 'Sessões terminadas: a pessoa tem de entrar de novo em todos os dispositivos.';
end $$;

-- Entrar numa exploração para ajudar (modo de apoio): fica registado e o dono vê-o na auditoria.
create or replace function public.registar_apoio(exp uuid)
returns text language plpgsql security definer set search_path = public as $$
begin
  perform public.exigir_admin();
  if not exists (select 1 from public.exploracoes where id = exp) then raise exception 'Exploração não encontrada.'; end if;
  perform public.auditar('modo de apoio', null, exp, jsonb_build_object('exploracao', (select nome from public.exploracoes where id = exp)));
  return 'Modo de apoio registado.';
end $$;

create or replace function public.admin_auditoria(limite integer default 200)
returns table (em timestamptz, quem text, acao text, alvo text, exploracao text, detalhe jsonb)
language plpgsql stable security definer set search_path = public, auth as $$
begin
  perform public.exigir_admin();
  return query select a.em, coalesce(a.quem_email, 'sistema'), a.acao, (select u.email::text from auth.users u where u.id = a.alvo_user),
    (select e.nome from public.exploracoes e where e.id = a.alvo_exp), a.detalhe
    from public.auditoria a order by a.em desc limit greatest(1, least(coalesce(limite, 200), 2000));
end $$;

-- Estado do sistema: contas, explorações, registos, anexos e tamanho da base de dados.
create or replace function public.admin_sistema()
returns jsonb language plpgsql stable security definer set search_path = public, auth as $$
declare anx jsonb := '{}'::jsonb;
begin
  perform public.exigir_admin();
  begin select jsonb_build_object('ficheiros', count(*), 'bytes', coalesce(sum((metadata->>'size')::bigint), 0)) into anx from storage.objects where bucket_id = 'anexos';
  exception when others then anx := '{}'::jsonb; end;
  return jsonb_build_object(
    'utilizadores', (select count(*) from auth.users),
    'confirmados', (select count(*) from auth.users where email_confirmed_at is not null),
    'ativos_30d', (select count(*) from auth.users where last_sign_in_at > now() - interval '30 days'),
    'suspensos', (select count(*) from public.perfis where not ativo),
    'admins', (select count(*) from public.admins),
    'exploracoes', (select count(*) from public.exploracoes),
    'registos', (select count(*) from public.registos where not apagado),
    'registos_7d', (select count(*) from public.registos where atualizado > now() - interval '7 days'),
    'apagados', (select count(*) from public.registos where apagado),
    'por_colecao', (select coalesce(jsonb_object_agg(colecao, n), '{}'::jsonb) from (select colecao, count(*) n from public.registos where not apagado group by colecao) x),
    'anexos', anx,
    'rega_dispositivos', (select count(*) from public.rega_dispositivos),
    'tamanho_bd', pg_database_size(current_database()),
    'versao_pg', current_setting('server_version'),
    'agora', now());
end $$;

-- As funções antigas do administrador passam a ficar registadas na auditoria.
create or replace function public.admin_definir_admin(alvo uuid, sim boolean)
returns text language plpgsql security definer set search_path = public as $$
begin
  perform public.exigir_admin();
  if sim then insert into public.admins (user_id) values (alvo) on conflict do nothing; perform public.auditar('administrador acrescentado', alvo); return 'Administrador acrescentado.'; end if;
  if (select count(*) from public.admins) <= 1 then raise exception 'Tem de ficar pelo menos um administrador.'; end if;
  delete from public.admins where user_id = alvo; perform public.auditar('administrador retirado', alvo); return 'Administrador retirado.';
end $$;
create or replace function public.admin_membro(exp uuid, alvo uuid, papel_novo text)
returns text language plpgsql security definer set search_path = public as $$
begin
  perform public.exigir_admin();
  if papel_novo is null or papel_novo = '' then delete from public.membros where exploracao_id = exp and user_id = alvo; perform public.auditar('acesso retirado pelo administrador', alvo, exp); return 'Acesso retirado.'; end if;
  if papel_novo not in ('dono', 'editor', 'leitor') then raise exception 'Papel inválido.'; end if;
  insert into public.membros (exploracao_id, user_id, email, papel) values (exp, alvo, (select email from auth.users where id = alvo), papel_novo)
  on conflict (exploracao_id, user_id) do update set papel = excluded.papel;
  perform public.auditar('acesso dado pelo administrador', alvo, exp, jsonb_build_object('papel', papel_novo));
  return 'Acesso atualizado.';
end $$;
create or replace function public.admin_confirmar(alvo uuid)
returns text language plpgsql security definer set search_path = public, auth as $$
begin
  perform public.exigir_admin();
  update auth.users set email_confirmed_at = coalesce(email_confirmed_at, now()) where id = alvo;
  perform public.auditar('conta confirmada pelo administrador', alvo);
  return 'Conta confirmada.';
end $$;
create or replace function public.admin_apagar_utilizador(alvo uuid)
returns text language plpgsql security definer set search_path = public, auth as $$
declare mail text;
begin
  perform public.exigir_admin();
  if alvo = auth.uid() then raise exception 'Não pode apagar a sua própria conta.'; end if;
  select email into mail from auth.users where id = alvo;
  perform public.passar_exploracoes(alvo);
  perform public.auditar('conta apagada pelo administrador', alvo, null, jsonb_build_object('email', mail));
  delete from auth.users where id = alvo;
  return 'Utilizador apagado. As explorações partilhadas passaram para outro proprietário.';
end $$;
create or replace function public.admin_apagar_exploracao(exp uuid)
returns text language plpgsql security definer set search_path = public as $$
begin
  perform public.exigir_admin();
  perform public.auditar('exploração apagada pelo administrador', null, null, jsonb_build_object('exploracao', (select nome from public.exploracoes where id = exp), 'id', exp));
  delete from public.exploracoes where id = exp;
  return 'Exploração apagada com todos os registos.';
end $$;

revoke all on function public.meu_perfil(), public.senha_trocada(), public.apagar_minha_conta(text), public.equipa(uuid), public.equipa_papel(uuid, uuid, text),
  public.admin_utilizadores(), public.admin_perfil(uuid, jsonb), public.admin_suspender(uuid, boolean), public.admin_senha_temporaria(uuid, text),
  public.admin_terminar_sessoes(uuid), public.registar_apoio(uuid), public.admin_auditoria(integer), public.admin_sistema(),
  public.admin_definir_admin(uuid, boolean), public.admin_membro(uuid, uuid, text), public.admin_confirmar(uuid), public.admin_apagar_utilizador(uuid),
  public.admin_apagar_exploracao(uuid) from public, anon;
grant execute on function public.meu_perfil(), public.senha_trocada(), public.apagar_minha_conta(text), public.equipa(uuid), public.equipa_papel(uuid, uuid, text),
  public.admin_utilizadores(), public.admin_perfil(uuid, jsonb), public.admin_suspender(uuid, boolean), public.admin_senha_temporaria(uuid, text),
  public.admin_terminar_sessoes(uuid), public.registar_apoio(uuid), public.admin_auditoria(integer), public.admin_sistema(),
  public.admin_definir_admin(uuid, boolean), public.admin_membro(uuid, uuid, text), public.admin_confirmar(uuid), public.admin_apagar_utilizador(uuid),
  public.admin_apagar_exploracao(uuid) to authenticated;

-- =====================================================================================================
-- Unidades de exploração partilhadas com permissões por menu (como nos programas de gestão agrícola).
-- membros.permissoes: null = tudo o que o papel permite; senão um objeto por menu com letras:
--   v = ver, e = editar, x = exportar (relatórios). Ex.: {"rega":"ve","custos":"v","clima":"vx"}.
-- O dono vê e edita tudo; o leitor nunca edita. A base de dados aplica as regras (não só o ecrã).
alter table public.membros add column if not exists permissoes jsonb;

-- Menu a que pertence cada registo (as atividades seguem o tipo).
create or replace function public.menu_de(colecao text, dados jsonb)
returns text language sql immutable as $$
  select case
    when colecao in ('custo', 'receita', 'venda', 'compra', 'doc', 'inv', 'ent', 'acerto', 'fixo', 'orcam', 'lcompra') then 'custos'
    when colecao in ('trab', 'presenca', 'justif', 'valdia', 'ordem') then 'maodeobra'
    when colecao in ('setor', 'contador') then 'rega'
    when colecao in ('rec', 'entrega') then 'fitossanidade'
    when colecao in ('tarefa', 'embal') then 'atividades'
    when colecao = 'anexo' then ''
    when colecao = 'atv' then case coalesce(dados ->> 'tipo', '')
      when 'rega' then 'rega' when 'contador' then 'rega' when 'tanque' then 'rega'
      when 'fertilizacao' then 'fertilizacao' when 'analise' then 'fertilizacao' when 'plano_fert' then 'fertilizacao'
      when 'pulverizacao' then 'fitossanidade' when 'biologico' then 'fitossanidade'
      else 'atividades' end
    else 'definicoes' end;
$$;

-- Pode fazer «acao» (v, e ou x) no menu «menu» desta exploração? menu '' = qualquer menu.
create or replace function public.pode_menu(exp uuid, menu text, acao text)
returns boolean language sql stable security definer set search_path = public as $$
  select public.conta_ativa() and (public.e_admin() or exists (select 1 from public.membros m where m.exploracao_id = exp and m.user_id = auth.uid()
    and (m.papel = 'dono' or ((acao <> 'e' or m.papel = 'editor') and (m.permissoes is null
      or (coalesce(menu, '') = '' and exists (select 1 from jsonb_each_text(m.permissoes) j where position(acao in j.value) > 0))
      or position(acao in coalesce(m.permissoes ->> menu, '')) > 0)))));
$$;
-- Leitura: os registos de dinheiro e de presenças só para quem tem esse menu; o resto (parcelas, produtos,
-- pessoas, máquinas, atividades) é preciso para a aplicação funcionar e fica visível a toda a equipa.
create or replace function public.pode_ler(exp uuid, colecao text)
returns boolean language sql stable security definer set search_path = public as $$
  select case when colecao in ('custo', 'receita', 'venda', 'compra', 'doc', 'inv', 'acerto', 'fixo', 'orcam', 'lcompra') then public.pode_menu(exp, 'custos', 'v')
              when colecao in ('presenca', 'justif', 'valdia') then public.pode_menu(exp, 'maodeobra', 'v')
              else public.e_membro(exp) end;
$$;
create or replace function public.pode_gravar(exp uuid, colecao text, dados jsonb)
returns boolean language sql stable security definer set search_path = public as $$
  select public.e_membro(exp, true) and public.pode_menu(exp, public.menu_de(colecao, dados), 'e');
$$;
grant execute on function public.menu_de(text, jsonb), public.pode_menu(uuid, text, text), public.pode_ler(uuid, text), public.pode_gravar(uuid, text, jsonb) to authenticated;

drop policy if exists reg_ler on public.registos;
create policy reg_ler on public.registos for select to authenticated using (public.pode_ler(exploracao_id, colecao));
drop policy if exists reg_criar on public.registos;
-- Ao apagar, o registo vai sem dados: basta poder editar algum menu; a linha antiga (using) tem de ser do menu da pessoa.
create policy reg_criar on public.registos for insert to authenticated with check (case when apagado then public.e_membro(exploracao_id, true) and public.pode_menu(exploracao_id, '', 'e') else public.pode_gravar(exploracao_id, colecao, dados) end);
drop policy if exists reg_mudar on public.registos;
create policy reg_mudar on public.registos for update to authenticated using (public.pode_gravar(exploracao_id, colecao, dados))
  with check (case when apagado then public.e_membro(exploracao_id, true) and public.pode_menu(exploracao_id, '', 'e') else public.pode_gravar(exploracao_id, colecao, dados) end);

-- O dono escolhe os menus e o que cada pessoa pode fazer neles (null = tudo o que o papel permite).
create or replace function public.equipa_permissoes(exp uuid, alvo uuid, perms jsonb)
returns text language plpgsql security definer set search_path = public as $$
begin
  if not public.e_dono(exp) then raise exception 'Só o proprietário da exploração pode mudar as permissões.'; end if;
  if perms is not null and jsonb_typeof(perms) <> 'object' then raise exception 'Permissões inválidas.'; end if;
  if perms is not null and exists (select 1 from jsonb_each(perms) j where j.key !~ '^[a-z]{2,20}$' or jsonb_typeof(j.value) <> 'string' or (j.value #>> '{}') !~ '^[vex]{0,3}$') then raise exception 'Permissões inválidas.'; end if;
  update public.membros set permissoes = perms where exploracao_id = exp and user_id = alvo;
  if not found then raise exception 'Essa pessoa não pertence à exploração.'; end if;
  perform public.auditar('permissões alteradas', alvo, exp, coalesce(perms, '{}'::jsonb));
  return 'Permissões guardadas.';
end $$;
revoke all on function public.equipa_permissoes(uuid, uuid, jsonb) from public, anon;
grant execute on function public.equipa_permissoes(uuid, uuid, jsonb) to authenticated;

drop function if exists public.equipa(uuid);
create or replace function public.equipa(exp uuid)
returns table (user_id uuid, email text, papel text, nome text, telefone text, profissao text, desde timestamptz, ultimo_acesso timestamptz, permissoes jsonb)
language plpgsql stable security definer set search_path = public, auth as $$
begin
  if not public.e_membro(exp) then raise exception 'Sem acesso a esta exploração.'; end if;
  return query select m.user_id, coalesce(u.email::text, m.email), m.papel, trim(coalesce(p.nome, '') || ' ' || coalesce(p.apelido, '')), p.telefone, p.profissao, m.criado_em, u.last_sign_in_at, m.permissoes
    from public.membros m left join auth.users u on u.id = m.user_id left join public.perfis p on p.user_id = m.user_id
    where m.exploracao_id = exp order by m.papel, 4;
end $$;
revoke all on function public.equipa(uuid) from public, anon;
grant execute on function public.equipa(uuid) to authenticated;

-- O perfil passa a dizer, em cada exploração, o papel e as permissões da pessoa.
create or replace function public.meu_perfil()
returns jsonb language plpgsql security definer set search_path = public as $$
declare p public.perfis;
begin
  if auth.uid() is null then raise exception 'Entre primeiro na sua conta.'; end if;
  insert into public.perfis (user_id, email) values (auth.uid(), (select email from auth.users where id = auth.uid())) on conflict (user_id) do nothing;
  select * into p from public.perfis where user_id = auth.uid();
  return to_jsonb(p) || jsonb_build_object('admin', public.e_admin(),
    'exploracoes', coalesce((select jsonb_agg(jsonb_build_object('id', e.id, 'nome', e.nome, 'papel', m.papel, 'permissoes', m.permissoes, 'desde', m.criado_em) order by e.nome)
                             from public.membros m join public.exploracoes e on e.id = m.exploracao_id where m.user_id = auth.uid()), '[]'::jsonb));
end $$;

-- =====================================================================================================
-- 19-12-2026: a última unidade de exploração aberta por cada pessoa (abre-se sozinha ao entrar, em qualquer dispositivo).
alter table public.perfis add column if not exists ultima_exploracao uuid;
create or replace function public.marcar_unidade(p_exp uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return; end if;
  if not exists (select 1 from public.membros where exploracao_id = p_exp and user_id = auth.uid()) then return; end if;
  insert into public.perfis (user_id, email) values (auth.uid(), (select email from auth.users where id = auth.uid())) on conflict (user_id) do nothing;
  update public.perfis set ultima_exploracao = p_exp where user_id = auth.uid();
end $$;
revoke all on function public.marcar_unidade(uuid) from public, anon;
grant execute on function public.marcar_unidade(uuid) to authenticated;

alter table public.exploracoes add column if not exists apagada_em timestamptz;
alter table public.exploracoes add column if not exists apagada_por uuid;
alter table public.perfis add column if not exists apagada_em timestamptz;

-- Uma unidade apagada deixa de contar para os membros (o administrador continua a vê-la).
create or replace function public.e_membro(exp uuid, escrita boolean default false)
returns boolean language sql stable security definer set search_path = public as $$
  select public.conta_ativa() and (public.e_admin() or (exists (select 1 from public.membros m where m.exploracao_id = exp and m.user_id = auth.uid()
                 and (not escrita or m.papel in ('dono', 'editor')))
                 and not exists (select 1 from public.exploracoes x where x.id = exp and x.apagada_em is not null)));
$$;
create or replace function public.e_dono(exp uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.conta_ativa() and (public.e_admin() or (exists (select 1 from public.membros m where m.exploracao_id = exp and m.user_id = auth.uid() and m.papel = 'dono')
                 and not exists (select 1 from public.exploracoes x where x.id = exp and x.apagada_em is not null)));
$$;
drop policy if exists exp_ler on public.exploracoes;
create policy exp_ler on public.exploracoes for select to authenticated using (public.conta_ativa() and (public.e_admin() or (apagada_em is null and (public.e_membro(id) or criado_por = auth.uid()))));
-- Ninguém apaga uma unidade diretamente: só pela função abaixo (marca como apagada) ou pelo administrador.
drop policy if exists exp_apagar on public.exploracoes;

-- O proprietário apaga a unidade: fica marcada como apagada e recuperável pelo administrador.
create or replace function public.apagar_exploracao(exp uuid, confirmacao text)
returns text language plpgsql security definer set search_path = public as $$
declare n text;
begin
  if auth.uid() is null then raise exception 'Entre primeiro na sua conta.'; end if;
  if not public.e_dono(exp) then raise exception 'Só o proprietário pode apagar a unidade de exploração.'; end if;
  select nome into n from public.exploracoes where id = exp;
  if lower(trim(coalesce(confirmacao, ''))) <> lower(trim(n)) then raise exception 'Escreva o nome da unidade de exploração para confirmar.'; end if;
  update public.exploracoes set apagada_em = now(), apagada_por = auth.uid() where id = exp;
  perform public.auditar('unidade apagada pelo proprietário', auth.uid(), exp, jsonb_build_object('nome', n));
  return 'Unidade de exploração apagada.';
end $$;

-- O próprio utilizador apaga a conta: a conta fica desativada e marcada como apagada; os dados ficam guardados.
create or replace function public.apagar_minha_conta(confirmacao text)
returns text language plpgsql security definer set search_path = public, auth as $$
declare eu uuid := auth.uid(); mail text;
begin
  if eu is null then raise exception 'Entre primeiro na sua conta.'; end if;
  select email into mail from auth.users where id = eu;
  if lower(coalesce(confirmacao, '')) <> lower(mail) then raise exception 'Escreva o seu e-mail para confirmar.'; end if;
  if exists (select 1 from public.admins where user_id = eu) and (select count(*) from public.admins) <= 1 then raise exception 'É o único administrador: nomeie outro antes de apagar a conta.'; end if;
  insert into public.perfis (user_id, email) values (eu, mail) on conflict (user_id) do nothing;
  update public.perfis set ativo = false, apagada_em = now(), atualizado_em = now() where user_id = eu;
  update auth.users set banned_until = 'infinity' where id = eu;
  perform public.auditar('conta apagada pelo próprio', eu, null, jsonb_build_object('email', mail));
  perform public.terminar_sessoes(eu);
  return 'Conta apagada.';
end $$;

-- Lista do administrador: contas e unidades apagadas, com quem e quando.
create or replace function public.admin_apagados()
returns table (tipo text, id uuid, nome text, email text, apagada_em timestamptz, apagada_por text, registos bigint)
language plpgsql stable security definer set search_path = public, auth as $$
begin
  perform public.exigir_admin();
  return query
    select 'conta'::text, p.user_id, trim(coalesce(p.nome, '') || ' ' || coalesce(p.apelido, '')), coalesce(u.email::text, p.email), p.apagada_em, coalesce(u.email::text, p.email), 0::bigint
      from public.perfis p left join auth.users u on u.id = p.user_id where p.apagada_em is not null
    union all
    select 'unidade'::text, x.id, x.nome, (select string_agg(coalesce(uu.email::text, m.email), ', ') from public.membros m left join auth.users uu on uu.id = m.user_id where m.exploracao_id = x.id and m.papel = 'dono'),
           x.apagada_em, (select uu.email::text from auth.users uu where uu.id = x.apagada_por), (select count(*) from public.registos r where r.exploracao_id = x.id and not r.apagado)
      from public.exploracoes x where x.apagada_em is not null
    order by 5 desc;
end $$;

create or replace function public.admin_restaurar_conta(alvo uuid)
returns text language plpgsql security definer set search_path = public, auth as $$
begin
  perform public.exigir_admin();
  update public.perfis set ativo = true, apagada_em = null, atualizado_em = now() where user_id = alvo;
  update auth.users set banned_until = null where id = alvo;
  perform public.auditar('conta restaurada pelo administrador', alvo, null, '{}'::jsonb);
  return 'Conta restaurada. Recomende à pessoa que mude a palavra-passe.';
end $$;

create or replace function public.admin_restaurar_exploracao(exp uuid)
returns text language plpgsql security definer set search_path = public as $$
begin
  perform public.exigir_admin();
  update public.exploracoes set apagada_em = null, apagada_por = null where id = exp;
  perform public.auditar('unidade restaurada pelo administrador', null, exp, '{}'::jsonb);
  return 'Unidade de exploração restaurada.';
end $$;

revoke all on function public.apagar_exploracao(uuid, text), public.admin_apagados(), public.admin_restaurar_conta(uuid), public.admin_restaurar_exploracao(uuid) from public, anon;
grant execute on function public.apagar_exploracao(uuid, text), public.admin_apagados(), public.admin_restaurar_conta(uuid), public.admin_restaurar_exploracao(uuid) to authenticated;
grant execute on function public.e_membro(uuid, boolean), public.e_dono(uuid), public.apagar_minha_conta(text) to authenticated;

-- AgroDR — ícone de utilizador escolhido em A minha conta (24-12-2026).
-- avatar_cor: cor do círculo com as iniciais (#rrggbb); avatar: fotografia pequena (data:image/jpeg;base64, até ~40 KB).
-- Correr uma vez no «SQL Editor» do Supabase. Pode voltar a correr.

alter table public.perfis add column if not exists avatar text;
alter table public.perfis add column if not exists avatar_cor text;

create or replace function public.perfil_antes()
returns trigger language plpgsql set search_path = public as $$
declare k text; v text;
begin
  for k, v in select key, value from jsonb_each_text(to_jsonb(new)) loop
    if v is not null and length(v) > (case when k = 'sobre' then 2000 when k = 'avatar' then 60000 else 200 end) then raise exception 'O campo % é demasiado longo.', k; end if;
  end loop;
  if coalesce(new.empresa_nif, '') <> '' and new.empresa_nif !~ '^[A-Z]{0,2}[0-9A-Z]{8,12}$' then raise exception 'NIF inválido.'; end if;
  if coalesce(new.empresa_email, '') <> '' and new.empresa_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'E-mail da empresa inválido.'; end if;
  if coalesce(new.avatar, '') <> '' and new.avatar !~ '^data:image/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$' then raise exception 'Imagem do ícone inválida.'; end if;
  if coalesce(new.avatar_cor, '') <> '' and new.avatar_cor !~ '^#[0-9a-fA-F]{6}$' then raise exception 'Cor do ícone inválida.'; end if;
  new.atualizado_em := now();
  return new;
end $$;

grant update (avatar, avatar_cor) on public.perfis to authenticated;
-- =====================================================================================================
-- 27-12-2026: cópias de segurança.
--  * todos os dias o servidor grava uma cópia de tudo (menos palavras-passe) no contentor privado «copias»,
--    que fica fora do disco da base de dados; guardam-se as últimas 3 (uma por dia);
--  * a função «copia» (db/funcoes/copia/index.ts) faz a cópia, volta a lê-la para a confirmar e entrega-a
--    ao Google Drive do administrador, por um programa que corre na conta Google dele e usa uma chave própria;
--  * a chave do Drive só serve para ler as cópias e os anexos; na base de dados só fica o resumo dela.
-- Correr uma vez no «SQL Editor» do Supabase, depois de publicar a função «copia». Pode voltar a correr.
-- =====================================================================================================
do $$ begin
  if exists (select 1 from pg_available_extensions where name = 'pg_net') then create extension if not exists pg_net; end if;
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then create extension if not exists pg_cron; end if;
  if exists (select 1 from information_schema.schemata where schema_name = 'storage') then
    -- sem nenhuma regra de acesso: só a função «copia» lê e escreve neste contentor
    insert into storage.buckets (id, name, public) values ('copias', 'copias', false) on conflict (id) do nothing;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin; end if;
end $$;

create table if not exists public.copias (
  nome text primary key check (nome ~ '^agrodr-copia-\d{4}-\d{2}-\d{2}-\d{6}\.json\.gz$'),
  em timestamptz not null default now(),
  origem text not null default 'diaria' check (origem in ('diaria', 'pedido', 'drive')),
  estado text not null default 'a fazer' check (estado in ('a fazer', 'pronta', 'falhou')),
  registos integer not null default 0,
  resumo jsonb not null default '{}'::jsonb,
  bytes bigint,
  sha256 text,
  erro text
);
create table if not exists public.copia_config (
  id boolean primary key default true check (id),
  endereco text,             -- endereço da função «copia»
  pedido_resumo text,        -- chave de uso único do pedido diário (só o resumo)
  pedido_ate timestamptz,
  drive_resumo text,         -- chave do programa do Google Drive (só o resumo)
  drive_desde timestamptz,
  drive_em timestamptz,      -- última vez que o programa do Drive deu notícias
  drive jsonb                -- o que ele disse
);
insert into public.copia_config (id) values (true) on conflict (id) do nothing;
update public.copia_config set endereco = 'https://ierdewnspoxfmbzdhzxc.supabase.co/functions/v1/copia' where endereco is null;
alter table public.copias enable row level security;
alter table public.copia_config enable row level security;
revoke all on public.copias, public.copia_config from public, anon, authenticated;

-- ---------- usadas só pela função do servidor ----------
-- Tudo o que é preciso para repor o AgroDR, numa só leitura (os valores são todos do mesmo instante).
create or replace function public.copia_dados(p_nome text, p_origem text default 'diaria')
returns json language plpgsql volatile security definer set search_path = public, auth set statement_timeout = '120s' as $$
declare r json; s jsonb; vivos integer;
begin
  select json_build_object('formato', 'agrodr-copia', 'versao', 2, 'nome', p_nome, 'criada', now(),
    'tabelas', json_build_object(
      'utilizadores', (select coalesce(json_agg(json_build_object('id', u.id, 'email', u.email, 'criado_em', u.created_at, 'confirmado_em', u.email_confirmed_at,
                         'ultimo_acesso', u.last_sign_in_at, 'banido_ate', u.banned_until, 'dados', u.raw_user_meta_data) order by u.created_at), '[]') from auth.users u),
      'perfis', (select coalesce(json_agg(x), '[]') from public.perfis x),
      'admins', (select coalesce(json_agg(x), '[]') from public.admins x),
      'exploracoes', (select coalesce(json_agg(x), '[]') from public.exploracoes x),
      'membros', (select coalesce(json_agg(x), '[]') from public.membros x),
      'registos', (select coalesce(json_agg(x), '[]') from public.registos x),
      'rega_dispositivos', (select coalesce(json_agg(x), '[]') from public.rega_dispositivos x),
      'rega_eventos', (select coalesce(json_agg(x), '[]') from public.rega_eventos x),
      'rega_comandos', (select coalesce(json_agg(x), '[]') from public.rega_comandos x),
      'auditoria', (select coalesce(json_agg(x), '[]') from public.auditoria x),
      'registo_hist', (select coalesce(json_agg(x), '[]') from public.registo_hist x))),
    jsonb_build_object('utilizadores', (select count(*) from auth.users), 'exploracoes', (select count(*) from public.exploracoes),
      'registos', (select count(*) from public.registos where not apagado), 'apagados', (select count(*) from public.registos where apagado),
      'rega_eventos', (select count(*) from public.rega_eventos), 'auditoria', (select count(*) from public.auditoria)),
    (select count(*) from public.registos where not apagado)
  into r, s, vivos;
  insert into public.copias (nome, origem, resumo, registos) values (p_nome, p_origem, s, vivos);
  return r;
end $$;

-- A cópia foi gravada e confirmada. Devolve os nomes das cópias que ficam: a mais recente de cada um dos últimos
-- 3 dias com cópia. Se as três tiverem menos de metade dos registos de uma anterior (sinal de dados perdidos), essa
-- também fica até 30 dias, para não se perder a cópia boa.
create or replace function public.copia_concluir(p_nome text, p_bytes bigint, p_sha256 text)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare ficam text[]; extra text; melhor integer;
begin
  update public.copias set estado = 'pronta', bytes = p_bytes, sha256 = p_sha256, erro = null where nome = p_nome;
  if not found then raise exception 'cópia desconhecida: %', p_nome; end if;
  select array_agg(nome) into ficam from (
    select nome from (select distinct on ((em at time zone 'Europe/Lisbon')::date) nome, em from public.copias where estado = 'pronta'
                      order by (em at time zone 'Europe/Lisbon')::date desc, em desc) d order by em desc limit 3) t;
  select max(registos) into melhor from public.copias where nome = any (ficam);
  select nome into extra from public.copias where estado = 'pronta' and em > now() - interval '30 days' and registos > 2 * melhor and not (nome = any (ficam)) order by registos desc, em desc limit 1;
  if extra is not null then ficam := ficam || extra; end if;
  delete from public.copias where not (nome = any (ficam)) and (estado = 'pronta' or em < now() - interval '30 days');
  return to_jsonb(ficam);
end $$;

create or replace function public.copia_falhou(p_nome text, p_origem text, p_erro text)
returns void language sql volatile security definer set search_path = public as $$
  insert into public.copias (nome, origem, estado, erro) values (p_nome, p_origem, 'falhou', left(p_erro, 500))
  on conflict (nome) do update set estado = 'falhou', erro = excluded.erro where copias.estado <> 'pronta';
$$;

create or replace function public.copia_lista()
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('nome', nome, 'em', em, 'registos', registos, 'bytes', bytes, 'sha256', sha256) order by em desc), '[]'::jsonb) from public.copias where estado = 'pronta';
$$;

-- Os anexos não entram na cópia (já são ficheiros): o programa do Drive guarda-os uma vez cada, numa pasta à parte.
create or replace function public.copia_anexos()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare r jsonb := '[]'::jsonb;
begin
  if exists (select 1 from information_schema.tables where table_schema = 'storage' and table_name = 'objects') then
    execute $q$ select coalesce(jsonb_agg(jsonb_build_object('caminho', name, 'bytes', coalesce((metadata->>'size')::bigint, 0)) order by name), '[]'::jsonb) from storage.objects where bucket_id = 'anexos' $q$ into r;
  end if;
  return r;
end $$;

-- Quem está a pedir: 'diaria' (chave de uso único do pedido automático) ou 'drive' (programa do Google Drive).
create or replace function public.copia_autorizar(p_chave text)
returns text language plpgsql volatile security definer set search_path = public as $$
declare h text := public.rega_resumo(p_chave);
begin
  if coalesce(length(p_chave), 0) < 40 then return null; end if;
  update public.copia_config set pedido_resumo = null, pedido_ate = null where id and pedido_resumo = h and pedido_ate > now();
  if found then return 'diaria'; end if;
  if exists (select 1 from public.copia_config where drive_resumo = h) then return 'drive'; end if;
  return null;
end $$;

create or replace function public.copia_drive_estado(p_estado jsonb)
returns void language sql volatile security definer set search_path = public as $$
  update public.copia_config set drive_em = now(), drive = p_estado where id;
$$;

-- Pedido automático: uma cópia por dia. Chama a função «copia» com uma chave que só serve uma vez e dura 10 minutos.
create or replace function public.copia_pedir()
returns text language plpgsql volatile security definer set search_path = public as $$
declare k text := public.rega_token_novo(); u text;
begin
  if exists (select 1 from public.copias where estado = 'pronta' and (em at time zone 'Europe/Lisbon')::date = (now() at time zone 'Europe/Lisbon')::date) then return 'a cópia de hoje já está feita'; end if;
  update public.copia_config set pedido_resumo = public.rega_resumo(k), pedido_ate = now() + interval '10 minutes' where id returning endereco into u;
  if u is null then return 'falta o endereço da função «copia»'; end if;
  perform net.http_post(url := u, headers := jsonb_build_object('Content-Type', 'application/json', 'x-copia-chave', k), body := '{"acao":"fazer"}'::jsonb, timeout_milliseconds := 120000);
  return 'pedida';
end $$;

-- Reposição num servidor novo (scripts/repor-copia.mjs): acrescenta linhas, nunca substitui registos existentes.
create or replace function public.copia_repor(p_tabela text, p_linhas jsonb)
returns integer language plpgsql volatile security definer set search_path = public set statement_timeout = '120s' as $$
declare n integer; pk text; cols text;
begin
  if p_tabela not in ('perfis', 'admins', 'exploracoes', 'membros', 'registos', 'rega_dispositivos', 'rega_eventos', 'rega_comandos', 'auditoria', 'registo_hist') then raise exception 'tabela desconhecida: %', p_tabela; end if;
  -- colunas que existem nas duas pontas (a cópia pode ser de uma versão anterior)
  select string_agg(quote_ident(column_name), ', ' order by ordinal_position) into cols from information_schema.columns
    where table_schema = 'public' and table_name = p_tabela and (p_linhas->0) ? column_name;
  if cols is null then return 0; end if;
  if p_tabela = 'registos' then alter table public.registos disable trigger user; end if;
  pk := case p_tabela when 'perfis' then '(user_id)' when 'membros' then '(exploracao_id, user_id)' end;
  execute format('insert into public.%I (%s) overriding system value select %s from jsonb_populate_recordset(null::public.%I, $1) on conflict %s', p_tabela, cols, cols, p_tabela,
    case when pk is null then 'do nothing' else pk || ' do update set ' || (select string_agg(c || ' = excluded.' || c, ', ') from unnest(string_to_array(cols, ', ')) c) end) using p_linhas;
  get diagnostics n = row_count;
  if p_tabela = 'registos' then alter table public.registos enable trigger user; end if;
  if p_tabela in ('rega_eventos', 'auditoria', 'registo_hist') then execute format('select setval(pg_get_serial_sequence(%L, ''id''), greatest((select coalesce(max(id), 1) from public.%I), 1))', 'public.' || p_tabela, p_tabela); end if;
  return n;
end $$;

revoke all on function public.copia_dados(text, text), public.copia_concluir(text, bigint, text), public.copia_falhou(text, text, text), public.copia_lista(), public.copia_anexos(),
  public.copia_autorizar(text), public.copia_drive_estado(jsonb), public.copia_pedir(), public.copia_repor(text, jsonb) from public, anon, authenticated;
grant execute on function public.copia_dados(text, text), public.copia_concluir(text, bigint, text), public.copia_falhou(text, text, text), public.copia_lista(), public.copia_anexos(),
  public.copia_autorizar(text), public.copia_drive_estado(jsonb), public.copia_repor(text, jsonb) to service_role;

-- ---------- página de administração ----------
create or replace function public.admin_copias()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare ag boolean := false; c public.copia_config;
begin
  perform public.exigir_admin();
  begin execute $q$ select exists (select 1 from cron.job where jobname = 'agrodr-copia-diaria' and active) $q$ into ag; exception when others then ag := false; end;
  select * into c from public.copia_config where id;
  return jsonb_build_object('agora', now(), 'agendada', ag, 'endereco', c.endereco,
    'copias', (select coalesce(jsonb_agg(to_jsonb(x) order by x.em desc), '[]'::jsonb) from public.copias x),
    'anexos', jsonb_array_length(public.copia_anexos()),
    'drive', jsonb_build_object('ligado', c.drive_resumo is not null, 'desde', c.drive_desde, 'em', c.drive_em, 'estado', c.drive));
end $$;

-- A função «copia» confirma aqui, com a sessão de quem pede, que é um administrador; fica na auditoria.
create or replace function public.admin_copia_pedido(p_acao text, p_nome text default null)
returns boolean language plpgsql volatile security definer set search_path = public as $$
begin
  perform public.exigir_admin();
  if p_acao not in ('fazer', 'descarregar') then raise exception 'pedido desconhecido'; end if;
  perform public.auditar(case p_acao when 'fazer' then 'cópia de segurança pedida' else 'cópia de segurança descarregada' end, null, null, jsonb_build_object('nome', p_nome));
  return true;
end $$;

-- Cria (ou troca) a chave do programa do Google Drive. Mostra-se uma vez; aqui só fica o resumo.
create or replace function public.admin_copia_drive_chave()
returns text language plpgsql volatile security definer set search_path = public as $$
declare k text := public.rega_token_novo();
begin
  perform public.exigir_admin();
  update public.copia_config set drive_resumo = public.rega_resumo(k), drive_desde = now(), drive_em = null, drive = null where id;
  perform public.auditar('cópias no Google Drive: chave criada');
  return k;
end $$;
create or replace function public.admin_copia_drive_desligar()
returns text language plpgsql volatile security definer set search_path = public as $$
begin
  perform public.exigir_admin();
  update public.copia_config set drive_resumo = null, drive_desde = null, drive_em = null, drive = null where id;
  perform public.auditar('cópias no Google Drive: ligação desligada');
  return 'Ligação ao Google Drive desligada. As cópias que lá estão não foram apagadas.';
end $$;
revoke all on function public.admin_copias(), public.admin_copia_pedido(text, text), public.admin_copia_drive_chave(), public.admin_copia_drive_desligar() from public, anon;
grant execute on function public.admin_copias(), public.admin_copia_pedido(text, text), public.admin_copia_drive_chave(), public.admin_copia_drive_desligar() to authenticated;

-- Todos os dias às 03:10 (hora universal); às 05:10 e às 08:10 volta a tentar se a cópia desse dia ainda não existir.
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('agrodr-copia-diaria', '10 3,5,8 * * *', 'select public.copia_pedir()');
  end if;
end $$;

-- =====================================================================================================
-- 30-12-2026: histórico de alterações de cada registo.
--  * cada vez que um registo é criado, alterado, apagado ou reposto, o servidor guarda quem foi, quando, e o valor que os campos mudados
--    tinham antes (um registo apagado fica guardado por inteiro e pode voltar);
--  * lê-se só pela função «historico», com as mesmas permissões do registo: quem não vê as vendas não vê o histórico das vendas;
--  * ninguém pode alterar nem apagar o histórico pela aplicação. Nenhum registo existente é mudado.
create table if not exists public.registo_hist (
  id bigint generated always as identity primary key,
  exploracao_id uuid not null references public.exploracoes (id) on delete cascade,
  colecao text not null,
  registo text not null,
  acao text not null check (acao in ('criado', 'alterado', 'apagado', 'reposto')),
  em timestamptz not null default clock_timestamp(),
  por uuid,
  antes jsonb not null default '{}'::jsonb, -- só os campos que mudaram (ou o registo inteiro, quando foi apagado)
  depois jsonb not null default '{}'::jsonb -- os mesmos campos, com o valor novo
);
create index if not exists registo_hist_registo on public.registo_hist (exploracao_id, colecao, registo, id desc);
create index if not exists registo_hist_recente on public.registo_hist (exploracao_id, id desc);
alter table public.registo_hist enable row level security;
revoke all on public.registo_hist from public, anon, authenticated;

create or replace function public.registo_historico()
returns trigger language plpgsql security definer set search_path = public as $$
declare a jsonb := '{}'::jsonb; d jsonb := '{}'::jsonb; ac text;
  fora constant text[] := array['id', 'atualizado', 'por', 'criado', 'criado_por']; -- quem e quando já vêm nas colunas
begin
  if new.colecao = 'cfg' and new.id = 'meteo' then return null; end if; -- previsão do tempo: não é um registo de ninguém
  if tg_op = 'INSERT' then
    if new.apagado then return null; end if; ac := 'criado';
  elsif new.apagado and old.apagado then return null;
  elsif new.apagado then ac := 'apagado'; a := old.dados;
  elsif old.apagado then ac := 'reposto';
  else
    ac := 'alterado';
    select coalesce(jsonb_object_agg(k, coalesce(old.dados -> k, 'null'::jsonb)), '{}'::jsonb), coalesce(jsonb_object_agg(k, coalesce(new.dados -> k, 'null'::jsonb)), '{}'::jsonb) into a, d
      from (select jsonb_object_keys(old.dados) k union select jsonb_object_keys(new.dados)) x
      where not (k = any (fora)) and (old.dados -> k) is distinct from (new.dados -> k);
    if a = '{}'::jsonb then return null; end if; -- gravado sem mudar nada
  end if;
  insert into public.registo_hist (exploracao_id, colecao, registo, acao, por, antes, depois) values (new.exploracao_id, new.colecao, new.id, ac, new.alterado_por, a, d);
  return null;
end $$;
drop trigger if exists registo_historico on public.registos;
create trigger registo_historico after insert or update on public.registos for each row execute function public.registo_historico();
revoke all on function public.registo_historico() from public, anon, authenticated;

-- Histórico de um registo (p_colecao e p_registo) ou de toda a unidade, do mais recente para o mais antigo.
-- p_ate: continuar a partir deste número (para «Ver mais»). p_acao: só as desta ação.
create or replace function public.historico(p_exp uuid, p_colecao text default null, p_registo text default null, p_ate bigint default null, p_acao text default null, p_limite integer default 100)
returns table (id bigint, colecao text, registo text, acao text, em timestamptz, quem text, antes jsonb, depois jsonb)
language plpgsql stable security definer set search_path = public, auth as $$
begin
  if not public.e_membro(p_exp) then raise exception 'Sem acesso a esta unidade de exploração.'; end if;
  return query select h.id, h.colecao, h.registo, h.acao, h.em, coalesce(nullif(trim(coalesce(p.nome, '') || ' ' || coalesce(p.apelido, '')), ''), u.email::text, ''), h.antes, h.depois
    from public.registo_hist h left join public.perfis p on p.user_id = h.por left join auth.users u on u.id = h.por
    where h.exploracao_id = p_exp and (p_colecao is null or h.colecao = p_colecao) and (p_registo is null or h.registo = p_registo)
      and (p_ate is null or h.id < p_ate) and (p_acao is null or h.acao = p_acao)
      and h.colecao = any (array(select c.x from (select distinct y.colecao x from public.registo_hist y where y.exploracao_id = p_exp) c where public.pode_ler(p_exp, c.x)))
    order by h.id desc limit least(greatest(coalesce(p_limite, 100), 1), 500);
end $$;
revoke all on function public.historico(uuid, text, text, bigint, text, integer) from public, anon;
grant execute on function public.historico(uuid, text, text, bigint, text, integer) to authenticated;

-- =====================================================================================================
-- 30-12-2026: avisos no telemóvel e no computador, com o AgroDR fechado (notificações do navegador, «Web Push»).
--  * cada pessoa liga os seus aparelhos e escolhe a hora; nada é enviado a quem não ligou;
--  * o que há para avisar em cada um dos próximos 30 dias é calculado pelo AgroDR da própria pessoa, com o que ela pode ver, e guardado em
--    «avisos_dias»; a função «avisos» (db/funcoes/avisos/index.ts) só entrega o texto do dia, cifrado para esse aparelho;
--  * as chaves de envio são criadas pela função e não saem do servidor (só a chave pública vai para o navegador).
create table if not exists public.avisos_aparelhos (
  endereco text primary key check (length(endereco) between 30 and 1000
    and endereco ~ '^https://([a-z0-9-]+\.)*(googleapis\.com|mozilla\.com|push\.apple\.com|notify\.windows\.com)/'),
  user_id uuid not null references auth.users (id) on delete cascade,
  p256dh text not null check (p256dh ~ '^[A-Za-z0-9_-]{80,100}$'),
  auth text not null check (auth ~ '^[A-Za-z0-9_-]{16,40}$'),
  nome text not null default '' check (length(nome) <= 80),
  hora smallint not null default 7 check (hora between 0 and 23),
  fuso text not null default 'Europe/Lisbon' check (length(fuso) <= 60),
  nivel text not null default 'todos' check (nivel in ('todos', 'urgentes')),
  criado_em timestamptz not null default now(),
  ultimo_dia date,
  ultimo_em timestamptz,
  falhas smallint not null default 0
);
create index if not exists avisos_aparelhos_user on public.avisos_aparelhos (user_id);
create table if not exists public.avisos_dias (
  user_id uuid not null references auth.users (id) on delete cascade,
  exploracao_id uuid not null references public.exploracoes (id) on delete cascade,
  dia date not null,
  avisos jsonb not null,
  primary key (user_id, exploracao_id, dia)
);
create table if not exists public.avisos_config (
  id boolean primary key default true check (id),
  endereco text,             -- endereço da função «avisos»
  pedido_resumo text,        -- chave de uso único do pedido automático (só o resumo)
  pedido_ate timestamptz,
  publica text,              -- chaves de envio (VAPID)
  privada jsonb
);
insert into public.avisos_config (id) values (true) on conflict (id) do nothing;
update public.avisos_config set endereco = 'https://ierdewnspoxfmbzdhzxc.supabase.co/functions/v1/avisos' where endereco is null;
alter table public.avisos_aparelhos enable row level security;
alter table public.avisos_dias enable row level security;
alter table public.avisos_config enable row level security;
revoke all on public.avisos_aparelhos, public.avisos_dias, public.avisos_config from public, anon, authenticated;

-- ---------- a própria pessoa ----------
-- Liga (ou volta a ligar) este aparelho. Quem tem o endereço do aparelho é quem o está a usar: passa para a conta que o liga.
create or replace function public.avisos_ligar(p_endereco text, p_p256dh text, p_auth text, p_nome text default '', p_hora integer default 7, p_fuso text default 'Europe/Lisbon', p_nivel text default 'todos')
returns text language plpgsql volatile security definer set search_path = public as $$
declare hoje date;
begin
  if auth.uid() is null or not public.conta_ativa() then raise exception 'Inicie sessão para ligar os avisos.'; end if;
  begin hoje := (now() at time zone p_fuso)::date; exception when others then raise exception 'Fuso horário desconhecido.'; end;
  if (select count(*) from public.avisos_aparelhos where user_id = auth.uid() and endereco <> p_endereco) >= 10 then raise exception 'Já tem 10 aparelhos com avisos. Desligue um primeiro.'; end if;
  insert into public.avisos_aparelhos as a (endereco, user_id, p256dh, auth, nome, hora, fuso, nivel, ultimo_dia)
    values (p_endereco, auth.uid(), p_p256dh, p_auth, left(coalesce(p_nome, ''), 80), p_hora, p_fuso, p_nivel, case when extract(hour from now() at time zone p_fuso) >= p_hora then hoje end)
    on conflict (endereco) do update set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth, nome = excluded.nome, hora = excluded.hora, fuso = excluded.fuso, nivel = excluded.nivel, falhas = 0,
      ultimo_dia = case when a.user_id = excluded.user_id and a.ultimo_dia = hoje then a.ultimo_dia else excluded.ultimo_dia end;
  return 'Avisos ligados neste aparelho.';
end $$;
create or replace function public.avisos_desligar(p_endereco text)
returns void language sql volatile security definer set search_path = public as $$
  delete from public.avisos_aparelhos where endereco = p_endereco and user_id = auth.uid();
$$;
create or replace function public.avisos_aparelhos_meus()
returns table (endereco text, nome text, hora smallint, fuso text, nivel text, criado_em timestamptz, ultimo_em timestamptz)
language sql stable security definer set search_path = public as $$
  select a.endereco, a.nome, a.hora, a.fuso, a.nivel, a.criado_em, a.ultimo_em from public.avisos_aparelhos a where a.user_id = auth.uid() order by a.criado_em;
$$;
-- Guarda o que há para avisar nos próximos dias numa unidade: [{"dia":"2027-01-05","avisos":[{"t":"texto","n":"erro|aviso|info"}]}]. Substitui o que lá estava.
create or replace function public.avisos_guardar(p_exp uuid, p_dias jsonb)
returns integer language plpgsql volatile security definer set search_path = public as $$
declare n integer;
begin
  if not public.e_membro(p_exp) then raise exception 'Sem acesso a esta unidade de exploração.'; end if;
  if jsonb_typeof(p_dias) <> 'array' or jsonb_array_length(p_dias) > 40 or length(p_dias::text) > 60000 then raise exception 'Avisos inválidos.'; end if;
  delete from public.avisos_dias where user_id = auth.uid() and exploracao_id = p_exp;
  insert into public.avisos_dias (user_id, exploracao_id, dia, avisos)
    select auth.uid(), p_exp, (d ->> 'dia')::date, (select jsonb_agg(jsonb_build_object('t', left(a ->> 't', 240), 'n', coalesce(a ->> 'n', 'info'))) from (select a from jsonb_array_elements(d -> 'avisos') a limit 12) y)
    from jsonb_array_elements(p_dias) d where jsonb_array_length(d -> 'avisos') > 0 on conflict do nothing;
  get diagnostics n = row_count;
  return n;
end $$;

-- ---------- usadas só pela função do servidor ----------
create or replace function public.avisos_chaves(p_publica text default null, p_privada jsonb default null)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
begin
  if p_publica is not null then update public.avisos_config set publica = p_publica, privada = p_privada where id and publica is null; end if; -- só se ainda não houver
  return (select jsonb_build_object('publica', publica, 'privada', privada) from public.avisos_config where id);
end $$;
create or replace function public.avisos_autorizar(p_chave text)
returns boolean language plpgsql volatile security definer set search_path = public as $$
begin
  if coalesce(length(p_chave), 0) < 40 then return false; end if;
  update public.avisos_config set pedido_resumo = null, pedido_ate = null where id and pedido_resumo = public.rega_resumo(p_chave) and pedido_ate > now();
  return found;
end $$;
-- Aparelhos a que chegou a hora, com o que há para lhes dizer hoje. Ficam logo marcados, para nunca receberem o mesmo aviso duas vezes.
create or replace function public.avisos_tirar(p_limite integer default 200)
returns table (endereco text, p256dh text, auth text, unidades jsonb) language plpgsql volatile security definer set search_path = public as $$
begin
  return query
  with vez as (
    select a.endereco e, a.user_id u, a.nivel nv, (now() at time zone a.fuso)::date d from public.avisos_aparelhos a
      where extract(hour from now() at time zone a.fuso) >= a.hora and a.ultimo_dia is distinct from (now() at time zone a.fuso)::date
      order by a.ultimo_dia nulls first limit p_limite for update skip locked),
  marca as (update public.avisos_aparelhos a set ultimo_dia = v.d from vez v where a.endereco = v.e returning a.endereco e, a.p256dh p, a.auth k)
  select m.e, m.p, m.k, x.j from marca m join vez v on v.e = m.e cross join lateral (
    select jsonb_agg(jsonb_build_object('id', ex.id, 'nome', ex.nome, 'avisos', g.l) order by ex.nome) j from public.avisos_dias ad join public.exploracoes ex on ex.id = ad.exploracao_id and ex.apagada_em is null
      cross join lateral (select jsonb_agg(z) l from jsonb_array_elements(ad.avisos) z where v.nv = 'todos' or z ->> 'n' <> 'info') g
      where ad.user_id = v.u and ad.dia = v.d and g.l is not null
        and exists (select 1 from auth.users us where us.id = v.u and (us.banned_until is null or us.banned_until < now()))
        and (exists (select 1 from public.membros mb where mb.exploracao_id = ex.id and mb.user_id = v.u) or exists (select 1 from public.admins am where am.user_id = v.u))) x
  where x.j is not null;
end $$;
-- Resultado de cada envio: o serviço diz se o aparelho já não existe (apaga-se) ou se falhou (tenta outra vez na hora seguinte, até 3 vezes).
create or replace function public.avisos_enviado(p_endereco text, p_ok boolean, p_apagar boolean default false)
returns void language plpgsql volatile security definer set search_path = public as $$
begin
  if p_apagar then delete from public.avisos_aparelhos where endereco = p_endereco;
  elsif p_ok then update public.avisos_aparelhos set ultimo_em = now(), falhas = 0 where endereco = p_endereco;
  else update public.avisos_aparelhos set falhas = falhas + 1, ultimo_dia = case when falhas < 2 then null else ultimo_dia end where endereco = p_endereco; end if;
end $$;
-- Pedido automático, de hora a hora: só chama a função se houver algum aparelho à espera.
create or replace function public.avisos_pedir()
returns text language plpgsql volatile security definer set search_path = public as $$
declare k text := public.rega_token_novo(); u text;
begin
  delete from public.avisos_dias where dia < current_date - 2;
  if not exists (select 1 from public.avisos_aparelhos a join public.avisos_dias d on d.user_id = a.user_id and d.dia = (now() at time zone a.fuso)::date
    where extract(hour from now() at time zone a.fuso) >= a.hora and a.ultimo_dia is distinct from (now() at time zone a.fuso)::date) then return 'nada para enviar'; end if;
  update public.avisos_config set pedido_resumo = public.rega_resumo(k), pedido_ate = now() + interval '10 minutes' where id returning endereco into u;
  if u is null then return 'falta o endereço da função «avisos»'; end if;
  perform net.http_post(url := u, headers := jsonb_build_object('Content-Type', 'application/json', 'x-avisos-chave', k), body := '{"acao":"enviar"}'::jsonb, timeout_milliseconds := 60000);
  return 'pedido';
end $$;

revoke all on function public.avisos_ligar(text, text, text, text, integer, text, text), public.avisos_desligar(text), public.avisos_aparelhos_meus(), public.avisos_guardar(uuid, jsonb) from public, anon;
grant execute on function public.avisos_ligar(text, text, text, text, integer, text, text), public.avisos_desligar(text), public.avisos_aparelhos_meus(), public.avisos_guardar(uuid, jsonb) to authenticated;
revoke all on function public.avisos_chaves(text, jsonb), public.avisos_autorizar(text), public.avisos_tirar(integer), public.avisos_enviado(text, boolean, boolean), public.avisos_pedir() from public, anon, authenticated;
grant execute on function public.avisos_chaves(text, jsonb), public.avisos_autorizar(text), public.avisos_tirar(integer), public.avisos_enviado(text, boolean, boolean) to service_role;

do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('agrodr-avisos', '4 * * * *', 'select public.avisos_pedir()');
  end if;
end $$;

-- ---------- Reforço do servidor (01-01-2027; igual a db/2027-01-01-reforco-do-servidor.sql) ----------
-- 1. As funções simples passam a procurar só no esquema «public» (regra 0011).
alter function public.num(text) set search_path = public;
alter function public.dia(text) set search_path = public;
alter function public.uuid_ou_nulo(text) set search_path = public;
alter function public.menu_de(text, jsonb) set search_path = public;

-- 2. As funções que só os gatilhos usam deixam de poder ser chamadas de fora (regras 0028 e 0029). Os gatilhos continuam a correr.
revoke execute on function public.exploracao_criada(), public.utilizador_criado(), public.utilizador_mudou(), public.perfil_antes(), public.registo_antes() from public, anon, authenticated;

-- 3. Índices nas ligações entre tabelas (regra 0001).
create index if not exists avisos_dias_exploracao on public.avisos_dias (exploracao_id);
create index if not exists exploracoes_criado_por on public.exploracoes (criado_por);
create index if not exists membros_user on public.membros (user_id);
create index if not exists rega_comandos_exploracao on public.rega_comandos (exploracao);

-- 4. As mesmas permissões, com a conta de quem pede lida uma vez por pedido em vez de uma vez por linha (regra 0003).
alter policy adm_ler on public.admins using (public.e_admin() or user_id = (select auth.uid()));
alter policy aud_ler on public.auditoria using (
  public.e_admin() or alvo_user = (select auth.uid()) or quem = (select auth.uid())
  or (alvo_exp is not null and exists (select 1 from public.membros m where m.exploracao_id = alvo_exp and m.user_id = (select auth.uid()) and m.papel = 'dono')));
alter policy exp_criar on public.exploracoes with check (public.conta_ativa() and criado_por = (select auth.uid()));
alter policy exp_ler on public.exploracoes using (public.conta_ativa() and (public.e_admin() or (apagada_em is null and (public.e_membro(id) or criado_por = (select auth.uid())))));
alter policy mem_apagar on public.membros using (public.e_dono(exploracao_id) or user_id = (select auth.uid()));
alter policy perfil_ler on public.perfis using (user_id = (select auth.uid()) or public.e_admin());
alter policy perfil_mudar on public.perfis using (user_id = (select auth.uid()) or public.e_admin()) with check (user_id = (select auth.uid()) or public.e_admin());
