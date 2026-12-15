// AgroGestor — configuração pública da instalação.
// A chave do Supabase aqui é a chave PÚBLICA (anon / publishable): pode estar no código da página.
// A segurança dos dados vem das regras de acesso por linha (RLS) definidas em db/schema.sql.
window.AG_CONFIG = {
  supabase: { url: '', chave: '' },
  sifito_url: '', // vazio: usa dados/sifito/ do próprio site
};
