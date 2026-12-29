import { UsuariosService } from '../../services/usuarios.service';
import { Component, OnInit, inject } from '@angular/core';
import { TurmaController } from '../../controllers/janelas/turma.controller';
import { fmtHE } from '../../models/equipes.model';
import { Icone } from '../componentes/icone.directive';
import { MolduraJanela } from '../componentes/janela';
import { PIPES } from '../componentes/pipes';
import { JanelaBase } from './base';

@Component({ selector: 'app-janela-turma', imports: [Icone, MolduraJanela, PIPES], templateUrl: './turma.html', providers: [TurmaController], host: { style: 'display: contents' } })
export class JanelaTurma extends JanelaBase<'turma'> implements OnInit {
  readonly podeExportar = inject(UsuariosService).podeExportar;
  readonly c = inject(TurmaController);
  readonly he = fmtHE;
  readonly menor = Math.min;
  ngOnInit(): void { this.c.turma.set(this.j().dados); }
}
