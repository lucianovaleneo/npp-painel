import { Pipe, PipeTransform } from '@angular/core';
import { fmtD } from '../../util/datas';
import { fmtCompacto, fmtH, fmtN, fmtQ, num } from '../../util/formato';

/** 1.234 */
@Pipe({ name: 'n' }) export class NumeroPipe implements PipeTransform { transform(v: number): string { return fmtN(v); } }
/** 1.234,5 (aceita o texto da planilha; vazio vira —) */
@Pipe({ name: 'q' }) export class QuantidadePipe implements PipeTransform { transform(v: number | string): string { return v === '' ? '—' : fmtQ(num(v)); } }
/** 1.234 h */
@Pipe({ name: 'h' }) export class HorasPipe implements PipeTransform { transform(v: number): string { return fmtH(v); } }
/** 12,3k */
@Pipe({ name: 'compacto' }) export class CompactoPipe implements PipeTransform { transform(v: number): string { return fmtCompacto(v); } }
/** dd/mm/aaaa; com 'curta', dd/mm */
@Pipe({ name: 'data' }) export class DataPipe implements PipeTransform { transform(v: string, curta?: 'curta'): string { return curta ? fmtD(v).slice(0, 5) : fmtD(v); } }

export const PIPES = [NumeroPipe, QuantidadePipe, HorasPipe, CompactoPipe, DataPipe] as const;
