import { Injectable, computed, inject, signal } from '@angular/core';
import { Campo, DadosOrdem, Ordem, dadosDe, diaDe, emBranco } from '../../models/ordem.model';
import { diaAgendavel, foraDaJanela, prazoNoMesAtual } from '../../models/programacao.model';
import { OrdensService } from '../../services/ordens.service';
import { ToastService } from '../../services/toast.service';
import { HOJE, MES_ATE, MES_ATUAL, fimDoMes, fmtD } from '../../util/datas';
import { OrdensController } from '../ordens.controller';
import { PainelController } from '../painel.controller';

export interface CampoForm { nome: Campo; rotulo: string; tipo?: 'number' | 'date'; passo?: string; obrigatorio?: boolean; lista?: boolean; opcoes?: string[]; vazio?: boolean; largo?: boolean }
const SN = ['SIM', 'NÃO'];
export const SECOES: { titulo: string; campos: CampoForm[] }[] = [
  { titulo: 'Ordem', campos: [
    { nome: 'os', rotulo: 'OS de correção', obrigatorio: true }, { nome: 'executor', rotulo: 'Recurso executor', opcoes: ['PROPRIO', 'EPS', 'PRONTIDAO'] },
    { nome: 'classificacao', rotulo: 'Classificação', lista: true }, { nome: 'regiao', rotulo: 'Região', obrigatorio: true, lista: true },
    { nome: 'alim', rotulo: 'Alimentador', obrigatorio: true, lista: true }, { nome: 'chave', rotulo: 'Chave direcionadora' }, { nome: 'placa', rotulo: 'Placa' },
    { nome: 'ucs', rotulo: 'UCS', tipo: 'number' }, { nome: 'classeucs', rotulo: 'Classe UCS', lista: true }] },
  { titulo: 'Defeito', campos: [
    { nome: 'tipo', rotulo: 'Tipo de defeito', obrigatorio: true, lista: true }, { nome: 'prioridade', rotulo: 'Prioridade', lista: true }, { nome: 'recurso', rotulo: 'Recurso', lista: true },
    { nome: 'desc', rotulo: 'Defeito', largo: true }, { nome: 'qtd', rotulo: 'Quantidade', tipo: 'number' }, { nome: 'icd', rotulo: 'ICD', tipo: 'number' },
    { nome: 'icdf', rotulo: 'ICD formal', tipo: 'number' }, { nome: 'hh', rotulo: 'HH associado', tipo: 'number', passo: '0.01' },
    { nome: 'potdeslig', rotulo: 'Potencial desligamento', opcoes: SN, vazio: true }, { nome: 'plano', rotulo: 'Nome do plano', lista: true }] },
  { titulo: 'Execução', campos: [
    { nome: 'turma', rotulo: 'Turma executora', lista: true }, { nome: 'empresa', rotulo: 'Empresa', lista: true },
    { nome: 'recreal', rotulo: 'Recurso real', opcoes: ['PROPRIO', 'EPS', 'PRONTIDAO'], vazio: true }, { nome: 'escala', rotulo: 'Escala', opcoes: ['TURNO (6X3)', 'ADM (5X2)'], vazio: true },
    { nome: 'contabpm', rotulo: 'Contabiliza PM', opcoes: SN, vazio: true }, { nome: 'planoqual', rotulo: 'Plano qualidade', opcoes: SN, vazio: true },
    { nome: 'vclick', rotulo: 'Validação exec. Click', opcoes: ['CLICK', 'FORA CLICK'], vazio: true }, { nome: 'sclick', rotulo: 'Status Click', opcoes: ['SIM', 'NAO'], vazio: true }] },
  { titulo: 'Agendamento', campos: [
    { nome: 'prog', rotulo: 'Data programada', tipo: 'date', obrigatorio: true }, { nome: 'prazo', rotulo: 'Prazo', tipo: 'date', obrigatorio: true },
    { nome: 'exec', rotulo: 'Data de execução', tipo: 'date' }, { nome: 'obs', rotulo: 'Observações (painel)', largo: true }] },
];

/** Criar, editar e excluir uma ordem. */
@Injectable()
export class OrdemController {
  private readonly ordens = inject(OrdensService);
  private readonly painel = inject(PainelController);
  private readonly acoes = inject(OrdensController);
  private readonly toast = inject(ToastService);

  readonly secoes = SECOES;
  readonly notaProg = `Só OS com prazo em ${MES_ATUAL} podem ser programadas.`;
  ordem?: Ordem;
  readonly dados = signal<DadosOrdem>(emBranco());
  readonly invalidos = signal<ReadonlySet<Campo>>(new Set());
  readonly confirmando = signal(false);
  private progLivre = ''; // volta se o prazo voltar para o mês atual

  readonly executada = computed(() => this.dados().status === 'EXECUTADO');
  /** Data programada só é liberada para pendente com prazo no mês atual; fora disso fica como estava. */
  readonly travada = computed(() => !this.executada() && !prazoNoMesAtual(this.dados()));
  private readonly opcoes = new Map<Campo, string[]>();

  iniciar(id?: string, dia?: string | null): void {
    this.ordem = id ? this.ordens.obter(id) : undefined;
    if (this.ordem) this.dados.set(dadosDe(this.ordem));
    else {
      const d = dia && diaAgendavel(dia) ? dia : HOJE, f = this.painel.filtros(), unico = (l: string[]) => (l.length === 1 ? l[0] : '');
      this.dados.set({ ...emBranco(), status: 'PENDENTE', classificacao: 'CARTEIRA', prog: d, prazo: fimDoMes(d), regiao: unico(f.regiao), tipo: unico(f.tipo),
        recurso: unico(f.recurso), prioridade: unico(f.prioridade), executor: unico(f.executor) || 'PROPRIO' });
    }
    this.progLivre = this.dados().prog;
  }
  /** Sugestões: valores já usados nesse campo. */
  sugestoes(c: Campo): string[] {
    let l = this.opcoes.get(c);
    if (!l) this.opcoes.set(c, (l = [...new Set(this.ordens.lista().map((r) => r[c]).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt-BR')).slice(0, 400)));
    return l;
  }
  opcoesDe(c: CampoForm): string[] { const v = this.ordem?.[c.nome]; return v && !c.opcoes!.includes(v) ? [v, ...c.opcoes!] : c.opcoes!; }
  obrigatorio(c: CampoForm): boolean { return !!c.obrigatorio && !(c.nome === 'prog' && (this.travada() || this.executada())); }

  mudar(campo: Campo, valor: string): void {
    const antes = this.travada();
    this.dados.update((d) => ({ ...d, [campo]: valor }));
    if (campo === 'prog') this.progLivre = valor;
    if (campo === 'status' || campo === 'prazo') {
      if (this.travada() && !antes) this.dados.update((d) => ({ ...d, prog: this.ordem?.prog || '' }));
      if (!this.travada() && antes) this.dados.update((d) => ({ ...d, prog: this.progLivre }));
    }
    const d = this.dados();
    if (campo === 'status' && this.executada() && !d.exec) this.dados.set({ ...d, exec: d.prog && d.prog <= HOJE ? d.prog : HOJE });
  }
  /** Devolve true quando gravou. */
  salvar(): boolean {
    if (this.acoes.bloqueado()) return false;
    const antiga = this.ordem;
    if (antiga && !this.ordens.obter(antiga.id)) { // salvar agora criaria uma cópia
      this.toast.mostrar('Nada foi salvo', `${antiga.os} foi excluída por outra pessoa.`, 'warn');
      return false;
    }
    const d = Object.fromEntries(Object.entries(this.dados()).map(([k, v]) => [k, String(v ?? '').trim()])) as DadosOrdem, ruins = new Set<Campo>();
    for (const c of SECOES.flatMap((s) => s.campos)) if (this.obrigatorio(c) && !d[c.nome]) ruins.add(c.nome);
    if (this.executada() && !d.exec) ruins.add('exec');
    this.invalidos.set(ruins);
    if (ruins.size) { this.toast.mostrar('Campos obrigatórios', 'Preencha os campos destacados.', 'warn'); return false; }
    // uma programação antiga não impede editar os outros campos
    const mudouData = !antiga || (['prog', 'prazo', 'status'] as const).some((c) => d[c] !== antiga[c]);
    const fora = mudouData ? foraDaJanela(d, d.prog) : '';
    if (fora) {
      this.invalidos.set(new Set(['prog']));
      this.toast.mostrar('Programação inválida', fora === 'passada' ? 'A data programada já passou.'
        : `Programe até ${fmtD(d.prazo < HOJE ? MES_ATE : d.prazo)}.`, 'warn');
      return false;
    }
    if (!this.ordens.naMinhaArea(d.regiao)) {
      this.invalidos.set(new Set(['regiao']));
      this.toast.mostrar('Fora da sua área', `A região ${d.regiao} não está na área do seu usuário.`, 'warn');
      return false;
    }
    if (d.status !== 'EXECUTADO') d.exec = '';
    const r = this.ordens.salvar(d, this.ordem?.id);
    this.toast.mostrar(this.ordem ? 'Ordem atualizada' : 'Ordem criada', `${r.os} · ${fmtD(diaDe(r))}`);
    return true;
  }
  /** O primeiro clique pede confirmação; o segundo exclui. */
  excluir(): boolean {
    if (!this.ordem || this.acoes.bloqueado()) return false;
    if (!this.confirmando()) { this.confirmando.set(true); return false; }
    this.ordens.excluir(this.ordem.id);
    this.toast.mostrar('Ordem excluída', this.ordem.os, 'danger');
    return true;
  }
}
