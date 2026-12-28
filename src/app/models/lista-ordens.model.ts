import { num } from '../util/formato';
import { Ordem, atrasada, diaDe, executada } from './ordem.model';

export type Aba = 'pendentes' | 'atrasadas' | 'executadas' | 'todas';
export const ABAS: [Aba, string][] = [['pendentes', 'Pendentes'], ['atrasadas', 'Atrasadas'], ['executadas', 'Executadas'], ['todas', 'Todas']];
export type ChaveOrdem = 'os' | 'regiao' | 'tipo' | 'prioridade' | 'recurso' | 'qtd' | 'prog' | 'prazo' | 'status';
export interface Ordenacao { chave: ChaveOrdem; dir: 1 | -1 }

export const daAba = (l: Ordem[], aba: Aba) =>
  aba === 'pendentes' ? l.filter((r) => !executada(r)) : aba === 'executadas' ? l.filter(executada) : aba === 'atrasadas' ? l.filter(atrasada) : l;

export function contarAbas(l: Ordem[]): Record<Aba, number> {
  let e = 0, a = 0;
  for (const r of l) if (executada(r)) e++; else if (atrasada(r)) a++;
  return { pendentes: l.length - e, atrasadas: a, executadas: e, todas: l.length };
}
/** Vazios sempre no fim. */
export function ordenar(l: Ordem[], { chave, dir }: Ordenacao): Ordem[] {
  const val = chave === 'qtd' ? (r: Ordem) => num(r.qtd) : (r: Ordem) => (chave === 'prog' ? diaDe(r) : r[chave]) || '';
  return l.slice().sort((a, b) => {
    const x = val(a), y = val(b);
    if (!x && y) return 1;
    if (x && !y) return -1;
    return x < y ? -dir : x > y ? dir : 0;
  });
}
/** Páginas mostradas no rodapé; null = reticências. */
export function janelaDePaginas(atual: number, total: number): (number | null)[] {
  const ns = [...new Set([1, atual - 1, atual, atual + 1, total])].filter((n) => n >= 1 && n <= total).sort((a, b) => a - b);
  return ns.flatMap((n, i) => (i && n - ns[i - 1] > 1 ? [null, n] : [n]));
}
