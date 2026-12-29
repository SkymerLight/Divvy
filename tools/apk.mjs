// Gera o APK assinado do Divvy no Windows: npm run apk
// Compila em C:\divvy-build porque o CMake falha com acentos e caminhos longos.
import { execFileSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { appendFileSync, cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = resolve(fileURLToPath(new URL('..', import.meta.url)));
const obra = 'C:\\divvy-build';
const java = process.env.JAVA_HOME ?? 'C:\\Program Files\\Android\\Android Studio\\jbr';
const sdk = process.env.ANDROID_HOME ?? join(process.env.LOCALAPPDATA, 'Android', 'Sdk');
const env = { ...process.env, JAVA_HOME: java, ANDROID_HOME: sdk, CI: '1', NODE_ENV: 'production' };
const rodar = (programa, args, cwd = obra) => execFileSync(programa, args, { cwd, env, stdio: 'inherit' });
const cmd = (linha, cwd = obra) => rodar('cmd.exe', ['/d', '/s', '/c', linha], cwd);

const configuracao = join(raiz, 'apps/mobile/.env.local');
if (!/^EXPO_PUBLIC_SUPABASE_URL=https:/m.test(readFileSync(configuracao, 'utf8'))) {
  throw new Error('O .env.local precisa apontar para o Supabase (https), não para o backend local.');
}

// A chave identifica o Divvy para o Android. Perdê-la impede atualizar o app já
// instalado; por isso nunca é recriada se a pasta existir.
const chaves = join(raiz, 'chaves');
const loja = join(chaves, 'divvy.jks');
const senha = join(chaves, 'senha.txt');
if (!existsSync(chaves)) {
  mkdirSync(chaves);
  writeFileSync(senha, randomBytes(24).toString('hex'));
  rodar(join(java, 'bin/keytool.exe'), ['-genkeypair', '-keystore', loja, '-storetype', 'PKCS12', '-alias', 'divvy',
    '-keyalg', 'RSA', '-keysize', '4096', '-validity', '12000', '-storepass:file', senha, '-dname', 'CN=Divvy'], raiz);
}
if (!existsSync(loja) || !existsSync(senha)) throw new Error('A pasta chaves está incompleta. Restaure o backup.');

mkdirSync(obra, { recursive: true });

// O ninja do CMake 3.22 (padrão) não abre caminhos acima de 260 caracteres, e o
// Gradle só baixa sozinho a versão padrão. Este é o pacote oficial do Android SDK.
const cmake = join(obra, 'cmake-4.1.2');
if (!existsSync(join(cmake, 'bin/ninja.exe'))) {
  const resposta = await fetch('https://dl.google.com/android/repository/cmake-4.1.2-windows.zip');
  if (!resposta.ok) throw new Error(`Falha ao baixar o CMake: HTTP ${resposta.status}`);
  const zip = Buffer.from(await resposta.arrayBuffer());
  if (createHash('sha1').update(zip).digest('hex') !== '06bc3fe29aa49297dcc11a2ffe3a999445df05ae') {
    throw new Error('O CMake baixado não confere com o publicado pelo Google.');
  }
  mkdirSync(cmake, { recursive: true });
  writeFileSync(join(obra, 'cmake.zip'), zip);
  rodar('C:\\Windows\\System32\\tar.exe', ['-xf', join(obra, 'cmake.zip'), '-C', cmake]);
}
for (const item of ['apps', 'packages']) {
  rmSync(join(obra, item), { recursive: true, force: true });
  cpSync(join(raiz, item), join(obra, item), {
    recursive: true, filter: (p) => !/[\\/](node_modules|\.expo|dist|android|ios)$/.test(p),
  });
}
for (const item of ['package.json', 'package-lock.json']) writeFileSync(join(obra, item), readFileSync(join(raiz, item)));
cmd('npm ci --no-audit --no-fund');
const app = join(obra, 'apps/mobile');
cmd('npx expo prebuild -p android --clean --no-install', app);
writeFileSync(join(app, 'android/local.properties'),
  `sdk.dir=${sdk.replaceAll('\\', '/')}\ncmake.dir=${cmake.replaceAll('\\', '/')}\n`);
appendFileSync(join(app, 'android/gradle.properties'), '\nandroid.cmakeVersion=4.1.2\n');
cmd('.\\gradlew.bat :app:assembleRelease --no-daemon --max-workers=4 --console=plain -PreactNativeArchitectures=arm64-v8a,armeabi-v7a', join(app, 'android'));

const versao = JSON.parse(readFileSync(join(app, 'app.json'), 'utf8')).expo.version;
mkdirSync(join(raiz, 'Instaladores'), { recursive: true });
const destino = join(raiz, 'Instaladores', `Divvy-${versao}.apk`);
const ferramentas = join(sdk, 'build-tools', readdirSync(join(sdk, 'build-tools')).sort().at(-1));
const apksigner = ['-jar', join(ferramentas, 'lib/apksigner.jar')];
rodar(join(java, 'bin/java.exe'), [...apksigner, 'sign', '--ks', loja, '--ks-key-alias', 'divvy', '--ks-pass', `file:${senha}`,
  '--out', destino, join(app, 'android/app/build/outputs/apk/release/app-release.apk')], raiz);
rodar(join(java, 'bin/java.exe'), [...apksigner, 'verify', '--print-certs', destino], raiz);
console.log(`\nPronto: ${destino}`);
