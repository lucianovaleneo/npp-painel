import { Injectable, computed, inject, linkedSignal, signal } from '@angular/core';
import { AtalhoEquipe, Metrica, classificar, escala5x2, escalasPorTurma, execucoesUnicas, periodoEquipe } from '../models/equipes.model';
import { executada } from '../models/ordem.model';
import { JanelaService } from '../services/janela.service';
import { OrdensService } from '../services/ordens.service';
import { HOJE, diasEntre, fmtD, somarDias } from '../util/datas';
import { fmtH, fmtN, fmtQ } from '../util/formato';
import { PainelController } from './painel.controller';

interface PeriodoEquipes { atalho: AtalhoEquipe; de: string; ate: string }

/** Ranking das turmas pelo que foi executado (DATA_EXEC). Tem período próprio, de execução. */
@Injectable({ providedIn: 'root' })
export class EquipesController {
  private readonly ordens = inject(OrdensService);
  private readonly painel = inject(PainelController);
  private readonly janelas = inject(JanelaService);

  readonly metrica = signal<Metrica>('n');
  private readonly atalho = signal<{ v: AtalhoEquipe }>({ v: 'semana' });
  // abre no período mais recente que tem execuções
  private readonly ultima = computed(() => this.ordens.lista().reduce((a, r) => (executada(r) && r.exec <= HOJE && r.exec > a ? r.exec : a), '') || HOJE);
  readonly periodo = linkedSignal<{ a: { v: AtalhoEquipe }; dia: string }, PeriodoEquipes>({
    source: () => ({ a: this.atalho(), dia: this.ultima() }),
    computation: ({ a, dia }, antes) => {
      if (antes && antes.source.a === a) return antes.value; // concluir uma OS não muda o período escolhido
      const [de, ate] = periodoEquipe(a.v, dia);
      return { atalho: a.v, de, ate };
    },
  });
  readonly nomePeriodo = computed(() => {
    const { atalho, de, ate } = this.periodo();
    return `${{ semana: 'Semana de ', mes: 'Mês: ', tri: 'Trimestre: ', ano: 'Ano: ', livre: '' }[atalho]}${fmtD(de)} a ${fmtD(ate)}`;
  });

  readonly execucoes = computed(() => execucoesUnicas(this.painel.filtradas()));
  readonly escalas = computed(() => escalasPorTurma(this.ordens.lista()));
  private readonly classificacao = computed(() => classificar(this.execucoes(), this.periodo().de, this.periodo().ate, this.metrica(), this.escalas()));
  readonly ranking = computed(() => this.classificacao().ranking);
  readonly maior = computed(() => Math.max(1e-9, this.ranking()[0]?.[this.metrica()] || 0));

  readonly kpis = computed(() => {
    const r = this.ranking(), s = { n: 0, q: 0, h: 0, he: 0 }, com = r.filter((g) => g.escala), adm = com.filter((g) => escala5x2(g.escala)).length;
    for (const g of r) { s.n += g.n; s.q += g.q; s.h += g.h; s.he += g.he || 0; }
    return [
      ['trophy', '', 'Turmas com execução', fmtN(r.length), r.length ? `Média de ${fmtQ(s.n / r.length)} OS por turma` : 'Nenhuma no período'],
      ['checkCircle', 'kpi--exec', 'OS executadas', fmtN(s.n), 'cada OS contada uma vez'],
      ['tool', '', 'Serviços (QTD)', fmtQ(s.q), 'soma das quantidades'],
      ['clock', 'kpi--week', 'HH executado', fmtH(s.h), r.length ? `Média de ${fmtH(s.h / r.length)} por turma` : ''],
      ['bolt', '', 'Hora extra (HE)', fmtH(s.he), `${fmtN(adm)} em 5x2 · ${fmtN(com.length - adm)} em turno · ${fmtN(r.length - com.length)} sem escala`],
    ].map(([icone, classe, rotulo, valor, nota]) => ({ icone, classe, rotulo, valor, nota }));
  });
  readonly nota = computed(() => {
    const n = this.classificacao().semTurma;
    return `Clique numa turma para ver tudo o que ela executou. O período usa a data de execução, e os filtros do topo também valem.${n ? ` ${fmtN(n)} OS executadas no período estão sem TURMA_EXECUTORA e ficaram fora do ranking.` : ''} HE pela regra da planilha: 4 h por dia com execução; na escala 5x2, 20 h no sábado ou domingo. Turma sem escala na base aparece com “—”.`;
  });

  usarAtalho(v: AtalhoEquipe): void { this.atalho.set({ v }); }
  mover(dir: 1 | -1): void {
    this.periodo.update(({ atalho, de, ate }) => {
      if (atalho === 'livre') { const n = dir * (diasEntre(de, ate) + 1); return { atalho, de: somarDias(de, n), ate: somarDias(ate, n) }; }
      const [a, b] = periodoEquipe(atalho, dir > 0 ? somarDias(ate, 1) : somarDias(de, -1));
      return { atalho, de: a, ate: b };
    });
  }
  usarDatas(d: { de?: string; ate?: string }): void {
    this.periodo.update((p) => {
      const de = d.de || p.de, ate = d.ate || p.ate;
      return { atalho: 'livre', de: d.ate && de > ate ? ate : de, ate: d.de && ate < de ? de : ate };
    });
  }
  abrir(turma: string): void { this.janelas.abrir('turma', turma); }
}
