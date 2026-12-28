// Gera XLSX (zip sem compressão), CSV e KML no navegador, sem bibliotecas.
import { Situacao } from '../../models/ordem.model';

export type Valor = string | number;
export interface PontoKml { nome: string; linhas: string[]; lat: number; lng: number; cor: Situacao }
export interface PastaKml { nome: string; pontos: PontoKml[] }
const ESC: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };

const enc = new TextEncoder();
const TAB = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
const crc = (u: Uint8Array) => { let c = 0xffffffff; for (const b of u) c = TAB[(c ^ b) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
function zip(files: [string, string][]) {
  const parts: BlobPart[] = [], dir: BlobPart[] = []; let at = 0, dl = 0;
  const head = (sig: number, size: number, name: Uint8Array, u: Uint8Array, c: number, extra: boolean) => {
    const v = new DataView(new ArrayBuffer(size)), o = extra ? 2 : 0;
    v.setUint32(0, sig, true); if (extra) v.setUint16(4, 20, true);
    v.setUint16(4 + o, 20, true); v.setUint16(6 + o, 0x800, true); v.setUint16(12 + o, 0x21, true); // 01/01/1980
    v.setUint32(14 + o, c, true); v.setUint32(18 + o, u.length, true); v.setUint32(22 + o, u.length, true); v.setUint16(26 + o, name.length, true);
    if (extra) v.setUint32(42, at, true);
    return new Uint8Array(v.buffer);
  };
  for (const [n, txt] of files) {
    const name = enc.encode(n), u = enc.encode(txt), c = crc(u);
    const l = head(0x04034b50, 30, name, u, c, false), d = head(0x02014b50, 46, name, u, c, true);
    parts.push(l, name, u); dir.push(d, name);
    at += 30 + name.length + u.length; dl += 46 + name.length;
  }
  const e = new DataView(new ArrayBuffer(22));
  e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, dl, true); e.setUint32(16, at, true);
  return new Blob([...parts, ...dir, new Uint8Array(e.buffer)], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}
const x = (s: unknown) => String(s ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/[&<>"]/g, (c) => ESC[c]);
const col = (i: number): string => (i >= 26 ? col(Math.floor(i / 26) - 1) : '') + String.fromCharCode(65 + (i % 26));
// números entram como número; o resto como texto
export function gerarXlsx(sheet: string, head: string[], rows: Valor[][]): Blob {
  const X = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n', NS = 'http://schemas.openxmlformats.org/';
  const w = head.map((h, i) => Math.min(60, Math.max(h.length + 4, ...rows.map((r) => String(r[i] ?? '').length + 2))));
  const cell = (v: Valor, r: number, c: number, s?: number) => (typeof v === 'number' && Number.isFinite(v) ? `<c r="${col(c)}${r}"><v>${v}</v></c>`
    : v === '' || v == null ? '' : `<c r="${col(c)}${r}" t="inlineStr"${s ? ` s="${s}"` : ''}><is><t xml:space="preserve">${x(v)}</t></is></c>`);
  const ref = `A1:${col(head.length - 1)}${rows.length + 1}`;
  return zip([
    ['[Content_Types].xml', `${X}<Types xmlns="${NS}package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`],
    ['_rels/.rels', `${X}<Relationships xmlns="${NS}package/2006/relationships"><Relationship Id="rId1" Type="${NS}officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ['xl/workbook.xml', `${X}<workbook xmlns="${NS}spreadsheetml/2006/main" xmlns:r="${NS}officeDocument/2006/relationships"><sheets><sheet name="${x(sheet.replace(/[\\/?*[\]:]/g, ' ').slice(0, 31))}" sheetId="1" r:id="rId1"/></sheets></workbook>`],
    ['xl/_rels/workbook.xml.rels', `${X}<Relationships xmlns="${NS}package/2006/relationships"><Relationship Id="rId1" Type="${NS}officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${NS}officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`],
    ['xl/styles.xml', `${X}<styleSheet xmlns="${NS}spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF00843D"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`],
    ['xl/worksheets/sheet1.xml', `${X}<worksheet xmlns="${NS}spreadsheetml/2006/main"><dimension ref="${ref}"/><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${w.map((v, i) => `<col min="${i + 1}" max="${i + 1}" width="${v}" customWidth="1"/>`).join('')}</cols><sheetData><row r="1">${head.map((h, c) => cell(h, 1, c, 1)).join('')}</row>${rows.map((r, i) => `<row r="${i + 2}">${r.map((v, c) => cell(v, i + 2, c)).join('')}</row>`).join('')}</sheetData><autoFilter ref="${ref}"/></worksheet>`],
  ]);
}
// texto começado por = + - @ seria executado como fórmula pelo Excel; número com sinal continua número
const semFormula = (s: string) => (/^[=+\-@\t\r]/.test(s) && !/^[+-]?\d+([.,]\d+)?$/.test(s) ? `'${s}` : s);
export const gerarCsv = (head: string[], rows: Valor[][]) => new Blob(['\uFEFF' + [head, ...rows].map((r) => r.map((v) => `"${(typeof v === 'number' ? String(v).replace('.', ',') : semFormula(String(v ?? ''))).replace(/"/g, '""')}"`).join(';')).join('\r\n')], { type: 'text/csv;charset=utf-8' });
// KML 2.2
const COR_KML: Record<Situacao, string> = { exec: 'ff3d8400', pend: 'ff1aa2e0', late: 'ff3d26d7' }; // aabbggrr
export function gerarKml(titulo: string, pastas: PastaKml[]): Blob {
  const estilo = (k: string) => `<Style id="${k}"><IconStyle><color>${COR_KML[k as Situacao]}</color><scale>1.1</scale><Icon><href>http://maps.google.com/mapfiles/kml/paddle/wht-blank.png</href></Icon><hotSpot x="0.5" y="0" xunits="fraction" yunits="fraction"/></IconStyle><LabelStyle><scale>0.8</scale></LabelStyle></Style>`;
  const ponto = (p: PontoKml) => `<Placemark><name>${x(p.nome)}</name><description>${x(p.linhas.join('\n'))}</description><styleUrl>#${p.cor}</styleUrl><Point><coordinates>${p.lng},${p.lat},0</coordinates></Point></Placemark>`;
  return new Blob([`<?xml version="1.0" encoding="UTF-8"?>\n<kml xmlns="http://www.opengis.net/kml/2.2"><Document><name>${x(titulo)}</name>${Object.keys(COR_KML).map(estilo).join('')}${pastas.map((f) => `\n<Folder><name>${x(f.nome)}</name>${f.pontos.map(ponto).join('\n')}</Folder>`).join('')}\n</Document></kml>\n`], { type: 'application/vnd.google-earth.kml+xml' });
}
