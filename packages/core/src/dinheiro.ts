/**
 * Dinheiro no Divvy é sempre um inteiro em centavos. Nenhum cálculo usa reais
 * em ponto flutuante.
 */
export type Centavos = number;

/** Maior valor aceito em um lançamento (R$ 999.999.999,99). O banco impõe o mesmo teto. */
export const VALOR_MAXIMO: Centavos = 99_999_999_999;

export class ErroFinanceiro extends Error {
  override name = 'ErroFinanceiro';
}

export function exigirCentavos(valor: number, nome = 'valor'): Centavos {
  if (!Number.isSafeInteger(valor)) {
    throw new ErroFinanceiro(`${nome} precisa ser um número inteiro de centavos`);
  }
  return valor;
}

export function somar(valores: Iterable<Centavos>): Centavos {
  let total = 0;
  for (const v of valores) total += exigirCentavos(v);
  return exigirCentavos(total, 'soma');
}

/** Formata sem Intl: o resultado é idêntico em Android, iOS e testes. */
export function formatarReais(centavos: Centavos, opcoes: { sinal?: boolean } = {}): string {
  exigirCentavos(centavos);
  const abs = Math.abs(centavos);
  const inteiros = String(Math.floor(abs / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const sinal = centavos < 0 ? '-' : opcoes.sinal && centavos > 0 ? '+' : '';
  return `${sinal}R$\u00a0${inteiros},${String(abs % 100).padStart(2, '0')}`;
}

/**
 * Lê um valor digitado em formato brasileiro ("1.234,56", "R$ 25", "12.5").
 * Devolve null quando o texto é ambíguo ou inválido, em vez de adivinhar.
 */
export function lerReais(texto: string): Centavos | null {
  const limpo = texto.replace(/R\$/i, '').replace(/[\s\u00a0]/g, '');
  let inteiros: string;
  let decimais: string;
  let m: RegExpExecArray | null;
  if ((m = /^(\d+|\d{1,3}(?:\.\d{3})+)(?:,(\d{1,2}))?$/.exec(limpo))) {
    inteiros = m[1]!.replace(/\./g, '');
    decimais = m[2] ?? '';
  } else if ((m = /^(\d+)\.(\d{1,2})$/.exec(limpo))) {
    inteiros = m[1]!;
    decimais = m[2]!;
  } else {
    return null;
  }
  const centavos = Number(inteiros) * 100 + Number(decimais.padEnd(2, '0'));
  return centavos <= VALOR_MAXIMO ? centavos : null;
}
