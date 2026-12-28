import { Component, inject } from '@angular/core';
import { DicaService } from '../../services/dica.service';
import { Toast, ToastService } from '../../services/toast.service';
import { Icone } from './icone.directive';

/** Avisos com "Desfazer" e balão dos gráficos. */
@Component({
  selector: 'app-avisos',
  imports: [Icone],
  template: `
    <div class="toasts" aria-live="polite">
      @for (t of toasts.lista(); track t.n) {
        <div class="toast" [class.toast--warn]="t.tipo === 'warn'" [class.toast--danger]="t.tipo === 'danger'" [class.is-leaving]="t.saindo">
          <span class="toast__icon"><svg [icone]="icone(t)"></svg></span>
          <div style="flex: 1; min-width: 0"><strong>{{ t.titulo }}</strong><small>{{ t.sub }}</small></div>
          @if (t.desfazer) {<button class="btn btn--sm" style="color: #C3E08E" (click)="desfazer(t)"><svg icone="undo"></svg>Desfazer</button>}
        </div>
      }
    </div>
    <div class="chart-tip" [class.is-on]="dica.visivel()" role="tooltip" [style.left.px]="dica.atual()?.x" [style.top.px]="dica.atual()?.y">
      @if (dica.atual(); as d) {<strong>{{ d.titulo }}</strong>@for (l of d.linhas; track l.rotulo) {<div class="row"><i [style.background]="l.cor"></i>{{ l.rotulo }}<b>{{ l.valor }}</b></div>}}
    </div>`,
  host: { style: 'display: contents' },
})
export class Avisos {
  readonly toasts = inject(ToastService);
  readonly dica = inject(DicaService);
  icone(t: Toast): string { return { ok: 'check', warn: 'alert', danger: 'trash' }[t.tipo]; }
  desfazer(t: Toast): void { if (!t.saindo) { t.desfazer!(); this.toasts.fechar(t.n); } }
}
