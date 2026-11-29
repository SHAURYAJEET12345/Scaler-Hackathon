/** Server configuration. Key values never leave this module's caller. */
export interface ServerConfig {
  port: number;
  host: string;
  openAiKey: string | null;
  wisprKey: string | null;
  googleKey: string | null;
}

/**
 * Reads one optional key, treating blank values as absent.
 * @param name Environment variable name.
 * @returns Trimmed value or null.
 */
function readKey(name: string): string | null {
  const value = process.env[name];
  if (typeof value !== 'string') {
    return null;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

/**
 * Reads the whole server configuration. Called per request so tests and a
 * container restart both see the current environment.
 * @returns Port and optional provider keys.
 */
export function readConfig(): ServerConfig {
  const parsedPort = Number.parseInt(process.env.PORT ?? '3000', 10);
  const host = (process.env.HOST ?? '').trim();
  return {
    port: Number.isFinite(parsedPort) && parsedPort > 0 ? parsedPort : 3000,
    host: host.length > 0 ? host : '0.0.0.0',
    openAiKey: readKey('OPENAI_API_KEY'),
    wisprKey: readKey('WISPR_API_KEY'),
    googleKey: readKey('GOOGLE_API_KEY'),
  };
}

/**
 * Tells whether LLM parsing is configured.
 * @returns True when an OpenAI key is present.
 */
export function isLlmEnabled(): boolean {
  return readConfig().openAiKey !== null;
}

/**
 * Tells whether cloud transcription is configured.
 * @returns True when a Whisper-capable key is present.
 */
export function isCloudVoiceEnabled(): boolean {
  return readConfig().openAiKey !== null;
}
