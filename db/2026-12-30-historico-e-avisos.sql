-- AgroDR, 30-12-2026: menus novos nas permissões, histórico de alterações e avisos fora do site.
-- Correr uma vez no «SQL Editor» do Supabase. Pode correr-se mais do que uma vez. Nenhum registo é lido, alterado ou apagado.

-- 1. Permissões das coleções novas: custos que se repetem, orçamento e lista de compras seguem o menu Custos; entregas de embalagens vazias, o menu Fitossanidade.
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

create or replace function public.pode_ler(exp uuid, colecao text)
returns boolean language sql stable security definer set search_path = public as $$
  select case when colecao in ('custo', 'receita', 'venda', 'compra', 'doc', 'inv', 'acerto', 'fixo', 'orcam', 'lcompra') then public.pode_menu(exp, 'custos', 'v')
              when colecao in ('presenca', 'justif', 'valdia') then public.pode_menu(exp, 'maodeobra', 'v')
              else public.e_membro(exp) end;
$$;

-- 2. O histórico também entra na cópia de segurança diária e na reposição.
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
