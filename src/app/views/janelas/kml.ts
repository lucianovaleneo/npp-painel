import { Component, inject } from '@angular/core';
import { KmlController, QuaisKml } from '../../controllers/janelas/kml.controller';
import { fmtN } from '../../util/formato';
import { Escolha, OpcaoEscolha } from '../componentes/escolha';
import { Icone } from '../componentes/icone.directive';
import { MolduraJanela } from '../componentes/janela';
import { PIPES } from '../componentes/pipes';
import { JanelaBase } from './base';

@Component({
  selector: 'app-janela-kml',
  imports: [Escolha, Icone, MolduraJanela, PIPES],
  template: `
    <app-janela [j]="j()" icone="map" classe="modal__box--reset" titulo="Gerar KML" sub="Abre no Google Earth, no Google My Maps e em aplicativos de GPS.">
      <div class="field"><label>Quais OS</label><app-escolha [opcoes]="quais" [(valor)]="c.quais" rotulo="Quais OS" /></div>
      @if (c.quais() === 'dia') {<div class="field" style="margin-top: 14px"><label for="kmDia">Dia</label><input #dia type="date" id="kmDia" [value]="c.dia()" (change)="c.dia.set(dia.value)"></div>}
      <div class="field" style="margin-top: 14px"><label>Separar em pastas por</label><app-escolha [opcoes]="pastas" [(valor)]="c.pasta" rotulo="Separar em pastas por" /></div>
      <div class="field" style="margin-top: 14px"><label for="kmEq">Equipe (opcional, entra no nome do arquivo)</label><input #eq type="text" id="kmEq" maxlength="40" autocomplete="off" [value]="c.equipe()" (input)="c.equipe.set(eq.value)"></div>
      <p class="reset__info" aria-live="polite"><b>{{ c.linhas().length | n }} OS</b> no arquivo.@if (c.semLocal(); as n) {&ngsp;{{ n | n }} OS sem coordenada {{ n === 1 ? 'fica' : 'ficam' }} de fora.}</p>
      <ng-container ngProjectAs="[rodape]">
        <span class="spacer"></span>
        <button type="button" class="btn btn--ghost" (click)="fechar()">Cancelar</button>
        <button type="button" class="btn btn--primary" [disabled]="!c.linhas().length" (click)="c.baixar(); fechar()"><svg icone="download"></svg><span>Baixar KML</span></button>
      </ng-container>
    </app-janela>`,
  providers: [KmlController],
  host: { style: 'display: contents' },
})
export class JanelaKml extends JanelaBase {
  readonly c = inject(KmlController);
  readonly quais: OpcaoEscolha<QuaisKml>[] = [['sel', `Selecionadas (${fmtN(this.c.nSelecionadas)})`, '', !this.c.nSelecionadas], ['mapa', 'Todas no mapa'], ['dia', 'Programadas no dia']];
  readonly pastas = [['alim', 'Alimentador'], ['prog', 'Dia'], ['tipo', 'Defeito'], ['turma', 'Turma']] as const;
}
