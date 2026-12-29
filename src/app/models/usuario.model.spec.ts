import { describe, expect, it } from 'vitest';
import { PERMISSOES_PADRAO, SEM_AREA, TUDO, areaDe, faltaArea, naArea, normalizar, permissoesDe } from './usuario.model';

const os = { regiao: 'Vitória da Conquista', setor: 'SUDOESTE', superint: 'OESTE SUDOESTE' };

describe('cargos e permissões', () => {
  it('administrador pode tudo; cargos seguem a tabela', () => {
    expect(permissoesDe('admin', PERMISSOES_PADRAO)).toEqual(['editar', 'exportar', 'importar', 'regionais']);
    expect(permissoesDe('supervisor', PERMISSOES_PADRAO)).toEqual(['editar', 'exportar']);
    expect(permissoesDe('tecnico', PERMISSOES_PADRAO)).toEqual([]);
  });
  it('perfis antigos continuam como antes até a reclassificação', () => {
    expect(permissoesDe('editor', PERMISSOES_PADRAO)).toEqual(['editar', 'exportar']);
    expect(permissoesDe('leitura', PERMISSOES_PADRAO)).toEqual(['exportar']);
    expect(areaDe({ papel: 'leitura' })).toEqual(TUDO);
  });
  it('atualizar a base exige editar', () => expect(normalizar(['importar'])).toEqual(['editar', 'importar']));
});

describe('área do usuário', () => {
  it('cargo sem área não vê nada; administrador vê tudo', () => {
    expect(areaDe({ papel: 'gerente' })).toEqual(SEM_AREA);
    expect(naArea(os, areaDe({ papel: 'gerente' }))).toBe(false);
    expect(areaDe({ papel: 'admin', area: SEM_AREA })).toEqual(TUDO);
  });
  it('filtra por regional sem acento nem maiúsculas, por setor e por superintendência', () => {
    expect(naArea(os, { campo: 'regiao', valores: ['VITORIA DA CONQUISTA'] })).toBe(true);
    expect(naArea(os, { campo: 'setor', valores: ['SUDOESTE'] })).toBe(true);
    expect(naArea(os, { campo: 'superint', valores: ['NORTE'] })).toBe(false);
  });
  it('exige a área ao gravar um cargo', () => {
    expect(faltaArea('tecnico', SEM_AREA)).toBeTruthy();
    expect(faltaArea('tecnico', TUDO)).toBe('');
    expect(faltaArea('admin', SEM_AREA)).toBe('');
  });
});
