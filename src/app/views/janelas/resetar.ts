import { Component, inject } from '@angular/core';
import { ResetarController } from '../../controllers/janelas/resetar.controller';
import { Escolha } from '../componentes/escolha';
import { Icone } from '../componentes/icone.directive';
import { MolduraJanela } from '../componentes/janela';
import { PIPES } from '../componentes/pipes';
import { JanelaBase } from './base';
import { FiltrosAtivos } from './filtros-ativos';

@Component({
  selector: 'app-janela-resetar',
  imports: [Escolha, FiltrosAtivos, Icone, MolduraJanela, PIPES],
  template: `
    <app-janela [j]="j()" icone="undo" classe="modal__box--reset" titulo="Resetar redistribuição" [sub]="c.sub">
      <div class="field"><label>O que resetar</label><app-escolha [opcoes]="escopos" [(valor)]="c.escopo" rotulo="O que resetar" /></div>
      <p class="reset__info" aria-live="polite">@if (c.n()) {<b>{{ c.n() | n }} OS</b>&ngsp;}{{ c.texto() }}</p>
      <p class="redist__note"><svg icone="info"></svg><span>@if (c.filtros().length) {Somente as OS filtradas serão resetadas — <app-filtros-ativos [filtros]="c.filtros()" />} @else {Nenhum filtro ativo: vale para todas as regiões e alimentadores.}</span></p>
      <ng-container ngProjectAs="[rodape]">
        <span class="spacer"></span>
        <button type="button" class="btn btn--ghost" (click)="fechar()">Cancelar</button>
        <button type="button" class="btn btn--danger" [disabled]="!c.n()" (click)="fecharSe(c.aplicar())"><svg icone="undo"></svg><span>@if (c.n()) {Resetar {{ c.n() | n }} OS} @else {Nada para resetar}</span></button>
      </ng-container>
    </app-janela>`,
  providers: [ResetarController],
  host: { style: 'display: contents' },
})
export class JanelaResetar extends JanelaBase {
  readonly c = inject(ResetarController);
  readonly escopos = [['redist', 'Só a redistribuição'], ['todas', 'Todos os agendamentos do mês']] as const;
}
