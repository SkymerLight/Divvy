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

## Gerar o APK no Windows

`npm run apk` compila, assina e confere `Instaladores/Divvy-<versão>.apk`. Precisa do
Android Studio e do `.env.local` apontando para o Supabase. A compilação usa `C:\divvy-build`.

- A pasta `chaves/` é criada na primeira vez e não vai para o GitHub. Guarde uma cópia:
  sem ela, não dá para atualizar um Divvy já instalado.
- Para o Android aceitar uma atualização, aumente `android.versionCode` no `app.json`.
- `react-native-worklets` e `react-native-reanimated` ficam fixados em `overrides`:
  versões mais novas que as do Expo quebram a compilação.
