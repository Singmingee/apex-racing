// Web Audio synthesised engine / skid / boost / beeps. No external files.
const ENGINE_PARAMS = {
  drift: { f0: 40, span: 225, cut0: 380, cut1: 1500, vol: 0.075, noiseBand: 1300, noiseQ: 2.6 },
  street: { f0: 46, span: 250, cut0: 420, cut1: 1700, vol: 0.07, noiseBand: 1700, noiseQ: 3.0 },
  f1: { f0: 108, span: 560, cut0: 900, cut1: 3400, vol: 0.06, noiseBand: 2300, noiseQ: 3.4 },
};

export class RaceAudio {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.eng = null;
    this.skid = null;
    this.wind = null;
    this.mode = null;
    this.muted = false;
    try { this.muted = localStorage.getItem('apex.muted') === '1'; } catch (e) {}
  }

  unlock() {
    try {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        const ctx = new AC();
        this.ctx = ctx;
        this.master = ctx.createGain();
        this.master.gain.value = this.muted ? 0 : 0.85;
        this.master.connect(ctx.destination);

        // noise buffer (2s white noise)
        const buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
        this.noiseBuf = buf;

        // ---- engine ----
        const eng = {};
        eng.out = ctx.createGain(); eng.out.gain.value = 0;
        eng.filter = ctx.createBiquadFilter(); eng.filter.type = 'lowpass'; eng.filter.frequency.value = 600; eng.filter.Q.value = 1.2;
        eng.filter.connect(eng.out); eng.out.connect(this.master);
        eng.osc1 = ctx.createOscillator(); eng.osc1.type = 'sawtooth';
        eng.g1 = ctx.createGain(); eng.g1.gain.value = 0.42;
        eng.osc1.connect(eng.g1); eng.g1.connect(eng.filter);
        eng.osc2 = ctx.createOscillator(); eng.osc2.type = 'square';
        eng.g2 = ctx.createGain(); eng.g2.gain.value = 0.3;
        eng.osc2.connect(eng.g2); eng.g2.connect(eng.filter);
        eng.osc3 = ctx.createOscillator(); eng.osc3.type = 'sine';
        eng.g3 = ctx.createGain(); eng.g3.gain.value = 0.55;
        eng.osc3.connect(eng.g3); eng.g3.connect(eng.out); // sub rumble, bypass filter
        eng.osc1.frequency.value = 50; eng.osc2.frequency.value = 25; eng.osc3.frequency.value = 25;
        eng.osc1.start(); eng.osc2.start(); eng.osc3.start();
        eng.on = false;
        this.eng = eng;

        // ---- skid (bandpass noise) ----
        const sk = {};
        sk.src = ctx.createBufferSource(); sk.src.buffer = buf; sk.src.loop = true;
        sk.bp = ctx.createBiquadFilter(); sk.bp.type = 'bandpass'; sk.bp.frequency.value = 1600; sk.bp.Q.value = 3;
        sk.gain = ctx.createGain(); sk.gain.gain.value = 0;
        sk.src.connect(sk.bp); sk.bp.connect(sk.gain); sk.gain.connect(this.master);
        sk.src.start();
        this.skid = sk;

        // ---- boost wind (highpass noise) ----
        const wd = {};
        wd.src = ctx.createBufferSource(); wd.src.buffer = buf; wd.src.loop = true;
        wd.hp = ctx.createBiquadFilter(); wd.hp.type = 'highpass'; wd.hp.frequency.value = 900;
        wd.gain = ctx.createGain(); wd.gain.gain.value = 0;
        wd.src.connect(wd.hp); wd.hp.connect(wd.gain); wd.gain.connect(this.master);
        wd.src.start();
        this.wind = wd;
      }
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    } catch (e) { /* audio is best-effort */ }
  }

  setMuted(m) {
    this.muted = !!m;
    try { localStorage.setItem('apex.muted', this.muted ? '1' : '0'); } catch (e) {}
    if (this.master && this.ctx) this.master.gain.setTargetAtTime(this.muted ? 0 : 0.85, this.ctx.currentTime, 0.03);
  }

  setMode(mode) {
    this.mode = mode;
    const p = ENGINE_PARAMS[mode] || ENGINE_PARAMS.drift;
    if (this.skid && this.ctx) {
      this.skid.bp.frequency.setTargetAtTime(p.noiseBand, this.ctx.currentTime, 0.05);
      this.skid.bp.Q.setTargetAtTime(p.noiseQ, this.ctx.currentTime, 0.05);
    }
  }

  engineOn(on) {
    if (!this.eng || !this.ctx) return;
    this.eng.on = !!on;
    if (!on) {
      this.eng.out.gain.setTargetAtTime(0, this.ctx.currentTime, 0.08);
      this.skid.gain.setTargetAtTime(0, this.ctx.currentTime, 0.08);
      this.wind.gain.setTargetAtTime(0, this.ctx.currentTime, 0.08);
    }
  }

  // rpm 0..1, throttle 0..1, skid 0..1, boost 0..1, active bool
  update(v) {
    if (!this.ctx || !this.eng || !this.eng.on) return;
    try {
      const p = ENGINE_PARAMS[this.mode] || ENGINE_PARAMS.drift;
      const t = this.ctx.currentTime;
      const rpm = Math.max(0, Math.min(1, v.rpm));
      const thr = Math.max(0, Math.min(1, v.throttle));
      const f = p.f0 + rpm * p.span + thr * 14;
      this.eng.osc1.frequency.setTargetAtTime(f, t, 0.035);
      this.eng.osc2.frequency.setTargetAtTime(f * 0.5, t, 0.035);
      this.eng.osc3.frequency.setTargetAtTime(f * 0.25, t, 0.035);
      this.eng.filter.frequency.setTargetAtTime(p.cut0 + rpm * (p.cut1 - p.cut0) + thr * 350, t, 0.05);
      const vol = p.vol * (0.55 + 0.45 * thr + 0.25 * rpm) * (v.active ? 1 : 0.45) + (v.boost ? 0.025 : 0);
      this.eng.out.gain.setTargetAtTime(vol, t, 0.05);
      this.skid.gain.setTargetAtTime(Math.max(0, Math.min(1, v.skid || 0)) * 0.24, t, 0.05);
      this.wind.gain.setTargetAtTime(Math.max(0, Math.min(1, v.boost || 0)) * 0.22, t, 0.06);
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

  countBeep() { this.tone(640, 0.16, 0.24, 'square'); }
  goBeep() { this.tone(1320, 0.6, 0.26, 'square'); this.tone(660, 0.6, 0.12, 'sawtooth'); }
  lapBeep() { this.tone(990, 0.12, 0.16, 'triangle'); this.tone(1320, 0.2, 0.16, 'triangle', 0.11); }
  finishBeep() { [880, 1100, 1320, 1760].forEach((f, i) => this.tone(f, 0.22, 0.18, 'triangle', i * 0.13)); }
  crash(intensity = 0.5) {
    if (!this.ctx || this.muted) return;
    try {
      const ctx = this.ctx, t0 = ctx.currentTime;
      const src = ctx.createBufferSource(); src.buffer = this.noiseBuf;
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 320;
      const g = ctx.createGain();
      g.gain.setValueAtTime(Math.min(0.5, 0.15 + intensity * 0.35), t0);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.28);
      src.connect(lp); lp.connect(g); g.connect(this.master);
      src.start(t0, Math.random()); src.stop(t0 + 0.3);
    } catch (e) {}
  }
}
