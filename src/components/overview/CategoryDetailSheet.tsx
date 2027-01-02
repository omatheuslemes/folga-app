import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  ChevronRight,
  CreditCard,
  Landmark,
  ReceiptText,
  TrendingDown,
} from 'lucide-react';
import {
  EditCardPurchaseSheet,
  type EditableCardBillPayment,
  type EditableCardInstallment,
} from '@/components/cards/EditCardPurchaseSheet';
import { EditTransactionSheet } from '@/components/statement/EditTransactionSheet';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/Dialog';
import { useAnimatedDisclosureData } from '@/hooks/useAnimatedDisclosureData';
import type {
  MonthStatementData,
  StatementCardInstallment,
  StatementTransaction,
} from '@/hooks/useFinanceData';
import { formatMonthLabel } from '@/lib/dates';
import { getCategoryIcon } from '@/lib/icons';
import { formatBRL } from '@/lib/money';
import {
  getCategoryItemsForMonth,
  LOAN_AMORTIZATION_KEY,
  type CategoryFilterTarget,
} from '@/lib/overview';
import type { CardBillStatus } from '@/types/database';

export interface CategoryDetailSheetCategory {
  name: string;
  color: string;
  icon: string;
  filterTarget: CategoryFilterTarget;
}

export interface CategoryDetailSheetProps {
  category: CategoryDetailSheetCategory | null;
  monthKey: string;
  statement: MonthStatementData | undefined;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

interface EnrichedStatementCardInstallment extends StatementCardInstallment {
  cardName: string;
  cardColor: string;
  billStatus: CardBillStatus;
  billPaidAmountCents: number;
}

interface EditingCardState {
  installment: EditableCardInstallment;
  billPayment: EditableCardBillPayment | null;
}

export function CategoryDetailSheet({
  category,
  monthKey,
  statement,
  open,
  onOpenChange,
}: CategoryDetailSheetProps) {
  const navigate = useNavigate();

  const [editingTx, setEditingTx] = useState<StatementTransaction | null>(null);
  const [editingCard, setEditingCard] = useState<EditingCardState | null>(null);

  const { data: activeCategory, isOpen } = useAnimatedDisclosureData(category, open);

  const enrichedCardInstallments = useMemo<EnrichedStatementCardInstallment[]>(() => {
    if (!statement) return [];
    return statement.cardBills.flatMap((bill) =>
      bill.installments.map((inst) => ({
        ...inst,
        cardName: bill.cardName,
        cardColor: bill.cardColor,
        billStatus: bill.status,
        billPaidAmountCents: bill.paidAmountCents,
      })),
    );
  }, [statement]);

  const detail = useMemo(() => {
    if (!activeCategory || !statement) {
      return { items: [], totalCents: 0, count: 0 };
    }
    return getCategoryItemsForMonth({
      transactions: statement.transactions,
      cardInstallments: enrichedCardInstallments,
      loanInstallments: statement.loanInstallments,
      loanExtraPayments: statement.loanExtraPayments,
      target: activeCategory.filterTarget,
    });
  }, [activeCategory, enrichedCardInstallments, statement]);

  const CategoryIcon = activeCategory ? getCategoryIcon(activeCategory.icon) : ReceiptText;
  const shortMonth = formatMonthLabel(monthKey, 'short');
  const countLabel =
    detail.count === 1 ? '1 lançamento' : `${detail.count} lançamentos`;

  const statementLink = (() => {
    if (!activeCategory) return null;
    if (activeCategory.filterTarget.kind === 'uncategorized') {
      return `/extrato?mes=${monthKey}&categoria=sem-categoria`;
    }
    if (
      activeCategory.filterTarget.kind === 'category' &&
      activeCategory.filterTarget.categoryId !== LOAN_AMORTIZATION_KEY
    ) {
      return `/extrato?mes=${monthKey}&categoria=${encodeURIComponent(activeCategory.filterTarget.categoryId)}`;
    }
    return null;
  })();

  const handleOpenCardPurchase = (inst: EnrichedStatementCardInstallment) => {
    setEditingCard({
      installment: {
        id: inst.id,
        purchase_id: inst.purchase_id,
        card_id: inst.card_id,
        billing_month: inst.billing_month,
        description: inst.description,
        category_id: inst.category_id,
        amount_cents: inst.amount_cents,
        installment_number: inst.installment_number,
        installments_count: inst.installments_count,
        purchased_on: inst.purchased_on ?? inst.billing_month,
        total_cents: inst.total_cents,
        is_override: inst.is_override,
        card: { name: inst.cardName },
      },
      billPayment:
        inst.billStatus === 'paid'
          ? {
              status: 'paid',
              paid_amount_cents: inst.billPaidAmountCents,
            }
          : null,
    });
  };

  return (
    <>
      <Dialog open={isOpen} onOpenChange={onOpenChange}>
        {activeCategory ? (
        <DialogContent
          aria-describedby="category-detail-description"
          className="flex max-h-[90dvh] flex-col overflow-hidden overflow-x-hidden overscroll-none p-0 pt-3 pb-0 md:max-w-lg md:p-0 md:pb-0"
        >
          {/* Cabeçalho fixo */}
          <div className="shrink-0 touch-none select-none border-b border-border px-5 pb-3.5 md:px-6 md:pt-5">
            <DialogHeader className="mb-0 pr-9">
              <div className="flex items-center gap-2.5">
                <span
                  aria-hidden="true"
                  className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-surface-subtle"
                  style={{ color: activeCategory.color }}
                >
                  <CategoryIcon className="h-4.5 w-4.5" />
                </span>
                <div className="min-w-0 flex-1">
                  <DialogTitle className="truncate">{activeCategory.name}</DialogTitle>
                  <DialogDescription
                    id="category-detail-description"
                    className="font-money text-xs"
                  >
                    {shortMonth} · {countLabel}
                  </DialogDescription>
                </div>
              </div>
            </DialogHeader>

            <div className="mt-3 flex items-baseline justify-between gap-2 rounded-[12px] bg-bg px-3.5 py-2.5">
              <span className="text-xs font-medium text-fg-muted">Total no mês</span>
              <span className="font-money text-lg font-semibold tracking-tight text-fg">
                {formatBRL(detail.totalCents)}
              </span>
            </div>
          </div>

          {/* Miolo rolável apenas na vertical */}
          <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden overscroll-y-contain touch-pan-y folga-sheet-scroll px-5 py-3.5 md:px-6">
            {detail.items.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-surface-subtle/50 px-4 py-10 text-center">
                <span className="inline-flex h-10 w-10 items-center justify-center rounded-[10px] bg-surface-subtle text-fg-muted">
                  <ReceiptText className="h-5 w-5" />
                </span>
                <p className="mt-3 text-sm font-medium text-fg">
                  Nenhum lançamento nesta categoria
                </p>
                <p className="mt-1 max-w-xs text-xs text-fg-muted">
                  Os itens podem ter sido reclassificados ou removidos neste mês.
                </p>
              </div>
            ) : (
              <ul className="flex flex-col gap-2" aria-label={`Lançamentos de ${activeCategory.name}`}>
                {detail.items.map((item) => {
                  const isCard = item.source === 'card_installment';
                  const isLoan = item.source === 'loan_installment';
                  const isAmortization = item.source === 'loan_extra_payment';

                  const cardCounter = isCard
                    ? `${String(item.original.installment_number).padStart(2, '0')}/${String(item.original.installments_count).padStart(2, '0')}`
                    : null;

                  const handleClick = () => {
                    if (item.source === 'transaction') {
                      setEditingTx(item.original);
                      return;
                    }
                    if (item.source === 'card_installment') {
                      handleOpenCardPurchase(item.original);
                      return;
                    }
                    onOpenChange(false);
                    navigate('/cartoes?tab=financiamentos');
                  };

                  return (
                    <li key={item.id}>
                      <button
                        type="button"
                        onClick={handleClick}
                        className="relative flex w-full cursor-pointer items-center justify-between gap-2.5 overflow-hidden rounded-2xl border border-border bg-bg py-2.5 pr-3 pl-3.5 text-left transition hover:border-fg-muted/35 hover:bg-surface-subtle/50 active:bg-surface-subtle focus-visible:outline-2 focus-visible:outline-brand"
                      >
                        {isCard && item.accentColor ? (
                          <span
                            aria-hidden="true"
                            className="absolute inset-y-0 left-0 w-1"
                            style={{ backgroundColor: item.accentColor }}
                          />
                        ) : null}

                        <div className="flex min-w-0 flex-1 items-center gap-2.5">
                          <span
                            aria-hidden="true"
                            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-surface text-fg-muted"
                            style={
                              isCard && item.accentColor
                                ? { backgroundColor: item.accentColor, color: '#FFFFFF' }
                                : !isCard && !isAmortization
                                  ? { color: activeCategory.color }
                                  : undefined
                            }
                          >
                            {isCard ? (
                              <CreditCard className="h-4 w-4" />
                            ) : isLoan ? (
                              <Landmark className="h-4 w-4" />
                            ) : isAmortization ? (
                              <TrendingDown className="h-4 w-4 text-danger" />
                            ) : (
                              <CategoryIcon className="h-4 w-4" />
                            )}
                          </span>

                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-medium text-fg">{item.title}</p>
                            <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                              <span className="font-money text-[11px] text-fg-muted">
                                {item.dateLabel}
                              </span>

                              {isCard ? (
                                <>
                                  <Badge variant="neutral" className="px-1.5 py-0 text-[10px]">
                                    Cartão
                                  </Badge>
                                  {cardCounter ? (
                                    <Badge
                                      variant="neutral"
                                      className="font-money px-1.5 py-0 text-[10px]"
                                    >
                                      {cardCounter}
                                    </Badge>
                                  ) : null}
                                  <span className="truncate text-[11px] text-fg-muted">
                                    {item.original.cardName}
                                  </span>
                                </>
                              ) : item.subtitle ? (
                                <Badge
                                  variant="neutral"
                                  className={
                                    isLoan
                                      ? 'font-money px-1.5 py-0 text-[10px]'
                                      : 'px-1.5 py-0 text-[10px]'
                                  }
                                >
                                  {item.subtitle}
                                </Badge>
                              ) : null}

                              {item.status === 'pending' ? (
                                <Badge variant="warning" className="px-1.5 py-0 text-[10px]">
                                  Pendente
                                </Badge>
                              ) : null}
                            </div>
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-1.5">
                          <span className="font-money text-sm font-semibold text-fg">
                            {formatBRL(item.amountCents)}
                          </span>
                          <ChevronRight className="h-4 w-4 text-fg-muted" />
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {/* Rodapé fixo */}
          <div className="shrink-0 touch-none select-none flex items-center justify-between gap-2 border-t border-border bg-surface px-5 pt-3 pb-[calc(0.875rem+env(safe-area-inset-bottom,0px))] md:px-6 md:pb-4">
            <div>
              {statementLink ? (
                <Button
                  variant="ghost"
                  size="sm"
                  className="px-2 text-positive hover:text-positive"
                  onClick={() => {
                    onOpenChange(false);
                    navigate(statementLink);
                  }}
                >
                  <span>Ver no Extrato</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Button>
              ) : null}
            </div>
            <Button variant="secondary" onClick={() => onOpenChange(false)}>
              Fechar
            </Button>
          </div>
        </DialogContent>
        ) : null}
      </Dialog>

      <EditTransactionSheet
        transaction={editingTx}
        open={editingTx !== null}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) {
            setEditingTx(null);
          }
        }}
      />

      <EditCardPurchaseSheet
        installment={editingCard?.installment ?? null}
        billPayment={editingCard?.billPayment ?? null}
        open={editingCard !== null}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) {
            setEditingCard(null);
          }
        }}
      />
    </>
  );
}
