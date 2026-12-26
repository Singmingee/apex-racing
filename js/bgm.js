// SPRINT v26 — BGM controller: home showroom 7 tracks · racing 20 tracks (HTMLAudioElement, iOS-safe)
//                  + 10 seamless instrumental beat loops (Web Audio AudioBufferSourceNode + GainNode)
// * Racing BGM streams with HTMLAudioElement preload="none" (never stored in localStorage / RTDB; only the user volume pref is kept).
// * Shuffle bag per playlist, fade-in / fade-out, equal-power crossfade between tracks and on playlist changes (home ⇄ race).
// * iOS Safari: the racing BGM is NEVER routed through createMediaElementSource() — every track plays directly through the
//   element's own .volume so a suspended/interrupted AudioContext can never silence it. Playlist switches reuse the primed channel.
// * v26 (#24747/#24868/#24960/#24971) — PAIRED FINISH BEAT LOOPS:
//     - Every racing track has an optional 1:1 paired instrumental beat (RACE_BEAT_PAIR, matched by audio fingerprint).
//     - Race → finish cinematic: the vocal racing track fades OUT (equal-power) while its exact paired beat fades IN and loops
//       endlessly (decoded via shared AudioContext, silence-trimmed, baked equal-power tail→head loop crossfade, beat-aligned length).
//     - If the racing track has NO paired beat: the normal racing playlist keeps playing / cycling (never forces an unrelated beat).
//     - The beat loops until the user taps 계속하기 / leaves the cinematic. Single active source tracking; no overlapping duplicates.
//     - Beat volume is controlled with a Web Audio GainNode (user volume · mute toggle · engine balance respected).
const TRACK_COUNT = { home: 7, race: 20 };
const TRACK_TITLES = {
  home: ['THROUGH THE GATES', 'THE COMMISSION', 'CHEMISTRY', 'MOBY GLITCH', 'WENKROIST BLEACH', 'VODKA ASPIRIN', 'PULSAR'],
  race: ['WE ARE', 'BLOOD PRESSURE', 'ARC', 'STAMINA', 'UNDERDOG', 'MIC CHECK', 'ROCKSTEADY', 'WINDWAKER', 'HOLDIN ON', 'ETUDE',
    'SILVER SURFER', 'BURN IT DOWN', 'PROFESSIONAL GRIEFERS', 'LIGHTBRINGER', 'BE ELECTRIC', 'FIRE INSIDE', 'ARES', 'PLAY FOR REAL',
    'OVER IT', 'BAD WEEKEND'],
};
const BASE_VOL = { home: 0.62, race: 0.95, finish: 1.0 };   // v22 (#24097): finish cinematic / A→B stage BGM at full 1.0 · v17 race 0.95 · home 0.62
const FADE_IN = 1.8;
const FADE_OUT = 1.4;
const XFADE = 2.0;
const BEAT_BASE_VOL = 1.0;
const BEAT_FALLBACK_XFADE = 1.7;
const BEAT_OUT_FADE = 0.9;
const BEAT_DIR = 'assets/audio/beats/';
const BEAT_URL_V = '?v=27';
const VOL_KEY = 'apex.bgm.volume';
const SILENT_WAV = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQAAAAA=';
const wallNow = () => (typeof performance !== 'undefined' ? performance.now() : Date.now()) / 1000;

// v26 — 10 uploaded instrumental beat loops (trimmed & loudness-normalised, clean neutral filenames, no metadata).
// bpm = detected tactus (onset-flux autocorrelation) → loop length is snapped to whole beats and the tail→head
// equal-power crossfade spans exactly 4 beats, so the endless loop stays locked to the beat grid.
export const BEATS = [
  { n: 1, id: 'beat_01', file: 'beat_01_windwaker.mp3', title: 'WINDWAKER', bpm: 127.1 },
  { n: 2, id: 'beat_02', file: 'beat_02_etude.mp3', title: 'ETUDE', bpm: 123.0 },
  { n: 3, id: 'beat_03', file: 'beat_03_bluebird.mp3', title: 'BLUEBIRD', bpm: 131.6 },
  { n: 4, id: 'beat_04', file: 'beat_04_phoenix.mp3', title: 'PHOENIX', bpm: 159.6 },
  { n: 5, id: 'beat_05', file: 'beat_05_vulture.mp3', title: 'VULTURE', bpm: 113.6 },
  { n: 6, id: 'beat_06', file: 'beat_06_intro.mp3', title: 'INTRO', bpm: 89.3 },
  { n: 7, id: 'beat_07', file: 'beat_07_stamina.mp3', title: 'STAMINA', bpm: 133.9 },
  { n: 8, id: 'beat_08', file: 'beat_08_rocksteady.mp3', title: 'ROCKSTEADY', bpm: 137.9 },
  { n: 9, id: 'beat_09', file: 'beat_09_silver_surfer.mp3', title: 'SILVER SURFER', bpm: 159.6 },
  { n: 10, id: 'beat_10', file: 'beat_10_play_for_real.mp3', title: 'PLAY FOR REAL', bpm: 174.4 },
];
// 1:1 pairing — race track number → beat number (verified by chroma-fingerprint match of each beat against the 20 racing BGMs)
export const RACE_BEAT_PAIR = { 4: 7, 7: 8, 8: 1, 10: 2, 11: 9, 18: 10 };
export const BEAT_RACE_PAIR = Object.fromEntries(Object.entries(RACE_BEAT_PAIR).map(([r, b]) => [b, Number(r)]));

function trackUrl(kind, n) {
  const id = `${kind}_${String(n).padStart(2, '0')}`;
  return { id, src: `assets/audio/bgm/${id}.mp3` };
}

function shuffledOrder(n) {
  const a = Array.from({ length: n }, (_, i) => i + 1);
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const t = a[i]; a[i] = a[j]; a[j] = t;
  }
  return a;
}

export class BgmPlayer {
  constructor() {
    this.mode = 'off';          // 'off' | 'home' | 'race' | 'finish'
    this.playKind = null;       // 'home' | 'race' — which playlist is actually playing
    this.userVol = 1;
    this.muted = false;
    this.unlocked = false;
    this.ch = [];               // two <audio> channels for crossfading
    this.active = -1;
    this.order = [];
    this.orderPos = 0;
    this.track = null;
    this.nextQueued = false;
    this.crossfading = false;
    this._attached = false;
    this._timer = null;
    this._lastT = 0;
    this._plays = 0;
    this._errors = 0;
    this._blocked = 0;
    this._retryAfter = 0;
    this._lastKickTry = 0;
    this._bgPaused = false;
    this._duck = 1;
    this._swell = 1;            // v15: finish-line BGM swell (0 → 1 over ~1.2s)
    this._waBroken = true;      // MediaElementSource routing intentionally disabled in v11
    this._hostAudio = null;     // shared RaceAudio (its AudioContext is reused for beat loops)
    this._ownCtx = null;
    this.onChange = null;
    // v26 beat loop engine state
    this.beat = {
      active: false, idx: null, title: null, src: null, gain: null,
      fadeDir: 0, fadeT: 0, fadeDur: 0, level: 0,
      loopDur: 0, xfadeDur: BEAT_FALLBACK_XFADE, bpm: 0,
      startCount: 0, stopCount: 0,
      cache: new Map(), loading: new Map(),
      preview: false, previewIdx: null,
    };
    this._beatSrcCount = 0;
    this._vocalFade = null;       // equal-power vocal fade-out during racing → finish-beat crossfade
    this._finishPendingBeat = null;
    try {
      const v = parseFloat(localStorage.getItem(VOL_KEY));
      if (isFinite(v)) this.userVol = Math.max(0, Math.min(1, v));
    } catch (e) {}
    this._applyAudioSession();
  }

  _applyAudioSession() {
    try {
      if (typeof navigator !== 'undefined' && navigator.audioSession) navigator.audioSession.type = 'playback';
    } catch (e) {}
  }

  _emit() {
    try { if (typeof this.onChange === 'function') this.onChange(this.nowPlaying()); } catch (e) {}
  }

  // ---- shared AudioContext (v26) -------------------------------------------
  attachRaceAudio(host) {
    this._hostAudio = host || null;
    if (host && host.ctx) { this._ownCtx = host.ctx; }
  }
  _getCtx() {
    if (this._hostAudio && this._hostAudio.ctx) return this._hostAudio.ctx;
    return this._ownCtx;
  }
  // (Re)use the shared RaceAudio AudioContext — unlocked synchronously inside a user gesture on iOS Safari.
  _ensureCtx() {
    let ctx = this._getCtx();
    if (ctx) {
      if (ctx.state === 'suspended' && ctx.resume) { try { const p = ctx.resume(); if (p && p.catch) p.catch(() => {}); } catch (e) {} }
      return ctx;
    }
    if (this._hostAudio && typeof this._hostAudio.unlock === 'function') {
      try { this._hostAudio.unlock(); } catch (e) {}
      ctx = this._getCtx();
      if (ctx) return ctx;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      this._ownCtx = new AC();
      if (this._ownCtx.state === 'suspended' && this._ownCtx.resume) { try { const p = this._ownCtx.resume(); if (p && p.catch) p.catch(() => {}); } catch (e) {} }
      return this._ownCtx;
    } catch (e) { return null; }
  }
  _ensureBeatGain(ctx) {
    if (!ctx) return null;
    if (this.beat.gain && this.beat.gain.context === ctx) return this.beat.gain;
    try {
      const g = ctx.createGain();
      g.gain.value = 0;
      g.connect(ctx.destination);
      this.beat.gain = g;
      return g;
    } catch (e) { return null; }
  }

  _wakeWA() { /* racing BGM stays element-volume only (iOS-safe) */ }
  _waAttach() { return null; }
  _waRunning() { return false; }

  _mkChannel() {
    const a = document.createElement('audio');
    a.preload = 'none';
    a.playsInline = true;
    a.setAttribute('playsinline', '');
    a.volume = 0;
    a.addEventListener('ended', () => {
      if (this.ch[this.active] && this.ch[this.active].audio === a) this._advance(false);
    });
    a.addEventListener('timeupdate', () => this._onTimeUpdate(a));
    a.addEventListener('error', () => { this._errors++; });
    a.addEventListener('pause', () => {
      // iOS can pause an element on interruption without an event we control — watchdog revives it in _tick()
    });
    return { audio: a, vol: 0, fadeDir: 0, fadeT: 0, fadeDur: 0, fadeFrom: 0, gain: 0 };
  }

  _inCrossfadeWindow(a) {
    if (this.mode === 'off' || !this.playKind || this.nextQueued) return false;
    if (this.beat.active || this.beat.preview || this._vocalFade) return false;   // v26: never auto-advance while a beat loop owns the music
    if (wallNow() < (this._retryAfter || 0)) return false;
    const d = a.duration;
    if (!isFinite(d) || d <= 12) return false;
    const t = a.currentTime;
    if (!(t > 1)) return false;
    const rem = d - t;
    return rem <= XFADE + 0.15 && rem > -0.5;
  }

  _onTimeUpdate(a) {
    const c = this.ch[this.active];
    if (!c || c.audio !== a) return;
    if (this._inCrossfadeWindow(a)) {
      this.nextQueued = true;
      this._advance(true);
    }
  }

  attachGestureUnlock(target) {
    if (this._attached || !target) return;
    this._attached = true;
    const fn = () => this.unlock();
    for (const ev of ['pointerdown', 'touchstart', 'touchend', 'click', 'keydown']) {
      try { target.addEventListener(ev, fn, { capture: true, passive: true }); } catch (e) { target.addEventListener(ev, fn, true); }
    }
    // iOS Safari drops audio on background / tab switch / Siri (state 'interrupted'): retry on every wake-up.
    const wake = () => {
      this._applyAudioSession();
      if (this.mode === 'off') return;
      this._retryAfter = 0;
      if (this.active < 0) this.unlock();
      else this._kick(true);
    };
    document.addEventListener('visibilitychange', () => { if (!document.hidden) wake(); else this._applyAudioSession(); });
    window.addEventListener('pageshow', wake);
    document.addEventListener('pageshow', wake);
    target.addEventListener('focus', wake);
    if (target !== window) window.addEventListener('focus', wake);
    window.addEventListener('pointerdown', wake, { capture: true, passive: true });
    window.addEventListener('touchend', wake, { capture: true, passive: true });
  }

  // Inside the first user gesture: touch the idle channel with a silent clip so iOS Safari lets it play later.
  _primeInactive() {
    if (this.active < 0) return;
    const idx = 1 - this.active;
    if (!this.ch[idx]) this.ch[idx] = this._mkChannel();
    const c = this.ch[idx];
    const a = c.audio;
    if (a.__primed) return;
    try {
      a.__primed = true;
      a.src = SILENT_WAV;
      a.volume = 0;
      const p = a.play();
      const stop = () => { try { if (this.active !== idx) { a.pause(); a.currentTime = 0; } } catch (e) {} };
      if (p && p.then) p.then(stop, () => {}); else stop();
    } catch (e) {}
  }

  // Must be called synchronously inside a user gesture (iOS Safari audio unlock).
  unlock() {
    this._applyAudioSession();
    this.unlocked = true;
    this._retryAfter = 0;
    this._ensureCtx();   // v26: also unlock / create the shared Web Audio context for beat loops
    if (this.mode === 'off') {
      if (this.active < 0) this._ensureTimer();
      return;
    }
    if (this.active < 0) {
      if (!this.beat.active && !this.beat.preview) {
        this._startPlaylist(this.mode === 'home' ? 'home' : 'race');
        this._kick(true);
        this._primeInactive();
      }
      return;
    }
    this._kick(true);
    this._primeInactive();
  }

  _kick(force) {
    this._applyAudioSession();
    if (this._bgPaused) return;
    const c = this.ch[this.active];
    if (!c) return;
    const a = c.audio;
    if (a.paused || a.ended) {
      try {
        const p = a.play();
        if (p && p.then) p.then(() => { this._plays++; }, () => { this._blocked++; });
        else this._plays++;
      } catch (e) { this._blocked++; }
    }
  }

  _ensureTimer() {
    if (this._timer) return;
    this._lastT = (typeof performance !== 'undefined' ? performance.now() : Date.now()) / 1000;
    this._timer = setInterval(() => this._tick(), 80);
  }

  _baseVol() { return BASE_VOL[this.mode] || 0; }
  _desired() {
    if (this.beat.preview) return 0;   // v26: previewing a beat on home ducks the showroom playlist
    if (this.mode === 'finish' && this.beat.active) return 0;
    const sw = this.mode === 'finish' ? (0.82 + 0.18 * (this._swell == null ? 1 : this._swell)) : 1;
    return this.muted ? 0 : this._baseVol() * this.userVol * sw * (this._duck == null ? 1 : this._duck);
  }
  _beatDesired() {
    if (this.muted) return 0;
    return BEAT_BASE_VOL * this.userVol * (this._duck == null ? 1 : this._duck);
  }
  setDuck(level) { this._duck = Math.max(0.82, Math.min(1, Number(level) || 1)); }

  // ---- public controls -----------------------------------------------------
  setMode(mode) {
    if (mode !== 'off' && mode !== 'home' && mode !== 'race' && mode !== 'finish') mode = 'off';
    const prev = this.mode;
    if (mode === prev) {
      // same mode again (e.g. returning home): never leave the music stranded — revive any paused flag
      if (mode !== 'off') { this._retryAfter = 0; this._ensureTimer(); this._kick(true); }
      return;
    }
    if (prev === 'finish') this._leaveFinishState();
    if (this.beat.preview) this._stopPreviewInternal();
    this.mode = mode;
    this._retryAfter = 0;
    this.nextQueued = false;
    this.crossfading = false;
    this._duck = 1;
    this._swell = mode === 'finish' ? 0 : 1;   // v15 — finish-line BGM swells up smoothly over ~1.2s
    if (this._bgPaused) { this._emit(); return; }   // hidden in background: defer playback until backgroundResume()
    if (mode === 'off') { this._fadeOutActive(); this._emit(); return; }
    // racing -> finish cinematic: crossfade into the exact paired beat loop (or keep the normal playlist when unpaired)
    if (mode === 'finish' && prev === 'race' && this.playKind === 'race') {
      const paired = this._pairedBeatFor(this.track);
      if (paired) {
        this._ensureTimer();
        this._startFinishBeat(paired);
        this._emit();
        return;
      }
      // no paired beat (#24971): just keep playing / naturally cycling the regular BGM playlist
      if (this.active >= 0) { this._swell = 0; this._ensureTimer(); this._kick(true); this._emit(); return; }
      this._startPlaylist('race', false);
      this._emit();
      return;
    }
    const kind = mode === 'home' ? 'home' : 'race';
    // v11: when the playlist kind is unchanged (e.g. race → finish handled above), just revive.
    if (this.playKind === kind && this.active >= 0 && this.ch[this.active] && this.ch[this.active].audio.src.indexOf(`/${kind}_`) >= 0) {
      this._ensureTimer(); this._kick(true); this._emit(); return;
    }
    // v26: smooth crossfade when switching playlists (home ⇄ racing)
    const cur = this.active >= 0 ? this.ch[this.active] : null;
    const canXfade = !!(cur && cur.audio && !cur.audio.paused && this.playKind && this.playKind !== kind);
    this._startPlaylist(kind, canXfade);
    this._emit();
  }

  setMuted(m) {
    this.muted = !!m;
    // immediately reflect the mute on the element (unmuting restores instantly without waiting for the 80ms tick)
    try { const c = this.ch[this.active]; if (c && c.audio) c.audio.muted = false; } catch (e) {}
  }

  setUserVolume(v) {
    this.userVol = Math.max(0, Math.min(1, Number(v) || 0));
    try { localStorage.setItem(VOL_KEY, String(this.userVol)); } catch (e) {}
  }

  getUserVolume() { return this.userVol; }

  // ---- v26: current track / next / beat preview ---------------------------------
  nowPlaying() {
    const b = this.beat;
    if (b.active && b.idx) {
      const meta = BEATS[b.idx - 1];
      return { tag: b.preview ? 'BEAT PREVIEW' : 'BEAT LOOP', title: meta.title, id: meta.id, n: b.idx, total: BEATS.length, beat: true, locked: !b.preview, preview: !!b.preview };
    }
    if (this.track && this.playKind) {
      const titles = TRACK_TITLES[this.playKind] || [];
      const title = titles[this.track.n - 1] || this.track.id;
      const tag = this.mode === 'finish' ? 'FINISH BGM' : (this.playKind === 'home' ? 'HOME BGM' : 'RACE BGM');
      return { tag, title, id: this.track.id, n: this.track.n, total: TRACK_COUNT[this.playKind] || 0, beat: false, locked: false, preview: false };
    }
    return { tag: 'BGM', title: '—', id: null, n: 0, total: 0, beat: false, locked: false, preview: false };
  }
  getBeatList() {
    return BEATS.map((b) => ({ n: b.n, title: b.title, pair: BEAT_RACE_PAIR[b.n] || null }));
  }
  nextTrack() {
    if (this.beat.active || this.beat.preview) return this.getDebug();   // locked while a beat loop plays (finish cinematic / preview)
    if (this.mode === 'off' || !this.playKind) { this.unlock(); return this.getDebug(); }
    this._ensureTimer();
    this._advance(true);
    this._emit();
    return this.getDebug();
  }

  // ---- v26: beat loop engine ------------------------------------------------
  _pairedBeatFor(track) {
    if (!track || !track.n) return null;
    return RACE_BEAT_PAIR[track.n] || null;
  }
  _prewarmBeatForTrack(n) {
    const bIdx = RACE_BEAT_PAIR[n];
    if (!bIdx) return;
    if (!this._getCtx()) return;   // AudioContext not unlocked yet — will decode on demand at finish
    this._prepareBeat(bIdx).catch(() => {});
  }
  _beatCacheGet(idx) {
    const b = this.beat;
    const hit = b.cache.get(idx);
    if (hit) { b.cache.delete(idx); b.cache.set(idx, hit); }   // LRU touch
    return hit || null;
  }
  _prepareBeat(idx) {
    const b = this.beat;
    const meta = BEATS[idx - 1];
    if (!meta) return Promise.reject(new Error('bad beat'));
    const hit = this._beatCacheGet(idx);
    if (hit) return Promise.resolve(hit);
    if (b.loading.has(idx)) return b.loading.get(idx);
    const p = (async () => {
      const ctx = this._ensureCtx();
      if (!ctx) throw new Error('no audio context');
      const res = await fetch(BEAT_DIR + meta.file + BEAT_URL_V, { cache: 'force-cache' });
      if (!res.ok) throw new Error('http ' + res.status);
      const ab = await res.arrayBuffer();
      const decoded = await new Promise((resolve, reject) => {
        try { ctx.decodeAudioData(ab, (buf) => resolve(buf), (err) => reject(err || new Error('decode failed'))); }
        catch (e) { reject(e); }
      });
      const built = this._buildLoopBuffer(ctx, decoded, meta);
      const entry = {
        idx, n: meta.n, id: meta.id, title: meta.title, bpm: built.bpm,
        loopBuf: built.loopBuf, loopDur: built.loopDur, xfadeDur: built.xfadeDur, trimmedDur: built.trimmedDur,
        srcDur: decoded.duration, channels: built.loopBuf.numberOfChannels, sampleRate: built.loopBuf.sampleRate,
        bytes: ab.byteLength, loops: built.loops, trimStart: built.trimStart, trimEnd: built.trimEnd, cachedAt: wallNow(),
      };
      b.cache.set(idx, entry);
      while (b.cache.size > 2) {   // LRU max 2 decoded loops (iOS Safari memory guard)
        const oldKey = b.cache.keys().next().value;
        const old = b.cache.get(oldKey);
        b.cache.delete(oldKey);
        if (old) old.loopBuf = null;
      }
      return entry;
    })();
    b.loading.set(idx, p);
    p.then(() => b.loading.delete(idx), () => b.loading.delete(idx));
    return p;
  }
  // Trim leading/trailing silence, snap the loop to whole beats, and bake an equal-power tail→head crossfade
  // into the loop buffer so `AudioBufferSourceNode.loop = true` repeats with zero gap and zero click.
  _buildLoopBuffer(ctx, buf, meta) {
    const sr = buf.sampleRate;
    const nCh = Math.max(1, Math.min(2, buf.numberOfChannels));
    const ch0 = buf.getChannelData(0);
    const total = buf.length;
    // --- silence trim (sample-accurate scan from both ends, threshold -30 dB of peak) ---
    let peak = 0;
    const step = Math.max(1, Math.floor(sr / 2000));
    for (let i = 0; i < total; i += step) { const v = Math.abs(ch0[i]); if (v > peak) peak = v; }
    const thr = Math.max(0.0008, peak * 0.032);
    let s = 0; while (s < total && Math.abs(ch0[s]) < thr) s++;
    let e = total - 1; while (e > s && Math.abs(ch0[e]) < thr) e--;
    s = Math.max(0, s - Math.round(sr * 0.004));
    e = Math.min(total, e + Math.round(sr * 0.006));
    const N = Math.max(1, e - s);
    // --- beat-aligned crossfade + loop length ---
    const P = meta.bpm > 0 ? (60 / meta.bpm) * sr : 0;   // samples per beat
    let xBeats = 4;
    if (P > 0 && (P * xBeats) > N * 0.22) xBeats = Math.max(2, Math.floor((N * 0.22) / P));
    let C = P > 0 ? Math.round(xBeats * P) : Math.round(BEAT_FALLBACK_XFADE * sr);
    if (C > N * 0.4) C = Math.round(N * 0.25);
    let M;
    if (P > 0) {
      M = Math.floor((N - C) / P) * P;
      C = Math.round(Math.min(C, N - M - 1));
    } else {
      M = N - C;
    }
    M = Math.max(Math.round(sr * 2), Math.round(M));
    C = Math.max(1, Math.min(Math.round(C), M - 1));
    if (s + M + C > total) M = Math.max(Math.round(sr), total - s - C);
    const outBuf = ctx.createBuffer(nCh, M, sr);
    const dst = new Float32Array(M);
    const half = Math.PI / 2;
    for (let ch = 0; ch < nCh; ch++) {
      const src = buf.getChannelData(ch);
      // body: straight copy of [C .. M)
      for (let i = C; i < M; i++) dst[i] = src[s + i];
      // head: equal-power crossfade of tail [M .. M+C) fading OUT into head [0 .. C) fading IN
      for (let i = 0; i < C; i++) {
        const k = i / Math.max(1, C - 1);
        const a = Math.sin(k * half), b = Math.cos(k * half);
        const tail = (s + M + i < e) ? src[s + M + i] : 0;
        dst[i] = src[s + i] * a + tail * b;
      }
      try { outBuf.copyToChannel(dst, ch); } catch (err) { outBuf.getChannelData(ch).set(dst); }
    }
    const loops = P > 0 ? Math.round(M / P) : 0;
    return {
      loopBuf: outBuf, loopDur: M / sr, xfadeDur: Math.max(1.2, Math.min(2.2, C / sr)), trimmedDur: N / sr,
      trimStart: s / sr, trimEnd: e / sr, bpm: meta.bpm, loops,
    };
  }
  _startFinishBeat(idx) {
    this._finishPendingBeat = idx;
    const entry = this._beatCacheGet(idx);
    if (entry) { this._beginBeatCrossfade(idx, entry); return; }
    // decode on demand if the pre-warm hasn't finished — keep the vocal BGM playing until it is ready
    this._prepareBeat(idx).then((e) => {
      if (this.mode === 'finish' && this._finishPendingBeat === idx && !this._bgPaused) this._beginBeatCrossfade(idx, e);
    }).catch(() => {
      if (this._finishPendingBeat === idx) {
        this._finishPendingBeat = null;
        this._swell = 0;
        if (this.active >= 0) { this._ensureTimer(); this._kick(true); }
        this._emit();
      }
    });
    this._ensureTimer();
    this._kick(true);
  }
  _beginBeatCrossfade(idx, entry) {
    const ctx = this._ensureCtx();
    if (!ctx) return false;
    const g = this._ensureBeatGain(ctx);
    if (!g) return false;
    if (this.beat.active) this._stopBeatSource();   // single active source guarantee
    this._finishPendingBeat = null;
    const xf = Math.max(1.2, Math.min(2.2, entry.xfadeDur || BEAT_FALLBACK_XFADE));
    // 1) vocal racing BGM fades OUT with an equal-power (cos) curve
    const cur = this.active >= 0 ? this.ch[this.active] : null;
    if (cur) {
      this._vocalFade = { t: 0, dur: xf, from: Math.max(cur.vol, 0.0001) };
      this.nextQueued = true;   // block any playlist auto-advance while the cinematic beat owns the music
    }
    // 2) paired beat loop fades IN with the matching equal-power (sin) curve, starting on its downbeat (offset 0)
    const src = ctx.createBufferSource();
    src.buffer = entry.loopBuf;
    src.loop = true;
    src.loopStart = 0;
    src.loopEnd = entry.loopBuf.duration;
    src.connect(g);
    const t0 = ctx.currentTime + 0.03;
    try { g.gain.cancelScheduledValues(t0); g.gain.setValueAtTime(0, t0); } catch (e) {}
    let started = true;
    try { src.start(t0, 0); } catch (e) { try { src.start(); } catch (e2) { started = false; } }
    if (!started) { this._vocalFade = null; return false; }
    this.beat.active = true; this.beat.idx = idx; this.beat.title = entry.title;
    this.beat.src = src; this.beat.preview = false; this.beat.previewIdx = null;
    this.beat.fadeDir = 1; this.beat.fadeT = 0; this.beat.fadeDur = xf; this.beat.level = 0;
    this.beat.loopDur = entry.loopDur; this.beat.xfadeDur = xf; this.beat.bpm = entry.bpm;
    this.beat.startCount++;
    src.__counted = true;
    this._beatSrcCount = (this._beatSrcCount || 0) + 1;
    src.onended = () => {
      if (src.__counted) { src.__counted = false; this._beatSrcCount = Math.max(0, (this._beatSrcCount || 1) - 1); }
      if (this.beat.src === src) this.beat.src = null;
    };
    this._ensureTimer();
    this._emit();
    return true;
  }
  _stopBeatSource() {
    const b = this.beat;
    const src = b.src;
    if (src) {
      b.src = null;
      if (src.__counted) { src.__counted = false; this._beatSrcCount = Math.max(0, (this._beatSrcCount || 1) - 1); }
      try { src.onended = null; } catch (e) {}
      try { src.stop(); } catch (e) {}
      try { src.disconnect(); } catch (e) {}
      b.stopCount++;
    }
    try {
      const ctx = this._getCtx();
      if (b.gain && ctx) b.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.02);
    } catch (e) {}
  }
  _stopBeat(fade = BEAT_OUT_FADE) {
    this._finishPendingBeat = null;
    const b = this.beat;
    if (!b.active) return;
    if (fade > 0) { b.fadeDir = -1; b.fadeT = 0; b.fadeDur = Math.max(0.05, fade); }
    else { this._stopBeatSource(); b.active = false; b.idx = null; b.title = null; b.fadeDir = 0; b.level = 0; b.preview = false; b.previewIdx = null; }
  }
  _leaveFinishState() {
    this._finishPendingBeat = null;
    if (this._vocalFade) {   // finish beat crossfade was still fading the vocal out — cut cleanly for the next mode
      const c = this.active >= 0 ? this.ch[this.active] : null;
      if (c) { try { c.audio.pause(); } catch (e) {} c.vol = 0; c.gain = 0; c.fadeDir = 0; try { c.audio.volume = 0; } catch (e) {} }
      this.active = -1; this._vocalFade = null; this.nextQueued = false;
    }
    if (this.beat.active) this._stopBeat(BEAT_OUT_FADE);
    this._swell = 1;
  }
  // Called when the user taps 계속하기 on the finish cinematic badge → results.
  // Fades the paired beat out and brings the normal racing playlist back (no-op for unpaired tracks).
  endFinishCine() {
    if (this.mode !== 'finish') return this.getDebug();
    if (!this.beat.active && !this._vocalFade) return this.getDebug();
    this._finishPendingBeat = null;
    if (this._vocalFade) {
      const c = this.active >= 0 ? this.ch[this.active] : null;
      if (c) { try { c.audio.pause(); } catch (e) {} c.vol = 0; c.gain = 0; c.fadeDir = 0; try { c.audio.volume = 0; } catch (e) {} }
      this.active = -1; this._vocalFade = null; this.nextQueued = false;
    }
    if (this.beat.active) this._stopBeat(0.8);
    this._swell = 1;
    if (this.active < 0) {
      this.playKind = 'race';
      this.order = shuffledOrder(TRACK_COUNT.race);
      const lastN = this.track && this.track.n;
      if (this.order.length > 1 && this.order[0] === lastN) this.order.push(this.order.shift());
      this.orderPos = 0;
      this.nextQueued = false;
      this._ensureTimer();
      this._playNext('race', this.order[0], false);
    }
    this._emit();
    return this.getDebug();
  }
  // Settings-sheet beat audition (all 10 beats reachable, including the 4 without a paired racing track).
  previewBeat(idx) {
    idx = Number(idx);
    if (!idx || idx < 1 || idx > BEATS.length) return this.getDebug();
    const b = this.beat;
    if (b.preview && b.previewIdx === idx) { this._stopPreviewInternal(); this._emit(); return this.getDebug(); }
    const ctx = this._ensureCtx();
    if (!ctx) return this.getDebug();
    this._finishPendingBeat = null;
    this._ensureTimer();
    b.preview = true; b.previewIdx = idx;
    const startPreview = (entry) => {
      if (!b.preview || b.previewIdx !== idx) return;
      if (b.active) this._stopBeatSource();
      const g = this._ensureBeatGain(ctx);
      if (!g) return;
      const src = ctx.createBufferSource();
      src.buffer = entry.loopBuf; src.loop = true; src.loopStart = 0; src.loopEnd = entry.loopBuf.duration;
      src.connect(g);
      const t0 = ctx.currentTime + 0.02;
      try { g.gain.cancelScheduledValues(t0); g.gain.setValueAtTime(0, t0); } catch (e) {}
      try { src.start(t0, 0); } catch (e) { return; }
      b.active = true; b.idx = idx; b.title = entry.title; b.src = src;
      b.fadeDir = 1; b.fadeT = 0; b.fadeDur = 0.45; b.level = 0;
      b.loopDur = entry.loopDur; b.xfadeDur = entry.xfadeDur; b.bpm = entry.bpm;
      b.startCount++;
      src.__counted = true;
      this._beatSrcCount = (this._beatSrcCount || 0) + 1;
      src.onended = () => {
        if (src.__counted) { src.__counted = false; this._beatSrcCount = Math.max(0, (this._beatSrcCount || 1) - 1); }
        if (b.src === src) b.src = null;
      };
      this._emit();
    };
    const hit = this._beatCacheGet(idx);
    if (hit) startPreview(hit);
    else this._prepareBeat(idx).then(startPreview).catch(() => {
      if (b.previewIdx === idx) { b.preview = false; b.previewIdx = null; this._emit(); }
    });
    this._emit();
    return this.getDebug();
  }
  stopPreview() {
    if (!this.beat.preview) return;
    this._stopPreviewInternal();
    this._emit();
  }
  _stopPreviewInternal() {
    const b = this.beat;
    if (!b.preview) return;
    b.preview = false; b.previewIdx = null;
    if (b.active) this._stopBeat(0.35);
  }

  // ---- QA helpers ------------------------------------------------------------
  qaAdvance() { this._advance(true); return this.getDebug(); }
  qaEnded() {
    const c = this.active >= 0 ? this.ch[this.active] : null;
    if (c) { try { c.audio.dispatchEvent(new Event('ended')); } catch (e) {} }
    return this.getDebug();
  }
  qaSeekEnd(secFromEnd = 1.0) {
    const c = this.active >= 0 ? this.ch[this.active] : null;
    if (c && isFinite(c.audio.duration) && c.audio.duration > 4) {
      try { c.audio.currentTime = Math.max(0, c.audio.duration - secFromEnd); } catch (e) {}
    }
    return this.getDebug();
  }
  qaForceTrack(kind, n) {
    kind = kind === 'home' ? 'home' : 'race';
    const cnt = TRACK_COUNT[kind];
    n = Math.max(1, Math.min(cnt, Number(n) || 1));
    const cur = this.active >= 0 ? this.ch[this.active] : null;
    const canXfade = !!(cur && cur.audio && !cur.audio.paused && this.track && !(this.track.n === n && this.playKind === kind));
    if (this.beat.active || this._vocalFade) { this._stopPreviewInternal(); this._finishPendingBeat = null; if (this.beat.active) this._stopBeat(0); if (this._vocalFade) { this._vocalFade = null; this.active = -1; } }
    this.playKind = kind;
    this.order = shuffledOrder(cnt);
    this.order = [n, ...this.order.filter((x) => x !== n)];
    this.orderPos = 0;
    this.nextQueued = false;
    this._ensureTimer();
    this._playNext(kind, n, canXfade);
    return this.getDebug();
  }
  qaBeatLoad(idx) {
    return this._prepareBeat(Number(idx)).then((e) => ({
      ok: true, idx: e.idx, id: e.id, title: e.title, bpm: e.bpm, loopDur: Math.round(e.loopDur * 1000) / 1000,
      xfadeDur: Math.round(e.xfadeDur * 1000) / 1000, srcDur: Math.round(e.srcDur * 1000) / 1000, trimmedDur: Math.round(e.trimmedDur * 1000) / 1000,
      channels: e.channels, sampleRate: e.sampleRate, bytes: e.bytes, loops: e.loops,
    })).catch((err) => ({ ok: false, idx: Number(idx), error: String((err && err.message) || err) }));
  }

  stop(fade = true) {
    this.mode = 'off';
    this._finishPendingBeat = null;
    if (this.beat.preview) { this.beat.preview = false; this.beat.previewIdx = null; }
    if (this.beat.active) this._stopBeat(fade ? 0.6 : 0);
    if (this._vocalFade) { this._vocalFade = null; }
    if (fade) this._fadeOutActive(); else this._hardStop();
    this._emit();
  }

  // Tab hidden / app backgrounded: pause BOTH audio channels immediately (no sound leaking from background).
  backgroundPause() {
    if (this._bgPaused) return;
    this._bgPaused = true;
    for (const c of this.ch) {
      if (c && c.audio) { try { c.audio.pause(); } catch (e) {} }
    }
    if (this.beat.active) {
      try { const ctx = this._getCtx(); if (ctx && ctx.state === 'running' && ctx.suspend) ctx.suspend(); } catch (e) {}
    }
  }
  // Back in foreground: if not muted, fade the current track back in from silence.
  backgroundResume() {
    if (!this._bgPaused) return;
    this._bgPaused = false;
    this._applyAudioSession();
    this._retryAfter = 0;
    if (this.mode === 'off') return;
    if (this.beat.active) {
      try { const ctx = this._getCtx(); if (ctx && ctx.state === 'suspended' && ctx.resume) { const p = ctx.resume(); if (p && p.catch) p.catch(() => {}); } } catch (e) {}
    }
    if (this.muted) { this._emit(); return; }
    if (this.active < 0) {
      if (this.beat.active || this.beat.preview) return;
      this._startPlaylist(this.mode === 'home' ? 'home' : 'race', false);
      this._kick(true);
      return;
    }
    const c = this.ch[this.active];
    if (!c) return;
    try {
      c.vol = 0; c.gain = 0; c.fadeDir = 1; c.fadeT = 0; c.fadeDur = 1.2; c.fadeFrom = 0;
      c.audio.volume = 0;
      const p = c.audio.play();
      if (p && p.then) p.then(() => { this._plays++; }, () => { this._blocked++; });
      else this._plays++;
    } catch (e) {}
    this._lastKickTry = wallNow();
  }

  // ---- playlist / crossfade engine ----------------------------------------
  _startPlaylist(kind, crossfade = false) {
    this.playKind = kind;
    this.order = shuffledOrder(TRACK_COUNT[kind]);
    this.orderPos = 0;
    this._ensureTimer();
    this._playNext(kind, this.order[0], crossfade);
  }

  _advance(crossfade = true) {
    if (this.mode === 'off' || !this.playKind) return;
    const kind = this.playKind;
    this.orderPos++;
    if (this.orderPos >= this.order.length) {
      const last = this.track ? this.track.n : -1;
      this.order = shuffledOrder(TRACK_COUNT[kind]);
      if (this.order.length > 1 && this.order[0] === last) this.order.push(this.order.shift());
      this.orderPos = 0;
    }
    this._playNext(kind, this.order[this.orderPos], crossfade);
  }

  _playNext(kind, n, crossfade) {
    const tr = trackUrl(kind, n);
    tr.n = n;
    const prevActive = this.active, prevTrack = this.track, prevOrderPos = this.orderPos;
    // v11: first track / no active channel reuses element 0; same-playlist crossfades use the other (primed) channel.
    let idx;
    if (this.active < 0) idx = 0;
    else if (!crossfade) idx = this.active;
    else idx = 1 - this.active;
    if (!this.ch[idx]) this.ch[idx] = this._mkChannel();
    const nc = this.ch[idx];
    const oc = this.active >= 0 ? this.ch[this.active] : null;
    // silence the other channel (crossfade out, or immediate cut on playlist switch)
    if (oc && oc !== nc) {
      if (crossfade) { oc.fadeDir = -1; oc.fadeT = 0; oc.fadeDur = XFADE; oc.fadeFrom = oc.vol; }
      else { try { oc.audio.pause(); } catch (e) {} oc.vol = 0; oc.fadeDir = 0; oc.fadeT = 0; try { oc.audio.volume = 0; } catch (e) {} }
    } else if (oc && oc === nc) {
      // same element swap (playlist switch without a primed second channel): cut the old track, fade the new one in
      try { oc.audio.pause(); } catch (e) {}
      oc.vol = 0; oc.fadeDir = 0; oc.fadeT = 0; try { oc.audio.volume = 0; } catch (e) {}
    }
    this.active = idx;
    this.track = tr;
    this.nextQueued = false;
    this.crossfading = !!(oc && oc !== nc && crossfade);
    const a = nc.audio;
    try {
      a.pause();
      a.src = tr.src;
      a.currentTime = 0;
      a.volume = 0;
      a.load();
    } catch (e) {}
    nc.vol = 0; nc.gain = 0;
    nc.fadeDir = 1; nc.fadeT = 0; nc.fadeDur = FADE_IN;
    const onRejected = () => {
      this._blocked++;
      if (this.active !== idx) return;
      if (oc && oc !== nc && !oc.audio.ended) {
        // roll back to the outgoing track which is still playing instead of going silent
        try { a.pause(); } catch (e) {}
        nc.fadeDir = 0; nc.fadeT = 0; nc.vol = 0; nc.gain = 0;
        try { a.volume = 0; } catch (e) {}
        oc.fadeDir = 1; oc.fadeT = 0; oc.fadeDur = 0.35; oc.fadeFrom = oc.vol;
        this.active = prevActive;
        this.track = prevTrack;
        this.orderPos = prevOrderPos;
        this.nextQueued = false;
        this.crossfading = false;
        this._retryAfter = wallNow() + 4;
      }
    };
    try {
      const p = a.play();
      if (p && p.then) p.then(() => { this._plays++; }, onRejected);
      else this._plays++;
    } catch (e) { onRejected(); }
    if (kind === 'race') this._prewarmBeatForTrack(n);   // v26: fetch/decode the paired beat before the finish line
    this._emit();
  }

  _fadeOutActive() {
    if (this.active >= 0 && this.ch[this.active]) {
      const c = this.ch[this.active];
      c.fadeDir = -1; c.fadeT = 0; c.fadeDur = FADE_OUT; c.fadeFrom = c.vol;
    }
    this.crossfading = false;
  }

  _hardStop() {
    for (const c of this.ch) {
      if (!c) continue;
      try { c.audio.pause(); c.audio.removeAttribute('src'); c.audio.load(); } catch (e) {}
      c.vol = 0; c.fadeDir = 0;
    }
    this.active = -1; this.playKind = null; this.track = null; this.crossfading = false;
    this._vocalFade = null; this.nextQueued = false;
    if (this.beat.active) this._stopBeatSource();
    this.beat.active = false; this.beat.idx = null; this.beat.title = null; this.beat.fadeDir = 0; this.beat.level = 0;
    this.beat.preview = false; this.beat.previewIdx = null;
    if (this.mode === 'off' && this._timer) { clearInterval(this._timer); this._timer = null; }
  }

  _tickBeat(dt) {
    const b = this.beat;
    if (!b.active) return;
    const ctx = this._getCtx();
    const g = b.gain;
    if (!ctx || !g) return;
    if (b.fadeDir > 0) {
      b.fadeT += dt;
      const k = Math.min(1, b.fadeT / Math.max(0.01, b.fadeDur));
      b.level = Math.sin(k * Math.PI / 2);
      if (k >= 1) { b.fadeDir = 0; b.level = 1; }
    } else if (b.fadeDir < 0) {
      b.fadeT += dt;
      const k = Math.min(1, b.fadeT / Math.max(0.01, b.fadeDur));
      b.level = Math.cos(k * Math.PI / 2);
      if (k >= 1) {
        b.level = 0; b.fadeDir = 0;
        this._stopBeatSource();
        b.active = false; b.idx = null; b.title = null; b.loopDur = 0;
        b.preview = false; b.previewIdx = null;
        this._emit();
        return;
      }
    }
    const target = this._beatDesired() * b.level;
    try { g.gain.setTargetAtTime(target, ctx.currentTime, 0.04); } catch (e) { try { g.gain.value = target; } catch (e2) {} }
  }

  _tick() {
    const now = (typeof performance !== 'undefined' ? performance.now() : Date.now()) / 1000;
    const dt = Math.max(0.01, Math.min(0.25, now - this._lastT));
    this._lastT = now;
    if (this._bgPaused) return;
    if (this.mode === 'finish' && !this.beat.active && this._swell < 1) this._swell = Math.min(1, this._swell + dt / 1.2);
    this._tickBeat(dt);
    const desired = this._desired();
    for (let i = 0; i < this.ch.length; i++) {
      const c = this.ch[i]; if (!c) continue;
      const a = c.audio;
      if (i === this.active) {
        if (this._vocalFade) {
          // v26: equal-power vocal fade-out while its paired beat fades in
          const vf = this._vocalFade;
          vf.t += dt;
          const k = Math.min(1, vf.t / Math.max(0.01, vf.dur));
          c.vol = vf.from * Math.cos(k * Math.PI / 2);
          c.gain = c.vol;
          try { a.volume = Math.max(0, Math.min(1, c.vol)); } catch (e) {}
          if (k >= 1) {
            try { a.pause(); } catch (e) {}
            c.vol = 0; c.gain = 0; c.fadeDir = 0; try { a.volume = 0; } catch (e) {}
            this._vocalFade = null;
            this.active = -1;
            this.nextQueued = false;
            this._emit();
          }
          continue;
        }
        if (c.fadeDir === 1) {
          c.fadeT += dt;
          c.vol = desired * Math.min(1, c.fadeT / c.fadeDur);
          if (c.fadeT >= c.fadeDur) { c.fadeDir = 0; c.vol = desired; }
        } else {
          const k = 1 - Math.exp(-dt / 0.85);
          c.vol += (desired - c.vol) * k;
          if (Math.abs(desired - c.vol) < 0.0015) c.vol = desired;
        }
        c.gain = c.vol;
        if (this.mode !== 'off') {
          if (a.ended) { this._advance(false); continue; }
          if (a.paused && now - (this._lastKickTry || 0) > 1.1) {
            this._lastKickTry = now;
            if (!(this.mode === 'finish' && this.beat.active)) this._kick(true);
          }
        }
        if (this._inCrossfadeWindow(a)) {
          this.nextQueued = true;
          this._advance(true);
          continue;
        }
      } else if (c.fadeDir === -1) {
        c.fadeT += dt;
        const k = Math.min(1, c.fadeT / c.fadeDur);
        c.vol = c.fadeFrom * (1 - k);
        c.gain = c.vol;
        if (k >= 1) {
          try { a.pause(); } catch (e) {}
          c.fadeDir = 0; c.vol = 0; c.gain = 0;
        }
      } else if (c.fadeDir === 0 && c.vol !== 0) {
        c.vol = 0; c.gain = 0;
      }
      try { a.volume = Math.max(0, Math.min(1, c.vol)); } catch (e) {}
    }
    if (this.mode !== 'off' && this.active >= 0) this.crossfading = this.ch.some((c, i) => c && i !== this.active && c.fadeDir === -1 && c.vol > 0.001);
    if (this.mode === 'off' && this.ch.every((c) => !c || c.fadeDir !== -1 || (c.fadeT >= c.fadeDur))) {
      if (this.ch.every((c) => !c || c.vol <= 0.0001)) { this._hardStop(); }
    }
  }

  getDebug() {
    const cur = this.active >= 0 ? this.ch[this.active] : null;
    const ctx = this._getCtx();
    const b = this.beat;
    return {
      mode: this.mode,
      kind: this.playKind,
      track: this.track ? this.track.id : null,
      trackTitle: (this.track && this.playKind && TRACK_TITLES[this.playKind]) ? TRACK_TITLES[this.playKind][this.track.n - 1] : null,
      trackSrc: this.track ? this.track.src : null,
      trackIndex: this.track ? this.track.n : null,
      playlistLength: this.playKind ? TRACK_COUNT[this.playKind] : 0,
      shuffleOrder: this.order.slice(),
      orderPos: this.orderPos,
      baseVolume: this._baseVol(),
      bgPaused: !!this._bgPaused,
      userVolume: Math.round(this.userVol * 1000) / 1000,
      targetVolume: Math.round(this._desired() * 1000) / 1000,
      volume: cur ? Math.round(cur.vol * 1000) / 1000 : 0,
      elementVolume: cur ? Math.round(cur.audio.volume * 1000) / 1000 : 0,
      playing: !!(cur && !cur.audio.paused),
      currentTime: cur ? Math.round(cur.audio.currentTime * 100) / 100 : 0,
      duration: cur && isFinite(cur.audio.duration) ? Math.round(cur.audio.duration * 10) / 10 : 0,
      muted: this.muted,
      unlocked: this.unlocked,
      audioSession: (typeof navigator !== 'undefined' && navigator.audioSession) ? navigator.audioSession.type : null,
      crossfading: !!this.crossfading,
      channels: this.ch.map((c, i) => ({ i, active: i === this.active, vol: c ? Math.round(c.vol * 1000) / 1000 : 0, dir: c ? c.fadeDir : 0, paused: c ? c.audio.paused : true, preload: c ? c.audio.preload : null, src: c && c.audio.src ? c.audio.src.split('/').pop() : null })),
      nextQueued: !!this.nextQueued, retryBlocked: wallNow() < (this._retryAfter || 0),
      plays: this._plays, blocked: this._blocked, errors: this._errors,
      waBoost: 1, waState: 'element', waBroken: true, waActive: false, duck: this._duck,
      effectiveGain: cur ? Math.round(cur.audio.volume * 1000) / 1000 : 0,
      // ---- v26 beat loop diagnostics ----
      beatActive: !!b.active,
      beatPreview: !!b.preview,
      beatPreviewIdx: b.previewIdx,
      beatId: b.idx ? BEATS[b.idx - 1].id : null,
      beatTitle: b.idx ? BEATS[b.idx - 1].title : null,
      beatIndex: b.idx,
      beatGain: (b.gain && ctx) ? Math.round(b.gain.gain.value * 1000) / 1000 : 0,
      beatLevel: Math.round(b.level * 1000) / 1000,
      beatFadeDir: b.fadeDir,
      beatFadeDur: Math.round(b.fadeDur * 100) / 100,
      beatLoopDur: Math.round(b.loopDur * 100) / 100,
      beatBpm: b.bpm,
      beatStartCount: b.startCount,
      beatStopCount: b.stopCount,
      beatSources: this._beatSrcCount || 0,
      beatPending: this._finishPendingBeat,
      beatCache: Array.from(b.cache.keys()),
      beatCacheSize: b.cache.size,
      beatCtxState: ctx ? ctx.state : 'none',
      beatDesired: Math.round(this._beatDesired() * 1000) / 1000,
      vocalFade: this._vocalFade ? { t: Math.round(this._vocalFade.t * 100) / 100, dur: this._vocalFade.dur } : null,
      pairedBeat: this._pairedBeatFor(this.track),
      nowPlaying: this.nowPlaying(),
    };
  }
}
