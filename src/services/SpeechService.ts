import {
  SPEECH_FALLBACK_LOCALE,
  SPEECH_LOCALE,
  STATUS_ENDPOINT,
  TRANSCRIBE_ENDPOINT,
} from '../domain/constants';
import { isTtsActive, stopSpeaking } from './TtsService';

export interface SpeechHandlers {
  onTranscript: (text: string, confidence?: number) => void;
  onError: (message: string) => void;
  onEnd: () => void;
  onProcessing?: () => void;
}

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

interface SpeechResultItem extends ArrayLike<SpeechAlternative> {
  isFinal?: boolean;
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onresult: ((event: { results: ArrayLike<SpeechResultItem> }) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
}

type RecognitionCtor = new () => SpeechRecognitionLike;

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

export class BrowserSpeechService implements SpeechServiceApi {
  private recognition: SpeechRecognitionLike | null = null;
  private sessionId = 0;
  private ended = false;
  private latestInterim = '';
  private deliveredFinal = false;

  isSupported(): boolean {
    return getRecognitionCtor() !== null;
  }

  start(handlers: SpeechHandlers): boolean {
    const ctor = getRecognitionCtor();
    if (!ctor) {
      handlers.onError('unsupported');
      return false;
    }

    stopSpeaking();
    this.stop();

    const currentSession = ++this.sessionId;
    this.ended = false;
    this.latestInterim = '';
    this.deliveredFinal = false;

    const finishOnce = (): void => {
      if (currentSession === this.sessionId && !this.ended) {
        this.ended = true;
        this.recognition = null;
        // If user spoke and browser ended before marking isFinal, deliver the captured interim text
        if (!this.deliveredFinal && this.latestInterim.trim().length > 0 && !isTtsActive()) {
          this.deliveredFinal = true;
          handlers.onTranscript(this.latestInterim.trim(), 0.85);
        }
        handlers.onEnd();
      }
    };

    const recognition = new ctor();
    recognition.lang = SPEECH_LOCALE;
    recognition.continuous = false;
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;
    let retriedWithFallback = false;

    recognition.onresult = (event) => {
      if (currentSession !== this.sessionId || isTtsActive()) {
        return;
      }
      const results = event.results;
      const last = results[results.length - 1];
      const alternative = last ? last[0] : undefined;
      const text = alternative?.transcript.trim() ?? '';
      if (text.length === 0) {
        return;
      }
      if (last?.isFinal) {
        this.deliveredFinal = true;
        this.latestInterim = '';
        const confidence = alternative && alternative.confidence > 0 ? alternative.confidence : 0.9;
        handlers.onTranscript(text, confidence);
      } else {
        this.latestInterim = text;
      }
    };

    recognition.onerror = (event) => {
      if (currentSession !== this.sessionId) {
        return;
      }
      if (event.error === 'language-not-supported' && !retriedWithFallback) {
        retriedWithFallback = true;
        recognition.lang = SPEECH_FALLBACK_LOCALE;
        try {
          recognition.start();
          return;
        } catch {
          handlers.onError('start_failed');
          finishOnce();
          return;
        }
      }
      if (event.error === 'no-speech' || event.error === 'aborted') {
        finishOnce();
        return;
      }
      handlers.onError(event.error ?? 'speech_error');
      finishOnce();
    };

    recognition.onend = () => {
      finishOnce();
    };

    this.recognition = recognition;
    try {
      recognition.start();
      return true;
    } catch {
      try {
        recognition.abort();
      } catch {
        /* ignore */
      }
      this.recognition = null;
      handlers.onError('start_failed');
      finishOnce();
      return false;
    }
  }

  stop(): void {
    this.sessionId += 1;
    const active = this.recognition;
    this.recognition = null;
    if (!active) {
      return;
    }
    active.onresult = null;
    active.onerror = null;
    active.onend = null;
    try {
      active.abort();
    } catch {
      /* already ended */
    }
  }

  cancel(): void {
    this.stop();
  }
}

const MAX_RECORDING_MS = 30_000;
const RECORDING_MIME_TYPES = [
  'audio/webm;codecs=opus',
  'audio/webm',
  'audio/ogg;codecs=opus',
  'audio/mp4',
];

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

    stopSpeaking();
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
          /* ignore */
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
          /* ignore */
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

export const browserSpeechService = new BrowserSpeechService();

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