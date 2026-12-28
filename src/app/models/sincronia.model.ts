// Ajustes do painel <-> um item (JSON) por OS, agrupados em poucos documentos por mês de prazo (coleção adjustments).
import { Ajustes } from './base.model';
import { mesDoId } from './planilha.model';

interface Item { edit?: Ajustes['edits'][string]; created?: Ajustes['created'][number]; deleted?: boolean; redist?: Ajustes['redist'][string] }
export type Mudanca = [id: string, json: string | null]; // null = o ajuste deixou de existir
export type MudancasRemotas = Map<string, string | null>;
const POR_MES = 8;

export function itensDe(aj: Ajustes): Map<string, string> {
  const m = new Map<string, Item>();
  const de = (id: string) => { let v = m.get(id); if (!v) m.set(id, (v = {})); return v; };
  for (const [id, e] of Object.entries(aj.edits)) de(id).edit = e;
  for (const c of aj.created) de(c.id).created = c;
  for (const id of aj.deleted) de(id).deleted = true;
  for (const [id, r] of Object.entries(aj.redist)) de(id).redist = r;
  return new Map([...m].map(([id, v]) => [id, JSON.stringify({ edit: v.edit, created: v.created, deleted: v.deleted, redist: v.redist })]));
}
/** Aplica o que veio do banco em `aj` e registra em `enviado`. */
export function aplicarItens(aj: Ajustes, itens: MudancasRemotas, enviado: Map<string, string>): void {
  aj.created = aj.created.filter((c) => !itens.has(c.id));
  aj.deleted = aj.deleted.filter((id) => !itens.has(id));
  for (const [id, j] of itens) {
    delete aj.edits[id]; delete aj.redist[id];
    if (!j) { enviado.delete(id); continue; }
    const v = JSON.parse(j) as Item;
    if (v.edit) aj.edits[id] = v.edit;
    if (v.created) aj.created.push(v.created);
    if (v.deleted) aj.deleted.push(id);
    if (v.redist) aj.redist[id] = v.redist;
    enviado.set(id, j);
  }
}
export function diferenca(aj: Ajustes, enviado: Map<string, string>): Mudanca[] {
  const a = itensDe(aj), out: Mudanca[] = [];
  for (const [id, j] of a) if (enviado.get(id) !== j) out.push([id, j]);
  for (const id of enviado.keys()) if (!a.has(id)) out.push([id, null]);
  return out;
}
const soma = (id: string) => [...id].reduce((a, c) => a + c.charCodeAt(0), 0);
/** Documento onde fica o ajuste: AAAA-MM_0 a _7 para as OS da planilha, u0 a u19 para as criadas no painel. */
export const grupoDe = (id: string) => (mesDoId(id) ? `${mesDoId(id)}_${soma(id) % POR_MES}` : 'u' + (soma(id) % 20));
export function porGrupo(itens: Mudanca[], apagar: unknown): Map<string, Record<string, unknown>> {
  const m = new Map<string, Record<string, unknown>>();
  for (const [id, j] of itens) { const g = grupoDe(id); if (!m.has(g)) m.set(g, {}); m.get(g)![id] = j ?? apagar; }
  return m;
}
/** Linha do histórico: o que mudou em uma OS. */
export function resumoDaMudanca(id: string, antes: string | undefined, depois: string | null): Record<string, unknown> {
  const a: Item = antes ? JSON.parse(antes) : {}, d: Item = depois ? JSON.parse(depois) : {};
  const x = (a.edit || a.created || {}) as Record<string, string>, y = (d.edit || d.created || {}) as Record<string, string>, campos: Record<string, [string, string]> = {};
  if (antes && depois) for (const k of new Set([...Object.keys(x), ...Object.keys(y)])) if (x[k] !== y[k]) campos[k] = [x[k] ?? '', y[k] ?? ''];
  const acao = d.deleted ? 'excluida' : !depois ? 'desfeita' : d.created && !antes ? 'criada' : 'alterada';
  return { id, os: y['os'] || x['os'] || '', acao, ...(antes && depois ? { campos } : { prog: y['prog'] || '', status: y['status'] || '' }) };
}
