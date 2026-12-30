import {
  AlertCircle,
  ArrowDownRight,
  ArrowUpRight,
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  Repeat2,
  RotateCcw,
  StopCircle,
} from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent } from '@/components/ui/Card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/Dialog';
import { Input } from '@/components/ui/Input';
import { useToast } from '@/components/ui/Toast';
import {
  useCategories,
  useCreateRecurringRule,
  useReactivateRecurringRule,
  useRecurringRules,
  useStopRecurringRule,
  useUpdateRecurringRuleScope,
  type RecurringRuleWithCategory,
} from '@/hooks/useFinanceData';
import { cn } from '@/lib/cn';
import {
  currentMonthKey,
  formatLongMonthLabel,
  formatMonthLabel,
  formatMonthShortCode,
  shiftMonth,
} from '@/lib/dates';
import { getCategoryIcon } from '@/lib/icons';
import { formatBRL, formatCentsForInput, parseBRLToCents } from '@/lib/money';
import type { RecurringEditScope, TransactionKind } from '@/types/database';

function parseDueDayInput(raw: string): { value: number | null; valid: boolean } {
  const trimmed = raw.trim();
  if (trimmed.length === 0) {
    return { value: null, valid: true };
  }
  if (!/^\d+$/.test(trimmed)) {
    return { value: null, valid: false };
  }
  const num = Number(trimmed);
  if (!Number.isInteger(num) || num < 1 || num > 31) {
    return { value: null, valid: false };
  }
  return { value: num, valid: true };
}

interface CreateRecurringRuleDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

function CreateRecurringRuleDialog({ open, onOpenChange }: CreateRecurringRuleDialogProps) {
  const { showToast } = useToast();
  const thisMonth = useMemo(() => currentMonthKey(), []);
  const { data: expenseCategories = [] } = useCategories('expense');
  const { data: incomeCategories = [] } = useCategories('income');
  const createRule = useCreateRecurringRule();

  const [kind, setKind] = useState<TransactionKind>('expense');
  const [title, setTitle] = useState('');
  const [amountText, setAmountText] = useState('');
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [dueDayText, setDueDayText] = useState('');
  const [startMonth, setStartMonth] = useState(thisMonth);
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setKind('expense');
    setTitle('');
    setAmountText('');
    setCategoryId(null);
    setDueDayText('');
    setStartMonth(thisMonth);
    setNotes('');
    setError(null);
  }, [open, thisMonth]);

  const activeCategories = kind === 'income' ? incomeCategories : expenseCategories;

  useEffect(() => {
    if (!open) return;
    if (categoryId && !activeCategories.some((c) => c.id === categoryId)) {
      setCategoryId(null);
    }
  }, [activeCategories, categoryId, open]);

  const parsedCents = parseBRLToCents(amountText);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);

    const trimmedTitle = title.trim();
    if (trimmedTitle.length === 0) {
      setError('Informe um título para a conta fixa.');
      return;
    }

    if (parsedCents === null || parsedCents <= 0) {
      setError('Informe um valor estimado maior que R$ 0,00.');
      return;
    }

    const dueDayParsed = parseDueDayInput(dueDayText);
    if (!dueDayParsed.valid) {
      setError('O dia de vencimento deve estar entre 1 e 31.');
      return;
    }

    try {
      await createRule.mutateAsync({
        kind,
        title: trimmedTitle,
        categoryId,
        amountCents: parsedCents,
        dueDay: dueDayParsed.value,
        startMonth,
        notes: notes.trim() ? notes.trim() : null,
      });

      showToast({
        title: kind === 'income' ? 'Entrada fixa criada' : 'Saída fixa criada',
        description: `${trimmedTitle} · ${formatBRL(parsedCents)}`,
        variant: 'success',
      });
      onOpenChange(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível criar a conta fixa.');
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        aria-describedby="create-recurring-desc"
        className="flex max-h-[90dvh] flex-col overflow-hidden overflow-x-hidden overscroll-none p-0 pt-3 pb-0 md:max-w-lg md:p-0 md:pb-0"
      >
        <form
          onSubmit={(e) => void handleSubmit(e)}
          noValidate
          className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden"
        >
          <div className="shrink-0 touch-none select-none px-5 pb-3 md:px-6 md:pt-5">
            <DialogHeader className="mb-1 pr-9">
              <DialogTitle>Nova conta fixa</DialogTitle>
              <DialogDescription id="create-recurring-desc" className="text-xs">
                Regras recorrentes geram lançamentos pendentes automaticamente todo mês.
              </DialogDescription>
            </DialogHeader>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden overscroll-y-contain touch-pan-y folga-sheet-scroll px-5 pb-4 md:px-6">
            <div className="flex min-w-0 max-w-full flex-col gap-4">
              {/* Toggle Saída fixa | Entrada fixa */}
              <div className="grid grid-cols-2 gap-1 rounded-[10px] border border-border bg-surface-subtle p-1">
                <button
                  type="button"
                  aria-pressed={kind === 'expense'}
                  onClick={() => {
                    setKind('expense');
                    setCategoryId(null);
                  }}
                  className={cn(
                    'inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-[8px] border py-2 text-xs font-medium transition focus-visible:outline-2 focus-visible:outline-brand',
                    kind === 'expense'
                      ? 'border-border bg-surface text-danger'
                      : 'border-transparent text-fg-muted hover:text-fg',
                  )}
                >
                  <ArrowDownRight className="h-3.5 w-3.5" />
                  <span>Saída fixa</span>
                </button>
                <button
                  type="button"
                  aria-pressed={kind === 'income'}
                  onClick={() => {
                    setKind('income');
                    setCategoryId(null);
                  }}
                  className={cn(
                    'inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-[8px] border py-2 text-xs font-medium transition focus-visible:outline-2 focus-visible:outline-brand',
                    kind === 'income'
                      ? 'border-border bg-surface text-positive'
                      : 'border-transparent text-fg-muted hover:text-fg',
                  )}
                >
                  <ArrowUpRight className="h-3.5 w-3.5" />
                  <span>Entrada fixa</span>
                </button>
              </div>

              <Input
                label="Título"
                placeholder={
                  kind === 'income' ? 'Ex.: Salário, aluguel recebido' : 'Ex.: Aluguel, internet, academia'
                }
                maxLength={80}
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value);
                  if (error) setError(null);
                }}
              />

              <div className="grid min-w-0 max-w-full grid-cols-1 gap-3 sm:grid-cols-2">
                <Input
                  label="Valor estimado (R$)"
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
                  label="Dia de vencimento (opcional)"
                  inputMode="numeric"
                  type="number"
                  min={1}
                  max={31}
                  className="font-money"
                  placeholder="Ex.: 10"
                  value={dueDayText}
                  onChange={(e) => {
                    setDueDayText(e.target.value);
                    if (error) setError(null);
                  }}
                />
              </div>

              {/* Mês de início */}
              <div className="flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2 rounded-[10px] border border-border bg-bg px-3 py-2">
                <div>
                  <p className="text-xs font-medium text-fg">Mês de início</p>
                  <p className="text-[11px] text-fg-muted">Primeiro mês com lançamento previsto</p>
                </div>
                <div className="inline-flex items-center gap-0.5 rounded-[8px] border border-border bg-surface p-0.5">
                  <button
                    type="button"
                    aria-label="Mês anterior de início"
                    onClick={() => setStartMonth((curr) => shiftMonth(curr, -1))}
                    className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-[6px] text-fg-muted hover:bg-surface-subtle hover:text-fg"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                  </button>
                  <span className="min-w-20 px-1 text-center text-xs font-medium text-fg">
                    {formatMonthLabel(startMonth, 'short')}
                  </span>
                  <button
                    type="button"
                    aria-label="Próximo mês de início"
                    onClick={() => setStartMonth((curr) => shiftMonth(curr, 1))}
                    className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-[6px] text-fg-muted hover:bg-surface-subtle hover:text-fg"
                  >
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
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
                  {activeCategories.map((cat) => {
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

              {/* Observações */}
              <div className="flex flex-col gap-1.5">
                <label htmlFor="create-recurring-notes" className="text-xs font-medium text-fg">
                  Observações (opcional)
                </label>
                <textarea
                  id="create-recurring-notes"
                  rows={2}
                  maxLength={300}
                  placeholder="Detalhes do contrato ou referência..."
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full min-w-0 max-w-full resize-none rounded-[10px] border border-border bg-bg px-3 py-2 text-base text-fg placeholder:text-fg-muted/70 focus:border-brand focus:outline-none md:text-sm"
                />
              </div>

              {error ? (
                <p role="alert" className="rounded-[10px] bg-danger-soft px-3 py-2 text-xs text-danger">
                  {error}
                </p>
              ) : null}
            </div>
          </div>

          <div className="shrink-0 touch-none select-none flex items-center justify-end gap-2 border-t border-border bg-surface px-5 pt-3 pb-[calc(0.875rem+env(safe-area-inset-bottom,0px))] md:px-6 md:pb-4">
            <Button
              variant="secondary"
              disabled={createRule.isPending}
              onClick={() => onOpenChange(false)}
            >
              Cancelar
            </Button>
            <Button type="submit" variant="lime" disabled={createRule.isPending}>
              {createRule.isPending ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Criando...</span>
                </>
              ) : (
                <span>Criar conta fixa</span>
              )}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

interface EditRecurringRuleDialogProps {
  rule: RecurringRuleWithCategory | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

function EditRecurringRuleDialog({ rule, open, onOpenChange }: EditRecurringRuleDialogProps) {
  const { showToast } = useToast();
  const thisMonth = useMemo(() => currentMonthKey(), []);
  const kind: TransactionKind = rule?.kind ?? 'expense';
  const { data: categories = [] } = useCategories(kind);
  const updateRuleScope = useUpdateRecurringRuleScope();

  const [scope, setScope] = useState<RecurringEditScope>('this_and_future');
  const [effectiveMonth, setEffectiveMonth] = useState(thisMonth);
  const [title, setTitle] = useState('');
  const [amountText, setAmountText] = useState('');
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [dueDayText, setDueDayText] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!rule || !open) return;
    const defaultMonth = thisMonth < rule.start_month ? rule.start_month : thisMonth;
    setScope('this_and_future');
    setEffectiveMonth(defaultMonth);
    setTitle(rule.title);
    setAmountText(formatCentsForInput(rule.amount_cents));
    setCategoryId(rule.category_id);
    setDueDayText(rule.due_day !== null ? String(rule.due_day) : '');
    setNotes(rule.notes ?? '');
    setError(null);
  }, [open, rule, thisMonth]);

  if (!rule) return null;

  const parsedCents = parseBRLToCents(amountText);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);

    const trimmedTitle = title.trim();
    if (trimmedTitle.length === 0) {
      setError('Informe um título para a conta fixa.');
      return;
    }

    if (parsedCents === null || parsedCents <= 0) {
      setError('Informe um valor maior que R$ 0,00.');
      return;
    }

    const dueDayParsed = parseDueDayInput(dueDayText);
    if (!dueDayParsed.valid) {
      setError('O dia de vencimento deve estar entre 1 e 31.');
      return;
    }

    try {
      await updateRuleScope.mutateAsync({
        ruleId: rule.id,
        effectiveMonth,
        scope,
        title: trimmedTitle,
        categoryId,
        amountCents: parsedCents,
        dueDay: dueDayParsed.value,
        notes: notes.trim() ? notes.trim() : null,
      });

      showToast({
        title:
          scope === 'this_month'
            ? `Ajuste salvo só em ${formatMonthLabel(effectiveMonth, 'short')}`
            : 'Conta fixa atualizada',
        description: `${trimmedTitle} · ${formatBRL(parsedCents)}`,
        variant: 'success',
      });
      onOpenChange(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível salvar a alteração.');
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        aria-describedby="edit-recurring-desc"
        className="flex max-h-[90dvh] flex-col overflow-hidden overflow-x-hidden overscroll-none p-0 pt-3 pb-0 md:max-w-lg md:p-0 md:pb-0"
      >
        <form
          onSubmit={(e) => void handleSubmit(e)}
          noValidate
          className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden"
        >
          <div className="shrink-0 touch-none select-none px-5 pb-3 md:px-6 md:pt-5">
            <DialogHeader className="mb-1 pr-9">
              <DialogTitle>Editar conta fixa</DialogTitle>
              <DialogDescription id="edit-recurring-desc" className="text-xs">
                Escolha se o ajuste vale apenas para um mês ou daqui para frente.
              </DialogDescription>
            </DialogHeader>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden overscroll-y-contain touch-pan-y folga-sheet-scroll px-5 pb-4 md:px-6">
            <div className="flex min-w-0 max-w-full flex-col gap-4">
              {/* Escopo */}
              <div className="flex flex-col gap-2 rounded-2xl border border-border bg-surface-subtle/60 p-3">
                <span className="text-xs font-semibold text-fg">Escopo da alteração</span>
                <div className="grid grid-cols-2 gap-1 rounded-[10px] border border-border bg-bg p-1">
                  <button
                    type="button"
                    aria-pressed={scope === 'this_month'}
                    onClick={() => setScope('this_month')}
                    className={cn(
                      'cursor-pointer rounded-[8px] border py-1.5 text-xs font-medium transition focus-visible:outline-2 focus-visible:outline-brand',
                      scope === 'this_month'
                        ? 'border-border bg-surface text-fg'
                        : 'border-transparent text-fg-muted hover:text-fg',
                    )}
                  >
                    Só este mês
                  </button>
                  <button
                    type="button"
                    aria-pressed={scope === 'this_and_future'}
                    onClick={() => setScope('this_and_future')}
                    className={cn(
                      'cursor-pointer rounded-[8px] border py-1.5 text-xs font-medium transition focus-visible:outline-2 focus-visible:outline-brand',
                      scope === 'this_and_future'
                        ? 'border-border bg-surface text-fg'
                        : 'border-transparent text-fg-muted hover:text-fg',
                    )}
                  >
                    Este e os próximos
                  </button>
                </div>

                <div className="flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2 pt-1">
                  <span className="text-xs text-fg-muted">Mês de referência</span>
                  <div className="inline-flex items-center gap-0.5 rounded-[8px] border border-border bg-surface p-0.5">
                    <button
                      type="button"
                      aria-label="Mês anterior de referência"
                      onClick={() => setEffectiveMonth((curr) => shiftMonth(curr, -1))}
                      className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-[6px] text-fg-muted hover:bg-surface-subtle hover:text-fg"
                    >
                      <ChevronLeft className="h-3.5 w-3.5" />
                    </button>
                    <span className="min-w-20 px-1 text-center text-xs font-medium text-fg">
                      {formatMonthLabel(effectiveMonth, 'short')}
                    </span>
                    <button
                      type="button"
                      aria-label="Próximo mês de referência"
                      onClick={() => setEffectiveMonth((curr) => shiftMonth(curr, 1))}
                      className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-[6px] text-fg-muted hover:bg-surface-subtle hover:text-fg"
                    >
                      <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <p className="text-[11px] leading-relaxed text-fg-muted">
                  {scope === 'this_month'
                    ? `Altera apenas ${formatLongMonthLabel(effectiveMonth)} e marca como Ajustada, sem mudar os demais meses.`
                    : `Aplica em ${formatLongMonthLabel(effectiveMonth)} e nos próximos meses ainda pendentes; lançamentos já pagos não são alterados.`}
                </p>
              </div>

              <Input
                label="Título"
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
                  value={amountText}
                  onChange={(e) => {
                    setAmountText(e.target.value);
                    if (error) setError(null);
                  }}
                />
                <Input
                  label="Dia de vencimento (opcional)"
                  inputMode="numeric"
                  type="number"
                  min={1}
                  max={31}
                  className="font-money"
                  value={dueDayText}
                  onChange={(e) => {
                    setDueDayText(e.target.value);
                    if (error) setError(null);
                  }}
                />
              </div>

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

              <div className="flex flex-col gap-1.5">
                <label htmlFor="edit-recurring-notes" className="text-xs font-medium text-fg">
                  Observações (opcional)
                </label>
                <textarea
                  id="edit-recurring-notes"
                  rows={2}
                  maxLength={300}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full min-w-0 max-w-full resize-none rounded-[10px] border border-border bg-bg px-3 py-2 text-base text-fg placeholder:text-fg-muted/70 focus:border-brand focus:outline-none md:text-sm"
                />
              </div>

              {error ? (
                <p role="alert" className="rounded-[10px] bg-danger-soft px-3 py-2 text-xs text-danger">
                  {error}
                </p>
              ) : null}
            </div>
          </div>

          <div className="shrink-0 touch-none select-none flex items-center justify-end gap-2 border-t border-border bg-surface px-5 pt-3 pb-[calc(0.875rem+env(safe-area-inset-bottom,0px))] md:px-6 md:pb-4">
            <Button
              variant="secondary"
              disabled={updateRuleScope.isPending}
              onClick={() => onOpenChange(false)}
            >
              Cancelar
            </Button>
            <Button type="submit" variant="lime" disabled={updateRuleScope.isPending}>
              {updateRuleScope.isPending ? (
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

interface RuleCardProps {
  rule: RecurringRuleWithCategory;
  isStopped: boolean;
  thisMonth: string;
  nextMonth: string;
  onEdit: (rule: RecurringRuleWithCategory) => void;
  onStop: (ruleId: string, effectiveMonth: string, deleteFuturePending: boolean) => Promise<void>;
  onReactivate: (ruleId: string) => Promise<void>;
  isMutating: boolean;
}

function RuleCard({
  rule,
  isStopped,
  thisMonth,
  nextMonth,
  onEdit,
  onStop,
  onReactivate,
  isMutating,
}: RuleCardProps) {
  const [stopping, setStopping] = useState(false);
  const [stopMonthChoice, setStopMonthChoice] = useState<'current' | 'next'>('current');
  const [deleteFuturePending, setDeleteFuturePending] = useState(true);

  const Icon = getCategoryIcon(rule.category?.icon);
  const isIncome = rule.kind === 'income';
  const validityLabel = rule.end_month
    ? `${formatMonthShortCode(rule.start_month)} até ${formatMonthShortCode(rule.end_month)}`
    : `Desde ${formatMonthShortCode(rule.start_month)}`;

  const handleConfirmStop = async () => {
    const effectiveMonth = stopMonthChoice === 'current' ? thisMonth : nextMonth;
    await onStop(rule.id, effectiveMonth, deleteFuturePending);
    setStopping(false);
  };

  return (
    <Card className={cn('transition', isStopped && 'opacity-80')}>
      <CardContent className="flex flex-col gap-3 p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-start gap-3">
            <span
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] bg-surface-subtle text-fg-muted"
              style={rule.category?.color ? { color: rule.category.color } : undefined}
            >
              <Icon className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <p className="truncate text-sm font-semibold text-fg">{rule.title}</p>
                <Badge variant={isIncome ? 'positive' : 'danger'}>
                  {isIncome ? 'Entrada' : 'Saída'}
                </Badge>
                {isStopped ? <Badge variant="neutral">Encerrada</Badge> : null}
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs text-fg-muted">
                {rule.category?.name ? <span>{rule.category.name}</span> : null}
                {rule.due_day !== null ? (
                  <span className="inline-flex items-center gap-1 font-money">
                    <CalendarClock className="h-3 w-3" />
                    Todo dia {rule.due_day}
                  </span>
                ) : null}
                <span className="font-money">{validityLabel}</span>
              </div>
            </div>
          </div>

          <span
            className={cn(
              'font-money shrink-0 text-base font-semibold',
              isIncome ? 'text-positive' : 'text-danger',
            )}
          >
            {formatBRL(isIncome ? rule.amount_cents : -rule.amount_cents, { showSign: isIncome })}
          </span>
        </div>

        {stopping ? (
          <div className="flex flex-col gap-2.5 rounded-[12px] border border-danger/25 bg-danger-soft/70 p-3">
            <p className="text-xs font-semibold text-danger">Encerrar a partir de qual mês?</p>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                aria-pressed={stopMonthChoice === 'current'}
                onClick={() => setStopMonthChoice('current')}
                className={cn(
                  'cursor-pointer rounded-[8px] border px-2.5 py-1 text-xs font-medium transition',
                  stopMonthChoice === 'current'
                    ? 'border-danger/40 bg-surface text-fg'
                    : 'border-transparent bg-surface/60 text-fg-muted hover:text-fg',
                )}
              >
                Este mês ({formatMonthLabel(thisMonth, 'short')})
              </button>
              <button
                type="button"
                aria-pressed={stopMonthChoice === 'next'}
                onClick={() => setStopMonthChoice('next')}
                className={cn(
                  'cursor-pointer rounded-[8px] border px-2.5 py-1 text-xs font-medium transition',
                  stopMonthChoice === 'next'
                    ? 'border-danger/40 bg-surface text-fg'
                    : 'border-transparent bg-surface/60 text-fg-muted hover:text-fg',
                )}
              >
                Próximo mês ({formatMonthLabel(nextMonth, 'short')})
              </button>
            </div>
            <label className="flex cursor-pointer items-center gap-2 text-xs text-fg">
              <input
                type="checkbox"
                checked={deleteFuturePending}
                onChange={(e) => setDeleteFuturePending(e.target.checked)}
                className="h-4 w-4 rounded border-border accent-brand"
              />
              <span>Remover pendências em aberto a partir desse mês (mantém histórico pago)</span>
            </label>
            <div className="flex items-center justify-end gap-2 pt-1">
              <Button
                variant="secondary"
                size="sm"
                disabled={isMutating}
                onClick={() => setStopping(false)}
              >
                Cancelar
              </Button>
              <Button
                variant="danger"
                size="sm"
                disabled={isMutating}
                onClick={() => void handleConfirmStop()}
                className="border border-danger/30"
              >
                {isMutating ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <span>Confirmar encerramento</span>
                )}
              </Button>
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border pt-2.5">
            {isStopped ? (
              <Button
                variant="secondary"
                size="sm"
                disabled={isMutating}
                onClick={() => void onReactivate(rule.id)}
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Reativar</span>
              </Button>
            ) : (
              <>
                <Button variant="ghost" size="sm" onClick={() => onEdit(rule)}>
                  <Pencil className="h-3.5 w-3.5" />
                  <span>Editar</span>
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  className="text-danger hover:bg-danger-soft hover:text-danger"
                  onClick={() => {
                    setStopMonthChoice('current');
                    setDeleteFuturePending(true);
                    setStopping(true);
                  }}
                >
                  <StopCircle className="h-3.5 w-3.5" />
                  <span>Encerrar</span>
                </Button>
              </>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export function RecurringRulesSection() {
  const { showToast } = useToast();
  const thisMonth = useMemo(() => currentMonthKey(), []);
  const nextMonth = useMemo(() => shiftMonth(thisMonth, 1), [thisMonth]);

  const rulesQuery = useRecurringRules();
  const stopRule = useStopRecurringRule();
  const reactivateRule = useReactivateRecurringRule();

  const [createOpen, setCreateOpen] = useState(false);
  const [editingRule, setEditingRule] = useState<RecurringRuleWithCategory | null>(null);

  const rules = rulesQuery.data ?? [];

  const { activeRules, stoppedRules } = useMemo(() => {
    const active: RecurringRuleWithCategory[] = [];
    const stopped: RecurringRuleWithCategory[] = [];

    for (const rule of rules) {
      const isEnded = !rule.is_active || (rule.end_month !== null && rule.end_month < thisMonth);
      if (isEnded) {
        stopped.push(rule);
      } else {
        active.push(rule);
      }
    }

    return { activeRules: active, stoppedRules: stopped };
  }, [rules, thisMonth]);

  const handleStop = async (
    ruleId: string,
    effectiveMonth: string,
    deleteFuturePending: boolean,
  ) => {
    try {
      await stopRule.mutateAsync({
        ruleId,
        effectiveMonth,
        deleteFuturePending,
      });
      showToast({
        title: 'Conta fixa encerrada',
        description: `A partir de ${formatMonthLabel(effectiveMonth, 'short')}`,
        variant: 'info',
      });
    } catch (err) {
      showToast({
        title: 'Erro ao encerrar conta fixa',
        description: err instanceof Error ? err.message : 'Tente novamente.',
        variant: 'error',
      });
    }
  };

  const handleReactivate = async (ruleId: string) => {
    try {
      await reactivateRule.mutateAsync(ruleId);
      showToast({
        title: 'Conta fixa reativada',
        description: 'Voltará a gerar lançamentos nos próximos meses.',
        variant: 'success',
      });
    } catch (err) {
      showToast({
        title: 'Erro ao reativar conta fixa',
        description: err instanceof Error ? err.message : 'Tente novamente.',
        variant: 'error',
      });
    }
  };

  const isMutating = stopRule.isPending || reactivateRule.isPending;

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-fg">Contas fixas</h2>
          <p className="text-xs text-fg-muted">
            Entradas e saídas recorrentes materializadas automaticamente a cada mês.
          </p>
        </div>
        <Button variant="lime" size="sm" onClick={() => setCreateOpen(true)}>
          <Plus className="h-3.5 w-3.5" />
          <span>Nova conta fixa</span>
        </Button>
      </div>

      {rulesQuery.isLoading ? (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2" aria-busy="true">
          {[1, 2, 3].map((idx) => (
            <div key={idx} className="h-32 animate-pulse rounded-2xl border border-border bg-surface" />
          ))}
        </div>
      ) : rulesQuery.isError ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center px-4 py-10 text-center">
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-[10px] bg-danger-soft text-danger">
              <AlertCircle className="h-5 w-5" />
            </span>
            <p className="mt-3 text-sm font-semibold text-fg">
              Não foi possível carregar as contas fixas
            </p>
            <Button
              variant="secondary"
              size="sm"
              className="mt-3"
              onClick={() => void rulesQuery.refetch()}
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Tentar novamente</span>
            </Button>
          </CardContent>
        </Card>
      ) : rules.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center px-4 py-12 text-center">
            <span className="inline-flex h-11 w-11 items-center justify-center rounded-[10px] bg-surface-subtle text-fg-muted">
              <Repeat2 className="h-5 w-5" />
            </span>
            <p className="mt-3 text-sm font-semibold text-fg">Nenhuma conta fixa cadastrada</p>
            <p className="mt-1 max-w-sm text-xs leading-relaxed text-fg-muted">
              Cadastre salário, aluguel, internet ou assinaturas para que apareçam automaticamente no
              extrato todo mês.
            </p>
            <Button variant="lime" size="sm" className="mt-4" onClick={() => setCreateOpen(true)}>
              <Plus className="h-3.5 w-3.5" />
              <span>Cadastrar primeira conta fixa</span>
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="flex flex-col gap-6">
          <section className="flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold tracking-wide text-fg-muted uppercase">
                Ativas ({activeRules.length})
              </h3>
            </div>
            {activeRules.length === 0 ? (
              <p className="rounded-2xl border border-dashed border-border bg-surface-subtle/40 px-4 py-6 text-center text-xs text-fg-muted">
                Nenhuma conta fixa ativa no momento.
              </p>
            ) : (
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {activeRules.map((rule) => (
                  <RuleCard
                    key={rule.id}
                    rule={rule}
                    isStopped={false}
                    thisMonth={thisMonth}
                    nextMonth={nextMonth}
                    onEdit={setEditingRule}
                    onStop={handleStop}
                    onReactivate={handleReactivate}
                    isMutating={isMutating}
                  />
                ))}
              </div>
            )}
          </section>

          {stoppedRules.length > 0 ? (
            <section className="flex flex-col gap-3">
              <h3 className="text-xs font-semibold tracking-wide text-fg-muted uppercase">
                Pausadas / Encerradas ({stoppedRules.length})
              </h3>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {stoppedRules.map((rule) => (
                  <RuleCard
                    key={rule.id}
                    rule={rule}
                    isStopped
                    thisMonth={thisMonth}
                    nextMonth={nextMonth}
                    onEdit={setEditingRule}
                    onStop={handleStop}
                    onReactivate={handleReactivate}
                    isMutating={isMutating}
                  />
                ))}
              </div>
            </section>
          ) : null}
        </div>
      )}

      <CreateRecurringRuleDialog open={createOpen} onOpenChange={setCreateOpen} />

      <EditRecurringRuleDialog
        rule={editingRule}
        open={editingRule !== null}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) {
            setEditingRule(null);
          }
        }}
      />
    </div>
  );
}
