import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import {
  CreditCard,
  LayoutGrid,
  ListOrdered,
  LogOut,
  Plus,
  Repeat2,
  WifiOff,
  type LucideIcon,
} from 'lucide-react';
import { BrandMark } from '@/components/layout/BrandMark';
import { QuickAddSheet, type QuickAddTab } from '@/components/layout/QuickAddSheet';
import { Button } from '@/components/ui/Button';
import { ThemeToggle } from '@/components/ui/ThemeToggle';
import { useAuth } from '@/providers/AuthProvider';
import { cn } from '@/lib/cn';

interface NavItem {
  to: string;
  label: string;
  shortLabel: string;
  Icon: LucideIcon;
  end?: boolean;
}

const NAV_ITEMS: readonly NavItem[] = [
  { to: '/', label: 'Visão Geral', shortLabel: 'Visão Geral', Icon: LayoutGrid, end: true },
  { to: '/extrato', label: 'Extrato', shortLabel: 'Extrato', Icon: ListOrdered },
  {
    to: '/cartoes',
    label: 'Cartões & Financiamentos',
    shortLabel: 'Cartões',
    Icon: CreditCard,
  },
  { to: '/fixas', label: 'Fixas & Categorias', shortLabel: 'Fixas', Icon: Repeat2 },
];

export interface OpenQuickAddOptions {
  tab?: QuickAddTab;
  date?: string;
}

interface QuickAddContextValue {
  openQuickAdd: (options?: OpenQuickAddOptions) => void;
}

const QuickAddContext = createContext<QuickAddContextValue | null>(null);

export function useQuickAdd(): QuickAddContextValue {
  const ctx = useContext(QuickAddContext);
  if (!ctx) {
    throw new Error('useQuickAdd deve ser usado dentro de <AppShell>.');
  }
  return ctx;
}

export function AppShell() {
  const { user, signOut } = useAuth();
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [quickAddTab, setQuickAddTab] = useState<QuickAddTab>('expense');
  const [quickAddDate, setQuickAddDate] = useState<string | undefined>(undefined);
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator === 'undefined' ? true : navigator.onLine,
  );

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const openQuickAdd = useCallback((options?: OpenQuickAddOptions) => {
    setQuickAddTab(options?.tab ?? 'expense');
    setQuickAddDate(options?.date);
    setQuickAddOpen(true);
  }, []);

  const quickAddValue = useMemo<QuickAddContextValue>(() => ({ openQuickAdd }), [openQuickAdd]);

  const leftMobileItems = NAV_ITEMS.slice(0, 2);
  const rightMobileItems = NAV_ITEMS.slice(2, 4);

  return (
    <QuickAddContext.Provider value={quickAddValue}>
      <div className="min-h-dvh bg-bg text-fg md:flex">
        {/* Sidebar Desktop / Tablet */}
        <aside className="hidden md:sticky md:top-0 md:flex md:h-dvh md:w-64 md:shrink-0 md:flex-col md:border-r md:border-border md:bg-surface md:px-4 md:py-5">
          <div className="flex items-center gap-2.5 px-2">
            <BrandMark />
            <div className="min-w-0">
              <p className="text-base leading-none font-bold tracking-tight text-fg">Folga</p>
              <p className="mt-1 text-[11px] leading-none text-fg-muted">Controle pessoal</p>
            </div>
          </div>

          <Button
            variant="lime"
            size="md"
            className="mt-6 w-full justify-center"
            onClick={() => openQuickAdd()}
          >
            <Plus className="h-4 w-4" />
            <span>Novo lançamento</span>
          </Button>

          <nav aria-label="Navegação principal" className="mt-5 flex flex-1 flex-col gap-1">
            {NAV_ITEMS.map(({ to, label, Icon, end }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                className={({ isActive }) =>
                  cn(
                    'flex items-center gap-2.5 rounded-[10px] px-3 py-2.5 text-sm font-medium transition focus-visible:outline-2 focus-visible:outline-brand',
                    isActive
                      ? 'border border-border bg-surface-subtle text-fg'
                      : 'border border-transparent text-fg-muted hover:bg-surface-subtle/70 hover:text-fg',
                  )
                }
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{label}</span>
              </NavLink>
            ))}
          </nav>

          <div className="mt-auto flex flex-col gap-3 border-t border-border pt-4">
            <ThemeToggle compact />
            {user?.email ? (
              <p className="truncate px-1 text-xs text-fg-muted" title={user.email}>
                {user.email}
              </p>
            ) : null}
            <Button
              variant="ghost"
              size="sm"
              className="w-full justify-start px-2 text-fg-muted hover:text-danger"
              onClick={() => {
                void signOut();
              }}
            >
              <LogOut className="h-4 w-4" />
              <span>Sair</span>
            </Button>
          </div>
        </aside>

        {/* Main Column */}
        <div className="flex min-h-dvh min-w-0 flex-1 flex-col">
          {/* Mobile Header */}
          <header className="pt-safe sticky top-0 z-30 border-b border-border bg-bg/92 backdrop-blur-sm md:hidden">
            <div className="flex h-14 items-center justify-between px-4">
              <div className="flex items-center gap-2.5">
                <BrandMark className="h-7 w-7 rounded-[8px]" />
                <span className="text-base font-bold tracking-tight text-fg">Folga</span>
              </div>
              <ThemeToggle compact className="w-28" />
            </div>
          </header>

          {!isOnline ? (
            <div
              role="status"
              aria-live="polite"
              className="flex items-center justify-center gap-2 border-b border-warning/25 bg-warning-soft px-4 py-1.5 text-center text-xs font-medium text-warning"
            >
              <WifiOff className="h-3.5 w-3.5 shrink-0" />
              <span>
                Você está offline — exibindo os últimos dados salvos no aparelho.
              </span>
            </div>
          ) : null}

          <main className="mx-auto w-full max-w-6xl flex-1 px-4 pt-5 pb-[calc(6rem+env(safe-area-inset-bottom,0px))] md:px-8 md:py-8 md:pb-8">
            <Outlet />
          </main>
        </div>

        {/* Mobile Bottom Navigation */}
        <nav
          aria-label="Navegação inferior"
          className="pb-safe fixed inset-x-0 bottom-0 z-40 border-t border-border bg-surface/96 backdrop-blur-sm md:hidden"
        >
          <div className="grid h-16 grid-cols-5 items-center px-1.5">
            {leftMobileItems.map(({ to, shortLabel, Icon, end }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                className={({ isActive }) =>
                  cn(
                    'flex h-12 flex-col items-center justify-center gap-1 rounded-[10px] text-[10px] font-medium transition focus-visible:outline-2 focus-visible:outline-brand',
                    isActive ? 'text-fg' : 'text-fg-muted',
                  )
                }
              >
                {({ isActive }) => (
                  <>
                    <Icon
                      className={cn(
                        'h-5 w-5',
                        isActive ? 'stroke-[2.2] text-positive' : 'stroke-[1.8]',
                      )}
                    />
                    <span className="leading-none">{shortLabel}</span>
                  </>
                )}
              </NavLink>
            ))}

            <div className="flex items-center justify-center">
              <button
                type="button"
                aria-label="Novo lançamento"
                onClick={() => openQuickAdd()}
                className="inline-flex h-12 w-12 cursor-pointer items-center justify-center rounded-2xl bg-lime text-lime-fg transition active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
              >
                <Plus className="h-6 w-6 stroke-[2.5]" />
              </button>
            </div>

            {rightMobileItems.map(({ to, shortLabel, Icon, end }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                className={({ isActive }) =>
                  cn(
                    'flex h-12 flex-col items-center justify-center gap-1 rounded-[10px] text-[10px] font-medium transition focus-visible:outline-2 focus-visible:outline-brand',
                    isActive ? 'text-fg' : 'text-fg-muted',
                  )
                }
              >
                {({ isActive }) => (
                  <>
                    <Icon
                      className={cn(
                        'h-5 w-5',
                        isActive ? 'stroke-[2.2] text-positive' : 'stroke-[1.8]',
                      )}
                    />
                    <span className="leading-none">{shortLabel}</span>
                  </>
                )}
              </NavLink>
            ))}
          </div>
        </nav>

        <QuickAddSheet
          open={quickAddOpen}
          onOpenChange={setQuickAddOpen}
          initialTab={quickAddTab}
          initialDate={quickAddDate}
        />
      </div>
    </QuickAddContext.Provider>
  );
}
