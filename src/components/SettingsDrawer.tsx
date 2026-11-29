import type { ReactElement } from 'react';

/** Booleans returned by GET /api/status. */
export interface ServerStatus {
  cloudVoice: boolean;
  llm: boolean;
}

/** Props for the settings drawer. */
export interface SettingsDrawerProps {
  open: boolean;
  onClose: () => void;
  status: ServerStatus | null;
}

/**
 * Settings drawer. It is the only place that talks about cloud voice, and it
 * shows flags only — never a key, a token or an endpoint.
 * @param props Open flag, close callback and server status.
 * @returns Drawer, or null when closed.
 */
export function SettingsDrawer({
  open,
  onClose,
  status,
}: SettingsDrawerProps): ReactElement | null {
  if (!open) {
    return null;
  }
  const cloudVoice = status?.cloudVoice === true;
  const llm = status?.llm === true;
  return (
    <div className="fixed inset-0 z-30 flex justify-end bg-slate-900/40" onClick={onClose}>
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Settings"
        className="h-full w-full max-w-sm overflow-y-auto bg-white p-5 shadow-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-bold">Settings</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="flex h-10 w-10 items-center justify-center rounded-full bg-slate-100 text-xl"
          >
            ×
          </button>
        </div>

        <p className="mb-3 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-sm font-medium text-amber-900">
          {cloudVoice ? 'Cloud voice: ready' : 'Cloud voice: key not set — using browser voice'}
        </p>

        <dl className="space-y-3 text-sm">
          <div>
            <dt className="font-semibold text-slate-700">Voice input</dt>
            <dd className="text-slate-500">
              {cloudVoice
                ? 'Cloud transcription is active. Recorded audio is sent to OpenAI when you tap Stop.'
                : 'Browser mic (Hindi / Hinglish). Typing always works.'}
            </dd>
          </div>
          <div>
            <dt className="font-semibold text-slate-700">Parser</dt>
            <dd className="text-slate-500">
              {llm ? 'Local parser first, optional cloud boost.' : 'Local Hinglish parser.'}
            </dd>
          </div>
          <div>
            <dt className="font-semibold text-slate-700">Voice replies</dt>
            <dd className="text-slate-500">Browser speech synthesis in Hindi (hi-IN).</dd>
          </div>
          <div>
            <dt className="font-semibold text-slate-700">Trust rule</dt>
            <dd className="text-slate-500">
              Amber rows are never billed until you confirm. Noisy audio is never committed.
            </dd>
          </div>
        </dl>

        <p className="mt-5 text-xs text-slate-400">
          Tip: “do kilo aloo, ek litre doodh, aur teen packet Maggi”.
        </p>
      </aside>
    </div>
  );
}
