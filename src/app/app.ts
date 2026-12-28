import { Component, inject } from '@angular/core';
import { SessaoController } from './controllers/sessao.controller';
import { Avisos } from './views/componentes/avisos';
import { Login } from './views/telas/login';
import { Estrutura } from './views/estrutura/estrutura';

/** Raiz: abertura e login; a estrutura do painel só entra depois que os dados chegam. */
@Component({
  selector: 'app-root',
  imports: [Avisos, Estrutura, Login],
  template: `
    @if (sessao.etapa() === 'pronto') {<app-estrutura />}
    @if (sessao.etapa() === 'login') {<app-login />}
    <div class="splash" [class.is-done]="sessao.etapa() === 'pronto' || sessao.etapa() === 'login'" role="status" aria-live="polite">
      <div class="splash__inner">
        <svg class="splash__logo" viewBox="0 0 64 64" aria-hidden="true">
          <defs><linearGradient id="sg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#C3E08E" /><stop offset="1" stop-color="#00A443" /></linearGradient></defs>
          <rect width="64" height="64" rx="18" fill="url(#sg)" /><path d="M35 10 18 36h12l-3 18 17-27H32z" fill="#fff" />
        </svg>
        <div class="splash__title">Painel de Ordens de Serviço</div>
        <div class="splash__sub">{{ sessao.erro() ? 'Erro ao carregar os dados: ' + sessao.erro() : 'Carregando carteira de manutenção (BASE_PCP_CARTEIRA)…' }}</div>
        @if (!sessao.erro()) {<div class="splash__bar"><span></span></div>}
      </div>
    </div>
    <app-avisos />`,
  host: { style: 'display: contents' },
})
export class App {
  readonly sessao = inject(SessaoController);
  constructor() { this.sessao.iniciar(); }
}
