import { Injectable, computed, inject, signal } from '@angular/core';
import { NOME_SITUACAO, Ordem, diaDe, executada, situacao } from '../../models/ordem.model';
import { nomePeriodo } from '../../models/periodo.model';
import { pontosDe } from '../../models/coordenadas.model';
import { PontoKml, gerarKml } from '../../services/arquivos/gravador';
import { OrdensService } from '../../services/ordens.service';
import { ToastService } from '../../services/toast.service';
import { HOJE, fmtD } from '../../util/datas';
import { NI, baixar, plOS, semAcento } from '../../util/formato';
import { MapaController } from '../mapa.controller';
import { PainelController } from '../painel.controller';

export type QuaisKml = 'sel' | 'mapa' | 'dia';
export type PastaPor = 'alim' | 'prog' | 'tipo' | 'turma';

@Injectable()
export class KmlController {
  private readonly painel = inject(PainelController);
  private readonly mapa = inject(MapaController);
  private readonly ordens = inject(OrdensService);
  private readonly toast = inject(ToastService);

  readonly nSelecionadas = this.mapa.selecionadas().length;
  readonly quais = signal<QuaisKml>(this.nSelecionadas ? 'sel' : 'mapa');
  readonly pasta = signal<PastaPor>('alim');
  readonly equipe = signal('');
  readonly dia = signal((() => { // próximo dia com programação; senão, o último
    const p = this.painel.doPeriodo().filter((r) => !executada(r) && r.prog).map((r) => r.prog).sort();
    return p.find((d) => d >= HOJE) || p[p.length - 1] || HOJE;
  })());

  private readonly unicas = computed(() => {
    const q = this.quais(), base = q === 'sel' ? this.mapa.selecionadas() : q === 'dia' ? this.painel.doPeriodo().filter((r) => !executada(r) && r.prog === this.dia()) : this.mapa.noMapa();
    const por = new Map<string, Ordem>(); // a mesma OS em vários prazos vira um ponto só: fica o prazo mais recente
    for (const r of base) { const o = por.get(r.os); if (!o || r.prazo > o.prazo) por.set(r.os, r); }
    return [...por.values()];
  });
  readonly linhas = computed(() => this.unicas().filter((r) => this.ordens.local(r)));
  readonly semLocal = computed(() => this.unicas().length - this.linhas().length);

  baixar(): void {
    const por = this.pasta(), eq = this.equipe().trim(), doDia = this.quais() === 'dia';
    const nome = (r: Ordem) => (por === 'prog' ? (diaDe(r) ? fmtD(diaDe(r)) : 'Sem data') : r[por] || NI), ordem = (r: Ordem) => (por === 'prog' ? diaDe(r) || '9' : nome(r));
    const pastas = new Map<string, PontoKml[]>(), l = this.linhas().slice().sort((a, b) => ordem(a).localeCompare(ordem(b)) || a.os.localeCompare(b.os));
    for (const r of l) {
      const loc = this.ordens.local(r)!, k = nome(r), s = situacao(r);
      if (!pastas.has(k)) pastas.set(k, []);
      const pontos = pontosDe(loc), varios = pontos.length > 1;
      for (const [i, [lat, lng]] of pontos.entries()) pastas.get(k)!.push({ nome: varios ? `${r.os} (local ${i + 1} de ${pontos.length})` : r.os, lat, lng, cor: s, linhas: [
        `Situação: ${NOME_SITUACAO[s]}`, `Defeito: ${r.desc || r.tipo}`, `Quantidade: ${r.qtd || '—'}`, `HH: ${r.hh || '—'}`, `Alimentador: ${r.alim}`, `Chave: ${r.chave || '—'}`, `Placa: ${r.placa || '—'}`,
        `Região: ${r.regiao}`, `Recurso: ${r.recurso || '—'}`, `Prazo: ${fmtD(r.prazo)}`, `${executada(r) ? 'Executada' : 'Programada'}: ${fmtD(diaDe(r))}`,
        ...(r.turma ? [`Turma: ${r.turma}`] : []), ...(loc.origem === 'aprox' ? ['Local aproximado: posição da placa em outra OS'] : []), ...(varios ? ['Local a confirmar: a placa tem mais de um local cadastrado'] : [])] });
    }
    const titulo = ['OS', eq, doDia ? fmtD(this.dia()) : nomePeriodo(this.painel.periodo(), true)].filter(Boolean).join(' - ');
    const arq = `os_${eq ? semAcento(eq).replace(/[^\w-]+/g, '_') + '_' : ''}${doDia ? this.dia() : HOJE}.kml`;
    baixar(gerarKml(titulo, [...pastas].map(([n, pontos]) => ({ nome: `${n} (${pontos.length})`, pontos }))), arq);
    this.toast.mostrar('KML gerado', `${arq} · ${plOS(l.length)}`);
  }
}
