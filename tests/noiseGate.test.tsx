import { cleanup, render, screen } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { NoiseBanner } from '../src/components/NoiseBanner';
import { assessConfidence } from '../src/services/NoiseGate';
import { billStore } from '../src/store/billStore';
import { catalogStore } from '../src/store/catalogStore';
import { handleUtterance } from '../src/store/voiceFlow';

describe('noise gate', () => {
  beforeEach(() => {
    localStorage.clear();
    catalogStore.reset();
    billStore.reset();
  });

  afterEach(() => {
    cleanup();
  });

  it('T16 blocks noisy audio and leaves the bill unchanged', () => {
    expect(assessConfidence(0.4).allowed).toBe(false);
    const outcome = handleUtterance('2 kilo aloo', 0.4);
    expect(outcome.blocked).toBe(true);
    expect(billStore.getLines()).toHaveLength(0);
    expect(catalogStore.findItem('aloo')?.stock).toBe(50);
    render(<NoiseBanner />);
    expect(screen.getByText(/Too much background noise/i)).toBeInTheDocument();
  });

  it('T16 allows clean audio through the same gate', () => {
    expect(assessConfidence(0.9).allowed).toBe(true);
    const outcome = handleUtterance('2 kilo aloo', 0.9);
    expect(outcome.blocked).toBe(false);
    expect(billStore.getLines()).toHaveLength(1);
    expect(catalogStore.findItem('aloo')?.stock).toBe(48);
  });
});
