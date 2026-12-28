import { randomUUID } from 'node:crypto';
import type { PGlite } from '@electric-sql/pglite';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { calcularSaldos, dividir, sugerirAcertos } from '../../packages/core/src/index';
// @ts-expect-error utilitário em JavaScript
import { abrirBanco, comoUsuario } from '../../tools/banco-local.mjs';

let db: PGlite;
let ana: string; let bia: string; let caio: string;
let sala: string;
let m: Record<string, string>;

const sql = async (quem: string | null, texto: string, args: unknown[] = []): Promise<any[]> =>
  (await comoUsuario(db, quem, (tx: any) => tx.query(texto, args))).rows;
const valor = async (quem: string | null, texto: string, args: unknown[] = []) =>
  Object.values((await sql(quem, texto, args))[0])[0] as any;

async function criarConta(nome: string): Promise<string> {
  const r = await db.query<{ id: string }>(
    'insert into auth.users (email, raw_user_meta_data) values ($1, $2) returning id',
    [`${randomUUID()}@teste.local`, { display_name: nome }]);
  return r.rows[0]!.id;
}
async function novaSala(dono: string, nomes: string[]): Promise<string> {
  return valor(dono, 'select create_room($1, $2, $3, $4, $5, $6)', [randomUUID(), 'Casa', '', 'home', '#0B5D51', nomes]);
}
async function membros(quem: string, id: string): Promise<Record<string, string>> {
  const s = await valor(quem, 'select get_room($1)', [id]);
  return Object.fromEntries(s.members.map((x: any) => [x.name, x.id]));
}
const convite = (membro: string | null = null) => valor(ana, 'select create_invitation($1, $2)', [sala, membro]);
const entrar = (quem: string, codigo: string) => valor(quem, 'select join_room($1)', [codigo]);

function dados(centavos: number, pagador: string, pessoas: string[], extra = {}) {
  return {
    description: 'Mercado', total_cents: centavos, spent_on: '2026-12-10', category: 'market',
    payment_method: 'credit', split_method: 'equal', payers: [{ member_id: pagador, amount_cents: centavos }],
    items: [{
      description: 'Mercado', amount_cents: centavos, consumers: pessoas,
      shares: dividir(centavos, { tipo: 'igual', participantes: pessoas })
        .map((p) => ({ member_id: p.participante, amount_cents: p.centavos })),
    }], ...extra,
  };
}
const salvar = (quem: string, d: object, id = randomUUID(), versao: number | null = null, s = sala) =>
  valor(quem, 'select save_expense($1, $2, $3, $4)', [id, s, d, versao]);
const pagar = (quem: string, de: string, para: string, centavos: number, id = randomUUID()) =>
  valor(quem, `select record_payment($1, $2, $3, $4, $5, '2026-12-11', 'pix')`, [id, sala, de, para, centavos]);
const saldo = async (membro: string) =>
  Number((await sql(ana, 'select * from room_balances($1)', [sala])).find((x) => x.member_id === membro).net_cents);

beforeAll(async () => { db = await abrirBanco(); }, 60_000);
beforeEach(async () => {
  [ana, bia, caio] = [await criarConta('Ana'), await criarConta('Bia'), await criarConta('Caio')];
  sala = await novaSala(ana, ['Bia', 'João']);
  m = await membros(ana, sala);
});

describe('salas e convites', () => {
  it('convite vincula a conta ao participante existente e preserva o histórico', async () => {
    await salvar(ana, dados(9000, m.Ana!, [m.Ana!, m.Bia!, m['João']!]));
    const codigo = await convite(m.Bia!);
    expect(await entrar(bia, `${codigo.slice(0, 5)}-${codigo.slice(5).toLowerCase()}`)).toBe(sala);
    const s = await valor(bia, 'select get_room($1)', [sala]);
    expect(s.my_member_id).toBe(m.Bia);
    expect(s.members).toHaveLength(3);
    expect(s.expenses).toHaveLength(1);
    expect(await saldo(m.Bia!)).toBe(-3000);
  });
  it('convite pessoal só funciona uma vez; expirado, revogado e inventado falham', async () => {
    const codigo = await convite(m.Bia!);
    await entrar(bia, codigo);
    await expect(entrar(caio, codigo)).rejects.toThrow(/convite não é válido/);
    const geral = await convite();
    await db.query(`update room_invitations set expires_at = now() - interval '1 minute' where code = $1`, [geral]);
    await expect(entrar(caio, geral)).rejects.toThrow(/convite não é válido/);
    const antigo = await convite();
    await convite();
    await expect(entrar(caio, antigo)).rejects.toThrow(/convite não é válido/);
    await expect(entrar(caio, 'AAAAAAAAAA')).rejects.toThrow(/convite não é válido/);
  });
  it('entrar duas vezes não duplica a pessoa', async () => {
    const codigo = await convite();
    await entrar(caio, codigo);
    await entrar(caio, codigo);
    expect((await sql(ana, 'select 1 from room_members where room_id = $1', [sala]))).toHaveLength(4);
  });
  it('remover tira o acesso, mantém o saldo e invalida convites', async () => {
    await entrar(bia, await convite(m.Bia!));
    const geral = await convite();
    await salvar(bia, dados(6000, m.Ana!, [m.Ana!, m.Bia!]));
    await sql(ana, 'select remove_member($1)', [m.Bia]);
    expect(await valor(bia, 'select count(*)::int from rooms')).toBe(0);
    expect(await saldo(m.Bia!)).toBe(-3000);
    await expect(entrar(bia, geral)).rejects.toThrow(/convite não é válido/);
    await expect(salvar(ana, dados(100, m.Ana!, [m.Bia!]))).rejects.toThrow(/saiu da sala/);
    await entrar(bia, await convite());
    expect((await valor(bia, 'select get_room($1)', [sala])).my_member_id).toBe(m.Bia);
  });
  it('a sala nunca fica sem administrador', async () => {
    await expect(sql(ana, 'select remove_member($1)', [m.Ana])).rejects.toThrow(/administrador/);
    await expect(sql(ana, `select set_member_role($1, 'viewer')`, [m.Ana])).rejects.toThrow(/administrador/);
  });
  it('salas diferentes não se misturam', async () => {
    const outra = await novaSala(ana, ['Zeca']);
    const mo = await membros(ana, outra);
    await salvar(ana, dados(5000, mo.Ana!, [mo.Zeca!]), randomUUID(), null, outra);
    expect(await saldo(m.Ana!)).toBe(0);
    await expect(salvar(ana, dados(5000, m.Ana!, [mo.Zeca!]))).rejects.toThrow(/foreign key/);
    const resumo = await sql(ana, `select * from my_rooms('2026-12-01')`);
    expect(resumo.map((r) => Number(r.net_cents)).sort()).toEqual([0, 5000]);
  });
  it('criar a mesma sala de novo não duplica participantes', async () => {
    const id = randomUUID();
    for (let i = 0; i < 2; i++) {
      await sql(ana, `select create_room($1, 'Viagem', '', 'plane', '#0B5D51', '{Zeca}')`, [id]);
    }
    expect(Object.keys(await membros(ana, id))).toHaveLength(2);
  });
});

describe('ordem', () => {
  it('as pessoas aparecem na ordem em que foram digitadas', async () => {
    const id = await novaSala(ana, ['Zeca', 'Bruno', 'Alice', 'Yara']);
    expect(Object.keys(await membros(ana, id))).toEqual(['Ana', 'Zeca', 'Bruno', 'Alice', 'Yara']);
  });
});

describe('segurança', () => {
  it('estranho não vê nem altera nada', async () => {
    const id = randomUUID();
    await salvar(ana, dados(1000, m.Ana!, [m.Bia!]), id);
    for (const t of ['rooms', 'room_members', 'room_invitations', 'expenses', 'expense_payers', 'expense_items',
      'expense_shares', 'expense_consumers', 'payments', 'audit_logs']) {
      expect(await valor(caio, `select count(*)::int from ${t}`), t).toBe(0);
    }
    expect(await valor(caio, 'select count(*)::int from profiles')).toBe(1);
    expect(await valor(caio, 'select get_room($1)', [sala])).toBeNull();
    expect(await valor(caio, 'select private.expense_json($1)', [id])).toBeNull();
    await expect(salvar(caio, dados(1000, m.Ana!, [m.Bia!]))).rejects.toThrow(/Sala não encontrada/);
    await expect(sql(caio, 'select delete_expense($1, 1)', [id])).rejects.toThrow(/Sala não encontrada/);
    await expect(sql(caio, 'select create_invitation($1)', [sala])).rejects.toThrow(/Sala não encontrada/);
    await expect(sql(caio, 'select remove_member($1)', [m.Ana])).rejects.toThrow(/Sala não encontrada/);
  });
  it('sem conta, nenhuma função ou tabela responde', async () => {
    await expect(sql(null, `select * from my_rooms('2026-12-01')`)).rejects.toThrow(/permission denied/);
    await expect(sql(null, 'select * from rooms')).rejects.toThrow(/permission denied/);
  });
  it('ninguém escreve direto nas tabelas, nem administrador', async () => {
    for (const c of ['update rooms set name = name', 'delete from expenses', 'update payments set amount_cents = 1',
      `update room_members set role = 'admin'`, 'delete from audit_logs']) {
      await expect(sql(ana, c), c).rejects.toThrow(/permission denied/);
    }
  });
  it('auditoria é imutável até para o dono do banco', async () => {
    await expect(db.query(`update audit_logs set action = 'x'`)).rejects.toThrow(/não pode ser alterado/);
    await expect(db.query('delete from audit_logs')).rejects.toThrow(/não pode ser alterado/);
  });
  it('visualizador lê, mas não lança; participante não administra', async () => {
    await entrar(bia, await convite(m.Bia!));
    await expect(sql(bia, 'select create_invitation($1)', [sala])).rejects.toThrow(/permissão/);
    await expect(sql(bia, `select set_member_role($1, 'admin')`, [m.Bia])).rejects.toThrow(/permissão/);
    await sql(ana, `select set_member_role($1, 'viewer')`, [m.Bia]);
    expect((await valor(bia, 'select get_room($1)', [sala])).name).toBe('Casa');
    await expect(salvar(bia, dados(100, m.Ana!, [m.Bia!]))).rejects.toThrow(/permissão/);
    await expect(pagar(bia, m.Bia!, m.Ana!, 100)).rejects.toThrow(/permissão/);
  });
  it('participante não altera despesa de outra pessoa', async () => {
    await entrar(bia, await convite(m.Bia!));
    const id = randomUUID();
    await salvar(ana, dados(1000, m.Ana!, [m.Bia!]), id);
    await expect(salvar(bia, dados(1, m.Ana!, [m.Bia!]), id, 1)).rejects.toThrow(/Só quem lançou/);
    await expect(sql(bia, 'select delete_expense($1, 1)', [id])).rejects.toThrow(/Só quem lançou/);
  });
});

describe('despesas', () => {
  it('reenviar o mesmo lançamento não duplica', async () => {
    const id = randomUUID();
    await salvar(ana, dados(1000, m.Ana!, [m.Bia!]), id);
    await salvar(ana, dados(1000, m.Ana!, [m.Bia!]), id);
    expect(await saldo(m.Bia!)).toBe(-1000);
    expect(await valor(ana, `select count(*)::int from audit_logs where action = 'expense.created' and room_id = $1`, [sala])).toBe(1);
  });
  it('recusa divisão ou pagamento que não fecha, sem deixar rastro', async () => {
    const d = dados(1000, m.Ana!, [m.Bia!]);
    await expect(salvar(ana, { ...d, payers: [{ member_id: m.Ana, amount_cents: 999 }] })).rejects.toThrow(/total pago/);
    d.items[0]!.shares[0]!.amount_cents = 999;
    await expect(salvar(ana, d)).rejects.toThrow(/divisão não soma/);
    await expect(salvar(ana, { ...dados(1000, m.Ana!, [m.Bia!]), payers: [] })).rejects.toThrow(/total pago/);
    expect(await valor(ana, 'select count(*)::int from expenses')).toBe(0);
  });
  it('edição simultânea: a segunda pessoa é avisada', async () => {
    const id = randomUUID();
    await salvar(ana, dados(1000, m.Ana!, [m.Bia!]), id);
    expect(await salvar(ana, dados(2000, m.Ana!, [m.Bia!]), id, 1)).toBe(2);
    await expect(salvar(ana, dados(3000, m.Ana!, [m.Bia!]), id, 1)).rejects.toThrow(/Outra pessoa alterou/);
    expect(await saldo(m.Bia!)).toBe(-2000);
    const [log] = await sql(ana, 'select * from room_activity($1)', [sala]);
    expect([log.before.total_cents, log.after.total_cents]).toEqual([1000, 2000]);
  });
  it('excluir zera o efeito no saldo e fica registrado', async () => {
    const id = randomUUID();
    await salvar(ana, dados(1000, m.Ana!, [m.Bia!]), id);
    await sql(ana, 'select delete_expense($1, 1)', [id]);
    expect(await saldo(m.Bia!)).toBe(0);
    expect((await sql(ana, 'select * from room_activity($1)', [sala]))[0].action).toBe('expense.deleted');
  });
});

describe('acertos', () => {
  it('quem paga registra, quem recebe confirma, e só então o saldo muda', async () => {
    await entrar(bia, await convite(m.Bia!));
    await salvar(ana, dados(10000, m.Ana!, [m.Bia!]));
    const id = randomUUID();
    expect(await pagar(bia, m.Bia!, m.Ana!, 4000, id)).toBe('pending');
    expect(await saldo(m.Bia!)).toBe(-10000);
    await expect(sql(bia, `select set_payment_status($1, 'confirmed')`, [id])).rejects.toThrow(/Só quem recebeu/);
    await sql(ana, `select set_payment_status($1, 'confirmed')`, [id]);
    expect(await saldo(m.Bia!)).toBe(-6000);
    await expect(sql(bia, `select set_payment_status($1, 'cancelled')`, [id])).rejects.toThrow(/Só quem recebeu/);
    await sql(ana, `select set_payment_status($1, 'cancelled')`, [id]);
    expect(await saldo(m.Bia!)).toBe(-10000);
  });
  it('acerto não vira consumo e reenvio não paga duas vezes', async () => {
    await salvar(ana, dados(10000, m.Ana!, [m.Bia!]));
    const id = randomUUID();
    await pagar(ana, m.Bia!, m.Ana!, 10000, id);
    await pagar(ana, m.Bia!, m.Ana!, 10000, id);
    expect(await saldo(m.Bia!)).toBe(0);
    const [r] = await sql(ana, `select * from my_rooms('2026-12-01')`);
    expect(Number(r.month_total_cents)).toBe(10000);
  });
  it('participante não registra pagamento entre outras pessoas', async () => {
    await entrar(bia, await convite(m.Bia!));
    await expect(pagar(bia, m['João']!, m.Ana!, 100)).rejects.toThrow(/de que participou/);
  });
  it('SQL e motor TypeScript chegam ao mesmo saldo', async () => {
    const pessoas = Object.values(m);
    const despesas = [];
    for (const [i, v] of [1000, 3333, 70001, 9999].entries()) {
      const d = dados(v, pessoas[i % 3]!, i % 2 ? pessoas : pessoas.slice(0, 2));
      await salvar(ana, d);
      const lado = (x: { member_id: string; amount_cents: number }) => ({ participante: x.member_id, centavos: x.amount_cents });
      despesas.push({ pagadores: d.payers.map(lado), partes: d.items[0]!.shares.map(lado) });
    }
    await pagar(ana, m.Bia!, m.Ana!, 1234);
    const esperado = calcularSaldos(despesas, [{ de: m.Bia!, para: m.Ana!, centavos: 1234 }]);
    for (const p of pessoas) expect(await saldo(p)).toBe(esperado.get(p));
    for (const a of sugerirAcertos(esperado)) await pagar(ana, a.de, a.para, a.centavos);
    for (const p of pessoas) expect(await saldo(p)).toBe(0);
  });
});
