-- Atualização de 18-12-2026: permissões por menu nas unidades de exploração partilhadas.
-- Correr uma vez no SQL Editor do Supabase (é seguro correr de novo). O mesmo conteúdo está no fim de db/schema.sql.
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
    when colecao in ('custo', 'receita', 'venda', 'compra', 'doc', 'inv', 'ent') then 'custos'
    when colecao in ('trab', 'presenca', 'justif', 'valdia', 'ordem') then 'maodeobra'
    when colecao in ('setor', 'contador') then 'rega'
    when colecao = 'rec' then 'fitossanidade'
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
  select case when colecao in ('custo', 'receita', 'venda', 'compra', 'doc', 'inv') then public.pode_menu(exp, 'custos', 'v')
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
  if not public.e_dono(exp) then raise exception 'Só o dono da exploração pode mudar as permissões.'; end if;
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
