import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactElement } from 'react';
import { LISTENING_PROMPT } from '../domain/constants';
import { BrowserSpeechService, CloudSpeechService } from '../services/SpeechService';
import type { SpeechServiceApi } from '../services/SpeechService';
import { speak, stopSpeaking } from '../services/TtsService';
import { Waveform } from './Waveform';

const AUTO_LISTEN_GRACE_MS = 4_000;

function getMicErrorMessage(error: string, cloudVoiceAvailable: boolean): string {
  switch (error) {
    case 'unsupported':
      return 'Mic is not available in this browser — type below.';
    case 'not-allowed':
      return 'Microphone permission is blocked. Allow it in this site’s browser settings, then reload.';
    case 'service-not-allowed':
      return 'Speech recognition is blocked by this browser or device policy.';
    case 'audio-capture':
      return 'No microphone is available. Check the selected input device and system permissions.';
    case 'network':
      return cloudVoiceAvailable
        ? 'The browser speech service could not connect. Check your internet connection and try again.'
        : 'Browser speech could not connect. Set OPENAI_API_KEY on the server to enable cloud transcription, or check your internet connection.';
    case 'capture_unsupported':
      return 'Audio recording is not supported in this browser. Try Chrome or Edge.';
    case 'insecure_context':
      return 'Microphone recording requires HTTPS or localhost.';
    case 'recording_failed':
      return 'Could not record audio. Check microphone access and try again.';
    case 'transcription_not_configured':
      return 'Cloud transcription is not configured. Set OPENAI_API_KEY on the server.';
    case 'transcription_network':
      return 'Could not reach the transcription server. Check that the app server is online.';
    case 'audio_read_failed':
      return 'Could not prepare the recorded audio. Try again with a shorter recording.';
    case 'transcription_failed':
    case 'upstream_error':
      return 'Cloud transcription failed. Check the server configuration and try again.';
    case 'upstream_unreachable':
      return 'The transcription provider could not be reached. Check the server’s internet connection.';
    case 'empty_recording':
    case 'empty_transcript':
      return 'No speech was captured. Tap the mic, speak clearly, then tap Stop.';
    case 'language-not-supported':
      return 'This browser does not support the selected speech language. Try Chrome or Edge.';
    case 'start_failed':
      return 'The browser could not start the mic. Check permission and use HTTPS or localhost.';
    default:
      return `Mic error (${error}). Check browser microphone permission and try again.`;
  }
}

/** Props for the mic button. */
export interface MicButtonProps {
  onUtterance: (text: string, confidence?: number) => void;
  cloudVoiceAvailable?: boolean;
  autoListenRequest?: number;
}

/**
 * Fixed bottom-centre mic button. Falls back to a clear message (and the text
 * input in the transcript strip) when the browser has no speech recognition.
 * @param props Transcript callback.
 * @returns Mic button plus listening badge.
 */
export function MicButton({
  onUtterance,
  cloudVoiceAvailable = false,
  autoListenRequest = 0,
}: MicButtonProps): ReactElement {
  const service = useMemo<SpeechServiceApi>(
    () => (cloudVoiceAvailable ? new CloudSpeechService() : new BrowserSpeechService()),
    [cloudVoiceAvailable],
  );
  const [listening, setListening] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const previousAutoListenRequest = useRef(autoListenRequest);
  const autoListenDeadline = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (service.cancel) {
        service.cancel();
      } else {
        service.stop();
      }
      stopSpeaking();
    };
  }, [service]);

  const startListening = useCallback(
    (announce = true, autoListen = false): void => {
      if (autoListen) {
        autoListenDeadline.current ??= Date.now() + AUTO_LISTEN_GRACE_MS;
      } else {
        autoListenDeadline.current = null;
      }
      setError(null);
      setProcessing(false);
      stopSpeaking();
      const started = service.start({
        onTranscript: (text, confidence) => {
          autoListenDeadline.current = null;
          setListening(false);
          setProcessing(false);
          onUtterance(text, confidence);
        },
        onError: (message) => {
          autoListenDeadline.current = null;
          setListening(false);
          setProcessing(false);
          setError(getMicErrorMessage(message, cloudVoiceAvailable));
        },
        onEnd: () => {
          if (autoListenDeadline.current !== null && Date.now() < autoListenDeadline.current) {
            window.setTimeout(() => startListening(false, true), 100);
            return;
          }
          autoListenDeadline.current = null;
          setListening(false);
          setProcessing(false);
        },
        onProcessing: () => {
          setListening(false);
          setProcessing(true);
        },
      });
      if (started) {
        setListening(true);
        if (!cloudVoiceAvailable && announce) {
          speak(LISTENING_PROMPT);
        }
      } else {
        autoListenDeadline.current = null;
      }
    },
    [cloudVoiceAvailable, onUtterance, service],
  );

  useEffect(() => {
    if (previousAutoListenRequest.current !== autoListenRequest) {
      previousAutoListenRequest.current = autoListenRequest;
      startListening(false, true);
    }
  }, [autoListenRequest, startListening]);

  const handleClick = (): void => {
    if (listening) {
      autoListenDeadline.current = null;
      service.stop();
      setListening(false);
      return;
    }
    startListening();
  };

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-20 flex flex-col items-center gap-2 pb-5">
      <div className="pointer-events-auto flex flex-col items-center gap-2">
        {listening ? <Waveform active={listening} /> : null}
        <p className="rounded-full bg-slate-900/85 px-3 py-1 text-xs font-medium text-white shadow-sm">
          {processing
            ? 'Transcribing...'
            : listening && cloudVoiceAvailable
              ? 'Recording — tap mic to stop (30s max)'
              : listening
                ? 'Listening (Hinglish / Hindi / English)...'
                : cloudVoiceAvailable
                  ? 'Tap mic, speak, then tap Stop (30s max)'
                  : 'Tap mic: "do kilo aloo"'}
        </p>
        <button
          type="button"
          onClick={handleClick}
          aria-label={processing ? 'Transcribing' : listening ? 'Stop mic' : 'Start mic'}
          aria-pressed={listening}
          disabled={processing}
          className={`flex h-20 w-20 items-center justify-center rounded-full text-white shadow-mic transition active:scale-95 ${
            listening ? 'animate-pulse bg-red-600' : 'bg-orange-500'
          } ${processing ? 'cursor-wait opacity-70' : ''}`}
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            className="h-9 w-9"
            aria-hidden="true"
          >
            <path d="M12 3a3 3 0 0 1 3 3v6a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3z" />
            <path d="M5 11a7 7 0 0 0 14 0" />
            <path d="M12 18v3" />
            <path d="M8 21h8" />
          </svg>
        </button>
        {error ? (
          <p className="max-w-xs rounded-xl bg-white px-3 py-1 text-center text-xs text-red-700 shadow">
            {error}
          </p>
        ) : null}
      </div>
    </div>
  );
}
