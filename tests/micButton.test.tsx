import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { afterEach, describe, expect, it } from 'vitest';
import { MicButton } from '../src/components/MicButton';

interface FakeRecognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onresult:
    | ((event: {
        results: ArrayLike<ArrayLike<{ transcript: string; confidence: number }>>;
      }) => void)
    | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

describe('microphone errors', () => {
  afterEach(() => {
    cleanup();
    Reflect.deleteProperty(window, 'SpeechRecognition');
  });

  it('explains when browser microphone permission is blocked', () => {
    const recognitions: FakeRecognition[] = [];
    class FakeRecognitionConstructor implements FakeRecognition {
      lang = '';
      continuous = false;
      interimResults = false;
      maxAlternatives = 0;
      onresult: FakeRecognition['onresult'] = null;
      onerror: FakeRecognition['onerror'] = null;
      onend: FakeRecognition['onend'] = null;
      constructor() {
        recognitions.push(this);
      }
      start(): void {}
      stop(): void {}
      abort(): void {}
    }

    Object.defineProperty(window, 'SpeechRecognition', {
      configurable: true,
      value: FakeRecognitionConstructor,
    });

    render(<MicButton onUtterance={() => undefined} />);
    fireEvent.click(screen.getByRole('button', { name: 'Start mic' }));
    act(() => {
      recognitions[0]?.onerror?.({ error: 'not-allowed' });
    });

    expect(screen.getByText(/microphone permission is blocked/i)).toBeInTheDocument();
  });

  it('starts listening when a spoken reply requests another turn', () => {
    const recognitions: FakeRecognition[] = [];
    class FakeRecognitionConstructor implements FakeRecognition {
      lang = '';
      continuous = false;
      interimResults = false;
      maxAlternatives = 0;
      onresult: FakeRecognition['onresult'] = null;
      onerror: FakeRecognition['onerror'] = null;
      onend: FakeRecognition['onend'] = null;
      constructor() {
        recognitions.push(this);
      }
      start(): void {}
      stop(): void {}
      abort(): void {}
    }

    Object.defineProperty(window, 'SpeechRecognition', {
      configurable: true,
      value: FakeRecognitionConstructor,
    });

    const { rerender } = render(<MicButton onUtterance={() => undefined} autoListenRequest={0} />);
    expect(recognitions).toHaveLength(0);

    rerender(<MicButton onUtterance={() => undefined} autoListenRequest={1} />);
    expect(recognitions).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'Stop mic' })).toBeInTheDocument();
  });
});
