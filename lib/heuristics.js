// Offline understanding, used in demo mode (no Gemini key) or when Gemini fails.
// Script detection + keyword rules. Simple, but never invents a destination.
const { matchPlace } = require('./matcher');

const SCRIPTS = [
  { lang: 'ml', re: /[ഀ-ൿ]/g },
  { lang: 'hi', re: /[ऀ-ॿ]/g },
  { lang: 'bn', re: /[ঀ-৿]/g },
  { lang: 'ta', re: /[஀-௿]/g },
  { lang: 'te', re: /[ఀ-౿]/g },
  { lang: 'kn', re: /[ಀ-೿]/g },
];

const ROMAN_HINTS = {
  hi: /\b(ye|yeh|bus|jaayegi|jayegi|jaegi|jaana|jana|hai|mujhe|kahan|haan|han|nahi|nahin|mein|meri|kya|bhai|wali|poochho|dhoondo|hindi)\b/gi,
  ml: /\b(ee|pokumo|pokum|enikku|evide|athe|alla|illa|venam|malayalam|bus\s*aano)\b/gi,
  bn: /\b(ei|jabe|jaabe|ami|kothay|hyan|na|amar|bangla|bengali|bolun)\b/gi,
  ta: /\b(intha|pogum|pogumaa|naan|enga|aamaam|illai|tamil|vendum)\b/gi,
  te: /\b(ee|bassu|veltunda|veltundi|nenu|ekkadiki|avunu|ledu|kaadu|telugu|vellali|kavali)\b/gi,
  kn: /\b(ee|hoguttha|hogutte|hoguttada|naanu|ellige|houdu|haudu|illa|kannada|hogbeku|beku)\b/gi,
  en: /\b(this|does|go|goes|to|where|want|yes|no|please|english|my|find)\b/gi,
};

function detectLanguage(text) {
  const s = String(text || '');
  const lower = s.toLowerCase();
  // Asking for a language by name wins: "Hindi mein baat karo", "Malayalam".
  const named = [
    ['ml', /malayalam|മലയാളം/], ['hi', /hindi|हिन्दी|हिंदी/], ['bn', /bengali|bangla|বাংলা/],
    ['ta', /tamil|தமிழ்/], ['te', /telugu|తెలుగు/], ['kn', /kannada|ಕನ್ನಡ/],
    ['en', /english|अंग्रेज़ी|angrezi/],
  ].find(([, re]) => re.test(lower));
  if (named) return { language: named[0], language_confidence: 90 };

  let best = null;
  for (const { lang, re } of SCRIPTS) {
    const n = (s.match(re) || []).length;
    if (n && (!best || n > best.n)) best = { lang, n };
  }
  if (best) return { language: best.lang, language_confidence: 90 };

  let rbest = null;
  for (const [lang, re] of Object.entries(ROMAN_HINTS)) {
    const n = (lower.match(re) || []).length;
    if (n && (!rbest || n > rbest.n)) rbest = { lang, n };
  }
  if (rbest) return { language: rbest.lang, language_confidence: rbest.n >= 2 ? 75 : 55 };
  return { language: 'other', language_confidence: 0 };
}

function detectIntent(text, stage) {
  const s = String(text || '').toLowerCase();
  if (/conductor|कंडक्टर|കണ്ടക്ടർ|কন্ডাক্টর|கண்டக்டர்|కండక్టర్|ಕಂಡಕ್ಟರ್/.test(s)) return 'ask_conductor';
  if (/meri bus|my bus|dhoond|find my|എന്റെ ബസ്|আমার বাস|என் பஸ்|నా బస్సు|ನನ್ನ ಬಸ್/.test(s)) return 'my_bus';
  const END = '(?=$|[\\s,.!?।])'; // \b does not work after Indic letters
  if (new RegExp(`^(haan|han|ha|yes|yeah|athe|അതെ|हाँ|हां|aamaam|ஆம்|hyan|হ্যাঁ|avunu|అవును|houdu|haudu|ಹೌದು|sahi|correct)${END}`).test(s.trim())) return 'yes';
  if (new RegExp(`^(nahi|nahin|no|illa|ഇല്ല|नहीं|illai|இல்லை|na|না|ledu|kaadu|లేదు|కాదు|ಇಲ್ಲ)${END}`).test(s.trim())) return 'no';
  if (/repeat|phir se bolo|dobara/.test(s)) return 'repeat';
  if (/jaayegi|jayegi|jaegi|jaati|goes|go to|pokumo|pogum|jabe|veltunda|hoguttha|hogutta|जाएगी|जायेगी|പോകുമോ|যাবে|போகுமா|వెళ్తుందా|ಹೋಗುತ್ತಾ/.test(s)) return 'bus_check';
  if (matchPlace(text)) return 'set_destination';
  return stage === 'language' ? 'change_language' : 'unknown';
}

function understandOffline(text, stage) {
  const lang = detectLanguage(text);
  const dest = matchPlace(text);
  return {
    ...lang,
    intent: detectIntent(text, stage),
    destination_id: dest,
    destination_spoken: dest,
    engine: 'offline',
  };
}

module.exports = { detectLanguage, detectIntent, understandOffline };
