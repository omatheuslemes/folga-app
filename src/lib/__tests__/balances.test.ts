import { describe, expect, it } from 'vitest';
import {
  computeCashBalance,
  computeMonthSummary,
  groupCardInstallmentsByCard,
} from '@/lib/balances';

describe('computeCashBalance', () => {
  it('soma entradas, subtrai saídas, faturas pagas, parcelas app e amortizações extras', () => {
    const result = computeCashBalance({
      openingBalanceCents: 100000, // R$ 1.000,00
      balanceStartDate: '2026-12-01',
      paidTransactions: [
        { kind: 'income', amount_cents: 50000, paid_on: '2026-12-05' },
        { kind: 'expense', amount_cents: 20000, paid_on: '2026-12-10' },
        // Antes da data base — deve ser ignorado
        { kind: 'income', amount_cents: 99999, paid_on: '2026-11-30' },
        { kind: 'expense', amount_cents: 88888, paid_on: null },
      ],
      paidCardBills: [
        { status: 'paid', paid_amount_cents: 15000, paid_on: '2026-12-15' },
        // Aberta — ignorada
        { status: 'open', paid_amount_cents: 40000, paid_on: '2026-12-20' },
        // Antes da data base — ignorada
        { status: 'paid', paid_amount_cents: 50000, paid_on: '2026-11-15' },
      ],
      paidLoanInstallments: [
        { origin: 'app', status: 'paid', paid_amount_cents: 10000, paid_on: '2026-12-12' },
        // Preexistente — NUNCA deve ser abatida
        { origin: 'preexisting', status: 'paid', paid_amount_cents: 30000, paid_on: '2026-12-12' },
        // Antes da data base — ignorada
        { origin: 'app', status: 'paid', paid_amount_cents: 25000, paid_on: '2026-11-12' },
      ],
      loanExtraPayments: [
        { amount_cents: 5000, payment_date: '2026-12-22' },
        // Antes da data base — ignorada
        { amount_cents: 12000, payment_date: '2026-11-22' },
      ],
    });

    // 100000 + 50000 - 20000 - 15000 - 10000 - 5000 = 100000
    expect(result.currentBalanceCents).toBe(100000);
  });

  it('suporta saldo inicial negativo', () => {
    const result = computeCashBalance({
      openingBalanceCents: -25040,
      balanceStartDate: '2026-12-01',
      paidTransactions: [{ kind: 'income', amount_cents: 50000, paid_on: '2026-12-01' }],
      paidCardBills: [],
      paidLoanInstallments: [],
      loanExtraPayments: [],
    });

    expect(result.currentBalanceCents).toBe(24960);
  });

  it('inclui movimentações exatamente na balanceStartDate', () => {
    const result = computeCashBalance({
      openingBalanceCents: 0,
      balanceStartDate: '2026-12-30',
      paidTransactions: [
        { kind: 'income', amount_cents: 10000, paid_on: '2026-12-30' },
        { kind: 'expense', amount_cents: 5000, paid_on: '2026-12-29' },
      ],
      paidCardBills: [],
      paidLoanInstallments: [],
      loanExtraPayments: [],
    });

    expect(result.currentBalanceCents).toBe(10000);
  });
});

describe('groupCardInstallmentsByCard', () => {
  const cards = [
    { id: 'card-b', name: 'Nubank', color: '#7C3AED', sort_order: 2 },
    { id: 'card-a', name: 'Itaú', color: '#EA580C', sort_order: 1 },
    { id: 'card-c', name: 'Inter', color: '#163300', sort_order: 3 },
  ];

  it('agrupa parcelas por cartão, preserva snapshot de fatura paga e inclui fatura paga sem parcelas', () => {
    const grouped = groupCardInstallmentsByCard(
      [
        {
          id: 'i1',
          card_id: 'card-b',
          purchase_id: 'p1',
          billing_month: '2026-12-01',
          amount_cents: 3334,
          installment_number: 1,
          installments_count: 3,
          category_id: null,
        },
        {
          id: 'i2',
          card_id: 'card-b',
          purchase_id: 'p2',
          billing_month: '2026-12-01',
          amount_cents: 5000,
          installment_number: 2,
          installments_count: 4,
          category_id: null,
        },
        {
          id: 'i3',
          card_id: 'card-a',
          purchase_id: 'p3',
          billing_month: '2026-12-01',
          amount_cents: 12000,
          installment_number: 1,
          installments_count: 1,
          category_id: null,
        },
      ],
      [
        // Snapshot pago diferente da soma atual (ex.: ajuste manual ou compra posterior)
        {
          card_id: 'card-a',
          billing_month: '2026-12-01',
          status: 'paid',
          paid_amount_cents: 11500,
          paid_on: '2026-12-10',
        },
        // Cartão pago sem parcelas no mês ainda deve aparecer
        {
          card_id: 'card-c',
          billing_month: '2026-12-01',
          status: 'paid',
          paid_amount_cents: 9000,
          paid_on: '2026-12-08',
        },
      ],
      cards,
    );

    expect(grouped).toHaveLength(3);
    // Ordenado por sort_order: Itaú, Nubank, Inter
    expect(grouped[0]?.cardName).toBe('Itaú');
    expect(grouped[0]?.status).toBe('paid');
    expect(grouped[0]?.totalCents).toBe(12000);
    expect(grouped[0]?.paidAmountCents).toBe(11500);
    expect(grouped[0]?.paidOn).toBe('2026-12-10');

    expect(grouped[1]?.cardName).toBe('Nubank');
    expect(grouped[1]?.status).toBe('open');
    expect(grouped[1]?.purchasesCount).toBe(2);
    expect(grouped[1]?.totalCents).toBe(8334);
    expect(grouped[1]?.paidAmountCents).toBe(0);

    expect(grouped[2]?.cardName).toBe('Inter');
    expect(grouped[2]?.status).toBe('paid');
    expect(grouped[2]?.purchasesCount).toBe(0);
    expect(grouped[2]?.paidAmountCents).toBe(9000);
  });
});

describe('computeMonthSummary', () => {
  it('calcula totais sem dupla contagem entre fatura paga e fatura aberta', () => {
    const summary = computeMonthSummary({
      transactions: [
        { kind: 'income', amount_cents: 500000, status: 'paid' },
        { kind: 'income', amount_cents: 100000, status: 'pending' },
        { kind: 'expense', amount_cents: 120000, status: 'paid' },
        { kind: 'expense', amount_cents: 80000, status: 'pending' },
      ],
      cardBills: [
        // Fatura paga deve usar paidAmountCents (não totalCents)
        { cardId: 'card-1', status: 'paid', totalCents: 60000, paidAmountCents: 55000 },
        // Fatura aberta deve somar totalCents no pendente
        { cardId: 'card-2', status: 'open', totalCents: 45000, paidAmountCents: 0 },
      ],
      loanInstallments: [
        { origin: 'app', status: 'paid', amount_cents: 30000, paid_amount_cents: 30000 },
        { origin: 'app', status: 'pending', amount_cents: 30000, paid_amount_cents: null },
        // Amortizada e preexistente devem ser ignoradas
        { origin: 'app', status: 'amortized', amount_cents: 30000, paid_amount_cents: null },
        { origin: 'preexisting', status: 'paid', amount_cents: 30000, paid_amount_cents: 30000 },
      ],
      loanExtraPayments: [{ amount_cents: 25000 }],
    });

    expect(summary.incomePaidCents).toBe(500000);
    expect(summary.incomePendingCents).toBe(100000);
    // Pago: 120000 + 55000 + 30000 + 25000 (amortização extra) = 230000
    expect(summary.expensePaidCents).toBe(230000);
    // Pendente: 80000 + 45000 + 30000 = 155000
    expect(summary.expensePendingCents).toBe(155000);
    // Previsto líquido: (500000 + 100000) - (230000 + 155000) = 215000
    expect(summary.monthNetExpectedCents).toBe(215000);
  });
});
