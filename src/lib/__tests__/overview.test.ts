import { describe, expect, it } from 'vitest';
import {
  buildUpcomingPendingItems,
  computeCategoryBreakdown,
  computeProjectedMonthMetrics,
  getCategoryItemsForMonth,
} from '@/lib/overview';

const CATEGORIES = [
  { id: 'c1', name: 'Mercado', color: '#166534', icon: 'shopping-basket' },
  { id: 'c2', name: 'Moradia', color: '#163300', icon: 'home' },
  { id: 'c3', name: 'Transporte', color: '#1D4ED8', icon: 'car' },
  { id: 'c4', name: 'Alimentação', color: '#EA580C', icon: 'utensils' },
  { id: 'c5', name: 'Saúde', color: '#BE123C', icon: 'heart-pulse' },
  { id: 'c6', name: 'Financiamento', color: '#0F766E', icon: 'landmark' },
  { id: 'c7', name: 'Lazer', color: '#7C3AED', icon: 'sparkles' },
  { id: 'c8', name: 'Internet', color: '#334155', icon: 'wifi' },
];

describe('computeCategoryBreakdown', () => {
  it('soma despesas de transações, parcelas de cartão e financiamentos sem dupla contagem de fatura', () => {
    const breakdown = computeCategoryBreakdown({
      transactions: [
        { kind: 'expense', amount_cents: 40000, category_id: 'c1' },
        // Receita deve ser ignorada
        { kind: 'income', amount_cents: 500000, category_id: 'c1' },
        // Categoria nula deve virar "Sem categoria"
        { kind: 'expense', amount_cents: 10000, category_id: null },
      ],
      cardInstallments: [
        // Compras de cartão somam aqui (e card_bill_payments nunca entra na função)
        { amount_cents: 25000, category_id: 'c1' },
        { amount_cents: 15000, category_id: 'c4' },
      ],
      loanInstallments: [
        // Paga no app usa paid_amount_cents
        {
          origin: 'app',
          status: 'paid',
          amount_cents: 120000,
          paid_amount_cents: 100000,
          category_id: 'c6',
        },
        // Amortizada e preexistente devem ser ignoradas
        {
          origin: 'app',
          status: 'amortized',
          amount_cents: 120000,
          paid_amount_cents: null,
          category_id: 'c6',
        },
        {
          origin: 'preexisting',
          status: 'paid',
          amount_cents: 120000,
          paid_amount_cents: 120000,
          category_id: 'c6',
        },
      ],
      loanExtraPayments: [
        // Amortização extra soma na categoria do contrato sem contar parcela amortizada
        { amount_cents: 50000, category_id: 'c6' },
        // Amortização sem categoria cai em "Amortização"
        { amount_cents: 20000, category_id: null },
      ],
      categories: CATEGORIES,
    });

    // Total: c6=150000 (100000 + 50000), c1=65000, Amortização=20000, c4=15000, Sem categoria=10000
    expect(breakdown).toHaveLength(5);
    expect(breakdown[0]?.categoryId).toBe('c6');
    expect(breakdown[0]?.amountCents).toBe(150000);
    expect(breakdown[1]?.categoryId).toBe('c1');
    expect(breakdown[1]?.amountCents).toBe(65000);
    expect(breakdown[2]?.name).toBe('Amortização');
    expect(breakdown[2]?.amountCents).toBe(20000);
    expect(breakdown[3]?.categoryId).toBe('c4');
    expect(breakdown[3]?.amountCents).toBe(15000);
    expect(breakdown[4]?.categoryId).toBeNull();
    expect(breakdown[4]?.name).toBe('Sem categoria');
    expect(breakdown[4]?.amountCents).toBe(10000);
  });

  it('mantém até 7 categorias sem agrupar em Outras', () => {
    const breakdown = computeCategoryBreakdown({
      transactions: CATEGORIES.slice(0, 7).map((cat, idx) => ({
        kind: 'expense',
        amount_cents: (7 - idx) * 10000,
        category_id: cat.id,
      })),
      cardInstallments: [],
      loanInstallments: [],
      categories: CATEGORIES,
    });

    expect(breakdown).toHaveLength(7);
    expect(breakdown.some((item) => item.name === 'Outras')).toBe(false);
  });

  it('agrupa além das top 6 em Outras quando houver mais de 7 categorias', () => {
    const breakdown = computeCategoryBreakdown({
      transactions: CATEGORIES.map((cat, idx) => ({
        kind: 'expense',
        amount_cents: (8 - idx) * 10000,
        category_id: cat.id,
      })),
      cardInstallments: [],
      loanInstallments: [],
      categories: CATEGORIES,
    });

    expect(breakdown).toHaveLength(7);
    expect(breakdown[6]?.name).toBe('Outras');
    expect(breakdown[6]?.amountCents).toBe(20000 + 10000);
    expect(breakdown[6]?.filterTarget).toEqual({
      kind: 'others_bucket',
      excludedCategoryIds: ['c1', 'c2', 'c3', 'c4', 'c5', 'c6'],
    });
  });
});

describe('getCategoryItemsForMonth', () => {
  it('reconcilia exatamente em centavos com computeCategoryBreakdown nas 4 fontes, ignorando receitas e parcelas amortizadas/preexistentes', () => {
    const transactions = [
      {
        id: 't1',
        kind: 'expense' as const,
        title: 'Supermercado Assaí',
        amount_cents: 40000,
        occurred_on: '2026-12-10',
        status: 'paid' as const,
        category_id: 'c1',
      },
      {
        id: 't2',
        kind: 'income' as const,
        title: 'Reembolso mercado',
        amount_cents: 500000,
        occurred_on: '2026-12-12',
        status: 'paid' as const,
        category_id: 'c1',
      },
      {
        id: 't3',
        kind: 'expense' as const,
        title: 'Internet fibra',
        amount_cents: 12000,
        occurred_on: '2026-12-05',
        status: 'pending' as const,
        category_id: 'c8',
      },
    ];

    const cardInstallments = [
      {
        id: 'ci1',
        description: 'Feira orgânica',
        amount_cents: 25000,
        installment_number: 1,
        installments_count: 3,
        billing_month: '2026-12-01',
        purchased_on: '2026-12-08',
        category_id: 'c1',
        cardName: 'Nubank',
        cardColor: '#7C3AED',
      },
      {
        id: 'ci2',
        description: 'Padaria',
        amount_cents: 25000,
        installment_number: 1,
        installments_count: 1,
        billing_month: '2026-12-01',
        purchased_on: '2026-12-18',
        category_id: 'c1',
        cardName: 'Inter',
        cardColor: '#EA580C',
      },
    ];

    const loanInstallments = [
      {
        id: 'li1',
        loan_name: 'Financiamento Carro',
        origin: 'app' as const,
        status: 'paid' as const,
        amount_cents: 120000,
        paid_amount_cents: 100000,
        installment_number: 12,
        total_installments: 36,
        due_month: '2026-12-01',
        due_day: 5,
        paid_on: '2026-12-04',
        category_id: 'c6',
      },
      {
        id: 'li2',
        loan_name: 'Financiamento Carro',
        origin: 'app' as const,
        status: 'amortized' as const,
        amount_cents: 120000,
        paid_amount_cents: null,
        installment_number: 36,
        total_installments: 36,
        due_month: '2026-12-01',
        due_day: 5,
        paid_on: null,
        category_id: 'c6',
      },
      {
        id: 'li3',
        loan_name: 'Financiamento Carro',
        origin: 'preexisting' as const,
        status: 'paid' as const,
        amount_cents: 120000,
        paid_amount_cents: 120000,
        installment_number: 1,
        total_installments: 36,
        due_month: '2026-12-01',
        due_day: 5,
        paid_on: '2026-12-05',
        category_id: 'c6',
      },
    ];

    const loanExtraPayments = [
      {
        id: 'le1',
        loan_name: 'Financiamento Carro',
        amount_cents: 50000,
        payment_date: '2026-12-20',
        category_id: 'c6',
      },
    ];

    const breakdown = computeCategoryBreakdown({
      transactions,
      cardInstallments,
      loanInstallments,
      loanExtraPayments,
      categories: CATEGORIES,
    });

    // Verifica conciliação 100% exata para cada barra do breakdown
    for (const bar of breakdown) {
      const detail = getCategoryItemsForMonth({
        transactions,
        cardInstallments,
        loanInstallments,
        loanExtraPayments,
        target: bar.filterTarget,
      });
      expect(detail.totalCents).toBe(bar.amountCents);
    }

    // Verifica ordenação (valor desc, desempate por data desc) e metadados em c1
    const c1Detail = getCategoryItemsForMonth({
      transactions,
      cardInstallments,
      loanInstallments,
      loanExtraPayments,
      target: { kind: 'category', categoryId: 'c1' },
    });

    expect(c1Detail.count).toBe(3);
    expect(c1Detail.totalCents).toBe(90000);
    expect(c1Detail.items[0]?.id).toBe('tx:t1');
    expect(c1Detail.items[0]?.amountCents).toBe(40000);
    expect(c1Detail.items[1]?.id).toBe('card-inst:ci2'); // 25000 em 18/12 antes de 08/12
    expect(c1Detail.items[1]?.subtitle).toBe('Inter · 01/01');
    expect(c1Detail.items[1]?.accentColor).toBe('#EA580C');
    expect(c1Detail.items[2]?.id).toBe('card-inst:ci1');
    expect(c1Detail.items[2]?.subtitle).toBe('Nubank · 01/03');
    expect(c1Detail.items[2]?.dateLabel).toBe('08/12');

    // Verifica lançamento pendente em c8
    const c8Detail = getCategoryItemsForMonth({
      transactions,
      cardInstallments,
      loanInstallments,
      loanExtraPayments,
      target: { kind: 'category', categoryId: 'c8' },
    });
    expect(c8Detail.items[0]?.subtitle).toBe('');
    expect(c8Detail.items[0]?.status).toBe('pending');

    // Verifica financiamento + amortização em c6
    const c6Detail = getCategoryItemsForMonth({
      transactions,
      cardInstallments,
      loanInstallments,
      loanExtraPayments,
      target: { kind: 'category', categoryId: 'c6' },
    });
    expect(c6Detail.count).toBe(2);
    expect(c6Detail.totalCents).toBe(150000);
    expect(c6Detail.items[0]?.source).toBe('loan_installment');
    expect(c6Detail.items[0]?.subtitle).toBe('Financ. 12/36');
    expect(c6Detail.items[1]?.source).toBe('loan_extra_payment');
    expect(c6Detail.items[1]?.subtitle).toBe('Amortização');
  });

  it('filtra uncategorized incluindo despesas, compras no cartão e amortizações sem categoria', () => {
    const detail = getCategoryItemsForMonth({
      transactions: [
        {
          id: 't-uncat',
          kind: 'expense',
          title: 'Despesa avulsa',
          amount_cents: 15000,
          occurred_on: '2026-12-10',
          status: 'paid',
          category_id: null,
        },
        {
          id: 't-cat',
          kind: 'expense',
          title: 'Mercado',
          amount_cents: 30000,
          occurred_on: '2026-12-10',
          status: 'paid',
          category_id: 'c1',
        },
      ],
      cardInstallments: [
        {
          id: 'ci-uncat',
          description: 'Compra sem categoria',
          amount_cents: 8000,
          installment_number: 1,
          installments_count: 2,
          billing_month: '2026-12-01',
          purchased_on: '2026-12-03',
          category_id: null,
          cardName: 'Nubank',
          cardColor: '#7C3AED',
        },
      ],
      loanInstallments: [],
      loanExtraPayments: [
        {
          id: 'le-uncat',
          loan_name: 'Casa',
          amount_cents: 20000,
          payment_date: '2026-12-22',
          category_id: null,
        },
      ],
      target: { kind: 'uncategorized' },
    });

    expect(detail.count).toBe(3);
    expect(detail.totalCents).toBe(43000);
    expect(detail.items.map((item) => item.id)).toEqual([
      'loan-extra:le-uncat',
      'tx:t-uncat',
      'card-inst:ci-uncat',
    ]);
  });

  it('filtra others_bucket retornando todos os itens fora das top 6 com soma igual ao bucket Outras', () => {
    const transactions = CATEGORIES.map((cat, idx) => ({
      id: `t-${cat.id}`,
      kind: 'expense' as const,
      title: `Gasto ${cat.name}`,
      amount_cents: (8 - idx) * 10000,
      occurred_on: `2026-12-${String(idx + 1).padStart(2, '0')}`,
      status: 'paid' as const,
      category_id: cat.id,
    }));

    const breakdown = computeCategoryBreakdown({
      transactions,
      cardInstallments: [],
      loanInstallments: [],
      categories: CATEGORIES,
    });

    const othersBar = breakdown.find((item) => item.name === 'Outras');
    expect(othersBar).toBeDefined();
    expect(othersBar?.filterTarget.kind).toBe('others_bucket');

    if (!othersBar) return;

    const othersDetail = getCategoryItemsForMonth({
      transactions,
      cardInstallments: [],
      loanInstallments: [],
      target: othersBar.filterTarget,
    });

    expect(othersDetail.count).toBe(2);
    expect(othersDetail.totalCents).toBe(othersBar.amountCents);
    expect(othersDetail.items.map((item) => item.original.id)).toEqual(['t-c7', 't-c8']);
  });
});

describe('buildUpcomingPendingItems', () => {
  it('reúne transações pendentes, faturas abertas > 0 e parcelas de financiamento pendentes', () => {
    const items = buildUpcomingPendingItems({
      transactions: [
        {
          id: 't1',
          kind: 'expense',
          title: 'Energia',
          amount_cents: 18000,
          occurred_on: '2026-12-15',
          status: 'pending',
        },
        {
          id: 't2',
          kind: 'expense',
          title: 'Já paga',
          amount_cents: 9000,
          occurred_on: '2026-12-02',
          status: 'paid',
        },
        {
          id: 't3',
          kind: 'income',
          title: 'Reembolso',
          amount_cents: 12000,
          occurred_on: '2026-12-10',
          status: 'pending',
        },
      ],
      cardBills: [
        {
          cardId: 'card-1',
          cardName: 'Nubank',
          cardColor: '#7C3AED',
          billingMonth: '2026-12-01',
          purchasesCount: 3,
          totalCents: 95000,
          status: 'open',
        },
        {
          cardId: 'card-2',
          cardName: 'Zerado',
          cardColor: '#163300',
          billingMonth: '2026-12-01',
          purchasesCount: 0,
          totalCents: 0,
          status: 'open',
        },
        {
          cardId: 'card-3',
          cardName: 'Pago',
          cardColor: '#EA580C',
          billingMonth: '2026-12-01',
          purchasesCount: 2,
          totalCents: 40000,
          status: 'paid',
        },
      ],
      loanInstallments: [
        {
          id: 'l1',
          loan_name: 'Carro',
          installment_number: 13,
          total_installments: 48,
          due_month: '2026-12-01',
          due_day: 5,
          amount_cents: 110000,
          status: 'pending',
          origin: 'app',
        },
        {
          id: 'l2',
          loan_name: 'Antigo',
          installment_number: 1,
          total_installments: 48,
          due_month: '2026-12-01',
          due_day: 1,
          amount_cents: 110000,
          status: 'pending',
          origin: 'preexisting',
        },
      ],
      limit: 5,
    });

    expect(items).toHaveLength(4);
    expect(items[0]?.kind).toBe('card-bill');
    expect(items[1]?.kind).toBe('loan-installment');
    expect(items[2]?.id).toBe('tx:t3');
    expect(items[3]?.id).toBe('tx:t1');
  });

  it('respeita o limite informado', () => {
    const items = buildUpcomingPendingItems({
      transactions: Array.from({ length: 8 }, (_, idx) => ({
        id: `t${idx}`,
        kind: 'expense' as const,
        title: `Conta ${idx}`,
        amount_cents: 10000,
        occurred_on: `2026-12-${String(idx + 1).padStart(2, '0')}`,
        status: 'pending' as const,
      })),
      cardBills: [],
      loanInstallments: [],
      limit: 3,
    });

    expect(items).toHaveLength(3);
  });
});

describe('computeProjectedMonthMetrics', () => {
  it('projeta saldo atual descontando pendências quando no mês corrente', () => {
    const metrics = computeProjectedMonthMetrics({
      currentBalanceCents: 200000,
      monthKey: '2026-12-01',
      currentMonthKeyStr: '2026-12-01',
      summary: {
        incomePendingCents: 50000,
        expensePendingCents: 80000,
        monthNetExpectedCents: 100000,
      },
    });

    expect(metrics.mode).toBe('current_balance_projection');
    expect(metrics.headlineLabel).toBe('Saldo previsto');
    expect(metrics.headlineCents).toBe(170000);
  });

  it('retorna resultado previsto do mês sem somar meses intermediários em outro mês', () => {
    const metrics = computeProjectedMonthMetrics({
      currentBalanceCents: 200000,
      monthKey: '2027-02-01',
      currentMonthKeyStr: '2026-12-01',
      summary: {
        incomePendingCents: 500000,
        expensePendingCents: 320000,
        monthNetExpectedCents: 180000,
      },
      overdueExpenseCents: 45000,
    });

    expect(metrics.mode).toBe('month_result');
    expect(metrics.headlineLabel).toBe('Resultado previsto do mês');
    expect(metrics.headlineCents).toBe(180000);
  });

  it('desconta despesas em atraso de meses anteriores no Saldo previsto do mês atual', () => {
    const metrics = computeProjectedMonthMetrics({
      currentBalanceCents: 200000,
      monthKey: '2027-01-01',
      currentMonthKeyStr: '2027-01-01',
      summary: {
        incomePendingCents: 50000,
        expensePendingCents: 80000,
        monthNetExpectedCents: 100000,
      },
      overdueExpenseCents: 45000,
      overdueIncomeCents: 10000,
    });

    // 200000 + (50000 + 10000) - (80000 + 45000) = 135000
    expect(metrics.mode).toBe('current_balance_projection');
    expect(metrics.headlineLabel).toBe('Saldo previsto');
    expect(metrics.headlineCents).toBe(135000);
    expect(metrics.helperText).toContain('meses anteriores');
  });

  it('desconta atraso de mês anterior mesmo quando o mês atual não tem pendências próprias', () => {
    const metrics = computeProjectedMonthMetrics({
      currentBalanceCents: 150000,
      monthKey: '2027-01-01',
      currentMonthKeyStr: '2027-01-01',
      summary: {
        incomePendingCents: 0,
        expensePendingCents: 0,
        monthNetExpectedCents: 0,
      },
      overdueExpenseCents: 60000,
    });

    expect(metrics.mode).toBe('current_balance_projection');
    expect(metrics.headlineCents).toBe(90000);
    expect(metrics.helperText).toContain('meses anteriores');
  });
});
