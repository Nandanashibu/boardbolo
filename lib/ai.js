// Calls to outside services: Wispr Flow (speech to text) and Google Gemini
// (reading boards, understanding speech, translating, fallback voice).
// Keys live only on the server. If a key is missing, callers get a clear error.
const { places } = require('./matcher');

const WISPR_URL = process.env.WISPR_API_URL || 'https://platform-api.wisprflow.ai/api/v1/dash/api';
const GEMINI_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';

const keys = () => ({
  wispr: (process.env.WISPR_API_KEY || '').trim(),
  gemini: (process.env.GEMINI_API_KEY || '').trim(),
});
const geminiModel = () => process.env.GEMINI_MODEL || 'gemini-3.8-flash';
const ttsModel = () => process.env.GEMINI_TTS_MODEL || 'gemini-3.8-flash-tts';
// If a model is busy (503/429) or not offered to this key (404), try the next one.
const FALLBACK_MODELS = ['gemini-3.8-flash', 'gemini-3.5-flash', 'gemini-flash-latest', 'gemini-3.1-flash-lite', 'gemini-2.5-flash'];
const RETRYABLE = new Set([404, 429, 500, 503]);

class ServiceError extends Error {
  constructor(code, message, status = 502) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

// Kerala place names for Wispr's custom word list, so "Kottarakkara" is spelled right.
const DICTIONARY = [...new Set(places.flatMap((p) => [p.en, p.ml, ...(p.aliases || []).filter((a) => a.length > 3)]))];

async function wisprTranscribe(audioBase64, lang) {
  const { wispr } = keys();
  if (!wispr) throw new ServiceError('key_not_set', 'WISPR_API_KEY is not set', 503);
  const body = {
    audio: audioBase64,
    context: { app: { name: 'Board Bolo', type: 'other' }, dictionary_context: DICTIONARY },
  };
  if (lang) body.language = [lang];
  const res = await fetch(WISPR_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${wispr}` },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(20000),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ServiceError('wispr_error', data.detail || `Wispr HTTP ${res.status}`);
  return { text: (data.text || '').trim(), detected_language: data.detected_language || null, engine: 'wispr' };
}

let workingModel = null; // remember the last model that answered

async function geminiCall(parts, { json = true, model, generationConfig = {} } = {}) {
  const { gemini } = keys();
  if (!gemini) throw new ServiceError('key_not_set', 'GEMINI_API_KEY is not set', 503);
  const chain = model ? [model] : [...new Set([workingModel, geminiModel(), ...FALLBACK_MODELS].filter(Boolean))];
  let data, lastErr;
  for (const m of chain) {
    try {
      const res = await fetch(`${GEMINI_BASE}/${m}:generateContent`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': gemini },
        body: JSON.stringify({
          contents: [{ role: 'user', parts }],
          generationConfig: { temperature: 0.1, ...(json ? { responseMimeType: 'application/json' } : {}), ...generationConfig },
        }),
        signal: AbortSignal.timeout(12000), // a busy model should not keep the traveller waiting
      });
      data = await res.json().catch(() => ({}));
      if (res.ok) { if (!model) workingModel = m; lastErr = null; break; }
      lastErr = new ServiceError('gemini_error', (data.error && data.error.message) || `Gemini HTTP ${res.status}`);
      if (!RETRYABLE.has(res.status)) break;
      console.warn(`[gemini] ${m} -> ${res.status}, trying next model`);
    } catch (e) {
      lastErr = new ServiceError('gemini_error', e.name === 'TimeoutError' ? `${m} timed out` : e.message);
      console.warn(`[gemini] ${m} failed: ${lastErr.message}`);
    }
  }
  if (lastErr) throw lastErr;
  const part = data.candidates?.[0]?.content?.parts?.[0] || {};
  if (!json) return part;
  try {
    return JSON.parse(part.text || '{}');
  } catch {
    throw new ServiceError('gemini_error', 'Gemini returned invalid JSON');
  }
}

// Fallback speech to text when Wispr is not configured or cannot handle a language.
async function geminiTranscribe(audioBase64, lang) {
  const out = await geminiCall([
    { inline_data: { mime_type: 'audio/wav', data: audioBase64 } },
    { text: `Transcribe this speech exactly, in its own script. It may be Hindi, Malayalam, Tamil, Telugu, Kannada, Bengali, English or a mix.${lang ? ` Expected language: ${lang}.` : ''} Kerala place names that may appear: ${DICTIONARY.slice(0, 40).join(', ')}. Return JSON {"text": string, "language": "hi"|"ml"|"ta"|"te"|"kn"|"bn"|"en"|"other"}.` },
  ]);
  return { text: (out.text || '').trim(), detected_language: out.language || null, engine: 'gemini' };
}

async function transcribe(audioBase64, lang) {
  const k = keys();
  if (k.wispr) {
    try {
      return await wisprTranscribe(audioBase64, lang);
    } catch (e) {
      if (!k.gemini) throw e;
      console.warn('[transcribe] Wispr failed, falling back to Gemini:', e.message);
    }
  }
  if (k.gemini) return geminiTranscribe(audioBase64, lang);
  throw new ServiceError('key_not_set', 'No speech key set (WISPR_API_KEY or GEMINI_API_KEY)', 503);
}

const PLACE_LIST = places.map((p) => `${p.id}: ${p.en} / ${p.ml} / ${p.hi} (${(p.aliases || []).join(', ')})`).join('\n');

async function understand(text, stage, lang) {
  return geminiCall([{ text: `You help a traveller at Kollam bus stand, Kerala, who may not be able to read.
They said (transcribed speech): "${text}"
Conversation stage: ${stage}. Current app language: ${lang || 'not set'}.

Known places (id: names):
${PLACE_LIST}

Return JSON:
{
 "language": "hi"|"ml"|"ta"|"te"|"kn"|"bn"|"en"|"other",  // language the person is SPEAKING (romanised Hindi like "ye bus jaayegi" is "hi"). If they ask for a language ("Hindi mein baat karo"), use that language.
 "language_confidence": 0-100,
 "intent": "bus_check"|"my_bus"|"ask_conductor"|"set_destination"|"yes"|"no"|"change_language"|"repeat"|"unknown",
 "destination_id": one of the known place ids or null,   // only if the person named a place they want to go to
 "destination_spoken": the place name as spoken, or null
}
Intent hints: "ye bus X jaayegi?" = bus_check; "meri bus dhoondo"/"find my bus" = my_bus; "conductor se poochho"/"ask the conductor" = ask_conductor; just a place name or "mujhe X jaana hai" = set_destination; haan/ha/yes/aamaam/athe/hyan/avunu/houdu = yes; nahi/no/illa/na/ledu/kaadu = no.
Never invent a destination that was not said.` }]);
}

const LANG_NAMES = { hi: 'Hindi', ml: 'Malayalam', ta: 'Tamil', te: 'Telugu', kn: 'Kannada', bn: 'Bengali', en: 'English' };

async function readBoard(imageBase64, lang = 'en') {
  const target = LANG_NAMES[lang] || 'English';
  return geminiCall([
    { inline_data: { mime_type: 'image/jpeg', data: imageBase64 } },
    { text: `This photo should show the destination board of a Kerala bus (Malayalam and/or English, maybe a route number).
Read ONLY what is actually visible. Do not guess hidden or blurred letters.
Return JSON:
{
 "board_text": all text you can read on the board, in its original script,
 "destination_text": the place the bus is going to, exactly as written (English or Malayalam), or "" if unreadable,
 "other_places": other place names written on the board (via stops), as written,
 "route_number": route or bus number if visible, else "",
 "confidence": 0-100, how sure you are that destination_text is read correctly (be strict: blurry, angled or partial text must be below 60),
 "text_confidence": 0-100, how sure you are that board_text as a whole is read correctly (also for signs that are not bus boards; same strictness),
 "problems": list from ["blurry","too_dark","cut_off","no_board","glare"], empty if the board is clear,
 "translation": the readable board text for a ${target} speaker who cannot read the original script. It will be read aloud by a ${target} voice, so write it ONLY in ${target} script: never copy the original script, no Latin letters (unless ${target} is English), no brackets. Transliterate place and shop names, translate other words (for example "Super Fast"). Main text only, at most 15 words. "" if nothing is readable
}` },
  ]);
}

async function translate(text, toLang) {
  const out = await geminiCall([{ text: `Translate this spoken reply from a Kerala bus conductor into simple spoken ${toLang} (language code). Keep place names. If it is empty or meaningless, return an empty string.
Reply: "${text}"
Return JSON {"translation": string}` }]);
  return (out.translation || '').trim();
}

// Gemini text-to-speech, used when the phone has no voice for the user's language.
// Each TTS model has its own free daily quota, so try them in turn; a model that ran
// out is skipped for an hour. Audio is cached on disk, so a sentence is made only once.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const TTS_MODELS = () => [...new Set([ttsModel(), 'gemini-3.8-flash-lite-tts', 'gemini-3.1-flash-tts-preview', 'gemini-2.5-flash-preview-tts', 'gemini-2.5-pro-preview-tts'])];
const TTS_CACHE = path.join(__dirname, '..', '.tts-cache');
const ttsResting = new Map(); // model -> time it may be tried again

async function speak(text) {
  const file = path.join(TTS_CACHE, crypto.createHash('sha1').update(text).digest('hex') + '.wav');
  try { return fs.readFileSync(file); } catch { /* not cached yet */ }
  let lastErr;
  for (const model of TTS_MODELS()) {
    if ((ttsResting.get(model) || 0) > Date.now()) continue;
    try {
      const part = await geminiCall([{ text }], {
        json: false,
        model,
        generationConfig: { responseModalities: ['AUDIO'], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Kore' } } } },
      });
      const b64 = part.inlineData?.data || part.inline_data?.data;
      if (!b64) throw new ServiceError('gemini_error', 'No audio returned');
      const wav = pcmToWav(Buffer.from(b64, 'base64'), 24000);
      try { fs.mkdirSync(TTS_CACHE, { recursive: true }); fs.writeFileSync(file, wav); } catch { /* cache is optional */ }
      return wav;
    } catch (e) {
      lastErr = e;
      if (/quota|exceeded|rate/i.test(e.message)) ttsResting.set(model, Date.now() + 60 * 60 * 1000);
      console.warn(`[tts] ${model} failed: ${e.message.slice(0, 80)}`);
    }
  }
  throw lastErr || new ServiceError('gemini_error', 'No voice model available');
}

function pcmToWav(pcm, rate) {
  const h = Buffer.alloc(44);
  h.write('RIFF', 0); h.writeUInt32LE(36 + pcm.length, 4); h.write('WAVE', 8);
  h.write('fmt ', 12); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22);
  h.writeUInt32LE(rate, 24); h.writeUInt32LE(rate * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34);
  h.write('data', 36); h.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([h, pcm]);
}

module.exports = { keys, transcribe, understand, readBoard, translate, speak, ServiceError, DICTIONARY };
