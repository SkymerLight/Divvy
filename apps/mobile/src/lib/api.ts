import type { Parte } from '@divvy/core';
import { supabase } from './supabase';
import { inicioDoMes } from './datas';

export type Papel = 'admin' | 'participant' | 'viewer';
export type MetodoDivisao = 'equal' | 'amounts' | 'percent' | 'items';
export type SituacaoPagamento = 'pending' | 'confirmed' | 'rejected' | 'cancelled';

interface ValorDeMembro { member_id: string; amount_cents: number }

export interface Membro {
  id: string; name: string; role: Papel; status: 'active' | 'removed'; has_account: boolean;
  paid_cents: number; share_cents: number; net_cents: number;
}
export interface Despesa {
  id: string; description: string; total_cents: number; spent_on: string; category: string;
  payment_method: string; split_method: MetodoDivisao; notes: string; version: number;
  created_at: string; updated_at: string; created_by_name: string | null; created_by_me: boolean;
  payers: ValorDeMembro[];
  items: { description: string; amount_cents: number; shares: ValorDeMembro[]; consumers: string[] }[];
}
export interface Pagamento {
  id: string; from_member: string; to_member: string; amount_cents: number; paid_on: string;
  method: string; note: string; status: SituacaoPagamento; created_by_me: boolean;
}
export interface Sala {
  id: string; name: string; description: string; icon: string; color: string;
  my_role: Papel; my_member_id: string; members: Membro[];
  expense_count: number; expenses: Despesa[]; payments: Pagamento[];
}
export interface ResumoSala {
  id: string; name: string; icon: string; color: string; my_role: Papel; member_names: string[];
  net_cents: number; month_total_cents: number; month_share_cents: number; month_paid_cents: number;
}
export interface Atividade {
  id: number; actor_name: string; action: string; entity_id: string; created_at: string;
  before: Record<string, unknown> | null; after: Record<string, unknown> | null;
}
export interface NovaDespesa {
  description: string; total_cents: number; spent_on: string; category: string; payment_method: string;
  split_method: MetodoDivisao; notes: string; payers: ValorDeMembro[];
  items: { description: string; amount_cents: number; shares: ValorDeMembro[]; consumers: string[] }[];
}

export const paraBanco = (partes: Parte[]): ValorDeMembro[] =>
  partes.map((p) => ({ member_id: p.participante, amount_cents: p.centavos }));

const COM_MENSAGEM_PROPRIA = new Set(['42501', 'P0002', '22023', '40001', '23514']);

/** As regras do banco já respondem em português; o resto vira texto genérico. */
export function mensagemDeErro(erro: unknown): string {
  const { code, message = '' } = (erro ?? {}) as { code?: string; message?: string };
  if (/network request failed|failed to fetch|timeout|abort/i.test(message)) {
    return 'Sem conexão com o servidor. Nada foi perdido: tente de novo.';
  }
  if (code && COM_MENSAGEM_PROPRIA.has(code) && !/violates|denied/i.test(message)) return message;
  if (code === '23514' || code === '23505' || code === '22P02') return 'Confira os dados informados.';
  return 'Algo deu errado. Tente de novo.';
}

async function chamar<T>(funcao: string, argumentos: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await supabase.rpc(funcao, argumentos);
  if (error) throw error;
  return data as T;
}

export const api = {
  meuNome: () => chamar<string>('my_profile'),
  mudarNome: (nome: string) => chamar<void>('set_my_name', { p_name: nome }),
  salas: () => chamar<ResumoSala[]>('my_rooms', { p_month_start: inicioDoMes() }),
  sala: async (id: string) => {
    const sala = await chamar<Sala | null>('get_room', { p_room: id });
    if (!sala) throw { code: 'P0002', message: 'Sala não encontrada' };
    return sala;
  },
  atividade: (id: string) => chamar<Atividade[]>('room_activity', { p_room: id }),
  criarSala: (s: { id: string; nome: string; descricao: string; icone: string; cor: string; pessoas: string[] }) =>
    chamar<string>('create_room', {
      p_id: s.id, p_name: s.nome, p_description: s.descricao, p_icon: s.icone, p_color: s.cor, p_member_names: s.pessoas,
    }),
  adicionarPessoa: (id: string, sala: string, nome: string) =>
    chamar<string>('add_member', { p_id: id, p_room: sala, p_name: nome }),
  mudarPapel: (membro: string, papel: Papel) => chamar<void>('set_member_role', { p_member: membro, p_role: papel }),
  removerPessoa: (membro: string) => chamar<void>('remove_member', { p_member: membro }),
  convidar: (sala: string, membro: string | null) =>
    chamar<string>('create_invitation', { p_room: sala, p_member: membro }),
  entrarNaSala: (codigo: string) => chamar<string>('join_room', { p_code: codigo }),
  salvarDespesa: (id: string, sala: string, dados: NovaDespesa) =>
    chamar<number>('save_expense', { p_id: id, p_room: sala, p_data: dados }),
  excluirDespesa: (id: string, versao: number) =>
    chamar<void>('delete_expense', { p_id: id, p_expected_version: versao }),
  registrarPagamento: (p: { id: string; sala: string; de: string; para: string; centavos: number; data: string; forma: string; nota: string }) =>
    chamar<SituacaoPagamento>('record_payment', {
      p_id: p.id, p_room: p.sala, p_from: p.de, p_to: p.para, p_amount: p.centavos,
      p_paid_on: p.data, p_method: p.forma, p_note: p.nota,
    }),
  avaliarPagamento: (id: string, situacao: SituacaoPagamento) =>
    chamar<void>('set_payment_status', { p_id: id, p_status: situacao }),
};
