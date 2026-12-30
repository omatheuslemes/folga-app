import { describe, expect, it } from 'vitest';
import { summarizeLoan } from '@/lib/loans';

describe('summarizeLoan', () => {
  it('calcula contagens, progresso, saldo restante estimado e próxima parcela pendente', () => {
    const summary = summarizeLoan(
      { total_installments: 10 },
      [
        { installment_number: 1, amount_cents: 50000, status: 'paid', origin: 'preexisting' },
        { installment_number: 2, amount_cents: 50000, status: 'paid', origin: 'preexisting' },
        { installment_number: 3, amount_cents: 50000, status: 'paid', origin: 'app' },
        { installment_number: 4, amount_cents: 50000, status: 'paid', origin: 'app' },
        // Fora de ordem para validar escolha da menor parcela pendente
        { installment_number: 7, amount_cents: 48000, status: 'pending', origin: 'app' },
        { installment_number: 5, amount_cents: 48000, status: 'pending', origin: 'app' },
        { installment_number: 6, amount_cents: 48000, status: 'pending', origin: 'app' },
        { installment_number: 8, amount_cents: 50000, status: 'amortized', origin: 'app' },
        { installment_number: 9, amount_cents: 50000, status: 'amortized', origin: 'app' },
        { installment_number: 10, amount_cents: 50000, status: 'amortized', origin: 'app' },
      ],
      [{ amount_cents: 75000 }, { amount_cents: 25000 }],
    );

    expect(summary.totalInstallments).toBe(10);
    expect(summary.preexistingCount).toBe(2);
    expect(summary.paidInAppCount).toBe(2);
    expect(summary.amortizedCount).toBe(3);
    expect(summary.pendingCount).toBe(3);
    expect(summary.totalSettledCount).toBe(7);
    expect(summary.progressPercent).toBe(70);
    expect(summary.remainingBalanceEstimateCents).toBe(144000);
    expect(summary.totalAmortizedExtraCents).toBe(100000);
    expect(summary.nextPendingInstallment?.installment_number).toBe(5);
  });

  it('retorna 100% e nextPendingInstallment null quando o contrato está quitado', () => {
    const summary = summarizeLoan(
      { total_installments: 3 },
      [
        { installment_number: 1, amount_cents: 100000, status: 'paid', origin: 'preexisting' },
        { installment_number: 2, amount_cents: 100000, status: 'paid', origin: 'app' },
        { installment_number: 3, amount_cents: 100000, status: 'amortized', origin: 'app' },
      ],
      [{ amount_cents: 80000 }],
    );

    expect(summary.totalSettledCount).toBe(3);
    expect(summary.pendingCount).toBe(0);
    expect(summary.progressPercent).toBe(100);
    expect(summary.remainingBalanceEstimateCents).toBe(0);
    expect(summary.totalAmortizedExtraCents).toBe(80000);
    expect(summary.nextPendingInstallment).toBeNull();
  });

  it('lida com contrato sem parcelas geradas', () => {
    const summary = summarizeLoan({ total_installments: 0 }, [], []);
    expect(summary.progressPercent).toBe(0);
    expect(summary.totalSettledCount).toBe(0);
    expect(summary.remainingBalanceEstimateCents).toBe(0);
    expect(summary.nextPendingInstallment).toBeNull();
  });
});
