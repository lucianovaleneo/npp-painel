import { Injectable, signal } from '@angular/core';

export interface LinhaDica { cor: string; rotulo: string; valor: string }
export interface Dica { x: number; y: number; titulo: string; linhas: LinhaDica[] }

/** Balão que acompanha o mouse nos gráficos. */
@Injectable({ providedIn: 'root' })
export class DicaService {
  readonly atual = signal<Dica | null>(null);
  readonly visivel = signal(false);
  mostrar(d: Dica): void { this.atual.set(d); this.visivel.set(true); }
  esconder(): void { this.visivel.set(false); }
}
