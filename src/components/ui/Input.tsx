import { forwardRef, useId, type InputHTMLAttributes } from 'react';
import { cn } from '@/lib/cn';

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  hint?: string;
  error?: string;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { className, id, label, hint, error, ...props },
  ref,
) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const messageId = `${inputId}-message`;

  const isNativePicker =
    props.type === 'date' || props.type === 'time' || props.type === 'month';

  return (
    <div className="flex min-w-0 w-full max-w-full flex-col gap-1.5">
      {label ? (
        <label htmlFor={inputId} className="text-xs font-medium text-fg">
          {label}
        </label>
      ) : null}
      <input
        ref={ref}
        id={inputId}
        aria-invalid={error ? true : undefined}
        aria-describedby={error || hint ? messageId : undefined}
        className={cn(
          'h-10 w-full min-w-0 max-w-full rounded-[10px] border border-border bg-bg px-3 text-base text-fg placeholder:text-fg-muted/70 transition focus-visible:border-brand focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-brand/30 disabled:cursor-not-allowed disabled:opacity-60 md:text-sm',
          isNativePicker ? 'flex items-center py-0 leading-normal appearance-none' : undefined,
          error ? 'border-danger focus-visible:border-danger focus-visible:outline-danger/30' : undefined,
          className,
        )}
        {...props}
      />
      {error ? (
        <p id={messageId} className="text-xs text-danger">
          {error}
        </p>
      ) : hint ? (
        <p id={messageId} className="text-xs text-fg-muted">
          {hint}
        </p>
      ) : null}
    </div>
  );
});
