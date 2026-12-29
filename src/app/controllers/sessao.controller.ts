import { Injectable, inject, signal } from '@angular/core';
import { areaDe } from '../models/usuario.model';
import { BancoService } from '../services/banco.service';
import { JanelaService } from '../services/janela.service';
import { OrdensService } from '../services/ordens.service';
import { ToastService } from '../services/toast.service';
import { UsuariosService } from '../services/usuarios.service';

/** Entrada no painel: login, perfil, carga dos dados e saída. */
@Injectable({ providedIn: 'root' })
export class SessaoController {
  private readonly usuarios = inject(UsuariosService);
  private readonly banco = inject(BancoService);
  private readonly ordens = inject(OrdensService);
  private readonly toast = inject(ToastService);
  private readonly janelas = inject(JanelaService);

  readonly etapa = signal<'carregando' | 'login' | 'pronto' | 'erro'>('carregando');
  readonly aviso = signal('');
  readonly erro = signal('');
  readonly usuario = this.usuarios.atual;
  readonly estado = this.banco.estado;

  async iniciar(): Promise<void> {
    if (await this.usuarios.temSessao()) await this.carregar(); else this.etapa.set('login');
  }
  /** Lança erro com o motivo quando o e-mail ou a senha não servem. */
  async entrar(email: string, senha: string, lembrar: boolean): Promise<void> {
    if (!email || !senha) throw new Error('Preencha o e-mail e a senha.');
    this.aviso.set('');
    await this.usuarios.entrar(email, senha, lembrar);
    await this.carregar();
  }
  async cadastrar(nome: string, email: string, senha: string, repetida: string): Promise<void> {
    if (senha !== repetida) throw new Error('As duas senhas não são iguais.');
    this.aviso.set('');
    await this.usuarios.cadastrar(nome, email, senha);
  }
  async recuperarSenha(email: string): Promise<void> {
    if (!email) throw new Error('Digite o seu e-mail acima e clique de novo.');
    await this.usuarios.enviarEmailDeSenha(email);
  }
  private async carregar(): Promise<void> {
    try {
      const motivo = await this.usuarios.carregarPerfil();
      if (motivo) { this.aviso.set(motivo); this.etapa.set('login'); return; }
      this.etapa.set('carregando');
      this.ordens.area.set(areaDe(this.usuarios.atual()));
      this.ordens.carregar(await this.banco.abrir({
        ajustes: () => this.ordens.remontar(),
        coords: (c) => this.ordens.usarCoordenadas(c),
        regionais: (l) => this.ordens.usarRegionais(l),
        recusado: (motivo) => this.toast.mostrar('A alteração não foi salva', `${motivo} O painel vai recarregar.`, 'danger'),
      }));
      this.usuarios.aoPerderAcesso(() => this.banco.recarregar());
      this.etapa.set('pronto');
      this.avisarPedidos();
    } catch (e) { this.erro.set((e as Error).message); this.etapa.set('erro'); }
  }
  private avisarPedidos(): void {
    if (!this.usuarios.admin()) return;
    this.usuarios.listarPedidos().then((l) => {
      if (l.length) this.toast.mostrar(l.length === 1 ? '1 cadastro aguardando aprovação' : `${l.length} cadastros aguardando aprovação`, 'Abra “Usuários e permissões”, no menu, para aprovar.', 'warn');
    }, (e) => console.warn(e));
  }
  abrirUsuarios(): void { this.janelas.abrir('usuarios', null); }
  abrirConta(): void { this.janelas.abrir('conta', null); }
  async sair(): Promise<void> { await this.banco.esperar(); await this.usuarios.sair(); this.banco.recarregar(); }
}
