import { Directive, OnDestroy, inject, input, signal } from '@angular/core';
import { ArrasteService } from '../../services/arraste.service';

/** Torna o elemento arrastável, levando o id da OS. Quem recebe usa ArrasteService ou o dado text/plain. */
@Directive({
  selector: '[appArrastar]',
  host: { draggable: 'true', '[class.is-dragging]': 'arrastando()', '(dragstart)': 'comecar($event)', '(dragend)': 'terminar()' },
})
export class Arrastar implements OnDestroy {
  readonly appArrastar = input.required<string>();
  readonly arrastando = signal(false);
  private readonly arraste = inject(ArrasteService);

  comecar(e: DragEvent): void {
    e.dataTransfer!.setData('text/plain', this.appArrastar());
    e.dataTransfer!.effectAllowed = 'move';
    this.arraste.id = this.appArrastar(); this.arrastando.set(true);
  }
  terminar(): void { this.arrastando.set(false); this.arraste.id = ''; }
  // ao soltar, a tela redesenha e o elemento pode sumir antes do dragend
  ngOnDestroy(): void { if (this.arrastando()) this.arraste.id = ''; }
}
