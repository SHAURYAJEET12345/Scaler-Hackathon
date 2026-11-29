import type { ReactElement } from 'react';
import { speak } from '../services/TtsService';
import { useBillState } from '../store/billStore';
import { resolvePending } from '../store/voiceFlow';

/**
 * Amber fix-chips panel: tapping a name resolves the open question instead of
 * letting the app guess.
 * @returns Chips panel, or null when nothing needs confirmation.
 */
export function FixChips(): ReactElement | null {
  const { chips, question } = useBillState();
  if (chips.length === 0) {
    return null;
  }
  return (
    <section
      aria-label="Fix options"
      className="rounded-2xl border border-amber-300 bg-amber-50/60 p-3"
    >
      {question ? <p className="mb-2 text-sm text-amber-900">{question}</p> : null}
      <div className="flex flex-wrap gap-2">
        {chips.map((chip) => (
          <button
            key={chip}
            type="button"
            onClick={() => {
              const outcome = resolvePending(chip);
              speak(outcome.reply);
            }}
            className="min-h-[44px] rounded-full border border-amber-400 bg-white px-4 text-sm font-semibold text-amber-900 active:scale-95"
          >
            {chip}
          </button>
        ))}
      </div>
    </section>
  );
}
