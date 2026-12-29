import { Component, inject } from '@angular/core';
import { Janela, JanelaService, NomeJanela } from '../../services/janela.service';
import { JanelaConta } from './conta';
import { JanelaImportarBase } from './importar-base';
import { JanelaKml } from './kml';
import { JanelaOrdem } from './ordem';
import { JanelaPdf } from './pdf';
import { JanelaRedistribuir } from './redistribuir';
import { JanelaRegionais } from './regionais';
import { JanelaResetar } from './resetar';
import { JanelaSemDirecionamento } from './sem-direcionamento';
import { JanelaTurma } from './turma';
import { JanelaUsuarios } from './usuarios';
import { JanelaWhatsApp } from './whatsapp';

/** Escolhe o componente de cada janela aberta. Cada um é baixado só no primeiro uso. */
@Component({
  selector: 'app-janelas',
  imports: [JanelaConta, JanelaImportarBase, JanelaKml, JanelaOrdem, JanelaPdf, JanelaRedistribuir, JanelaRegionais, JanelaResetar, JanelaSemDirecionamento, JanelaTurma, JanelaUsuarios, JanelaWhatsApp],
  template: `@for (j of janelas.pilha(); track j.n) {
    @switch (j.nome) {
      @case ('ordem') { @defer (on immediate) {<app-janela-ordem [j]="de(j, 'ordem')" />} }
      @case ('redistribuir') { @defer (on immediate) {<app-janela-redistribuir [j]="j" />} }
      @case ('resetar') { @defer (on immediate) {<app-janela-resetar [j]="j" />} }
      @case ('pdf') { @defer (on immediate) {<app-janela-pdf [j]="j" />} }
      @case ('whatsapp') { @defer (on immediate) {<app-janela-whatsapp [j]="j" />} }
      @case ('semDirecionamento') { @defer (on immediate) {<app-janela-sem-direcionamento [j]="j" />} }
      @case ('kml') { @defer (on immediate) {<app-janela-kml [j]="j" />} }
      @case ('importarBase') { @defer (on immediate) {<app-janela-importar-base [j]="de(j, 'importarBase')" />} }
      @case ('conta') { @defer (on immediate) {<app-janela-conta [j]="j" />} }
      @case ('usuarios') { @defer (on immediate) {<app-janela-usuarios [j]="j" />} }
      @case ('regionais') { @defer (on immediate) {<app-janela-regionais [j]="j" />} }
      @case ('turma') { @defer (on immediate) {<app-janela-turma [j]="de(j, 'turma')" />} }
    }
  }`,
  host: { style: 'display: contents' },
})
export class JanelasAbertas {
  readonly janelas = inject(JanelaService);
  de<N extends NomeJanela>(j: Janela, _: N): Janela<N> { return j as Janela<N>; }
}
