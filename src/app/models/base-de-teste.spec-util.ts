import { readFileSync } from 'node:fs';
import { BaseOS } from './base.model';

/** Base real versionada em data/ordens.js (modo de teste ligado, importada em 21/12/2026). Só para os testes. */
export function baseDeTeste(): BaseOS {
  const t = readFileSync('data/ordens.js', 'utf8');
  return JSON.parse(t.slice(t.indexOf('{'), t.lastIndexOf('}') + 1));
}
