import { Component, inject } from '@angular/core';
import { SemDirecionamentoController } from '../../controllers/janelas/sem-direcionamento.controller';
import { Escolha } from '../componentes/escolha';
import { Icone } from '../componentes/icone.directive';
import { MolduraJanela } from '../componentes/janela';
import { PIPES } from '../componentes/pipes';
import { JanelaBase } from './base';

@Component({
  selector: 'app-janela-sem-direcionamento',
  imports: [Escolha, Icone, MolduraJanela, PIPES],
  template: `
    <app-janela [j]="j()" icone="file" classe="modal__box--reset" titulo="Sem direcionamento" sub="PRIORIDADE = SEM DIRECIONAMENTO e PLANO_QUALIDADE = SIM">
      @if (c.temPeriodo) {<div class="field"><label>Prazo</label><app-escolha [opcoes]="c.opcoes" [(valor)]="c.prazo" rotulo="Prazo" /></div>}
      <p class="reset__info" aria-live="polite">@if (c.linhas().length; as n) {<b>{{ n | n }} {{ n === 1 ? 'linha' : 'linhas' }}</b> no relatório: {{ c.regioes() }}.} @else {Nenhuma OS atende à regra com os filtros atuais.}</p>
      <p class="reset__info">Colunas: {{ c.colunas }}.</p>
      <p class="redist__note"><svg icone="info"></svg><span>Filtros aplicados: {{ c.filtros() }}</span></p>
      <ng-container ngProjectAs="[rodape]">
        <span class="spacer"></span>
        <button type="button" class="btn btn--ghost" (click)="fechar()">Cancelar</button>
        <button type="button" class="btn btn--soft" [disabled]="!c.linhas().length" (click)="c.baixar('csv'); fechar()"><svg icone="download"></svg>CSV</button>
        <button type="button" class="btn btn--primary" [disabled]="!c.linhas().length" (click)="c.baixar('xlsx'); fechar()"><svg icone="download"></svg>XLSX</button>
      </ng-container>
    </app-janela>`,
  providers: [SemDirecionamentoController],
  host: { style: 'display: contents' },
})
export class JanelaSemDirecionamento extends JanelaBase { readonly c = inject(SemDirecionamentoController); }
