import { chaveRegional } from './regionais.model';

/** Cargos configuráveis pelo administrador. O administrador pode tudo e vê tudo. */
export type Cargo = 'superintendente' | 'gerente' | 'supervisor' | 'tecnico' | 'analista';
/** editor e leitura são os perfis antigos: valem até o administrador escolher o cargo de cada pessoa. */
export type Papel = 'admin' | Cargo | 'editor' | 'leitura';
export const PAPEIS: Record<Papel, string> = {
  admin: 'Administrador', superintendente: 'Superintendente', gerente: 'Gerente', supervisor: 'Supervisor', tecnico: 'Técnico', analista: 'Analista',
  editor: 'Programador (antigo)', leitura: 'Só leitura (antigo)',
};
export const CARGOS: Cargo[] = ['superintendente', 'gerente', 'supervisor', 'tecnico', 'analista'];
/** O que se pode atribuir a alguém. */
export const PAPEIS_NOVOS: Papel[] = ['admin', ...CARGOS];
const antigo = (p: Papel) => p === 'editor' || p === 'leitura';

export type Permissao = 'editar' | 'exportar' | 'importar' | 'regionais';
export const PERMISSOES: [Permissao, string][] = [
  ['editar', 'Programar, editar, criar e excluir OS'], ['exportar', 'Exportar e gerar relatórios'],
  ['importar', 'Atualizar base e coordenadas'], ['regionais', 'Atribuir regionais'],
];
export type PermissoesPorCargo = Record<Cargo, Permissao[]>;
// os mesmos valores estão no firestore.rules, para quando ninguém salvou a tabela
export const PERMISSOES_PADRAO: PermissoesPorCargo = {
  superintendente: ['exportar'], gerente: ['exportar'], supervisor: ['editar', 'exportar'], analista: ['editar', 'exportar'], tecnico: [],
};
/** Atualizar a base também regrava agendamentos: sem poder editar, o banco recusaria. */
export const normalizar = (l: Permissao[]): Permissao[] => PERMISSOES.map(([k]) => k).filter((k) => l.includes(k) || (k === 'editar' && l.includes('importar')));
export function permissoesDe(papel: Papel | undefined, tabela: PermissoesPorCargo): Permissao[] {
  if (!papel) return [];
  if (papel === 'admin') return PERMISSOES.map(([k]) => k);
  if (papel === 'editor') return ['editar', 'exportar'];
  if (papel === 'leitura') return ['exportar'];
  return tabela[papel] || [];
}

// ---------- área ----------
export type CampoArea = 'tudo' | 'superint' | 'setor' | 'regiao';
export interface Area { campo: CampoArea; valores: string[] }
export const CAMPOS_AREA: [CampoArea, string][] = [['regiao', 'Regionais'], ['setor', 'Setores'], ['superint', 'Superintendências'], ['tudo', 'Toda a base']];
export const TUDO: Area = { campo: 'tudo', valores: [] };
export const SEM_AREA: Area = { campo: 'regiao', valores: [] };
export function areaDe(u: { papel: Papel; area?: Area } | null): Area {
  if (!u) return SEM_AREA;
  if (u.papel === 'admin') return TUDO;
  return u.area || (antigo(u.papel) ? TUDO : SEM_AREA);
}
export function naArea(r: { regiao: string; setor: string; superint: string }, a: Area): boolean {
  if (a.campo === 'tudo') return true;
  if (a.campo === 'regiao') { const k = chaveRegional(r.regiao); return a.valores.some((v) => chaveRegional(v) === k); }
  return a.valores.includes(r[a.campo]);
}
/** Motivo para não gravar o cargo com essa área ('' = pode). */
export function faltaArea(papel: Papel, area: Area): string {
  return papel !== 'admin' && !antigo(papel) && area.campo !== 'tudo' && !area.valores.length ? 'Escolha a área da pessoa.' : '';
}

export interface Usuario { uid: string; nome: string; email: string; papel: Papel; ativo: boolean; area?: Area }
/** Cadastro feito pela própria pessoa, esperando um administrador (coleção accessRequests). */
export interface Pedido { uid: string; nome: string; email: string }
export const DOMINIO = '@neoenergia.com';
// a mesma regra está no firestore.rules
export const emailCorporativo = (e: string) => /^[^@\s]+@neoenergia\.com$/i.test(e.trim());
