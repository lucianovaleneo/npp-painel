import { Blob as BlobNode, File as FileNode } from 'node:buffer';
import { describe, expect, it, vi } from 'vitest';
import { linhasDaBase, montarBase } from '../../models/planilha.model';
import { compactar, descompactar } from './gzip';
import { gerarCsv, gerarKml, gerarXlsx } from './gravador';
import { lerPlanilha } from './leitor-planilha';

// o Blob do jsdom não tem stream()
vi.stubGlobal('Blob', BlobNode);
vi.stubGlobal('File', FileNode);

const CAB = ['OS_CORRECAO', 'REGIAO', 'ALIMENTADOR', 'DEFEITO', 'QTD', 'TIPO_DEFEITO', 'PRAZO', 'DATA_EXEC', 'STATUS'];
const LINHA = ['OS 1/2026', 'BRUMADO', 'BRD-01P3', 'ÁRVORE > PODA MT > ALTO(A) = 3', 1234.5, 'PODA', '31/12/2026', '10/12/2026', 'PENDENTE'];

describe('arquivos', () => {
  it.each(['csv', 'xlsx'])('o que o painel exporta em %s ele lê de volta', async (tipo) => {
    const b = tipo === 'csv' ? gerarCsv(CAB, [LINHA]) : gerarXlsx('BASE_PCP_CARTEIRA', CAB, [LINHA]);
    const p = await lerPlanilha(new File([b], 'x.' + tipo)), info = { geradoEm: '', fonte: 'x' }, base = montarBase(p.rows, false, info), v = (f: string) => base.dic[base.cols[f][0]];
    expect(['os', 'desc', 'qtd', 'prazo', 'prog', 'exec', 'status'].map(v)).toEqual(['OS 1/2026', LINHA[3], '1234.5', '2026-12-31', '2026-12-10', '', 'PENDENTE']);
    const t = montarBase(p.rows, true, info);
    expect(t.dic[t.cols['status'][0]]).toBe('EXECUTADO');
    expect(linhasDaBase(t)).toEqual(linhasDaBase(base)); // o modo de teste não altera a linha guardada
  });
  it('CSV exportado no modo de teste volta a ser como veio da planilha', async () => {
    const obs = 'TESTE: status PENDENTE alterado para EXECUTADO (linha já tinha DATA_EXEC)';
    const p = await lerPlanilha(new File([gerarCsv([...CAB, 'OBSERVACAO_PAINEL'], [[...LINHA.slice(0, 8), 'EXECUTADO', obs]])], 'x.csv'));
    const info = { geradoEm: '', fonte: 'x' }, t = montarBase(p.rows, true, info);
    expect([p.rows[0]['status'], t.dic[t.cols['status'][0]]]).toEqual(['PENDENTE', 'EXECUTADO']);
  });
  it('CSV não leva fórmula para o Excel e o texto volta igual', async () => {
    const b = gerarCsv([...CAB, 'OBSERVACAO_PAINEL'], [[...LINHA, '=1+1'], [...LINHA, '-12,5']]);
    expect(await b.text()).toContain(`"'=1+1"`);
    expect((await lerPlanilha(new File([b], 'x.csv'))).rows.map((r) => r['obs'])).toEqual(['=1+1', '-12,5']);
  });
  it('recusa arquivo sem as colunas obrigatórias', async () => {
    await expect(lerPlanilha(new File([gerarCsv(['A'], [['1']])], 'x.csv'))).rejects.toThrow(/Colunas obrigatórias/);
  });
  it('KML escapa o texto da planilha', async () => {
    const t = await gerarKml('T', [{ nome: 'P & Q', pontos: [{ nome: '<b>', linhas: ['a & b'], lat: -14.5, lng: -41.5, cor: 'pend' }] }]).text();
    expect(t).toContain('-41.5,-14.5');
    expect(t).not.toContain('<b>');
    expect(new DOMParser().parseFromString(t, 'text/xml').querySelector('parsererror')).toBeNull();
  });
  it('gzip vai e volta em pedaços', async () => {
    const o = { a: 'ação '.repeat(500) }, z = await compactar(o);
    expect(await descompactar([z.slice(0, 20), z.slice(20)])).toEqual(o);
  });
});
