import { Injectable } from '@angular/core';
import { FirebaseApp, deleteApp, initializeApp } from 'firebase/app';
import { Auth, browserLocalPersistence, browserSessionPersistence, connectAuthEmulator, inMemoryPersistence, indexedDBLocalPersistence, initializeAuth } from 'firebase/auth';
import { Firestore, connectFirestoreEmulator, getFirestore } from 'firebase/firestore';
import { FIREBASE } from '../../environments/firebase';

const ERROS: Record<string, string> = {
  'auth/invalid-credential': 'E-mail ou senha incorretos.', 'auth/wrong-password': 'E-mail ou senha incorretos.', 'auth/user-not-found': 'E-mail ou senha incorretos.',
  'auth/invalid-login-credentials': 'E-mail ou senha incorretos.', 'auth/invalid-email': 'Digite um e-mail válido.', 'auth/user-disabled': 'Este acesso foi desativado.',
  'auth/too-many-requests': 'Muitas tentativas. Aguarde alguns minutos e tente de novo.', 'auth/network-request-failed': 'Sem conexão com a internet.',
  'auth/email-already-in-use': 'Já existe um acesso com esse e-mail.', 'auth/weak-password': 'A senha precisa ter pelo menos 8 caracteres.',
  'auth/operation-not-allowed': 'O login por e-mail e senha não está ativado no Firebase.', 'permission-denied': 'Seu perfil não permite esta ação.',
  unavailable: 'Sem conexão com o banco de dados.', 'resource-exhausted': 'O limite diário do Firebase foi atingido. Tente de novo amanhã.',
};
/** Troca o erro do Firebase por uma frase em português. */
export function traduzir(e: unknown): Error {
  const codigo = (e as { code?: string })?.code || '', t = ERROS[codigo];
  if (!t) return e instanceof Error ? e : new Error(String(e));
  console.warn(e);
  return Object.assign(new Error(t), { code: codigo });
}

/** Liga o painel ao projeto Firebase, ou ao emulador local com ?emulador=1 em localhost. */
@Injectable({ providedIn: 'root' })
export class FirebaseService {
  readonly emulador = ['localhost', '127.0.0.1'].includes(location.hostname) && new URLSearchParams(location.search).has('emulador');
  private readonly config = this.emulador ? { apiKey: 'teste', projectId: 'demo-npp', authDomain: 'demo-npp.firebaseapp.com' } : FIREBASE;
  private readonly app: FirebaseApp = initializeApp(this.config);
  readonly auth: Auth = this.criarAuth(this.app, true);
  readonly db: Firestore = getFirestore(this.app);

  constructor() {
    if (this.emulador) connectFirestoreEmulator(this.db, '127.0.0.1', 8085);
  }
  private criarAuth(app: FirebaseApp, lembrar: boolean): Auth {
    const a = initializeAuth(app, { persistence: lembrar ? [indexedDBLocalPersistence, browserLocalPersistence, browserSessionPersistence] : inMemoryPersistence });
    a.languageCode = 'pt-BR';
    if (this.emulador) connectAuthEmulator(a, 'http://127.0.0.1:9099', { disableWarnings: true });
    return a;
  }
  /** Segunda instância, para criar um acesso sem trocar o login de quem está usando. */
  async comOutraInstancia<T>(fn: (auth: Auth) => Promise<T>): Promise<T> {
    const app = initializeApp(this.config, 'novo' + Date.now());
    try { return await fn(this.criarAuth(app, false)); } finally { await deleteApp(app); }
  }
}
