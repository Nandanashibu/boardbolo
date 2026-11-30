// Sound in and out: record speech as 16 kHz WAV (what Wispr expects),
// speak answers, beeps and vibration patterns.
(function () {
  let ctx = null;
  const audioCtx = () => (ctx ||= new (window.AudioContext || window.webkitAudioContext)());

  // ---------- Recording ----------
  let stream = null, recorder = null, chunks = [], stopTimer = null;

  async function startRecording(maxMs = 10000) {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 },
    });
    chunks = [];
    recorder = new MediaRecorder(stream);
    recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    recorder.start();
    stopTimer = setTimeout(() => window.BBAudio.onAutoStop && window.BBAudio.onAutoStop(), maxMs);
  }

  function stopRecording() {
    clearTimeout(stopTimer);
    return new Promise((resolve) => {
      if (!recorder || recorder.state === 'inactive') return resolve(null);
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunks, { type: recorder.mimeType || 'audio/webm' });
        try {
          resolve(await blobToWav16k(blob));
        } catch (e) {
          console.error('WAV convert failed', e);
          resolve(null);
        }
      };
      recorder.stop();
    });
  }

  const isRecording = () => !!recorder && recorder.state === 'recording';

  // Decode whatever the browser recorded, resample to 16 kHz mono, encode 16-bit PCM WAV.
  async function blobToWav16k(blob) {
    const buf = await blob.arrayBuffer();
    const decoded = await audioCtx().decodeAudioData(buf);
    if (decoded.duration < 0.3) return null; // a tap, not speech
    const rate = 16000;
    const off = new OfflineAudioContext(1, Math.ceil(decoded.duration * rate), rate);
    const src = off.createBufferSource();
    src.buffer = decoded;
    src.connect(off.destination);
    src.start();
    const pcm = (await off.startRendering()).getChannelData(0);
    const view = new DataView(new ArrayBuffer(44 + pcm.length * 2));
    const w = (o, s) => [...s].forEach((c, i) => view.setUint8(o + i, c.charCodeAt(0)));
    w(0, 'RIFF'); view.setUint32(4, 36 + pcm.length * 2, true); w(8, 'WAVE'); w(12, 'fmt ');
    view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true);
    view.setUint32(24, rate, true); view.setUint32(28, rate * 2, true);
    view.setUint16(32, 2, true); view.setUint16(34, 16, true); w(36, 'data');
    view.setUint32(40, pcm.length * 2, true);
    for (let i = 0; i < pcm.length; i++) {
      const s = Math.max(-1, Math.min(1, pcm[i]));
      view.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
    }
    return bytesToBase64(new Uint8Array(view.buffer));
  }

  function bytesToBase64(bytes) {
    let bin = '';
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(bin);
  }

  // ---------- Speaking ----------
  let serverTts = false;
  let serverTtsPauseUntil = 0; // after a failure, wait a little before asking the server again
  let currentAudio = null;

  function voiceFor(bcp47) {
    const voices = speechSynthesis.getVoices();
    const lang = bcp47.toLowerCase();
    const base = lang.split('-')[0];
    return voices.find((v) => v.lang.toLowerCase().replace('_', '-') === lang)
      || voices.find((v) => v.lang.toLowerCase().startsWith(base)) || null;
  }

  function speakBrowser(text, bcp47, voice) {
    return new Promise((resolve) => {
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = bcp47;
      if (voice) u.voice = voice;
      u.rate = 0.9; // slow and clear
      const guard = setTimeout(resolve, 1500 + text.length * 120); // onend is unreliable on some phones
      u.onend = u.onerror = () => { clearTimeout(guard); resolve(); };
      speechSynthesis.speak(u);
    });
  }

  async function speakServer(text) {
    const res = await fetch('/api/tts', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text }),
    });
    if (!res.ok) throw new Error('tts failed');
    const url = URL.createObjectURL(await res.blob());
    return new Promise((resolve) => {
      currentAudio = new Audio(url);
      currentAudio.onended = currentAudio.onerror = () => { URL.revokeObjectURL(url); resolve(); };
      currentAudio.play().catch(resolve);
    });
  }

  // Speak in the user's language. If this device has no voice for it and the server voice
  // is unavailable, say the English version instead of staying silent.
  async function speak(text, bcp47 = 'en-IN', englishText = null) {
    if (!text) return;
    stopSpeaking();
    const hasTts = 'speechSynthesis' in window;
    const voice = hasTts ? voiceFor(bcp47) : null;
    if (voice) return speakBrowser(text, bcp47, voice);
    if (serverTts && Date.now() > serverTtsPauseUntil) {
      // The server tries several voice models in the user's language before giving up.
      try { return await speakServer(text); } catch { serverTtsPauseUntil = Date.now() + 2 * 60 * 1000; }
    }
    if (window.BBAudio.onNoVoice) window.BBAudio.onNoVoice(bcp47);
    const en = hasTts ? voiceFor('en-IN') || voiceFor('en-US') : null;
    if (englishText && en) return speakBrowser(englishText, en.lang, en);
    if (hasTts) return speakBrowser(text, bcp47, null); // let the system try its default
  }

  function stopSpeaking() {
    if ('speechSynthesis' in window) speechSynthesis.cancel();
    if (currentAudio) { currentAudio.pause(); currentAudio = null; }
  }

  // ---------- Beeps and vibration ----------
  function tone(freq, ms, when = 0) {
    const ac = audioCtx();
    const o = ac.createOscillator(), g = ac.createGain();
    o.frequency.value = freq;
    o.connect(g); g.connect(ac.destination);
    const t0 = ac.currentTime + when;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(0.3, t0 + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + ms / 1000);
    o.start(t0); o.stop(t0 + ms / 1000 + 0.05);
  }
  const sounds = {
    listen: () => tone(880, 150),
    done: () => { tone(660, 120); tone(440, 160, 0.14); },
    yes: () => { tone(523, 150); tone(659, 150, 0.15); tone(784, 260, 0.3); },
    no: () => { tone(330, 220); tone(260, 300, 0.25); },
    retry: () => { tone(500, 120); tone(500, 120, 0.2); },
  };
  const buzz = (p) => navigator.vibrate && navigator.vibrate(p);
  const vibrate = {
    YES: () => buzz(800), // long = yes
    NO: () => buzz([150, 120, 150]), // two short = no
    NOT_SURE: () => {}, // none = not sure
  };

  function unlock() {
    audioCtx().resume();
    if ('speechSynthesis' in window) speechSynthesis.getVoices();
  }

  window.BBAudio = {
    startRecording, stopRecording, isRecording, speak, stopSpeaking, sounds, vibrate, unlock, voiceFor,
    setServerTts: (v) => { serverTts = v; },
    onAutoStop: null,
    onNoVoice: null,
  };
})();
