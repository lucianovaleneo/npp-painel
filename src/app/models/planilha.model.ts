// Linha da planilha <-> documento do banco <-> base em memória.
// Este arquivo também é carregado por scripts/firebase.mjs direto no Node: só pode ter "import type".
import type { BaseOS } from './base.model';

/** Uma linha da BASE_PCP_CARTEIRA como veio no arquivo, com os nomes de campo do painel. Tudo é texto; datas em AAAA-MM-DD. */
export type Linha = Record<string, string>;

export const COLUNAS = {
  os: 'OS_CORRECAO', classificacao: 'CLASSIFICACAO', executor: 'RECURSO_EXECUTOR', regiao: 'REGIAO', alim: 'ALIMENTADOR',
  chave: 'CH_DIRECIONADORA', placa: 'PLACA', prioridade: 'PRIORIDADE', desc: 'DEFEITO', qtd: 'QTD', icd: 'ICD', icdf: 'ICD_FORMAL',
  potdeslig: 'POT_DESLIGAMENTO', recurso: 'RECURSO', tipo: 'TIPO_DEFEITO', hh: 'HH_ASSOC', prazo: 'PRAZO', status: 'STATUS',
  sclick: 'STATUS_CLICK', vclick: 'VALID_EXEC_CLICK', contabpm: 'CONTABILIZA_PM', empresa: 'EMPRESA', plano: 'NOME_PLANO',
  turma: 'TURMA_EXECUTORA', ucs: 'UCS', classeucs: 'CLASE_UCS', recreal: 'RECURSO_REAL', planoqual: 'PLANO_QUALIDADE', escala: 'ESCALA',
};
// painel = '1': linha de um CSV exportado pelo painel; nela, pendente com data é programação de verdade (o modo de teste não vale)
const CAMPOS = [...Object.keys(COLUNAS), 'prog', 'exec', 'obs', 'painel'];
const TESTE = 'TESTE: status PENDENTE alterado para EXECUTADO (linha já tinha DATA_EXEC)';

export const mesDaLinha = (r: Linha) => (r['prazo'] || '').slice(0, 7);
export const contaNoTeste = (r: Linha) => !!r['prog'] && r['status'] === 'PENDENTE' && !r['painel'];

/** Linhas -> base em memória. teste = PENDENTE com DATA_EXEC conta como EXECUTADO. */
export function montarBase(linhas: Linha[], teste: boolean, info: { geradoEm: string; fonte: string }): BaseOS {
  const dic: string[] = [], index = new Map<string, number>(), cols: Record<string, number[]> = Object.fromEntries(CAMPOS.map((f) => [f, []]));
  let n = 0;
  for (const r of linhas) {
    const aj = teste && contaNoTeste(r);
    if (aj) n++;
    const status = aj ? 'EXECUTADO' : r['status'];
    const row: Linha = { ...r, status, exec: status === 'EXECUTADO' ? r['prog'] : '', obs: aj ? TESTE : r['obs'] };
    for (const f of CAMPOS) {
      const v = row[f] ?? '';
      let k = index.get(v);
      if (k === undefined) { k = dic.length; dic.push(v); index.set(v, k); }
      cols[f].push(k);
    }
  }
  return { ...info, aba: 'BASE_PCP_CARTEIRA', teste: teste ? `${n} pendentes com DATA_EXEC marcadas como executadas` : '', total: linhas.length, campos: CAMPOS, dic, cols };
}
/** Caminho de volta: as linhas como vieram da planilha, sem o efeito do modo de teste. */
export function linhasDaBase(b: BaseOS): Linha[] {
  return Array.from({ length: b.total }, (_, i) => {
    const r: Linha = {};
    for (const f of CAMPOS) if (f !== 'exec') r[f] = b.dic[b.cols[f]?.[i]] ?? '';
    return semTeste(r);
  });
}
export function semTeste(r: Linha): Linha { return (r['obs'] || '').startsWith('TESTE:') ? { ...r, status: 'PENDENTE', obs: '' } : r; }

// ---------- identificação ----------
function resumo(s: string): string { // cyrb53: 53 bits, suficiente para não repetir em dezenas de milhares de linhas
  let a = 0xdeadbeef, b = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}
/**
 * Nome do documento de cada linha: OS_PRAZO_resumo. Depende só do conteúdo (OS, prazo, defeito, alimentador, placa e chave),
 * por isso a mesma linha tem o mesmo nome em toda importação. Linhas idênticas são numeradas na ordem do arquivo.
 */
export function idsDasLinhas(n: number, valor: (campo: string, i: number) => string): string[] {
  const vistas = new Map<string, number>();
  return Array.from({ length: n }, (_, i) => {
    const k = ['os', 'prazo', 'desc', 'alim', 'placa', 'chave'].map((f) => valor(f, i)).join('\u0001'), x = vistas.get(k) || 0;
    vistas.set(k, x + 1);
    return `${valor('os', i).replace(/[^\w-]+/g, '-') || 'sem-os'}_${valor('prazo', i) || 'sem-prazo'}_${resumo(k + '\u0001' + x)}`;
  });
}
export const idsDe = (l: Linha[]) => idsDasLinhas(l.length, (f, i) => l[i][f] ?? '');
export const mesDoId = (id: string) => /_(\d{4}-\d{2})-\d{2}_[0-9a-z]+$/.exec(id)?.[1] || '';

/** Documento da coleção workOrders: as colunas da planilha, com os nomes da planilha, mais o mês do prazo. */
export function documentoDe(r: Linha): Record<string, string | boolean> {
  const d: Record<string, string | boolean> = { month: mesDaLinha(r) };
  for (const [f, c] of Object.entries(COLUNAS)) d[c] = r[f] ?? '';
  d['DATA_EXEC'] = r['prog'] ?? '';
  if (r['obs']) d['OBSERVACAO_PAINEL'] = r['obs'];
  if (r['painel']) d['fromPanel'] = true;
  return d;
}

// ---------- instalações ----------
// As 525 mil placas ficam como JSON compactado em poucos documentos; a placa diz em qual está.
export const PARTES_INSTALACOES = 64;
export function parteDaPlaca(placa: string): string {
  let h = 0;
  for (let i = 0; i < placa.length; i++) h = (h * 31 + placa.charCodeAt(i)) >>> 0;
  return String(h % PARTES_INSTALACOES).padStart(2, '0');
}
