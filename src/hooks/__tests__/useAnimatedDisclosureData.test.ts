import { describe, expect, it } from 'vitest';
import {
  createInitialDisclosureState,
  reconcileDisclosureState,
} from '@/hooks/useAnimatedDisclosureData';

interface SampleItem {
  id: string;
  label: string;
}

describe('useAnimatedDisclosureData state machine', () => {
  it('inicia fechado sem dados em cache quando open é false ou data é null', () => {
    expect(createInitialDisclosureState<SampleItem>(null, false)).toEqual({
      cached: null,
      wasOpen: false,
      sessionKey: 0,
    });
    expect(createInitialDisclosureState<SampleItem>({ id: '1', label: 'A' }, false)).toEqual({
      cached: null,
      wasOpen: false,
      sessionKey: 0,
    });
    expect(createInitialDisclosureState<SampleItem>(null, true)).toEqual({
      cached: null,
      wasOpen: false,
      sessionKey: 0,
    });
  });

  it('inicia aberto com sessionKey 1 quando data e open estão presentes', () => {
    const item = { id: '1', label: 'A' };
    expect(createInitialDisclosureState(item, true)).toEqual({
      cached: item,
      wasOpen: true,
      sessionKey: 1,
    });
  });

  it('preserva cached ao fechar para permitir animação de saída do Dialog', () => {
    const item = { id: '1', label: 'A' };
    const opened = createInitialDisclosureState(item, true);
    const closed = reconcileDisclosureState(opened, null, false);

    expect(closed).toEqual({
      cached: item,
      wasOpen: false,
      sessionKey: 1,
    });
    // Idempotente após fechar
    expect(reconcileDisclosureState(closed, null, false)).toBe(closed);
  });

  it('atualiza cached durante refetch com sheet aberto sem incrementar sessionKey', () => {
    const initial = { id: '1', label: 'A' };
    const updated = { id: '1', label: 'A atualizado' };
    const opened = createInitialDisclosureState(initial, true);

    const refetched = reconcileDisclosureState(opened, updated, true);
    expect(refetched).toEqual({
      cached: updated,
      wasOpen: true,
      sessionKey: 1,
    });
    // Idempotente para a mesma referência
    expect(reconcileDisclosureState(refetched, updated, true)).toBe(refetched);
  });

  it('incrementa sessionKey ao reabrir o mesmo item antes do cleanup', () => {
    const item = { id: '1', label: 'A' };
    const opened = createInitialDisclosureState(item, true);
    const closed = reconcileDisclosureState(opened, item, false);
    const reopened = reconcileDisclosureState(closed, item, true);

    expect(reopened).toEqual({
      cached: item,
      wasOpen: true,
      sessionKey: 2,
    });
  });

  it('substitui cached e incrementa sessionKey ao abrir outro item', () => {
    const first = { id: '1', label: 'A' };
    const second = { id: '2', label: 'B' };
    const openedFirst = createInitialDisclosureState(first, true);
    const closedFirst = reconcileDisclosureState(openedFirst, null, false);
    const openedSecond = reconcileDisclosureState(closedFirst, second, true);

    expect(openedSecond).toEqual({
      cached: second,
      wasOpen: true,
      sessionKey: 2,
    });
  });
});
