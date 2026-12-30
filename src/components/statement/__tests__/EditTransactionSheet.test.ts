import { describe, expect, it } from 'vitest';
import { buildEditTransactionInitialState } from '@/components/statement/EditTransactionSheet';
import type { StatementTransaction } from '@/hooks/useFinanceData';
import { formatMonthLabel } from '@/lib/dates';

function makeTransaction(overrides: Partial<StatementTransaction> = {}): StatementTransaction {
  return {
    id: 'tx-1',
    user_id: 'user-1',
    kind: 'expense',
    title: 'Supermercado',
    amount_cents: 15490,
    category_id: 'cat-mercado',
    occurred_on: '2026-12-15',
    competence_month: '2026-12-01',
    status: 'paid',
    paid_on: '2026-12-15',
    notes: 'Compra da semana',
    recurring_rule_id: null,
    is_override: false,
    created_at: '2026-12-15T12:00:00Z',
    updated_at: '2026-12-15T12:00:00Z',
    category: {
      id: 'cat-mercado',
      name: 'Mercado',
      kind: 'expense',
      icon: 'shopping-basket',
      color: '#16A34A',
    },
    ...overrides,
  };
}

describe('buildEditTransactionInitialState', () => {
  it('inicializa corretamente uma transação paga com competência válida para renderização imediata', () => {
    const tx = makeTransaction();
    const state = buildEditTransactionInitialState(tx);

    expect(state).toEqual({
      title: 'Supermercado',
      amountText: '154,90',
      categoryId: 'cat-mercado',
      occurredOn: '2026-12-15',
      competenceMonth: '2026-12-01',
      status: 'paid',
      notes: 'Compra da semana',
      editScope: 'this_month',
    });
    expect(() => formatMonthLabel(state.competenceMonth, 'short')).not.toThrow();
    expect(formatMonthLabel(state.competenceMonth, 'short')).toBe('Dez 2026');
  });

  it('inicializa corretamente uma transação pendente sem observação e com paid_on nulo', () => {
    const tx = makeTransaction({
      id: 'tx-pending',
      kind: 'income',
      title: 'Freela',
      amount_cents: 250000,
      status: 'pending',
      paid_on: null,
      notes: null,
      occurred_on: '2027-01-10',
      competence_month: '2027-01-01',
    });

    const state = buildEditTransactionInitialState(tx);

    expect(state.status).toBe('pending');
    expect(state.amountText).toBe('2.500,00');
    expect(state.notes).toBe('');
    expect(formatMonthLabel(state.competenceMonth, 'short')).toBe('Jan 2027');
  });

  it('suporta transação com category_id e category nulos sem quebrar', () => {
    const tx = makeTransaction({
      id: 'tx-no-cat',
      category_id: null,
      category: null,
      notes: null,
    });

    const state = buildEditTransactionInitialState(tx);

    expect(state.categoryId).toBeNull();
    expect(state.notes).toBe('');
    expect(formatMonthLabel(state.competenceMonth, 'short')).toBe('Dez 2026');
  });

  it('usa occurred_on como fallback quando competence_month vier vazio ou inválido', () => {
    const tx = makeTransaction({
      id: 'tx-empty-comp',
      occurred_on: '2026-11-22',
      competence_month: '',
    });

    const state = buildEditTransactionInitialState(tx);

    expect(state.competenceMonth).toBe('2026-11-01');
    expect(formatMonthLabel(state.competenceMonth, 'short')).toBe('Nov 2026');
  });
});
