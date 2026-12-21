// APEX RACING v11 — BGM controller (home showroom 7 tracks · racing 20 tracks = 27 unique tracks)
// * Streams with HTMLAudioElement preload="none" (never stored in localStorage / RTDB; only the user volume pref is kept).
// * Shuffle bag per playlist, 1.8s fade-in / 1.4s fade-out, 2.0s crossfade between tracks of the same playlist.
// * v11 robustness (iOS Safari): the BGM is NEVER routed through createMediaElementSource() — a MediaElementSource
//   permanently traps the <audio> element inside the AudioContext, so a suspended/interrupted context silently
//   killed the music (entering a race or returning home left everything muted). Instead every track plays directly
//   through the element's own .volume, which survives AudioContext interruptions cleanly.
// * Playlist switches (home ⇄ race) reuse the SAME already user-activated element, so iOS never rejects play().
// * Every mode change resets duck/mute flags and the watchdog immediately revives a paused channel.
const TRACK_COUNT = { home: 7, race: 20 };
const BASE_VOL = { home: 0.62, race: 0.95, finish: 1.0 };   // v22 (#24097): finish cinematic / A→B stage BGM at full 1.0 · v17 race 0.95 · home 0.62
const FADE_IN = 1.8;
const FADE_OUT = 1.4;
const XFADE = 2.0;
const VOL_KEY = 'apex.bgm.volume';
const SILENT_WAV = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQAAAAA=';
const wallNow = () => (typeof performance !== 'undefined' ? performance.now() : Date.now()) / 1000;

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

  _wakeWA() { /* no Web Audio graph for BGM in v11 — element volume only */ }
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
    if (this.mode === 'off') {
      if (this.active < 0) this._ensureTimer();
      return;
    }
    if (this.active < 0) {
      this._startPlaylist(this.mode === 'home' ? 'home' : 'race');
      this._kick(true);
      this._primeInactive();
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
  _desired() { const sw = this.mode === 'finish' ? (0.82 + 0.18 * (this._swell == null ? 1 : this._swell)) : 1; return this.muted ? 0 : this._baseVol() * this.userVol * sw * (this._duck == null ? 1 : this._duck); }   // v22 (#24097) finish reel lifts fast & loud
  setDuck(level) { this._duck = Math.max(0.82, Math.min(1, Number(level) || 1)); }   // v17: gentle ducking so racing music stays loud

  // ---- public controls -----------------------------------------------------
  setMode(mode) {
    if (mode !== 'off' && mode !== 'home' && mode !== 'race' && mode !== 'finish') mode = 'off';
    const prev = this.mode;
    if (mode === prev) {
      // same mode again (e.g. returning home): never leave the music stranded — revive any paused flag
      if (mode !== 'off') { this._retryAfter = 0; this._ensureTimer(); this._kick(true); }
      return;
    }
    this.mode = mode;
    this._retryAfter = 0;
    this.nextQueued = false;
    this.crossfading = false;
    this._duck = 1;
    this._swell = mode === 'finish' ? 0 : 1;   // v15 — finish-line BGM swells up smoothly over ~1.2s
    if (this._bgPaused) return;   // hidden in background: defer playback until backgroundResume()
    if (mode === 'off') { this._fadeOutActive(); return; }
    // racing -> finish cinematic: keep the same track playing and just let the volume lift to 1.0
    if (mode === 'finish' && prev === 'race' && this.playKind === 'race' && this.active >= 0) {
      this._swell = 0;
      this._ensureTimer();
      this._kick(true);
      return;
    }
    const kind = mode === 'home' ? 'home' : 'race';
    // v11: when the playlist kind is unchanged (e.g. race → finish handled above), just revive.
    if (this.playKind === kind && this.active >= 0 && this.ch[this.active] && this.ch[this.active].audio.src.indexOf(`/${kind}_`) >= 0) {
      this._ensureTimer(); this._kick(true); return;
    }
    this._startPlaylist(kind);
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

  stop(fade = true) {
    this.mode = 'off';
    if (fade) this._fadeOutActive(); else this._hardStop();
  }

  // Tab hidden / app backgrounded: pause BOTH audio channels immediately (no sound leaking from background).
  backgroundPause() {
    if (this._bgPaused) return;
    this._bgPaused = true;
    for (const c of this.ch) {
      if (c && c.audio) { try { c.audio.pause(); } catch (e) {} }
    }
  }
  // Back in foreground: if not muted, fade the current track back in from silence.
  backgroundResume() {
    if (!this._bgPaused) return;
    this._bgPaused = false;
    this._applyAudioSession();
    this._retryAfter = 0;
    if (this.mode === 'off' || this.muted) return;
    if (this.active < 0) {
      this._startPlaylist(this.mode === 'home' ? 'home' : 'race');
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
  _startPlaylist(kind) {
    this.playKind = kind;
    this.order = shuffledOrder(TRACK_COUNT[kind]);
    this.orderPos = 0;
    this._ensureTimer();
    this._playNext(kind, this.order[0], false);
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
    // v11: playlist switches (crossfade=false) ALWAYS reuse the active element — already user-activated, iOS-safe.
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
    if (this.mode === 'off' && this._timer) { clearInterval(this._timer); this._timer = null; }
  }

  _tick() {
    const now = (typeof performance !== 'undefined' ? performance.now() : Date.now()) / 1000;
    const dt = Math.max(0.01, Math.min(0.25, now - this._lastT));
    this._lastT = now;
    if (this._bgPaused) return;
    if (this.mode === 'finish' && this._swell < 1) this._swell = Math.min(1, this._swell + dt / 1.2);
    const desired = this._desired();
    for (let i = 0; i < this.ch.length; i++) {
      const c = this.ch[i]; if (!c) continue;
      const a = c.audio;
      if (i === this.active) {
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
            this._kick(true);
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
    return {
      mode: this.mode,
      kind: this.playKind,
      track: this.track ? this.track.id : null,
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
    };
  }
}
