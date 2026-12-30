import { QueryClient } from '@tanstack/react-query';
import type { PersistedClient, Persister } from '@tanstack/react-query-persist-client';
import { del, get, set } from 'idb-keyval';

export const PERSIST_STORAGE_KEY = 'folga:react-query-v1';
export const PERSIST_MAX_AGE = 1000 * 60 * 60 * 24;

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      networkMode: 'offlineFirst',
      staleTime: 1000 * 60 * 5,
      gcTime: PERSIST_MAX_AGE,
      retry: 1,
      refetchOnWindowFocus: false,
    },
    mutations: {
      networkMode: 'always',
      retry: false,
      onMutate: () => {
        if (typeof navigator !== 'undefined' && !navigator.onLine) {
          throw new Error('Sem conexão. Conecte-se à internet para salvar esta alteração.');
        }
      },
    },
  },
});

export function createIDBPersister(idbKey: string = PERSIST_STORAGE_KEY): Persister {
  return {
    persistClient: async (client: PersistedClient): Promise<void> => {
      try {
        await set(idbKey, client);
      } catch {
        // IndexedDB may be unavailable (e.g. private browsing restrictions).
      }
    },
    restoreClient: async (): Promise<PersistedClient | undefined> => {
      try {
        return await get<PersistedClient>(idbKey);
      } catch {
        return undefined;
      }
    },
    removeClient: async (): Promise<void> => {
      try {
        await del(idbKey);
      } catch {
        // Ignore cleanup errors when storage is unavailable.
      }
    },
  };
}

export const queryPersister: Persister = createIDBPersister();
