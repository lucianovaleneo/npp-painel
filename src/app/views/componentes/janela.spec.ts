import { TestBed } from '@angular/core/testing';
import { MolduraJanela } from './janela';
import { JanelaService } from '../../services/janela.service';

describe('moldura das janelas', () => {
  async function montar() {
    const f = TestBed.createComponent(MolduraJanela), janelas = TestBed.inject(JanelaService);
    janelas.abrir('usuarios', null);
    f.componentRef.setInput('j', janelas.pilha()[0]);
    f.componentRef.setInput('titulo', 'Teste');
    f.componentRef.setInput('icone', 'user');
    await f.whenStable();
    return { el: f.nativeElement as HTMLElement, janelas };
  }
  const apertar = (alvo: Element) => { const e = new MouseEvent('mousedown', { bubbles: true, cancelable: true }); alvo.dispatchEvent(e); return e; };

  it('não cancela o clique dentro da janela (os campos precisam receber o foco)', async () => {
    const { el, janelas } = await montar();
    expect(apertar(el.querySelector('.modal__body')!).defaultPrevented).toBe(false);
    expect(janelas.aberta()).toBe(true);
  });
  it('fecha ao clicar no fundo', async () => {
    const { el, janelas } = await montar();
    apertar(el.querySelector('.modal')!);
    expect(janelas.aberta()).toBe(false);
  });
});
