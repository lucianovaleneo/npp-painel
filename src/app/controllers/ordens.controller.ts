import { Injectable, inject } from '@angular/core';
import { Ordem, dadosDe, diaDe, executada } from '../models/ordem.model';
import { foraDaJanela, podeProgramar } from '../models/programacao.model';
import { JanelaService } from '../services/janela.service';
import { OrdensService } from '../services/ordens.service';
import { ToastService } from '../services/toast.service';
import { UsuariosService } from '../services/usuarios.service';
import { HOJE, MES_ATUAL, fmtD } from '../util/datas';
import { fmtN, plOS } from '../util/formato';
import { PainelController } from './painel.controller';

/** Ações sobre ordens usadas por várias telas: abrir, concluir e programar. */
@Injectable({ providedIn: 'root' })
export class OrdensController {
  private readonly ordens = inject(OrdensService);
  private readonly usuarios = inject(UsuariosService);
  private readonly toast = inject(ToastService);
  private readonly janelas = inject(JanelaService);
  private readonly painel = inject(PainelController);

  /** Cargo sem permissão de editar. O banco também recusa (firestore.rules); aqui é só para avisar antes. */
  bloqueado(): boolean {
    if (this.usuarios.podeEditar()) return false;
    this.toast.mostrar('Sem permissão', 'Seu cargo não permite alterar ordens.', 'warn');
    return true;
  }
  abrir(id: string): void { this.janelas.abrir('ordem', { id }); }
  nova(dia?: string | null): void { if (!this.bloqueado()) this.janelas.abrir('ordem', { dia }); }

  /** Execução = data programada, se já passou; senão, hoje. */
  concluir(id: string): void {
    const r = this.ordens.obter(id);
    if (!r || this.bloqueado()) return;
    const desfazer = this.ordens.alterar([{ id, dados: { status: 'EXECUTADO', exec: r.prog && r.prog <= HOJE ? r.prog : HOJE } }]);
    this.toast.mostrar('Ordem executada', r.os, 'ok', desfazer);
  }
  concluirDia(dia: string): void {
    if (this.bloqueado()) return;
    const itens = this.painel.doPeriodo().filter((r) => !executada(r) && r.prog === dia), exec = dia <= HOJE ? dia : HOJE;
    const desfazer = this.ordens.alterar(itens.map((r) => ({ id: r.id, dados: { status: 'EXECUTADO', exec } })));
    this.toast.mostrar(`${fmtN(itens.length)} ordens executadas`, `Dia ${fmtD(dia)}`, 'ok', desfazer);
  }
  /** Arrastar para um dia: pendente muda a programação; executada muda a data de execução. */
  reagendar(id: string, dia: string): void {
    const r = this.ordens.obter(id);
    if (!r || diaDe(r) === dia || this.bloqueado()) return;
    if (!executada(r) && !podeProgramar(r)) {
      this.toast.mostrar('Não permitido', `${r.os} tem prazo ${r.prazo ? 'em ' + fmtD(r.prazo) : 'não informado'}. Só OS com prazo em ${MES_ATUAL} podem ser programadas.`, 'warn');
      return;
    }
    const fora = foraDaJanela(r, dia);
    if (fora) {
      this.toast.mostrar('Não permitido', fora === 'passada' ? `${fmtD(dia)} já passou.`
        : r.prazo < HOJE ? `${r.os} está atrasada e só pode ser programada até o fim do mês.` : `${r.os} tem prazo em ${fmtD(r.prazo)} e não pode ser programada depois dele.`, 'warn');
      return;
    }
    const desfazer = this.ordens.alterar([{ id, dados: executada(r) ? { exec: dia } : { prog: dia } }]);
    this.toast.mostrar(r.prog || r.exec ? 'Ordem reprogramada' : 'Ordem agendada', `${r.os} → ${fmtD(dia)}`, 'ok', desfazer);
  }
  /** Programa pelo mapa: ignora e informa as que não podem ser programadas. */
  programar(ids: string[], dia: string): void {
    if (this.bloqueado()) return;
    if (dia < HOJE) { this.toast.mostrar('Não permitido', `${fmtD(dia)} já passou.`, 'warn'); return; }
    const rs = ids.map((id) => this.ordens.obter(id)).filter((r): r is Ordem => !!r);
    const ok = rs.filter((r) => podeProgramar(r) && r.prog !== dia && !foraDaJanela(r, dia));
    const fora = rs.filter((r) => !executada(r) && !podeProgramar(r)).length, feitas = rs.filter(executada).length;
    const depois = rs.filter((r) => podeProgramar(r) && foraDaJanela(r, dia)).length, barradas = fora + feitas + depois;
    const motivo = [fora && `${plOS(fora)} com prazo fora de ${MES_ATUAL}`, feitas && `${plOS(feitas)} já ${feitas === 1 ? 'executada' : 'executadas'}`, depois && `${plOS(depois)} com prazo antes dessa data`].filter(Boolean).join(' e ');
    if (!ok.length) {
      this.toast.mostrar(motivo ? 'Não permitido' : 'Nada a mudar', motivo ? `${motivo} não ${barradas === 1 ? 'pode ser programada' : 'podem ser programadas'}.` : `Já estavam em ${fmtD(dia)}.`, 'warn');
      return;
    }
    const desfazer = this.ordens.alterar(ok.map((r) => ({ id: r.id, dados: { ...dadosDe(r), prog: dia } })));
    this.toast.mostrar(`${plOS(ok.length)} ${ok.length === 1 ? 'programada' : 'programadas'} para ${fmtD(dia)}`, motivo ? `Ficaram de fora: ${motivo}.` : '', 'ok', desfazer);
  }
}
