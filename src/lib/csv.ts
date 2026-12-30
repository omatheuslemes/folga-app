import { dateFromMonthAndDay } from '@/lib/dates';
import { supabase } from '@/lib/supabase';

export const CSV_HEADERS = [
  'Data',
  'Competência',
  'Origem',
  'Tipo',
  'Descrição',
  'Categoria/Cartão',
  'Parcela',
  'Status',
  'Valor (R$)',
  'Entra nos gastos?',
  'Observações',
] as const;

export interface FolgaCsvRow {
  /** Data local no formato 'YYYY-MM-DD' (ou já formatada 'DD/MM/YYYY'). */
  date: string;
  /** Competência no formato 'YYYY-MM-01' (ou já formatada 'MM/YYYY'). */
  competence: string;
  origin:
    | 'Lançamento'
    | 'Conta fixa'
    | 'Cartão'
    | 'Pagamento de fatura'
    | 'Financiamento'
    | 'Amortização';
  type: 'Entrada' | 'Saída';
  description: string;
  categoryOrCard: string;
  installment: string;
  status: string;
  amountCents: number;
  countsAsExpense: 'Sim' | 'Receita' | 'Não (evita dupla contagem)';
  notes: string;
}

const FORMULA_PREFIX_CHARS = ['=', '+', '-', '@', '\t', '\r'] as const;
const ISO_DATE_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;
const MONTH_KEY_REGEX = /^(\d{4})-(\d{2})(?:-\d{2})?$/;
const PAGE_SIZE = 1000;
const MAX_PAGES = 50;

/**
 * Converte centavos inteiros para decimal PT-BR sem separador de milhar.
 * Ex.: 12345 -> "123,45" | -500 -> "-5,00" | 0 -> "0,00".
 */
export function formatCentsForCsv(cents: number): string {
  if (!Number.isFinite(cents)) {
    return '0,00';
  }
  const normalized = Math.trunc(cents);
  const absCents = Math.abs(normalized);
  const reais = Math.trunc(absCents / 100);
  const centavos = String(absCents % 100).padStart(2, '0');
  const sign = normalized < 0 ? '-' : '';
  return `${sign}${reais},${centavos}`;
}

/**
 * Formata data local 'YYYY-MM-DD' para 'DD/MM/YYYY' sem criar objetos Date.
 */
export function formatCsvDateBR(isoDate: string): string {
  const match = ISO_DATE_REGEX.exec(isoDate);
  if (!match) {
    return isoDate;
  }
  const [, year, month, day] = match;
  return `${day}/${month}/${year}`;
}

/**
 * Formata competência 'YYYY-MM-01' ou 'YYYY-MM' para 'MM/YYYY' sem criar objetos Date.
 */
export function formatCsvCompetenceBR(monthKey: string): string {
  const match = MONTH_KEY_REGEX.exec(monthKey);
  if (!match) {
    return monthKey;
  }
  const [, year, month] = match;
  return `${month}/${year}`;
}

/**
 * Protege células de texto contra CSV Formula Injection e escapa caracteres reservados
 * para o padrão Excel PT-BR (separador `;`).
 */
export function sanitizeCsvTextCell(raw: string): string {
  let value = raw;
  if (
    value.length > 0 &&
    FORMULA_PREFIX_CHARS.some((prefix) => value.startsWith(prefix))
  ) {
    value = `'${value}`;
  }

  const needsQuotes =
    value.includes('"') ||
    value.includes(';') ||
    value.includes('\n') ||
    value.includes('\r');

  if (!needsQuotes) {
    return value;
  }

  return `"${value.replace(/"/g, '""')}"`;
}

/**
 * Serializa linhas do Folga para CSV compatível com Excel PT-BR:
 * - separador `;`
 * - quebra de linha `\r\n`
 * - valores numéricos em vírgula decimal sem ponto de milhar
 * - proteção contra formula injection em todas as células de texto
 */
export function buildFolgaCsv(rows: ReadonlyArray<FolgaCsvRow>): string {
  const lines: string[] = [CSV_HEADERS.map((header) => sanitizeCsvTextCell(header)).join(';')];

  for (const row of rows) {
    const cells: string[] = [
      sanitizeCsvTextCell(formatCsvDateBR(row.date)),
      sanitizeCsvTextCell(formatCsvCompetenceBR(row.competence)),
      sanitizeCsvTextCell(row.origin),
      sanitizeCsvTextCell(row.type),
      sanitizeCsvTextCell(row.description),
      sanitizeCsvTextCell(row.categoryOrCard),
      sanitizeCsvTextCell(row.installment),
      sanitizeCsvTextCell(row.status),
      formatCentsForCsv(row.amountCents),
      sanitizeCsvTextCell(row.countsAsExpense),
      sanitizeCsvTextCell(row.notes),
    ];
    lines.push(cells.join(';'));
  }

  return lines.join('\r\n');
}

/**
 * Dispara o download de um arquivo CSV com UTF-8 BOM (`\uFEFF`) para preservar
 * acentos ao abrir diretamente no Microsoft Excel.
 */
export function downloadCsvFile(filename: string, csvContent: string): void {
  const bomContent = `\uFEFF${csvContent}`;
  const blob = new Blob([bomContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 1000);
}

interface PageResult<T> {
  data: T[] | null;
  error: { message?: string } | null;
}

async function fetchAllPages<T>(
  fetchPage: (from: number, to: number) => PromiseLike<PageResult<T>>,
): Promise<T[]> {
  const allRows: T[] = [];
  for (let page = 0; page < MAX_PAGES; page += 1) {
    const from = page * PAGE_SIZE;
    const to = from + PAGE_SIZE - 1;
    const { data, error } = await fetchPage(from, to);
    if (error) {
      throw new Error(error.message ?? 'Não foi possível exportar os dados.');
    }
    const chunk = data ?? [];
    allRows.push(...chunk);
    if (chunk.length < PAGE_SIZE) {
      break;
    }
  }
  return allRows;
}

export interface ExportFolgaCsvOptions {
  userId: string;
  scope: 'month' | 'all';
  monthKey: string;
}

export interface ExportFolgaCsvResult {
  rowCount: number;
  filename: string;
}

function formatInstallmentCounter(current: number, total: number): string {
  return `${String(current).padStart(2, '0')}/${String(total).padStart(2, '0')}`;
}

export async function exportFolgaCsv(
  options: ExportFolgaCsvOptions,
): Promise<ExportFolgaCsvResult> {
  if (!supabase) {
    throw new Error('Supabase não está configurado neste ambiente.');
  }

  const client = supabase;
  const { userId, scope, monthKey } = options;

  const [
    categories,
    cards,
    loans,
    transactions,
    cardPurchases,
    cardInstallments,
    cardBillPayments,
    loanInstallments,
    loanExtraPayments,
  ] = await Promise.all([
    fetchAllPages((from, to) =>
      client
        .from('categories')
        .select('id, name')
        .eq('user_id', userId)
        .order('id', { ascending: true })
        .range(from, to),
    ),
    fetchAllPages((from, to) =>
      client
        .from('cards')
        .select('id, name')
        .eq('user_id', userId)
        .order('id', { ascending: true })
        .range(from, to),
    ),
    fetchAllPages((from, to) =>
      client
        .from('loans')
        .select('id, name, category_id, total_installments, due_day')
        .eq('user_id', userId)
        .order('id', { ascending: true })
        .range(from, to),
    ),
    fetchAllPages((from, to) => {
      let query = client.from('transactions').select('*').eq('user_id', userId);
      if (scope === 'month') {
        query = query.eq('competence_month', monthKey);
      }
      return query
        .order('occurred_on', { ascending: false })
        .order('id', { ascending: true })
        .range(from, to);
    }),
    fetchAllPages((from, to) =>
      client
        .from('card_purchases')
        .select('id, description, purchased_on, notes')
        .eq('user_id', userId)
        .order('id', { ascending: true })
        .range(from, to),
    ),
    fetchAllPages((from, to) => {
      let query = client.from('card_installments').select('*').eq('user_id', userId);
      if (scope === 'month') {
        query = query.eq('billing_month', monthKey);
      }
      return query
        .order('billing_month', { ascending: false })
        .order('id', { ascending: true })
        .range(from, to);
    }),
    fetchAllPages((from, to) => {
      let query = client
        .from('card_bill_payments')
        .select('*')
        .eq('user_id', userId)
        .eq('status', 'paid');
      if (scope === 'month') {
        query = query.eq('billing_month', monthKey);
      }
      return query
        .order('billing_month', { ascending: false })
        .order('id', { ascending: true })
        .range(from, to);
    }),
    fetchAllPages((from, to) => {
      let query = client
        .from('loan_installments')
        .select('*')
        .eq('user_id', userId)
        .eq('origin', 'app')
        .neq('status', 'amortized');
      if (scope === 'month') {
        query = query.eq('due_month', monthKey);
      }
      return query
        .order('due_month', { ascending: false })
        .order('id', { ascending: true })
        .range(from, to);
    }),
    fetchAllPages((from, to) => {
      let query = client.from('loan_extra_payments').select('*').eq('user_id', userId);
      if (scope === 'month') {
        query = query.eq('competence_month', monthKey);
      }
      return query
        .order('payment_date', { ascending: false })
        .order('id', { ascending: true })
        .range(from, to);
    }),
  ]);

  const categoryNameById = new Map<string, string>();
  for (const cat of categories) {
    categoryNameById.set(cat.id, cat.name);
  }

  const cardNameById = new Map<string, string>();
  for (const card of cards) {
    cardNameById.set(card.id, card.name);
  }

  const purchaseById = new Map<
    string,
    { description: string; purchased_on: string; notes: string | null }
  >();
  for (const purchase of cardPurchases) {
    purchaseById.set(purchase.id, purchase);
  }

  const loanById = new Map<
    string,
    { name: string; category_id: string | null; total_installments: number; due_day: number | null }
  >();
  for (const loan of loans) {
    loanById.set(loan.id, loan);
  }

  const rows: Array<FolgaCsvRow & { sortKey: string }> = [];

  for (const tx of transactions) {
    const isIncome = tx.kind === 'income';
    const categoryName = tx.category_id ? (categoryNameById.get(tx.category_id) ?? '') : '';
    rows.push({
      sortKey: `${tx.competence_month}|${tx.occurred_on}|1|${tx.id}`,
      date: tx.occurred_on,
      competence: tx.competence_month,
      origin: tx.recurring_rule_id !== null ? 'Conta fixa' : 'Lançamento',
      type: isIncome ? 'Entrada' : 'Saída',
      description: tx.title,
      categoryOrCard: categoryName || 'Sem categoria',
      installment: '',
      status: tx.status === 'paid' ? (isIncome ? 'Recebido' : 'Pago') : 'Pendente',
      amountCents: tx.amount_cents,
      countsAsExpense: isIncome ? 'Receita' : 'Sim',
      notes: tx.notes ?? '',
    });
  }

  for (const inst of cardInstallments) {
    const purchase = purchaseById.get(inst.purchase_id);
    const cardName = cardNameById.get(inst.card_id) ?? 'Cartão';
    const categoryName = inst.category_id ? (categoryNameById.get(inst.category_id) ?? '') : '';
    const categoryOrCard = categoryName ? `${cardName} · ${categoryName}` : cardName;
    const dateStr = purchase?.purchased_on ?? inst.billing_month;

    rows.push({
      sortKey: `${inst.billing_month}|${dateStr}|2|${inst.id}`,
      date: dateStr,
      competence: inst.billing_month,
      origin: 'Cartão',
      type: 'Saída',
      description: purchase?.description ?? 'Compra no cartão',
      categoryOrCard,
      installment: formatInstallmentCounter(inst.installment_number, inst.installments_count),
      status: 'Lançado na fatura',
      amountCents: inst.amount_cents,
      countsAsExpense: 'Sim',
      notes: purchase?.notes ?? '',
    });
  }

  for (const bill of cardBillPayments) {
    const cardName = cardNameById.get(bill.card_id) ?? 'Cartão';
    const dateStr = bill.paid_on ?? bill.billing_month;

    rows.push({
      sortKey: `${bill.billing_month}|${dateStr}|3|${bill.id}`,
      date: dateStr,
      competence: bill.billing_month,
      origin: 'Pagamento de fatura',
      type: 'Saída',
      description: `Fatura ${cardName}`,
      categoryOrCard: cardName,
      installment: '',
      status: 'Paga',
      amountCents: bill.paid_amount_cents,
      countsAsExpense: 'Não (evita dupla contagem)',
      notes: bill.notes ?? '',
    });
  }

  for (const inst of loanInstallments) {
    const loan = loanById.get(inst.loan_id);
    const categoryName = loan?.category_id ? (categoryNameById.get(loan.category_id) ?? '') : '';
    const isPaid = inst.status === 'paid';
    const amountCents = isPaid ? (inst.paid_amount_cents ?? inst.amount_cents) : inst.amount_cents;
    const dueDate = dateFromMonthAndDay(inst.due_month, loan?.due_day ?? null);
    const dateStr = isPaid && inst.paid_on ? inst.paid_on : dueDate;
    const totalInstallments = loan?.total_installments ?? inst.installment_number;

    rows.push({
      sortKey: `${inst.due_month}|${dateStr}|4|${inst.id}`,
      date: dateStr,
      competence: inst.due_month,
      origin: 'Financiamento',
      type: 'Saída',
      description: loan?.name ?? 'Financiamento',
      categoryOrCard: categoryName || 'Financiamento',
      installment: formatInstallmentCounter(inst.installment_number, totalInstallments),
      status: isPaid ? 'Paga' : 'Pendente',
      amountCents,
      countsAsExpense: 'Sim',
      notes: '',
    });
  }

  for (const extra of loanExtraPayments) {
    const loan = loanById.get(extra.loan_id);
    const categoryName = loan?.category_id ? (categoryNameById.get(loan.category_id) ?? '') : '';
    const strategyNote =
      extra.strategy === 'reduce_term'
        ? extra.installments_reduced > 0
          ? `Redução de prazo (-${extra.installments_reduced} parc.)`
          : 'Redução de prazo'
        : 'Redução de valor da parcela';
    const combinedNotes = extra.notes ? `${strategyNote} · ${extra.notes}` : strategyNote;

    rows.push({
      sortKey: `${extra.competence_month}|${extra.payment_date}|5|${extra.id}`,
      date: extra.payment_date,
      competence: extra.competence_month,
      origin: 'Amortização',
      type: 'Saída',
      description: `Amortização · ${loan?.name ?? 'Financiamento'}`,
      categoryOrCard: categoryName || 'Financiamento',
      installment: '',
      status: 'Paga',
      amountCents: extra.amount_cents,
      countsAsExpense: 'Sim',
      notes: combinedNotes,
    });
  }

  rows.sort((a, b) => (a.sortKey < b.sortKey ? 1 : a.sortKey > b.sortKey ? -1 : 0));

  const monthToken = monthKey.slice(0, 7);
  const filename = scope === 'month' ? `folga-extrato-${monthToken}.csv` : 'folga-completo.csv';

  if (rows.length > 0) {
    const csv = buildFolgaCsv(rows);
    downloadCsvFile(filename, csv);
  }

  return {
    rowCount: rows.length,
    filename,
  };
}
