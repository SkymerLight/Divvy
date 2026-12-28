# Usar no celular

O celular precisa de um servidor na internet. O app usa o Supabase.

1. Crie um projeto em supabase.com. Escolha a região de São Paulo.
2. Na raiz do repositório, aplique o banco:
   ```sh
   npx supabase login
   npx supabase init
   npx supabase link --project-ref SEU_PROJETO
   npx supabase db push
   ```
3. Em Authentication, defina senha mínima de 8 caracteres e mantenha a confirmação de e-mail ligada.
4. Em Project Settings, API Keys, copie a URL e a chave **publishable** para `apps/mobile/.env.local`.
5. Rode `npm run app` e leia o QR code com o Expo Go, no Android ou no iPhone.

| Variável | Conteúdo |
|---|---|
| `EXPO_PUBLIC_SUPABASE_URL` | URL do projeto |
| `EXPO_PUBLIC_SUPABASE_KEY` | Chave publishable, que é pública por projeto |

A chave secreta (`sb_secret_…` ou `service_role`) ignora todas as permissões. Ela nunca entra no app nem no repositório.

## Backup

O plano gratuito não faz backup automático. `npx supabase db dump --data-only -f backup.sql` gera uma cópia dos dados. Guarde fora do repositório.
