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
      'auditoria', (select coalesce(json_agg(x), '[]') from public.auditoria x))),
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
  if p_tabela not in ('perfis', 'admins', 'exploracoes', 'membros', 'registos', 'rega_dispositivos', 'rega_eventos', 'rega_comandos', 'auditoria') then raise exception 'tabela desconhecida: %', p_tabela; end if;
  -- colunas que existem nas duas pontas (a cópia pode ser de uma versão anterior)
  select string_agg(quote_ident(column_name), ', ' order by ordinal_position) into cols from information_schema.columns
    where table_schema = 'public' and table_name = p_tabela and (p_linhas->0) ? column_name;
  if cols is null then return 0; end if;
  if p_tabela = 'registos' then alter table public.registos disable trigger registo_antes; end if;
  pk := case p_tabela when 'perfis' then '(user_id)' when 'membros' then '(exploracao_id, user_id)' end;
  execute format('insert into public.%I (%s) overriding system value select %s from jsonb_populate_recordset(null::public.%I, $1) on conflict %s', p_tabela, cols, cols, p_tabela,
    case when pk is null then 'do nothing' else pk || ' do update set ' || (select string_agg(c || ' = excluded.' || c, ', ') from unnest(string_to_array(cols, ', ')) c) end) using p_linhas;
  get diagnostics n = row_count;
  if p_tabela = 'registos' then alter table public.registos enable trigger registo_antes; end if;
  if p_tabela in ('rega_eventos', 'auditoria') then execute format('select setval(pg_get_serial_sequence(%L, ''id''), greatest((select coalesce(max(id), 1) from public.%I), 1))', 'public.' || p_tabela, p_tabela); end if;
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
