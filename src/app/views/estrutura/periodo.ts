import { Component, computed, inject } from '@angular/core';
import { CalendarioController } from '../../controllers/calendario.controller';
import { PainelController } from '../../controllers/painel.controller';
import { ATALHOS, nomePeriodo } from '../../models/periodo.model';
import { num } from '../../util/formato';
import { Icone } from '../componentes/icone.directive';
import { PIPES } from '../componentes/pipes';

/** Período pela coluna PRAZO (Visão geral, Serviços, Calendário e Mapa). */
@Component({
  selector: 'app-periodo',
  imports: [Icone, PIPES],
  template: `
    <div class="period__label"><svg icone="calendar"></svg><span>Período por <b>prazo</b></span></div>
    <div class="period__chips" role="group" aria-label="Períodos rápidos">
      @for (a of atalhos; track a[0]) {<button class="period__chip" [class.is-active]="painel.periodo().atalho === a[0]" [attr.aria-pressed]="painel.periodo().atalho === a[0]" (click)="painel.usarPeriodo(a[0])">{{ a[1] }}</button>}
    </div>
    <div class="period__range">
      <label><span>De</span><input #de type="date" aria-label="Prazo a partir de" [value]="painel.periodo().de" (change)="painel.usarPeriodo('custom', de.value, ate.value)"></label>
      <svg icone="chevR"></svg>
      <label><span>Até</span><input #ate type="date" aria-label="Prazo até" [value]="painel.periodo().ate" (change)="painel.usarPeriodo('custom', de.value, ate.value)"></label>
    </div>
    <span class="period__info">
      @if (painel.tela() === 'calendario') {
        @let r = calendario.resumo();
        <b>{{ r.total | n }}</b> OS com prazo no período · <b>{{ r.mes | n }}</b> em {{ r.nome }}@if (r.fora) {&ngsp;· <b>{{ r.fora | n }}</b> em outros meses}@if (r.semData) {&ngsp;· <b>{{ r.semData | n }}</b> sem data}
      } @else {
        <b>{{ painel.doPeriodo().length | n }}</b> {{ painel.doPeriodo().length === 1 ? 'ordem' : 'ordens' }} · <b>{{ servicos() | q }}</b> serviços · {{ nome() }}
      }
    </span>`,
  host: { class: 'period' },
})
export class PeriodoPrazo {
  readonly painel = inject(PainelController);
  readonly calendario = inject(CalendarioController);
  readonly atalhos = ATALHOS;
  readonly servicos = computed(() => this.painel.doPeriodo().reduce((a, r) => a + num(r.qtd), 0));
  readonly nome = computed(() => nomePeriodo(this.painel.periodo(), true));
}
