import { AlertTriangle, Loader2, Trash2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/Dialog';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { useToast } from '@/components/ui/Toast';
import { useAnimatedDisclosureData } from '@/hooks/useAnimatedDisclosureData';
import {
  useCategories,
  useDeleteCardPurchase,
  useToggleCardBillPaid,
  useUpdateCardInstallmentAmount,
  useUpdateCardPurchaseDetails,
} from '@/hooks/useFinanceData';
import { cn } from '@/lib/cn';
import { formatLongMonthLabel, formatShortDate } from '@/lib/dates';
import { getCategoryIcon } from '@/lib/icons';
import { formatBRL, formatCentsForInput, parseBRLToCents } from '@/lib/money';
import type { CardBillStatus } from '@/types/database';

export interface EditableCardInstallment {
  id: string;
  purchase_id: string;
  card_id: string;
  billing_month: string;
  description: string;
  category_id: string | null;
  amount_cents: number;
  installment_number: number;
  installments_count: number;
  purchased_on: string;
  total_cents: number;
  is_override: boolean;
  card: { name: string } | null;
}

export interface EditableCardBillPayment {
  status: CardBillStatus;
  paid_amount_cents: number;
}

export interface EditCardPurchaseSheetProps {
  installment: EditableCardInstallment | null;
  billPayment: EditableCardBillPayment | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

interface EditCardPurchasePayload {
  installment: EditableCardInstallment;
  billPayment: EditableCardBillPayment | null;
}

export function EditCardPurchaseSheet({
  installment,
  billPayment,
  open,
  onOpenChange,
}: EditCardPurchaseSheetProps) {
  const payload: EditCardPurchasePayload | null = installment
    ? { installment, billPayment }
    : null;

  const {
    data: activePayload,
    isOpen,
    sessionKey,
  } = useAnimatedDisclosureData(payload, open);

  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      {activePayload ? (
        <EditCardPurchaseForm
          key={`${activePayload.installment.id}-${sessionKey}`}
          installment={activePayload.installment}
          billPayment={activePayload.billPayment}
          onOpenChange={onOpenChange}
        />
      ) : null}
    </Dialog>
  );
}

interface EditCardPurchaseFormProps {
  installment: EditableCardInstallment;
  billPayment: EditableCardBillPayment | null;
  onOpenChange: (open: boolean) => void;
}

function EditCardPurchaseForm({
  installment,
  billPayment,
  onOpenChange,
}: EditCardPurchaseFormProps) {
  const { showToast } = useToast();
  const { data: categories = [] } = useCategories('expense');

  const updateDetails = useUpdateCardPurchaseDetails();
  const updateAmount = useUpdateCardInstallmentAmount();
  const deletePurchase = useDeleteCardPurchase();
  const toggleBillPaid = useToggleCardBillPaid();

  const [description, setDescription] = useState(installment.description);
  const [categoryId, setCategoryId] = useState<string | null>(installment.category_id);
  const [installmentAmountText, setInstallmentAmountText] = useState(() =>
    formatCentsForInput(installment.amount_cents),
  );
  const [error, setError] = useState<string | null>(null);
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  const isBillPaid = billPayment?.status === 'paid';
  const counter = `${String(installment.installment_number).padStart(2, '0')}/${String(installment.installments_count).padStart(2, '0')}`;
  const parsedInstallmentCents = parseBRLToCents(installmentAmountText);

  const isBusy =
    updateDetails.isPending ||
    updateAmount.isPending ||
    deletePurchase.isPending ||
    toggleBillPaid.isPending;

  const handleSave = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);

    const trimmedDesc = description.trim();
    if (trimmedDesc.length === 0) {
      setError('Informe a descrição da compra.');
      return;
    }

    if (parsedInstallmentCents === null || parsedInstallmentCents <= 0) {
      setError('Informe um valor de parcela maior que R$ 0,00.');
      return;
    }

    const detailsChanged =
      trimmedDesc !== installment.description || categoryId !== installment.category_id;
    const amountChanged = parsedInstallmentCents !== installment.amount_cents;

    try {
      if (detailsChanged) {
        await updateDetails.mutateAsync({
          purchaseId: installment.purchase_id,
          description: trimmedDesc,
          categoryId,
        });
      }

      if (amountChanged) {
        await updateAmount.mutateAsync({
          installmentId: installment.id,
          amountCents: parsedInstallmentCents,
        });
      }

      showToast({
        title: detailsChanged || amountChanged ? 'Compra atualizada' : 'Nenhuma alteração feita',
        description: `${trimmedDesc} · ${counter}`,
        variant: 'success',
      });
      onOpenChange(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível atualizar a compra.');
    }
  };

  const handleReopenBill = async () => {
    setError(null);
    try {
      await toggleBillPaid.mutateAsync({
        cardId: installment.card_id,
        billingMonth: installment.billing_month,
        currentStatus: 'paid',
        totalCents: billPayment?.paid_amount_cents ?? installment.amount_cents,
      });
      showToast({
        title: 'Fatura reaberta',
        description: formatLongMonthLabel(installment.billing_month),
        variant: 'info',
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível reabrir a fatura.');
    }
  };

  const handleDeletePurchase = async () => {
    setError(null);
    try {
      await deletePurchase.mutateAsync(installment.purchase_id);
      showToast({
        title: 'Compra excluída',
        description: `${installment.description} (${installment.installments_count}x)`,
        variant: 'info',
      });
      onOpenChange(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível excluir a compra.');
    }
  };

  return (
    <DialogContent
        aria-describedby="edit-card-purchase-description"
        className="flex max-h-[90dvh] flex-col overflow-hidden overflow-x-hidden overscroll-none p-0 pt-3 pb-0 md:max-w-lg md:p-0 md:pb-0"
      >
        <form
          onSubmit={(e) => void handleSave(e)}
          noValidate
          className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden"
        >
          <div className="shrink-0 touch-none select-none px-5 pb-3 md:px-6 md:pt-5">
            <DialogHeader className="mb-1 pr-9">
              <div className="flex flex-wrap items-center gap-2">
                <DialogTitle>Editar compra no cartão</DialogTitle>
                <Badge variant="neutral" className="font-money">
                  {counter}
                </Badge>
              </div>
              <DialogDescription id="edit-card-purchase-description" className="text-xs">
                {installment.card?.name ?? 'Cartão'} · Compra em{' '}
                <span className="font-money">{formatShortDate(installment.purchased_on)}</span> ·
                Total <span className="font-money">{formatBRL(installment.total_cents)}</span>
              </DialogDescription>
            </DialogHeader>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden overscroll-y-contain touch-pan-y folga-sheet-scroll px-5 pb-4 md:px-6">
            <div className="flex min-w-0 max-w-full flex-col gap-4">
              {isBillPaid ? (
                <div
                  role="alert"
                  className="flex flex-col gap-2.5 rounded-[10px] border border-warning/30 bg-warning-soft px-3.5 py-3 text-xs text-warning"
                >
                  <div className="flex items-start gap-2">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                    <p className="leading-relaxed">
                      A fatura de <strong>{formatLongMonthLabel(installment.billing_month)}</strong>{' '}
                      já foi paga com valor registrado de{' '}
                      <strong className="font-money">
                        {formatBRL(billPayment.paid_amount_cents)}
                      </strong>
                      . Alterações não ajustam automaticamente o caixa pago.
                    </p>
                  </div>
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={isBusy}
                    onClick={() => void handleReopenBill()}
                    className="self-start border-warning/40 bg-surface text-warning hover:brightness-97"
                  >
                    {toggleBillPaid.isPending ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : null}
                    <span>Reabrir fatura</span>
                  </Button>
                </div>
              ) : null}

              <Input
                label="Descrição da compra"
                maxLength={80}
                value={description}
                onChange={(e) => {
                  setDescription(e.target.value);
                  if (error) setError(null);
                }}
              />

              <div className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-fg">Categoria (todas as parcelas)</span>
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

              <div className="rounded-2xl border border-border bg-bg p-3.5">
                <Input
                  label={`Valor apenas da parcela ${counter} (R$)`}
                  hint="Útil para estorno, desconto ou ajuste pontual nesta fatura."
                  inputMode="decimal"
                  className="font-money bg-surface"
                  value={installmentAmountText}
                  onChange={(e) => {
                    setInstallmentAmountText(e.target.value);
                    if (error) setError(null);
                  }}
                />
                {installment.is_override ? (
                  <p className="mt-1.5 text-[11px] font-medium text-warning">
                    Esta parcela já possui ajuste manual.
                  </p>
                ) : null}
              </div>

              {error ? (
                <p
                  role="alert"
                  className="rounded-[10px] bg-danger-soft px-3 py-2 text-xs text-danger"
                >
                  {error}
                </p>
              ) : null}

              <div className="border-t border-border pt-3">
                {confirmingDelete ? (
                  <div className="flex flex-col gap-2.5 rounded-[10px] bg-danger-soft px-3 py-2.5">
                    <p className="text-xs font-medium text-danger">
                      Excluir a compra inteira e todas as{' '}
                      <span className="font-money">{installment.installments_count}</span>{' '}
                      parcelas vinculadas?
                    </p>
                    <div className="flex items-center justify-end gap-2">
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
                        onClick={() => void handleDeletePurchase()}
                        className="border border-danger/30"
                      >
                        {deletePurchase.isPending ? (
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
                    className="px-2 text-danger hover:bg-danger-soft hover:text-danger"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Excluir compra</span>
                  </Button>
                )}
              </div>
            </div>
          </div>

          <div className="shrink-0 touch-none select-none flex items-center justify-end gap-2 border-t border-border bg-surface px-5 pt-3 pb-[calc(0.875rem+env(safe-area-inset-bottom,0px))] md:px-6 md:pb-4">
            <Button variant="secondary" disabled={isBusy} onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit" variant="lime" disabled={isBusy}>
              {updateDetails.isPending || updateAmount.isPending ? (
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
