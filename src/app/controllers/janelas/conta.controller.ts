import { Injectable, inject, signal } from '@angular/core';
import { Papel, Usuario } from '../../models/usuario.model';
import { ToastService } from '../../services/toast.service';
import { UsuariosService } from '../../services/usuarios.service';
import { SessaoController } from '../sessao.controller';

/** Minha conta e, para o administrador, os usuários. */
@Injectable()
export class ContaController {
  private readonly usuarios = inject(UsuariosService);
  private readonly sessao = inject(SessaoController);
  private readonly toast = inject(ToastService);
  readonly eu = this.usuarios.atual;
  readonly admin = this.usuarios.admin;
  readonly lista = signal<Usuario[]>([]);
  readonly erro = signal('');
  readonly ocupado = signal(false);

  private async tentar(fn: () => Promise<void>): Promise<boolean> {
    this.erro.set(''); this.ocupado.set(true);
    try { await fn(); return true; } catch (e) { this.erro.set((e as Error).message); return false; } finally { this.ocupado.set(false); }
  }
  private async listar(): Promise<void> { this.lista.set(await this.usuarios.listar()); }
  iniciar(): void { if (this.admin()) this.tentar(() => this.listar()); }

  mudar(u: Usuario, d: { papel?: Papel; ativo?: boolean }): Promise<boolean> {
    return this.tentar(async () => { try { await this.usuarios.mudar(u.uid, d); this.toast.mostrar('Usuário atualizado'); } finally { await this.listar(); } });
  }
  redefinirSenha(u: Usuario): Promise<boolean> { return this.tentar(async () => { await this.usuarios.enviarEmailDeSenha(u.email); this.toast.mostrar('E-mail enviado', u.email); }); }
  criar(nome: string, email: string, senha: string, papel: Papel): Promise<boolean> {
    return this.tentar(async () => { await this.usuarios.criar(nome, email, senha, papel); await this.listar(); this.toast.mostrar('Usuário criado'); });
  }
  trocarSenha(atual: string, nova: string): Promise<boolean> { return this.tentar(async () => { await this.usuarios.trocarSenha(atual, nova); this.toast.mostrar('Senha alterada'); }); }
  sair(): Promise<boolean> { return this.tentar(() => this.sessao.sair()); }
}
