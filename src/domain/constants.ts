/** Match score at or above which a spoken name is accepted without asking. */
export const MATCH_ACCEPT_THRESHOLD = 0.8;

/** Match score at or above which the line is shown in amber for confirmation. */
export const MATCH_AMBER_THRESHOLD = 0.5;

/** Voice confidence below which the noise gate blocks the utterance. */
export const NOISE_CONFIDENCE_THRESHOLD = 0.6;

/** How many fix chips we offer for an unclear word. */
export const SUGGESTION_LIMIT = 3;

/** Quantity assumed when the shopkeeper says an item without a number. */
export const DEFAULT_QTY = 1;

/** BCP-47 locale for spoken replies, with an English-India fallback. */
export const SPEECH_LOCALE = 'hi-IN';
export const SPEECH_FALLBACK_LOCALE = 'en-IN';

/** Only endpoint the browser is allowed to call for capability flags. */
export const STATUS_ENDPOINT = '/api/status';
export const TRANSCRIBE_ENDPOINT = '/api/transcribe';

/** Text shown by the noise banner. */
export const NOISE_BANNER_TEXT = 'Too much background noise — speak closer to mic';
export const NOISE_SPEECH_TEXT = 'Shor zyada hai, kripya thoda paas se boliye.';

/** Spoken greeting played when listening starts. */
export const LISTENING_PROMPT = 'Boliye, kya bill banana hai ya stock update karna hai?';

/** Gain applied to raw microphone RMS to produce a 0..1 speaking confidence. */
export const NOISE_RMS_GAIN = 6;

/** How close two candidate scores may be before we ask instead of guessing. */
export const AMBIGUITY_MARGIN = 0.04;

/** Ledger seed: three sales today worth 1,300 rupees in total. */
export const SEED_SALES_TOTAL_PAISE = 130_000;

/** localStorage keys, versioned so a schema change cannot corrupt old state. */
export const STORAGE_KEYS = {
  catalog: 'voicevyapar.catalog.v1',
  bill: 'voicevyapar.bill.v1',
  ledger: 'voicevyapar.ledger.v1',
} as const;

/** Receipt prefix for generated bills. */
export const RECEIPT_PREFIX = 'VV';
