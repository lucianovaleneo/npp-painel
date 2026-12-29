import { Injectable, computed, inject, signal } from '@angular/core';
import { Ajustes, BaseOS, Redistribuicao, ResumoMigracao, derivar, migrarAjustes, montarOrdens, semAjustes, valorNaBase } from '../models/base.model';
import { Area, TUDO, naArea } from '../models/usuario.model';
import { Coordenadas, Local, localDe, semCoordenadas } from '../models/coordenadas.model';
import { CAMPOS_EDITAVEIS, Campo, DadosOrdem, Ordem, dadosDe, emBranco } from '../models/ordem.model';
import { Linha, montarBase, contaNoTeste } from '../models/planilha.model';
import { REGIONAIS_PADRAO, Regional, SEM_SETOR, SEM_SUPER, chaveRegional, indiceRegionais } from '../models/regionais.model';
import { BancoService, Carteira, DadosIniciais } from './banco.service';

/**
 * Todas as OS em memória (base + ajustes). Cada Ordem é imutável: salvar troca o objeto e avisa as telas pelo signal `lista`.
 * Só este serviço altera ordens; ele repassa a mudança ao banco.
 */
@Injectable({ providedIn: 'root' })
export class OrdensService {
  private readonly banco = inject(BancoService);
  private readonly mapa = signal(new Map<string, Ordem>(), { equal: () => false });
  private ajustesAtuais: Ajustes = semAjustes();
  private carteira: Carteira = { meses: new Map(), teste: false, fonte: '', importadoEm: '' };
  private seq = 0;
  private emLote = false;
  private procuradas = new Set<string>();

  readonly base = signal<BaseOS>({ geradoEm: '', fonte: '', total: 0, campos: [], dic: [], cols: {} });
  /** Todas as OS, sem o limite de área: para o que vale para a base inteira. */
  readonly todas = computed(() => [...this.mapa().values()], { equal: () => false });
  /** Área de quem está usando: as telas só recebem as OS dela. */
  readonly area = signal<Area>(TUDO);
  readonly lista = computed(() => { const a = this.area(), l = this.todas(); return a.campo === 'tudo' ? l : l.filter((r) => naArea(r, a)); });
  readonly coordenadas = signal<Coordenadas>(semCoordenadas());
  readonly regionais = signal<Regional[]>(REGIONAIS_PADRAO);
  private readonly indice = computed(() => indiceRegionais(this.regionais()));

  get ajustes(): Readonly<Ajustes> { return this.ajustesAtuais; }
  obter(id: string): Ordem | undefined { return this.mapa().get(id); }
  local(r: Ordem): Local | null { return localDe(r, this.coordenadas()); }

  naMinhaArea(regiao: string): boolean {
    const r = this.indice().get(chaveRegional(regiao));
    return naArea({ regiao, setor: r?.setor || SEM_SETOR, superint: r?.superintendencia || SEM_SUPER }, this.area());
  }

  // ---------- carga ----------
  carregar(d: DadosIniciais): void {
    this.regionais.set(d.regionais || REGIONAIS_PADRAO);
    this.coordenadas.set(d.coords);
    this.usar(d.carteira, d.ajustes);
  }
  private usar(c: Carteira, ajustes: Ajustes): void { this.carteira = c; this.base.set(this.montar(c)); this.ajustesAtuais = ajustes; this.remontar(); }
  private montar(c: Carteira): BaseOS { return montarBase([...c.meses.values()].flat(), c.teste, { geradoEm: c.importadoEm, fonte: c.fonte }); }
  /** Refaz a lista a partir da base e dos ajustes (outra pessoa mudou algo). */
  remontar(): void {
    this.mapa.set(montarOrdens(this.base(), this.ajustesAtuais, this.indice()));
    this.completarLocais();
  }
  usarRegionais(l: Regional[] | null): void { this.regionais.set(l || REGIONAIS_PADRAO); this.remontar(); }
  usarCoordenadas(c: Coordenadas): void { this.procuradas.clear(); this.coordenadas.set(c); this.completarLocais(); }

  // ---------- alterações ----------
  salvar(dados: Partial<DadosOrdem>, id?: string): Ordem {
    const m = this.mapa(), antiga = id ? m.get(id) : undefined;
    const novoId = antiga?.id ?? 'u' + Date.now().toString(36) + this.seq++ + Math.random().toString(36).slice(2, 6);
    const valores = { ...(antiga ? dadosDe(antiga) : emBranco()), ...dados }, user = antiga?.user ?? true;
    let edited = false;
    if (user) {
      const c = { id: novoId, ...valores }, i = this.ajustesAtuais.created.findIndex((x) => x.id === novoId);
      if (i < 0) this.ajustesAtuais.created.push(c); else this.ajustesAtuais.created[i] = c;
    } else if ((edited = !this.igualABase(novoId, valores))) this.ajustesAtuais.edits[novoId] = valores;
    else delete this.ajustesAtuais.edits[novoId]; // voltou ao que está na planilha
    const r = derivar({ ...valores, id: novoId, user, ...(edited ? { edited } : {}) }, this.indice());
    m.set(novoId, r);
    this.mudou();
    return r;
  }
  excluir(id: string): void {
    const r = this.mapa().get(id), aj = this.ajustesAtuais;
    if (!r) return;
    if (r.user) aj.created = aj.created.filter((c) => c.id !== id); else { aj.deleted.push(id); delete aj.edits[id]; }
    delete aj.redist[id];
    this.mapa().delete(id);
    this.mudou();
  }
  /**
   * Altera várias OS de uma vez (uma gravação só) e devolve a função que desfaz.
   * `redist`: registro da redistribuição de cada OS; null apaga o registro.
   */
  alterar(itens: { id: string; dados: Partial<DadosOrdem>; redist?: Redistribuicao | null }[]): () => void {
    const antes = itens.flatMap(({ id }) => { const r = this.mapa().get(id); return r ? [{ id, dados: dadosDe(r), redist: this.ajustesAtuais.redist[id] ?? null }] : []; });
    const aplicar = (l: typeof itens) => this.lote(() => {
      for (const { id, dados, redist } of l) {
        if (!this.mapa().has(id)) continue;
        if (redist) this.ajustesAtuais.redist[id] = redist; else if (redist === null) delete this.ajustesAtuais.redist[id];
        this.salvar(dados, id);
      }
    });
    aplicar(itens);
    return () => aplicar(antes);
  }
  private lote(fn: () => void): void {
    this.emLote = true;
    try { fn(); } finally { this.emLote = false; this.mudou(); }
  }
  private mudou(): void {
    if (this.emLote) return;
    this.mapa.set(this.mapa());
    this.banco.salvar();
    this.completarLocais();
  }
  private igualABase(id: string, v: DadosOrdem): boolean {
    const b = this.base();
    return CAMPOS_EDITAVEIS.every((f: Campo) => v[f] === valorNaBase(b, f, id));
  }

  // ---------- trocas do administrador ----------
  /**
   * Troca só as OS com prazo no mês `mes`; agendamentos e edições passam para as OS novas.
   * Grava antes de trocar na tela: se o banco recusar, continua valendo o que estava.
   */
  async trocarMes(mes: string, linhas: Linha[], fonte: string, passo: (t: string) => void, voltarPara?: Ajustes): Promise<ResumoMigracao> {
    const nova = { ...this.carteira, fonte, meses: new Map([...this.carteira.meses, [mes, linhas] as const].sort(([a], [b]) => a.localeCompare(b))) };
    const base = this.montar(nova), [migrados, st] = migrarAjustes(this.base(), base, this.ajustesAtuais), ajustes = voltarPara || migrados, c = this.coordenadas();
    let coords: Coordenadas | null = null;
    try {
      const novas = new Set(linhas.map((r) => r['placa']).filter((p) => p && !c.inst?.[p]));
      if (novas.size) { const achadas = await this.banco.buscarInstalacoes(novas); if (Object.keys(achadas).length) coords = { ...c, inst: { ...c.inst, ...achadas } }; }
    } catch (e) { console.warn('Coordenadas das placas novas não carregadas', e); }
    nova.importadoEm = await this.banco.trocarMes(mes, linhas, fonte, ajustes, coords, passo);
    if (coords) this.coordenadas.set(coords);
    this.usar(nova, ajustes);
    return st;
  }
  async definirTeste(teste: boolean): Promise<void> {
    const nova = { ...this.carteira, teste }, [ajustes] = migrarAjustes(this.base(), this.montar(nova), this.ajustesAtuais);
    await this.banco.definirTeste(teste, ajustes);
    this.usar(nova, ajustes);
  }
  /** Pendentes com DATA_EXEC, em todos os meses: as que o modo de teste conta como executadas. */
  totalDoTeste(): number { return [...this.carteira.meses.values()].flat().filter(contaNoTeste).length; }
  linhasDoMes(mes: string): Linha[] { return this.carteira.meses.get(mes) || []; }
  async importarCoordenadas(fonte: string, os: Coordenadas['os'], placa: Coordenadas['placa']): Promise<number> {
    const c = this.coordenadas(), conta = () => this.lista().filter((r) => this.local(r)).length, antes = conta();
    const nova: Coordenadas = { ...c, fonte, imp: { os: { ...c.imp?.os, ...os }, placa: { ...c.imp?.placa, ...placa } } };
    await this.banco.salvarCoordenadas(nova);
    this.usarCoordenadas(nova);
    return conta() - antes;
  }
  async salvarRegionais(l: Regional[]): Promise<void> { await this.banco.salvarRegionais(l); this.usarRegionais(l); }

  /** OS criada, ou com a PLACA trocada no painel: procura a placa em "installations" (fica só na memória). */
  private completarLocais(): void {
    const c = this.coordenadas(), b = this.base(), aj = this.ajustesAtuais;
    const placas = [...aj.created.map((x) => x.placa), ...Object.entries(aj.edits).filter(([id, e]) => e.placa !== valorNaBase(b, 'placa', id)).map(([, e]) => e.placa)]
      .filter((p) => p && !c.inst?.[p] && !this.procuradas.has(p));
    if (!placas.length) return;
    placas.forEach((p) => this.procuradas.add(p));
    this.banco.buscarInstalacoes(placas).then((achadas) => {
      if (Object.keys(achadas).length) this.coordenadas.update((x) => ({ ...x, inst: { ...x.inst, ...achadas } }));
    }, (e) => console.warn('Local da placa não encontrado', e));
  }
}
