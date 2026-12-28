import { Component, inject } from '@angular/core';
import { RedistribuirController } from '../../controllers/janelas/redistribuir.controller';
import { Escolha } from '../componentes/escolha';
import { Icone } from '../componentes/icone.directive';
import { MolduraJanela } from '../componentes/janela';
import { PIPES } from '../componentes/pipes';
import { JanelaBase } from './base';
import { FiltrosAtivos } from './filtros-ativos';

@Component({ selector: 'app-janela-redistribuir', imports: [Escolha, FiltrosAtivos, Icone, MolduraJanela, PIPES], templateUrl: './redistribuir.html', providers: [RedistribuirController], host: { style: 'display: contents' } })
export class JanelaRedistribuir extends JanelaBase {
  readonly c = inject(RedistribuirController);
  readonly dias = [['uteis', 'Seg–Sex'], ['segsab', 'Seg–Sáb'], ['todos', 'Todos']] as const;
  readonly pesos = [['os', 'Nº de OS'], ['hh', 'HH'], ['qtd', 'Serviços (QTD)']] as const;
  readonly escopos = [['semprog', 'Sem programação válida', 'Sem data, com data já passada ou depois do prazo'], ['todas', 'Todas', 'Reprograma todas as pendentes do mês']] as const;
  readonly agrupar = [['sim', 'Sim', 'OS do mesmo alimentador ficam preferencialmente no mesmo dia'], ['nao', 'Não']] as const;
  readonly feriados = [['sim', 'Não programar'], ['nao', 'Programar']] as const;
}
