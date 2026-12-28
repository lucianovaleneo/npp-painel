import { Component, OnInit, inject } from '@angular/core';
import { ContaController } from '../../controllers/janelas/conta.controller';
import { LISTA_PAPEIS, PAPEIS, Papel } from '../../models/usuario.model';
import { Icone } from '../componentes/icone.directive';
import { MolduraJanela } from '../componentes/janela';
import { JanelaBase } from './base';

@Component({ selector: 'app-janela-conta', imports: [Icone, MolduraJanela], templateUrl: './conta.html', providers: [ContaController], host: { style: 'display: contents' } })
export class JanelaConta extends JanelaBase implements OnInit {
  readonly c = inject(ContaController);
  readonly papeis = PAPEIS;
  readonly lista = LISTA_PAPEIS;
  ngOnInit(): void { this.c.iniciar(); }
  papel(v: string): Papel { return v as Papel; }
  async criar(f: HTMLFormElement, nome: string, email: string, senha: string, papel: string): Promise<void> { if (await this.c.criar(nome, email, senha, papel as Papel)) f.reset(); }
  async trocar(f: HTMLFormElement, atual: string, nova: string): Promise<void> { if (await this.c.trocarSenha(atual, nova)) f.reset(); }
}
