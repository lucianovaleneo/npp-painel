import { describe, expect, it } from 'vitest';
import { lerCoordenadas, localDe, pontosDe } from './coordenadas.model';

describe('coordenadas', () => {
  it('prioridade: importado, instalações pela placa, BASE_EQM pela OS e, por fim, pela placa', () => {
    const c = { os: { A: [1, 1] as [number, number] }, placa: { P: [2, 2] as [number, number] } }, r = { os: 'A', placa: 'P' };
    expect(localDe(r, c)?.ponto).toEqual([1, 1]);
    expect(localDe({ os: 'B', placa: 'P' }, c)?.origem).toBe('aprox');
    expect(localDe(r, { ...c, inst: { P: [3, 3] } })?.ponto).toEqual([3, 3]);
    expect(localDe(r, { ...c, inst: { P: [3, 3] }, imp: { os: {}, placa: { P: [4, 4] } } })?.ponto).toEqual([4, 4]);
    expect(localDe({ os: 'B', placa: '' }, c)).toBeNull();
  });
  it('placa com vários locais: vale o mais perto da coordenada da OS; sem ela, todos ficam a confirmar', () => {
    const c = { os: { A: [-14.5, -41.5] as [number, number] }, placa: {}, inst: { P: [[-15, -42], [-14.51, -41.5], [-13, -40]] as [number, number][] } };
    expect(localDe({ os: 'A', placa: 'P' }, c)).toEqual({ ponto: [-14.51, -41.5], origem: 'placa' });
    expect(pontosDe(localDe({ os: 'B', placa: 'P' }, c)!)).toEqual(c.inst.P);
  });
  it('lê o formato do instalacoes.json e descarta pontos fora do Brasil', () => {
    const l = lerCoordenadas({ origem: 'x', registros: 2, placas: { A1: [-15.6, -40.9], B2: [40, 10] } });
    expect([l.placa, l.n, l.fora]).toEqual([{ A1: [-15.6, -40.9] }, 1, 1]);
  });
});
