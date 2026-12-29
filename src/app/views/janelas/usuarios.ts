import { Component, OnInit, inject } from '@angular/core';
import { UsuariosController } from '../../controllers/janelas/usuarios.controller';
import { CARGOS, PAPEIS, PERMISSOES } from '../../models/usuario.model';
import { Acesso } from '../componentes/acesso';
import { Icone } from '../componentes/icone.directive';
import { MolduraJanela } from '../componentes/janela';
import { JanelaBase } from './base';

@Component({ selector: 'app-janela-usuarios', imports: [Acesso, Icone, MolduraJanela], templateUrl: './usuarios.html', providers: [UsuariosController], host: { style: 'display: contents' } })
export class JanelaUsuarios extends JanelaBase implements OnInit {
  readonly c = inject(UsuariosController);
  readonly nomes = PAPEIS;
  readonly cargos = CARGOS;
  readonly permissoes = PERMISSOES;
  ngOnInit(): void { this.c.iniciar(); }
  async criar(f: HTMLFormElement, nome: string, email: string, senha: string, a: Acesso): Promise<void> { if (await this.c.criar(nome, email, senha, a.papel(), a.area())) f.reset(); }
}
