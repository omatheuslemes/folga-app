import { cn } from '@/lib/cn';

export interface SegmentedBarProps {
  total: number;
  filled: number;
  amortized?: number;
  label?: string;
  maxVisibleSegments?: number;
  className?: string;
}

export function SegmentedBar({
  total,
  filled,
  amortized = 0,
  label = 'Progresso das parcelas',
  maxVisibleSegments = 24,
  className,
}: SegmentedBarProps) {
  const safeTotal = Math.max(0, Math.trunc(total));
  const safePaid = Math.min(safeTotal, Math.max(0, Math.trunc(filled)));
  const safeAmortized = Math.min(safeTotal - safePaid, Math.max(0, Math.trunc(amortized)));
  const safeSettled = safePaid + safeAmortized;
  const useDiscrete = safeTotal > 0 && safeTotal <= maxVisibleSegments;

  if (useDiscrete) {
    return (
      <div
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={safeTotal}
        aria-valuenow={safeSettled}
        className={cn('grid gap-1', className)}
        style={{ gridTemplateColumns: `repeat(${safeTotal}, minmax(0, 1fr))` }}
      >
        {Array.from({ length: safeTotal }, (_, index) => {
          const isPaid = index < safePaid;
          const isAmortized = !isPaid && index < safeSettled;
          return (
            <span
              key={index}
              className={cn(
                'h-2 rounded-full transition-colors',
                isPaid
                  ? 'bg-[#163300] dark:bg-[#2E7D45]'
                  : isAmortized
                    ? 'bg-[#9FE870]'
                    : 'border border-border bg-surface-subtle',
              )}
            />
          );
        })}
      </div>
    );
  }

  const paidPercent = safeTotal > 0 ? Math.round((safePaid / safeTotal) * 1000) / 10 : 0;
  const amortizedPercent =
    safeTotal > 0 ? Math.round((safeAmortized / safeTotal) * 1000) / 10 : 0;

  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={safeTotal}
      aria-valuenow={safeSettled}
      className={cn(
        'flex h-2 w-full overflow-hidden rounded-full border border-border bg-surface-subtle',
        className,
      )}
    >
      {paidPercent > 0 ? (
        <div
          className="h-full bg-[#163300] transition-[width] duration-200 dark:bg-[#2E7D45]"
          style={{ width: `${paidPercent}%` }}
        />
      ) : null}
      {amortizedPercent > 0 ? (
        <div
          className="h-full bg-[#9FE870] transition-[width] duration-200"
          style={{ width: `${amortizedPercent}%` }}
        />
      ) : null}
    </div>
  );
}
