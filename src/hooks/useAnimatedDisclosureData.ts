import { useEffect, useState } from 'react';

const EXIT_CLEANUP_DELAY_MS = 340;

export interface DisclosureMachineState<T> {
  cached: T | null;
  wasOpen: boolean;
  sessionKey: number;
}

export function createInitialDisclosureState<T>(
  data: T | null,
  open: boolean,
): DisclosureMachineState<T> {
  const isOpen = open && data !== null;
  return {
    cached: isOpen ? data : null,
    wasOpen: isOpen,
    sessionKey: isOpen ? 1 : 0,
  };
}

export function reconcileDisclosureState<T>(
  prev: DisclosureMachineState<T>,
  data: T | null,
  open: boolean,
): DisclosureMachineState<T> {
  const isOpen = open && data !== null;

  if (isOpen) {
    if (!prev.wasOpen) {
      return {
        cached: data,
        wasOpen: true,
        sessionKey: prev.sessionKey + 1,
      };
    }

    if (prev.cached !== data) {
      return {
        cached: data,
        wasOpen: true,
        sessionKey: prev.sessionKey,
      };
    }

    return prev;
  }

  if (prev.wasOpen) {
    return {
      cached: prev.cached,
      wasOpen: false,
      sessionKey: prev.sessionKey,
    };
  }

  return prev;
}

export interface AnimatedDisclosureResult<T> {
  data: T | null;
  isOpen: boolean;
  sessionKey: number;
}

/**
 * Mantém o último dado não-nulo em memória durante a animação de saída do Radix Dialog
 * (`data-[state=closed]`) e só limpa após o término da transição.
 */
export function useAnimatedDisclosureData<T>(
  data: T | null,
  open: boolean,
): AnimatedDisclosureResult<T> {
  const [state, setState] = useState<DisclosureMachineState<T>>(() =>
    createInitialDisclosureState(data, open),
  );

  const nextState = reconcileDisclosureState(state, data, open);
  if (nextState !== state) {
    setState(nextState);
  }

  const isOpen = open && data !== null;

  useEffect(() => {
    if (isOpen || nextState.cached === null || typeof window === 'undefined') {
      return;
    }

    const timeoutId = window.setTimeout(() => {
      setState((current) => {
        if (current.wasOpen || current.cached === null) {
          return current;
        }
        return {
          cached: null,
          wasOpen: false,
          sessionKey: current.sessionKey,
        };
      });
    }, EXIT_CLEANUP_DELAY_MS);

    return () => {
      window.clearTimeout(timeoutId);
    };
  }, [isOpen, nextState.cached]);

  return {
    data: nextState.cached,
    isOpen,
    sessionKey: nextState.sessionKey,
  };
}
