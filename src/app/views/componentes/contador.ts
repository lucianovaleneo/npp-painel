import { Component, DestroyRef, effect, inject, input, signal } from '@angular/core';
import { fmtN } from '../../util/formato';

const DURACAO = 1100;

/** Número que conta do valor anterior até o novo. */
@Component({ selector: 'app-contador', template: '{{ texto() }}{{ sufixo() }}' })
export class Contador {
  readonly valor = input.required<number>();
  readonly sufixo = input('');
  readonly texto = signal('0');
  private atual = 0;
  private quadro = 0;

  constructor() {
    const parado = matchMedia('(prefers-reduced-motion: reduce)').matches;
    effect(() => {
      const de = this.atual, ate = this.valor(), t0 = performance.now();
      cancelAnimationFrame(this.quadro);
      if (parado || document.hidden || de === ate) { this.atual = ate; this.texto.set(fmtN(ate)); return; }
      const passo = (t: number) => {
        const p = Math.min(1, Math.max(0, (t - t0) / DURACAO));
        this.atual = Math.round(de + (ate - de) * (1 - Math.pow(1 - p, 4)));
        this.texto.set(fmtN(this.atual));
        if (p < 1) this.quadro = requestAnimationFrame(passo);
      };
      this.quadro = requestAnimationFrame(passo);
    });
    inject(DestroyRef).onDestroy(() => cancelAnimationFrame(this.quadro));
  }
}
