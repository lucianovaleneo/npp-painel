const nf = new Intl.NumberFormat('pt-BR');
const nf1 = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 });

export const num = (v: unknown) => { const n = parseFloat(String(v ?? '').replace(',', '.')); return Number.isFinite(n) ? n : 0; };
export const fmtN = (n: number) => nf.format(n);
export const fmtQ = (n: number) => nf1.format(n);
export const fmtH = (n: number) => (n >= 100 ? fmtN(Math.round(n)) : fmtQ(n)) + ' h';
export const fmtCompacto = (n: number) => (n >= 10000 ? (n / 1000).toFixed(1).replace('.', ',') + 'k' : fmtN(n));
export const fmtPct = (n: number) => n.toLocaleString('pt-BR') + '%';
export const pct1 = (a: number, b: number) => (b ? Math.round((a / b) * 1000) / 10 : 0);
export const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
export const semAcento = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
export const plural = (n: number, um: string, varios: string) => `${fmtN(n)} ${n === 1 ? um : varios}`;
export const plOS = (n: number) => `${fmtN(n)} OS`;
export const NI = 'Não informado';

export function adiar<A extends unknown[]>(fn: (...a: A) => void, ms: number) {
  let t: ReturnType<typeof setTimeout>;
  return (...a: A) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); };
}
export function baixar(blob: Blob, nome: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = nome;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}
