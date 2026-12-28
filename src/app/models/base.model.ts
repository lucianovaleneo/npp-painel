import { CAMPOS_EDITAVEIS, Campo, DadosOrdem, Ordem, separarDefeito, textoDeBusca } from './ordem.model';
import { idsDasLinhas } from './planilha.model';
import { Regional, SEM_SETOR, SEM_SUPER, chaveRegional } from './regionais.model';

/** Base compacta: valor da linha i no campo f = dic[cols[f][i]]. */
export interface BaseOS {
  geradoEm: string; fonte: string; aba?: string; teste?: string; total: number;
  campos: string[]; dic: string[]; cols: Record<string, number[]>;
}
export interface Redistribuicao { de: string; para: string }
/** Tudo o que foi mudado no painel, sem tocar na base. */
export interface Ajustes {
  edits: Record<string, DadosOrdem>;
  created: (DadosOrdem & { id: string })[];
  deleted: string[];
  redist: Record<string, Redistribuicao>;
}
export const semAjustes = (): Ajustes => ({ edits: {}, created: [], deleted: [], redist: {} });
const naLinha = (b: BaseOS, f: string, i: number) => b.dic[b.cols[f]?.[i]] ?? '';

const indices = new WeakMap<BaseOS, { ids: string[]; pos: Map<string, number> }>();
function indiceDe(b: BaseOS) {
  let x = indices.get(b);
  if (!x) { const ids = idsDasLinhas(b.total, (f, i) => naLinha(b, f, i)); indices.set(b, (x = { ids, pos: new Map(ids.map((id, i) => [id, i])) })); }
  return x;
}
export const estaNaBase = (b: BaseOS, id: string) => indiceDe(b).pos.has(id);
/** O que a planilha traz para a OS `id` no campo f ('' se ela não está na base). */
export const valorNaBase = (b: BaseOS, f: string, id: string) => naLinha(b, f, indiceDe(b).pos.get(id) ?? -1);

export function derivar(r: DadosOrdem & { id: string; user: boolean; edited?: boolean }, regionais: Map<string, Regional>): Ordem {
  const [serv, crit] = separarDefeito(r.desc), reg = regionais.get(chaveRegional(r.regiao));
  return { ...r, serv, crit, superint: reg?.superintendencia || SEM_SUPER, setor: reg?.setor || SEM_SETOR, busca: textoDeBusca(r) };
}

export function montarOrdens(b: BaseOS, aj: Ajustes, regionais: Map<string, Regional>): Map<string, Ordem> {
  const fora = new Set(aj.deleted), out = new Map<string, Ordem>();
  // as derivações se repetem muito entre linhas: guarda por texto
  const defeitos = new Map<string, ReturnType<typeof separarDefeito>>(), regs = new Map<string, [string, string]>();
  const { ids } = indiceDe(b);
  for (let i = 0; i < b.total; i++) {
    const id = ids[i];
    if (fora.has(id)) continue;
    const r = { id, user: false } as Ordem;
    for (const f of b.campos) r[f as Campo] = b.dic[b.cols[f][i]];
    const patch = aj.edits[id];
    if (patch) { Object.assign(r, patch); r.edited = true; }
    let d = defeitos.get(r.desc); if (!d) defeitos.set(r.desc, (d = separarDefeito(r.desc)));
    let g = regs.get(r.regiao);
    if (!g) { const x = regionais.get(chaveRegional(r.regiao)); regs.set(r.regiao, (g = [x?.superintendencia || SEM_SUPER, x?.setor || SEM_SETOR])); }
    [r.serv, r.crit] = d; [r.superint, r.setor] = g; r.busca = textoDeBusca(r);
    out.set(id, r);
  }
  for (const c of aj.created) out.set(c.id, derivar({ ...c, user: true }, regionais));
  return out;
}

export interface ResumoMigracao { mantidos: number; atualizados: number; perdidos: number }
/**
 * Leva os ajustes do painel para a base nova. A OS é a mesma quando o id é o mesmo (OS, prazo, defeito, alimentador, placa e chave);
 * se a planilha mudou algum desses campos, vale OS + prazo, desde que só exista uma linha assim em cada base.
 * Só o que foi mudado no painel é reaplicado; se o arquivo novo também mudou o campo, vale o arquivo.
 */
export function migrarAjustes(de: BaseOS, para: BaseOS, aj: Ajustes): [Ajustes, ResumoMigracao] {
  const em = valorNaBase, curta = (b: BaseOS, id: string) => em(b, 'os', id) + '\u0001' + em(b, 'prazo', id);
  const unicas = (b: BaseOS) => { const m = new Map<string, string | null>(); for (const id of indiceDe(b).ids) { const k = curta(b, id); m.set(k, m.has(k) ? null : id); } return m; };
  let antes: Map<string, string | null> | undefined, depois: Map<string, string | null> | undefined;
  const alvo = (id: string): string | null => {
    if (estaNaBase(para, id)) return id;
    if (!estaNaBase(de, id)) return null;
    antes ??= unicas(de); depois ??= unicas(para);
    const k = curta(de, id), novo = antes.get(k) === id ? depois.get(k) : null;
    return novo && !estaNaBase(de, novo) ? novo : null;
  };
  const out: Ajustes = semAjustes(), st = { mantidos: 0, atualizados: 0, perdidos: 0 };
  for (const [id, e] of Object.entries(aj.edits)) {
    const mudou = CAMPOS_EDITAVEIS.filter((f) => (e[f] ?? '') !== em(de, f, id));
    if (!mudou.length) continue;
    const j = alvo(id);
    if (!j) { st.perdidos++; continue; }
    const fica = mudou.filter((f) => em(para, f, j) === em(de, f, id));
    if (!fica.length) { st.atualizados++; continue; }
    out.edits[j] = { ...Object.fromEntries(CAMPOS_EDITAVEIS.map((f) => [f, em(para, f, j)])), ...Object.fromEntries(fica.map((f) => [f, e[f]])) } as DadosOrdem;
    if (aj.redist[id] && fica.includes('prog')) out.redist[j] = aj.redist[id];
    st.mantidos++;
  }
  for (const id of aj.deleted) { const j = alvo(id); if (j) out.deleted.push(j); }
  // OS criada no painel que já veio no arquivo (ex.: CSV exportado daqui) não é duplicada
  const simples = (g: (f: Campo) => string) => (['os', 'prazo', 'desc', 'alim'] as Campo[]).map(g).join('\u0001');
  const naBase = new Set(aj.created.length ? indiceDe(para).ids.map((id) => simples((f) => em(para, f, id))) : []);
  for (const c of aj.created) {
    if (naBase.has(simples((f) => c[f] ?? ''))) { st.atualizados++; continue; }
    out.created.push(c);
    if (aj.redist[c.id]) out.redist[c.id] = aj.redist[c.id];
    st.mantidos++;
  }
  return [out, st];
}
