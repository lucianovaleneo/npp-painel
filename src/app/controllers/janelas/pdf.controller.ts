import { Injectable, computed, inject, signal } from '@angular/core';
import { SituacaoPdf, dadosDoPdf } from '../../models/relatorios.model';
import { gerarPdf } from '../../services/arquivos/relatorio-pdf';
import { OrdensService } from '../../services/ordens.service';
import { ToastService } from '../../services/toast.service';
import { MESES, pad } from '../../util/datas';
import { baixar } from '../../util/formato';
import { PainelController } from '../painel.controller';

const conteudo = signal<'lista' | 'cal'>('lista'), sit = signal<SituacaoPdf>('todas');

@Injectable()
export class PdfController {
  private readonly painel = inject(PainelController);
  private readonly ordens = inject(OrdensService);
  private readonly toast = inject(ToastService);
  readonly conteudo = conteudo;
  readonly sit = sit;
  readonly sub = computed(() => `Calendário de ${MESES[this.painel.mes().m]} de ${this.painel.mes().y}, com os filtros aplicados.`);
  readonly dados = computed(() => dadosDoPdf(this.painel.doPeriodo(), this.painel.mes(), this.painel.periodo(), this.painel.filtros(), this.ordens.base(), this.sit(), this.conteudo() === 'lista'));
  readonly pdf = computed(() => gerarPdf(this.dados()));

  async baixar(): Promise<void> {
    const { y, m } = this.painel.mes(), nome = `calendario_os_${y}-${pad(m + 1)}.pdf`;
    baixar(await this.pdf().blob(), nome);
    this.toast.mostrar('Relatório gerado', nome);
  }
}
