import { beforeEach, describe, expect, it } from 'vitest';
import { billStore } from '../src/store/billStore';
import { catalogStore } from '../src/store/catalogStore';
import { ledgerStore } from '../src/store/ledgerStore';
import { handleUtterance, removeDraftLine } from '../src/store/voiceFlow';

describe('bill store safety', () => {
  beforeEach(() => {
    localStorage.clear();
    catalogStore.reset();
    billStore.reset();
    ledgerStore.reset();
  });

  it('reserves stock on add and restores it on removal', () => {
    handleUtterance('2 kilo aloo');
    expect(catalogStore.findItem('aloo')?.stock).toBe(48);
    const lineId = billStore.getLines()[0]?.id ?? '';
    removeDraftLine(lineId);
    expect(catalogStore.findItem('aloo')?.stock).toBe(50);
    expect(billStore.getLines()).toHaveLength(0);
  });

  it('adds received stock from a voice instruction', () => {
    handleUtterance('stock mein 5 kilo aloo add karo');
    expect(catalogStore.findItem('aloo')?.stock).toBe(55);
  });

  it('keeps purchased quantities deducted from stock after payment', () => {
    handleUtterance('2 kilo aloo');
    const outcome = handleUtterance('cash mein payment aaya');

    expect(outcome.committed).toBe(true);
    expect(billStore.getLines()).toHaveLength(0);
    expect(catalogStore.findItem('aloo')?.stock).toBe(48);
  });

  it('T13 does not remove an item that is not on the bill', () => {
    const outcome = handleUtterance('Maggi hata do');
    expect(billStore.getLines()).toHaveLength(0);
    expect(outcome.needsConfirmation).toBe(true);
    expect(outcome.reply).toContain('Maggi');
    expect(outcome.reply).toContain('nahi hai');
  });

  it('T14 asks before clearing the whole bill', () => {
    handleUtterance('2 kilo aloo');
    const outcome = handleUtterance('sab hata do');
    expect(billStore.getLines()).toHaveLength(1);
    expect(outcome.needsConfirmation).toBe(true);
    expect(billStore.getState().pending?.kind).toBe('confirm_clear');
    expect(outcome.reply.toLowerCase()).toContain('poora bill');
  });

  it('T15 refuses an addition that would make stock negative', () => {
    const outcome = handleUtterance('60 kilo aloo');
    expect(billStore.getLines()).toHaveLength(0);
    expect(catalogStore.findItem('aloo')?.stock).toBe(50);
    expect(outcome.reply).toContain('stock');
    expect(outcome.needsConfirmation).toBe(true);
  });
});
