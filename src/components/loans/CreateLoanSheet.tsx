import { ChevronLeft, ChevronRight, Loader2 } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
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
import { useCategories, useCreateLoan } from '@/hooks/useFinanceData';
import { cn } from '@/lib/cn';
import { currentMonthKey, formatMonthLabel, shiftMonth } from '@/lib/dates';
import { getCategoryIcon } from '@/lib/icons';
import { formatBRL, parseBRLToCents } from '@/lib/money';

function createDraftId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (char) => {
    const rand = Math.floor(Math.random() * 16);
    const value = char === 'x' ? rand : (rand & 0x3) | 0x8;
    return value.toString(16);
  });
}

export interface CreateLoanSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function CreateLoanSheet({ open, onOpenChange }: CreateLoanSheetProps) {
  const { showToast } = useToast();
  const { data: categories = [] } = useCategories('expense');
  const createLoan = useCreateLoan();

  const thisMonth = useMemo(() => currentMonthKey(), []);
  const wasOpenRef = useRef(false);

  const [draftId, setDraftId] = useState<string>(() => createDraftId());
  const [name, setName] = useState('');
  const [installmentAmountText, setInstallmentAmountText] = useState('');
  const [totalInstallmentsInput, setTotalInstallmentsInput] = useState('48');
  const [initialPaidInput, setInitialPaidInput] = useState('0');
  const [firstPendingMonth, setFirstPendingMonth] = useState(thisMonth);
  const [dueDayInput, setDueDayInput] = useState('');
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [categoryTouched, setCategoryTouched] = useState(false);
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open && !wasOpenRef.current) {
      setDraftId(createDraftId());
      setName('');
      setInstallmentAmountText('');
      setTotalInstallmentsInput('48');
      setInitialPaidInput('0');
      setFirstPendingMonth(thisMonth);
      setDueDayInput('');
      setCategoryId(null);
      setCategoryTouched(false);
      setNotes('');
      setError(null);
    }
    wasOpenRef.current = open;
  }, [open, thisMonth]);

  useEffect(() => {
    if (!open || categoryTouched || categories.length === 0) return;
    const loanCategory = categories.find((cat) =>
      cat.name.toLowerCase().includes('financiamento'),
    );
    if (loanCategory) {
      setCategoryId(loanCategory.id);
    }
  }, [categories, categoryTouched, open]);

  const parsedInstallmentCents = parseBRLToCents(installmentAmountText);
  const totalInstallments = /^\d+$/.test(totalInstallmentsInput.trim())
    ? Math.trunc(Number(totalInstallmentsInput.trim()))
    : 0;
  const initialPaid = /^\d+$/.test(initialPaidInput.trim())
    ? Math.trunc(Number(initialPaidInput.trim()))
    : -1;

  const remainingInstallments =
    totalInstallments >= 1 && initialPaid >= 0 && initialPaid <= totalInstallments
      ? totalInstallments - initialPaid
      : null;

  const remainingEstimateCents =
    remainingInstallments !== null &&
    parsedInstallmentCents !== null &&
    parsedInstallmentCents > 0
      ? remainingInstallments * parsedInstallmentCents
      : null;

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);

    const trimmedName = name.trim();
    if (trimmedName.length === 0) {
      setError('Informe o nome do financiamento.');
      return;
    }

    if (parsedInstallmentCents === null || parsedInstallmentCents <= 0) {
      setError('Informe um valor de parcela maior que R$ 0,00.');
      return;
    }

    if (totalInstallments < 1 || totalInstallments > 480) {
      setError('O total de parcelas deve estar entre 1 e 480.');
      return;
    }

    if (initialPaid < 0 || initialPaid > totalInstallments) {
      setError('Parcelas já pagas deve estar entre 0 e o total de parcelas.');
      return;
    }

    let dueDay: number | null = null;
    const trimmedDueDay = dueDayInput.trim();
    if (trimmedDueDay.length > 0) {
      if (!/^\d+$/.test(trimmedDueDay)) {
        setError('O dia de vencimento deve ser um número entre 1 e 31.');
        return;
      }
      const parsedDay = Math.trunc(Number(trimmedDueDay));
      if (parsedDay < 1 || parsedDay > 31) {
        setError('O dia de vencimento deve estar entre 1 e 31.');
        return;
      }
      dueDay = parsedDay;
    }

    try {
      await createLoan.mutateAsync({
        loanId: draftId,
        name: trimmedName,
        installmentAmountCents: parsedInstallmentCents,
        totalInstallments,
        initialPaidInstallments: initialPaid,
        firstPendingMonth,
        dueDay,
        categoryId,
        notes: notes.trim() ? notes.trim() : null,
      });

      showToast({
        title: 'Financiamento cadastrado',
        description: `${trimmedName} · ${initialPaid}/${totalInstallments} pagas`,
        variant: 'success',
      });
      setDraftId(createDraftId());
      onOpenChange(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível criar o financiamento.');
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        aria-describedby="create-loan-description"
        className="flex max-h-[90dvh] flex-col overflow-hidden overflow-x-hidden overscroll-none p-0 pt-3 pb-0 md:max-w-lg md:p-0 md:pb-0"
      >
        <form
          onSubmit={(e) => void handleSubmit(e)}
          noValidate
          className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden"
        >
          <div className="shrink-0 touch-none select-none px-5 pb-3 md:px-6 md:pt-5">
            <DialogHeader className="mb-1 pr-9">
              <DialogTitle>Novo financiamento</DialogTitle>
              <DialogDescription id="create-loan-description" className="text-xs">
                Parcelas já pagas antes do Folga entram quitadas sem descontar do Saldo atual.
              </DialogDescription>
            </DialogHeader>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden overscroll-y-contain touch-pan-y folga-sheet-scroll px-5 pb-4 md:px-6">
            <div className="flex min-w-0 max-w-full flex-col gap-4">
              <Input
                label="Nome do contrato"
                placeholder="Ex.: Financiamento do carro, Apartamento"
                maxLength={80}
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  if (error) setError(null);
                }}
              />

              <div className="grid min-w-0 max-w-full grid-cols-1 gap-3 sm:grid-cols-2">
                <Input
                  label="Valor da parcela (R$)"
                  placeholder="0,00"
                  inputMode="decimal"
                  className="font-money"
                  value={installmentAmountText}
                  onChange={(e) => {
                    setInstallmentAmountText(e.target.value);
                    if (error) setError(null);
                  }}
                />
                <Input
                  label="Dia de vencimento (opcional)"
                  placeholder="Ex.: 10"
                  type="number"
                  min={1}
                  max={31}
                  inputMode="numeric"
                  className="font-money"
                  value={dueDayInput}
                  onChange={(e) => setDueDayInput(e.target.value)}
                />
              </div>

              <div className="grid min-w-0 max-w-full grid-cols-2 gap-3">
                <Input
                  label="Total de parcelas"
                  type="number"
                  min={1}
                  max={480}
                  inputMode="numeric"
                  className="font-money"
                  value={totalInstallmentsInput}
                  onChange={(e) => {
                    setTotalInstallmentsInput(e.target.value);
                    if (error) setError(null);
                  }}
                />
                <Input
                  label="Parcelas já pagas"
                  type="number"
                  min={0}
                  max={Math.max(0, totalInstallments)}
                  inputMode="numeric"
                  className="font-money"
                  value={initialPaidInput}
                  onChange={(e) => {
                    setInitialPaidInput(e.target.value);
                    if (error) setError(null);
                  }}
                />
              </div>

              {/* Mês da próxima parcela em aberto */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-border bg-bg px-3 py-2.5">
                <div>
                  <p className="text-xs font-medium text-fg">Mês da próxima parcela em aberto</p>
                  <p className="text-[11px] text-fg-muted">
                    Primeira parcela cobrada no Extrato
                  </p>
                </div>
                <div className="inline-flex items-center gap-0.5 rounded-[8px] border border-border bg-surface p-0.5">
                  <button
                    type="button"
                    aria-label="Mês anterior"
                    onClick={() => setFirstPendingMonth((m) => shiftMonth(m, -1))}
                    className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-[6px] text-fg-muted hover:bg-surface-subtle hover:text-fg"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                  </button>
                  <span className="min-w-20 px-1 text-center text-xs font-semibold text-fg">
                    {formatMonthLabel(firstPendingMonth, 'short')}
                  </span>
                  <button
                    type="button"
                    aria-label="Próximo mês"
                    onClick={() => setFirstPendingMonth((m) => shiftMonth(m, 1))}
                    className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-[6px] text-fg-muted hover:bg-surface-subtle hover:text-fg"
                  >
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {/* Prévia honesta */}
              {remainingInstallments !== null ? (
                <div className="rounded-2xl border border-border bg-surface-subtle/70 px-3.5 py-3 text-xs leading-relaxed text-fg">
                  <p>
                    <strong className="font-money">{initialPaid}</strong>{' '}
                    {initialPaid === 1 ? 'parcela anterior entra' : 'parcelas anteriores entram'}{' '}
                    como já quitadas (não descontam do seu Saldo atual).
                  </p>
                  <p className="mt-1 text-fg-muted">
                    Restam <strong className="font-money text-fg">{remainingInstallments}</strong>{' '}
                    {remainingInstallments === 1 ? 'parcela' : 'parcelas'}
                    {remainingEstimateCents !== null ? (
                      <>
                        {' '}
                        · saldo estimado{' '}
                        <strong className="font-money text-fg">
                          {formatBRL(remainingEstimateCents)}
                        </strong>
                      </>
                    ) : null}
                    .
                  </p>
                </div>
              ) : null}

              {/* Categoria */}
              <div className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-fg">Categoria (opcional)</span>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    aria-pressed={categoryId === null}
                    onClick={() => {
                      setCategoryTouched(true);
                      setCategoryId(null);
                    }}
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
                        onClick={() => {
                          setCategoryTouched(true);
                          setCategoryId(cat.id);
                        }}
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
                <label htmlFor="create-loan-notes" className="text-xs font-medium text-fg">
                  Observações (opcional)
                </label>
                <textarea
                  id="create-loan-notes"
                  rows={2}
                  maxLength={300}
                  placeholder="Ex.: Banco, número do contrato..."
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
            </div>
          </div>

          <div className="shrink-0 touch-none select-none flex items-center justify-end gap-2 border-t border-border bg-surface px-5 pt-3 pb-[calc(0.875rem+env(safe-area-inset-bottom,0px))] md:px-6 md:pb-4">
            <Button
              variant="secondary"
              disabled={createLoan.isPending}
              onClick={() => onOpenChange(false)}
            >
              Cancelar
            </Button>
            <Button type="submit" variant="lime" disabled={createLoan.isPending}>
              {createLoan.isPending ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Cadastrando...</span>
                </>
              ) : (
                <span>Cadastrar financiamento</span>
              )}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
