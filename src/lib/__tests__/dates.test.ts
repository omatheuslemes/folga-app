import { describe, expect, it } from 'vitest';
import {
  currentMonthKey,
  formatLongMonthLabel,
  formatMonthLabel,
  formatShortDate,
  monthKeyFromDate,
  shiftMonth,
  todayISODate,
} from '@/lib/dates';

describe('shiftMonth', () => {
  it('faz virada de ano corretamente sem usar Date', () => {
    expect(shiftMonth('2026-12-01', 1)).toBe('2027-01-01');
    expect(shiftMonth('2027-01-01', -1)).toBe('2026-12-01');
    expect(shiftMonth('2026-12', 1)).toBe('2027-01-01');
  });

  it('suporta deslocamentos de múltiplos meses e delta zero', () => {
    expect(shiftMonth('2026-06-01', 0)).toBe('2026-06-01');
    expect(shiftMonth('2026-01-01', 25)).toBe('2028-02-01');
    expect(shiftMonth('2026-03-01', -15)).toBe('2024-12-01');
  });

  it('rejeita formatos ou deltas inválidos', () => {
    expect(() => shiftMonth('2026-13-01', 1)).toThrow(RangeError);
    expect(() => shiftMonth('2026-00-01', 1)).toThrow(RangeError);
    expect(() => shiftMonth('invalido', 1)).toThrow(RangeError);
    expect(() => shiftMonth('2026-01-01', 1.5)).toThrow(RangeError);
  });
});

describe('formatMonthLabel', () => {
  it('formata meses em PT-BR nas variantes curta e longa', () => {
    expect(formatMonthLabel('2026-12-01')).toBe('Dez 2026');
    expect(formatMonthLabel('2026-12-01', 'short')).toBe('Dez 2026');
    expect(formatMonthLabel('2026-12-01', 'long')).toBe('Dezembro de 2026');
    expect(formatMonthLabel('2027-01-01', 'long')).toBe('Janeiro de 2027');
  });
});

describe('todayISODate e currentMonthKey', () => {
  it('usa componentes locais sem sofrer deslocamento de fuso UTC', () => {
    const lateNightLocal = new Date(2026, 11, 31, 23, 55, 0);
    expect(todayISODate(lateNightLocal)).toBe('2026-12-31');
    expect(currentMonthKey(lateNightLocal)).toBe('2026-12-01');
  });
});

describe('monthKeyFromDate, formatShortDate e formatLongMonthLabel', () => {
  it('deriva competência e formata data curta sem usar Date', () => {
    expect(monthKeyFromDate('2026-12-30')).toBe('2026-12-01');
    expect(formatShortDate('2026-12-30')).toBe('30/12');
    expect(formatShortDate('2027-01-05')).toBe('05/01');
    expect(formatLongMonthLabel('2026-12-01')).toBe('Dezembro de 2026');
  });

  it('rejeita datas curtas inválidas', () => {
    expect(() => formatShortDate('2026-13-01')).toThrow(RangeError);
    expect(() => formatShortDate('30/12/2026')).toThrow(RangeError);
  });
});
