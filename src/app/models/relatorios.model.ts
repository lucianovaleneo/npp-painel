import { HOJE, MESES, SEMANA, agoraHora, fmtD, iso, lerIso, primeiroDia, somarDias, ultimoDia } from '../util/datas';
import { NI, cap, fmtH, fmtN, fmtPct, fmtQ, num, pct1, plural } from '../util/formato';
import { BaseOS } from './base.model';
import { EstadoFiltros, linhasDosFiltros } from './filtros.model';
import { GRUPOS, calcularMeta } from './indicadores.model';
import { Campo, NOME_SITUACAO, Ordem, atrasada, diaDe, executada, situacao } from './ordem.model';
import { Mes, Periodo, nomePeriodo } from './periodo.model';

// ---------- PRIORIDADE = SEM DIRECIONAMENTO e PLANO_QUALIDADE = SIM ----------
export const COLUNAS_SEM_DIR: [string, Campo][] = [['REGIAO', 'regiao'], ['ALIMENTADOR', 'alim'], ['CH_DIRECIONADORA', 'chave'], ['OS_CORRECAO', 'os'], ['PRIORIDADE', 'prioridade'], ['QTD', 'qtd'], ['TIPO_DEFEITO', 'tipo']];
export const semDirecionamento = (l: Ordem[]) => l
  .filter((r) => r.prioridade.trim().toUpperCase() === 'SEM DIRECIONAMENTO' && r.planoqual.trim().toUpperCase() === 'SIM')
  .sort((a, b) => a.regiao.localeCompare(b.regiao) || a.alim.localeCompare(b.alim) || a.os.localeCompare(b.os));

// ---------- calendário em PDF ----------
export type SituacaoPdf = 'todas' | 'pend' | 'exec';
export interface CelulaPdf { dia: number; fora: boolean; hoje: boolean; n: number; exec: number; pend: number; late: number; serv: number }
export type CorPdf = 'dark' | 'green' | 'amber' | 'red';
export interface ItemPdf { os: string; alim: string; regiao: string; desc: string; qtd: string; hh: string; recurso: string; turma: string; prazo: string; sit: string; cor: CorPdf }
export interface DadosPdf {
  titulo: string; geradoEm: string; fonte: string; filtros: string[]; situacao: string; kpis: [string, string, CorPdf?][];
  semanas: CelulaPdf[][]; dias: { titulo: string; resumo: string; itens: ItemPdf[] }[]; n: number;
}
export function dadosDoPdf(lista: Ordem[], mes: Mes, periodo: Periodo, filtros: EstadoFiltros, base: BaseOS, sit: SituacaoPdf, comLista: boolean): DadosPdf {
  const { y, m } = mes, de = primeiroDia(y, m), ate = ultimoDia(y, m);
  const zero = () => ({ n: 0, exec: 0, pend: 0, late: 0, serv: 0, hh: 0 });
  const dias = new Map<string, ReturnType<typeof zero> & { itens: Ordem[] }>(), T = zero();
  for (const r of lista) {
    const k = diaDe(r);
    if (!k || k < de || k > ate || !(sit === 'todas' || (sit === 'exec') === executada(r))) continue;
    let g = dias.get(k);
    if (!g) dias.set(k, (g = { ...zero(), itens: [] }));
    g.itens.push(r);
    for (const o of [g, T]) { o.n++; o[situacao(r)]++; o.serv += num(r.qtd); o.hh += num(r.hh); }
  }
  const semData = lista.filter((r) => !executada(r) && !r.prog && r.prazo >= de && r.prazo <= ate).length;
  const ini = new Date(y, m, 1).getDay(), nDias = new Date(y, m + 1, 0).getDate(), semanas: CelulaPdf[][] = [];
  for (let i = 0; i < Math.ceil((ini + nDias) / 7) * 7; i++) {
    const d = new Date(y, m, 1 - ini + i), k = iso(d), g = dias.get(k) || zero();
    if (i % 7 === 0) semanas.push([]);
    semanas[semanas.length - 1].push({ dia: d.getDate(), fora: d.getMonth() !== m, hoje: k === HOJE, n: g.n, exec: g.exec, pend: g.pend, late: g.late, serv: g.serv });
  }
  const COR: Record<string, CorPdf> = { exec: 'green', pend: 'amber', late: 'red' };
  return {
    titulo: `Calendário de OS - ${cap(MESES[m])} de ${y}`, geradoEm: `${fmtD(HOJE)} às ${agoraHora()}`,
    fonte: base.fonte + (base.teste ? ' · modo teste: pendentes com DATA_EXEC contadas como executadas' : ''),
    filtros: [`Prazo: ${nomePeriodo(periodo, true)}`, ...linhasDosFiltros(filtros)],
    situacao: { todas: 'todas', pend: 'somente pendentes', exec: 'somente executadas' }[sit],
    kpis: [['OS no calendário', fmtN(T.n), 'dark'], ['Executadas', fmtN(T.exec), 'green'], ['Pendentes no prazo', fmtN(T.pend), 'amber'], ['Atrasadas', fmtN(T.late), 'red'],
      ['Serviços (QTD)', fmtQ(T.serv)], ['HH', fmtH(T.hh)], ...(sit === 'exec' ? [] : [['Sem data, prazo no mês', fmtN(semData)] as [string, string]])],
    semanas, n: T.n,
    dias: !comLista ? [] : [...dias].sort((a, b) => a[0].localeCompare(b[0])).map(([k, g]) => ({
      titulo: `${cap(SEMANA[lerIso(k).getDay()])}, ${fmtD(k)}`,
      resumo: [plural(g.n, 'OS', 'OS'), g.exec && plural(g.exec, 'executada', 'executadas'), g.pend && plural(g.pend, 'pendente', 'pendentes'), g.late && plural(g.late, 'atrasada', 'atrasadas'), `${fmtQ(g.serv)} serviços`, `${fmtH(g.hh)} de HH`].filter(Boolean).join('  ·  '),
      itens: g.itens.sort((a, b) => a.alim.localeCompare(b.alim) || a.os.localeCompare(b.os)).map((r) => ({
        os: r.os, alim: r.alim, regiao: r.regiao, desc: r.desc || r.tipo, qtd: r.qtd ? fmtQ(num(r.qtd)) : '', hh: r.hh ? fmtQ(num(r.hh)) : '',
        recurso: r.recurso, turma: r.turma, prazo: fmtD(r.prazo), sit: NOME_SITUACAO[situacao(r)], cor: COR[situacao(r)],
      })),
    })),
  };
}

// ---------- texto para WhatsApp ----------
export const SECOES_ZAP = [['resumo', 'Resumo'], ['meta', 'Meta'], ['regiao', 'Região'], ['alim', 'Alimentador'], ['turma', 'Turma'], ['empresa', 'Empresa'],
  ['classificacao', 'Classificação'], ['prioridade', 'Prioridade'], ['tipo', 'Pendentes por defeito'], ['agenda', 'Agenda'], ['diario', 'Executadas por dia']] as const;
export type SecaoZap = (typeof SECOES_ZAP)[number][0];
export const ZAP_CURTO: SecaoZap[] = ['resumo', 'meta', 'regiao', 'tipo'];

export function textoWhatsApp(lista: Ordem[], periodo: Periodo, filtros: EstadoFiltros, teste: boolean, secoes: ReadonlySet<SecaoZap>): string {
  const novo = () => ({ e: 0, p: 0, l: 0, qe: 0, qp: 0, ql: 0, hp: 0, he: 0 });
  type Soma = ReturnType<typeof novo>;
  const somar = (o: Soma, r: Ordem) => {
    const q = num(r.qtd), h = num(r.hh);
    if (executada(r)) { o.e++; o.qe += q; o.he += h; } else { o.p++; o.qp += q; o.hp += h; if (atrasada(r)) { o.l++; o.ql += q; } }
  };
  const agrupar = (rs: Ordem[], chave: (r: Ordem) => string) => {
    const m = new Map<string, Soma>();
    for (const r of rs) { const k = chave(r); let o = m.get(k); if (!o) m.set(k, (o = novo())); somar(o, r); }
    return [...m];
  };
  const T = novo(); lista.forEach((r) => somar(T, r));
  const n = T.e + T.p, q = T.qe + T.qp, pc = (a: number, b: number) => fmtPct(pct1(a, b));
  const sv = (v: number) => `${fmtQ(v)} ${v === 1 ? 'serviço' : 'serviços'}`;
  const fl = linhasDosFiltros(filtros), MO = calcularMeta(lista, periodo, n, T.e), MS = calcularMeta(lista, periodo, q, T.qe);
  const sec = [['📊 *RELATÓRIO DE ORDENS DE SERVIÇO*', 'NPP - Núcleo de Produção e Produtividade', '',
    `📅 Prazo: ${cap(nomePeriodo(periodo, true))}`, `🕒 Atualizado em ${fmtD(HOJE)} às ${agoraHora()}`,
    ...(fl.length ? fl.map((f) => `🔎 ${f}`) : ['🔎 Sem filtros']),
    ...(teste ? ['⚠️ Modo teste: pendentes com DATA_EXEC contadas como executadas'] : [])].join('\n')];
  const por = (k: SecaoZap, titulo: string, linhas: string[]) => { if (secoes.has(k) && linhas.length) sec.push([`*${titulo}*`, ...linhas].join('\n')); };

  por('resumo', 'RESUMO', [`📋 Total: *${fmtN(n)} OS* | ${sv(q)}`, `✅ Executadas: *${fmtN(T.e)} OS* (${pc(T.e, n)}) | ${sv(T.qe)} (${pc(T.qe, q)})`,
    `🟡 Pendentes: *${fmtN(T.p)} OS* (${pc(T.p, n)}) | ${sv(T.qp)} (${pc(T.qp, q)})`, `🔴 Atrasadas: *${fmtN(T.l)} OS* | ${sv(T.ql)}`,
    `⏱️ HH: *${fmtH(T.hp)}* pendentes | ${fmtH(T.he)} executadas`]);
  if (MO && MS) por('meta', `🎯 ${MO.texto.toUpperCase()}`, MO.dias ? [
    `• OS: *${MO.pct == null ? '—' : fmtPct(MO.pct)}* da meta (${fmtN(T.e)} de ${fmtQ(MO.meta)})`,
    `• Serviços: *${MS.pct == null ? '—' : fmtPct(MS.pct)}* da meta (${fmtQ(T.qe)} de ${fmtQ(MS.meta)})`] : ['• Ainda sem meta para comparar']);
  for (const [k, , nome] of GRUPOS) {
    if (!secoes.has(k)) continue;
    const g = agrupar(lista, (r) => r[k] || NI).sort((a, b) => +(a[0] === NI) - +(b[0] === NI) || (b[1].e + b[1].p) - (a[1].e + a[1].p));
    por(k, `EXECUTADAS POR ${nome.toUpperCase()}${g.length > 10 ? ` (10 maiores de ${fmtN(g.length)})` : ''}`, g.slice(0, 10).map(([nm, v]) =>
      `• ${nm}: *${fmtN(v.e)} de ${fmtN(v.e + v.p)} OS* (${pc(v.e, v.e + v.p)}) | ${fmtQ(v.qe)} de ${fmtQ(v.qe + v.qp)} serv. (${pc(v.qe, v.qe + v.qp)})`));
  }
  const pend = lista.filter((r) => !executada(r));
  por('tipo', 'PENDENTES POR TIPO DE DEFEITO', agrupar(pend, (r) => r.tipo || NI).sort((a, b) => b[1].p - a[1].p).map(([nm, v]) => `• ${nm}: *${fmtN(v.p)} OS* | ${sv(v.qp)}`));
  const dia = (k: string) => `${cap(SEMANA[lerIso(k).getDay()].slice(0, 3))} ${fmtD(k).slice(0, 5)}`;
  const ag = agrupar(pend.filter((r) => r.prog), (r) => r.prog).sort((a, b) => a[0].localeCompare(b[0]));
  let prox = ag.filter(([k]) => k >= HOJE).slice(0, 12);
  const venc = !prox.length && ag.length > 0;
  if (venc) prox = ag.reverse().slice(0, 12);
  por('agenda', venc ? '📆 PROGRAMAÇÕES VENCIDAS' : '📆 PRÓXIMOS AGENDAMENTOS', prox.length ? prox.map(([k, v]) => `• ${dia(k)}: *${fmtN(v.p)} OS* | ${sv(v.qp)}`) : ['• Nenhuma OS programada']);
  const ini = somarDias(HOJE, -44);
  const ex = agrupar(lista.filter((r) => executada(r) && r.exec >= ini && r.exec <= HOJE), (r) => r.exec).sort((a, b) => b[0].localeCompare(a[0]));
  const S = ex.reduce((a, [, v]) => [a[0] + v.e, a[1] + v.qe], [0, 0]);
  por('diario', 'EXECUTADAS POR DIA (últimos 45 dias)', ex.length ? [`Total: *${fmtN(S[0])} OS* | ${sv(S[1])}`, ...ex.map(([k, v]) => `• ${dia(k)}: *${fmtN(v.e)} OS* | ${sv(v.qe)}`)] : ['• Nenhuma execução no intervalo']);
  return sec.join('\n\n');
}
