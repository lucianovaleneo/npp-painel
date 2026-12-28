import { Directive, inject, input } from '@angular/core';
import { Janela, JanelaService, NomeJanela } from '../../services/janela.service';

/** O que todas as janelas têm em comum: os dados de abertura e como fechar. */
@Directive()
export abstract class JanelaBase<N extends NomeJanela = NomeJanela> {
  readonly j = input.required<Janela<N>>();
  protected readonly janelas = inject(JanelaService);
  fechar(): void { this.janelas.fechar(this.j().n); }
  async fecharSe(ok: boolean | Promise<boolean>): Promise<void> { if (await ok) this.fechar(); }
}
