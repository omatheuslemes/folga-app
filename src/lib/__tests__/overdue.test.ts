import { describe, expect, it } from 'vitest';
import {
  buildOverdueSummary,
  type StatementCategoryRef,
  type TransactionRow,
} from '@/lib/overdue';

const CATEGORIES: StatementCategoryRef[] = [
  { id: 'cat-moradia', name: 'Moradia', kind: 'expense', icon: 'home', color: '#163300' },
  { id: 'cat-salario', name: 'Salário', kind: 'income', icon: 'wallet', color: '#166534' },
  { id: 'cat-financ', name: 'Financiamento', kind: 'expense', icon: 'landmark', color: '#0F766E' },
];

const CARDS = [
  { id: 'card-1', name: 'Nubank', color: '#7C3AED' },
  { id: 'card-2', name: 'Inter', color: '#EA580C' },
];

function makeTx(overrides: Partial<TransactionRow> & Pick<TransactionRow, 'id' | 'title'>): TransactionRow {
  return {
    user_id: 'u1',
    kind: 'expense',
    category_id: null,
    recurring_rule_id: null,
    amount_cents: 10000,
    competence_month: '2026-12-01',
    occurred_on: '2026-12-10',
    status: 'pending',
    paid_on: null,
    is_override: false,
    notes: null,
    created_at: '2026-12-01T00:00:00Z',
    updated_at: '2026-12-01T00:00:00Z',
    ...overrides,
  };
}

describe('buildOverdueSummary', () => {
  it('reúne transações pendentes, faturas abertas agrupadas e parcelas de financiamento de meses anteriores', () => {
    const result = buildOverdueSummary({
      currentMonthKey: '2027-01-01',
      categories: CATEGORIES,
      cards: CARDS,
      transactions: [
        makeTx({
          id: 'tx-nov',
          title: 'Energia Novembro',
          kind: 'expense',
          amount_cents: 25000,
          competence_month: '2026-11-01',
          occurred_on: '2026-11-15',
          category_id: 'cat-moradia',
          recurring_rule_id: 'rule-1',
        }),
        makeTx({
          id: 'tx-dec-income',
          title: 'Freela Dezembro',
          kind: 'income',
          amount_cents: 80000,
          competence_month: '2026-12-01',
          occurred_on: '2026-12-20',
          category_id: 'cat-salario',
        }),
      ],
      cardInstallments: [
        // 2 parcelas da mesma fatura (card-1, 2026-12-01) de 2 compras diferentes -> 1 item consolidado
        {
          card_id: 'card-1',
          billing_month: '2026-12-01',
          amount_cents: 30000,
          purchase_id: 'p1',
        },
        {
          card_id: 'card-1',
          billing_month: '2026-12-01',
          amount_cents: 15000,
          purchase_id: 'p2',
        },
        // Outra parcela da mesma compra p2 no mesmo mês não incrementa purchasesCount
        {
          card_id: 'card-1',
          billing_month: '2026-12-01',
          amount_cents: 5000,
          purchase_id: 'p2',
        },
      ],
      cardBillPayments: [],
      loans: [
        {
          id: 'loan-1',
          name: 'Apartamento',
          category_id: 'cat-financ',
          total_installments: 36,
          due_day: 5,
          status: 'active',
        },
      ],
      loanInstallments: [
        {
          id: 'li-1',
          loan_id: 'loan-1',
          installment_number: 4,
          due_month: '2026-12-01',
          amount_cents: 120000,
          status: 'pending',
          origin: 'app',
        },
      ],
    });

    expect(result.count).toBe(4);
    // Ordenação: 2026-11-15 (tx-nov) -> 2026-12-01 (fatura card-1) -> 2026-12-05 (li-1) -> 2026-12-20 (tx-dec-income)
    expect(result.items.map((i) => i.kind)).toEqual([
      'transaction',
      'card_bill',
      'loan_installment',
      'transaction',
    ]);

    const first = result.items[0];
    expect(first?.kind).toBe('transaction');
    if (first?.kind === 'transaction') {
      expect(first.id).toBe('tx-nov');
      expect(first.isRecurring).toBe(true);
      expect(first.category?.name).toBe('Moradia');
    }

    const second = result.items[1];
    expect(second?.kind).toBe('card_bill');
    if (second?.kind === 'card_bill') {
      expect(second.cardName).toBe('Nubank');
      expect(second.amountCents).toBe(50000);
      expect(second.purchasesCount).toBe(2);
    }

    const third = result.items[2];
    expect(third?.kind).toBe('loan_installment');
    if (third?.kind === 'loan_installment') {
      expect(third.dueDate).toBe('2026-12-05');
      expect(third.installmentNumber).toBe(4);
      expect(third.totalInstallments).toBe(36);
      expect(third.category?.name).toBe('Financiamento');
    }

    // Despesas: 25000 + 50000 + 120000 = 195000 | Receitas: 80000 | Líquido: 80000 - 195000 = -115000
    expect(result.overdueExpenseCents).toBe(195000);
    expect(result.overdueIncomeCents).toBe(80000);
    expect(result.netOverdueDeltaCents).toBe(-115000);
  });

  it('exclui faturas pagas, parcelas preexisting/amortized/paid, contratos arquivados e itens do mês atual ou futuros', () => {
    const result = buildOverdueSummary({
      currentMonthKey: '2027-01-01',
      categories: CATEGORIES,
      cards: CARDS,
      transactions: [
        // Paga em mês anterior -> excluir
        makeTx({
          id: 'tx-paid',
          title: 'Aluguel Pago',
          status: 'paid',
          paid_on: '2026-12-05',
          competence_month: '2026-12-01',
          occurred_on: '2026-12-05',
        }),
        // Pendente no mês atual -> excluir
        makeTx({
          id: 'tx-current',
          title: 'Internet Janeiro',
          status: 'pending',
          competence_month: '2027-01-01',
          occurred_on: '2027-01-10',
        }),
        // Pendente em mês futuro -> excluir
        makeTx({
          id: 'tx-future',
          title: 'IPVA Fevereiro',
          status: 'pending',
          competence_month: '2027-02-01',
          occurred_on: '2027-02-10',
        }),
      ],
      cardInstallments: [
        // Fatura de dezembro já paga -> excluir
        {
          card_id: 'card-1',
          billing_month: '2026-12-01',
          amount_cents: 40000,
          purchase_id: 'p1',
        },
        // Fatura do mês atual -> excluir
        {
          card_id: 'card-2',
          billing_month: '2027-01-01',
          amount_cents: 20000,
          purchase_id: 'p2',
        },
        // Fatura de mês futuro -> excluir
        {
          card_id: 'card-2',
          billing_month: '2027-02-01',
          amount_cents: 20000,
          purchase_id: 'p3',
        },
      ],
      cardBillPayments: [
        {
          card_id: 'card-1',
          billing_month: '2026-12-01',
          status: 'paid',
        },
      ],
      loans: [
        {
          id: 'loan-active',
          name: 'Carro',
          category_id: 'cat-financ',
          total_installments: 24,
          due_day: 10,
          status: 'active',
        },
        {
          id: 'loan-archived',
          name: 'Antigo Arquivado',
          category_id: null,
          total_installments: 12,
          due_day: 10,
          status: 'archived',
        },
      ],
      loanInstallments: [
        // Preexisting -> excluir
        {
          id: 'li-pre',
          loan_id: 'loan-active',
          installment_number: 1,
          due_month: '2026-10-01',
          amount_cents: 50000,
          status: 'pending',
          origin: 'preexisting',
        },
        // Amortized -> excluir
        {
          id: 'li-amort',
          loan_id: 'loan-active',
          installment_number: 2,
          due_month: '2026-11-01',
          amount_cents: 50000,
          status: 'amortized',
          origin: 'app',
        },
        // Paid -> excluir
        {
          id: 'li-paid',
          loan_id: 'loan-active',
          installment_number: 3,
          due_month: '2026-12-01',
          amount_cents: 50000,
          status: 'paid',
          origin: 'app',
        },
        // Mês atual -> excluir
        {
          id: 'li-current',
          loan_id: 'loan-active',
          installment_number: 4,
          due_month: '2027-01-01',
          amount_cents: 50000,
          status: 'pending',
          origin: 'app',
        },
        // Contrato arquivado -> excluir
        {
          id: 'li-archived',
          loan_id: 'loan-archived',
          installment_number: 1,
          due_month: '2026-12-01',
          amount_cents: 30000,
          status: 'pending',
          origin: 'app',
        },
      ],
    });

    expect(result.count).toBe(0);
    expect(result.items).toEqual([]);
    expect(result.overdueExpenseCents).toBe(0);
    expect(result.overdueIncomeCents).toBe(0);
    expect(result.netOverdueDeltaCents).toBe(0);
  });

  it('mantém fatura aberta quando card_bill_payments tem status open e ordena múltiplos meses do mais antigo para o mais recente', () => {
    const result = buildOverdueSummary({
      currentMonthKey: '2027-01-01',
      categories: CATEGORIES,
      cards: CARDS,
      transactions: [
        makeTx({
          id: 'tx-dec-28',
          title: 'Conta Dezembro',
          amount_cents: 12000,
          competence_month: '2026-12-01',
          occurred_on: '2026-12-28',
        }),
        makeTx({
          id: 'tx-oct-05',
          title: 'Conta Outubro',
          amount_cents: 8000,
          competence_month: '2026-10-01',
          occurred_on: '2026-10-05',
        }),
      ],
      cardInstallments: [
        {
          card_id: 'card-2',
          billing_month: '2026-11-01',
          amount_cents: 33000,
          purchase_id: 'p-nov',
        },
      ],
      cardBillPayments: [
        {
          card_id: 'card-2',
          billing_month: '2026-11-01',
          status: 'open',
        },
      ],
      loans: [],
      loanInstallments: [],
    });

    expect(result.count).toBe(3);
    expect(result.items.map((item) => item.id)).toEqual([
      'tx-oct-05',
      'card-2:2026-11-01',
      'tx-dec-28',
    ]);
    expect(result.overdueExpenseCents).toBe(53000);
    expect(result.overdueIncomeCents).toBe(0);
    expect(result.netOverdueDeltaCents).toBe(-53000);
  });
});
