import { Loader2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/Button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/Dialog';
import { Input } from '@/components/ui/Input';
import { useToast } from '@/components/ui/Toast';
import { useAnimatedDisclosureData } from '@/hooks/useAnimatedDisclosureData';
import { useCategories, useUpdateLoan } from '@/hooks/useFinanceData';
import { cn } from '@/lib/cn';
import { getCategoryIcon } from '@/lib/icons';
import type { TableRow } from '@/types/database';

export interface EditLoanSheetProps {
  loan: TableRow<'loans'> | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function EditLoanSheet({ loan, open, onOpenChange }: EditLoanSheetProps) {
  const { data: activeLoan, isOpen, sessionKey } = useAnimatedDisclosureData(loan, open);

  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      {activeLoan ? (
        <EditLoanForm
          key={`${activeLoan.id}-${sessionKey}`}
          loan={activeLoan}
          onOpenChange={onOpenChange}
        />
      ) : null}
    </Dialog>
  );
}

interface EditLoanFormProps {
  loan: TableRow<'loans'>;
  onOpenChange: (open: boolean) => void;
}

function EditLoanForm({ loan, onOpenChange }: EditLoanFormProps) {
  const { showToast } = useToast();
  const { data: categories = [] } = useCategories('expense');
  const updateLoan = useUpdateLoan();

  const [name, setName] = useState(loan.name);
  const [categoryId, setCategoryId] = useState<string | null>(loan.category_id ?? null);
  const [dueDayInput, setDueDayInput] = useState(
    loan.due_day !== null ? String(loan.due_day) : '',
  );
  const [notes, setNotes] = useState(loan.notes ?? '');
  const [error, setError] = useState<string | null>(null);

  const isSaving = updateLoan.isPending;

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);

    const trimmedName = name.trim();
    if (trimmedName.length === 0 || trimmedName.length > 80) {
      setError('O nome do contrato deve ter entre 1 e 80 caracteres.');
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

    const trimmedNotes = notes.trim() ? notes.trim() : null;
    if (trimmedNotes !== null && trimmedNotes.length > 300) {
      setError('As observações devem ter no máximo 300 caracteres.');
      return;
    }

    try {
      await updateLoan.mutateAsync({
        loanId: loan.id,
        name: trimmedName,
        categoryId,
        dueDay,
        notes: trimmedNotes,
      });

      showToast({
        title: 'Financiamento atualizado',
        description: trimmedName,
        variant: 'success',
      });
      onOpenChange(false);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Não foi possível salvar as alterações.',
      );
    }
  };

  return (
    <DialogContent
        aria-describedby="edit-loan-description"
        className="flex max-h-[90dvh] flex-col overflow-hidden overflow-x-hidden overscroll-none p-0 pt-3 pb-0 md:max-w-lg md:p-0 md:pb-0"
      >
        <form
          onSubmit={(e) => void handleSubmit(e)}
          noValidate
          className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden"
        >
          <div className="shrink-0 touch-none select-none px-5 pb-3 md:px-6 md:pt-5">
            <DialogHeader className="mb-1 pr-9">
              <DialogTitle>Editar financiamento</DialogTitle>
              <DialogDescription id="edit-loan-description" className="text-xs">
                Atualize os dados do contrato cadastrado.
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

              <Input
                label="Dia de vencimento (opcional)"
                placeholder="Ex.: 10"
                type="number"
                min={1}
                max={31}
                inputMode="numeric"
                className="font-money"
                value={dueDayInput}
                onChange={(e) => {
                  setDueDayInput(e.target.value);
                  if (error) setError(null);
                }}
              />

              <div className="flex flex-col gap-1.5">
                <label htmlFor="edit-loan-notes" className="text-xs font-medium text-fg">
                  Observações (opcional)
                </label>
                <textarea
                  id="edit-loan-notes"
                  rows={2}
                  maxLength={300}
                  placeholder="Ex.: Banco, número do contrato..."
                  value={notes}
                  onChange={(e) => {
                    setNotes(e.target.value);
                    if (error) setError(null);
                  }}
                  className="w-full min-w-0 max-w-full resize-none rounded-[10px] border border-border bg-bg px-3 py-2 text-base text-fg placeholder:text-fg-muted/70 focus:border-brand focus:outline-none md:text-sm"
                />
              </div>

              <p className="text-[11px] leading-relaxed text-fg-muted">
                A troca de categoria vale para todas as parcelas e amortizações deste contrato; ajustes de valor/prazo continuam em <strong className="font-medium text-fg">Amortizar</strong>.
              </p>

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
              disabled={isSaving}
              onClick={() => onOpenChange(false)}
            >
              Cancelar
            </Button>
            <Button type="submit" variant="lime" disabled={isSaving}>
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
  );
}
