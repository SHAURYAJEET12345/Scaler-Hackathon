import { Router } from 'express';

/** Health probe used by Docker, the app and the test suite. */
export const healthRouter = Router();

healthRouter.get('/', (_req, res) => {
  res.status(200).json({ ok: true });
});
