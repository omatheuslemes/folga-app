import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  Check,
  ChevronDown,
  ChevronUp,
  CreditCard,
  Landmark,
} from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { useToast } from '@/components/ui/Toast';
import {
  useToggleCardBillPaid,
  useToggleLoanInstallment,
  useToggleTransactionPaid,
  type StatementTransaction,
} from '@/hooks/useFinanceData';
import { cn } from '@/lib/cn';
import { formatMonthLabel, formatShortDate, todayISODate } from '@/lib/dates';
import { getCategoryIcon } from '@/lib/icons';
import { formatBRL } from '@/lib/money';
import type { OverdueItem, OverdueSummary } from '@/lib/overdue';

export interface OverdueSectionProps {
  summary: OverdueSummary;
  /** Quando definido, exibe inicialmente apenas os N itens mais antigos com expansor. */
  initialLimit?: number;
  /** Quando informado, tocar em uma transação atrasada abre a edição diretamente. */
  onEditTransaction?: (tx: StatementTransaction) => void;
  className?: string;
}

export function OverdueSection({
  summary,
  initialLimit,
  onEditTransaction,
  className,
}: OverdueSectionProps) {
  const { showToast } = useToast();
  const [expanded, setExpanded] = useState(false);

  const toggleTxPaid = useToggleTransactionPaid();
  const toggleBillPaid = useToggleCardBillPaid();
  const toggleLoanInst = useToggleLoanInstallment();

  if (summary.items.length === 0) {
    return null;
  }

  const isTogglingAny =
    toggleTxPaid.isPending || toggleBillPaid.isPending || toggleLoanInst.isPending;

  const hasOverflow =
    initialLimit !== undefined && summary.items.length > initialLimit;
  const visibleItems =
    hasOverflow && !expanded ? summary.items.slice(0, initialLimit) : summary.items;

  const handleSettle = async (item: OverdueItem) => {
    try {
      if (item.kind === 'transaction') {
        await toggleTxPaid.mutateAsync({
          id: item.id,
          currentStatus: 'pending',
        });
        showToast({
          title:
            item.transactionKind === 'income'
              ? 'Entrada atrasada recebida'
              : 'Conta atrasada paga',
          description: item.title,
          variant: 'success',
        });
        return;
      }

      if (item.kind === 'card_bill') {
        await toggleBillPaid.mutateAsync({
          cardId: item.cardId,
          billingMonth: item.billingMonth,
          currentStatus: 'open',
          totalCents: item.amountCents,
        });
        showToast({
          title: `Fatura ${item.cardName} paga`,
          description: `${formatMonthLabel(item.billingMonth, 'short')} · ${formatBRL(item.amountCents)}`,
          variant: 'success',
        });
        return;
      }

      const counter = `${String(item.installmentNumber).padStart(2, '0')}/${String(item.totalInstallments).padStart(2, '0')}`;
      await toggleLoanInst.mutateAsync({
        installmentId: item.id,
        markPaid: true,
        paidOn: todayISODate(),
        paidAmountCents: item.amountCents,
      });
      showToast({
        title: 'Parcela atrasada paga',
        description: `${item.loanName} · ${counter}`,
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

  const countLabel =
    summary.count === 1 ? '1 conta' : `${summary.count} contas`;

  return (
    <Card
      aria-label="Contas em atraso de meses anteriores"
      className={cn(
        'relative overflow-hidden border-danger/25 bg-surface',
        className,
      )}
    >
      <span
        aria-hidden="true"
        className="absolute inset-y-0 left-0 w-1 bg-danger"
      />

      <div className="flex flex-wrap items-center justify-between gap-2 px-4 pt-4 pb-3 pl-5 sm:px-5 sm:pl-6">
        <div className="flex min-w-0 items-center gap-2">
          <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-[8px] bg-danger-soft text-danger">
            <AlertCircle className="h-4 w-4" />
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-sm font-semibold tracking-tight text-fg">
              Em atraso
            </h2>
            <Badge variant="danger">{countLabel}</Badge>
          </div>
        </div>

        <div className="flex flex-col items-end">
          {summary.overdueExpenseCents > 0 ? (
            <span className="font-money text-sm font-semibold text-danger sm:text-base">
              {formatBRL(-summary.overdueExpenseCents)}
            </span>
          ) : (
            <span className="font-money text-sm font-semibold text-positive sm:text-base">
              {formatBRL(summary.overdueIncomeCents, { showSign: true })}
            </span>
          )}
          {summary.overdueExpenseCents > 0 && summary.overdueIncomeCents > 0 ? (
            <span className="font-money text-[11px] text-positive">
              +{formatBRL(summary.overdueIncomeCents)} a receber
            </span>
          ) : null}
        </div>
      </div>

      <div className="px-4 pb-4 pl-5 sm:px-5 sm:pl-6">
        <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-bg">
          {visibleItems.map((item) => {
            if (item.kind === 'card_bill') {
              const purchasesLabel =
                item.purchasesCount === 1
                  ? 'Fatura · 1 compra'
                  : `Fatura · ${item.purchasesCount} compras`;

              return (
                <li
                  key={`card_bill:${item.id}`}
                  className="flex items-center justify-between gap-2 px-3 py-2 sm:px-3.5"
                >
                  <Link
                    to="/cartoes"
                    className="flex min-w-0 flex-1 items-center gap-2.5 py-1 text-left focus-visible:outline-2 focus-visible:outline-brand"
                  >
                    <span
                      className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] text-white"
                      style={{ backgroundColor: item.cardColor }}
                    >
                      <CreditCard className="h-4 w-4" />
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="truncate text-sm font-medium text-fg">
                          Fatura {item.cardName}
                        </p>
                        <Badge variant="danger">
                          {formatMonthLabel(item.billingMonth, 'short')}
                        </Badge>
                      </div>
                      <p className="font-money mt-0.5 truncate text-xs text-fg-muted">
                        {purchasesLabel}
                      </p>
                    </div>
                  </Link>

                  <div className="flex shrink-0 items-center gap-2">
                    <span className="font-money text-xs font-semibold text-danger sm:text-sm">
                      {formatBRL(-item.amountCents)}
                    </span>
                    <Button
                      variant="secondary"
                      size="sm"
                      className="min-h-11 px-3"
                      disabled={isTogglingAny}
                      aria-label={`Pagar fatura ${item.cardName} de ${formatMonthLabel(item.billingMonth, 'short')}`}
                      onClick={() => void handleSettle(item)}
                    >
                      Pagar
                    </Button>
                  </div>
                </li>
              );
            }

            if (item.kind === 'loan_installment') {
              const counter = `${String(item.installmentNumber).padStart(2, '0')}/${String(item.totalInstallments).padStart(2, '0')}`;
              const Icon = item.category ? getCategoryIcon(item.category.icon) : Landmark;

              return (
                <li
                  key={`loan_installment:${item.id}`}
                  className="flex items-center justify-between gap-2 px-2 py-1.5 sm:px-3"
                >
                  <button
                    type="button"
                    aria-label={`Marcar parcela ${counter} de ${item.loanName} como paga`}
                    disabled={isTogglingAny}
                    onClick={() => void handleSettle(item)}
                    className="inline-flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-[12px] transition focus-visible:outline-2 focus-visible:outline-brand disabled:opacity-50"
                  >
                    <span className="inline-flex h-6 w-6 items-center justify-center rounded-full border-2 border-danger/60 bg-transparent text-transparent transition hover:border-positive hover:bg-positive-soft hover:text-positive">
                      <Check className="h-3.5 w-3.5 stroke-[3]" />
                    </span>
                  </button>

                  <Link
                    to="/cartoes?tab=financiamentos"
                    className="flex min-w-0 flex-1 items-center justify-between gap-3 py-1 pr-1 text-left focus-visible:outline-2 focus-visible:outline-brand"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span
                        className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-surface text-fg-muted"
                        style={
                          item.category?.color
                            ? { color: item.category.color }
                            : undefined
                        }
                      >
                        <Icon className="h-4 w-4" />
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className="truncate text-sm font-medium text-fg">
                            {item.loanName}
                          </p>
                          <Badge variant="danger">
                            {formatMonthLabel(item.dueMonth, 'short')}
                          </Badge>
                        </div>
                        <p className="font-money mt-0.5 truncate text-xs text-fg-muted">
                          {formatShortDate(item.dueDate)} · Financ. {counter}
                        </p>
                      </div>
                    </div>

                    <span className="font-money shrink-0 text-xs font-semibold text-danger sm:text-sm">
                      {formatBRL(-item.amountCents)}
                    </span>
                  </Link>
                </li>
              );
            }

            const isIncome = item.transactionKind === 'income';
            const Icon = getCategoryIcon(item.category?.icon);
            const rowContent = (
              <>
                <div className="flex min-w-0 items-center gap-2.5">
                  <span
                    className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-surface text-fg-muted"
                    style={
                      item.category?.color
                        ? { color: item.category.color }
                        : undefined
                    }
                  >
                    <Icon className="h-4 w-4" />
                  </span>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="truncate text-sm font-medium text-fg">
                        {item.title}
                      </p>
                      <Badge variant="danger">
                        {formatMonthLabel(item.competenceMonth, 'short')}
                      </Badge>
                      {item.isRecurring ? <Badge variant="neutral">Fixa</Badge> : null}
                    </div>
                    <p className="font-money mt-0.5 truncate text-xs text-fg-muted">
                      {formatShortDate(item.occurredOn)}
                      {item.category?.name ? ` · ${item.category.name}` : ''}
                    </p>
                  </div>
                </div>

                <span
                  className={cn(
                    'font-money shrink-0 text-xs font-semibold sm:text-sm',
                    isIncome ? 'text-positive' : 'text-danger',
                  )}
                >
                  {formatBRL(isIncome ? item.amountCents : -item.amountCents, {
                    showSign: isIncome,
                  })}
                </span>
              </>
            );

            return (
              <li
                key={`transaction:${item.id}`}
                className="flex items-center justify-between gap-2 px-2 py-1.5 sm:px-3"
              >
                <button
                  type="button"
                  aria-label={
                    isIncome
                      ? `Marcar ${item.title} como recebida`
                      : `Marcar ${item.title} como paga`
                  }
                  disabled={isTogglingAny}
                  onClick={() => void handleSettle(item)}
                  className="inline-flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-[12px] transition focus-visible:outline-2 focus-visible:outline-brand disabled:opacity-50"
                >
                  <span className="inline-flex h-6 w-6 items-center justify-center rounded-full border-2 border-danger/60 bg-transparent text-transparent transition hover:border-positive hover:bg-positive-soft hover:text-positive">
                    <Check className="h-3.5 w-3.5 stroke-[3]" />
                  </span>
                </button>

                {onEditTransaction ? (
                  <button
                    type="button"
                    onClick={() =>
                      onEditTransaction({
                        ...item.raw,
                        category: item.category,
                      })
                    }
                    className="flex min-w-0 flex-1 cursor-pointer items-center justify-between gap-3 py-1 pr-1 text-left focus-visible:outline-2 focus-visible:outline-brand"
                  >
                    {rowContent}
                  </button>
                ) : (
                  <div className="flex min-w-0 flex-1 items-center justify-between gap-3 py-1 pr-1">
                    {rowContent}
                  </div>
                )}
              </li>
            );
          })}
        </ul>

        {hasOverflow ? (
          <div className="mt-2.5 flex justify-start">
            <Button
              variant="ghost"
              size="sm"
              className="text-danger hover:bg-danger-soft hover:text-danger"
              onClick={() => setExpanded((prev) => !prev)}
            >
              {expanded ? (
                <>
                  <ChevronUp className="h-3.5 w-3.5" />
                  <span>Mostrar menos</span>
                </>
              ) : (
                <>
                  <ChevronDown className="h-3.5 w-3.5" />
                  <span>Ver todas as {summary.count} atrasadas</span>
                </>
              )}
            </Button>
          </div>
        ) : null}
      </div>
    </Card>
  );
}
