import { HOJE } from '../util/datas';

export const CAMPOS_EDITAVEIS = ['os', 'classificacao', 'executor', 'regiao', 'alim', 'chave', 'placa', 'prioridade', 'desc', 'qtd',
  'icd', 'icdf', 'potdeslig', 'recurso', 'tipo', 'hh', 'prazo', 'prog', 'exec', 'status', 'sclick', 'vclick', 'contabpm',
  'empresa', 'plano', 'turma', 'ucs', 'classeucs', 'recreal', 'planoqual', 'escala', 'obs'] as const;
export type Campo = (typeof CAMPOS_EDITAVEIS)[number];
export type DadosOrdem = Record<Campo, string>;

/** Uma linha da BASE_PCP_CARTEIRA. É imutável: alterar gera outro objeto (ver OrdensService). */
export interface Ordem extends DadosOrdem {
  id: string;          // b<posição na base> ou u… (criada no painel)
  user: boolean;
  edited?: boolean;
  // calculados em derivar()
  serv: string;        // DEFEITO sem criticidade e quantidade
  crit: '' | 'ALTA' | 'MÉDIA' | 'BAIXA';
  superint: string;
  setor: string;
  busca: string;
}
export type Situacao = 'exec' | 'late' | 'pend';

export const executada = (r: Pick<Ordem, 'status'>) => r.status === 'EXECUTADO';
export const atrasada = (r: Pick<Ordem, 'status' | 'prazo'>) => !executada(r) && !!r.prazo && r.prazo < HOJE;
export const situacao = (r: Ordem): Situacao => (executada(r) ? 'exec' : atrasada(r) ? 'late' : 'pend');
export const NOME_SITUACAO: Record<Situacao, string> = { exec: 'Executada', pend: 'Pendente', late: 'Atrasada' };
/** Dia em que a OS aparece no calendário. */
export const diaDe = (r: Ordem) => (executada(r) ? r.exec || r.prog : r.prog);

export const emBranco = () => Object.fromEntries(CAMPOS_EDITAVEIS.map((f) => [f, ''])) as DadosOrdem;
export const dadosDe = (r: DadosOrdem) => Object.fromEntries(CAMPOS_EDITAVEIS.map((f) => [f, r[f]])) as DadosOrdem;

// "ÁRVORE > PODA MT > ALTO(A) = 3" -> serviço "ÁRVORE > PODA MT", criticidade "ALTA"
const CRIT: Record<string, Ordem['crit']> = { ALT: 'ALTA', 'MÉDI': 'MÉDIA', MEDI: 'MÉDIA', BAIX: 'BAIXA' };
export function separarDefeito(d: string): [string, Ordem['crit']] {
  const partes = String(d || '').split('>').map((x) => x.trim()).filter(Boolean);
  if (!partes.length) return ['Não informado', ''];
  const fim = partes[partes.length - 1].replace(/\s*=\s*[\d.,]+\s*$/, '');
  const m = fim.match(/^(ALT|MÉDI|MEDI|BAIX)[OA]?(\(A\))?$/i);
  let crit: Ordem['crit'] = '';
  if (m) { crit = CRIT[m[1].toUpperCase()] || ''; partes.pop(); } else partes[partes.length - 1] = fim;
  return [partes.join(' > ') || 'Não informado', crit];
}
export const textoDeBusca = (r: DadosOrdem) =>
  [r.os, r.alim, r.chave, r.placa, r.desc, r.turma, r.regiao, r.tipo, r.empresa, r.plano, r.classificacao, r.obs].join(' ').toLowerCase();

// Mesma ordem e nomes da planilha, para o CSV
export const COLUNAS_PLANILHA: [string, Campo | 'dataExec'][] = [
  ['RECURSO_EXECUTOR', 'executor'], ['CLASSIFICACAO', 'classificacao'], ['REGIAO', 'regiao'], ['ALIMENTADOR', 'alim'],
  ['CH_DIRECIONADORA', 'chave'], ['OS_CORRECAO', 'os'], ['PRIORIDADE', 'prioridade'], ['DEFEITO', 'desc'], ['QTD', 'qtd'],
  ['ICD', 'icd'], ['ICD_FORMAL', 'icdf'], ['POT_DESLIGAMENTO', 'potdeslig'], ['RECURSO', 'recurso'], ['TIPO_DEFEITO', 'tipo'],
  ['HH_ASSOC', 'hh'], ['PRAZO', 'prazo'], ['DATA_EXEC', 'dataExec'], ['STATUS', 'status'], ['STATUS_CLICK', 'sclick'],
  ['VALID_EXEC_CLICK', 'vclick'], ['CONTABILIZA_PM', 'contabpm'], ['EMPRESA', 'empresa'], ['NOME_PLANO', 'plano'],
  ['TURMA_EXECUTORA', 'turma'], ['UCS', 'ucs'], ['CLASE_UCS', 'classeucs'], ['RECURSO_REAL', 'recreal'],
  ['PLANO_QUALIDADE', 'planoqual'], ['ESCALA', 'escala'], ['PLACA', 'placa'], ['OBSERVACAO_PAINEL', 'obs'],
];

/** NOME e NOMEPD são a mesma turma. A linha mantém o que veio da planilha; o nome único vale nos agrupamentos. */
export const nomeDaTurma = (t: string) => t.replace(/(\d[A-Z]?)\s*PD$/i, '$1');
