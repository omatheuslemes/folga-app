import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  CreditCard,
  Landmark,
  PieChart,
  Plus,
  RefreshCw,
  Wallet,
} from 'lucide-react';
import { useQuickAdd } from '@/components/layout/AppShell';
import {
  CategoryDetailSheet,
  type CategoryDetailSheetCategory,
} from '@/components/overview/CategoryDetailSheet';
import { OverdueSection } from '@/components/statement/OverdueSection';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { SegmentedBar } from '@/components/ui/SegmentedBar';
import { useToast } from '@/components/ui/Toast';
import {
  useCashBalance,
  useLoans,
  useMonthStatement,
  useOverdueItems,
  useToggleCardBillPaid,
  useToggleLoanInstallment,
  useToggleTransactionPaid,
} from '@/hooks/useFinanceData';
import { cn } from '@/lib/cn';
import {
  currentMonthKey,
  formatMonthLabel,
  formatShortDate,
  shiftMonth,
  todayISODate,
} from '@/lib/dates';
import { getCategoryIcon } from '@/lib/icons';
import { formatBRL } from '@/lib/money';
import {
  buildUpcomingPendingItems,
  computeCategoryBreakdown,
  computeProjectedMonthMetrics,
  type UpcomingPendingItem,
} from '@/lib/overview';

function OverviewSkeleton() {
  return (
    <div
      className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-12"
      aria-busy="true"
      aria-label="Carregando visão geral"
    >
      <div className="h-36 animate-pulse rounded-2xl border border-border bg-surface lg:col-span-7" />
      <div className="h-36 animate-pulse rounded-2xl border border-border bg-surface lg:col-span-5" />
      <div className="h-72 animate-pulse rounded-2xl border border-border bg-surface lg:col-span-7" />
      <div className="h-72 animate-pulse rounded-2xl border border-border bg-surface lg:col-span-5" />
      <div className="h-40 animate-pulse rounded-2xl border border-border bg-surface lg:col-span-12" />
    </div>
  );
}

export function OverviewPage() {
  const { openQuickAdd } = useQuickAdd();
  const { showToast } = useToast();

  const thisMonth = useMemo(() => currentMonthKey(), []);
  const [monthKey, setMonthKey] = useState<string>(thisMonth);
  const [selectedCategory, setSelectedCategory] = useState<CategoryDetailSheetCategory | null>(
    null,
  );

  const statementQuery = useMonthStatement(monthKey);
  const balanceQuery = useCashBalance();
  const loansQuery = useLoans();
  const overdueQuery = useOverdueItems();

  const toggleTxPaid = useToggleTransactionPaid();
  const toggleBillPaid = useToggleCardBillPaid();
  const toggleLoanInst = useToggleLoanInstallment();

  const isCurrentMonth = monthKey === thisMonth;
  const monthLabel = formatMonthLabel(monthKey, 'long');
  const isSameYear = monthKey.slice(0, 4) === thisMonth.slice(0, 4);
  const monthNameOnly = isSameYear
    ? (monthLabel.split(' de ')[0] ?? monthLabel)
    : formatMonthLabel(monthKey, 'short');

  const isLoading = statementQuery.isLoading || balanceQuery.isLoading;
  const isError = statementQuery.isError || balanceQuery.isError;

  const statement = statementQuery.data;
  const currentBalanceCents = balanceQuery.data?.currentBalanceCents ?? 0;

  const summary = useMemo(
    () =>
      statement?.summary ?? {
        incomePaidCents: 0,
        incomePendingCents: 0,
        expensePaidCents: 0,
        expensePendingCents: 0,
        monthNetExpectedCents: 0,
      },
    [statement?.summary],
  );

  const totalIncomeCents = summary.incomePaidCents + summary.incomePendingCents;
  const totalExpenseCents = summary.expensePaidCents + summary.expensePendingCents;
  const flowTotalCents = totalIncomeCents + totalExpenseCents;
  const incomeSharePercent =
    flowTotalCents > 0 ? Math.round((totalIncomeCents / flowTotalCents) * 100) : 0;
  const expenseSharePercent = flowTotalCents > 0 ? 100 - incomeSharePercent : 0;

  const overdue = useMemo(
    () =>
      overdueQuery.data ?? {
        items: [],
        count: 0,
        overdueExpenseCents: 0,
        overdueIncomeCents: 0,
        netOverdueDeltaCents: 0,
      },
    [overdueQuery.data],
  );

  const hasOverdueInCurrentMonth = isCurrentMonth && overdue.count > 0;

  const projected = useMemo(
    () =>
      computeProjectedMonthMetrics({
        currentBalanceCents,
        monthKey,
        currentMonthKeyStr: thisMonth,
        summary,
        overdueExpenseCents: isCurrentMonth ? overdue.overdueExpenseCents : 0,
        overdueIncomeCents: isCurrentMonth ? overdue.overdueIncomeCents : 0,
      }),
    [
      currentBalanceCents,
      isCurrentMonth,
      monthKey,
      overdue.overdueExpenseCents,
      overdue.overdueIncomeCents,
      summary,
      thisMonth,
    ],
  );

  const saldoPrevistoCents = projected.headlineCents;
  const pendingDeltaCents = saldoPrevistoCents - currentBalanceCents;
  const monthPendingDeltaCents =
    summary.incomePendingCents - summary.expensePendingCents;
  const hasAnyPendingAmounts =
    summary.incomePendingCents !== 0 ||
    summary.expensePendingCents !== 0 ||
    (isCurrentMonth &&
      (overdue.overdueExpenseCents > 0 || overdue.overdueIncomeCents > 0));

  const allCardInstallments = useMemo(() => {
    if (!statement) return [];
    return statement.cardBills.flatMap((bill) => bill.installments);
  }, [statement]);

  const categoryBreakdown = useMemo(() => {
    if (!statement) return [];
    return computeCategoryBreakdown({
      transactions: statement.transactions,
      cardInstallments: allCardInstallments,
      loanInstallments: statement.loanInstallments,
      loanExtraPayments: statement.loanExtraPayments,
      categories: statement.categories,
    });
  }, [allCardInstallments, statement]);

  const upcomingPending = useMemo(() => {
    if (!statement) return [];
    return buildUpcomingPendingItems({
      transactions: statement.transactions,
      cardBills: statement.cardBills,
      loanInstallments: statement.loanInstallments,
      limit: 5,
    });
  }, [statement]);

  const hasAnyMonthEntries = Boolean(
    statement &&
      (statement.transactions.length > 0 ||
        statement.cardBills.length > 0 ||
        statement.loanInstallments.length > 0 ||
        statement.loanExtraPayments.length > 0),
  );

  const totalBillsCents = useMemo(() => {
    if (!statement) return 0;
    let total = 0;
    for (const bill of statement.cardBills) {
      total += bill.status === 'paid' ? bill.paidAmountCents : bill.totalCents;
    }
    return total;
  }, [statement]);

  const openBillsCount = useMemo(
    () => (statement?.cardBills ?? []).filter((b) => b.status === 'open' && b.totalCents > 0).length,
    [statement?.cardBills],
  );

  const activeLoans = useMemo(
    () => (loansQuery.data ?? []).filter((item) => item.loan.status === 'active').slice(0, 2),
    [loansQuery.data],
  );

  const isTogglingAny =
    toggleTxPaid.isPending || toggleBillPaid.isPending || toggleLoanInst.isPending;

  const handleSettlePending = async (item: UpcomingPendingItem) => {
    try {
      if (item.kind === 'transaction') {
        await toggleTxPaid.mutateAsync({
          id: item.transactionId,
          currentStatus: 'pending',
        });
        showToast({
          title:
            item.direction === 'income'
              ? 'Entrada marcada como recebida'
              : 'Saída marcada como paga',
          description: item.title,
          variant: 'success',
        });
        return;
      }

      if (item.kind === 'card-bill') {
        await toggleBillPaid.mutateAsync({
          cardId: item.cardId,
          billingMonth: item.billingMonth,
          currentStatus: 'open',
          totalCents: item.amountCents,
        });
        showToast({
          title: `${item.title} paga`,
          description: formatBRL(item.amountCents),
          variant: 'success',
        });
        return;
      }

      await toggleLoanInst.mutateAsync({
        installmentId: item.installmentId,
        markPaid: true,
        paidOn: todayISODate(),
        paidAmountCents: item.amountCents,
      });
      showToast({
        title: 'Parcela marcada como paga',
        description: `${item.loanName} · ${formatBRL(item.amountCents)}`,
        variant: 'success',
      });
    } catch (err) {
      showToast({
        title: 'Erro ao dar baixa',
        description: err instanceof Error ? err.message : 'Tente novamente.',
        variant: 'error',
      });
    }
  };

  return (
    <div className="flex flex-col gap-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-medium text-fg-muted">{monthLabel}</p>
          <h1 className="mt-0.5 text-2xl font-bold tracking-tight text-fg">Visão Geral</h1>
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

      {isLoading ? (
        <OverviewSkeleton />
      ) : isError ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center px-4 py-12 text-center">
            <span className="inline-flex h-11 w-11 items-center justify-center rounded-[10px] bg-danger-soft text-danger">
              <AlertCircle className="h-5 w-5" />
            </span>
            <p className="mt-3 text-sm font-semibold text-fg">
              Não foi possível carregar a visão geral
            </p>
            <p className="mt-1 max-w-sm text-xs text-fg-muted">
              Verifique sua conexão e tente novamente.
            </p>
            <Button
              variant="secondary"
              size="sm"
              className="mt-4"
              onClick={() => {
                void statementQuery.refetch();
                void balanceQuery.refetch();
                void loansQuery.refetch();
                void overdueQuery.refetch();
              }}
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Tentar novamente</span>
            </Button>
          </CardContent>
        </Card>
      ) : (
        <section
          aria-label="Resumo financeiro"
          className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-12"
        >
          {/* 1. Card Hero unificado — Caixa (Saldo atual + previsão integrada) */}
          <Card className="flex flex-col justify-between overflow-hidden lg:col-span-7">
            <div className="p-4 pb-3.5 sm:p-5 sm:pb-4">
              <div className="flex items-center justify-between gap-3">
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-fg-muted">
                  <Wallet className="h-3.5 w-3.5 shrink-0" />
                  Saldo atual
                </span>
                <Link
                  to="/ajustes?tab=preferencias"
                  className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-fg-muted underline-offset-2 transition hover:text-fg hover:underline"
                >
                  <span>Ajustar</span>
                  <ArrowRight className="h-3 w-3" />
                </Link>
              </div>
              <p
                className={cn(
                  'font-money mt-2 text-3xl font-semibold tracking-tight sm:text-4xl',
                  currentBalanceCents >= 0 ? 'text-positive' : 'text-danger',
                )}
              >
                {formatBRL(currentBalanceCents)}
              </p>
            </div>

            <div className="border-t border-border px-4 py-2.5 sm:px-5">
              {isCurrentMonth ? (
                saldoPrevistoCents === currentBalanceCents && !hasOverdueInCurrentMonth ? (
                  <p className="flex items-center gap-1.5 text-xs font-medium text-positive">
                    <Check className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">
                      {hasAnyPendingAmounts
                        ? `Pendências compensadas em ${monthNameOnly} · saldo mantido`
                        : `Sem pendências em ${monthNameOnly} · caixa em dia`}
                    </span>
                  </p>
                ) : (
                  <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs">
                    <span className="text-fg-muted">
                      Previsto no mês:{' '}
                      <strong
                        className={cn(
                          'font-money text-sm font-semibold',
                          saldoPrevistoCents >= 0 ? 'text-fg' : 'text-danger',
                        )}
                      >
                        {formatBRL(saldoPrevistoCents)}
                      </strong>
                    </span>
                    {hasOverdueInCurrentMonth ? (
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
                        {overdue.overdueExpenseCents > 0 ? (
                          <span className="font-money text-xs font-medium text-danger">
                            {formatBRL(overdue.overdueExpenseCents)} em atraso
                          </span>
                        ) : overdue.overdueIncomeCents > 0 ? (
                          <span className="font-money text-xs font-medium text-positive">
                            +{formatBRL(overdue.overdueIncomeCents)} em atraso
                          </span>
                        ) : null}
                        {monthPendingDeltaCents !== 0 ? (
                          <span
                            className={cn(
                              'font-money text-xs font-medium',
                              monthPendingDeltaCents < 0 ? 'text-warning' : 'text-positive',
                            )}
                          >
                            {monthPendingDeltaCents < 0 ? '− ' : '+ '}
                            {formatBRL(Math.abs(monthPendingDeltaCents))} no mês
                          </span>
                        ) : null}
                      </div>
                    ) : (
                      <span
                        className={cn(
                          'font-money text-xs font-medium',
                          pendingDeltaCents < 0 ? 'text-warning' : 'text-positive',
                        )}
                      >
                        {pendingDeltaCents < 0 ? '− ' : '+ '}
                        {formatBRL(Math.abs(pendingDeltaCents))} pendentes
                      </span>
                    )}
                  </div>
                )
              ) : (
                <p className="truncate text-xs text-fg-muted">
                  Resultado previsto de {monthNameOnly}:{' '}
                  <strong
                    className={cn(
                      'font-money text-sm font-semibold',
                      projected.headlineCents >= 0 ? 'text-positive' : 'text-danger',
                    )}
                  >
                    {formatBRL(projected.headlineCents, { showSign: true })}
                  </strong>
                </p>
              )}
            </div>
          </Card>

          {/* 2. Resumo Entradas vs. Saídas */}
          <Card className="lg:col-span-5">
            <CardHeader>
              <CardTitle>Entradas vs. Saídas</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-3">
              <div className="grid grid-cols-2 gap-2">
                <div className="rounded-[10px] bg-positive-soft px-3 py-2">
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-positive">
                    <ArrowUpRight className="h-3 w-3" />
                    Entradas
                  </span>
                  <p className="font-money mt-0.5 text-sm font-semibold text-positive">
                    {formatBRL(totalIncomeCents)}
                  </p>
                </div>
                <div className="rounded-[10px] bg-danger-soft px-3 py-2">
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-danger">
                    <ArrowDownRight className="h-3 w-3" />
                    Saídas
                  </span>
                  <p className="font-money mt-0.5 text-sm font-semibold text-danger">
                    {formatBRL(totalExpenseCents)}
                  </p>
                </div>
              </div>

              <div
                aria-label="Proporção entre entradas e saídas"
                className="flex h-2.5 w-full overflow-hidden rounded-full border border-border bg-surface-subtle"
              >
                {incomeSharePercent > 0 ? (
                  <div
                    className="h-full bg-positive transition-[width] duration-200"
                    style={{ width: `${incomeSharePercent}%` }}
                  />
                ) : null}
                {expenseSharePercent > 0 ? (
                  <div
                    className="h-full bg-danger transition-[width] duration-200"
                    style={{ width: `${expenseSharePercent}%` }}
                  />
                ) : null}
              </div>

              <div className="flex items-center justify-between text-xs text-warning">
                <span>Pendente no mês</span>
                <span className="font-money font-semibold">
                  {formatBRL(summary.expensePendingCents)}
                </span>
              </div>
            </CardContent>
          </Card>

          {/* 3. Em atraso (meses anteriores) — somente no mês atual quando houver pendências */}
          {hasOverdueInCurrentMonth ? (
            <OverdueSection
              summary={overdue}
              initialLimit={4}
              className="lg:col-span-12"
            />
          ) : null}

          {/* 4. Próximas contas pendentes */}
          <Card className="flex flex-col lg:col-span-7">
            <CardHeader>
              <div>
                <CardTitle>Próximas pendentes</CardTitle>
                <CardDescription className="mt-0.5">
                  Dê baixa em 1 toque direto por aqui
                </CardDescription>
              </div>
              <Badge variant={upcomingPending.length > 0 ? 'warning' : 'positive'}>
                {upcomingPending.length}{' '}
                {upcomingPending.length === 1 ? 'pendente' : 'pendentes'}
              </Badge>
            </CardHeader>
            <CardContent className="flex flex-1 flex-col gap-3">
              {upcomingPending.length === 0 ? (
                <div className="flex flex-1 flex-col items-center justify-center rounded-[10px] border border-dashed border-border bg-surface-subtle/50 px-4 py-9 text-center">
                  <span
                    className={cn(
                      'inline-flex h-10 w-10 items-center justify-center rounded-[10px]',
                      hasAnyMonthEntries
                        ? 'bg-positive-soft text-positive'
                        : 'bg-warning-soft text-warning',
                    )}
                  >
                    {hasAnyMonthEntries ? (
                      <Check className="h-5 w-5" />
                    ) : (
                      <Clock className="h-5 w-5" />
                    )}
                  </span>
                  <p className="mt-3 text-sm font-medium text-fg">
                    {hasAnyMonthEntries
                      ? 'Tudo em dia neste mês'
                      : 'Nenhuma conta cadastrada neste mês'}
                  </p>
                  <p className="mt-1 max-w-sm text-xs leading-relaxed text-fg-muted">
                    {hasAnyMonthEntries
                      ? 'Não há lançamentos, faturas ou parcelas pendentes no período.'
                      : 'Comece registrando sua primeira entrada, saída ou compra no cartão.'}
                  </p>
                  {!hasAnyMonthEntries ? (
                    <Button
                      variant="lime"
                      size="sm"
                      className="mt-4"
                      onClick={() => openQuickAdd()}
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>Novo lançamento</span>
                    </Button>
                  ) : null}
                </div>
              ) : (
                <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-bg">
                  {upcomingPending.map((item) => {
                    const isCardBill = item.kind === 'card-bill';
                    const isLoan = item.kind === 'loan-installment';
                    const isIncome = item.direction === 'income';
                    const Icon = isCardBill
                      ? CreditCard
                      : isLoan && !item.icon
                        ? Landmark
                        : getCategoryIcon(item.icon);

                    return (
                      <li
                        key={item.id}
                        className="flex items-center justify-between gap-2 px-3 py-2.5 sm:px-3.5"
                      >
                        <div className="flex min-w-0 flex-1 items-center gap-2.5">
                          <span
                            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-surface text-fg-muted"
                            style={
                              isCardBill && item.accentColor
                                ? { backgroundColor: item.accentColor, color: '#FFFFFF' }
                                : item.accentColor
                                  ? { color: item.accentColor }
                                  : undefined
                            }
                          >
                            <Icon className="h-4 w-4" />
                          </span>
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium text-fg">{item.title}</p>
                            <p className="font-money truncate text-[11px] text-fg-muted">
                              {formatShortDate(item.sortDate)} · {item.subtitle}
                            </p>
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-2">
                          <span
                            className={cn(
                              'font-money text-xs font-semibold sm:text-sm',
                              isIncome ? 'text-positive' : 'text-danger',
                            )}
                          >
                            {formatBRL(isIncome ? item.amountCents : -item.amountCents, {
                              showSign: isIncome,
                            })}
                          </span>
                          <Button
                            variant="secondary"
                            size="sm"
                            disabled={isTogglingAny}
                            onClick={() => void handleSettlePending(item)}
                          >
                            {isIncome ? 'Receber' : 'Pagar'}
                          </Button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}

              <Link
                to="/extrato"
                className="mt-auto inline-flex items-center gap-1 self-start text-xs font-medium text-positive underline-offset-2 hover:underline"
              >
                <span>Ver extrato completo</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </CardContent>
          </Card>

          {/* 5. Gastos por categoria */}
          <Card className="flex flex-col lg:col-span-5">
            <CardHeader>
              <div>
                <CardTitle>Gastos por categoria</CardTitle>
                <CardDescription className="mt-0.5">
                  Inclui compras no cartão e exclui o pagamento consolidado da fatura
                </CardDescription>
              </div>
            </CardHeader>
            <CardContent className="flex flex-1 flex-col">
              {categoryBreakdown.length === 0 ? (
                <div className="flex flex-1 flex-col items-center justify-center rounded-[10px] border border-dashed border-border bg-surface-subtle/50 px-4 py-9 text-center">
                  <span className="inline-flex h-10 w-10 items-center justify-center rounded-[10px] bg-surface-subtle text-fg-muted">
                    <PieChart className="h-5 w-5" />
                  </span>
                  <p className="mt-3 text-sm font-medium text-fg">Sem gastos registrados</p>
                  <p className="mt-1 max-w-xs text-xs leading-relaxed text-fg-muted">
                    Assim que houver saídas, compras no cartão ou parcelas de financiamento neste
                    mês, a distribuição aparecerá aqui.
                  </p>
                </div>
              ) : (
                <ul className="flex flex-col gap-1.5">
                  {categoryBreakdown.map((cat) => {
                    const Icon = getCategoryIcon(cat.icon);
                    return (
                      <li key={cat.categoryId ?? 'uncategorized'}>
                        <button
                          type="button"
                          onClick={() =>
                            setSelectedCategory({
                              name: cat.name,
                              color: cat.color,
                              icon: cat.icon,
                              filterTarget: cat.filterTarget,
                            })
                          }
                          className="group -mx-2 flex w-[calc(100%+1rem)] cursor-pointer flex-col gap-1.5 rounded-xl px-2 py-2 text-left transition hover:bg-surface-subtle/70 active:bg-surface-subtle focus-visible:outline-2 focus-visible:outline-brand"
                        >
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="flex min-w-0 items-center gap-2 font-medium text-fg">
                              <span
                                className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-[8px] bg-surface-subtle"
                                style={{ color: cat.color }}
                              >
                                <Icon className="h-3.5 w-3.5" />
                              </span>
                              <span className="truncate">{cat.name}</span>
                            </span>
                            <span className="flex shrink-0 items-center gap-1 text-fg">
                              <span className="font-money">
                                <strong className="font-semibold">
                                  {formatBRL(cat.amountCents)}
                                </strong>
                                <span className="ml-1.5 text-[11px] text-fg-muted">
                                  {cat.percent}%
                                </span>
                              </span>
                              <ChevronRight className="h-3.5 w-3.5 text-fg-muted transition-transform group-hover:translate-x-0.5" />
                            </span>
                          </div>
                          <div className="h-2 w-full overflow-hidden rounded-full bg-surface-subtle">
                            <div
                              className="h-full rounded-full transition-[width] duration-200"
                              style={{
                                width: `${Math.max(cat.percent, cat.amountCents > 0 ? 2 : 0)}%`,
                                backgroundColor: cat.color,
                              }}
                            />
                          </div>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </CardContent>
          </Card>

          {/* 6. Mini-resumo Cartões & Financiamentos */}
          <Card className="lg:col-span-12">
            <CardHeader>
              <div>
                <CardTitle>Cartões &amp; Financiamentos</CardTitle>
                <CardDescription className="mt-0.5">
                  Resumo das faturas de {monthLabel.toLowerCase()} e contratos ativos
                </CardDescription>
              </div>
              <Link
                to="/cartoes"
                className="inline-flex shrink-0 items-center gap-1 rounded-[10px] border border-border bg-surface-subtle px-3 py-1.5 text-xs font-medium text-fg transition hover:brightness-97"
              >
                <span>Gerenciar</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </CardHeader>
            <CardContent className="grid grid-cols-1 gap-4 md:grid-cols-12">
              <div className="flex flex-col justify-between gap-2 rounded-2xl border border-border bg-bg p-4 md:col-span-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-fg-muted">
                    <CreditCard className="h-3.5 w-3.5" />
                    Faturas do mês
                  </span>
                  <Badge variant={openBillsCount > 0 ? 'warning' : 'positive'}>
                    {openBillsCount > 0
                      ? `${openBillsCount} ${openBillsCount === 1 ? 'aberta' : 'abertas'}`
                      : 'Em dia'}
                  </Badge>
                </div>
                <p className="font-money text-2xl font-semibold tracking-tight text-fg">
                  {formatBRL(totalBillsCents)}
                </p>
                <p className="text-[11px] text-fg-muted">
                  {(statement?.cardBills.length ?? 0) === 0
                    ? 'Nenhuma fatura lançada neste mês.'
                    : `${statement?.cardBills.length ?? 0} ${(statement?.cardBills.length ?? 0) === 1 ? 'cartão com fatura' : 'cartões com fatura'} no período.`}
                </p>
              </div>

              <div className="flex flex-col justify-center gap-3 md:col-span-8">
                {activeLoans.length === 0 ? (
                  <div className="flex h-full items-center justify-between gap-3 rounded-2xl border border-dashed border-border bg-surface-subtle/50 px-4 py-5">
                    <div className="flex items-center gap-3">
                      <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-surface-subtle text-fg-muted">
                        <Landmark className="h-4 w-4" />
                      </span>
                      <div>
                        <p className="text-sm font-medium text-fg">Nenhum financiamento ativo</p>
                        <p className="text-xs text-fg-muted">
                          Cadastre um contrato para acompanhar a barra de progresso e amortizações.
                        </p>
                      </div>
                    </div>
                  </div>
                ) : (
                  activeLoans.map((item) => (
                    <div
                      key={item.loan.id}
                      className="rounded-2xl border border-border bg-bg px-4 py-3"
                    >
                      <div className="mb-2 flex items-center justify-between gap-2 text-xs">
                        <span className="truncate font-semibold text-fg">{item.loan.name}</span>
                        <span className="font-money shrink-0 text-fg-muted">
                          {String(item.summary.totalSettledCount).padStart(2, '0')}/
                          {String(item.summary.totalInstallments).padStart(2, '0')} ·{' '}
                          <strong className="text-fg">
                            {formatBRL(item.loan.installment_amount_cents)}
                          </strong>
                        </span>
                      </div>
                      <SegmentedBar
                        total={item.summary.totalInstallments}
                        filled={item.summary.preexistingCount + item.summary.paidInAppCount}
                        amortized={item.summary.amortizedCount}
                        label={`Progresso de ${item.loan.name}`}
                      />
                    </div>
                  ))
                )}
              </div>
            </CardContent>
          </Card>
        </section>
      )}

      <CategoryDetailSheet
        category={selectedCategory}
        monthKey={monthKey}
        statement={statement}
        open={selectedCategory !== null}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) {
            setSelectedCategory(null);
          }
        }}
      />
    </div>
  );
}
