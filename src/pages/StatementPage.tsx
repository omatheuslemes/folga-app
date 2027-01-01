import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  Check,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  Landmark,
  ListOrdered,
  Plus,
  RefreshCw,
  Trash2,
  TrendingDown,
  Wallet,
  X,
} from 'lucide-react';
import { useQuickAdd } from '@/components/layout/AppShell';
import { CardBillDetailDialog } from '@/components/statement/CardBillDetailDialog';
import { EditTransactionSheet } from '@/components/statement/EditTransactionSheet';
import { OverdueSection } from '@/components/statement/OverdueSection';
import { SwipeableRow } from '@/components/statement/SwipeableRow';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent } from '@/components/ui/Card';
import { useToast } from '@/components/ui/Toast';
import {
  useCashBalance,
  useDeleteTransaction,
  useMonthStatement,
  useOverdueItems,
  useToggleCardBillPaid,
  useToggleLoanInstallment,
  useToggleTransactionPaid,
  type StatementCardInstallment,
  type StatementLoanExtraPayment,
  type StatementLoanInstallment,
  type StatementTransaction,
} from '@/hooks/useFinanceData';
import type { ConsolidatedCardBill } from '@/lib/balances';
import { cn } from '@/lib/cn';
import {
  currentMonthKey,
  dateFromMonthAndDay,
  formatLongMonthLabel,
  formatMonthLabel,
  formatShortDate,
  shiftMonth,
  todayISODate,
} from '@/lib/dates';
import { getCategoryIcon } from '@/lib/icons';
import { formatBRL } from '@/lib/money';

type StatementFilter = 'all' | 'income' | 'expense' | 'pending';

interface UnifiedBillEntry {
  kind: 'card-bill';
  id: string;
  sortDate: string;
  bill: ConsolidatedCardBill<StatementCardInstallment>;
}

interface UnifiedTxEntry {
  kind: 'transaction';
  id: string;
  sortDate: string;
  tx: StatementTransaction;
}

interface UnifiedLoanEntry {
  kind: 'loan-installment';
  id: string;
  sortDate: string;
  installment: StatementLoanInstallment;
}

interface UnifiedLoanExtraEntry {
  kind: 'loan-extra-payment';
  id: string;
  sortDate: string;
  extra: StatementLoanExtraPayment;
}

type UnifiedEntry =
  | UnifiedBillEntry
  | UnifiedTxEntry
  | UnifiedLoanEntry
  | UnifiedLoanExtraEntry;

function StatementSkeleton() {
  return (
    <div className="flex flex-col gap-3" aria-busy="true" aria-label="Carregando extrato">
      {[1, 2, 3, 4].map((idx) => (
        <div
          key={idx}
          className="flex items-center justify-between gap-3 rounded-2xl border border-border bg-surface p-4"
        >
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 animate-pulse rounded-full bg-surface-subtle" />
            <div className="flex flex-col gap-2">
              <div className="h-3.5 w-36 animate-pulse rounded bg-surface-subtle" />
              <div className="h-2.5 w-24 animate-pulse rounded bg-surface-subtle" />
            </div>
          </div>
          <div className="h-4 w-20 animate-pulse rounded bg-surface-subtle" />
        </div>
      ))}
    </div>
  );
}

export function StatementPage() {
  const { openQuickAdd } = useQuickAdd();
  const { showToast } = useToast();

  const thisMonth = useMemo(() => currentMonthKey(), []);
  const [monthKey, setMonthKey] = useState<string>(thisMonth);
  const [filter, setFilter] = useState<StatementFilter>('all');
  const [bannerDismissed, setBannerDismissed] = useState(false);

  const [editingTx, setEditingTx] = useState<StatementTransaction | null>(null);
  const [selectedBillCardId, setSelectedBillCardId] = useState<string | null>(null);
  const [openSwipeId, setOpenSwipeId] = useState<string | null>(null);

  const statementQuery = useMonthStatement(monthKey);
  const balanceQuery = useCashBalance();
  const overdueQuery = useOverdueItems();
  const toggleTxPaid = useToggleTransactionPaid();
  const deleteTransaction = useDeleteTransaction();
  const toggleBillPaid = useToggleCardBillPaid();
  const toggleLoanInst = useToggleLoanInstallment();

  const today = todayISODate();
  const isCurrentMonth = monthKey === thisMonth;
  const overdue = overdueQuery.data ?? {
    items: [],
    count: 0,
    overdueExpenseCents: 0,
    overdueIncomeCents: 0,
    netOverdueDeltaCents: 0,
  };
  const showOverdueSection = isCurrentMonth && overdue.count > 0;

  const transactions = statementQuery.data?.transactions ?? [];
  const cardBills = statementQuery.data?.cardBills ?? [];
  const loanInstallments = statementQuery.data?.loanInstallments ?? [];
  const loanExtraPayments = statementQuery.data?.loanExtraPayments ?? [];
  const summary = statementQuery.data?.summary ?? {
    incomePaidCents: 0,
    incomePendingCents: 0,
    expensePaidCents: 0,
    expensePendingCents: 0,
    monthNetExpectedCents: 0,
  };

  const totalIncomeCents = summary.incomePaidCents + summary.incomePendingCents;
  const totalExpenseCents = summary.expensePaidCents + summary.expensePendingCents;

  const selectedBill = useMemo(() => {
    if (!selectedBillCardId) return null;
    return cardBills.find((b) => b.cardId === selectedBillCardId) ?? null;
  }, [cardBills, selectedBillCardId]);

  const allEntries = useMemo<UnifiedEntry[]>(() => {
    const list: UnifiedEntry[] = [];

    for (const bill of cardBills) {
      const sortDate = bill.paidOn ?? bill.billingMonth;
      list.push({
        kind: 'card-bill',
        id: `bill:${bill.cardId}:${bill.billingMonth}`,
        sortDate,
        bill,
      });
    }

    for (const installment of loanInstallments) {
      const dueDate = dateFromMonthAndDay(installment.due_month, installment.due_day);
      list.push({
        kind: 'loan-installment',
        id: `loan:${installment.id}`,
        sortDate: installment.paid_on ?? dueDate,
        installment,
      });
    }

    for (const extra of loanExtraPayments) {
      list.push({
        kind: 'loan-extra-payment',
        id: `loan-extra:${extra.id}`,
        sortDate: extra.payment_date,
        extra,
      });
    }

    for (const tx of transactions) {
      list.push({
        kind: 'transaction',
        id: `tx:${tx.id}`,
        sortDate: tx.occurred_on,
        tx,
      });
    }

    list.sort((a, b) => {
      if (a.sortDate !== b.sortDate) {
        return a.sortDate < b.sortDate ? 1 : -1;
      }
      const rank: Readonly<Record<UnifiedEntry['kind'], number>> = {
        'card-bill': 0,
        'loan-installment': 1,
        'loan-extra-payment': 2,
        transaction: 3,
      };
      return rank[a.kind] - rank[b.kind];
    });

    return list;
  }, [cardBills, loanExtraPayments, loanInstallments, transactions]);

  const filterCounts = useMemo(() => {
    let income = 0;
    let expense = 0;
    let pending = 0;

    for (const tx of transactions) {
      if (tx.kind === 'income') income += 1;
      if (tx.kind === 'expense') expense += 1;
      if (tx.status === 'pending') pending += 1;
    }

    for (const bill of cardBills) {
      expense += 1;
      if (bill.status === 'open') pending += 1;
    }

    for (const inst of loanInstallments) {
      expense += 1;
      if (inst.status === 'pending') pending += 1;
    }

    expense += loanExtraPayments.length;

    return {
      all:
        transactions.length +
        cardBills.length +
        loanInstallments.length +
        loanExtraPayments.length,
      income,
      expense,
      pending,
    };
  }, [cardBills, loanExtraPayments, loanInstallments, transactions]);

  const filteredEntries = useMemo(() => {
    if (filter === 'all') return allEntries;
    if (filter === 'income') {
      return allEntries.filter(
        (entry) => entry.kind === 'transaction' && entry.tx.kind === 'income',
      );
    }
    if (filter === 'expense') {
      return allEntries.filter(
        (entry) =>
          entry.kind === 'card-bill' ||
          entry.kind === 'loan-installment' ||
          entry.kind === 'loan-extra-payment' ||
          (entry.kind === 'transaction' && entry.tx.kind === 'expense'),
      );
    }
    return allEntries.filter((entry) => {
      if (entry.kind === 'card-bill') return entry.bill.status === 'open';
      if (entry.kind === 'loan-installment') return entry.installment.status === 'pending';
      if (entry.kind === 'loan-extra-payment') return false;
      return entry.tx.status === 'pending';
    });
  }, [allEntries, filter]);

  const showOpeningBalanceBanner =
    !bannerDismissed &&
    !balanceQuery.isLoading &&
    balanceQuery.data !== undefined &&
    balanceQuery.data.openingBalanceCents === 0 &&
    !balanceQuery.data.hasMovements;

  const handleToggleTx = async (tx: StatementTransaction) => {
    try {
      const next = await toggleTxPaid.mutateAsync({
        id: tx.id,
        currentStatus: tx.status,
      });
      showToast({
        title:
          next === 'paid'
            ? tx.kind === 'income'
              ? 'Entrada marcada como recebida'
              : 'Saída marcada como paga'
            : 'Lançamento reaberto como pendente',
        description: tx.title,
        variant: 'success',
      });
    } catch (err) {
      showToast({
        title: 'Erro ao atualizar status',
        description: err instanceof Error ? err.message : 'Tente novamente.',
        variant: 'error',
      });
    }
  };

  const handleDeleteTx = async (tx: StatementTransaction) => {
    try {
      await deleteTransaction.mutateAsync(tx.id);
      setOpenSwipeId((current) => (current === tx.id ? null : current));
      showToast({
        title: 'Lançamento excluído',
        description: tx.title,
        variant: 'info',
      });
    } catch (err) {
      showToast({
        title: 'Erro ao excluir lançamento',
        description: err instanceof Error ? err.message : 'Tente novamente.',
        variant: 'error',
      });
    }
  };

  const handleToggleBill = async (bill: ConsolidatedCardBill<StatementCardInstallment>) => {
    try {
      const next = await toggleBillPaid.mutateAsync({
        cardId: bill.cardId,
        billingMonth: bill.billingMonth || monthKey,
        currentStatus: bill.status,
        totalCents: bill.totalCents,
      });
      showToast({
        title:
          next === 'paid'
            ? `Fatura ${bill.cardName} paga`
            : `Fatura ${bill.cardName} reaberta`,
        description:
          next === 'paid'
            ? formatBRL(bill.totalCents)
            : formatLongMonthLabel(bill.billingMonth || monthKey),
        variant: 'success',
      });
    } catch (err) {
      showToast({
        title: 'Erro ao atualizar fatura',
        description: err instanceof Error ? err.message : 'Tente novamente.',
        variant: 'error',
      });
    }
  };

  const handleToggleLoanInstallment = async (inst: StatementLoanInstallment) => {
    const markPaid = inst.status !== 'paid';
    const counter = `${String(inst.installment_number).padStart(2, '0')}/${String(inst.total_installments).padStart(2, '0')}`;
    try {
      await toggleLoanInst.mutateAsync({
        installmentId: inst.id,
        markPaid,
        paidOn: todayISODate(),
        paidAmountCents: markPaid ? inst.amount_cents : null,
      });
      showToast({
        title: markPaid ? 'Parcela marcada como paga' : 'Parcela reaberta como pendente',
        description: `${inst.loan_name} · ${counter}`,
        variant: 'success',
      });
    } catch (err) {
      showToast({
        title: 'Erro ao atualizar parcela',
        description: err instanceof Error ? err.message : 'Tente novamente.',
        variant: 'error',
      });
    }
  };

  const filters: ReadonlyArray<{ value: StatementFilter; label: string; count: number }> = [
    { value: 'all', label: 'Todos', count: filterCounts.all },
    { value: 'income', label: 'Entradas', count: filterCounts.income },
    { value: 'expense', label: 'Saídas', count: filterCounts.expense },
    { value: 'pending', label: 'Pendentes', count: filterCounts.pending },
  ];

  return (
    <div className="flex flex-col gap-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-fg">Extrato</h1>
          <p className="mt-0.5 text-xs text-fg-muted">
            Baixa em 1 toque, faturas consolidadas e parcelas de financiamento sem dupla contagem.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {!isCurrentMonth ? (
            <Button variant="ghost" size="sm" onClick={() => setMonthKey(thisMonth)}>
              Hoje
            </Button>
          ) : null}
          <div
            role="group"
            aria-label="Seletor de mês"
            className="inline-flex items-center gap-1 rounded-[10px] border border-border bg-surface p-1"
          >
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8 rounded-[8px]"
              aria-label="Mês anterior"
              onClick={() => setMonthKey((current) => shiftMonth(current, -1))}
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <span className="min-w-28 px-2 text-center text-sm font-semibold text-fg">
              {formatMonthLabel(monthKey, 'short')}
            </span>
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8 rounded-[8px]"
              aria-label="Próximo mês"
              onClick={() => setMonthKey((current) => shiftMonth(current, 1))}
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </header>

      {/* Aviso dispensável de saldo inicial */}
      {showOpeningBalanceBanner ? (
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-border bg-surface px-4 py-3">
          <div className="flex min-w-0 items-center gap-3">
            <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-surface-subtle text-positive">
              <Wallet className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-medium text-fg">Configure seu saldo inicial</p>
              <p className="truncate text-xs text-fg-muted">
                Defina quanto você tinha na conta para o saldo atual refletir a realidade.
              </p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <Link
              to="/fixas?tab=preferencias"
              className="inline-flex h-8 items-center rounded-[10px] bg-lime px-3 text-xs font-semibold text-lime-fg transition hover:brightness-95"
            >
              Configurar
            </Link>
            <button
              type="button"
              aria-label="Dispensar aviso"
              onClick={() => setBannerDismissed(true)}
              className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-[10px] text-fg-muted transition hover:bg-surface-subtle hover:text-fg"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      ) : null}

      {/* Faixa resumo Bento do mês */}
      <section aria-label="Resumo do mês" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Card className="border-transparent bg-[#163300] text-white">
          <CardContent className="p-4">
            <p className="text-[11px] font-medium text-[#C5D8BC]">Saldo atual</p>
            {balanceQuery.isLoading ? (
              <div className="mt-2 h-6 w-28 animate-pulse rounded bg-white/15" />
            ) : (
              <p className="font-money mt-1 text-lg font-semibold tracking-tight text-white sm:text-xl">
                {formatBRL(balanceQuery.data?.currentBalanceCents ?? 0)}
              </p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <p className="text-[11px] font-medium text-fg-muted">Entradas</p>
            <p className="font-money mt-1 text-lg font-semibold tracking-tight text-positive sm:text-xl">
              {formatBRL(totalIncomeCents)}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <p className="text-[11px] font-medium text-fg-muted">Saídas</p>
            <p className="font-money mt-1 text-lg font-semibold tracking-tight text-danger sm:text-xl">
              {formatBRL(totalExpenseCents)}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <p className="text-[11px] font-medium text-fg-muted">Pendente no mês</p>
            <p className="font-money mt-1 text-lg font-semibold tracking-tight text-warning sm:text-xl">
              {formatBRL(summary.expensePendingCents)}
            </p>
            {summary.incomePendingCents > 0 ? (
              <p className="font-money mt-0.5 text-[11px] text-fg-muted">
                +{formatBRL(summary.incomePendingCents)} a receber
              </p>
            ) : null}
          </CardContent>
        </Card>
      </section>

      {/* Filtros rápidos com contadores */}
      <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filtrar extrato">
        {filters.map((item) => {
          const active = filter === item.value;
          return (
            <button
              key={item.value}
              type="button"
              aria-pressed={active}
              onClick={() => setFilter(item.value)}
              className={cn(
                'inline-flex cursor-pointer items-center gap-1.5 rounded-[10px] border px-3 py-1.5 text-xs font-medium transition focus-visible:outline-2 focus-visible:outline-brand',
                active
                  ? 'border-transparent bg-brand text-brand-fg'
                  : 'border-border bg-surface text-fg-muted hover:text-fg',
              )}
            >
              <span>{item.label}</span>
              <span
                className={cn(
                  'font-money rounded-[6px] px-1.5 py-0.5 text-[10px] font-semibold',
                  active ? 'bg-black/15 text-brand-fg' : 'bg-surface-subtle text-fg-muted',
                )}
              >
                {item.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Em atraso (meses anteriores) — separado da competência do mês */}
      {showOverdueSection ? (
        <OverdueSection
          summary={overdue}
          onEditTransaction={setEditingTx}
        />
      ) : null}

      {/* Lista do extrato */}
      {statementQuery.isLoading ? (
        <StatementSkeleton />
      ) : statementQuery.isError ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center px-4 py-12 text-center">
            <span className="inline-flex h-11 w-11 items-center justify-center rounded-[10px] bg-danger-soft text-danger">
              <AlertCircle className="h-5 w-5" />
            </span>
            <p className="mt-3 text-sm font-semibold text-fg">
              Não foi possível carregar o extrato
            </p>
            <p className="mt-1 max-w-sm text-xs text-fg-muted">
              {statementQuery.error instanceof Error
                ? statementQuery.error.message
                : 'Verifique sua conexão e tente novamente.'}
            </p>
            <Button
              variant="secondary"
              size="sm"
              className="mt-4"
              onClick={() => {
                void statementQuery.refetch();
                void balanceQuery.refetch();
                void overdueQuery.refetch();
              }}
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Tentar novamente</span>
            </Button>
          </CardContent>
        </Card>
      ) : filteredEntries.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center px-4 py-12 text-center">
            <span className="inline-flex h-11 w-11 items-center justify-center rounded-[10px] bg-surface-subtle text-fg-muted">
              <ListOrdered className="h-5 w-5" />
            </span>
            <p className="mt-3 text-sm font-semibold text-fg">
              {filter === 'all'
                ? `Nenhum lançamento em ${formatLongMonthLabel(monthKey)}`
                : 'Nenhum item corresponde a este filtro'}
            </p>
            <p className="mt-1 max-w-sm text-xs leading-relaxed text-fg-muted">
              {filter === 'all'
                ? 'Registre uma saída, entrada ou compra no cartão para acompanhar seu mês em tempo real.'
                : 'Limpe o filtro para ver todos os movimentos do período.'}
            </p>
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
              {filter !== 'all' ? (
                <Button variant="secondary" size="sm" onClick={() => setFilter('all')}>
                  Ver todos
                </Button>
              ) : null}
              <Button variant="lime" size="sm" onClick={() => openQuickAdd()}>
                <Plus className="h-3.5 w-3.5" />
                <span>Novo lançamento</span>
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : (
        <ul className="flex flex-col gap-2.5" aria-label="Movimentações do mês">
          {filteredEntries.map((entry) => {
            if (entry.kind === 'card-bill') {
              const { bill } = entry;
              const isPaid = bill.status === 'paid';
              const displayCents = isPaid ? bill.paidAmountCents : bill.totalCents;

              return (
                <li key={entry.id}>
                  <div className="relative flex items-center justify-between gap-2 overflow-hidden rounded-2xl border border-border bg-surface py-3 pr-3 pl-3.5 transition hover:border-fg-muted/30">
                    <span
                      aria-hidden="true"
                      className="absolute inset-y-0 left-0 w-1.5"
                      style={{ backgroundColor: bill.cardColor }}
                    />

                    <button
                      type="button"
                      onClick={() => setSelectedBillCardId(bill.cardId)}
                      className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 text-left focus-visible:outline-2 focus-visible:outline-brand"
                    >
                      <span
                        className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] text-white"
                        style={{ backgroundColor: bill.cardColor }}
                      >
                        <CreditCard className="h-4 w-4" />
                      </span>

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className="truncate text-sm font-semibold text-fg">
                            Fatura {bill.cardName}
                          </p>
                          <Badge variant={isPaid ? 'positive' : 'warning'}>
                            {isPaid ? 'Paga' : 'Aberta'}
                          </Badge>
                        </div>
                        <p className="font-money mt-0.5 text-xs text-fg-muted">
                          {bill.purchasesCount > 0
                            ? `${bill.purchasesCount} ${bill.purchasesCount === 1 ? 'compra' : 'compras'} no mês`
                            : 'Sem compras no mês'}
                          {isPaid && bill.paidOn ? ` · Paga em ${formatShortDate(bill.paidOn)}` : ''}
                        </p>
                      </div>
                    </button>

                    <div className="flex shrink-0 items-center gap-2">
                      <span
                        className={cn(
                          'font-money text-sm font-semibold sm:text-base',
                          isPaid ? 'text-fg' : 'text-danger',
                        )}
                      >
                        {formatBRL(-displayCents)}
                      </span>
                      <Button
                        variant={isPaid ? 'secondary' : 'primary'}
                        size="sm"
                        className="min-h-9"
                        disabled={toggleBillPaid.isPending}
                        onClick={() => void handleToggleBill(bill)}
                      >
                        {isPaid ? 'Reabrir' : 'Pagar'}
                      </Button>
                    </div>
                  </div>
                </li>
              );
            }

            if (entry.kind === 'loan-installment') {
              const { installment } = entry;
              const isPaid = installment.status === 'paid';
              const displayCents = isPaid
                ? (installment.paid_amount_cents ?? installment.amount_cents)
                : installment.amount_cents;
              const counter = `${String(installment.installment_number).padStart(2, '0')}/${String(installment.total_installments).padStart(2, '0')}`;
              const dueDate = dateFromMonthAndDay(installment.due_month, installment.due_day);
              const isOverdue = !isPaid && dueDate < today;
              const Icon = installment.category ? getCategoryIcon(installment.category.icon) : Landmark;

              return (
                <li key={entry.id}>
                  <div className="flex items-center gap-1.5 rounded-2xl border border-border bg-surface px-2 py-2 transition hover:border-fg-muted/30 sm:px-3 sm:py-2.5">
                    <button
                      type="button"
                      aria-label={
                        isPaid
                          ? `Reabrir parcela ${counter} de ${installment.loan_name}`
                          : `Marcar parcela ${counter} de ${installment.loan_name} como paga`
                      }
                      aria-pressed={isPaid}
                      disabled={toggleLoanInst.isPending}
                      onClick={() => void handleToggleLoanInstallment(installment)}
                      className="inline-flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-[12px] transition focus-visible:outline-2 focus-visible:outline-brand disabled:opacity-50"
                    >
                      <span
                        className={cn(
                          'inline-flex h-6 w-6 items-center justify-center rounded-full border-2 transition',
                          isPaid
                            ? 'border-positive bg-positive text-white'
                            : 'border-fg-muted/45 bg-transparent hover:border-positive',
                        )}
                      >
                        {isPaid ? <Check className="h-3.5 w-3.5 stroke-[3]" /> : null}
                      </span>
                    </button>

                    <Link
                      to="/cartoes?tab=financiamentos"
                      className="flex min-w-0 flex-1 items-center justify-between gap-3 py-1 pr-2 text-left focus-visible:outline-2 focus-visible:outline-brand"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span
                          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-surface-subtle text-fg-muted"
                          style={
                            installment.category?.color
                              ? { color: installment.category.color }
                              : undefined
                          }
                        >
                          <Icon className="h-4 w-4" />
                        </span>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <p className="truncate text-sm font-medium text-fg">
                              {installment.loan_name}
                            </p>
                            <Badge variant="neutral" className="font-money">
                              Financ. {counter}
                            </Badge>
                            {!isPaid ? (
                              <Badge variant={isOverdue ? 'danger' : 'warning'}>
                                {isOverdue ? 'Atrasada' : 'Pendente'}
                              </Badge>
                            ) : null}
                          </div>
                          <p className="font-money mt-0.5 text-xs text-fg-muted">
                            {isPaid && installment.paid_on
                              ? `Paga em ${formatShortDate(installment.paid_on)}`
                              : formatShortDate(dueDate)}
                            {installment.category?.name ? ` · ${installment.category.name}` : ''}
                          </p>
                        </div>
                      </div>

                      <span className="font-money shrink-0 text-sm font-semibold text-danger sm:text-base">
                        {formatBRL(-displayCents)}
                      </span>
                    </Link>
                  </div>
                </li>
              );
            }

            if (entry.kind === 'loan-extra-payment') {
              const { extra } = entry;
              const strategyLabel =
                extra.strategy === 'reduce_term'
                  ? extra.installments_reduced > 0
                    ? `-${extra.installments_reduced} ${extra.installments_reduced === 1 ? 'parcela' : 'parcelas'}`
                    : 'Redução de prazo'
                  : 'Redução de valor';

              return (
                <li key={entry.id}>
                  <Link
                    to="/cartoes?tab=financiamentos"
                    className="flex items-center justify-between gap-3 rounded-2xl border border-border bg-surface px-3.5 py-3 transition hover:border-fg-muted/30 focus-visible:outline-2 focus-visible:outline-brand"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-danger-soft text-danger">
                        <TrendingDown className="h-4 w-4" />
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className="truncate text-sm font-medium text-fg">{extra.loan_name}</p>
                          <Badge variant="neutral">Amortização</Badge>
                        </div>
                        <p className="font-money mt-0.5 text-xs text-fg-muted">
                          {formatShortDate(extra.payment_date)} · {strategyLabel}
                        </p>
                      </div>
                    </div>

                    <span className="font-money shrink-0 text-sm font-semibold text-danger sm:text-base">
                      {formatBRL(-extra.amount_cents)}
                    </span>
                  </Link>
                </li>
              );
            }

            const { tx } = entry;
            const isPaid = tx.status === 'paid';
            const isIncome = tx.kind === 'income';
            const isStandalone = tx.recurring_rule_id === null;
            const isOverdue = !isPaid && tx.occurred_on < today;
            const Icon = getCategoryIcon(tx.category?.icon);

            const rowCard = (
              <div className="group flex items-center gap-1.5 rounded-2xl border border-border bg-surface px-2 py-2 transition hover:border-fg-muted/30 sm:px-3 sm:py-2.5">
                <button
                  type="button"
                  aria-label={
                    isPaid
                      ? `Reabrir ${tx.title} como pendente`
                      : isIncome
                        ? `Marcar ${tx.title} como recebida`
                        : `Marcar ${tx.title} como paga`
                  }
                  aria-pressed={isPaid}
                  disabled={toggleTxPaid.isPending}
                  onClick={() => void handleToggleTx(tx)}
                  className="inline-flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-[12px] transition focus-visible:outline-2 focus-visible:outline-brand disabled:opacity-50"
                >
                  <span
                    className={cn(
                      'inline-flex h-6 w-6 items-center justify-center rounded-full border-2 transition',
                      isPaid
                        ? 'border-positive bg-positive text-white'
                        : 'border-fg-muted/45 bg-transparent hover:border-positive',
                    )}
                  >
                    {isPaid ? <Check className="h-3.5 w-3.5 stroke-[3]" /> : null}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setEditingTx(tx)}
                  className="flex min-w-0 flex-1 cursor-pointer items-center justify-between gap-3 py-1 pr-2 text-left focus-visible:outline-2 focus-visible:outline-brand"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span
                      className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-surface-subtle text-fg-muted"
                      style={tx.category?.color ? { color: tx.category.color } : undefined}
                    >
                      <Icon className="h-4 w-4" />
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="truncate text-sm font-medium text-fg">{tx.title}</p>
                        {!isStandalone ? <Badge variant="neutral">Fixa</Badge> : null}
                        {!isStandalone && tx.is_override ? (
                          <Badge variant="neutral">Ajustada</Badge>
                        ) : null}
                        {!isPaid ? (
                          <Badge variant={isOverdue ? 'danger' : 'warning'}>
                            {isOverdue ? 'Atrasada' : 'Pendente'}
                          </Badge>
                        ) : null}
                      </div>
                      <p className="font-money mt-0.5 text-xs text-fg-muted">
                        {formatShortDate(tx.occurred_on)}
                        {tx.category?.name ? ` · ${tx.category.name}` : ''}
                      </p>
                    </div>
                  </div>

                  <span
                    className={cn(
                      'font-money shrink-0 text-sm font-semibold sm:text-base',
                      isIncome ? 'text-positive' : 'text-danger',
                    )}
                  >
                    {formatBRL(isIncome ? tx.amount_cents : -tx.amount_cents, {
                      showSign: isIncome,
                    })}
                  </span>
                </button>

                {isStandalone ? (
                  <button
                    type="button"
                    aria-label={`Excluir ${tx.title}`}
                    onClick={() => setOpenSwipeId(tx.id)}
                    className="hidden h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-[8px] text-fg-muted opacity-0 transition hover:bg-danger-soft hover:text-danger focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-brand group-hover:opacity-100 md:inline-flex"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                ) : null}
              </div>
            );

            return (
              <li key={entry.id}>
                {isStandalone ? (
                  <SwipeableRow
                    isOpen={openSwipeId === tx.id}
                    onOpenChange={(open) => {
                      setOpenSwipeId((current) => {
                        if (open) return tx.id;
                        return current === tx.id ? null : current;
                      });
                    }}
                    onDelete={() => handleDeleteTx(tx)}
                    isDeleting={
                      deleteTransaction.isPending && deleteTransaction.variables === tx.id
                    }
                    itemLabel={tx.title}
                  >
                    {rowCard}
                  </SwipeableRow>
                ) : (
                  rowCard
                )}
              </li>
            );
          })}
        </ul>
      )}

      <EditTransactionSheet
        transaction={editingTx}
        open={editingTx !== null}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) {
            setEditingTx(null);
          }
        }}
      />

      <CardBillDetailDialog
        bill={selectedBill}
        open={selectedBill !== null}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) {
            setSelectedBillCardId(null);
          }
        }}
        onTogglePaid={(bill) => {
          void handleToggleBill(bill);
        }}
        isToggling={toggleBillPaid.isPending}
      />
    </div>
  );
}
