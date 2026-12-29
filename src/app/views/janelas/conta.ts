import { Component, inject } from '@angular/core';
import { ContaController } from '../../controllers/janelas/conta.controller';
import { PAPEIS } from '../../models/usuario.model';
import { MolduraJanela } from '../componentes/janela';
import { JanelaBase } from './base';

@Component({ selector: 'app-janela-conta', imports: [MolduraJanela], templateUrl: './conta.html', providers: [ContaController], host: { style: 'display: contents' } })
export class JanelaConta extends JanelaBase {
  readonly c = inject(ContaController);
  readonly papeis = PAPEIS;
  async trocar(f: HTMLFormElement, atual: string, nova: string): Promise<void> { if (await this.c.trocarSenha(atual, nova)) f.reset(); }
}
