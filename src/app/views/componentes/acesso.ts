import { Component, computed, input, linkedSignal } from '@angular/core';
import { Area, CAMPOS_AREA, CampoArea, PAPEIS, PAPEIS_NOVOS, Papel, SEM_AREA, TUDO } from '../../models/usuario.model';

/** Escolha do cargo e da área de uma pessoa. Quem usa lê papel() e area(). */
@Component({
  selector: 'app-acesso',
  template: `
    <select aria-label="Cargo" [disabled]="travado()" (change)="trocarPapel($any($event.target).value)">
      @if (!novos.includes(papel())) {<option [value]="papel()" selected>{{ nomes[papel()] }}</option>}
      @for (p of novos; track p) {<option [value]="p" [selected]="p === papel()">{{ nomes[p] }}</option>}
    </select>
    @if (papel() !== 'admin') {
      <select aria-label="Tipo de área" [disabled]="travado()" (change)="trocarCampo($any($event.target).value)">
        @for (c of campos; track c[0]) {<option [value]="c[0]" [selected]="c[0] === area().campo">{{ c[1] }}</option>}
      </select>
      @if (area().campo !== 'tudo') {
        <details class="acesso__area">
          <summary>{{ resumo() }}</summary>
          <div>@for (v of opcoes()[area().campo]; track v) {<label><input type="checkbox" [checked]="area().valores.includes(v)" [disabled]="travado()" (change)="marcar(v, $any($event.target).checked)"> {{ v }}</label>}</div>
        </details>
      }
    }`,
  host: { class: 'acesso' },
})
export class Acesso {
  readonly papelInicial = input<Papel>('tecnico');
  readonly areaInicial = input<Area | undefined>(undefined);
  readonly opcoes = input.required<Record<CampoArea, string[]>>();
  readonly travado = input(false);
  readonly papel = linkedSignal(() => this.papelInicial());
  readonly area = linkedSignal<Area>(() => this.areaInicial() || SEM_AREA);
  readonly resumo = computed(() => { const v = this.area().valores; return !v.length ? 'Escolher…' : v.length <= 2 ? v.join(', ') : `${v.length} escolhidas`; });
  readonly nomes = PAPEIS;
  readonly novos = PAPEIS_NOVOS;
  readonly campos = CAMPOS_AREA;

  trocarPapel(p: Papel): void { this.papel.set(p); }
  trocarCampo(campo: CampoArea): void { this.area.set(campo === 'tudo' ? TUDO : { campo, valores: [] }); }
  marcar(v: string, sim: boolean): void { this.area.update((a) => ({ campo: a.campo, valores: sim ? [...a.valores, v] : a.valores.filter((x) => x !== v) })); }
}
