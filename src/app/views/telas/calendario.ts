import { UsuariosService } from '../../services/usuarios.service';
import { Component, OnDestroy, inject, signal } from '@angular/core';
import { CalendarioController } from '../../controllers/calendario.controller';
import { OrdensController } from '../../controllers/ordens.controller';
import { situacao } from '../../models/ordem.model';
import { ArrasteService } from '../../services/arraste.service';
import { adiar } from '../../util/formato';
import { Arrastar } from '../componentes/arrastar.directive';
import { Escolha } from '../componentes/escolha';
import { Icone } from '../componentes/icone.directive';
import { CartaoOS, SeloExecutor, SeloSituacao } from '../componentes/ordem-partes';
import { PIPES } from '../componentes/pipes';
import { Vazio } from '../componentes/vazio';

@Component({ selector: 'app-calendario', imports: [Arrastar, CartaoOS, Escolha, Icone, PIPES, SeloExecutor, SeloSituacao, Vazio], templateUrl: './calendario.html', host: { style: 'display: contents' } })
export class Calendario implements OnDestroy {
  readonly podeExportar = inject(UsuariosService).podeExportar;
  readonly c = inject(CalendarioController);
  readonly acoes = inject(OrdensController);
  private readonly arraste = inject(ArrasteService);
  readonly abas = [['semprog', 'Sem data', 'Pendentes sem data de programação'], ['late', 'Atrasadas'], ['pend', 'Pendentes']] as const;
  readonly alvo = signal('');
  readonly sit = situacao;
  readonly menor = Math.min;
  readonly buscar = adiar((q: string) => this.c.busca.set(q), 180);

  sair(e: DragEvent, k: string): void { if (this.alvo() === k && !(e.currentTarget as Element).contains(e.relatedTarget as Node)) this.alvo.set(''); }
  /** Só o Enter no próprio dia abre a gaveta; o de um botão dentro dele segue normal. */
  enter(e: Event, dia: string): void { if (e.target === e.currentTarget) this.c.abrirDia(dia); }
  soltar(e: DragEvent, k: string): void {
    e.preventDefault();
    const id = this.arraste.id;
    this.arraste.id = ''; this.alvo.set('');
    this.c.soltar(id, k);
  }
  ngOnDestroy(): void { this.c.fecharDia(); }
}
