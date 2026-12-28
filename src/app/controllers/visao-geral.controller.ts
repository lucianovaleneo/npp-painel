import { Injectable, computed, inject, signal } from '@angular/core';
import { GRUPOS, Grupo, LinhaGrupo, Medida, UNIDADE, calcularIndicadores, calcularMeta } from '../models/indicadores.model';
import { Aba } from '../models/lista-ordens.model';
import { mesDe, nomePeriodo } from '../models/periodo.model';
import { Dica } from '../services/dica.service';
import { JanelaService } from '../services/janela.service';
import { HOJE, MESES, SEMANA, fmtD, lerIso, somarDias } from '../util/datas';
import { NI, cap, fmtH, fmtN, fmtPct, fmtQ, pct1 } from '../util/formato';
import { CalendarioController } from './calendario.controller';
import { PainelController } from './painel.controller';

export interface Kpi { chave: string; classe: string; icone: string; rotulo: string; valor: number; sufixo?: string; nota: string; aba?: Aba }
const DIAS_TENDENCIA = 45;

@Injectable({ providedIn: 'root' })
export class VisaoGeralController {
  private readonly painel = inject(PainelController);
  private readonly calendario = inject(CalendarioController);
  private readonly janelas = inject(JanelaService);

  readonly medida = signal<Medida>('os');
  readonly grupo = signal<Grupo>('regiao');
  readonly hoje = (() => { const d = lerIso(HOJE); return `${SEMANA[d.getDay()]}, ${d.getDate()} de ${MESES[d.getMonth()]}`; })();

  private readonly lista = this.painel.doPeriodo;
  readonly un = computed(() => UNIDADE[this.medida()]);
  readonly ind = computed(() => calcularIndicadores(this.lista(), this.medida(), this.grupo()));
  readonly pct = computed(() => pct1(this.ind().exec, this.ind().total));
  private readonly serv = computed(() => this.medida() === 'serv');
  /** Número na medida em uso (OS inteira, QTD com uma casa). */
  v(n: number): string { return this.serv() ? fmtQ(n) : fmtN(n); }

  readonly titulo = computed(() => { const t = this.ind().total; return `${this.v(t)} ${t === 1 ? this.un().um : this.un().varios} com prazo ${nomePeriodo(this.painel.periodo())}`; });
  readonly texto = computed(() => {
    const { os, qtd, hh, late, semana } = this.ind();
    if (this.serv()) return `${fmtQ(qtd.total)} serviços (QTD) em ${fmtN(os.total)} ordens. ${late ? `${fmtQ(qtd.late)} serviços pendentes com prazo vencido.` : 'Nenhum serviço atrasado.'} ${fmtH(hh.pend)} de HH pendente.`;
    return late ? `${fmtN(late)} ordens pendentes estão com o prazo vencido (${fmtH(hh.late)} de HH). ${fmtN(semana)} programadas para os próximos 7 dias.`
      : `Nenhuma ordem atrasada. ${fmtH(hh.pend)} de HH pendente e ${fmtN(semana)} ordens programadas para os próximos 7 dias.`;
  });
  readonly meta = computed(() => {
    const { total, exec } = this.ind(), m = calcularMeta(this.lista(), this.painel.periodo(), total, exec);
    if (!m) return null;
    const valor = fmtQ(m.meta);
    return { ...m, valor: m.dias ? valor : '—', rotulo: m.pct == null ? '—' : fmtPct(m.pct), arco: Math.min(m.pct || 0, 100), ok: m.pct != null && m.pct >= 100,
      explicacao: `Período ${fmtD(m.de)} a ${fmtD(m.ate)} (${fmtN(m.diasPeriodo)} dias)\nMeta = ${this.v(total)} ÷ ${fmtN(m.diasPeriodo)} dias × ${fmtN(m.dias)} dia(s) decorrido(s) = ${valor}\n% da meta = ${this.v(exec)} executados ÷ ${valor}` };
  });
  readonly kpis = computed<Kpi[]>(() => {
    const i = this.ind(), u = this.un(), s = this.serv();
    const outra = (n: 'total' | 'exec' | 'pend' | 'late') => (s ? `${fmtN(i.os[n])} ordens` : `${fmtQ(i.qtd[n])} serviços`);
    return [
      { chave: 'total', classe: '', icone: s ? 'tool' : 'file', rotulo: u.total, valor: i.total, nota: s ? `em ${outra('total')}` : `${outra('total')} (QTD)`, aba: 'todas' },
      { chave: 'exec', classe: 'kpi--exec', icone: 'checkCircle', rotulo: u.exec, valor: i.exec, nota: `${fmtPct(this.pct())} · ${outra('exec')}`, aba: 'executadas' },
      { chave: 'pend', classe: 'kpi--pend', icone: 'clock', rotulo: u.pend, valor: i.pend, nota: `${fmtPct(pct1(i.pend, i.total))} · ${outra('pend')}`, aba: 'pendentes' },
      { chave: 'late', classe: 'kpi--late', icone: 'alert', rotulo: u.late, valor: i.late, nota: `Prazo vencido · ${outra('late')}`, aba: 'atrasadas' },
      { chave: 'hh', classe: 'kpi--week', icone: 'clock', rotulo: 'HH pendente', valor: Math.round(i.hh.pend), sufixo: ' h', nota: `${fmtH(i.hh.exec)} executadas`, aba: 'pendentes' },
    ];
  });
  readonly nomeGrupo = computed(() => GRUPOS.find(([k]) => k === this.grupo())![2].toLowerCase());
  readonly tituloGrupo = computed(() => `${this.serv() ? 'Serviços' : 'Execução'} por ${this.nomeGrupo()}`);
  readonly notaGrupo = computed(() => `${this.un().exec} × ${this.un().pend.toLowerCase()}${this.serv() ? ' (soma de QTD)' : ''} — top 10, clique para filtrar`);
  readonly maiorGrupo = computed(() => Math.max(1, ...this.ind().grupos.map((g) => g.total)));
  readonly maiorTipo = computed(() => Math.max(1, ...this.ind().tipos.map((t) => t[1])));

  readonly tendencia = computed(() => {
    const m = this.ind().execPorDia;
    return Array.from({ length: DIAS_TENDENCIA }, (_, i) => { const dia = somarDias(HOJE, i - DIAS_TENDENCIA + 1); return { dia, v: m.get(dia) || 0 }; });
  });
  readonly totalTendencia = computed(() => `${this.v(this.tendencia().reduce((a, d) => a + d.v, 0))} ${this.un().feitas}`);
  readonly tituloTendencia = computed(() => (this.serv() ? 'Serviços executados por dia' : 'Ordens executadas por dia'));

  dicaDoGrupo(g: LinhaGrupo, x: number, y: number): Dica {
    const l = (cor: string, rotulo: string, valor: string) => ({ cor, rotulo, valor });
    return { x, y, titulo: g.nome, linhas: [l('#00843D', this.un().exec, this.v(g.exec)), l('#E0A21A', this.un().pend, this.v(g.pend)),
      ...(this.serv() ? [l('transparent', 'Ordens', `${fmtN(g.osExec)} exec. · ${fmtN(g.osPend)} pend.`)] : []),
      l('transparent', 'HH pendente', fmtH(g.hh)), l('transparent', 'Execução', `${g.total ? Math.round((g.exec / g.total) * 100) : 0}%`)] };
  }
  dicaDoDia(dia: string, v: number, x: number, y: number): Dica {
    return { x, y, titulo: `${cap(SEMANA[lerIso(dia).getDay()])}, ${fmtD(dia)}`, linhas: [{ cor: '#00843D', rotulo: this.un().exec, valor: this.v(v) }] };
  }
  filtrarGrupo(nome: string): void { if (nome !== NI) this.painel.alternar(this.grupo(), nome); }
  filtrarTipo(t: string): void { if (t !== NI) this.painel.alternar('tipo', t); }
  abrirKpi(k: Kpi): void { if (k.aba) this.painel.abrirLista(k.aba, true); }
  abrirCalendario(): void { this.painel.ir('calendario'); }
  abrirDia(dia: string): void { this.painel.mes.set(mesDe(dia)); this.calendario.abrirDia(dia); this.painel.ir('calendario'); }
  abrirWhatsApp(): void { this.janelas.abrir('whatsapp', null); }
}
