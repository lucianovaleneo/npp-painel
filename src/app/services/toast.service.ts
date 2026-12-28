import { Injectable, signal } from '@angular/core';

export type TipoToast = 'ok' | 'warn' | 'danger';
export interface Toast { n: number; titulo: string; sub: string; tipo: TipoToast; desfazer?: () => void; saindo: boolean }

/** Avisos no canto da tela, com "Desfazer" opcional. */
@Injectable({ providedIn: 'root' })
export class ToastService {
  readonly lista = signal<Toast[]>([]);
  private n = 0;

  mostrar(titulo: string, sub = '', tipo: TipoToast = 'ok', desfazer?: () => void): void {
    const n = ++this.n;
    this.lista.update((l) => [...l, { n, titulo, sub, tipo, desfazer, saindo: false }]);
    setTimeout(() => this.fechar(n), desfazer ? 6000 : 3500);
  }
  fechar(n: number): void {
    this.lista.update((l) => l.map((t) => (t.n === n ? { ...t, saindo: true } : t)));
    setTimeout(() => this.lista.update((l) => l.filter((t) => t.n !== n)), 350);
  }
  limpar(): void { this.lista.set([]); }
}
