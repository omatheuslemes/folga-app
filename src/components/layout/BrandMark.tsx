import { cn } from '@/lib/cn';

export interface BrandMarkProps {
  className?: string;
}

export function BrandMark({ className }: BrandMarkProps) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-[#163300]',
        className,
      )}
    >
      <svg viewBox="0 0 32 32" className="h-5 w-5" fill="none">
        <rect x="6" y="7" width="20" height="4.5" rx="2.25" fill="#9FE870" />
        <rect x="6" y="13.75" width="14" height="4.5" rx="2.25" fill="#9FE870" />
        <rect x="6" y="20.5" width="7" height="4.5" rx="2.25" fill="#9FE870" fillOpacity="0.9" />
      </svg>
    </span>
  );
}
