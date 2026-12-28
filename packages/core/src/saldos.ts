import { type Centavos, ErroFinanceiro, exigirCentavos, somar } from './dinheiro';
import type { Parte, ParticipanteId } from './divisao';

export interface DespesaParaSaldo {
  pagadores: Parte[];
  partes: Parte[];
}

/** Dinheiro que mudou de mãos para quitar dívida. Nunca é consumo. */
export interface Transferencia {
  de: ParticipanteId;
  para: ParticipanteId;
  centavos: Centavos;
}

/** Positivo: tem a receber. Negativo: deve. */
export type Saldos = Map<ParticipanteId, Centavos>;

/** Mesma fórmula da função SQL `room_balances`; os testes comparam as duas. */
export function calcularSaldos(despesas: DespesaParaSaldo[], acertos: Transferencia[] = []): Saldos {
  const saldos: Saldos = new Map();
  const mover = (id: ParticipanteId, valor: Centavos) =>
    saldos.set(id, exigirCentavos((saldos.get(id) ?? 0) + exigirCentavos(valor)));

  for (const d of despesas) {
    if (somar(d.pagadores.map((p) => p.centavos)) !== somar(d.partes.map((p) => p.centavos))) {
      throw new ErroFinanceiro('O total pago não bate com o total dividido');
    }
    for (const p of d.pagadores) mover(p.participante, p.centavos);
    for (const p of d.partes) mover(p.participante, -p.centavos);
  }
  for (const a of acertos) {
    if (a.centavos <= 0 || a.de === a.para) throw new ErroFinanceiro('Acerto inválido');
    mover(a.de, a.centavos);
    mover(a.para, -a.centavos);
  }
  return saldos;
}

type Aberto = [ParticipanteId, Centavos];

/** Acima disto a busca exata (O(2ⁿ·n)) pesaria no celular; usamos só a gulosa. */
const LIMITE_EXATO = 15;

/**
 * Sugere transferências que zeram todos os saldos.
 *
 * Um grupo de k pessoas cuja soma é zero se quita com k-1 transferências. Logo,
 * o mínimo de transferências equivale ao máximo de subgrupos de soma zero, que
 * calculamos exatamente até 15 pessoas com saldo aberto. Acima disso, a solução
 * continua correta (no máximo n-1), mas pode não ser a mínima.
 */
export function sugerirAcertos(saldos: Saldos): Transferencia[] {
  const abertos: Aberto[] = [...saldos].filter(([, v]) => exigirCentavos(v) !== 0);
  if (somar(abertos.map(([, v]) => v)) !== 0) {
    throw new ErroFinanceiro('Os saldos não somam zero; não é possível sugerir acertos');
  }
  abertos.sort(([a], [b]) => (a < b ? -1 : 1)); // mesma sugestão em todos os aparelhos
  const grupos = abertos.length <= LIMITE_EXATO ? separarGrupos(abertos) : [abertos];
  return grupos.flatMap(quitarGrupo);
}

function separarGrupos(abertos: Aberto[]): Aberto[][] {
  const n = abertos.length;
  const tamanho = 1 << n;
  const soma = new Float64Array(tamanho);
  const grupos = new Int8Array(tamanho);
  const ultimo = new Int8Array(tamanho);
  for (let mascara = 1; mascara < tamanho; mascara++) {
    const baixo = 31 - Math.clz32(mascara & -mascara);
    soma[mascara] = soma[mascara & (mascara - 1)]! + abertos[baixo]![1];
    let melhor = -1;
    for (let i = 0; i < n; i++) {
      if (!(mascara & (1 << i))) continue;
      const g = grupos[mascara ^ (1 << i)]!;
      if (g > melhor) { melhor = g; ultimo[mascara] = i; }
    }
    grupos[mascara] = melhor + (soma[mascara] === 0 ? 1 : 0);
  }
  // Refaz o caminho: cada vez que a soma acumulada zera, fecha-se um grupo.
  const resultado: Aberto[][] = [];
  let atual: Aberto[] = [];
  for (let mascara = tamanho - 1; mascara > 0; mascara ^= 1 << ultimo[mascara]!) {
    if (soma[mascara] === 0 && atual.length > 0) { resultado.push(atual); atual = []; }
    atual.push(abertos[ultimo[mascara]!]!);
  }
  if (atual.length > 0) resultado.push(atual);
  return resultado;
}

function quitarGrupo(grupo: Aberto[]): Transferencia[] {
  const devedores = grupo.filter(([, v]) => v < 0).map(([id, v]) => ({ id, falta: -v }));
  const credores = grupo.filter(([, v]) => v > 0).map(([id, v]) => ({ id, falta: v }));
  devedores.sort((a, b) => b.falta - a.falta);
  credores.sort((a, b) => b.falta - a.falta);
  const saida: Transferencia[] = [];
  let d = 0;
  let c = 0;
  while (d < devedores.length && c < credores.length) {
    const devedor = devedores[d]!;
    const credor = credores[c]!;
    const centavos = Math.min(devedor.falta, credor.falta);
    saida.push({ de: devedor.id, para: credor.id, centavos });
    devedor.falta -= centavos;
    credor.falta -= centavos;
    if (devedor.falta === 0) d++;
    if (credor.falta === 0) c++;
  }
  return saida;
}
