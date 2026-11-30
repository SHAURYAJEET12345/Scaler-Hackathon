import { SPEECH_FALLBACK_LOCALE, SPEECH_LOCALE } from '../domain/constants';

/**
 * Tells whether the browser can speak replies.
 * @returns True when speechSynthesis is available.
 */
export function isSpeechSynthesisSupported(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

/**
 * Picks the best available Hindi voice, then an Indian English one.
 * @param voices Installed voices.
 * @returns Matching voice, or null when none is installed.
 */
function pickVoice(voices: SpeechSynthesisVoice[]): SpeechSynthesisVoice | null {
  const hindi = voices.find((voice) => voice.lang.toLowerCase().startsWith('hi'));
  if (hindi) {
    return hindi;
  }
  const indian = voices.find((voice) => voice.lang.toLowerCase() === SPEECH_FALLBACK_LOCALE);
  return indian ?? null;
}

/**
 * Speaks a reply in Hinglish (hi-IN) so the shopkeeper does not need to look at
 * the screen. Silently does nothing when speech synthesis is unavailable.
 * @param text Reply text.
 */
export function speak(text: string, onEnd?: () => void): void {
  if (!isSpeechSynthesisSupported() || text.trim().length === 0) {
    onEnd?.();
    return;
  }
  try {
    const synthesis = window.speechSynthesis;
    synthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    let completed = false;
    const finish = (): void => {
      if (!completed) {
        completed = true;
        onEnd?.();
      }
    };
    utterance.lang = SPEECH_LOCALE;
    utterance.rate = 1;
    utterance.pitch = 1;
    utterance.onend = finish;
    utterance.onerror = finish;
    const voice = pickVoice(synthesis.getVoices());
    if (voice) {
      utterance.voice = voice;
    }
    synthesis.speak(utterance);
  } catch {
    onEnd?.();
  }
}

/** Stops any reply that is currently being spoken. */
export function stopSpeaking(): void {
  if (!isSpeechSynthesisSupported()) {
    return;
  }
  try {
    window.speechSynthesis.cancel();
  } catch {
    /* nothing to stop */
  }
}
