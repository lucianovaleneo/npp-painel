import { Injectable, inject } from '@angular/core';
import { daAba, ordenar } from '../models/lista-ordens.model';
import { COLUNAS_PLANILHA, diaDe } from '../models/ordem.model';
import { Valor, gerarCsv, gerarXlsx } from '../services/arquivos/gravador';
import { JanelaService } from '../services/janela.service';
import { ToastService } from '../services/toast.service';
import { HOJE, fmtD } from '../util/datas';
import { baixar, fmtN } from '../util/formato';
import { EquipesController } from './equipes.controller';
import { ListaOrdensController } from './lista-ordens.controller';
import { PainelController } from './painel.controller';
import { ServicosController } from './servicos.controller';

const r2 = (v: number) => Math.round(v * 100) / 100;

/** "Exportar CSV" acompanha a tela aberta: ordens (colunas da planilha), serviços ou ranking. */
@Injectable({ providedIn: 'root' })
export class ExportacaoController {
  private readonly painel = inject(PainelController);
  private readonly lista = inject(ListaOrdensController);
  private readonly servicos = inject(ServicosController);
  private readonly equipes = inject(EquipesController);
  private readonly toast = inject(ToastService);
  private readonly janelas = inject(JanelaService);

  exportar(): void {
    const t = this.painel.tela();
    if (t === 'equipes') this.exportarEquipes('csv'); else if (t === 'servicos') this.exportarServicos(); else this.exportarOrdens();
  }
  private exportarOrdens(): void {
    const base = this.painel.usaPeriodo() ? this.painel.doPeriodo() : this.painel.filtradas();
    const rows = this.painel.tela() === 'ordens' ? ordenar(daAba(base, this.lista.aba()), this.lista.ordenacao()) : base;
    const data = (d: string) => (d ? fmtD(d) : '');
    baixar(gerarCsv(COLUNAS_PLANILHA.map(([c]) => c), rows.map((r) => COLUNAS_PLANILHA.map(([, f]) => (f === 'dataExec' ? data(diaDe(r)) : f === 'prazo' ? data(r.prazo) : r[f])))), `base_pcp_carteira_${HOJE}.csv`);
    this.toast.mostrar('Exportação concluída', `${fmtN(rows.length)} ordens exportadas`);
  }
  private exportarServicos(): void {
    const l = this.servicos.todos();
    const cab = ['SERVICO', 'TIPO_DEFEITO', 'ORDENS', 'EXECUTADAS', 'PENDENTES', 'ATRASADAS', 'OS_DISTINTAS', 'QTD_PENDENTE', 'QTD_EXECUTADA', 'HH_PENDENTE', 'HH_EXECUTADO', 'PEND_CRIT_ALTA', 'PEND_CRIT_MEDIA', 'PEND_CRIT_BAIXA', 'PCT_EXECUCAO'];
    baixar(gerarCsv(cab, l.map((g) => [g.serv, g.tipo, g.n, g.e, g.p, g.late, g.nOS, r2(g.qP), r2(g.qE), r2(g.hP), r2(g.hE), g.crit.ALTA, g.crit['MÉDIA'], g.crit.BAIXA, r2(g.pct * 100)])), `servicos_${HOJE}.csv`);
    this.toast.mostrar('Exportação concluída', `${fmtN(l.length)} serviços exportados`);
  }
  exportarEquipes(tipo: 'csv' | 'xlsx'): void {
    const l = this.equipes.ranking(), { de, ate } = this.equipes.periodo();
    if (!l.length) { this.toast.mostrar('Nada para exportar', 'Nenhuma turma com execução no período.', 'warn'); return; }
    const cab = ['POSICAO', 'TURMA_EXECUTORA', 'REGIAO_PRINCIPAL', 'OS_EXECUTADAS', 'SERVICOS_QTD', 'HH', 'ESCALA', 'HE_H', 'DIAS_COM_EXECUCAO', 'OS_POR_DIA', 'ALIMENTADORES', 'DE', 'ATE'];
    const linhas: Valor[][] = l.map((g, i) => [i + 1, g.turma, g.regiao, g.n, r2(g.q), r2(g.h), g.escala, g.he ?? '', g.dias.size, r2(g.n / g.dias.size), g.alims.size, fmtD(de), fmtD(ate)]);
    const nome = `ranking_equipes_${de}_a_${ate}.${tipo}`;
    baixar(tipo === 'csv' ? gerarCsv(cab, linhas) : gerarXlsx('Ranking', cab, linhas), nome);
    this.toast.mostrar('Exportação concluída', nome);
  }
  abrirSemDirecionamento(): void { this.janelas.abrir('semDirecionamento', null); }
}
