import { Injectable, inject, signal } from '@angular/core';
import { Ajustes, ResumoMigracao } from '../../models/base.model';
import { executada } from '../../models/ordem.model';
import { Linha, mesDaLinha } from '../../models/planilha.model';
import { PlanilhaLida, lerPlanilha } from '../../services/arquivos/leitor-planilha';
import { OrdensService } from '../../services/ordens.service';
import { ToastService } from '../../services/toast.service';
import { HOJE, MES_ATUAL, iso } from '../../util/datas';
import { cap, fmtN, plural } from '../../util/formato';
import { CalendarioController } from '../calendario.controller';
import { PainelController } from '../painel.controller';

interface Resultado { total: number; exec: number; fora: number; texto: string; avisos: string[]; teste: boolean; nTeste: number }
const MES = HOJE.slice(0, 7);

/** "Atualizar base": lê o XLSX/CSV e troca no banco só as OS com prazo no mês atual. Os outros meses nunca mudam por aqui. */
@Injectable()
export class ImportarBaseController {
  private readonly ordens = inject(OrdensService);
  private readonly painel = inject(PainelController);
  private readonly calendario = inject(CalendarioController);
  private readonly toast = inject(ToastService);

  readonly etapa = signal<'lendo' | 'pronto' | 'erro'>('lendo');
  readonly titulo = signal('Atualizando base');
  readonly mensagem = signal('Abrindo arquivo…');
  readonly ocupado = signal(true);
  readonly resultado = signal<Resultado | null>(null);
  readonly mes = MES_ATUAL;
  private anterior: { linhas: Linha[]; fonte: string } = { linhas: this.ordens.linhasDoMes(MES), fonte: this.ordens.base().fonte };
  private ajustesAntes?: Ajustes;
  private ajustesDepois = '';

  async iniciar(arq: File): Promise<void> {
    await this.tentar(async () => {
      if (iso(new Date()) !== HOJE) throw new Error('O painel está aberto desde outro dia. Recarregue a página e importe de novo.');
      const p = await lerPlanilha(arq, (t) => this.mensagem.set(t)), linhas = p.rows.filter((r) => mesDaLinha(r) === MES);
      if (!linhas.length) throw new Error(`O arquivo não tem nenhuma OS com prazo em ${MES_ATUAL}. Só o mês atual é atualizado.`);
      const antes = structuredClone(this.ordens.ajustes) as Ajustes, st = await this.trocar(linhas, p.fonte);
      this.ajustesAntes = antes; this.ajustesDepois = JSON.stringify(this.ordens.ajustes);
      this.resultado.set(this.resumir(p, linhas, st));
      this.titulo.set(`${cap(MES_ATUAL)} atualizado`); this.etapa.set('pronto');
    }, 'A base não foi atualizada');
  }
  usarTeste(v: boolean): Promise<boolean> {
    return this.tentar(async () => {
      await this.ordens.definirTeste(v);
      this.depoisDeTrocar();
      this.resultado.update((r) => r && { ...r, teste: v, exec: this.executadasDoMes() });
    }, 'Não foi possível concluir');
  }
  /** Regrava o mês e os agendamentos como estavam. Se alguém mexeu nos agendamentos depois da importação, valem os atuais. */
  voltar(): Promise<boolean> {
    return this.tentar(async () => {
      this.titulo.set('Restaurando o mês'); this.etapa.set('lendo');
      const igual = JSON.stringify(this.ordens.ajustes) === this.ajustesDepois;
      await this.trocar(this.anterior.linhas, this.anterior.fonte, igual ? this.ajustesAntes : undefined);
      this.toast.mostrar('Mês anterior restaurado', this.anterior.fonte);
    }, 'Não foi possível concluir');
  }
  private async tentar(fn: () => Promise<void>, falha: string): Promise<boolean> {
    this.ocupado.set(true);
    try { await fn(); return true; } catch (e) {
      console.error(e);
      this.titulo.set(falha); this.mensagem.set((e as Error)?.message || 'Erro ao ler o arquivo.'); this.etapa.set('erro');
      return false;
    } finally { this.ocupado.set(false); }
  }
  private async trocar(linhas: Linha[], fonte: string, voltarPara?: Ajustes): Promise<ResumoMigracao> {
    const st = await this.ordens.trocarMes(MES, linhas, fonte, (t) => this.mensagem.set(t), voltarPara);
    this.depoisDeTrocar();
    return st;
  }
  private depoisDeTrocar(): void {
    this.toast.limpar(); // "Desfazer" antigos podem apontar para OS que saíram
    this.calendario.fecharDia();
    this.painel.descartarFiltrosSemOrdens();
  }
  private executadasDoMes(): number { return this.ordens.lista().filter((r) => r.prazo.startsWith(MES) && executada(r)).length; }
  private resumir(p: PlanilhaLida, linhas: Linha[], st: ResumoMigracao): Resultado {
    const avisos: string[] = [], antes = this.anterior.linhas.length, fora = p.rows.length - linhas.length;
    if (linhas.length < antes * 0.5) avisos.push(`O arquivo tem bem menos OS de ${MES_ATUAL} do que havia antes (${fmtN(linhas.length)} contra ${fmtN(antes)}). Confira se é o arquivo completo.`);
    if (p.avisos.length) avisos.push(`Colunas ausentes, que ficaram vazias: ${p.avisos.join(', ')}.`);
    if (st.perdidos) avisos.push(`${plural(st.perdidos, 'ajuste feito no painel era de OS que não está no arquivo novo e saiu', 'ajustes feitos no painel eram de OS que não estão no arquivo novo e saíram')}.`);
    const texto = [`As OS com prazo em ${MES_ATUAL} foram trocadas: eram ${fmtN(antes)}, agora são ${fmtN(linhas.length)}.`, fora && `As outras ${fmtN(fora)} linhas do arquivo são de outros meses e não foram usadas.`,
      st.mantidos && `${plural(st.mantidos, 'agendamento ou edição do painel foi mantido', 'agendamentos e edições do painel foram mantidos')}.`, st.atualizados && `Em ${fmtN(st.atualizados)}, passou a valer o que veio no arquivo.`].filter(Boolean).join(' ');
    return { total: linhas.length, exec: this.executadasDoMes(), fora, texto, avisos, teste: !!this.ordens.base().teste, nTeste: this.ordens.totalDoTeste() };
  }
}
