import { Component, input } from '@angular/core';

/** "COLUNA: valores · COLUNA: valores" */
@Component({ selector: 'app-filtros-ativos', template: `@for (f of filtros(); track f.coluna; let u = $last) {<b>{{ f.coluna }}</b>: {{ f.valor }}{{ u ? '.' : ' · ' }}}` })
export class FiltrosAtivos { readonly filtros = input.required<{ coluna: string; valor: string }[]>(); }
