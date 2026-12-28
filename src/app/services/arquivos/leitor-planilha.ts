// Leitura de XLSX e CSV no navegador, sem bibliotecas.
// O mapeamento de colunas está em models/planilha.model.ts. Ele e a limpeza se repetem em scripts/extrair_dados.py: mudou um, mude o outro.
import { COLUNAS, Linha, semTeste } from '../../models/planilha.model';
import { pad } from '../../util/datas';

export interface PlanilhaLida { rows: Linha[]; aba: string; fonte: string; avisos: string[] }

const SHEET = 'BASE_PCP_CARTEIRA';
// sem estas colunas o painel não funciona; as demais só geram aviso
const REQUIRED = ['OS_CORRECAO', 'REGIAO', 'ALIMENTADOR', 'DEFEITO', 'QTD', 'TIPO_DEFEITO', 'PRAZO', 'DATA_EXEC', 'STATUS'];
const NUMS = new Set(['QTD', 'ICD', 'HH_ASSOC', 'UCS']);
const EMPTY = new Set<string>(['\\N', 'nan', 'NaN', '-nan', '-NaN', 'NaT', 'None', 'NA', 'N/A', 'n/a', '#N/A', '#N/A N/A', '#NA', '<NA>', 'NULL', 'null',
  '1.#IND', '-1.#IND', '1.#QNAN', '-1.#QNAN']);

function clean(v: unknown): string {
  let s = String(v ?? '').trim();
  if (EMPTY.has(s) || s.startsWith('=')) return '';
  s = s.split(/\s+/).join(' ');
  return /^\d+\.0$/.test(s) ? s.slice(0, -2) : s;
}
/** Tira o apóstrofo que gerarCsv põe na frente de texto que o Excel leria como fórmula. */
const semGuarda = (s: string) => s.replace(/^'(?=[=+\-@])/, '');
function toDate(v: unknown): string {
  const s = clean(v);
  let m = s.match(/^(\d{4}-\d{2}-\d{2})/);
  if (m) return m[1];
  m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4}|\d{2})(\D|$)/); // dd/mm/aaaa
  if (m && +m[2] >= 1 && +m[2] <= 12 && +m[1] >= 1 && +m[1] <= 31) return `${m[3].length === 2 ? '20' + m[3] : m[3]}-${pad(m[2])}-${pad(m[1])}`;
  if (/^\d{5}(\.\d+)?$/.test(s)) return serial(+s, false);
  return '';
}
function serial(n: number, d1904: boolean): string {
  const d = new Date(Date.UTC(1899, 11, 30) + (Math.floor(n + 1e-9) + (d1904 ? 1462 : 0)) * 864e5);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

// ---------------- XLSX (zip + XML) ----------------
async function openZip(file: File) {
  const tailAt = Math.max(0, file.size - 66000);
  const tail = new DataView(await file.slice(tailAt).arrayBuffer());
  let p = tail.byteLength - 22;
  while (p >= 0 && tail.getUint32(p, true) !== 0x06054b50) p--;
  if (p < 0) throw new Error('O arquivo XLSX está incompleto ou corrompido.');
  const size = tail.getUint32(p + 12, true), off = tail.getUint32(p + 16, true);
  const buf = await file.slice(off, off + size).arrayBuffer();
  const dv = new DataView(buf), td = new TextDecoder(), entries = new Map<string, { method: number; csize: number; at: number }>();
  for (let i = 0; i + 46 <= dv.byteLength && dv.getUint32(i, true) === 0x02014b50;) {
    const nl = dv.getUint16(i + 28, true), xl = dv.getUint16(i + 30, true), cl = dv.getUint16(i + 32, true);
    entries.set(td.decode(new Uint8Array(buf, i + 46, nl)).replace(/\\/g, '/'),
      { method: dv.getUint16(i + 10, true), csize: dv.getUint32(i + 20, true), at: dv.getUint32(i + 42, true) });
    i += 46 + nl + xl + cl;
  }
  const stream = async (name: string): Promise<ReadableStream<string> | null> => {
    const e = entries.get(name);
    if (!e) return null;
    const h = new DataView(await file.slice(e.at, e.at + 30).arrayBuffer());
    const start = e.at + 30 + h.getUint16(26, true) + h.getUint16(28, true);
    const raw: ReadableStream<any> = file.slice(start, start + e.csize).stream();
    return (e.method === 8 ? raw.pipeThrough(new DecompressionStream('deflate-raw')) : raw).pipeThrough(new TextDecoderStream() as any);
  };
  const text = async (name: string): Promise<string> => {
    const s = await stream(name);
    if (!s) return '';
    const rd = s.getReader(), out: string[] = [];
    for (;;) { const { done, value } = await rd.read(); if (done) return out.join(''); out.push(value); }
  };
  return { stream, text };
}

const ENT: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const unxml = (s: string) => (s.includes('&') ? s.replace(/&(#x[\da-f]+|#\d+|\w+);/gi, (m, e: string) =>
  (e[0] === '#' ? String.fromCodePoint(/^#x/i.test(e) ? parseInt(e.slice(2), 16) : +e.slice(1)) : ENT[e] ?? m)) : s)
  .replace(/_x([\da-fA-F]{4})_/g, (_, h: string) => String.fromCharCode(parseInt(h, 16)));
const attr = (tag: string, name: string) => { const m = tag.match(new RegExp(`(?:^|\\s)${name}="([^"]*)"`)); return m ? unxml(m[1]) : ''; };
const texts = (xml: string) => { let out = ''; for (const m of xml.replace(/<rPh[\s\S]*?<\/rPh>/g, '').matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)) out += m[1]; return unxml(out); };
const colIdx = (ref: string) => { let n = 0; for (let i = 0; i < ref.length; i++) { const c = ref.charCodeAt(i); if (c < 65) break; n = n * 26 + c - 64; } return n - 1; };

type Celula = string | undefined;
type Progresso = (texto: string) => void;
async function readXlsx(file: File, progress: Progresso) {
  const zip = await openZip(file);
  const wb = await zip.text('xl/workbook.xml');
  if (!wb) throw new Error('Este arquivo não é uma planilha XLSX válida.');
  const sheets = [...wb.matchAll(/<sheet\s[^>]*>/g)].map(([t]) => ({ name: attr(t, 'name'), rid: attr(t, 'r:id') }));
  const sh = sheets.find((s) => s.name.trim().toUpperCase() === SHEET) || (sheets.length === 1 ? sheets[0] : null);
  if (!sh) throw new Error(`A aba ${SHEET} não existe neste arquivo. Abas encontradas: ${sheets.map((s) => s.name).join(', ')}.`);
  const d1904 = /<workbookPr[^>]*date1904="(1|true)"/.test(wb);
  const rel = [...(await zip.text('xl/_rels/workbook.xml.rels')).matchAll(/<Relationship\s[^>]*>/g)].find(([t]) => attr(t, 'Id') === sh.rid);
  const target = rel ? attr(rel[0], 'Target') : '';
  const path = target.startsWith('/') ? target.slice(1) : 'xl/' + target;

  // estilos de célula que representam data
  const st = await zip.text('xl/styles.xml');
  const custom = new Map([...st.matchAll(/<numFmt\s[^>]*>/g)].map(([t]) => [+attr(t, 'numFmtId'), attr(t, 'formatCode')]));
  const isDateFmt = (id: number) => (id >= 14 && id <= 17) || id === 22 || (custom.has(id) && /[dy]/i.test(custom.get(id)!.replace(/"[^"]*"|\[[^\]]*\]|\\./g, '')));
  const xfs = (st.match(/<cellXfs[\s\S]*?<\/cellXfs>/) || [''])[0];
  const dateStyle = [...xfs.matchAll(/<xf\s[^>]*>/g)].map(([t]) => isDateFmt(+attr(t, 'numFmtId')));

  progress('Lendo textos da planilha…');
  const strings = [...(await zip.text('xl/sharedStrings.xml')).matchAll(/<si>([\s\S]*?)<\/si>|<si\/>/g)].map((m) => texts(m[1] || ''));

  const cellRe = /<c(\s[^>]*?)?(?:\/>|>([\s\S]*?)<\/c>)/g;
  const parseRow = (xml: string) => {
    const row: Celula[] = []; let next = 0;
    for (const m of xml.matchAll(cellRe)) {
      const a = m[1] || '', ref = attr(a, 'r'), i = ref ? colIdx(ref) : next;
      next = i + 1;
      if (!m[2]) continue;
      const t = attr(a, 't');
      if (t === 'inlineStr') { row[i] = texts(m[2]); continue; }
      const v = m[2].match(/<v(?:\s[^>]*)?>([\s\S]*?)<\/v>/);
      if (!v || t === 'e') continue;
      if (t === 's') row[i] = strings[+v[1]] ?? '';
      else if (t === 'str' || t === 'd') row[i] = unxml(v[1]);
      else if (t === 'b') row[i] = v[1] === '1' ? 'True' : 'False';
      else row[i] = dateStyle[+attr(a, 's')] ? serial(+v[1], d1904) : String(Number(v[1]));
    }
    return row;
  };
  const stream = await zip.stream(path);
  if (!stream) throw new Error(`Não foi possível ler a aba ${sh.name}.`);
  const rd = stream.getReader(), rows: Celula[][] = [];
  let buf = '', last = 0;
  for (;;) {
    const { done, value } = await rd.read();
    if (value) buf += value;
    if (!done && buf.length < 1 << 20) continue;
    const end = buf.lastIndexOf('</row>');
    if (end >= 0) {
      for (const m of buf.slice(0, end + 6).matchAll(/<row(?:\s[^>]*?)?(?:\/>|>([\s\S]*?)<\/row>)/g)) if (m[1]) rows.push(parseRow(m[1]));
      buf = buf.slice(end + 6);
      if (rows.length - last > 2000) { last = rows.length; progress(`${rows.length.toLocaleString('pt-BR')} linhas lidas…`); await new Promise((r) => { setTimeout(r); }); }
    }
    if (done) break;
  }
  return { rows, aba: sh.name };
}

// ---------------- CSV ----------------
async function readCsv(file: File) {
  const buf = new Uint8Array(await file.arrayBuffer());
  let txt: string;
  if ((buf[0] === 0xff && buf[1] === 0xfe) || (buf[0] === 0xfe && buf[1] === 0xff)) txt = new TextDecoder(buf[0] === 0xff ? 'utf-16le' : 'utf-16be').decode(buf);
  else try { txt = new TextDecoder('utf-8', { fatal: true }).decode(buf); } catch { txt = new TextDecoder('windows-1252').decode(buf); }
  txt = txt.replace(/^\uFEFF/, '');
  let sep = '';
  const decl = txt.match(/^"?sep=(.)"?\r?\n/i);
  if (decl) { sep = decl[1]; txt = txt.slice(decl[0].length); }
  if (!sep) {
    const head = txt.slice(0, (txt.search(/[\r\n]/) + 1 || txt.length + 1) - 1);
    sep = [';', '\t', ',', '|'].map((s): [string, number] => [s, head.split(s).length]).sort((a, b) => b[1] - a[1])[0][0];
  }
  const rows: Celula[][] = []; let row: string[] = [], i = 0;
  const n = txt.length;
  const endRow = () => { if (row.some((c) => c !== '')) rows.push(row); row = []; };
  while (i < n) {
    let cell = '';
    if (txt[i] === '"') {
      for (i++; i < n;) {
        const q = txt.indexOf('"', i);
        if (q < 0) { cell += txt.slice(i); i = n; break; }
        cell += txt.slice(i, q); i = q + 1;
        if (txt[i] === '"') { cell += '"'; i++; } else break;
      }
    }
    let j = i;
    while (j < n && txt[j] !== sep && txt[j] !== '\n' && txt[j] !== '\r') j++;
    row.push(cell + txt.slice(i, j));
    i = j;
    if (txt[i] === sep) { i++; if (i === n) row.push(''); continue; }
    if (txt[i] === '\r') i++;
    if (txt[i] === '\n') i++;
    endRow();
  }
  if (row.length) endRow();
  return { rows, aba: 'CSV' };
}

// ---------------- arquivo -> linhas do painel ----------------
export async function lerPlanilha(file: File, progress: Progresso = () => {}): Promise<PlanilhaLida> {
  const sig = new Uint8Array(await file.slice(0, 4).arrayBuffer());
  const zip = sig[0] === 0x50 && sig[1] === 0x4b;
  if (sig[0] === 0xd0 && sig[1] === 0xcf) throw new Error('Arquivo .xls antigo ou protegido por senha. Salve como .xlsx sem senha e tente de novo.');
  if (!zip && !/\.(csv|txt)$/i.test(file.name)) throw new Error('Formato não reconhecido. Selecione um arquivo .xlsx ou .csv.');
  progress('Abrindo arquivo…');
  const { rows: raw, aba } = zip ? await readXlsx(file, progress) : await readCsv(file);
  const at = raw.findIndex((r) => r.some((c) => clean(c)));
  const head = (raw[at] || []).map((h) => clean(h).toUpperCase());
  const pega = (r: Celula[], i: number) => (i < 0 ? '' : r[i]);
  const idx = (c: string) => head.indexOf(c);
  const falta = REQUIRED.filter((c) => idx(c) < 0);
  if (falta.length) throw new Error(`Colunas obrigatórias que não estão no arquivo: ${falta.join(', ')}.`);
  const avisos = Object.values(COLUNAS).filter((c) => idx(c) < 0);
  const map = Object.entries(COLUNAS).map(([f, c]): [string, string, number] => [f, c, idx(c)]);
  const iExec = idx('DATA_EXEC'), iObs = idx('OBSERVACAO_PAINEL');
  const rows: Linha[] = [];
  for (const r of raw.slice(at + 1)) {
    if (!r.some((c) => clean(c))) continue;
    const o: Linha = {};
    for (const [f, c, i] of map) {
      let v = f === 'prazo' ? toDate(pega(r, i)) : clean(pega(r, i));
      if (!zip && NUMS.has(c) && v.includes(',')) v = v.replace(/\./g, '').replace(',', '.'); // 1.234,5 -> 1234.5
      o[f] = zip ? v : semGuarda(v);
    }
    o.status = o.status.toUpperCase() || 'PENDENTE';
    o.prog = toDate(r[iExec]);
    o.obs = iObs < 0 ? '' : zip ? clean(r[iObs]) : semGuarda(clean(r[iObs]));
    // linha marcada pelo modo de teste volta a ser uma linha comum da planilha
    if (iObs >= 0 && !o.obs.startsWith('TESTE:')) o.painel = '1';
    rows.push(semTeste(o));
  }
  if (!rows.length) throw new Error('O arquivo não tem nenhuma ordem de serviço.');
  if (!rows.some((r) => r.prazo)) throw new Error('Nenhuma data válida na coluna PRAZO. Use dd/mm/aaaa ou aaaa-mm-dd.');
  return { rows, aba, fonte: file.name, avisos };
}
