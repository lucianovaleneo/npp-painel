import { Injectable, computed, inject, signal } from '@angular/core';
import { REGIONAIS_PADRAO, Regional, chaveRegional, validarRegionais } from '../../models/regionais.model';
import { OrdensService } from '../../services/ordens.service';
import { ToastService } from '../../services/toast.service';
import { fmtN } from '../../util/formato';

type Linha = Regional & { n: number };

/** Tabela regional -> setor -> superintendência (só administrador). */
@Injectable()
export class RegionaisController {
  private readonly ordens = inject(OrdensService);
  private readonly toast = inject(ToastService);
  private seq = 0;
  private readonly nomes = (() => { const m = new Map<string, number>(); for (const r of this.ordens.todas()) if (r.regiao) m.set(r.regiao, (m.get(r.regiao) || 0) + 1); return m; })();
  private readonly porChave = new Map([...this.nomes].map(([k, n]) => [chaveRegional(k), n]));

  readonly linhas = signal<Linha[]>(this.completar(this.ordens.regionais()));
  readonly erro = signal('');
  readonly salvando = signal(false);
  readonly superintendencias = computed(() => this.distintos('superintendencia'));
  readonly setores = computed(() => this.distintos('setor'));
  private distintos(k: 'superintendencia' | 'setor'): string[] { return [...new Set(this.linhas().map((x) => x[k].trim().toUpperCase()).filter(Boolean))].sort(); }

  /** Regionais da base que ainda não estão na tabela entram em branco, no topo. */
  private completar(l: Regional[]): Linha[] {
    const tem = new Set(l.map((x) => chaveRegional(x.regional)));
    const novas = [...this.nomes.keys()].filter((k) => !tem.has(chaveRegional(k))).sort().map((regional) => ({ regional, setor: '', superintendencia: '' }));
    return [...novas, ...l].map((x) => ({ ...x, n: ++this.seq }));
  }
  quantas(regional: string): string { const q = this.porChave.get(chaveRegional(regional)); return q ? fmtN(q) : '—'; }
  mudar(n: number, campo: keyof Regional, v: string): void { this.linhas.update((l) => l.map((x) => (x.n === n ? { ...x, [campo]: v } : x))); }
  adicionar(): void { this.linhas.update((l) => [...l, { regional: '', setor: '', superintendencia: '', n: ++this.seq }]); }
  remover(n: number): void { this.linhas.update((l) => l.filter((x) => x.n !== n)); }
  usarOriginal(): void { this.erro.set(''); this.linhas.set(this.completar(REGIONAIS_PADRAO)); }
  async salvar(): Promise<boolean> {
    this.erro.set(''); this.salvando.set(true);
    try {
      const l = validarRegionais(this.linhas());
      await this.ordens.salvarRegionais(l);
      this.toast.mostrar('Superintendências salvas', `${fmtN(l.length)} regionais atribuídas`);
      return true;
    } catch (e) { this.erro.set((e as Error).message); return false; } finally { this.salvando.set(false); }
  }
}
