import { Component, ElementRef, afterNextRender, inject, signal, viewChild } from '@angular/core';
import { SessaoController } from '../../controllers/sessao.controller';

@Component({
  selector: 'app-login',
  template: `
    <div class="login">
      <form class="login__box" novalidate aria-labelledby="lgTitulo" (submit)="$event.preventDefault(); enviar($any($event.target))">
        <svg class="login__logo" viewBox="0 0 64 64" aria-hidden="true"><rect width="64" height="64" rx="18" fill="#00A443" /><path d="M35 10 18 36h12l-3 18 17-27H32z" fill="#fff" /></svg>
        <h2 id="lgTitulo">{{ criando() ? 'Criar conta' : 'Entrar no painel' }}</h2>
        <p>NPP - Núcleo de Produção e Produtividade</p>
        @if (criando()) {<div class="field"><label for="lgNome">Nome completo</label><input id="lgNome" name="nome" type="text" autocomplete="name"></div>}
        <div class="field"><label for="lgEmail">{{ criando() ? 'E-mail corporativo' : 'E-mail' }}</label><input #email id="lgEmail" name="email" type="email" autocomplete="username" [placeholder]="criando() ? 'nome_usuario@neoenergia.com' : ''"></div>
        <div class="field"><label for="lgSenha">Senha</label><input id="lgSenha" name="senha" type="password" [autocomplete]="criando() ? 'new-password' : 'current-password'"></div>
        @if (criando()) {<div class="field"><label for="lgRepete">Repita a senha</label><input id="lgRepete" name="repete" type="password" autocomplete="new-password"></div>}
        @else {<label class="login__fica"><input type="checkbox" name="fica"> Manter conectado neste computador</label>}
        @if (mensagem(); as m) {<p class="login__erro" [class.is-ok]="m.ok" role="alert">{{ m.texto }}</p>}
        <button class="btn btn--primary" type="submit" [disabled]="ocupado()">{{ ocupado() ? 'Aguarde…' : criando() ? 'Criar conta' : 'Entrar' }}</button>
        @if (!criando()) {<button class="login__link" type="button" [disabled]="ocupado()" (click)="recuperar(email.value)">Esqueci a senha ou é meu primeiro acesso</button>}
        <button class="login__link" type="button" [disabled]="ocupado()" (click)="alternar()">{{ criando() ? 'Já tenho conta' : 'Criar conta com e-mail corporativo' }}</button>
      </form>
    </div>`,
  host: { style: 'display: contents' },
})
export class Login {
  private readonly sessao = inject(SessaoController);
  private readonly campoEmail = viewChild.required<ElementRef<HTMLInputElement>>('email');
  readonly mensagem = signal(this.sessao.aviso() ? { texto: this.sessao.aviso(), ok: false } : null);
  readonly ocupado = signal(false);
  readonly criando = signal(false);
  constructor() { afterNextRender(() => this.campoEmail().nativeElement.focus()); }

  private async tentar(fn: () => Promise<void>): Promise<void> {
    this.ocupado.set(true); this.mensagem.set(null);
    try { await fn(); } catch (e) { this.mensagem.set({ texto: (e as Error).message, ok: false }); } finally { this.ocupado.set(false); }
  }
  alternar(): void { this.criando.update((v) => !v); this.mensagem.set(null); }
  enviar(f: HTMLFormElement): Promise<void> {
    const campo = (n: string) => f.elements.namedItem(n) as HTMLInputElement, email = campo('email').value.trim(), senha = campo('senha').value;
    if (!this.criando()) {
      const fica = campo('fica').checked;
      return this.tentar(async () => { await this.sessao.entrar(email, senha, fica); if (this.sessao.aviso()) throw new Error(this.sessao.aviso()); });
    }
    const nome = campo('nome').value, repetida = campo('repete').value;
    return this.tentar(async () => {
      await this.sessao.cadastrar(nome, email, senha, repetida);
      f.reset(); this.criando.set(false);
      this.mensagem.set({ texto: `Enviamos um link de confirmação para ${email.toLowerCase()}. Clique nele (confira o spam) e depois entre aqui.`, ok: true });
    });
  }
  recuperar(email: string): Promise<void> {
    return this.tentar(async () => {
      await this.sessao.recuperarSenha(email.trim());
      this.mensagem.set({ texto: 'Se esse e-mail tiver acesso, você vai receber um link para criar a senha. Confira também o spam.', ok: true });
    });
  }
}
