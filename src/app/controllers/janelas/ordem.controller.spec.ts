import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';
import { type Ordem, emBranco } from '../../models/ordem.model';
import { OrdensService } from '../../services/ordens.service';
import { ToastService } from '../../services/toast.service';
import { OrdensController } from '../ordens.controller';
import { PainelController } from '../painel.controller';
import { OrdemController } from './ordem.controller';

describe('formulário da ordem', () => {
  it('não recria a OS que outra pessoa excluiu', () => {
    const antiga = { ...emBranco(), id: 'a', os: 'OS 1', regiao: 'R', alim: 'A', tipo: 'T', prazo: '2020-01-01', status: 'PENDENTE' } as Ordem;
    let atual: Ordem | undefined = antiga;
    const salvar = vi.fn(), mostrar = vi.fn();
    TestBed.configureTestingModule({
      providers: [
        OrdemController,
        { provide: OrdensService, useValue: { obter: () => atual, salvar, lista: () => [] } },
        { provide: PainelController, useValue: {} },
        { provide: OrdensController, useValue: { bloqueado: () => false } },
        { provide: ToastService, useValue: { mostrar } },
      ],
    });
    const c = TestBed.inject(OrdemController);
    c.iniciar('a');
    atual = undefined;
    expect(c.salvar()).toBe(false);
    expect(salvar).not.toHaveBeenCalled();
    expect(mostrar.mock.calls[0][0]).toBe('Nada foi salvo');
  });
});
