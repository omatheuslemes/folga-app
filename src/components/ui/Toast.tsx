import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import { cn } from '@/lib/cn';

export type ToastVariant = 'success' | 'error' | 'info';

export interface ToastOptions {
  title: string;
  description?: string;
  variant?: ToastVariant;
  durationMs?: number;
}

interface ToastItem extends ToastOptions {
  id: string;
  variant: ToastVariant;
}

interface ToastContextValue {
  showToast: (options: ToastOptions) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

const MAX_TOASTS = 3;
const DEFAULT_DURATION_MS = 3500;

function ToastCard({ item, onDismiss }: { item: ToastItem; onDismiss: (id: string) => void }) {
  const Icon =
    item.variant === 'success'
      ? CheckCircle2
      : item.variant === 'error'
        ? AlertCircle
        : Info;

  return (
    <div
      role={item.variant === 'error' ? 'alert' : 'status'}
      aria-live={item.variant === 'error' ? 'assertive' : 'polite'}
      className={cn(
        'pointer-events-auto flex w-full items-start gap-2.5 rounded-2xl border bg-surface px-3.5 py-3 shadow-sm',
        item.variant === 'success'
          ? 'border-positive/30'
          : item.variant === 'error'
            ? 'border-danger/35'
            : 'border-border',
      )}
    >
      <Icon
        className={cn(
          'mt-0.5 h-4 w-4 shrink-0',
          item.variant === 'success'
            ? 'text-positive'
            : item.variant === 'error'
              ? 'text-danger'
              : 'text-fg-muted',
        )}
      />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium leading-snug text-fg">{item.title}</p>
        {item.description ? (
          <p className="mt-0.5 text-xs leading-snug text-fg-muted">{item.description}</p>
        ) : null}
      </div>
      <button
        type="button"
        aria-label="Fechar aviso"
        onClick={() => onDismiss(item.id)}
        className="inline-flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-[8px] text-fg-muted transition hover:bg-surface-subtle hover:text-fg focus-visible:outline-2 focus-visible:outline-brand"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const timersRef = useRef<Map<string, number>>(new Map());

  const dismiss = useCallback((id: string) => {
    const timer = timersRef.current.get(id);
    if (timer !== undefined) {
      window.clearTimeout(timer);
      timersRef.current.delete(id);
    }
    setItems((current) => current.filter((item) => item.id !== id));
  }, []);

  const showToast = useCallback(
    (options: ToastOptions) => {
      const id =
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID()
          : `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

      const next: ToastItem = {
        id,
        title: options.title,
        description: options.description,
        variant: options.variant ?? 'success',
        durationMs: options.durationMs ?? DEFAULT_DURATION_MS,
      };

      setItems((current) => [...current.slice(-(MAX_TOASTS - 1)), next]);

      const timeoutId = window.setTimeout(() => {
        dismiss(id);
      }, next.durationMs ?? DEFAULT_DURATION_MS);

      timersRef.current.set(id, timeoutId);
    },
    [dismiss],
  );

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      for (const timerId of timers.values()) {
        window.clearTimeout(timerId);
      }
      timers.clear();
    };
  }, []);

  const value = useMemo<ToastContextValue>(() => ({ showToast }), [showToast]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        aria-label="Notificações"
        className="pointer-events-none fixed inset-x-3 bottom-[calc(5rem+env(safe-area-inset-bottom,0px))] z-[60] flex flex-col gap-2 md:inset-x-auto md:right-6 md:bottom-6 md:w-88"
      >
        {items.map((item) => (
          <ToastCard key={item.id} item={item} onDismiss={dismiss} />
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error('useToast deve ser usado dentro de <ToastProvider>.');
  }
  return ctx;
}
