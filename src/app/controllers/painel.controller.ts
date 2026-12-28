import { Injectable, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router } from '@angular/router';
import { filter, map } from 'rxjs';
import { ChaveFiltro, EstadoFiltros, FILTROS, ehFiltro, filtrar, filtrosVazios, opcoesDosFiltros, temFiltro } from '../models/filtros.model';
import { Aba } from '../models/lista-ordens.model';
import { executada } from '../models/ordem.model';
import { Atalho, Mes, Periodo, ajustarMes, doPeriodo, mesCompleto, mesDe, periodoDo, temPeriodo } from '../models/periodo.model';
import { OrdensService } from '../services/ordens.service';
import { HOJE, primeiroDia, ultimoDia } from '../util/datas';

export type Tela = 'visao-geral' | 'ordens' | 'servicos' | 'equipes' | 'calendario' | 'mapa';
/** Telas que mostram o seletor de período e só consideram as OS com prazo nele. */
const COM_PERIODO: Tela[] = ['visao-geral', 'servicos', 'calendario', 'mapa'];
export const TITULOS: Record<Tela, [string, string]> = {
  'visao-geral': ['Visão geral', 'Acompanhamento das ordens de serviço de manutenção'],
  ordens: ['Ordens de serviço', 'Gerencie, edite e conclua as ordens'],
  calendario: ['Calendário', 'Crie, agende e reprograme as ordens'],
  mapa: ['Mapa', 'Localize as ordens, programe pelo mapa e gere o KML das equipes'],
  equipes: ['Equipes', 'Destaque das turmas pelo que executaram no período'],
  servicos: ['Serviços', 'Visão por serviço (DEFEITO): ordens, quantidades, HH e criticidade'],
};

/** Estado comum a todas as telas: filtros, período de prazo, mês exibido e navegação. */
@Injectable({ providedIn: 'root' })
export class PainelController {
  private readonly router = inject(Router);
  private readonly ordens = inject(OrdensService);

  // ---------- navegação ----------
  // criado depois do login, quando a primeira navegação já terminou: por isso começa em router.url
  private readonly url = toSignal(this.router.events.pipe(filter((e) => e instanceof NavigationEnd), map((e) => e.urlAfterRedirects)), { initialValue: this.router.url });
  private readonly partes = computed(() => this.url().split('?')[0].split('/').filter(Boolean));
  readonly tela = computed(() => (this.partes()[0] || 'visao-geral') as Tela);
  readonly aba = computed(() => (this.partes()[1] || 'pendentes') as Aba);
  readonly titulo = computed(() => TITULOS[this.tela()] || TITULOS['visao-geral']);
  ir(tela: Tela, aba?: Aba): void { this.router.navigate(aba ? ['/', tela, aba] : ['/', tela]); }

  // ---------- estado ----------
  readonly filtros = signal<EstadoFiltros>(filtrosVazios());
  /** Sempre abre no mês atual. */
  readonly periodo = signal<Periodo>(periodoDo('mes'));
  readonly mes = signal<Mes>(mesDe(HOJE));
  /** A lista de ordens herdou o período da tela anterior? */
  readonly listaComPeriodo = signal(false);

  readonly mostraPeriodo = computed(() => COM_PERIODO.includes(this.tela()));
  readonly usaPeriodo = computed(() => this.mostraPeriodo() || (this.tela() === 'ordens' && this.listaComPeriodo()));
  readonly temFiltro = computed(() => temFiltro(this.filtros()));

  readonly filtradas = computed(() => filtrar(this.ordens.lista(), this.filtros()));
  readonly doPeriodo = computed(() => doPeriodo(this.filtradas(), this.periodo()));
  readonly opcoes = computed(() => opcoesDosFiltros(this.ordens.lista(), this.filtros(), this.usaPeriodo() ? this.periodo() : null));
  readonly contagem = computed(() => { const l = this.filtradas(), e = l.reduce((a, r) => a + +executada(r), 0); return { exec: e, pend: l.length - e }; });

  // ---------- filtros ----------
  filtrarPor(chave: ChaveFiltro, valores: string[]): void { this.filtros.update((f) => ({ ...f, [chave]: valores })); }
  buscar(q: string): void { this.filtros.update((f) => ({ ...f, q })); }
  /** Clique em um gráfico: aplica o valor; repetir o clique limpa. Campo sem filtro próprio vira busca. */
  alternar(campo: string, valor: string): void {
    const f = this.filtros();
    if (ehFiltro(campo)) this.filtrarPor(campo, f[campo].length === 1 && f[campo][0] === valor ? [] : [valor]);
    else this.buscar(f.q === valor ? '' : valor);
  }
  filtrarServico(serv: string): void { this.filtros.update((f) => ({ ...f, serv })); }
  limparFiltros(): void { this.filtros.set(filtrosVazios()); }
  /** Depois de trocar a base: tira dos filtros o que não existe mais. */
  descartarFiltrosSemOrdens(): void {
    const l = this.ordens.lista();
    this.filtros.update((f) => {
      const n = { ...f };
      for (const { chave } of FILTROS) { const tem = new Set(l.map((r) => r[chave])); n[chave] = f[chave].filter((v) => tem.has(v)); }
      if (n.serv && !l.some((r) => r.serv === n.serv)) n.serv = '';
      return n;
    });
  }

  // ---------- período ----------
  usarPeriodo(atalho: Atalho, de?: string, ate?: string): void {
    this.periodo.set(periodoDo(atalho, de, ate));
    this.mes.update((m) => ajustarMes(m, this.periodo()));
  }
  moverMes(n: number): void { const { y, m } = this.mes(); this.mostrarMes(mesDe(primeiroDia(y, m + n))); }
  /**
   * Troca o mês do calendário. Se o período é um mês (ou não alcança o mês pedido), o período vai junto;
   * num intervalo maior, só muda o mês exibido.
   */
  mostrarMes(mes: Mes): void {
    const de = primeiroDia(mes.y, mes.m), ate = ultimoDia(mes.y, mes.m), p = this.periodo();
    const fora = (!!p.de && ate < p.de) || (!!p.ate && de > p.ate);
    if (mesCompleto(p) || fora) this.usarPeriodo((['mes', 'mesAnt', 'proxMes'] as Atalho[]).find((a) => periodoDo(a).de === de) || 'custom', de, ate);
    this.mes.set(mes);
  }

  // ---------- atalhos entre telas ----------
  abrirLista(aba: Aba, comPeriodo: boolean): void { this.listaComPeriodo.set(comPeriodo); this.ir('ordens', aba); }
  abrirServico(serv: string): void { this.filtrarServico(serv); this.abrirLista('pendentes', temPeriodo(this.periodo())); }
}
