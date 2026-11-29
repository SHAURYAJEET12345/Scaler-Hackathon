import type { ReactElement } from 'react';
import { formatINR } from '../domain/money';
import type { Sale } from '../domain/types';
import { ledgerStore, useSales } from '../store/ledgerStore';

/**
 * Today's turnover and every saved receipt, with Print / Share on the newest one.
 * @returns Sales list.
 */
export function SalesTab(): ReactElement {
  useSales();
  const today = ledgerStore.todaySales();
  const total = ledgerStore.totalTodayPaise();
  const latest: Sale | null = today.length > 0 ? (today[today.length - 1] ?? null) : null;

  const handlePrint = (): void => {
    if (typeof window.print === 'function') {
      window.print();
    }
  };

  const handleShare = async (sale: Sale): Promise<void> => {
    const text = `VoiceVyapar ${sale.receiptId} · ${formatINR(sale.totalPaise)} · ${sale.paymentMode}`;
    try {
      if (navigator.share) {
        await navigator.share({ text });
        return;
      }
      if (navigator.clipboard) {
        await navigator.clipboard.writeText(text);
      }
    } catch {
      /* sharing is optional; the shopkeeper can still print */
    }
  };

  return (
    <section aria-labelledby="sales-heading" className="space-y-3">
      <h2
        id="sales-heading"
        className="text-sm font-semibold uppercase tracking-wide text-slate-500"
      >
        Today&apos;s Sales
      </h2>
      <div className="rounded-2xl border border-slate-200 bg-white p-4">
        <p className="text-sm text-slate-600">Aaj ki kul bikri</p>
        <p className="text-3xl font-bold" data-testid="today-total">
          {formatINR(total)}
        </p>
        <p className="text-xs text-slate-500">{today.length} bills</p>
      </div>

      {today.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-slate-300 bg-white p-4 text-sm text-slate-500">
          Aaj koi bill save nahi hua.
        </p>
      ) : (
        <ul className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200 bg-white">
          {today
            .slice()
            .reverse()
            .map((sale) => (
              <li key={sale.receiptId} className="flex items-center justify-between px-3 py-2">
                <div>
                  <p className="text-sm font-semibold">{sale.receiptId}</p>
                  <p className="text-xs text-slate-500">
                    {new Date(sale.timestamp).toLocaleTimeString('en-IN', {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}{' '}
                    · {sale.paymentMode}
                  </p>
                </div>
                <span className="font-semibold">{formatINR(sale.totalPaise)}</span>
              </li>
            ))}
        </ul>
      )}

      {latest ? (
        <div className="flex gap-2">
          <button
            type="button"
            onClick={handlePrint}
            className="min-h-[44px] flex-1 rounded-xl border border-slate-300 bg-white text-sm font-semibold"
          >
            Print receipt
          </button>
          <button
            type="button"
            onClick={() => void handleShare(latest)}
            className="min-h-[44px] flex-1 rounded-xl border border-slate-300 bg-white text-sm font-semibold"
          >
            Share receipt
          </button>
        </div>
      ) : null}
    </section>
  );
}
