import { Injectable, computed, inject, signal } from '@angular/core';
import { CARGOS, PAPEIS_NOVOS, Area, Cargo, Papel, Pedido, Permissao, PermissoesPorCargo, Usuario, faltaArea, normalizar } from '../../models/usuario.model';
import { OrdensService } from '../../services/ordens.service';
import { ToastService } from '../../services/toast.service';
import { UsuariosService } from '../../services/usuarios.service';

/** Painel do administrador: aprovação de cadastros, cargos, áreas, senhas e permissões. */
@Injectable()
export class UsuariosController {
  private readonly usuarios = inject(UsuariosService);
  private readonly ordens = inject(OrdensService);
  private readonly toast = inject(ToastService);
  readonly eu = this.usuarios.atual;
  readonly lista = signal<Usuario[]>([]);
  readonly pedidos = signal<Pedido[]>([]);
  readonly permissoes = signal<PermissoesPorCargo>(this.usuarios.permissoes());
  readonly erro = signal('');
  readonly ocupado = signal(false);
  /** uid do usuário esperando o segundo clique para ser excluído. */
  readonly confirmando = signal('');
  /** O que pode ser escolhido em cada tipo de área: a tabela de regionais mais o que houver na base. */
  readonly opcoes = computed(() => {
    const t = this.ordens.regionais(), l = this.ordens.todas();
    const unicos = (v: string[]) => [...new Set(v.filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
    return {
      tudo: [] as string[],
      regiao: unicos([...t.map((r) => r.regional), ...l.map((r) => r.regiao)]),
      setor: unicos(t.map((r) => r.setor)),
      superint: unicos(t.map((r) => r.superintendencia)),
    };
  });

  private async tentar(fn: () => Promise<void>): Promise<boolean> {
    this.erro.set(''); this.ocupado.set(true);
    try { await fn(); return true; } catch (e) { this.erro.set((e as Error).message); return false; } finally { this.ocupado.set(false); }
  }
  private async listar(): Promise<void> {
    const [usuarios, pedidos] = await Promise.all([this.usuarios.listar(), this.usuarios.listarPedidos()]);
    this.lista.set(usuarios); this.pedidos.set(pedidos);
  }
  iniciar(): void { this.tentar(() => this.listar()); }

  private conferir(papel: Papel, area: Area): void {
    const falta = PAPEIS_NOVOS.includes(papel) ? faltaArea(papel, area) : 'Escolha o cargo da pessoa.';
    if (falta) throw new Error(falta);
  }
  private alterar(fn: () => Promise<void>, aviso: string, detalhe?: string): Promise<boolean> {
    return this.tentar(async () => { try { await fn(); this.toast.mostrar(aviso, detalhe); } finally { await this.listar(); } });
  }
  aprovar(p: Pedido, papel: Papel, area: Area): Promise<boolean> {
    return this.alterar(async () => { this.conferir(papel, area); await this.usuarios.aprovar(p, papel, area); }, 'Acesso liberado', p.email);
  }
  recusar(p: Pedido): Promise<boolean> { return this.alterar(() => this.usuarios.recusar(p.uid), 'Cadastro recusado', p.email); }
  salvar(u: Usuario, nome: string, papel: Papel, area: Area): Promise<boolean> {
    return this.alterar(async () => { this.conferir(papel, area); await this.usuarios.mudar(u.uid, { nome, papel, area }); }, 'Usuário atualizado', u.email);
  }
  ativar(u: Usuario, ativo: boolean): Promise<boolean> { return this.alterar(() => this.usuarios.mudar(u.uid, { ativo }), ativo ? 'Usuário reativado' : 'Usuário desativado', u.email); }
  /** O primeiro clique pede confirmação; o segundo exclui. */
  async excluir(u: Usuario): Promise<void> {
    if (this.confirmando() !== u.uid) { this.confirmando.set(u.uid); return; }
    this.confirmando.set('');
    await this.alterar(() => this.usuarios.excluir(u.uid), 'Usuário excluído', u.email);
  }
  redefinirSenha(u: Usuario): Promise<boolean> { return this.tentar(async () => { await this.usuarios.enviarEmailDeSenha(u.email); this.toast.mostrar('E-mail enviado', u.email); }); }
  criar(nome: string, email: string, senha: string, papel: Papel, area: Area): Promise<boolean> {
    return this.tentar(async () => { this.conferir(papel, area); await this.usuarios.criar(nome, email, senha, papel, area); await this.listar(); this.toast.mostrar('Usuário criado'); });
  }
  marcar(cargo: Cargo, p: Permissao, v: boolean): void {
    this.permissoes.update((t) => ({ ...t, [cargo]: normalizar(v ? [...t[cargo], p] : t[cargo].filter((x) => x !== p)) }));
  }
  salvarPermissoes(): Promise<boolean> {
    return this.tentar(async () => {
      const t = this.permissoes(), tabela = Object.fromEntries(CARGOS.map((c) => [c, normalizar(t[c])])) as PermissoesPorCargo;
      await this.usuarios.salvarPermissoes(tabela);
      this.toast.mostrar('Permissões salvas', 'Quem estiver com o painel aberto recarrega.');
    });
  }
}
