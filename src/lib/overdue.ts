import { dateFromMonthAndDay } from '@/lib/dates';
import type {
  CardBillStatus,
  CategoryKind,
  LoanInstallmentOrigin,
  LoanInstallmentStatus,
  LoanStatus,
  TableRow,
} from '@/types/database';

export type TransactionRow = TableRow<'transactions'>;

export interface StatementCategoryRef {
  id: string;
  name: string;
  kind: CategoryKind;
  icon: string;
  color: string;
}

export interface OverdueTransactionItem {
  kind: 'transaction';
  id: string;
  title: string;
  transactionKind: 'expense' | 'income';
  amountCents: number;
  competenceMonth: string;
  occurredOn: string;
  category: StatementCategoryRef | null;
  isRecurring: boolean;
  raw: TransactionRow;
}

export interface OverdueCardBillItem {
  kind: 'card_bill';
  id: string;
  cardId: string;
  cardName: string;
  cardColor: string;
  billingMonth: string;
  purchasesCount: number;
  amountCents: number;
}

export interface OverdueLoanInstallmentItem {
  kind: 'loan_installment';
  id: string;
  loanId: string;
  loanName: string;
  installmentNumber: number;
  totalInstallments: number;
  dueMonth: string;
  dueDate: string;
  amountCents: number;
  category: StatementCategoryRef | null;
}

export type OverdueItem =
  | OverdueTransactionItem
  | OverdueCardBillItem
  | OverdueLoanInstallmentItem;

export interface OverdueCardInstallmentLike {
  card_id: string;
  billing_month: string;
  amount_cents: number;
  purchase_id: string;
}

export interface OverdueCardBillPaymentLike {
  card_id: string;
  billing_month: string;
  status: CardBillStatus;
}

export interface OverdueCardLike {
  id: string;
  name: string;
  color: string;
}

export interface OverdueLoanInstallmentLike {
  id: string;
  loan_id: string;
  installment_number: number;
  due_month: string;
  amount_cents: number;
  status: LoanInstallmentStatus;
  origin: LoanInstallmentOrigin;
}

export interface OverdueLoanLike {
  id: string;
  name: string;
  category_id: string | null;
  total_installments: number;
  due_day: number | null;
  status: LoanStatus;
}

export interface BuildOverdueSummaryInput {
  transactions: ReadonlyArray<TransactionRow>;
  cardInstallments: ReadonlyArray<OverdueCardInstallmentLike>;
  cardBillPayments: ReadonlyArray<OverdueCardBillPaymentLike>;
  cards: ReadonlyArray<OverdueCardLike>;
  loanInstallments: ReadonlyArray<OverdueLoanInstallmentLike>;
  loans: ReadonlyArray<OverdueLoanLike>;
  categories: ReadonlyArray<StatementCategoryRef>;
  currentMonthKey: string;
}

export interface OverdueSummary {
  items: OverdueItem[];
  count: number;
  overdueExpenseCents: number;
  overdueIncomeCents: number;
  netOverdueDeltaCents: number;
}

function getOverdueSortDate(item: OverdueItem): string {
  if (item.kind === 'transaction') {
    return item.occurredOn;
  }
  if (item.kind === 'card_bill') {
    return item.billingMonth;
  }
  return item.dueDate;
}

function getOverdueSortMonth(item: OverdueItem): string {
  if (item.kind === 'transaction') {
    return item.competenceMonth;
  }
  if (item.kind === 'card_bill') {
    return item.billingMonth;
  }
  return item.dueMonth;
}

/**
 * Reúne pendências reais de meses estritamente anteriores a `currentMonthKey`:
 * - transações com status='pending' e competence_month < currentMonthKey
 * - faturas de cartão abertas (billing_month < currentMonthKey sem pagamento 'paid')
 * - parcelas de financiamento origin='app', status='pending', due_month < currentMonthKey
 *   cujo contrato não esteja arquivado
 *
 * Não filtra por `balance_start_date` pois uma conta anterior não paga continua devida.
 */
export function buildOverdueSummary(input: BuildOverdueSummaryInput): OverdueSummary {
  const { currentMonthKey } = input;

  const categoriesById = new Map<string, StatementCategoryRef>();
  for (const cat of input.categories) {
    categoriesById.set(cat.id, cat);
  }

  const cardsById = new Map<string, OverdueCardLike>();
  for (const card of input.cards) {
    cardsById.set(card.id, card);
  }

  const loansById = new Map<string, OverdueLoanLike>();
  for (const loan of input.loans) {
    loansById.set(loan.id, loan);
  }

  const paidBills = new Set<string>();
  for (const payment of input.cardBillPayments) {
    if (payment.status === 'paid') {
      paidBills.add(`${payment.card_id}::${payment.billing_month}`);
    }
  }

  const items: OverdueItem[] = [];
  let overdueExpenseCents = 0;
  let overdueIncomeCents = 0;

  // 1. Transações pendentes de meses anteriores
  for (const tx of input.transactions) {
    if (tx.status !== 'pending' || tx.competence_month >= currentMonthKey) {
      continue;
    }

    const amountCents = Math.trunc(tx.amount_cents);
    if (amountCents <= 0) {
      continue;
    }

    items.push({
      kind: 'transaction',
      id: tx.id,
      title: tx.title,
      transactionKind: tx.kind,
      amountCents,
      competenceMonth: tx.competence_month,
      occurredOn: tx.occurred_on,
      category: tx.category_id ? (categoriesById.get(tx.category_id) ?? null) : null,
      isRecurring: tx.recurring_rule_id !== null,
      raw: tx,
    });

    if (tx.kind === 'income') {
      overdueIncomeCents += amountCents;
    } else {
      overdueExpenseCents += amountCents;
    }
  }

  // 2. Faturas de cartão em aberto de meses anteriores (agrupadas por card_id + billing_month)
  const billGroups = new Map<
    string,
    {
      cardId: string;
      billingMonth: string;
      amountCents: number;
      purchaseIds: Set<string>;
    }
  >();

  for (const inst of input.cardInstallments) {
    if (inst.billing_month >= currentMonthKey) {
      continue;
    }
    const key = `${inst.card_id}::${inst.billing_month}`;
    if (paidBills.has(key)) {
      continue;
    }

    const amountCents = Math.trunc(inst.amount_cents);
    const existing = billGroups.get(key);
    if (existing) {
      existing.amountCents += amountCents;
      existing.purchaseIds.add(inst.purchase_id);
    } else {
      billGroups.set(key, {
        cardId: inst.card_id,
        billingMonth: inst.billing_month,
        amountCents,
        purchaseIds: new Set<string>([inst.purchase_id]),
      });
    }
  }

  for (const group of billGroups.values()) {
    if (group.amountCents <= 0) {
      continue;
    }
    const card = cardsById.get(group.cardId);
    items.push({
      kind: 'card_bill',
      id: `${group.cardId}:${group.billingMonth}`,
      cardId: group.cardId,
      cardName: card?.name ?? 'Cartão',
      cardColor: card?.color ?? '#163300',
      billingMonth: group.billingMonth,
      purchasesCount: group.purchaseIds.size,
      amountCents: group.amountCents,
    });
    overdueExpenseCents += group.amountCents;
  }

  // 3. Parcelas de financiamento pendentes (origin='app') de meses anteriores
  for (const inst of input.loanInstallments) {
    if (
      inst.origin !== 'app' ||
      inst.status !== 'pending' ||
      inst.due_month >= currentMonthKey
    ) {
      continue;
    }

    const loan = loansById.get(inst.loan_id);
    if (!loan || loan.status === 'archived') {
      continue;
    }

    const amountCents = Math.trunc(inst.amount_cents);
    if (amountCents <= 0) {
      continue;
    }

    const dueDate = dateFromMonthAndDay(inst.due_month, loan.due_day);
    items.push({
      kind: 'loan_installment',
      id: inst.id,
      loanId: inst.loan_id,
      loanName: loan.name,
      installmentNumber: inst.installment_number,
      totalInstallments: loan.total_installments,
      dueMonth: inst.due_month,
      dueDate,
      amountCents,
      category: loan.category_id ? (categoriesById.get(loan.category_id) ?? null) : null,
    });
    overdueExpenseCents += amountCents;
  }

  // Ordena do mais antigo para o mais recente para priorizar o maior tempo de atraso
  items.sort((a, b) => {
    const dateA = getOverdueSortDate(a);
    const dateB = getOverdueSortDate(b);
    if (dateA !== dateB) {
      return dateA < dateB ? -1 : 1;
    }

    const monthA = getOverdueSortMonth(a);
    const monthB = getOverdueSortMonth(b);
    if (monthA !== monthB) {
      return monthA < monthB ? -1 : 1;
    }

    if (a.amountCents !== b.amountCents) {
      return b.amountCents - a.amountCents;
    }

    return a.id.localeCompare(b.id);
  });

  const netOverdueDeltaCents = overdueIncomeCents - overdueExpenseCents;

  return {
    items,
    count: items.length,
    overdueExpenseCents,
    overdueIncomeCents,
    netOverdueDeltaCents,
  };
}
