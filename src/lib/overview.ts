import type { MonthSummaryResult } from '@/lib/balances';
import { dateFromMonthAndDay, formatShortDate } from '@/lib/dates';
import type {
  CardBillStatus,
  LoanInstallmentOrigin,
  LoanInstallmentStatus,
  TransactionKind,
  TransactionStatus,
} from '@/types/database';

export interface OverviewCategoryLike {
  id: string;
  name: string;
  color: string;
  icon: string;
}

export interface OverviewTransactionForBreakdown {
  kind: TransactionKind;
  amount_cents: number;
  category_id: string | null;
}

export interface OverviewCardInstallmentForBreakdown {
  amount_cents: number;
  category_id: string | null;
}

export interface OverviewLoanInstallmentForBreakdown {
  origin: LoanInstallmentOrigin;
  status: LoanInstallmentStatus;
  amount_cents: number;
  paid_amount_cents: number | null;
  category_id: string | null;
}

export interface OverviewLoanExtraPaymentForBreakdown {
  amount_cents: number;
  category_id: string | null;
}

export interface ComputeCategoryBreakdownInput {
  transactions: ReadonlyArray<OverviewTransactionForBreakdown>;
  cardInstallments: ReadonlyArray<OverviewCardInstallmentForBreakdown>;
  loanInstallments: ReadonlyArray<OverviewLoanInstallmentForBreakdown>;
  loanExtraPayments?: ReadonlyArray<OverviewLoanExtraPaymentForBreakdown>;
  categories: ReadonlyArray<OverviewCategoryLike>;
}

export type CategoryFilterTarget =
  | { kind: 'category'; categoryId: string }
  | { kind: 'uncategorized' }
  | { kind: 'others_bucket'; excludedCategoryIds: string[] };

export interface CategoryBreakdownItem {
  categoryId: string | null;
  name: string;
  color: string;
  icon: string;
  amountCents: number;
  percent: number;
  filterTarget: CategoryFilterTarget;
}

export const UNCATEGORIZED_KEY = '__uncategorized__';
export const LOAN_AMORTIZATION_KEY = '__loan_amortization__';
const OTHER_CATEGORY_ID = '__other__';

/**
 * Soma apenas despesas por competência (transações de saída, parcelas de cartão,
 * parcelas de financiamento origin='app' não amortizadas e amortizações extras).
 * Nunca recebe `card_bill_payments` para evitar dupla contagem.
 */
export function computeCategoryBreakdown(
  input: ComputeCategoryBreakdownInput,
): CategoryBreakdownItem[] {
  const categoriesById = new Map<string, OverviewCategoryLike>();
  for (const cat of input.categories) {
    categoriesById.set(cat.id, cat);
  }

  const totalsByKey = new Map<string, number>();

  const addToBucket = (
    categoryId: string | null,
    rawAmount: number,
    fallbackKey: string = UNCATEGORIZED_KEY,
  ) => {
    const amount = Math.trunc(rawAmount);
    if (amount <= 0) {
      return;
    }
    const key =
      categoryId !== null && categoriesById.has(categoryId) ? categoryId : fallbackKey;
    totalsByKey.set(key, (totalsByKey.get(key) ?? 0) + amount);
  };

  for (const tx of input.transactions) {
    if (tx.kind !== 'expense') {
      continue;
    }
    addToBucket(tx.category_id, tx.amount_cents);
  }

  for (const inst of input.cardInstallments) {
    addToBucket(inst.category_id, inst.amount_cents);
  }

  for (const inst of input.loanInstallments) {
    if (inst.origin !== 'app' || inst.status === 'amortized') {
      continue;
    }
    const amount =
      inst.status === 'paid' ? (inst.paid_amount_cents ?? inst.amount_cents) : inst.amount_cents;
    addToBucket(inst.category_id, amount);
  }

  for (const extra of input.loanExtraPayments ?? []) {
    addToBucket(extra.category_id, extra.amount_cents, LOAN_AMORTIZATION_KEY);
  }

  let grandTotalCents = 0;
  const rawItems: Array<
    Omit<CategoryBreakdownItem, 'percent' | 'filterTarget'> & {
      bucketKey: string;
      filterTarget: CategoryFilterTarget;
    }
  > = [];

  for (const [key, amountCents] of totalsByKey.entries()) {
    if (amountCents <= 0) {
      continue;
    }
    grandTotalCents += amountCents;

    if (key === UNCATEGORIZED_KEY) {
      rawItems.push({
        categoryId: null,
        name: 'Sem categoria',
        color: '#64748B',
        icon: 'tag',
        amountCents,
        bucketKey: UNCATEGORIZED_KEY,
        filterTarget: { kind: 'uncategorized' },
      });
      continue;
    }

    if (key === LOAN_AMORTIZATION_KEY) {
      rawItems.push({
        categoryId: LOAN_AMORTIZATION_KEY,
        name: 'Amortização',
        color: '#0F766E',
        icon: 'landmark',
        amountCents,
        bucketKey: LOAN_AMORTIZATION_KEY,
        filterTarget: { kind: 'category', categoryId: LOAN_AMORTIZATION_KEY },
      });
      continue;
    }

    const cat = categoriesById.get(key);
    if (!cat) {
      continue;
    }
    rawItems.push({
      categoryId: cat.id,
      name: cat.name,
      color: cat.color,
      icon: cat.icon,
      amountCents,
      bucketKey: cat.id,
      filterTarget: { kind: 'category', categoryId: cat.id },
    });
  }

  rawItems.sort((a, b) => {
    if (a.amountCents !== b.amountCents) {
      return b.amountCents - a.amountCents;
    }
    return a.name.localeCompare(b.name, 'pt-BR');
  });

  const toPercent = (amountCents: number): number =>
    grandTotalCents > 0
      ? Math.min(100, Math.max(0, Math.round((amountCents / grandTotalCents) * 100)))
      : 0;

  if (rawItems.length <= 7) {
    return rawItems.map(({ bucketKey: _bucketKey, ...item }) => ({
      ...item,
      percent: toPercent(item.amountCents),
    }));
  }

  const topSix = rawItems.slice(0, 6);
  const rest = rawItems.slice(6);
  let otherSum = 0;
  for (const item of rest) {
    otherSum += item.amountCents;
  }

  const excludedCategoryIds = topSix.map((item) => item.bucketKey);

  const result: CategoryBreakdownItem[] = topSix.map(({ bucketKey: _bucketKey, ...item }) => ({
    ...item,
    percent: toPercent(item.amountCents),
  }));

  if (otherSum > 0) {
    result.push({
      categoryId: OTHER_CATEGORY_ID,
      name: 'Outras',
      color: '#94A3B8',
      icon: 'tag',
      amountCents: otherSum,
      percent: toPercent(otherSum),
      filterTarget: { kind: 'others_bucket', excludedCategoryIds },
    });
  }

  return result;
}

export interface OverviewTransactionForDetail {
  id: string;
  kind: TransactionKind;
  title: string;
  amount_cents: number;
  occurred_on: string;
  status: TransactionStatus;
  category_id: string | null;
}

export interface OverviewCardInstallmentForDetail {
  id: string;
  description: string;
  amount_cents: number;
  installment_number: number;
  installments_count: number;
  billing_month: string;
  purchased_on: string | null;
  category_id: string | null;
  cardName: string;
  cardColor: string;
}

export interface OverviewLoanInstallmentForDetail {
  id: string;
  loan_name: string;
  origin: LoanInstallmentOrigin;
  status: LoanInstallmentStatus;
  amount_cents: number;
  paid_amount_cents: number | null;
  installment_number: number;
  total_installments: number;
  due_month: string;
  due_day?: number | null;
  paid_on?: string | null;
  category_id: string | null;
}

export interface OverviewLoanExtraPaymentForDetail {
  id: string;
  loan_name: string;
  amount_cents: number;
  payment_date: string;
  category_id: string | null;
}

export interface GetCategoryItemsForMonthInput<
  TTx extends OverviewTransactionForDetail = OverviewTransactionForDetail,
  TCardInst extends OverviewCardInstallmentForDetail = OverviewCardInstallmentForDetail,
  TLoanInst extends OverviewLoanInstallmentForDetail = OverviewLoanInstallmentForDetail,
  TLoanExtra extends OverviewLoanExtraPaymentForDetail = OverviewLoanExtraPaymentForDetail,
> {
  transactions: ReadonlyArray<TTx>;
  cardInstallments: ReadonlyArray<TCardInst>;
  loanInstallments: ReadonlyArray<TLoanInst>;
  loanExtraPayments?: ReadonlyArray<TLoanExtra>;
  target: CategoryFilterTarget;
}

export interface CategoryDetailBaseItem {
  id: string;
  title: string;
  subtitle: string;
  dateLabel: string;
  sortDate: string;
  amountCents: number;
  status: 'paid' | 'pending' | 'card';
  accentColor: string | null;
}

export type CategoryDetailItem<
  TTx extends OverviewTransactionForDetail = OverviewTransactionForDetail,
  TCardInst extends OverviewCardInstallmentForDetail = OverviewCardInstallmentForDetail,
  TLoanInst extends OverviewLoanInstallmentForDetail = OverviewLoanInstallmentForDetail,
  TLoanExtra extends OverviewLoanExtraPaymentForDetail = OverviewLoanExtraPaymentForDetail,
> =
  | (CategoryDetailBaseItem & { source: 'transaction'; original: TTx })
  | (CategoryDetailBaseItem & { source: 'card_installment'; original: TCardInst })
  | (CategoryDetailBaseItem & { source: 'loan_installment'; original: TLoanInst })
  | (CategoryDetailBaseItem & { source: 'loan_extra_payment'; original: TLoanExtra });

export interface CategoryItemsForMonthResult<
  TTx extends OverviewTransactionForDetail = OverviewTransactionForDetail,
  TCardInst extends OverviewCardInstallmentForDetail = OverviewCardInstallmentForDetail,
  TLoanInst extends OverviewLoanInstallmentForDetail = OverviewLoanInstallmentForDetail,
  TLoanExtra extends OverviewLoanExtraPaymentForDetail = OverviewLoanExtraPaymentForDetail,
> {
  items: CategoryDetailItem<TTx, TCardInst, TLoanInst, TLoanExtra>[];
  totalCents: number;
  count: number;
}

function matchesTarget(
  categoryId: string | null,
  target: CategoryFilterTarget,
  excludedSet: ReadonlySet<string> | null,
  isLoanExtraPayment: boolean,
): boolean {
  if (target.kind === 'category') {
    if (target.categoryId === LOAN_AMORTIZATION_KEY) {
      return isLoanExtraPayment && categoryId === null;
    }
    return categoryId === target.categoryId;
  }

  if (target.kind === 'uncategorized') {
    return categoryId === null;
  }

  const bucketKey =
    categoryId !== null
      ? categoryId
      : isLoanExtraPayment
        ? LOAN_AMORTIZATION_KEY
        : UNCATEGORIZED_KEY;
  return !excludedSet?.has(bucketKey);
}

/**
 * Retorna os lançamentos detalhados de uma categoria (ou bucket "Sem categoria" / "Outras")
 * usando exatamente as mesmas 4 fontes de despesa de `computeCategoryBreakdown`,
 * garantindo conciliação exata de centavos sem nunca somar `card_bill_payments`.
 */
export function getCategoryItemsForMonth<
  TTx extends OverviewTransactionForDetail = OverviewTransactionForDetail,
  TCardInst extends OverviewCardInstallmentForDetail = OverviewCardInstallmentForDetail,
  TLoanInst extends OverviewLoanInstallmentForDetail = OverviewLoanInstallmentForDetail,
  TLoanExtra extends OverviewLoanExtraPaymentForDetail = OverviewLoanExtraPaymentForDetail,
>(
  input: GetCategoryItemsForMonthInput<TTx, TCardInst, TLoanInst, TLoanExtra>,
): CategoryItemsForMonthResult<TTx, TCardInst, TLoanInst, TLoanExtra> {
  const { target } = input;
  const excludedSet =
    target.kind === 'others_bucket' ? new Set(target.excludedCategoryIds) : null;

  const items: CategoryDetailItem<TTx, TCardInst, TLoanInst, TLoanExtra>[] = [];

  for (const tx of input.transactions) {
    if (tx.kind !== 'expense') {
      continue;
    }
    const amountCents = Math.trunc(tx.amount_cents);
    if (amountCents <= 0) {
      continue;
    }
    if (!matchesTarget(tx.category_id, target, excludedSet, false)) {
      continue;
    }

    items.push({
      source: 'transaction',
      id: `tx:${tx.id}`,
      title: tx.title,
      subtitle: '',
      dateLabel: formatShortDate(tx.occurred_on),
      sortDate: tx.occurred_on,
      amountCents,
      status: tx.status === 'pending' ? 'pending' : 'paid',
      accentColor: null,
      original: tx,
    });
  }

  for (const inst of input.cardInstallments) {
    const amountCents = Math.trunc(inst.amount_cents);
    if (amountCents <= 0) {
      continue;
    }
    if (!matchesTarget(inst.category_id, target, excludedSet, false)) {
      continue;
    }

    const counter = `${String(inst.installment_number).padStart(2, '0')}/${String(inst.installments_count).padStart(2, '0')}`;
    const sortDate = inst.purchased_on ?? inst.billing_month;

    items.push({
      source: 'card_installment',
      id: `card-inst:${inst.id}`,
      title: inst.description,
      subtitle: `${inst.cardName} · ${counter}`,
      dateLabel: formatShortDate(sortDate),
      sortDate,
      amountCents,
      status: 'card',
      accentColor: inst.cardColor,
      original: inst,
    });
  }

  for (const inst of input.loanInstallments) {
    if (inst.origin !== 'app' || inst.status === 'amortized') {
      continue;
    }
    const amountCents = Math.trunc(
      inst.status === 'paid' ? (inst.paid_amount_cents ?? inst.amount_cents) : inst.amount_cents,
    );
    if (amountCents <= 0) {
      continue;
    }
    if (!matchesTarget(inst.category_id, target, excludedSet, false)) {
      continue;
    }

    const counter = `${String(inst.installment_number).padStart(2, '0')}/${String(inst.total_installments).padStart(2, '0')}`;
    const dueDate = dateFromMonthAndDay(inst.due_month, inst.due_day ?? null);
    const sortDate = inst.status === 'paid' && inst.paid_on ? inst.paid_on : dueDate;

    items.push({
      source: 'loan_installment',
      id: `loan-inst:${inst.id}`,
      title: inst.loan_name,
      subtitle: `Financ. ${counter}`,
      dateLabel: formatShortDate(sortDate),
      sortDate,
      amountCents,
      status: inst.status === 'paid' ? 'paid' : 'pending',
      accentColor: null,
      original: inst,
    });
  }

  for (const extra of input.loanExtraPayments ?? []) {
    const amountCents = Math.trunc(extra.amount_cents);
    if (amountCents <= 0) {
      continue;
    }
    if (!matchesTarget(extra.category_id, target, excludedSet, true)) {
      continue;
    }

    items.push({
      source: 'loan_extra_payment',
      id: `loan-extra:${extra.id}`,
      title: extra.loan_name,
      subtitle: 'Amortização',
      dateLabel: formatShortDate(extra.payment_date),
      sortDate: extra.payment_date,
      amountCents,
      status: 'paid',
      accentColor: null,
      original: extra,
    });
  }

  items.sort((a, b) => {
    if (a.amountCents !== b.amountCents) {
      return b.amountCents - a.amountCents;
    }
    if (a.sortDate !== b.sortDate) {
      return a.sortDate < b.sortDate ? 1 : -1;
    }
    return a.title.localeCompare(b.title, 'pt-BR');
  });

  let totalCents = 0;
  for (const item of items) {
    totalCents += item.amountCents;
  }

  return {
    items,
    totalCents,
    count: items.length,
  };
}

export interface PendingTransactionLike {
  id: string;
  kind: TransactionKind;
  title: string;
  amount_cents: number;
  occurred_on: string;
  status: TransactionStatus;
  category?: { name: string; color: string; icon: string } | null;
}

export interface PendingCardBillLike {
  cardId: string;
  cardName: string;
  cardColor: string;
  billingMonth: string;
  purchasesCount: number;
  totalCents: number;
  status: CardBillStatus;
}

export interface PendingLoanInstallmentLike {
  id: string;
  loan_name: string;
  installment_number: number;
  total_installments: number;
  due_month: string;
  due_day?: number | null;
  amount_cents: number;
  status: LoanInstallmentStatus;
  origin: LoanInstallmentOrigin;
  category?: { name: string; color: string; icon: string } | null;
}

export interface BuildUpcomingPendingItemsInput {
  transactions: ReadonlyArray<PendingTransactionLike>;
  cardBills: ReadonlyArray<PendingCardBillLike>;
  loanInstallments: ReadonlyArray<PendingLoanInstallmentLike>;
  limit?: number;
}

export interface UpcomingPendingTransactionItem {
  kind: 'transaction';
  id: string;
  transactionId: string;
  transactionKind: TransactionKind;
  title: string;
  subtitle: string;
  sortDate: string;
  amountCents: number;
  direction: TransactionKind;
  accentColor: string | null;
  icon: string | null;
}

export interface UpcomingPendingCardBillItem {
  kind: 'card-bill';
  id: string;
  cardId: string;
  cardName: string;
  billingMonth: string;
  title: string;
  subtitle: string;
  sortDate: string;
  amountCents: number;
  direction: 'expense';
  accentColor: string;
  icon: 'credit-card';
}

export interface UpcomingPendingLoanInstallmentItem {
  kind: 'loan-installment';
  id: string;
  installmentId: string;
  loanName: string;
  title: string;
  subtitle: string;
  sortDate: string;
  amountCents: number;
  direction: 'expense';
  accentColor: string | null;
  icon: string | null;
}

export type UpcomingPendingItem =
  | UpcomingPendingTransactionItem
  | UpcomingPendingCardBillItem
  | UpcomingPendingLoanInstallmentItem;

const PENDING_KIND_RANK: Readonly<Record<UpcomingPendingItem['kind'], number>> = {
  'card-bill': 0,
  'loan-installment': 1,
  transaction: 2,
};

/**
 * Reúne contas pendentes do mês (transações, faturas abertas > 0 e parcelas
 * de financiamento pendentes origin='app') ordenadas por data para baixa rápida.
 */
export function buildUpcomingPendingItems(
  input: BuildUpcomingPendingItemsInput,
): UpcomingPendingItem[] {
  const limit = input.limit ?? 5;
  const items: UpcomingPendingItem[] = [];

  for (const bill of input.cardBills) {
    if (bill.status !== 'open' || Math.trunc(bill.totalCents) <= 0) {
      continue;
    }
    const countLabel =
      bill.purchasesCount === 1
        ? '1 compra no mês'
        : `${bill.purchasesCount} compras no mês`;
    items.push({
      kind: 'card-bill',
      id: `bill:${bill.cardId}:${bill.billingMonth}`,
      cardId: bill.cardId,
      cardName: bill.cardName,
      billingMonth: bill.billingMonth,
      title: `Fatura ${bill.cardName}`,
      subtitle: bill.purchasesCount > 0 ? countLabel : 'Fatura em aberto',
      sortDate: bill.billingMonth,
      amountCents: Math.trunc(bill.totalCents),
      direction: 'expense',
      accentColor: bill.cardColor,
      icon: 'credit-card',
    });
  }

  for (const inst of input.loanInstallments) {
    if (inst.origin !== 'app' || inst.status !== 'pending') {
      continue;
    }
    const counter = `${String(inst.installment_number).padStart(2, '0')}/${String(inst.total_installments).padStart(2, '0')}`;
    items.push({
      kind: 'loan-installment',
      id: `loan-inst:${inst.id}`,
      installmentId: inst.id,
      loanName: inst.loan_name,
      title: inst.loan_name,
      subtitle: `Parcela ${counter}${inst.category?.name ? ` · ${inst.category.name}` : ''}`,
      sortDate: dateFromMonthAndDay(inst.due_month, inst.due_day ?? null),
      amountCents: Math.trunc(inst.amount_cents),
      direction: 'expense',
      accentColor: inst.category?.color ?? null,
      icon: inst.category?.icon ?? 'landmark',
    });
  }

  for (const tx of input.transactions) {
    if (tx.status !== 'pending') {
      continue;
    }
    items.push({
      kind: 'transaction',
      id: `tx:${tx.id}`,
      transactionId: tx.id,
      transactionKind: tx.kind,
      title: tx.title,
      subtitle: tx.category?.name ?? (tx.kind === 'income' ? 'Entrada pendente' : 'Saída pendente'),
      sortDate: tx.occurred_on,
      amountCents: Math.trunc(tx.amount_cents),
      direction: tx.kind,
      accentColor: tx.category?.color ?? null,
      icon: tx.category?.icon ?? null,
    });
  }

  items.sort((a, b) => {
    if (a.sortDate !== b.sortDate) {
      return a.sortDate < b.sortDate ? -1 : 1;
    }
    const rankDiff = PENDING_KIND_RANK[a.kind] - PENDING_KIND_RANK[b.kind];
    if (rankDiff !== 0) {
      return rankDiff;
    }
    return b.amountCents - a.amountCents;
  });

  return items.slice(0, Math.max(0, Math.trunc(limit)));
}

export interface ComputeProjectedMonthMetricsInput {
  currentBalanceCents: number;
  monthKey: string;
  currentMonthKeyStr: string;
  summary: Pick<
    MonthSummaryResult,
    'incomePendingCents' | 'expensePendingCents' | 'monthNetExpectedCents'
  >;
  overdueExpenseCents?: number;
  overdueIncomeCents?: number;
}

export interface ProjectedMonthMetrics {
  mode: 'current_balance_projection' | 'month_result';
  headlineLabel: string;
  headlineCents: number;
  helperText: string;
}

/**
 * Calcula a manchete de projeção financeira de forma honesta:
 * - No mês atual: projeta o saldo atual somando/descontando pendências do mês
 *   e eventuais pendências em atraso de meses anteriores.
 * - Em outros meses: exibe apenas o resultado líquido previsto daquele mês.
 */
export function computeProjectedMonthMetrics(
  input: ComputeProjectedMonthMetricsInput,
): ProjectedMonthMetrics {
  if (input.monthKey === input.currentMonthKeyStr) {
    const overdueExpenseCents = Math.trunc(input.overdueExpenseCents ?? 0);
    const overdueIncomeCents = Math.trunc(input.overdueIncomeCents ?? 0);
    const hasOverdue = overdueExpenseCents > 0 || overdueIncomeCents > 0;

    return {
      mode: 'current_balance_projection',
      headlineLabel: 'Saldo previsto',
      headlineCents:
        Math.trunc(input.currentBalanceCents) +
        (Math.trunc(input.summary.incomePendingCents) + overdueIncomeCents) -
        (Math.trunc(input.summary.expensePendingCents) + overdueExpenseCents),
      helperText: hasOverdue
        ? 'Saldo atual descontando pendências deste mês e de meses anteriores'
        : 'Saldo atual descontando pendências deste mês',
    };
  }

  return {
    mode: 'month_result',
    headlineLabel: 'Resultado previsto do mês',
    headlineCents: Math.trunc(input.summary.monthNetExpectedCents),
    helperText: 'Entradas menos saídas deste mês (não soma meses intermediários)',
  };
}
