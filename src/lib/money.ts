export interface FormatBRLOptions {
  showSign?: boolean;
}

function addThousandsDots(integerDigits: string): string {
  return integerDigits.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

/**
 * Formata um valor inteiro em centavos para moeda brasileira (ex.: "R$ 1.234,56").
 * Usa apenas aritmética inteira para evitar imprecisão de ponto flutuante.
 */
export function formatBRL(cents: number, options?: FormatBRLOptions): string {
  if (!Number.isFinite(cents)) {
    return 'R$ 0,00';
  }

  const normalized = Math.trunc(cents);
  const absCents = Math.abs(normalized);
  const reais = Math.trunc(absCents / 100);
  const centavos = absCents % 100;

  const formattedReais = addThousandsDots(String(reais));
  const formattedCentavos = String(centavos).padStart(2, '0');

  let prefix = '';
  if (normalized < 0) {
    prefix = '-';
  } else if (normalized > 0 && options?.showSign) {
    prefix = '+';
  }

  return `${prefix}R$ ${formattedReais},${formattedCentavos}`;
}

/**
 * Converte uma string monetária PT-BR para centavos inteiros via manipulação de string.
 * Aceita formatos como "123,45", "1.234,56", "100", "R$ 1.234,56", "0,05", "-45,90".
 * Retorna null para entradas vazias ou inválidas.
 */
export function parseBRLToCents(raw: string): number | null {
  const withoutCurrency = raw
    .replace(/\u00a0/g, ' ')
    .replace(/R\$/gi, '')
    .trim()
    .replace(/\s+/g, '');

  if (withoutCurrency.length === 0) {
    return null;
  }

  let sign = 1;
  let body = withoutCurrency;

  if (body.startsWith('-')) {
    sign = -1;
    body = body.slice(1);
  } else if (body.startsWith('+')) {
    body = body.slice(1);
  }

  if (body.length === 0) {
    return null;
  }

  const commaCount = (body.match(/,/g) ?? []).length;
  const dotCount = (body.match(/\./g) ?? []).length;

  let integerPart = '';
  let fractionPart = '';

  if (commaCount > 1) {
    return null;
  }

  if (commaCount === 1) {
    const parts = body.split(',');
    const intRaw = parts[0];
    const fracRaw = parts[1];

    if (intRaw === undefined || fracRaw === undefined) {
      return null;
    }

    if (intRaw.length === 0 || fracRaw.length === 0 || fracRaw.length > 2) {
      return null;
    }

    if (!/^\d+$/.test(fracRaw)) {
      return null;
    }

    if (dotCount > 0) {
      if (!/^\d{1,3}(\.\d{3})+$/.test(intRaw)) {
        return null;
      }
      integerPart = intRaw.replace(/\./g, '');
    } else {
      if (!/^\d+$/.test(intRaw)) {
        return null;
      }
      integerPart = intRaw;
    }

    fractionPart = fracRaw.padEnd(2, '0');
  } else if (dotCount > 1) {
    if (!/^\d{1,3}(\.\d{3})+$/.test(body)) {
      return null;
    }
    integerPart = body.replace(/\./g, '');
    fractionPart = '00';
  } else if (dotCount === 1) {
    const parts = body.split('.');
    const intRaw = parts[0];
    const fracRaw = parts[1];

    if (intRaw === undefined || fracRaw === undefined || intRaw.length === 0 || fracRaw.length === 0) {
      return null;
    }

    if (!/^\d+$/.test(intRaw) || !/^\d+$/.test(fracRaw)) {
      return null;
    }

    if (fracRaw.length === 3 && intRaw.length <= 3) {
      // Ex.: "1.000" ou "12.500" (separador de milhar sem centavos)
      integerPart = intRaw + fracRaw;
      fractionPart = '00';
    } else if (fracRaw.length <= 2) {
      // Ex.: "123.45" ou "12.5" (ponto decimal)
      integerPart = intRaw;
      fractionPart = fracRaw.padEnd(2, '0');
    } else {
      return null;
    }
  } else {
    if (!/^\d+$/.test(body)) {
      return null;
    }
    integerPart = body;
    fractionPart = '00';
  }

  const normalizedDigits = `${integerPart}${fractionPart}`.replace(/^0+(?=\d)/, '');
  const numericValue = Number(normalizedDigits);

  if (!Number.isSafeInteger(numericValue)) {
    return null;
  }

  if (numericValue === 0) {
    return 0;
  }

  return sign * numericValue;
}

/**
 * Converte uma string monetária PT-BR com sinal opcional para centavos inteiros.
 * Aceita "-250,40", "-R$ 250,40", "R$ -250,40", "0,00" e "+100".
 * Usa manipulação de string inteira sem ponto flutuante.
 */
export function parseSignedBRLToCents(raw: string): number | null {
  const cleaned = raw
    .replace(/\u00a0/g, ' ')
    .replace(/\u2212/g, '-')
    .replace(/R\$/gi, '')
    .trim()
    .replace(/\s+/g, '');

  if (cleaned.length === 0) {
    return null;
  }

  const parsed = parseBRLToCents(cleaned);
  return parsed;
}

/**
 * Formata centavos inteiros sem o prefixo "R$ " para preencher inputs de edição.
 * Ex.: 123456 -> "1.234,56" | -25040 -> "-250,40" | 0 -> "0,00".
 */
export function formatCentsForInput(cents: number): string {
  if (!Number.isFinite(cents)) {
    return '0,00';
  }
  const normalized = Math.trunc(cents);
  const absCents = Math.abs(normalized);
  const reais = Math.trunc(absCents / 100);
  const centavos = absCents % 100;
  const formatted = `${addThousandsDots(String(reais))},${String(centavos).padStart(2, '0')}`;
  return normalized < 0 ? `-${formatted}` : formatted;
}

/**
 * Divide um total em centavos inteiros em `count` parcelas.
 * Qualquer resto da divisão é somado à primeira parcela, espelhando a RPC `create_card_purchase`.
 */
export function splitInstallments(totalCents: number, count: number): number[] {
  if (!Number.isSafeInteger(totalCents)) {
    throw new RangeError('O valor total em centavos deve ser um número inteiro seguro.');
  }

  if (!Number.isSafeInteger(count) || count < 1) {
    throw new RangeError('A quantidade de parcelas deve ser um inteiro maior ou igual a 1.');
  }

  const base = Math.trunc(totalCents / count);
  const remainder = totalCents - base * count;

  const installments: number[] = Array.from({ length: count }, (_, index) =>
    index === 0 ? base + remainder : base,
  );

  return installments;
}
