export type Papel = 'admin' | 'editor' | 'leitura';
export interface Usuario { uid: string; nome: string; email: string; papel: Papel; ativo: boolean }
export const PAPEIS: Record<Papel, string> = { admin: 'Administrador', editor: 'Programador', leitura: 'Só leitura' };
export const LISTA_PAPEIS = Object.entries(PAPEIS) as [Papel, string][];
/** Cadastro feito pela própria pessoa, esperando um administrador (coleção accessRequests). */
export interface Pedido { uid: string; nome: string; email: string }
export const DOMINIO = '@neoenergia.com';
// a mesma regra está no firestore.rules
export const emailCorporativo = (e: string) => /^[^@\s]+@neoenergia\.com$/i.test(e.trim());
