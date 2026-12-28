import { Component, DestroyRef, OnInit, effect, inject } from '@angular/core';
import { ImportarBaseController } from '../../controllers/janelas/importar-base.controller';
import { Icone } from '../componentes/icone.directive';
import { MolduraJanela } from '../componentes/janela';
import { PIPES } from '../componentes/pipes';
import { JanelaBase } from './base';

@Component({ selector: 'app-janela-importar-base', imports: [Icone, MolduraJanela, PIPES], templateUrl: './importar-base.html', providers: [ImportarBaseController], host: { style: 'display: contents' } })
export class JanelaImportarBase extends JanelaBase<'importarBase'> implements OnInit {
  readonly c = inject(ImportarBaseController);
  constructor() {
    super();
    // não fecha no meio da leitura nem da gravação
    effect(() => this.janelas.travada.set(this.c.ocupado() ? this.j().n : null));
    inject(DestroyRef).onDestroy(() => this.janelas.travada.set(null));
  }
  ngOnInit(): void { this.c.iniciar(this.j().dados); }
}
