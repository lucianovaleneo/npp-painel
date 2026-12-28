import { semAcento } from '../util/formato';

/** Regional (coluna REGIAO) -> setor e superintendência. A planilha não traz essa ligação. */
export interface Regional { regional: string; setor: string; superintendencia: string }

export const SEM_SUPER = 'SEM SUPERINTENDÊNCIA';
export const SEM_SETOR = 'SEM SETOR';

// Tabela enviada pelo usuário; vale enquanto ninguém salvar outra em config/regionais
export const REGIONAIS_PADRAO: Regional[] = [
  ['CENTRO OESTE', 'IRECE,ITABERABA,JEQUIE,LIVRAMENTO DE NOSSA SENHORA,SEABRA'],
  ['OESTE', 'BARREIRAS,BOM JESUS DA LAPA,IBOTIRAMA,LUIS EDUARDO MAGALHAES,SANTA MARIA DA VITORIA'],
  ['SUDOESTE', 'BRUMADO,GUANAMBI,ITAPETINGA,VITORIA DA CONQUISTA'],
].flatMap(([setor, l]) => l.split(',').map((regional) => ({ regional, setor, superintendencia: 'OESTE SUDOESTE' })));

export const chaveRegional = (v: string) => semAcento(String(v || '')).trim().replace(/\s+/g, ' ').toUpperCase();
export const indiceRegionais = (l: Regional[]) => new Map(l.map((x) => [chaveRegional(x.regional), x]));

/** Confere e limpa a tabela antes de gravar. Linha sem superintendência e sem setor é descartada. */
export function validarRegionais(l: Regional[]): Regional[] {
  const limpa = (s: string) => s.trim().replace(/\s+/g, ' ').toUpperCase();
  const out = l.map((x) => ({ regional: limpa(x.regional), setor: limpa(x.setor), superintendencia: limpa(x.superintendencia) }))
    .filter((x) => x.superintendencia || x.setor);
  if (out.some((x) => !x.regional || !x.superintendencia)) throw new Error('Preencha a superintendência e a regional em todas as linhas.');
  const vistos = new Set<string>();
  for (const x of out) {
    const k = chaveRegional(x.regional);
    if (vistos.has(k)) throw new Error(`A regional ${x.regional} aparece mais de uma vez.`);
    vistos.add(k);
  }
  return out;
}
