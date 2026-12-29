import { UsuariosService } from '../../services/usuarios.service';
import { Component, inject } from '@angular/core';
import { EquipesController } from '../../controllers/equipes.controller';
import { ExportacaoController } from '../../controllers/exportacao.controller';
import { ATALHOS_EQUIPE, METRICAS, Metrica, fmtHE, fmtMetrica } from '../../models/equipes.model';
import { Escolha } from '../componentes/escolha';
import { Icone } from '../componentes/icone.directive';
import { PIPES } from '../componentes/pipes';
import { Vazio } from '../componentes/vazio';

@Component({ selector: 'app-equipes', imports: [Escolha, Icone, PIPES, Vazio], templateUrl: './equipes.html', host: { style: 'display: contents' } })
export class Equipes {
  readonly podeExportar = inject(UsuariosService).podeExportar;
  readonly c = inject(EquipesController);
  readonly exportacao = inject(ExportacaoController);
  readonly atalhos = ATALHOS_EQUIPE;
  readonly metricas = [['n', 'Nº de OS'], ['q', 'Serviços (QTD)'], ['h', 'HH']] as const;
  readonly nome = METRICAS;
  readonly valor = fmtMetrica;
  readonly he = fmtHE;
  readonly menor = Math.min;
  readonly maior = Math.max;
  outras(m: Metrica): Metrica[] { return (['n', 'q', 'h'] as Metrica[]).filter((k) => k !== m); }
}
