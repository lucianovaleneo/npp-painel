import { Injectable, computed, inject, linkedSignal } from '@angular/core';
import { EscopoReset, planejarReset } from '../../models/programacao.model';
import { OrdensService } from '../../services/ordens.service';
import { ToastService } from '../../services/toast.service';
import { MES_ATUAL } from '../../util/datas';
import { fmtN } from '../../util/formato';
import { PainelController } from '../painel.controller';
import { usarFiltrosAtivos } from './filtros-ativos';

@Injectable()
export class ResetarController {
  private readonly ordens = inject(OrdensService);
  private readonly painel = inject(PainelController);
  private readonly toast = inject(ToastService);
  readonly filtros = computed(usarFiltrosAtivos());
  readonly sub = `OS pendentes com prazo em ${MES_ATUAL}. As executadas não são alteradas.`;

  private planejar(e: EscopoReset) { return planejarReset(this.painel.doPeriodo(), e, this.ordens.base(), this.ordens.ajustes); }
  readonly escopo = linkedSignal<EscopoReset>(() => (this.planejar('redist').itens.length || !this.planejar('todas').itens.length ? 'redist' : 'todas'));
  readonly plano = computed(() => this.planejar(this.escopo()));
  readonly n = computed(() => this.plano().itens.length);
  /** Complemento da frase "N OS voltam para…". */
  readonly texto = computed(() => {
    const { itens, manuais } = this.plano(), n = itens.length, todas = this.escopo() === 'todas', sem = itens.filter(([, p]) => !p).length, t: string[] = [];
    if (!n) t.push(todas ? 'Nenhum agendamento do mês para resetar.' : 'Nenhuma redistribuição para resetar.');
    else {
      t.push(`${n === 1 ? 'volta' : 'voltam'} para ${todas ? 'a data da planilha' : 'a data de antes da redistribuição'}.`);
      if (sem) t.push(`${fmtN(sem)} ${sem === 1 ? 'fica' : 'ficam'} sem data, na lista “OS para agendar”.`);
      if (todas) t.push('Inclui as OS que você agendou à mão.');
    }
    if (manuais) t.push(`${fmtN(manuais)} OS ${manuais === 1 ? 'mudou' : 'mudaram'} de dia depois da redistribuição e ${manuais === 1 ? 'será mantida' : 'serão mantidas'}.`);
    return t.join(' ');
  });
  aplicar(): boolean {
    const { itens } = this.plano();
    if (!itens.length) return false;
    const desfazer = this.ordens.alterar(itens.map(([r, prog]) => ({ id: r.id, dados: { prog }, redist: null })));
    this.toast.mostrar('Redistribuição resetada', `${fmtN(itens.length)} OS voltaram à data anterior`, 'ok', desfazer);
    return true;
  }
}
