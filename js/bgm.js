// APEX RACING — BGM controller (home showroom 7 tracks · racing 20 tracks = 27 unique tracks)
// * Streams with HTMLAudioElement preload="none" (never stored in localStorage / RTDB; only the user volume pref is kept).
// * Shuffle bag per playlist, 2.2s fade-in / 2.0s fade-out, 2.0s crossfade between tracks.
// * Finish cinematic: the racing track keeps playing and its volume rises smoothly 0.28 -> 0.56.
// * iOS Safari unlock: every first gesture calls unlock() which starts playback synchronously inside the handler.

const TRACK_COUNT = { home: 7, race: 20 };
const BASE_VOL = { home: 0.46, race: 0.88, finish: 1.0 };
// Web Audio Make-Up Gain: MP3s are mastered quiet, so <audio>.volume alone (max 1.0) is never loud enough.
// same-origin MP3 -> MediaElementSource -> channel GainNode -> make-up gain (~1.9x) -> DynamicsCompressor -> out.
const WA_BOOST = 1.9;
const FADE_IN = 2.2;
const FADE_OUT = 2.0;
const XFADE = 2.0;
const VOL_KEY = 'apex.bgm.volume';
// 0.1s of silence — played once inside the unlock gesture on the idle channel so iOS Safari
// marks that <audio> element as user-activated (a fresh element otherwise rejects play() later).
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
    this.track = null;          // { id, src }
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
    this._wa = null;            // { ctx, boost, comp, gains: [GainNode|null, GainNode|null] }
    this._waBroken = false;
    this._duck = 1;
    try {
      const v = parseFloat(localStorage.getItem(VOL_KEY));
      if (isFinite(v)) this.userVol = Math.max(0, Math.min(1, v));
    } catch (e) {}
    this._applyAudioSession();
  }

  // iOS Safari 17+: declare media playback so the silent switch does not mute the BGM.
  _applyAudioSession() {
    try {
      if (typeof navigator !== 'undefined' && navigator.audioSession) navigator.audioSession.type = 'playback';
    } catch (e) {}
  }

  // v10: route same-origin BGM <audio> through a boosted Web Audio graph (with a safe element-volume fallback).
  _ensureWA() {
    if (this._wa || this._waBroken) return this._wa;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) { this._waBroken = true; return null; }
      const ctx = new AC();
      const boost = ctx.createGain(); boost.gain.value = WA_BOOST;
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -10; comp.knee.value = 18; comp.ratio.value = 5; comp.attack.value = 0.006; comp.release.value = 0.22;
      boost.connect(comp); comp.connect(ctx.destination);
      this._wa = { ctx, boost, comp, gains: [null, null], srcs: [null, null] };
      return this._wa;
    } catch (e) { this._waBroken = true; return null; }
  }
  _waAttach(idx, audioEl) {
    const wa = this._ensureWA();
    if (!wa || this._waBroken) return null;
    try {
      if (!wa.srcs[idx]) {
        const src = wa.ctx.createMediaElementSource(audioEl);
        const g = wa.ctx.createGain(); g.gain.value = 0;
        src.connect(g); g.connect(wa.boost);
        wa.srcs[idx] = src; wa.gains[idx] = g;
      }
      return wa.gains[idx];
    } catch (e) { this._waBroken = true; return null; }
  }
  _waRunning() { return !!(this._wa && !this._waBroken && this._wa.ctx && this._wa.ctx.state === 'running'); }
  // v10.1: a MediaElementSource stays routed through the AudioContext — if iOS suspends that context
  // (backgrounding / Siri / interruption) the <audio> element goes completely silent. Keep nudging it back to 'running'.
  _wakeWA() {
    if (!this._wa || this._waBroken) return;
    try {
      const ctx = this._wa.ctx;
      if (ctx && ctx.state !== 'running' && ctx.state !== 'closed') {
        const now = wallNow();
        if (now - (this._lastWaResume || 0) > 0.7) {
          this._lastWaResume = now;
          const pr = ctx.resume();
          if (pr && pr.catch) pr.catch(() => {});
        }
      }
    } catch (e) {}
  }

  _mkChannel() {
    const a = document.createElement('audio');
    a.preload = 'none';
    a.playsInline = true;
    a.setAttribute('playsinline', '');
    a.volume = 0;
    a.addEventListener('ended', () => {
      // Natural end of the active track: restart the next shuffle-bag track on THIS same element
      // (crossfade=false → guaranteed iOS-safe, no fresh-element play() to be rejected).
      if (this.ch[this.active] && this.ch[this.active].audio === a) this._advance(false);
    });
    // Second crossfade trigger for streams where duration/currentTime resolve late and the 80ms tick misses the window.
    a.addEventListener('timeupdate', () => this._onTimeUpdate(a));
    a.addEventListener('error', () => { this._errors++; });
    return { audio: a, vol: 0, fadeDir: 0, fadeT: 0, fadeDur: 0, fadeFrom: 0, gain: 0 };
  }

  // True when the active channel is inside the crossfade window before the end of the track.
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
      if (this.active < 0) this.unlock();
      else this._kick();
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
    try {
      const wa = this._ensureWA();
      if (wa && wa.ctx.state !== 'running') { const pr = wa.ctx.resume(); if (pr && pr.catch) pr.catch(() => {}); }
      // attach the active channel as soon as the graph is ready (same-origin source)
      if (this.active >= 0 && this.ch[this.active]) this._waAttach(this.active, this.ch[this.active].audio);
    } catch (e) {}
    if (this.mode === 'off') {
      if (this.active < 0) this._ensureTimer();
      return;
    }
    if (this.active < 0) {
      // mode was requested before the first gesture — start the playlist now (still inside the gesture stack)
      this._startPlaylist(this.mode === 'home' ? 'home' : 'race');
      this._kick();
      this._primeInactive();
      return;
    }
    this._kick();
    this._primeInactive();
  }

  _kick() {
    this._applyAudioSession();
    if (this._bgPaused) return;
    this._wakeWA();
    const c = this.ch[this.active];
    if (!c) return;
    if (c.audio.paused || c.audio.ended) {
      try {
        const p = c.audio.play();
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
  _desired() { return this.muted ? 0 : this._baseVol() * this.userVol * (this._duck == null ? 1 : this._duck); }
  // engine ducking hook (kept subtle so the music always leads)
  setDuck(level) { this._duck = Math.max(0.55, Math.min(1, Number(level) || 1)); }

  // ---- public controls -----------------------------------------------------
  setMode(mode) {
    if (mode !== 'off' && mode !== 'home' && mode !== 'race' && mode !== 'finish') mode = 'off';
    if (mode === this.mode) return;
    const prev = this.mode;
    this.mode = mode;
    if (this._bgPaused) return;   // hidden in background: defer playback until backgroundResume()
    if (mode === 'off') { this._fadeOutActive(); return; }
    // racing -> finish cinematic: keep the same track, just lift the volume 0.50 -> 0.68
    if (mode === 'finish' && prev === 'race' && this.playKind === 'race' && this.active >= 0) {
      this._ensureTimer();
      return;
    }
    const kind = mode === 'home' ? 'home' : 'race';
    this._startPlaylist(kind);
  }

  setMuted(m) {
    this.muted = !!m;
  }

  setUserVolume(v) {
    this.userVol = Math.max(0, Math.min(1, Number(v) || 0));
    try { localStorage.setItem(VOL_KEY, String(this.userVol)); } catch (e) {}
  }

  getUserVolume() { return this.userVol; }

  // QA hook: jump to the next track immediately (exercises the same 2.0s crossfade path).
  qaAdvance() { this._advance(true); return this.getDebug(); }
  // QA hook: pretend the active track just hit its natural end (fires the real 'ended' listener path).
  qaEnded() {
    const c = this.active >= 0 ? this.ch[this.active] : null;
    if (c) { try { c.audio.dispatchEvent(new Event('ended')); } catch (e) {} }
    return this.getDebug();
  }
  // QA hook: jump the active track to N seconds before its end so the real timeupdate / tick crossfade fires.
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
    try { if (this._wa && this._wa.ctx && this._wa.ctx.state !== 'running') { const pr = this._wa.ctx.resume(); if (pr && pr.catch) pr.catch(() => {}); } } catch (e) {}
    if (this.mode === 'off' || this.muted) return;
    if (this.active < 0) {
      this._startPlaylist(this.mode === 'home' ? 'home' : 'race');
      this._kick();
      return;
    }
    const c = this.ch[this.active];
    if (!c) return;
    try {
      c.vol = 0; c.gain = 0; c.fadeDir = 1; c.fadeT = 0; c.fadeDur = 1.4; c.fadeFrom = 0;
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
    this._playNext(kind, this.order[0], true);
  }

  _advance(crossfade = true) {
    if (this.mode === 'off' || !this.playKind) return;
    const kind = this.playKind;
    this.orderPos++;
    if (this.orderPos >= this.order.length) {
      // new shuffle bag; avoid repeating the track that just ended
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
    let idx;
    if (this.active < 0) idx = 0;
    else idx = crossfade ? 1 - this.active : this.active;   // ended-fallback reuses the SAME (already unlocked) element
    if (!this.ch[idx]) this.ch[idx] = this._mkChannel();
    const nc = this.ch[idx];
    const oc = this.active >= 0 ? this.ch[this.active] : null;
    // fade outgoing channel (only when actually switching to the other channel)
    if (oc && oc !== nc) {
      oc.fadeDir = -1; oc.fadeT = 0; oc.fadeDur = crossfade ? XFADE : FADE_OUT; oc.fadeFrom = oc.vol;
    }
    this.active = idx;
    this.track = tr;
    this.nextQueued = false;
    this.crossfading = !!(oc && oc !== nc);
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
    // same-origin WebAudio boost routing when the context is live; otherwise plain element volume
    this._waAttach(idx, a);
    // In browsers that allow autoplay (and after any gesture) this starts right away;
    // on iOS a rejected play() is retried by unlock() on the first touch / the watchdog in _tick().
    let failNow = false;
    const onRejected = () => {
      this._blocked++;
      if (this.active !== idx) return;                      // stale rejection
      // Crossfade into a fresh element was rejected (e.g. iOS without a primed channel):
      // roll back to the outgoing track, which is still playing, instead of going silent.
      if (oc && oc !== nc && !oc.audio.ended) {
        try { a.pause(); } catch (e) {}
        nc.fadeDir = 0; nc.fadeT = 0; nc.vol = 0; nc.gain = 0;
        try { a.volume = 0; } catch (e) {}
        oc.fadeDir = 1; oc.fadeT = 0; oc.fadeDur = 0.35; oc.fadeFrom = oc.vol;
        this.active = prevActive;
        this.track = prevTrack;
        this.orderPos = prevOrderPos;
        this.nextQueued = false;
        this.crossfading = false;
        this._retryAfter = wallNow() + 4;                   // let the old track run to 'ended' → same-element advance
      } else {
        failNow = true;
      }
    };
    try {
      const p = a.play();
      if (p && p.then) p.then(() => { this._plays++; }, onRejected);
      else this._plays++;
    } catch (e) { onRejected(); }
    if (failNow && oc && oc !== nc && !oc.audio.ended) {
      // (synchronous throw from play()) — same rollback as above
      oc.fadeDir = 1; oc.fadeT = 0; oc.fadeDur = 0.35; oc.fadeFrom = oc.vol;
      this.active = prevActive; this.track = prevTrack; this.orderPos = prevOrderPos; this.crossfading = false;
      this._retryAfter = wallNow() + 4;
    }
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
    if (this._wa && this._wa.gains) for (const g of this._wa.gains) { if (g) { try { g.gain.value = 0; } catch (e) {} } }
    this.active = -1; this.playKind = null; this.track = null; this.crossfading = false;
    if (this.mode === 'off' && this._timer) { clearInterval(this._timer); this._timer = null; }
  }

  _tick() {
    const now = (typeof performance !== 'undefined' ? performance.now() : Date.now()) / 1000;
    const dt = Math.max(0.01, Math.min(0.25, now - this._lastT));
    this._lastT = now;
    if (this._bgPaused) return;   // frozen while hidden — backgroundPause/Resume owns the channels
    if (this.mode !== 'off') this._wakeWA();
    const desired = this._desired();
    let anyActive = false;
    for (let i = 0; i < this.ch.length; i++) {
      const c = this.ch[i]; if (!c) continue;
      const a = c.audio;
      if (i === this.active) {
        if (c.fadeDir === 1) {
          c.fadeT += dt;
          c.vol = desired * Math.min(1, c.fadeT / c.fadeDur);
          if (c.fadeT >= c.fadeDur) { c.fadeDir = 0; c.vol = desired; }
        } else {
          // smooth exponential approach (covers finish 0.28 -> 0.56 lift & mute toggles)
          const k = 1 - Math.exp(-dt / 0.85);
          c.vol += (desired - c.vol) * k;
          if (Math.abs(desired - c.vol) < 0.0015) c.vol = desired;
        }
        c.gain = c.vol;
        if (!a.paused) anyActive = true;
        // watchdog: in a live mode the active channel must never stay silently paused/ended
        if (this.mode !== 'off') {
          if (a.ended) {
            // 'ended' event missed/delayed → fall back to the same-element advance
            this._advance(false);
            continue;
          }
          if (a.paused && now - (this._lastKickTry || 0) > 2.0) {
            this._lastKickTry = now;
            this._kick();
          }
        }
        // queue a 2s crossfade shortly before the track ends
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
      if (i !== this.active || c.fadeDir === -1) {
        // keep faded channels quiet
      }
      try {
        if (this._waRunning() && this._wa.gains[i]) {
          this._wa.gains[i].gain.value = Math.max(0, Math.min(1.5, c.vol));
          if (!a.__waVolZeroed) { a.volume = 1; a.__waVolZeroed = true; }
        } else {
          if (a.__waVolZeroed) { a.volume = 0; a.__waVolZeroed = false; }
          a.volume = Math.max(0, Math.min(1, c.vol));
        }
      } catch (e) {}
    }
    if (this.mode !== 'off' && this.active >= 0) this.crossfading = this.ch.length > 1 && this.ch.some((c, i) => c && i !== this.active && c.fadeDir === -1 && c.vol > 0.001);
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
      waBoost: WA_BOOST, waState: this._wa ? this._wa.ctx.state : 'none', waBroken: !!this._waBroken, waActive: this._waRunning(), duck: this._duck,
      effectiveGain: cur ? Math.round(cur.vol * (this._waRunning() ? WA_BOOST : 1) * 1000) / 1000 : 0,
    };
  }
}
