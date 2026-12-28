import { Component, input, model } from '@angular/core';

export type OpcaoEscolha<T extends string = string> = readonly [valor: T, texto: string, dica?: string, desativada?: boolean];

/** Grupo de botões em que só um fica ativo. */
@Component({
  selector: 'app-escolha',
  template: `@for (o of opcoes(); track o[0]) {
    <button type="button" class="period__chip" [class.is-active]="o[0] === valor()" [attr.aria-pressed]="o[0] === valor()" [title]="o[2] || ''" [disabled]="!!o[3]" (click)="valor.set(o[0])">{{ o[1] }}</button>
  }`,
  host: { class: 'group-by', role: 'group', '[attr.aria-label]': 'rotulo()' },
})
export class Escolha<T extends string> {
  readonly opcoes = input.required<readonly OpcaoEscolha<T>[]>();
  readonly valor = model<T>();
  readonly rotulo = input<string>();
}
