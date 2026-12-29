import { UsuariosService } from '../../services/usuarios.service';
import { Component, DestroyRef, ElementRef, afterNextRender, computed, effect, inject, signal, untracked, viewChild } from '@angular/core';
import { MapaController, PontoMapa, SELECAO, SITUACOES_MAPA } from '../../controllers/mapa.controller';
import { OrdensController } from '../../controllers/ordens.controller';
import { executada, situacao } from '../../models/ordem.model';
import { ArrasteService } from '../../services/arraste.service';
import { HOJE, MES_ATE, MES_DE } from '../../util/datas';
import { Arrastar } from '../componentes/arrastar.directive';
import { Escolha } from '../componentes/escolha';
import { Icone } from '../componentes/icone.directive';
import { FaseArraste, MapaTela, Marca, criarMapa, px, py } from '../componentes/mapa-canvas';
import { CartaoOS, SeloSituacao } from '../componentes/ordem-partes';
import { PIPES } from '../componentes/pipes';
import { Vazio } from '../componentes/vazio';

@Component({ selector: 'app-mapa', imports: [Arrastar, CartaoOS, Escolha, Icone, PIPES, SeloSituacao, Vazio], templateUrl: './mapa.html', host: { style: 'display: contents' } })
export class Mapa {
  readonly podeExportar = inject(UsuariosService).podeExportar;
  readonly c = inject(MapaController);
  readonly acoes = inject(OrdensController);
  private readonly arraste = inject(ArrasteService);
  private readonly tela = viewChild.required<ElementRef<HTMLCanvasElement>>('tela');
  private readonly area = viewChild.required<ElementRef<HTMLElement>>('area');
  readonly situacoes = SITUACOES_MAPA;
  readonly selecao = SELECAO;
  readonly de = MES_DE;
  readonly ate = MES_ATE;
  readonly hoje = HOJE;
  readonly feita = executada;
  readonly alvo = signal('');
  readonly fantasma = signal<{ x: number; y: number; texto: string } | null>(null);
  mapa?: MapaTela;
  private readonly pronto = signal(false);
  private recorte = '';

  private readonly marcas = computed<Marca[]>(() => {
    const ids = this.c.ids();
    return this.c.pontos().map((p, i) => ({ i, x: px(p.lng), y: py(p.lat), n: p.n, arrasta: p.arrasta, incertas: p.incertas.map((r): [string, 'exec' | 'late' | 'pend'] => [r.id, situacao(r)]), sel: ids.size > 0 && p.itens.some((r) => ids.has(r.id)) }));
  });

  constructor() {
    afterNextRender(() => {
      this.mapa = criarMapa(this.tela().nativeElement, this.area().nativeElement, {
        aoClicar: (m, somar) => this.c.clicar(m && this.ponto(m), somar),
        aoSelecionar: (ms, somar) => this.c.selecionar(ms.map((m) => this.ponto(m)), somar),
        aoArrastar: (ms, x, y, fase) => this.arrastar(ms, x, y, fase),
      });
      this.pronto.set(true);
    });
    // reenquadra só quando os filtros mudam, para não perder a posição ao programar
    effect(() => {
      const ms = this.marcas(), r = this.c.recorte();
      if (!this.pronto()) return;
      this.mapa!.pontos(ms, r !== this.recorte);
      this.recorte = r;
    });
    effect(() => { const v = this.c.modoArea(); if (this.pronto()) this.mapa!.area(v); });
    inject(DestroyRef).onDestroy(() => { this.mapa?.destruir(); this.arraste.noMapa = false; });
  }
  private ponto(m: Marca): PontoMapa { return this.c.pontos()[m.i]; }

  /** Arrastar do mapa até um dia: etiqueta com a quantidade e destaque do dia. */
  private arrastar(ms: Marca[], x: number, y: number, fase: FaseArraste): void {
    const ps = ms.map((m) => this.ponto(m)), dia = fase === 'cancela' ? '' : document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-dia]')?.dataset['dia'] || '';
    if (!fase) {
      this.arraste.noMapa = true; this.alvo.set(dia);
      const texto = untracked(this.fantasma)?.texto ?? this.c.rotuloArraste(ps);
      this.fantasma.set({ x, y, texto });
      return;
    }
    this.arraste.noMapa = false; this.fantasma.set(null); this.alvo.set('');
    if (fase === 'solta' && dia) this.c.programar(this.c.idsDe(ps), dia);
  }
  soltar(e: DragEvent, dia: string): void {
    e.preventDefault();
    const id = this.arraste.id;
    this.arraste.id = ''; this.alvo.set('');
    this.c.soltar(id, dia);
  }
  verDia(k: string): void {
    if (!this.c.verDia(k)) return;
    // espera o desenho com a nova seleção para enquadrar só o dia
    setTimeout(() => this.mapa?.enquadrar(this.marcas().filter((m) => m.sel)), 30);
  }
  importar(campo: HTMLInputElement): void { const f = campo.files?.[0]; campo.value = ''; if (f) this.c.importar(f); }
}
