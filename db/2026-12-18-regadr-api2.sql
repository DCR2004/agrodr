-- AgroDR · 18-12-2026 · RegaDR API 2 (regadr-ligacao/REGADR.md, secção 3)
-- Pedidos de programas (gravar/apagar, v 2), eventos de fertirrega, pedidos de programas válidos 7 dias, cancelar pedidos.
-- Pode correr-se mais de uma vez.

alter table public.rega_eventos drop constraint if exists rega_eventos_tipo_check;
alter table public.rega_eventos add constraint rega_eventos_tipo_check check (tipo in ('rega', 'alarme', 'modo', 'fertirrega'));

-- Dono: envia um comando assinado; o Raspberry volta a verificar tudo.
--  * RegaDR (API 2, regadr-ligacao/REGADR.md): só gravar e apagar programas de rega (pedidos v 2, até 9000 bytes);
--  * outros sistemas: parar, repor automático, iniciar um programa (até 600 bytes).
create or replace function public.rega_enviar_comando(p_disp uuid, p_pedido jsonb, p_assinatura text, p_chave text)
returns uuid language plpgsql volatile security definer set search_path = public as $$
declare e uuid; c uuid; n int; tp text;
begin
  select exploracao, tipo into e, tp from public.rega_dispositivos where id = p_disp;
  if e is null or auth.uid() is null or not public.e_dono(e) then raise exception 'Só o dono da exploração envia comandos ao sistema de rega.'; end if;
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
  if auth.uid() is null or not public.e_dono(e) then raise exception 'Só o dono da exploração cancela pedidos.'; end if;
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
