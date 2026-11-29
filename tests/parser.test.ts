import { beforeAll, describe, expect, it } from 'vitest';
import { SEED_SALES_TOTAL_PAISE } from '../src/domain/constants';
import { billStore } from '../src/store/billStore';
import { catalogStore } from '../src/store/catalogStore';
import { ledgerStore } from '../src/store/ledgerStore';
import { handleUtterance } from '../src/store/voiceFlow';

/**
 * Finds one draft line by item name.
 * @param name Item name.
 * @returns The line, or undefined.
 */
function lineFor(name: string) {
  return billStore.getLines().find((line) => line.name === name);
}

describe('parser and voice flow (seed state, in order)', () => {
  beforeAll(() => {
    localStorage.clear();
    catalogStore.reset();
    billStore.reset();
    ledgerStore.reset();
  });

  it('T1 builds an itemised bill with a spoken total', () => {
    const outcome = handleUtterance(
      'Do kilo aloo, ek litre doodh, aur teen packet Maggi ka bill banao',
    );
    expect(lineFor('Aloo')?.qty).toBe(2);
    expect(lineFor('Aloo')?.totalPaise).toBe(6000);
    expect(lineFor('Doodh')?.qty).toBe(1);
    expect(lineFor('Doodh')?.totalPaise).toBe(6000);
    expect(lineFor('Maggi')?.qty).toBe(3);
    expect(lineFor('Maggi')?.totalPaise).toBe(4200);
    expect(billStore.totalPaise()).toBe(16200);
    expect(outcome.reply).toContain('162');
  });

  it('T2 changes a quantity, removes a line and flags changed rows', () => {
    const alooId = lineFor('Aloo')?.id;
    const outcome = handleUtterance('Aloo ko teen kilo kar do aur Maggi hata do');
    expect(lineFor('Aloo')?.qty).toBe(3);
    expect(lineFor('Aloo')?.totalPaise).toBe(9000);
    expect(lineFor('Maggi')).toBeUndefined();
    expect(billStore.totalPaise()).toBe(15000);
    expect(outcome.reply).toContain('150');
    expect(outcome.changedLineIds).toContain(alooId);
    expect(lineFor('Aloo')?.changed).toBe(true);
  });

  it('T3 receives new stock for two items', () => {
    handleUtterance('Naya stock aaya: 20 kilo chawal aur 15 bottle tel jodo');
    expect(catalogStore.findItem('chawal')?.stock).toBe(80);
    expect(catalogStore.findItem('tel')?.stock).toBe(35);
  });

  it('T4 answers a stock query net of the draft reservation', () => {
    const outcome = handleUtterance('Doodh kitna bacha hai?');
    expect(catalogStore.findItem('doodh')?.stock).toBe(19);
    expect(outcome.reply).toContain('19');
    expect(outcome.reply).toContain('stock');
  });

  it('T5 finalises as PAID (UPI) and updates the ledger', () => {
    const outcome = handleUtterance('Bill pakka karo, UPI se payment mila');
    const sales = ledgerStore.getSales();
    const last = sales[sales.length - 1];
    expect(sales).toHaveLength(4);
    expect(last?.paymentMode).toBe('UPI');
    expect(last?.totalPaise).toBe(15000);
    expect(last?.receiptId).toMatch(/^VV-\d{8}-\d{3}$/);
    expect(Number.isNaN(Date.parse(last?.timestamp ?? ''))).toBe(false);
    expect(billStore.getLines()).toHaveLength(0);
    expect(ledgerStore.totalTodayPaise()).toBe(SEED_SALES_TOTAL_PAISE + 15000);
    expect(ledgerStore.totalTodayPaise()).toBe(145000);
    expect(outcome.committed).toBe(true);
    expect(outcome.reply).toContain('1,450');
  });

  it('T6 finalises a new draft as PAID (CASH)', () => {
    handleUtterance('2 packet biscuit add karo');
    const outcome = handleUtterance('Cash mein payment aaya');
    const sales = ledgerStore.getSales();
    expect(sales[sales.length - 1]?.paymentMode).toBe('CASH');
    expect(outcome.committed).toBe(true);
  });

  it('T7 parses packet counts and decimal kilos', () => {
    handleUtterance('5 packet atta aur 2.5 kilo pyaaz add karo');
    expect(lineFor('Atta')?.qty).toBe(5);
    expect(lineFor('Atta')?.totalPaise).toBe(120000);
    expect(lineFor('Pyaaz')?.qty).toBe(2.5);
    expect(lineFor('Pyaaz')?.totalPaise).toBe(10000);
  });

  it('T8 understands dhai, dedh and pav', () => {
    handleUtterance('dhai kilo tamatar');
    expect(lineFor('Tamatar')?.qty).toBe(2.5);
    expect(lineFor('Tamatar')?.totalPaise).toBe(12500);
    handleUtterance('dedh litre doodh');
    expect(lineFor('Doodh')?.qty).toBe(1.5);
    expect(lineFor('Doodh')?.totalPaise).toBe(9000);
    handleUtterance('pav kilo cheeni');
    expect(lineFor('Cheeni')?.qty).toBe(0.25);
    expect(lineFor('Cheeni')?.totalPaise).toBe(1125);
  });

  it('T9 parses Devanagari speech', () => {
    handleUtterance('दो किलो आलू');
    expect(lineFor('Aloo')?.qty).toBe(2);
    expect(lineFor('Aloo')?.totalPaise).toBe(6000);
  });
});
