# Arquitetura

## Ponto de partida

Em 28/12/2026 o repositório estava vazio, sem commits. Não havia código, dependências ou funcionalidades a preservar.

## Expo ou Flutter

| | React Native com Expo | Flutter |
|---|---|---|
| Interface | Componentes nativos de cada sistema | Desenha os próprios componentes; aparência idêntica |
| Linguagem | TypeScript no app, no motor e nos testes | Dart só no app |
| iOS sem Mac | Compila na nuvem pelo EAS | Precisa de Mac ou CI com macOS |
| Atualização | Troca o JavaScript sem reinstalar (EAS Update) | Reinstala a cada versão, ou usa serviço de terceiros |
| Pontos fracos | Uma versão nova do SDK a cada poucos meses, com migração | Menos natural no iOS; ferramentas pesadas |

**Escolha: Expo.** Não há Mac disponível, e o iOS precisa existir desde o começo. Usar uma linguagem só permite que o app e os testes compartilhem o mesmo motor financeiro.

PWA foi descartado: notificações, armazenamento seguro e uso offline são mais frágeis no iOS.

## Supabase

O domínio é relacional e depende de transações, por isso PostgreSQL. O Supabase entrega Postgres, autenticação, tempo real e arquivos em um serviço só, e tudo que é regra fica em SQL comum, que pode ser levado para outro Postgres.

O Firebase foi descartado por não ter restrições relacionais para garantir somas. Um servidor próprio foi descartado pelo trabalho de operar algo para uso pessoal.

## Quem é responsável por quê

```
App (Expo) ── packages/core: calcula a divisão e mostra a prévia
   │
   │ RPC (HTTPS)                    ▲ avisos em tempo real ("mudou")
   ▼                                │
Postgres: confere permissão e somas, grava e audita em uma transação
```

- **O app nunca escreve em tabelas.** Só chama funções como `save_expense`. Cada uma confere o papel da pessoa na sala.
- **O app propõe a divisão, o banco confere.** A despesa só é gravada se pago = itens = partes = total.
- **Saldo não é armazenado.** É sempre a soma dos lançamentos, então não fica desatualizado.
- **O tempo real só avisa.** Os dados vêm de uma leitura nova, sujeita às permissões. O app também relê ao reconectar, ao voltar para a frente e a cada minuto.

## Concorrência e duplicidade

- O aparelho gera o id do lançamento. Reenviar depois de uma queda devolve o mesmo registro.
- Toda despesa tem versão. Editar ou excluir uma versão antiga é recusado com aviso.
- Mudanças de administrador e entrada por convite travam a sala, para não haver sala sem administrador nem convite usado duas vezes.

## Riscos conhecidos

| Risco | Situação |
|---|---|
| Plano gratuito do Supabase pausa após cerca de uma semana sem uso e não tem backup automático | Exportar o banco com frequência, ou assinar o plano pago antes de depender dele |
| iOS exige conta Apple Developer paga para distribuir | Até lá, usar pelo Expo Go |
| O repositório é público | Nenhum segredo entra no código; confira antes de cada commit |
| Dependências das ferramentas de build com alertas no `npm audit` | Dependem de correção no Expo; não usar `npm audit fix --force`, que troca versões incompatíveis |

## Identidade visual

A marca é um **D repartido**. A mesma ideia vira o elemento central do app, a **barra de partes**: uma barra dividida na proporção de cada pessoa, sempre com a mesma cor por pessoa dentro da sala.

- Verde-petróleo `#0B5D51` como cor principal. Verde para receber e terracota para dever, sempre com texto junto.
- Cada sala tem cor própria no cabeçalho. O fundo neutro indica que você está fora de uma sala.
- Fonte Figtree, com algarismos de largura fixa nos valores.
- Temas claro e escuro seguem o sistema. Cores em `apps/mobile/src/ui/tema.ts`.
