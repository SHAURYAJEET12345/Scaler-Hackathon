import { Router } from 'express';
import { isCloudVoiceEnabled, isLlmEnabled } from '../config';

/** Public capability flags. Never returns key names or values. */
export const statusRouter = Router();

statusRouter.get('/', (_req, res) => {
  res.status(200).json({
    cloudVoice: isCloudVoiceEnabled(),
    llm: isLlmEnabled(),
  });
});
