import { type Centavos, ErroFinanceiro } from './dinheiro';
import { distribuir } from './divisao';

/** Datas civis em texto AAAA-MM-DD: sem fuso, sem horário de verão. */
export type DataCivil = string;

export interface CicloCartao {
  /** Dia em que a fatura fecha. Compras nesse dia já entram na próxima. */
  diaFechamento: number;
  diaVencimento: number;
}

export interface Fatura {
  /** Mês do vencimento, AAAA-MM. Identifica a fatura. */
  competencia: string;
  fechamento: DataCivil;
  vencimento: DataCivil;
}

export interface Parcela {
  numero: number;
  de: number;
  centavos: Centavos;
  fatura: Fatura;
}

const dois = (n: number) => String(n).padStart(2, '0');
const diasNoMes = (ano: number, mes: number) => new Date(Date.UTC(ano, mes, 0)).getUTCDate();

/** `mes` pode passar de 12; dia 31 vira o último dia em meses curtos. */
function data(ano: number, mes: number, dia: number): DataCivil {
  const a = ano + Math.floor((mes - 1) / 12);
  const m = ((mes - 1) % 12) + 1;
  return `${a}-${dois(m)}-${dois(Math.min(dia, diasNoMes(a, m)))}`;
}

function lerData(texto: DataCivil): [number, number, number] {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(texto);
  const [a, me, d] = m ? [Number(m[1]), Number(m[2]), Number(m[3])] : [0, 0, 0];
  if (!m || me < 1 || me > 12 || d < 1 || d > diasNoMes(a, me)) {
    throw new ErroFinanceiro(`Data inválida: ${texto}`);
  }
  return [a, me, d];
}

/** Fatura em que cai uma compra. `adiante` desloca em meses (parcelas futuras). */
export function faturaDaCompra(compra: DataCivil, ciclo: CicloCartao, adiante = 0): Fatura {
  for (const dia of [ciclo.diaFechamento, ciclo.diaVencimento]) {
    if (!Number.isInteger(dia) || dia < 1 || dia > 31) throw new ErroFinanceiro('Dia do cartão inválido');
  }
  const [ano, mes] = lerData(compra);
  const jaFechou = compra >= data(ano, mes, ciclo.diaFechamento);
  const mesFechamento = mes + (jaFechou ? 1 : 0) + adiante;
  const mesVencimento = mesFechamento + (ciclo.diaVencimento > ciclo.diaFechamento ? 0 : 1);
  const vencimento = data(ano, mesVencimento, ciclo.diaVencimento);
  return {
    competencia: vencimento.slice(0, 7),
    fechamento: data(ano, mesFechamento, ciclo.diaFechamento),
    vencimento,
  };
}

/** Parcelas somam exatamente o total; os centavos que sobram vão para as primeiras. */
export function parcelar(
  total: Centavos,
  quantidade: number,
  compra: DataCivil,
  ciclo: CicloCartao,
): Parcela[] {
  if (!Number.isInteger(quantidade) || quantidade < 1 || quantidade > 72) {
    throw new ErroFinanceiro('Quantidade de parcelas inválida');
  }
  if (total < quantidade) throw new ErroFinanceiro('Valor pequeno demais para esse número de parcelas');
  return distribuir(total, Array<number>(quantidade).fill(1)).map((centavos, i) => ({
    numero: i + 1,
    de: quantidade,
    centavos,
    fatura: faturaDaCompra(compra, ciclo, i),
  }));
}
