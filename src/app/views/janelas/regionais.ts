import { Component, inject } from '@angular/core';
import { RegionaisController } from '../../controllers/janelas/regionais.controller';
import { Icone } from '../componentes/icone.directive';
import { MolduraJanela } from '../componentes/janela';
import { JanelaBase } from './base';

@Component({ selector: 'app-janela-regionais', imports: [Icone, MolduraJanela], templateUrl: './regionais.html', providers: [RegionaisController], host: { style: 'display: contents' } })
export class JanelaRegionais extends JanelaBase { readonly c = inject(RegionaisController); }
