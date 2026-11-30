// Board Bolo matching rules.
// The final YES / NO / NOT SURE is decided here by plain code, never by the AI.
const places = require('../data/places.json');
const routes = require('../data/routes.json');
const { t } = require('../public/i18n.js');

const HIGH = 85; // confidence needed for a firm YES or NO
const MEDIUM = 60; // below this we ask for a retake

// Lower-case, strip spaces, dots and punctuation; keep letters of any script.
function norm(s) {
  return String(s || '')
    .toLowerCase()
    .normalize('NFC')
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, '');
}

// Every name a place can be called, normalised, longest first.
const NAME_INDEX = [];
for (const p of places) {
  const names = [p.en, p.ml, p.hi, p.bn, p.ta, p.te, p.kn, p.id, ...(p.aliases || [])];
  for (const n of names) {
    const k = norm(n);
    if (k.length >= 3) NAME_INDEX.push({ key: k, id: p.id });
  }
}
NAME_INDEX.sort((a, b) => b.key.length - a.key.length);

function placeById(id) {
  return places.find((p) => p.id === id) || null;
}

// Find all known places mentioned in a piece of text, in order of appearance.
function findPlaces(text) {
  const raw = norm(text);
  if (!raw) return [];
  const hits = [];
  let rest = raw;
  for (const { key, id } of NAME_INDEX) {
    const at = rest.indexOf(key);
    if (at !== -1) {
      const pos = raw.indexOf(key);
      if (!hits.some((h) => h.id === id)) hits.push({ id, pos });
      rest = rest.split(key).join('#'); // stop "kollam" matching inside a longer hit
    }
  }
  return hits.sort((a, b) => a.pos - b.pos).map((h) => h.id);
}

function matchPlace(text) {
  return findPlaces(text)[0] || null;
}

// Name of a place in the user's language (falls back to English).
function placeName(id, lang) {
  const p = placeById(id);
  if (!p) return id || '';
  return p[lang] || p.en;
}

// Work out where the bus on the board is going.
// We stand at Kollam, so if the board says "KOLLAM - ERNAKULAM" the destination is Ernakulam.
function boardDestination(reading) {
  const fromDest = findPlaces(reading.destination_text);
  const fromAll = findPlaces([reading.destination_text, reading.board_text, ...(reading.other_places || [])].join(' '));
  const candidates = (fromDest.length ? fromDest : fromAll).filter((id) => id !== 'kollam');
  if (candidates.length) return candidates[0];
  if (fromDest.includes('kollam') || fromAll.includes('kollam')) return 'kollam';
  return null;
}

/**
 * Apply the safety rules from the PRD.
 * @param {object} reading  { board_text, destination_text, other_places, route_number, confidence, problems }
 * @param {string} destId   the user's destination place id
 * @param {string} lang     user language code
 */
function checkBus(reading, destId, lang = 'en') {
  const r = reading || {};
  const conf = Math.max(0, Math.min(100, Number(r.confidence) || 0));
  const problems = Array.isArray(r.problems) ? r.problems.filter(Boolean) : [];
  const boardId = boardDestination(r);
  const destName = placeName(destId, lang);
  const boardName = boardId ? placeName(boardId, lang) : (r.destination_text || r.board_text || '');
  const base = {
    confidence: conf,
    problems,
    board_place: boardId,
    board_place_name: boardId ? `${placeById(boardId).ml} → ${placeById(boardId).en}` : null,
    route_number: r.route_number || null,
    board_text: r.board_text || '',
    // What the board says, for someone who cannot read the original script.
    board_spoken: boardId ? placeName(boardId, lang)
      // English voice: use the board's own Latin words, since the translation is in the user's script
      : lang === 'en' ? ((r.board_text || '').match(/[A-Za-z][A-Za-z0-9.'-]*/g) || []).join(' ')
      : String(r.translation || r.board_text || '').trim().replace(/[\s.।!]+$/u, ''),
    sample_data: true,
  };

  // No destination yet: read any sign aloud in the user's language.
  // Judged on the whole text, and "not a bus board" is fine here (shop, station, hospital signs).
  if (!destId || !placeById(destId)) {
    const readConf = r.text_confidence == null ? conf : Math.max(0, Math.min(100, Number(r.text_confidence) || 0));
    const photoProblems = problems.filter((p) => p !== 'no_board');
    const spoken = base.board_spoken.length > 140 ? base.board_spoken.slice(0, 140).replace(/\s+\S*$/, '') + '…' : base.board_spoken;
    const read = { ...base, confidence: readConf, board_spoken: spoken };
    if (photoProblems.length || readConf < MEDIUM || !spoken) {
      return { ...read, verdict: 'NOT_SURE', reason: spoken ? 'unclear photo' : 'nothing read', say: t('notsure_retake', lang) };
    }
    if (readConf < HIGH) return { ...read, verdict: 'READ', reason: 'medium confidence read', say: t('notsure_medium', lang, { board: spoken }) };
    return { ...read, verdict: 'READ', reason: 'read only', say: t('board_says', lang, { text: spoken }) };
  }
  // Rule 3: low confidence or a photo problem -> retake. Never a YES.
  if (problems.length || conf < MEDIUM) {
    return { ...base, verdict: 'NOT_SURE', reason: 'unclear photo', say: t('notsure_retake', lang) };
  }
  // The place on the board must exist in our place list.
  if (!boardId) {
    return { ...base, verdict: 'NOT_SURE', reason: 'unknown place', say: t('notsure_unknown', lang) };
  }
  // Rule 2: medium confidence -> ask for another photo.
  if (conf < HIGH) {
    return { ...base, verdict: 'NOT_SURE', reason: 'medium confidence', say: t('notsure_medium', lang, { board: boardName }) };
  }
  if (boardId === destId) {
    return { ...base, verdict: 'YES', reason: 'board matches destination', say: t('yes', lang, { dest: destName }) };
  }
  // Rule 4a: the user's place is written on the board as a stop on the way -> NOT SURE, never NO.
  // (Real Kerala boards list via stops: "വർക്കല ... പാരിപ്പള്ളി ...")
  const others = Array.isArray(r.other_places) ? r.other_places : [r.other_places];
  if (findPlaces([...others, r.board_text].join(' ')).includes(destId)) {
    return { ...base, verdict: 'NOT_SURE', reason: 'destination written on board as a stop',
      say: t('notsure_via', lang, { board: boardName, dest: destName }) };
  }
  // Rule 4b: only sample route data says the bus passes the user's stop -> NOT SURE.
  const via = routes.find((rt) => rt.to === boardId && rt.stops.includes(destId));
  if (via) {
    return { ...base, verdict: 'NOT_SURE', reason: `sample route ${via.id} lists stop`, route: via.id,
      say: t('notsure_via', lang, { board: boardName, dest: destName }) };
  }
  return { ...base, verdict: 'NO', reason: 'board shows another place', say: t('no', lang, { dest: destName, board: boardName }) };
}

module.exports = { norm, findPlaces, matchPlace, placeName, placeById, boardDestination, checkBus, places, routes, HIGH, MEDIUM };
