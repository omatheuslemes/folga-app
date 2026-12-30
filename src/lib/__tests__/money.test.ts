import { describe, expect, it } from 'vitest';
import {
  formatBRL,
  formatCentsForInput,
  parseBRLToCents,
  parseSignedBRLToCents,
  splitInstallments,
} from '@/lib/money';

describe('formatBRL', () => {
  it('formata valores inteiros em centavos no padrão PT-BR', () => {
    expect(formatBRL(0)).toBe('R$ 0,00');
    expect(formatBRL(5)).toBe('R$ 0,05');
    expect(formatBRL(123456)).toBe('R$ 1.234,56');
    expect(formatBRL(-4590)).toBe('-R$ 45,90');
    expect(formatBRL(100000000)).toBe('R$ 1.000.000,00');
  });

  it('aplica sinal positivo quando showSign é true e ignora sinal em zero', () => {
    expect(formatBRL(1500, { showSign: true })).toBe('+R$ 15,00');
    expect(formatBRL(-1500, { showSign: true })).toBe('-R$ 15,00');
    expect(formatBRL(0, { showSign: true })).toBe('R$ 0,00');
  });
});

describe('parseBRLToCents', () => {
  it('converte entradas PT-BR válidas sem usar parseFloat', () => {
    expect(parseBRLToCents('1.234,56')).toBe(123456);
    expect(parseBRLToCents('123,45')).toBe(12345);
    expect(parseBRLToCents('0,05')).toBe(5);
    expect(parseBRLToCents('0,5')).toBe(50);
    expect(parseBRLToCents('100')).toBe(10000);
    expect(parseBRLToCents('R$ 1.234,56')).toBe(123456);
    expect(parseBRLToCents('  R$\u00a02.500,00  ')).toBe(250000);
    expect(parseBRLToCents('1.000')).toBe(100000);
    expect(parseBRLToCents('123.45')).toBe(12345);
    expect(parseBRLToCents('-45,90')).toBe(-4590);
    expect(parseBRLToCents('+10,20')).toBe(1020);
    expect(parseBRLToCents('-0,00')).toBe(0);
  });

  it('rejeita entradas vazias ou malformadas', () => {
    expect(parseBRLToCents('')).toBeNull();
    expect(parseBRLToCents('   ')).toBeNull();
    expect(parseBRLToCents('R$')).toBeNull();
    expect(parseBRLToCents('12,345')).toBeNull();
    expect(parseBRLToCents('12,3,4')).toBeNull();
    expect(parseBRLToCents('12.34,56')).toBeNull();
    expect(parseBRLToCents('abc')).toBeNull();
    expect(parseBRLToCents(',50')).toBeNull();
    expect(parseBRLToCents('10,')).toBeNull();
  });
});

describe('splitInstallments', () => {
  it('coloca o resto na primeira parcela', () => {
    expect(splitInstallments(10000, 3)).toEqual([3334, 3333, 3333]);
    expect(splitInstallments(10001, 3)).toEqual([3335, 3333, 3333]);
    expect(splitInstallments(9000, 3)).toEqual([3000, 3000, 3000]);
    expect(splitInstallments(500, 1)).toEqual([500]);
  });

  it('rejeita entradas inválidas', () => {
    expect(() => splitInstallments(1000, 0)).toThrow(RangeError);
    expect(() => splitInstallments(1000, -2)).toThrow(RangeError);
    expect(() => splitInstallments(10.5, 2)).toThrow(RangeError);
  });
});

describe('parseSignedBRLToCents e formatCentsForInput', () => {
  it('aceita valores negativos, zero e prefixos monetários', () => {
    expect(parseSignedBRLToCents('-250,40')).toBe(-25040);
    expect(parseSignedBRLToCents('−250,40')).toBe(-25040);
    expect(parseSignedBRLToCents('-R$ 250,40')).toBe(-25040);
    expect(parseSignedBRLToCents('R$ -250,40')).toBe(-25040);
    expect(parseSignedBRLToCents('0,00')).toBe(0);
    expect(parseSignedBRLToCents('-0,00')).toBe(0);
    expect(parseSignedBRLToCents('1.234,56')).toBe(123456);
    expect(parseSignedBRLToCents('')).toBeNull();
  });

  it('formata centavos inteiros sem prefixo R$ para inputs', () => {
    expect(formatCentsForInput(0)).toBe('0,00');
    expect(formatCentsForInput(123456)).toBe('1.234,56');
    expect(formatCentsForInput(-25040)).toBe('-250,40');
  });
});
