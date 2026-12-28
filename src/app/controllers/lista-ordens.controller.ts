import { Injectable, computed, inject, linkedSignal, signal } from '@angular/core';
import { ChaveOrdem, Ordenacao, contarAbas, daAba, janelaDePaginas, ordenar } from '../models/lista-ordens.model';
import { nomePeriodo, temPeriodo } from '../models/periodo.model';
import { PainelController } from './painel.controller';

const POR_PAGINA = 50;

@Injectable({ providedIn: 'root' })
export class ListaOrdensController {
  private readonly painel = inject(PainelController);
  readonly aba = this.painel.aba;
  readonly ordenacao = signal<Ordenacao>({ chave: 'prog', dir: 1 });

  private readonly lista = computed(() => (this.painel.listaComPeriodo() ? this.painel.doPeriodo() : this.painel.filtradas()));
  readonly contagem = computed(() => contarAbas(this.lista()));
  readonly linhas = computed(() => ordenar(daAba(this.lista(), this.aba()), this.ordenacao()));
  /** "Prazo: …" quando a lista herdou o período; vazio quando não. */
  readonly periodo = computed(() => (this.painel.listaComPeriodo() && temPeriodo(this.painel.periodo()) ? `Prazo: ${nomePeriodo(this.painel.periodo(), true)}` : ''));

  readonly paginas = computed(() => Math.max(1, Math.ceil(this.linhas().length / POR_PAGINA)));
  // volta à primeira página quando muda a aba, o filtro ou o período; editar uma OS não troca a página
  private readonly pedida = linkedSignal({ source: () => [this.aba(), this.painel.filtros(), this.painel.periodo(), this.painel.listaComPeriodo()], computation: () => 1 });
  readonly pagina = computed(() => Math.min(this.pedida(), this.paginas()));
  readonly janela = computed(() => janelaDePaginas(this.pagina(), this.paginas()));
  readonly faixa = computed(() => { const n = this.linhas().length, i = (this.pagina() - 1) * POR_PAGINA; return { de: n ? i + 1 : 0, ate: Math.min(n, i + POR_PAGINA), total: n }; });
  readonly visiveis = computed(() => this.linhas().slice((this.pagina() - 1) * POR_PAGINA, this.pagina() * POR_PAGINA));

  irPara(p: number): void { this.pedida.set(p); }
  ordenarPor(chave: ChaveOrdem): void { this.ordenacao.update((o) => ({ chave, dir: o.chave === chave ? (o.dir === 1 ? -1 : 1) : 1 })); }
  tirarPeriodo(): void { this.painel.listaComPeriodo.set(false); }
}
