import { describe, expect, it } from 'vitest';
import { seedCatalog } from '../src/data/seed';
import { parseUtterance } from '../src/services/Parser';
import { billStore } from '../src/store/billStore';
import { catalogStore } from '../src/store/catalogStore';
import { handleUtterance } from '../src/store/voiceFlow';

describe('multiple spoken items', () => {
  it('parses each item when a number and unit are spoken together', () => {
    const parsed = parseUtterance('2 kilo aaloo and 1kg pyaaj', seedCatalog());

    expect(
      parsed.actions.map((action) =>
        action.kind === 'add'
          ? { kind: action.kind, name: action.line.name, qty: action.line.qty }
          : { kind: action.kind },
      ),
    ).toEqual([
      { kind: 'add', name: 'Aloo', qty: 2 },
      { kind: 'add', name: 'Pyaaz', qty: 1 },
    ]);
  });

  it('adds both items from one utterance to the bill', () => {
    localStorage.clear();
    catalogStore.reset();
    billStore.reset();

    const outcome = handleUtterance('2 kilo aaloo and 1kg pyaaj');

    expect(outcome.committed).toBe(true);
    expect(billStore.getLines().map(({ name, qty }) => ({ name, qty }))).toEqual([
      { name: 'Aloo', qty: 2 },
      { name: 'Pyaaz', qty: 1 },
    ]);
  });
});
