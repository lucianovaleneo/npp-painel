import { Component, computed, input } from '@angular/core';
import { NOME_SITUACAO, Ordem, atrasada, situacao } from '../../models/ordem.model';
import { PIPES } from './pipes';

/** Selo Executada / Pendente / Atrasada. */
@Component({ selector: 'app-situacao', template: `<span class="badge badge--{{ s() }}">{{ nome() }}</span>`, host: { style: 'display: contents' } })
export class SeloSituacao {
  readonly ordem = input.required<Ordem>();
  readonly s = computed(() => situacao(this.ordem()));
  readonly nome = computed(() => NOME_SITUACAO[this.s()]);
}

const EXECUTOR: Record<string, [string, string]> = { EPS: ['eps', 'EPS'], PROPRIO: ['proprio', 'PRÓPRIO'], PRONTIDAO: ['prontidao', 'PRONTIDÃO'] };
@Component({ selector: 'app-executor', template: `<span class="tag tag--{{ e()[0] }}">{{ e()[1] }}</span>`, host: { style: 'display: contents' } })
export class SeloExecutor {
  readonly valor = input.required<string>();
  readonly e = computed(() => EXECUTOR[this.valor()] || ['', this.valor() || '—']);
}

/** Cartão compacto usado no painel "OS para agendar" e na seleção do mapa. */
@Component({
  selector: 'app-cartao-os',
  imports: [PIPES],
  template: `
    <span class="side-card__grip" aria-hidden="true">⋮⋮</span>
    <div class="side-card__main">
      <div class="side-card__top"><span class="mono">{{ r().os }}</span><span class="side-card__prazo" [class.is-late]="atrasada()">prazo {{ r().prazo | data }}</span></div>
      <div class="side-card__desc">{{ r().tipo }}{{ r().desc ? ' · ' + r().desc : '' }}</div>
      <div class="side-card__meta"><span>{{ r().regiao }}</span><span class="mono">{{ r().alim }}</span>@if (r().qtd) {<span>{{ r().qtd | q }} serv.</span>}@if (r().hh) {<span>{{ r().hh | q }} h</span>}@if (r().prog) {<span>prog. {{ r().prog | data: 'curta' }}</span>}</div>
    </div>`,
  host: { class: 'side-card', '[class]': "'side-card--' + sit()", title: 'Arraste para um dia para agendar · clique para editar', tabindex: '0', role: 'button' },
})
export class CartaoOS {
  readonly r = input.required<Ordem>({ alias: 'ordem' });
  readonly sit = computed(() => situacao(this.r()));
  readonly atrasada = computed(() => atrasada(this.r()));
}
