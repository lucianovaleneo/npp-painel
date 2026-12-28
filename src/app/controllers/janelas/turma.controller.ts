import { Injectable, computed, inject, linkedSignal, signal } from '@angular/core';
import { ATALHOS_EQUIPE, Equipe, METRICAS, classificar, escala5x2, evolucao, fmtMetrica, heDoDia, periodoEquipe, quebrarPor } from '../../models/equipes.model';
import { gerarXlsx } from '../../services/arquivos/gravador';
import { ToastService } from '../../services/toast.service';
import { MESES_CURTOS, fmtD, lerIso } from '../../util/datas';
import { baixar, fmtH, fmtN, fmtQ, num } from '../../util/formato';
import { EquipesController } from '../equipes.controller';

const BLOCOS = [['Tipo de defeito', 'tipo'], ['Serviços', 'serv'], ['Alimentadores', 'alim'], ['Regiões', 'regiao'], ['Recurso', 'recurso'], ['Prioridade', 'prioridade']] as const;

/** Tudo o que uma turma executou no período do ranking. */
@Injectable()
export class TurmaController {
  private readonly equipes = inject(EquipesController);
  private readonly toast = inject(ToastService);
  readonly turma = signal('');
  private readonly posicao = computed(() => this.equipes.ranking().findIndex((g) => g.turma === this.turma()));
  // se a turma sair do ranking com a janela aberta (outra pessoa mudou algo), mantém o último retrato
  readonly g = linkedSignal<Equipe | undefined, Equipe | undefined>({ source: () => this.equipes.ranking()[this.posicao()], computation: (g, antes) => g ?? antes?.value });
  readonly metrica = this.equipes.metrica;
  readonly nomeMetrica = computed(() => METRICAS[this.metrica()][0]);
  readonly sub = computed(() => `${this.posicao() + 1}º lugar de ${fmtN(this.equipes.ranking().length)} em ${this.nomeMetrica()} · ${this.equipes.nomePeriodo()}`);

  readonly itens = computed(() => (this.g()?.itens || []).slice().sort((a, b) => b.exec.localeCompare(a.exec) || a.alim.localeCompare(b.alim) || a.os.localeCompare(b.os)));
  private readonly limite = signal(50);
  readonly visiveis = computed(() => this.itens().slice(0, this.limite()));
  readonly restam = computed(() => Math.max(0, this.itens().length - this.limite()));
  mostrarMais(): void { this.limite.update((n) => n + 50); }

  readonly he = computed(() => {
    const g = this.g();
    if (!g) return '';
    if (!g.escala) return 'Esta turma não tem ESCALA na base, por isso a HE não é calculada.';
    const fds = escala5x2(g.escala) ? [...g.dias].filter((d) => heDoDia(g.escala, d) === 20).length : 0, n = g.dias.size - fds;
    return `HE: ${[n && `${fmtN(n)} ${n === 1 ? 'dia' : 'dias'} × 4 h`, fds && `${fmtN(fds)} de fim de semana × 20 h`].filter(Boolean).join(' + ')} = ${fmtH(g.he || 0)}.`;
  });
  readonly evolucao = computed(() => {
    const { de, ate } = this.equipes.periodo(), m = this.metrica(), { modo, colunas } = evolucao(this.g()?.itens || [], de, ate, m), maior = Math.max(1e-9, ...colunas.map((c) => c.v));
    return { modo, colunas: colunas.map((c) => ({ altura: (c.v / maior) * 100, valor: c.v ? fmtQ(c.v) : '', titulo: `${fmtD(c.de)}${c.ate !== c.de ? ' a ' + fmtD(c.ate) : ''}: ${fmtMetrica(m, c.v)}`,
      rotulo: modo === 'mês' ? MESES_CURTOS[lerIso(c.de).getMonth()] : modo === 'dia' ? String(lerIso(c.de).getDate()) : fmtD(c.de).slice(0, 5) })) };
  });
  /** Semana, mês, trimestre e ano, contados a partir da última execução da turma no período. */
  readonly referencia = computed(() => this.itens()[0]?.exec || '');
  readonly periodos = computed(() => !this.referencia() ? [] : ATALHOS_EQUIPE.flatMap(([p, nome]) => {
    const [de, ate] = periodoEquipe(p, this.referencia()), { ranking } = classificar(this.equipes.execucoes(), de, ate, this.metrica(), this.equipes.escalas()), i = ranking.findIndex((x) => x.turma === this.turma());
    return i < 0 ? [] : [{ nome, de, ate, pos: i + 1, total: ranking.length, g: ranking[i] }];
  }));
  readonly blocos = computed(() => BLOCOS.map(([titulo, campo]) => {
    const l = quebrarPor(this.g()?.itens || [], campo), maior = l[0]?.n || 1;
    return { titulo, total: l.length, linhas: l.slice(0, 8).map((x) => ({ ...x, nome: x.nome.replace(/ > /g, ' › '), largura: (x.n / maior) * 100 })) };
  }));

  exportar(): void {
    const cab = ['TURMA_EXECUTORA', 'DATA_EXEC', 'OS_CORRECAO', 'REGIAO', 'ALIMENTADOR', 'CH_DIRECIONADORA', 'TIPO_DEFEITO', 'DEFEITO', 'QTD', 'HH_ASSOC', 'RECURSO', 'PRIORIDADE', 'PRAZO'];
    const v = (x: string) => (x ? num(x) : ''), { de, ate } = this.equipes.periodo(), nome = `turma_${this.turma().replace(/[^\w-]+/g, '_')}_${de}_a_${ate}.xlsx`;
    baixar(gerarXlsx('OS executadas', cab, this.itens().map((r) => [r.turma, fmtD(r.exec), r.os, r.regiao, r.alim, r.chave, r.tipo, r.desc, v(r.qtd), v(r.hh), r.recurso, r.prioridade, r.prazo ? fmtD(r.prazo) : ''])), nome);
    this.toast.mostrar('Exportação concluída', nome);
  }
}
