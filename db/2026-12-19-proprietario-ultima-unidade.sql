-- AgroDR · 19-12-2026 · «dono» passa a «proprietário» nas mensagens; última unidade de exploração aberta por cada pessoa.
-- Pode correr-se mais de uma vez.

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
