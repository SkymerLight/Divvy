# Divvy

Finanças pessoais e divididas, em salas. O Divvy separa três coisas que costumam se misturar: **quem pagou**, **quem consumiu** e **quem assume** cada despesa.

> Em desenvolvimento (0.1.0), para uso pessoal. O que já funciona e o que falta está no [roadmap](docs/roadmap.md).

## O que já funciona

- Conta por e-mail e senha, com a sessão guardada no Keychain/Keystore.
- Salas com pessoas que ainda não têm conta. O convite liga a conta à pessoa e mantém todo o histórico.
- Permissões de administrador, participante e visualizador, aplicadas no banco.
- Despesas divididas por igual, por item, por valor ou por percentual, com prévia e soma exata em centavos.
- Saldos e sugestão de acertos com o menor número de transferências.
- Pagamentos parciais ou totais, com confirmação de quem recebeu.
- Histórico de alterações que ninguém consegue editar.

## Tecnologias

Expo SDK 58 (React Native) com TypeScript para Android e iOS, PostgreSQL com RLS no Supabase e um motor financeiro em TypeScript puro. Os motivos estão em [arquitetura](docs/arquitetura.md).

| Pasta | Conteúdo |
|---|---|
| `apps/mobile` | Aplicativo Android e iOS |
| `packages/core` | Motor financeiro, sem dependências |
| `supabase` | Migrations e testes do banco |
| `tools` | Backend local de desenvolvimento |
| `docs` | Arquitetura, dados, regras financeiras, publicação |

## Rodar no computador

Precisa apenas do Node 22.13 ou mais novo. Não precisa de Docker.

```sh
npm install
cp apps/mobile/.env.example apps/mobile/.env.local
npm run backend:local   # em um terminal
npm run app -- --web    # em outro
```

O backend local usa o mesmo SQL de produção e guarda os dados em `.dados-locais/`. Ele só responde neste computador e não tem tempo real. Para usar no celular, siga [configuração](docs/configuracao.md).

## Testes

```sh
npm run check        # tipos e todos os testes
npm run test:core    # motor financeiro
npm run test:banco   # permissões, convites, concorrência e saldos no Postgres
```
