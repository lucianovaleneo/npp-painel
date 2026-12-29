import { Injectable, computed, signal } from '@angular/core';

/** Janelas do painel e o que cada uma recebe ao abrir. */
export interface Janelas {
  ordem: { id?: string; dia?: string | null };
  redistribuir: null;
  resetar: null;
  pdf: null;
  whatsapp: null;
  semDirecionamento: null;
  kml: null;
  importarBase: File;
  conta: null;
  usuarios: null;
  regionais: null;
  turma: string;
}
export type NomeJanela = keyof Janelas;
export interface Janela<N extends NomeJanela = NomeJanela> { n: number; nome: N; dados: Janelas[N]; saindo: boolean }

/** Pilha de janelas abertas. Os componentes são escolhidos em views/janelas/janelas.ts. */
@Injectable({ providedIn: 'root' })
export class JanelaService {
  readonly pilha = signal<Janela[]>([]);
  readonly aberta = computed(() => this.pilha().some((j) => !j.saindo));
  /** Janela que não pode ser fechada agora (ex.: gravando a base). */
  readonly travada = signal<number | null>(null);
  private n = 0;

  abrir<N extends NomeJanela>(nome: N, dados: Janelas[N]): void {
    this.pilha.update((p) => [...p, { n: ++this.n, nome, dados, saindo: false }]);
  }
  fechar(n: number): void {
    if (this.travada() === n) return;
    this.pilha.update((p) => p.map((j) => (j.n === n ? { ...j, saindo: true } : j)));
    setTimeout(() => this.pilha.update((p) => p.filter((j) => j.n !== n)), 200);
  }
  /** Fecha a de cima; devolve false se não havia nenhuma. */
  fecharUltima(): boolean {
    const j = this.pilha().filter((x) => !x.saindo).pop();
    if (j) this.fechar(j.n);
    return !!j;
  }
}
