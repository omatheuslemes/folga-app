import * as Tabs from '@radix-ui/react-tabs';
import {
  AlertCircle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  Download,
  Loader2,
  LogOut,
  Repeat2,
  SlidersHorizontal,
  Tags,
  Wallet,
} from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CategoriesSection } from '@/components/settings/CategoriesSection';
import { RecurringRulesSection } from '@/components/settings/RecurringRulesSection';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { ThemeToggle } from '@/components/ui/ThemeToggle';
import { useToast } from '@/components/ui/Toast';
import {
  useUpdateDefaultCardStartMode,
  useUpdateOpeningBalance,
  useUserSettings,
} from '@/hooks/useFinanceData';
import { cn } from '@/lib/cn';
import { exportFolgaCsv } from '@/lib/csv';
import { currentMonthKey, formatMonthLabel, shiftMonth, todayISODate } from '@/lib/dates';
import { formatBRL, formatCentsForInput, parseSignedBRLToCents } from '@/lib/money';
import { useAuth } from '@/providers/AuthProvider';
import type { CardStartMode } from '@/types/database';

type SettingsTab = 'fixas' | 'categorias' | 'preferencias';

function resolveTab(raw: string | null): SettingsTab {
  if (raw === 'categorias') return 'categorias';
  if (raw === 'preferencias') return 'preferencias';
  return 'fixas';
}

export function RecurringSettingsPage() {
  const { user, signOut } = useAuth();
  const { showToast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const activeTab = resolveTab(searchParams.get('tab'));

  const thisMonth = useMemo(() => currentMonthKey(), []);
  const [exportMonth, setExportMonth] = useState<string>(thisMonth);
  const [exportingScope, setExportingScope] = useState<'month' | 'all' | null>(null);

  const settingsQuery = useUserSettings();
  const updateOpeningBalance = useUpdateOpeningBalance();
  const updateCardStartMode = useUpdateDefaultCardStartMode();

  const [isNegative, setIsNegative] = useState(false);
  const [balanceInput, setBalanceInput] = useState('0,00');
  const [startDate, setStartDate] = useState(() => todayISODate());
  const [initialized, setInitialized] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [savedFeedback, setSavedFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (initialized || settingsQuery.isLoading) return;
    if (settingsQuery.data) {
      const cents = settingsQuery.data.opening_balance_cents;
      setIsNegative(cents < 0);
      setBalanceInput(formatCentsForInput(Math.abs(cents)));
      setStartDate(settingsQuery.data.balance_start_date);
      setInitialized(true);
    } else if (!settingsQuery.isError) {
      setInitialized(true);
    }
  }, [initialized, settingsQuery.data, settingsQuery.isError, settingsQuery.isLoading]);

  const rawParsedCents = parseSignedBRLToCents(balanceInput);
  const resolvedCents =
    rawParsedCents === null
      ? null
      : rawParsedCents < 0
        ? rawParsedCents
        : isNegative && rawParsedCents > 0
          ? -rawParsedCents
          : rawParsedCents;

  const currentCardMode: CardStartMode = settingsQuery.data?.default_card_start_mode ?? 'current';

  const handleTabChange = (value: string) => {
    const next = resolveTab(value);
    setSearchParams(
      (prev) => {
        const params = new URLSearchParams(prev);
        if (next === 'fixas') {
          params.delete('tab');
        } else {
          params.set('tab', next);
        }
        return params;
      },
      { replace: true },
    );
  };

  const handleSaveOpeningBalance = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError(null);
    setSavedFeedback(null);

    if (resolvedCents === null) {
      setFormError('Informe um valor válido em reais (ex.: 1.250,00 ou -250,40).');
      return;
    }

    if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate)) {
      setFormError('Informe uma data base válida.');
      return;
    }

    try {
      await updateOpeningBalance.mutateAsync({
        openingBalanceCents: resolvedCents,
        balanceStartDate: startDate,
      });

      const formatted = formatBRL(resolvedCents);
      setIsNegative(resolvedCents < 0);
      setBalanceInput(formatCentsForInput(Math.abs(resolvedCents)));
      setSavedFeedback(`Saldo inicial salvo: ${formatted}.`);
      showToast({
        title: 'Saldo inicial atualizado',
        description: formatted,
        variant: 'success',
      });
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Não foi possível salvar o saldo inicial.');
    }
  };

  const handleCardStartModeChange = async (mode: CardStartMode) => {
    if (mode === currentCardMode) return;
    try {
      await updateCardStartMode.mutateAsync(mode);
      showToast({
        title: 'Preferência de cartão salva',
        description:
          mode === 'next'
            ? 'Novas compras começarão na fatura do próximo mês.'
            : 'Novas compras começarão na fatura deste mês.',
        variant: 'success',
      });
    } catch (err) {
      showToast({
        title: 'Erro ao salvar preferência',
        description: err instanceof Error ? err.message : 'Tente novamente.',
        variant: 'error',
      });
    }
  };

  const handleExportCsv = async (scope: 'month' | 'all') => {
    if (!user?.id) return;
    setExportingScope(scope);
    try {
      const result = await exportFolgaCsv({
        userId: user.id,
        scope,
        monthKey: exportMonth,
      });
      if (result.rowCount === 0) {
        showToast({
          title: 'Nenhum registro para exportar',
          description:
            scope === 'month'
              ? `Não há movimentações em ${formatMonthLabel(exportMonth, 'short')}.`
              : 'Sua conta ainda não possui lançamentos registrados.',
          variant: 'info',
        });
      } else {
        showToast({
          title: 'CSV exportado',
          description: `${result.rowCount} ${result.rowCount === 1 ? 'linha salva' : 'linhas salvas'} em ${result.filename}`,
          variant: 'success',
        });
      }
    } catch (err) {
      showToast({
        title: 'Erro ao exportar CSV',
        description: err instanceof Error ? err.message : 'Verifique sua conexão e tente novamente.',
        variant: 'error',
      });
    } finally {
      setExportingScope(null);
    }
  };

  return (
    <div className="flex flex-col gap-5">
      <header>
        <h1 className="text-2xl font-bold tracking-tight text-fg">Fixas &amp; Categorias</h1>
        <p className="mt-0.5 text-xs text-fg-muted">
          Gerencie contas recorrentes, categorias personalizadas, preferências e exportação de dados.
        </p>
      </header>

      <Tabs.Root value={activeTab} onValueChange={handleTabChange} className="flex flex-col gap-5">
        <Tabs.List
          aria-label="Seções de fixas, categorias e preferências"
          className="grid w-full max-w-lg grid-cols-3 gap-1 rounded-[10px] border border-border bg-surface p-1"
        >
          <Tabs.Trigger
            value="fixas"
            className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-[8px] border border-transparent px-2.5 py-2 text-xs font-medium text-fg-muted transition focus-visible:outline-2 focus-visible:outline-brand data-[state=active]:border-border data-[state=active]:bg-surface-subtle data-[state=active]:text-fg"
          >
            <Repeat2 className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">Contas fixas</span>
          </Tabs.Trigger>
          <Tabs.Trigger
            value="categorias"
            className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-[8px] border border-transparent px-2.5 py-2 text-xs font-medium text-fg-muted transition focus-visible:outline-2 focus-visible:outline-brand data-[state=active]:border-border data-[state=active]:bg-surface-subtle data-[state=active]:text-fg"
          >
            <Tags className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">Categorias</span>
          </Tabs.Trigger>
          <Tabs.Trigger
            value="preferencias"
            className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-[8px] border border-transparent px-2.5 py-2 text-xs font-medium text-fg-muted transition focus-visible:outline-2 focus-visible:outline-brand data-[state=active]:border-border data-[state=active]:bg-surface-subtle data-[state=active]:text-fg"
          >
            <SlidersHorizontal className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">Preferências</span>
          </Tabs.Trigger>
        </Tabs.List>

        {/* ===================== ABA CONTAS FIXAS ===================== */}
        <Tabs.Content value="fixas" className="focus:outline-none">
          <RecurringRulesSection />
        </Tabs.Content>

        {/* ===================== ABA CATEGORIAS ===================== */}
        <Tabs.Content value="categorias" className="focus:outline-none">
          <CategoriesSection />
        </Tabs.Content>

        {/* ===================== ABA PREFERÊNCIAS & DADOS ===================== */}
        <Tabs.Content value="preferencias" className="focus:outline-none">
          <section className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            {/* Saldo inicial */}
            <Card className="lg:col-span-12">
              <CardHeader>
                <div className="flex items-start gap-3">
                  <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-surface-subtle text-positive">
                    <Wallet className="h-4 w-4" />
                  </span>
                  <div>
                    <CardTitle>Saldo inicial</CardTitle>
                    <CardDescription className="mt-0.5">
                      Movimentações pagas a partir dessa data entram no cálculo do Saldo Atual.
                    </CardDescription>
                  </div>
                </div>
                {settingsQuery.data ? (
                  <span className="font-money shrink-0 rounded-[10px] border border-border bg-surface-subtle px-2.5 py-1 text-xs font-semibold text-fg">
                    {formatBRL(settingsQuery.data.opening_balance_cents)}
                  </span>
                ) : null}
              </CardHeader>

              <CardContent>
                {settingsQuery.isLoading ? (
                  <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
                    <div className="h-10 animate-pulse rounded-[10px] bg-surface-subtle md:col-span-5" />
                    <div className="h-10 animate-pulse rounded-[10px] bg-surface-subtle md:col-span-4" />
                    <div className="h-10 animate-pulse rounded-[10px] bg-surface-subtle md:col-span-3" />
                  </div>
                ) : (
                  <form
                    onSubmit={(e) => void handleSaveOpeningBalance(e)}
                    noValidate
                    className="flex flex-col gap-3"
                  >
                    <div className="grid grid-cols-1 items-end gap-3 md:grid-cols-12">
                      <div className="flex flex-col gap-1.5 md:col-span-5">
                        <label
                          htmlFor="opening-balance-input"
                          className="text-xs font-medium text-fg"
                        >
                          Valor do saldo inicial (R$)
                        </label>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            aria-label={
                              isNegative ? 'Trocar para positivo' : 'Trocar para negativo'
                            }
                            aria-pressed={isNegative}
                            onClick={() => {
                              setIsNegative((current) => !current);
                              setBalanceInput((current) => current.replace(/^[+-]\s*/, ''));
                              setSavedFeedback(null);
                              setFormError(null);
                            }}
                            className={cn(
                              'font-money inline-flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-[10px] border text-base font-semibold transition focus-visible:outline-2 focus-visible:outline-brand',
                              isNegative
                                ? 'border-danger/35 bg-danger-soft text-danger'
                                : 'border-border bg-surface-subtle text-positive',
                            )}
                          >
                            {isNegative ? '−' : '+'}
                          </button>
                          <input
                            id="opening-balance-input"
                            type="text"
                            inputMode="decimal"
                            autoComplete="off"
                            placeholder="0,00"
                            value={balanceInput}
                            onChange={(e) => {
                              const next = e.target.value;
                              if (
                                next.trim().startsWith('-') ||
                                next.trim().startsWith('\u2212')
                              ) {
                                setIsNegative(true);
                              }
                              setBalanceInput(next);
                              setSavedFeedback(null);
                              setFormError(null);
                            }}
                            className="font-money h-10 w-full min-w-0 max-w-full rounded-[10px] border border-border bg-bg px-3 text-base font-semibold text-fg placeholder:text-fg-muted/70 transition focus:border-brand focus:outline-none md:text-sm"
                          />
                        </div>
                      </div>

                      <div className="md:col-span-4">
                        <Input
                          label="Data base do saldo"
                          type="date"
                          className="font-money"
                          value={startDate}
                          onChange={(e) => {
                            setStartDate(e.target.value);
                            setSavedFeedback(null);
                            setFormError(null);
                          }}
                        />
                      </div>

                      <div className="md:col-span-3">
                        <Button
                          type="submit"
                          variant="lime"
                          className="w-full"
                          disabled={updateOpeningBalance.isPending}
                        >
                          {updateOpeningBalance.isPending ? (
                            <>
                              <Loader2 className="h-4 w-4 animate-spin" />
                              <span>Salvando...</span>
                            </>
                          ) : (
                            <span>Salvar saldo inicial</span>
                          )}
                        </Button>
                      </div>
                    </div>

                    {resolvedCents !== null && balanceInput.trim().length > 0 ? (
                      <p className="font-money text-[11px] text-fg-muted">
                        Prévia: {formatBRL(resolvedCents)}
                      </p>
                    ) : null}

                    {formError ? (
                      <div
                        role="alert"
                        className="flex items-start gap-2 rounded-[10px] bg-danger-soft px-3 py-2 text-xs text-danger"
                      >
                        <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                        <span>{formError}</span>
                      </div>
                    ) : null}

                    {savedFeedback ? (
                      <div
                        role="status"
                        className="flex items-start gap-2 rounded-[10px] bg-positive-soft px-3 py-2 text-xs text-positive"
                      >
                        <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                        <span>{savedFeedback}</span>
                      </div>
                    ) : null}
                  </form>
                )}
              </CardContent>
            </Card>

            {/* Cartão de crédito — Mês padrão */}
            <Card className="lg:col-span-6">
              <CardHeader>
                <div className="flex items-start gap-3">
                  <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-surface-subtle text-fg-muted">
                    <CreditCard className="h-4 w-4" />
                  </span>
                  <div>
                    <CardTitle>Cartão de crédito</CardTitle>
                    <CardDescription className="mt-0.5">
                      Fatura inicial padrão ao lançar novas compras no cartão.
                    </CardDescription>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="flex flex-col gap-3">
                <div className="grid grid-cols-2 gap-1 rounded-[10px] border border-border bg-surface-subtle p-1">
                  <button
                    type="button"
                    disabled={updateCardStartMode.isPending}
                    aria-pressed={currentCardMode === 'current'}
                    onClick={() => void handleCardStartModeChange('current')}
                    className={cn(
                      'cursor-pointer rounded-[8px] border py-2 text-xs font-medium transition focus-visible:outline-2 focus-visible:outline-brand disabled:opacity-60',
                      currentCardMode === 'current'
                        ? 'border-border bg-surface text-fg'
                        : 'border-transparent text-fg-muted hover:text-fg',
                    )}
                  >
                    Este mês
                  </button>
                  <button
                    type="button"
                    disabled={updateCardStartMode.isPending}
                    aria-pressed={currentCardMode === 'next'}
                    onClick={() => void handleCardStartModeChange('next')}
                    className={cn(
                      'cursor-pointer rounded-[8px] border py-2 text-xs font-medium transition focus-visible:outline-2 focus-visible:outline-brand disabled:opacity-60',
                      currentCardMode === 'next'
                        ? 'border-border bg-surface text-fg'
                        : 'border-transparent text-fg-muted hover:text-fg',
                    )}
                  >
                    Próximo mês
                  </button>
                </div>
                <p className="text-[11px] leading-relaxed text-fg-muted">
                  Você ainda pode trocar o mês manualmente na hora de registrar cada compra.
                </p>
              </CardContent>
            </Card>

            {/* Aparência */}
            <Card className="lg:col-span-6">
              <CardHeader>
                <div>
                  <CardTitle>Aparência</CardTitle>
                  <CardDescription className="mt-0.5">
                    Escolha entre claro, escuro ou acompanhar o sistema. Sincronizado com sua conta.
                  </CardDescription>
                </div>
              </CardHeader>
              <CardContent>
                <ThemeToggle />
              </CardContent>
            </Card>

            {/* Exportação CSV */}
            <Card className="lg:col-span-12">
              <CardHeader>
                <div className="flex items-start gap-3">
                  <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-surface-subtle text-positive">
                    <Download className="h-4 w-4" />
                  </span>
                  <div>
                    <CardTitle>Exportar CSV</CardTitle>
                    <CardDescription className="mt-0.5">
                      Arquivo compatível com Microsoft Excel PT-BR (separador ponto e vírgula,
                      acentos preservados e proteção contra fórmulas).
                    </CardDescription>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-medium text-fg-muted">Mês:</span>
                  <div className="inline-flex items-center gap-0.5 rounded-[10px] border border-border bg-bg p-0.5">
                    <button
                      type="button"
                      aria-label="Mês anterior para exportação"
                      onClick={() => setExportMonth((curr) => shiftMonth(curr, -1))}
                      className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-[8px] text-fg-muted hover:bg-surface-subtle hover:text-fg"
                    >
                      <ChevronLeft className="h-3.5 w-3.5" />
                    </button>
                    <span className="min-w-24 px-1 text-center text-xs font-semibold text-fg">
                      {formatMonthLabel(exportMonth, 'short')}
                    </span>
                    <button
                      type="button"
                      aria-label="Próximo mês para exportação"
                      onClick={() => setExportMonth((curr) => shiftMonth(curr, 1))}
                      className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-[8px] text-fg-muted hover:bg-surface-subtle hover:text-fg"
                    >
                      <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={exportingScope !== null}
                    onClick={() => void handleExportCsv('month')}
                  >
                    {exportingScope === 'month' ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Download className="h-3.5 w-3.5" />
                    )}
                    <span>Exportar mês atual</span>
                  </Button>
                  <Button
                    variant="primary"
                    size="sm"
                    disabled={exportingScope !== null}
                    onClick={() => void handleExportCsv('all')}
                  >
                    {exportingScope === 'all' ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Download className="h-3.5 w-3.5" />
                    )}
                    <span>Exportar tudo (CSV)</span>
                  </Button>
                </div>
              </CardContent>
            </Card>

            {/* Conta */}
            <Card className="lg:col-span-12">
              <CardHeader>
                <div>
                  <CardTitle>Conta</CardTitle>
                  <CardDescription className="mt-0.5">
                    Sessão autenticada via Supabase Auth.
                  </CardDescription>
                </div>
              </CardHeader>
              <CardContent className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs text-fg-muted">E-mail</p>
                  <p className="mt-0.5 truncate text-sm font-medium text-fg">
                    {user?.email ?? 'Usuário autenticado'}
                  </p>
                </div>
                <Button
                  variant="danger"
                  size="sm"
                  onClick={() => {
                    void signOut();
                  }}
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span>Sair</span>
                </Button>
              </CardContent>
            </Card>
          </section>
        </Tabs.Content>
      </Tabs.Root>
    </div>
  );
}
