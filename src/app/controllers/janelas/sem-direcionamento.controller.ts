import { Injectable, computed, inject, signal } from '@angular/core';
import { linhasDosFiltros } from '../../models/filtros.model';
import { doPeriodo, nomePeriodo, temPeriodo } from '../../models/periodo.model';
import { COLUNAS_SEM_DIR, semDirecionamento } from '../../models/relatorios.model';
import { gerarCsv, gerarXlsx } from '../../services/arquivos/gravador';
import { ToastService } from '../../services/toast.service';
import { HOJE } from '../../util/datas';
import { NI, baixar, cap, fmtN, num } from '../../util/formato';
import { PainelController } from '../painel.controller';

@Injectable()
export class SemDirecionamentoController {
  private readonly painel = inject(PainelController);
  private readonly toast = inject(ToastService);
  readonly temPeriodo = temPeriodo(this.painel.periodo());
  /** Começa com o que está aplicado na tela. */
  readonly prazo = signal<'periodo' | 'todos'>(this.temPeriodo && this.painel.usaPeriodo() ? 'periodo' : 'todos');
  readonly opcoes: ['periodo' | 'todos', string][] = [['periodo', cap(nomePeriodo(this.painel.periodo(), true))], ['todos', 'Todos os prazos']];
  readonly colunas = COLUNAS_SEM_DIR.map(([c]) => c).join(', ');

  private readonly todas = computed(() => semDirecionamento(this.painel.filtradas()));
  readonly linhas = computed(() => (this.prazo() === 'periodo' ? doPeriodo(this.todas(), this.painel.periodo()) : this.todas()));
  readonly regioes = computed(() => {
    const m = new Map<string, number>();
    for (const r of this.linhas()) m.set(r.regiao || NI, (m.get(r.regiao || NI) || 0) + 1);
    return [...m].map(([k, n]) => `${k} ${fmtN(n)}`).join(' · ');
  });
  readonly filtros = computed(() => ['Prazo: ' + (this.prazo() === 'periodo' ? nomePeriodo(this.painel.periodo(), true) : 'todos'), ...linhasDosFiltros(this.painel.filtros())].join(' · '));

  baixar(tipo: 'csv' | 'xlsx'): void {
    const cab = COLUNAS_SEM_DIR.map(([c]) => c), dados = this.linhas().map((r) => COLUNAS_SEM_DIR.map(([, f]) => (f === 'qtd' && r.qtd ? num(r.qtd) : r[f])));
    const nome = `sem_direcionamento_plano_qualidade_${HOJE}.${tipo}`;
    baixar(tipo === 'csv' ? gerarCsv(cab, dados) : gerarXlsx('Sem direcionamento', cab, dados), nome);
    this.toast.mostrar('Relatório gerado', nome);
  }
}
