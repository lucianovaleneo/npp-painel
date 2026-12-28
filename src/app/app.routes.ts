import { CanMatchFn, Routes } from '@angular/router';
import { ABAS } from './models/lista-ordens.model';

const abaValida: CanMatchFn = (_, [aba]) => ABAS.some(([k]) => k === aba?.path);

export const ROTAS: Routes = [
  { path: 'visao-geral', loadComponent: () => import('./views/telas/visao-geral').then((m) => m.VisaoGeral) },
  { path: 'ordens', children: [
    { path: ':aba', canMatch: [abaValida], loadComponent: () => import('./views/telas/lista-ordens').then((m) => m.ListaOrdens) },
    { path: '**', redirectTo: '/ordens/pendentes' },
  ] },
  { path: 'servicos', loadComponent: () => import('./views/telas/servicos').then((m) => m.Servicos) },
  { path: 'equipes', loadComponent: () => import('./views/telas/equipes').then((m) => m.Equipes) },
  { path: 'calendario', loadComponent: () => import('./views/telas/calendario').then((m) => m.Calendario) },
  { path: 'mapa', loadComponent: () => import('./views/telas/mapa').then((m) => m.Mapa) },
  { path: '**', redirectTo: 'visao-geral' },
];
