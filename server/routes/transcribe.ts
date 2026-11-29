import { Router } from 'express';
import { readConfig } from '../config';

/** Optional Whisper proxy for browsers without the Web Speech API. */
export const transcribeRouter = Router();

/**
 * Reads a string field from an unknown request body.
 * @param body Request body.
 * @param field Field name.
 * @returns The string, or an empty string.
 */
function readString(body: unknown, field: string): string {
  if (typeof body !== 'object' || body === null) {
    return '';
  }
  const value = (body as Record<string, unknown>)[field];
  return typeof value === 'string' ? value : '';
}

function getAudioFilename(mimeType: string): string {
  const mediaType = mimeType.split(';')[0]?.toLowerCase();
  if (mediaType === 'audio/mp4') {
    return 'clip.mp4';
  }
  if (mediaType === 'audio/ogg') {
    return 'clip.ogg';
  }
  if (mediaType === 'audio/wav' || mediaType === 'audio/x-wav') {
    return 'clip.wav';
  }
  return 'clip.webm';
}

transcribeRouter.post('/', async (req, res) => {
  const { openAiKey } = readConfig();
  if (!openAiKey) {
    res.status(501).json({ error: 'transcription_not_configured' });
    return;
  }
  const audioBase64 = readString(req.body, 'audioBase64');
  const mimeType = readString(req.body, 'mimeType') || 'audio/webm';
  if (audioBase64.length === 0) {
    res.status(400).json({ error: 'audio_required' });
    return;
  }
  try {
    const bytes = new Uint8Array(Buffer.from(audioBase64, 'base64'));
    const form = new FormData();
    form.append('file', new Blob([bytes], { type: mimeType }), getAudioFilename(mimeType));
    form.append('model', 'whisper-1');
    const upstream = await fetch('https://api.openai.com/v1/audio/transcriptions', {
      method: 'POST',
      headers: { authorization: `Bearer ${openAiKey}` },
      body: form,
    });
    if (!upstream.ok) {
      res.status(502).json({ error: 'upstream_error', status: upstream.status });
      return;
    }
    const data = (await upstream.json()) as { text?: string };
    res.status(200).json({ source: 'whisper', text: data.text ?? '' });
  } catch {
    res.status(502).json({ error: 'upstream_unreachable' });
  }
});
