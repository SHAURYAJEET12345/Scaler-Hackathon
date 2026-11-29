import { Router } from 'express';
import { readConfig } from '../config';

/** Optional LLM parse proxy; the client falls back to the local parser on 501. */
export const parseRouter = Router();

const SYSTEM_PROMPT = [
  'You turn Hinglish shop speech into JSON for a kirana billing app.',
  'Reply only with JSON: {"items":[{"name":string,"qty":number,"unit":"kg|L|pkt|bottle"}],',
  '"intent":"add_items|set_quantity|remove_item|add_stock|query_stock|finalize|clear_all",',
  '"paymentMode":"UPI|CASH|null"}.',
  'Never invent prices. If a word is unclear, keep the raw name in "name".',
].join(' ');

parseRouter.post('/', async (req, res) => {
  const { openAiKey } = readConfig();
  if (!openAiKey) {
    res.status(501).json({ error: 'llm_not_configured' });
    return;
  }
  const body: unknown = req.body;
  const text =
    typeof body === 'object' &&
    body !== null &&
    typeof (body as { text?: unknown }).text === 'string'
      ? ((body as { text: string }).text ?? '').trim()
      : '';
  if (text.length === 0) {
    res.status(400).json({ error: 'text_required' });
    return;
  }
  try {
    const upstream = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${openAiKey}`,
      },
      body: JSON.stringify({
        model: 'gpt-4o-mini',
        temperature: 0,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          { role: 'user', content: text },
        ],
      }),
    });
    if (!upstream.ok) {
      res.status(502).json({ error: 'upstream_error', status: upstream.status });
      return;
    }
    const data = (await upstream.json()) as { choices?: Array<{ message?: { content?: string } }> };
    const content = data.choices?.[0]?.message?.content ?? '';
    try {
      const parsed: unknown = JSON.parse(content);
      res.status(200).json({ source: 'llm', result: parsed });
    } catch {
      res.status(502).json({ error: 'upstream_malformed' });
    }
  } catch {
    res.status(502).json({ error: 'upstream_unreachable' });
  }
});
