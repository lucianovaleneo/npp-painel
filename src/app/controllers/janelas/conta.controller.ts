import { Injectable, inject, signal } from '@angular/core';
import { ToastService } from '../../services/toast.service';
import { UsuariosService } from '../../services/usuarios.service';
import { SessaoController } from '../sessao.controller';

/** Minha conta: troca de senha e saída. Os outros usuários ficam em usuarios.controller.ts. */
@Injectable()
export class ContaController {
  private readonly usuarios = inject(UsuariosService);
  private readonly sessao = inject(SessaoController);
  private readonly toast = inject(ToastService);
  readonly eu = this.usuarios.atual;
  readonly erro = signal('');
  readonly ocupado = signal(false);

  private async tentar(fn: () => Promise<void>): Promise<boolean> {
    this.erro.set(''); this.ocupado.set(true);
    try { await fn(); return true; } catch (e) { this.erro.set((e as Error).message); return false; } finally { this.ocupado.set(false); }
  }
  trocarSenha(atual: string, nova: string): Promise<boolean> { return this.tentar(async () => { await this.usuarios.trocarSenha(atual, nova); this.toast.mostrar('Senha alterada'); }); }
  sair(): Promise<boolean> { return this.tentar(() => this.sessao.sair()); }
}
