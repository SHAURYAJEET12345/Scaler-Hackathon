import { useCallback, useEffect, useState } from 'react';
import type { ReactElement } from 'react';
import type { PaymentMode } from './domain/types';
import { BillTable } from './components/BillTable';
import { FixChips } from './components/FixChips';
import { MicButton } from './components/MicButton';
import { NoiseBanner } from './components/NoiseBanner';
import { SalesTab } from './components/SalesTab';
import { SettingsDrawer } from './components/SettingsDrawer';
import type { ServerStatus } from './components/SettingsDrawer';
import { StockTab } from './components/StockTab';
import { TranscriptStrip } from './components/TranscriptStrip';
import { fetchServerStatus } from './services/SpeechService';
import { speak } from './services/TtsService';
import { handleUtterance, payBill } from './store/voiceFlow';

type TabKey = 'bill' | 'stock' | 'sales';

const TABS: Array<{ key: TabKey; label: string }> = [
  { key: 'bill', label: 'Bill' },
  { key: 'stock', label: 'Stock' },
  { key: 'sales', label: "Today's Sales" },
];

/**
 * VoiceVyapar main screen: Bill | Stock | Today's Sales, a raw transcript strip
 * and a big mic button at the bottom centre.
 * @returns App shell.
 */
export default function App(): ReactElement {
  const [tab, setTab] = useState<TabKey>('bill');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [status, setStatus] = useState<ServerStatus | null>(null);
  const [autoListenRequest, setAutoListenRequest] = useState(0);

  useEffect(() => {
    let alive = true;
    void fetchServerStatus().then((result) => {
      if (alive) {
        setStatus(result);
      }
    });
    return () => {
      alive = false;
    };
  }, []);

  const submit = useCallback((text: string, confidence?: number): void => {
    const outcome = handleUtterance(text, confidence);
    const shouldListenAgain =
      outcome.needsConfirmation || (outcome.intent === 'add_items' && outcome.committed);
    speak(
      outcome.reply,
      shouldListenAgain ? () => setAutoListenRequest((request) => request + 1) : undefined,
    );
  }, []);

  const pay = useCallback((mode: PaymentMode): void => {
    const outcome = payBill(mode);
    speak(outcome.reply);
  }, []);

  return (
    <div className="min-h-screen pb-44">
      <header className="sticky top-0 z-10 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-xl items-center justify-between px-4 py-3">
          <div>
            <h1 className="text-xl font-extrabold tracking-tight">
              VoiceVyapar<span className="text-orange-500">.</span>
            </h1>
            <p className="text-xs text-slate-500">Bol ke bill banao — typing ki zaroorat nahi.</p>
          </div>
          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            aria-label="Settings"
            className="flex h-11 w-11 items-center justify-center rounded-full bg-slate-100 text-xl"
          >
            <span aria-hidden="true">⚙</span>
          </button>
        </div>
        <div role="tablist" aria-label="Sections" className="mx-auto flex max-w-xl gap-1 px-3 pb-2">
          {TABS.map((entry) => {
            const active = tab === entry.key;
            return (
              <button
                key={entry.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setTab(entry.key)}
                className={`min-h-[44px] flex-1 rounded-xl px-2 text-sm font-semibold transition ${
                  active ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600'
                }`}
              >
                {entry.label}
              </button>
            );
          })}
        </div>
      </header>

      <NoiseBanner />

      <main className="mx-auto w-full max-w-xl space-y-3 px-4 pt-3">
        {tab === 'bill' ? <BillTable onPay={pay} /> : null}
        {tab === 'stock' ? <StockTab /> : null}
        {tab === 'sales' ? <SalesTab /> : null}
        <FixChips />
        <TranscriptStrip onUtterance={submit} />
        <p className="pb-2 text-center text-[11px] text-slate-400">
          Bolein: “do kilo aloo, ek litre doodh, aur teen packet Maggi”
        </p>
      </main>

      {tab === 'bill' ? (
        <MicButton
          onUtterance={submit}
          cloudVoiceAvailable={status?.cloudVoice === true}
          autoListenRequest={autoListenRequest}
        />
      ) : null}
      <SettingsDrawer open={settingsOpen} onClose={() => setSettingsOpen(false)} status={status} />
    </div>
  );
}
