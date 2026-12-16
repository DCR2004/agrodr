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
  if not public.e_dono(exp) then raise exception 'Só o dono da exploração pode convidar.'; end if;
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
