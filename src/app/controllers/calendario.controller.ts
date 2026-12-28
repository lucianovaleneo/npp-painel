import { Injectable, computed, inject, linkedSignal, signal } from '@angular/core';
import { AbaAgendar, DiaOS, diaNoMesAtual, paraAgendar, podeProgramar, porDia, porSituacao } from '../models/programacao.model';
import { diaDe, situacao } from '../models/ordem.model';
import { mesDe } from '../models/periodo.model';
import { JanelaService } from '../services/janela.service';
import { HOJE, MESES, MES_ATE, MES_ATUAL, MES_DE, SEMANA, fmtD, iso, lerIso, primeiroDia, ultimoDia } from '../util/datas';
import { cap, num } from '../util/formato';
import { OrdensController } from './ordens.controller';
import { PainelController } from './painel.controller';

const PASSO = 60;
export interface Celula { k: string; dia: number; mes: number; fora: boolean; hoje: boolean; fimDeSemana: boolean; agenda: boolean; calor: number; g?: DiaOS; itens: DiaOS['itens'] }

@Injectable({ providedIn: 'root' })
export class CalendarioController {
  private readonly painel = inject(PainelController);
  private readonly acoes = inject(OrdensController);
  private readonly janelas = inject(JanelaService);

  /** OS do calendário: filtros globais + prazo dentro do período selecionado. */
  readonly lista = this.painel.doPeriodo;
  readonly nomeMes = computed(() => { const { y, m } = this.painel.mes(); return `${cap(MESES[m])} de ${y}`; });
  readonly dias = computed(() => porDia(this.lista()));

  readonly celulas = computed<Celula[]>(() => {
    const { y, m } = this.painel.mes(), dias = this.dias(), ini = new Date(y, m, 1).getDay(), semanas = Math.ceil((ini + new Date(y, m + 1, 0).getDate()) / 7);
    const cel = Array.from({ length: semanas * 7 }, (_, i) => { const d = new Date(y, m, 1 - ini + i), k = iso(d); return { d, k, g: dias.get(k) }; });
    const maior = Math.max(1, ...cel.filter((c) => c.d.getMonth() === m).map((c) => c.g?.itens.length || 0));
    return cel.map(({ d, k, g }) => {
      const fora = d.getMonth() !== m, n = g?.itens.length || 0;
      return { k, dia: d.getDate(), mes: d.getMonth(), fora, hoje: k === HOJE, fimDeSemana: d.getDay() % 6 === 0, agenda: diaNoMesAtual(k), calor: fora || !n ? 0 : Math.max(0.15, n / maior), g, itens: g ? g.itens.slice().sort(porSituacao).slice(0, 3) : [] };
    });
  });
  readonly resumo = computed(() => {
    const { y, m } = this.painel.mes(), a = primeiroDia(y, m), b = ultimoDia(y, m), l = this.lista(); let mes = 0, semData = 0;
    for (const r of l) { const k = diaDe(r); if (!k) semData++; else if (k >= a && k <= b) mes++; }
    return { total: l.length, mes, nome: MESES[m], fora: l.length - mes - semData, semData };
  });
  /** Redistribuir e resetar só valem quando o período alcança o mês atual. */
  readonly alcancaMesAtual = computed(() => { const { de, ate } = this.painel.periodo(); return (!de || de <= MES_ATE) && (!ate || ate >= MES_DE); });
  readonly motivoDesativado = `Só para OS com prazo em ${MES_ATUAL}. Selecione o mês atual no período.`;

  // ---------- painel lateral: OS para agendar ----------
  readonly aba = signal<AbaAgendar>('semprog');
  readonly busca = signal('');
  readonly recolhido = signal(false);
  readonly agendar = computed(() => paraAgendar(this.lista(), this.aba(), this.busca()));
  readonly servicosAgendar = computed(() => this.agendar().reduce((a, r) => a + num(r.qtd), 0));
  private readonly limite = linkedSignal({ source: () => [this.aba(), this.busca(), this.painel.periodo()], computation: () => PASSO });
  readonly agendarVisiveis = computed(() => this.agendar().slice(0, this.limite()));
  readonly agendarRestam = computed(() => Math.max(0, this.agendar().length - this.limite()));
  readonly agendarVazio = computed(() => (!this.lista().some(podeProgramar) ? `Só OS pendentes com prazo em ${MES_ATUAL} podem ser programadas, e não há nenhuma nesta seleção.`
    : this.aba() === 'semprog' ? 'Todas as pendentes desta seleção já têm programação.' : 'Nenhuma ordem com estes filtros.'));
  mostrarMais(): void { this.limite.update((n) => n + PASSO); }

  // ---------- gaveta do dia ----------
  readonly dia = signal<string | null>(null);
  private readonly limiteDia = linkedSignal({ source: this.dia, computation: () => PASSO });
  readonly gaveta = computed(() => {
    const k = this.dia();
    if (!k) return null;
    const itens = (this.dias().get(k)?.itens || []).slice().sort((a, b) => porSituacao(a, b) || a.os.localeCompare(b.os)), n = { exec: 0, pend: 0, late: 0 };
    for (const r of itens) n[situacao(r)]++;
    const d = lerIso(k), visiveis = itens.slice(0, this.limiteDia());
    return { k, titulo: `${d.getDate()} de ${MESES[d.getMonth()]}`, semana: cap(SEMANA[d.getDay()]) + (k === HOJE ? ' · hoje' : ''), total: itens.length, n, visiveis, restam: itens.length - visiveis.length, agenda: diaNoMesAtual(k) };
  });
  abrirDia(k: string): void { this.dia.set(k); }
  fecharDia(): void { this.dia.set(null); }
  maisDoDia(): void { this.limiteDia.update((n) => n + PASSO); }

  // ---------- ações ----------
  mover(n: number): void { this.painel.moverMes(n); }
  irParaHoje(): void { this.painel.mostrarMes(mesDe(HOJE)); }
  soltar(id: string, dia: string): void { if (id) this.acoes.reagendar(id, dia); }
  rotulo(c: Celula): string { return `${c.dia} de ${MESES[c.mes]}: ${c.g?.itens.length || 0} ordens`; }
  dicaAgendar(k: string): string { return `Agendar OS em ${fmtD(k)}`; }
  redistribuir(): void { if (!this.acoes.bloqueado()) this.janelas.abrir('redistribuir', null); }
  resetar(): void { if (!this.acoes.bloqueado()) this.janelas.abrir('resetar', null); }
  relatorio(): void { this.janelas.abrir('pdf', null); }
}
