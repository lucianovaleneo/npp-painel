import { Injectable, computed, inject, signal } from '@angular/core';
import { EmailAuthProvider, browserSessionPersistence, createUserWithEmailAndPassword, indexedDBLocalPersistence, reauthenticateWithCredential, sendEmailVerification, sendPasswordResetEmail,
  setPersistence, signInWithEmailAndPassword, signOut, updatePassword, updateProfile } from 'firebase/auth';
import { collection, deleteDoc, doc, getDocFromServer, getDocs, onSnapshot, serverTimestamp, setDoc, updateDoc, writeBatch } from 'firebase/firestore';
import { Area, DOMINIO, PERMISSOES_PADRAO, Papel, Pedido, PermissoesPorCargo, Usuario, emailCorporativo, permissoesDe } from '../models/usuario.model';
import { FirebaseService, traduzir } from './firebase.service';

const SEM_ACESSO = 'Seu e-mail ainda não tem acesso ao painel. Peça ao administrador.';
const nomeOk = (n: string) => { if (n.length < 2 || n.length > 80) throw new Error('Digite o nome da pessoa (de 2 a 80 letras).'); };
const senhaOk = (s: string) => { if (s.length < 8) throw new Error('A senha precisa ter pelo menos 8 caracteres.'); };

/** Login (Firebase Authentication) e perfis (coleção "users"). */
@Injectable({ providedIn: 'root' })
export class UsuariosService {
  private readonly fb = inject(FirebaseService);
  readonly atual = signal<Usuario | null>(null);
  readonly permissoes = signal<PermissoesPorCargo>(PERMISSOES_PADRAO);
  // Só para esconder botões e avisar antes: quem decide de verdade é o firestore.rules
  private readonly minhas = computed(() => permissoesDe(this.atual()?.papel, this.permissoes()));
  readonly podeEditar = computed(() => this.minhas().includes('editar'));
  readonly podeExportar = computed(() => this.minhas().includes('exportar'));
  readonly podeImportar = computed(() => this.minhas().includes('importar'));
  readonly podeRegionais = computed(() => this.minhas().includes('regionais'));
  readonly admin = computed(() => this.atual()?.papel === 'admin');

  /** Há um login guardado neste navegador? */
  async temSessao(): Promise<boolean> {
    await this.fb.auth.authStateReady();
    return !!this.fb.auth.currentUser;
  }
  async entrar(email: string, senha: string, lembrar: boolean): Promise<void> {
    try {
      await setPersistence(this.fb.auth, lembrar ? indexedDBLocalPersistence : browserSessionPersistence);
      await signInWithEmailAndPassword(this.fb.auth, email, senha);
    } catch (e) { throw traduzir(e); }
  }
  /** Ter conta não basta: é preciso um perfil ativo. Devolve o motivo quando não há acesso. */
  async carregarPerfil(): Promise<string> {
    try {
      const d = await getDocFromServer(doc(this.fb.db, 'users', this.fb.auth.currentUser!.uid)), u = d.data() as Usuario | undefined;
      if (u?.ativo) { this.permissoes.set(await this.lerPermissoes()); this.atual.set({ ...u, uid: d.id }); return ''; }
      const motivo = u ? SEM_ACESSO : await this.pedirAcesso();
      await signOut(this.fb.auth);
      return motivo;
    } catch (e) { if ((e as { code?: string }).code !== 'permission-denied') throw traduzir(e); }
    await signOut(this.fb.auth);
    return SEM_ACESSO;
  }
  private tabela(dados: Record<string, unknown> | undefined): PermissoesPorCargo {
    return { ...PERMISSOES_PADRAO, ...(dados?.['cargos'] as Partial<PermissoesPorCargo> | undefined) };
  }
  private async lerPermissoes(): Promise<PermissoesPorCargo> {
    try { return this.tabela((await getDocFromServer(doc(this.fb.db, 'settings', 'permissions'))).data()); } catch (e) {
      if ((e as { code?: string }).code === 'permission-denied') return PERMISSOES_PADRAO; // regras antigas ainda publicadas
      throw e;
    }
  }
  async salvarPermissoes(cargos: PermissoesPorCargo): Promise<void> {
    try {
      await setDoc(doc(this.fb.db, 'settings', 'permissions'), { cargos, por: this.fb.auth.currentUser!.uid, em: serverTimestamp() });
      this.permissoes.set(cargos);
    } catch (e) { throw traduzir(e); }
  }
  /** Conta sem perfil: com o e-mail corporativo confirmado, registra o pedido de acesso. Devolve o aviso. */
  private async pedirAcesso(): Promise<string> {
    const eu = this.fb.auth.currentUser!, email = eu.email || '';
    if (!emailCorporativo(email)) return SEM_ACESSO;
    await eu.reload();
    if (!eu.emailVerified) {
      await sendEmailVerification(eu).catch((e) => console.warn(e)); // reenvios seguidos são limitados pelo Firebase
      return `Falta confirmar o e-mail. Clique no link enviado para ${email} (confira o spam) e entre de novo.`;
    }
    await eu.getIdToken(true); // o banco só aceita o pedido com a confirmação dentro do token
    const ref = doc(this.fb.db, 'accessRequests', eu.uid);
    if (!(await getDocFromServer(ref)).exists()) {
      const nome = (eu.displayName || '').trim();
      await setDoc(ref, { nome: nome.length >= 2 ? nome.slice(0, 80) : email.split('@')[0], email, em: serverTimestamp() });
    }
    return 'Cadastro enviado. Aguarde a aprovação do administrador e entre de novo.';
  }
  /** Cria a conta da própria pessoa e envia o link de confirmação. O acesso só sai com a aprovação. */
  async cadastrar(nome: string, email: string, senha: string): Promise<void> {
    nome = nome.trim(); email = email.trim().toLowerCase();
    if (nome.length < 2 || nome.length > 80) throw new Error('Digite o seu nome.');
    if (!emailCorporativo(email)) throw new Error(`Use o seu e-mail corporativo (nome_usuario${DOMINIO}).`);
    senhaOk(senha);
    try {
      await this.fb.comOutraInstancia(async (auth) => {
        const { user } = await createUserWithEmailAndPassword(auth, email, senha);
        await updateProfile(user, { displayName: nome });
        await sendEmailVerification(user);
        await signOut(auth);
      });
    } catch (e) { throw traduzir(e); }
  }
  /** Chama `fn` quando o próprio cargo, área, permissões ou situação mudam. */
  aoPerderAcesso(fn: () => void): void {
    const eu = this.atual()!, area = JSON.stringify(eu.area ?? null), minhas = () => JSON.stringify(permissoesDe(eu.papel, this.permissoes()));
    onSnapshot(doc(this.fb.db, 'users', eu.uid), (s) => { const u = s.data(); if (!u?.['ativo'] || u['papel'] !== eu.papel || JSON.stringify(u['area'] ?? null) !== area) fn(); }, () => {});
    onSnapshot(doc(this.fb.db, 'settings', 'permissions'), (s) => {
      if (s.metadata.hasPendingWrites) return;
      const antes = minhas();
      this.permissoes.set(this.tabela(s.data()));
      if (minhas() !== antes) fn();
    }, () => {});
  }
  async sair(): Promise<void> { await signOut(this.fb.auth); }

  async enviarEmailDeSenha(email: string): Promise<void> {
    try { await sendPasswordResetEmail(this.fb.auth, email); } catch (e) { throw traduzir(e); }
  }
  async trocarSenha(atual: string, nova: string): Promise<void> {
    senhaOk(nova);
    const u = this.fb.auth.currentUser!;
    try {
      await reauthenticateWithCredential(u, EmailAuthProvider.credential(u.email!, atual));
      await updatePassword(u, nova);
    } catch (e) { throw traduzir(e); }
  }

  // ---------- administração ----------
  async listar(): Promise<Usuario[]> {
    try {
      const s = await getDocs(collection(this.fb.db, 'users'));
      return s.docs.map((d) => ({ ...(d.data() as Usuario), uid: d.id })).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
    } catch (e) { throw traduzir(e); }
  }
  async listarPedidos(): Promise<Pedido[]> {
    try {
      const s = await getDocs(collection(this.fb.db, 'accessRequests'));
      return s.docs.map((d) => ({ uid: d.id, nome: String(d.data()['nome']), email: String(d.data()['email']) })).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
    } catch (e) { throw traduzir(e); }
  }
  async aprovar({ uid, nome, email }: Pedido, papel: Papel, area: Area): Promise<void> {
    try {
      const l = writeBatch(this.fb.db);
      l.set(doc(this.fb.db, 'users', uid), { nome, email, papel, ativo: true, area });
      l.delete(doc(this.fb.db, 'accessRequests', uid));
      await l.commit();
    } catch (e) { throw traduzir(e); }
  }
  async recusar(uid: string): Promise<void> {
    try { await deleteDoc(doc(this.fb.db, 'accessRequests', uid)); } catch (e) { throw traduzir(e); }
  }
  async mudar(uid: string, d: { nome?: string; papel?: Papel; ativo?: boolean; area?: Area }): Promise<void> {
    if (d.nome !== undefined) { d = { ...d, nome: d.nome.trim() }; nomeOk(d.nome!); }
    try { await updateDoc(doc(this.fb.db, 'users', uid), d); } catch (e) { throw traduzir(e); }
  }
  /** Apaga o perfil, que é o que dá acesso. A conta de login continua no Authentication (apagá-la exige o console). */
  async excluir(uid: string): Promise<void> {
    try { await deleteDoc(doc(this.fb.db, 'users', uid)); } catch (e) { throw traduzir(e); }
  }
  async criar(nome: string, email: string, senha: string, papel: Papel, area: Area): Promise<void> {
    nome = nome.trim(); email = email.trim().toLowerCase();
    nomeOk(nome);
    senhaOk(senha);
    try {
      await this.fb.comOutraInstancia(async (auth) => {
        const { user } = await createUserWithEmailAndPassword(auth, email, senha);
        try { await setDoc(doc(this.fb.db, 'users', user.uid), { nome, email, papel, ativo: true, area }); } catch (e) { await user.delete().catch(() => {}); throw e; }
        await signOut(auth);
      });
    } catch (e) { throw traduzir(e); }
  }
}
