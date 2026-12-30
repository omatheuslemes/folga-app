import * as Tabs from '@radix-ui/react-tabs';
import {
  AlertCircle,
  ArchiveRestore,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  Landmark,
  Pencil,
  Plus,
  RefreshCw,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CardFormDialog } from '@/components/cards/CardFormDialog';
import { EditCardPurchaseSheet } from '@/components/cards/EditCardPurchaseSheet';
import { useQuickAdd } from '@/components/layout/AppShell';
import { AmortizeLoanSheet } from '@/components/loans/AmortizeLoanSheet';
import { CreateLoanSheet } from '@/components/loans/CreateLoanSheet';
import { LoanDetailsDialog } from '@/components/loans/LoanDetailsDialog';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent } from '@/components/ui/Card';
import { SegmentedBar } from '@/components/ui/SegmentedBar';
import { useToast } from '@/components/ui/Toast';
import {
  useCardMonthDetails,
  useLoans,
  useToggleCardBillPaid,
  useToggleLoanInstallment,
  type CardMonthSummary,
  type DetailedCardInstallment,
  type LoanWithDetails,
} from '@/hooks/useFinanceData';
import { cn } from '@/lib/cn';
import {
  currentMonthKey,
  formatLongMonthLabel,
  formatMonthLabel,
  formatMonthShortCode,
  formatShortDate,
  shiftMonth,
  todayISODate,
} from '@/lib/dates';
import { getCategoryIcon } from '@/lib/icons';
import { formatBRL } from '@/lib/money';
import type { TableRow } from '@/types/database';

type PageTab = 'cartoes' | 'financiamentos';

function CardsSkeleton() {
  return (
    <div className="flex flex-col gap-4" aria-busy="true" aria-label="Carregando cartões">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {[1, 2, 3].map((idx) => (
          <div
            key={idx}
            className="h-36 animate-pulse rounded-2xl border border-border bg-surface p-4"
          />
        ))}
      </div>
      <div className="flex flex-col gap-2.5">
        {[1, 2, 3].map((idx) => (
          <div
            key={idx}
            className="h-18 animate-pulse rounded-2xl border border-border bg-surface p-4"
          />
        ))}
      </div>
    </div>
  );
}

function LoansSkeleton() {
  return (
    <div
      className="grid grid-cols-1 gap-4 lg:grid-cols-2"
      aria-busy="true"
      aria-label="Carregando financiamentos"
    >
      {[1, 2].map((idx) => (
        <div
          key={idx}
          className="h-52 animate-pulse rounded-2xl border border-border bg-surface p-5"
        />
      ))}
    </div>
  );
}

export function CardsLoansPage() {
  const { openQuickAdd } = useQuickAdd();
  const { showToast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const tabParam = searchParams.get('tab');
  const activeTab: PageTab = tabParam === 'financiamentos' ? 'financiamentos' : 'cartoes';

  const thisMonth = useMemo(() => currentMonthKey(), []);
  const [monthKey, setMonthKey] = useState<string>(thisMonth);
  const [selectedCardFilter, setSelectedCardFilter] = useState<string | null>(null);
  const [showArchivedCards, setShowArchivedCards] = useState(false);

  // Dialogs de cartões
  const [cardFormOpen, setCardFormOpen] = useState(false);
  const [editingCard, setEditingCard] = useState<TableRow<'cards'> | null>(null);
  const [editingInstallment, setEditingInstallment] = useState<DetailedCardInstallment | null>(
    null,
  );

  // Dialogs de financiamentos
  const [showArchivedLoans, setShowArchivedLoans] = useState(false);
  const [createLoanOpen, setCreateLoanOpen] = useState(false);
  const [amortizingLoanId, setAmortizingLoanId] = useState<string | null>(null);
  const [detailsLoanId, setDetailsLoanId] = useState<string | null>(null);

  const cardDetailsQuery = useCardMonthDetails(monthKey);
  const loansQuery = useLoans({ includeArchived: showArchivedLoans });
  const toggleBillPaid = useToggleCardBillPaid();
  const toggleLoanInst = useToggleLoanInstallment();

  const isCurrentMonth = monthKey === thisMonth;

  const cardSummaries = cardDetailsQuery.data?.cardSummaries ?? [];
  const allCards = cardDetailsQuery.data?.cards ?? [];
  const allInstallments = cardDetailsQuery.data?.installments ?? [];
  const billPayments = cardDetailsQuery.data?.billPayments ?? [];

  const archivedCardsWithoutActivity = useMemo(() => {
    const summaryIds = new Set(cardSummaries.map((s) => s.card.id));
    return allCards.filter((card) => card.is_archived && !summaryIds.has(card.id));
  }, [allCards, cardSummaries]);

  const filteredInstallments = useMemo(() => {
    if (!selectedCardFilter) {
      return allInstallments;
    }
    return allInstallments.filter((inst) => inst.card_id === selectedCardFilter);
  }, [allInstallments, selectedCardFilter]);

  const selectedCardName = useMemo(() => {
    if (!selectedCardFilter) return null;
    return allCards.find((c) => c.id === selectedCardFilter)?.name ?? null;
  }, [allCards, selectedCardFilter]);

  const editingBillPayment = useMemo(() => {
    if (!editingInstallment) return null;
    return (
      billPayments.find(
        (payment) =>
          payment.card_id === editingInstallment.card_id &&
          payment.billing_month === editingInstallment.billing_month,
      ) ?? null
    );
  }, [billPayments, editingInstallment]);

  const loans = loansQuery.data ?? [];

  const amortizingLoan = useMemo<LoanWithDetails | null>(() => {
    if (!amortizingLoanId) return null;
    return loans.find((item) => item.loan.id === amortizingLoanId) ?? null;
  }, [amortizingLoanId, loans]);

  const detailsLoan = useMemo<LoanWithDetails | null>(() => {
    if (!detailsLoanId) return null;
    return loans.find((item) => item.loan.id === detailsLoanId) ?? null;
  }, [detailsLoanId, loans]);

  const handleTabChange = (next: string) => {
    const resolved: PageTab = next === 'financiamentos' ? 'financiamentos' : 'cartoes';
    if (resolved === 'cartoes') {
      searchParams.delete('tab');
      setSearchParams(searchParams, { replace: true });
    } else {
      setSearchParams({ tab: 'financiamentos' }, { replace: true });
    }
  };

  const handleOpenCreateCard = () => {
    setEditingCard(null);
    setCardFormOpen(true);
  };

  const handleOpenEditCard = (card: TableRow<'cards'>) => {
    setEditingCard(card);
    setCardFormOpen(true);
  };

  const handleToggleBill = async (summary: CardMonthSummary) => {
    try {
      const next = await toggleBillPaid.mutateAsync({
        cardId: summary.card.id,
        billingMonth: summary.billingMonth,
        currentStatus: summary.status,
        totalCents: summary.totalCents,
      });
      showToast({
        title:
          next === 'paid'
            ? `Fatura ${summary.card.name} paga`
            : `Fatura ${summary.card.name} reaberta`,
        description:
          next === 'paid'
            ? formatBRL(summary.totalCents)
            : formatLongMonthLabel(summary.billingMonth),
        variant: 'success',
      });
    } catch (err) {
      showToast({
        title: 'Erro ao atualizar fatura',
        description: err instanceof Error ? err.message : 'Tente novamente.',
        variant: 'error',
      });
    }
  };

  const handlePayNextLoanInstallment = async (item: LoanWithDetails) => {
    const nextInst = item.summary.nextPendingInstallment;
    if (!nextInst) return;

    const shortCode = formatMonthShortCode(nextInst.due_month);
    try {
      await toggleLoanInst.mutateAsync({
        installmentId: nextInst.id,
        markPaid: true,
        paidOn: todayISODate(),
        paidAmountCents: nextInst.amount_cents,
      });
      showToast({
        title: `Parcela ${shortCode} paga`,
        description: `${item.loan.name} · ${formatBRL(nextInst.amount_cents)}`,
        variant: 'success',
      });
    } catch (err) {
      showToast({
        title: 'Erro ao pagar parcela',
        description: err instanceof Error ? err.message : 'Tente novamente.',
        variant: 'error',
      });
    }
  };

  return (
    <div className="flex flex-col gap-5">
      <header>
        <h1 className="text-2xl font-bold tracking-tight text-fg">Cartões &amp; Financiamentos</h1>
        <p className="mt-0.5 text-xs text-fg-muted">
          Gerencie faturas, compras parceladas, financiamentos ativos e amortizações extras.
        </p>
      </header>

      <Tabs.Root value={activeTab} onValueChange={handleTabChange} className="flex flex-col gap-5">
        <Tabs.List
          aria-label="Seções de cartões e financiamentos"
          className="grid w-full max-w-sm grid-cols-2 gap-1 rounded-[10px] border border-border bg-surface p-1"
        >
          <Tabs.Trigger
            value="cartoes"
            className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-[8px] border border-transparent px-3 py-2 text-xs font-medium text-fg-muted transition focus-visible:outline-2 focus-visible:outline-brand data-[state=active]:border-border data-[state=active]:bg-surface-subtle data-[state=active]:text-fg"
          >
            <CreditCard className="h-3.5 w-3.5 shrink-0" />
            <span>Cartões</span>
          </Tabs.Trigger>
          <Tabs.Trigger
            value="financiamentos"
            className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-[8px] border border-transparent px-3 py-2 text-xs font-medium text-fg-muted transition focus-visible:outline-2 focus-visible:outline-brand data-[state=active]:border-border data-[state=active]:bg-surface-subtle data-[state=active]:text-fg"
          >
            <Landmark className="h-3.5 w-3.5 shrink-0" />
            <span>Financiamentos</span>
          </Tabs.Trigger>
        </Tabs.List>

        {/* ===================== ABA CARTÕES ===================== */}
        <Tabs.Content value="cartoes" className="flex flex-col gap-5 focus:outline-none">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              {!isCurrentMonth ? (
                <Button variant="ghost" size="sm" onClick={() => setMonthKey(thisMonth)}>
                  Hoje
                </Button>
              ) : null}
              <div
                role="group"
                aria-label="Seletor de mês dos cartões"
                className="inline-flex items-center gap-1 rounded-[10px] border border-border bg-surface p-1"
              >
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8 rounded-[8px]"
                  aria-label="Mês anterior"
                  onClick={() => setMonthKey((current) => shiftMonth(current, -1))}
                >
                  <ChevronLeft className="h-4 w-4" />
                </Button>
                <span className="min-w-28 px-2 text-center text-sm font-semibold text-fg">
                  {formatMonthLabel(monthKey, 'short')}
                </span>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8 rounded-[8px]"
                  aria-label="Próximo mês"
                  onClick={() => setMonthKey((current) => shiftMonth(current, 1))}
                >
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button variant="secondary" size="sm" onClick={handleOpenCreateCard}>
                <Plus className="h-3.5 w-3.5" />
                <span>Novo cartão</span>
              </Button>
              <Button variant="lime" size="sm" onClick={() => openQuickAdd({ tab: 'card' })}>
                <Plus className="h-3.5 w-3.5" />
                <span>Nova compra</span>
              </Button>
            </div>
          </div>

          {cardDetailsQuery.isLoading ? (
            <CardsSkeleton />
          ) : cardDetailsQuery.isError ? (
            <Card>
              <CardContent className="flex flex-col items-center justify-center px-4 py-12 text-center">
                <span className="inline-flex h-11 w-11 items-center justify-center rounded-[10px] bg-danger-soft text-danger">
                  <AlertCircle className="h-5 w-5" />
                </span>
                <p className="mt-3 text-sm font-semibold text-fg">
                  Não foi possível carregar os cartões
                </p>
                <p className="mt-1 max-w-sm text-xs text-fg-muted">
                  {cardDetailsQuery.error instanceof Error
                    ? cardDetailsQuery.error.message
                    : 'Verifique sua conexão e tente novamente.'}
                </p>
                <Button
                  variant="secondary"
                  size="sm"
                  className="mt-4"
                  onClick={() => void cardDetailsQuery.refetch()}
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>Tentar novamente</span>
                </Button>
              </CardContent>
            </Card>
          ) : (
            <>
              {/* Mini-cards táteis Bento */}
              {cardSummaries.length === 0 ? (
                <Card>
                  <CardContent className="flex flex-col items-center justify-center px-4 py-12 text-center">
                    <span className="inline-flex h-11 w-11 items-center justify-center rounded-[10px] bg-surface-subtle text-fg-muted">
                      <CreditCard className="h-5 w-5" />
                    </span>
                    <p className="mt-3 text-sm font-semibold text-fg">Nenhum cartão cadastrado</p>
                    <p className="mt-1 max-w-sm text-xs leading-relaxed text-fg-muted">
                      Crie seu primeiro cartão para acompanhar compras parceladas com divisão
                      inteira de centavos e faturas mensais consolidadas.
                    </p>
                    <Button
                      variant="lime"
                      size="sm"
                      className="mt-4"
                      onClick={handleOpenCreateCard}
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>Novo cartão</span>
                    </Button>
                  </CardContent>
                </Card>
              ) : (
                <div className="flex snap-x snap-mandatory gap-3 overflow-x-auto pb-1 md:grid md:grid-cols-2 md:overflow-visible md:pb-0 lg:grid-cols-3">
                  {cardSummaries.map((summary) => {
                    const isSelected = selectedCardFilter === summary.card.id;
                    const isPaid = summary.status === 'paid';
                    const displayAmount = isPaid ? summary.paidAmountCents : summary.totalCents;

                    return (
                      <div
                        key={summary.card.id}
                        className={cn(
                          'relative flex min-w-72 shrink-0 snap-start flex-col overflow-hidden rounded-2xl border bg-surface transition md:min-w-0',
                          isSelected
                            ? 'border-brand ring-1 ring-brand'
                            : 'border-border hover:border-fg-muted/35',
                        )}
                      >
                        <div
                          aria-hidden="true"
                          className="h-2 w-full"
                          style={{ backgroundColor: summary.card.color }}
                        />

                        <div className="flex flex-1 flex-col gap-3 p-4">
                          <div className="flex items-start justify-between gap-2">
                            <button
                              type="button"
                              aria-pressed={isSelected}
                              onClick={() =>
                                setSelectedCardFilter((current) =>
                                  current === summary.card.id ? null : summary.card.id,
                                )
                              }
                              className="min-w-0 flex-1 cursor-pointer text-left focus-visible:outline-2 focus-visible:outline-brand"
                            >
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="truncate text-sm font-semibold text-fg">
                                  {summary.card.name}
                                </span>
                                {summary.card.is_archived ? (
                                  <Badge variant="neutral">Arquivado</Badge>
                                ) : null}
                              </div>
                              <p className="font-money mt-2 text-2xl font-semibold tracking-tight text-fg">
                                {formatBRL(displayAmount)}
                              </p>
                              <p className="font-money mt-0.5 text-[11px] text-fg-muted">
                                {summary.purchasesCount === 0
                                  ? 'Sem compras neste mês'
                                  : `${summary.purchasesCount} ${summary.purchasesCount === 1 ? 'compra' : 'compras'} no mês`}
                                {isPaid && summary.paidOn
                                  ? ` · Paga ${formatShortDate(summary.paidOn)}`
                                  : ''}
                              </p>
                            </button>

                            <Badge variant={isPaid ? 'positive' : 'warning'}>
                              {isPaid ? 'Paga' : 'Aberta'}
                            </Badge>
                          </div>

                          <div className="mt-auto flex items-center justify-between gap-2 border-t border-border pt-2.5">
                            <Button
                              variant={isPaid ? 'secondary' : 'primary'}
                              size="sm"
                              disabled={
                                toggleBillPaid.isPending || (!isPaid && summary.totalCents <= 0)
                              }
                              onClick={() => void handleToggleBill(summary)}
                            >
                              {isPaid ? 'Reabrir' : 'Pagar'}
                            </Button>

                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8 rounded-[8px]"
                              aria-label={`Editar cartão ${summary.card.name}`}
                              onClick={() => handleOpenEditCard(summary.card)}
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Cartões arquivados sem atividade no mês */}
              {archivedCardsWithoutActivity.length > 0 ? (
                <div className="flex flex-col gap-2">
                  <button
                    type="button"
                    onClick={() => setShowArchivedCards((v) => !v)}
                    className="self-start cursor-pointer text-xs font-medium text-fg-muted hover:text-fg"
                  >
                    {showArchivedCards
                      ? 'Ocultar cartões arquivados'
                      : `Mostrar cartões arquivados (${archivedCardsWithoutActivity.length})`}
                  </button>
                  {showArchivedCards ? (
                    <div className="flex flex-wrap gap-2">
                      {archivedCardsWithoutActivity.map((card) => (
                        <button
                          key={card.id}
                          type="button"
                          onClick={() => handleOpenEditCard(card)}
                          className="inline-flex cursor-pointer items-center gap-2 rounded-[10px] border border-border bg-surface px-3 py-1.5 text-xs text-fg-muted transition hover:text-fg"
                        >
                          <span
                            aria-hidden="true"
                            className="h-2.5 w-2.5 rounded-full"
                            style={{ backgroundColor: card.color }}
                          />
                          <span>{card.name}</span>
                          <ArchiveRestore className="h-3.5 w-3.5" />
                        </button>
                      ))}
                    </div>
                  ) : null}
                </div>
              ) : null}

              {/* Lista de compras parceladas do mês */}
              <section className="flex flex-col gap-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-semibold text-fg">
                      Compras em {formatLongMonthLabel(monthKey)}
                    </h2>
                    <p className="text-xs text-fg-muted">
                      {selectedCardName
                        ? `Filtrando pelo cartão ${selectedCardName}. Toque em uma compra para editar.`
                        : 'Toque em uma compra para editar descrição, categoria ou ajustar a parcela.'}
                    </p>
                  </div>
                  {selectedCardFilter ? (
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => setSelectedCardFilter(null)}
                    >
                      Limpar filtro
                    </Button>
                  ) : null}
                </div>

                {filteredInstallments.length === 0 ? (
                  <Card>
                    <CardContent className="flex flex-col items-center justify-center px-4 py-10 text-center">
                      <p className="text-sm font-medium text-fg">
                        {selectedCardName
                          ? `Sem compras em ${selectedCardName} neste mês`
                          : 'Nenhuma compra parcelada neste mês'}
                      </p>
                      <p className="mt-1 max-w-sm text-xs text-fg-muted">
                        Use o botão &ldquo;+ Nova compra&rdquo; para lançar compras à vista ou
                        parceladas no cartão.
                      </p>
                      <Button
                        variant="lime"
                        size="sm"
                        className="mt-4"
                        onClick={() => openQuickAdd({ tab: 'card' })}
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>Nova compra</span>
                      </Button>
                    </CardContent>
                  </Card>
                ) : (
                  <ul
                    className="flex flex-col gap-2"
                    aria-label="Compras parceladas da fatura"
                  >
                    {filteredInstallments.map((inst) => {
                      const counter = `${String(inst.installment_number).padStart(2, '0')}/${String(inst.installments_count).padStart(2, '0')}`;
                      const Icon = getCategoryIcon(inst.category?.icon);

                      return (
                        <li key={inst.id}>
                          <button
                            type="button"
                            onClick={() => setEditingInstallment(inst)}
                            className="flex w-full cursor-pointer items-center justify-between gap-3 rounded-2xl border border-border bg-surface px-4 py-3 text-left transition hover:border-fg-muted/35 focus-visible:outline-2 focus-visible:outline-brand"
                          >
                            <div className="flex min-w-0 flex-1 items-center gap-3">
                              <span
                                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-surface-subtle text-fg-muted"
                                style={
                                  inst.category?.color
                                    ? { color: inst.category.color }
                                    : undefined
                                }
                              >
                                <Icon className="h-4 w-4" />
                              </span>
                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <p className="truncate text-sm font-medium text-fg">
                                    {inst.description}
                                  </p>
                                  <Badge variant="neutral" className="font-money">
                                    {counter}
                                  </Badge>
                                  {inst.is_override ? (
                                    <Badge variant="warning">Ajustada</Badge>
                                  ) : null}
                                </div>
                                <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-fg-muted">
                                  {inst.card ? (
                                    <span className="inline-flex items-center gap-1">
                                      <span
                                        aria-hidden="true"
                                        className="h-2 w-2 rounded-full"
                                        style={{ backgroundColor: inst.card.color }}
                                      />
                                      <span>{inst.card.name}</span>
                                    </span>
                                  ) : null}
                                  {inst.category?.name ? <span>· {inst.category.name}</span> : null}
                                  <span className="font-money">
                                    · Total {formatBRL(inst.total_cents)}
                                  </span>
                                </div>
                              </div>
                            </div>

                            <span className="font-money shrink-0 text-sm font-semibold text-fg sm:text-base">
                              {formatBRL(inst.amount_cents)}
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>
            </>
          )}
        </Tabs.Content>

        {/* ===================== ABA FINANCIAMENTOS ===================== */}
        <Tabs.Content value="financiamentos" className="flex flex-col gap-5 focus:outline-none">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-fg-muted">
              <input
                type="checkbox"
                checked={showArchivedLoans}
                onChange={(e) => setShowArchivedLoans(e.target.checked)}
                className="h-4 w-4 rounded border-border accent-[#163300]"
              />
              <span>Mostrar arquivados</span>
            </label>

            <Button variant="lime" size="sm" onClick={() => setCreateLoanOpen(true)}>
              <Plus className="h-3.5 w-3.5" />
              <span>Novo financiamento</span>
            </Button>
          </div>

          {loansQuery.isLoading ? (
            <LoansSkeleton />
          ) : loansQuery.isError ? (
            <Card>
              <CardContent className="flex flex-col items-center justify-center px-4 py-12 text-center">
                <span className="inline-flex h-11 w-11 items-center justify-center rounded-[10px] bg-danger-soft text-danger">
                  <AlertCircle className="h-5 w-5" />
                </span>
                <p className="mt-3 text-sm font-semibold text-fg">
                  Não foi possível carregar os financiamentos
                </p>
                <p className="mt-1 max-w-sm text-xs text-fg-muted">
                  {loansQuery.error instanceof Error
                    ? loansQuery.error.message
                    : 'Verifique sua conexão e tente novamente.'}
                </p>
                <Button
                  variant="secondary"
                  size="sm"
                  className="mt-4"
                  onClick={() => void loansQuery.refetch()}
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>Tentar novamente</span>
                </Button>
              </CardContent>
            </Card>
          ) : loans.length === 0 ? (
            <Card>
              <CardContent className="flex flex-col items-center justify-center px-4 py-12 text-center">
                <span className="inline-flex h-11 w-11 items-center justify-center rounded-[10px] bg-surface-subtle text-fg-muted">
                  <Landmark className="h-5 w-5" />
                </span>
                <p className="mt-3 text-sm font-semibold text-fg">Nenhum financiamento cadastrado</p>
                <p className="mt-1 max-w-sm text-xs leading-relaxed text-fg-muted">
                  Acompanhe parcelas pagas, amortizações extras e saldo restante estimado — parcelas
                  anteriores ao app não descontam do seu Saldo atual.
                </p>
                <Button
                  variant="lime"
                  size="sm"
                  className="mt-4"
                  onClick={() => setCreateLoanOpen(true)}
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Novo financiamento</span>
                </Button>
              </CardContent>
            </Card>
          ) : (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {loans.map((item) => {
                const { loan, summary, category } = item;
                const nextPending = summary.nextPendingInstallment;
                const isArchived = loan.status === 'archived';
                const isSettled = summary.pendingCount === 0;
                const nextShortCode = nextPending
                  ? formatMonthShortCode(nextPending.due_month)
                  : null;

                return (
                  <Card key={loan.id} className="flex flex-col justify-between">
                    <CardContent className="flex flex-1 flex-col gap-4 p-5">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <h2 className="truncate text-base font-semibold text-fg">
                              {loan.name}
                            </h2>
                            <Badge
                              variant={isArchived ? 'neutral' : isSettled ? 'positive' : 'warning'}
                            >
                              {isArchived ? 'Arquivado' : isSettled ? 'Quitado' : 'Ativo'}
                            </Badge>
                          </div>
                          <p className="mt-0.5 text-xs text-fg-muted">
                            {category?.name ?? 'Financiamento'}
                            {loan.due_day ? ` · Vence dia ${loan.due_day}` : ''}
                          </p>
                        </div>
                        <span className="font-money shrink-0 rounded-[10px] border border-border bg-surface-subtle px-2.5 py-1 text-xs font-semibold text-fg">
                          {String(summary.totalSettledCount).padStart(2, '0')}/
                          {String(summary.totalInstallments).padStart(2, '0')}
                        </span>
                      </div>

                      <div className="flex flex-col gap-2">
                        <SegmentedBar
                          total={summary.totalInstallments}
                          filled={summary.preexistingCount + summary.paidInAppCount}
                          amortized={summary.amortizedCount}
                          label={`Progresso de ${loan.name}`}
                        />
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-fg-muted">
                          <span className="inline-flex items-center gap-1">
                            <span
                              aria-hidden="true"
                              className="h-2 w-2 rounded-full bg-[#163300] dark:bg-[#2E7D45]"
                            />
                            Quitadas:{' '}
                            <span className="font-money font-medium text-fg">
                              {summary.preexistingCount + summary.paidInAppCount}
                            </span>
                          </span>
                          {summary.amortizedCount > 0 ? (
                            <span className="inline-flex items-center gap-1">
                              <span
                                aria-hidden="true"
                                className="h-2 w-2 rounded-full bg-[#9FE870]"
                              />
                              Amortizadas:{' '}
                              <span className="font-money font-medium text-fg">
                                {summary.amortizedCount}
                              </span>
                            </span>
                          ) : null}
                          <span className="font-money ml-auto font-medium text-fg">
                            {summary.progressPercent}%
                          </span>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-3 rounded-2xl border border-border bg-bg p-3">
                        <div>
                          <p className="text-[11px] text-fg-muted">Parcela atual</p>
                          <p className="font-money mt-0.5 text-sm font-semibold text-fg sm:text-base">
                            {formatBRL(loan.installment_amount_cents)}
                          </p>
                        </div>
                        <div>
                          <p className="text-[11px] text-fg-muted">Saldo restante estimado</p>
                          <p className="font-money mt-0.5 text-sm font-semibold text-fg sm:text-base">
                            {formatBRL(summary.remainingBalanceEstimateCents)}
                          </p>
                        </div>
                      </div>

                      {nextPending && nextShortCode && !isArchived ? (
                        <div className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-border bg-surface-subtle/60 px-3 py-2.5">
                          <div className="text-xs">
                            <p className="font-medium text-fg">
                              Próxima parcela:{' '}
                              <span className="font-money">
                                {String(nextPending.installment_number).padStart(2, '0')}/
                                {String(summary.totalInstallments).padStart(2, '0')} ({nextShortCode})
                              </span>
                            </p>
                            <p className="font-money text-[11px] text-fg-muted">
                              {formatBRL(nextPending.amount_cents)}
                            </p>
                          </div>
                          <Button
                            variant="primary"
                            size="sm"
                            disabled={toggleLoanInst.isPending}
                            onClick={() => void handlePayNextLoanInstallment(item)}
                          >
                            Pagar parcela {nextShortCode}
                          </Button>
                        </div>
                      ) : null}

                      <div className="mt-auto flex flex-wrap items-center gap-2 border-t border-border pt-3">
                        {!isSettled && !isArchived ? (
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => setAmortizingLoanId(loan.id)}
                          >
                            Amortizar
                          </Button>
                        ) : null}
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setDetailsLoanId(loan.id)}
                        >
                          Detalhes
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </Tabs.Content>
      </Tabs.Root>

      {/* Modais de Cartões */}
      <CardFormDialog open={cardFormOpen} onOpenChange={setCardFormOpen} card={editingCard} />

      <EditCardPurchaseSheet
        installment={editingInstallment}
        billPayment={editingBillPayment}
        open={editingInstallment !== null}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) {
            setEditingInstallment(null);
          }
        }}
      />

      {/* Modais de Financiamentos */}
      <CreateLoanSheet open={createLoanOpen} onOpenChange={setCreateLoanOpen} />

      <AmortizeLoanSheet
        item={amortizingLoan}
        open={amortizingLoan !== null}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) {
            setAmortizingLoanId(null);
          }
        }}
      />

      <LoanDetailsDialog
        item={detailsLoan}
        open={detailsLoan !== null}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) {
            setDetailsLoanId(null);
          }
        }}
      />
    </div>
  );
}
