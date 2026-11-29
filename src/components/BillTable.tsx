import type { ReactElement } from 'react';
import { formatINR } from '../domain/money';
import type { PaymentMode } from '../domain/types';
import { formatQtyWithUnit } from '../domain/units';
import { billStore, useBillState } from '../store/billStore';
import { removeDraftLine } from '../store/voiceFlow';

/** Props for the draft bill table. */
export interface BillTableProps {
  onPay: (mode: PaymentMode) => void;
}

/**
 * Draft bill: one card per line, amber for uncertain rows, with the running
 * total and the two settlement buttons.
 * @param props Pay callback.
 * @returns Bill list and totals.
 */
export function BillTable({ onPay }: BillTableProps): ReactElement {
  const { lines, changedLineIds } = useBillState();
  const total = billStore.totalPaise();
  const hasUnconfirmed = lines.some((line) => line.status !== 'accepted');

  return (
    <section aria-labelledby="bill-heading" className="space-y-3">
      <div className="flex items-center justify-between">
        <h2
          id="bill-heading"
          className="text-sm font-semibold uppercase tracking-wide text-slate-500"
        >
          Current bill
        </h2>
        <span className="rounded-full bg-slate-200 px-2 py-0.5 text-xs font-medium text-slate-700">
          {lines.length} item{lines.length === 1 ? '' : 's'}
        </span>
      </div>

      {lines.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-slate-300 bg-white p-4 text-sm text-slate-500">
          Bill khali hai. Boliye:{' '}
          <span className="font-medium">“do kilo aloo, ek litre doodh”</span>
        </p>
      ) : (
        <ul className="space-y-2">
          {lines.map((line) => {
            const needsConfirmation = line.status !== 'accepted';
            const changed = changedLineIds.includes(line.id);
            return (
              <li
                key={line.id}
                className={`flex items-center justify-between gap-3 rounded-2xl border px-3 py-2 ${
                  needsConfirmation
                    ? 'border-amber-400 bg-amber-50'
                    : changed
                      ? 'border-emerald-300 bg-emerald-50'
                      : 'border-slate-200 bg-white'
                }`}
              >
                <div className="min-w-0">
                  <p className="truncate font-semibold">{line.name}</p>
                  <p className="text-xs text-slate-500">
                    {formatQtyWithUnit(line.qty, line.unit)} × {formatINR(line.unitPricePaise)}
                  </p>
                  {needsConfirmation ? (
                    <span className="mt-1 inline-block rounded-full bg-amber-200 px-2 py-0.5 text-[11px] font-semibold text-amber-900">
                      Needs confirmation
                    </span>
                  ) : null}
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-base font-semibold">
                    {needsConfirmation ? '—' : formatINR(line.totalPaise)}
                  </span>
                  <button
                    type="button"
                    onClick={() => removeDraftLine(line.id)}
                    aria-label={`Remove ${line.name}`}
                    className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-100 text-lg text-slate-600 active:scale-95"
                  >
                    ×
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <div className="rounded-2xl border border-slate-200 bg-white p-4">
        <div className="flex items-baseline justify-between">
          <span className="text-sm font-medium text-slate-600">Total</span>
          <span className="text-2xl font-bold" data-testid="bill-total">
            {formatINR(total)}
          </span>
        </div>
        {hasUnconfirmed ? (
          <p className="mt-1 text-xs font-medium text-amber-700">
            Amber item confirm karein — tab hi bill pakka hoga.
          </p>
        ) : null}
        <div className="mt-3 grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => onPay('UPI')}
            disabled={lines.length === 0 || hasUnconfirmed}
            className="min-h-[48px] rounded-xl bg-emerald-600 px-3 text-sm font-semibold text-white disabled:opacity-40"
          >
            Paid by UPI
          </button>
          <button
            type="button"
            onClick={() => onPay('CASH')}
            disabled={lines.length === 0 || hasUnconfirmed}
            className="min-h-[48px] rounded-xl bg-slate-900 px-3 text-sm font-semibold text-white disabled:opacity-40"
          >
            Paid by Cash
          </button>
        </div>
      </div>
    </section>
  );
}
