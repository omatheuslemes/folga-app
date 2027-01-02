import * as DialogPrimitive from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import type { ComponentPropsWithoutRef } from 'react';
import { useBodyScrollLock } from '@/hooks/useBodyScrollLock';
import { cn } from '@/lib/cn';

export const Dialog = DialogPrimitive.Root;
export const DialogTrigger = DialogPrimitive.Trigger;
export const DialogClose = DialogPrimitive.Close;

function DialogBodyScrollLock() {
  useBodyScrollLock(true);
  return null;
}

export function DialogOverlay({
  className,
  ...props
}: ComponentPropsWithoutRef<typeof DialogPrimitive.Overlay>) {
  return (
    <DialogPrimitive.Overlay
      className={cn(
        'folga-dialog-overlay fixed inset-0 z-50 bg-[#0D110E]/55 backdrop-blur-[3px] touch-none overscroll-none',
        className,
      )}
      {...props}
    />
  );
}

export function DialogContent({
  className,
  children,
  showCloseButton = true,
  ...props
}: ComponentPropsWithoutRef<typeof DialogPrimitive.Content> & {
  showCloseButton?: boolean;
}) {
  return (
    <DialogPrimitive.Portal>
      <DialogOverlay />
      <DialogPrimitive.Content
        className={cn(
          'folga-dialog-content folga-sheet-surface will-change-transform fixed inset-x-0 bottom-0 z-50 flex max-h-[90dvh] w-full max-w-full flex-col overflow-x-hidden overflow-y-auto overscroll-none rounded-t-[24px] border-t border-white/75 bg-surface p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] text-fg focus:outline-none dark:border-white/15 md:inset-auto md:top-1/2 md:left-1/2 md:max-w-lg md:-translate-x-1/2 md:-translate-y-1/2 md:rounded-2xl md:border md:border-border md:p-6 md:pb-6 md:dark:border-border',
          className,
        )}
        {...props}
      >
        <DialogBodyScrollLock />
        <div
          aria-hidden="true"
          className="mx-auto mb-3 h-1 w-10 shrink-0 rounded-full bg-border touch-none select-none md:hidden"
        />
        {children}
        {showCloseButton ? (
          <DialogPrimitive.Close
            aria-label="Fechar janela"
            className="absolute top-4 right-4 inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-[10px] text-fg-muted touch-none transition hover:bg-surface-subtle hover:text-fg focus-visible:outline-2 focus-visible:outline-brand"
          >
            <X className="h-4 w-4" />
          </DialogPrimitive.Close>
        ) : null}
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  );
}

export function DialogHeader({
  className,
  ...props
}: ComponentPropsWithoutRef<'div'>) {
  return (
    <div
      className={cn('mb-4 flex shrink-0 flex-col gap-1 pr-9 touch-none select-none', className)}
      {...props}
    />
  );
}

export function DialogTitle({
  className,
  ...props
}: ComponentPropsWithoutRef<typeof DialogPrimitive.Title>) {
  return (
    <DialogPrimitive.Title
      className={cn('text-lg font-semibold tracking-tight text-fg', className)}
      {...props}
    />
  );
}

export function DialogDescription({
  className,
  ...props
}: ComponentPropsWithoutRef<typeof DialogPrimitive.Description>) {
  return (
    <DialogPrimitive.Description
      className={cn('text-sm text-fg-muted', className)}
      {...props}
    />
  );
}
