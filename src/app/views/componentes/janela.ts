import { Component, inject, input } from '@angular/core';
import { Janela, JanelaService } from '../../services/janela.service';
import { Icone } from './icone.directive';

let seq = 0;

/** Moldura das janelas: título, corpo e rodapé (elementos com o atributo `rodape`). */
@Component({
  selector: 'app-janela',
  imports: [Icone],
  template: `
    <div class="modal" [class.is-closing]="j().saindo" (mousedown)="fundo($event)">
      <div class="modal__box {{ classe() }}" role="dialog" aria-modal="true" [attr.aria-labelledby]="id">
        <div class="modal__head">
          <span class="modal__icon"><svg [icone]="icone()"></svg></span>
          <div style="min-width: 0"><h3 [id]="id">{{ titulo() }}</h3><p>{{ sub() }}</p></div>
          @if (!semFechar()) {<button type="button" class="modal__close" aria-label="Fechar" (click)="fechar()"><svg icone="x"></svg></button>}
        </div>
        <div class="modal__body"><ng-content /></div>
        @if (!semRodape()) {<div class="modal__foot"><ng-content select="[rodape]" /></div>}
      </div>
    </div>`,
  host: { style: 'display: contents' },
})
export class MolduraJanela {
  readonly j = input.required<Janela>();
  readonly titulo = input.required<string>();
  readonly sub = input('');
  readonly icone = input.required<string>();
  readonly classe = input('');
  readonly semRodape = input(false);
  readonly semFechar = input(false);
  readonly id = `janela${++seq}`;
  private readonly janelas = inject(JanelaService);
  fechar(): void { this.janelas.fechar(this.j().n); }
  // Método, e não expressão no template: um evento que devolve `false` é cancelado pelo Angular,
  // e cancelar o mousedown impede o foco em qualquer campo da janela.
  fundo(e: Event): void { if (e.target === e.currentTarget) this.fechar(); }
}
