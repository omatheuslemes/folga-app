import { Archive, ArchiveRestore, Loader2, Pencil, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { EditLoanSheet } from '@/components/loans/EditLoanSheet';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/Dialog';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { SegmentedBar } from '@/components/ui/SegmentedBar';
import { useToast } from '@/components/ui/Toast';
import { useAnimatedDisclosureData } from '@/hooks/useAnimatedDisclosureData';
import {
  useArchiveLoan,
  useDeleteLoan,
  useToggleLoanInstallment,
  type LoanWithDetails,
} from '@/hooks/useFinanceData';
import { cn } from '@/lib/cn';
import { formatMonthLabel, formatShortDate, todayISODate } from '@/lib/dates';
import { formatBRL } from '@/lib/money';
import type { TableRow } from '@/types/database';

type InstallmentFilter = 'pending' | 'all';

export interface LoanDetailsDialogProps {
  item: LoanWithDetails | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function LoanDetailsDialog({ item, open, onOpenChange }: LoanDetailsDialogProps) {
  const { data: activeItem, isOpen, sessionKey } = useAnimatedDisclosureData(item, open);
  const [editOpen, setEditOpen] = useState(false);

  useEffect(() => {
    if (!isOpen) {
      setEditOpen(false);
    }
  }, [isOpen, activeItem?.loan.id]);

  return (
    <>
      <Dialog open={isOpen} onOpenChange={onOpenChange}>
        {activeItem ? (
          <LoanDetailsContent
            key={`${activeItem.loan.id}-${sessionKey}`}
            item={activeItem}
            onOpenChange={onOpenChange}
            onOpenEdit={() => setEditOpen(true)}
          />
        ) : null}
      </Dialog>

      <EditLoanSheet
        loan={activeItem?.loan ?? null}
        open={editOpen && isOpen}
        onOpenChange={setEditOpen}
      />
    </>
  );
}

interface LoanDetailsContentProps {
  item: LoanWithDetails;
  onOpenChange: (open: boolean) => void;
  onOpenEdit: () => void;
}

function LoanDetailsContent({ item, onOpenChange, onOpenEdit }: LoanDetailsContentProps) {
  const { showToast } = useToast();
  const toggleInst = useToggleLoanInstallment();
  const archiveLoan = useArchiveLoan();
  const deleteLoan = useDeleteLoan();

  const [filter, setFilter] = useState<InstallmentFilter>(() =>
    item.summary.pendingCount > 0 ? 'pending' : 'all',
  );
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const { loan, installments, extraPayments, summary } = item;
  const visibleInstallments =
    filter === 'pending'
      ? installments.filter((inst) => inst.status === 'pending')
      : installments;

  const isArchived = loan.status === 'archived';
  const isBusy = toggleInst.isPending || archiveLoan.isPending || deleteLoan.isPending;

  const handleToggle = async (inst: TableRow<'loan_installments'>) => {
    setError(null);
    const markPaid = inst.status !== 'paid';
    const counter = `${String(inst.installment_number).padStart(2, '0')}/${String(loan.total_installments).padStart(2, '0')}`;
    try {
      await toggleInst.mutateAsync({
        installmentId: inst.id,
        markPaid,
        paidOn: todayISODate(),
        paidAmountCents: markPaid ? inst.amount_cents : null,
      });
      showToast({
        title: markPaid ? 'Parcela paga' : 'Parcela reaberta',
        description: `${loan.name} · ${counter}`,
        variant: 'success',
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível atualizar a parcela.');
    }
  };

  const handleToggleArchive = async () => {
    setError(null);
    const nextStatus = isArchived
      ? summary.pendingCount > 0
        ? 'active'
        : 'settled'
      : 'archived';
    try {
      await archiveLoan.mutateAsync({
        loanId: loan.id,
        status: nextStatus,
      });
      showToast({
        title: isArchived ? 'Financiamento reativado' : 'Financiamento arquivado',
        description: loan.name,
        variant: 'info',
      });
      onOpenChange(false);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Não foi possível atualizar o status do contrato.',
      );
    }
  };

  const handleDelete = async () => {
    setError(null);
    try {
      await deleteLoan.mutateAsync(loan.id);
      showToast({
        title: 'Financiamento excluído',
        description: loan.name,
        variant: 'info',
      });
      onOpenChange(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível excluir o financiamento.');
    }
  };

  return (
    <DialogContent
        aria-describedby="loan-details-description"
        className="flex max-h-[90dvh] flex-col overflow-hidden overflow-x-hidden overscroll-none p-0 pt-3 pb-0 md:max-w-xl md:p-0 md:pb-0"
      >
        <div className="shrink-0 touch-none select-none px-5 pb-3 md:px-6 md:pt-5">
          <DialogHeader className="mb-1 pr-9">
            <div className="flex flex-wrap items-center gap-2">
              <DialogTitle className="truncate">{loan.name}</DialogTitle>
              <Badge
                variant={
                  isArchived ? 'neutral' : summary.pendingCount === 0 ? 'positive' : 'warning'
                }
              >
                {isArchived ? 'Arquivado' : summary.pendingCount === 0 ? 'Quitado' : 'Ativo'}
              </Badge>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={isBusy}
                onClick={onOpenEdit}
                className="h-7 gap-1 px-2 text-xs text-fg-muted hover:text-fg"
              >
                <Pencil className="h-3.5 w-3.5" />
                <span>Editar</span>
              </Button>
            </div>
            <DialogDescription id="loan-details-description" className="text-xs">
              Parcela atual <span className="font-money">{formatBRL(loan.installment_amount_cents)}</span>{' '}
              · Saldo restante estimado{' '}
              <span className="font-money">{formatBRL(summary.remainingBalanceEstimateCents)}</span>
            </DialogDescription>
          </DialogHeader>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden overscroll-y-contain touch-pan-y folga-sheet-scroll px-5 pb-4 md:px-6">
          <div className="flex min-w-0 max-w-full flex-col gap-4">
            {/* Progresso */}
            <div className="rounded-2xl border border-border bg-bg p-3.5">
              <div className="mb-2 flex items-center justify-between gap-2 text-xs">
                <span className="font-medium text-fg">Evolução do contrato</span>
                <span className="font-money font-semibold text-fg">
                  {summary.totalSettledCount}/{summary.totalInstallments} ({summary.progressPercent}%)
                </span>
              </div>
              <SegmentedBar
                total={summary.totalInstallments}
                filled={summary.preexistingCount + summary.paidInAppCount}
                amortized={summary.amortizedCount}
                label={`Progresso de ${loan.name}`}
              />
              <div className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-fg-muted">
                <span>
                  Anteriores ao app:{' '}
                  <strong className="font-money text-fg">{summary.preexistingCount}</strong>
                </span>
                <span>
                  Pagas no app:{' '}
                  <strong className="font-money text-fg">{summary.paidInAppCount}</strong>
                </span>
                <span>
                  Amortizadas:{' '}
                  <strong className="font-money text-fg">{summary.amortizedCount}</strong>
                </span>
                <span>
                  Pendentes:{' '}
                  <strong className="font-money text-fg">{summary.pendingCount}</strong>
                </span>
              </div>
            </div>

            {/* Filtro de parcelas */}
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-semibold text-fg">Parcelas</h3>
              <div className="inline-flex gap-1 rounded-[10px] border border-border bg-surface-subtle p-0.5">
                <button
                  type="button"
                  aria-pressed={filter === 'pending'}
                  onClick={() => setFilter('pending')}
                  className={cn(
                    'cursor-pointer rounded-[8px] px-2.5 py-1 text-[11px] font-medium transition',
                    filter === 'pending'
                      ? 'bg-surface text-fg'
                      : 'text-fg-muted hover:text-fg',
                  )}
                >
                  Pendentes ({summary.pendingCount})
                </button>
                <button
                  type="button"
                  aria-pressed={filter === 'all'}
                  onClick={() => setFilter('all')}
                  className={cn(
                    'cursor-pointer rounded-[8px] px-2.5 py-1 text-[11px] font-medium transition',
                    filter === 'all' ? 'bg-surface text-fg' : 'text-fg-muted hover:text-fg',
                  )}
                >
                  Todas ({installments.length})
                </button>
              </div>
            </div>

            {visibleInstallments.length === 0 ? (
              <p className="rounded-[10px] border border-dashed border-border bg-surface-subtle/50 px-3 py-6 text-center text-xs text-fg-muted">
                Nenhuma parcela pendente neste contrato.
              </p>
            ) : (
              <ul className="max-h-72 divide-y divide-border overflow-y-auto overflow-x-hidden overscroll-y-contain touch-pan-y folga-sheet-scroll rounded-2xl border border-border bg-surface">
                {visibleInstallments.map((inst) => {
                  const counter = `${String(inst.installment_number).padStart(2, '0')}/${String(loan.total_installments).padStart(2, '0')}`;
                  const canToggle = inst.origin === 'app' && inst.status !== 'amortized';
                  const isPaid = inst.status === 'paid';
                  const amountCents =
                    isPaid && inst.paid_amount_cents !== null
                      ? inst.paid_amount_cents
                      : inst.amount_cents;

                  return (
                    <li
                      key={inst.id}
                      className="flex items-center justify-between gap-2 px-3.5 py-2.5"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-money text-xs font-semibold text-fg">
                            {counter}
                          </span>
                          <span className="text-xs text-fg-muted">
                            {formatMonthLabel(inst.due_month, 'short')}
                          </span>
                          {inst.origin === 'preexisting' ? (
                            <Badge variant="neutral">Anterior ao app</Badge>
                          ) : inst.status === 'amortized' ? (
                            <Badge variant="lime">Amortizada</Badge>
                          ) : isPaid ? (
                            <Badge variant="positive">Paga</Badge>
                          ) : (
                            <Badge variant="warning">Pendente</Badge>
                          )}
                        </div>
                        {isPaid && inst.paid_on ? (
                          <p className="font-money mt-0.5 text-[11px] text-fg-muted">
                            Paga em {formatShortDate(inst.paid_on)}
                          </p>
                        ) : null}
                      </div>

                      <div className="flex shrink-0 items-center gap-2">
                        <span className="font-money text-xs font-semibold text-fg sm:text-sm">
                          {formatBRL(amountCents)}
                        </span>
                        {canToggle ? (
                          <Button
                            variant={isPaid ? 'secondary' : 'primary'}
                            size="sm"
                            disabled={isBusy}
                            onClick={() => void handleToggle(inst)}
                          >
                            {isPaid ? 'Reabrir' : 'Pagar'}
                          </Button>
                        ) : null}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}

            {/* Histórico de amortizações */}
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold text-fg">Histórico de amortizações</h3>
                <span className="font-money text-[11px] text-fg-muted">
                  Total extra: {formatBRL(summary.totalAmortizedExtraCents)}
                </span>
              </div>

              {extraPayments.length === 0 ? (
                <p className="rounded-[10px] border border-dashed border-border bg-surface-subtle/50 px-3 py-4 text-center text-xs text-fg-muted">
                  Nenhuma amortização extra registrada ainda.
                </p>
              ) : (
                <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-surface">
                  {extraPayments.map((ep) => (
                    <li
                      key={ep.id}
                      className="flex items-center justify-between gap-3 px-3.5 py-2.5"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-medium text-fg">
                          {ep.strategy === 'reduce_term'
                            ? `Reduzir prazo (${ep.installments_reduced} ${ep.installments_reduced === 1 ? 'parcela' : 'parcelas'})`
                            : 'Reduzir valor da parcela'}
                        </p>
                        <p className="font-money mt-0.5 text-[11px] text-fg-muted">
                          {formatShortDate(ep.payment_date)}
                          {ep.notes ? ` · ${ep.notes}` : ''}
                        </p>
                      </div>
                      <span className="font-money shrink-0 text-xs font-semibold text-positive sm:text-sm">
                        {formatBRL(ep.amount_cents)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {loan.notes ? (
              <div className="rounded-[10px] border border-border bg-surface-subtle/50 px-3 py-2 text-xs text-fg-muted">
                <strong className="text-fg">Observações:</strong> {loan.notes}
              </div>
            ) : null}

            {error ? (
              <p role="alert" className="rounded-[10px] bg-danger-soft px-3 py-2 text-xs text-danger">
                {error}
              </p>
            ) : null}

            {/* Ações de ciclo de vida */}
            <div className="flex flex-col gap-2 border-t border-border pt-3">
              {confirmingDelete ? (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] bg-danger-soft px-3 py-2.5">
                  <span className="text-xs font-medium text-danger">
                    Excluir contrato e todo histórico?
                  </span>
                  <div className="flex items-center gap-2">
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={isBusy}
                      onClick={() => setConfirmingDelete(false)}
                    >
                      Cancelar
                    </Button>
                    <Button
                      variant="danger"
                      size="sm"
                      disabled={isBusy}
                      onClick={() => void handleDelete()}
                      className="border border-danger/30"
                    >
                      {deleteLoan.isPending ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <span>Confirmar exclusão</span>
                      )}
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={isBusy}
                    onClick={() => void handleToggleArchive()}
                    className="px-2 text-fg-muted hover:text-fg"
                  >
                    {isArchived ? (
                      <>
                        <ArchiveRestore className="h-3.5 w-3.5" />
                        <span>Reativar</span>
                      </>
                    ) : (
                      <>
                        <Archive className="h-3.5 w-3.5" />
                        <span>Arquivar</span>
                      </>
                    )}
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={isBusy}
                    onClick={() => setConfirmingDelete(true)}
                    className="px-2 text-danger hover:bg-danger-soft hover:text-danger"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Excluir financiamento</span>
                  </Button>
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="shrink-0 touch-none select-none flex justify-end border-t border-border bg-surface px-5 pt-3 pb-[calc(0.875rem+env(safe-area-inset-bottom,0px))] md:px-6 md:pb-4">
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            Fechar
          </Button>
        </div>
      </DialogContent>
  );
}
