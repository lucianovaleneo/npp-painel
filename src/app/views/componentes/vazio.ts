import { Component, input } from '@angular/core';
import { Icone } from './icone.directive';

@Component({
  selector: 'app-vazio',
  imports: [Icone],
  template: `<div class="empty"><svg icone="inbox"></svg><strong>{{ titulo() }}</strong>@if (texto()) {<span>{{ texto() }}</span>}</div>`,
  host: { style: 'display: contents' },
})
export class Vazio {
  readonly titulo = input.required<string>();
  readonly texto = input('');
}
