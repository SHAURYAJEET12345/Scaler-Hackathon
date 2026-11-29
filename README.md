# VoiceVyapar

Voice-first billing and inventory for Indian micro-retailers. A kirana owner says
"do kilo aloo, ek litre doodh, aur teen packet Maggi" and gets an itemised bill, a spoken
total and updated stock — no typing on a small screen.

## Run the whole app

```bash
docker compose up --build
```

Open <http://localhost:3000>. It starts with **no `.env` file and no keys**: the browser
voice and the local Hinglish parser do all the work, and the settings drawer says
"Cloud voice: key not set — using browser voice".

## Local development

For cloud mic transcription, copy `.env.example` to `.env`, replace
`OPENAI_API_KEY=your_key_here` with your OpenAI API key, then start the server.
The server loads `.env` on startup; restart it after changing the key. Keep `.env`
private and never commit it.

```bash
npm install
npm run dev:server   # Express API on http://localhost:3000
npm run dev          # Vite client on http://localhost:5173 (proxies /api and /health)
```

Production-style run without Docker:

```bash
npm run build
HOST=127.0.0.1 npm start
```

## Optional cloud keys

`.env.example` lists placeholders for `OPENAI_API_KEY`, `WISPR_API_KEY` and `GOOGLE_API_KEY`.
The server loads `.env` locally and reads keys **only on the server** through `process.env`:

- never prefixed with `VITE_` or `NEXT_PUBLIC_`
- never returned in a response, a log line, an error message or the built client
- the browser may only call `GET /api/status`, which answers with two booleans

Without a key, `POST /api/parse` and `POST /api/transcribe` answer `501` and the client
uses the local parser and browser speech recognition. With `OPENAI_API_KEY`, the mic records
for up to 30 seconds or until you tap Stop, then sends the clip through the server-side
Whisper proxy to OpenAI for transcription. The key stays on the server; recorded audio is
sent to OpenAI.

## Layers

```
UI components -> store -> services -> domain
```

| Layer    | Files                                                                     |
| -------- | ------------------------------------------------------------------------- |
| domain   | `types`, `units`, `numberWords`, `money`, `messages`, `constants`         |
| services | `SpeechService`, `TtsService`, `Parser`, `Matcher`, `NoiseGate`           |
| store    | `catalogStore`, `billStore`, `ledgerStore`, `billMutations`, `voiceFlow`  |
| UI       | `MicButton`, `Waveform`, `BillTable`, `StockTab`, `SalesTab`, and friends |

Parser, matcher, units and money are pure: no DOM, no network, no side effects.

## API

| Route                  | Behaviour                                              |
| ---------------------- | ------------------------------------------------------ |
| `GET /health`          | `200 {"ok":true}`                                      |
| `GET /api/status`      | `{"cloudVoice":boolean,"llm":boolean}` — booleans only |
| `POST /api/parse`      | optional LLM parse, `501` when no key                  |
| `POST /api/transcribe` | optional Whisper proxy, `501` when no key              |

## Trust rules

- Matching is phonetic plus Levenshtein. `0.8+` is accepted; `0.5–0.8` and below `0.5` stay
  amber with top-3 fix chips and a spoken retry — no price is ever invented for them.
- Stock is reserved when a line is added and restored when it is removed.
- An addition that would make stock negative is warned about and not committed.
- "sab hata do" asks before clearing; a missing item is never silently ignored.
- Audio below `0.6` speech confidence is blocked by the noise gate and commits nothing.

## Scripts

```bash
npm run lint        # ESLint, zero warnings
npm run typecheck   # tsc --noEmit (strict)
npm run build       # Vite client -> dist/client
npm test            # Vitest + Supertest + React Testing Library
npm run format      # Prettier
```

## Tests

32 tests cover T1–T20: the ordered billing flow on seed state, the matcher (including
Devanagari and unknown words), stock reservation, noise rejection, the server and key
leaks, Docker deployment configuration, and the main screen. Building and checking a live
container health status still requires Docker on the machine running it.
