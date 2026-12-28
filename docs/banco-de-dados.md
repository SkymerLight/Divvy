# Banco de dados

O SQL em `supabase/migrations` é a fonte da verdade. Este documento explica as ideias.

| Tabela | Função financeira |
|---|---|
| `profiles` | Nome da conta. Visível só para a própria pessoa |
| `rooms` | Sala |
| `room_members` | Quem tem saldo na sala. A conta (`user_id`) é opcional |
| `room_invitations` | Convites. Com `member_id`, liga a conta a alguém que já existe |
| `expenses` | O fato: o que foi comprado, quando e por quanto |
| `expense_payers` | De quem saiu o dinheiro |
| `expense_items` | Itens da compra. Despesa simples tem um item |
| `expense_shares` | Quem assume, e quanto |
| `expense_consumers` | Quem usou. Informativo, não muda saldo |
| `payments` | Acerto de dívida. Nunca conta como consumo |
| `audit_logs` | O que mudou, quem mudou e quando |

## Garantias dentro do banco

- Chaves compostas com `room_id` impedem ligar uma despesa a alguém de outra sala.
- Gatilhos no fim da transação exigem que os totais fechem.
- `audit_logs` recusa alteração e exclusão, inclusive do dono do banco (que ainda poderia desativar o gatilho).
- RLS em todas as tabelas. Escrita direta revogada: só as funções gravam.
- Despesas são marcadas como excluídas, não apagadas.

## Regras para novas migrations

- Nunca altere uma migration que já foi aplicada em produção. Crie outra.
- O Supabase libera tabelas e funções novas por padrão. Toda migration nova precisa ativar RLS e revogar o acesso de `anon`.

## Próxima parte: financeiro pessoal

Contas, cartões, faturas, receitas e metas ficarão em tabelas próprias, visíveis apenas para o dono. Uma compra no cartão que pertence a uma sala terá dois registros ligados:

- o **lançamento pessoal**, com cartão, parcelas e fatura, que só o dono vê;
- a **despesa da sala**, com descrição, valor e divisão, que todos veem.

A ligação fica no lado pessoal, então quem está na sala não descobre qual cartão foi usado. Pagar a fatura será uma transferência entre contas, não uma nova despesa.
