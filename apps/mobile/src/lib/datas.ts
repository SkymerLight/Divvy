/** Datas civis (AAAA-MM-DD) no fuso do aparelho. Nunca usar toISOString para "hoje". */
const dois = (n: number) => String(n).padStart(2, '0');
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

export function hoje(deslocamento = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + deslocamento);
  return `${d.getFullYear()}-${dois(d.getMonth() + 1)}-${dois(d.getDate())}`;
}
export const inicioDoMes = () => `${hoje().slice(0, 7)}-01`;
export const nomeDoMes = () => MESES[new Date().getMonth()]!;

export function dataCurta(data: string): string {
  if (data === hoje()) return 'Hoje';
  if (data === hoje(-1)) return 'Ontem';
  const [ano, mes, dia] = data.split('-');
  const texto = `${Number(dia)} de ${MESES[Number(mes) - 1]!.slice(0, 3)}`;
  return ano === hoje().slice(0, 4) ? texto : `${texto} de ${ano}`;
}
export const paraCampo = (data: string) => data.split('-').reverse().join('/');

/** "10/12/2026" → "2026-12-10"; null se a data não existe. */
export function lerDataCampo(texto: string): string | null {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(texto.trim());
  if (!m) return null;
  const [dia, mes, ano] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const d = new Date(ano, mes - 1, dia);
  if (ano < 2000 || d.getMonth() !== mes - 1 || d.getDate() !== dia) return null;
  return `${ano}-${dois(mes)}-${dois(dia)}`;
}
export function dataHora(iso: string): string {
  const d = new Date(iso);
  return `${dataCurta(`${d.getFullYear()}-${dois(d.getMonth() + 1)}-${dois(d.getDate())}`)}, ${dois(d.getHours())}:${dois(d.getMinutes())}`;
}
