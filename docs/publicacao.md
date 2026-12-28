# Publicação e atualização

**Hoje:** o GitHub Actions confere tipos, testes e o empacotamento de Android e iOS a cada envio. Ainda não gera instaladores nem publica versões.

**Planejado para a etapa 8:**

| | Android | iOS |
|---|---|---|
| Primeira instalação | APK no GitHub Releases, depois Google Play | TestFlight, depois App Store |
| Mudança só de JavaScript | EAS Update, com progresso real do download | EAS Update |
| Mudança nativa | Baixa o APK e o Android pede confirmação | A loja atualiza; o app só pode avisar e abrir a loja |

- Nenhum sistema permite que um app comum se reinstale em silêncio. O Divvy vai avisar e orientar, sem prometer isso.
- O iOS não instala nada vindo do GitHub. As notas de versão podem vir de lá; o app, não.
- Publicar uma versão exigirá aprovação manual no GitHub.
- A chave de assinatura do Android não pode ser perdida nem ir para o repositório. Sem ela não há como atualizar um app já instalado.
