import { Component, inject } from '@angular/core';
import { WhatsAppController } from '../../controllers/janelas/whatsapp.controller';
import { Escolha } from '../componentes/escolha';
import { Icone } from '../componentes/icone.directive';
import { MolduraJanela } from '../componentes/janela';
import { PIPES } from '../componentes/pipes';
import { JanelaBase } from './base';

@Component({
  selector: 'app-janela-whatsapp',
  imports: [Escolha, Icone, MolduraJanela, PIPES],
  template: `
    <app-janela [j]="j()" icone="chat" classe="modal__box--zap" titulo="Relatório para WhatsApp" sub="Visão geral com o período e os filtros aplicados. Dá para editar o texto antes de enviar.">
      <div class="field"><label>Modelo</label><app-escolha [opcoes]="modelos" [valor]="c.modelo()" (valorChange)="c.usarModelo($event!)" rotulo="Modelo" /></div>
      <div class="field"><label>Seções</label><div class="zap-secs">@for (s of c.opcoes; track s[0]) {<label><input #ck type="checkbox" [checked]="c.secoes().has(s[0])" (change)="c.alternar(s[0], ck.checked)"><span>{{ s[1] }}</span></label>}</div></div>
      <div class="field"><label for="zpTexto">Texto</label><textarea #t id="zpTexto" rows="14" spellcheck="false" [value]="c.texto()" (input)="c.texto.set(t.value)"></textarea></div>
      <ng-container ngProjectAs="[rodape]">
        <small>{{ c.texto().length | n }} caracteres</small><span class="spacer"></span>
        <button type="button" class="btn btn--ghost" title="Copia o texto e abre o WhatsApp Web; depois é só colar na conversa" (click)="c.copiarEAbrir()"><svg icone="chat"></svg><span>Copiar e abrir WhatsApp Web</span></button>
        <button type="button" class="btn btn--primary" (click)="c.copiar()"><svg icone="copy"></svg><span>Copiar texto</span></button>
      </ng-container>
    </app-janela>`,
  providers: [WhatsAppController],
  host: { style: 'display: contents' },
})
export class JanelaWhatsApp extends JanelaBase {
  readonly c = inject(WhatsAppController);
  readonly modelos = [['completo', 'Completo'], ['curto', 'Resumido']] as const;
}
