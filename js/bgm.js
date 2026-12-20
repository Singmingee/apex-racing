// APEX RACING — BGM controller (home showroom 7 tracks · racing 20 tracks = 27 unique tracks)
// * Streams with HTMLAudioElement preload="none" (never stored in localStorage / RTDB; only the user volume pref is kept).
// * Shuffle bag per playlist, 2.2s fade-in / 2.0s fade-out, 2.0s crossfade between tracks.
// * Finish cinematic: the racing track keeps playing and its volume rises smoothly 0.28 -> 0.56.
// * iOS Safari unlock: every first gesture calls unlock() which starts playback synchronously inside the handler.

const TRACK_COUNT = { home: 7, race: 20 };
const BASE_VOL = { home: 0.34, race: 0.28, finish: 0.56 };
const FADE_IN = 2.2;
const FADE_OUT = 2.0;
const XFADE = 2.0;
const VOL_KEY = 'apex.bgm.volume';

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

  _mkChannel() {
    const a = document.createElement('audio');
    a.preload = 'none';
    a.playsInline = true;
    a.setAttribute('playsinline', '');
    a.volume = 0;
    a.addEventListener('ended', () => {
      if (this.ch[this.active] && this.ch[this.active].audio === a) this._advance();
    });
    a.addEventListener('error', () => { this._errors++; });
    return { audio: a, vol: 0, fadeDir: 0, fadeT: 0, fadeDur: 0, fadeFrom: 0, gain: 0 };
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

  // Must be called synchronously inside a user gesture (iOS Safari audio unlock).
  unlock() {
    this._applyAudioSession();
    this.unlocked = true;
    if (this.mode === 'off') {
      if (this.active < 0) this._ensureTimer();
      return;
    }
    if (this.active < 0) {
      // mode was requested before the first gesture — start the playlist now (still inside the gesture stack)
      this._startPlaylist(this.mode === 'home' ? 'home' : 'race');
      this._kick();
      return;
    }
    this._kick();
  }

  _kick() {
    this._applyAudioSession();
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
  _desired() { return this.muted ? 0 : this._baseVol() * this.userVol; }

  // ---- public controls -----------------------------------------------------
  setMode(mode) {
    if (mode !== 'off' && mode !== 'home' && mode !== 'race' && mode !== 'finish') mode = 'off';
    if (mode === this.mode) return;
    const prev = this.mode;
    this.mode = mode;
    if (mode === 'off') { this._fadeOutActive(); return; }
    // racing -> finish cinematic: keep the same track, just lift the volume 0.28 -> 0.56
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
  qaAdvance() { this._advance(); return this.getDebug(); }

  stop(fade = true) {
    this.mode = 'off';
    if (fade) this._fadeOutActive(); else this._hardStop();
  }

  // ---- playlist / crossfade engine ----------------------------------------
  _startPlaylist(kind) {
    this.playKind = kind;
    this.order = shuffledOrder(TRACK_COUNT[kind]);
    this.orderPos = 0;
    this._ensureTimer();
    this._playNext(kind, this.order[0], true);
  }

  _advance() {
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
    this._playNext(kind, this.order[this.orderPos], true);
  }

  _playNext(kind, n, crossfade) {
    const tr = trackUrl(kind, n);
    tr.n = n;
    let idx;
    if (this.active < 0) idx = 0;
    else idx = crossfade ? 1 - this.active : this.active;
    if (!this.ch[idx]) this.ch[idx] = this._mkChannel();
    const nc = this.ch[idx];
    const oc = this.active >= 0 ? this.ch[this.active] : null;
    // fade outgoing channel
    if (oc && oc !== nc) {
      oc.fadeDir = -1; oc.fadeT = 0; oc.fadeDur = crossfade ? XFADE : FADE_OUT; oc.fadeFrom = oc.vol;
    }
    this.active = idx;
    this.track = tr;
    this.nextQueued = false;
    this.crossfading = !!oc;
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
    if (this.unlocked || true) {
      // In browsers that allow autoplay (and after any gesture) this starts right away;
      // on iOS a rejected play() is retried by unlock() on the first touch.
      try {
        const p = a.play();
        if (p && p.then) p.then(() => { this._plays++; }, () => { this._blocked++; });
      } catch (e) { this._blocked++; }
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
    this.active = -1; this.playKind = null; this.track = null; this.crossfading = false;
    if (this.mode === 'off' && this._timer) { clearInterval(this._timer); this._timer = null; }
  }

  _tick() {
    const now = (typeof performance !== 'undefined' ? performance.now() : Date.now()) / 1000;
    const dt = Math.max(0.01, Math.min(0.25, now - this._lastT));
    this._lastT = now;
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
        // queue a 2s crossfade shortly before the track ends
        if (!this.nextQueued && this.mode !== 'off' && isFinite(a.duration) && a.duration > 12) {
          if (a.duration - a.currentTime <= XFADE + 0.15 && a.currentTime > 1) {
            this.nextQueued = true;
            this._advance();
            continue;
          }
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
      try { a.volume = Math.max(0, Math.min(1, c.vol)); } catch (e) {}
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
      plays: this._plays, blocked: this._blocked, errors: this._errors,
    };
  }
}
