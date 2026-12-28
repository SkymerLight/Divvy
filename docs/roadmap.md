# Roadmap

Uma etapa só termina com dados persistidos, regra no banco e testes.

- [x] **1. Análise e planejamento**
- [ ] **2. Fundação**: feito o projeto, banco, login, perfil, componentes e navegação. Falta recuperar senha.
- [ ] **3. Salas**: feitas criação, convites, vínculo de conta, permissões e isolamento. Falta editar a sala, foto e conferir o tempo real em um projeto Supabase.
- [ ] **4. Motor financeiro**: feitas as divisões, saldos, compensação, pagamentos e auditoria. Falta tela para editar despesa, vários pagadores, divisão por quantidade e anexos. O banco e o motor já aceitam os três primeiros.
- [ ] **5. Financeiro pessoal**: contas, receitas, cartões, faturas, parcelas, metas e painel. O cálculo de parcelas já existe.
- [ ] **6. Colaboração**: notificações push, relatórios da sala e fechamento mensal com aviso de alteração em período fechado.
- [ ] **7. Avançado**: lançar por texto, exportar PDF, CSV e Excel, e usar offline.
- [ ] **8. Publicação**: instaladores, versões, tela de atualização e lojas.

## Offline

Hoje o app precisa de conexão para abrir dados e lançar. O id gerado no aparelho já permite uma fila de envio sem duplicar. Na etapa 7, criar despesas deve funcionar offline. Aceitar convites, mudar permissões e confirmar pagamentos continuarão exigindo conexão, porque dependem do estado atual da sala.
