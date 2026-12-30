import type {
  CardBillStatus,
  LoanInstallmentOrigin,
  LoanInstallmentStatus,
  TransactionKind,
  TransactionStatus,
} from '@/types/database';

export interface CashBalanceTransaction {
  kind: TransactionKind;
  amount_cents: number;
  paid_on: string | null;
}

export interface CashBalanceCardBill {
  status?: CardBillStatus;
  paid_amount_cents: number;
  paid_on: string | null;
}

export interface CashBalanceLoanInstallment {
  origin: LoanInstallmentOrigin;
  status?: LoanInstallmentStatus;
  paid_amount_cents: number | null;
  paid_on: string | null;
}

export interface CashBalanceLoanExtraPayment {
  amount_cents: number;
  payment_date: string;
}

export interface ComputeCashBalanceInput {
  openingBalanceCents: number;
  balanceStartDate: string;
  paidTransactions: ReadonlyArray<CashBalanceTransaction>;
  paidCardBills: ReadonlyArray<CashBalanceCardBill>;
  paidLoanInstallments: ReadonlyArray<CashBalanceLoanInstallment>;
  loanExtraPayments: ReadonlyArray<CashBalanceLoanExtraPayment>;
}

export interface ComputeCashBalanceResult {
  currentBalanceCents: number;
}

/**
 * Calcula o Saldo Atual acumulado em centavos inteiros a partir de `balanceStartDate`.
 * Apenas movimentos pagos/realizados com data >= `balanceStartDate` entram na conta.
 * Para financiamentos, apenas parcelas com `origin === 'app'` são abatidas.
 */
export function computeCashBalance(input: ComputeCashBalanceInput): ComputeCashBalanceResult {
  let balance = Math.trunc(input.openingBalanceCents);
  const startDate = input.balanceStartDate;

  for (const tx of input.paidTransactions) {
    if (tx.paid_on === null || tx.paid_on < startDate) {
      continue;
    }
    const amount = Math.trunc(tx.amount_cents);
    if (tx.kind === 'income') {
      balance += amount;
    } else {
      balance -= amount;
    }
  }

  for (const bill of input.paidCardBills) {
    if (bill.status !== undefined && bill.status !== 'paid') {
      continue;
    }
    if (bill.paid_on === null || bill.paid_on < startDate) {
      continue;
    }
    balance -= Math.trunc(bill.paid_amount_cents);
  }

  for (const installment of input.paidLoanInstallments) {
    if (installment.origin !== 'app') {
      continue;
    }
    if (installment.status !== undefined && installment.status !== 'paid') {
      continue;
    }
    if (
      installment.paid_on === null ||
      installment.paid_on < startDate ||
      installment.paid_amount_cents === null
    ) {
      continue;
    }
    balance -= Math.trunc(installment.paid_amount_cents);
  }

  for (const extra of input.loanExtraPayments) {
    if (extra.payment_date < startDate) {
      continue;
    }
    balance -= Math.trunc(extra.amount_cents);
  }

  return { currentBalanceCents: balance };
}

export interface CardSummaryRef {
  id: string;
  name: string;
  color: string;
  sort_order?: number;
}

export interface CardInstallmentLike {
  id: string;
  card_id: string;
  purchase_id: string;
  billing_month: string;
  amount_cents: number;
  installment_number: number;
  installments_count: number;
  category_id: string | null;
}

export interface CardBillPaymentLike {
  card_id: string;
  billing_month: string;
  status: CardBillStatus;
  paid_amount_cents: number;
  paid_on: string | null;
}

export interface ConsolidatedCardBill<
  TInstallment extends CardInstallmentLike = CardInstallmentLike,
> {
  cardId: string;
  cardName: string;
  cardColor: string;
  billingMonth: string;
  purchasesCount: number;
  totalCents: number;
  status: CardBillStatus;
  paidAmountCents: number;
  paidOn: string | null;
  installments: TInstallment[];
}

/**
 * Consolida parcelas do mês por cartão em linhas de fatura, sem duplicar compras.
 * Inclui todo cartão com parcelas no mês OU com pagamento registrado como 'paid'.
 * Para faturas pagas, preserva integralmente o snapshot `paid_amount_cents`.
 */
export function groupCardInstallmentsByCard<TInstallment extends CardInstallmentLike>(
  installments: ReadonlyArray<TInstallment>,
  payments: ReadonlyArray<CardBillPaymentLike>,
  cards: ReadonlyArray<CardSummaryRef>,
): Array<ConsolidatedCardBill<TInstallment>> {
  const cardsById = new Map<string, CardSummaryRef>();
  for (const card of cards) {
    cardsById.set(card.id, card);
  }

  const installmentsByCard = new Map<string, TInstallment[]>();
  for (const inst of installments) {
    const existing = installmentsByCard.get(inst.card_id);
    if (existing) {
      existing.push(inst);
    } else {
      installmentsByCard.set(inst.card_id, [inst]);
    }
  }

  const paymentsByCard = new Map<string, CardBillPaymentLike>();
  for (const payment of payments) {
    paymentsByCard.set(payment.card_id, payment);
  }

  const includedCardIds = new Set<string>();
  for (const cardId of installmentsByCard.keys()) {
    includedCardIds.add(cardId);
  }
  for (const payment of payments) {
    if (payment.status === 'paid') {
      includedCardIds.add(payment.card_id);
    }
  }

  const rows: Array<ConsolidatedCardBill<TInstallment>> = [];

  for (const cardId of includedCardIds) {
    const card = cardsById.get(cardId);
    const cardInstallments = installmentsByCard.get(cardId) ?? [];
    const payment = paymentsByCard.get(cardId);

    const uniquePurchases = new Set<string>();
    let totalCents = 0;
    for (const inst of cardInstallments) {
      uniquePurchases.add(inst.purchase_id);
      totalCents += Math.trunc(inst.amount_cents);
    }

    const firstInst = cardInstallments[0];
    const billingMonth = payment?.billing_month ?? firstInst?.billing_month ?? '';
    const isPaid = payment?.status === 'paid';

    rows.push({
      cardId,
      cardName: card?.name ?? 'Cartão',
      cardColor: card?.color ?? '#163300',
      billingMonth,
      purchasesCount: uniquePurchases.size,
      totalCents,
      status: isPaid ? 'paid' : 'open',
      paidAmountCents: isPaid ? Math.trunc(payment.paid_amount_cents) : 0,
      paidOn: isPaid ? payment.paid_on : null,
      installments: [...cardInstallments].sort((a, b) => a.installment_number - b.installment_number),
    });
  }

  rows.sort((a, b) => {
    const orderA = cardsById.get(a.cardId)?.sort_order ?? Number.MAX_SAFE_INTEGER;
    const orderB = cardsById.get(b.cardId)?.sort_order ?? Number.MAX_SAFE_INTEGER;
    if (orderA !== orderB) {
      return orderA - orderB;
    }
    return a.cardName.localeCompare(b.cardName, 'pt-BR');
  });

  return rows;
}

export interface MonthSummaryTransaction {
  kind: TransactionKind;
  amount_cents: number;
  status: TransactionStatus;
}

export interface MonthSummaryCardBill {
  cardId: string;
  totalCents: number;
  status: CardBillStatus;
  paidAmountCents: number;
}

export interface MonthSummaryLoanInstallment {
  origin: LoanInstallmentOrigin;
  status: LoanInstallmentStatus;
  amount_cents: number;
  paid_amount_cents: number | null;
}

export interface MonthSummaryLoanExtraPayment {
  amount_cents: number;
}

export interface ComputeMonthSummaryInput {
  transactions: ReadonlyArray<MonthSummaryTransaction>;
  cardBills: ReadonlyArray<MonthSummaryCardBill>;
  loanInstallments: ReadonlyArray<MonthSummaryLoanInstallment>;
  loanExtraPayments?: ReadonlyArray<MonthSummaryLoanExtraPayment>;
}

export interface MonthSummaryResult {
  incomePaidCents: number;
  incomePendingCents: number;
  expensePaidCents: number;
  expensePendingCents: number;
  monthNetExpectedCents: number;
}

/**
 * Resume entradas/saídas pagas e pendentes do mês sem dupla contagem.
 * - Fatura paga soma `paidAmountCents` em `expensePaidCents`.
 * - Fatura aberta soma `totalCents` em `expensePendingCents`.
 * - Parcelas de financiamento consideram apenas `origin === 'app'` e `status !== 'amortized'`.
 * - Amortizações extras do mês entram em `expensePaidCents` (alinhado com `/extrato` e `get_cash_balance`).
 */
export function computeMonthSummary(input: ComputeMonthSummaryInput): MonthSummaryResult {
  let incomePaidCents = 0;
  let incomePendingCents = 0;
  let expensePaidCents = 0;
  let expensePendingCents = 0;

  for (const tx of input.transactions) {
    const amount = Math.trunc(tx.amount_cents);
    if (tx.kind === 'income') {
      if (tx.status === 'paid') {
        incomePaidCents += amount;
      } else {
        incomePendingCents += amount;
      }
    } else if (tx.status === 'paid') {
      expensePaidCents += amount;
    } else {
      expensePendingCents += amount;
    }
  }

  for (const bill of input.cardBills) {
    if (bill.status === 'paid') {
      expensePaidCents += Math.trunc(bill.paidAmountCents);
    } else {
      expensePendingCents += Math.trunc(bill.totalCents);
    }
  }

  for (const inst of input.loanInstallments) {
    if (inst.origin !== 'app' || inst.status === 'amortized') {
      continue;
    }
    if (inst.status === 'paid') {
      const paid = inst.paid_amount_cents ?? inst.amount_cents;
      expensePaidCents += Math.trunc(paid);
    } else {
      expensePendingCents += Math.trunc(inst.amount_cents);
    }
  }

  for (const extra of input.loanExtraPayments ?? []) {
    const amount = Math.trunc(extra.amount_cents);
    if (amount > 0) {
      expensePaidCents += amount;
    }
  }

  const monthNetExpectedCents =
    incomePaidCents + incomePendingCents - (expensePaidCents + expensePendingCents);

  return {
    incomePaidCents,
    incomePendingCents,
    expensePaidCents,
    expensePendingCents,
    monthNetExpectedCents,
  };
}
