import { UsuariosService } from '../../services/usuarios.service';
import { Component, inject } from '@angular/core';
import { ExportacaoController } from '../../controllers/exportacao.controller';
import { ServicosController } from '../../controllers/servicos.controller';
import { ORDENS_SERVICO } from '../../models/servicos.model';
import { Escolha } from '../componentes/escolha';
import { Icone } from '../componentes/icone.directive';
import { Kpis } from '../componentes/kpis';
import { PIPES } from '../componentes/pipes';
import { Vazio } from '../componentes/vazio';

@Component({ selector: 'app-servicos', imports: [Escolha, Icone, Kpis, PIPES, Vazio], templateUrl: './servicos.html', host: { style: 'display: contents' } })
export class Servicos {
  readonly podeExportar = inject(UsuariosService).podeExportar;
  readonly c = inject(ServicosController);
  readonly exportacao = inject(ExportacaoController);
  readonly ordens = ORDENS_SERVICO;
  readonly menor = Math.min;
  readonly maior = Math.max;
  // "ÁRVORE > PODA MT" -> caminho "ÁRVORE", folha "PODA MT"
  caminho(s: string): string { return s.split(' > ').slice(0, -1).join(' › '); }
  folha(s: string): string { return s.split(' > ').pop()!; }
  pct(v: number): number { return Math.round(v * 100); }
}
