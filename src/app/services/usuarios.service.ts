import { Injectable, computed, inject, signal } from '@angular/core';
import { EmailAuthProvider, browserSessionPersistence, createUserWithEmailAndPassword, indexedDBLocalPersistence, reauthenticateWithCredential, sendPasswordResetEmail,
  setPersistence, signInWithEmailAndPassword, signOut, updatePassword } from 'firebase/auth';
import { collection, doc, getDocFromServer, getDocs, onSnapshot, setDoc, updateDoc } from 'firebase/firestore';
import { Papel, Usuario } from '../models/usuario.model';
import { FirebaseService, traduzir } from './firebase.service';

const SEM_ACESSO = 'Seu e-mail ainda não tem acesso ao painel. Peça ao administrador.';
const senhaOk = (s: string) => { if (s.length < 8) throw new Error('A senha precisa ter pelo menos 8 caracteres.'); };

/** Login (Firebase Authentication) e perfis (coleção "users"). */
@Injectable({ providedIn: 'root' })
export class UsuariosService {
  private readonly fb = inject(FirebaseService);
  readonly atual = signal<Usuario | null>(null);
  // Só para esconder botões e avisar antes: quem decide de verdade é o firestore.rules
  readonly podeEditar = computed(() => ['admin', 'editor'].includes(this.atual()?.papel || ''));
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
      if (u?.ativo) { this.atual.set({ ...u, uid: d.id }); return ''; }
    } catch (e) { if ((e as { code?: string }).code !== 'permission-denied') throw traduzir(e); }
    await signOut(this.fb.auth);
    return SEM_ACESSO;
  }
  aoPerderAcesso(fn: () => void): void {
    const eu = this.atual()!;
    onSnapshot(doc(this.fb.db, 'users', eu.uid), (s) => { const u = s.data(); if (!u?.['ativo'] || u['papel'] !== eu.papel) fn(); }, () => {});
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
  async mudar(uid: string, d: { papel?: Papel; ativo?: boolean }): Promise<void> {
    try { await updateDoc(doc(this.fb.db, 'users', uid), d); } catch (e) { throw traduzir(e); }
  }
  async criar(nome: string, email: string, senha: string, papel: Papel): Promise<void> {
    nome = nome.trim(); email = email.trim().toLowerCase();
    if (nome.length < 2 || nome.length > 80) throw new Error('Digite o nome da pessoa.');
    senhaOk(senha);
    try {
      await this.fb.comOutraInstancia(async (auth) => {
        const { user } = await createUserWithEmailAndPassword(auth, email, senha);
        try { await setDoc(doc(this.fb.db, 'users', user.uid), { nome, email, papel, ativo: true }); } catch (e) { await user.delete().catch(() => {}); throw e; }
        await signOut(auth);
      });
    } catch (e) { throw traduzir(e); }
  }
}
