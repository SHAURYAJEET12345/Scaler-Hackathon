import { useSyncExternalStore } from 'react';

/** Minimal observable store with optional localStorage persistence. */
export interface PersistentStore<T extends object> {
  getState: () => T;
  setState: (patch: Partial<T> | ((state: T) => Partial<T>)) => void;
  replaceState: (next: T) => void;
  subscribe: (listener: () => void) => () => void;
  reset: () => void;
}

/**
 * Reads a persisted snapshot, ignoring corrupt or blocked storage.
 * @param key Storage key.
 * @returns Parsed value, or null.
 */
function readStorage<T>(key: string): T | null {
  if (typeof localStorage === 'undefined') {
    return null;
  }
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

/**
 * Writes a snapshot, ignoring quota or privacy-mode failures.
 * @param key Storage key.
 * @param value State to persist.
 */
function writeStorage<T>(key: string, value: T): void {
  if (typeof localStorage === 'undefined') {
    return;
  }
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* private mode or full quota: keep working in memory */
  }
}

/**
 * Creates a small store that keeps its state in localStorage.
 * @param key Storage key.
 * @param createInitial Builds the seed state.
 * @returns Store with subscribe/getState/setState/reset.
 */
export function createPersistentStore<T extends object>(
  key: string,
  createInitial: () => T,
): PersistentStore<T> {
  let state = readStorage<T>(key) ?? createInitial();
  const listeners = new Set<() => void>();
  const emit = (): void => {
    for (const listener of listeners) {
      listener();
    }
  };
  return {
    getState: () => state,
    setState(patch) {
      const next = typeof patch === 'function' ? patch(state) : patch;
      state = { ...state, ...next };
      writeStorage(key, state);
      emit();
    },
    replaceState(next) {
      state = next;
      writeStorage(key, state);
      emit();
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    reset() {
      state = createInitial();
      writeStorage(key, state);
      emit();
    },
  };
}

/**
 * Subscribes a component to a persistent store.
 * @param store Store created by createPersistentStore.
 * @returns Current state, re-rendering on change.
 */
export function useStoreState<T extends object>(store: PersistentStore<T>): T {
  return useSyncExternalStore(store.subscribe, store.getState, store.getState);
}
