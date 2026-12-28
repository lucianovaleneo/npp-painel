import { Injectable, computed, inject, linkedSignal, signal, untracked } from '@angular/core';
import { SECOES_ZAP, SecaoZap, ZAP_CURTO, textoWhatsApp } from '../../models/relatorios.model';
import { OrdensService } from '../../services/ordens.service';
import { ToastService } from '../../services/toast.service';
import { PainelController } from '../painel.controller';

const todas = () => new Set<SecaoZap>(SECOES_ZAP.map(([k]) => k));
const secoes = signal<ReadonlySet<SecaoZap>>(todas());

@Injectable()
export class WhatsAppController {
  private readonly painel = inject(PainelController);
  private readonly ordens = inject(OrdensService);
  private readonly toast = inject(ToastService);
  readonly opcoes = SECOES_ZAP;
  readonly secoes = secoes;
  readonly modelo = computed(() => { const s = this.secoes(); return s.size === SECOES_ZAP.length ? 'completo' : s.size === ZAP_CURTO.length && ZAP_CURTO.every((k) => s.has(k)) ? 'curto' : ''; });
  /** Pode ser editado; só é refeito quando as seções mudam. */
  readonly texto = linkedSignal({ source: this.secoes, computation: (s) => untracked(() => textoWhatsApp(this.painel.doPeriodo(), this.painel.periodo(), this.painel.filtros(), !!this.ordens.base().teste, s)) });

  usarModelo(m: string): void { this.secoes.set(m === 'completo' ? todas() : new Set(ZAP_CURTO)); }
  alternar(k: SecaoZap, v: boolean): void { this.secoes.update((s) => { const n = new Set(s); if (v) n.add(k); else n.delete(k); return n; }); }
  async copiar(): Promise<boolean> {
    let ok = true;
    try { await navigator.clipboard.writeText(this.texto()); } catch { ok = false; }
    this.toast.mostrar(ok ? 'Texto copiado' : 'Não foi possível copiar', ok ? 'Cole na conversa do WhatsApp' : 'Selecione o texto e copie manualmente.', ok ? 'ok' : 'warn');
    return ok;
  }
  // o texto vai pela área de transferência, não pelo endereço: sem limite de tamanho e sem dados na URL
  async copiarEAbrir(): Promise<void> { if (await this.copiar()) window.open('https://web.whatsapp.com/', '_blank', 'noopener'); }
}
