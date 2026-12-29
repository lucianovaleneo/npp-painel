import { Injectable, inject, signal } from '@angular/core';
import { Papel, Pedido, Usuario } from '../../models/usuario.model';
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
  readonly pedidos = signal<Pedido[]>([]);
  readonly erro = signal('');
  readonly ocupado = signal(false);

  private async tentar(fn: () => Promise<void>): Promise<boolean> {
    this.erro.set(''); this.ocupado.set(true);
    try { await fn(); return true; } catch (e) { this.erro.set((e as Error).message); return false; } finally { this.ocupado.set(false); }
  }
  private async listar(): Promise<void> {
    const [usuarios, pedidos] = await Promise.all([this.usuarios.listar(), this.usuarios.listarPedidos()]);
    this.lista.set(usuarios); this.pedidos.set(pedidos);
  }
  iniciar(): void { if (this.admin()) this.tentar(() => this.listar()); }

  mudar(u: Usuario, d: { papel?: Papel; ativo?: boolean }): Promise<boolean> {
    return this.tentar(async () => { try { await this.usuarios.mudar(u.uid, d); this.toast.mostrar('Usuário atualizado'); } finally { await this.listar(); } });
  }
  aprovar(p: Pedido, papel: Papel): Promise<boolean> {
    return this.tentar(async () => { try { await this.usuarios.aprovar(p, papel); this.toast.mostrar('Acesso liberado', p.email); } finally { await this.listar(); } });
  }
  recusar(p: Pedido): Promise<boolean> {
    return this.tentar(async () => { try { await this.usuarios.recusar(p.uid); this.toast.mostrar('Cadastro recusado', p.email, 'warn'); } finally { await this.listar(); } });
  }
  redefinirSenha(u: Usuario): Promise<boolean> { return this.tentar(async () => { await this.usuarios.enviarEmailDeSenha(u.email); this.toast.mostrar('E-mail enviado', u.email); }); }
  criar(nome: string, email: string, senha: string, papel: Papel): Promise<boolean> {
    return this.tentar(async () => { await this.usuarios.criar(nome, email, senha, papel); await this.listar(); this.toast.mostrar('Usuário criado'); });
  }
  trocarSenha(atual: string, nova: string): Promise<boolean> { return this.tentar(async () => { await this.usuarios.trocarSenha(atual, nova); this.toast.mostrar('Senha alterada'); }); }
  sair(): Promise<boolean> { return this.tentar(() => this.sessao.sair()); }
}
