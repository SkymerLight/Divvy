import { useColorScheme } from 'react-native';

const claro = {
  fundo: '#F1F5F3', superficie: '#FFFFFF', campo: '#E7EEEB', tinta: '#10231F', suave: '#566762', linha: '#D9E2DE',
  primaria: '#0B5D51', sobrePrimaria: '#FFFFFF', receber: '#0A7146', dever: '#B03A18', erroFundo: '#FBE9E3',
};
const escuro: typeof claro = {
  fundo: '#0C1513', superficie: '#15211E', campo: '#1F2E2A', tinta: '#E9F1EE', suave: '#9DB0AA', linha: '#283833',
  primaria: '#5FD3B8', sobrePrimaria: '#06231D', receber: '#62D69C', dever: '#FF9C7C', erroFundo: '#3A1F17',
};
export type Cores = typeof claro;
export const useCores = (): Cores => (useColorScheme() === 'dark' ? escuro : claro);

/** Uma cor por pessoa, na ordem de entrada: a mesma em todas as telas da sala. */
const PESSOAS = ['#1F9E89', '#E08A2C', '#5B6FD6', '#D25C7A', '#8A9A2B', '#9B5FC0', '#2B93C7', '#B87345'];
export const corDaPessoa = (indice: number) => PESSOAS[Math.max(indice, 0) % PESSOAS.length]!;

/** Fundos das salas; todos dão contraste 4,5:1 ou mais com texto branco. */
export const CORES_SALA = ['#0B5D51', '#2F4B9B', '#7A3B6E', '#A04524', '#5C661C', '#3F5566'];
export const ICONES_SALA = [
  ['home', 'Casa'], ['airplane', 'Viagem'], ['people', 'Amigos'], ['heart', 'Família'], ['briefcase', 'Projeto'], ['business', 'Prédio'],
] as const;

export const CATEGORIAS = [
  ['market', 'Mercado', 'cart'], ['food', 'Comida', 'restaurant'], ['home', 'Casa', 'home'], ['bills', 'Contas', 'flash'],
  ['transport', 'Transporte', 'car'], ['health', 'Saúde', 'medkit'], ['leisure', 'Lazer', 'game-controller'],
  ['shopping', 'Compras', 'bag-handle'], ['other', 'Outros', 'pricetag'],
] as const;
export const categoria = (id: string) => CATEGORIAS.find((c) => c[0] === id) ?? CATEGORIAS[8];

export const MEIOS = [['credit', 'Crédito'], ['debit', 'Débito'], ['pix', 'Pix'], ['cash', 'Dinheiro'], ['other', 'Outro']] as const;
export const FORMAS_ACERTO = [['pix', 'Pix'], ['transfer', 'Transferência'], ['cash', 'Dinheiro'], ['other', 'Outro']] as const;
export const PAPEIS = { admin: 'Administrador', participant: 'Participante', viewer: 'Visualizador' } as const;
export const rotulo = (lista: readonly (readonly [string, string])[], id: string) => lista.find((x) => x[0] === id)?.[1] ?? id;
