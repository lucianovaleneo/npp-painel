import { HOJE, diasEntre, fmtD, somarDias } from '../util/datas';
import { NI, num } from '../util/formato';
import { Ordem, atrasada, executada, nomeDaTurma } from './ordem.model';
import { Periodo, mesCompleto } from './periodo.model';

/** 'os' conta linhas; 'serv' soma a coluna QTD. */
export type Medida = 'os' | 'serv';
export const pesoDe = (m: Medida) => (r: Ordem) => (m === 'serv' ? num(r.qtd) : 1);
export const UNIDADE = {
  os: { um: 'ordem', varios: 'ordens', total: 'Total de ordens', exec: 'Executadas', pend: 'Pendentes', late: 'Atrasadas', feitas: 'executadas' },
  serv: { um: 'serviço', varios: 'serviços', total: 'Total de serviços', exec: 'Executados', pend: 'Pendentes', late: 'Atrasados', feitas: 'executados' },
};

export type Grupo = 'regiao' | 'alim' | 'turma' | 'empresa' | 'classificacao' | 'prioridade';
export const GRUPOS: [Grupo, string, string][] = [ // [campo, botão, nome completo]
  ['regiao', 'Região', 'Região'], ['alim', 'Alimentador', 'Alimentador'], ['turma', 'Turma', 'Turma executora'],
  ['empresa', 'Empresa', 'Empresa'], ['classificacao', 'Classificação', 'Classificação'], ['prioridade', 'Prioridade', 'Prioridade'],
];

export interface Meta { de: string; ate: string; diasPeriodo: number; dias: number; texto: string; meta: number; pct: number | null }
/**
 * meta até ontem = total ÷ dias do período × dias decorridos até ontem; % da meta = executado ÷ meta até ontem.
 * "Tudo" usa do menor ao maior prazo das OS.
 */
export function calcularMeta(lista: Ordem[], periodo: Periodo, total: number, exec: number, hoje = HOJE): Meta | null {
  let { de, ate } = periodo;
  if (!de || !ate) {
    let mn = '', mx = '';
    for (const r of lista) { if (!r.prazo) continue; if (!mn || r.prazo < mn) mn = r.prazo; if (!mx || r.prazo > mx) mx = r.prazo; }
    de = de || mn; ate = ate || mx;
  }
  if (!de || !ate || de > ate) return null;
  const ontem = somarDias(hoje, -1), diasPeriodo = diasEntre(de, ate) + 1;
  const dias = ontem < de ? 0 : ontem >= ate ? diasPeriodo : diasEntre(de, ontem) + 1;
  const meta = (total / diasPeriodo) * dias;
  const texto = dias === diasPeriodo ? 'Meta do período'
    : dias ? (mesCompleto(periodo) ? `Meta até dia ${dias}` : `Meta até ${fmtD(ontem).slice(0, 5)}`)
    : de > hoje ? 'Período ainda não iniciado' : `Meta a partir de ${fmtD(somarDias(de, 1)).slice(0, 5)}`;
  return { de, ate, diasPeriodo, dias, texto, meta: Math.round(meta * 10) / 10, pct: meta > 0 ? Math.round((exec / meta) * 1000) / 10 : null };
}

export interface LinhaGrupo { nome: string; exec: number; pend: number; total: number; hh: number; osExec: number; osPend: number }
export interface DiaAgenda { dia: string; n: number; tipos: string; regioes: number }
export interface Indicadores {
  exec: number; pend: number; late: number; total: number; semana: number;
  os: { exec: number; pend: number; late: number; total: number }; qtd: { exec: number; pend: number; late: number; total: number };
  hh: { exec: number; pend: number; late: number };
  grupos: LinhaGrupo[]; tipos: [string, number][]; agenda: DiaAgenda[]; agendaVencida: boolean; execPorDia: Map<string, number>;
}
export function calcularIndicadores(lista: Ordem[], medida: Medida, grupo: Grupo): Indicadores {
  const peso = pesoDe(medida), em7 = somarDias(HOJE, 7);
  const os = { exec: 0, pend: 0, late: 0, total: 0 }, qtd = { exec: 0, pend: 0, late: 0, total: 0 }, hh = { exec: 0, pend: 0, late: 0 };
  let semana = 0;
  const grupos = new Map<string, LinhaGrupo>(), tipos = new Map<string, number>(), execPorDia = new Map<string, number>();
  const dias = new Map<string, { n: number; tipos: Map<string, number>; regs: Set<string> }>();
  for (const r of lista) {
    const nome = (grupo === 'turma' ? nomeDaTurma(r.turma) : r[grupo]) || NI, h = num(r.hh), q = num(r.qtd), w = peso(r);
    let g = grupos.get(nome);
    if (!g) grupos.set(nome, (g = { nome, exec: 0, pend: 0, total: 0, hh: 0, osExec: 0, osPend: 0 }));
    g.total += w;
    if (executada(r)) {
      os.exec++; qtd.exec += q; hh.exec += h; g.exec += w; g.osExec++;
      if (r.exec) execPorDia.set(r.exec, (execPorDia.get(r.exec) || 0) + w);
      continue;
    }
    os.pend++; qtd.pend += q; hh.pend += h; g.pend += w; g.osPend++; g.hh += h;
    if (atrasada(r)) { os.late++; qtd.late += q; hh.late += h; }
    const t = r.tipo || NI;
    tipos.set(t, (tipos.get(t) || 0) + w);
    if (!r.prog) continue;
    if (r.prog >= HOJE && r.prog <= em7) semana += w;
    let d = dias.get(r.prog);
    if (!d) dias.set(r.prog, (d = { n: 0, tipos: new Map(), regs: new Set() }));
    d.n += w; d.regs.add(r.regiao || 'Sem região'); d.tipos.set(t, (d.tipos.get(t) || 0) + w);
  }
  os.total = os.exec + os.pend; qtd.total = qtd.exec + qtd.pend;
  // próximas datas; se não houver, as programações vencidas mais recentes
  const todos = [...dias].sort((a, b) => a[0].localeCompare(b[0]));
  let prox = todos.filter(([d]) => d >= HOJE).slice(0, 12);
  const agendaVencida = !prox.length;
  if (agendaVencida) prox = todos.reverse().slice(0, 12);
  const m = medida === 'serv' ? qtd : os;
  return {
    exec: m.exec, pend: m.pend, late: m.late, total: m.total, semana, os, qtd, hh, agendaVencida, execPorDia,
    grupos: [...grupos.values()].sort((a, b) => +(a.nome === NI) - +(b.nome === NI) || b.total - a.total).slice(0, 10),
    tipos: [...tipos].sort((a, b) => b[1] - a[1]).slice(0, 7),
    agenda: prox.map(([dia, d]) => ({ dia, n: d.n, regioes: d.regs.size, tipos: [...d.tipos].sort((a, b) => b[1] - a[1]).slice(0, 2).map((x) => x[0]).join(' · ') })),
  };
}
