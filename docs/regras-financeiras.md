# Regras financeiras

Valores são inteiros em centavos, no app e no banco.

## Pagar, consumir e assumir

Emprestei o cartão e João comprou R$ 250. Eu paguei, João consumiu, João assume R$ 250. Meu gasto é R$ 0 e tenho R$ 250 a receber.

## Saldo

```
saldo = pago − assumido + acertos enviados − acertos recebidos
```

Positivo: a receber. Negativo: a pagar. A soma da sala é sempre zero. Só pagamentos confirmados contam.

## Arredondamento

Cada pessoa recebe a parte inteira e os centavos que sobram vão para os maiores restos. Em empate, segue a ordem de entrada na sala. Em compras por item, os centavos são revezados. R$ 10,00 por três: 3,34 + 3,33 + 3,33.

## Sugestão de acertos

O mínimo de transferências depende de achar o maior número de subgrupos que se quitam entre si. O cálculo é exato com até 15 pessoas com saldo aberto. Acima disso a sugestão continua correta, com no máximo *n − 1* transferências, mas pode não ser a menor.

## Pagamentos

- Registrado por quem recebeu ou por um administrador: vale na hora.
- Registrado por quem pagou: espera confirmação e não muda o saldo até lá.
- Desfazer um pagamento confirmado cabe a quem recebeu ou a um administrador.

## Parcelas e faturas

O cálculo já existe em `packages/core/src/cartao.ts`, ainda sem tela. As parcelas somam exatamente a compra, e a primeira leva os centavos que sobram. Compra no dia do fechamento entra na fatura seguinte. Confira essa regra com o seu banco.
