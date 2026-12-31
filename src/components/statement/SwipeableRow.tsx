import {
  useEffect,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from 'react';
import { Check, Loader2, Trash2 } from 'lucide-react';
import { cn } from '@/lib/cn';

const ACTION_WIDTH = 88;
const CORNER_OVERLAP_PX = 16;
const DRAG_THRESHOLD_PX = 12;
const HORIZONTAL_LOCK_RATIO = 1.4;
const LEFT_EDGE_GUARD_PX = 24;
const OPEN_SNAP_RATIO = 0.4;

interface GestureState {
  pointerId: number;
  startX: number;
  startY: number;
  baseOffset: number;
  locked: 'none' | 'horizontal' | 'vertical';
  currentOffset: number;
}

export interface SwipeableRowProps {
  children: ReactNode;
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  onDelete: () => Promise<void> | void;
  isDeleting?: boolean;
  itemLabel?: string;
  disabled?: boolean;
  className?: string;
}

export function SwipeableRow({
  children,
  isOpen,
  onOpenChange,
  onDelete,
  isDeleting = false,
  itemLabel,
  disabled = false,
  className,
}: SwipeableRowProps) {
  const [isDragging, setIsDragging] = useState(false);
  const [dragOffset, setDragOffset] = useState<number | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [prevOpen, setPrevOpen] = useState(isOpen);

  if (prevOpen !== isOpen) {
    setPrevOpen(isOpen);
    if (!isOpen) {
      setConfirming(false);
    }
  }

  const gestureRef = useRef<GestureState | null>(null);
  const suppressNextClickRef = useRef(false);

  const isConfirming = isOpen && confirming;
  const currentOffset = dragOffset !== null ? dragOffset : isOpen ? -ACTION_WIDTH : 0;
  const showTray = isOpen || isDragging || currentOffset < 0;

  useEffect(() => {
    if (!isOpen) return;

    const handleScroll = () => {
      setConfirming(false);
      onOpenChange(false);
    };

    window.addEventListener('scroll', handleScroll, { passive: true, capture: true });
    return () => {
      window.removeEventListener('scroll', handleScroll, { capture: true });
    };
  }, [isOpen, onOpenChange]);

  const handlePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    suppressNextClickRef.current = false;

    if (disabled || isDeleting) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    if (event.clientX < LEFT_EDGE_GUARD_PX) return;

    const baseOffset = isOpen ? -ACTION_WIDTH : 0;
    gestureRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      baseOffset,
      locked: 'none',
      currentOffset: baseOffset,
    };
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const gesture = gestureRef.current;
    if (!gesture || gesture.pointerId !== event.pointerId) return;
    if (gesture.locked === 'vertical') return;

    const dx = event.clientX - gesture.startX;
    const dy = event.clientY - gesture.startY;

    if (gesture.locked === 'none') {
      const absDx = Math.abs(dx);
      const absDy = Math.abs(dy);

      if (absDx > DRAG_THRESHOLD_PX && absDx > absDy * HORIZONTAL_LOCK_RATIO) {
        if (!isOpen && dx > 0) {
          gesture.locked = 'vertical';
          return;
        }
        gesture.locked = 'horizontal';
        setIsDragging(true);
        try {
          event.currentTarget.setPointerCapture(event.pointerId);
        } catch {
          // Alguns navegadores ignoram capture para ponteiros sintéticos
        }
      } else if (absDy > DRAG_THRESHOLD_PX && absDy >= absDx) {
        gesture.locked = 'vertical';
        return;
      } else {
        return;
      }
    }

    const nextOffset = Math.max(-ACTION_WIDTH, Math.min(0, gesture.baseOffset + dx));
    gesture.currentOffset = nextOffset;
    setDragOffset(nextOffset);
  };

  const finishGesture = (event: ReactPointerEvent<HTMLDivElement>, cancelled: boolean) => {
    const gesture = gestureRef.current;
    if (!gesture || gesture.pointerId !== event.pointerId) return;
    gestureRef.current = null;

    if (gesture.locked !== 'horizontal') {
      return;
    }

    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      try {
        event.currentTarget.releasePointerCapture(event.pointerId);
      } catch {
        // Ignora se já foi liberado
      }
    }

    suppressNextClickRef.current = true;
    setIsDragging(false);
    setDragOffset(null);

    if (cancelled) {
      if (!isOpen) {
        setConfirming(false);
        onOpenChange(false);
      }
      return;
    }

    const shouldOpen = -gesture.currentOffset > ACTION_WIDTH * OPEN_SNAP_RATIO;
    if (!shouldOpen) {
      setConfirming(false);
    }
    onOpenChange(shouldOpen);
  };

  const handleClickCapture = (event: ReactMouseEvent<HTMLDivElement>) => {
    if (suppressNextClickRef.current) {
      suppressNextClickRef.current = false;
      event.preventDefault();
      event.stopPropagation();
      return;
    }

    if (isOpen) {
      event.preventDefault();
      event.stopPropagation();
      setConfirming(false);
      onOpenChange(false);
    }
  };

  const handleActionClick = async () => {
    if (disabled || isDeleting) return;

    if (!isConfirming) {
      setConfirming(true);
      return;
    }

    await onDelete();
    setConfirming(false);
    onOpenChange(false);
  };

  return (
    <div className={cn('relative overflow-hidden rounded-2xl', className)}>
      <div
        aria-hidden={!isOpen}
        style={{ width: ACTION_WIDTH + CORNER_OVERLAP_PX, paddingLeft: CORNER_OVERLAP_PX }}
        className={cn(
          'absolute inset-y-0 right-0 flex items-stretch bg-danger transition-opacity duration-150',
          showTray ? 'opacity-100' : 'pointer-events-none opacity-0',
          !isOpen && !isDragging && 'pointer-events-none',
        )}
      >
        <button
          type="button"
          tabIndex={isOpen ? 0 : -1}
          disabled={isDeleting || disabled}
          aria-label={
            isConfirming
              ? `Confirmar exclusão${itemLabel ? ` de ${itemLabel}` : ''}`
              : `Excluir${itemLabel ? ` ${itemLabel}` : ''}`
          }
          onClick={() => void handleActionClick()}
          className={cn(
            'flex w-full cursor-pointer flex-col items-center justify-center gap-1 px-2 text-xs font-semibold text-white transition focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-white disabled:cursor-not-allowed disabled:opacity-70',
            isConfirming ? 'bg-black/20' : 'bg-danger',
          )}
        >
          {isDeleting ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : isConfirming ? (
            <>
              <Check className="h-4 w-4" />
              <span>Confirmar</span>
            </>
          ) : (
            <>
              <Trash2 className="h-4 w-4" />
              <span>Excluir</span>
            </>
          )}
        </button>
      </div>

      <div
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={(event) => finishGesture(event, false)}
        onPointerCancel={(event) => finishGesture(event, true)}
        onClickCapture={handleClickCapture}
        style={{ transform: `translate3d(${currentOffset}px, 0, 0)` }}
        className={cn(
          'relative z-10 touch-pan-y select-none',
          isDragging ? 'transition-none' : 'transition-transform duration-200 ease-out',
        )}
      >
        {children}
      </div>
    </div>
  );
}
