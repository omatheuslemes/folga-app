import { useEffect } from 'react';

interface SavedBodyStyles {
  position: string;
  top: string;
  left: string;
  right: string;
  width: string;
  overflow: string;
  overscrollBehavior: string;
}

let lockCount = 0;
let savedScrollY = 0;
let savedStyles: SavedBodyStyles | null = null;

/**
 * Trava o scroll do fundo no mobile/iOS usando `position: fixed` com contagem
 * de referências para suportar múltiplos sheets/modais empilhados com segurança.
 */
export function useBodyScrollLock(locked: boolean): void {
  useEffect(() => {
    if (!locked || typeof document === 'undefined' || typeof window === 'undefined') {
      return;
    }

    const { style } = document.body;

    if (lockCount === 0) {
      savedScrollY = window.scrollY;
      savedStyles = {
        position: style.position,
        top: style.top,
        left: style.left,
        right: style.right,
        width: style.width,
        overflow: style.overflow,
        overscrollBehavior: style.overscrollBehavior,
      };

      style.position = 'fixed';
      style.top = `-${savedScrollY}px`;
      style.left = '0';
      style.right = '0';
      style.width = '100%';
      style.overflow = 'hidden';
      style.overscrollBehavior = 'none';
    }

    lockCount += 1;

    return () => {
      lockCount = Math.max(0, lockCount - 1);

      if (lockCount === 0 && savedStyles) {
        style.position = savedStyles.position;
        style.top = savedStyles.top;
        style.left = savedStyles.left;
        style.right = savedStyles.right;
        style.width = savedStyles.width;
        style.overflow = savedStyles.overflow;
        style.overscrollBehavior = savedStyles.overscrollBehavior;

        const scrollToRestore = savedScrollY;
        savedStyles = null;
        window.scrollTo(0, scrollToRestore);
      }
    };
  }, [locked]);
}
