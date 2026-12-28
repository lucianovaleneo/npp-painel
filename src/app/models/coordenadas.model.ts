import { Ordem } from './ordem.model';

export type Ponto = [lat: number, lng: number];
type Tabela = Record<string, Ponto>;
/** Uma placa pode ter um local ([lat, lng]) ou vários ([[lat, lng], …]): registros repetidos com coordenadas diferentes são mantidos. */
export type Instalacoes = Record<string, Ponto | Ponto[]>;
const comoLista = (v: Ponto | Ponto[] | undefined): Ponto[] => (!v ? [] : typeof v[0] === 'number' ? [v as Ponto] : (v as Ponto[]));
/**
 * Locais das OS da base em uso.
 * inst: lista de instalações, pela PLACA da OS (fonte principal). os/placa: aba BASE_EQM da planilha.
 * imp: arquivo importado pela tela do mapa; vence os demais.
 */
export interface Coordenadas { fonte?: string; os: Tabela; placa: Tabela; inst?: Instalacoes; imp?: { os: Tabela; placa: Tabela } }
export const semCoordenadas = (): Coordenadas => ({ os: {}, placa: {} });

/** possiveis: a placa tem vários locais e nada diz qual é o certo; todos aparecem, "a confirmar". */
export interface Local { ponto: Ponto; origem: 'placa' | 'os' | 'aprox'; possiveis?: Ponto[] }
export const pontosDe = (l: Local): Ponto[] => l.possiveis || [l.ponto];

function maisPerto(l: Ponto[], [lat, lng]: Ponto): Ponto {
  const k = Math.cos((lat * Math.PI) / 180), d = (p: Ponto) => Math.hypot(p[0] - lat, (p[1] - lng) * k);
  return l.reduce((a, b) => (d(b) < d(a) ? b : a));
}
/** Com vários locais para a placa, vale o mais perto da coordenada da própria OS (BASE_EQM); sem ela, todos são possíveis. */
export function localDe(r: Pick<Ordem, 'os' | 'placa'>, c: Coordenadas): Local | null {
  const exato = c.imp?.os[r.os], importada = r.placa ? c.imp?.placa[r.placa] : undefined, daOS = c.os[r.os];
  if (exato) return { ponto: exato, origem: 'os' };
  if (importada) return { ponto: importada, origem: 'placa' };
  const l = r.placa ? comoLista(c.inst?.[r.placa]) : [];
  if (l.length === 1) return { ponto: l[0], origem: 'placa' };
  if (l.length) return daOS ? { ponto: maisPerto(l, daOS), origem: 'placa' } : { ponto: l[0], origem: 'placa', possiveis: l };
  if (daOS) return { ponto: daOS, origem: 'os' };
  if (r.placa && c.placa[r.placa]) return { ponto: c.placa[r.placa], origem: 'aprox' };
  return null;
}

export interface LeituraCoordenadas { os: Tabela; placa: Tabela; lidos: number; fora: number; n: number }
/** Lê coordenadas em vários formatos: lista de objetos, { chave: {lat, lng} }, { chave: [lat, lng] }, { placas: {…} } ou GeoJSON. */
export function lerCoordenadas(json: unknown): LeituraCoordenadas {
  const N = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const LAT = ['latitude', 'lat', 'coordy', 'y'], LNG = ['longitude', 'long', 'lng', 'lon', 'coordx', 'x'];
  const OS = ['oscorrecao', 'os', 'ordem', 'ordemservico', 'ordemdeservico', 'numeroos', 'numos', 'nos'], PL = ['placa', 'refeletrica', 'poste'];
  const limpa = (s: unknown) => String(s ?? '').replace(/\s+/g, ' ').trim();
  const numero = (v: unknown) => (typeof v === 'number' ? v : /^\s*-?\d+([.,]\d+)?\s*$/.test(String(v ?? '')) ? parseFloat(String(v).replace(',', '.')) : NaN);
  const obj = (v: unknown): v is Record<string, any> => !!v && typeof v === 'object' && !Array.isArray(v);
  const out: LeituraCoordenadas = { os: {}, placa: {}, lidos: 0, fora: 0, n: 0 };
  const add = (os: string, placa: string, la: unknown, ln: unknown) => {
    out.lidos++;
    const lat = numero(la), lng = numero(ln);
    if (!(lat >= -34 && lat <= 6 && lng >= -75 && lng <= -28) || (!os && !placa)) { out.fora++; return; } // fora do Brasil ou sem chave
    const p: Ponto = [Math.round(lat * 1e6) / 1e6, Math.round(lng * 1e6) / 1e6];
    if (os) out.os[os] = p; else out.placa[placa] = p;
  };
  const objeto = (o: Record<string, any>, chave?: string) => {
    if (o['type'] === 'Feature') { const g = o['geometry']; if (g?.type === 'Point') objeto({ ...o['properties'], latitude: g.coordinates[1], longitude: g.coordinates[0] }, o['id']); return; }
    const m: Record<string, any> = {};
    for (const [k, v] of Object.entries(o)) m[N(k)] = v;
    const de = (ks: string[]) => { const k = ks.find((x) => m[x] !== undefined && m[x] !== null && m[x] !== ''); return k && m[k]; };
    let lat = de(LAT), lng = de(LNG);
    const par = de(['coordenadas', 'coordenada', 'coords', 'coord', 'localizacao', 'latlong', 'latlng']);
    if (lat === undefined && par) {
      if (Array.isArray(par)) [lat, lng] = par;
      else if (obj(par)) { const q: Record<string, any> = {}; for (const [k, v] of Object.entries(par)) q[N(k)] = v; lat = q[LAT.find((x) => x in q)!]; lng = q[LNG.find((x) => x in q)!]; }
      else { const q = String(par).match(/-?\d+\.\d+/g); if (q) [lat, lng] = q; }
    }
    add(limpa(de(OS) ?? chave), limpa(de(PL)), lat, lng);
  };
  const tabela = (t: Record<string, any>, tipo: 'os' | 'placa') => {
    for (const [k, p] of Object.entries(t)) if (Array.isArray(p)) add(tipo === 'os' ? limpa(k) : '', tipo === 'placa' ? limpa(k) : '', p[0], p[1]);
  };
  const andar = (v: unknown): void => {
    if (Array.isArray(v)) { v.forEach((o) => { if (obj(o)) objeto(o); }); return; }
    if (!obj(v)) return;
    if (v['type'] === 'FeatureCollection') { andar(v['features']); return; }
    if (obj(v['placas'])) { tabela(v['placas'], 'placa'); return; } // formato do instalacoes.json
    if (obj(v['os']) && obj(v['placa'])) { tabela(v['os'], 'os'); tabela(v['placa'], 'placa'); return; } // formato do próprio painel
    const ks = Object.keys(v), lista = ks.find((k) => Array.isArray(v[k]) && obj(v[k][0]));
    if (lista) { andar(v[lista]); return; }
    for (const k of ks) { if (Array.isArray(v[k])) add(limpa(k), '', v[k][0], v[k][1]); else if (obj(v[k])) objeto(v[k], k); }
  };
  andar(json);
  out.n = Object.keys(out.os).length + Object.keys(out.placa).length;
  return out;
}
