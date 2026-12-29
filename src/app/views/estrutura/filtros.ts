import { Component, ElementRef, computed, inject, input, signal, viewChild } from '@angular/core';
import { PainelController } from '../../controllers/painel.controller';
import { DefFiltro, FILTROS } from '../../models/filtros.model';
import { JanelaService } from '../../services/janela.service';
import { UsuariosService } from '../../services/usuarios.service';
import { fmtN } from '../../util/formato';
import { Icone } from '../componentes/icone.directive';
import { PIPES } from '../componentes/pipes';

/** Um campo de filtro com seleção múltipla. */
@Component({
  selector: 'app-filtro',
  imports: [Icone, PIPES],
  template: `
    <button #botao type="button" class="ms__btn" aria-haspopup="listbox" [attr.aria-expanded]="aberto()" [attr.aria-label]="'Filtrar: ' + def().todos" (click)="alternar()"><span class="ms__label">{{ rotulo() }}</span></button>
    <div class="ms__panel" role="listbox" aria-multiselectable="true">
      <div class="ms__col">@if (def().calculado) {Regionais agrupadas por <b>{{ def().nome.toLowerCase() }}</b>} @else {Coluna <b>{{ def().coluna }}</b>}</div>
      <input #campo type="search" class="ms__search" [placeholder]="def().buscar" autocomplete="off" [value]="busca()" (input)="busca.set(campo.value)">
      <div class="ms__actions"><button type="button" (click)="marcarTodas()">Selecionar todas</button><button type="button" (click)="definir([])">Limpar</button></div>
      <div class="ms__list">
        @for (o of visiveis(); track o[0]) {
          <label class="ms__opt" [class.is-zero]="!o[1]"><input type="checkbox" [checked]="marcados().has(o[0])" (change)="marcar(o[0], $event)"><i class="ms__box"><svg icone="check"></svg></i><span class="ms__name" [title]="o[0]">{{ o[0] }}</span><span class="ms__count">{{ o[1] | n }}</span></label>
        } @empty {
          <div class="ms__empty">{{ opcoes().length ? 'Nada encontrado nesta busca' : 'Nenhuma opção disponível com os filtros atuais' }}</div>
        }
      </div>
      @if (def().chave === 'superint' && podeRegionais()) {<button type="button" class="ms__extra" (click)="aberto.set(false); abrirRegionais()"><svg icone="edit"></svg>Atribuir regionais</button>}
    </div>`,
  host: { class: 'ms', '[class.is-open]': 'aberto()', '[class.is-set]': 'valores().length > 0', '[title]': "valores().join(', ') || def().todos", '(document:mousedown)': 'fora($event)', '(keydown.escape)': 'escapar($event)' },
})
export class Filtro {
  readonly def = input.required<DefFiltro>();
  private readonly painel = inject(PainelController);
  private readonly janelas = inject(JanelaService);
  private readonly el = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly campo = viewChild.required<ElementRef<HTMLInputElement>>('campo');
  private readonly botao = viewChild.required<ElementRef<HTMLButtonElement>>('botao');
  readonly podeRegionais = inject(UsuariosService).podeRegionais;
  readonly aberto = signal(false);
  readonly busca = signal('');

  readonly valores = computed(() => this.painel.filtros()[this.def().chave]);
  readonly marcados = computed(() => new Set(this.valores()));
  readonly opcoes = computed(() => this.painel.opcoes()[this.def().chave]);
  readonly visiveis = computed(() => { const q = this.busca().trim().toLowerCase(); return q ? this.opcoes().filter(([v]) => v.toLowerCase().includes(q)) : this.opcoes(); });
  readonly rotulo = computed(() => { const v = this.valores(), n = this.opcoes().length, d = this.def(); return !v.length ? `${d.todos}${n ? ` · ${fmtN(n)}` : ''}` : v.length === 1 ? v[0] : `${v.length} ${d.varios}`; });

  alternar(): void {
    this.aberto.update((v) => !v);
    if (this.aberto()) { this.busca.set(''); setTimeout(() => this.campo().nativeElement.focus(), 30); }
  }
  definir(l: string[]): void { this.painel.filtrarPor(this.def().chave, l); }
  marcar(v: string, e: Event): void { const s = new Set(this.valores()); if ((e.target as HTMLInputElement).checked) s.add(v); else s.delete(v); this.definir([...s]); }
  marcarTodas(): void { this.definir([...new Set([...this.valores(), ...this.visiveis().map(([v]) => v)])]); }
  fora(e: Event): void { if (this.aberto() && !this.el.contains(e.target as Node)) this.aberto.set(false); }
  escapar(e: Event): void { if (this.aberto()) { e.stopPropagation(); this.aberto.set(false); this.botao().nativeElement.focus(); } }
  abrirRegionais(): void { this.janelas.abrir('regionais', null); }
}

/** Barra de filtros, comum a todas as telas. */
@Component({
  selector: 'app-filtros',
  imports: [Filtro, Icone],
  template: `
    <span class="filters__label">Filtros</span>
    @for (f of campos; track f.chave) {<app-filtro [def]="f" />}
    @if (painel.filtros().serv; as s) {<span class="range-chip" [title]="s"><svg icone="tool"></svg><span>Serviço: {{ s }}</span><button aria-label="Remover filtro de serviço" (click)="painel.filtrarServico('')">✕</button></span>}
    @if (painel.temFiltro()) {<button class="btn btn--ghost btn--sm" (click)="painel.limparFiltros()"><svg icone="x"></svg>Limpar</button>}`,
  host: { class: 'filters' },
})
export class Filtros {
  readonly painel = inject(PainelController);
  readonly campos = FILTROS;
}
