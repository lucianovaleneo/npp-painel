import { Injectable } from '@angular/core';

/** O que está sendo arrastado. Enquanto há algo, as mudanças de outras pessoas esperam para não redesenhar a tela no meio. */
@Injectable({ providedIn: 'root' })
export class ArrasteService {
  id = '';
  /** Arrasto feito dentro do mapa (ponteiro, não o arrasto do navegador). */
  noMapa = false;
  get ativo(): boolean { return !!this.id || this.noMapa; }
}
