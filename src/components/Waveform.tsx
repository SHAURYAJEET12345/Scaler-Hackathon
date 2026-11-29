import type { ReactElement } from 'react';

const BARS = [0.35, 0.65, 0.9, 0.5, 0.8, 0.4, 0.7, 0.55, 0.95, 0.45, 0.75, 0.6];

/** Props for the waveform strip. */
export interface WaveformProps {
  active: boolean;
}

/**
 * Small animated waveform that makes the listening state visible at arm's length.
 * @param props Active flag.
 * @returns Bar strip.
 */
export function Waveform({ active }: WaveformProps): ReactElement {
  return (
    <div
      className="flex h-10 items-end justify-center gap-1"
      aria-hidden="true"
      data-active={active}
    >
      {BARS.map((height, index) => (
        <span
          key={`bar-${index}`}
          className={`w-1.5 rounded-full ${active ? 'animate-pulse bg-orange-500' : 'bg-slate-300'}`}
          style={{
            height: active ? `${Math.round(height * 100)}%` : '14%',
            animationDelay: `${index * 70}ms`,
          }}
        />
      ))}
    </div>
  );
}
