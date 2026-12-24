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
