import * as Tabs from '@radix-ui/react-tabs';
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  Loader2,
  Plus,
} from 'lucide-react';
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
import {
  useCardBillPaymentStatus,
  useCards,
  useCategories,
  useCreateCard,
  useCreateCardPurchase,
  useCreateTransaction,
  useUserSettings,
} from '@/hooks/useFinanceData';
import { cn } from '@/lib/cn';
import { currentMonthKey, formatMonthLabel, shiftMonth, todayISODate } from '@/lib/dates';
import { getCategoryIcon } from '@/lib/icons';
import { formatBRL, parseBRLToCents, splitInstallments } from '@/lib/money';
import type { CardPurchaseInputMode, TransactionStatus } from '@/types/database';

export type QuickAddTab = 'expense' | 'income' | 'card';

export interface QuickAddSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialTab?: QuickAddTab;
  initialDate?: string;
}

const CARD_COLOR_SWATCHES = [
  { hex: '#163300', label: 'Pinho' },
  { hex: '#7C3AED', label: 'Violeta' },
  { hex: '#EA580C', label: 'Laranja' },
  { hex: '#0F766E', label: 'Petróleo' },
  { hex: '#1D4ED8', label: 'Azul' },
  { hex: '#BE123C', label: 'Carmim' },
  { hex: '#A16207', label: 'Ouro' },
  { hex: '#334155', label: 'Grafite' },
] as const;

const INSTALLMENT_PRESETS = [1, 2, 3, 4, 6, 10, 12] as const;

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

export function QuickAddSheet({
  open,
  onOpenChange,
  initialTab = 'expense',
  initialDate,
}: QuickAddSheetProps) {
  const { showToast } = useToast();
  const { data: settings } = useUserSettings();
  const { data: expenseCategories = [], isLoading: loadingExpenseCats } = useCategories('expense');
  const { data: incomeCategories = [], isLoading: loadingIncomeCats } = useCategories('income');
  const { data: cards = [], isLoading: loadingCards } = useCards();

  const createTransaction = useCreateTransaction();
  const createCardPurchase = useCreateCardPurchase();
  const createCard = useCreateCard();

  const thisMonth = useMemo(() => currentMonthKey(), []);
  const nextMonth = useMemo(() => shiftMonth(thisMonth, 1), [thisMonth]);

  const amountInputRef = useRef<HTMLInputElement | null>(null);
  const wasOpenRef = useRef(false);

  const [draftId, setDraftId] = useState<string>(() => createDraftId());
  const [tab, setTab] = useState<QuickAddTab>(initialTab);

  // Campos compartilhados
  const [amountText, setAmountText] = useState('');
  const [description, setDescription] = useState('');
  const [entryDate, setEntryDate] = useState<string>(() => initialDate ?? todayISODate());
  const [showNotes, setShowNotes] = useState(false);
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  // Campos de saída / entrada
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(null);
  const [txStatus, setTxStatus] = useState<TransactionStatus>('paid');

  // Campos de cartão
  const [selectedCardId, setSelectedCardId] = useState<string | null>(null);
  const [inputMode, setInputMode] = useState<CardPurchaseInputMode>('total');
  const [installmentsInput, setInstallmentsInput] = useState<string>('1');
  const [startMonth, setStartMonth] = useState<string>(thisMonth);
  const [startMonthTouched, setStartMonthTouched] = useState(false);

  // Micro-cadastro inline de cartão
  const [addingCard, setAddingCard] = useState(false);
  const [newCardName, setNewCardName] = useState('');
  const [newCardColor, setNewCardColor] = useState<string>(CARD_COLOR_SWATCHES[0].hex);
  const [newCardError, setNewCardError] = useState<string | null>(null);

  const defaultCardStartMonth =
    settings?.default_card_start_mode === 'next' ? nextMonth : thisMonth;

  // Reset limpo ao abrir o sheet
  useEffect(() => {
    if (open && !wasOpenRef.current) {
      setDraftId(createDraftId());
      setTab(initialTab);
      setAmountText('');
      setDescription('');
      setEntryDate(initialDate ?? todayISODate());
      setShowNotes(false);
      setNotes('');
      setFormError(null);
      setSelectedCategoryId(null);
      setTxStatus('paid');
      setInputMode('total');
      setInstallmentsInput('1');
      setStartMonth(defaultCardStartMonth);
      setStartMonthTouched(false);
      setAddingCard(false);
      setNewCardName('');
      setNewCardError(null);

      window.setTimeout(() => {
        amountInputRef.current?.focus();
      }, 60);
    }
    wasOpenRef.current = open;
  }, [defaultCardStartMonth, initialDate, initialTab, open]);

  // Aplica preferência de mês inicial se o usuário ainda não tocou no seletor
  useEffect(() => {
    if (open && !startMonthTouched) {
      setStartMonth(defaultCardStartMonth);
    }
  }, [defaultCardStartMonth, open, startMonthTouched]);

  // Categorias filtradas pela aba atual (Cartão usa categorias de saída)
  const activeCategories = tab === 'income' ? incomeCategories : expenseCategories;
  const loadingCategories = tab === 'income' ? loadingIncomeCats : loadingExpenseCats;

  // Pré-seleciona a primeira categoria se nenhuma estiver selecionada ou se mudou de tipo
  useEffect(() => {
    if (!open || activeCategories.length === 0) return;
    const exists = activeCategories.some((cat) => cat.id === selectedCategoryId);
    if (!exists) {
      const first = activeCategories[0];
      if (first) {
        setSelectedCategoryId(first.id);
      }
    }
  }, [activeCategories, open, selectedCategoryId]);

  // Pré-seleciona o primeiro cartão disponível
  useEffect(() => {
    if (!open) return;
    if (cards.length === 0) {
      if (selectedCardId !== null) {
        setSelectedCardId(null);
      }
      return;
    }
    const exists = cards.some((card) => card.id === selectedCardId);
    if (!exists) {
      const first = cards[0];
      if (first) {
        setSelectedCardId(first.id);
      }
    }
  }, [cards, open, selectedCardId]);

  const parsedAmountCents = useMemo(() => {
    const parsed = parseBRLToCents(amountText);
    if (parsed === null || parsed < 0) return null;
    return parsed;
  }, [amountText]);

  const installmentsCount = useMemo(() => {
    const cleaned = installmentsInput.trim();
    if (!/^\d+$/.test(cleaned)) return 1;
    const numeric = Number(cleaned);
    if (!Number.isInteger(numeric) || numeric < 1) return 1;
    if (numeric > 24) return 24;
    return numeric;
  }, [installmentsInput]);

  // Blindagem de fatura já paga
  const { data: selectedBillPayment } = useCardBillPaymentStatus(
    open && tab === 'card' ? selectedCardId : null,
    startMonth,
  );
  const isStartMonthPaid = selectedBillPayment?.status === 'paid';

  // Prévia matemática de parcelamento
  const installmentPreview = useMemo(() => {
    if (parsedAmountCents === null || parsedAmountCents <= 0) {
      return null;
    }
    if (inputMode === 'total') {
      if (parsedAmountCents < installmentsCount) {
        return { error: 'O valor total precisa ser maior ou igual ao número de parcelas.' as const };
      }
      const parts = splitInstallments(parsedAmountCents, installmentsCount);
      const firstPart = parts[0] ?? 0;
      const regularPart = parts[1] ?? firstPart;
      const hasRemainder = firstPart !== regularPart;
      return {
        error: null,
        totalCents: parsedAmountCents,
        firstPart,
        regularPart,
        hasRemainder,
      };
    }

    const totalCents = parsedAmountCents * installmentsCount;
    return {
      error: null,
      totalCents,
      firstPart: parsedAmountCents,
      regularPart: parsedAmountCents,
      hasRemainder: false,
    };
  }, [inputMode, installmentsCount, parsedAmountCents]);

  const handleTabChange = (next: string) => {
    if (next !== 'expense' && next !== 'income' && next !== 'card') return;
    setTab(next);
    setFormError(null);
    setSelectedCategoryId(null);
    if (next === 'expense' || next === 'income') {
      setTxStatus('paid');
    }
    window.setTimeout(() => {
      amountInputRef.current?.focus();
    }, 30);
  };

  const handleCreateInlineCard = async () => {
    setNewCardError(null);
    const trimmed = newCardName.trim();
    if (trimmed.length === 0) {
      setNewCardError('Informe o nome do cartão.');
      return;
    }

    try {
      const created = await createCard.mutateAsync({
        name: trimmed,
        color: newCardColor,
      });
      setSelectedCardId(created.id);
      setAddingCard(false);
      setNewCardName('');
      showToast({
        title: `Cartão ${created.name} criado`,
        variant: 'success',
      });
    } catch (err) {
      setNewCardError(err instanceof Error ? err.message : 'Não foi possível criar o cartão.');
    }
  };

  const isSaving = createTransaction.isPending || createCardPurchase.isPending;
  const showInlineCardForm = cards.length === 0 || addingCard;

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError(null);

    if (parsedAmountCents === null || parsedAmountCents <= 0) {
      setFormError('Informe um valor maior que R$ 0,00.');
      amountInputRef.current?.focus();
      return;
    }

    const trimmedDescription = description.trim();
    if (trimmedDescription.length === 0) {
      setFormError(
        tab === 'card'
          ? 'Informe uma descrição para a compra.'
          : 'Informe uma descrição curta.',
      );
      return;
    }

    if (!/^\d{4}-\d{2}-\d{2}$/.test(entryDate)) {
      setFormError('Informe uma data válida.');
      return;
    }

    try {
      if (tab === 'expense' || tab === 'income') {
        await createTransaction.mutateAsync({
          id: draftId,
          kind: tab,
          title: trimmedDescription,
          amountCents: parsedAmountCents,
          categoryId: selectedCategoryId,
          occurredOn: entryDate,
          status: txStatus,
          notes: showNotes ? notes : null,
        });

        showToast({
          title: tab === 'expense' ? 'Saída salva' : 'Entrada salva',
          description: `${trimmedDescription} · ${formatBRL(parsedAmountCents)}`,
          variant: 'success',
        });
      } else {
        if (!selectedCardId) {
          setFormError('Selecione ou crie um cartão antes de lançar a compra.');
          return;
        }
        if (installmentsCount < 1 || installmentsCount > 24) {
          setFormError('O número de parcelas deve ficar entre 1 e 24.');
          return;
        }
        if (inputMode === 'total' && parsedAmountCents < installmentsCount) {
          setFormError('O valor total precisa ser maior ou igual ao número de parcelas.');
          return;
        }

        await createCardPurchase.mutateAsync({
          purchaseId: draftId,
          cardId: selectedCardId,
          categoryId: selectedCategoryId,
          description: trimmedDescription,
          inputMode,
          amountCents: parsedAmountCents,
          installmentsCount,
          startMonth,
          purchasedOn: entryDate,
          notes: showNotes ? notes : null,
        });

        const totalCents =
          inputMode === 'total' ? parsedAmountCents : parsedAmountCents * installmentsCount;
        const selectedCard = cards.find((c) => c.id === selectedCardId);
        showToast({
          title: 'Compra lançada no cartão',
          description: `${trimmedDescription} · ${installmentsCount}x (${formatBRL(totalCents)})${selectedCard ? ` · ${selectedCard.name}` : ''}`,
          variant: 'success',
        });
      }

      setDraftId(createDraftId());
      onOpenChange(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Não foi possível salvar o lançamento.');
    }
  };

  const submitLabel =
    tab === 'expense'
      ? 'Salvar saída'
      : tab === 'income'
        ? 'Salvar entrada'
        : 'Lançar no cartão';

  const statusPositiveLabel = tab === 'income' ? 'Recebido' : 'Pago';

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        aria-describedby="quick-add-description"
        className="flex max-h-[90dvh] flex-col overflow-hidden overflow-x-hidden overscroll-none p-0 pt-3 pb-0 md:max-w-lg md:p-0 md:pb-0"
      >
        <form
          onSubmit={(e) => void handleSubmit(e)}
          noValidate
          className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden"
        >
          {/* Cabeçalho fixo */}
          <div className="shrink-0 touch-none select-none px-5 pb-3 md:px-6 md:pt-5">
            <DialogHeader className="mb-3 pr-9">
              <DialogTitle>Novo lançamento</DialogTitle>
              <DialogDescription id="quick-add-description" className="text-xs">
                Registro rápido em centavos inteiros e data local.
              </DialogDescription>
            </DialogHeader>

            <Tabs.Root value={tab} onValueChange={handleTabChange}>
              <Tabs.List
                aria-label="Tipo de lançamento"
                className="grid grid-cols-3 gap-1 rounded-[10px] border border-border bg-surface-subtle p-1"
              >
                <Tabs.Trigger
                  value="expense"
                  className={cn(
                    'inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-[8px] border border-transparent px-2.5 py-2 text-xs font-medium text-fg-muted transition focus-visible:outline-2 focus-visible:outline-brand data-[state=active]:border-border data-[state=active]:bg-surface data-[state=active]:text-danger',
                  )}
                >
                  <ArrowDownRight className="h-3.5 w-3.5 shrink-0" />
                  <span>Saída</span>
                </Tabs.Trigger>
                <Tabs.Trigger
                  value="income"
                  className={cn(
                    'inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-[8px] border border-transparent px-2.5 py-2 text-xs font-medium text-fg-muted transition focus-visible:outline-2 focus-visible:outline-brand data-[state=active]:border-border data-[state=active]:bg-surface data-[state=active]:text-positive',
                  )}
                >
                  <ArrowUpRight className="h-3.5 w-3.5 shrink-0" />
                  <span>Entrada</span>
                </Tabs.Trigger>
                <Tabs.Trigger
                  value="card"
                  className={cn(
                    'inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-[8px] border border-transparent px-2.5 py-2 text-xs font-medium text-fg-muted transition focus-visible:outline-2 focus-visible:outline-brand data-[state=active]:border-border data-[state=active]:bg-surface data-[state=active]:text-fg',
                  )}
                >
                  <CreditCard className="h-3.5 w-3.5 shrink-0" />
                  <span>Cartão</span>
                </Tabs.Trigger>
              </Tabs.List>
            </Tabs.Root>
          </div>

          {/* Corpo rolável */}
          <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden overscroll-y-contain touch-pan-y folga-sheet-scroll px-5 pb-4 md:px-6">
            <div className="flex min-w-0 max-w-full flex-col gap-4">
              {/* Campo de valor em destaque */}
              <div className="min-w-0 max-w-full rounded-2xl border border-border bg-bg px-4 py-3">
                <label
                  htmlFor="quick-add-amount"
                  className="text-[11px] font-medium text-fg-muted"
                >
                  {tab === 'card' && inputMode === 'installment'
                    ? 'Valor da parcela'
                    : tab === 'card'
                      ? 'Valor total'
                      : 'Valor'}
                </label>
                <div className="mt-1 flex min-w-0 items-baseline gap-2">
                  <span className="font-money shrink-0 text-lg font-medium text-fg-muted">R$</span>
                  <input
                    ref={amountInputRef}
                    id="quick-add-amount"
                    type="text"
                    inputMode="decimal"
                    autoComplete="off"
                    placeholder="0,00"
                    value={amountText}
                    onChange={(e) => {
                      setAmountText(e.target.value);
                      if (formError) setFormError(null);
                    }}
                    className="font-money min-w-0 w-full bg-transparent text-3xl font-semibold tracking-tight text-fg placeholder:text-fg-muted/45 focus:outline-none"
                  />
                </div>
                {amountText.trim().length > 0 ? (
                  <p className="font-money mt-1 text-[11px] text-fg-muted">
                    {parsedAmountCents !== null
                      ? `Valor interpretado: ${formatBRL(parsedAmountCents)}`
                      : 'Formato inválido — use ex.: 45,90 ou 1.234,56'}
                  </p>
                ) : null}
              </div>

              {/* Descrição */}
              <Input
                label={tab === 'card' ? 'Descrição da compra' : 'Descrição'}
                placeholder={
                  tab === 'expense'
                    ? 'Ex.: Mercado, transporte, farmácia'
                    : tab === 'income'
                      ? 'Ex.: Salário, reembolso, freela'
                      : 'Ex.: Passagem, supermercado, tênis'
                }
                maxLength={80}
                value={description}
                onChange={(e) => {
                  setDescription(e.target.value);
                  if (formError) setFormError(null);
                }}
              />

              {/* Seção específica: Cartão */}
              {tab === 'card' ? (
                <div className="flex flex-col gap-4">
                  {/* Seleção ou cadastro inline de cartão */}
                  <div className="flex flex-col gap-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-medium text-fg">Cartão</span>
                      {cards.length > 0 && !addingCard ? (
                        <button
                          type="button"
                          onClick={() => {
                            setAddingCard(true);
                            setNewCardError(null);
                          }}
                          className="inline-flex cursor-pointer items-center gap-1 text-xs font-medium text-positive hover:underline"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          <span>Cartão</span>
                        </button>
                      ) : null}
                    </div>

                    {loadingCards ? (
                      <div className="h-9 animate-pulse rounded-[10px] bg-surface-subtle" />
                    ) : cards.length > 0 ? (
                      <div className="flex flex-wrap gap-2">
                        {cards.map((card) => {
                          const active = selectedCardId === card.id;
                          return (
                            <button
                              key={card.id}
                              type="button"
                              aria-pressed={active}
                              onClick={() => {
                                setSelectedCardId(card.id);
                                if (formError) setFormError(null);
                              }}
                              className={cn(
                                'inline-flex cursor-pointer items-center gap-2 rounded-[10px] border px-3 py-2 text-xs font-medium transition focus-visible:outline-2 focus-visible:outline-brand',
                                active
                                  ? 'border-brand bg-surface-subtle text-fg'
                                  : 'border-border bg-bg text-fg-muted hover:text-fg',
                              )}
                            >
                              <span
                                aria-hidden="true"
                                className="h-2.5 w-2.5 shrink-0 rounded-full"
                                style={{ backgroundColor: card.color }}
                              />
                              <span>{card.name}</span>
                            </button>
                          );
                        })}
                      </div>
                    ) : null}

                    {showInlineCardForm ? (
                      <div className="flex flex-col gap-3 rounded-2xl border border-border bg-surface-subtle/60 p-3.5">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-xs font-semibold text-fg">
                            {cards.length === 0 ? 'Cadastre seu primeiro cartão' : 'Novo cartão'}
                          </p>
                          {cards.length > 0 ? (
                            <button
                              type="button"
                              onClick={() => {
                                setAddingCard(false);
                                setNewCardError(null);
                              }}
                              className="cursor-pointer text-xs text-fg-muted hover:text-fg"
                            >
                              Cancelar
                            </button>
                          ) : null}
                        </div>

                        <Input
                          label="Nome do cartão"
                          placeholder="Ex.: Nubank, Itaú, Inter"
                          maxLength={40}
                          value={newCardName}
                          onChange={(e) => {
                            setNewCardName(e.target.value);
                            if (newCardError) setNewCardError(null);
                          }}
                          error={newCardError ?? undefined}
                        />

                        <div className="flex flex-col gap-1.5">
                          <span className="text-xs font-medium text-fg">Cor</span>
                          <div className="flex flex-wrap gap-2">
                            {CARD_COLOR_SWATCHES.map((swatch) => {
                              const active = newCardColor === swatch.hex;
                              return (
                                <button
                                  key={swatch.hex}
                                  type="button"
                                  aria-label={`Cor ${swatch.label}`}
                                  aria-pressed={active}
                                  onClick={() => setNewCardColor(swatch.hex)}
                                  className={cn(
                                    'h-8 w-8 cursor-pointer rounded-full border-2 transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand',
                                    active
                                      ? 'scale-105 border-fg'
                                      : 'border-transparent hover:scale-105',
                                  )}
                                  style={{ backgroundColor: swatch.hex }}
                                />
                              );
                            })}
                          </div>
                        </div>

                        <Button
                          variant="primary"
                          size="sm"
                          disabled={createCard.isPending}
                          onClick={() => void handleCreateInlineCard()}
                          className="self-start"
                        >
                          {createCard.isPending ? (
                            <>
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              <span>Criando...</span>
                            </>
                          ) : (
                            <span>Criar cartão</span>
                          )}
                        </Button>
                      </div>
                    ) : null}
                  </div>

                  {/* Toggle Valor total | Valor da parcela */}
                  <div className="grid grid-cols-2 gap-1 rounded-[10px] border border-border bg-surface-subtle p-1">
                    <button
                      type="button"
                      aria-pressed={inputMode === 'total'}
                      onClick={() => setInputMode('total')}
                      className={cn(
                        'cursor-pointer rounded-[8px] border py-1.5 text-xs font-medium transition focus-visible:outline-2 focus-visible:outline-brand',
                        inputMode === 'total'
                          ? 'border-border bg-surface text-fg'
                          : 'border-transparent text-fg-muted hover:text-fg',
                      )}
                    >
                      Valor total
                    </button>
                    <button
                      type="button"
                      aria-pressed={inputMode === 'installment'}
                      onClick={() => setInputMode('installment')}
                      className={cn(
                        'cursor-pointer rounded-[8px] border py-1.5 text-xs font-medium transition focus-visible:outline-2 focus-visible:outline-brand',
                        inputMode === 'installment'
                          ? 'border-border bg-surface text-fg'
                          : 'border-transparent text-fg-muted hover:text-fg',
                      )}
                    >
                      Valor da parcela
                    </button>
                  </div>

                  {/* Parcelas */}
                  <div className="flex flex-col gap-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium text-fg">Parcelas</span>
                      <div className="flex items-center gap-1.5">
                        <label
                          htmlFor="quick-add-installments"
                          className="text-[11px] text-fg-muted"
                        >
                          Outro (1–24)
                        </label>
                        <input
                          id="quick-add-installments"
                          type="number"
                          min={1}
                          max={24}
                          inputMode="numeric"
                          value={installmentsInput}
                          onChange={(e) => setInstallmentsInput(e.target.value)}
                          className="font-money h-9 w-16 min-w-0 rounded-[8px] border border-border bg-bg px-2 text-center text-base font-semibold text-fg focus:border-brand focus:outline-none md:text-xs"
                        />
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      {INSTALLMENT_PRESETS.map((preset) => {
                        const active = installmentsCount === preset;
                        return (
                          <button
                            key={preset}
                            type="button"
                            aria-pressed={active}
                            onClick={() => setInstallmentsInput(String(preset))}
                            className={cn(
                              'font-money cursor-pointer rounded-[10px] border px-2.5 py-1.5 text-xs font-medium transition focus-visible:outline-2 focus-visible:outline-brand',
                              active
                                ? 'border-transparent bg-brand text-brand-fg'
                                : 'border-border bg-bg text-fg-muted hover:text-fg',
                            )}
                          >
                            {preset}x
                          </button>
                        );
                      })}
                    </div>

                    {installmentPreview ? (
                      installmentPreview.error ? (
                        <p className="text-xs text-danger">{installmentPreview.error}</p>
                      ) : (
                        <div className="rounded-[10px] border border-border bg-surface-subtle/70 px-3 py-2">
                          <p className="font-money text-xs font-semibold text-fg">
                            {installmentsCount}x de {formatBRL(installmentPreview.regularPart)}
                          </p>
                          <p className="font-money mt-0.5 text-[11px] text-fg-muted">
                            {installmentPreview.hasRemainder
                              ? `1ª parcela: ${formatBRL(installmentPreview.firstPart)} · Total ${formatBRL(installmentPreview.totalCents)}`
                              : `Total ${formatBRL(installmentPreview.totalCents)}`}
                          </p>
                        </div>
                      )
                    ) : null}
                  </div>

                  {/* Início da 1ª parcela */}
                  <div className="flex flex-col gap-2">
                    <span className="text-xs font-medium text-fg">Início da 1ª parcela</span>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        aria-pressed={startMonth === thisMonth}
                        onClick={() => {
                          setStartMonthTouched(true);
                          setStartMonth(thisMonth);
                        }}
                        className={cn(
                          'cursor-pointer rounded-[10px] border px-3 py-1.5 text-xs font-medium transition focus-visible:outline-2 focus-visible:outline-brand',
                          startMonth === thisMonth
                            ? 'border-transparent bg-brand text-brand-fg'
                            : 'border-border bg-bg text-fg-muted hover:text-fg',
                        )}
                      >
                        Este mês
                      </button>
                      <button
                        type="button"
                        aria-pressed={startMonth === nextMonth}
                        onClick={() => {
                          setStartMonthTouched(true);
                          setStartMonth(nextMonth);
                        }}
                        className={cn(
                          'cursor-pointer rounded-[10px] border px-3 py-1.5 text-xs font-medium transition focus-visible:outline-2 focus-visible:outline-brand',
                          startMonth === nextMonth
                            ? 'border-transparent bg-brand text-brand-fg'
                            : 'border-border bg-bg text-fg-muted hover:text-fg',
                        )}
                      >
                        Próximo mês
                      </button>

                      <div className="ml-auto inline-flex items-center gap-0.5 rounded-[10px] border border-border bg-bg p-0.5">
                        <button
                          type="button"
                          aria-label="Mês anterior da fatura"
                          onClick={() => {
                            setStartMonthTouched(true);
                            setStartMonth((current) => shiftMonth(current, -1));
                          }}
                          className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-[8px] text-fg-muted transition hover:bg-surface-subtle hover:text-fg"
                        >
                          <ChevronLeft className="h-3.5 w-3.5" />
                        </button>
                        <span className="min-w-20 px-1 text-center text-xs font-medium text-fg">
                          {formatMonthLabel(startMonth, 'short')}
                        </span>
                        <button
                          type="button"
                          aria-label="Próximo mês da fatura"
                          onClick={() => {
                            setStartMonthTouched(true);
                            setStartMonth((current) => shiftMonth(current, 1));
                          }}
                          className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-[8px] text-fg-muted transition hover:bg-surface-subtle hover:text-fg"
                        >
                          <ChevronRight className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Blindagem de fatura já paga */}
                    {isStartMonthPaid ? (
                      <div
                        role="alert"
                        className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-warning/30 bg-warning-soft px-3 py-2.5 text-xs text-warning"
                      >
                        <div className="flex items-start gap-2">
                          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                          <span>
                            A fatura de <strong>{formatMonthLabel(startMonth, 'short')}</strong> já
                            foi paga.
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setStartMonthTouched(true);
                            setStartMonth((current) => shiftMonth(current, 1));
                          }}
                          className="cursor-pointer rounded-[8px] border border-warning/40 bg-surface px-2.5 py-1 text-[11px] font-semibold text-warning transition hover:brightness-97"
                        >
                          Jogar para {formatMonthLabel(shiftMonth(startMonth, 1), 'short')}
                        </button>
                      </div>
                    ) : null}
                  </div>
                </div>
              ) : null}

              {/* Status rápido (Saída / Entrada) */}
              {tab === 'expense' || tab === 'income' ? (
                <div className="flex flex-col gap-1.5">
                  <span className="text-xs font-medium text-fg">Status</span>
                  <div className="grid grid-cols-2 gap-1 rounded-[10px] border border-border bg-surface-subtle p-1">
                    <button
                      type="button"
                      aria-pressed={txStatus === 'paid'}
                      onClick={() => setTxStatus('paid')}
                      className={cn(
                        'cursor-pointer rounded-[8px] border py-2 text-xs font-medium transition focus-visible:outline-2 focus-visible:outline-brand',
                        txStatus === 'paid'
                          ? 'border-border bg-surface text-positive'
                          : 'border-transparent text-fg-muted hover:text-fg',
                      )}
                    >
                      {statusPositiveLabel}
                    </button>
                    <button
                      type="button"
                      aria-pressed={txStatus === 'pending'}
                      onClick={() => setTxStatus('pending')}
                      className={cn(
                        'cursor-pointer rounded-[8px] border py-2 text-xs font-medium transition focus-visible:outline-2 focus-visible:outline-brand',
                        txStatus === 'pending'
                          ? 'border-border bg-surface text-warning'
                          : 'border-transparent text-fg-muted hover:text-fg',
                      )}
                    >
                      Pendente
                    </button>
                  </div>
                </div>
              ) : null}

              {/* Categorias */}
              <div className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-fg">Categoria</span>
                {loadingCategories ? (
                  <div className="grid grid-cols-3 gap-2">
                    <div className="h-9 animate-pulse rounded-[10px] bg-surface-subtle" />
                    <div className="h-9 animate-pulse rounded-[10px] bg-surface-subtle" />
                    <div className="h-9 animate-pulse rounded-[10px] bg-surface-subtle" />
                  </div>
                ) : activeCategories.length === 0 ? (
                  <p className="rounded-[10px] border border-dashed border-border bg-surface-subtle/50 px-3 py-2 text-xs text-fg-muted">
                    Nenhuma categoria ativa encontrada. O lançamento será salvo sem categoria.
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {activeCategories.map((category) => {
                      const active = selectedCategoryId === category.id;
                      const Icon = getCategoryIcon(category.icon);
                      return (
                        <button
                          key={category.id}
                          type="button"
                          aria-pressed={active}
                          onClick={() => setSelectedCategoryId(category.id)}
                          className={cn(
                            'inline-flex cursor-pointer items-center gap-1.5 rounded-[10px] border px-2.5 py-1.5 text-xs font-medium transition focus-visible:outline-2 focus-visible:outline-brand',
                            active
                              ? 'border-brand bg-surface-subtle text-fg'
                              : 'border-border bg-bg text-fg-muted hover:text-fg',
                          )}
                        >
                          <span
                            aria-hidden="true"
                            className="h-2 w-2 shrink-0 rounded-full"
                            style={{ backgroundColor: category.color }}
                          />
                          <Icon className="h-3.5 w-3.5 shrink-0" />
                          <span className="max-w-28 truncate">{category.name}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Data */}
              <Input
                label={tab === 'card' ? 'Data da compra' : 'Data'}
                type="date"
                className="font-money"
                value={entryDate}
                onChange={(e) => setEntryDate(e.target.value)}
              />

              {/* Observação opcional recolhida */}
              {showNotes ? (
                <div className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between">
                    <label htmlFor="quick-add-notes" className="text-xs font-medium text-fg">
                      Observação
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setShowNotes(false);
                        setNotes('');
                      }}
                      className="cursor-pointer text-[11px] text-fg-muted hover:text-fg"
                    >
                      Remover
                    </button>
                  </div>
                  <textarea
                    id="quick-add-notes"
                    rows={2}
                    maxLength={240}
                    placeholder="Detalhes opcionais..."
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    className="w-full min-w-0 max-w-full resize-none rounded-[10px] border border-border bg-bg px-3 py-2 text-base text-fg placeholder:text-fg-muted/70 focus:border-brand focus:outline-none md:text-sm"
                  />
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setShowNotes(true)}
                  className="self-start cursor-pointer text-xs font-medium text-fg-muted hover:text-fg"
                >
                  + Observação
                </button>
              )}

              {formError ? (
                <p
                  role="alert"
                  className="rounded-[10px] bg-danger-soft px-3 py-2 text-xs text-danger"
                >
                  {formError}
                </p>
              ) : null}
            </div>
          </div>

          {/* Rodapé fixo */}
          <div className="shrink-0 touch-none select-none border-t border-border bg-surface px-5 pt-3 pb-[calc(0.875rem+env(safe-area-inset-bottom,0px))] md:px-6 md:pb-4">
            <Button
              type="submit"
              variant="lime"
              size="lg"
              disabled={isSaving}
              className="w-full"
            >
              {isSaving ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Salvando...</span>
                </>
              ) : (
                <span>{submitLabel}</span>
              )}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
