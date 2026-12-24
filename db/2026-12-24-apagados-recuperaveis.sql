-- AgroDR — contas e unidades de exploração apagadas ficam recuperáveis (24-12-2026).
-- Quando o próprio utilizador apaga a conta ou o proprietário apaga a unidade de exploração, nada é apagado de facto:
-- fica marcado como apagado, deixa de ser acessível e aparece na página de administração, onde o administrador
-- pode restaurar (por exemplo, se a conta tiver sido usada por outra pessoa) ou apagar definitivamente.
-- Correr uma vez no «SQL Editor» do Supabase. Pode voltar a correr.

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
