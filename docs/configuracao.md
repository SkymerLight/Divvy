# Usar no celular

O celular precisa de um servidor na internet. O app usa o Supabase.

1. Crie um projeto em supabase.com, na região de São Paulo. Guarde a senha do banco em um gerenciador de senhas.
2. Na raiz do repositório, aplique o banco. O `login` abre o navegador, e o código do projeto é o trecho antes de `.supabase.co` na URL:
   ```sh
   npx supabase login
   npx supabase link --project-ref SEU_PROJETO
   npx supabase db push --remote
   ```
3. Em Authentication, defina senha mínima de 8 caracteres e escolha como tratar a confirmação de e-mail (abaixo).
4. Copie a URL do projeto e a chave **publishable** para `apps/mobile/.env.local`.
5. Rode `npm run app` e leia o QR code com o Expo Go, no Android ou no iPhone, na mesma rede Wi-Fi do computador.

## Confirmação de e-mail

O envio padrão do Supabase só entrega para membros da sua organização, com poucas mensagens por hora. Outras pessoas não recebem a confirmação e não conseguem entrar. Há duas saídas:

- **Configurar um SMTP próprio** e manter a confirmação ligada. É o certo antes de abrir o app para mais gente.
- **Desligar a confirmação** enquanto o uso é entre conhecidos. O risco é alguém criar conta com um e-mail que não é seu. Isso não dá acesso a nenhuma sala, que continua exigindo convite.

| Variável | Conteúdo |
|---|---|
| `EXPO_PUBLIC_SUPABASE_URL` | URL do projeto |
| `EXPO_PUBLIC_SUPABASE_KEY` | Chave publishable, que é pública por projeto |

A chave secreta (`sb_secret_…` ou `service_role`) ignora todas as permissões. Ela nunca entra no app nem no repositório.

## Backup

O plano gratuito não faz backup automático. `npx supabase db dump --data-only -f backup.sql` gera uma cópia dos dados. Guarde fora do repositório.
