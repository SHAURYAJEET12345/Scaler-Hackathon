import {
  SPEECH_FALLBACK_LOCALE,
  SPEECH_LOCALE,
  STATUS_ENDPOINT,
  TRANSCRIBE_ENDPOINT,
} from '../domain/constants';

/** Callbacks the UI provides for one listening session. */
export interface SpeechHandlers {
  onTranscript: (text: string, confidence?: number) => void;
  onError: (message: string) => void;
  onEnd: () => void;
  onProcessing?: () => void;
}

/** Interface both the browser recogniser and a cloud proxy would implement. */
export interface SpeechServiceApi {
  isSupported: () => boolean;
  start: (handlers: SpeechHandlers) => boolean;
  stop: () => void;
  cancel?: () => void;
}

interface SpeechAlternative {
  transcript: string;
  confidence: number;
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onresult: ((event: { results: ArrayLike<ArrayLike<SpeechAlternative>> }) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
}

type RecognitionCtor = new () => SpeechRecognitionLike;

/**
 * Reads the vendor-prefixed recogniser from the browser window.
 * @returns Constructor, or null when the browser has no speech recognition.
 */
function getRecognitionCtor(): RecognitionCtor | null {
  if (typeof window === 'undefined') {
    return null;
  }
  const scope = window as unknown as {
    SpeechRecognition?: RecognitionCtor;
    webkitSpeechRecognition?: RecognitionCtor;
  };
  return scope.SpeechRecognition ?? scope.webkitSpeechRecognition ?? null;
}

/**
 * Web Speech API implementation of the speech service. Hindi-India is tried
 * first and English-India is used when the browser rejects that locale.
 */
export class BrowserSpeechService implements SpeechServiceApi {
  private recognition: SpeechRecognitionLike | null = null;

  /**
   * Reports whether this browser can listen at all.
   * @returns True when a recogniser constructor exists.
   */
  isSupported(): boolean {
    return getRecognitionCtor() !== null;
  }

  /**
   * Starts listening and forwards the best transcript to the caller.
   * @param handlers Transcript, error and end callbacks.
   * @returns True when recognition started.
   */
  start(handlers: SpeechHandlers): boolean {
    const ctor = getRecognitionCtor();
    if (!ctor) {
      handlers.onError('unsupported');
      return false;
    }
    this.stop();
    const recognition = new ctor();
    recognition.lang = SPEECH_LOCALE;
    recognition.continuous = false;
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;
    let retriedWithFallback = false;
    recognition.onresult = (event) => {
      const results = event.results;
      const last = results[results.length - 1];
      const alternative = last ? last[0] : undefined;
      const text = alternative?.transcript.trim() ?? '';
      if (text.length === 0) {
        return;
      }
      const confidence = alternative && alternative.confidence > 0 ? alternative.confidence : 0.9;
      handlers.onTranscript(text, confidence);
    };
    recognition.onerror = (event) => {
      if (event.error === 'language-not-supported' && !retriedWithFallback) {
        retriedWithFallback = true;
        recognition.lang = SPEECH_FALLBACK_LOCALE;
        try {
          recognition.start();
          return;
        } catch {
          handlers.onError('start_failed');
          return;
        }
      }
      if (event.error === 'no-speech' || event.error === 'aborted') {
        handlers.onEnd();
        return;
      }
      handlers.onError(event.error ?? 'speech_error');
    };
    recognition.onend = () => {
      this.recognition = null;
      handlers.onEnd();
    };
    this.recognition = recognition;
    try {
      recognition.start();
      return true;
    } catch {
      this.recognition = null;
      handlers.onError('start_failed');
      return false;
    }
  }

  /** Aborts the current recognition session, if any. */
  stop(): void {
    if (!this.recognition) {
      return;
    }
    const active = this.recognition;
    this.recognition = null;
    try {
      active.abort();
    } catch {
      /* the browser may already have ended the session */
    }
  }
}

const MAX_RECORDING_MS = 30_000;
const RECORDING_MIME_TYPES = [
  'audio/webm;codecs=opus',
  'audio/webm',
  'audio/ogg;codecs=opus',
  'audio/mp4',
];

/**
 * Records a short clip and sends it to the server-side Whisper proxy.
 * The server key is never sent to the browser.
 */
export class CloudSpeechService implements SpeechServiceApi {
  private recorder: MediaRecorder | null = null;
  private stream: MediaStream | null = null;
  private handlers: SpeechHandlers | null = null;
  private chunks: Blob[] = [];
  private timer: ReturnType<typeof setTimeout> | null = null;
  private session = 0;
  private pending = false;

  isSupported(): boolean {
    return (
      typeof navigator !== 'undefined' &&
      typeof navigator.mediaDevices?.getUserMedia === 'function' &&
      typeof MediaRecorder !== 'undefined'
    );
  }

  start(handlers: SpeechHandlers): boolean {
    if (typeof window !== 'undefined' && !window.isSecureContext) {
      handlers.onError('insecure_context');
      return false;
    }
    if (!this.isSupported()) {
      handlers.onError('capture_unsupported');
      return false;
    }

    this.cancel();
    const session = ++this.session;
    this.handlers = handlers;
    this.pending = true;

    void navigator.mediaDevices
      .getUserMedia({ audio: true })
      .then((stream) => {
        if (session !== this.session) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }

        this.pending = false;
        this.stream = stream;
        try {
          const mimeType = RECORDING_MIME_TYPES.find((type) => MediaRecorder.isTypeSupported(type));
          const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
          this.recorder = recorder;
          this.chunks = [];
          recorder.ondataavailable = (event) => {
            if (event.data.size > 0) {
              this.chunks.push(event.data);
            }
          };
          recorder.onerror = () => this.fail(session, 'recording_failed');
          recorder.onstop = () => {
            void this.transcribe(session, recorder);
          };
          recorder.start();
          this.timer = setTimeout(() => this.stop(), MAX_RECORDING_MS);
        } catch {
          this.fail(session, 'recording_failed');
        }
      })
      .catch((error: unknown) => {
        const name =
          typeof error === 'object' && error !== null && 'name' in error ? String(error.name) : '';
        const code =
          name === 'NotAllowedError' || name === 'SecurityError'
            ? 'not-allowed'
            : name === 'NotFoundError' || name === 'NotReadableError'
              ? 'audio-capture'
              : 'recording_failed';
        this.fail(session, code);
      });

    return true;
  }

  stop(): void {
    if (this.pending) {
      const handlers = this.handlers;
      this.cancel();
      handlers?.onEnd();
      return;
    }

    if (this.recorder?.state === 'recording') {
      this.clearTimer();
      this.recorder.stop();
    }
  }

  cancel(): void {
    this.session += 1;
    this.clearTimer();
    const recorder = this.recorder;
    this.recorder = null;
    this.handlers = null;
    this.pending = false;
    this.chunks = [];
    if (recorder) {
      recorder.onstop = null;
      recorder.onerror = null;
      if (recorder.state !== 'inactive') {
        try {
          recorder.stop();
        } catch {
          // The recorder may have stopped while cleanup was running.
        }
      }
    }
    this.stopTracks();
  }

  private async transcribe(session: number, recorder: MediaRecorder): Promise<void> {
    if (session !== this.session) {
      return;
    }
    this.clearTimer();
    this.recorder = null;
    this.stopTracks();
    const handlers = this.handlers;
    this.handlers = null;
    const mimeType = recorder.mimeType || 'audio/webm';
    const blob = new Blob(this.chunks, { type: mimeType });
    this.chunks = [];

    if (!handlers) {
      return;
    }
    if (blob.size === 0) {
      this.finish(session, handlers, 'empty_recording');
      return;
    }

    handlers.onProcessing?.();
    try {
      const audioBase64 = await this.toBase64(blob);
      let response: Response;
      try {
        response = await fetch(TRANSCRIBE_ENDPOINT, {
          method: 'POST',
          headers: { 'content-type': 'application/json', accept: 'application/json' },
          body: JSON.stringify({ audioBase64, mimeType }),
        });
      } catch {
        throw new Error('transcription_network');
      }

      let data: unknown;
      try {
        data = await response.json();
      } catch {
        throw new Error('transcription_failed');
      }
      if (session !== this.session) {
        return;
      }
      if (!response.ok) {
        const error =
          typeof data === 'object' &&
          data !== null &&
          'error' in data &&
          typeof data.error === 'string'
            ? data.error
            : 'transcription_failed';
        handlers.onError(error);
      } else {
        const text =
          typeof data === 'object' &&
          data !== null &&
          'text' in data &&
          typeof data.text === 'string'
            ? data.text.trim()
            : '';
        if (text.length > 0) {
          handlers.onTranscript(text);
        } else {
          handlers.onError('empty_transcript');
        }
      }
    } catch (error) {
      if (session === this.session) {
        handlers.onError(error instanceof Error ? error.message : 'audio_read_failed');
      }
    } finally {
      if (session === this.session) {
        this.finish(session, handlers);
      }
    }
  }

  private finish(session: number, handlers: SpeechHandlers, error?: string): void {
    if (session !== this.session) {
      return;
    }
    if (error) {
      handlers.onError(error);
    }
    this.handlers = null;
    this.session += 1;
    handlers.onEnd();
  }

  private fail(session: number, error: string): void {
    if (session !== this.session) {
      return;
    }
    const handlers = this.handlers;
    this.session += 1;
    this.clearTimer();
    this.pending = false;
    this.handlers = null;
    const recorder = this.recorder;
    this.recorder = null;
    if (recorder) {
      recorder.onstop = null;
      recorder.onerror = null;
      if (recorder.state !== 'inactive') {
        try {
          recorder.stop();
        } catch {
          // The recorder may have stopped while cleanup was running.
        }
      }
    }
    this.chunks = [];
    this.stopTracks();
    handlers?.onError(error);
    handlers?.onEnd();
  }

  private stopTracks(): void {
    this.stream?.getTracks().forEach((track) => track.stop());
    this.stream = null;
  }

  private clearTimer(): void {
    if (this.timer !== null) {
      clearTimeout(this.timer);
      this.timer = null;
    }
  }

  private toBase64(blob: Blob): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('audio_read_failed'));
      reader.onload = () => {
        const result = reader.result;
        const separator = typeof result === 'string' ? result.indexOf(',') : -1;
        if (typeof result !== 'string' || separator < 0) {
          reject(new Error('audio_read_failed'));
          return;
        }
        resolve(result.slice(separator + 1));
      };
      reader.readAsDataURL(blob);
    });
  }
}

/** Shared instance used by the mic button. */
export const browserSpeechService = new BrowserSpeechService();

/**
 * Tells whether cloud voice capability is advertised by the server.
 * Reads booleans only, never a key.
 * @returns Server capability flags, or null when the check fails.
 */
export async function fetchServerStatus(): Promise<{ cloudVoice: boolean; llm: boolean } | null> {
  try {
    const response = await fetch(STATUS_ENDPOINT, { headers: { accept: 'application/json' } });
    if (!response.ok) {
      return null;
    }
    const data: unknown = await response.json();
    if (typeof data !== 'object' || data === null) {
      return null;
    }
    const record = data as Record<string, unknown>;
    return { cloudVoice: record.cloudVoice === true, llm: record.llm === true };
  } catch {
    return null;
  }
}
