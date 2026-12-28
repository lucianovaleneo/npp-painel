import { Injectable, inject, signal } from '@angular/core';
import { Bytes, DocumentReference, WriteBatch, collection, deleteField, doc, getDoc, getDocFromServer, getDocsFromServer, onSnapshot, query, runTransaction, serverTimestamp, setDoc, updateDoc, waitForPendingWrites, where, writeBatch } from 'firebase/firestore';
import { Ajustes, BaseOS, semAjustes } from '../models/base.model';
import { Coordenadas, Instalacoes, semCoordenadas } from '../models/coordenadas.model';
import { Linha, PARTES_INSTALACOES, documentoDe, idsDe, linhasDaBase, montarBase, parteDaPlaca } from '../models/planilha.model';
import { Regional } from '../models/regionais.model';
import { MudancasRemotas, aplicarItens, diferenca, grupoDe, porGrupo, resumoDaMudanca } from '../models/sincronia.model';
import { agoraHora, iso } from '../util/datas';
import { ArrasteService } from './arraste.service';
import { compactar, descompactar } from './arquivos/gzip';
import { FirebaseService, traduzir } from './firebase.service';
import { JanelaService } from './janela.service';

const PEDACO = 700 * 1024; // limite do Firestore: 1 MiB por documento
const POR_LOTE = 400; // limite do Firestore: 500 por lote
interface Apontador { id: string; partes: number; fonte?: string }
interface Mes extends Apontador { total: number; importadoEm: string }
interface Config { fonte: string; modoTeste: boolean; months: Record<string, Mes>; coordinates?: Apontador }
/** As linhas da planilha, por mês do prazo (AAAA-MM). */
export type LinhasPorMes = Map<string, Linha[]>;
export interface Carteira { meses: LinhasPorMes; teste: boolean; fonte: string; importadoEm: string }
type Resumos = 'workOrderSnapshots' | 'coordinates';
export type EstadoBanco = 'salvo' | 'salvando' | 'erro' | 'recusado';
export interface DadosIniciais { carteira: Carteira; ajustes: Ajustes; coords: Coordenadas; regionais: Regional[] | null }
export interface OuvintesBanco { ajustes: () => void; coords: (c: Coordenadas) => void; regionais: (l: Regional[] | null) => void; recusado: (motivo: string) => void }

/** Sem cota ou sem conexão, o Firestore fica tentando para sempre: aqui a importação desiste e avisa. */
function comPrazo<T>(p: Promise<T>): Promise<T> {
  let t = 0;
  return Promise.race([p, new Promise<never>((_, no) => {
    t = window.setTimeout(() => no(new Error('O banco de dados não respondeu. Confira a conexão; se ela estiver boa, o limite diário gratuito do Firebase pode ter acabado (ele volta de madrugada). Recarregue a página antes de tentar de novo.')), 45_000);
  })]).finally(() => clearTimeout(t));
}

/**
 * Dados no Firestore (plano gratuito: 20 mil gravações, 20 mil exclusões e 50 mil leituras por dia).
 *   settings/current                   { fonte, modoTeste, months: { AAAA-MM: {id, partes, total, importadoEm} }, coordinates: {id, partes} }
 *   settings/regions                   { itens: [{ regional, setor, superintendencia }], por, em }
 *   workOrders/{OS_PRAZO_resumo}       uma linha da planilha por documento, com as colunas da planilha e o campo month
 *   workOrderSnapshots/{id}/parts/{n}  as mesmas linhas de um mês em JSON compactado: é o que o painel lê ao abrir
 *   adjustments/{grupo}                { itens: { idDaOS: JSON }, por, em }: agendamentos e edições feitos no painel
 *   coordinates/{id}/parts/{n}         locais das OS da base, compactados
 *   installations/{00..63}             { dados } instalacoes.json compactado: { PLACA: [lat, lng] ou [[lat, lng], …] } (ver parteDaPlaca)
 *   history/{auto}                     quem mudou o quê
 * Ler um documento por OS a cada abertura custaria dezenas de milhares de leituras; pelos resumos são cerca de duas por mês.
 */
@Injectable({ providedIn: 'root' })
export class BancoService {
  private readonly fb = inject(FirebaseService);
  private readonly arraste = inject(ArrasteService);
  private readonly janelas = inject(JanelaService);
  readonly estado = signal<EstadoBanco>('salvo');

  private config!: Config;
  private ouvindo = '';
  private ajustes: Ajustes = semAjustes();
  private enviado = new Map<string, string>(); // id -> JSON que já está no banco (ou a caminho)
  private fila: MudancasRemotas = new Map();
  private ouvintes!: OuvintesBanco;
  private sujo = false;
  private pendentes = 0;
  private mudancas = 0;
  private saindo = false;
  private timer = 0;
  private lento = 0;
  private avisar = 0;

  private get db() { return this.fb.db; }
  private get eu() { return this.fb.auth.currentUser!.uid; }
  private refConfig() { return doc(this.db, 'settings', 'current'); }
  private refGrupo(g: string) { return doc(this.db, 'adjustments', g); }

  // ---------- abrir ----------
  async abrir(ouvintes: OuvintesBanco): Promise<DadosIniciais> {
    this.ouvintes = ouvintes;
    try {
      const c = (await getDocFromServer(this.refConfig())).data() as Config | undefined, meses = Object.keys(c?.months || {}).sort();
      if (!c || !meses.length) throw new Error('o banco ainda está sem as OS da planilha.');
      this.config = c;
      const refReg = doc(this.db, 'settings', 'regions');
      const [linhas, coords, regionais] = await Promise.all([
        Promise.all(meses.map((m) => this.lerPartes<BaseOS>('workOrderSnapshots', c.months[m]).then(linhasDaBase))),
        c.coordinates ? this.lerPartes<Coordenadas>('coordinates', c.coordinates) : semCoordenadas(),
        getDocFromServer(refReg).then((d) => (d.data()?.['itens'] as Regional[] | undefined) || null),
        this.ouvirAjustes(),
      ]);
      const carteira = { meses: new Map(meses.map((m, i) => [m, linhas[i]])), teste: c.modoTeste, fonte: c.fonte, importadoEm: meses.map((m) => c.months[m].importadoEm).sort().at(-1)! };
      this.ouvirConfig(refReg, JSON.stringify(regionais));
      window.addEventListener('beforeunload', (ev) => { if (!this.saindo && (this.sujo || this.pendentes)) ev.preventDefault(); });
      for (const t of ['online', 'offline']) window.addEventListener(t, () => this.atualizarEstado());
      return { carteira, ajustes: this.ajustes, coords, regionais };
    } catch (e) { throw traduzir(e); }
  }
  private ouvirAjustes(): Promise<void> {
    return new Promise((ok, no) => {
      let primeira = true;
      onSnapshot(collection(this.db, 'adjustments'), (s) => {
        if (primeira) {
          primeira = false;
          aplicarItens(this.ajustes, new Map(s.docs.flatMap((d) => Object.entries((d.data()['itens'] || {}) as Record<string, string>))), this.enviado);
          ok();
          return;
        }
        s.docChanges().forEach((m) => this.chegou(m.doc.id, m.type === 'removed' ? {} : m.doc.data()['itens'] || {}));
      }, (e) => { no(e); if (!this.saindo) this.estado.set('erro'); });
    });
  }
  // troca de base, coordenadas ou regionais feita por outra pessoa
  private ouvirConfig(refReg: DocumentReference, regAtual: string): void {
    onSnapshot(refReg, (s) => {
      const l = (s.data()?.['itens'] as Regional[] | undefined) || null, j = JSON.stringify(l);
      if (s.metadata.hasPendingWrites || j === regAtual) return;
      regAtual = j; this.ouvintes.regionais(l);
    }, () => {});
    this.ouvindo = this.versao(this.config);
    onSnapshot(this.refConfig(), async (s) => {
      const n = s.data() as Config | undefined;
      if (!n || s.metadata.hasPendingWrites || this.saindo) return;
      if (this.versao(n) !== this.ouvindo) { this.recarregar(); return; }
      const mudou = n.coordinates && n.coordinates.id !== this.config.coordinates?.id;
      this.config = n;
      if (mudou) this.ouvintes.coords(await this.lerPartes<Coordenadas>('coordinates', n.coordinates!));
    }, () => {});
  }
  /** Muda quando alguém importa um mês ou liga/desliga o modo de teste. */
  private versao(c: Config): string { return JSON.stringify([c.modoTeste, ...Object.keys(c.months).sort().map((m) => c.months[m].id)]); }
  recarregar(): void { this.saindo = true; location.reload(); }

  // ---------- JSON grande em pedaços ----------
  private async gravarPartes(colecao: Resumos, obj: unknown): Promise<Apontador> {
    const ref = doc(collection(this.db, colecao)), z = await compactar(obj), partes = Math.ceil(z.length / PEDACO);
    for (let i = 0; i < partes; i++) await comPrazo(setDoc(doc(ref, 'parts', String(i)), { dados: Bytes.fromUint8Array(z.slice(i * PEDACO, (i + 1) * PEDACO)) }));
    return { id: ref.id, partes };
  }
  private async lerPartes<T>(colecao: Resumos, { id, partes }: Apontador): Promise<T> {
    const ds = await Promise.all(Array.from({ length: partes }, (_, i) => getDocFromServer(doc(this.db, colecao, id, 'parts', String(i)))));
    if (ds.some((d) => !d.exists())) throw new Error('A base no banco está incompleta.');
    return descompactar<T>(ds.map((d) => (d.data()!['dados'] as Bytes).toUint8Array()));
  }
  /** Resumo que já foi substituído. Se falhar, sobra só um arquivo sem uso. */
  private async apagarPartes(colecao: Resumos, a: Apontador | undefined): Promise<void> {
    if (!a) return;
    const l = writeBatch(this.db);
    for (let i = 0; i < a.partes; i++) l.delete(doc(this.db, colecao, a.id, 'parts', String(i)));
    await l.commit().catch((e) => console.warn('Resumo antigo não apagado', e));
  }

  // ---------- salvar ajustes ----------
  salvar(): void {
    this.sujo = true; this.atualizarEstado();
    clearTimeout(this.timer); this.timer = window.setTimeout(() => this.enviar(), 250);
  }
  private atualizarEstado(): void {
    clearTimeout(this.lento);
    if (!this.sujo && !this.pendentes) { this.estado.set('salvo'); return; }
    this.estado.set(navigator.onLine ? 'salvando' : 'erro');
    this.lento = window.setTimeout(() => this.estado.set('erro'), 5000);
  }
  private enviar(): void {
    clearTimeout(this.timer);
    const itens = diferenca(this.ajustes, this.enviado), por = this.eu, em = serverTimestamp();
    this.sujo = false;
    if (!itens.length) { this.atualizarEstado(); return; }
    const lote = writeBatch(this.db);
    for (const [g, m] of porGrupo(itens, deleteField())) lote.set(this.refGrupo(g), { itens: m, por, em }, { merge: true });
    const linhas = itens.map(([id, j]) => JSON.stringify(resumoDaMudanca(id, this.enviado.get(id), j)));
    for (let i = 0; i < linhas.length; i += 500) {
      const l = linhas.slice(i, i + 500);
      lote.set(doc(collection(this.db, 'history')), { por, em, n: l.length, mudancas: `[${l.join()}]` });
    }
    for (const [id, j] of itens) if (j) this.enviado.set(id, j); else this.enviado.delete(id);
    this.pendentes++; this.atualizarEstado();
    // sem conexão, o Firestore guarda e reenvia sozinho; só rejeita quando o banco recusa
    lote.commit().then(() => { this.pendentes--; this.atualizarEstado(); }, (e) => {
      this.pendentes--; this.saindo = true;
      this.estado.set('recusado'); this.ouvintes.recusado(traduzir(e).message);
      setTimeout(() => location.reload(), 3500);
    });
  }
  /** Espera tudo chegar ao banco (antes de sair ou de trocar a base). */
  async esperar(): Promise<void> {
    if (this.sujo) this.enviar();
    if (!this.pendentes) return;
    await Promise.race([waitForPendingWrites(this.db), new Promise((_, no) => {
      setTimeout(() => no(new Error('Ainda há alterações sem salvar. Confira a conexão e tente de novo.')), 8000);
    })]);
  }

  // ---------- receber ajustes ----------
  private chegou(grupo: string, itens: Record<string, string>): void {
    for (const [id, j] of Object.entries(itens)) if (this.enviado.get(id) !== j) this.fila.set(id, j); else this.fila.delete(id);
    for (const id of this.enviado.keys()) if (!(id in itens) && grupoDe(id) === grupo) this.fila.set(id, null);
    if (this.fila.size) { clearTimeout(this.avisar); this.avisar = window.setTimeout(() => this.descarregar(), 150); }
  }
  private descarregar(): void {
    if (this.arraste.ativo) { this.avisar = window.setTimeout(() => this.descarregar(), 400); return; }
    const meus = new Set(this.sujo ? diferenca(this.ajustes, this.enviado).map(([id]) => id) : []);
    const itens = new Map([...this.fila].filter(([id, j]) => !meus.has(id) && (this.enviado.get(id) ?? null) !== j));
    this.fila = new Map();
    if (!itens.size) return;
    this.mudancas++;
    aplicarItens(this.ajustes, itens, this.enviado);
    this.ouvintes.ajustes();
  }

  // ---------- trocas do administrador ----------
  private async emLotes<T>(itens: T[], fn: (l: WriteBatch, x: T) => void): Promise<void> {
    for (let i = 0; i < itens.length; i += POR_LOTE) {
      const l = writeBatch(this.db);
      itens.slice(i, i + POR_LOTE).forEach((x) => fn(l, x));
      await comPrazo(l.commit());
    }
  }
  /**
   * Troca as OS de um mês: apaga do banco as que estavam lá e grava as novas. Os outros meses não são tocados.
   * Documento com o mesmo nome é regravado por inteiro (uma gravação, em vez de exclusão mais gravação).
   * settings/current só muda no fim: se algo falhar no meio, o painel continua com o mês anterior.
   */
  async trocarMes(mes: string, linhas: Linha[], fonte: string, ajustes: Ajustes, coords: Coordenadas | null, passo: (t: string) => void): Promise<string> {
    await this.esperar();
    const m0 = this.mudancas, antes = this.config, por = this.eu, importadoEm = `${iso(new Date())}T${agoraHora()}`, ids = idsDe(linhas), novos = new Set(ids);
    try {
      passo('Conferindo as OS que já estão no banco…');
      const velhos = (await comPrazo(getDocsFromServer(query(collection(this.db, 'workOrders'), where('month', '==', mes))))).docs.map((d) => d.id).filter((id) => !novos.has(id));
      passo(`Gravando ${linhas.length.toLocaleString('pt-BR')} OS no banco…`);
      await this.emLotes(velhos, (l, id) => l.delete(doc(this.db, 'workOrders', id)));
      await this.emLotes(linhas.map((r, i): [string, Linha] => [ids[i], r]), (l, [id, r]) => l.set(doc(this.db, 'workOrders', id), { ...documentoDe(r), importedAt: serverTimestamp() }));
      const resumo = await this.gravarPartes('workOrderSnapshots', montarBase(linhas, false, { geradoEm: importadoEm, fonte }));
      const coordinates = coords ? { ...(await this.gravarPartes('coordinates', coords)), fonte: coords.fonte || '' } : antes.coordinates;
      const nova: Config = { ...antes, fonte, months: { ...antes.months, [mes]: { ...resumo, total: linhas.length, importadoEm } }, ...(coordinates ? { coordinates } : {}) };
      this.ouvindo = this.versao(nova); // a mudança é minha: não recarregar
      await comPrazo(runTransaction(this.db, async (t) => {
        const a = (await t.get(this.refConfig())).data() as Config;
        if (this.versao(a) !== this.versao(antes) || this.mudancas !== m0) throw new Error('Os dados mudaram enquanto você importava. Recarregue e tente de novo.');
        t.update(this.refConfig(), { ...nova });
        t.set(doc(collection(this.db, 'history')), { por, em: serverTimestamp(), n: linhas.length, mudancas: JSON.stringify([{ acao: 'mês importado', mes, fonte, sairam: velhos.length }]) });
      }));
      this.config = nova;
      await Promise.all([this.apagarPartes('workOrderSnapshots', antes.months[mes]), ...(coords ? [this.apagarPartes('coordinates', antes.coordinates)] : [])]);
    } catch (e) { this.ouvindo = this.versao(antes); throw traduzir(e); }
    this.usarAjustes(ajustes);
    return importadoEm;
  }
  async definirTeste(modoTeste: boolean, ajustes: Ajustes): Promise<void> {
    await this.esperar();
    const antes = this.config, nova = { ...antes, modoTeste };
    this.ouvindo = this.versao(nova);
    try { await comPrazo(updateDoc(this.refConfig(), { modoTeste })); } catch (e) { this.ouvindo = this.versao(antes); throw traduzir(e); }
    this.config = nova; this.usarAjustes(ajustes);
  }
  /** Passa a valer outro conjunto de ajustes; só a diferença é gravada. */
  private usarAjustes(aj: Ajustes): void { this.ajustes = aj; this.salvar(); }
  async salvarCoordenadas(c: Coordenadas): Promise<void> {
    try {
      const antigo = this.config.coordinates, coordinates = { ...(await this.gravarPartes('coordinates', c)), fonte: c.fonte || '' };
      this.config = { ...this.config, coordinates };
      await updateDoc(this.refConfig(), { coordinates });
      await this.apagarPartes('coordinates', antigo);
    } catch (e) { throw traduzir(e); }
  }
  async salvarRegionais(itens: Regional[]): Promise<void> {
    try { await setDoc(doc(this.db, 'settings', 'regions'), { itens, por: this.eu, em: serverTimestamp() }); } catch (e) { throw traduzir(e); }
  }

  // ---------- instalações ----------
  /** Procura as placas na coleção "installations". Lê só os documentos onde elas podem estar. */
  async buscarInstalacoes(placas: Iterable<string>): Promise<Instalacoes> {
    const por = new Map<string, string[]>(), out: Instalacoes = {};
    for (const p of new Set(placas)) { if (!p) continue; const k = parteDaPlaca(p); por.set(k, [...(por.get(k) || []), p]); }
    const fila = [...por];
    const trabalhar = async () => {
      for (let x = fila.pop(); x; x = fila.pop()) {
        const d = await getDoc(doc(this.db, 'installations', x[0]));
        if (!d.exists()) continue;
        const t = await descompactar<Instalacoes>([(d.data()['dados'] as Bytes).toUint8Array()]);
        for (const p of x[1]) if (Object.hasOwn(t, p)) out[p] = t[p];
      }
    };
    try { await Promise.all(Array.from({ length: Math.min(8, PARTES_INSTALACOES) }, trabalhar)); } catch (e) { throw traduzir(e); }
    return out;
  }
}
