import type { LoanInstallmentOrigin, LoanInstallmentStatus } from '@/types/database';

export interface LoanLike {
  total_installments: number;
}

export interface LoanInstallmentLike {
  installment_number: number;
  amount_cents: number;
  status: LoanInstallmentStatus;
  origin: LoanInstallmentOrigin;
}

export interface LoanExtraPaymentLike {
  amount_cents: number;
}

export interface LoanSummary<TInstallment extends LoanInstallmentLike = LoanInstallmentLike> {
  totalInstallments: number;
  preexistingCount: number;
  paidInAppCount: number;
  amortizedCount: number;
  pendingCount: number;
  totalSettledCount: number;
  progressPercent: number;
  remainingBalanceEstimateCents: number;
  totalAmortizedExtraCents: number;
  nextPendingInstallment: TInstallment | null;
}

/**
 * Resume a situação de um contrato de financiamento usando apenas inteiros.
 * As contagens preexistingCount, paidInAppCount, amortizedCount e pendingCount
 * são mutuamente exclusivas.
 */
export function summarizeLoan<TInstallment extends LoanInstallmentLike>(
  loan: LoanLike,
  installments: ReadonlyArray<TInstallment>,
  extraPayments: ReadonlyArray<LoanExtraPaymentLike>,
): LoanSummary<TInstallment> {
  let preexistingCount = 0;
  let paidInAppCount = 0;
  let amortizedCount = 0;
  let pendingCount = 0;
  let remainingBalanceEstimateCents = 0;
  let nextPendingInstallment: TInstallment | null = null;

  for (const inst of installments) {
    if (inst.origin === 'preexisting') {
      preexistingCount += 1;
      continue;
    }

    if (inst.status === 'amortized') {
      amortizedCount += 1;
      continue;
    }

    if (inst.status === 'paid') {
      paidInAppCount += 1;
      continue;
    }

    pendingCount += 1;
    remainingBalanceEstimateCents += Math.trunc(inst.amount_cents);

    if (
      nextPendingInstallment === null ||
      inst.installment_number < nextPendingInstallment.installment_number
    ) {
      nextPendingInstallment = inst;
    }
  }

  let totalAmortizedExtraCents = 0;
  for (const payment of extraPayments) {
    totalAmortizedExtraCents += Math.trunc(payment.amount_cents);
  }

  const totalInstallments = Math.max(0, Math.trunc(loan.total_installments));
  const totalSettledCount = preexistingCount + paidInAppCount + amortizedCount;
  const progressPercent =
    totalInstallments > 0
      ? Math.min(100, Math.round((totalSettledCount / totalInstallments) * 100))
      : 0;

  return {
    totalInstallments,
    preexistingCount,
    paidInAppCount,
    amortizedCount,
    pendingCount,
    totalSettledCount,
    progressPercent,
    remainingBalanceEstimateCents,
    totalAmortizedExtraCents,
    nextPendingInstallment,
  };
}
