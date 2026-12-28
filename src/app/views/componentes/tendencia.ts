import { Component, DestroyRef, ElementRef, afterNextRender, computed, inject, input, signal } from '@angular/core';
import { VisaoGeralController } from '../../controllers/visao-geral.controller';
import { DicaService } from '../../services/dica.service';
import { fmtCompacto } from '../../util/formato';

const H = 260, P = { l: 40, r: 12, t: 12, b: 26 };

/** Linha de execuções por dia. */
@Component({
  selector: 'app-tendencia',
  template: `
    @let d = desenho();
    <svg [attr.viewBox]="'0 0 ' + largura() + ' ' + altura" role="img" aria-label="Ordens executadas por dia nos últimos 45 dias">
      <defs><linearGradient id="areaGrad" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#00A443" stop-opacity=".28" /><stop offset="1" stop-color="#00A443" stop-opacity="0" /></linearGradient></defs>
      <g class="grid axis">@for (g of d.grade; track $index) {<line [attr.x1]="margem.l" [attr.x2]="largura() - margem.r" [attr.y1]="g.y" [attr.y2]="g.y" /><text [attr.x]="margem.l - 8" [attr.y]="g.y + 4" text-anchor="end">{{ g.texto }}</text>}</g>
      <g class="axis">@for (e of d.eixo; track e.x) {<text [attr.x]="e.x" [attr.y]="altura - 6" text-anchor="middle">{{ e.texto }}</text>}</g>
      @for (l of [d]; track l.linha) {
        <path class="area" [attr.d]="l.area" />
        <path class="line" [attr.d]="l.linha" [style.stroke-dasharray]="l.comprimento" [style.stroke-dashoffset]="l.comprimento" />
      }
      <line class="cross" [attr.x1]="foco()?.[0]" [attr.x2]="foco()?.[0]" [attr.y1]="margem.t" [attr.y2]="altura - margem.b" />
      <circle class="dot" r="5" [attr.cx]="foco()?.[0]" [attr.cy]="foco()?.[1]" />
      <rect class="hit" [attr.x]="margem.l" y="0" [attr.width]="largura() - margem.l - margem.r" [attr.height]="altura" fill="transparent" (mousemove)="mover($event)" (mouseleave)="sair()" />
    </svg>`,
  host: { class: 'trend', '[class.is-hover]': '!!foco()', style: 'display: block' },
})
export class Tendencia {
  readonly dias = input.required<{ dia: string; v: number }[]>();
  readonly altura = H;
  readonly margem = P;
  readonly largura = signal(700);
  readonly foco = signal<[number, number] | null>(null);
  private readonly el = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly dica = inject(DicaService);
  private readonly c = inject(VisaoGeralController);

  constructor() {
    const ob = new ResizeObserver(() => { const w = this.el.clientWidth; if (w) this.largura.set(Math.max(320, w)); });
    afterNextRender(() => ob.observe(this.el));
    inject(DestroyRef).onDestroy(() => { ob.disconnect(); this.dica.esconder(); });
  }
  readonly desenho = computed(() => {
    const dias = this.dias(), W = this.largura(), n = dias.length, topo = Math.ceil(Math.max(4, ...dias.map((d) => d.v)) / 4) * 4;
    const x = (i: number) => P.l + (i / (n - 1)) * (W - P.l - P.r), y = (v: number) => P.t + (1 - v / topo) * (H - P.t - P.b);
    const pts = dias.map((d, i): [number, number] => [x(i), y(d.v)]), linha = pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' ');
    return { pts, linha, area: `${linha} L${x(n - 1)} ${y(0)} L${x(0)} ${y(0)} Z`, comprimento: pts.reduce((a, p, i) => (i ? a + Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) : 0), 0),
      grade: [0, 1, 2, 3, 4].map((i) => ({ y: y((topo / 4) * i), texto: fmtCompacto(Math.round((topo / 4) * i)) })),
      eixo: dias.flatMap(({ dia }, i) => (i % 7 === 0 || i === n - 1 ? [{ x: x(i), texto: `${dia.slice(8)}/${dia.slice(5, 7)}` }] : [])) };
  });
  mover(e: MouseEvent): void {
    const r = (e.currentTarget as SVGElement).ownerSVGElement!.getBoundingClientRect(), W = this.largura(), n = this.dias().length;
    const i = Math.max(0, Math.min(n - 1, Math.round(((((e.clientX - r.left) / r.width) * W - P.l) / (W - P.l - P.r)) * (n - 1)))), p = this.desenho().pts[i], d = this.dias()[i];
    this.foco.set(p);
    this.dica.mostrar(this.c.dicaDoDia(d.dia, d.v, r.left + (p[0] / W) * r.width, r.top + (p[1] / H) * r.height));
  }
  sair(): void { this.foco.set(null); this.dica.esconder(); }
}
