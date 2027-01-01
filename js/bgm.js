// SPRINT v26 — BGM controller: home showroom 7 tracks · racing 20 tracks (HTMLAudioElement, iOS-safe)
//                  + 10 seamless instrumental beat loops (Web Audio dual AudioBufferSourceNode + GainNode)
// * Racing BGM streams with HTMLAudioElement preload="none" (never stored in localStorage / RTDB; only the user volume pref is kept).
// * Shuffle bag per playlist, fade-in / fade-out, equal-power crossfade between tracks and on playlist changes (home ⇄ race).
// * iOS Safari: the racing BGM is NEVER routed through createMediaElementSource() — every track plays directly through the
//   element's own .volume so a suspended/interrupted AudioContext can never silence it. Playlist switches reuse the primed channel.
// * v26 (#24747/#24868/#24960/#24971) — PAIRED FINISH BEAT LOOPS:
//     - Every racing track has an optional 1:1 paired instrumental beat (RACE_BEAT_PAIR, matched by audio fingerprint).
//     - Race → finish cinematic: the vocal racing track fades OUT (equal-power) while its exact paired beat fades IN and loops
//       endlessly (decoded via shared AudioContext).
//     - If the racing track has NO paired beat: the normal racing playlist keeps playing / cycling (never forces an unrelated beat).
//     - The beat loops until the user taps 계속하기 / leaves the cinematic. Single active source tracking; no overlapping duplicates.
//     - Beat volume is controlled with a Web Audio GainNode (user volume · mute toggle · engine balance respected).
// * v26.1 (#42305) — SEAMLESS BEAT LOOP v2 (no more "restart" feeling at the loop point):
//     - v26 baked the loop from the WHOLE file (silence trim → whole-track loop length → 4-beat tail→head crossfade inside one
//       buffer), so every loop restarted the track's intro/fade-in, ended on the outro and blended an unrelated tail into the
//       head; the detected BPM was also slightly off, so the seam drifted against the beat grid.
//     - v26.1 pins a measured, bar-aligned loop region for each beat (BEATS: loopStart / loopEnd / bar / corr). The region is
//       the steady groove body only — intro, outro, fade-in/out and breakdowns are excluded — and its length is an exact number
//       of bars of the measured beat period; loopEnd is micro-aligned to loopStart by cross-correlating the two onset envelopes.
//     - The loop itself is performed at runtime with two BufferSourceNodes: a pass plays [loopStart, loopEnd); when it reaches
//       loopEnd - xfade (1–2 bars ≈ 2.1–3.9 s) the next pass starts at loopStart, the old pass fading out while the new one fades
//       in with cos/sin equal-power gain curves (each normalised by the measured head/tail waveform correlation so the seam
//       keeps constant power instead of swelling). Audible loop period = (loopEnd - loopStart - xfade).
//     - The faded-out pass is stopped + disconnected as soon as its fade ends (and whenever the loop stops), only one pass is
//       scheduled ahead (1.2 s look-ahead), so overlapping duplicates stay 0; 계속하기 / mute / pagehide / stop cancel everything.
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
const BEAT_FALLBACK_XFADE = 1.7;      // vocal → beat crossfade when the entry carries no xfade (seconds)
const BEAT_OUT_FADE = 0.9;
const BEAT_LOOKAHEAD = 1.2;           // v26.1: seconds of loop passes kept scheduled ahead
const BEAT_CURVE_STEPS = 128;         // v26.1: equal-power gain curve resolution
const BEAT_DIR = 'assets/audio/beats/';
const BEAT_URL_V = '?v=33';
const VOL_KEY = 'apex.bgm.volume';
const FINISH_BEAT_KEY = 'apex.finishBeat';   // v26.2: 0 = auto (paired vocal beat) · 1..10 = fixed finish beat
const BEAT_XF_STEPS = 64;
const SILENT_WAV = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQAAAAA=';
const wallNow = () => (typeof performance !== 'undefined' ? performance.now() : Date.now()) / 1000;

// v26.1 — 10 uploaded instrumental beat loops (trimmed & loudness-normalised, clean neutral filenames, no metadata).
// Loop table measured offline (44.1 kHz decode of the shipped mp3): onset-flux beat grid fit → bars = 4 beats of
// bar = 240 / bpm seconds → steady-groove loop region [loopStart, loopEnd) on bar boundaries (intro / outro / breakdown
// bars excluded; head/tail windows chosen for the closest harmony + energy match) → loopEnd micro-aligned to loopStart by
// onset-envelope cross-correlation. xfade = seam crossfade length in bars; corr = measured head/tail waveform correlation
// (0 when negative) used to keep the equal-power seam at constant power.
// Effective loop period = (loopEnd - loopStart) - xfade * bar.
//   n  bpm      bar      loopStart  loopEnd  bars  xfade  period   region
//   1  128.023  1.87466   3.870     15.118    6     2 bars  7.50 s   WINDWAKER      bars 2–7  (skip fade-in bar 0)
//   2  122.738  1.95539   2.065     13.781    6     2 bars  7.81 s   ETUDE          bars 1–6  (skip fade-in bar 0, outro bar 7)
//   3  132.001  1.81817  36.474     54.655   10     2 bars 14.55 s   BLUEBIRD       bars 20–29 (skip 14.5 s intro + outro)
//   4  159.874  1.50118  18.107     33.109   10     2 bars 12.00 s   PHOENIX        bars 12–21 (skip intro + outro)
//   5  113.953  2.10612  19.076     29.603    5     1 bar   8.42 s   VULTURE        bars 9–13  (skip fade-in + ending)
//   6   89.988  2.66702  21.453     29.456    3     1 bar   5.34 s   INTRO          bars 8–10  (skip 11 s intro + build)
//   7  132.995  1.80459   3.727     14.554    6     2 bars  7.22 s   STAMINA        bars 2–7  (skip fade-in + ending)
//   8  140.002  1.71427  15.618     25.903    6     2 bars  6.86 s   ROCKSTEADY     bars 9–14 (skip breakdown bar 7 + ending)
//   9  158.775  1.51158  15.225     24.305    6     2 bars  6.06 s   SILVER SURFER  bars 10–15 (skip fade-in bar 0)
//  10  174.998  1.37145   1.460     15.175   10     2 bars 10.97 s   PLAY FOR REAL  bars 1–10 (skip fade-in bar 0, ending bar 15)
export const BEATS = [
  { n: 1, id: 'beat_01', file: 'beat_01_windwaker.mp3', title: 'WINDWAKER', bpm: 128.023, bar: 1.87466, loopStart: 3.870, loopEnd: 15.118, xfade: 2, corr: 0.762 },
  { n: 2, id: 'beat_02', file: 'beat_02_etude.mp3', title: 'ETUDE', bpm: 122.738, bar: 1.95539, loopStart: 2.065, loopEnd: 13.781, xfade: 2, corr: 0.796 },
  { n: 3, id: 'beat_03', file: 'beat_03_bluebird.mp3', title: 'BLUEBIRD', bpm: 132.001, bar: 1.81817, loopStart: 36.474, loopEnd: 54.655, xfade: 2, corr: 0.672 },
  { n: 4, id: 'beat_04', file: 'beat_04_phoenix.mp3', title: 'PHOENIX', bpm: 159.874, bar: 1.50118, loopStart: 18.107, loopEnd: 33.109, xfade: 2, corr: 0.525 },
  { n: 5, id: 'beat_05', file: 'beat_05_vulture.mp3', title: 'VULTURE', bpm: 113.953, bar: 2.10612, loopStart: 19.076, loopEnd: 29.603, xfade: 1, corr: 0 },
  { n: 6, id: 'beat_06', file: 'beat_06_intro.mp3', title: 'INTRO', bpm: 89.988, bar: 2.66702, loopStart: 21.453, loopEnd: 29.456, xfade: 1, corr: 0.021 },
  { n: 7, id: 'beat_07', file: 'beat_07_stamina.mp3', title: 'STAMINA', bpm: 132.995, bar: 1.80459, loopStart: 3.727, loopEnd: 14.554, xfade: 2, corr: 0.892 },
  { n: 8, id: 'beat_08', file: 'beat_08_rocksteady.mp3', title: 'ROCKSTEADY', bpm: 140.002, bar: 1.71427, loopStart: 15.618, loopEnd: 25.903, xfade: 2, corr: 0.828 },
  { n: 9, id: 'beat_09', file: 'beat_09_silver_surfer.mp3', title: 'SILVER SURFER', bpm: 158.775, bar: 1.51158, loopStart: 15.225, loopEnd: 24.305, xfade: 2, corr: 0.460 },
  { n: 10, id: 'beat_10', file: 'beat_10_play_for_real.mp3', title: 'PLAY FOR REAL', bpm: 174.998, bar: 1.37145, loopStart: 1.460, loopEnd: 15.175, xfade: 2, corr: 0.878 },
];
// v26.1 — equal-power seam gain curves (cos out / sin in), normalised by the measured head/tail correlation c so a
// coherent seam keeps constant power:  g_out(u)² + g_in(u)² + 2c·g_out·g_in = 1.
function beatSeamCurves(corr) {
  const c = Math.max(0, Math.min(0.95, Number(corr) || 0));
  const n = BEAT_CURVE_STEPS;
  const up = new Float32Array(n + 1), down = new Float32Array(n + 1);
  for (let i = 0; i <= n; i++) {
    const u = i / n, th = (u * Math.PI) / 2;
    const norm = Math.sqrt(1 + c * Math.sin(u * Math.PI));
    up[i] = Math.sin(th) / norm;
    down[i] = Math.cos(th) / norm;
  }
  return { up, down };
}
// v26.2 — plain equal-power (sin/cos) curves for beat → beat crossfade (switching the finish beat live / audition switch)
const BEAT_XF_UP = (() => { const a = new Float32Array(BEAT_XF_STEPS + 1); for (let i = 0; i <= BEAT_XF_STEPS; i++) a[i] = Math.sin((i / BEAT_XF_STEPS) * Math.PI / 2); return a; })();
const BEAT_XF_DOWN = (() => { const a = new Float32Array(BEAT_XF_STEPS + 1); for (let i = 0; i <= BEAT_XF_STEPS; i++) a[i] = Math.cos((i / BEAT_XF_STEPS) * Math.PI / 2); return a; })();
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
    // v26 beat loop engine state (v26.1: runtime dual-source seamed loop)
    this.beat = {
      active: false, idx: null, title: null, src: null, gain: null,
      fadeDir: 0, fadeT: 0, fadeDur: 0, level: 0,
      loopDur: 0, xfadeDur: BEAT_FALLBACK_XFADE, bpm: 0,
      startCount: 0, stopCount: 0,
      cache: new Map(), loading: new Map(),
      preview: false, previewIdx: null,
      // v26.1 loop session: entry (decoded buffer + loop table), scheduled passes, seam bookkeeping
      entry: null, live: [], nextPassAt: 0, passCount: 0, gen: 0,
      loopStart: 0, loopEnd: 0, loopLen: 0, seamCount: 0,
      // v26.2 beat → beat crossfade session bus + dying passes of the outgoing session
      bus: null, dying: [], dyingBuses: [], dyingTimers: [], switchCount: 0,
    };
    this.finishBeatChoice = 0;
    try {
      const fb = parseInt(localStorage.getItem(FINISH_BEAT_KEY), 10);
      if (fb >= 0 && fb <= BEATS.length) this.finishBeatChoice = fb;
    } catch (e) {}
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
    // racing -> finish cinematic: crossfade into the chosen finish beat, or (auto) the exact paired beat loop;
    // auto + unpaired track keeps the normal playlist going
    if (mode === 'finish' && prev === 'race' && this.playKind === 'race') {
      const target = this._finishBeatTarget(this.track);
      if (target) {
        this._ensureTimer();
        this._startFinishBeat(target);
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
  // ---- v26.2: finish-cinematic beat selection (0 = auto pair · 1..10 = fixed beat) ----
  getFinishBeatChoice() { return this.finishBeatChoice; }
  _finishBeatChoiceIdx() {
    const n = Number(this.finishBeatChoice) || 0;
    return (n >= 1 && n <= BEATS.length) ? n : 0;
  }
  _finishBeatTarget(track) {
    const c = this._finishBeatChoiceIdx();
    if (c) return c;
    return this._pairedBeatFor(track || this.track);
  }
  setFinishBeatChoice(n) {
    n = Math.round(Number(n) || 0);
    if (n < 0 || n > BEATS.length) n = 0;
    this.finishBeatChoice = n;
    try { localStorage.setItem(FINISH_BEAT_KEY, String(n)); } catch (e) {}
    const b = this.beat;
    if (this.mode === 'finish' && this.playKind === 'race') {
      // live switch during the finish cinematic: crossfade now, keep playing after settings closes
      this._applyFinishBeatTarget();
    } else if (b.preview) {
      if (n > 0) { if (b.previewIdx !== n) this._beginPreview(n); }
      else this._stopPreviewInternal();
    }
    this._emit();
    return this.getDebug();
  }
  // Bring whatever is playing in line with the current finish-beat target (called on choice change / preview stop).
  _applyFinishBeatTarget() {
    const b = this.beat;
    const target = this._finishBeatTarget(this.track);
    if (target) {
      if (b.active && b.idx === target) {
        if (b.preview) { b.preview = false; b.previewIdx = null; this._emit(); }   // an audition of the chosen beat becomes the live cinematic beat
        return true;
      }
      const entry = this._beatCacheGet(target);
      if (entry) { this._finishPendingBeat = null; this._switchFinishBeat(target, entry); return true; }
      this._finishPendingBeat = target;
      this._prepareBeat(target).then((e) => {
        if (this.mode !== 'finish' || this.playKind !== 'race' || this._bgPaused) return;
        if (this._finishBeatTarget(this.track) !== target) return;
        if (this.beat.active && this.beat.idx === target) { if (this.beat.preview) { this.beat.preview = false; this.beat.previewIdx = null; this._emit(); } return; }
        this._finishPendingBeat = null;
        this._switchFinishBeat(target, e);
      }).catch(() => { if (this._finishPendingBeat === target) this._finishPendingBeat = null; });
      this._ensureTimer();
      if (!b.active && !this._vocalFade && this.active >= 0) this._kick(true);
      return false;
    }
    // auto + unpaired track → no beat: let the racing playlist carry the cinematic (never force an unrelated beat)
    this._finishPendingBeat = null;
    if (b.active) this._returnToPlaylistFromBeat(0.9);
    else if (this._vocalFade) this._cancelVocalFade();
    return false;
  }
  _cancelVocalFade() {
    if (!this._vocalFade) return;
    this._vocalFade = null;
    this.nextQueued = false;
    const c = this.active >= 0 ? this.ch[this.active] : null;
    if (c && c.audio && c.audio.paused) this._kick(true);
  }
  // Fade the beat out and make sure the normal racing playlist is playing (staying in finish mode).
  _returnToPlaylistFromBeat(fade = 0.9) {
    this._finishPendingBeat = null;
    if (this._vocalFade) this._cancelVocalFade();
    if (this.beat.active) this._stopBeat(fade);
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
  }
  // Switch the loop session to another beat (smooth equal-power crossfade when something is already playing).
  _switchFinishBeat(idx, entry) {
    const b = this.beat;
    if (b.active && !b.preview && b.idx === idx) return true;
    if (b.active && b.live && b.live.length) {
      const xf = Math.max(0.8, Math.min(1.6, entry.xfadeDur || 1.2));
      return this._startBeatSession(idx, entry, { preview: false, crossfade: xf });
    }
    return this._beginBeatCrossfade(idx, entry);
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
    const bIdx = this._finishBeatChoiceIdx() || RACE_BEAT_PAIR[n];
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
      const byteLen = ab.byteLength;   // decodeAudioData detaches the ArrayBuffer — remember the size first
      const decoded = await new Promise((resolve, reject) => {
        try { ctx.decodeAudioData(ab, (buf) => resolve(buf), (err) => reject(err || new Error('decode failed'))); }
        catch (e) { reject(e); }
      });
      const built = this._makeLoopEntry(ctx, decoded, meta);
      const entry = {
        idx, n: meta.n, id: meta.id, title: meta.title, bpm: built.bpm,
        buf: decoded, loopStart: built.loopStart, loopEnd: built.loopEnd, loopLen: built.loopLen, period: built.period,
        xfade: built.xfade, xfadeBars: built.xfadeBars, bar: built.bar, curveUp: built.curveUp, curveDown: built.curveDown,
        loopDur: built.period, xfadeDur: Math.max(1.2, Math.min(2.2, built.xfade)), trimmedDur: decoded.duration,
        srcDur: decoded.duration, channels: Math.min(2, decoded.numberOfChannels), sampleRate: decoded.sampleRate,
        bytes: byteLen, loops: built.bars, loopStartSample: built.loopStartSample, loopEndSample: built.loopEndSample,
        exact: built.exact, corr: built.corr, cachedAt: wallNow(),
      };
      b.cache.set(idx, entry);
      while (b.cache.size > 2) {   // LRU max 2 decoded loops (iOS Safari memory guard)
        const oldKey = b.cache.keys().next().value;
        const old = b.cache.get(oldKey);
        b.cache.delete(oldKey);
        if (old && old !== b.entry && old !== entry) old.buf = null;   // never drop the buffer that is currently scheduled
      }
      return entry;
    })();
    b.loading.set(idx, p);
    p.then(() => b.loading.delete(idx), () => b.loading.delete(idx));
    return p;
  }
  // v26.1 — build the runtime loop entry: the decoded buffer is kept as-is and only the verified loop region is used.
  // No buffer re-bake: the seam is crossfaded live by _beatSchedule() / _beatStartPass() (dual BufferSourceNode).
  _makeLoopEntry(ctx, buf, meta) {
    const sr = buf.sampleRate;
    const dur = buf.duration;
    const bpm = Number(meta.bpm) || 0;
    const bar = Number(meta.bar) || (bpm > 0 ? 240 / bpm : 2);
    let loopStart = Number(meta.loopStart) || 0;
    let loopEnd = Number(meta.loopEnd) || 0;
    let xfadeBars = Math.max(1, Number(meta.xfade) || 2);
    let exact = true;
    if (!(loopEnd - loopStart > 1 && loopStart >= 0 && loopEnd <= dur + 1e-3 && bar > 0.2)) {
      // safety fallback (never hit with the verified table): whole buffer, 2-bar crossfade
      loopStart = 0; loopEnd = dur; xfadeBars = 2; exact = false;
    }
    loopStart = Math.max(0, Math.min(loopStart, dur - 0.5));
    loopEnd = Math.max(loopStart + 0.5, Math.min(loopEnd, dur));
    const loopLen = loopEnd - loopStart;
    let xfade = xfadeBars * bar;
    if (xfade > loopLen * 0.4) { xfade = loopLen * 0.25; xfadeBars = xfade / bar; }
    const period = Math.max(0.1, loopLen - xfade);
    const curves = beatSeamCurves(meta.corr);
    return {
      bpm, bar, loopStart, loopEnd, loopLen, xfade, xfadeBars, period,
      curveUp: curves.up, curveDown: curves.down, corr: Math.max(0, Math.min(0.95, Number(meta.corr) || 0)),
      loopStartSample: Math.round(loopStart * sr), loopEndSample: Math.round(loopEnd * sr),
      bars: Math.round(loopLen / bar), exact, sampleRate: sr,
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
    this._finishPendingBeat = null;
    const xf = Math.max(1.2, Math.min(2.2, entry.xfadeDur || entry.xfade || BEAT_FALLBACK_XFADE));
    // 1) vocal racing BGM fades OUT with an equal-power (cos) curve (driven in _tick)
    const cur = this.active >= 0 ? this.ch[this.active] : null;
    if (cur) {
      if (!this._vocalFade) this._vocalFade = { t: 0, dur: xf, from: Math.max(cur.vol, 0.0001) };
      this.nextQueued = true;   // block any playlist auto-advance while the cinematic beat owns the music
    }
    // 2) paired beat loop fades IN over the same xf (master beat GainNode) and loops seamlessly from its verified loopStart
    if (!this._startBeatSession(idx, entry, { fadeDur: xf })) { this._vocalFade = null; return false; }
    return true;
  }

  // v26.1 — start (or restart) a seamless beat-loop session.
  // v26.2 — opts.crossfade (seconds): when a session is already playing, fade the old session bus out (cos) while the new
  //          session bus fades in (sin) — used for switching the finish beat live from settings and audition switches.
  _startBeatSession(idx, entry, opts = {}) {
    const ctx = this._ensureCtx();
    if (!ctx) return false;
    const g = this._ensureBeatGain(ctx);
    if (!g) return false;
    const b = this.beat;
    const now = ctx.currentTime;
    const prevLive = (b.live || []).slice();
    const prevBus = b.bus;
    const canXfade = !!(opts.crossfade > 0 && b.active && prevLive.length && prevBus);
    if (!canXfade && (b.active || prevLive.length)) this._stopBeatSource();   // single session guarantee
    let bus = null;
    try {
      bus = ctx.createGain();
      bus.gain.value = 1;
      bus.connect(g);
    } catch (e) { bus = null; }
    if (canXfade) {
      const xf = Math.max(0.25, Number(opts.crossfade) || 1.0);
      // retire the outgoing session: its bus fades out (cos) and every pass is stopped when the fade ends.
      // A pass that was only scheduled ahead (look-ahead) and has not started yet is cancelled right away so that
      // during the switch at most 2 sources are ever alive (outgoing current pass + incoming first pass).
      b.live = [];
      for (const n of prevLive) {
        if (n.when > now + 0.02) { try { n.src.stop(now); } catch (e) { try { n.src.stop(); } catch (e2) {} } }
        else { try { n.src.stop(now + xf); } catch (e) { try { n.src.stop(); } catch (e2) {} } }
      }
      try {
        const pg = prevBus.gain;
        pg.cancelScheduledValues(now);
        pg.setValueAtTime(pg.value, now);
        pg.setValueCurveAtTime(BEAT_XF_DOWN, now, xf);
      } catch (e) { try { prevBus.gain.value = 0; } catch (e2) {} }
      b.dyingBuses.push(prevBus);
      const tid = setTimeout(() => {
        const i = b.dyingTimers.indexOf(tid); if (i >= 0) b.dyingTimers.splice(i, 1);
        const j = b.dyingBuses.indexOf(prevBus); if (j >= 0) b.dyingBuses.splice(j, 1);
        try { prevBus.disconnect(); } catch (e) {}
      }, xf * 1000 + 250);
      b.dyingTimers.push(tid);
      if (bus) {
        try { bus.gain.setValueAtTime(0, now); bus.gain.setValueCurveAtTime(BEAT_XF_UP, now, xf); } catch (e) { try { bus.gain.value = 1; } catch (e2) {} }
      }
      b.switchCount = (b.switchCount || 0) + 1;
    }
    b.bus = bus || null;
    b.entry = entry;
    b.active = true; b.idx = idx; b.title = entry.title; b.src = null;
    b.preview = !!opts.preview; b.previewIdx = opts.preview ? idx : null;
    if (!canXfade) {
      b.fadeDir = 1; b.fadeT = 0; b.fadeDur = Math.max(0.05, opts.fadeDur || 0.45); b.level = 0;
    }   // crossfade: master gain stays at the current level (1), the session bus carries the fade
    b.loopStart = entry.loopStart; b.loopEnd = entry.loopEnd;
    b.loopLen = entry.loopLen; b.loopDur = entry.period; b.xfadeDur = entry.xfade; b.bpm = entry.bpm;
    b.startCount++;
    b.gen = (b.gen || 0) + 1;
    b.passCount = 0; b.seamCount = 0; b.live = [];
    b.nextPassAt = now + 0.03;
    if (!canXfade) { try { g.gain.cancelScheduledValues(b.nextPassAt); g.gain.setValueAtTime(0, b.nextPassAt); } catch (e) {} }
    this._beatSchedule();
    this._ensureTimer();
    this._emit();
    return true;
  }

  // v26.1 — look-ahead scheduler: keeps the current pass (and the next seam pass once it is within BEAT_LOOKAHEAD) scheduled.
  // Pass k starts at S_k = t0 + k * period, plays [loopStart, loopEnd) and is stopped at S_k + loopLen.
  _beatSchedule() {
    const b = this.beat;
    const ctx = this._getCtx();
    if (!b.active || !b.entry || !ctx) return;
    const entry = b.entry;
    const running = ctx.state === 'running';
    if (!running && b.passCount > 0) return;          // suspended context: currentTime is frozen, nothing to add
    const now = ctx.currentTime;
    let guard = 0;
    while (b.passCount === 0 || (running && b.nextPassAt < now + BEAT_LOOKAHEAD)) {
      if (guard++ >= 6) break;
      const when = b.nextPassAt;
      if (!this._beatStartPass(entry, when, b.passCount === 0)) break;
      b.passCount++;
      if (b.passCount > 1) b.seamCount++;
      b.nextPassAt = when + entry.period;
      if (!running) break;
    }
  }

  // v26.1 — one loop pass: the source plays [loopStart, loopEnd); its own gain node runs
  //   [seam fade-in over xfade unless it is the first pass] → 1 → [seam fade-out over xfade]
  // (equal-power cos/sin curves normalised by the measured head/tail correlation) and the source is stopped exactly at
  // when + loopLen (= next pass start + xfade), so nothing overlaps once the fade ends.
  _beatStartPass(entry, when, first) {
    const ctx = this._getCtx();
    const b = this.beat;
    if (!ctx || !b.gain) return false;
    const X = entry.xfade, L = entry.loopLen;
    let src = null, nodeGain = null;
    try {
      src = ctx.createBufferSource();
      src.buffer = entry.buf;
      nodeGain = ctx.createGain();
      src.connect(nodeGain); nodeGain.connect(b.bus || b.gain);
    } catch (e) {
      try { if (src) src.disconnect(); if (nodeGain) nodeGain.disconnect(); } catch (e2) {}
      return false;
    }
    const outAt = when + L - X;   // == when + period (next pass start)
    try {
      const p = nodeGain.gain;
      p.setValueAtTime(first ? 1 : 0, when);
      if (!first) p.setValueCurveAtTime(entry.curveUp, when, X);
      p.setValueCurveAtTime(entry.curveDown, outAt, X);
    } catch (e) {
      try { nodeGain.gain.value = first ? 1 : 0.5; } catch (e2) {}
    }
    const node = { src, g: nodeGain, when, end: when + L, done: false };
    src.__counted = true;
    this._beatSrcCount = (this._beatSrcCount || 0) + 1;
    const gen = b.gen;
    src.onended = () => {
      if (node.done) return;
      node.done = true;
      if (src.__counted) { src.__counted = false; this._beatSrcCount = Math.max(0, (this._beatSrcCount || 1) - 1); }
      try { src.disconnect(); } catch (e) {}
      try { nodeGain.disconnect(); } catch (e) {}
      if (gen === b.gen) { const i = b.live.indexOf(node); if (i >= 0) b.live.splice(i, 1); }
    };
    try {
      src.start(when, entry.loopStartSample / entry.sampleRate);
      src.stop(when + L);
    } catch (e) {
      node.done = true;
      if (src.__counted) { src.__counted = false; this._beatSrcCount = Math.max(0, (this._beatSrcCount || 1) - 1); }
      try { src.onended = null; src.stop(); } catch (e2) {}
      try { src.disconnect(); } catch (e2) {}
      try { nodeGain.disconnect(); } catch (e2) {}
      return false;
    }
    b.live.push(node);
    return true;
  }
  _stopBeatSource() {
    const b = this.beat;
    const live = b.live || [];
    b.live = [];
    for (const node of live) {
      if (!node || node.done) continue;
      node.done = true;
      const src = node.src;
      if (src.__counted) { src.__counted = false; this._beatSrcCount = Math.max(0, (this._beatSrcCount || 1) - 1); }
      try { src.onended = null; } catch (e) {}
      try { src.stop(); } catch (e) {}
      try { src.disconnect(); } catch (e) {}
      try { node.g.disconnect(); } catch (e) {}
    }
    if (live.length) b.stopCount++;
    // v26.2: tear down a crossfading-out session and its bus/timers too (never leave a stray source)
    for (const t of (b.dyingTimers || [])) { try { clearTimeout(t); } catch (e) {} }
    b.dyingTimers = [];
    for (const bus of (b.dyingBuses || [])) { try { bus.disconnect(); } catch (e) {} }
    b.dyingBuses = [];
    if (b.bus) { try { b.bus.disconnect(); } catch (e) {} b.bus = null; }
    b.src = null;
    b.entry = null; b.nextPassAt = 0; b.passCount = 0;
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
    this._beginPreview(idx);
    return this.getDebug();
  }
  _beginPreview(idx) {
    const b = this.beat;
    const ctx = this._ensureCtx();
    if (!ctx) return;
    this._finishPendingBeat = null;
    this._ensureTimer();
    b.preview = true; b.previewIdx = idx;
    const startPreview = (entry) => {
      if (!b.preview || b.previewIdx !== idx) return;
      if (b.active && b.live && b.live.length) this._startBeatSession(idx, entry, { preview: true, crossfade: 1.0 });   // smooth beat → beat audition switch
      else this._startBeatSession(idx, entry, { preview: true, fadeDur: 0.45 });
    };
    const hit = this._beatCacheGet(idx);
    if (hit) startPreview(hit);
    else this._prepareBeat(idx).then(startPreview).catch(() => {
      if (b.previewIdx === idx) { b.preview = false; b.previewIdx = null; this._emit(); }
    });
    this._emit();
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
    // v26.2: closing settings during the finish cinematic → the audition hands over to the chosen (or paired) finish beat,
    // seamlessly continuing when it is the same beat; otherwise a crossfade back to the target beat
    if (this.mode === 'finish' && this.playKind === 'race') {
      if (!this._applyFinishBeatTarget() && b.active) this._stopBeat(0.35);
      return;
    }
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
  // QA: sample the live output of the beat master gain for `ms` milliseconds (RMS dB every stepMs) — proves the seam has no
  // silence dip or spike in the real Web Audio graph.
  qaBeatTap(ms = 4000, stepMs = 50) {
    const ctx = this._getCtx();
    const g = this.beat.gain;
    if (!ctx || !g) return Promise.resolve({ ok: false, error: 'no beat graph' });
    let an;
    try { an = ctx.createAnalyser(); an.fftSize = 2048; g.connect(an); }
    catch (e) { return Promise.resolve({ ok: false, error: 'connect failed: ' + String((e && e.message) || e) }); }
    const buf = new Float32Array(an.fftSize);
    const out = [];
    const t0 = ctx.currentTime;
    return new Promise((resolve) => {
      const id = setInterval(() => {
        try { an.getFloatTimeDomainData(buf); } catch (e) {}
        let s = 0; for (let i = 0; i < buf.length; i++) s += buf[i] * buf[i];
        const p = s / buf.length;
        out.push({ t: Math.round((ctx.currentTime - t0) * 100) / 100, db: Math.round(10 * Math.log10(p + 1e-12) * 100) / 100, pass: this.beat.passCount, src: this._beatSrcCount || 0 });
        if (out.length * stepMs >= ms || !this.beat.active) {
          clearInterval(id);
          try { g.disconnect(an); } catch (e) {}
          resolve({ ok: true, samples: out });
        }
      }, stepMs);
    });
  }
  qaBeatLoad(idx) {
    return this._prepareBeat(Number(idx)).then((e) => ({
      ok: true, idx: e.idx, id: e.id, title: e.title, bpm: e.bpm, bar: Math.round(e.bar * 100000) / 100000,
      loopStart: Math.round(e.loopStart * 1000) / 1000, loopEnd: Math.round(e.loopEnd * 1000) / 1000,
      loopLen: Math.round(e.loopLen * 1000) / 1000, period: Math.round(e.period * 1000) / 1000,
      xfade: Math.round(e.xfade * 1000) / 1000, xfadeBars: e.xfadeBars,
      loopDur: Math.round(e.loopDur * 1000) / 1000, xfadeDur: Math.round(e.xfadeDur * 1000) / 1000,
      srcDur: Math.round(e.srcDur * 1000) / 1000, trimmedDur: Math.round(e.trimmedDur * 1000) / 1000,
      exact: e.exact, corr: e.corr, loopStartSample: e.loopStartSample, loopEndSample: e.loopEndSample,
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
    this._beatSchedule();   // v26.1: keep the next seam pass scheduled ahead (dual-source equal-power loop)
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
      beatLoopStart: Math.round((b.loopStart || 0) * 1000) / 1000,
      beatLoopEnd: Math.round((b.loopEnd || 0) * 1000) / 1000,
      beatLoopLen: Math.round((b.loopLen || 0) * 1000) / 1000,
      beatXfade: Math.round((b.xfadeDur || 0) * 1000) / 1000,
      beatPassCount: b.passCount || 0,
      beatSeamCount: b.seamCount || 0,
      beatLive: (b.live || []).length,
      beatEntry: b.entry ? { loopStart: b.entry.loopStart, loopEnd: b.entry.loopEnd, loopLen: Math.round(b.entry.loopLen * 1000) / 1000, xfade: Math.round(b.entry.xfade * 1000) / 1000, period: Math.round(b.entry.period * 1000) / 1000, bar: Math.round(b.entry.bar * 100000) / 100000, corr: b.entry.corr, exact: b.entry.exact, srcDur: Math.round(b.entry.srcDur * 1000) / 1000, nextPassAt: Math.round((b.nextPassAt || 0) * 1000) / 1000, live: (b.live || []).map((n) => ({ when: Math.round(n.when * 1000) / 1000, end: Math.round(n.end * 1000) / 1000 })) } : null,
      beatCtxTime: ctx ? Math.round(ctx.currentTime * 1000) / 1000 : 0,
      beatBpm: b.bpm,
      beatStartCount: b.startCount,
      beatStopCount: b.stopCount,
      beatSources: this._beatSrcCount || 0,
      beatPending: this._finishPendingBeat,
      beatCache: Array.from(b.cache.keys()),
      beatCacheSize: b.cache.size,
      finishBeatChoice: this.finishBeatChoice,
      finishBeatTarget: this._finishBeatTarget(this.track),
      beatSwitchCount: b.switchCount || 0,
      beatSessionBus: !!b.bus,
      beatCtxState: ctx ? ctx.state : 'none',
      beatDesired: Math.round(this._beatDesired() * 1000) / 1000,
      vocalFade: this._vocalFade ? { t: Math.round(this._vocalFade.t * 100) / 100, dur: this._vocalFade.dur } : null,
      pairedBeat: this._pairedBeatFor(this.track),
      nowPlaying: this.nowPlaying(),
    };
  }
}
