import { consolidar, dividir, dividirItens, ErroFinanceiro, lerReais, somar, type Parte } from '@divvy/core';
import { paraBanco, type MetodoDivisao, type NovaDespesa } from './api';
import { lerDataCampo } from './datas';

export interface ItemRascunho { chave: string; descricao: string; valor: string; pessoas: string[] }
export interface Rascunho {
  descricao: string; valor: string; data: string; categoria: string; meio: string; notas: string;
  pagador: string; metodo: MetodoDivisao; pessoas: string[];
  /** Texto digitado por pessoa: reais em `amounts`, percentual em `percent`. */
  porPessoa: Record<string, string>;
  itens: ItemRascunho[];
  /** null: quem consumiu é quem assume. */
  consumidores: string[] | null;
}
export type Resultado = { ok: true; dados: NovaDespesa; partes: Parte[] } | { ok: false; motivo: string; total: number };

const exigir = <T>(v: T | null | undefined | '' | 0, motivo: string): T => {
  if (!v) throw new ErroFinanceiro(motivo);
  return v;
};
/** "33,33" vira 3333 tanto como dinheiro quanto como pontos-base. */
const centesimos = (texto: string | undefined, quem: string) => {
  if (!texto?.trim()) return 0;
  const v = lerReais(texto);
  if (v === null) throw new ErroFinanceiro(`Confira o valor de ${quem}`);
  return v;
};

export function totalDoRascunho(r: Rascunho): number {
  return r.metodo === 'items' ? somar(r.itens.map((i) => lerReais(i.valor) ?? 0)) : lerReais(r.valor) ?? 0;
}

/** Transforma o formulário em lançamento, ou diz o que falta. É a prévia da tela. */
export function montarDespesa(r: Rascunho, nomes: Map<string, string>): Resultado {
  const total = totalDoRascunho(r);
  try {
    let itens: { descricao: string; centavos: number; partes: Parte[] }[];
    const ids = [...nomes.keys()];
    if (r.metodo === 'items') {
      const base = r.itens.map((i, n) => ({
        descricao: exigir(i.descricao.trim(), `Dê um nome ao item ${n + 1}`),
        centavos: exigir(lerReais(i.valor), `Confira o valor de ${i.descricao.trim() || `item ${n + 1}`}`),
        regra: { tipo: 'igual' as const, participantes: i.pessoas },
      }));
      base.forEach((i) => { if (!i.regra.participantes.length) throw new ErroFinanceiro(`Escolha de quem é ${i.descricao}`); });
      itens = dividirItens(base).map((partes, n) => ({ ...base[n]!, partes }));
    } else {
      exigir(total, 'Informe o valor');
      let partes: Parte[];
      if (r.metodo === 'equal') {
        partes = dividir(total, { tipo: 'igual', participantes: r.pessoas });
      } else {
        const digitado = ids.map((id) => ({ id, v: centesimos(r.porPessoa[id], nomes.get(id)!) })).filter((x) => x.v > 0);
        partes = r.metodo === 'amounts'
          ? dividir(total, { tipo: 'valores', partes: digitado.map((x) => ({ participante: x.id, centavos: x.v })) })
          : dividir(total, { tipo: 'percentual', partes: digitado.map((x) => ({ participante: x.id, pontosBase: x.v })) });
      }
      itens = [{ descricao: r.descricao.trim(), centavos: total, partes }];
    }
    const descricao = exigir(r.descricao.trim(), 'Dê um nome à despesa');
    const data = exigir(lerDataCampo(r.data), 'Confira a data');
    return {
      ok: true,
      partes: consolidar(itens.flatMap((i) => i.partes)),
      dados: {
        description: descricao, total_cents: total, spent_on: data, category: r.categoria, payment_method: r.meio,
        split_method: r.metodo, notes: r.notas, payers: [{ member_id: r.pagador, amount_cents: total }],
        items: itens.map((i) => ({
          description: i.descricao, amount_cents: i.centavos, shares: paraBanco(i.partes),
          consumers: r.metodo !== 'items' && r.consumidores?.length ? r.consumidores : i.partes.map((p) => p.participante),
        })),
      },
    };
  } catch (e) {
    if (e instanceof ErroFinanceiro) return { ok: false, motivo: e.message, total };
    throw e;
  }
}
