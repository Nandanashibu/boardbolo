# Board Bolo 🚌🗣️

**Point your phone at a bus board, ask in your own language, and hear if it is your bus.**

Board Bolo ("speak the board") is a voice-first web app for people who cannot read Malayalam or English, starting with migrant workers in Kerala. You never need to read the screen:

1. **Language first.** Tap ▶ and speak. The app detects your language (Hindi, Malayalam, Tamil, Telugu, Kannada, English, plus Bengali) and confirms it: "हिन्दी? हाँ या नहीं?"
2. **Destination.** "आपको कहाँ जाना है?" → "Ernakulam".
3. **Bus check.** Point the camera at the board and ask "Ye bus Ernakulam jaayegi?" The app reads the board and says **YES**, **NO** or **NOT SURE** out loud, with a sound and vibration pattern (long buzz = yes, two short = no).
4. **Safe by design.** It says "get in" only when the board was read clearly (≥85% confidence) and the place matches. A blurry board, an unknown place or a stop on the way gives NOT SURE and a tip to ask the conductor.
5. **Stretch features:** 🚌 **My Bus** mode (checks each bus every 5 s and tells you when yours arrives) and 🧑‍✈️ **Ask the conductor** (speaks your question in Malayalam, then translates the reply).

Built for the Scaler × Wispr Flow voice-first hackathon, Round 2 (theme: Everyday access for all).

## Run it

```bash
docker compose up --build
```

Open **http://localhost:3000**. No keys are needed to start: the app shows **"Key not set · demo mode"**, and you can try the full flow with the language and place buttons and the 🖼️ sample boards.

### Turn on live voice and camera reading

```bash
cp .env.example .env    # then put your keys in .env
docker compose up --build
```

| Variable | What it does | Without it |
|---|---|---|
| `WISPR_API_KEY` | Wispr Flow speech-to-text (with a Kerala place-name word list) | Speech falls back to Gemini |
| `GEMINI_API_KEY` | Reads the board photo, understands what you said, translates the conductor, fallback voice | Demo mode: sample boards and buttons only |
| `GEMINI_MODEL` | Optional, default `gemini-3.8-flash` (falls back to other Flash models when busy) | — |

> Mic and camera need **HTTPS** on a phone (localhost is fine on a laptop). For a phone test, deploy the same Docker image to an HTTPS host such as Render.

### Without Docker

```bash
npm install
npm start      # http://localhost:3000
npm test       # safety-rule tests
```

## How it works

```
Phone (Chrome)                         Server (Node.js, keys stay here)
 mic → 16 kHz WAV ─────────────▶ /api/transcribe ──▶ Wispr Flow (fallback: Gemini)
 text ─────────────────────────▶ /api/understand ──▶ Gemini (fallback: offline rules)
 camera → JPEG ────────────────▶ /api/read-board ──▶ Gemini vision (demo: sample readings)
 reading ──────────────────────▶ /api/check-bus  ──▶ matcher.js: fixed safety rules
 speaks answer (phone voice, fallback /api/tts), sound + vibration
```

The AI only **reads**; plain, tested code **decides**. Full design: [docs/architecture.md](docs/architecture.md) (BMAD architecture document).

## Data

`data/routes.json` holds **6 sample routes from Kollam KSRTC stand** and `data/places.json` holds 15 places with names in 7 scripts plus common short forms (EKM, Kochi, Trivandrum…). All route data is **sample data**: the app labels it so and never claims it is live. Verify against real KSRTC boards before real use.

## Project layout

```
server.js          REST routes
lib/ai.js          Wispr + Gemini clients and fallbacks
lib/matcher.js     place matching + YES/NO/NOT SURE rules
lib/heuristics.js  offline language/intent detection
data/              places, sample routes, sample boards
public/            phone app (index.html, app.js, audio.js, i18n.js, style.css)
test/              safety-rule tests
docs/              architecture
```

## License

MIT
