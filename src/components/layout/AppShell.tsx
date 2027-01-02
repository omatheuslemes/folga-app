import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import {
  CreditCard,
  LayoutGrid,
  ListOrdered,
  LogOut,
  Moon,
  Plus,
  SlidersHorizontal,
  Sun,
  WifiOff,
  type LucideIcon,
} from 'lucide-react';
import { BrandMark } from '@/components/layout/BrandMark';
import { QuickAddSheet, type QuickAddTab } from '@/components/layout/QuickAddSheet';
import { Button } from '@/components/ui/Button';
import { ThemeToggle } from '@/components/ui/ThemeToggle';
import { useAuth } from '@/providers/AuthProvider';
import { useTheme } from '@/providers/ThemeProvider';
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
  { to: '/ajustes', label: 'Ajustes', shortLabel: 'Ajustes', Icon: SlidersHorizontal },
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
  const { resolvedTheme, setTheme } = useTheme();
  const location = useLocation();
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [quickAddTab, setQuickAddTab] = useState<QuickAddTab>('expense');
  const [quickAddDate, setQuickAddDate] = useState<string | undefined>(undefined);
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator === 'undefined' ? true : navigator.onLine,
  );
  const [navCollapsed, setNavCollapsed] = useState(false);
  const lastScrollYRef = useRef(0);
  const ignoreCollapseUntilRef = useRef(0);

  const isDark = resolvedTheme === 'dark';

  const activeNavItem = useMemo<NavItem>(() => {
    const matched = NAV_ITEMS.find((item) =>
      item.end ? location.pathname === item.to : location.pathname.startsWith(item.to),
    );
    return matched ?? NAV_ITEMS[0]!;
  }, [location.pathname]);

  const ActiveNavIcon = activeNavItem.Icon;

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const currentY = Math.max(0, window.scrollY);
    lastScrollYRef.current = currentY;
    if (currentY <= 48) {
      setNavCollapsed(false);
    }
  }, [location.pathname]);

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

  useEffect(() => {
    if (typeof window === 'undefined') return;
    lastScrollYRef.current = Math.max(0, window.scrollY);

    const handleScroll = () => {
      if (document.body.style.position === 'fixed') {
        return;
      }
      const currentY = Math.max(0, window.scrollY);
      const lastY = lastScrollYRef.current;

      if (currentY <= 48) {
        setNavCollapsed(false);
        lastScrollYRef.current = currentY;
      } else if (currentY - lastY > 6) {
        if (Date.now() >= ignoreCollapseUntilRef.current) {
          setNavCollapsed(true);
        }
        lastScrollYRef.current = currentY;
      } else if (lastY - currentY > 6) {
        setNavCollapsed(false);
        lastScrollYRef.current = currentY;
      }
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', handleScroll);
    };
  }, []);

  const handleExpandNav = useCallback(() => {
    ignoreCollapseUntilRef.current = Date.now() + 350;
    if (typeof window !== 'undefined') {
      lastScrollYRef.current = Math.max(0, window.scrollY);
    }
    setNavCollapsed(false);
  }, []);

  const openQuickAdd = useCallback((options?: OpenQuickAddOptions) => {
    setQuickAddTab(options?.tab ?? 'expense');
    setQuickAddDate(options?.date);
    setQuickAddOpen(true);
  }, []);

  const quickAddValue = useMemo<QuickAddContextValue>(() => ({ openQuickAdd }), [openQuickAdd]);

  return (
    <QuickAddContext.Provider value={quickAddValue}>
      <div className="min-h-dvh bg-bg text-fg md:flex">
        {/* Sidebar Desktop / Tablet */}
        <aside className="hidden md:sticky md:top-0 md:flex md:h-dvh md:w-64 md:shrink-0 md:flex-col md:border-r md:border-border md:bg-surface/92 md:px-4 md:py-5 md:backdrop-blur-md">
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
        <div className="flex min-h-dvh min-w-0 flex-1 flex-col pt-[calc(env(safe-area-inset-top,0px)+4.5rem)] md:pt-0">
          {/* Mobile Floating Liquid Glass Header */}
          <header className="pointer-events-none fixed inset-x-0 top-0 z-30 md:hidden">
            <div
              aria-hidden="true"
              className="liquid-edge-top absolute inset-x-0 top-0 h-[calc(env(safe-area-inset-top,0px)+5.25rem)]"
            />
            <div className="relative flex items-center justify-between px-4 pt-[calc(env(safe-area-inset-top,0px)+0.75rem)] pb-2">
              <Link
                to="/"
                aria-label="Folga — Visão Geral"
                className="liquid-glass folga-motion pointer-events-auto inline-flex h-11 items-center gap-2 rounded-full pl-2 pr-4 transition-transform duration-200 active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-brand"
              >
                <BrandMark className="h-7 w-7 rounded-full" />
                <span className="text-[15px] font-bold tracking-tight text-fg">Folga</span>
              </Link>

              <button
                type="button"
                aria-label={isDark ? 'Mudar para tema claro' : 'Mudar para tema escuro'}
                aria-pressed={isDark}
                onClick={() => setTheme(isDark ? 'light' : 'dark')}
                className="liquid-glass folga-motion pointer-events-auto relative inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-full text-fg transition-transform duration-200 active:scale-95 focus-visible:outline-2 focus-visible:outline-brand"
              >
                <Sun
                  className={cn(
                    'folga-motion absolute h-[18px] w-[18px] transition-[opacity,transform] duration-300 ease-[cubic-bezier(0.32,0.72,0,1)]',
                    isDark ? 'scale-50 -rotate-90 opacity-0' : 'scale-100 rotate-0 opacity-100',
                  )}
                />
                <Moon
                  className={cn(
                    'folga-motion absolute h-[18px] w-[18px] transition-[opacity,transform] duration-300 ease-[cubic-bezier(0.32,0.72,0,1)]',
                    isDark ? 'scale-100 rotate-0 opacity-100' : 'scale-50 rotate-90 opacity-0',
                  )}
                />
              </button>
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

          <main className="mx-auto w-full max-w-6xl flex-1 px-4 pt-2 pb-[calc(7rem+env(safe-area-inset-bottom,0px))] md:px-8 md:py-8 md:pb-8">
            <Outlet />
          </main>
        </div>

        {/* Mobile Bottom Edge Scrim */}
        <div
          aria-hidden="true"
          className="liquid-edge-bottom pointer-events-none fixed inset-x-0 bottom-0 z-30 h-[calc(env(safe-area-inset-bottom,0px)+6.25rem)] md:hidden"
        />

        {/* Mobile Floating Liquid Glass Navigation */}
        <div className="pointer-events-none fixed inset-x-4 bottom-[calc(env(safe-area-inset-bottom,0px)+12px)] z-40 md:hidden">
          <div className="mx-auto flex max-w-md items-center justify-between gap-3">
            <nav
              aria-label="Navegação principal mobile"
              className={cn(
                'liquid-glass folga-motion pointer-events-auto relative flex h-14 min-w-14 items-center overflow-hidden rounded-full transition-[max-width,padding] duration-300 ease-[cubic-bezier(0.32,0.72,0,1)]',
                navCollapsed ? 'max-w-14 px-0' : 'max-w-[290px] px-1.5',
              )}
            >
              <div
                aria-hidden={navCollapsed}
                className={cn(
                  'folga-motion flex items-center gap-0.5 transition-[opacity,transform] duration-250 ease-[cubic-bezier(0.32,0.72,0,1)] sm:gap-1',
                  navCollapsed ? 'pointer-events-none scale-90 opacity-0' : 'scale-100 opacity-100',
                )}
              >
                {NAV_ITEMS.map(({ to, label, shortLabel, Icon, end }) => (
                  <NavLink
                    key={to}
                    to={to}
                    end={end}
                    tabIndex={navCollapsed ? -1 : 0}
                    aria-label={shortLabel}
                    title={label}
                    className={({ isActive }) =>
                      cn(
                        'folga-motion inline-flex shrink-0 items-center justify-center rounded-full border transition-[background-color,border-color,color,transform] duration-200 ease-[cubic-bezier(0.32,0.72,0,1)] focus-visible:outline-2 focus-visible:outline-brand',
                        isActive
                          ? 'liquid-glass-active h-11 gap-1.5 px-3 text-xs font-semibold whitespace-nowrap'
                          : 'h-11 w-9.5 border-transparent text-fg-muted hover:text-fg sm:w-10',
                      )
                    }
                  >
                    {({ isActive }) => (
                      <>
                        <Icon
                          className={cn(
                            'shrink-0',
                            isActive
                              ? 'h-[18px] w-[18px] stroke-[2.2] text-[#9FE870]'
                              : 'h-5 w-5 stroke-[1.8]',
                          )}
                        />
                        {isActive ? (
                          <span className="leading-none whitespace-nowrap">{shortLabel}</span>
                        ) : null}
                      </>
                    )}
                  </NavLink>
                ))}
              </div>

              <button
                type="button"
                aria-label={`Expandir menu (${activeNavItem.shortLabel})`}
                aria-expanded={!navCollapsed}
                tabIndex={navCollapsed ? 0 : -1}
                onClick={handleExpandNav}
                className={cn(
                  'folga-motion absolute inset-0 inline-flex h-14 w-14 cursor-pointer items-center justify-center rounded-full transition-[opacity,transform] duration-250 ease-[cubic-bezier(0.32,0.72,0,1)] active:scale-95 focus-visible:outline-2 focus-visible:outline-brand',
                  navCollapsed
                    ? 'pointer-events-auto scale-100 opacity-100'
                    : 'pointer-events-none scale-75 opacity-0',
                )}
              >
                <ActiveNavIcon className="h-5 w-5 stroke-[2.2] text-[#163300] dark:text-[#9FE870]" />
              </button>
            </nav>

            <button
              type="button"
              aria-label="Novo lançamento"
              onClick={() => openQuickAdd()}
              className="liquid-glass-accent folga-motion pointer-events-auto inline-flex h-14 w-14 shrink-0 cursor-pointer items-center justify-center rounded-full transition-transform duration-200 active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
            >
              <Plus className="h-6 w-6 stroke-[2.5] text-[#163300]" />
            </button>
          </div>
        </div>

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
