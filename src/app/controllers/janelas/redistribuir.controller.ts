import { Injectable, computed, inject, signal } from '@angular/core';
import { mesDe } from '../../models/periodo.model';
import { OpcoesRedistribuir, opcoesPadrao, planejar } from '../../models/programacao.model';
import { OrdensService } from '../../services/ordens.service';
import { ToastService } from '../../services/toast.service';
import { HOJE, MES_ATE, MES_ATUAL, fmtD, lerIso } from '../../util/datas';
import { fmtN, fmtQ } from '../../util/formato';
import { PainelController } from '../painel.controller';
import { usarFiltrosAtivos } from './filtros-ativos';

const lembradas = signal<OpcoesRedistribuir>(opcoesPadrao()); // valem até recarregar a página

/** Prévia e aplicação da redistribuição do mês atual, só com as OS filtradas. */
@Injectable()
export class RedistribuirController {
  private readonly ordens = inject(OrdensService);
  private readonly painel = inject(PainelController);
  private readonly toast = inject(ToastService);
  readonly filtros = computed(usarFiltrosAtivos());

  readonly hoje = HOJE;
  readonly fim = MES_ATE;
  readonly titulo = `Redistribuir ${MES_ATUAL}`;
  readonly sub = `OS pendentes com prazo no mês atual, distribuídas entre ${fmtD(HOJE).slice(0, 5)} e ${fmtD(MES_ATE).slice(0, 5)} — nenhuma passa do prazo nem para o mês seguinte.`;
  readonly op = lembradas;
  mudar<K extends keyof OpcoesRedistribuir>(k: K, v: OpcoesRedistribuir[K]): void { this.op.update((o) => ({ ...o, [k]: v })); }

  readonly plano = computed(() => planejar(this.painel.doPeriodo(), this.op()));
  peso(v: number): string { return fmtQ(v) + (this.op().peso === 'hh' ? ' h' : ''); }
  readonly media = computed(() => { const p = this.plano(); return p.diasOk.length ? [...p.carga.values()].reduce((a, c) => a + c.fixo + c.novo, 0) / p.diasOk.length : 0; });
  readonly unidade = computed(() => ({ os: '(OS)', hh: '(HH)', qtd: '(QTD)' })[this.op().peso]);
  readonly grafico = computed(() => {
    const p = this.plano(), maior = Math.max(1, ...[...p.carga.values()].map((c) => c.fixo + c.novo));
    return p.dias.map((k) => {
      const c = p.carga.get(k)!, al = p.alimPorDia.get(k), fer = p.feriados.has(k), d = lerIso(k);
      const nomes = al ? [...al].sort((x, y) => y[1] - x[1]).slice(0, 8).map(([a, n]) => `${a} (${n})`).join(', ') + (al.size > 8 ? '…' : '') : '';
      return { k, dia: d.getDate(), semana: fer ? 'FER' : 'DSTQQSS'[d.getDay()], off: !p.permitido(k), novo: (c.novo / maior) * 100, fixo: (c.fixo / maior) * 100, valor: c.fixo + c.novo ? this.peso(c.fixo + c.novo) : '', alims: al?.size || 0,
        titulo: `${fmtD(k)}${fer ? ' (feriado)' : ''} · ${this.peso(c.novo)} novas${c.fixo ? ` + ${this.peso(c.fixo)} já programadas` : ''}${al ? `\n${al.size} alimentadores: ${nomes}` : ''}` };
    });
  });
  aplicar(): boolean {
    const p = this.plano(), log = this.ordens.ajustes.redist;
    if (!p.ok || !p.itens.length) return false;
    // redistribuir de novo mantém a data de antes da 1ª vez; se a OS foi movida à mão no meio, vale a data manual
    const desfazer = this.ordens.alterar(p.itens.map(([r, k]) => ({ id: r.id, dados: { prog: k }, redist: { de: log[r.id]?.para === r.prog ? log[r.id].de : r.prog, para: k } })));
    this.painel.mes.set(mesDe(HOJE));
    this.toast.mostrar(`${fmtN(p.itens.length)} OS redistribuídas`, `Entre ${fmtD(p.inicio)} e ${fmtD(MES_ATE)}`, 'ok', desfazer);
    return true;
  }
}
