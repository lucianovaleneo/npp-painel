import { Component, ElementRef, computed, effect, inject, signal, viewChild } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { CalendarioController } from '../../controllers/calendario.controller';
import { ExportacaoController } from '../../controllers/exportacao.controller';
import { OrdensController } from '../../controllers/ordens.controller';
import { PainelController, Tela } from '../../controllers/painel.controller';
import { SessaoController } from '../../controllers/sessao.controller';
import { Aba } from '../../models/lista-ordens.model';
import { JanelaService } from '../../services/janela.service';
import { OrdensService } from '../../services/ordens.service';
import { UsuariosService } from '../../services/usuarios.service';
import { fmtD } from '../../util/datas';
import { adiar } from '../../util/formato';
import { Icone } from '../componentes/icone.directive';
import { PIPES } from '../componentes/pipes';
import { JanelasAbertas } from '../janelas/janelas';
import { Filtros } from './filtros';
import { PeriodoPrazo } from './periodo';

interface ItemMenu { tela: Tela; aba?: Aba; icone: string; nome: string; conta?: 'pend' | 'exec' }

/** Menu lateral, topo, filtros e atalhos de teclado, em volta da tela aberta. */
@Component({
  selector: 'app-estrutura',
  imports: [Filtros, Icone, JanelasAbertas, PeriodoPrazo, PIPES, RouterOutlet],
  templateUrl: './estrutura.html',
  host: { style: 'display: contents', '(document:keydown)': 'tecla($event)' },
})
export class Estrutura {
  readonly painel = inject(PainelController);
  readonly sessao = inject(SessaoController);
  readonly exportacao = inject(ExportacaoController);
  private readonly calendario = inject(CalendarioController);
  private readonly acoes = inject(OrdensController);
  private readonly janelas = inject(JanelaService);
  private readonly ordens = inject(OrdensService);
  private readonly usuarios = inject(UsuariosService);
  private readonly campoBusca = viewChild.required<ElementRef<HTMLInputElement>>('busca');
  private readonly conteudo = viewChild.required<ElementRef<HTMLElement>>('conteudo');

  readonly menu: ItemMenu[] = [
    { tela: 'visao-geral', icone: 'grid', nome: 'Visão geral' },
    { tela: 'ordens', aba: 'pendentes', icone: 'clock', nome: 'Pendentes', conta: 'pend' },
    { tela: 'ordens', aba: 'executadas', icone: 'check', nome: 'Executadas', conta: 'exec' },
    { tela: 'ordens', aba: 'todas', icone: 'list', nome: 'Todas as ordens' },
    { tela: 'servicos', icone: 'tool', nome: 'Serviços' },
    { tela: 'equipes', icone: 'trophy', nome: 'Equipes' },
    { tela: 'calendario', icone: 'calendar', nome: 'Calendário' },
    { tela: 'mapa', icone: 'map', nome: 'Mapa' },
  ];
  readonly recolhido = signal(false);
  readonly menuAberto = signal(false);
  readonly admin = this.usuarios.admin;
  readonly podeExportar = this.usuarios.podeExportar;
  readonly podeImportar = this.usuarios.podeImportar;
  readonly fonte = computed(() => { const b = this.ordens.base(); return { nome: `${b.fonte} · ${b.aba || 'BASE_PCP_CARTEIRA'}`, data: `Importado em ${fmtD(b.geradoEm.slice(0, 10))}${b.teste ? ` · MODO TESTE: ${b.teste}` : ''}` }; });
  readonly estado = computed(() => ({ salvo: 'Tudo salvo', salvando: 'Salvando…', erro: 'Sem conexão. Tentando de novo…', recusado: 'Não foi salvo' })[this.sessao.estado()]);
  readonly buscar = adiar((q: string) => this.painel.buscar(q), 220);

  constructor() {
    effect(() => { this.painel.tela(); this.painel.aba(); this.menuAberto.set(false); this.conteudo().nativeElement.scrollTop = 0; });
    effect(() => document.body.classList.toggle('so-leitura', !this.usuarios.podeEditar()));
  }
  ativo(m: ItemMenu): boolean { return m.tela === this.painel.tela() && (!m.aba || m.aba === this.painel.aba()); }
  ir(m: ItemMenu): void { this.menuAberto.set(false); if (m.aba) this.painel.abrirLista(m.aba, false); else this.painel.ir(m.tela); }
  nova(): void { this.acoes.nova(this.calendario.dia()); }
  alternarMenu(): void { (window.innerWidth < 900 ? this.menuAberto : this.recolhido).update((v) => !v); }
  abrirWhatsApp(): void { this.janelas.abrir('whatsapp', null); }
  importar(campo: HTMLInputElement): void {
    const f = campo.files?.[0];
    campo.value = '';
    if (f) this.janelas.abrir('importarBase', f);
  }

  /** "/" busca, N nova OS, Esc fecha, setas trocam o mês no calendário. */
  tecla(e: KeyboardEvent): void {
    if (e.key === 'Escape') { if (!this.janelas.fecharUltima()) this.calendario.fecharDia(); return; }
    if (/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || '') || this.janelas.aberta() || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === '/') { e.preventDefault(); this.campoBusca().nativeElement.focus(); }
    else if (e.key.toLowerCase() === 'n') { e.preventDefault(); this.nova(); }
    else if (this.painel.tela() === 'calendario' && e.key === 'ArrowLeft') this.calendario.mover(-1);
    else if (this.painel.tela() === 'calendario' && e.key === 'ArrowRight') this.calendario.mover(1);
  }
}
