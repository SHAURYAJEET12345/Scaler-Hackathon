import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../server/index';

const TEST_KEY = 'test-secret-123';
const KEY_NAMES = ['OPENAI_API_KEY', 'WISPR_API_KEY', 'GOOGLE_API_KEY'] as const;
const originalEnv = new Map<string, string | undefined>();

/**
 * Recursively lists files under a directory.
 * @param dir Directory to walk.
 * @returns Absolute file paths.
 */
function collectFiles(dir: string): string[] {
  if (!existsSync(dir)) {
    return [];
  }
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    return entry.isDirectory() ? collectFiles(full) : [full];
  });
}

beforeEach(() => {
  for (const name of KEY_NAMES) {
    if (!originalEnv.has(name)) {
      originalEnv.set(name, process.env[name]);
    }
    delete process.env[name];
  }
});

afterAll(() => {
  for (const name of KEY_NAMES) {
    const value = originalEnv.get(name);
    if (value === undefined) {
      delete process.env[name];
    } else {
      process.env[name] = value;
    }
  }
});

describe('server and secrets', () => {
  it('keeps provider keys out of the example environment file', () => {
    const example = readFileSync(path.join(process.cwd(), '.env.example'), 'utf8');
    const gitignore = readFileSync(path.join(process.cwd(), '.gitignore'), 'utf8');

    expect(example).toMatch(/^OPENAI_API_KEY=your_key_here$/m);
    expect(example).toMatch(/^WISPR_API_KEY=your_key_here$/m);
    expect(example).toMatch(/^GOOGLE_API_KEY=your_key_here$/m);
    expect(gitignore.split(/\r?\n/)).toContain('.env');
  });

  it('T17 health and status work with no environment at all', async () => {
    const app = createApp();
    const health = await request(app).get('/health');
    expect(health.status).toBe(200);
    expect(health.body).toEqual({ ok: true });

    const status = await request(app).get('/api/status');
    expect(status.status).toBe(200);
    expect(status.body).toEqual({ cloudVoice: false, llm: false });
    expect(status.text).not.toMatch(/key/i);
  });

  it('T18 never leaks a configured key to any response or built asset', async () => {
    process.env.OPENAI_API_KEY = TEST_KEY;
    const app = createApp();

    const status = await request(app).get('/api/status');
    expect(status.body).toEqual({ cloudVoice: true, llm: true });
    expect(status.text).not.toContain(TEST_KEY);

    const home = await request(app).get('/');
    expect(home.text).not.toContain(TEST_KEY);

    const clientDir = path.join(process.cwd(), 'dist', 'client');
    const files = collectFiles(clientDir);
    for (const file of files) {
      expect(readFileSync(file, 'utf8')).not.toContain(TEST_KEY);
    }
  });

  it('T19 parse and transcribe answer 501 without a key', async () => {
    const app = createApp();
    const parse = await request(app).post('/api/parse').send({ text: 'do kilo aloo' });
    expect(parse.status).toBe(501);
    expect(parse.body).toEqual({ error: 'llm_not_configured' });

    const transcribe = await request(app)
      .post('/api/transcribe')
      .send({ audioBase64: 'AAAA', mimeType: 'audio/webm' });
    expect(transcribe.status).toBe(501);
    expect(transcribe.body).toEqual({ error: 'transcription_not_configured' });
  });

  it('proxies recorded audio using a matching filename and returns its transcript', async () => {
    process.env.OPENAI_API_KEY = TEST_KEY;
    const fetchMock = vi.fn(
      async (_input: RequestInfo | URL, _init?: RequestInit) =>
        ({
          ok: true,
          json: async () => ({ text: 'do kilo aloo' }),
        }) as Response,
    );
    vi.stubGlobal('fetch', fetchMock);

    try {
      const response = await request(createApp())
        .post('/api/transcribe')
        .send({ audioBase64: 'AQID', mimeType: 'audio/ogg;codecs=opus' });

      expect(response.status).toBe(200);
      expect(response.body).toEqual({ source: 'whisper', text: 'do kilo aloo' });
      expect(fetchMock).toHaveBeenCalledOnce();
      const [url, options] = fetchMock.mock.calls[0]!;
      expect(url).toBe('https://api.openai.com/v1/audio/transcriptions');
      expect(options?.headers).toEqual({ authorization: `Bearer ${TEST_KEY}` });
      expect((options?.body as FormData).get('file')).toMatchObject({ name: 'clip.ogg' });
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
