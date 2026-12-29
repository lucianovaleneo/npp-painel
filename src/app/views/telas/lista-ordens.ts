import { UsuariosService } from '../../services/usuarios.service';
import { Component, DestroyRef, ElementRef, afterRenderEffect, inject, signal, viewChild } from '@angular/core';
import { ExportacaoController } from '../../controllers/exportacao.controller';
import { ListaOrdensController } from '../../controllers/lista-ordens.controller';
import { OrdensController } from '../../controllers/ordens.controller';
import { PainelController } from '../../controllers/painel.controller';
import { ABAS, ChaveOrdem } from '../../models/lista-ordens.model';
import { Ordem, atrasada, diaDe, executada } from '../../models/ordem.model';
import { Icone } from '../componentes/icone.directive';
import { SeloExecutor, SeloSituacao } from '../componentes/ordem-partes';
import { PIPES } from '../componentes/pipes';
import { Vazio } from '../componentes/vazio';

@Component({ selector: 'app-lista-ordens', imports: [Icone, PIPES, SeloExecutor, SeloSituacao, Vazio], templateUrl: './lista-ordens.html', host: { style: 'display: contents' } })
export class ListaOrdens {
  readonly podeExportar = inject(UsuariosService).podeExportar;
  readonly c = inject(ListaOrdensController);
  readonly painel = inject(PainelController);
  readonly acoes = inject(OrdensController);
  readonly exportacao = inject(ExportacaoController);
  readonly nomes = ABAS;
  readonly colunas: [ChaveOrdem, string][] = [['os', 'Ordem'], ['regiao', 'Região / Alim.'], ['tipo', 'Defeito'], ['prioridade', 'Prioridade'], ['recurso', 'Recurso / Executor'], ['qtd', 'Qtd · HH'], ['prog', 'Programação'], ['prazo', 'Prazo'], ['status', 'Status']];
  readonly dia = diaDe;
  readonly feita = executada;
  readonly vencida = atrasada;
  readonly marca = signal({ w: 0, x: 0 });
  private readonly abas = viewChild.required<ElementRef<HTMLElement>>('abas');
  private readonly rolagem = viewChild.required<ElementRef<HTMLElement>>('rolagem');

  constructor() {
    afterRenderEffect(() => { this.c.aba(); this.c.contagem(); this.marcar(); });
    const ob = new ResizeObserver(() => this.marcar());
    afterRenderEffect(() => ob.observe(this.abas().nativeElement));
    inject(DestroyRef).onDestroy(() => ob.disconnect());
  }
  private marcar(): void {
    const b = this.abas().nativeElement.querySelector<HTMLElement>('.segmented__btn.is-active');
    if (b?.offsetWidth) this.marca.set({ w: b.offsetWidth, x: b.offsetLeft });
  }
  local(r: Ordem): string { return [r.chave, r.placa].filter(Boolean).join(' · ') || '—'; }
  irPara(p: number): void { this.c.irPara(p); this.rolagem().nativeElement.scrollTop = 0; }
}
