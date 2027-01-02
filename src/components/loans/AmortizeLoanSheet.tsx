import { Info, Loader2 } from 'lucide-react';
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
import { useAnimatedDisclosureData } from '@/hooks/useAnimatedDisclosureData';
import { useApplyLoanAmortization, type LoanWithDetails } from '@/hooks/useFinanceData';
import { cn } from '@/lib/cn';
import { todayISODate } from '@/lib/dates';
import { formatBRL, parseBRLToCents } from '@/lib/money';
import type { LoanExtraPaymentStrategy } from '@/types/database';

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

export interface AmortizeLoanSheetProps {
  item: LoanWithDetails | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function AmortizeLoanSheet({ item, open, onOpenChange }: AmortizeLoanSheetProps) {
  const { data: activeItem, isOpen, sessionKey } = useAnimatedDisclosureData(item, open);

  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      {activeItem ? (
        <AmortizeLoanForm
          key={`${activeItem.loan.id}-${sessionKey}`}
          item={activeItem}
          onOpenChange={onOpenChange}
        />
      ) : null}
    </Dialog>
  );
}

interface AmortizeLoanFormProps {
  item: LoanWithDetails;
  onOpenChange: (open: boolean) => void;
}

function AmortizeLoanForm({ item, onOpenChange }: AmortizeLoanFormProps) {
  const { showToast } = useToast();
  const applyAmortization = useApplyLoanAmortization();

  const [draftId, setDraftId] = useState<string>(() => createDraftId());
  const [strategy, setStrategy] = useState<LoanExtraPaymentStrategy>('reduce_term');
  const [amountText, setAmountText] = useState('');
  const [installmentsToSettleInput, setInstallmentsToSettleInput] = useState('1');
  const [settleTouched, setSettleTouched] = useState(false);
  const [newInstallmentText, setNewInstallmentText] = useState('');
  const [paymentDate, setPaymentDate] = useState(() => todayISODate());
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);

  const { loan, summary } = item;
  const pendingCount = summary.pendingCount;
  const parsedAmountCents = parseBRLToCents(amountText);
  const parsedNewInstallmentCents = parseBRLToCents(newInstallmentText);

  const suggestedSettleCount =
    parsedAmountCents !== null &&
    parsedAmountCents > 0 &&
    loan.installment_amount_cents > 0 &&
    pendingCount > 0
      ? Math.min(pendingCount, Math.max(1, Math.floor(parsedAmountCents / loan.installment_amount_cents)))
      : 1;

  const installmentsToSettle = /^\d+$/.test(installmentsToSettleInput.trim())
    ? Math.trunc(Number(installmentsToSettleInput.trim()))
    : 0;

  const handleAmountChange = (value: string) => {
    setAmountText(value);
    if (error) setError(null);

    if (!settleTouched && pendingCount > 0 && loan.installment_amount_cents > 0) {
      const parsed = parseBRLToCents(value);
      if (parsed !== null && parsed > 0) {
        const nextSuggested = Math.min(
          pendingCount,
          Math.max(1, Math.floor(parsed / loan.installment_amount_cents)),
        );
        setInstallmentsToSettleInput(String(nextSuggested));
      }
    }
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);

    if (parsedAmountCents === null || parsedAmountCents <= 0) {
      setError('Informe um valor pago maior que R$ 0,00.');
      return;
    }

    if (!/^\d{4}-\d{2}-\d{2}$/.test(paymentDate)) {
      setError('Informe uma data de pagamento válida.');
      return;
    }

    if (strategy === 'reduce_term') {
      if (installmentsToSettle < 1 || installmentsToSettle > pendingCount) {
        setError(`Informe entre 1 e ${pendingCount} parcelas a abater.`);
        return;
      }
    } else if (parsedNewInstallmentCents === null || parsedNewInstallmentCents <= 0) {
      setError('Informe o novo valor da parcela (maior que R$ 0,00).');
      return;
    }

    try {
      await applyAmortization.mutateAsync({
        paymentId: draftId,
        loanId: loan.id,
        amountCents: parsedAmountCents,
        strategy,
        installmentsToSettle: strategy === 'reduce_term' ? installmentsToSettle : 0,
        newInstallmentCents:
          strategy === 'reduce_amount' ? parsedNewInstallmentCents : null,
        paymentDate,
        notes: notes.trim() ? notes.trim() : null,
      });

      showToast({
        title: 'Amortização registrada',
        description:
          strategy === 'reduce_term'
            ? `${loan.name} · ${installmentsToSettle} ${installmentsToSettle === 1 ? 'parcela abatida' : 'parcelas abatidas'}`
            : `${loan.name} · nova parcela ${formatBRL(parsedNewInstallmentCents ?? 0)}`,
        variant: 'success',
      });
      setDraftId(createDraftId());
      onOpenChange(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível registrar a amortização.');
    }
  };

  return (
    <DialogContent
        aria-describedby="amortize-loan-description"
        className="flex max-h-[90dvh] flex-col overflow-hidden overflow-x-hidden overscroll-none p-0 pt-3 pb-0 md:max-w-lg md:p-0 md:pb-0"
      >
        <form
          onSubmit={(e) => void handleSubmit(e)}
          noValidate
          className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden"
        >
          <div className="shrink-0 touch-none select-none px-5 pb-3 md:px-6 md:pt-5">
            <DialogHeader className="mb-1 pr-9">
              <DialogTitle>Amortizar · {loan.name}</DialogTitle>
              <DialogDescription id="amortize-loan-description" className="text-xs">
                <span className="font-money">{pendingCount}</span>{' '}
                {pendingCount === 1 ? 'parcela em aberto' : 'parcelas em aberto'} · parcela atual{' '}
                <span className="font-money">{formatBRL(loan.installment_amount_cents)}</span>
              </DialogDescription>
            </DialogHeader>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden overscroll-y-contain touch-pan-y folga-sheet-scroll px-5 pb-4 md:px-6">
            <div className="flex min-w-0 max-w-full flex-col gap-4">
              <div className="flex items-start gap-2 rounded-[10px] border border-border bg-surface-subtle/70 px-3 py-2.5 text-xs text-fg-muted">
                <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <p className="leading-relaxed">
                  Informe os valores reais confirmados pelo seu banco/contrato — o Folga não estima
                  juros bancários.
                </p>
              </div>

              {/* Toggle de estratégia */}
              <div className="grid grid-cols-2 gap-1 rounded-[10px] border border-border bg-surface-subtle p-1">
                <button
                  type="button"
                  aria-pressed={strategy === 'reduce_term'}
                  onClick={() => {
                    setStrategy('reduce_term');
                    if (error) setError(null);
                  }}
                  className={cn(
                    'cursor-pointer rounded-[8px] border py-2 text-xs font-medium transition focus-visible:outline-2 focus-visible:outline-brand',
                    strategy === 'reduce_term'
                      ? 'border-border bg-surface text-fg'
                      : 'border-transparent text-fg-muted hover:text-fg',
                  )}
                >
                  Reduzir prazo
                </button>
                <button
                  type="button"
                  aria-pressed={strategy === 'reduce_amount'}
                  onClick={() => {
                    setStrategy('reduce_amount');
                    if (error) setError(null);
                  }}
                  className={cn(
                    'cursor-pointer rounded-[8px] border py-2 text-xs font-medium transition focus-visible:outline-2 focus-visible:outline-brand',
                    strategy === 'reduce_amount'
                      ? 'border-border bg-surface text-fg'
                      : 'border-transparent text-fg-muted hover:text-fg',
                  )}
                >
                  Reduzir valor
                </button>
              </div>

              <div className="grid min-w-0 max-w-full grid-cols-1 gap-3 sm:grid-cols-2">
                <Input
                  label="Valor pago hoje (R$)"
                  placeholder="0,00"
                  inputMode="decimal"
                  className="font-money"
                  value={amountText}
                  onChange={(e) => handleAmountChange(e.target.value)}
                />
                <Input
                  label="Data do pagamento"
                  type="date"
                  className="font-money"
                  value={paymentDate}
                  onChange={(e) => setPaymentDate(e.target.value)}
                />
              </div>

              {strategy === 'reduce_term' ? (
                <div className="rounded-2xl border border-border bg-bg p-3.5">
                  <div className="flex items-end gap-2">
                    <Input
                      label={`Parcelas finais a abater (máx. ${pendingCount})`}
                      type="number"
                      min={1}
                      max={Math.max(1, pendingCount)}
                      inputMode="numeric"
                      className="font-money bg-surface"
                      value={installmentsToSettleInput}
                      onChange={(e) => {
                        setSettleTouched(true);
                        setInstallmentsToSettleInput(e.target.value);
                        if (error) setError(null);
                      }}
                    />
                    {settleTouched && parsedAmountCents !== null && parsedAmountCents > 0 ? (
                      <Button
                        variant="secondary"
                        size="md"
                        onClick={() => {
                          setSettleTouched(false);
                          setInstallmentsToSettleInput(String(suggestedSettleCount));
                        }}
                      >
                        Usar sugestão
                      </Button>
                    ) : null}
                  </div>
                  <p className="mt-2 text-[11px] text-fg-muted">
                    Serão marcadas como <strong className="text-fg">amortizadas</strong> as{' '}
                    <span className="font-money font-semibold text-fg">
                      {Math.max(0, installmentsToSettle)}
                    </span>{' '}
                    últimas parcelas em aberto (sugestão automática:{' '}
                    <span className="font-money">{suggestedSettleCount}</span>).
                  </p>
                </div>
              ) : (
                <div className="rounded-2xl border border-border bg-bg p-3.5">
                  <Input
                    label="Novo valor da parcela (R$)"
                    placeholder="0,00"
                    inputMode="decimal"
                    className="font-money bg-surface"
                    value={newInstallmentText}
                    onChange={(e) => {
                      setNewInstallmentText(e.target.value);
                      if (error) setError(null);
                    }}
                  />
                  {parsedNewInstallmentCents !== null && parsedNewInstallmentCents > 0 ? (
                    <p className="font-money mt-2 text-[11px] text-fg-muted">
                      Parcelas pendentes ({pendingCount}):{' '}
                      {formatBRL(loan.installment_amount_cents)} →{' '}
                      <strong className="text-fg">{formatBRL(parsedNewInstallmentCents)}</strong>
                    </p>
                  ) : null}
                </div>
              )}

              <div className="flex flex-col gap-1.5">
                <label htmlFor="amortize-notes" className="text-xs font-medium text-fg">
                  Observação (opcional)
                </label>
                <textarea
                  id="amortize-notes"
                  rows={2}
                  maxLength={300}
                  placeholder="Ex.: FGTS, 13º salário, reserva..."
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
              disabled={applyAmortization.isPending}
              onClick={() => onOpenChange(false)}
            >
              Cancelar
            </Button>
            <Button type="submit" variant="lime" disabled={applyAmortization.isPending}>
              {applyAmortization.isPending ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Registrando...</span>
                </>
              ) : (
                <span>Registrar amortização</span>
              )}
            </Button>
          </div>
        </form>
      </DialogContent>
  );
}
