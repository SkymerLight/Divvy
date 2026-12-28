import { type Centavos, ErroFinanceiro, exigirCentavos, somar } from './dinheiro';

export type ParticipanteId = string;

/** Parte de uma despesa que uma pessoa assume. */
export interface Parte {
  participante: ParticipanteId;
  centavos: Centavos;
}

/** 100% em pontos-base. Percentuais são inteiros: 33,33% = 3333. */
export const CEM_POR_CENTO = 10_000;

export type RegraDivisao =
  | { tipo: 'igual'; participantes: ParticipanteId[] }
  | { tipo: 'valores'; partes: Parte[] }
  | { tipo: 'percentual'; partes: { participante: ParticipanteId; pontosBase: number }[] }
  /** Pesos inteiros: serve para "quantas unidades cada um consumiu". */
  | { tipo: 'quantidade'; partes: { participante: ParticipanteId; quantidade: number }[] };

export interface ItemParaDividir {
  centavos: Centavos;
  regra: RegraDivisao;
}

function exigirParticipantes(ids: ParticipanteId[]): void {
  if (ids.length === 0) throw new ErroFinanceiro('Escolha pelo menos uma pessoa para a divisão');
  if (new Set(ids).size !== ids.length) throw new ErroFinanceiro('Há uma pessoa repetida na divisão');
}

/**
 * Distribui `total` na proporção dos pesos pelo método dos maiores restos.
 * A soma do resultado é sempre exatamente `total`. BigInt evita perda de
 * precisão no produto total × peso.
 *
 * `prioridade` desempata os centavos que sobram: menor valor recebe primeiro.
 */
export function distribuir(
  total: Centavos,
  pesos: number[],
  prioridade: number[] = pesos.map(() => 0),
): Centavos[] {
  exigirCentavos(total, 'total');
  if (total < 0) throw new ErroFinanceiro('O total não pode ser negativo');
  if (pesos.some((p) => !Number.isSafeInteger(p) || p < 0)) {
    throw new ErroFinanceiro('Os pesos precisam ser inteiros não negativos');
  }
  const somaPesos = pesos.reduce((s, p) => s + BigInt(p), 0n);
  if (somaPesos === 0n) throw new ErroFinanceiro('A divisão precisa de pelo menos um peso maior que zero');

  const linhas = pesos.map((peso, i) => {
    const produto = BigInt(total) * BigInt(peso);
    return { i, base: Number(produto / somaPesos), resto: produto % somaPesos };
  });
  const resultado = linhas.map((l) => l.base);
  const sobra = total - somar(resultado);
  linhas
    .sort((a, b) =>
      a.resto !== b.resto
        ? a.resto > b.resto ? -1 : 1
        : prioridade[a.i]! - prioridade[b.i]! || a.i - b.i,
    )
    .slice(0, sobra)
    .forEach((l) => { resultado[l.i]! += 1; });
  return resultado;
}

export function dividir(
  total: Centavos,
  regra: RegraDivisao,
  /** Centavos extras já recebidos por pessoa, para não pesar sempre na mesma. */
  extras: ReadonlyMap<ParticipanteId, number> = new Map(),
): Parte[] {
  exigirCentavos(total, 'total');
  if (total <= 0) throw new ErroFinanceiro('O valor precisa ser maior que zero');
  const ids = regra.tipo === 'igual' ? regra.participantes : regra.partes.map((p) => p.participante);
  exigirParticipantes(ids);
  const prioridade = ids.map((id) => extras.get(id) ?? 0);

  let valores: Centavos[];
  switch (regra.tipo) {
    case 'igual':
      valores = distribuir(total, ids.map(() => 1), prioridade);
      break;
    case 'valores': {
      valores = regra.partes.map((p) => exigirCentavos(p.centavos));
      if (valores.some((v) => v < 0)) throw new ErroFinanceiro('Nenhuma parte pode ser negativa');
      if (somar(valores) !== total) {
        throw new ErroFinanceiro('A soma das partes precisa ser igual ao total');
      }
      break;
    }
    case 'percentual': {
      const pesos = regra.partes.map((p) => p.pontosBase);
      if (pesos.reduce((s, p) => s + p, 0) !== CEM_POR_CENTO) {
        throw new ErroFinanceiro('Os percentuais precisam somar 100%');
      }
      valores = distribuir(total, pesos, prioridade);
      break;
    }
    case 'quantidade':
      valores = distribuir(total, regra.partes.map((p) => p.quantidade), prioridade);
      break;
  }
  return ids
    .map((participante, i) => ({ participante, centavos: valores[i]! }))
    .filter((p) => p.centavos > 0);
}

/**
 * Divide uma compra com vários itens, cada um com sua própria regra (divisão por
 * itens e mista). Os centavos que sobram são revezados entre as pessoas.
 */
export function dividirItens(itens: ItemParaDividir[]): Parte[][] {
  const extras = new Map<ParticipanteId, number>();
  return itens.map((item) => {
    const partes = dividir(item.centavos, item.regra, extras);
    if (item.regra.tipo === 'igual') {
      const base = Math.floor(item.centavos / item.regra.participantes.length);
      for (const p of partes) {
        extras.set(p.participante, (extras.get(p.participante) ?? 0) + p.centavos - base);
      }
    }
    return partes;
  });
}

/** Soma por pessoa das partes de vários itens. */
export function consolidar(partes: Iterable<Parte>): Parte[] {
  const mapa = new Map<ParticipanteId, Centavos>();
  for (const p of partes) mapa.set(p.participante, somar([mapa.get(p.participante) ?? 0, p.centavos]));
  return [...mapa].map(([participante, centavos]) => ({ participante, centavos }));
}
