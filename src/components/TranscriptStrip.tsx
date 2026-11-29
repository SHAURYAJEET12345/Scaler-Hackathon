import { useState } from 'react';
import type { FormEvent, ReactElement } from 'react';
import { useBillState } from '../store/billStore';

/** Props for the transcript strip. */
export interface TranscriptStripProps {
  onUtterance: (text: string) => void;
}

/**
 * Shows the raw transcript plus the last reply, and lets the shopkeeper type
 * instead of speaking. Both paths feed the same parser.
 * @param props Text submit callback.
 * @returns Transcript and input strip.
 */
export function TranscriptStrip({ onUtterance }: TranscriptStripProps): ReactElement {
  const [value, setValue] = useState('');
  const { transcript, reply } = useBillState();

  const handleSubmit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    const text = value.trim();
    if (text.length === 0) {
      return;
    }
    setValue('');
    onUtterance(text);
  };

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
      <div className="mb-2 flex items-baseline justify-between gap-2">
        <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
          Raw transcript
        </h2>
        <span className="text-[11px] text-slate-400">Hinglish / Hindi / English</span>
      </div>
      {transcript.length > 0 ? (
        <p className="mb-1 rounded-lg bg-slate-50 px-2 py-1 text-sm text-slate-700">{transcript}</p>
      ) : (
        <p className="mb-1 text-sm text-slate-400">Kuch boliye ya neeche likhiye.</p>
      )}
      {reply.length > 0 ? <p className="mb-2 text-sm text-emerald-800">{reply}</p> : null}
      <form onSubmit={handleSubmit} className="flex gap-2">
        <label htmlFor="typed-utterance" className="sr-only">
          Type an instruction
        </label>
        <input
          id="typed-utterance"
          value={value}
          onChange={(event) => setValue(event.target.value)}
          placeholder="do kilo aloo, ek litre doodh"
          autoComplete="off"
          className="min-h-[44px] flex-1 rounded-xl border border-slate-300 px-3 text-base outline-none focus:border-orange-500"
        />
        <button
          type="submit"
          className="min-h-[44px] rounded-xl bg-slate-900 px-4 text-sm font-semibold text-white active:scale-95"
        >
          Send
        </button>
      </form>
    </section>
  );
}
