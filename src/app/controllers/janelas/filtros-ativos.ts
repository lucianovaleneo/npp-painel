import { inject } from '@angular/core';
import { filtrosAtivos } from '../../models/filtros.model';
import { nomePeriodo } from '../../models/periodo.model';
import { MES_ATE, MES_DE } from '../../util/datas';
import { PainelController } from '../painel.controller';

/** Filtros que limitam quais OS entram em redistribuir e resetar (o período conta quando corta o mês atual). */
export function usarFiltrosAtivos(): () => { coluna: string; valor: string }[] {
  const painel = inject(PainelController);
  return () => {
    const p = painel.periodo(), corta = p.de > MES_DE || (!!p.ate && p.ate < MES_ATE);
    return [...filtrosAtivos(painel.filtros()), ...(corta ? [{ coluna: 'Prazo', valor: nomePeriodo(p, true) }] : [])];
  };
}
