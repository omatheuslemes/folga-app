import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  computeMonthSummary,
  groupCardInstallmentsByCard,
  type ConsolidatedCardBill,
  type MonthSummaryResult,
} from '@/lib/balances';
import { currentMonthKey, monthKeyFromDate, todayISODate } from '@/lib/dates';
import { summarizeLoan, type LoanSummary } from '@/lib/loans';
import {
  buildOverdueSummary,
  type OverdueSummary,
  type StatementCategoryRef,
} from '@/lib/overdue';
import { queryKeys } from '@/lib/query-keys';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/providers/AuthProvider';
import type {
  CardBillStatus,
  CardPurchaseInputMode,
  CardStartMode,
  CategoryKind,
  LoanExtraPaymentStrategy,
  LoanStatus,
  RecurringEditScope,
  TableRow,
  TransactionKind,
  TransactionStatus,
} from '@/types/database';

type SupabaseDbError = {
  code?: string;
  message?: string;
  details?: string | null;
};

function isDbError(value: unknown): value is SupabaseDbError {
  return typeof value === 'object' && value !== null;
}

export function translateDbError(
  error: unknown,
  context: 'card' | 'category' | 'generic' = 'generic',
): string {
  if (!isDbError(error)) {
    return 'Não foi possível concluir a operação. Tente novamente.';
  }

  const code = typeof error.code === 'string' ? error.code : '';
  const message = typeof error.message === 'string' ? error.message.toLowerCase() : '';

  if (code === 'P0001' && typeof error.message === 'string' && error.message.trim().length > 0) {
    return error.message.trim();
  }

  if (code === '23505') {
    if (context === 'card') {
      return 'Já existe um cartão com esse nome.';
    }
    if (context === 'category') {
      return 'Já existe uma categoria com esse nome para este tipo.';
    }
    return 'Este registro já existe.';
  }

  if (code === '23514') {
    return 'Os dados informados não atendem às regras de validação.';
  }

  if (code === '23503') {
    return 'Um item selecionado não está mais disponível. Atualize a página e tente novamente.';
  }

  if (
    message.includes('failed to fetch') ||
    message.includes('networkerror') ||
    message.includes('network request failed') ||
    message.includes('fetch')
  ) {
    return 'Sem conexão no momento. Verifique sua internet e tente novamente.';
  }

  if (typeof error.message === 'string' && error.message.trim().length > 0) {
    if (error.message.toLowerCase().includes('jwt expired')) {
      return 'Sua sessão expirou. Entre novamente para continuar.';
    }
  }

  return 'Não foi possível salvar suas alterações. Tente novamente.';
}

function getAuthenticatedClient(userId: string | undefined) {
  if (!supabase) {
    throw new Error('Supabase não está configurado neste ambiente.');
  }
  if (!userId) {
    throw new Error('Você precisa estar autenticado para realizar esta ação.');
  }
  return { client: supabase, userId };
}

export function useUserSettings() {
  const { user } = useAuth();
  const userId = user?.id;

  return useQuery({
    queryKey: queryKeys.userSettings(userId ?? 'anon'),
    enabled: Boolean(supabase && userId),
    queryFn: async (): Promise<TableRow<'user_settings'> | null> => {
      const { client, userId: uid } = getAuthenticatedClient(userId);
      const { data, error } = await client
        .from('user_settings')
        .select('*')
        .eq('user_id', uid)
        .maybeSingle();

      if (error) {
        throw new Error(translateDbError(error));
      }
      return data;
    },
  });
}

export interface UpdateOpeningBalanceInput {
  openingBalanceCents: number;
  balanceStartDate: string;
}

export function useUpdateOpeningBalance() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: UpdateOpeningBalanceInput): Promise<void> => {
      const { client, userId } = getAuthenticatedClient(user?.id);

      const { data: updatedRows, error: updateError } = await client
        .from('user_settings')
        .update({
          opening_balance_cents: Math.trunc(input.openingBalanceCents),
          balance_start_date: input.balanceStartDate,
        })
        .eq('user_id', userId)
        .select('user_id');

      if (updateError) {
        throw new Error(translateDbError(updateError));
      }

      if (updatedRows.length === 0) {
        const { error: upsertError } = await client.from('user_settings').upsert(
          {
            user_id: userId,
            opening_balance_cents: Math.trunc(input.openingBalanceCents),
            balance_start_date: input.balanceStartDate,
            theme: 'system',
            default_card_start_mode: 'current',
          },
          { onConflict: 'user_id' },
        );

        if (upsertError) {
          throw new Error(translateDbError(upsertError));
        }
      }
    },
    onSuccess: async () => {
      const uid = user?.id;
      if (!uid) return;
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.userSettings(uid) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.cashBalance(uid) }),
      ]);
    },
  });
}

export function useUpdateDefaultCardStartMode() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (mode: CardStartMode): Promise<CardStartMode> => {
      const { client, userId } = getAuthenticatedClient(user?.id);

      const { data: updatedRows, error: updateError } = await client
        .from('user_settings')
        .update({
          default_card_start_mode: mode,
        })
        .eq('user_id', userId)
        .select('user_id');

      if (updateError) {
        throw new Error(translateDbError(updateError));
      }

      if (updatedRows.length === 0) {
        const { error: upsertError } = await client.from('user_settings').upsert(
          {
            user_id: userId,
            default_card_start_mode: mode,
          },
          { onConflict: 'user_id' },
        );

        if (upsertError) {
          throw new Error(translateDbError(upsertError));
        }
      }

      return mode;
    },
    onSuccess: async () => {
      const uid = user?.id;
      if (!uid) return;
      await queryClient.invalidateQueries({ queryKey: queryKeys.userSettings(uid) });
    },
  });
}

const HEX_COLOR_REGEX = /^#[0-9A-Fa-f]{6}$/;

export function useAllCategories() {
  const { user } = useAuth();
  const userId = user?.id;

  return useQuery({
    queryKey: queryKeys.allCategories(userId ?? 'anon'),
    enabled: Boolean(supabase && userId),
    queryFn: async (): Promise<TableRow<'categories'>[]> => {
      const { client, userId: uid } = getAuthenticatedClient(userId);
      const { data, error } = await client
        .from('categories')
        .select('*')
        .eq('user_id', uid)
        .order('kind', { ascending: true })
        .order('sort_order', { ascending: true })
        .order('name', { ascending: true });

      if (error) {
        throw new Error(translateDbError(error, 'category'));
      }
      return data;
    },
  });
}

export interface CreateCategoryInput {
  name: string;
  kind: CategoryKind;
  icon: string;
  color: string;
}

export function useCreateCategory() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: CreateCategoryInput): Promise<TableRow<'categories'>> => {
      const { client, userId } = getAuthenticatedClient(user?.id);
      const trimmedName = input.name.trim();

      if (trimmedName.length === 0 || trimmedName.length > 40) {
        throw new Error('O nome da categoria deve ter entre 1 e 40 caracteres.');
      }
      if (!HEX_COLOR_REGEX.test(input.color)) {
        throw new Error('Use uma cor hexadecimal válida (ex.: #163300).');
      }

      const { data, error } = await client
        .from('categories')
        .insert({
          user_id: userId,
          name: trimmedName,
          kind: input.kind,
          icon: input.icon.trim() || 'tag',
          color: input.color.toUpperCase(),
        })
        .select('*')
        .single();

      if (error) {
        throw new Error(translateDbError(error, 'category'));
      }
      return data;
    },
    onSuccess: async () => {
      const uid = user?.id;
      if (!uid) return;
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.categoriesAll(uid) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.statementAll(uid) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.cardMonthDetailsAll(uid) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.loansAll(uid) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.recurringRules(uid) }),
      ]);
    },
  });
}

export interface UpdateCategoryInput {
  id: string;
  name: string;
  kind: CategoryKind;
  icon: string;
  color: string;
}

export function useUpdateCategory() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: UpdateCategoryInput): Promise<TableRow<'categories'>> => {
      const { client, userId } = getAuthenticatedClient(user?.id);
      const trimmedName = input.name.trim();

      if (trimmedName.length === 0 || trimmedName.length > 40) {
        throw new Error('O nome da categoria deve ter entre 1 e 40 caracteres.');
      }
      if (!HEX_COLOR_REGEX.test(input.color)) {
        throw new Error('Use uma cor hexadecimal válida (ex.: #163300).');
      }

      const { data, error } = await client
        .from('categories')
        .update({
          name: trimmedName,
          kind: input.kind,
          icon: input.icon.trim() || 'tag',
          color: input.color.toUpperCase(),
        })
        .eq('id', input.id)
        .eq('user_id', userId)
        .select('*')
        .single();

      if (error) {
        throw new Error(translateDbError(error, 'category'));
      }
      return data;
    },
    onSuccess: async () => {
      const uid = user?.id;
      if (!uid) return;
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.categoriesAll(uid) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.statementAll(uid) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.cardMonthDetailsAll(uid) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.loansAll(uid) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.recurringRules(uid) }),
      ]);
    },
  });
}

export interface ArchiveCategoryInput {
  id: string;
  isArchived: boolean;
}

export function useArchiveCategory() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: ArchiveCategoryInput): Promise<void> => {
      const { client, userId } = getAuthenticatedClient(user?.id);
      const { error } = await client
        .from('categories')
        .update({ is_archived: input.isArchived })
        .eq('id', input.id)
        .eq('user_id', userId);

      if (error) {
        throw new Error(translateDbError(error, 'category'));
      }
    },
    onSuccess: async () => {
      const uid = user?.id;
      if (!uid) return;
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.categoriesAll(uid) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.statementAll(uid) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.cardMonthDetailsAll(uid) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.loansAll(uid) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.recurringRules(uid) }),
      ]);
    },
  });
}

export function useCategories(kind?: 'expense' | 'income') {
  const { user } = useAuth();
  const userId = user?.id;

  return useQuery({
    queryKey: queryKeys.categories(userId ?? 'anon', kind ?? 'all'),
    enabled: Boolean(supabase && userId),
    queryFn: async (): Promise<TableRow<'categories'>[]> => {
      const { client, userId: uid } = getAuthenticatedClient(userId);
      let query = client
        .from('categories')
        .select('*')
        .eq('user_id', uid)
        .eq('is_archived', false);

      if (kind) {
        query = query.in('kind', [kind, 'both']);
      }

      const { data, error } = await query
        .order('sort_order', { ascending: true })
        .order('name', { ascending: true });

      if (error) {
        throw new Error(translateDbError(error));
      }
      return data;
    },
  });
}

export function useCards() {
  const { user } = useAuth();
  const userId = user?.id;

  return useQuery({
    queryKey: queryKeys.cards(userId ?? 'anon'),
    enabled: Boolean(supabase && userId),
    queryFn: async (): Promise<TableRow<'cards'>[]> => {
      const { client, userId: uid } = getAuthenticatedClient(userId);
      const { data, error } = await client
        .from('cards')
        .select('*')
        .eq('user_id', uid)
        .eq('is_archived', false)
        .order('sort_order', { ascending: true })
        .order('name', { ascending: true });

      if (error) {
        throw new Error(translateDbError(error));
      }
      return data;
    },
  });
}

export function useAllCards() {
  const { user } = useAuth();
  const userId = user?.id;

  return useQuery({
    queryKey: queryKeys.allCards(userId ?? 'anon'),
    enabled: Boolean(supabase && userId),
    queryFn: async (): Promise<TableRow<'cards'>[]> => {
      const { client, userId: uid } = getAuthenticatedClient(userId);
      const { data, error } = await client
        .from('cards')
        .select('*')
        .eq('user_id', uid)
        .order('is_archived', { ascending: true })
        .order('sort_order', { ascending: true })
        .order('name', { ascending: true });

      if (error) {
        throw new Error(translateDbError(error));
      }
      return data;
    },
  });
}

export function useCardFutureInstallmentsCount(cardId: string | null) {
  const { user } = useAuth();
  const userId = user?.id;
  const thisMonth = currentMonthKey();

  return useQuery({
    queryKey: queryKeys.cardFutureCount(userId ?? 'anon', cardId ?? 'none'),
    enabled: Boolean(supabase && userId && cardId),
    queryFn: async (): Promise<number> => {
      const { client, userId: uid } = getAuthenticatedClient(userId);
      if (!cardId) {
        return 0;
      }
      const { count, error } = await client
        .from('card_installments')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', uid)
        .eq('card_id', cardId)
        .gt('billing_month', thisMonth);

      if (error) {
        throw new Error(translateDbError(error));
      }
      return count ?? 0;
    },
  });
}

export interface CreateCardInput {
  name: string;
  color: string;
}

export function useCreateCard() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: CreateCardInput): Promise<TableRow<'cards'>> => {
      const { client, userId } = getAuthenticatedClient(user?.id);
      const trimmedName = input.name.trim();

      if (trimmedName.length === 0) {
        throw new Error('Informe o nome do cartão.');
      }

      const { data, error } = await client
        .from('cards')
        .insert({
          user_id: userId,
          name: trimmedName,
          color: input.color,
        })
        .select('*')
        .single();

      if (error) {
        throw new Error(translateDbError(error, 'card'));
      }
      return data;
    },
    onSuccess: async () => {
      const uid = user?.id;
      if (!uid) return;
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.cards(uid) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.cardMonthDetailsAll(uid) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.statementAll(uid) }),
      ]);
    },
  });
}

export interface UpdateCardInput {
  id: string;
  name: string;
  color: string;
  sortOrder?: number;
}

export function useUpdateCard() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: UpdateCardInput): Promise<TableRow<'cards'>> => {
      const { client, userId } = getAuthenticatedClient(user?.id);
      const trimmedName = input.name.trim();

      if (trimmedName.length === 0) {
        throw new Error('Informe o nome do cartão.');
      }

      const updatePayload: { name: string; color: string; sort_order?: number } = {
        name: trimmedName,
        color: input.color,
      };
      if (input.sortOrder !== undefined) {
        updatePayload.sort_order = Math.trunc(input.sortOrder);
      }

      const { data, error } = await client
        .from('cards')
        .update(updatePayload)
        .eq('id', input.id)
        .eq('user_id', userId)
        .select('*')
        .single();

      if (error) {
        throw new Error(translateDbError(error, 'card'));
      }
      return data;
    },
    onSuccess: async () => {
      const uid = user?.id;
      if (!uid) return;
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.cards(uid) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.cardMonthDetailsAll(uid) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.statementAll(uid) }),
      ]);
    },
  });
}

export interface ArchiveCardInput {
  id: string;
  isArchived: boolean;
}

export function useArchiveCard() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: ArchiveCardInput): Promise<void> => {
      const { client, userId } = getAuthenticatedClient(user?.id);
      const { error } = await client
        .from('cards')
        .update({ is_archived: input.isArchived })
        .eq('id', input.id)
        .eq('user_id', userId);

      if (error) {
        throw new Error(translateDbError(error, 'card'));
      }
    },
    onSuccess: async () => {
      const uid = user?.id;
      if (!uid) return;
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.cards(uid) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.cardMonthDetailsAll(uid) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.statementAll(uid) }),
      ]);
    },
  });
}

export interface CashBalanceData {
  currentBalanceCents: number;
  openingBalanceCents: number;
  balanceStartDate: string;
  hasMovements: boolean;
}

/**
 * Calcula o Saldo Atual acumulado no servidor via RPC `get_cash_balance`,
 * eliminando o risco do limite de 1.000 linhas do PostgREST.
 * A função pura `computeCashBalance` permanece em `src/lib/balances.ts` para testes.
 */
export function useCashBalance() {
  const { user } = useAuth();
  const userId = user?.id;

  return useQuery({
    queryKey: queryKeys.cashBalance(userId ?? 'anon'),
    enabled: Boolean(supabase && userId),
    queryFn: async (): Promise<CashBalanceData> => {
      const { client, userId: uid } = getAuthenticatedClient(userId);

      const [rpcRes, settingsRes] = await Promise.all([
        client.rpc('get_cash_balance'),
        client
          .from('user_settings')
          .select('opening_balance_cents, balance_start_date')
          .eq('user_id', uid)
          .maybeSingle(),
      ]);

      if (rpcRes.error) {
        throw new Error(translateDbError(rpcRes.error));
      }
      if (settingsRes.error) {
        throw new Error(translateDbError(settingsRes.error));
      }

      const currentBalanceCents = Math.trunc(Number(rpcRes.data ?? 0));
      const openingBalanceCents = Math.trunc(settingsRes.data?.opening_balance_cents ?? 0);
      const balanceStartDate = settingsRes.data?.balance_start_date ?? todayISODate();

      return {
        currentBalanceCents,
        openingBalanceCents,
        balanceStartDate,
        hasMovements: currentBalanceCents !== openingBalanceCents,
      };
    },
  });
}

export function useCardBillPaymentStatus(cardId: string | null, billingMonth: string) {
  const { user } = useAuth();
  const userId = user?.id;

  return useQuery({
    queryKey: queryKeys.cardBillPayment(userId ?? 'anon', cardId ?? 'none', billingMonth),
    enabled: Boolean(supabase && userId && cardId && billingMonth),
    queryFn: async () => {
      const { client, userId: uid } = getAuthenticatedClient(userId);
      if (!cardId) {
        return null;
      }

      const { data, error } = await client
        .from('card_bill_payments')
        .select('card_id, billing_month, status, paid_amount_cents, paid_on')
        .eq('user_id', uid)
        .eq('card_id', cardId)
        .eq('billing_month', billingMonth)
        .maybeSingle();

      if (error) {
        throw new Error(translateDbError(error));
      }
      return data;
    },
  });
}

export type { StatementCategoryRef };

export interface StatementTransaction extends TableRow<'transactions'> {
  category: StatementCategoryRef | null;
}

export interface StatementCardInstallment {
  id: string;
  card_id: string;
  purchase_id: string;
  billing_month: string;
  amount_cents: number;
  installment_number: number;
  installments_count: number;
  category_id: string | null;
  description: string;
  purchased_on: string | null;
  notes: string | null;
}

export interface StatementLoanInstallment extends TableRow<'loan_installments'> {
  loan_name: string;
  category_id: string | null;
  category: StatementCategoryRef | null;
  total_installments: number;
  due_day: number | null;
}

export interface StatementLoanExtraPayment extends TableRow<'loan_extra_payments'> {
  loan_name: string;
  category_id: string | null;
  category: StatementCategoryRef | null;
}

export interface MonthStatementData {
  monthKey: string;
  transactions: StatementTransaction[];
  cardBills: ConsolidatedCardBill<StatementCardInstallment>[];
  loanInstallments: StatementLoanInstallment[];
  loanExtraPayments: StatementLoanExtraPayment[];
  categories: StatementCategoryRef[];
  summary: MonthSummaryResult;
}

export function useMonthStatement(monthKey: string) {
  const { user } = useAuth();
  const userId = user?.id;

  return useQuery({
    queryKey: queryKeys.statement(userId ?? 'anon', monthKey),
    enabled: Boolean(supabase && userId && monthKey),
    queryFn: async (): Promise<MonthStatementData> => {
      const { client, userId: uid } = getAuthenticatedClient(userId);

      // Materializa contas fixas de forma idempotente quando online.
      if (typeof navigator === 'undefined' || navigator.onLine) {
        try {
          await client.rpc('ensure_month_entries', { p_month: monthKey });
        } catch {
          // Silenciosamente ignora se offline ou falha transitória de rede.
        }
      }

      const [txRes, instRes, billPayRes, cardsRes, categoriesRes, loanInstRes, loanExtraRes] =
        await Promise.all([
          client
            .from('transactions')
            .select('*')
            .eq('user_id', uid)
            .eq('competence_month', monthKey)
            .order('occurred_on', { ascending: false })
            .order('created_at', { ascending: false }),
          client
            .from('card_installments')
            .select(
              'id, card_id, purchase_id, billing_month, amount_cents, installment_number, installments_count, category_id',
            )
            .eq('user_id', uid)
            .eq('billing_month', monthKey),
          client
            .from('card_bill_payments')
            .select('card_id, billing_month, status, paid_amount_cents, paid_on')
            .eq('user_id', uid)
            .eq('billing_month', monthKey),
          client
            .from('cards')
            .select('id, name, color, sort_order')
            .eq('user_id', uid)
            .order('sort_order', { ascending: true })
            .order('name', { ascending: true }),
          client
            .from('categories')
            .select('id, name, kind, icon, color')
            .eq('user_id', uid)
            .order('sort_order', { ascending: true })
            .order('name', { ascending: true }),
          client
            .from('loan_installments')
            .select('*')
            .eq('user_id', uid)
            .eq('due_month', monthKey)
            .eq('origin', 'app')
            .neq('status', 'amortized'),
          client
            .from('loan_extra_payments')
            .select('*')
            .eq('user_id', uid)
            .eq('competence_month', monthKey)
            .order('payment_date', { ascending: false })
            .order('created_at', { ascending: false }),
        ]);

      if (txRes.error) {
        throw new Error(translateDbError(txRes.error));
      }
      if (instRes.error) {
        throw new Error(translateDbError(instRes.error));
      }
      if (billPayRes.error) {
        throw new Error(translateDbError(billPayRes.error));
      }
      if (cardsRes.error) {
        throw new Error(translateDbError(cardsRes.error));
      }
      if (categoriesRes.error) {
        throw new Error(translateDbError(categoriesRes.error));
      }
      if (loanInstRes.error) {
        throw new Error(translateDbError(loanInstRes.error));
      }
      if (loanExtraRes.error) {
        throw new Error(translateDbError(loanExtraRes.error));
      }

      // Busca descrições das compras e dados de financiamentos via queries separadas + Map
      // para evitar atritos com FK composta no PostgREST.
      const uniquePurchaseIds = Array.from(new Set(instRes.data.map((row) => row.purchase_id)));
      const uniqueLoanIds = Array.from(
        new Set([
          ...loanInstRes.data.map((row) => row.loan_id),
          ...loanExtraRes.data.map((row) => row.loan_id),
        ]),
      );

      const [purchasesRes, loansRes] = await Promise.all([
        uniquePurchaseIds.length > 0
          ? client
              .from('card_purchases')
              .select('id, description, purchased_on, notes')
              .eq('user_id', uid)
              .in('id', uniquePurchaseIds)
          : Promise.resolve({ data: [], error: null }),
        uniqueLoanIds.length > 0
          ? client
              .from('loans')
              .select('id, name, category_id, total_installments, due_day, status')
              .eq('user_id', uid)
              .in('id', uniqueLoanIds)
          : Promise.resolve({ data: [], error: null }),
      ]);

      if (purchasesRes.error) {
        throw new Error(translateDbError(purchasesRes.error));
      }
      if (loansRes.error) {
        throw new Error(translateDbError(loansRes.error));
      }

      const purchasesById = new Map<
        string,
        { description: string; purchased_on: string; notes: string | null }
      >();
      for (const purchase of purchasesRes.data) {
        purchasesById.set(purchase.id, {
          description: purchase.description,
          purchased_on: purchase.purchased_on,
          notes: purchase.notes,
        });
      }

      const loansById = new Map<
        string,
        {
          name: string;
          category_id: string | null;
          total_installments: number;
          due_day: number | null;
          status: LoanStatus;
        }
      >();
      for (const loan of loansRes.data) {
        loansById.set(loan.id, {
          name: loan.name,
          category_id: loan.category_id,
          total_installments: loan.total_installments,
          due_day: loan.due_day,
          status: loan.status,
        });
      }

      const categoriesById = new Map<string, StatementCategoryRef>();
      for (const category of categoriesRes.data) {
        categoriesById.set(category.id, category);
      }

      const enrichedTransactions: StatementTransaction[] = txRes.data.map((tx) => ({
        ...tx,
        category: tx.category_id ? (categoriesById.get(tx.category_id) ?? null) : null,
      }));

      const enrichedInstallments: StatementCardInstallment[] = instRes.data.map((inst) => {
        const purchase = purchasesById.get(inst.purchase_id);
        return {
          ...inst,
          description: purchase?.description ?? 'Compra no cartão',
          purchased_on: purchase?.purchased_on ?? null,
          notes: purchase?.notes ?? null,
        };
      });

      const enrichedLoanInstallments: StatementLoanInstallment[] = loanInstRes.data
        .filter((inst) => loansById.get(inst.loan_id)?.status !== 'archived')
        .map((inst) => {
          const loan = loansById.get(inst.loan_id);
          const categoryId = loan?.category_id ?? null;
          return {
            ...inst,
            loan_name: loan?.name ?? 'Financiamento',
            category_id: categoryId,
            category: categoryId ? (categoriesById.get(categoryId) ?? null) : null,
            total_installments: loan?.total_installments ?? inst.installment_number,
            due_day: loan?.due_day ?? null,
          };
        });

      const enrichedLoanExtraPayments: StatementLoanExtraPayment[] = loanExtraRes.data
        .filter((extra) => loansById.get(extra.loan_id)?.status !== 'archived')
        .map((extra) => {
          const loan = loansById.get(extra.loan_id);
          const categoryId = loan?.category_id ?? null;
          return {
            ...extra,
            loan_name: loan?.name ?? 'Financiamento',
            category_id: categoryId,
            category: categoryId ? (categoriesById.get(categoryId) ?? null) : null,
          };
        });

      const cardBills = groupCardInstallmentsByCard(
        enrichedInstallments,
        billPayRes.data,
        cardsRes.data,
      );

      const summary = computeMonthSummary({
        transactions: enrichedTransactions,
        cardBills,
        loanInstallments: enrichedLoanInstallments,
        loanExtraPayments: enrichedLoanExtraPayments,
      });

      return {
        monthKey,
        transactions: enrichedTransactions,
        cardBills,
        loanInstallments: enrichedLoanInstallments,
        loanExtraPayments: enrichedLoanExtraPayments,
        categories: categoriesRes.data,
        summary,
      };
    },
  });
}

/**
 * Busca exclusivamente pendências reais existentes no banco em meses anteriores
 * ao mês corrente, sem materializar contas fixas retroativamente.
 */
export function useOverdueItems() {
  const { user } = useAuth();
  const userId = user?.id;
  const currentMonth = currentMonthKey();

  return useQuery({
    queryKey: queryKeys.overdue(userId ?? 'anon', currentMonth),
    enabled: Boolean(supabase && userId),
    queryFn: async (): Promise<OverdueSummary> => {
      const { client, userId: uid } = getAuthenticatedClient(userId);

      const [txRes, instRes, billPayRes, loanInstRes, cardsRes, loansRes, categoriesRes] =
        await Promise.all([
          client
            .from('transactions')
            .select('*')
            .eq('user_id', uid)
            .eq('status', 'pending')
            .lt('competence_month', currentMonth),
          client
            .from('card_installments')
            .select('card_id, billing_month, amount_cents, purchase_id')
            .eq('user_id', uid)
            .lt('billing_month', currentMonth),
          client
            .from('card_bill_payments')
            .select('card_id, billing_month, status')
            .eq('user_id', uid)
            .eq('status', 'paid')
            .lt('billing_month', currentMonth),
          client
            .from('loan_installments')
            .select('id, loan_id, installment_number, due_month, amount_cents, status, origin')
            .eq('user_id', uid)
            .eq('origin', 'app')
            .eq('status', 'pending')
            .lt('due_month', currentMonth),
          client
            .from('cards')
            .select('id, name, color')
            .eq('user_id', uid),
          client
            .from('loans')
            .select('id, name, category_id, total_installments, due_day, status')
            .eq('user_id', uid),
          client
            .from('categories')
            .select('id, name, kind, icon, color')
            .eq('user_id', uid),
        ]);

      if (txRes.error) {
        throw new Error(translateDbError(txRes.error));
      }
      if (instRes.error) {
        throw new Error(translateDbError(instRes.error));
      }
      if (billPayRes.error) {
        throw new Error(translateDbError(billPayRes.error));
      }
      if (loanInstRes.error) {
        throw new Error(translateDbError(loanInstRes.error));
      }
      if (cardsRes.error) {
        throw new Error(translateDbError(cardsRes.error));
      }
      if (loansRes.error) {
        throw new Error(translateDbError(loansRes.error));
      }
      if (categoriesRes.error) {
        throw new Error(translateDbError(categoriesRes.error));
      }

      return buildOverdueSummary({
        transactions: txRes.data,
        cardInstallments: instRes.data,
        cardBillPayments: billPayRes.data,
        cards: cardsRes.data,
        loanInstallments: loanInstRes.data,
        loans: loansRes.data,
        categories: categoriesRes.data,
        currentMonthKey: currentMonth,
      });
    },
  });
}

export interface CreateTransactionInput {
  id: string;
  kind: TransactionKind;
  title: string;
  amountCents: number;
  categoryId: string | null;
  occurredOn: string;
  status: TransactionStatus;
  notes?: string | null;
}

export function useCreateTransaction() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: CreateTransactionInput): Promise<TableRow<'transactions'>> => {
      const { client, userId } = getAuthenticatedClient(user?.id);
      const competenceMonth = monthKeyFromDate(input.occurredOn);
      const paidOn = input.status === 'paid' ? input.occurredOn : null;
      const trimmedNotes = input.notes?.trim() ? input.notes.trim() : null;

      const { data, error } = await client
        .from('transactions')
        .upsert(
          {
            id: input.id,
            user_id: userId,
            kind: input.kind,
            title: input.title.trim(),
            amount_cents: Math.trunc(input.amountCents),
            category_id: input.categoryId,
            occurred_on: input.occurredOn,
            competence_month: competenceMonth,
            status: input.status,
            paid_on: paidOn,
            notes: trimmedNotes,
          },
          { onConflict: 'id' },
        )
        .select('*')
        .single();

      if (error) {
        throw new Error(translateDbError(error));
      }
      return data;
    },
    onSuccess: async () => {
      const uid = user?.id;
      if (!uid) return;
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.statementAll(uid) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.cashBalance(uid) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.overdueAll(uid) }),
      ]);
    },
  });
}

export interface UpdateTransactionInput {
  id: string;
  title: string;
  amountCents: number;
  categoryId: string | null;
  occurredOn: string;
  competenceMonth: string;
  status: TransactionStatus;
  paidOn: string | null;
  notes: string | null;
  isOverride?: boolean;
}

export function useUpdateTransaction() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: UpdateTransactionInput): Promise<void> => {
      const { client, userId } = getAuthenticatedClient(user?.id);
      const resolvedPaidOn =
        input.status === 'paid' ? (input.paidOn ?? input.occurredOn) : null;
      const trimmedNotes = input.notes?.trim() ? input.notes.trim() : null;

      const updatePayload: {
        title: string;
        amount_cents: number;
        category_id: string | null;
        occurred_on: string;
        competence_month: string;
        status: TransactionStatus;
        paid_on: string | null;
        notes: string | null;
        is_override?: boolean;
      } = {
        title: input.title.trim(),
        amount_cents: Math.trunc(input.amountCents),
        category_id: input.categoryId,
        occurred_on: input.occurredOn,
        competence_month: input.competenceMonth,
        status: input.status,
        paid_on: resolvedPaidOn,
        notes: trimmedNotes,
      };

      if (input.isOverride !== undefined) {
        updatePayload.is_override = input.isOverride;
      }

      const { error } = await client
        .from('transactions')
        .update(updatePayload)
        .eq('id', input.id)
        .eq('user_id', userId);

      if (error) {
        throw new Error(translateDbError(error));
      }
    },
    onSuccess: async () => {
      const uid = user?.id;
      if (!uid) return;
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.statementAll(uid) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.cashBalance(uid) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.overdueAll(uid) }),
      ]);
    },
  });
}

export interface ToggleTransactionPaidInput {
  id: string;
  currentStatus: TransactionStatus;
}

export function useToggleTransactionPaid() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: ToggleTransactionPaidInput): Promise<TransactionStatus> => {
      const { client, userId } = getAuthenticatedClient(user?.id);
      const nextStatus: TransactionStatus = input.currentStatus === 'paid' ? 'pending' : 'paid';
      const paidOn = nextStatus === 'paid' ? todayISODate() : null;

      const { error } = await client
        .from('transactions')
        .update({
          status: nextStatus,
          paid_on: paidOn,
        })
        .eq('id', input.id)
        .eq('user_id', userId);

      if (error) {
        throw new Error(translateDbError(error));
      }
      return nextStatus;
    },
    onSuccess: async () => {
      const uid = user?.id;
      if (!uid) return;
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.statementAll(uid) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.cashBalance(uid) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.overdueAll(uid) }),
      ]);
    },
  });
}

export function useDeleteTransaction() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (id: string): Promise<void> => {
      const { client, userId } = getAuthenticatedClient(user?.id);
      const { error } = await client
        .from('transactions')
        .delete()
        .eq('id', id)
        .eq('user_id', userId);

      if (error) {
        throw new Error(translateDbError(error));
      }
    },
    onSuccess: async () => {
      const uid = user?.id;
      if (!uid) return;
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.statementAll(uid) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.cashBalance(uid) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.overdueAll(uid) }),
      ]);
    },
  });
}

export interface CreateCardPurchaseInput {
  purchaseId: string;
  cardId: string;
  categoryId: string | null;
  description: string;
  inputMode: CardPurchaseInputMode;
  amountCents: number;
  installmentsCount: number;
  startMonth: string;
  purchasedOn: string;
  notes?: string | null;
}

export function useCreateCardPurchase() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: CreateCardPurchaseInput): Promise<string> => {
      const { client } = getAuthenticatedClient(user?.id);
      const trimmedNotes = input.notes?.trim() ? input.notes.trim() : null;

      const { data, error } = await client.rpc('create_card_purchase', {
        p_card_id: input.cardId,
        p_category_id: input.categoryId,
        p_description: input.description.trim(),
        p_input_mode: input.inputMode,
        p_amount_cents: Math.trunc(input.amountCents),
        p_installments_count: Math.trunc(input.installmentsCount),
        p_start_month: input.startMonth,
        p_purchased_on: input.purchasedOn,
        p_notes: trimmedNotes,
        p_purchase_id: input.purchaseId,
      });

      if (error) {
        throw new Error(translateDbError(error));
      }
      return data;
    },
    onSuccess: async () => {
      const uid = user?.id;
      if (!uid) return;
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.statementAll(uid) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.cardMonthDetailsAll(uid) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.cashBalance(uid) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.cardBillPaymentsAll(uid) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.overdueAll(uid) }),
      ]);
    },
  });
}

export interface ToggleCardBillPaidInput {
  cardId: string;
  billingMonth: string;
  currentStatus: CardBillStatus;
  totalCents: number;
}

export function useToggleCardBillPaid() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: ToggleCardBillPaidInput): Promise<CardBillStatus> => {
      const { client, userId } = getAuthenticatedClient(user?.id);
      const nextStatus: CardBillStatus = input.currentStatus === 'paid' ? 'open' : 'paid';
      const paidAmountCents = nextStatus === 'paid' ? Math.max(0, Math.trunc(input.totalCents)) : 0;
      const paidOn = nextStatus === 'paid' ? todayISODate() : null;

      const { error } = await client.from('card_bill_payments').upsert(
        {
          user_id: userId,
          card_id: input.cardId,
          billing_month: input.billingMonth,
          status: nextStatus,
          paid_amount_cents: paidAmountCents,
          paid_on: paidOn,
        },
        { onConflict: 'card_id,billing_month' },
      );

      if (error) {
        throw new Error(translateDbError(error));
      }
      return nextStatus;
    },
    onSuccess: async () => {
      const uid = user?.id;
      if (!uid) return;
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.statementAll(uid) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.cardMonthDetailsAll(uid) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.cashBalance(uid) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.cardBillPaymentsAll(uid) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.overdueAll(uid) }),
      ]);
    },
  });
}

// =============================================================================
// Cartões — Detalhes do mês, edição e exclusão de compras
// =============================================================================

export interface DetailedCardInstallment extends TableRow<'card_installments'> {
  description: string;
  total_cents: number;
  purchased_on: string;
  notes: string | null;
  card: TableRow<'cards'> | null;
  category: StatementCategoryRef | null;
}

export interface CardMonthSummary {
  card: TableRow<'cards'>;
  billingMonth: string;
  status: CardBillStatus;
  totalCents: number;
  paidAmountCents: number;
  paidOn: string | null;
  purchasesCount: number;
  installmentsCount: number;
}

export interface CardMonthDetailsData {
  monthKey: string;
  cards: TableRow<'cards'>[];
  cardSummaries: CardMonthSummary[];
  installments: DetailedCardInstallment[];
  purchases: TableRow<'card_purchases'>[];
  billPayments: TableRow<'card_bill_payments'>[];
  categories: StatementCategoryRef[];
}

export function useCardMonthDetails(monthKey: string) {
  const { user } = useAuth();
  const userId = user?.id;

  return useQuery({
    queryKey: queryKeys.cardMonthDetails(userId ?? 'anon', monthKey),
    enabled: Boolean(supabase && userId && monthKey),
    queryFn: async (): Promise<CardMonthDetailsData> => {
      const { client, userId: uid } = getAuthenticatedClient(userId);

      const [cardsRes, instRes, billPayRes, categoriesRes] = await Promise.all([
        client
          .from('cards')
          .select('*')
          .eq('user_id', uid)
          .order('is_archived', { ascending: true })
          .order('sort_order', { ascending: true })
          .order('name', { ascending: true }),
        client
          .from('card_installments')
          .select('*')
          .eq('user_id', uid)
          .eq('billing_month', monthKey)
          .order('created_at', { ascending: false }),
        client
          .from('card_bill_payments')
          .select('*')
          .eq('user_id', uid)
          .eq('billing_month', monthKey),
        client
          .from('categories')
          .select('id, name, kind, icon, color')
          .eq('user_id', uid)
          .order('sort_order', { ascending: true })
          .order('name', { ascending: true }),
      ]);

      if (cardsRes.error) {
        throw new Error(translateDbError(cardsRes.error));
      }
      if (instRes.error) {
        throw new Error(translateDbError(instRes.error));
      }
      if (billPayRes.error) {
        throw new Error(translateDbError(billPayRes.error));
      }
      if (categoriesRes.error) {
        throw new Error(translateDbError(categoriesRes.error));
      }

      const uniquePurchaseIds = Array.from(new Set(instRes.data.map((row) => row.purchase_id)));
      let purchases: TableRow<'card_purchases'>[] = [];

      if (uniquePurchaseIds.length > 0) {
        const purchasesRes = await client
          .from('card_purchases')
          .select('*')
          .eq('user_id', uid)
          .in('id', uniquePurchaseIds);

        if (purchasesRes.error) {
          throw new Error(translateDbError(purchasesRes.error));
        }
        purchases = purchasesRes.data;
      }

      const purchasesById = new Map<string, TableRow<'card_purchases'>>();
      for (const purchase of purchases) {
        purchasesById.set(purchase.id, purchase);
      }

      const cardsById = new Map<string, TableRow<'cards'>>();
      for (const card of cardsRes.data) {
        cardsById.set(card.id, card);
      }

      const categoriesById = new Map<string, StatementCategoryRef>();
      for (const category of categoriesRes.data) {
        categoriesById.set(category.id, category);
      }

      const paymentsByCard = new Map<string, TableRow<'card_bill_payments'>>();
      for (const payment of billPayRes.data) {
        paymentsByCard.set(payment.card_id, payment);
      }

      const enrichedInstallments: DetailedCardInstallment[] = instRes.data.map((inst) => {
        const purchase = purchasesById.get(inst.purchase_id);
        return {
          ...inst,
          description: purchase?.description ?? 'Compra no cartão',
          total_cents: purchase?.total_cents ?? inst.amount_cents,
          purchased_on: purchase?.purchased_on ?? inst.billing_month,
          notes: purchase?.notes ?? null,
          card: cardsById.get(inst.card_id) ?? null,
          category: inst.category_id ? (categoriesById.get(inst.category_id) ?? null) : null,
        };
      });

      enrichedInstallments.sort((a, b) => {
        if (a.purchased_on !== b.purchased_on) {
          return a.purchased_on < b.purchased_on ? 1 : -1;
        }
        return a.description.localeCompare(b.description, 'pt-BR');
      });

      const installmentsByCard = new Map<string, DetailedCardInstallment[]>();
      for (const inst of enrichedInstallments) {
        const existing = installmentsByCard.get(inst.card_id);
        if (existing) {
          existing.push(inst);
        } else {
          installmentsByCard.set(inst.card_id, [inst]);
        }
      }

      const cardSummaries: CardMonthSummary[] = [];
      for (const card of cardsRes.data) {
        const cardInsts = installmentsByCard.get(card.id) ?? [];
        const payment = paymentsByCard.get(card.id);
        const hasActivity = cardInsts.length > 0 || payment?.status === 'paid';

        if (card.is_archived && !hasActivity) {
          continue;
        }

        const uniquePurchases = new Set<string>();
        let totalCents = 0;
        for (const inst of cardInsts) {
          uniquePurchases.add(inst.purchase_id);
          totalCents += Math.trunc(inst.amount_cents);
        }

        const isPaid = payment?.status === 'paid';
        cardSummaries.push({
          card,
          billingMonth: monthKey,
          status: isPaid ? 'paid' : 'open',
          totalCents,
          paidAmountCents: isPaid ? Math.trunc(payment.paid_amount_cents) : 0,
          paidOn: isPaid ? payment.paid_on : null,
          purchasesCount: uniquePurchases.size,
          installmentsCount: cardInsts.length,
        });
      }

      return {
        monthKey,
        cards: cardsRes.data,
        cardSummaries,
        installments: enrichedInstallments,
        purchases,
        billPayments: billPayRes.data,
        categories: categoriesRes.data,
      };
    },
  });
}

export interface UpdateCardPurchaseDetailsInput {
  purchaseId: string;
  description: string;
  categoryId: string | null;
}

export function useUpdateCardPurchaseDetails() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: UpdateCardPurchaseDetailsInput): Promise<void> => {
      const { client } = getAuthenticatedClient(user?.id);
      const { error } = await client.rpc('update_card_purchase_details', {
        p_purchase_id: input.purchaseId,
        p_description: input.description.trim(),
        p_category_id: input.categoryId,
      });

      if (error) {
        throw new Error(translateDbError(error));
      }
    },
    onSuccess: async () => {
      const uid = user?.id;
      if (!uid) return;
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.statementAll(uid) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.cardMonthDetailsAll(uid) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.cardBillPaymentsAll(uid) }),
      ]);
    },
  });
}

export interface UpdateCardInstallmentAmountInput {
  installmentId: string;
  amountCents: number;
}

export function useUpdateCardInstallmentAmount() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: UpdateCardInstallmentAmountInput): Promise<void> => {
      const { client, userId } = getAuthenticatedClient(user?.id);
      const amountCents = Math.trunc(input.amountCents);
      if (amountCents <= 0) {
        throw new Error('O valor da parcela deve ser maior que zero.');
      }

      const { error } = await client
        .from('card_installments')
        .update({
          amount_cents: amountCents,
          is_override: true,
        })
        .eq('id', input.installmentId)
        .eq('user_id', userId);

      if (error) {
        throw new Error(translateDbError(error));
      }
    },
    onSuccess: async () => {
      const uid = user?.id;
      if (!uid) return;
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.statementAll(uid) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.cardMonthDetailsAll(uid) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.cardBillPaymentsAll(uid) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.overdueAll(uid) }),
      ]);
    },
  });
}

export function useDeleteCardPurchase() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (purchaseId: string): Promise<void> => {
      const { client, userId } = getAuthenticatedClient(user?.id);
      const { error } = await client
        .from('card_purchases')
        .delete()
        .eq('id', purchaseId)
        .eq('user_id', userId);

      if (error) {
        throw new Error(translateDbError(error));
      }
    },
    onSuccess: async () => {
      const uid = user?.id;
      if (!uid) return;
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.statementAll(uid) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.cardMonthDetailsAll(uid) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.cardBillPaymentsAll(uid) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.cashBalance(uid) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.overdueAll(uid) }),
      ]);
    },
  });
}

// =============================================================================
// Financiamentos
// =============================================================================

export interface LoanWithDetails {
  loan: TableRow<'loans'>;
  category: StatementCategoryRef | null;
  installments: TableRow<'loan_installments'>[];
  extraPayments: TableRow<'loan_extra_payments'>[];
  summary: LoanSummary<TableRow<'loan_installments'>>;
}

export function useLoans(options?: { includeArchived?: boolean }) {
  const { user } = useAuth();
  const userId = user?.id;
  const includeArchived = options?.includeArchived ?? false;

  return useQuery({
    queryKey: queryKeys.loans(userId ?? 'anon', includeArchived),
    enabled: Boolean(supabase && userId),
    queryFn: async (): Promise<LoanWithDetails[]> => {
      const { client, userId: uid } = getAuthenticatedClient(userId);

      let loansQuery = client.from('loans').select('*').eq('user_id', uid);
      if (!includeArchived) {
        loansQuery = loansQuery.neq('status', 'archived');
      }

      const [loansRes, categoriesRes] = await Promise.all([
        loansQuery.order('created_at', { ascending: false }),
        client
          .from('categories')
          .select('id, name, kind, icon, color')
          .eq('user_id', uid),
      ]);

      if (loansRes.error) {
        throw new Error(translateDbError(loansRes.error));
      }
      if (categoriesRes.error) {
        throw new Error(translateDbError(categoriesRes.error));
      }

      const loans = loansRes.data;
      if (loans.length === 0) {
        return [];
      }

      const loanIds = loans.map((l) => l.id);

      const [instRes, extraRes] = await Promise.all([
        client
          .from('loan_installments')
          .select('*')
          .eq('user_id', uid)
          .in('loan_id', loanIds)
          .order('installment_number', { ascending: true }),
        client
          .from('loan_extra_payments')
          .select('*')
          .eq('user_id', uid)
          .in('loan_id', loanIds)
          .order('payment_date', { ascending: false })
          .order('created_at', { ascending: false }),
      ]);

      if (instRes.error) {
        throw new Error(translateDbError(instRes.error));
      }
      if (extraRes.error) {
        throw new Error(translateDbError(extraRes.error));
      }

      const categoriesById = new Map<string, StatementCategoryRef>();
      for (const category of categoriesRes.data) {
        categoriesById.set(category.id, category);
      }

      const instsByLoan = new Map<string, TableRow<'loan_installments'>[]>();
      for (const inst of instRes.data) {
        const list = instsByLoan.get(inst.loan_id);
        if (list) {
          list.push(inst);
        } else {
          instsByLoan.set(inst.loan_id, [inst]);
        }
      }

      const extrasByLoan = new Map<string, TableRow<'loan_extra_payments'>[]>();
      for (const extra of extraRes.data) {
        const list = extrasByLoan.get(extra.loan_id);
        if (list) {
          list.push(extra);
        } else {
          extrasByLoan.set(extra.loan_id, [extra]);
        }
      }

      const statusRank: Readonly<Record<LoanStatus, number>> = {
        active: 0,
        settled: 1,
        archived: 2,
      };

      const result: LoanWithDetails[] = loans.map((loan) => {
        const installments = instsByLoan.get(loan.id) ?? [];
        const extraPayments = extrasByLoan.get(loan.id) ?? [];
        return {
          loan,
          category: loan.category_id ? (categoriesById.get(loan.category_id) ?? null) : null,
          installments,
          extraPayments,
          summary: summarizeLoan(loan, installments, extraPayments),
        };
      });

      result.sort((a, b) => {
        const rankDiff = statusRank[a.loan.status] - statusRank[b.loan.status];
        if (rankDiff !== 0) {
          return rankDiff;
        }
        return a.loan.name.localeCompare(b.loan.name, 'pt-BR');
      });

      return result;
    },
  });
}

export interface CreateLoanInput {
  loanId: string;
  name: string;
  installmentAmountCents: number;
  totalInstallments: number;
  initialPaidInstallments: number;
  firstPendingMonth: string;
  dueDay: number | null;
  categoryId: string | null;
  notes?: string | null;
}

export function useCreateLoan() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: CreateLoanInput): Promise<string> => {
      const { client } = getAuthenticatedClient(user?.id);
      const trimmedNotes = input.notes?.trim() ? input.notes.trim() : null;

      const { data, error } = await client.rpc('create_loan', {
        p_name: input.name.trim(),
        p_installment_amount_cents: Math.trunc(input.installmentAmountCents),
        p_total_installments: Math.trunc(input.totalInstallments),
        p_initial_paid_installments: Math.trunc(input.initialPaidInstallments),
        p_first_pending_month: input.firstPendingMonth,
        p_due_day: input.dueDay !== null ? Math.trunc(input.dueDay) : null,
        p_category_id: input.categoryId,
        p_notes: trimmedNotes,
        p_loan_id: input.loanId,
      });

      if (error) {
        throw new Error(translateDbError(error));
      }
      return data;
    },
    onSuccess: async () => {
      const uid = user?.id;
      if (!uid) return;
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.loansAll(uid) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.statementAll(uid) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.cashBalance(uid) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.overdueAll(uid) }),
      ]);
    },
  });
}

export interface ToggleLoanInstallmentInput {
  installmentId: string;
  markPaid: boolean;
  paidOn?: string;
  paidAmountCents?: number | null;
}

export function useToggleLoanInstallment() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: ToggleLoanInstallmentInput): Promise<string> => {
      const { client } = getAuthenticatedClient(user?.id);
      const { data, error } = await client.rpc('toggle_loan_installment', {
        p_installment_id: input.installmentId,
        p_mark_paid: input.markPaid,
        p_paid_on: input.paidOn ?? todayISODate(),
        p_paid_amount_cents:
          input.paidAmountCents !== undefined && input.paidAmountCents !== null
            ? Math.trunc(input.paidAmountCents)
            : null,
      });

      if (error) {
        throw new Error(translateDbError(error));
      }
      return data;
    },
    onSuccess: async () => {
      const uid = user?.id;
      if (!uid) return;
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.loansAll(uid) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.statementAll(uid) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.cashBalance(uid) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.overdueAll(uid) }),
      ]);
    },
  });
}
export interface ApplyLoanAmortizationInput {
  paymentId: string;
  loanId: string;
  amountCents: number;
  strategy: LoanExtraPaymentStrategy;
  installmentsToSettle?: number;
  newInstallmentCents?: number | null;
  paymentDate: string;
  notes?: string | null;
}

export function useApplyLoanAmortization() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: ApplyLoanAmortizationInput): Promise<string> => {
      const { client } = getAuthenticatedClient(user?.id);
      const trimmedNotes = input.notes?.trim() ? input.notes.trim() : null;

      const { data, error } = await client.rpc('apply_loan_amortization', {
        p_loan_id: input.loanId,
        p_amount_cents: Math.trunc(input.amountCents),
        p_strategy: input.strategy,
        p_installments_to_settle:
          input.installmentsToSettle !== undefined
            ? Math.trunc(input.installmentsToSettle)
            : 0,
        p_new_installment_cents:
          input.newInstallmentCents !== undefined && input.newInstallmentCents !== null
            ? Math.trunc(input.newInstallmentCents)
            : null,
        p_payment_date: input.paymentDate,
        p_notes: trimmedNotes,
        p_payment_id: input.paymentId,
      });

      if (error) {
        throw new Error(translateDbError(error));
      }
      return data;
    },
    onSuccess: async () => {
      const uid = user?.id;
      if (!uid) return;
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.loansAll(uid) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.statementAll(uid) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.cashBalance(uid) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.overdueAll(uid) }),
      ]);
    },
  });
}
export interface ArchiveLoanInput {
  loanId: string;
  status: LoanStatus;
}

export function useArchiveLoan() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: ArchiveLoanInput): Promise<void> => {
      const { client, userId } = getAuthenticatedClient(user?.id);
      const { error } = await client
        .from('loans')
        .update({ status: input.status })
        .eq('id', input.loanId)
        .eq('user_id', userId);

      if (error) {
        throw new Error(translateDbError(error));
      }
    },
    onSuccess: async () => {
      const uid = user?.id;
      if (!uid) return;
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.loansAll(uid) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.statementAll(uid) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.overdueAll(uid) }),
      ]);
    },
  });
}

export function useDeleteLoan() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (loanId: string): Promise<void> => {
      const { client, userId } = getAuthenticatedClient(user?.id);
      const { error } = await client
        .from('loans')
        .delete()
        .eq('id', loanId)
        .eq('user_id', userId);

      if (error) {
        throw new Error(translateDbError(error));
      }
    },
    onSuccess: async () => {
      const uid = user?.id;
      if (!uid) return;
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.loansAll(uid) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.statementAll(uid) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.cashBalance(uid) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.overdueAll(uid) }),
      ]);
    },
  });
}

// =============================================================================
// Contas Fixas / Recorrências
// =============================================================================

export interface RecurringRuleWithCategory extends TableRow<'recurring_rules'> {
  category: StatementCategoryRef | null;
}

export function useRecurringRules() {
  const { user } = useAuth();
  const userId = user?.id;

  return useQuery({
    queryKey: queryKeys.recurringRules(userId ?? 'anon'),
    enabled: Boolean(supabase && userId),
    queryFn: async (): Promise<RecurringRuleWithCategory[]> => {
      const { client, userId: uid } = getAuthenticatedClient(userId);

      const [rulesRes, categoriesRes] = await Promise.all([
        client
          .from('recurring_rules')
          .select('*')
          .eq('user_id', uid)
          .order('is_active', { ascending: false })
          .order('kind', { ascending: true })
          .order('title', { ascending: true }),
        client
          .from('categories')
          .select('id, name, kind, icon, color')
          .eq('user_id', uid),
      ]);

      if (rulesRes.error) {
        throw new Error(translateDbError(rulesRes.error));
      }
      if (categoriesRes.error) {
        throw new Error(translateDbError(categoriesRes.error));
      }

      const categoriesById = new Map<string, StatementCategoryRef>();
      for (const category of categoriesRes.data) {
        categoriesById.set(category.id, category);
      }

      return rulesRes.data.map((rule) => ({
        ...rule,
        category: rule.category_id ? (categoriesById.get(rule.category_id) ?? null) : null,
      }));
    },
  });
}

export interface CreateRecurringRuleInput {
  kind: TransactionKind;
  title: string;
  categoryId: string | null;
  amountCents: number;
  dueDay: number | null;
  startMonth: string;
  notes?: string | null;
}

export function useCreateRecurringRule() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: CreateRecurringRuleInput): Promise<TableRow<'recurring_rules'>> => {
      const { client, userId } = getAuthenticatedClient(user?.id);
      const trimmedTitle = input.title.trim();
      const amountCents = Math.trunc(input.amountCents);
      const trimmedNotes = input.notes?.trim() ? input.notes.trim() : null;

      if (trimmedTitle.length === 0 || trimmedTitle.length > 80) {
        throw new Error('O título deve ter entre 1 e 80 caracteres.');
      }
      if (amountCents <= 0) {
        throw new Error('Informe um valor maior que R$ 0,00.');
      }
      if (input.dueDay !== null && (input.dueDay < 1 || input.dueDay > 31)) {
        throw new Error('O dia de vencimento deve estar entre 1 e 31.');
      }

      const { data, error } = await client
        .from('recurring_rules')
        .insert({
          user_id: userId,
          kind: input.kind,
          title: trimmedTitle,
          category_id: input.categoryId,
          amount_cents: amountCents,
          due_day: input.dueDay !== null ? Math.trunc(input.dueDay) : null,
          start_month: input.startMonth,
          is_active: true,
          notes: trimmedNotes,
        })
        .select('*')
        .single();

      if (error) {
        throw new Error(translateDbError(error));
      }

      if (typeof navigator === 'undefined' || navigator.onLine) {
        try {
          await client.rpc('ensure_month_entries', { p_month: input.startMonth });
        } catch {
          // A materialização será repetida automaticamente no próximo acesso ao mês.
        }
      }

      return data;
    },
    onSuccess: async () => {
      const uid = user?.id;
      if (!uid) return;
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.recurringRules(uid) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.statementAll(uid) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.cashBalance(uid) }),
      ]);
    },
  });
}

export interface UpdateRecurringRuleScopeInput {
  ruleId: string;
  effectiveMonth: string;
  scope: RecurringEditScope;
  title: string;
  categoryId: string | null;
  amountCents: number;
  dueDay?: number | null;
  notes?: string | null;
}

export function useUpdateRecurringRuleScope() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: UpdateRecurringRuleScopeInput): Promise<string> => {
      const { client } = getAuthenticatedClient(user?.id);
      const trimmedNotes = input.notes?.trim() ? input.notes.trim() : null;

      const { data, error } = await client.rpc('update_recurring_rule_scope', {
        p_rule_id: input.ruleId,
        p_effective_month: input.effectiveMonth,
        p_scope: input.scope,
        p_title: input.title.trim(),
        p_category_id: input.categoryId,
        p_amount_cents: Math.trunc(input.amountCents),
        p_due_day:
          input.dueDay !== undefined && input.dueDay !== null
            ? Math.trunc(input.dueDay)
            : null,
        p_notes: trimmedNotes,
      });

      if (error) {
        throw new Error(translateDbError(error));
      }
      return data;
    },
    onSuccess: async () => {
      const uid = user?.id;
      if (!uid) return;
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.recurringRules(uid) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.statementAll(uid) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.cashBalance(uid) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.overdueAll(uid) }),
      ]);
    },
  });
}

export interface StopRecurringRuleInput {
  ruleId: string;
  effectiveMonth: string;
  deleteFuturePending?: boolean;
}

export function useStopRecurringRule() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: StopRecurringRuleInput): Promise<void> => {
      const { client } = getAuthenticatedClient(user?.id);

      const { error } = await client.rpc('stop_recurring_rule', {
        p_rule_id: input.ruleId,
        p_effective_month: input.effectiveMonth,
        p_delete_future_pending: input.deleteFuturePending ?? true,
      });

      if (error) {
        throw new Error(translateDbError(error));
      }
    },
    onSuccess: async () => {
      const uid = user?.id;
      if (!uid) return;
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.recurringRules(uid) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.statementAll(uid) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.cashBalance(uid) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.overdueAll(uid) }),
      ]);
    },
  });
}

export function useReactivateRecurringRule() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (ruleId: string): Promise<void> => {
      const { client, userId } = getAuthenticatedClient(user?.id);

      const { error } = await client
        .from('recurring_rules')
        .update({
          is_active: true,
          end_month: null,
        })
        .eq('id', ruleId)
        .eq('user_id', userId);

      if (error) {
        throw new Error(translateDbError(error));
      }
    },
    onSuccess: async () => {
      const uid = user?.id;
      if (!uid) return;
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.recurringRules(uid) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.statementAll(uid) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.cashBalance(uid) }),
      ]);
    },
  });
}
