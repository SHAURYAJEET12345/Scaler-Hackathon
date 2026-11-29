import 'dotenv/config';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readConfig } from './config';
import { healthRouter } from './routes/health';
import { parseRouter } from './routes/parse';
import { statusRouter } from './routes/status';
import { transcribeRouter } from './routes/transcribe';

/**
 * Builds the Express app: API routes first, then the built client, then a
 * single-page fallback. Exported so Supertest can mount it without a port.
 * @returns Configured Express application.
 */
export function createApp(): express.Express {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '12mb' }));

  app.use('/health', healthRouter);
  app.use('/api/status', statusRouter);
  app.use('/api/parse', parseRouter);
  app.use('/api/transcribe', transcribeRouter);
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'not_found' });
  });

  const clientDir = path.join(process.cwd(), 'dist', 'client');
  app.use(express.static(clientDir, { index: false }));
  app.get('*', (_req, res) => {
    const indexFile = path.join(clientDir, 'index.html');
    if (existsSync(indexFile)) {
      res.sendFile(indexFile);
      return;
    }
    res
      .status(503)
      .type('text/plain')
      .send('VoiceVyapar client is not built yet. Run npm run build first.');
  });

  app.use((_error: unknown, _req: Request, res: Response, _next: NextFunction) => {
    res.status(500).json({ error: 'internal_error' });
  });

  return app;
}

/**
 * Tells whether this module is the process entry point (tsx server/index.ts).
 * @returns True when run directly.
 */
function isDirectRun(): boolean {
  const entry = process.argv[1];
  if (!entry) {
    return false;
  }
  try {
    return path.resolve(entry) === fileURLToPath(import.meta.url);
  } catch {
    return false;
  }
}

if (isDirectRun()) {
  const { port, host } = readConfig();
  createApp().listen(port, host, () => {
    process.stdout.write(`VoiceVyapar listening on http://localhost:${port}\n`);
  });
}
