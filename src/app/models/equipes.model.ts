import { lerIso, primeiroDia, somarDias, ultimoDia } from '../util/datas';
import { NI, fmtH, fmtQ, num } from '../util/formato';
import { Ordem, executada, nomeDaTurma } from './ordem.model';

export type Metrica = 'n' | 'q' | 'h';
export const METRICAS: Record<Metrica, [titulo: string, unidade: string]> = { n: ['OS executadas', 'OS'], q: ['Serviços executados', 'serviços'], h: ['HH executado', 'HH'] };
export type AtalhoEquipe = 'semana' | 'mes' | 'tri' | 'ano' | 'livre';
export const ATALHOS_EQUIPE: [AtalhoEquipe, string][] = [['semana', 'Semana'], ['mes', 'Mês'], ['tri', 'Trimestre'], ['ano', 'Ano']];

export function periodoEquipe(p: AtalhoEquipe, dia: string): [string, string] {
  const d = lerIso(dia), y = d.getFullYear(), m = d.getMonth(), q = Math.floor(m / 3) * 3;
  if (p === 'semana') { const a = somarDias(dia, -((d.getDay() + 6) % 7)); return [a, somarDias(a, 6)]; } // segunda a domingo
  if (p === 'mes') return [primeiroDia(y, m), ultimoDia(y, m)];
  if (p === 'tri') return [primeiroDia(y, q), ultimoDia(y, q + 2)];
  return [`${y}-01-01`, `${y}-12-31`];
}
/**
 * A mesma OS pode ter linhas de vários prazos com a mesma execução: conta uma vez.
 * Fica a linha que já veio EXECUTADO da planilha; entre iguais, a do prazo mais recente.
 */
export function execucoesUnicas(lista: Ordem[]): Ordem[] {
  const m = new Map<string, Ordem>(), teste = (r: Ordem) => r.obs.startsWith('TESTE:');
  for (const r of lista) {
    if (!executada(r) || !r.exec) continue;
    const k = r.os + '\u0001' + r.exec, o = m.get(k);
    if (!o || (teste(o) !== teste(r) ? teste(o) : r.prazo > o.prazo)) m.set(k, r);
  }
  return [...m.values()];
}

// Hora extra, regra da coluna HE (h) da planilha: por turma e dia com execução, 4 h;
// na escala ADM (5X2), sábado e domingo valem 20 h. Turma sem ESCALA na base não tem HE calculada.
export const escala5x2 = (escala: string) => /5\s*x\s*2/i.test(escala);
export const heDoDia = (escala: string, dia: string) => (escala5x2(escala) && lerIso(dia).getDay() % 6 === 0 ? 20 : 4);
export const heDe = (escala: string, dias: Iterable<string>) => (escala ? [...dias].reduce((a, d) => a + heDoDia(escala, d), 0) : null);
export const fmtHE = (v: number | null | undefined) => (v == null ? '—' : fmtH(v));
export function escalasPorTurma(lista: Ordem[]): Map<string, string> {
  const m = new Map<string, string>();
  for (const r of lista) {
    const t = nomeDaTurma(r.turma);
    if (t && r.escala && !m.has(t)) m.set(t, r.escala);
  }
  return m;
}

export interface Equipe {
  turma: string; n: number; q: number; h: number; dias: Set<string>; alims: Set<string>; regs: Map<string, number>; itens: Ordem[];
  escala: string; he: number | null; regiao: string;
}
export function classificar(execs: Ordem[], de: string, ate: string, metrica: Metrica, escalas: Map<string, string>): { ranking: Equipe[]; semTurma: number } {
  const m = new Map<string, Equipe>(); let semTurma = 0;
  for (const r of execs) {
    if (r.exec < de || r.exec > ate) continue;
    if (!r.turma) { semTurma++; continue; }
    const turma = nomeDaTurma(r.turma);
    let g = m.get(turma);
    if (!g) m.set(turma, (g = { turma, n: 0, q: 0, h: 0, dias: new Set(), alims: new Set(), regs: new Map(), itens: [], escala: escalas.get(turma) || '', he: null, regiao: '' }));
    g.n++; g.q += num(r.qtd); g.h += num(r.hh); g.dias.add(r.exec); g.alims.add(r.alim); g.regs.set(r.regiao, (g.regs.get(r.regiao) || 0) + 1); g.itens.push(r);
  }
  for (const g of m.values()) { g.he = heDe(g.escala, g.dias); g.regiao = [...g.regs].sort((a, b) => b[1] - a[1])[0][0] || NI; }
  const ranking = [...m.values()].sort((a, b) => b[metrica] - a[metrica] || b.n - a.n || b.h - a.h || a.turma.localeCompare(b.turma));
  return { ranking, semTurma };
}
export const fmtMetrica = (k: Metrica, v: number) => (k === 'h' ? fmtH(v) : fmtQ(v));

export type ModoEvolucao = 'dia' | 'semana' | 'mês';
/** Colunas do gráfico: por dia até 31 dias, por semana até um trimestre, depois por mês. */
export function evolucao(itens: Ordem[], de: string, ate: string, metrica: Metrica): { modo: ModoEvolucao; colunas: { de: string; ate: string; v: number }[] } {
  const n = Math.round((lerIso(ate).getTime() - lerIso(de).getTime()) / 864e5) + 1;
  const modo: ModoEvolucao = n <= 31 ? 'dia' : n <= 100 ? 'semana' : 'mês', colunas: { de: string; ate: string; v: number }[] = [];
  for (let k = de; k <= ate;) {
    let fim = modo === 'dia' ? k : modo === 'semana' ? somarDias(k, (7 - lerIso(k).getDay()) % 7) : ultimoDia(+k.slice(0, 4), +k.slice(5, 7) - 1);
    if (fim > ate) fim = ate;
    colunas.push({ de: k, ate: fim, v: 0 });
    k = somarDias(fim, 1);
  }
  for (const r of itens) { const c = colunas.find((x) => r.exec >= x.de && r.exec <= x.ate); if (c) c.v += metrica === 'n' ? 1 : num(metrica === 'q' ? r.qtd : r.hh); }
  return { modo, colunas };
}
export interface LinhaQuebra { nome: string; n: number; q: number; h: number }
export function quebrarPor(itens: Ordem[], campo: 'tipo' | 'serv' | 'alim' | 'regiao' | 'recurso' | 'prioridade'): LinhaQuebra[] {
  const m = new Map<string, LinhaQuebra>();
  for (const r of itens) {
    const nome = r[campo] || NI; let o = m.get(nome);
    if (!o) m.set(nome, (o = { nome, n: 0, q: 0, h: 0 }));
    o.n++; o.q += num(r.qtd); o.h += num(r.hh);
  }
  return [...m.values()].sort((a, b) => b.n - a.n);
}
