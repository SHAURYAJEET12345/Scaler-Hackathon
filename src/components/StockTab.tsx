import { useState } from 'react';
import type { FormEvent, ReactElement } from 'react';
import { formatINR } from '../domain/money';
import { formatQtyWithUnit } from '../domain/units';
import { catalogStore, useCatalogItems } from '../store/catalogStore';

/** Stock level at or below which a row is flagged for reordering. */
const LOW_STOCK_LIMIT = 5;

/**
 * Stock tab: available quantity per item (already net of reserved draft lines)
 * and a quick "naya stock aaya" form.
 * @returns Stock list and stock-in form.
 */
export function StockTab(): ReactElement {
  const items = useCatalogItems();
  const [itemId, setItemId] = useState(() => items[0]?.id ?? '');
  const [qty, setQty] = useState('10');
  const [note, setNote] = useState<string | null>(null);

  const handleSubmit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    const value = Number.parseFloat(qty);
    const item = catalogStore.findItem(itemId);
    if (!item || !Number.isFinite(value) || value <= 0) {
      setNote('Quantity 0 se badi honi chahiye.');
      return;
    }
    catalogStore.addStock(item.id, value);
    setNote(`${item.name}: +${formatQtyWithUnit(value, item.unit)} stock mein jud gaya.`);
    setQty('');
  };

  return (
    <section aria-labelledby="stock-heading" className="space-y-3">
      <h2
        id="stock-heading"
        className="text-sm font-semibold uppercase tracking-wide text-slate-500"
      >
        Stock
      </h2>
      <ul className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200 bg-white">
        {items.map((item) => {
          const low = item.stock <= LOW_STOCK_LIMIT;
          return (
            <li key={item.id} className="flex items-center justify-between px-3 py-2">
              <div>
                <p className="font-medium">{item.name}</p>
                <p className="text-xs text-slate-500">
                  {formatINR(item.pricePaise)} / {item.unit}
                </p>
              </div>
              <span
                className={`rounded-full px-2 py-0.5 text-sm font-semibold ${
                  low ? 'bg-red-100 text-red-700' : 'bg-emerald-50 text-emerald-800'
                }`}
              >
                {formatQtyWithUnit(item.stock, item.unit)}
              </span>
            </li>
          );
        })}
      </ul>

      <form onSubmit={handleSubmit} className="rounded-2xl border border-slate-200 bg-white p-3">
        <p className="mb-2 text-sm font-medium text-slate-600">Naya stock aaya</p>
        <div className="flex flex-wrap gap-2">
          <label htmlFor="stock-item" className="sr-only">
            Item
          </label>
          <select
            id="stock-item"
            value={itemId}
            onChange={(event) => setItemId(event.target.value)}
            className="min-h-[44px] flex-1 rounded-xl border border-slate-300 px-2 text-sm"
          >
            {items.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>
          <label htmlFor="stock-qty" className="sr-only">
            Quantity
          </label>
          <input
            id="stock-qty"
            value={qty}
            onChange={(event) => setQty(event.target.value)}
            inputMode="decimal"
            className="min-h-[44px] w-24 rounded-xl border border-slate-300 px-3 text-sm"
          />
          <button
            type="submit"
            className="min-h-[44px] rounded-xl bg-orange-500 px-4 text-sm font-semibold text-white active:scale-95"
          >
            Add stock
          </button>
        </div>
        {note ? <p className="mt-2 text-xs text-emerald-700">{note}</p> : null}
      </form>
    </section>
  );
}
