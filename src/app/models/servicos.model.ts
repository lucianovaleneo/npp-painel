import { num } from '../util/formato';
import { Ordem, atrasada, executada } from './ordem.model';

/** OS agrupadas por serviço (coluna DEFEITO sem criticidade e quantidade). */
export interface Servico {
  serv: string; tipo: string; n: number; e: number; p: number; late: number; qE: number; qP: number; hE: number; hP: number;
  nOS: number; pct: number; crit: { ALTA: number; 'MÉDIA': number; BAIXA: number };
}
export function agruparServicos(lista: Ordem[]): Servico[] {
  const m = new Map<string, Servico & { tipos: Map<string, number>; os: Set<string> }>();
  for (const r of lista) {
    let g = m.get(r.serv);
    if (!g) m.set(r.serv, (g = { serv: r.serv, tipo: '', tipos: new Map(), os: new Set(), n: 0, e: 0, p: 0, late: 0, qE: 0, qP: 0, hE: 0, hP: 0, nOS: 0, pct: 0, crit: { ALTA: 0, 'MÉDIA': 0, BAIXA: 0 } }));
    const q = num(r.qtd), h = num(r.hh), t = r.tipo || '—';
    g.n++; g.os.add(r.os); g.tipos.set(t, (g.tipos.get(t) || 0) + 1);
    if (executada(r)) { g.e++; g.qE += q; g.hE += h; continue; }
    g.p++; g.qP += q; g.hP += h;
    if (atrasada(r)) g.late++;
    if (r.crit) g.crit[r.crit]++;
  }
  return [...m.values()].map(({ tipos, os, ...g }) => ({ ...g, tipo: [...tipos].sort((a, b) => b[1] - a[1])[0][0], nOS: os.size, pct: g.e / g.n }));
}
export type OrdemServico = 'pend' | 'late' | 'hh' | 'total' | 'pct' | 'az';
export const ORDENS_SERVICO: [OrdemServico, string][] = [['pend', 'Mais pendentes'], ['late', 'Mais atrasadas'], ['hh', 'Maior HH pendente'], ['total', 'Mais ordens'], ['pct', 'Menor % execução'], ['az', 'A–Z']];
export const COMPARAR_SERVICO: Record<OrdemServico, (a: Servico, b: Servico) => number> = {
  pend: (a, b) => b.p - a.p || b.n - a.n, late: (a, b) => b.late - a.late || b.p - a.p, hh: (a, b) => b.hP - a.hP || b.p - a.p,
  total: (a, b) => b.n - a.n, pct: (a, b) => a.pct - b.pct || b.p - a.p, az: (a, b) => a.serv.localeCompare(b.serv, 'pt-BR'),
};
