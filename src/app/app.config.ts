import { ApplicationConfig, LOCALE_ID, provideBrowserGlobalErrorListeners, provideZonelessChangeDetection } from '@angular/core';
import { NavigationError, provideRouter, withNavigationErrorHandler, withRouterConfig } from '@angular/router';
import { ROTAS } from './app.routes';

/** Depois de uma publicação, uma aba antiga pede um arquivo que não existe mais: recarrega uma vez, já na tela pedida. */
function versaoNova(e: NavigationError): void {
  const agora = Date.now(), antes = +(sessionStorage.getItem('recarregou') || 0);
  if (!/import|module|chunk/i.test(String(e.error?.message)) || agora - antes < 30_000) return;
  sessionStorage.setItem('recarregou', String(agora));
  location.assign(e.url);
}

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideZonelessChangeDetection(),
    // mantém ?emulador=1 ao navegar: sem ele, recarregar a página levaria o teste para o banco real
    provideRouter(ROTAS, withRouterConfig({ defaultQueryParamsHandling: 'preserve' }), withNavigationErrorHandler(versaoNova)),
    { provide: LOCALE_ID, useValue: 'pt-BR' },
  ],
};
