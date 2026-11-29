import {
  NOISE_BANNER_TEXT,
  NOISE_CONFIDENCE_THRESHOLD,
  NOISE_RMS_GAIN,
  NOISE_SPEECH_TEXT,
} from '../domain/constants';

/** Verdict returned by the noise gate for one utterance. */
export interface NoiseAssessment {
  allowed: boolean;
  confidence: number;
  message: string;
  speech: string;
}

/**
 * Decides whether an utterance is clean enough to commit to the bill.
 * @param confidence Speech confidence between 0 and 1.
 * @returns Allowed flag plus the banner and spoken copy when blocked.
 */
export function assessConfidence(confidence: number): NoiseAssessment {
  const allowed = confidence >= NOISE_CONFIDENCE_THRESHOLD;
  return {
    allowed,
    confidence,
    message: allowed ? '' : NOISE_BANNER_TEXT,
    speech: allowed ? '' : NOISE_SPEECH_TEXT,
  };
}

/**
 * Measures background noise from a microphone stream so noisy audio never
 * reaches the parser. Falls back to "no signal" when Web Audio is missing.
 */
export class NoiseGate {
  private context: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;

  /**
   * Starts measuring a microphone stream.
   * @param stream Live microphone stream.
   * @returns True when the analyser was created.
   */
  start(stream: MediaStream): boolean {
    this.stop();
    if (typeof window === 'undefined') {
      return false;
    }
    const AudioContextCtor = window.AudioContext;
    if (!AudioContextCtor) {
      return false;
    }
    try {
      const context = new AudioContextCtor();
      const analyser = context.createAnalyser();
      analyser.fftSize = 1024;
      context.createMediaStreamSource(stream).connect(analyser);
      this.context = context;
      this.analyser = analyser;
      return true;
    } catch {
      this.stop();
      return false;
    }
  }

  /**
   * Reads the current loudness and turns it into a 0..1 confidence.
   * @returns Confidence, or 0 when no analyser is running.
   */
  measure(): number {
    if (!this.analyser) {
      return 0;
    }
    const buffer = new Float32Array(this.analyser.fftSize);
    this.analyser.getFloatTimeDomainData(buffer);
    let energy = 0;
    for (const sample of buffer) {
      energy += sample * sample;
    }
    const rms = Math.sqrt(energy / buffer.length);
    return Math.min(1, rms * NOISE_RMS_GAIN);
  }

  /** Stops measuring and releases the audio context. */
  stop(): void {
    if (this.context) {
      void this.context.close().catch(() => undefined);
    }
    this.context = null;
    this.analyser = null;
  }
}
