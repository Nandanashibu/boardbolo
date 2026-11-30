// Board Bolo phone app.
// Page 1: choose a language (tap or speak).
// Page 2: camera + mic. The camera button reads the board and speaks it in the chosen
// language; asking "Ye bus Ernakulam jaayegi?" by voice also checks if it is your bus.
(function () {
  const { LANGS, t, CONDUCTOR_QUESTION } = window.BB_I18N;
  const A = window.BBAudio;
  const $ = (id) => document.getElementById(id);

  // ---------- State (language and destination are saved on the phone) ----------
  const store = {
    get(k) { try { return localStorage.getItem('bb_' + k); } catch { return null; } },
    set(k, v) { try { v == null ? localStorage.removeItem('bb_' + k) : localStorage.setItem('bb_' + k, v); } catch { /* private mode */ } },
  };
  const S = {
    lang: LANGS[store.get('lang')] ? store.get('lang') : null,
    dest: store.get('dest'),
    status: { wispr: false, gemini: false, demo: true },
    places: [], samples: [],
    fails: 0,
    last: null,
    busy: false,
    myBus: false, myBusTimer: null, myBusLast: null,
    camOk: false, showingSample: null,
    micStage: null,
    unlocked: false,
  };

  const L = () => S.lang || 'en';
  const tts = (lang) => (LANGS[lang] ? LANGS[lang].tts : 'en-IN');
  const placeName = (id, lang = L()) => {
    const p = S.places.find((x) => x.id === id);
    return p ? p[lang] || p.en : id;
  };
  const unlock = () => { if (!S.unlocked) { A.unlock(); S.unlocked = true; } };

  // A place name in any script -> its English name (for the English fallback voice).
  function toEnglish(v) {
    const p = S.places.find((x) => [x.en, x.ml, x.hi, x.ta, x.te, x.kn, x.bn].includes(v));
    return p ? p.en : v;
  }
  async function say(key, vars, lang = L()) {
    const en = {};
    for (const [k, v] of Object.entries(vars || {})) en[k] = toEnglish(v);
    return sayText(t(key, lang, vars), lang, t(key, 'en', en));
  }
  async function sayText(text, lang = L(), englishText = null) {
    S.last = { text, lang, englishText };
    $('main-prompt').textContent = text;
    await A.speak(text, tts(lang), englishText);
  }
  A.onNoVoice = (bcp47) => {
    const name = (Object.values(LANGS).find((l) => l.tts === bcp47) || {}).english || bcp47;
    const b = $('banner');
    b.textContent = `${name} voice is not available right now: this answer was spoken in English and is shown on screen in ${name}. On Android, install Google Text-to-speech.`;
    b.classList.remove('hidden');
  };

  async function api(path, body) {
    const res = await fetch(path, {
      method: body ? 'POST' : 'GET',
      headers: body ? { 'Content-Type': 'application/json' } : {},
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(data.message || `HTTP ${res.status}`);
      err.code = data.error;
      throw err;
    }
    return data;
  }

  function setBusy(on, label) {
    S.busy = on;
    $('vf-busy').classList.toggle('hidden', !on);
    $('vf-busy-text').textContent = label || t('ui_reading', L());
    $('btn-shutter').disabled = on;
    document.querySelectorAll('.mic').forEach((m) => m.classList.toggle('thinking', on));
  }

  function banner() {
    let msg = '';
    if (!S.status.gemini && !S.status.wispr) msg = 'Key not set · demo mode — try the sample boards';
    else if (!S.status.gemini) msg = 'GEMINI_API_KEY not set · sample boards only';
    else if (!S.status.wispr) msg = 'WISPR_API_KEY not set · speech uses Gemini';
    $('banner').textContent = msg;
    $('banner').classList.toggle('hidden', !msg);
  }

  // ---------- Page 1: language ----------
  const GLYPH = { hi: 'अ', ml: 'അ', ta: 'அ', te: 'అ', kn: 'ಅ', bn: 'অ', en: 'A' };
  function renderLanguages() {
    const list = $('lang-list');
    list.innerHTML = '';
    for (const [code, l] of Object.entries(LANGS)) {
      const b = document.createElement('button');
      b.className = 'lang-card' + (code === S.lang ? ' selected' : '');
      b.setAttribute('role', 'listitem');
      b.lang = code;
      b.innerHTML = `<span class="lang-glyph">${GLYPH[code]}</span>
        <span class="lang-text"><span class="lang-native">${l.name}</span><span class="lang-en">${l.english}</span></span>
        <svg class="lang-check" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12l5 5L20 7"/></svg>`;
      b.onclick = () => chooseLanguage(code);
      list.appendChild(b);
    }
  }

  async function chooseLanguage(code) {
    unlock();
    S.lang = code;
    store.set('lang', code);
    document.documentElement.lang = code;
    renderLanguages();
    openMain();
    await say('lang_chosen');
  }

  function openLanguagePage() {
    stopMyBus();
    renderLanguages();
    $('view-main').classList.add('hidden');
    $('view-lang').classList.remove('hidden');
  }

  // ---------- Page 2: camera + mic ----------
  function openMain() {
    $('view-lang').classList.add('hidden');
    $('view-main').classList.remove('hidden');
    $('lang-name').textContent = LANGS[L()].name;
    $('vf-hint').textContent = t('ui_point', L());
    renderDest();
    renderSamples();
    startCamera();
  }

  function renderDest() {
    const chip = $('btn-dest');
    chip.classList.toggle('empty', !S.dest);
    $('dest-name').textContent = S.dest ? placeName(S.dest) : t('ui_where', L());
  }

  function saveDest(id) {
    S.dest = id;
    store.set('dest', id);
    renderDest();
  }

  async function startCamera() {
    if (S.camOk) return;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 960 } }, audio: false,
      });
      $('video').srcObject = stream;
      S.camOk = true;
    } catch (e) {
      console.warn('camera unavailable', e);
      S.camOk = false;
      $('samples').classList.remove('hidden');
    }
  }

  function grabFrame() {
    if (S.showingSample) return $('sample-canvas').toDataURL('image/jpeg', 0.85).split(',')[1];
    const v = $('video');
    if (!S.camOk || !v.videoWidth) return null;
    const scale = Math.min(1, 1024 / v.videoWidth);
    const c = document.createElement('canvas');
    c.width = Math.round(v.videoWidth * scale);
    c.height = Math.round(v.videoHeight * scale);
    c.getContext('2d').drawImage(v, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.8).split(',')[1];
  }

  // Camera button: read the board and speak it in the chosen language.
  async function readBoard({ quiet = false } = {}) {
    unlock();
    const image = grabFrame();
    if (!image) {
      if (!quiet) { await say('no_camera'); $('samples').classList.remove('hidden'); }
      return;
    }
    setBusy(true);
    let result;
    try {
      const reading = await api('/api/read-board', { image, sampleId: S.showingSample, lang: L() });
      result = await api('/api/check-bus', { reading, destination_id: S.dest, lang: L() });
      result.original = reading.board_text;
    } catch (e) {
      setBusy(false);
      if (quiet) return;
      if (e.code === 'key_not_set') { await say('key_not_set'); $('samples').classList.remove('hidden'); return; }
      return say('network');
    }
    setBusy(false);
    showResult(result);
    await announce(result, quiet);
    return result;
  }
  $('btn-shutter').onclick = () => { if (!S.busy) readBoard(); };
  $('camera').onclick = () => { if (!S.busy) readBoard(); };

  const VERDICT_LABEL = {
    YES: { hi: 'हाँ', ml: 'അതെ', en: 'Yes', bn: 'হ্যাঁ', ta: 'ஆம்', te: 'అవును', kn: 'ಹೌದು' },
    NO: { hi: 'नहीं', ml: 'ഇല്ല', en: 'No', bn: 'না', ta: 'இல்லை', te: 'లేదు', kn: 'ಇಲ್ಲ' },
    NOT_SURE: { hi: 'पक्का नहीं', ml: 'ഉറപ്പില്ല', en: 'Not sure', bn: 'নিশ্চিত নই', ta: 'உறுதியில்லை', te: 'ఖచ్చితం కాదు', kn: 'ಖಚಿತವಿಲ್ಲ' },
  };

  function showResult(r) {
    const box = $('result');
    box.className = 'result ' + r.verdict;
    box.classList.remove('hidden');
    $('result-label').textContent = t('ui_board', L());
    const v = VERDICT_LABEL[r.verdict];
    $('result-verdict').textContent = v ? (r.verdict === 'YES' ? '✓ ' : r.verdict === 'NO' ? '✕ ' : '? ') + (v[L()] || v.en) : '';
    $('result-spoken').textContent = r.board_spoken || '—';
    const original = r.original && r.original !== r.board_spoken ? r.original : '';
    $('result-original').textContent = original;
    $('result-bar').style.width = r.confidence + '%';
    $('result-meta').textContent = [r.route_number, `${r.confidence}%`, 'Sample data'].filter(Boolean).join(' · ');
  }

  async function announce(r, quiet) {
    let text = r.say;
    if (S.myBus) {
      if (r.verdict === 'YES') text = t('mybus_yes', L(), { dest: placeName(S.dest) });
      else if (r.verdict === 'NO') text = t('mybus_not', L());
      const sig = r.verdict + ':' + r.board_place;
      if (quiet && S.myBusLast === sig) return; // do not repeat for the same bus
      S.myBusLast = sig;
    }
    const sound = { YES: 'yes', NO: 'no', READ: 'done' }[r.verdict] || 'retry';
    A.sounds[sound]();
    (A.vibrate[r.verdict] || (() => {}))();
    const en = S.myBus && r.verdict === 'YES' ? t('mybus_yes', 'en', { dest: toEnglish(placeName(S.dest)) })
      : S.myBus && r.verdict === 'NO' ? t('mybus_not', 'en') : r.say_en;
    await sayText(text, L(), en);
  }

  // ---------- Microphone (tap to start/stop, or hold to talk) ----------
  let holdStart = 0;
  document.querySelectorAll('.mic').forEach((btn) => {
    btn.addEventListener('pointerdown', async (e) => {
      e.preventDefault();
      unlock();
      if (S.busy) return;
      if (A.isRecording()) return finishRecording();
      holdStart = Date.now();
      await beginRecording(btn.dataset.mic);
    });
    btn.addEventListener('pointerup', () => {
      if (A.isRecording() && Date.now() - holdStart > 600) finishRecording();
    });
    btn.addEventListener('contextmenu', (e) => e.preventDefault());
  });

  async function beginRecording(stage, maxMs) {
    A.stopSpeaking();
    try {
      S.micStage = stage;
      A.sounds.listen();
      await A.startRecording(maxMs);
      document.querySelectorAll('.mic').forEach((m) => m.classList.add('recording'));
      $('main-prompt').textContent = t('ui_listening', L());
    } catch (e) {
      console.error(e);
      S.micStage = null;
      $('main-prompt').textContent = 'Microphone blocked. Allow the microphone and try again.';
    }
  }
  A.onAutoStop = () => finishRecording();

  async function finishRecording() {
    const stage = S.micStage;
    document.querySelectorAll('.mic').forEach((m) => m.classList.remove('recording'));
    const wav = await A.stopRecording();
    A.sounds.done();
    S.micStage = null;
    if (!wav) return say('say_again');
    setBusy(true, '…');
    try {
      const lang = stage === 'language' ? null : stage === 'conductor' ? 'ml' : S.lang;
      const { text } = await api('/api/transcribe', { audio: wav, lang });
      if (stage === 'conductor') { setBusy(false); return await conductorReply(text); }
      const u = await api('/api/understand', { text, stage, lang: S.lang });
      console.log('heard:', text, u);
      setBusy(false);
      await route(stage, u);
    } catch (e) {
      console.error(e);
      setBusy(false);
      if (e.code === 'key_not_set') {
        banner();
        if (stage === 'language') return;
        await say('key_not_set');
        if (stage === 'question') openPlaces();
        return;
      }
      await say('network');
    }
  }

  async function route(stage, u) {
    if (stage === 'language') {
      if (LANGS[u.language] && (u.language_confidence || 0) >= 50) return chooseLanguage(u.language);
      return say('say_again', null, 'hi');
    }
    switch (u.intent) {
      case 'change_language': return openLanguagePage();
      case 'repeat': return repeatLast();
      case 'ask_conductor':
        if (u.destination_id) saveDest(u.destination_id);
        return conductorFlow();
      case 'my_bus':
        if (u.destination_id) saveDest(u.destination_id);
        return startMyBus();
      default:
        if (u.destination_id) {
          saveDest(u.destination_id);
          S.fails = 0;
          // "Ye bus Ernakulam jaayegi?" -> check the board in view right away.
          if (S.camOk || S.showingSample) return readBoard();
          return say('dest_saved', { dest: placeName(u.destination_id) });
        }
        S.fails++;
        await say('say_again');
        if (S.fails >= 2) openPlaces();
    }
  }

  // ---------- Destination picker ----------
  const POPULAR = ['ernakulam', 'alappuzha', 'thiruvananthapuram', 'kottarakkara', 'punalur', 'karunagappally', 'varkala', 'paripally', 'kumily', 'munnar'];
  function openPlaces() {
    $('sheet-title').textContent = t('ui_where', L());
    const list = $('place-list');
    list.innerHTML = '';
    for (const id of POPULAR) {
      const p = S.places.find((x) => x.id === id);
      if (!p) continue;
      const b = document.createElement('button');
      b.innerHTML = `<b>${p[L()] || p.en}</b><small>${p.ml} · ${p.en}</small>`;
      b.onclick = () => { closePlaces(); saveDest(id); say('dest_saved', { dest: placeName(id) }); };
      list.appendChild(b);
    }
    $('sheet').classList.remove('hidden');
  }
  function closePlaces() { $('sheet').classList.add('hidden'); }
  $('btn-dest').onclick = () => { unlock(); openPlaces(); };
  $('sheet-close').onclick = closePlaces;
  $('sheet').onclick = (e) => { if (e.target.id === 'sheet') closePlaces(); };
  $('dest-clear').onclick = () => { saveDest(null); stopMyBus(); closePlaces(); };

  // ---------- My Bus mode ----------
  async function startMyBus() {
    if (!S.dest) { openPlaces(); return say('need_dest'); }
    S.myBus = true;
    S.myBusLast = null;
    $('btn-mybus').classList.add('active');
    $('mybus-badge').classList.remove('hidden');
    await say('mybus_on');
    const tick = async () => {
      if (!S.myBus) return;
      if (!S.busy && !A.isRecording()) await readBoard({ quiet: true });
      if (S.myBus) S.myBusTimer = setTimeout(tick, 5000);
    };
    tick();
  }
  function stopMyBus(announceOff) {
    if (!S.myBus) return;
    S.myBus = false;
    clearTimeout(S.myBusTimer);
    $('btn-mybus').classList.remove('active');
    $('mybus-badge').classList.add('hidden');
    if (announceOff) say('mybus_off');
  }
  $('btn-mybus').onclick = () => { unlock(); S.myBus ? stopMyBus(true) : startMyBus(); };

  // ---------- Ask the conductor ----------
  async function conductorFlow() {
    if (!S.dest) { openPlaces(); return say('need_dest'); }
    await say('conductor_show');
    await sayText(CONDUCTOR_QUESTION.replace('{dest}', placeName(S.dest, 'ml')), 'ml');
    await beginRecording('conductor', 8000);
  }
  async function conductorReply(text) {
    if (!text) return say('say_again');
    let translated = text;
    try {
      translated = (await api('/api/translate', { text, to: LANGS[L()].english })).translation || text;
    } catch (e) {
      if (e.code === 'key_not_set') return say('key_not_set');
    }
    await say('conductor_said', { text: translated });
  }
  $('btn-conductor').onclick = () => { unlock(); if (!S.busy) conductorFlow(); };

  // ---------- Other controls ----------
  async function repeatLast() { if (S.last) await A.speak(S.last.text, tts(S.last.lang), S.last.englishText); }
  $('btn-repeat').onclick = () => { unlock(); repeatLast(); };
  $('btn-lang').onclick = openLanguagePage;
  $('btn-samples').onclick = () => {
    const open = $('samples').classList.toggle('hidden') === false;
    $('btn-samples').classList.toggle('active', open);
    if (!open) useLiveCamera();
  };

  // ---------- Sample boards (demo mode and testing) ----------
  function drawBoard(canvas, s) {
    canvas.width = 640; canvas.height = 480;
    const g = canvas.getContext('2d');
    const sky = g.createLinearGradient(0, 0, 0, 480);
    sky.addColorStop(0, '#334155'); sky.addColorStop(1, '#0f172a');
    g.fillStyle = sky; g.fillRect(0, 0, 640, 480);
    g.fillStyle = '#b91c1c'; g.fillRect(0, 300, 640, 180); // bus body
    g.fillStyle = '#0a0a0a'; g.fillRect(50, 90, 540, 220); // board
    g.strokeStyle = '#475569'; g.lineWidth = 8; g.strokeRect(50, 90, 540, 220);
    if (s.effect === 'blur') g.filter = 'blur(9px)';
    g.fillStyle = '#fbbf24'; g.textAlign = 'center'; g.textBaseline = 'middle';
    const fit = (txt, size, y, font) => {
      let sz = size;
      do { g.font = `bold ${sz}px ${font}`; sz -= 4; } while (g.measureText(txt).width > 500 && sz > 20);
      g.fillText(txt, 320, y);
    };
    fit(s.ml, 84, 170, '"Noto Sans Malayalam", "Nirmala UI", sans-serif');
    fit(s.en, 54, 260, 'Inter, Arial, sans-serif');
    g.filter = 'none';
    g.fillStyle = '#ffffff'; g.font = 'bold 26px Inter, Arial'; g.textAlign = 'left';
    g.fillText('KSRTC · ' + s.route, 60, 360);
    if (s.effect === 'dark') { g.fillStyle = 'rgba(0,0,0,0.82)'; g.fillRect(0, 0, 640, 480); }
  }

  // Real photos (s.image) are loaded once and drawn onto a canvas, so they are sent like a camera frame.
  const photoCache = {};
  function loadPhoto(src) {
    return (photoCache[src] ||= new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = src;
    }));
  }
  async function drawSample(canvas, s) {
    if (!s.image) return drawBoard(canvas, s);
    const img = await loadPhoto(s.image);
    const scale = Math.min(1, 1280 / Math.max(img.naturalWidth, img.naturalHeight));
    canvas.width = Math.round(img.naturalWidth * scale);
    canvas.height = Math.round(img.naturalHeight * scale);
    canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
  }

  function renderSamples() {
    const box = $('samples');
    if (box.childElementCount) return;
    for (const s of S.samples) {
      const b = document.createElement('button');
      const c = document.createElement('canvas');
      drawSample(c, s).catch(() => {});
      if (s.image) c.classList.add('photo');
      const label = document.createElement('span');
      label.textContent = s.label;
      b.append(c, label);
      b.onclick = () => useSample(s);
      box.appendChild(b);
    }
  }
  async function useSample(s) {
    S.showingSample = s.id;
    await drawSample($('sample-canvas'), s);
    $('sample-canvas').classList.toggle('photo', !!s.image);
    $('sample-canvas').classList.remove('hidden');
    $('video').classList.add('hidden');
    $('camera').scrollIntoView({ behavior: 'smooth', block: 'start' });
    if (!S.busy) readBoard();
  }
  // Upload a photo from the gallery: shown in the viewfinder and read like a camera frame.
  $('btn-upload').onclick = () => { unlock(); $('file-input').click(); };
  $('file-input').onchange = async (e) => {
    const file = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!file) return;
    const url = URL.createObjectURL(file);
    try {
      await drawSample($('sample-canvas'), { image: url });
    } catch {
      return say('no_camera');
    } finally {
      URL.revokeObjectURL(url);
    }
    S.showingSample = 'upload';
    $('sample-canvas').classList.add('photo');
    $('sample-canvas').classList.remove('hidden');
    $('video').classList.add('hidden');
    $('camera').scrollIntoView({ behavior: 'smooth', block: 'start' });
    if (!S.busy) readBoard();
  };

  function useLiveCamera() {
    S.showingSample = null;
    $('sample-canvas').classList.add('hidden');
    $('video').classList.remove('hidden');
  }

  // ---------- Start ----------
  async function init() {
    renderLanguages();
    try {
      const [status, data] = await Promise.all([api('/api/status'), api('/api/data')]);
      S.status = status;
      S.places = data.places;
      S.samples = data.samples;
      A.setServerTts(status.gemini);
    } catch (e) {
      console.error('server not reachable', e);
    }
    banner();
    // Page 1 is always the language page; the saved language is shown ticked.
  }
  init();
})();
