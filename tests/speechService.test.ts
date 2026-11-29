import { afterEach, describe, expect, it, vi } from 'vitest';
import { TRANSCRIBE_ENDPOINT } from '../src/domain/constants';
import { CloudSpeechService } from '../src/services/SpeechService';

interface FakeRecorder {
  state: RecordingState;
  mimeType: string;
  ondataavailable: ((event: BlobEvent) => void) | null;
  onerror: ((event: Event) => void) | null;
  onstop: (() => void) | null;
  start: () => void;
  stop: () => void;
}

describe('CloudSpeechService', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    Reflect.deleteProperty(navigator, 'mediaDevices');
    Reflect.deleteProperty(window, 'isSecureContext');
  });

  it('records a clip and submits it to the transcription endpoint on stop', async () => {
    const recorders: FakeRecorder[] = [];
    const track = { stop: vi.fn() };
    const stream = { getTracks: () => [track] } as unknown as MediaStream;
    const getUserMedia = vi.fn().mockResolvedValue(stream);
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: { getUserMedia },
    });
    Object.defineProperty(window, 'isSecureContext', { configurable: true, value: true });

    class FakeMediaRecorder implements FakeRecorder {
      static isTypeSupported(type: string): boolean {
        return type === 'audio/webm;codecs=opus';
      }

      state: RecordingState = 'inactive';
      mimeType = 'audio/webm;codecs=opus';
      ondataavailable: FakeRecorder['ondataavailable'] = null;
      onerror: FakeRecorder['onerror'] = null;
      onstop: FakeRecorder['onstop'] = null;

      constructor() {
        recorders.push(this);
      }

      start(): void {
        this.state = 'recording';
      }

      stop(): void {
        this.state = 'inactive';
        this.ondataavailable?.({
          data: new Blob(['sample audio'], { type: this.mimeType }),
        } as BlobEvent);
        this.onstop?.();
      }
    }

    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ text: 'do kilo aloo' }),
    } as Response);
    vi.stubGlobal('MediaRecorder', FakeMediaRecorder);
    vi.stubGlobal('fetch', fetchMock);

    const handlers = {
      onTranscript: vi.fn(),
      onError: vi.fn(),
      onEnd: vi.fn(),
      onProcessing: vi.fn(),
    };
    const service = new CloudSpeechService();
    expect(service.start(handlers)).toBe(true);

    await vi.waitFor(() => expect(recorders).toHaveLength(1));
    service.stop();
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalled());
    await vi.waitFor(() => expect(handlers.onTranscript).toHaveBeenCalled());

    expect(fetchMock).toHaveBeenCalledWith(
      TRANSCRIBE_ENDPOINT,
      expect.objectContaining({ method: 'POST' }),
    );
    expect(handlers.onTranscript).toHaveBeenCalledWith('do kilo aloo');
    expect(handlers.onProcessing).toHaveBeenCalledOnce();
    expect(handlers.onEnd).toHaveBeenCalledOnce();
    expect(handlers.onError).not.toHaveBeenCalled();
    expect(track.stop).toHaveBeenCalledOnce();

    service.cancel();
  });
});
