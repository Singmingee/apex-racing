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
    f0: 44, span: 230, cut0: 260, cut1: 1650, q: 2.2, vol: 0.335,
    mid0: 180, midSpan: 760, gSaw: 0.52, gSq: 0.26, gMid: 0.26, gPunch: 0.30, gSub: 0.92, subF: 0.5, drive: 2.8,
    noise: 0.22,
    turbo: { base: 780, span: 1500, vol: 0.075 },
    wind: { f: 650, q: 0.85, vol: 0.075 },
    skid: { f: 1250, q: 2.2, vol: 0.34 },
    drs: null,
    pop: 'fat',
  },
  f1: {
    f0: 150, span: 660, cut0: 900, cut1: 4200, q: 1.5, vol: 0.305,
    mid0: 620, midSpan: 2200, gSaw: 0.46, gSq: 0.36, gMid: 0.34, gPunch: 0.22, gSub: 0.26, subF: 0.5, drive: 1.9,
    noise: 0.12,
    turbo: { base: 0, span: 0, vol: 0 },
    wind: { f: 1300, q: 0.8, vol: 0.10 },
    skid: { f: 2200, q: 3.2, vol: 0.24 },
    drs: { f: 950, q: 0.7, vol: 0.34 },
    pop: 'sharp',
  },
  street: {
    f0: 56, span: 310, cut0: 320, cut1: 2100, q: 1.9, vol: 0.325,
    mid0: 220, midSpan: 980, gSaw: 0.48, gSq: 0.24, gMid: 0.28, gPunch: 0.32, gSub: 0.66, subF: 0.5, drive: 2.4,
    noise: 0.18,
    turbo: { base: 680, span: 1150, vol: 0.055 },
    wind: { f: 950, q: 0.8, vol: 0.085 },
    skid: { f: 1650, q: 2.6, vol: 0.32 },
    drs: null,
    pop: 'crisp',
  },
};

// v25 (#24378) — DISTINCT ENGINE ARCHITECTURE PROFILES: every family gets its own recorded-stem weight, synth blend,
// pitch character, exhaust extras and shift-pop strength so each category sounds unmistakably different — at full restored
// race volume (finish cinematic/stage still mute the engine: keep `finishMix` at 0 there so the victory BGM shines).
const ENG_PROFILE = {
  f1:      { name: 'F1 SCREAMER',         stemType: null,     stemMul: 0,    synthMul: 1.60, noiseMul: 1.20, pitch: 1.00, popMul: 1.35, flutter: false },
  v12:     { name: 'V12 HOWL',            stemType: 'v12',    stemMul: 1.15, synthMul: 0.60, noiseMul: 1.00, pitch: 1.03, popMul: 1.15, flutter: false, crackle: true },
  v10:     { name: 'V10 HOWL',            stemType: 'v10',    stemMul: 1.12, synthMul: 0.60, noiseMul: 1.00, pitch: 1.06, popMul: 1.15, flutter: false, crackle: true },
  scv8:    { name: 'V8 SUPERCAR',         stemType: 'scv8',   stemMul: 1.10, synthMul: 0.70, noiseMul: 1.05, pitch: 1.04, popMul: 1.10, flutter: false, crackle: true },
  v8cross: { name: 'V8 GT3 RUMBLE',       stemType: 'v8cross', stemMul: 1.00, synthMul: 1.00, noiseMul: 1.15, pitch: 0.95, popMul: 1.00, flutter: false },
  v8flat:  { name: 'V8 FLAT-PLANE',       stemType: 'v8flat', stemMul: 1.08, synthMul: 0.85, noiseMul: 1.05, pitch: 1.07, popMul: 1.10, flutter: false },
  flat6:   { name: 'FLAT-6 GT',           stemType: 'flat6',  stemMul: 1.02, synthMul: 0.95, noiseMul: 1.00, pitch: 1.00, popMul: 1.00, flutter: false },
  tti6:    { name: 'TURBO I4 RALLY BARK', stemType: 'tti6',   stemMul: 1.02, synthMul: 1.00, noiseMul: 1.28, pitch: 1.02, popMul: 1.25, flutter: true },
  v6tt:    { name: 'TWIN-TURBO V6',       stemType: 'v6tt',   stemMul: 1.00, synthMul: 0.95, noiseMul: 1.15, pitch: 1.00, popMul: 1.05, flutter: true },
  rotary:  { name: 'ROTARY BRAP',         stemType: 'rotary', stemMul: 1.06, synthMul: 0.90, noiseMul: 1.20, pitch: 1.08, popMul: 1.15, flutter: true },
  ev:      { name: 'EV MOTOR WHINE',      stemType: null,     stemMul: 0,    synthMul: 0,    noiseMul: 0,    pitch: 1.00, popMul: 0,    flutter: false, evMul: 1.0 },
  synth:   { name: 'SYNTH',               stemType: null,     stemMul: 0,    synthMul: 1.00, noiseMul: 1.00, pitch: 1.00, popMul: 1.00, flutter: false },
};

// v11 — REAL recorded supercar engine stems (Open-Grid, CC BY 3.0 via Wikimedia Commons — see CREDITS.md)
// Each family holds 4 looped layers recorded at idle → mid → high RPM; the engine crossfades between them by RPM.
export const ENGINE_TYPES = {
  v12: ['eng_v12_low', 'eng_v12_1000', 'eng_v12_5000', 'eng_v12_8000'],
  v10: ['eng_v10_low', 'eng_v10_1000', 'eng_v10_5500', 'eng_v10_7800'],
  v8cross: ['eng_v8_cross_low', 'eng_v8_cross_900', 'eng_v8_cross_4200', 'eng_v8_cross_6800'],
  v8flat: ['eng_v8_flat_low', 'eng_v8_flat_1100', 'eng_v8_flat_5500', 'eng_v8_flat_8000'],
  flat6: ['eng_flat6_low', 'eng_flat6_1000', 'eng_flat6_4000', 'eng_flat6_7800'],
  v6tt: ['eng_v6_tt_low', 'eng_v6_tt_1000', 'eng_v6_tt_4500', 'eng_v6_tt_7200'],
  tti6: ['eng_tt_i6_low', 'eng_tt_i6_1000', 'eng_tt_i6_4000', 'eng_tt_i6_7000'],
  rotary: ['eng_rotary4_low', 'eng_rotary4_1100', 'eng_rotary4_6000', 'eng_rotary4_8500'],
  scv8: ['eng_v8_cross_low', 'eng_v8_cross_900', 'eng_v8_cross_4200', 'eng_sc_v8_6800'],
  f1: null, ev: null,
};
const STEM_CENTERS = [0.03, 0.24, 0.62, 0.95];
const SFX_FILES = {
  go: 'sfx_go', beep: 'sfx_beep', boost: 'sfx_boost', bump0: 'sfx_bump_0', bump1: 'sfx_bump_1', bump2: 'sfx_bump_2',
  hit: 'sfx_hit', pickup: 'sfx_pickup', finish: 'sfx_finish', lap: 'sfx_lap', finallap: 'sfx_finallap',
  select: 'sfx_select', cancel: 'sfx_cancel', tick: 'sfx_tick', pop: 'sfx_pop', gotitem: 'sfx_gotitem',
};
// v16 — CC0 high-quality SFX pack (Blipforge sampler + Kenney Interface Sounds, converted to MP3 for 100% iOS Safari compat)
const V16_SFX = {
  click: 'click', select: 'select', switch: 'switch', tick: 'tick', back: 'back', confirm: 'confirm', pop: 'pop',
  boost: 'boost', checkpoint: 'checkpoint', countdown: 'countdown', buy: 'buy', prestige: 'prestige', coin: 'coin',
  confirm_chime: 'confirm_chime', notify: 'notify', flip: 'flip',
};
export const V16_SFX_CREDITS = 'Sound: Blipforge Free SFX Sampler (CC0) · Kenney Interface Sounds (CC0)';
// v19 — HEAVY PUNCHY CC0 SFX PACK: HoaKit UI SFX Pack + QuietStack CC0 SFX Starter (MP3 128k mono → 100% iOS Safari safe)
const V19_SFX = ['click', 'click_glass', 'switch', 'tick', 'back', 'confirm', 'confirm_chime', 'pop', 'close', 'boost', 'nitro', 'checkpoint', 'notify', 'countdown', 'go', 'buy', 'prestige', 'coin', 'flip', 'hit', 'crash0', 'crash1', 'deny', 'impact', 'impact2', 'whoosh'];
export const V19_SFX_CREDITS = 'Sound: HoaKit UI SFX Pack (CC0 1.0) · QuietStack CC0 SFX Starter (CC0 1.0)';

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
    // v11 real stem engine + EV inverter voice + sample SFX
    this.engType = 'synth';
    this._evMode = false;
    this._stemBufs = {};
    this._stemLoading = {};
    this._stemNodes = null;
    this._stemAssetReady = false;
    this._assetsLoading = false;
    this._sfxBuf = {};
    this._skidBuf = null; this._nitroBuf = null; this._raceSamples = false;   // v12 real recorded skid/nitro/crash (lazy)
    this._sfxReady = false;
    this._popBuf = null;
    this._bovBuf = null;
    this._rivalDist = 99;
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
    this.master.gain.value = this.muted ? 0 : 0.86;   // v14: louder engine/exhaust bus + clean limiter below (BGM ducked gently)
    this.comp = ctx.createDynamicsCompressor();
    this.comp.threshold.value = -18; this.comp.knee.value = 20; this.comp.ratio.value = 7;
    this.comp.attack.value = 0.003; this.comp.release.value = 0.16;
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

    // ---- v11 real recorded engine stems (Open-Grid CC BY 3.0) — 4 RPM layers crossfaded live ----
    const st = {};
    st.out = ctx.createGain(); st.out.gain.value = 0; st.out.connect(this.master);
    st.type = null; st.bufs = null;
    this.stem = st;

    // ---- v11 EV inverter whine voice (harmonic hum + futuristic drive whine) ----
    const ev = {};
    ev.out = ctx.createGain(); ev.out.gain.value = 0; ev.out.connect(this.master);
    ev.o1 = ctx.createOscillator(); ev.o1.type = 'sine'; ev.o1.frequency.value = 180;
    ev.o2 = ctx.createOscillator(); ev.o2.type = 'triangle'; ev.o2.frequency.value = 360;
    ev.o3 = ctx.createOscillator(); ev.o3.type = 'sawtooth'; ev.o3.frequency.value = 720;
    ev.g1 = ctx.createGain(); ev.g1.gain.value = 0.55;
    ev.g2 = ctx.createGain(); ev.g2.gain.value = 0.28;
    ev.g3 = ctx.createGain(); ev.g3.gain.value = 0.10;
    ev.bp = ctx.createBiquadFilter(); ev.bp.type = 'bandpass'; ev.bp.frequency.value = 1100; ev.bp.Q.value = 2.4;
    ev.noise = ctx.createBufferSource(); ev.noise.buffer = buf; ev.noise.loop = true;
    ev.ng = ctx.createGain(); ev.ng.gain.value = 0.09;
    ev.nbp = ctx.createBiquadFilter(); ev.nbp.type = 'bandpass'; ev.nbp.frequency.value = 2600; ev.nbp.Q.value = 1.4;
    ev.o1.connect(ev.g1); ev.g1.connect(ev.out);
    ev.o2.connect(ev.g2); ev.g2.connect(ev.bp); ev.bp.connect(ev.out);
    ev.o3.connect(ev.g3); ev.g3.connect(ev.out);
    ev.noise.connect(ev.nbp); ev.nbp.connect(ev.ng); ev.ng.connect(ev.out);
    ev.o1.start(); ev.o2.start(); ev.o3.start(); ev.noise.start();
    this.ev = ev;

    this._loadAssets();
  }

  // v11 — lazy audio assets: small CC0 SFX + pop/BOV are loaded up-front (~150KB); recorded engine stems
  // (~17KB x 4 per engine) are decoded ONLY for the car's active engine (iOS Safari RAM guard).
  _decodeUrl(url) {
    const ctx = this.ctx;
    return new Promise((resolve) => {
      if (!ctx) return resolve(null);
      fetch(url).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error('http ' + r.status)))).then((ab) => {
        try { ctx.decodeAudioData(ab, (b) => resolve(b), () => resolve(null)); } catch (e) { resolve(null); }
      }).catch(() => resolve(null));
    });
  }
  _loadAssets() {
    if (this._assetsLoading || !this.ctx) return;
    this._assetsLoading = true;
    (async () => {
      try {
        const jobs = [];
        for (const [k, f] of Object.entries(SFX_FILES)) {
          jobs.push(this._decodeUrl('assets/audio/sfx/' + f + '.ogg').then((b) => { if (b) this._sfxBuf[k] = b; }));
        }
        this._v16Buf = this._v16Buf || {};
        for (const [k, f] of Object.entries(V16_SFX)) jobs.push(this._decodeUrl('assets/audio/sfx/v16/' + f + '.mp3').then((b) => { if (b) this._v16Buf[k] = b; }));
        this._v19Buf = this._v19Buf || {};
        for (const k of V19_SFX) jobs.push(this._decodeUrl('assets/audio/sfx/v19/' + k + '.mp3').then((b) => { if (b) this._v19Buf[k] = b; }));
        jobs.push(this._decodeUrl('assets/audio/engines/exhaust_backfire_pop.ogg').then((b) => { this._popBuf = b; }));
        jobs.push(this._decodeUrl('assets/audio/engines/turbo_flutter_bov.ogg').then((b) => { this._bovBuf = b; }));
        await Promise.all(jobs);
      } catch (e) {}
      this._sfxReady = true;
      this._stemAssetReady = true;
      // if a mode was already selected while SFX were loading, start that engine's stem now
      if (this.engType) this._ensureStem(this.engType);
    })();
  }
  // v12 — lazy race-time recorded samples (stk-assets: skid.ogg CC-BY 3.0, nitro.ogg CC0, crash.ogg CC-BY-SA 4.0)
  _loadRaceSamples() {
    if (this._raceSamples || !this.ctx) return;
    this._raceSamples = true;
    this._decodeUrl('assets/audio/sfx/sfx_skid.ogg').then((b) => { if (b) { this._skidBuf = b; this._wireSkidSample(); } });
    this._decodeUrl('assets/audio/sfx/sfx_nitro.ogg').then((b) => { if (b) { this._nitroBuf = b; this._wireNitroSample(); } });
    ['sfx_crash.ogg', 'sfx_crash2.ogg', 'sfx_crash3.ogg'].forEach((f, i) => {
      this._decodeUrl('assets/audio/sfx/' + f).then((b) => { if (b) this._sfxBuf['crash' + i] = b; });
    });
  }
  _wireSkidSample() {
    const ctx = this.ctx, sk = this.skid;
    if (!ctx || !sk || !this._skidBuf || sk.sample) return;
    try {
      const src = ctx.createBufferSource(); src.buffer = this._skidBuf; src.loop = true;
      const g = ctx.createGain(); g.gain.value = 0;
      src.connect(g); g.connect(this.master); src.start(0);
      sk.sample = { src, gain: g };
    } catch (e) {}
  }
  _wireNitroSample() {
    const ctx = this.ctx, nt = this.nitro;
    if (!ctx || !nt || !this._nitroBuf || nt.sample) return;
    try {
      const src = ctx.createBufferSource(); src.buffer = this._nitroBuf; src.loop = true;
      const g = ctx.createGain(); g.gain.value = 0.55;
      src.connect(g); g.connect(nt.gain); src.start(0);
      nt.sample = { src, gain: g };
    } catch (e) {}
  }

  // load ONLY the requested engine family (4 short RPM layers), cached per family
  _ensureStem(type) {
    if (!this.ctx || !type || type === 'synth' || type === 'f1' || type === 'ev') return;
    if (this._stemBufs[type] !== undefined || this._stemLoading[type]) return;
    const list = ENGINE_TYPES[type]; if (!list) return;
    this._stemLoading[type] = true;
    Promise.all(list.map((f) => this._decodeUrl('assets/audio/engines/' + f + '.ogg'))).then((bufs) => {
      this._stemBufs[type] = bufs.every(Boolean) ? bufs : null;
      this._stemLoading[type] = false;
      if (this.engType === type && this.stem && !this._evMode && this._stemBufs[type]) this._setupStem(type);
    });
  }

  _setupStem(type) {
    const ctx = this.ctx, st = this.stem;
    if (!ctx || !st) return;
    if (this._stemNodes) {
      for (const n of this._stemNodes) { try { n.src.stop(); } catch (e) {} try { n.g.disconnect(); } catch (e) {} }
      this._stemNodes = null;
    }
    st.type = type;
    const bufs = type ? this._stemBufs[type] : null;
    st.bufs = bufs || null;
    if (!bufs) return;
    this._stemNodes = bufs.map((b) => {
      const src = ctx.createBufferSource(); src.buffer = b; src.loop = true;
      const g = ctx.createGain(); g.gain.value = 0;
      src.connect(g); g.connect(st.out);
      try { src.start(0); } catch (e) {}
      return { src, g };
    });
  }

  _playBuf(buf, vol = 1, rate = 1, delay = 0) {
    const ctx = this.ctx; if (!ctx || !buf || this.muted) return;
    try {
      const src = ctx.createBufferSource(); src.buffer = buf; src.playbackRate.value = rate;
      const g = ctx.createGain(); g.gain.value = vol;
      src.connect(g); g.connect(this.master);
      src.start(ctx.currentTime + delay);
    } catch (e) {}
  }

  setMuted(m) {
    this.muted = !!m;
    try { localStorage.setItem('apex.muted', this.muted ? '1' : '0'); } catch (e) {}
    if (this.master && this.ctx) this.master.gain.setTargetAtTime(this.muted ? 0 : 1.0, this.ctx.currentTime, 0.03);
  }

  _engProf() {
    const k = this.engType === 'ev' ? 'ev' : (ENG_PROFILE[this.engType] ? this.engType : 'synth');
    return ENG_PROFILE[k];
  }
  _params(mode) {
    const base = ENGINE_PARAMS[mode] || ENGINE_PARAMS.drift;
    const cp = CLASS_PARAMS[this.carClass] || CLASS_PARAMS.D;
    const out = { ...base, f0: base.f0 * cp.f0Mul, span: base.span * cp.spanMul, vol: base.vol * cp.volMul, gSub: base.gSub * cp.subMul,
      turbo: base.turbo ? { ...base.turbo, vol: base.turbo.vol * cp.turboMul } : base.turbo };
    if (this.carClass === 'S' && mode !== 'f1') { out.gSub = base.gSub * cp.subMul * 1.08; out.drive = (base.drive || 2.4) * 1.08; }
    // v15 AUDIO MIX: engine/exhaust clearly audible over the trimmed BGM (phone/iPad speakers)
    out.vol = out.vol * 1.20;   // v16: engine drone dialled back so racing BGM + engine both cut through
    out.gMid = (out.gMid || 0) * 1.35;
    out.gPunch = (out.gPunch || 0) * 1.3;
    out.noise = (out.noise || 0) * 1.3;
    if (out.skid) out.skid = { ...out.skid, vol: out.skid.vol * 1.35 };
    if (out.wind) out.wind = { ...out.wind, vol: out.wind.vol * 1.12 };
    if (out.turbo) out.turbo = { ...out.turbo, vol: out.turbo.vol * 1.45 };
    return out;
  }

  setMode(mode, carClass, engType) {
    this.mode = mode;
    this.carClass = (carClass && CLASS_PARAMS[carClass]) ? carClass : (this.carClass || 'D');
    if (engType) this.engType = String(engType);
    this._evMode = this.engType === 'ev';
    this._lastGear = 0;
    // v11: select the real recorded stem family for this engine — lazily decoded only for the active car
    if (this.stem) {
      const want = this._engProf().stemType || null;
      const hasBufs = !!(want && this._stemBufs[want]);
      if (!hasBufs && want) this._ensureStem(want);
      if (this.stem.type !== (hasBufs ? want : null)) {
        // stop cleanly before switching
        if (this.stem.out && this.ctx) { try { this.stem.out.gain.setTargetAtTime(0, this.ctx.currentTime, 0.04); } catch (e) {} }
        if (this._stemNodes) { for (const n of this._stemNodes) { try { n.src.stop(); } catch (e) {} try { n.g.disconnect(); } catch (e) {} } this._stemNodes = null; }
        this.stem.type = hasBufs ? want : null;
        if (hasBufs) this._setupStem(want);
      }
    }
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
      zero(this.skid); if (this.skid && this.skid.sample) zero(this.skid.sample); zero(this.wind); zero(this.drs); zero(this.turbo); zero(this.nitro); zero(this.rival);
      if (this.stem) zero(this.stem.out);
      if (this.ev) zero(this.ev.out);
    } catch (e) {}
    // hard cut: detach every race output from the master bus so not a single residual sample can leak
    try { this.eng.out.disconnect(); } catch (e) {}
    try { this.skid.gain.disconnect(); } catch (e) {}
    try { if (this.skid.sample) this.skid.sample.gain.disconnect(); } catch (e) {}
    try { this.wind.gain.disconnect(); } catch (e) {}
    try { this.drs.gain.disconnect(); } catch (e) {}
    try { this.turbo.gain.disconnect(); } catch (e) {}
    try { this.nitro.gain.disconnect(); } catch (e) {}
    try { if (this.rival) { if (this.rival.pan) this.rival.pan.disconnect(); else this.rival.out.disconnect(); } } catch (e) {}
    try { if (this.stem) this.stem.out.disconnect(); } catch (e) {}
    try { if (this.ev) this.ev.out.disconnect(); } catch (e) {}
    this._disconnected = true;
  }

  _reconnect() {
    if (!this._disconnected || !this.ctx) return;
    this._disconnected = false;
    try { this.eng.out.connect(this.master); } catch (e) {}
    try { this.skid.gain.connect(this.master); } catch (e) {}
    try { if (this.skid.sample) this.skid.sample.gain.connect(this.master); } catch (e) {}
    try { this.wind.gain.connect(this.master); } catch (e) {}
    try { this.drs.gain.connect(this.master); } catch (e) {}
    try { this.turbo.gain.connect(this.master); } catch (e) {}
    try { this.nitro.gain.connect(this.master); } catch (e) {}
    try { if (this.rival) { if (this.rival.pan) this.rival.pan.connect(this.master); else this.rival.out.connect(this.master); } } catch (e) {}
    try { if (this.stem) this.stem.out.connect(this.master); } catch (e) {}
    try { if (this.ev) this.ev.out.connect(this.master); } catch (e) {}
  }

  engineOn(on) {
    if (!this.eng || !this.ctx) return;
    this.eng.on = !!on;
    this._lastGear = 0;
    if (on) {
      this.finishMix = false;
      // v15 RETRY AUDIO FIX: always resume a suspended context, cancel any scheduled finish-mute ramps and
      // re-attach every race bus so "다시 시작" after a finish / pause / crash is never silent again.
      try { if (this.ctx.state === 'suspended' && this.ctx.resume) { const pr = this.ctx.resume(); if (pr && pr.catch) pr.catch(() => {}); } } catch (e) {}
      this._suspendedByBg = false;
      this._reconnect();
      try {
        const t = this.ctx.currentTime;
        for (const g of [this.eng.out, this.eng.noiseGain, this.skid && this.skid.gain, this.skid && this.skid.sample && this.skid.sample.gain, this.wind && this.wind.gain, this.drs && this.drs.gain, this.turbo && this.turbo.gain, this.nitro && this.nitro.gain, this.rival && this.rival.out, this.stem && this.stem.out, this.ev && this.ev.out]) {
          const a = g && (g.gain ? (g.gain.gain !== undefined ? g.gain : g) : g);
          if (a && a.gain) { try { a.gain.cancelScheduledValues(t); } catch (e) {} try { a.gain.setTargetAtTime(0.0001, t, 0.02); } catch (e) {} }
        }
      } catch (e) {}
      if (this.skid) { this._lastSkid = 0; }
      this._loadRaceSamples();     // v12: lazy recorded skid / nitro / crash samples
    } else {
      this.stopRace();
    }
  }

  // v15 — intro flyover ambience: idle/rev the engine softly while the 5s map flyover plays (no silent intro)
  introAmbience(t) {
    if (!this.eng || !this.ctx) return;
    if (!this.eng.on) { this.eng.on = true; this.finishMix = false; this._reconnect(); try { if (this.ctx.state === 'suspended' && this.ctx.resume) this.ctx.resume(); } catch (e) {} }
    const rev = 0.34 + 0.26 * Math.max(0, Math.sin(t * 2.3)) + 0.12 * Math.max(0, Math.sin(t * 5.7));
    this.update({ rpm: Math.min(1, rev), throttle: 0.55, skid: 0, boost: 0, speed: 0.02, gear: 1, drs: 0, active: true });
  }

  // v14 — starting-grid revving chorus: all 8 cars rev together during 3·2·1 (staggered layers + rev flares)
  gridRev(step = 0) {
    const ctx = this.ctx; if (!ctx || this.muted) return;
    try {
      const t0 = ctx.currentTime;
      const base = this.mode === 'f1' ? 180 : this.mode === 'street' ? 78 : 62;
      for (let i = 0; i < 8; i++) {
        const pan = (i % 2 ? 1 : -1) * (0.18 + (i % 4) * 0.16);
        const o = ctx.createOscillator(); o.type = i % 3 === 0 ? 'sawtooth' : 'square';
        const g = ctx.createGain(); const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 720 + i * 95;
        const p = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
        const f = base * (0.86 + i * 0.045) * (step === 1 ? 1.16 : 1);
        o.frequency.setValueAtTime(f * 0.72, t0 + i * 0.022);
        o.frequency.exponentialRampToValueAtTime(f * 1.55, t0 + i * 0.022 + 0.16);
        o.frequency.exponentialRampToValueAtTime(f * 0.88, t0 + i * 0.022 + 0.42);
        g.gain.setValueAtTime(0.0001, t0 + i * 0.022);
        g.gain.exponentialRampToValueAtTime(0.075 + (i % 3) * 0.018, t0 + i * 0.022 + 0.06);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + i * 0.022 + 0.46);
        o.connect(lp); lp.connect(g);
        if (p) { p.pan.value = pan; g.connect(p); p.connect(this.master); } else g.connect(this.master);
        o.start(t0 + i * 0.022); o.stop(t0 + i * 0.022 + 0.49);
      }
    } catch (e) {}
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
        for (const g of [this.eng && this.eng.out, this.skid && this.skid.gain, this.wind && this.wind.gain, this.drs && this.drs.gain, this.turbo && this.turbo.gain, this.nitro && this.nitro.gain, this.rival && this.rival.out, this.stem && this.stem.out, this.ev && this.ev.out]) {
          if (g && g.gain) g.gain.setTargetAtTime(0, t, 0.06);
        }
        if (this.eng && this.eng.noiseGain) this.eng.noiseGain.gain.setTargetAtTime(0, t, 0.06);
      } catch (e) {}
    }
  }

  // v10 — nearest rival proximity: { active, rpm, throttle, boost, dist, pan, doppler }
  // v11: rivals are LOUD and alive — audible exhaust when near/overtaking (stereo pan + Doppler + boost roar)
  updateRival(r) {
    const ctx = this.ctx, rv = this.rival; if (!ctx || !rv) return;
    this._rivalUpdates++;
    try {
      const t = ctx.currentTime;
      if (!this.eng || !this.eng.on || this.finishMix || !r || !r.active || r.dist > 95) {
        rv.out.gain.setTargetAtTime(0, t, 0.08);
        this._rivalDist = 99;
        return;
      }
      this._rivalDist = r.dist;
      const att = Math.max(0, 1 - r.dist / 95);
      const g = Math.pow(att, 1.15) * (0.68 + 0.42 * Math.min(1, r.throttle || 0) + (r.boost ? 0.34 : 0)) * 0.58;   // v17: subtle rivals (≈0.45×)
      rv.out.gain.setTargetAtTime(Math.min(0.85, g), t, 0.06);
      const dop = Math.max(0.72, Math.min(1.35, r.doppler || 1));
      const f = 62 + (r.rpm || 0.3) * 300;
      rv.ro1.frequency.setTargetAtTime(f * dop, t, 0.05);
      rv.ro2.frequency.setTargetAtTime(f * 0.5 * dop, t, 0.05);
      rv.bp.frequency.setTargetAtTime(340 + (r.rpm || 0.3) * 1700 * dop + (r.boost ? 800 : 0), t, 0.06);
      if (rv.pan) rv.pan.pan.setTargetAtTime(Math.max(-1, Math.min(1, r.pan || 0)), t, 0.05);
    } catch (e) {}
  }

  // v10 crisp Web Audio UI sound effects (respects mute + master)
  // v11: real CC0 TurboCircuit SFX samples first (low-latency decoded AudioBuffers), synth fallback when absent
  // v16 — play a named CC0 v16 SFX buffer (MP3 decoded via WebAudio → works on iOS Safari). Returns true when played.
  vz(name, vol = 1, rate = 1, delay = 0) {
    if (!this.ctx || this.muted) return false;
    const b = (this._v19Buf || {})[name] || (this._v16Buf || {})[name];
    if (!b) return false;
    try { this._playBuf(b, vol, rate, delay); return true; } catch (e) { return false; }
  }
  ui(kind = 'tap') {
    if (!this.ctx) return;
    this._uiSfx++;
    this._uiCount = (this._uiCount || 0) + 1;
    this._uiLast = kind;
    if (this.muted) return;
    try {
      const ctx = this.ctx, t0 = ctx.currentTime;
      const SMAP = { tap: 'select', switch: 'tick', back: 'cancel', confirm: 'select', buy: 'gotitem', tune: 'gotitem', pickup: 'pickup', nitro: 'boost', knockdown: 'hit', wreck: 'hit', start: 'select' };
      // v13 — snappy high-tech transient click (filtered noise + micro square blip) so every click is crisp & unmistakable
      const clickNoise = (v, f = 3000, d = 0.022) => {
        const src = ctx.createBufferSource(); src.buffer = this.noiseBuf;
        const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = f; hp.Q.value = 0.7;
        const g = ctx.createGain(); g.gain.setValueAtTime(v, t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + d);
        src.connect(hp); hp.connect(g); g.connect(this.master); src.start(t0, Math.random()); src.stop(t0 + d + 0.012);
      };
      const clickTone = (f, v, d = 0.03, type = 'square') => {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.type = type; o.frequency.setValueAtTime(f, t0); o.frequency.exponentialRampToValueAtTime(Math.max(140, f * 0.42), t0 + d);
        g.gain.setValueAtTime(v, t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + d);
        o.connect(g); g.connect(this.master); o.start(t0); o.stop(t0 + d + 0.02);
      };
      // v20 (#22673) — extra CC0 UI voices: HoaKit click_glass / QuietStack whoosh · deny · close · notify (Blipforge) etc.
      const V20MAP = { swipe: 'whoosh', whoosh: 'whoosh', tab: 'click_glass', filter: 'tick', friend: 'notify', invite: 'confirm_chime', error: 'deny', close: 'close', popup: 'pop' };
      if (V20MAP[kind]) {
        const nb = (this._v19Buf || {})[V20MAP[kind]] || (this._v16Buf || {})[V20MAP[kind]];
        if (nb) { this._playBuf(nb, kind === 'error' ? 0.82 : kind === 'swipe' || kind === 'whoosh' ? 0.74 : 0.84, kind === 'swipe' ? 1.04 : 1.0); return; }
        clickNoise(0.2, kind === 'error' ? 1500 : 3200, 0.03);
        clickTone(kind === 'error' ? 320 : kind === 'swipe' ? 1100 : 1800, 0.14, 0.05, kind === 'error' ? 'square' : 'triangle');
        return;
      }
      const crisp = ['tap', 'switch', 'back', 'confirm', 'start', 'buy', 'tune'].includes(kind);
      if (crisp) {
        // v16 — crisp CC0 MP3 interface sounds (Blipforge / Kenney) with synth click fallback
        const V16MAP = { tap: 'click', switch: 'switch', back: 'back', confirm: 'confirm', start: 'confirm', buy: 'buy', tune: 'buy' };
        const vb = (this._v19Buf || {})[V16MAP[kind]] || (this._v16Buf || {})[V16MAP[kind]];
        if (vb) {
          const isBuy = kind === 'buy' || kind === 'tune';
          this._playBuf(vb, isBuy ? 0.94 : kind === 'tap' ? 0.74 : 0.84, kind === 'switch' ? 1.06 : 1);
          if (isBuy) { const cb = (this._v19Buf || {})['coin'] || (this._v16Buf || {})['coin']; if (cb) this._playBuf(cb, 0.5, 1.06, 0.07); }
          return;
        }
        clickNoise(0.22, kind === 'back' ? 2200 : 3200, 0.024);
        clickTone(kind === 'switch' ? 1950 : kind === 'back' ? 1180 : 1680, 0.16, 0.032);
        if (kind === 'confirm' || kind === 'buy' || kind === 'tune') clickTone(2480, 0.12, 0.05, 'triangle');
      }
      // v19 punchy race SFX: QuietStack sub-bass impacts / power-ups
      const v19x = (this._v19Buf || {})[kind === 'nitro' ? 'nitro' : kind === 'knockdown' ? 'hit' : kind === 'wreck' ? 'crash0' : kind === 'pickup' ? 'boost' : ''];
      if (v19x) {
        this._playBuf(v19x, kind === 'wreck' ? 0.95 : kind === 'pickup' ? 0.72 : 0.86, kind === 'knockdown' ? 0.92 : kind === 'wreck' ? 0.9 : 1.0);
        if (kind === 'wreck') { const i2 = (this._v19Buf || {})['impact2']; if (i2) this._playBuf(i2, 0.8, 0.94, 0.05); }
        return;
      }
      const sb = this._sfxBuf[SMAP[kind]];
      if (sb) {
        const vol = kind === 'pickup' ? 1.0 : kind === 'wreck' ? 0.95 : 0.95;
        this._playBuf(sb, vol, (kind === 'knockdown' || kind === 'wreck') ? 0.92 : 1.06);
        if (kind !== 'wreck') return;   // wreck keeps an extra synth thump below
      }
      const blip = (f, d, v = 0.12, type = 'triangle', delay = 0, f2) => {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.type = type; o.frequency.setValueAtTime(f, t0 + delay);
        if (f2) o.frequency.exponentialRampToValueAtTime(f2, t0 + delay + d);
        g.gain.setValueAtTime(0.0001, t0 + delay);
        g.gain.exponentialRampToValueAtTime(v * 1.5, t0 + delay + 0.008);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + delay + d);
        o.connect(g); g.connect(this.master); o.start(t0 + delay); o.stop(t0 + delay + d + 0.03);
      };
      const hiss = (d, v, f0 = 2200, f1 = 600) => {
        const src = ctx.createBufferSource(); src.buffer = this.noiseBuf;
        const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.setValueAtTime(f0, t0); bp.frequency.exponentialRampToValueAtTime(f1, t0 + d); bp.Q.value = 0.9;
        const g = ctx.createGain(); g.gain.setValueAtTime(v, t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + d);
        src.connect(bp); bp.connect(g); g.connect(this.master); src.start(t0, Math.random()); src.stop(t0 + d + 0.02);
      };
      if (kind === 'tap') { blip(540, 0.05, 0.13, 'triangle', 0, 700); }
      else if (kind === 'switch') { blip(680, 0.05, 0.12, 'triangle'); blip(920, 0.07, 0.12, 'triangle', 0.04); }
      else if (kind === 'back') blip(440, 0.08, 0.12, 'triangle', 0, 270);
      else if (kind === 'confirm') { blip(680, 0.08, 0.13, 'triangle'); blip(1020, 0.12, 0.13, 'triangle', 0.055); }
      else if (kind === 'buy' || kind === 'tune') { [660, 880, 1100, 1480].forEach((f, i) => blip(f, 0.16, 0.13, 'triangle', i * 0.05)); }
      else if (kind === 'pickup') { blip(880, 0.10, 0.16, 'square', 0, 1500); blip(1760, 0.14, 0.12, 'triangle', 0.05); }
      else if (kind === 'nitro') { hiss(0.32, 0.22, 900, 3200); blip(140, 0.3, 0.14, 'sawtooth', 0, 320); }
      else if (kind === 'knockdown') { hiss(0.22, 0.3, 1800, 300); blip(220, 0.22, 0.18, 'square', 0, 90); }
      else if (kind === 'wreck') { hiss(0.42, 0.34, 1200, 120); blip(160, 0.4, 0.2, 'sawtooth', 0, 48); }
      else if (kind === 'start') { blip(440, 0.1, 0.14, 'triangle'); blip(880, 0.2, 0.14, 'triangle', 0.085); }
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
      const prof = this._engProf();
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
        this.pop(gear > this._lastGear ? p.pop : (p.pop === 'sharp' ? 'sharp' : 'crisp'), (gear > this._lastGear ? 0.9 : 0.55) * (prof.popMul || 1));
      }
      this._lastGear = gear;
      const active = v.active === false ? 0.45 : 1;
      const cutting = t < this._cutUntil;
      const mix = this.finishMix ? 0.0 : 1;     // v22 (#24097) finish cinematic / A→B stage: engine fully out so the music leads loud & clean
      // ---- v11 REAL RECORDED ENGINE STEMS (Open-Grid CC BY 3.0) or EV INVERTER WHINE ----
      const st = this.stem, ev = this.ev;
      if (this._evMode && ev) {
        const ef = 150 + rpm * 920 + thr * 110 - (cutting ? 60 : 0);
        const bst = boost ? 1 : 0;
        ev.o1.frequency.setTargetAtTime(ef * 0.5, t, 0.04);
        ev.o2.frequency.setTargetAtTime(ef * 1.01, t, 0.04);
        ev.o3.frequency.setTargetAtTime(ef * 2.02 + bst * 420, t, 0.04);
        ev.bp.frequency.setTargetAtTime(700 + rpm * 2600 + bst * 1400, t, 0.05);
        ev.nbp.frequency.setTargetAtTime(1800 + rpm * 2600 + bst * 1600, t, 0.06);
        const evVol = (0.34 * (0.5 + 0.5 * thr) * (0.55 + 0.45 * rpm) * active + (bst ? 0.11 : 0)) * mix * (prof.evMul || 1);   // v25 (#24378): EV motor whine restored & present
        ev.out.gain.setTargetAtTime(evVol * (cutting ? 0.35 : 1), t, 0.04);
        e.out.gain.setTargetAtTime(0, t, 0.02);
        e.noiseGain.gain.setTargetAtTime(0, t, 0.02);
        if (st) st.out.gain.setTargetAtTime(0, t, 0.04);
      } else {
        if (ev) ev.out.gain.setTargetAtTime(0, t, 0.05);
        // lazy init: assets may have finished loading after setMode
        if (this.engType && this.engType !== 'synth' && this.engType !== 'f1' && st && st.type !== this.engType && this._stemBufs[this.engType]) this._setupStem(this.engType);
      }
      const stemActive = !!(st && st.bufs && this._stemNodes && !this._evMode);
      if (stemActive) {
        const rate = (0.86 + rpm * 0.30 + (boost ? 0.03 : 0)) * (prof.pitch || 1);
        const wsum = [0, 0, 0, 0];
        let tw = 0;
        for (let i = 0; i < 4; i++) { const w = Math.max(0, 1 - Math.abs(rpm - STEM_CENTERS[i]) / 0.40); wsum[i] = w; tw += w; }
        if (tw < 0.001) { wsum[1] = 1; tw = 1; }
        for (let i = 0; i < 4; i++) {
          const n = this._stemNodes[i]; if (!n) continue;
          n.src.playbackRate.setTargetAtTime(rate, t, 0.05);
          n.g.gain.setTargetAtTime(wsum[i] / tw, t, 0.05);
        }
        const sVol = (0.98 * (prof.stemMul || 1) * (0.5 + 0.5 * thr) * (0.55 + 0.45 * rpm) * active + (boost ? 0.10 : 0)) * mix;   // v25 (#24378): restored punchy engine presence
        st.out.gain.setTargetAtTime(sVol * (cutting ? 0.22 : 1), t, cutting ? 0.01 : 0.045);
      } else if (st && !this._evMode) st.out.gain.setTargetAtTime(0, t, 0.05);
      let vol = (p.vol * 0.98 * (prof.synthMul || 1) * (0.46 + 0.54 * thr) * (0.55 + 0.45 * rpm) * active + (boost ? 0.04 : 0)) * mix;   // v25 (#24378): restored volume
      if (cutting) vol *= 0.24;
      if (stemActive) vol *= 0.22;      // recorded stems carry the engine; the synth only adds low-end cohesion
      if (!this._evMode) {
        e.out.gain.setTargetAtTime(vol, t, cutting ? 0.008 : 0.045);
        e.noiseGain.gain.setTargetAtTime(p.noise * 0.62 * (prof.noiseMul || 1) * (0.35 + 0.65 * thr) * (0.5 + 0.5 * rpm) * active * (cutting ? 0.3 : 1) * mix * (stemActive ? 0.28 : 1), t, 0.045);
      }
      e.noiseLp.frequency.setTargetAtTime(180 + rpm * 420 + thr * 140, t, 0.06);

      // skid
      const skid = Math.max(0, Math.min(1, v.skid || 0));
      this.skid.gain.gain.setTargetAtTime(skid * p.skid.vol * mix, t, 0.045);
      if (this.skid.sample) this.skid.sample.gain.gain.setTargetAtTime(skid * p.skid.vol * mix * 0.95, t, 0.05);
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
      if (p.turbo && p.turbo.vol > 0 && !this._evMode) {
        this.turbo.gain.gain.setTargetAtTime(boost * p.turbo.vol * mix, t, 0.09);
        const tf = p.turbo.base + rpm * p.turbo.span + boost * 240;
        this.turbo.osc.frequency.setTargetAtTime(tf, t, 0.10);
        this.turbo.osc2.frequency.setTargetAtTime(tf * 2.01, t, 0.10);
        this.turbo.spoolBp.frequency.setTargetAtTime(1800 + rpm * 900 + boost * 1400, t, 0.10);
      } else {
        this.turbo.gain.gain.setTargetAtTime(0, t, 0.07);
      }
      if (this._wasBoost && boost < 0.2 && !this.finishMix && !this._evMode) {
        // v25 (#24378): turbo blow-off flutter — rally/turbo profiles bark a recorded BOV flutter on throttle lift
        if (prof.flutter && this._bovBuf) { try { this._playBuf(this._bovBuf, 0.55, 1.0); this._blowoffs++; } catch (e) {} }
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
    if (this._evMode) return;   // EVs have no exhaust pops
    try {
      if (this._popBuf) {
        this._playBuf(this._popBuf, Math.min(0.85, 0.45 + strength * 0.4), style === 'sharp' ? 1.3 : 0.95 + Math.random() * 0.15);
        if (style !== 'fat') return;
      }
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

  // ---------------------------------------------------------------------------
  // v30 — synthesized discipline-gimmick SFX (pure Web Audio, no external files; muted/volume respected)
  // ---------------------------------------------------------------------------
  // STREET near-miss: a light wind rush sweeping past + tiny rising sparkle chirp (cooldown-guarded)
  nearMissSfx(intensity = 0.6) {
    if (!this.ctx || this.muted) return false;
    const ctx = this.ctx, t0 = ctx.currentTime;
    if (this._nmSfxAt != null && t0 - this._nmSfxAt < 0.14) { this._nmSfxSkip = (this._nmSfxSkip || 0) + 1; return false; }
    this._nmSfxAt = t0; this._nmSfx = (this._nmSfx || 0) + 1;
    const v = Math.max(0, Math.min(1, Number(intensity) || 0));
    this._nmSfxLast = +v.toFixed(2);
    try {
      const src = ctx.createBufferSource(); src.buffer = this.noiseBuf;
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 1.15;
      bp.frequency.setValueAtTime(640, t0); bp.frequency.exponentialRampToValueAtTime(2450, t0 + 0.09); bp.frequency.exponentialRampToValueAtTime(760, t0 + 0.26);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.19 + 0.16 * v, t0 + 0.035); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.28);
      src.connect(bp); bp.connect(g); g.connect(this.master); src.start(t0, Math.random()); src.stop(t0 + 0.30);
      this.tone(1480 + 260 * v, 0.07, 0.06 + 0.04 * v, 'triangle', 0.0);
      this.tone(1980 + 320 * v, 0.09, 0.05 + 0.03 * v, 'triangle', 0.045);
      return true;
    } catch (e) { return false; }
  }
  // RALLY counter-steer charge tick: soft rising charge pulse while holding the slide (internal cooldown 0.22 s)
  counterChargeSfx(level = 0.5) {
    if (!this.ctx || this.muted) return false;
    const ctx = this.ctx, t0 = ctx.currentTime;
    if (this._csSfxAt != null && t0 - this._csSfxAt < 0.22) return false;
    this._csSfxAt = t0; this._csSfx = (this._csSfx || 0) + 1;
    const v = Math.max(0, Math.min(1, Number(level) || 0));
    try {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'triangle'; o.frequency.setValueAtTime(520 + 180 * v, t0); o.frequency.exponentialRampToValueAtTime(880 + 280 * v, t0 + 0.10);
      g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.055 + 0.03 * v, t0 + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.13);
      o.connect(g); g.connect(this.master); o.start(t0); o.stop(t0 + 0.15);
      const src = ctx.createBufferSource(); src.buffer = this.noiseBuf;
      const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 2400;
      const ng = ctx.createGain(); ng.gain.setValueAtTime(0.028 + 0.028 * v, t0); ng.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.08);
      src.connect(hp); hp.connect(ng); ng.connect(this.master); src.start(t0, Math.random()); src.stop(t0 + 0.10);
      return true;
    } catch (e) { return false; }
  }
  // F1 DRS zone entry chirp: clean cyan → magenta two-note blip (internal cooldown 0.5 s)
  drsZoneSfx() {
    if (!this.ctx || this.muted) return false;
    const ctx = this.ctx, t0 = ctx.currentTime;
    if (this._drsSfxAt != null && t0 - this._drsSfxAt < 0.5) return false;
    this._drsSfxAt = t0; this._drsSfx = (this._drsSfx || 0) + 1;
    try {
      this.tone(1175, 0.09, 0.10, 'triangle', 0.0);
      this.tone(1568, 0.14, 0.10, 'sine', 0.07);
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'sawtooth'; o.frequency.setValueAtTime(2349, t0 + 0.07);
      g.gain.setValueAtTime(0.0001, t0 + 0.07); g.gain.exponentialRampToValueAtTime(0.022, t0 + 0.09); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.19);
      o.connect(g); g.connect(this.master); o.start(t0 + 0.07); o.stop(t0 + 0.22);
      return true;
    } catch (e) { return false; }
  }

  countBeep() { if (this.vz('tick', 0.95, 0.92)) return; if (this._sfxBuf.beep) { this._playBuf(this._sfxBuf.beep, 0.9); return; } this.tone(680, 0.17, 0.36, 'square'); this.tone(340, 0.17, 0.18, 'sawtooth'); }
  goBeep() {
    if (this._sfxBuf.go) { this._playBuf(this._sfxBuf.go, 1.0); return; }
    this.tone(1320, 0.65, 0.40, 'square'); this.tone(660, 0.65, 0.24, 'sawtooth');
    this.tone(1760, 0.5, 0.18, 'triangle', 0.02);
  }
  lapBeep() { if (this._sfxBuf.lap) { this._playBuf(this._sfxBuf.lap, 0.8); return; } this.tone(990, 0.12, 0.26, 'triangle'); this.tone(1320, 0.2, 0.26, 'triangle', 0.11); }
  finishBeep() {
    // v22 (#23793) — celebratory CC0 finish fanfare: Blipforge prestige + confirm_chime sparkle layered over the finish sample
    const pres = this.vz('prestige', 0.92); this.vz('confirm_chime', 0.55, 1.08, 0.12);
    if (pres) return;
    if (this._sfxBuf.finish) { this._playBuf(this._sfxBuf.finish, 0.95); return; }
    [880, 1100, 1320, 1760].forEach((f, i) => this.tone(f, 0.24, 0.28, 'triangle', i * 0.13));
  }

  crash(intensity = 0.5) {
    this._crashes++;
    if (!this.ctx || this.muted) return;
    try {
      // v11: crisp recorded bump / smash samples (CC0 TurboCircuit) layered under the low thud
      // v22 (#23793) — heavy CC0 metal-impact thud layer (HoaKit impact) under every collision
      const impB = (this._v19Buf || {})['impact'] || (this._v19Buf || {})['impact2'];
      if (impB) this._playBuf(impB, Math.min(0.85, 0.32 + intensity * 0.46), 0.86 + Math.random() * 0.14);
      const recCrash = this._sfxBuf.crash0 && intensity > 0.55 ? this._sfxBuf['crash' + Math.floor(Math.random() * 3)] : null;
      if (recCrash) this._playBuf(recCrash, Math.min(0.95, 0.42 + intensity * 0.5), 0.92 + Math.random() * 0.18);
      else {
        const bump = intensity > 0.72 ? this._sfxBuf.hit : this._sfxBuf['bump' + (Math.floor(Math.random() * 3))];
        if (bump) this._playBuf(bump, Math.min(0.9, 0.45 + intensity * 0.5), 0.9 + Math.random() * 0.18);
      }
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
      uiSfx: this._uiSfx || 0, uiCount: this._uiCount || 0, uiLast: this._uiLast || null,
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
      skidSample: !!(this.skid && this.skid.sample), nitroSample: !!(this.nitro && this.nitro.sample),
      crashSamples: [0, 1, 2].filter((i) => !!this._sfxBuf['crash' + i]).length,
      turboGain: this.turbo ? +this.turbo.gain.gain.value.toFixed(3) : 0,
      turboFreq: this.turbo ? +this.turbo.osc.frequency.value.toFixed(0) : 0,
      windGain: this.wind ? +this.wind.gain.gain.value.toFixed(3) : 0,
      drsGain: this.drs ? +this.drs.gain.gain.value.toFixed(3) : 0,
      shiftCuts: this._shiftCuts,
      layers: e ? { rumble: +(e.o1.gain.gain.value).toFixed(2), sub: +(e.o5.gain.gain.value).toFixed(2), mid: +(e.o3.gain.gain.value).toFixed(2), punch: +(e.o4.gain.gain.value).toFixed(2), pulseBase: +e.pulse.gain.value.toFixed(2) } : null,
      pops: this._pops, chimes: this._chimes, crashes: this._crashes,
      carClass: this.carClass, finishMix: !!this.finishMix, nitroGain: this.nitro ? +this.nitro.gain.gain.value.toFixed(3) : 0,
      rivalGain: this.rival ? +this.rival.out.gain.value.toFixed(3) : 0, rivalUpdates: this._rivalUpdates, rivalDist: this._rivalDist,
      blowoffs: this._blowoffs, uiSfx: this._uiSfx,
      // v11 audio diagnostics
      engType: this.engType, evMode: !!this._evMode, engProfile: this._engProf().name,
      stemReady: !!this._stemAssetReady, stemType: this.stem ? this.stem.type : null, stemLayers: this._stemNodes ? this._stemNodes.length : 0,
      stemGain: this.stem ? +this.stem.out.gain.value.toFixed(3) : 0,
      stemLayerGains: this._stemNodes ? this._stemNodes.map((n) => +n.g.gain.value.toFixed(2)) : [],
      evGain: this.ev ? +this.ev.out.gain.value.toFixed(3) : 0,
      sfxReady: !!this._sfxReady, sfxCount: Object.keys(this._sfxBuf).length,
      nmSfx: this._nmSfx || 0, nmSfxSkip: this._nmSfxSkip || 0, nmSfxLast: this._nmSfxLast || 0, csSfx: this._csSfx || 0, drsSfx: this._drsSfx || 0,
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
