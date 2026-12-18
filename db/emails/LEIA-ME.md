# E-mails do AgroDR em português

O Supabase só deixa mudar o assunto e o texto dos e-mails depois de configurar um servidor de e-mail próprio (SMTP),
em Autenticação › E-mails › Configurações SMTP. Depois disso, em Autenticação › E-mails › Modelos:

| Modelo no Supabase | Ficheiro | Assunto |
|---|---|---|
| Confirm signup (Confirme o cadastro) | confirmar-conta.html | Confirme a sua conta no AgroDR |
| Reset password (Redefinir senha) | recuperar-senha.html | Recuperar a palavra-passe do AgroDR |
| Change email address | mudar-email.html | Confirme o novo e-mail no AgroDR |

As variáveis `{{ .ConfirmationURL }}`, `{{ .Email }}` e `{{ .NewEmail }}` são as do Supabase
(https://supabase.com/docs/guides/auth/auth-email-templates).
