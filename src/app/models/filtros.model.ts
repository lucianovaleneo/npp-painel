import { NI } from '../util/formato';
import { Ordem } from './ordem.model';
import { Periodo, noPeriodo, temPeriodo } from './periodo.model';

export type ChaveFiltro = 'superint' | 'setor' | 'regiao' | 'tipo' | 'recurso' | 'executor' | 'prioridade';
export interface DefFiltro { chave: ChaveFiltro; nome: string; coluna: string; calculado?: boolean; todos: string; varios: string; buscar: string }

/** Filtros globais: seleção múltipla (OU dentro do campo, E entre campos). */
export const FILTROS: DefFiltro[] = [
  { chave: 'superint', nome: 'Superintendência', coluna: 'SUPERINTENDÊNCIA', calculado: true, todos: 'Todas as superintendências', varios: 'superintendências', buscar: 'Buscar superintendência…' },
  { chave: 'setor', nome: 'Setor', coluna: 'SETOR', calculado: true, todos: 'Todos os setores', varios: 'setores', buscar: 'Buscar setor…' },
  { chave: 'regiao', nome: 'Região', coluna: 'REGIAO', todos: 'Todas as regiões', varios: 'regiões', buscar: 'Buscar região…' },
  { chave: 'tipo', nome: 'Defeito', coluna: 'TIPO_DEFEITO', todos: 'Todos os defeitos', varios: 'defeitos', buscar: 'Buscar defeito…' },
  { chave: 'recurso', nome: 'Recurso', coluna: 'RECURSO', todos: 'Todos os recursos', varios: 'recursos', buscar: 'Buscar recurso…' },
  { chave: 'executor', nome: 'Executor', coluna: 'RECURSO_EXECUTOR', todos: 'Todos os executores', varios: 'executores', buscar: 'Buscar executor…' },
  { chave: 'prioridade', nome: 'Prioridade', coluna: 'PRIORIDADE', todos: 'Todas as prioridades', varios: 'prioridades', buscar: 'Buscar prioridade…' },
];
export type EstadoFiltros = Record<ChaveFiltro, string[]> & { q: string; serv: string };
export const filtrosVazios = (): EstadoFiltros => ({ q: '', serv: '', superint: [], setor: [], regiao: [], tipo: [], recurso: [], executor: [], prioridade: [] });
export const ehFiltro = (k: string): k is ChaveFiltro => FILTROS.some((f) => f.chave === k);
export const temFiltro = (f: EstadoFiltros) => !!f.serv || !!f.q.trim() || FILTROS.some((d) => f[d.chave].length);
const termosDe = (q: string) => q.trim().toLowerCase().split(/\s+/).filter(Boolean);

export function filtrar(lista: Ordem[], f: EstadoFiltros): Ordem[] {
  const termos = termosDe(f.q), ativos = FILTROS.filter((d) => f[d.chave].length).map((d) => [d.chave, new Set(f[d.chave])] as const);
  if (!f.serv && !termos.length && !ativos.length) return lista;
  return lista.filter((r) => (!f.serv || r.serv === f.serv) && ativos.every(([k, s]) => s.has(r[k])) && termos.every((t) => r.busca.includes(t)));
}

export type Opcao = [valor: string, n: number];
/**
 * Filtros interligados: as opções de cada campo consideram todos os OUTROS filtros, a busca, o serviço e o período.
 * Opção sem OS some, menos a que já está selecionada.
 */
export function opcoesDosFiltros(lista: Ordem[], f: EstadoFiltros, periodo: Periodo | null): Record<ChaveFiltro, Opcao[]> {
  const termos = termosDe(f.q), usa = !!periodo && temPeriodo(periodo);
  const campos = FILTROS.map((d) => ({ k: d.chave, set: f[d.chave].length ? new Set(f[d.chave]) : null, n: new Map<string, number>() }));
  for (const r of lista) {
    if (f.serv && r.serv !== f.serv) continue;
    if (usa && !noPeriodo(r, periodo!)) continue;
    if (termos.length && !termos.every((t) => r.busca.includes(t))) continue;
    let falha: (typeof campos)[number] | null = null, nf = 0;
    for (const c of campos) if (c.set && !c.set.has(r[c.k])) { falha = c; if (++nf > 1) break; }
    if (nf > 1) continue;
    // reprovou só no próprio campo: ainda é opção disponível dele
    for (const c of falha ? [falha] : campos) { const v = r[c.k]; if (v) c.n.set(v, (c.n.get(v) || 0) + 1); }
  }
  const out = {} as Record<ChaveFiltro, Opcao[]>;
  for (const c of campos) {
    f[c.k].forEach((v) => { if (v && !c.n.has(v)) c.n.set(v, 0); });
    out[c.k] = [...c.n].sort((a, b) => a[0].localeCompare(b[0], 'pt-BR'));
  }
  return out;
}

export const filtrosAtivos = (f: EstadoFiltros): { nome: string; coluna: string; valor: string }[] => [
  ...FILTROS.filter((d) => f[d.chave].length).map((d) => ({ nome: d.nome, coluna: d.coluna, valor: f[d.chave].map((v) => v || NI).join(', ') })),
  ...(f.serv ? [{ nome: 'Serviço', coluna: 'Serviço', valor: f.serv }] : []),
  ...(f.q.trim() ? [{ nome: 'Busca', coluna: 'Busca', valor: `“${f.q.trim()}”` }] : []),
];
export const linhasDosFiltros = (f: EstadoFiltros) => filtrosAtivos(f).map((x) => `${x.nome}: ${x.valor}`);
