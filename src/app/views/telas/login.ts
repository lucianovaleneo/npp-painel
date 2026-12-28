import { Component, ElementRef, afterNextRender, inject, signal, viewChild } from '@angular/core';
import { SessaoController } from '../../controllers/sessao.controller';

@Component({
  selector: 'app-login',
  template: `
    <div class="login">
      <form class="login__box" novalidate aria-labelledby="lgTitulo" (submit)="$event.preventDefault(); entrar(email.value, senha.value, fica.checked)">
        <svg class="login__logo" viewBox="0 0 64 64" aria-hidden="true"><rect width="64" height="64" rx="18" fill="#00A443" /><path d="M35 10 18 36h12l-3 18 17-27H32z" fill="#fff" /></svg>
        <h2 id="lgTitulo">Entrar no painel</h2>
        <p>NPP - Núcleo de Produção e Produtividade</p>
        <div class="field"><label for="lgEmail">E-mail</label><input #email id="lgEmail" name="email" type="email" autocomplete="username"></div>
        <div class="field"><label for="lgSenha">Senha</label><input #senha id="lgSenha" name="senha" type="password" autocomplete="current-password"></div>
        <label class="login__fica"><input #fica type="checkbox" name="fica"> Manter conectado neste computador</label>
        @if (mensagem(); as m) {<p class="login__erro" [class.is-ok]="m.ok" role="alert">{{ m.texto }}</p>}
        <button class="btn btn--primary" type="submit" [disabled]="ocupado()">{{ ocupado() ? 'Entrando…' : 'Entrar' }}</button>
        <button class="login__link" type="button" [disabled]="ocupado()" (click)="recuperar(email.value)">Esqueci a senha ou é meu primeiro acesso</button>
      </form>
    </div>`,
  host: { style: 'display: contents' },
})
export class Login {
  private readonly sessao = inject(SessaoController);
  private readonly campoEmail = viewChild.required<ElementRef<HTMLInputElement>>('email');
  readonly mensagem = signal(this.sessao.aviso() ? { texto: this.sessao.aviso(), ok: false } : null);
  readonly ocupado = signal(false);
  constructor() { afterNextRender(() => this.campoEmail().nativeElement.focus()); }

  private async tentar(fn: () => Promise<void>): Promise<void> {
    this.ocupado.set(true); this.mensagem.set(null);
    try { await fn(); } catch (e) { this.mensagem.set({ texto: (e as Error).message, ok: false }); } finally { this.ocupado.set(false); }
  }
  entrar(email: string, senha: string, fica: boolean): Promise<void> {
    return this.tentar(async () => { await this.sessao.entrar(email.trim(), senha, fica); if (this.sessao.aviso()) throw new Error(this.sessao.aviso()); });
  }
  recuperar(email: string): Promise<void> {
    return this.tentar(async () => {
      await this.sessao.recuperarSenha(email.trim());
      this.mensagem.set({ texto: 'Se esse e-mail tiver acesso, você vai receber um link para criar a senha. Confira também o spam.', ok: true });
    });
  }
}
