import { STORAGE_KEYS } from '../domain/constants';
import { sumPaise } from '../domain/money';
import type { BillLine, PendingChoice, VoiceState } from '../domain/types';
import { createPersistentStore, useStoreState } from './createStore';

/** Draft bill plus the conversation state that goes with it. */
export interface BillState {
  lines: BillLine[];
  transcript: string;
  reply: string;
  voiceState: VoiceState;
  noiseBlocked: boolean;
  chips: string[];
  question: string | null;
  pending: PendingChoice | null;
  changedLineIds: string[];
}

const store = createPersistentStore<BillState>(STORAGE_KEYS.bill, () => ({
  lines: [],
  transcript: '',
  reply: '',
  voiceState: 'Idle',
  noiseBlocked: false,
  chips: [],
  question: null,
  pending: null,
  changedLineIds: [],
}));

store.setState({
  voiceState: 'Idle',
  noiseBlocked: false,
  pending: null,
  chips: [],
  question: null,
});

/**
 * React hook exposing the draft bill and conversation state.
 * @returns Bill state snapshot.
 */
export function useBillState(): BillState {
  return useStoreState(store);
}

/**
 * Bill store: draft lines, spoken reply, amber rows and pending questions.
 * Stock reservation itself lives in the catalog store and voice flow.
 */
export const billStore = {
  subscribe: store.subscribe,
  getState: store.getState,

  /**
   * Stores the raw transcript of the last utterance.
   * @param transcript Raw words.
   */
  setTranscript(transcript: string): void {
    store.setState({ transcript });
  },

  /**
   * Stores the reply that was shown and spoken.
   * @param reply Reply text.
   */
  setReply(reply: string): void {
    store.setState({ reply });
  },

  /**
   * Moves the voice state machine.
   * @param voiceState New state.
   */
  setVoiceState(voiceState: VoiceState): void {
    store.setState({ voiceState });
  },

  /**
   * Shows or hides the noise banner.
   * @param noiseBlocked Whether the last utterance was blocked.
   */
  setNoiseBlocked(noiseBlocked: boolean): void {
    store.setState({ noiseBlocked });
  },

  /**
   * Replaces the fix chips.
   * @param chips Suggested item names.
   */
  setChips(chips: string[]): void {
    store.setState({ chips });
  },

  /**
   * Sets the open question, if any.
   * @param question Question text or null.
   */
  setQuestion(question: string | null): void {
    store.setState({ question });
  },

  /**
   * Sets the pending choice the app is waiting on.
   * @param pending Pending choice or null.
   */
  setPending(pending: PendingChoice | null): void {
    store.setState({ pending });
  },

  /**
   * Replaces the draft lines and flags the rows that just changed.
   * @param lines New lines.
   * @param changedLineIds Ids of lines to highlight.
   */
  setLines(lines: BillLine[], changedLineIds: string[] = []): void {
    store.setState({ lines, changedLineIds });
  },

  /**
   * Highlights the rows that changed on the last turn.
   * @param changedLineIds Line ids to highlight.
   */
  setChangedLineIds(changedLineIds: string[]): void {
    store.setState({ changedLineIds });
  },

  /**
   * Adds or replaces one draft line.
   * @param line Line to upsert.
   */
  upsertLine(line: BillLine): void {
    const lines = store.getState().lines;
    const exists = lines.some((entry) => entry.id === line.id);
    store.setState({
      lines: exists
        ? lines.map((entry) => (entry.id === line.id ? line : entry))
        : [...lines, line],
    });
  },

  /**
   * Removes one draft line by id.
   * @param lineId Line id.
   */
  removeLine(lineId: string): void {
    store.setState((state) => ({
      lines: state.lines.filter((line) => line.id !== lineId),
    }));
  },

  /**
   * Returns the current draft lines.
   * @returns Draft lines.
   */
  getLines(): BillLine[] {
    return store.getState().lines;
  },

  /**
   * Bill total in paise, counting only accepted lines so amber rows never
   * silently join the total.
   * @returns Total in paise.
   */
  totalPaise(): number {
    return sumPaise(
      store
        .getState()
        .lines.filter((line) => line.status === 'accepted')
        .map((line) => line.totalPaise),
    );
  },

  /**
   * Clears the draft and the pending question state.
   */
  clear(): void {
    store.setState({
      lines: [],
      changedLineIds: [],
      chips: [],
      question: null,
      pending: null,
    });
  },

  /** Clears the whole store including the last transcript and reply. */
  reset(): void {
    store.reset();
  },
};
