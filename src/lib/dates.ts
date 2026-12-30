const MONTHS_SHORT = [
  'Jan',
  'Fev',
  'Mar',
  'Abr',
  'Mai',
  'Jun',
  'Jul',
  'Ago',
  'Set',
  'Out',
  'Nov',
  'Dez',
] as const;

const MONTHS_LONG = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
] as const;

const MONTH_KEY_PATTERN = /^(\d{4})-(\d{2})(?:-\d{2})?$/;
const ISO_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

function parseYearMonth(monthKey: string): { year: number; month: number } {
  const match = MONTH_KEY_PATTERN.exec(monthKey);
  if (!match) {
    throw new RangeError(`Formato de mês inválido: "${monthKey}". Use "YYYY-MM" ou "YYYY-MM-DD".`);
  }

  const yearStr = match[1];
  const monthStr = match[2];

  if (yearStr === undefined || monthStr === undefined) {
    throw new RangeError(`Formato de mês inválido: "${monthKey}".`);
  }

  const year = Number(yearStr);
  const month = Number(monthStr);

  if (!Number.isInteger(year) || !Number.isInteger(month) || month < 1 || month > 12) {
    throw new RangeError(`Mês fora do intervalo válido (01–12): "${monthKey}".`);
  }

  return { year, month };
}

/**
 * Retorna a data local do aparelho no formato 'YYYY-MM-DD' sem converter para UTC.
 */
export function todayISODate(now: Date = new Date()): string {
  const year = String(now.getFullYear()).padStart(4, '0');
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Retorna o mês local atual no formato 'YYYY-MM-01'.
 */
export function currentMonthKey(now: Date = new Date()): string {
  const year = String(now.getFullYear()).padStart(4, '0');
  const month = String(now.getMonth() + 1).padStart(2, '0');
  return `${year}-${month}-01`;
}

/**
 * Desloca um mês ('YYYY-MM' ou 'YYYY-MM-01') por `delta` meses usando apenas aritmética inteira.
 * Sempre retorna 'YYYY-MM-01'.
 */
export function shiftMonth(monthKey: string, delta: number): string {
  if (!Number.isInteger(delta)) {
    throw new RangeError('O deslocamento de meses deve ser um número inteiro.');
  }

  const { year, month } = parseYearMonth(monthKey);
  const totalMonths = year * 12 + (month - 1) + delta;
  const nextYear = Math.floor(totalMonths / 12);
  const nextMonthIndex = ((totalMonths % 12) + 12) % 12;
  const nextMonth = nextMonthIndex + 1;

  return `${String(nextYear).padStart(4, '0')}-${String(nextMonth).padStart(2, '0')}-01`;
}

/**
 * Formata uma chave de mês ('YYYY-MM' ou 'YYYY-MM-01') em PT-BR.
 * Ex.: variant 'short' -> "Dez 2026" | variant 'long' -> "Dezembro de 2026".
 */
export function formatMonthLabel(
  monthKey: string,
  variant: 'short' | 'long' = 'short',
): string {
  const { year, month } = parseYearMonth(monthKey);
  const index = month - 1;

  if (variant === 'long') {
    const label = MONTHS_LONG[index];
    if (!label) {
      throw new RangeError(`Mês inválido: ${month}`);
    }
    return `${label} de ${year}`;
  }

  const label = MONTHS_SHORT[index];
  if (!label) {
    throw new RangeError(`Mês inválido: ${month}`);
  }
  return `${label} ${year}`;
}

/**
 * Deriva a chave de competência ('YYYY-MM-01') a partir de uma data local ('YYYY-MM-DD' ou 'YYYY-MM').
 */
export function monthKeyFromDate(isoDate: string): string {
  const { year, month } = parseYearMonth(isoDate);
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-01`;
}

/**
 * Formata uma data local 'YYYY-MM-DD' para 'DD/MM' sem criar objetos Date.
 */
export function formatShortDate(isoDate: string): string {
  const match = ISO_DATE_PATTERN.exec(isoDate);
  if (!match) {
    throw new RangeError(`Formato de data inválido: "${isoDate}". Use "YYYY-MM-DD".`);
  }

  const monthStr = match[2];
  const dayStr = match[3];
  if (monthStr === undefined || dayStr === undefined) {
    throw new RangeError(`Formato de data inválido: "${isoDate}".`);
  }

  const month = Number(monthStr);
  const day = Number(dayStr);
  if (!Number.isInteger(month) || month < 1 || month > 12 || !Number.isInteger(day) || day < 1 || day > 31) {
    throw new RangeError(`Data fora do intervalo válido: "${isoDate}".`);
  }

  return `${dayStr}/${monthStr}`;
}

/**
 * Alias explícito para formatação longa de mês em PT-BR (ex.: "Dezembro de 2026").
 */
export function formatLongMonthLabel(monthKey: string): string {
  return formatMonthLabel(monthKey, 'long');
}

function daysInMonth(year: number, month: number): number {
  if (month === 2) {
    const isLeap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
    return isLeap ? 29 : 28;
  }
  if (month === 4 || month === 6 || month === 9 || month === 11) {
    return 30;
  }
  return 31;
}

/**
 * Monta uma data local 'YYYY-MM-DD' combinando um mês ('YYYY-MM' ou 'YYYY-MM-01')
 * com um dia opcional de vencimento (com clamp para o último dia válido do mês).
 */
export function dateFromMonthAndDay(monthKey: string, dueDay: number | null): string {
  const { year, month } = parseYearMonth(monthKey);
  const yearStr = String(year).padStart(4, '0');
  const monthStr = String(month).padStart(2, '0');

  if (dueDay === null || !Number.isFinite(dueDay)) {
    return `${yearStr}-${monthStr}-01`;
  }

  const maxDay = daysInMonth(year, month);
  const clampedDay = Math.min(Math.max(1, Math.trunc(dueDay)), maxDay);
  const dayStr = String(clampedDay).padStart(2, '0');
  return `${yearStr}-${monthStr}-${dayStr}`;
}

/**
 * Formata uma chave de mês ('YYYY-MM' ou 'YYYY-MM-01') no código compacto 'MM/AA'.
 * Ex.: '2026-12-01' -> '12/26'.
 */
export function formatMonthShortCode(monthKey: string): string {
  const { year, month } = parseYearMonth(monthKey);
  const monthStr = String(month).padStart(2, '0');
  const shortYear = String(year % 100).padStart(2, '0');
  return `${monthStr}/${shortYear}`;
}
