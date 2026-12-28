import { Component, inject } from '@angular/core';
import { VisaoGeralController } from '../../controllers/visao-geral.controller';
import { GRUPOS } from '../../models/indicadores.model';
import { DicaService } from '../../services/dica.service';
import { HOJE, MESES_CURTOS, SEMANA, lerIso } from '../../util/datas';
import { cap } from '../../util/formato';
import { Escolha } from '../componentes/escolha';
import { Icone } from '../componentes/icone.directive';
import { Kpis } from '../componentes/kpis';
import { PIPES } from '../componentes/pipes';
import { Tendencia } from '../componentes/tendencia';
import { Vazio } from '../componentes/vazio';

@Component({ selector: 'app-visao-geral', imports: [Escolha, Icone, Kpis, PIPES, Tendencia, Vazio], templateUrl: './visao-geral.html', host: { style: 'display: contents' } })
export class VisaoGeral {
  readonly c = inject(VisaoGeralController);
  readonly dica = inject(DicaService);
  readonly grupos = GRUPOS.map(([k, t]) => [k, t] as const);
  arco(pct: number): number { return 414.69 * (1 - pct / 100); }
  mes(d: string): string { return MESES_CURTOS[lerIso(d).getMonth()]; }
  semana(d: string): string { return (d === HOJE ? 'Hoje · ' : '') + cap(SEMANA[lerIso(d).getDay()]); }
}
