// Safety-rule tests: run with `npm test`. A wrong YES is the worst possible bug.
const assert = require('assert');
const { checkBus, findPlaces } = require('../lib/matcher');
const { understandOffline } = require('../lib/heuristics');

const read = (dest, conf = 95, problems = [], extra = {}) => ({ board_text: dest, destination_text: dest, other_places: [], route_number: '', confidence: conf, problems, ...extra });
let n = 0;
const ok = (name, fn) => { fn(); n++; console.log('  ✓', name); };

ok('clear Ernakulam board, going to Ernakulam -> YES', () => {
  assert.equal(checkBus(read('ERNAKULAM'), 'ernakulam', 'hi').verdict, 'YES');
});
ok('Malayalam script board -> YES', () => {
  assert.equal(checkBus(read('എറണാകുളം'), 'ernakulam', 'hi').verdict, 'YES');
});
ok('alias on board (KOCHI) -> YES', () => {
  assert.equal(checkBus(read('KOCHI'), 'ernakulam', 'en').verdict, 'YES');
});
ok('"KOLLAM - ERNAKULAM" picks Ernakulam, not Kollam', () => {
  assert.equal(checkBus(read('KOLLAM - ERNAKULAM'), 'ernakulam', 'en').verdict, 'YES');
});
ok('Alappuzha board, going to Ernakulam -> NO', () => {
  const r = checkBus(read('ALAPPUZHA'), 'ernakulam', 'hi');
  assert.equal(r.verdict, 'NO');
  assert.match(r.say, /अलप्पुझा/);
});
ok('blurry photo never gives YES', () => {
  assert.equal(checkBus(read('ERNAKULAM', 95, ['blurry']), 'ernakulam').verdict, 'NOT_SURE');
});
ok('low confidence never gives YES', () => {
  assert.equal(checkBus(read('ERNAKULAM', 50), 'ernakulam').verdict, 'NOT_SURE');
});
ok('medium confidence asks for another photo', () => {
  const r = checkBus(read('ERNAKULAM', 70), 'ernakulam', 'en');
  assert.equal(r.verdict, 'NOT_SURE');
  assert.equal(r.reason, 'medium confidence');
});
ok('stop on the way (Punalur bus, going to Kottarakkara) -> NOT SURE, ask conductor', () => {
  const r = checkBus(read('PUNALUR'), 'kottarakkara', 'hi');
  assert.equal(r.verdict, 'NOT_SURE');
  assert.match(r.say, /कंडक्टर/);
});
ok('unknown place on board -> NOT SURE', () => {
  assert.equal(checkBus(read('GURUVAYUR'), 'ernakulam').verdict, 'NOT_SURE');
});
ok('no destination set -> reads the board aloud in the user language', () => {
  const r = checkBus(read('എറണാകുളം'), null, 'hi');
  assert.equal(r.verdict, 'READ');
  assert.match(r.say, /बोर्ड पर लिखा है: एर्नाकुलम/);
});
ok('no destination, unknown text -> uses Gemini translation', () => {
  const r = checkBus(read('SUPER FAST', 95, [], { translation: 'सुपर फ़ास्ट' }), null, 'hi');
  assert.equal(r.verdict, 'READ');
  assert.match(r.say, /सुपर फ़ास्ट/);
});
ok('no destination, blurry -> retake, not a reading', () => {
  assert.equal(checkBus(read('ERNAKULAM', 40, ['blurry']), null, 'hi').verdict, 'NOT_SURE');
});
ok('finds places in mixed speech', () => {
  assert.deepEqual(findPlaces('Ye bus Ernakulam jaayegi?'), ['ernakulam']);
  assert.deepEqual(findPlaces('ഈ ബസ് ആലപ്പുഴ പോകുമോ'), ['alappuzha']);
});
ok('offline understanding: romanised Hindi bus question', () => {
  const u = understandOffline('Ye bus Ernakulam jaayegi?', 'question');
  assert.equal(u.language, 'hi');
  assert.equal(u.intent, 'bus_check');
  assert.equal(u.destination_id, 'ernakulam');
});
ok('offline understanding: Devanagari yes, Malayalam script language', () => {
  assert.equal(understandOffline('हाँ', 'yesno').intent, 'yes');
  assert.equal(understandOffline('എനിക്ക് എറണാകുളം പോകണം', 'destination').language, 'ml');
  assert.equal(understandOffline('Mujhe Hindi mein baat karni hai', 'language').language, 'hi');
});
ok('real-photo case: non-bus sign is read aloud when no destination is set', () => {
  const r = checkBus({ board_text: 'അന്തിനാട് Anthinad', destination_text: '', confidence: 0, text_confidence: 95, problems: ['no_board'], translation: 'अंतिनाड' }, null, 'hi');
  assert.equal(r.verdict, 'READ');
  assert.match(r.say, /अंतिनाड/);
});
ok('real-photo case: "no_board" still blocks a YES when a destination is set', () => {
  assert.equal(checkBus({ destination_text: 'ERNAKULAM', confidence: 95, problems: ['no_board'] }, 'ernakulam').verdict, 'NOT_SURE');
});
ok('real bus photo: Varkala board lists Paripally -> NOT SURE for Paripally, YES for Varkala', () => {
  const samples = require('../data/samples.json');
  const v = samples.find((s) => s.id === 'real-varkala').reading;
  const r = checkBus(v, 'paripally', 'hi');
  assert.equal(r.verdict, 'NOT_SURE');
  assert.match(r.say, /कंडक्टर/);
  assert.equal(checkBus(v, 'varkala', 'hi').verdict, 'YES');
  assert.equal(checkBus(v, 'ernakulam', 'hi').verdict, 'NO');
});
ok('real bus photo: Kumily board -> YES for Kumily; small Mattancherry board -> NOT SURE', () => {
  const samples = require('../data/samples.json');
  assert.equal(checkBus(samples.find((s) => s.id === 'real-kumily').reading, 'kumily', 'ta').verdict, 'YES');
  assert.equal(checkBus(samples.find((s) => s.id === 'real-sithara').reading, 'ernakulam', 'hi').verdict, 'NOT_SURE');
});
ok('Telugu and Kannada: answers in the right script', () => {
  assert.match(checkBus(read('ERNAKULAM'), 'ernakulam', 'te').say, /అవును.*ఎర్నాకుళం/);
  assert.match(checkBus(read('ALAPPUZHA'), 'ernakulam', 'kn').say, /ಇಲ್ಲ.*ಆಲಪ್ಪುಳ/);
  assert.match(checkBus(read('എറണാകുളം'), null, 'ta').say, /எர்ணாகுளம்/);
});
ok('Telugu and Kannada: language, place and yes/no understood offline', () => {
  assert.equal(understandOffline('ఈ బస్సు ఎర్నాకుళం వెళ్తుందా?', 'question').language, 'te');
  assert.equal(understandOffline('ఈ బస్సు ఎర్నాకుళం వెళ్తుందా?', 'question').destination_id, 'ernakulam');
  assert.equal(understandOffline('ಈ ಬಸ್ ಆಲಪ್ಪುಳ ಹೋಗುತ್ತಾ?', 'question').language, 'kn');
  assert.equal(understandOffline('ಈ ಬಸ್ ಆಲಪ್ಪುಳ ಹೋಗುತ್ತಾ?', 'question').intent, 'bus_check');
  assert.equal(understandOffline('అవును', 'yesno').intent, 'yes');
  assert.equal(understandOffline('ಹೌದು', 'yesno').intent, 'yes');
  assert.equal(understandOffline('I want to speak Kannada', 'language').language, 'kn');
});
ok('every sentence exists in all 7 languages', () => {
  const { M, LANGS } = require('../public/i18n.js');
  for (const [key, row] of Object.entries(M)) for (const l of Object.keys(LANGS)) assert.ok(row[l], `${key} missing ${l}`);
});
console.log(`\n${n} safety tests passed`);
