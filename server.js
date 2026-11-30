// Board Bolo server: serves the phone web app and keeps API keys off the phone.
// Local runs read keys from .env if it exists (Docker passes them as env vars instead).
try { process.loadEnvFile(); } catch { /* no .env: demo mode */ }
const path = require('path');
const express = require('express');
const ai = require('./lib/ai');
const { checkBus, places, routes, placeName } = require('./lib/matcher');
const { understandOffline } = require('./lib/heuristics');
const samples = require('./data/samples.json');

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(express.json({ limit: '15mb' }));
app.use(express.static(path.join(__dirname, 'public'), { extensions: ['html'] }));

// Which keys are set. The phone shows "key not set" + demo mode when false.
app.get('/api/status', (req, res) => {
  const k = ai.keys();
  res.json({
    wispr: Boolean(k.wispr),
    gemini: Boolean(k.gemini),
    demo: !k.gemini,
    speech_engine: k.wispr ? 'wispr' : k.gemini ? 'gemini (fallback)' : 'none',
  });
});

app.get('/api/data', (req, res) => {
  res.json({ places, routes, samples: samples.map(({ reading, ...s }) => s), sample_data: true });
});

// Speech to text: Wispr Flow first, Gemini as fallback.
app.post('/api/transcribe', async (req, res, next) => {
  try {
    const { audio, lang } = req.body || {};
    if (!audio) return res.status(400).json({ error: 'bad_request', message: 'No audio' });
    const out = await ai.transcribe(audio, lang || null);
    console.log(`[transcribe] ${out.engine} (${out.detected_language || '?'}): ${out.text}`);
    res.json(out);
  } catch (e) { next(e); }
});

// Language, intent and destination from what the person said.
app.post('/api/understand', async (req, res) => {
  const { text = '', stage = 'question', lang = null } = req.body || {};
  if (!text.trim()) return res.json({ language: 'other', language_confidence: 0, intent: 'unknown', destination_id: null });
  let out;
  if (ai.keys().gemini) {
    try {
      out = { ...(await ai.understand(text, stage, lang)), engine: 'gemini' };
    } catch (e) {
      console.warn('[understand] Gemini failed, using offline rules:', e.message);
    }
  }
  if (!out) out = understandOffline(text, stage);
  // Only accept a destination we actually know.
  if (out.destination_id && !places.some((p) => p.id === out.destination_id)) out.destination_id = null;
  if (out.destination_id) out.destination_name = placeName(out.destination_id, out.language === 'other' ? lang || 'en' : out.language);
  res.json(out);
});

// Read the board in the photo. Sample boards work without any key.
app.post('/api/read-board', async (req, res, next) => {
  try {
    const { image, sampleId, lang = 'en' } = req.body || {};
    const sample = samples.find((s) => s.id === sampleId);
    if (!ai.keys().gemini) {
      if (sample) return res.json({ ...sample.reading, engine: 'demo' });
      return res.status(503).json({ error: 'key_not_set', message: 'GEMINI_API_KEY is not set. Use a sample board in demo mode.' });
    }
    if (!image) return res.status(400).json({ error: 'bad_request', message: 'No image' });
    try {
      const reading = await ai.readBoard(image, lang);
      console.log('[read-board]', JSON.stringify(reading));
      res.json({ ...reading, engine: 'gemini' });
    } catch (e) {
      // Gemini busy or down: a sample photo still has its known reading, so the demo keeps working.
      if (!sample) throw e;
      console.warn('[read-board] Gemini failed, using stored sample reading:', e.message);
      res.json({ ...sample.reading, engine: 'sample-fallback' });
    }
  } catch (e) { next(e); }
});

// Plain-code safety rules decide YES / NO / NOT SURE.
app.post('/api/check-bus', (req, res) => {
  const { reading, destination_id, lang = 'en' } = req.body || {};
  const result = checkBus(reading, destination_id, lang);
  // English version for devices with no voice in the user's language.
  result.say_en = lang === 'en' ? result.say : checkBus(reading, destination_id, 'en').say;
  console.log(`[check-bus] dest=${destination_id} board=${result.board_place} conf=${result.confidence} -> ${result.verdict}`);
  res.json(result);
});

app.post('/api/translate', async (req, res, next) => {
  try {
    const { text = '', to = 'en' } = req.body || {};
    res.json({ translation: await ai.translate(text, to) });
  } catch (e) { next(e); }
});

// Fallback voice when the phone has no voice for a language.
app.post('/api/tts', async (req, res, next) => {
  try {
    const { text = '' } = req.body || {};
    if (!text.trim()) return res.status(400).json({ error: 'bad_request' });
    const wav = await ai.speak(text.slice(0, 400));
    res.type('audio/wav').send(wav);
  } catch (e) { next(e); }
});

app.use((err, req, res, _next) => {
  const status = err.status || 500;
  if (err.code !== 'key_not_set') console.error(`[${req.path}]`, err.message);
  res.status(status).json({ error: err.code || 'server_error', message: err.message });
});

app.listen(PORT, () => {
  const k = ai.keys();
  console.log(`Board Bolo running on http://localhost:${PORT}`);
  console.log(`  Wispr key: ${k.wispr ? 'set' : 'NOT SET'} | Gemini key: ${k.gemini ? 'set' : 'NOT SET (demo mode)'}`);
});
