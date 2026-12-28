import { HOJE, MESES, fmtD, lerIso, primeiroDia, ultimoDia } from '../util/datas';
import { Ordem } from './ordem.model';

export type Atalho = 'mesAnt' | 'mes' | 'proxMes' | 'tri' | 'ano' | 'tudo' | 'custom';
export interface Periodo { atalho: Atalho; de: string; ate: string }
export interface Mes { y: number; m: number }

export const ATALHOS: [Atalho, string][] = [['mesAnt', 'Mês anterior'], ['mes', 'Mês atual'], ['proxMes', 'Próximo mês'], ['tri', 'Trimestre'], ['ano', 'Ano'], ['tudo', 'Tudo']];

export function periodoDo(atalho: Atalho, de = '', ate = ''): Periodo {
  const d = lerIso(HOJE), y = d.getFullYear(), m = d.getMonth(), q = Math.floor(m / 3) * 3;
  if (atalho === 'mes') [de, ate] = [primeiroDia(y, m), ultimoDia(y, m)];
  else if (atalho === 'mesAnt') [de, ate] = [primeiroDia(y, m - 1), ultimoDia(y, m - 1)];
  else if (atalho === 'proxMes') [de, ate] = [primeiroDia(y, m + 1), ultimoDia(y, m + 1)];
  else if (atalho === 'tri') [de, ate] = [primeiroDia(y, q), ultimoDia(y, q + 2)];
  else if (atalho === 'ano') [de, ate] = [`${y}-01-01`, `${y}-12-31`];
  else if (atalho === 'tudo') [de, ate] = ['', ''];
  if (de && ate && de > ate) [de, ate] = [ate, de];
  return { atalho, de, ate };
}
export const mesDe = (s: string): Mes => ({ y: +s.slice(0, 4), m: +s.slice(5, 7) - 1 });

export const temPeriodo = (p: Periodo) => !!(p.de || p.ate);
export const noPeriodo = (r: Pick<Ordem, 'prazo'>, p: Periodo) => !temPeriodo(p) || (!!r.prazo && (!p.de || r.prazo >= p.de) && (!p.ate || r.prazo <= p.ate));
export const doPeriodo = (l: Ordem[], p: Periodo) => (temPeriodo(p) ? l.filter((r) => noPeriodo(r, p)) : l);

/** Mês do período, quando ele é exatamente um mês completo. */
export function mesCompleto({ de, ate }: Periodo): Mes | null {
  if (!de || !ate || de.slice(8) !== '01' || de.slice(0, 7) !== ate.slice(0, 7)) return null;
  const k = mesDe(de);
  return ate === ultimoDia(k.y, k.m) ? k : null;
}
/** O mês exibido acompanha o período: se ficar fora dele, vai para hoje ou para o início do período. */
export function ajustarMes(mes: Mes, { de, ate }: Periodo): Mes {
  if ((!de || ultimoDia(mes.y, mes.m) >= de) && (!ate || primeiroDia(mes.y, mes.m) <= ate)) return mes;
  return mesDe((!de || HOJE >= de) && (!ate || HOJE <= ate) ? HOJE : de || ate);
}
export function nomePeriodo(p: Periodo, curto = false): string {
  const { atalho, de, ate } = p, em = curto ? '' : 'em ';
  if (!de && !ate) return curto ? 'Todo o período' : 'em todo o período';
  const k = mesCompleto(p);
  if (k) return `${em}${MESES[k.m]} de ${k.y}`;
  if (atalho === 'ano') return em + de.slice(0, 4);
  if (!de) return `até ${fmtD(ate)}`;
  if (!ate) return `a partir de ${fmtD(de)}`;
  return curto ? `${fmtD(de)} – ${fmtD(ate)}` : `entre ${fmtD(de)} e ${fmtD(ate)}`;
}
