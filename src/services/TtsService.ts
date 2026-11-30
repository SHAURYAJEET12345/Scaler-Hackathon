import { SPEECH_FALLBACK_LOCALE, SPEECH_LOCALE } from '../domain/constants';

let speaking = false;
let cooldownUntil = 0;

/** True only while TTS is actively outputting audio or within 250ms after it finishes. */
export function isTtsActive(): boolean {
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    if (window.speechSynthesis.speaking) {
      return true;
    }
  }
  return speaking || Date.now() < cooldownUntil;
}

export function isSpeechSynthesisSupported(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

function pickVoice(voices: SpeechSynthesisVoice[]): SpeechSynthesisVoice | null {
  const hindi = voices.find((voice) => voice.lang.toLowerCase().startsWith('hi'));
  if (hindi) {
    return hindi;
  }
  const indian = voices.find((voice) => voice.lang.toLowerCase() === SPEECH_FALLBACK_LOCALE);
  return indian ?? null;
}

export function speak(text: string, onEnd?: () => void): void {
  if (!isSpeechSynthesisSupported() || text.trim().length === 0) {
    speaking = false;
    onEnd?.();
    return;
  }
  try {
    const synthesis = window.speechSynthesis;
    synthesis.cancel();
    speaking = true;

    const utterance = new SpeechSynthesisUtterance(text);
    let completed = false;
    const safetyTimer = setTimeout(() => finish(), Math.min(10000, Math.max(2000, text.length * 80)));

    const finish = (): void => {
      if (!completed) {
        completed = true;
        clearTimeout(safetyTimer);
        speaking = false;
        cooldownUntil = Date.now() + 250;
        setTimeout(() => {
          onEnd?.();
        }, 250);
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
    speaking = false;
    onEnd?.();
  }
}

export function stopSpeaking(): void {
  speaking = false;
  cooldownUntil = 0;
  if (!isSpeechSynthesisSupported()) {
    return;
  }
  try {
    window.speechSynthesis.cancel();
  } catch {
    /* nothing to stop */
  }
}