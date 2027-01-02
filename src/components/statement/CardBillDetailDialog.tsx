import { Link } from 'react-router-dom';
import { CreditCard, Info, Loader2 } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/Dialog';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { useAnimatedDisclosureData } from '@/hooks/useAnimatedDisclosureData';
import type { ConsolidatedCardBill } from '@/lib/balances';
import type { StatementCardInstallment } from '@/hooks/useFinanceData';
import { formatLongMonthLabel, formatShortDate } from '@/lib/dates';
import { formatBRL } from '@/lib/money';

export interface CardBillDetailDialogProps {
  bill: ConsolidatedCardBill<StatementCardInstallment> | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onTogglePaid: (bill: ConsolidatedCardBill<StatementCardInstallment>) => void;
  isToggling: boolean;
}

export function CardBillDetailDialog({
  bill,
  open,
  onOpenChange,
  onTogglePaid,
  isToggling,
}: CardBillDetailDialogProps) {
  const { data: activeBill, isOpen } = useAnimatedDisclosureData(bill, open);

  const isPaid = activeBill?.status === 'paid';
  const displayAmount = activeBill
    ? isPaid
      ? activeBill.paidAmountCents
      : activeBill.totalCents
    : 0;
  const monthLabel = activeBill?.billingMonth
    ? formatLongMonthLabel(activeBill.billingMonth)
    : '';

  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      {activeBill ? (
      <DialogContent
        aria-describedby="card-bill-detail-description"
        className="flex max-h-[90dvh] flex-col overflow-hidden overflow-x-hidden overscroll-none p-0 pt-3 pb-0 md:max-w-lg md:p-0 md:pb-0"
      >
        <div className="shrink-0 touch-none select-none px-5 pb-3 md:px-6 md:pt-5">
          <DialogHeader className="mb-0 pr-9">
            <div className="flex items-center gap-2.5">
              <span
                aria-hidden="true"
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] text-white"
                style={{ backgroundColor: activeBill.cardColor }}
              >
                <CreditCard className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <DialogTitle className="truncate">Fatura {activeBill.cardName}</DialogTitle>
                <DialogDescription id="card-bill-detail-description" className="text-xs">
                  {monthLabel}
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden overscroll-y-contain touch-pan-y folga-sheet-scroll px-5 pb-4 md:px-6">
          <div className="flex min-w-0 max-w-full flex-col gap-4">
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-border bg-bg p-4">
            <div>
              <p className="text-xs text-fg-muted">
                {isPaid ? 'Valor pago (snapshot)' : 'Total previsto da fatura'}
              </p>
              <p className="font-money mt-1 text-2xl font-semibold tracking-tight text-fg">
                {formatBRL(displayAmount)}
              </p>
              {isPaid && activeBill.paidOn ? (
                <p className="font-money mt-1 text-[11px] text-fg-muted">
                  Pago em {formatShortDate(activeBill.paidOn)}
                </p>
              ) : null}
            </div>
            <Badge variant={isPaid ? 'positive' : 'warning'}>
              {isPaid ? 'Paga' : 'Aberta'}
            </Badge>
          </div>

          <div className="mt-4">
            <div className="mb-2 flex items-center justify-between">
              <h3 className="text-xs font-semibold text-fg">Parcelas nesta fatura</h3>
              <span className="font-money text-[11px] text-fg-muted">
                {activeBill.installments.length}{' '}
                {activeBill.installments.length === 1 ? 'item' : 'itens'}
              </span>
            </div>

            {activeBill.installments.length === 0 ? (
              <p className="rounded-[10px] border border-dashed border-border bg-surface-subtle/50 px-3 py-5 text-center text-xs text-fg-muted">
                Nenhuma parcela listada neste mês.
              </p>
            ) : (
              <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-surface">
                {activeBill.installments.map((inst) => (
                  <li
                    key={inst.id}
                    className="flex items-center justify-between gap-3 px-3.5 py-2.5"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-fg">{inst.description}</p>
                      <p className="font-money mt-0.5 text-[11px] text-fg-muted">
                        Parcela {String(inst.installment_number).padStart(2, '0')}/
                        {String(inst.installments_count).padStart(2, '0')}
                        {inst.purchased_on ? ` · Compra ${formatShortDate(inst.purchased_on)}` : ''}
                      </p>
                    </div>
                    <span className="font-money shrink-0 text-sm font-semibold text-fg">
                      {formatBRL(inst.amount_cents)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="flex items-start gap-2 rounded-[10px] border border-border bg-surface-subtle/70 p-3 text-xs text-fg-muted">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <p className="leading-relaxed">
              Gerencie e edite compras parceladas em{' '}
              <Link
                to="/cartoes"
                onClick={() => onOpenChange(false)}
                className="font-medium text-positive underline-offset-2 hover:underline"
              >
                Cartões &amp; Financiamentos
              </Link>
              .
            </p>
          </div>
          </div>
        </div>

        <div className="shrink-0 touch-none select-none flex items-center justify-end gap-2 border-t border-border bg-surface px-5 pt-3 pb-[calc(0.875rem+env(safe-area-inset-bottom,0px))] md:px-6 md:pb-4">
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            Fechar
          </Button>
          <Button
            variant={isPaid ? 'secondary' : 'lime'}
            disabled={isToggling}
            onClick={() => onTogglePaid(activeBill)}
          >
            {isToggling ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Atualizando...</span>
              </>
            ) : (
              <span>{isPaid ? 'Reabrir fatura' : 'Pagar fatura'}</span>
            )}
          </Button>
        </div>
      </DialogContent>
      ) : null}
    </Dialog>
  );
}
