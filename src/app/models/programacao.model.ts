import { HOJE, MES_ATE, MES_DE, diasEntre, iso, lerIso, somarDias } from '../util/datas';
import { num } from '../util/formato';
import { Ajustes, BaseOS, valorNaBase } from './base.model';
import { Ordem, Situacao, atrasada, diaDe, executada, situacao } from './ordem.model';

// Regra: só OS pendente com prazo no mês atual pode ser programada, e só de hoje até o prazo
export const prazoNoMesAtual = (r: Pick<Ordem, 'prazo'>) => !!r.prazo && r.prazo >= MES_DE && r.prazo <= MES_ATE;
export const podeProgramar = (r: Ordem) => !executada(r) && prazoNoMesAtual(r);
export const diaNoMesAtual = (k: string) => k >= MES_DE && k <= MES_ATE;
/** Dia do mês atual que ainda aceita agendamento. */
export const diaAgendavel = (k: string) => k >= HOJE && k <= MES_ATE;
/** Por que a pendente não pode ir para `dia` ('' = pode). Com o prazo já vencido, vale até o fim do mês. */
export function foraDaJanela(r: Pick<Ordem, 'status' | 'prazo'>, dia: string): '' | 'passada' | 'prazo' {
  if (!dia || executada(r) || !prazoNoMesAtual(r)) return '';
  if (dia < HOJE) return 'passada';
  return dia > (r.prazo < HOJE ? MES_ATE : r.prazo) ? 'prazo' : '';
}

// ---------- calendário ----------
export interface DiaOS { exec: number; pend: number; late: number; itens: Ordem[] }
export function porDia(lista: Ordem[]): Map<string, DiaOS> {
  const m = new Map<string, DiaOS>();
  for (const r of lista) {
    const k = diaDe(r);
    if (!k) continue;
    let g = m.get(k);
    if (!g) m.set(k, (g = { exec: 0, pend: 0, late: 0, itens: [] }));
    g[situacao(r)]++; g.itens.push(r);
  }
  return m;
}
const PRIOR: Record<Situacao, number> = { late: 0, pend: 1, exec: 2 };
export const porSituacao = (a: Ordem, b: Ordem) => PRIOR[situacao(a)] - PRIOR[situacao(b)];

export type AbaAgendar = 'semprog' | 'late' | 'pend';
export function paraAgendar(lista: Ordem[], aba: AbaAgendar, busca: string): Ordem[] {
  const q = busca.trim().toLowerCase();
  return lista.filter((r) => podeProgramar(r) && !(aba === 'semprog' && r.prog) && !(aba === 'late' && !atrasada(r))
    && (!q || `${r.os} ${r.alim} ${r.tipo} ${r.desc} ${r.regiao} ${r.turma} ${r.chave}`.toLowerCase().includes(q)))
    .sort((a, b) => a.prazo.localeCompare(b.prazo) || a.os.localeCompare(b.os));
}

/** Feriados nacionais: fixos e móveis (a partir da Páscoa). */
export function feriados(y: number): Set<string> {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451), n = h + l - 7 * m + 114;
  const pascoa = iso(new Date(y, Math.floor(n / 31) - 1, (n % 31) + 1));
  const fixos = ['01-01', '04-21', '05-01', '09-07', '10-12', '11-02', '11-15', '11-20', '12-25'].map((md) => `${y}-${md}`);
  return new Set([...fixos, somarDias(pascoa, -48), somarDias(pascoa, -47), somarDias(pascoa, -2), somarDias(pascoa, 60)]);
}

// ---------- redistribuir ----------
export interface OpcoesRedistribuir {
  inicio: string; dias: 'uteis' | 'segsab' | 'todos'; peso: 'os' | 'hh' | 'qtd'; escopo: 'semprog' | 'todas'; feriados: 'sim' | 'nao'; agrupar: 'sim' | 'nao';
}
export const opcoesPadrao = (): OpcoesRedistribuir => ({ inicio: HOJE, dias: 'uteis', peso: 'os', escopo: 'semprog', feriados: 'sim', agrupar: 'sim' });
const DIAS = { uteis: [1, 2, 3, 4, 5], segsab: [1, 2, 3, 4, 5, 6], todos: [0, 1, 2, 3, 4, 5, 6] };
export interface CargaDia { fixo: number; novo: number; n: number }
export interface Plano {
  inicio: string; dias: string[]; diasOk: string[]; permitido: (k: string) => boolean; feriados: Set<string>; carga: Map<string, CargaDia>;
  itens: [Ordem, string][]; mantidas: Ordem[]; pendentes: Ordem[]; ok: boolean;
  alimentadores: number; divididos: number; alimPorDia: Map<string, Map<string, number>>;
}
/** Distribui as pendentes com prazo no mês atual. Manter o alimentador junto vale mais do que dividir por igual. */
export function planejar(lista: Ordem[], op: OpcoesRedistribuir): Plano {
  const inicio = op.inicio < HOJE ? HOJE : op.inicio > MES_ATE ? MES_ATE : op.inicio;
  const semana = new Set(DIAS[op.dias]), fer = op.feriados === 'sim' ? feriados(+HOJE.slice(0, 4)) : new Set<string>();
  const dias = Array.from({ length: diasEntre(inicio, MES_ATE) + 1 }, (_, i) => somarDias(inicio, i));
  const permitido = (k: string) => semana.has(lerIso(k).getDay()) && !fer.has(k);
  const diasOk = dias.filter(permitido);
  const w = (r: Ordem) => (op.peso === 'hh' ? num(r.hh) : op.peso === 'qtd' ? num(r.qtd) : 1);
  const pendentes = lista.filter(podeProgramar);
  const limiteDe = (r: Ordem) => (r.prazo < inicio ? inicio : r.prazo); // prazo já vencido: o quanto antes
  // programação válida = dentro da janela [início, prazo]
  const valida = (r: Ordem) => !!r.prog && r.prog >= inicio && r.prog <= limiteDe(r);
  const mover: Ordem[] = [], mantidas: Ordem[] = [];
  for (const r of pendentes) (op.escopo === 'todas' || !valida(r) ? mover : mantidas).push(r);

  const carga = new Map<string, CargaDia>(dias.map((k) => [k, { fixo: 0, novo: 0, n: 0 }]));
  const diasDoAlim = new Map<string, Set<string>>(); // dias em que o alimentador já tem OS
  const alimDe = (r: Ordem) => r.alim || '—';
  const marcar = (al: string, k: string) => { let s = diasDoAlim.get(al); if (!s) diasDoAlim.set(al, (s = new Set())); s.add(k); };
  for (const r of mantidas) { const c = carga.get(r.prog); if (c) { c.fixo += w(r); c.n++; marcar(alimDe(r), r.prog); } }
  const candidatos = (limite: string) => {
    let c = diasOk.filter((k) => k <= limite);
    if (!c.length) c = dias.filter((k) => k <= limite);
    return c.length ? c : [inicio];
  };
  const total = [...carga.values()].reduce((x, c) => x + c.fixo, 0) + mover.reduce((x, r) => x + w(r), 0);
  const media = Math.max(total / Math.max(diasOk.length, 1), 1e-9);
  const cargaDe = (k: string) => { const c = carga.get(k)!; return c.fixo + c.novo + c.n * 1e-6; };
  const maisLeve = (ks: string[]) => ks.reduce((x, y) => (cargaDe(y) < cargaDe(x) ? y : x));
  const itens: [Ordem, string][] = [];
  const por = (r: Ordem, k: string) => { const c = carga.get(k)!; c.novo += w(r); c.n++; itens.push([r, k]); };

  if (op.agrupar === 'sim') {
    // bloco = OS do mesmo alimentador e mesmo limite de prazo
    const blocos = new Map<string, { alim: string; limite: string; itens: Ordem[]; w: number }>();
    for (const r of mover) {
      const k = alimDe(r) + '|' + limiteDe(r);
      let b = blocos.get(k);
      if (!b) blocos.set(k, (b = { alim: alimDe(r), limite: limiteDe(r), itens: [], w: 0 }));
      b.itens.push(r); b.w += w(r);
    }
    // mais urgentes primeiro; entre iguais, os maiores (encaixam melhor)
    for (const b of [...blocos.values()].sort((x, y) => x.limite.localeCompare(y.limite) || y.w - x.w || x.alim.localeCompare(y.alim))) {
      const cand = candidatos(b.limite);
      b.itens.sort((x, y) => x.prazo.localeCompare(y.prazo) || x.os.localeCompare(y.os));
      if (b.w <= media * 1.25 || cand.length === 1) {
        // um dia em que o alimentador já está, se couber; senão o menos carregado
        const conhecidos = cand.filter((k) => diasDoAlim.get(b.alim)?.has(k));
        let dia = conhecidos.length ? maisLeve(conhecidos) : '';
        if (!dia || cargaDe(dia) + b.w > media * 1.25) dia = maisLeve(cand);
        b.itens.forEach((r) => por(r, dia));
        marcar(b.alim, dia);
        continue;
      }
      // bloco grande: dias seguidos, na sequência menos carregada
      const n = Math.min(cand.length, Math.ceil(b.w / media));
      let ini = 0, menor = Infinity;
      for (let i = 0; i + n <= cand.length; i++) {
        const soma = cand.slice(i, i + n).reduce((x, k) => x + cargaDe(k), 0);
        if (soma < menor) { menor = soma; ini = i; }
      }
      const seq = cand.slice(ini, ini + n), porDiaW = b.w / n;
      let d = 0, acc = 0;
      for (const r of b.itens) {
        if (acc >= porDiaW && d < seq.length - 1) { d++; acc = 0; }
        por(r, seq[d]); acc += w(r) || porDiaW / b.itens.length;
        marcar(b.alim, seq[d]);
      }
    }
  } else {
    for (const r of mover.slice().sort((a, b) => a.prazo.localeCompare(b.prazo) || w(b) - w(a) || a.os.localeCompare(b.os))) por(r, maisLeve(candidatos(limiteDe(r))));
  }

  const porAlim = new Map<string, Set<string>>(), alimPorDia = new Map<string, Map<string, number>>();
  for (const [r, k] of itens) {
    const al = alimDe(r);
    if (!porAlim.has(al)) porAlim.set(al, new Set());
    porAlim.get(al)!.add(k);
    if (!alimPorDia.has(k)) alimPorDia.set(k, new Map());
    const m = alimPorDia.get(k)!; m.set(al, (m.get(al) || 0) + 1);
  }
  return {
    inicio, dias, diasOk, permitido, feriados: fer, carga, itens, mantidas, pendentes, alimPorDia,
    ok: itens.every(([r, k]) => k <= MES_ATE && (k <= r.prazo || r.prazo < inicio)),
    alimentadores: porAlim.size, divididos: [...porAlim.values()].filter((s) => s.size > 1).length,
  };
}

// ---------- resetar ----------
export type EscopoReset = 'redist' | 'todas';
/**
 * 'redist': volta à data de antes da redistribuição; OS movida à mão depois fica como está.
 * 'todas': volta à data da planilha, inclusive o que foi agendado à mão.
 */
export function planejarReset(lista: Ordem[], escopo: EscopoReset, base: BaseOS, aj: Ajustes): { itens: [Ordem, string][]; manuais: number } {
  const itens: [Ordem, string][] = []; let manuais = 0;
  for (const r of lista) {
    if (!podeProgramar(r)) continue;
    const log = aj.redist[r.id];
    if (escopo === 'todas') {
      const para = r.user ? (log && log.para === r.prog ? log.de : r.prog) : valorNaBase(base, 'prog', r.id);
      if (r.prog !== para) itens.push([r, para]);
    } else if (log) {
      if (log.para === r.prog) itens.push([r, log.de]); else manuais++;
    }
  }
  return { itens, manuais };
}
