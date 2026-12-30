import { Monitor, Moon, Sun, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/cn';
import { useTheme } from '@/providers/ThemeProvider';
import type { ThemePreference } from '@/types/database';

interface ThemeOption {
  value: ThemePreference;
  label: string;
  Icon: LucideIcon;
}

const THEME_OPTIONS: readonly ThemeOption[] = [
  { value: 'light', label: 'Claro', Icon: Sun },
  { value: 'dark', label: 'Escuro', Icon: Moon },
  { value: 'system', label: 'Sistema', Icon: Monitor },
];

export interface ThemeToggleProps {
  compact?: boolean;
  className?: string;
}

export function ThemeToggle({ compact = false, className }: ThemeToggleProps) {
  const { theme, setTheme } = useTheme();

  return (
    <div
      role="group"
      aria-label="Selecionar tema"
      className={cn(
        'inline-grid grid-cols-3 gap-1 rounded-[10px] border border-border bg-surface-subtle p-1',
        compact ? 'w-full' : 'w-full sm:w-auto',
        className,
      )}
    >
      {THEME_OPTIONS.map(({ value, label, Icon }) => {
        const active = theme === value;
        return (
          <button
            key={value}
            type="button"
            aria-pressed={active}
            aria-label={`Tema ${label}`}
            onClick={() => setTheme(value)}
            className={cn(
              'inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-[8px] px-2.5 py-1.5 text-xs font-medium transition focus-visible:outline-2 focus-visible:outline-brand',
              active
                ? 'bg-surface text-fg border border-border'
                : 'border border-transparent text-fg-muted hover:text-fg',
            )}
          >
            <Icon className="h-3.5 w-3.5 shrink-0" />
            {compact ? <span className="sr-only">{label}</span> : <span>{label}</span>}
          </button>
        );
      })}
    </div>
  );
}
