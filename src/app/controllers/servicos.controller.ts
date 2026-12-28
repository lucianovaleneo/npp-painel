import { Injectable, computed, inject, linkedSignal, signal } from '@angular/core';
import { COMPARAR_SERVICO, OrdemServico, agruparServicos } from '../models/servicos.model';
import { fmtN } from '../util/formato';
import { PainelController } from './painel.controller';
import { Kpi } from './visao-geral.controller';

const PASSO = 60;

@Injectable({ providedIn: 'root' })
export class ServicosController {
  private readonly painel = inject(PainelController);
  readonly ordem = signal<OrdemServico>('pend');
  readonly todos = computed(() => agruparServicos(this.painel.doPeriodo()).sort(COMPARAR_SERVICO[this.ordem()]));
  private readonly limite = linkedSignal({ source: this.ordem, computation: () => PASSO });
  readonly visiveis = computed(() => this.todos().slice(0, this.limite()));
  readonly restam = computed(() => Math.max(0, this.todos().length - this.limite()));
  readonly proximos = computed(() => Math.min(PASSO, this.restam()));
  readonly maior = computed(() => Math.max(1, ...this.visiveis().map((s) => s.n)));

  readonly kpis = computed<Kpi[]>(() => {
    const l = this.todos(), com = l.filter((s) => s.p), t = { n: 0, p: 0, late: 0, h: 0, alta: 0 };
    for (const s of l) { t.n += s.n; t.p += s.p; t.late += s.late; t.h += s.hP; t.alta += s.crit.ALTA; }
    const maior = com.slice().sort(COMPARAR_SERVICO.pend)[0];
    return [
      { chave: 'sv', icone: 'tool', classe: '', rotulo: 'Serviços distintos', valor: l.length, nota: `${fmtN(com.length)} com pendências` },
      { chave: 'sp', icone: 'clock', classe: 'kpi--pend', rotulo: 'Ordens pendentes', valor: t.p, nota: `de ${fmtN(t.n)} no período` },
      { chave: 'sa', icone: 'alert', classe: 'kpi--late', rotulo: 'Pendentes criticidade alta', valor: t.alta, nota: `${fmtN(t.late)} com prazo vencido` },
      { chave: 'sh', icone: 'bolt', classe: 'kpi--week', rotulo: 'HH pendente', valor: Math.round(t.h), sufixo: ' h', nota: maior ? `Maior fila: ${maior.serv}` : 'Sem pendências' },
    ];
  });
  mostrarMais(): void { this.limite.update((n) => n + PASSO); }
  abrir(serv: string): void { this.painel.abrirServico(serv); }
}
