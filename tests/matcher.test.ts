import { beforeEach, describe, expect, it } from 'vitest';
import { seedCatalog } from '../src/data/seed';
import { classifyScore, matchItem } from '../src/services/Matcher';
import { parseUtterance } from '../src/services/Parser';
import { billStore } from '../src/store/billStore';
import { catalogStore } from '../src/store/catalogStore';
import { handleUtterance } from '../src/store/voiceFlow';

const items = seedCatalog();

describe('matcher', () => {
  beforeEach(() => {
    localStorage.clear();
    catalogStore.reset();
    billStore.reset();
  });

  it('T10 resolves dialect aliases to the seed catalog', () => {
    const cases: Array<[string, string]> = [
      ['chaval', 'Chawal'],
      ['dudh', 'Doodh'],
      ['aaloo', 'Aloo'],
    ];
    for (const [spoken, expected] of cases) {
      const match = matchItem(spoken, items);
      expect(match.item?.name).toBe(expected);
      expect(classifyScore(match.score)).toBe('accepted');
    }
  });

  it('T11 maps scores onto the three trust states', () => {
    expect(classifyScore(0.85)).toBe('accepted');
    expect(classifyScore(0.65)).toBe('needs_confirmation');
    expect(classifyScore(0.3)).toBe('unknown');
  });

  it('T12 never invents a price for an unknown word', () => {
    const match = matchItem('xyzabc', items);
    expect(classifyScore(match.score)).toBe('unknown');

    const parsed = parseUtterance('2 kilo xyzabc', items);
    const add = parsed.actions.find((action) => action.kind === 'add');
    expect(add?.kind).toBe('add');
    if (add?.kind === 'add') {
      expect(add.line.unitPricePaise).toBeNull();
      expect(add.line.status).toBe('unknown');
    }
    expect(parsed.suggestions).toHaveLength(3);

    const outcome = handleUtterance('2 kilo xyzabc');
    const lines = billStore.getLines();
    expect(lines).toHaveLength(1);
    expect(lines[0]?.status).toBe('unknown');
    expect(lines[0]?.unitPricePaise).toBe(0);
    expect(billStore.totalPaise()).toBe(0);
    expect(outcome.needsConfirmation).toBe(true);
    expect(outcome.chips).toHaveLength(3);
    expect(billStore.getState().transcript).toBe('2 kilo xyzabc');
  });
});
