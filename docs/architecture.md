# Board Bolo Architecture Document

> BMAD Method · Architecture (fullstack, brownfield-of-prototype) · v0.1 · 30 Nov 2026
> Input: Board Bolo PRD (28 Nov 2026). Author: Nandana Shibu (solo), with the BMAD Architect role.

## 1. Introduction

This document is the technical blueprint for **Board Bolo**, a voice-first phone web app that reads Kerala bus boards and tells a traveller, out loud in their own language, whether a bus goes to their destination. It turns the PRD into concrete components, interfaces, data and rules that a developer agent (or a person) can build and change against.

**Scope of this version:** the Round 2 hackathon prototype. One core flow must work end to end: *language → destination → point at board → spoken YES / NO / NOT SURE*. My Bus mode and Ask the Conductor are built as stretch features on the same parts.

**Starter template:** none. All code is written from scratch (Node.js + plain HTML/CSS/JS), as the hackathon requires.

### Change log

| Date | Version | Description | Author |
|---|---|---|---|
| 30 Nov 2026 | 0.1 | First architecture for the Round 2 prototype | Nandana Shibu |

## 2. High-level architecture

### 2.1 Technical summary

Board Bolo is a **thin phone client plus a small stateless Node.js server** (a "backend for frontend"). The phone does everything that needs the device (microphone, camera, speaker, vibration, saving the language). The server holds the API keys and calls two outside services: **Wispr Flow** for speech-to-text and **Google Gemini** for reading the board, understanding speech and translating. The final bus decision is made by **plain, tested code on the server (the matcher)**, never by the AI, so a wrong "get in" cannot come from a model guess. The whole thing ships as one Docker container that starts with no keys and falls back to a demo mode.

### 2.2 Platform and infrastructure

- **Client:** Chrome on Android (any modern mobile browser). No install. Needs HTTPS for mic and camera, except on `localhost`.
- **Server:** Node.js 20 + Express in one Docker container, port 3000.
- **Hosting:** `docker compose up` locally; optional live link on any HTTPS container host (for example Render).
- **Outside services:** Wispr Flow REST API, Google Gemini API (`gemini-3.8-flash` (auto-fallback to other Flash models), and `gemini-3.8-flash-tts` for fallback voice).

### 2.3 Repository structure

Single small repo (not a monorepo). The browser and the server share one file, `public/i18n.js`, so the spoken sentences are defined only once.

### 2.4 Architecture diagram

```mermaid
graph TD
  subgraph Phone["Phone (Chrome)"]
    UI[app.js<br/>flow + screens]
    AU[audio.js<br/>16 kHz WAV, speech, beeps, vibration]
    I18N[i18n.js<br/>all spoken sentences]
    LS[(localStorage<br/>language, destination)]
    CAM[Camera]
    MIC[Microphone]
  end
  subgraph Server["Node.js server (Docker, :3000)"]
    API[server.js<br/>REST routes]
    AI[lib/ai.js<br/>Wispr + Gemini clients]
    HEU[lib/heuristics.js<br/>offline understanding]
    MAT[lib/matcher.js<br/>safety rules YES/NO/NOT SURE]
    DATA[(data/*.json<br/>places, routes, samples)]
  end
  WISPR[Wispr Flow<br/>speech to text]
  GEM[Google Gemini<br/>vision, language, TTS]

  MIC --> AU --> UI
  CAM --> UI
  UI <--> LS
  UI -- JSON over HTTPS --> API
  API --> AI
  API --> HEU
  API --> MAT
  MAT --> DATA
  HEU --> MAT
  AI --> WISPR
  AI --> GEM
```

### 2.5 Architectural patterns

- **Backend for frontend (BFF):** the server only exists to keep keys secret and shape outside APIs for the phone. *Why:* keys must never reach the phone page.
- **AI reads, code decides:** Gemini returns what it *sees* (text, confidence, problems); `matcher.js` applies fixed rules to decide. *Why:* the PRD's top risk is a wrong YES; rules are testable, model output is not.
- **Graceful degradation:** Wispr → Gemini for speech; Gemini → offline rules for understanding; phone voice → Gemini TTS for speaking; no key → demo mode with sample boards. *Why:* the app must start without keys and keep working when one service fails.
- **Stateless server:** no database or sessions; user state lives on the phone. *Why:* simple to host, scale and restart.
- **Single source of sentences:** `i18n.js` is loaded by both browser and server. *Why:* answers are fixed, safe templates, not AI-written text.

## 3. Tech stack

| Category | Technology | Version | Purpose | Rationale |
|---|---|---|---|---|
| Client language | JavaScript (ES2022) | browser native | Phone app logic | No build step, beginner friendly |
| Client UI | Plain HTML + CSS | — | One big-button screen per step | Fast on cheap phones, no framework |
| Audio capture | MediaRecorder + OfflineAudioContext | browser native | Record, resample to 16 kHz mono WAV | Format the Wispr REST API expects |
| Speech output | Web Speech API (`speechSynthesis`) | browser native | Speak answers in hi/ml/ta/te/kn/bn/en | Free, uses the phone's own voices |
| Speech output fallback | Gemini TTS | `gemini-3.8-flash-tts` | When the phone has no voice for a language | Covers missing Malayalam/Tamil voices |
| Server runtime | Node.js | 20 (Docker), ≥18 | HTTP server | Built-in `fetch`, one language end to end |
| Server framework | Express | 4.x | Static files + JSON routes | Small, well known |
| Speech to text | Wispr Flow REST API | v1 `/api/v1/dash/api` | Transcribe speech | Hackathon requirement; custom word list |
| Vision + language | Google Gemini | `gemini-3.8-flash` (auto-fallback to other Flash models) | Read board, intent/destination, translate | Reads Malayalam script; JSON output mode |
| Data | JSON files | — | Places, sample routes, sample boards | No database needed for a prototype |
| Tests | Node `assert` | built-in | Safety-rule tests | Zero dependencies |
| Packaging | Docker + Docker Compose | Compose v2 | One-command start | Hackathon requirement |

## 4. Data models

### Place (`data/places.json`)
A place a person may say or a board may show.

```ts
interface Place {
  id: string;          // "ernakulam"
  en: string; ml: string; hi: string; ta: string; te: string; kn: string; bn: string; // names per language
  aliases: string[];   // "EKM", "Kochi", "Cochin", misspellings
}
```

### Route (`data/routes.json`)
A sample bus route from Kollam. **Always `source: "sample"`**; never presented as live or verified.

```ts
interface Route {
  id: string;          // "KLM-EKM"
  board: string;       // what the board says
  from: string; to: string;  // place ids
  stops: string[];     // place ids on the way
  source: "sample";
}
```

### BoardReading (Gemini output, or sample reading in demo mode)

```ts
interface BoardReading {
  board_text: string;        // all readable text, original script
  destination_text: string;  // where the bus goes, as written
  other_places: string[];
  route_number: string;
  confidence: number;        // 0-100, self-rated, strict (destination)
  text_confidence?: number;  // 0-100, whole text; used for read-aloud when no destination is set
  translation: string;       // board text in the user's script, for reading aloud
  problems: ("blurry"|"too_dark"|"cut_off"|"no_board"|"glare")[];
}
```

### CheckResult (matcher output)

```ts
interface CheckResult {
  verdict: "YES" | "NO" | "NOT_SURE" | "NEED_DEST";
  reason: string;            // for logs and debugging
  say: string;               // sentence to speak, in the user's language
  confidence: number; problems: string[];
  board_place: string | null; board_place_name: string | null;
  route_number: string | null;
  sample_data: true;
}
```

### Client state (phone `localStorage`)
`bb_lang` (language code) and `bb_dest` (place id). Nothing else is stored; no accounts, no server-side personal data.

## 5. Components

| Component | File | Responsibility | Depends on |
|---|---|---|---|
| Flow controller | `public/app.js` | Step machine: start → language → destination → main; mic handling (hold or tap), camera capture, sample boards, My Bus loop, conductor flow, result display | audio.js, i18n.js, REST API |
| Audio | `public/audio.js` | Record + convert to 16 kHz WAV base64; speak via phone voice or `/api/tts`; beeps; vibration patterns (long = YES, two short = NO, none = NOT SURE) | Web Audio, Web Speech |
| Sentences | `public/i18n.js` | All spoken sentences in hi, ml, ta, te, kn, bn, en; conductor question in Malayalam | — |
| API layer | `server.js` | REST routes, input checks, error mapping, demo-mode switch | ai, matcher, heuristics |
| AI clients | `lib/ai.js` | Wispr transcription (with Kerala word list), Gemini transcription fallback, understanding, board reading, translation, TTS; `key_not_set` errors | Wispr, Gemini |
| Offline understanding | `lib/heuristics.js` | Language by script and keywords; intent by keywords; destination by place list | matcher |
| Matcher (safety core) | `lib/matcher.js` | Place-name normalising and lookup in any script; board destination; YES/NO/NOT SURE rules | data, i18n |

## 6. External APIs

### Wispr Flow (speech to text)
- **Endpoint:** `POST https://platform-api.wisprflow.ai/api/v1/dash/api` (overridable with `WISPR_API_URL`)
- **Auth:** `Authorization: Bearer <WISPR_API_KEY>` (server only)
- **Request:** `{ audio: <base64 16 kHz WAV>, language?: ["hi"], context: { app: { name, type: "other" }, dictionary_context: [Kerala place names] } }`
- **Response used:** `text`, `detected_language`
- **Limits:** 25 MB / 6 minutes per request; our clips are ≤10 s.
- **Language:** omitted during language setup (auto-detect); fixed to the saved language afterwards; `ml` when listening to the conductor.

### Google Gemini
- **Endpoint:** `POST https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent`
- **Auth:** `x-goog-api-key: <GEMINI_API_KEY>` (server only)
- **Uses:** board reading (image + strict JSON prompt), understanding (JSON: language, intent, destination_id), conductor translation, speech fallback (audio in), TTS fallback (24 kHz PCM, wrapped as WAV by the server).
- **Settings:** `temperature: 0.1`, `responseMimeType: application/json`, 20–30 s timeouts.

## 7. Core workflows

### 7.1 First-time setup (language first)

```mermaid
sequenceDiagram
  actor U as Traveller
  participant P as Phone app
  participant S as Server
  participant W as Wispr
  participant G as Gemini
  U->>P: Tap ▶ (unlocks sound)
  P-->>U: Welcome (Hindi, Malayalam, English): "speak in your language"
  U->>P: Hold mic: "Mujhe Hindi mein baat karni hai"
  P->>S: POST /api/transcribe (WAV, no language)
  S->>W: audio + Kerala word list
  W-->>S: text, detected_language
  S-->>P: text
  P->>S: POST /api/understand (stage=language)
  S->>G: language + intent prompt
  G-->>S: { language: "hi" }
  S-->>P: hi
  P-->>U: "हिन्दी? हाँ या नहीं?" + ✓ ✗ buttons
  U->>P: "Haan" (or tap ✓)
  P->>P: save bb_lang=hi
  P-->>U: "आपको कहाँ जाना है?"
  U->>P: "Ernakulam"
  P->>S: transcribe → understand (stage=destination)
  S-->>P: destination_id=ernakulam
  P->>P: save bb_dest
  P-->>U: "ठीक है, एर्नाकुलम। अब बस के बोर्ड की फ़ोटो लीजिए।"
```

### 7.2 Bus check (the P0 flow)

```mermaid
sequenceDiagram
  actor U as Traveller
  participant P as Phone app
  participant S as Server
  participant G as Gemini
  participant M as Matcher
  U->>P: "Ye bus Ernakulam jaayegi?" (or tap camera)
  P->>P: grab camera frame, shrink to ≤1024 px JPEG
  P->>S: POST /api/read-board
  S->>G: image + strict reading prompt
  G-->>S: BoardReading (text, confidence, problems)
  S-->>P: BoardReading
  P->>S: POST /api/check-bus (reading, destination, lang)
  S->>M: checkBus()
  M-->>S: CheckResult
  S-->>P: verdict + sentence
  P-->>U: speak sentence + sound + vibration, show board/route/confidence
```

### 7.3 Decision rules (matcher)

```mermaid
flowchart TD
  A[BoardReading + destination] --> B{destination set?}
  B -- no --> NEED[NEED_DEST: ask where to go]
  B -- yes --> C{problems or confidence < 60?}
  C -- yes --> R[NOT SURE: move closer, retake]
  C -- no --> D{board place in place list?}
  D -- no --> U[NOT SURE: ask the conductor]
  D -- yes --> E{confidence < 85?}
  E -- yes --> MED[NOT SURE: may say X, take another photo]
  E -- no --> F{board place = destination?}
  F -- yes --> YES[YES: you can get in + long vibration]
  F -- no --> G{sample route to board place lists destination as a stop?}
  G -- yes --> VIA[NOT SURE: may pass, ask the conductor]
  G -- no --> NO[NO: it goes to X + two short buzzes]
```

If the user's place is written on the board only as a stop on the way (real Kerala boards list via stops), the answer is NOT SURE with "ask the conductor", never NO. If Gemini is down, sample photos fall back to their stored reading so the demo keeps working.

A YES therefore needs **all** of: no photo problems, confidence ≥ 85, a board place that exists in `places.json`, and an exact place match. A stop on the way that only sample data supports is never a YES.

### 7.4 Stretch flows
- **My Bus:** destination saved; every 5 s the app runs the bus check quietly and speaks only when the verdict or board changes ("यह आपकी बस नहीं है" … "यह आपकी बस है!").
- **Ask the conductor:** the app tells the user to show the phone, speaks the fixed Malayalam question, beeps, records up to 8 s with `language=["ml"]`, translates the reply with Gemini, and speaks it in the user's language.

## 8. REST API specification

All bodies are JSON. Errors: `{ error: "key_not_set" | "bad_request" | "wispr_error" | "gemini_error" | "server_error", message }`.

| Method | Path | Request | Response | Notes |
|---|---|---|---|---|
| GET | `/` | — | Phone app | Static files from `public/` |
| GET | `/api/status` | — | `{ wispr, gemini, demo, speech_engine }` | Drives the "key not set" banner |
| GET | `/api/data` | — | `{ places, routes, samples, sample_data: true }` | Sample readings are not sent to the phone |
| POST | `/api/transcribe` | `{ audio, lang? }` | `{ text, detected_language, engine }` | 503 `key_not_set` with no speech key |
| POST | `/api/understand` | `{ text, stage, lang }` | `{ language, language_confidence, intent, destination_id, destination_name, engine }` | Gemini, else offline rules; unknown destination ids are dropped |
| POST | `/api/read-board` | `{ image?, sampleId? }` | `BoardReading + engine` | No Gemini key: sample boards only |
| POST | `/api/check-bus` | `{ reading, destination_id, lang }` | `CheckResult` | Pure code, no network |
| POST | `/api/translate` | `{ text, to }` | `{ translation }` | Conductor replies |
| POST | `/api/tts` | `{ text }` | `audio/wav` | Only when the phone lacks a voice |

`stage` is one of `language`, `yesno`, `destination`, `question`.

## 9. Source tree

```text
board-bolo/
├── server.js               # Express app and REST routes
├── lib/
│   ├── ai.js               # Wispr + Gemini clients, fallbacks, TTS WAV wrapping
│   ├── matcher.js          # Place lookup + YES/NO/NOT SURE safety rules
│   └── heuristics.js       # Offline language/intent/destination rules
├── data/
│   ├── places.json         # 15 Kollam-area places, 7 scripts + aliases
│   ├── routes.json         # 6 sample routes from Kollam (source: sample)
│   └── samples.json        # demo boards and their known readings
├── public/
│   ├── index.html          # all screens
│   ├── style.css           # big targets, high contrast, dark mode
│   ├── i18n.js             # every spoken sentence (shared with server)
│   ├── audio.js            # record/WAV, speak, beeps, vibration
│   └── app.js              # flow controller
├── test/check-bus.test.js  # safety-rule tests (npm test)
├── docs/architecture.md    # this document
├── Dockerfile
├── docker-compose.yml      # port 3000, keys default to empty
├── .env.example
└── README.md
```

## 10. Infrastructure and deployment

- **Local / judges:** `docker compose up --build` → http://localhost:3000. With no `.env`, keys are empty and the app runs in demo mode.
- **Keys:** `WISPR_API_KEY`, `GEMINI_API_KEY` (and optional `GEMINI_MODEL`, `GEMINI_TTS_MODEL`, `WISPR_API_URL`, `PORT`) from the environment or a `.env` file read by Compose.
- **Live link (optional):** deploy the same Dockerfile to an HTTPS host (for example Render, as a Docker web service with the two keys set as secrets). HTTPS is required for mic and camera on a real phone.
- **Rollback:** redeploy the previous image or commit; the server is stateless.

## 11. Error handling strategy

| Failure | Server behaviour | What the user hears |
|---|---|---|
| Key missing | 503 `key_not_set` | "Key not set. Demo mode." + buttons and sample boards |
| Wispr fails | Retry on Gemini speech, if its key is set | Nothing extra |
| Gemini understanding fails | Offline heuristics | Nothing extra |
| Board read fails / network down | 502 `gemini_error` | "Internet or service is not working. Try again." Never a guess |
| Unclear speech | Intent `unknown` | "Sorry, say that again"; after 2 tries, big place buttons |
| No phone voice for language | `/api/tts` (Gemini) | Same sentence, server voice |
| Mic or camera blocked | — | Spoken notice; sample boards shown |

All outside calls have timeouts (20–30 s). Logs print the transcript, reading and verdict per request (no keys, no audio, no images).

## 12. Coding standards

- Plain CommonJS on the server, plain browser scripts on the client; no build step.
- **Never let AI output decide a verdict.** Any change to verdict logic goes into `lib/matcher.js` with a test in `test/check-bus.test.js`.
- Every spoken sentence lives in `public/i18n.js` in all seven languages. No sentence strings in `app.js` or the server.
- Keys are read only in `lib/ai.js` and never sent to the client or logged.
- Place names are matched only through `matcher.findPlaces` (handles all scripts, aliases, spacing).
- Wrap all `localStorage` access in try/catch (private mode).

## 13. Test strategy

- **Unit (automated):** `npm test` runs the safety rules: YES on clear match (English, Malayalam, alias), NO on wrong board, NOT SURE on blur, low and medium confidence, unknown place, stop on the way; offline language and intent detection. Zero tolerance for a wrong YES.
- **Manual on device (PRD prototype checks):** language detection on 10 test phrases; board reading on printed sample boards; blurry and dark boards; time to answer under 6 s on 4G; `docker compose up` on a clean machine.
- **Demo mode** doubles as a repeatable end-to-end test without keys (sample boards 🖼️).

## 14. Security and privacy

- API keys stay on the server, only from environment variables; `.env` is git-ignored and docker-ignored.
- No accounts, no database, no stored audio or photos. Audio and images go only to Wispr/Gemini for the single request.
- JSON body limit 15 MB; images are shrunk on the phone before upload.
- Clear "Sample data" label on every answer; the app never claims routes are live or verified.

## 15. Risks and next steps

| Risk | Mitigation in this architecture | Next step |
|---|---|---|
| Wrong YES | Matcher rules + tests; YES needs high confidence and exact match | Field test with printed and real boards |
| Wispr weak on ml/bn/ta | Gemini speech fallback per request | Measure per language; route by language |
| Vendor cost or outage | All vendor code in `lib/ai.js`; offline understanding; demo mode | Add Sarvam AI / Bhashini adapters behind the same functions |
| Sample routes wrong | `source: "sample"`, NOT SURE for stops on the way | Load verified KSRTC data |
| No local voices | Gemini TTS fallback | Cache common sentences as audio files |

**BMAD next steps:** shard this document into epics and stories (Epic 1 setup and voice, Epic 2 bus check and safety, Epic 3 My Bus and conductor), and have QA write story-level acceptance tests from the PRD's "done when" column.
