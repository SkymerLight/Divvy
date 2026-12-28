// Postgres embutido (PGlite) com o mínimo do Supabase que as migrations usam.
// Serve aos testes e ao backend local; não é usado em produção.
import { readdir, readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';

const PASTA = new URL('../supabase/migrations/', import.meta.url);

const BASE_SUPABASE = `
  create role anon nologin; create role authenticated nologin;
  create schema auth;
  create table auth.users (
    id uuid primary key default gen_random_uuid(),
    email text unique, raw_user_meta_data jsonb not null default '{}', senha_local text
  );
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant usage on schema auth, public to anon, authenticated;
  grant execute on function auth.uid() to anon, authenticated;
  alter default privileges in schema public grant all on tables to anon, authenticated;
  alter default privileges in schema public grant all on functions to anon, authenticated;
  create table auth.migrations_locais (arquivo text primary key);
`;

export async function abrirBanco(pasta) {
  const db = await PGlite.create(pasta);
  const { rows } = await db.query(`select to_regclass('auth.migrations_locais') is not null as pronto`);
  if (!rows[0].pronto) await db.exec(BASE_SUPABASE);
  const aplicadas = new Set((await db.query('select arquivo from auth.migrations_locais')).rows.map((r) => r.arquivo));
  for (const arquivo of (await readdir(PASTA)).filter((a) => a.endsWith('.sql')).sort()) {
    if (aplicadas.has(arquivo)) continue;
    const sql = await readFile(new URL(arquivo, PASTA), 'utf8');
    await db.transaction(async (tx) => {
      await tx.exec(sql);
      await tx.query('insert into auth.migrations_locais values ($1)', [arquivo]);
    });
  }
  return db;
}

/** Executa como o usuário faria pela API: papel `authenticated` e RLS ligada. */
export function comoUsuario(db, usuario, executar) {
  return db.transaction(async (tx) => {
    await tx.query(`select set_config('request.jwt.claim.sub', $1, true)`, [usuario ?? '']);
    await tx.exec(`set local role ${usuario ? 'authenticated' : 'anon'}`);
    return executar(tx);
  });
}
