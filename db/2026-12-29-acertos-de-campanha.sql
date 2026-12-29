-- Acertos de campanha (coleção «acerto»): pertencem ao menu Custos, como as vendas.
-- Sem isto, o proprietário já os grava; com isto, quem tem o menu Custos também os vê e edita, e quem não o tem deixa de os ver.
-- Só muda duas funções de permissões: nenhum registo é lido, alterado ou apagado. Pode correr-se mais do que uma vez.
create or replace function public.menu_de(colecao text, dados jsonb)
returns text language sql immutable as $$
  select case
    when colecao in ('custo', 'receita', 'venda', 'compra', 'doc', 'inv', 'ent', 'acerto') then 'custos'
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

create or replace function public.pode_ler(exp uuid, colecao text)
returns boolean language sql stable security definer set search_path = public as $$
  select case when colecao in ('custo', 'receita', 'venda', 'compra', 'doc', 'inv', 'acerto') then public.pode_menu(exp, 'custos', 'v')
              when colecao in ('presenca', 'justif', 'valdia') then public.pode_menu(exp, 'maodeobra', 'v')
              else public.e_membro(exp) end;
$$;
