// Mapa em canvas, sem biblioteca. Fundo: OpenStreetMap; só as imagens da área vista são pedidas, nenhum dado de OS sai do navegador.
type Sit = 'late' | 'pend' | 'exec';
interface XY { x: number; y: number }
/** Ponto desenhado: posição projetada + o que veio do controller (`i` = posição dele na lista). */
export interface Marca extends XY { n: Record<Sit, number>; sel: boolean; arrasta: boolean; i: number; incertas: [id: string, sit: Sit][] }
interface GrupoTela extends XY { pts: Marca[]; n: Record<Sit, number>; t: number; r: number; vistas?: Set<string> }
interface Acao extends XY { g: GrupoTela | null; leva: Marca[] | null; c0: XY; modo: 'area' | 'levar' | 'mover'; somar: boolean; andou: boolean }
type Quadro = HTMLImageElement & { falhou?: boolean };
export type FaseArraste = 'solta' | 'cancela' | null;
export interface EventosMapa {
  aoClicar(p: Marca | null, somar: boolean): void;
  aoSelecionar(ps: Marca[], somar: boolean): void;
  aoArrastar(ps: Marca[], x: number, y: number, fase: FaseArraste): void;
}

const T = 256, ZMIN = 5, ZMAX = 19, GRUPO = 58, SITS: Sit[] = ['late', 'pend', 'exec'];
const COR: Record<Sit, string> = { exec: '#00843D', pend: '#E0A21A', late: '#D7263D' };
export const px = (lng: number) => (lng + 180) / 360;
export const py = (lat: number) => { const s = Math.sin((lat * Math.PI) / 180); return 0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI); };
const lim = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const fmt = (n: number) => (n >= 10000 ? Math.round(n / 1000) + 'k' : n >= 1000 ? (n / 1000).toFixed(1).replace('.', ',') + 'k' : String(n));

export function criarMapa(cv: HTMLCanvasElement, rect: HTMLElement, ev: EventosMapa) {
  const cx = cv.getContext('2d')!;
  let W = 0, H = 0, z = 8, c: XY = { x: px(-41.5), y: py(-14.4) }, pontos: Marca[] = [], grupos: GrupoTela[] = [], gz: number | null = null, area = false, pedido = 0;
  const tiles = new Map<string, Quadro>();

  const esc = () => T * 2 ** z;
  const tela = (p: XY): [number, number] => [(p.x - c.x) * esc() + W / 2, (p.y - c.y) * esc() + H / 2];
  const mundo = (x: number, y: number): XY => ({ x: (x - W / 2) / esc() + c.x, y: (y - H / 2) / esc() + c.y });
  const pintar = () => { if (!pedido) pedido = requestAnimationFrame(() => { pedido = 0; desenhar(); }); };

  function tile(tz: number, x: number, y: number): Quadro {
    const k = `${tz}/${x}/${y}`;
    const t = tiles.get(k);
    if (t) { tiles.delete(k); tiles.set(k, t); return t; }
    const q: Quadro = new Image();
    q.onload = pintar; q.onerror = () => { q.falhou = true; };
    q.src = `https://tile.openstreetmap.org/${k}.png`;
    tiles.set(k, q);
    if (tiles.size > 400) tiles.delete(tiles.keys().next().value!);
    return q;
  }
  function agrupar() {
    const g0 = Math.round(z * 2) / 2;
    if (gz === g0) return;
    gz = g0;
    const m = new Map<string | Marca, GrupoTela>(), s = (T * 2 ** g0) / GRUPO, junta = g0 < 16;
    for (const p of pontos) {
      const k = junta ? `${Math.floor(p.x * s)},${Math.floor(p.y * s)}` : p;
      let g = m.get(k);
      if (!g) m.set(k, (g = { x: 0, y: 0, pts: [], n: { exec: 0, pend: 0, late: 0 }, t: 0, r: 0 }));
      g.pts.push(p); g.x += p.x; g.y += p.y;
      for (const e of SITS) g.n[e] += p.n[e];
      // a mesma OS em dois locais do grupo conta uma vez
      for (const [id, e] of p.incertas) { g.vistas ??= new Set(); if (g.vistas.has(id)) g.n[e]--; else g.vistas.add(id); }
    }
    grupos = [...m.values()];
    for (const g of grupos) { g.x /= g.pts.length; g.y /= g.pts.length; g.t = g.n.exec + g.n.pend + g.n.late; g.r = g.pts.length > 1 ? lim(13 + Math.log10(g.t) * 6, 15, 30) : g.t > 1 ? 11 : 7.5; }
  }
  function desenhar() {
    if (!W) return;
    agrupar();
    const d = devicePixelRatio || 1;
    cx.setTransform(d, 0, 0, d, 0, 0);
    cx.fillStyle = '#E9EFEB'; cx.fillRect(0, 0, W, H);
    {
      const tz = lim(Math.round(z), ZMIN, ZMAX), n = 2 ** tz, lado = esc() / n;
      const x0 = c.x * n - W / 2 / lado, y0 = c.y * n - H / 2 / lado;
      for (let ty = Math.max(0, Math.floor(y0)); ty < Math.min(n, y0 + H / lado); ty++) {
        for (let tx = Math.max(0, Math.floor(x0)); tx < Math.min(n, x0 + W / lado); tx++) {
          const t = tile(tz, tx, ty);
          if (t.complete && t.naturalWidth && !t.falhou) cx.drawImage(t, (tx - x0) * lado, (ty - y0) * lado, lado + 0.5, lado + 0.5);
        }
      }
      cx.fillStyle = 'rgba(244,247,245,.28)'; cx.fillRect(0, 0, W, H); // suaviza o fundo para os pontos aparecerem
    }
    for (const g of grupos) {
      const [x, y] = tela(g);
      if (x < -40 || y < -40 || x > W + 40 || y > H + 40) continue;
      const um = g.pts.length === 1, nsel = g.pts.reduce((a, p) => a + (p.sel ? 1 : 0), 0);
      if (nsel) { cx.beginPath(); cx.arc(x, y, g.r + 5, 0, 7); cx.fillStyle = nsel === g.pts.length ? 'rgba(43,123,217,.9)' : 'rgba(43,123,217,.4)'; cx.fill(); }
      if (um && g.t === 1) {
        cx.beginPath(); cx.arc(x, y, g.r, 0, 7);
        cx.fillStyle = COR[g.n.late ? 'late' : g.n.pend ? 'pend' : 'exec']; cx.fill();
        cx.lineWidth = 2; cx.strokeStyle = '#fff'; cx.stroke();
        continue;
      }
      let a = -Math.PI / 2;
      for (const e of SITS) {
        if (!g.n[e]) continue;
        const b = a + (g.n[e] / g.t) * Math.PI * 2;
        cx.beginPath(); cx.moveTo(x, y); cx.arc(x, y, g.r, a, b); cx.fillStyle = COR[e]; cx.fill();
        a = b;
      }
      cx.beginPath(); cx.arc(x, y, g.r - (um ? 3 : 4.5), 0, 7); cx.fillStyle = '#fff'; cx.fill();
      cx.fillStyle = '#0F1F17'; cx.font = `800 ${um ? 10 : 11}px Montserrat, sans-serif`; cx.textAlign = 'center'; cx.textBaseline = 'middle';
      cx.fillText(fmt(g.t), x, y + 0.5);
    }
  }
  const em = (x: number, y: number): GrupoTela | null => { for (let i = grupos.length - 1; i >= 0; i--) { const [a, b] = tela(grupos[i]); if (Math.hypot(a - x, b - y) <= grupos[i].r + 4) return grupos[i]; } return null; };

  function zoom(nz: number, x = W / 2, y = H / 2) {
    const m = mundo(x, y);
    z = lim(nz, ZMIN, ZMAX);
    c = { x: m.x - (x - W / 2) / esc(), y: m.y - (y - H / 2) / esc() };
    pintar();
  }
  function enquadrar(ps = pontos) {
    if (!ps.length || !W) return;
    let a = 1, b = 0, d = 1, e = 0;
    for (const p of ps) { a = Math.min(a, p.x); b = Math.max(b, p.x); d = Math.min(d, p.y); e = Math.max(e, p.y); }
    c = { x: (a + b) / 2, y: (d + e) / 2 };
    z = lim(Math.log2(Math.min((W - 90) / Math.max(b - a, 1e-7), (H - 90) / Math.max(e - d, 1e-7)) / T), ZMIN, 16);
    pintar();
  }

  // ---------- ponteiro ----------
  const dedos = new Map<number, [number, number]>();
  let acao: Acao | null = null, pinca = 0;
  const local = (e: MouseEvent): [number, number] => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  cv.addEventListener('pointerdown', (e) => {
    if (e.button) return;
    cv.setPointerCapture(e.pointerId);
    const [x, y] = local(e);
    dedos.set(e.pointerId, [x, y]);
    if (dedos.size === 2) { cancelar(); const [p, q] = [...dedos.values()]; pinca = Math.hypot(p[0] - q[0], p[1] - q[1]); return; }
    const g = em(x, y);
    // arrasta-se um ponto só, ou tudo o que está selecionado; grupos não selecionados movem o mapa
    let leva: Marca[] | null = null;
    if (g && !(area || e.shiftKey)) {
      if (g.pts.some((p) => p.sel)) leva = pontos.filter((p) => p.sel);
      else if (g.pts.length === 1 && g.pts[0].arrasta) leva = g.pts;
    }
    acao = { x, y, g, leva, c0: c, modo: area || e.shiftKey ? 'area' : leva ? 'levar' : 'mover', somar: e.shiftKey || e.metaKey || e.ctrlKey, andou: false };
  });
  cv.addEventListener('pointermove', (e) => {
    const [x, y] = local(e);
    if (dedos.has(e.pointerId)) dedos.set(e.pointerId, [x, y]);
    if (dedos.size === 2) {
      const [p, q] = [...dedos.values()], d = Math.hypot(p[0] - q[0], p[1] - q[1]);
      if (pinca && d) zoom(z + Math.log2(d / pinca), (p[0] + q[0]) / 2, (p[1] + q[1]) / 2);
      pinca = d;
      return;
    }
    if (!acao) { cv.style.cursor = area ? 'crosshair' : em(x, y) ? 'pointer' : 'grab'; return; }
    if (!acao.andou && Math.hypot(x - acao.x, y - acao.y) < 5) return;
    acao.andou = true;
    if (acao.modo === 'mover') { cv.style.cursor = 'grabbing'; c = { x: acao.c0.x - (x - acao.x) / esc(), y: acao.c0.y - (y - acao.y) / esc() }; pintar(); }
    if (acao.modo === 'levar') ev.aoArrastar(acao.leva!, e.clientX, e.clientY, null);
    if (acao.modo === 'area') {
      rect.hidden = false;
      Object.assign(rect.style, { left: Math.min(x, acao.x) + 'px', top: Math.min(y, acao.y) + 'px', width: Math.abs(x - acao.x) + 'px', height: Math.abs(y - acao.y) + 'px' });
    }
  });
  function cancelar() {
    if (acao?.modo === 'levar' && acao.andou) ev.aoArrastar(acao.leva!, 0, 0, 'cancela');
    acao = null; rect.hidden = true;
  }
  cv.addEventListener('pointerup', (e) => {
    const a = acao; const [x, y] = local(e);
    dedos.delete(e.pointerId);
    if (dedos.size < 2) pinca = 0;
    acao = null; rect.hidden = true;
    if (!a) return;
    if (a.modo === 'levar' && a.andou) { ev.aoArrastar(a.leva!, e.clientX, e.clientY, 'solta'); return; }
    if (a.modo === 'area' && a.andou) {
      const p = mundo(Math.min(x, a.x), Math.min(y, a.y)), q = mundo(Math.max(x, a.x), Math.max(y, a.y));
      ev.aoSelecionar(pontos.filter((o) => o.x >= p.x && o.x <= q.x && o.y >= p.y && o.y <= q.y), a.somar);
      return;
    }
    if (a.andou) return;
    if (!a.g) { ev.aoClicar(null, false); return; }
    if (a.g.pts.length > 1) { if (a.somar) ev.aoSelecionar(a.g.pts, true); else enquadrar(a.g.pts); return; }
    ev.aoClicar(a.g.pts[0], a.somar);
  });
  cv.addEventListener('pointercancel', (e) => { dedos.delete(e.pointerId); pinca = 0; cancelar(); });
  cv.addEventListener('wheel', (e) => { e.preventDefault(); const [x, y] = local(e); zoom(z - lim(e.deltaY * (e.deltaMode ? 20 : 1), -120, 120) / (e.ctrlKey ? 60 : 240), x, y); }, { passive: false });
  cv.addEventListener('dblclick', (e) => { const [x, y] = local(e); if (!em(x, y)) zoom(Math.round(z) + 1, x, y); });
  cv.addEventListener('keydown', (e) => {
    const d = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] } as Record<string, number[] | undefined>)[e.key];
    if (d) { c = { x: c.x + (d[0] * 80) / esc(), y: c.y + (d[1] * 80) / esc() }; pintar(); } else if (e.key === '+' || e.key === '=') zoom(z + 1); else if (e.key === '-') zoom(z - 1); else return;
    e.preventDefault(); e.stopPropagation();
  });

  const ob = new ResizeObserver(() => {
    const novo = !W, d = devicePixelRatio || 1;
    W = cv.clientWidth; H = cv.clientHeight;
    if (!W) return;
    cv.width = W * d; cv.height = H * d;
    if (novo) enquadrar();
    desenhar();
  });
  ob.observe(cv);

  return {
    pontos(ps: Marca[], ajustar: boolean) { pontos = ps; gz = null; if (ajustar) enquadrar(); pintar(); },
    enquadrar,
    aproximar(n: number) { zoom(Math.round(z) + n); },
    area(v: boolean) { area = v; },
    destruir() { ob.disconnect(); cancelAnimationFrame(pedido); },
  };
}
export type MapaTela = ReturnType<typeof criarMapa>;
