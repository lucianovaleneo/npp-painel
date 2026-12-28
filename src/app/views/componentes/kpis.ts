import { Component, input, output } from '@angular/core';
import { Kpi } from '../../controllers/visao-geral.controller';
import { Contador } from './contador';
import { Icone } from './icone.directive';

/** Quadros de números no topo da tela. Com `clicavel`, cada um funciona como botão. */
@Component({
  selector: 'app-kpis',
  imports: [Contador, Icone],
  template: `@for (k of kpis(); track k.chave) {
    <div class="kpi {{ k.classe }}" [attr.tabindex]="clicavel() ? 0 : null" [attr.role]="clicavel() ? 'button' : null" (click)="abrir.emit(k)" (keydown.enter)="abrir.emit(k)">
      <div class="kpi__icon"><svg [icone]="k.icone"></svg></div>
      <div class="kpi__label">{{ k.rotulo }}</div>
      <div class="kpi__value"><app-contador [valor]="k.valor" [sufixo]="k.sufixo || ''" /></div>
      <div class="kpi__foot" [title]="k.nota">{{ k.nota }}</div>
    </div>
  }`,
  host: { class: 'kpis' },
})
export class Kpis {
  readonly kpis = input.required<Kpi[]>();
  readonly clicavel = input(false);
  readonly abrir = output<Kpi>();
}
