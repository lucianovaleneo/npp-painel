import { Component, inject } from '@angular/core';
import { PdfController } from '../../controllers/janelas/pdf.controller';
import { Escolha } from '../componentes/escolha';
import { Icone } from '../componentes/icone.directive';
import { MolduraJanela } from '../componentes/janela';
import { PIPES } from '../componentes/pipes';
import { JanelaBase } from './base';

@Component({
  selector: 'app-janela-pdf',
  imports: [Escolha, Icone, MolduraJanela, PIPES],
  template: `
    <app-janela [j]="j()" icone="file" classe="modal__box--reset" titulo="Relatório em PDF" [sub]="c.sub()">
      <div class="field"><label>Conteúdo</label><app-escolha [opcoes]="conteudos" [(valor)]="c.conteudo" rotulo="Conteúdo" /></div>
      <div class="field" style="margin-top: 14px"><label>Situação das OS</label><app-escolha [opcoes]="situacoes" [(valor)]="c.sit" rotulo="Situação das OS" /></div>
      <p class="reset__info" aria-live="polite">@if (c.dados().n) {<b>{{ c.dados().n | n }} OS</b> em <b>{{ c.pdf().pages | n }} {{ c.pdf().pages === 1 ? 'página' : 'páginas' }}</b>.} @else {Nenhuma OS no calendário deste mês com esta seleção.}</p>
      <p class="redist__note"><svg icone="info"></svg><span>Filtros: {{ c.dados().filtros.join(' · ') }}</span></p>
      <ng-container ngProjectAs="[rodape]">
        <span class="spacer"></span>
        <button type="button" class="btn btn--ghost" (click)="fechar()">Cancelar</button>
        <button type="button" class="btn btn--primary" [disabled]="!c.dados().n" (click)="baixar()"><svg icone="download"></svg><span>Baixar PDF</span></button>
      </ng-container>
    </app-janela>`,
  providers: [PdfController],
  host: { style: 'display: contents' },
})
export class JanelaPdf extends JanelaBase {
  readonly c = inject(PdfController);
  readonly conteudos = [['lista', 'Calendário + lista de OS'], ['cal', 'Só o calendário']] as const;
  readonly situacoes = [['todas', 'Todas'], ['pend', 'Pendentes'], ['exec', 'Executadas']] as const;
  async baixar(): Promise<void> { await this.c.baixar(); this.fechar(); }
}
