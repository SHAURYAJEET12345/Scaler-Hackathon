import type { ReactElement } from 'react';
import { NOISE_BANNER_TEXT } from '../domain/constants';
import { useBillState } from '../store/billStore';

/**
 * Amber banner shown when the noise gate rejects an utterance. Nothing was
 * committed to the bill in that case.
 * @returns Banner element, or null when there is no noise.
 */
export function NoiseBanner(): ReactElement | null {
  const { noiseBlocked } = useBillState();
  if (!noiseBlocked) {
    return null;
  }
  return (
    <div
      role="alert"
      className="mx-4 mb-3 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm font-medium text-amber-900"
    >
      {NOISE_BANNER_TEXT}
    </div>
  );
}
