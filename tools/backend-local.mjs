// Backend de DESENVOLVIMENTO: imita as rotas do Supabase que o app usa, sobre o
// mesmo SQL das migrations. Só escuta em 127.0.0.1. Não use em produção.
import { createHmac, randomBytes, randomUUID, scryptSync, timingSafeEqual } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import { abrirBanco, comoUsuario } from './banco-local.mjs';

const PORTA = 54321;
const pasta = fileURLToPath(new URL('../.dados-locais/', import.meta.url));
mkdirSync(pasta, { recursive: true });
const arquivoSegredo = `${pasta}segredo`;
if (!existsSync(arquivoSegredo)) writeFileSync(arquivoSegredo, randomBytes(32).toString('hex'));
const SEGREDO = readFileSync(arquivoSegredo, 'utf8');
const db = await abrirBanco(`${pasta}banco`);

const b64 = (v) => Buffer.from(JSON.stringify(v)).toString('base64url');
const assinar = (corpo) => createHmac('sha256', SEGREDO).update(corpo).digest('base64url');
function token(sub, tipo, segundos) {
  const corpo = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub, tipo, role: 'authenticated', exp: Math.floor(Date.now() / 1000) + segundos })}`;
  return `${corpo}.${assinar(corpo)}`;
}
function lerToken(texto, tipo) {
  const [h, p, s] = (texto ?? '').split('.');
  if (!s || s !== assinar(`${h}.${p}`)) return null;
  const dados = JSON.parse(Buffer.from(p, 'base64url'));
  return dados.tipo === tipo && dados.exp > Date.now() / 1000 ? dados.sub : null;
}
const hash = (senha, sal) => `${sal}:${scryptSync(senha, sal, 32).toString('hex')}`;
const confere = (senha, salvo) => timingSafeEqual(Buffer.from(hash(senha, salvo.split(':')[0])), Buffer.from(salvo));

const usuario = (u) => ({
  id: u.id, email: u.email, aud: 'authenticated', role: 'authenticated', app_metadata: {},
  user_metadata: u.raw_user_meta_data, created_at: new Date(0).toISOString(),
});
const sessao = (u) => ({
  access_token: token(u.id, 'acesso', 3600), refresh_token: token(u.id, 'renovacao', 30 * 86400),
  token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, user: usuario(u),
});
const erroAuth = (codigo, msg) => [400, { code: 400, error_code: codigo, msg }];
const buscar = async (campo, v) => (await db.query(`select * from auth.users where ${campo} = $1`, [v])).rows[0];

async function rotear(req, url, corpo) {
  const portador = (req.headers.authorization ?? '').replace(/^Bearer /, '');
  if (url.pathname === '/auth/v1/signup') {
    const email = String(corpo.email ?? '').trim().toLowerCase();
    if (String(corpo.password ?? '').length < 8) return erroAuth('weak_password', 'Password should be at least 8 characters');
    if (await buscar('email', email)) return erroAuth('user_already_exists', 'User already registered');
    const { rows } = await db.query(
      'insert into auth.users (id, email, raw_user_meta_data, senha_local) values ($1, $2, $3, $4) returning *',
      [randomUUID(), email, corpo.data ?? {}, hash(corpo.password, randomBytes(16).toString('hex'))]);
    return [200, sessao(rows[0])];
  }
  if (url.pathname === '/auth/v1/token') {
    if (url.searchParams.get('grant_type') === 'refresh_token') {
      const id = lerToken(corpo.refresh_token, 'renovacao');
      const u = id && (await buscar('id', id));
      return u ? [200, sessao(u)] : erroAuth('refresh_token_not_found', 'Invalid Refresh Token');
    }
    const u = await buscar('email', String(corpo.email ?? '').trim().toLowerCase());
    if (!u || !confere(String(corpo.password ?? ''), u.senha_local)) return erroAuth('invalid_credentials', 'Invalid login credentials');
    return [200, sessao(u)];
  }
  if (url.pathname === '/auth/v1/logout') return [204];
  const id = lerToken(portador, 'acesso');
  if (url.pathname === '/auth/v1/user') {
    const u = id && (await buscar('id', id));
    return u ? [200, usuario(u)] : [401, { msg: 'invalid JWT' }];
  }
  const funcao = /^\/rest\/v1\/rpc\/([a-z_]+)$/.exec(url.pathname)?.[1];
  if (funcao) {
    const nomes = Object.keys(corpo);
    const { rows: [info] } = await db.query(
      `select proretset, proargnames from pg_proc where proname = $1 and pronamespace = 'public'::regnamespace`, [funcao]);
    if (!info || nomes.some((n) => !info.proargnames?.includes(n))) return [404, { code: 'PGRST202', message: 'Função não encontrada' }];
    try {
      const { rows } = await comoUsuario(db, id, (tx) => tx.query(
        `select * from public.${funcao}(${nomes.map((n, i) => `${n} => $${i + 1}`).join(', ')})`, Object.values(corpo)));
      return [200, info.proretset ? rows : (Object.values(rows[0] ?? {})[0] ?? null)];
    } catch (e) {
      return [400, { code: e.code, message: e.message, details: null, hint: null }];
    }
  }
  return [404, { message: 'Rota não existe no backend local' }];
}

createServer(async (req, res) => {
  res.setHeader('access-control-allow-origin', '*');
  res.setHeader('access-control-allow-headers', req.headers['access-control-request-headers'] ?? '*');
  res.setHeader('access-control-allow-methods', 'GET, POST, OPTIONS');
  if (req.method === 'OPTIONS') return res.writeHead(204).end();
  try {
    let texto = '';
    for await (const parte of req) texto += parte;
    const [status, dados] = await rotear(req, new URL(req.url, 'http://localhost'), texto ? JSON.parse(texto) : {});
    res.writeHead(status, { 'content-type': 'application/json' }).end(status === 204 ? undefined : JSON.stringify(dados));
  } catch (e) {
    console.error(e);
    res.writeHead(500, { 'content-type': 'application/json' }).end(JSON.stringify({ message: 'Erro no backend local' }));
  }
}).listen(PORTA, '127.0.0.1', () => console.log(`Backend local em http://127.0.0.1:${PORTA}`));
