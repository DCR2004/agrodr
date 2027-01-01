-- AgroDR · reforço do servidor (análise de 01-01-2027). Instalado a 01-01-2027. Pode correr mais de uma vez. Não toca em nenhum registo.
-- Segue as recomendações do verificador do Supabase: https://supabase.com/docs/guides/database/database-linter
begin;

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

commit;
