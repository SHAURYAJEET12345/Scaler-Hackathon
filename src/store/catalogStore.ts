import { STORAGE_KEYS } from '../domain/constants';
import { roundQty } from '../domain/units';
import type { CatalogItem } from '../domain/types';
import { seedCatalog } from '../data/seed';
import { createPersistentStore, useStoreState } from './createStore';

/** Persisted catalog state. */
export interface CatalogState {
  items: CatalogItem[];
}

const store = createPersistentStore<CatalogState>(STORAGE_KEYS.catalog, () => ({
  items: seedCatalog(),
}));

/**
 * React hook exposing the current catalog.
 * @returns Catalog items array (stable until stock changes).
 */
export function useCatalogItems(): CatalogItem[] {
  return useStoreState(store).items;
}

/**
 * Catalog store: opening stock plus reservation on add and release on remove.
 */
export const catalogStore = {
  subscribe: store.subscribe,
  getState: store.getState,

  /**
   * Returns the whole catalog.
   * @returns Catalog items.
   */
  getItems(): CatalogItem[] {
    return store.getState().items;
  },

  /**
   * Finds one catalog item by id.
   * @param itemId Item id.
   * @returns Item or undefined.
   */
  findItem(itemId: string): CatalogItem | undefined {
    return store.getState().items.find((item) => item.id === itemId);
  },

  /**
   * Adds received stock to an item.
   * @param itemId Item id.
   * @param qty Quantity received.
   */
  addStock(itemId: string, qty: number): void {
    if (qty <= 0) {
      return;
    }
    store.setState((state) => ({
      items: state.items.map((item) =>
        item.id === itemId ? { ...item, stock: roundQty(item.stock + qty) } : item,
      ),
    }));
  },

  /**
   * Reserves stock for a draft line. Refuses rather than going negative.
   * @param itemId Item id.
   * @param qty Quantity to reserve.
   * @returns True when the stock was reserved.
   */
  reserve(itemId: string, qty: number): boolean {
    const item = catalogStore.findItem(itemId);
    if (!item || qty <= 0 || item.stock + 1e-9 < qty) {
      return false;
    }
    store.setState((state) => ({
      items: state.items.map((entry) =>
        entry.id === itemId ? { ...entry, stock: roundQty(entry.stock - qty) } : entry,
      ),
    }));
    return true;
  },

  /**
   * Returns reserved stock to the shelf when a line is removed or reduced.
   * @param itemId Item id.
   * @param qty Quantity to restore.
   */
  release(itemId: string, qty: number): void {
    if (qty <= 0) {
      return;
    }
    store.setState((state) => ({
      items: state.items.map((item) =>
        item.id === itemId ? { ...item, stock: roundQty(item.stock + qty) } : item,
      ),
    }));
  },

  /** Restores opening stock and catalog (used by tests and the reset button). */
  reset(): void {
    store.reset();
  },
};
