import { Component, ElementRef, OnInit, afterNextRender, inject } from '@angular/core';
import { OrdemController } from '../../controllers/janelas/ordem.controller';
import { Campo } from '../../models/ordem.model';
import { UsuariosService } from '../../services/usuarios.service';
import { Icone } from '../componentes/icone.directive';
import { MolduraJanela } from '../componentes/janela';
import { JanelaBase } from './base';

@Component({ selector: 'app-janela-ordem', imports: [Icone, MolduraJanela], templateUrl: './ordem.html', providers: [OrdemController], host: { style: 'display: contents' } })
export class JanelaOrdem extends JanelaBase<'ordem'> implements OnInit {
  readonly c = inject(OrdemController);
  readonly podeEditar = inject(UsuariosService).podeEditar;
  constructor() {
    super();
    const el = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    afterNextRender(() => el.querySelector<HTMLElement>(`[name="${this.c.ordem && !this.c.travada() ? 'prog' : 'os'}"]`)?.focus());
  }
  ngOnInit(): void { const { id, dia } = this.j().dados; this.c.iniciar(id, dia); }
  mudar(campo: Campo, e: Event): void { this.c.mudar(campo, (e.target as HTMLInputElement).value); }
}
