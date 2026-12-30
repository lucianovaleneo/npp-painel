import { beforeAll, describe, expect, it, vi } from 'vitest';
import type { Ordem } from './ordem.model';
import type { BaseOS } from './base.model';
import { type Linha, contaNoTeste, documentoDe, idsDe, linhasDaBase, mesDaLinha, mesDoId, montarBase } from './planilha.model';
import { baseDeTeste } from './base-de-teste.spec-util';

// HOJE é calculado ao carregar o módulo: a data é fixada antes e os modelos entram por import dinâmico.
// Os valores esperados foram conferidos com a planilha (Agent.md, seções 4 e 10).
let base: BaseOS, ordens: Ordem[], dez: Ordem[];
let m: {
  base: typeof import('./base.model'); reg: typeof import('./regionais.model'); per: typeof import('./periodo.model'); ind: typeof import('./indicadores.model');
  fil: typeof import('./filtros.model'); eq: typeof import('./equipes.model'); prog: typeof import('./programacao.model'); rel: typeof import('./relatorios.model'); ord: typeof import('./ordem.model');
};
beforeAll(async () => {
  vi.useFakeTimers({ now: new Date(2026, 11, 25, 10), toFake: ['Date'] });
  m = {
    base: await import('./base.model'), reg: await import('./regionais.model'), per: await import('./periodo.model'), ind: await import('./indicadores.model'), fil: await import('./filtros.model'),
    eq: await import('./equipes.model'), prog: await import('./programacao.model'), rel: await import('./relatorios.model'), ord: await import('./ordem.model'),
  };
  base = baseDeTeste();
  ordens = [...m.base.montarOrdens(base, m.base.semAjustes(), m.reg.indiceRegionais(m.reg.REGIONAIS_PADRAO)).values()];
  dez = m.per.doPeriodo(ordens, m.per.periodoDo('mes'));
  return () => vi.useRealTimers();
});
const soma = (l: Ordem[]) => l.reduce((a, r) => a + (parseFloat(r.qtd) || 0), 0);

describe('base e período', () => {
  it('lê a base inteira', () => {
    expect(ordens.length).toBe(80775);
    expect(ordens.filter(m.ord.executada).length).toBe(62284);
  });
  it('abre no mês atual pela coluna PRAZO; OS e serviços são contas diferentes', () => {
    expect(dez.length).toBe(3507);
    expect(dez.filter(m.ord.executada).length).toBe(1861);
    expect(Math.round(soma(dez))).toBe(482485);
  });
});

describe('meta', () => {
  const p = { atalho: 'mes', de: '2026-12-01', ate: '2026-12-31' } as const;
  it('segue o exemplo do usuário: 581 ÷ ((946 ÷ 31) × 20) = 95,2%', () => expect(m.ind.calcularMeta([], p, 946, 581, '2026-12-21')?.pct).toBe(95.2));
  it('período futuro não tem percentual', () => expect(m.ind.calcularMeta([], p, 946, 0, '2026-11-10')?.pct).toBeNull());
  it('período encerrado usa todos os dias', () => expect(m.ind.calcularMeta([], p, 200, 100, '2027-02-01')?.pct).toBe(50));
});

describe('filtros', () => {
  it('OU dentro do campo, E entre campos', () => {
    const f = { ...m.fil.filtrosVazios(), regiao: ['BRUMADO', 'GUANAMBI'] };
    expect(m.fil.filtrar(dez, f).length).toBe(287 + 192);
    expect(m.fil.filtrar(dez, { ...f, tipo: ['PODA'] }).every((r) => r.tipo === 'PODA' && f.regiao.includes(r.regiao))).toBe(true);
  });
  it('são interligados: um campo mostra só o que existe com os outros', () => {
    const p = m.per.periodoDo('mes'), f = { ...m.fil.filtrosVazios(), regiao: ['BRUMADO'] }, o = m.fil.opcoesDosFiltros(ordens, f, p);
    expect(o.tipo.reduce((a, [, n]) => a + n, 0)).toBe(287);
    expect(o.regiao.reduce((a, [, n]) => a + n, 0)).toBe(3507); // o próprio campo não se limita
  });
  it('setor e superintendência vêm da tabela de regionais', () => {
    expect(m.fil.filtrar(dez, { ...m.fil.filtrosVazios(), setor: ['SUDOESTE'], superint: ['OESTE SUDOESTE'] }).length).toBe(1389);
    expect(m.fil.filtrar(dez, { ...m.fil.filtrosVazios(), setor: ['OESTE'] }).length).toBe(926);
  });
});

describe('equipes', () => {
  it.each([['2026-12-14', '2026-12-20', 77, 735, 364], ['2026-12-01', '2026-12-31', 124, 1816, 1096], ['2026-10-01', '2026-12-31', 184, 4356, 2320], ['2026-01-01', '2026-12-31', 335, 22402, 13068]])(
    '%s a %s', (de, ate, turmas, os, he) => {
      const { ranking } = m.eq.classificar(m.eq.execucoesUnicas(ordens), de, ate, 'n', m.eq.escalasPorTurma(ordens));
      expect([ranking.length, ranking.reduce((a, g) => a + g.n, 0)]).toEqual([turmas, os]);
      if (he) expect(ranking.reduce((a, g) => a + (g.he || 0), 0)).toBe(he);
    });
  it('NOME e NOMEPD são a mesma turma, com a escala de quem a tiver', () => {
    expect(['CLB091349PD', 'CLB061638BPD', 'CLB091349'].map(m.ord.nomeDaTurma)).toEqual(['CLB091349', 'CLB061638B', 'CLB091349']);
    const { ranking } = m.eq.classificar(m.eq.execucoesUnicas(ordens), '2026-01-01', '2026-12-31', 'n', m.eq.escalasPorTurma(ordens));
    expect(ranking.filter((g) => g.turma.startsWith('CLB091349')).map((g) => [g.turma, g.escala])).toEqual([['CLB091349', 'TURNO (6X3)']]);
  });
  it('HE: 4 h por dia; 20 h no fim de semana da escala 5x2; sem escala, sem valor', () => {
    expect(m.eq.heDe('ADM (5X2)', ['2026-12-18', '2026-12-19'])).toBe(24);
    expect(m.eq.heDe('TURNO (6X3)', ['2026-12-18', '2026-12-19'])).toBe(8);
    expect(m.eq.heDe('', ['2026-12-18'])).toBeNull();
  });
});

describe('programação', () => {
  it('só pendente com prazo no mês atual pode ser programada', () => {
    const pode = ordens.filter(m.prog.podeProgramar);
    expect(pode.length).toBe(1646);
    expect(pode.every((r) => r.status !== 'EXECUTADO' && r.prazo.startsWith('2026-12'))).toBe(true);
  });
  it('só de hoje até o prazo; atrasada vai até o fim do mês', () => {
    const f = m.prog.foraDaJanela, r = { status: 'PENDENTE', prazo: '2026-12-28' };
    expect([f(r, '2026-12-24'), f(r, '2026-12-25'), f(r, '2026-12-28'), f(r, '2026-12-29')]).toEqual(['passada', '', '', 'prazo']);
    const vencida = { status: 'PENDENTE', prazo: '2026-12-10' };
    expect([f(vencida, '2026-12-10'), f(vencida, '2026-12-31'), f(vencida, '2027-01-01')]).toEqual(['passada', '', 'prazo']);
    expect(f({ status: 'EXECUTADO', prazo: '2026-12-28' }, '2026-12-01')).toBe('');
  });
  it('redistribui sem passar do prazo, do mês, de fim de semana e do Natal', () => {
    const p = m.prog.planejar(dez, m.prog.opcoesPadrao());
    expect(p.ok).toBe(true);
    expect(p.itens.length).toBe(1646);
    expect(p.itens.every(([r, d]) => d >= '2026-12-25' && d <= r.prazo && d <= '2026-12-31')).toBe(true);
    expect(new Set(p.itens.map(([, d]) => d))).toEqual(new Set(['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31']));
  });
  it('bloco pequeno do mesmo alimentador fica em um dia só', () => {
    const p = m.prog.planejar(dez, m.prog.opcoesPadrao()), media = p.itens.length / p.diasOk.length, dias = new Map<string, Set<string>>(), n = new Map<string, number>();
    for (const [r, d] of p.itens) { dias.set(r.alim, (dias.get(r.alim) || new Set()).add(d)); n.set(r.alim, (n.get(r.alim) || 0) + 1); }
    for (const [a, q] of n) if (q <= media) expect(dias.get(a)!.size).toBe(1);
  });
  it('respeita as OS filtradas', () => {
    const l = dez.filter((r) => r.regiao === 'BRUMADO');
    expect(m.prog.planejar(l, m.prog.opcoesPadrao()).itens.every(([r]) => r.regiao === 'BRUMADO')).toBe(true);
  });
  it('resetar volta à data de antes e preserva o que foi movido à mão', () => {
    const [a, b] = dez.filter(m.prog.podeProgramar), aj = { ...m.base.semAjustes(), redist: { [a.id]: { de: '', para: '2026-12-28' }, [b.id]: { de: '', para: '2026-12-28' } } };
    const r = m.prog.planejarReset([{ ...a, prog: '2026-12-28' }, { ...b, prog: '2026-12-30' }], 'redist', base, aj);
    expect(r.itens.map(([o, d]) => [o.id, d])).toEqual([[a.id, '']]);
    expect(r.manuais).toBe(1);
  });
});

describe('relatório sem direcionamento', () => {
  it.each([['tudo', 1223], ['ano', 312], ['mes', 15]] as const)('%s', (p, n) => expect(m.rel.semDirecionamento(m.per.doPeriodo(ordens, m.per.periodoDo(p))).length).toBe(n));
});

describe('importação do mês', () => {
  const info = { geradoEm: '', fonte: 'x' }, MES = '2026-12';
  let linhas: Linha[], doMes: Linha[], outras: Linha[];
  beforeAll(() => { linhas = linhasDaBase(base); doMes = linhas.filter((r) => mesDaLinha(r) === MES); outras = linhas.filter((r) => mesDaLinha(r) !== MES); });

  it('cada linha vira um documento com nome próprio, que não muda se a ordem do arquivo mudar', () => {
    const ids = idsDe(linhas);
    expect(new Set(ids).size).toBe(80775);
    expect(ids.every((id) => /^[\w-]+$/.test(id) && mesDoId(id))).toBe(true);
    expect(new Set(idsDe([...linhas].reverse()))).toEqual(new Set(ids));
  });
  it('nenhum mês passa da cota diária de gravações, com folga para a importação do dia', () => {
    const n = (a: string) => linhas.filter((r) => mesDaLinha(r).startsWith(a)).length;
    expect([n('2027'), n('2026'), n('2025'), n('2024')]).toEqual([2596, 37711, 34141, 6327]);
    expect([...new Set(linhas.map(mesDaLinha))].every((x) => n(x) * 2 < 19000)).toBe(true);
  });
  it('o documento guarda a planilha como ela veio, sem o modo de teste', () => {
    const i = linhas.findIndex((r) => r['status'] === 'PENDENTE' && r['prog']), d = documentoDe(linhas[i]);
    expect([d['STATUS'], d['DATA_EXEC'], d['month']]).toEqual(['PENDENTE', linhas[i]['prog'], linhas[i]['prazo'].slice(0, 7)]);
    expect(linhas.filter(contaNoTeste).length).toBe(13020);
  });
  it('mantém o agendamento na mesma OS, mesmo se a planilha mudar a placa, e solta o de OS que saiu', () => {
    const antes = montarBase([...outras, ...doMes], true, info), pend = [...m.base.montarOrdens(antes, m.base.semAjustes(), new Map()).values()].filter(m.prog.podeProgramar);
    const unica = (r: Ordem) => doMes.filter((x) => x['os'] === r.os).length === 1, [a, b, c] = pend.filter(unica);
    const edits = Object.fromEntries([a, b, c].map((r) => [r.id, { ...m.ord.dadosDe(r), prog: '2026-12-29' }]));
    const novas = doMes.filter((x) => x['os'] !== c.os).map((x) => (x['os'] === b.os ? { ...x, placa: 'NOVA1' } : x)).reverse();
    const depois = montarBase([...outras, ...novas], true, info), [aj, st] = m.base.migrarAjustes(antes, depois, { ...m.base.semAjustes(), edits });
    expect([st.mantidos, st.perdidos]).toEqual([2, 1]);
    expect(aj.edits[a.id].prog).toBe('2026-12-29');
    const nb = Object.entries(aj.edits).find(([id]) => id !== a.id)!;
    expect([m.base.valorNaBase(depois, 'os', nb[0]), nb[1].placa, nb[1].prog]).toEqual([b.os, 'NOVA1', '2026-12-29']);
  });
});
