import { describe, expect, it } from 'vitest';
import {
  calcularSaldos, consolidar, dividir, dividirItens, faturaDaCompra, formatarReais, lerReais,
  parcelar, somar, sugerirAcertos, type Parte, type Saldos,
} from '../src/index';

const total = (partes: Parte[]) => somar(partes.map((p) => p.centavos));
const obj = (partes: Parte[]) => Object.fromEntries(partes.map((p) => [p.participante, p.centavos]));

/** Gerador determinístico: uma falha sempre se repete. */
function aleatorio(semente: number) {
  return (max: number) => {
    semente = (Math.imul(semente, 1664525) + 1013904223) >>> 0;
    return semente % max;
  };
}

describe('dinheiro', () => {
  it('lê formatos brasileiros e recusa os ambíguos', () => {
    expect(lerReais('R$ 1.234,56')).toBe(123456);
    expect(lerReais('25')).toBe(2500);
    expect(lerReais('0,1')).toBe(10);
    expect(lerReais('12.5')).toBe(1250);
    expect(lerReais('1.200')).toBe(120000);
    for (const ruim of ['', 'abc', '-5', '1,234', '1.23,4', '99999999999999']) {
      expect(lerReais(ruim), ruim).toBeNull();
    }
  });
  it('formata com milhar e centavos', () => {
    expect(formatarReais(123456789)).toBe('R$\u00a01.234.567,89');
    expect(formatarReais(-5)).toBe('-R$\u00a00,05');
  });
});

describe('divisão', () => {
  it('igualitária não perde nem cria centavos', () => {
    expect(obj(dividir(1000, { tipo: 'igual', participantes: ['a', 'b', 'c'] }))).toEqual({ a: 334, b: 333, c: 333 });
  });
  it('por valores exige soma exata', () => {
    expect(() => dividir(1000, { tipo: 'valores', partes: [{ participante: 'a', centavos: 999 }] })).toThrow(/soma/);
  });
  it('percentual exige 100% e fecha o total', () => {
    const partes = dividir(1001, { tipo: 'percentual', partes: [
      { participante: 'a', pontosBase: 3333 }, { participante: 'b', pontosBase: 3333 }, { participante: 'c', pontosBase: 3334 },
    ] });
    expect(total(partes)).toBe(1001);
    expect(() => dividir(100, { tipo: 'percentual', partes: [{ participante: 'a', pontosBase: 9999 }] })).toThrow(/100%/);
  });
  it('por quantidade segue as unidades consumidas', () => {
    expect(obj(dividir(3000, { tipo: 'quantidade', partes: [
      { participante: 'a', quantidade: 3 }, { participante: 'b', quantidade: 2 }, { participante: 'c', quantidade: 1 },
    ] }))).toEqual({ a: 1500, b: 1000, c: 500 });
  });
  it('mista reveza os centavos que sobram', () => {
    const itens = Array.from({ length: 3 }, () => ({
      centavos: 100, regra: { tipo: 'igual' as const, participantes: ['a', 'b', 'c'] },
    }));
    expect(obj(consolidar(dividirItens(itens).flat()))).toEqual({ a: 100, b: 100, c: 100 });
  });
  it('recusa pessoa repetida, lista vazia, zero e fração de centavo', () => {
    expect(() => dividir(100, { tipo: 'igual', participantes: ['a', 'a'] })).toThrow();
    expect(() => dividir(100, { tipo: 'igual', participantes: [] })).toThrow();
    expect(() => dividir(0, { tipo: 'igual', participantes: ['a'] })).toThrow();
    expect(() => dividir(10.5, { tipo: 'igual', participantes: ['a'] })).toThrow();
  });
  it('fecha o total em 3.000 divisões aleatórias', () => {
    const r = aleatorio(7);
    for (let i = 0; i < 3000; i++) {
      const valor = r(99_999_999) + 1;
      const partes = Array.from({ length: r(12) + 1 }, (_, k) => ({ participante: `p${k}`, quantidade: r(50) + 1 }));
      expect(total(dividir(valor, { tipo: 'quantidade', partes }))).toBe(valor);
    }
  });
});

describe('saldos e acertos', () => {
  it('exemplo da casa: R$ 700 pagos por uma pessoa', () => {
    const todos = ['eu', 'joao', 'maria', 'pedro'];
    const partes = dividirItens([
      { centavos: 20000, regra: { tipo: 'igual', participantes: ['eu'] } },
      { centavos: 10000, regra: { tipo: 'igual', participantes: ['joao'] } },
      { centavos: 15000, regra: { tipo: 'igual', participantes: ['maria'] } },
      { centavos: 5000, regra: { tipo: 'igual', participantes: ['pedro'] } },
      { centavos: 20000, regra: { tipo: 'igual', participantes: todos } },
    ]).flat();
    expect(obj(consolidar(partes))).toEqual({ eu: 25000, joao: 15000, maria: 20000, pedro: 10000 });
    const saldos = calcularSaldos([{ pagadores: [{ participante: 'eu', centavos: 70000 }], partes }]);
    expect(Object.fromEntries(saldos)).toEqual({ eu: 45000, joao: -15000, maria: -20000, pedro: -10000 });
  });
  it('cartão emprestado: a compra é toda do João', () => {
    const despesa = { pagadores: [{ participante: 'eu', centavos: 25000 }], partes: [{ participante: 'joao', centavos: 25000 }] };
    expect(calcularSaldos([despesa]).get('eu')).toBe(25000);
    const parcial = calcularSaldos([despesa], [{ de: 'joao', para: 'eu', centavos: 10000 }]);
    expect(parcial.get('joao')).toBe(-15000);
    const quitado = calcularSaldos([despesa], [{ de: 'joao', para: 'eu', centavos: 25000 }]);
    expect([...quitado.values()]).toEqual([0, 0]);
  });
  it('exemplo de compensação usa 3 transferências', () => {
    const acertos = sugerirAcertos(new Map([['eu', 10000], ['joao', -8000], ['maria', -5000], ['pedro', 3000]]));
    expect(acertos).toHaveLength(3);
  });
  it('acha subgrupos que a solução gulosa não veria', () => {
    // {a,b,c} e {d,e} somam zero: 3 transferências. A gulosa pura precisa de 4.
    const saldos: Saldos = new Map([['a', 500], ['b', -300], ['c', -200], ['d', 400], ['e', -400]]);
    expect(sugerirAcertos(saldos)).toHaveLength(3);
  });
  it('zera saldos aleatórios com no máximo n-1 transferências', () => {
    const r = aleatorio(42);
    for (let caso = 0; caso < 150; caso++) {
      const n = caso % 25 === 0 ? 20 : r(9) + 2;
      const valores = Array.from({ length: n - 1 }, () => r(2001) - 1000);
      const saldos: Saldos = new Map([...valores, -somar(valores)].map((v, i) => [`p${i}`, v || 0]));
      const acertos = sugerirAcertos(saldos);
      expect(acertos.length).toBeLessThanOrEqual(n - 1);
      const final = new Map(saldos);
      for (const a of acertos) {
        expect(a.centavos).toBeGreaterThan(0);
        final.set(a.de, final.get(a.de)! + a.centavos);
        final.set(a.para, final.get(a.para)! - a.centavos);
      }
      expect([...final.values()].every((v) => v === 0)).toBe(true);
    }
  });
  it('não esconde erro: recusa saldos e despesas que não fecham', () => {
    expect(() => sugerirAcertos(new Map([['a', 1]]))).toThrow();
    expect(() => calcularSaldos([{ pagadores: [{ participante: 'a', centavos: 2 }], partes: [{ participante: 'a', centavos: 1 }] }])).toThrow();
  });
});

describe('cartão', () => {
  const ciclo = { diaFechamento: 3, diaVencimento: 10 };
  it('R$ 1.200 em 6x vira seis parcelas em faturas seguidas', () => {
    const p = parcelar(120000, 6, '2026-10-15', ciclo);
    expect(p.map((x) => x.centavos)).toEqual(Array(6).fill(20000));
    expect(p.map((x) => x.fatura.competencia)).toEqual(['2026-11', '2026-12', '2027-01', '2027-02', '2027-03', '2027-04']);
  });
  it('parcelas inexatas somam o total', () => {
    expect(parcelar(10000, 3, '2026-01-01', ciclo).map((x) => x.centavos)).toEqual([3334, 3333, 3333]);
  });
  it('separa antes e no dia do fechamento', () => {
    expect(faturaDaCompra('2026-05-02', ciclo).vencimento).toBe('2026-05-10');
    expect(faturaDaCompra('2026-05-03', ciclo).vencimento).toBe('2026-06-10');
  });
  it('vencimento no mês seguinte ao fechamento e meses curtos', () => {
    expect(faturaDaCompra('2026-01-31', { diaFechamento: 31, diaVencimento: 7 })).toEqual({
      competencia: '2026-03', fechamento: '2026-02-28', vencimento: '2026-03-07',
    });
  });
});
