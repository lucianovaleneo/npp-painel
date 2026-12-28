export type Papel = 'admin' | 'editor' | 'leitura';
export interface Usuario { uid: string; nome: string; email: string; papel: Papel; ativo: boolean }
export const PAPEIS: Record<Papel, string> = { admin: 'Administrador', editor: 'Programador', leitura: 'Só leitura' };
export const LISTA_PAPEIS = Object.entries(PAPEIS) as [Papel, string][];
