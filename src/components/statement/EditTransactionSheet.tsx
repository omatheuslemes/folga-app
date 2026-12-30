import { ChevronLeft, ChevronRight, Loader2, Repeat2, Trash2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/Dialog';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { useToast } from '@/components/ui/Toast';
import {
  useCategories,
  useDeleteTransaction,
  useToggleTransactionPaid,
  useUpdateRecurringRuleScope,
  useUpdateTransaction,
  type StatementTransaction,
} from '@/hooks/useFinanceData';
import { cn } from '@/lib/cn';
import {
  currentMonthKey,
  formatLongMonthLabel,
  formatMonthLabel,
  monthKeyFromDate,
  shiftMonth,
  todayISODate,
} from '@/lib/dates';
import { getCategoryIcon } from '@/lib/icons';
import { formatBRL, formatCentsForInput, parseBRLToCents } from '@/lib/money';
import type { RecurringEditScope, TransactionStatus } from '@/types/database';

export interface EditTransactionSheetProps {
  transaction: StatementTransaction | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export interface EditTransactionInitialState {
  title: string;
  amountText: string;
  categoryId: string | null;
  occurredOn: string;
  competenceMonth: string;
  status: TransactionStatus;
  notes: string;
  editScope: RecurringEditScope;
}

function resolveSafeCompetenceMonth(
  competenceMonth: string | null | undefined,
  occurredOn: string | null | undefined,
): string {
  const candidates = [competenceMonth, occurredOn];
  for (const candidate of candidates) {
    if (!candidate) continue;
    try {
      return monthKeyFromDate(candidate);
    } catch {
      // Tenta o próximo fallback
    }
  }
  return currentMonthKey();
}

export function buildEditTransactionInitialState(
  transaction: StatementTransaction,
): EditTransactionInitialState {
  const occurredOn =
    typeof transaction.occurred_on === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(transaction.occurred_on)
      ? transaction.occurred_on
      : todayISODate();

  return {
    title: transaction.title ?? '',
    amountText: formatCentsForInput(transaction.amount_cents),
    categoryId: transaction.category_id ?? null,
    occurredOn,
    competenceMonth: resolveSafeCompetenceMonth(transaction.competence_month, occurredOn),
    status: transaction.status === 'pending' ? 'pending' : 'paid',
    notes: transaction.notes ?? '',
    editScope: 'this_month',
  };
}

export function EditTransactionSheet({
  transaction,
  open,
  onOpenChange,
}: EditTransactionSheetProps) {
  if (!transaction) {
    return null;
  }

  return (
    <EditTransactionForm
      key={transaction.id}
      transaction={transaction}
      open={open}
      onOpenChange={onOpenChange}
    />
  );
}

interface EditTransactionFormProps {
  transaction: StatementTransaction;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

function EditTransactionForm({
  transaction,
  open,
  onOpenChange,
}: EditTransactionFormProps) {
  const { showToast } = useToast();
  const { data: categories = [] } = useCategories(transaction.kind);

  const updateTransaction = useUpdateTransaction();
  const updateRecurringScope = useUpdateRecurringRuleScope();
  const toggleTransactionPaid = useToggleTransactionPaid();
  const deleteTransaction = useDeleteTransaction();

  const [initialState] = useState<EditTransactionInitialState>(() =>
    buildEditTransactionInitialState(transaction),
  );

  const [title, setTitle] = useState(initialState.title);
  const [amountText, setAmountText] = useState(initialState.amountText);
  const [categoryId, setCategoryId] = useState<string | null>(initialState.categoryId);
  const [occurredOn, setOccurredOn] = useState(initialState.occurredOn);
  const [competenceMonth, setCompetenceMonth] = useState(initialState.competenceMonth);
  const [status, setStatus] = useState<TransactionStatus>(initialState.status);
  const [notes, setNotes] = useState(initialState.notes);
  const [editScope, setEditScope] = useState<RecurringEditScope>(initialState.editScope);
  const [error, setError] = useState<string | null>(null);
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  const baseCompetenceMonth = initialState.competenceMonth;
  const isRecurring = Boolean(transaction.recurring_rule_id);
  const parsedCents = parseBRLToCents(amountText);
  const isSaving =
    updateTransaction.isPending ||
    updateRecurringScope.isPending ||
    toggleTransactionPaid.isPending;
  const isBusy = isSaving || deleteTransaction.isPending;
  const positiveLabel = transaction.kind === 'income' ? 'Recebido' : 'Pago';

  const extractDayFromISODate = (isoDate: string): number | null => {
    const match = /^\d{4}-\d{2}-(\d{2})$/.exec(isoDate);
    if (!match || !match[1]) return null;
    const day = Number(match[1]);
    return Number.isInteger(day) && day >= 1 && day <= 31 ? day : null;
  };

  const handleSave = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);

    const trimmedTitle = title.trim();
    if (trimmedTitle.length === 0) {
      setError('Informe uma descrição curta.');
      return;
    }

    if (parsedCents === null || parsedCents <= 0) {
      setError('Informe um valor maior que R$ 0,00.');
      return;
    }

    if (!/^\d{4}-\d{2}-\d{2}$/.test(occurredOn)) {
      setError('Informe uma data válida.');
      return;
    }

    const trimmedNotes = notes.trim() ? notes.trim() : null;

    try {
      if (isRecurring && editScope === 'this_and_future' && transaction.recurring_rule_id) {
        await updateRecurringScope.mutateAsync({
          ruleId: transaction.recurring_rule_id,
          effectiveMonth: baseCompetenceMonth,
          scope: 'this_and_future',
          title: trimmedTitle,
          categoryId,
          amountCents: parsedCents,
          dueDay: extractDayFromISODate(occurredOn),
          notes: trimmedNotes,
        });

        if (status !== transaction.status) {
          await toggleTransactionPaid.mutateAsync({
            id: transaction.id,
            currentStatus: transaction.status,
          });
        }

        showToast({
          title: 'Conta fixa atualizada',
          description: `${trimmedTitle} · A partir de ${formatMonthLabel(baseCompetenceMonth, 'short')}`,
          variant: 'success',
        });
      } else {
        await updateTransaction.mutateAsync({
          id: transaction.id,
          title: trimmedTitle,
          amountCents: parsedCents,
          categoryId,
          occurredOn,
          competenceMonth,
          status,
          paidOn: status === 'paid' ? (transaction.paid_on ?? occurredOn) : null,
          notes: trimmedNotes,
          isOverride: isRecurring ? true : undefined,
        });

        showToast({
          title: isRecurring ? 'Ajustado só neste mês' : 'Lançamento atualizado',
          description: `${trimmedTitle} · ${formatBRL(parsedCents)}`,
          variant: 'success',
        });
      }
      onOpenChange(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível salvar as alterações.');
    }
  };

  const handleDelete = async () => {
    setError(null);
    try {
      await deleteTransaction.mutateAsync(transaction.id);
      showToast({
        title: 'Lançamento excluído',
        description: transaction.title,
        variant: 'info',
      });
      onOpenChange(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível excluir o lançamento.');
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        aria-describedby="edit-tx-description"
        className="flex max-h-[90dvh] flex-col overflow-hidden overflow-x-hidden overscroll-none p-0 pt-3 pb-0 md:max-w-lg md:p-0 md:pb-0"
      >
        <form
          onSubmit={(e) => void handleSave(e)}
          noValidate
          className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden"
        >
          <div className="shrink-0 touch-none select-none px-5 pb-3 md:px-6 md:pt-5">
            <DialogHeader className="mb-1 pr-9">
              <DialogTitle>
                Editar {transaction.kind === 'income' ? 'entrada' : 'saída'}
              </DialogTitle>
              <DialogDescription id="edit-tx-description" className="text-xs">
                Atualize os dados do lançamento ou remova do extrato.
              </DialogDescription>
            </DialogHeader>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden overscroll-y-contain touch-pan-y folga-sheet-scroll px-5 pb-4 md:px-6">
            <div className="flex min-w-0 max-w-full flex-col gap-4">
              {isRecurring ? (
                <div className="flex flex-col gap-2 rounded-2xl border border-border bg-surface-subtle/60 p-3">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-fg">
                    <Repeat2 className="h-3.5 w-3.5 text-positive" />
                    <span>Escopo da alteração (conta fixa)</span>
                  </div>
                  <div className="grid grid-cols-2 gap-1 rounded-[10px] border border-border bg-bg p-1">
                    <button
                      type="button"
                      aria-pressed={editScope === 'this_month'}
                      onClick={() => setEditScope('this_month')}
                      className={cn(
                        'cursor-pointer rounded-[8px] border py-1.5 text-xs font-medium transition focus-visible:outline-2 focus-visible:outline-brand',
                        editScope === 'this_month'
                          ? 'border-border bg-surface text-fg'
                          : 'border-transparent text-fg-muted hover:text-fg',
                      )}
                    >
                      Só este mês
                    </button>
                    <button
                      type="button"
                      aria-pressed={editScope === 'this_and_future'}
                      onClick={() => {
                        setEditScope('this_and_future');
                        setCompetenceMonth(baseCompetenceMonth);
                      }}
                      className={cn(
                        'cursor-pointer rounded-[8px] border py-1.5 text-xs font-medium transition focus-visible:outline-2 focus-visible:outline-brand',
                        editScope === 'this_and_future'
                          ? 'border-border bg-surface text-fg'
                          : 'border-transparent text-fg-muted hover:text-fg',
                      )}
                    >
                      Este e os próximos
                    </button>
                  </div>
                  <p className="text-[11px] leading-relaxed text-fg-muted">
                    {editScope === 'this_month'
                      ? `Altera apenas ${formatLongMonthLabel(baseCompetenceMonth)} e marca o item como Ajustada.`
                      : `Aplica em ${formatLongMonthLabel(baseCompetenceMonth)} e nos próximos meses ainda pendentes; lançamentos já pagos não são alterados.`}
                  </p>
                </div>
              ) : null}

              <Input
                label="Descrição"
                maxLength={80}
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value);
                  if (error) setError(null);
                }}
              />

              <div className="grid min-w-0 max-w-full grid-cols-1 gap-3 sm:grid-cols-2">
                <Input
                  label="Valor (R$)"
                  inputMode="decimal"
                  className="font-money"
                  placeholder="0,00"
                  value={amountText}
                  onChange={(e) => {
                    setAmountText(e.target.value);
                    if (error) setError(null);
                  }}
                />
                <Input
                  label="Data"
                  type="date"
                  className="font-money"
                  value={occurredOn}
                  onChange={(e) => setOccurredOn(e.target.value)}
                />
              </div>

              {/* Competência */}
              <div className="flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2 rounded-[10px] border border-border bg-bg px-3 py-2">
                <div>
                  <p className="text-xs font-medium text-fg">Mês de competência</p>
                  <p className="text-[11px] text-fg-muted">
                    {isRecurring && editScope === 'this_and_future'
                      ? 'Fixado no mês inicial da alteração recorrente'
                      : 'Onde este lançamento entra no extrato'}
                  </p>
                </div>
                <div className="inline-flex items-center gap-0.5 rounded-[8px] border border-border bg-surface p-0.5">
                  <button
                    type="button"
                    disabled={isRecurring && editScope === 'this_and_future'}
                    aria-label="Mês anterior de competência"
                    onClick={() => setCompetenceMonth((current) => shiftMonth(current, -1))}
                    className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-[6px] text-fg-muted hover:bg-surface-subtle hover:text-fg disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                  </button>
                  <span className="min-w-20 px-1 text-center text-xs font-medium text-fg">
                    {formatMonthLabel(competenceMonth, 'short')}
                  </span>
                  <button
                    type="button"
                    disabled={isRecurring && editScope === 'this_and_future'}
                    aria-label="Próximo mês de competência"
                    onClick={() => setCompetenceMonth((current) => shiftMonth(current, 1))}
                    className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-[6px] text-fg-muted hover:bg-surface-subtle hover:text-fg disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {/* Status */}
              <div className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-fg">Status</span>
                <div className="grid grid-cols-2 gap-1 rounded-[10px] border border-border bg-surface-subtle p-1">
                  <button
                    type="button"
                    aria-pressed={status === 'paid'}
                    onClick={() => setStatus('paid')}
                    className={cn(
                      'cursor-pointer rounded-[8px] border py-2 text-xs font-medium transition focus-visible:outline-2 focus-visible:outline-brand',
                      status === 'paid'
                        ? 'border-border bg-surface text-positive'
                        : 'border-transparent text-fg-muted hover:text-fg',
                    )}
                  >
                    {positiveLabel}
                  </button>
                  <button
                    type="button"
                    aria-pressed={status === 'pending'}
                    onClick={() => setStatus('pending')}
                    className={cn(
                      'cursor-pointer rounded-[8px] border py-2 text-xs font-medium transition focus-visible:outline-2 focus-visible:outline-brand',
                      status === 'pending'
                        ? 'border-border bg-surface text-warning'
                        : 'border-transparent text-fg-muted hover:text-fg',
                    )}
                  >
                    Pendente
                  </button>
                </div>
                {isRecurring && editScope === 'this_and_future' ? (
                  <p className="text-[11px] text-fg-muted">
                    A alteração de status vale apenas para este mês.
                  </p>
                ) : null}
              </div>

              {/* Categoria */}
              <div className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-fg">Categoria</span>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    aria-pressed={categoryId === null}
                    onClick={() => setCategoryId(null)}
                    className={cn(
                      'cursor-pointer rounded-[10px] border px-2.5 py-1.5 text-xs font-medium transition',
                      categoryId === null
                        ? 'border-brand bg-surface-subtle text-fg'
                        : 'border-border bg-bg text-fg-muted hover:text-fg',
                    )}
                  >
                    Sem categoria
                  </button>
                  {categories.map((cat) => {
                    const active = categoryId === cat.id;
                    const Icon = getCategoryIcon(cat.icon);
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setCategoryId(cat.id)}
                        className={cn(
                          'inline-flex cursor-pointer items-center gap-1.5 rounded-[10px] border px-2.5 py-1.5 text-xs font-medium transition',
                          active
                            ? 'border-brand bg-surface-subtle text-fg'
                            : 'border-border bg-bg text-fg-muted hover:text-fg',
                        )}
                      >
                        <span
                          aria-hidden="true"
                          className="h-2 w-2 shrink-0 rounded-full"
                          style={{ backgroundColor: cat.color }}
                        />
                        <Icon className="h-3.5 w-3.5 shrink-0" />
                        <span className="max-w-28 truncate">{cat.name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Observação */}
              <div className="flex flex-col gap-1.5">
                <label htmlFor="edit-tx-notes" className="text-xs font-medium text-fg">
                  Observação
                </label>
                <textarea
                  id="edit-tx-notes"
                  rows={2}
                  maxLength={240}
                  placeholder="Detalhes opcionais..."
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full min-w-0 max-w-full resize-none rounded-[10px] border border-border bg-bg px-3 py-2 text-base text-fg placeholder:text-fg-muted/70 focus:border-brand focus:outline-none md:text-sm"
                />
              </div>

              {error ? (
                <p
                  role="alert"
                  className="rounded-[10px] bg-danger-soft px-3 py-2 text-xs text-danger"
                >
                  {error}
                </p>
              ) : null}

              {/* Exclusão em 2 passos inline (oculta para contas fixas para evitar recriação por ensure_month_entries) */}
              <div className="flex flex-col gap-2 border-t border-border pt-3">
                {isRecurring ? (
                  <p className="px-1 text-[11px] text-fg-muted">
                    Para parar esta conta fixa, use Encerrar em Fixas &amp; Categorias.
                  </p>
                ) : confirmingDelete ? (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] bg-danger-soft px-3 py-2.5">
                    <span className="text-xs font-medium text-danger">
                      Confirmar exclusão definitiva?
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
                        {deleteTransaction.isPending ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <span>Confirmar exclusão</span>
                        )}
                      </Button>
                    </div>
                  </div>
                ) : (
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={isBusy}
                    onClick={() => setConfirmingDelete(true)}
                    className="self-start px-2 text-danger hover:bg-danger-soft hover:text-danger"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Excluir</span>
                  </Button>
                )}
              </div>
            </div>
          </div>

          <div className="shrink-0 touch-none select-none flex items-center justify-end gap-2 border-t border-border bg-surface px-5 pt-3 pb-[calc(0.875rem+env(safe-area-inset-bottom,0px))] md:px-6 md:pb-4">
            <Button
              variant="secondary"
              disabled={isBusy}
              onClick={() => onOpenChange(false)}
            >
              Cancelar
            </Button>
            <Button type="submit" variant="lime" disabled={isBusy}>
              {isSaving ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Salvando...</span>
                </>
              ) : (
                <span>Salvar alterações</span>
              )}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
