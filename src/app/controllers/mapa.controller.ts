import { Injectable, computed, inject, linkedSignal, signal } from '@angular/core';
import { lerCoordenadas, pontosDe } from '../models/coordenadas.model';
import { Ordem, atrasada, diaDe, executada, situacao } from '../models/ordem.model';
import { diaNoMesAtual, podeProgramar, porDia } from '../models/programacao.model';
import { JanelaService } from '../services/janela.service';
import { OrdensService } from '../services/ordens.service';
import { ToastService } from '../services/toast.service';
import { UsuariosService } from '../services/usuarios.service';
import { HOJE, MES_ATE, MES_ATUAL, MES_DE, fmtD, lerIso, pad } from '../util/datas';
import { cap, fmtN, num, plOS } from '../util/formato';
import { OrdensController } from './ordens.controller';
import { PainelController } from './painel.controller';

export type SituacaoMapa = 'pend' | 'late' | 'exec' | 'todas';
export const SITUACOES_MAPA: [SituacaoMapa, string][] = [['pend', 'Pendentes'], ['late', 'Atrasadas'], ['exec', 'Executadas'], ['todas', 'Todas']];
/** Local no mapa com uma ou mais OS. incertas: OS que aparecem em mais de um local, a confirmar. */
export interface PontoMapa { k: string; lat: number; lng: number; itens: Ordem[]; n: Record<'exec' | 'pend' | 'late', number>; sel: boolean; arrasta: boolean; incertas: Ordem[] }
export const SELECAO = '__sel'; // id usado ao arrastar tudo o que está selecionado

@Injectable({ providedIn: 'root' })
export class MapaController {
  private readonly painel = inject(PainelController);
  private readonly ordens = inject(OrdensService);
  private readonly acoes = inject(OrdensController);
  private readonly usuarios = inject(UsuariosService);
  private readonly janelas = inject(JanelaService);
  private readonly toast = inject(ToastService);

  readonly podeEditar = this.usuarios.podeEditar;
  readonly podeImportar = this.usuarios.podeImportar;
  readonly sit = signal<SituacaoMapa>('pend');
  private readonly escolhidas = signal<ReadonlySet<string>>(new Set());
  readonly modoArea = signal(false);
  private readonly chaveCartao = signal<string | null>(null);

  readonly noMapa = computed(() => {
    const s = this.sit();
    return this.painel.doPeriodo().filter((r) => s === 'todas' || (s === 'exec' ? executada(r) : s === 'late' ? atrasada(r) : !executada(r)));
  });
  private readonly agrupadas = computed(() => {
    const por = new Map<string, PontoMapa>(); let sem = 0;
    for (const r of this.noMapa()) {
      const l = this.ordens.local(r);
      if (!l) { sem++; continue; }
      for (const [lat, lng] of pontosDe(l)) {
        const k = `${lat},${lng}`;
        let p = por.get(k);
        if (!p) por.set(k, (p = { k, lat, lng, itens: [], n: { exec: 0, pend: 0, late: 0 }, sel: false, arrasta: false, incertas: [] }));
        p.itens.push(r); p.n[situacao(r)]++;
        if (l.possiveis) p.incertas.push(r);
      }
    }
    for (const p of por.values()) p.arrasta = p.itens.some(podeProgramar);
    return { pontos: [...por.values()], sem };
  });
  readonly pontos = computed(() => this.agrupadas().pontos);
  readonly semLocal = computed(() => this.agrupadas().sem);
  readonly comLocal = computed(() => this.noMapa().length - this.semLocal());
  /** Muda só quando filtro, período ou situação mudam: é quando o mapa enquadra de novo. */
  readonly recorte = computed(() => JSON.stringify([this.painel.filtros(), this.painel.periodo().de, this.painel.periodo().ate, this.sit()]));

  // ---------- seleção ----------
  readonly selecionadas = computed(() => {
    const s = this.escolhidas();
    return s.size ? [...new Set(this.pontos().flatMap((p) => p.itens.filter((r) => s.has(r.id))))].sort((a, b) => a.alim.localeCompare(b.alim) || a.os.localeCompare(b.os)) : [];
  });
  readonly ids = computed(() => new Set(this.selecionadas().map((r) => r.id)));
  private readonly limite = linkedSignal({ source: this.escolhidas, computation: () => 40 });
  readonly resumo = computed(() => {
    const l = this.selecionadas(), visiveis = l.slice(0, this.limite());
    return { n: l.length, qtd: l.reduce((a, r) => a + num(r.qtd), 0), hh: l.reduce((a, r) => a + num(r.hh), 0), programaveis: l.filter(podeProgramar).length, visiveis, restam: l.length - visiveis.length };
  });
  readonly cartao = computed(() => {
    const p = this.pontos().find((x) => x.k === this.chaveCartao());
    return p ? { ...p, aprox: p.itens.some((r) => this.ordens.local(r)?.origem === 'aprox'), visiveis: p.itens.slice(0, 8), restam: p.itens.length - 8 } : null;
  });

  clicar(p: PontoMapa | null, somar: boolean): void {
    if (!p) { this.fecharCartao(); return; }
    const n = new Set(somar ? this.ids() : []), tinha = p.itens.some((r) => this.ids().has(r.id));
    p.itens.forEach((r) => (somar && tinha ? n.delete(r.id) : n.add(r.id)));
    this.escolhidas.set(n); this.chaveCartao.set(p.k);
  }
  selecionar(ps: PontoMapa[], somar: boolean): void {
    this.escolhidas.set(new Set([...(somar ? this.ids() : []), ...ps.flatMap((p) => p.itens.map((r) => r.id))]));
    this.fecharCartao();
    if (ps.length) this.modoArea.set(false); // o próximo arrasto já leva a seleção
    else this.toast.mostrar('Nenhuma OS na área', 'Desenhe o retângulo sobre os pontos.', 'warn');
  }
  limparSelecao(): void { this.escolhidas.set(new Set()); this.fecharCartao(); }
  fecharCartao(): void { this.chaveCartao.set(null); }
  mostrarMais(): void { this.limite.update((n) => n + 60); }
  /** OS levadas ao arrastar estes pontos: as selecionadas neles ou, sem seleção, todas. */
  idsDe(ps: PontoMapa[]): string[] {
    const ids = [...new Set(ps.flatMap((p) => p.itens.map((r) => r.id)))], sel = ids.filter((id) => this.ids().has(id));
    return sel.length ? sel : ids;
  }
  rotuloArraste(ps: PontoMapa[]): string {
    const n = this.idsDe(ps).filter((id) => { const r = this.ordens.obter(id); return !!r && podeProgramar(r); }).length;
    return n ? `Programar ${plOS(n)}` : 'Fora do prazo do mês atual';
  }

  // ---------- calendário lateral ----------
  readonly nomeMes = cap(MES_ATUAL);
  readonly vazios = Array.from({ length: lerIso(MES_DE).getDay() });
  readonly dias = computed(() => {
    const m = porDia(this.painel.doPeriodo());
    return Array.from({ length: +MES_ATE.slice(8) }, (_, i) => {
      const k = MES_DE.slice(0, 8) + pad(i + 1), g = m.get(k), pend = g ? g.pend + g.late : 0, exec = g?.exec || 0;
      return { k, dia: i + 1, hoje: k === HOJE, pend, exec, titulo: `${fmtD(k)}: ${fmtN(pend)} pendentes e ${fmtN(exec)} executadas` };
    });
  });
  /** Mostra as OS do dia. Devolve true quando há o que enquadrar. */
  verDia(k: string): boolean {
    const l = this.painel.doPeriodo().filter((r) => diaDe(r) === k), com = l.filter((r) => this.ordens.local(r));
    if (!com.length) { this.toast.mostrar(`Dia ${fmtD(k)}`, l.length ? `${plOS(l.length)}, nenhuma com coordenada.` : 'Nenhuma OS neste dia.', 'warn'); return false; }
    this.sit.set('todas'); this.escolhidas.set(new Set(com.map((r) => r.id))); this.fecharCartao();
    if (l.length > com.length) this.toast.mostrar(`Dia ${fmtD(k)}`, `${fmtN(com.length)} de ${plOS(l.length)} têm coordenada.`);
    return true;
  }
  programar(ids: string[], dia: string): void { if (dia && diaNoMesAtual(dia)) this.acoes.programar(ids, dia); }
  soltar(id: string, dia: string): void { if (id) this.programar(id === SELECAO ? [...this.ids()] : [id], dia); }

  // ---------- arquivos ----------
  abrirKml(): void { this.janelas.abrir('kml', null); }
  async importar(arq: File): Promise<void> {
    try {
      if (arq.size > 60e6) throw new Error('O arquivo passa de 60 MB.');
      let json: unknown;
      try { json = JSON.parse(await arq.text()); } catch { throw new Error('O arquivo não é um JSON válido.'); }
      const c = lerCoordenadas(json);
      if (!c.n) throw new Error('Não encontrei OS (ou placa) com latitude e longitude no arquivo.');
      if (c.n > 60000) throw new Error('O arquivo tem mais de 60 mil pontos. A lista completa de instalações já fica no banco; importe só o que mudou.');
      const ganhos = await this.ordens.importarCoordenadas(arq.name, c.os, c.placa);
      this.toast.mostrar('Coordenadas importadas', `${fmtN(c.n)} pontos lidos${c.fora ? `, ${fmtN(c.fora)} inválidos` : ''}. ${fmtN(ganhos)} linhas da base ganharam local.`);
    } catch (e) { console.warn(e); this.toast.mostrar('Coordenadas não importadas', (e as Error).message, 'danger'); }
  }
}
