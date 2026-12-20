// Web Audio synthesised engine / skid / turbo / DRS wind / beeps / impacts. No external files.
// v8: multi-layer realistic engine (cylinder-pulse low rumble + mid punch + sub bass + exhaust noise),
//     gear-shift cut, realistic backfire pops, soft turbo spool whistle, instant stopRace() and bg suspend/resume.

// v10 class voices (D→S). Applied on top of the mode params in setMode(mode, carClass).
const CLASS_PARAMS = {
  D: { f0Mul: 0.92, spanMul: 0.86, volMul: 0.94, subMul: 0.95, turboMul: 0.55 },
  C: { f0Mul: 0.98, spanMul: 0.94, volMul: 0.97, subMul: 1.0, turboMul: 0.8 },
  B: { f0Mul: 1.0, spanMul: 1.0, volMul: 1.0, subMul: 1.04, turboMul: 1.0 },
  A: { f0Mul: 0.88, spanMul: 1.12, volMul: 1.04, subMul: 1.18, turboMul: 1.15 },
  S: { f0Mul: 0.84, spanMul: 1.22, volMul: 1.06, subMul: 1.22, turboMul: 1.25 },
};

const ENGINE_PARAMS = {
  drift: {
    f0: 44, span: 230, cut0: 260, cut1: 1650, q: 2.2, vol: 0.255,
    mid0: 180, midSpan: 760, gSaw: 0.52, gSq: 0.26, gMid: 0.26, gPunch: 0.30, gSub: 0.92, subF: 0.5, drive: 2.8,
    noise: 0.22,
    turbo: { base: 780, span: 1500, vol: 0.075 },
    wind: { f: 650, q: 0.85, vol: 0.075 },
    skid: { f: 1250, q: 2.2, vol: 0.34 },
    drs: null,
    pop: 'fat',
  },
  f1: {
    f0: 150, span: 660, cut0: 900, cut1: 4200, q: 1.5, vol: 0.235,
    mid0: 620, midSpan: 2200, gSaw: 0.46, gSq: 0.36, gMid: 0.34, gPunch: 0.22, gSub: 0.26, subF: 0.5, drive: 1.9,
    noise: 0.12,
    turbo: { base: 0, span: 0, vol: 0 },
    wind: { f: 1300, q: 0.8, vol: 0.10 },
    skid: { f: 2200, q: 3.2, vol: 0.24 },
    drs: { f: 950, q: 0.7, vol: 0.34 },
    pop: 'sharp',
  },
  street: {
    f0: 56, span: 310, cut0: 320, cut1: 2100, q: 1.9, vol: 0.245,
    mid0: 220, midSpan: 980, gSaw: 0.48, gSq: 0.24, gMid: 0.28, gPunch: 0.32, gSub: 0.66, subF: 0.5, drive: 2.4,
    noise: 0.18,
    turbo: { base: 680, span: 1150, vol: 0.055 },
    wind: { f: 950, q: 0.8, vol: 0.085 },
    skid: { f: 1650, q: 2.6, vol: 0.32 },
    drs: null,
    pop: 'crisp',
  },
};

export class RaceAudio {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.comp = null;
    this.eng = null;
    this.skid = null;
    this.wind = null;
    this.drs = null;
    this.turbo = null;
    this.mode = null;
    this.muted = false;
    this.noiseBuf = null;
    this._kicked = false;
    this._lastGear = 0;
    this._cutUntil = 0;
    this._shiftCuts = 0;
    this._pops = 0; this._chimes = 0; this._crashes = 0; this._unlockCount = 0;
    this._suspendedByBg = false;
    this._disconnected = false;
    this._dbg = { rpm: 0, throttle: 0, gear: 0, boost: 0, speed: 0 };
    this.carClass = 'D';
    this.finishMix = false;
    this._wasBoost = false;
    this._blowoffs = 0; this._pickups = 0; this._uiSfx = 0; this._rivalUpdates = 0;
    try { this.muted = localStorage.getItem('apex.muted') === '1'; } catch (e) {}
    this._applyAudioSession();
  }

  // iOS Safari 17+: declare the page as media playback so the hardware silent switch does not mute the game.
  _applyAudioSession() {
    try {
      if (typeof navigator !== 'undefined' && navigator.audioSession) navigator.audioSession.type = 'playback';
    } catch (e) {}
  }

  // Attach every plausible first-gesture event; each handler calls unlock() synchronously.
  attachGestureUnlock(target) {
    if (this._attached || !target) return;
    this._attached = true;
    const fn = () => { this.unlock(); };
    for (const ev of ['pointerdown', 'touchstart', 'touchend', 'click', 'keydown']) {
      try { target.addEventListener(ev, fn, { capture: true, passive: true }); } catch (e) { target.addEventListener(ev, fn, true); }
    }
    // iOS "interrupted" (backgrounded / phone call / Siri / tab switch) -> retry immediately on every wake-up event.
    const retry = () => {
      this._applyAudioSession();
      if (!this.ctx || this.ctx.state !== 'running' || !this._kicked) this.unlock();
    };
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) retry();
      else this._applyAudioSession();
    });
    window.addEventListener('pageshow', retry);
    document.addEventListener('pageshow', retry);
    target.addEventListener('focus', retry);
    if (target !== window) window.addEventListener('focus', retry);
  }

  unlock() {
    try {
      this._applyAudioSession();
      if (!this.ctx) this._create();
      const ctx = this.ctx;
      if (!ctx) return;
      this._unlockCount++;
      const st = ctx.state;
      if (st !== 'running') {
        try { const p = ctx.resume(); if (p && p.catch) p.catch(() => {}); } catch (e) {}
      }
      // iOS/Safari: play a 1-sample silent buffer inside the gesture to fully start the output unit.
      if (!this._kicked || st !== 'running') {
        this._kicked = true;
        try {
          const b = ctx.createBuffer(1, 1, ctx.sampleRate || 44100);
          const s = ctx.createBufferSource();
          s.buffer = b; s.connect(ctx.destination); s.start(0);
        } catch (e) {}
      }
    } catch (e) { /* audio is best-effort */ }
  }

  _create() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = new AC();
    this.ctx = ctx;

    // master -> soft compressor -> speakers (loud but never clipped on tiny iPad speakers)
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.92;
    this.comp = ctx.createDynamicsCompressor();
    this.comp.threshold.value = -14; this.comp.knee.value = 22; this.comp.ratio.value = 4;
    this.comp.attack.value = 0.004; this.comp.release.value = 0.18;
    this.master.connect(this.comp); this.comp.connect(ctx.destination);

    // 2s white noise buffer shared by skid / wind / pops / crashes / exhaust turbulence
    const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 2), ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    this.noiseBuf = buf;

    // ---- multi-layer engine chain -------------------------------------------------
    //   low rumble  : saw + half-order square  -> waveshaper -> lowpass  -> out
    //   mid punch   : saw octave + triangle    -> bandpass  -> pulse AM -> out
    //   sub bass    : sine f*subF              -> out (bypass, keeps bass on phones)
    //   exhaust bark: filtered noise bed       -> out
    //   cylinder pulse LFO (f*0.5) amplitude-modulates the mid layer -> lumpy idle burble
    const eng = {};
    eng.out = ctx.createGain(); eng.out.gain.value = 0;
    eng.out.connect(this.master);

    eng.shaper = ctx.createWaveShaper();
    eng.shaper.curve = makeDriveCurve(2.4);
    eng.filter = ctx.createBiquadFilter(); eng.filter.type = 'lowpass';
    eng.filter.frequency.value = 500; eng.filter.Q.value = 2.0;
    eng.shaper.connect(eng.filter); eng.filter.connect(eng.out);

    eng.midFilter = ctx.createBiquadFilter(); eng.midFilter.type = 'bandpass';
    eng.midFilter.frequency.value = 320; eng.midFilter.Q.value = 0.85;
    eng.pulse = ctx.createGain(); eng.pulse.gain.value = 0.58;
    eng.midFilter.connect(eng.pulse); eng.pulse.connect(eng.out);

    const addOsc = (type, gain, dest) => {
      const o = ctx.createOscillator(); o.type = type;
      const g = ctx.createGain(); g.gain.value = gain;
      o.connect(g); g.connect(dest);
      o.frequency.value = 50; o.start();
      return { osc: o, gain: g };
    };
    eng.o1 = addOsc('sawtooth', 0.52, eng.shaper);      // low rumble fundamental
    eng.o2 = addOsc('square', 0.26, eng.shaper);        // half-order lumpy off-beat
    eng.o3 = addOsc('sawtooth', 0.26, eng.midFilter);   // octave mid rasp
    eng.o4 = addOsc('triangle', 0.30, eng.midFilter);   // 1.5x punch
    eng.o5 = addOsc('sine', 0.90, eng.out);             // sub bass (bypasses filters)
    // cylinder pulse LFO -> modulates pulse gain (base 0.58 ± 0.42)
    eng.lfo = addOsc('sine', 0.42, eng.pulse.gain);
    // exhaust turbulence noise
    eng.noiseSrc = ctx.createBufferSource(); eng.noiseSrc.buffer = buf; eng.noiseSrc.loop = true;
    eng.noiseLp = ctx.createBiquadFilter(); eng.noiseLp.type = 'lowpass'; eng.noiseLp.frequency.value = 220; eng.noiseLp.Q.value = 0.6;
    eng.noiseGain = ctx.createGain(); eng.noiseGain.gain.value = 0;
    eng.noiseSrc.connect(eng.noiseLp); eng.noiseLp.connect(eng.noiseGain); eng.noiseGain.connect(eng.out);
    eng.noiseSrc.start();
    eng.on = false;
    this.eng = eng;

    // ---- skid (bandpass noise) ----
    const sk = {};
    sk.src = ctx.createBufferSource(); sk.src.buffer = buf; sk.src.loop = true;
    sk.bp = ctx.createBiquadFilter(); sk.bp.type = 'bandpass'; sk.bp.frequency.value = 1400; sk.bp.Q.value = 2.4;
    sk.gain = ctx.createGain(); sk.gain.gain.value = 0;
    sk.src.connect(sk.bp); sk.bp.connect(sk.gain); sk.gain.connect(this.master);
    sk.src.start();
    this.skid = sk;

    // ---- wind (speed dependent noise bed) ----
    const wd = {};
    wd.src = ctx.createBufferSource(); wd.src.buffer = buf; wd.src.loop = true;
    wd.bp = ctx.createBiquadFilter(); wd.bp.type = 'bandpass'; wd.bp.frequency.value = 900; wd.bp.Q.value = 0.8;
    wd.gain = ctx.createGain(); wd.gain.gain.value = 0;
    wd.src.connect(wd.bp); wd.bp.connect(wd.gain); wd.gain.connect(this.master);
    wd.src.start();
    this.wind = wd;

    // ---- DRS / boost air rush (bandpass, bright) ----
    const dr = {};
    dr.src = ctx.createBufferSource(); dr.src.buffer = buf; dr.src.loop = true;
    dr.bp = ctx.createBiquadFilter(); dr.bp.type = 'bandpass'; dr.bp.frequency.value = 1000; dr.bp.Q.value = 0.7;
    dr.gain = ctx.createGain(); dr.gain.gain.value = 0;
    dr.src.connect(dr.bp); dr.bp.connect(dr.gain); dr.gain.connect(this.master);
    dr.src.start();
    this.drs = dr;

    // ---- soft turbo spool whistle (sine + shimmer + airy whoosh) ----
    const tb = {};
    tb.osc = ctx.createOscillator(); tb.osc.type = 'sine'; tb.osc.frequency.value = 900;
    tb.osc2 = ctx.createOscillator(); tb.osc2.type = 'triangle'; tb.osc2.frequency.value = 1800;
    tb.g2 = ctx.createGain(); tb.g2.gain.value = 0.22;
    tb.spool = ctx.createBufferSource(); tb.spool.buffer = buf; tb.spool.loop = true;
    tb.spoolBp = ctx.createBiquadFilter(); tb.spoolBp.type = 'bandpass'; tb.spoolBp.frequency.value = 2400; tb.spoolBp.Q.value = 1.4;
    tb.spoolG = ctx.createGain(); tb.spoolG.gain.value = 0.35;
    tb.gain = ctx.createGain(); tb.gain.gain.value = 0;
    tb.osc.connect(tb.gain); tb.osc2.connect(tb.g2); tb.g2.connect(tb.gain);
    tb.spool.connect(tb.spoolBp); tb.spoolBp.connect(tb.spoolG); tb.spoolG.connect(tb.gain);
    tb.gain.connect(this.master);
    tb.osc.start(); tb.osc2.start(); tb.spool.start();
    this.turbo = tb;

    // ---- v10 nitro jet roar (bright bandpass noise + sub saw sweep) ----
    const nt = {};
    nt.src = ctx.createBufferSource(); nt.src.buffer = buf; nt.src.loop = true;
    nt.bp = ctx.createBiquadFilter(); nt.bp.type = 'bandpass'; nt.bp.frequency.value = 1200; nt.bp.Q.value = 1.1;
    nt.gain = ctx.createGain(); nt.gain.gain.value = 0;
    nt.src.connect(nt.bp); nt.bp.connect(nt.gain);
    nt.osc = ctx.createOscillator(); nt.osc.type = 'sawtooth'; nt.osc.frequency.value = 70;
    nt.og = ctx.createGain(); nt.og.gain.value = 0.35;
    nt.osc.connect(nt.og); nt.og.connect(nt.gain);
    nt.gain.connect(this.master);
    nt.src.start(); nt.osc.start();
    this.nitro = nt;

    // ---- v10 rival proximity engine (stereo panned + doppler pitch) ----
    const rv = {};
    rv.out = ctx.createGain(); rv.out.gain.value = 0;
    rv.pan = (ctx.createStereoPanner ? ctx.createStereoPanner() : null);
    rv.bp = ctx.createBiquadFilter(); rv.bp.type = 'bandpass'; rv.bp.frequency.value = 420; rv.bp.Q.value = 0.9;
    const ro1 = ctx.createOscillator(); ro1.type = 'sawtooth'; ro1.frequency.value = 60;
    const rg1 = ctx.createGain(); rg1.gain.value = 0.6;
    const ro2 = ctx.createOscillator(); ro2.type = 'square'; ro2.frequency.value = 30;
    const rg2 = ctx.createGain(); rg2.gain.value = 0.25;
    ro1.connect(rg1); rg1.connect(rv.bp);
    ro2.connect(rg2); rg2.connect(rv.bp);
    rv.bp.connect(rv.out);
    if (rv.pan) { rv.out.connect(rv.pan); rv.pan.connect(this.master); } else rv.out.connect(this.master);
    ro1.start(); ro2.start();
    rv.ro1 = ro1; rv.ro2 = ro2;
    this.rival = rv;
  }

  setMuted(m) {
    this.muted = !!m;
    try { localStorage.setItem('apex.muted', this.muted ? '1' : '0'); } catch (e) {}
    if (this.master && this.ctx) this.master.gain.setTargetAtTime(this.muted ? 0 : 0.92, this.ctx.currentTime, 0.03);
  }

  _params(mode) {
    const base = ENGINE_PARAMS[mode] || ENGINE_PARAMS.drift;
    const cp = CLASS_PARAMS[this.carClass] || CLASS_PARAMS.D;
    const out = { ...base, f0: base.f0 * cp.f0Mul, span: base.span * cp.spanMul, vol: base.vol * cp.volMul, gSub: base.gSub * cp.subMul,
      turbo: base.turbo ? { ...base.turbo, vol: base.turbo.vol * cp.turboMul } : base.turbo };
    if (this.carClass === 'S' && mode !== 'f1') { out.gSub = base.gSub * cp.subMul * 1.08; out.drive = (base.drive || 2.4) * 1.08; }
    return out;
  }

  setMode(mode, carClass) {
    this.mode = mode;
    this.carClass = (carClass && CLASS_PARAMS[carClass]) ? carClass : (this.carClass || 'D');
    this._lastGear = 0;
    const p = this._params(mode);
    if (!this.ctx) return;
    try {
      if (this.eng) {
        this.eng.shaper.curve = makeDriveCurve(p.drive);
        this.eng.filter.Q.setTargetAtTime(p.q, this.ctx.currentTime, 0.05);
        this.eng.o1.gain.gain.value = p.gSaw;
        this.eng.o2.gain.gain.value = p.gSq;
        this.eng.o3.gain.gain.value = p.gMid;
        this.eng.o4.gain.gain.value = p.gPunch;
        this.eng.o5.gain.gain.value = p.gSub;
      }
      if (this.skid) {
        this.skid.bp.frequency.setTargetAtTime(p.skid.f, this.ctx.currentTime, 0.05);
        this.skid.bp.Q.setTargetAtTime(p.skid.q, this.ctx.currentTime, 0.05);
      }
      if (this.wind) {
        this.wind.bp.frequency.setTargetAtTime(p.wind.f, this.ctx.currentTime, 0.05);
        this.wind.bp.Q.setTargetAtTime(p.wind.q, this.ctx.currentTime, 0.05);
      }
      if (this.drs) {
        const d = p.drs || { f: 900, q: 0.7 };
        this.drs.bp.frequency.setTargetAtTime(d.f, this.ctx.currentTime, 0.05);
        this.drs.bp.Q.setTargetAtTime(d.q, this.ctx.currentTime, 0.05);
      }
    } catch (e) {}
  }

  // Instantly cut every race sound (engine / wind / skid / turbo / DRS) — used when entering home / title / pause.
  stopRace() {
    if (this.eng) this.eng.on = false;
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime;
    const zero = (node) => {
      if (!node) return;
      // accepts a GainNode (engine out) or a layer wrapper { gain: GainNode }
      const gainNode = (node.gain && node.gain.gain) ? node.gain : node;
      const g = (gainNode && gainNode.gain) ? gainNode.gain : gainNode;
      if (!g) return;
      try { g.cancelScheduledValues(0); } catch (e) {}
      try { g.setValueAtTime(0, t); } catch (e) {}
      try { g.value = 0; } catch (e2) {}
    };
    try {
      if (this.eng) { zero(this.eng.out); zero(this.eng.noiseGain); }
      zero(this.skid); zero(this.wind); zero(this.drs); zero(this.turbo); zero(this.nitro); zero(this.rival);
    } catch (e) {}
    // hard cut: detach every race output from the master bus so not a single residual sample can leak
    try { this.eng.out.disconnect(); } catch (e) {}
    try { this.skid.gain.disconnect(); } catch (e) {}
    try { this.wind.gain.disconnect(); } catch (e) {}
    try { this.drs.gain.disconnect(); } catch (e) {}
    try { this.turbo.gain.disconnect(); } catch (e) {}
    try { this.nitro.gain.disconnect(); } catch (e) {}
    try { if (this.rival) { if (this.rival.pan) this.rival.pan.disconnect(); else this.rival.out.disconnect(); } } catch (e) {}
    this._disconnected = true;
  }

  _reconnect() {
    if (!this._disconnected || !this.ctx) return;
    this._disconnected = false;
    try { this.eng.out.connect(this.master); } catch (e) {}
    try { this.skid.gain.connect(this.master); } catch (e) {}
    try { this.wind.gain.connect(this.master); } catch (e) {}
    try { this.drs.gain.connect(this.master); } catch (e) {}
    try { this.turbo.gain.connect(this.master); } catch (e) {}
    try { this.nitro.gain.connect(this.master); } catch (e) {}
    try { if (this.rival) { if (this.rival.pan) this.rival.pan.connect(this.master); else this.rival.out.connect(this.master); } } catch (e) {}
  }

  engineOn(on) {
    if (!this.eng || !this.ctx) return;
    this.eng.on = !!on;
    this._lastGear = 0;
    if (on) {
      this.finishMix = false;
      this._reconnect();
    } else {
      this.stopRace();
    }
  }

  // Background / tab hidden: suspend the Web Audio context so nothing leaks out while backgrounded.
  suspend() {
    this._suspendedByBg = true;
    try { if (this.ctx && this.ctx.state === 'running') this.ctx.suspend(); } catch (e) {}
  }
  resume() {
    if (!this._suspendedByBg && (!this.ctx || this.ctx.state !== 'suspended')) return;
    this._suspendedByBg = false;
    try { if (this.ctx && this.ctx.state === 'suspended') { const p = this.ctx.resume(); if (p && p.catch) p.catch(() => {}); } } catch (e) {}
  }

  // Finish cinematic: keep only a whisper (<= 0.06x) of engine/skid/wind so BGM leads at full volume.
  setFinishMix(on) {
    this.finishMix = !!on;
    const ctx = this.ctx; if (!ctx) return;
    if (this.finishMix) {
      const t = ctx.currentTime;
      try {
        for (const g of [this.eng && this.eng.out, this.skid && this.skid.gain, this.wind && this.wind.gain, this.drs && this.drs.gain, this.turbo && this.turbo.gain, this.nitro && this.nitro.gain, this.rival && this.rival.out]) {
          if (g && g.gain) g.gain.setTargetAtTime(0, t, 0.06);
        }
        if (this.eng && this.eng.noiseGain) this.eng.noiseGain.gain.setTargetAtTime(0, t, 0.06);
      } catch (e) {}
    }
  }

  // v10 — nearest rival proximity: { active, rpm, throttle, boost, dist, pan, doppler }
  updateRival(r) {
    const ctx = this.ctx, rv = this.rival; if (!ctx || !rv) return;
    this._rivalUpdates++;
    try {
      const t = ctx.currentTime;
      if (!this.eng || !this.eng.on || this.finishMix || !r || !r.active || r.dist > 85) {
        rv.out.gain.setTargetAtTime(0, t, 0.08);
        return;
      }
      const att = Math.max(0, 1 - r.dist / 85);
      const g = att * att * (0.10 + 0.14 * Math.min(1, r.throttle || 0) + (r.boost ? 0.10 : 0));
      rv.out.gain.setTargetAtTime(g, t, 0.06);
      const dop = Math.max(0.72, Math.min(1.35, r.doppler || 1));
      const f = 52 + (r.rpm || 0.3) * 240;
      rv.ro1.frequency.setTargetAtTime(f * dop, t, 0.05);
      rv.ro2.frequency.setTargetAtTime(f * 0.5 * dop, t, 0.05);
      rv.bp.frequency.setTargetAtTime(320 + (r.rpm || 0.3) * 1500 * dop + (r.boost ? 600 : 0), t, 0.06);
      if (rv.pan) rv.pan.pan.setTargetAtTime(Math.max(-1, Math.min(1, r.pan || 0)), t, 0.05);
    } catch (e) {}
  }

  // v10 crisp Web Audio UI sound effects (respects mute + master)
  ui(kind = 'tap') {
    if (!this.ctx) return;
    this._uiSfx++;
    if (this.muted) return;
    try {
      const ctx = this.ctx, t0 = ctx.currentTime;
      const blip = (f, d, v = 0.12, type = 'triangle', delay = 0, f2) => {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.type = type; o.frequency.setValueAtTime(f, t0 + delay);
        if (f2) o.frequency.exponentialRampToValueAtTime(f2, t0 + delay + d);
        g.gain.setValueAtTime(0.0001, t0 + delay);
        g.gain.exponentialRampToValueAtTime(v, t0 + delay + 0.008);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + delay + d);
        o.connect(g); g.connect(this.master); o.start(t0 + delay); o.stop(t0 + delay + d + 0.03);
      };
      const hiss = (d, v, f0 = 2200, f1 = 600) => {
        const src = ctx.createBufferSource(); src.buffer = this.noiseBuf;
        const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.setValueAtTime(f0, t0); bp.frequency.exponentialRampToValueAtTime(f1, t0 + d); bp.Q.value = 0.9;
        const g = ctx.createGain(); g.gain.setValueAtTime(v, t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + d);
        src.connect(bp); bp.connect(g); g.connect(this.master); src.start(t0, Math.random()); src.stop(t0 + d + 0.02);
      };
      if (kind === 'tap') blip(520, 0.055, 0.10, 'triangle', 0, 660);
      else if (kind === 'switch') { blip(660, 0.05, 0.09, 'triangle'); blip(880, 0.07, 0.09, 'triangle', 0.045); }
      else if (kind === 'back') blip(420, 0.08, 0.10, 'triangle', 0, 260);
      else if (kind === 'confirm') { blip(660, 0.08, 0.11, 'triangle'); blip(990, 0.12, 0.11, 'triangle', 0.06); }
      else if (kind === 'buy' || kind === 'tune') { [660, 880, 1100, 1480].forEach((f, i) => blip(f, 0.16, 0.11, 'triangle', i * 0.055)); }
      else if (kind === 'pickup') { blip(880, 0.10, 0.14, 'square', 0, 1500); blip(1760, 0.14, 0.10, 'triangle', 0.05); }
      else if (kind === 'nitro') { hiss(0.32, 0.22, 900, 3200); blip(140, 0.3, 0.14, 'sawtooth', 0, 320); }
      else if (kind === 'knockdown') { hiss(0.22, 0.3, 1800, 300); blip(220, 0.22, 0.18, 'square', 0, 90); }
      else if (kind === 'wreck') { hiss(0.42, 0.34, 1200, 120); blip(160, 0.4, 0.2, 'sawtooth', 0, 48); }
      else if (kind === 'start') { blip(440, 0.1, 0.12, 'triangle'); blip(880, 0.2, 0.12, 'triangle', 0.09); }
    } catch (e) {}
  }

  // v = { rpm 0..1, throttle 0..1, skid 0..1, boost 0|1, speed 0..1.2, gear, drs 0|1, active }
  update(v) {
    if (!this.ctx || !this.eng) return;
    this._dbg = { rpm: v.rpm || 0, throttle: v.throttle || 0, gear: v.gear || 0, boost: v.boost || 0, speed: v.speed || 0 };
    if (!this.eng.on) return;
    if (this._disconnected) this._reconnect();
    try {
      const p = this._params(this.mode);
      const t = this.ctx.currentTime;
      const rpm = Math.max(0, Math.min(1, v.rpm || 0));
      const thr = Math.max(0, Math.min(1, v.throttle || 0));
      const boost = Math.max(0, Math.min(1, v.boost || 0));
      const speed = Math.max(0, Math.min(1.2, v.speed ?? 0));
      const f = p.f0 + rpm * p.span + thr * 12;
      const e = this.eng;
      e.o1.osc.frequency.setTargetAtTime(f, t, 0.035);
      e.o2.osc.frequency.setTargetAtTime(f * 0.5, t, 0.035);
      e.o3.osc.frequency.setTargetAtTime(f * 2.0, t, 0.035);
      e.o4.osc.frequency.setTargetAtTime(f * 1.5, t, 0.035);
      e.o5.osc.frequency.setTargetAtTime(f * p.subF, t, 0.035);
      e.lfo.osc.frequency.setTargetAtTime(f * 0.5, t, 0.035);
      e.filter.frequency.setTargetAtTime(p.cut0 + rpm * (p.cut1 - p.cut0) + thr * 420 + boost * 480, t, 0.05);
      e.midFilter.frequency.setTargetAtTime(p.mid0 + rpm * p.midSpan + thr * 380 + boost * 500, t, 0.05);
      // gear up/downshift cut: brief torque break before the pop
      const gear = v.gear || 0;
      if (gear !== this._lastGear && this._lastGear >= 1 && thr > 0.1 && v.active !== false) {
        this._shiftCuts++;
        this._cutUntil = t + (gear > this._lastGear ? 0.085 : 0.055);
        this.pop(gear > this._lastGear ? p.pop : (p.pop === 'sharp' ? 'sharp' : 'crisp'), gear > this._lastGear ? 0.9 : 0.55);
      }
      this._lastGear = gear;
      const active = v.active === false ? 0.45 : 1;
      const cutting = t < this._cutUntil;
      const mix = this.finishMix ? 0.045 : 1;      // finish cinematic: whisper-level engine (<= 0.06)
      let vol = (p.vol * (0.46 + 0.54 * thr) * (0.55 + 0.45 * rpm) * active + (boost ? 0.04 : 0)) * mix;
      if (cutting) vol *= 0.24;
      e.out.gain.setTargetAtTime(vol, t, cutting ? 0.008 : 0.045);
      e.noiseGain.gain.setTargetAtTime(p.noise * (0.35 + 0.65 * thr) * (0.5 + 0.5 * rpm) * active * (cutting ? 0.3 : 1) * mix, t, 0.045);
      e.noiseLp.frequency.setTargetAtTime(180 + rpm * 420 + thr * 140, t, 0.06);

      // skid
      const skid = Math.max(0, Math.min(1, v.skid || 0));
      this.skid.gain.gain.setTargetAtTime(skid * p.skid.vol * mix, t, 0.045);
      this.skid.bp.frequency.setTargetAtTime(p.skid.f * (0.85 + rpm * 0.35), t, 0.06);

      // wind bed scales with speed (quadratic) + boost push (kept lower than before so the BGM shines)
      const wVol = (p.wind.vol * Math.min(1, speed * speed) + boost * 0.04) * mix;
      this.wind.gain.gain.setTargetAtTime(wVol, t, 0.06);
      this.wind.bp.frequency.setTargetAtTime(p.wind.f + speed * 1100, t, 0.08);

      // DRS rush (F1) — also reacts to boost
      const drsAmt = p.drs ? Math.max(boost, v.drs ? 1 : 0) : Math.max(boost, v.drs ? 0.45 : 0);
      this.drs.gain.gain.setTargetAtTime(drsAmt * (p.drs ? p.drs.vol : 0.14) * mix, t, 0.06);

      // nitro jet roar (punchy bandpass noise + saw sweep)
      if (this.nitro) {
        this.nitro.gain.gain.setTargetAtTime(boost * 0.26 * mix, t, 0.07);
        this.nitro.bp.frequency.setTargetAtTime(900 + rpm * 1500 + boost * 1400, t, 0.08);
        this.nitro.osc.frequency.setTargetAtTime(60 + rpm * 90 + boost * 70, t, 0.08);
      }

      // soft turbo spool whistle on boost (DRIFT / STREET) + blow-off on release
      if (p.turbo && p.turbo.vol > 0) {
        this.turbo.gain.gain.setTargetAtTime(boost * p.turbo.vol * mix, t, 0.09);
        const tf = p.turbo.base + rpm * p.turbo.span + boost * 240;
        this.turbo.osc.frequency.setTargetAtTime(tf, t, 0.10);
        this.turbo.osc2.frequency.setTargetAtTime(tf * 2.01, t, 0.10);
        this.turbo.spoolBp.frequency.setTargetAtTime(1800 + rpm * 900 + boost * 1400, t, 0.10);
      } else {
        this.turbo.gain.gain.setTargetAtTime(0, t, 0.07);
      }
      if (this._wasBoost && boost < 0.2 && !this.finishMix) {
        // turbo blow-off "psshh"
        try {
          const src = ctx.createBufferSource(); src.buffer = this.noiseBuf;
          const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.setValueAtTime(3200, t); bp.frequency.exponentialRampToValueAtTime(900, t + 0.22); bp.Q.value = 1.6;
          const g = ctx.createGain(); g.gain.setValueAtTime(0.18, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.26);
          src.connect(bp); bp.connect(g); g.connect(this.master); src.start(t, Math.random()); src.stop(t + 0.28);
          this._blowoffs++;
        } catch (e) {}
      }
      this._wasBoost = boost > 0.5;
    } catch (e) {}
  }

  // Realistic backfire / upshift pop: low thump + crackle burst (fat = 2-stage burble)
  pop(style = 'fat', strength = 0.9) {
    this._pops++;
    if (!this.ctx || this.muted) return;
    try {
      const ctx = this.ctx, t0 = ctx.currentTime;
      const bursts = style === 'fat' ? 2 : 1;
      for (let b = 0; b < bursts; b++) {
        const at = t0 + b * 0.045;
        const st = strength * (b === 0 ? 1 : 0.55);
        const src = ctx.createBufferSource(); src.buffer = this.noiseBuf;
        const lp = ctx.createBiquadFilter();
        const g = ctx.createGain();
        let thumpF = 68, thumpVol = 0.30, dur = 0.14, cutoff = 240, noiseVol = 0.50;
        if (style === 'sharp') { cutoff = 1750; dur = 0.062; noiseVol = 0.44; thumpVol = 0.12; thumpF = 190; lp.type = 'bandpass'; lp.Q.value = 1.6; }
        else if (style === 'crisp') { cutoff = 560; dur = 0.095; noiseVol = 0.42; thumpVol = 0.20; thumpF = 92; }
        lp.frequency.setValueAtTime(cutoff, at);
        if (lp.type !== 'bandpass') lp.frequency.exponentialRampToValueAtTime(Math.max(60, cutoff * 0.35), at + dur);
        g.gain.setValueAtTime(noiseVol * st, at);
        g.gain.exponentialRampToValueAtTime(0.0008, at + dur);
        src.connect(lp); lp.connect(g); g.connect(this.master);
        src.start(at, Math.random() * 1.5); src.stop(at + dur + 0.03);
        const o = ctx.createOscillator(), og = ctx.createGain();
        o.type = 'triangle'; o.frequency.setValueAtTime(thumpF * 1.9, at);
        o.frequency.exponentialRampToValueAtTime(thumpF, at + 0.045);
        og.gain.setValueAtTime(thumpVol * st, at);
        og.gain.exponentialRampToValueAtTime(0.0008, at + dur * 1.15);
        o.connect(og); og.connect(this.master);
        o.start(at); o.stop(at + dur * 1.2 + 0.03);
        // short crackle tail for the fat burble
        if (style === 'fat' && b === 0) {
          const c2 = ctx.createBufferSource(); c2.buffer = this.noiseBuf;
          const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 480 + Math.random() * 260; bp.Q.value = 1.1;
          const g2 = ctx.createGain();
          g2.gain.setValueAtTime(0.26 * st, at + 0.02);
          g2.gain.exponentialRampToValueAtTime(0.0008, at + 0.085);
          c2.connect(bp); bp.connect(g2); g2.connect(this.master);
          c2.start(at + 0.02, Math.random()); c2.stop(at + 0.10);
        }
      }
    } catch (e) {}
  }

  comboChime(mult = 2) {
    this._chimes++;
    if (!this.ctx || this.muted) return;
    try {
      const base = 760 + Math.min(8, mult) * 70;
      this.tone(base, 0.12, 0.22, 'triangle', 0);
      this.tone(base * 1.5, 0.2, 0.22, 'triangle', 0.07);
      this.tone(base * 2, 0.26, 0.16, 'sine', 0.14);
    } catch (e) {}
  }

  tone(freq, dur, vol = 0.22, type = 'square', delay = 0) {
    if (!this.ctx || this.muted) return;
    try {
      const ctx = this.ctx, t0 = ctx.currentTime + delay;
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = type; o.frequency.setValueAtTime(freq, t0);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(vol, t0 + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g); g.connect(this.master);
      o.start(t0); o.stop(t0 + dur + 0.05);
    } catch (e) {}
  }

  countBeep() { this.tone(680, 0.17, 0.36, 'square'); this.tone(340, 0.17, 0.18, 'sawtooth'); }
  goBeep() {
    this.tone(1320, 0.65, 0.40, 'square'); this.tone(660, 0.65, 0.24, 'sawtooth');
    this.tone(1760, 0.5, 0.18, 'triangle', 0.02);
  }
  lapBeep() { this.tone(990, 0.12, 0.26, 'triangle'); this.tone(1320, 0.2, 0.26, 'triangle', 0.11); }
  finishBeep() { [880, 1100, 1320, 1760].forEach((f, i) => this.tone(f, 0.24, 0.28, 'triangle', i * 0.13)); }

  crash(intensity = 0.5) {
    this._crashes++;
    if (!this.ctx || this.muted) return;
    try {
      const ctx = this.ctx, t0 = ctx.currentTime;
      const src = ctx.createBufferSource(); src.buffer = this.noiseBuf;
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 520;
      const g = ctx.createGain();
      const amp = Math.min(0.85, 0.3 + intensity * 0.6);
      g.gain.setValueAtTime(amp, t0);
      g.gain.exponentialRampToValueAtTime(0.0008, t0 + 0.3);
      src.connect(lp); lp.connect(g); g.connect(this.master);
      src.start(t0, Math.random()); src.stop(t0 + 0.32);
      const o = ctx.createOscillator(), og = ctx.createGain();
      o.type = 'sine'; o.frequency.setValueAtTime(120, t0);
      o.frequency.exponentialRampToValueAtTime(42, t0 + 0.18);
      og.gain.setValueAtTime(Math.min(0.7, 0.25 + intensity * 0.5), t0);
      og.gain.exponentialRampToValueAtTime(0.0008, t0 + 0.24);
      o.connect(og); og.connect(this.master);
      o.start(t0); o.stop(t0 + 0.26);
    } catch (e) {}
  }

  // v9 jump ramp landing thud (suspension slam + debris burst + faint chirp)
  land(intensity = 0.5) {
    this._lands = (this._lands || 0) + 1;
    if (!this.ctx || this.muted) return;
    try {
      const ctx = this.ctx, t0 = ctx.currentTime;
      const src = ctx.createBufferSource(); src.buffer = this.noiseBuf;
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass';
      lp.frequency.setValueAtTime(900 + intensity * 700, t0);
      lp.frequency.exponentialRampToValueAtTime(140, t0 + 0.22);
      const g = ctx.createGain();
      const amp = Math.min(0.8, 0.26 + intensity * 0.5);
      g.gain.setValueAtTime(amp, t0);
      g.gain.exponentialRampToValueAtTime(0.0008, t0 + 0.26);
      src.connect(lp); lp.connect(g); g.connect(this.master);
      src.start(t0, Math.random()); src.stop(t0 + 0.28);
      const o = ctx.createOscillator(), og = ctx.createGain();
      o.type = 'sine'; o.frequency.setValueAtTime(150 + intensity * 45, t0);
      o.frequency.exponentialRampToValueAtTime(38, t0 + 0.22);
      og.gain.setValueAtTime(Math.min(0.75, 0.28 + intensity * 0.45), t0);
      og.gain.exponentialRampToValueAtTime(0.0008, t0 + 0.28);
      o.connect(og); og.connect(this.master); o.start(t0); o.stop(t0 + 0.3);
      this.tone(520 + intensity * 160, 0.09, 0.07, 'triangle', 0.02);
    } catch (e) {}
  }

  getDebug() {
    const e = this.eng, ctx = this.ctx;
    return {
      ctxState: ctx ? ctx.state : 'none',
      sampleRate: ctx ? ctx.sampleRate : 0,
      master: this.master ? +this.master.gain.value.toFixed(3) : 0,
      muted: this.muted, mode: this.mode, engineOn: !!(e && e.on),
      unlockCount: this._unlockCount,
      audioSession: (typeof navigator !== 'undefined' && navigator.audioSession) ? navigator.audioSession.type : null,
      kicked: this._kicked,
      suspendedByBg: !!this._suspendedByBg,
      rpm: +this._dbg.rpm.toFixed(3), throttle: +this._dbg.throttle.toFixed(2), gear: this._dbg.gear,
      boost: +this._dbg.boost.toFixed(2), speed: +this._dbg.speed.toFixed(2),
      landCount: this._lands || 0, popCount: this._pops || 0,
      engineFreq: e ? +e.o1.osc.frequency.value.toFixed(1) : 0,
      midFreq: e ? +e.midFilter.frequency.value.toFixed(0) : 0,
      lfoFreq: e ? +e.lfo.osc.frequency.value.toFixed(1) : 0,
      filterHz: e ? +e.filter.frequency.value.toFixed(0) : 0,
      engineGain: e ? +e.out.gain.value.toFixed(3) : 0,
      exhaustNoiseGain: e ? +e.noiseGain.gain.value.toFixed(3) : 0,
      skidGain: this.skid ? +this.skid.gain.gain.value.toFixed(3) : 0,
      turboGain: this.turbo ? +this.turbo.gain.gain.value.toFixed(3) : 0,
      turboFreq: this.turbo ? +this.turbo.osc.frequency.value.toFixed(0) : 0,
      windGain: this.wind ? +this.wind.gain.gain.value.toFixed(3) : 0,
      drsGain: this.drs ? +this.drs.gain.gain.value.toFixed(3) : 0,
      shiftCuts: this._shiftCuts,
      layers: e ? { rumble: +(e.o1.gain.gain.value).toFixed(2), sub: +(e.o5.gain.gain.value).toFixed(2), mid: +(e.o3.gain.gain.value).toFixed(2), punch: +(e.o4.gain.gain.value).toFixed(2), pulseBase: +e.pulse.gain.value.toFixed(2) } : null,
      pops: this._pops, chimes: this._chimes, crashes: this._crashes,
      carClass: this.carClass, finishMix: !!this.finishMix, nitroGain: this.nitro ? +this.nitro.gain.gain.value.toFixed(3) : 0,
      rivalGain: this.rival ? +this.rival.out.gain.value.toFixed(3) : 0, rivalUpdates: this._rivalUpdates,
      blowoffs: this._blowoffs, uiSfx: this._uiSfx,
    };
  }
}

function makeDriveCurve(drive) {
  const n = 512, curve = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * 2 - 1;
    curve[i] = Math.tanh(x * drive);
  }
  return curve;
}
