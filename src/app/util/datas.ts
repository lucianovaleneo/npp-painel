// Datas são sempre texto AAAA-MM-DD: podem ser comparadas com < e >.
export const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
export const MESES_CURTOS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
export const SEMANA = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];

export const pad = (n: number | string) => String(n).padStart(2, '0');
export const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const lerIso = (s: string) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
export const somarDias = (s: string, n: number) => { const d = lerIso(s); d.setDate(d.getDate() + n); return iso(d); };
export const diasEntre = (a: string, b: string) => Math.round((lerIso(b).getTime() - lerIso(a).getTime()) / 864e5);
export const primeiroDia = (y: number, m: number) => iso(new Date(y, m, 1));
export const ultimoDia = (y: number, m: number) => iso(new Date(y, m + 1, 0));
export const fimDoMes = (s: string) => { const d = lerIso(s); return ultimoDia(d.getFullYear(), d.getMonth()); };
export const fmtD = (s?: string) => (s ? `${s.slice(8, 10)}/${s.slice(5, 7)}/${s.slice(0, 4)}` : '—');

// Calculado ao abrir: uma aba aberta depois da meia-noite fica com a data antiga até recarregar.
export const HOJE = iso(new Date());
export const MES_DE = HOJE.slice(0, 8) + '01';
export const MES_ATE = fimDoMes(HOJE);
export const MES_ATUAL = `${MESES[+HOJE.slice(5, 7) - 1]} de ${HOJE.slice(0, 4)}`;
export const agoraHora = () => { const d = new Date(); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
