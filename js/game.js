// APEX RACING — main game loop, physics, AI, HUD, input
import * as THREE from '../vendor/three.module.min.js';
import { TRACK_DEFS, buildTrack, DEFAULT_MAP } from './tracks.js?v=9';
import { buildWorld } from './world.js?v=9';
import { buildCar, disposeCarModel, initCarEnvironment } from './car.js?v=9';
import { RaceAudio } from './audio.js?v=9';
import { clamp, lerp, damp, wrapAngle, wrapDelta, mod, fmtTime, makeCanvas, smoothstep } from './util.js?v=9';
import * as garage from './garage.js?v=9';
import { createShowroom } from './showroom.js?v=9';
import { BgmPlayer } from './bgm.js?v=9';
import * as cloud from './cloud.js?v=9';
import * as mp from './multiplayer.js?v=9';
import * as admin from './admin.js?v=9';
import * as mail from './mail.js?v=9';
import * as career from './career.js?v=9';
import * as pad from './pad.js?v=9';

const $ = (id) => document.getElementById(id);
const IS_AUTOMATED = (typeof navigator !== 'undefined') && navigator.webdriver === true;

// ---------------------------------------------------------------------------
// Mode configuration
// ---------------------------------------------------------------------------
const MODES = {
  drift: {
    key: 'drift', title: 'DRIFT', sub: 'NIGHT PASS', carKind: 'drift', map: 'touge',
    carColor: 0xff8a1e, carAccent: 0x111318, gauge: 'boost', laps: 3, defaultCam: 'bumper',
    fovBase: 60, fovRange: 26, chaseFov: 62,
    camBumper: { h: 0.56, z: 1.72 },
    camHood: { h: 1.02, z: 0.50, lookY: 0.68 },
    camChase: { h: 2.5, dist: 6.6, lookAhead: 5.5 },
    camFar: { h: 3.9, dist: 10.8, lookAhead: 6.4 },
    phys: {
      maxSpeed: 62, boostMul: 1.14, boostAccel: 1.7, accel: 15, brake: 26, revMax: 13,
      grip: 8.5, driftGrip: 1.45, steerRate: 2.55, steerFalloff: 0.024, driftYawMul: 1.42,
      alignDrift: 1.05, alignGrip: 3.6, driftMinSpeed: 7, gearCount: 6, driftScrub: 0.5,
      boostDrain: 0.24, gaugeStart: 0.42, gaugeRegen: 0.03, driftGaugeRate: 0.085,
    },
    // direct DRIFT mode stays solo (count 0); season stages set their own aiCount
    ai: {
      count: 0, aLat: 28, brake: 19, vmax: 58, accel: 12.5, lineAmount: 0.85, drsMul: 1.0,
      colors: [0x22c6e8, 0xa05cff, 0xf2f4f8], accents: [0x101318, 0x101318, 0x101318],
      names: ['KAGE', 'RONIN', 'ONYX'],
    },
  },
  f1: {
    key: 'f1', title: 'F1', sub: 'GRAND PRIX', carKind: 'f1', map: 'apexgp',
    carColor: 0xd81f2a, carAccent: 0xf2f4f8, gauge: 'drs', laps: 3, defaultCam: 'chase',
    fovBase: 58, fovRange: 30, chaseFov: 60,
    camBumper: { h: 0.62, z: 1.9 },
    camHood: { h: 1.30, z: -0.78, lookY: 0.92 },
    camChase: { h: 2.15, dist: 6.2, lookAhead: 6.0 },
    camFar: { h: 3.5, dist: 10.2, lookAhead: 6.6 },
    phys: {
      maxSpeed: 95, boostMul: 1.10, boostAccel: 1.75, accel: 23, brake: 34, revMax: 14,
      grip: 16, driftGrip: 5.5, steerRate: 2.75, steerFalloff: 0.022, driftYawMul: 1.16,
      alignDrift: 2.2, alignGrip: 5.5, driftMinSpeed: 9, gearCount: 8, driftScrub: 0.4,
      boostDrain: 0.16, gaugeStart: 1.0, gaugeRegen: 0.10, driftGaugeRate: 0.03,
    },
    ai: {
      count: 3, aLat: 46, brake: 25, vmax: 87, accel: 15.5, lineAmount: 0.85, drsMul: 1.085,
      colors: [0x1f6fe0, 0xeef1f6, 0x18c37d], accents: [0xffd23a, 0xff2f45, 0x101318],
      names: ['VEGA', 'ORION', 'KITE'],
    },
  },
  street: {
    key: 'street', title: 'STREET', sub: 'DUSK RING', carKind: 'coupe', map: 'rain',
    carColor: 0x1fb9dd, carAccent: 0x0f1320, gauge: 'boost', laps: 3, defaultCam: 'chase',
    fovBase: 60, fovRange: 26, chaseFov: 62,
    camBumper: { h: 0.56, z: 1.75 },
    camHood: { h: 1.0, z: 0.45, lookY: 0.70 },
    camChase: { h: 2.45, dist: 6.5, lookAhead: 5.5 },
    camFar: { h: 3.8, dist: 10.5, lookAhead: 6.2 },
    phys: {
      maxSpeed: 70, boostMul: 1.12, boostAccel: 1.7, accel: 17, brake: 29, revMax: 13,
      grip: 10.5, driftGrip: 2.9, steerRate: 2.6, steerFalloff: 0.023, driftYawMul: 1.28,
      alignDrift: 1.6, alignGrip: 4.4, driftMinSpeed: 8, gearCount: 6, driftScrub: 0.45,
      boostDrain: 0.26, gaugeStart: 0.5, gaugeRegen: 0.05, driftGaugeRate: 0.06,
    },
    ai: {
      count: 3, aLat: 35, brake: 22, vmax: 64.5, accel: 13.5, lineAmount: 0.8, drsMul: 1.0,
      colors: [0x8a4fff, 0xffd23a, 0xff4f8a], accents: [0x101318, 0x101318, 0x101318],
      names: ['NOVA', 'RIVET', 'ECHO'],
    },
  },
};

const DEFAULT_CAR_STATS = { topSpeed: 1, accel: 1, grip: 1, boostPower: 1, brake: 1, rev: 1, steer: 1, boostDrain: 1, gaugeRegen: 1, pr: 0 };

// ---------------------------------------------------------------------------
// Globals
// ---------------------------------------------------------------------------
let renderer, scene, camera, clockLast = 0;
let world = null, track = null, curMode = null;
let playerCar = null, aiCars = [];
let showroom = null; // 3D showroom (home / garage / tuning backdrop)
let R = null; // active race state
let demo = null; // title attract state
let attractReady = false;
let audio = null;
const APP_VERSION = 9; // keep in sync with version.json (update banner compares the server's version.json against this)
let bgm = null; // 27-track BGM player (home / race / finish playlists)
let qaFreezeRender = false; // QA hook: freeze rendering only (logic keeps running) for multi-page screenshots
let qaSlowmo = 1;           // QA hook: scale the showroom animation clock for mid-transition frame captures
const multiUI = { open: false, mode: 'drift', isPublic: true, inRoom: false }; // multiplayer modal state
const state = { screen: 'home', paused: false, autoPaused: false };
let frontTitleOpen = false;
const camLookCur = new THREE.Vector3();
let fxCanvas, fxCtx, fxDpr = 1;
let smokePool = [];
let sparkPool = [];
let sparkTex = null;
const tmpP = {}, tmpN = {}, tmpP2 = {};
let bumperPool = null;

const records = {
  data: {},
  load() { try { this.data = JSON.parse(localStorage.getItem('apex.records.v1') || '{}') || {}; } catch (e) { this.data = {}; } },
  save() { try { localStorage.setItem('apex.records.v1', JSON.stringify(this.data)); } catch (e) {} },
  get(path) { const [m, k] = path.split('.'); return this.data[m] ? this.data[m][k] : undefined; },
  setBestLap(mode, t) {
    if (!t || !isFinite(t)) return false;
    const cur = this.get(mode + '.lap');
    if (!cur || t < cur) { this.data[mode] = this.data[mode] || {}; this.data[mode].lap = t; return true; }
    return false;
  },
  setBestScore(mode, s) {
    const cur = this.get(mode + '.score') || 0;
    if (s > cur) { this.data[mode] = this.data[mode] || {}; this.data[mode].score = Math.round(s); return true; }
    return false;
  },
  setBestRank(mode, rank) {
    const cur = this.get(mode + '.rank');
    if (!cur || rank < cur) { this.data[mode] = this.data[mode] || {}; this.data[mode].rank = rank; return true; }
    return false;
  },
  setBestTotal(mode, t) {
    const cur = this.get(mode + '.total');
    if (!cur || t < cur) { this.data[mode] = this.data[mode] || {}; this.data[mode].total = t; return true; }
    return false;
  },
  // cloud restore (validated + saved)
  replace(data) {
    const out = {};
    for (const m of ['drift', 'f1', 'street']) {
      const s = data && data[m];
      if (!s || typeof s !== 'object') continue;
      out[m] = {};
      for (const k of ['lap', 'score', 'rank', 'total']) if (Number.isFinite(Number(s[k]))) out[m][k] = Number(s[k]);
    }
    this.data = out;
    this.save();
  },
};

// ---------------------------------------------------------------------------
// Input state
// ---------------------------------------------------------------------------
const keys = new Set();
const GAME_CODES = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'ShiftLeft', 'ShiftRight', 'KeyC', 'KeyR', 'Escape', 'KeyM']);
const activePointers = new Map(); // pointerId -> action key
const touchState = { left: false, right: false, accel: false, brake: false, drift: false, boost: false };
let touchCapable = false, kbMode = false, touchUserToggle = null; // null = auto, false = forced off, true = forced on

const isPhoneSized = () => window.innerWidth < 960 && window.innerHeight < 520;

function refreshTouchState() {
  for (const k of Object.keys(touchState)) touchState[k] = false;
  for (const k of activePointers.values()) if (k in touchState) touchState[k] = true;
}

function wantsTouchUI() {
  if (touchUserToggle === true) return true;
  if (touchUserToggle === false) return false;
  if (kbMode) return false;
  return touchCapable || isPhoneSized();
}

function applyTouchUI() {
  const show = wantsTouchUI();
  document.body.classList.toggle('is-touch', show);
  document.body.classList.toggle('touch-off', !show);
  const racing = state.screen === 'race' && R && R.phase !== 'finished';
  $('touch').classList.toggle('hidden', !(show && racing));
  $('btnTouchToggle').classList.toggle('off', !show);
}

function setKeyboardMode(on) {
  if (kbMode === on) return;
  kbMode = on;
  document.body.classList.toggle('kb-active', on);
  if (on && activePointers.size) { activePointers.clear(); document.querySelectorAll('.tbtn.pressed').forEach((b) => b.classList.remove('pressed')); refreshTouchState(); }
  applyTouchUI();
}

function readInput() {
  // optional APEX PAD smartphone controller (WebRTC / Firebase fallback) — merged only while connected
  const pi = pad.getInput();
  const L = keys.has('KeyA') || keys.has('ArrowLeft') || touchState.left;
  const Rt = keys.has('KeyD') || keys.has('ArrowRight') || touchState.right;
  // Auto-throttle: the car accelerates by itself after GO. Holding brake cuts throttle,
  // brakes hard, and once stopped keeps rolling into reverse until released.
  const down = keys.has('KeyS') || keys.has('ArrowDown') || touchState.brake || !!(pi && pi.brake);
  let steer = (Rt ? 1 : 0) - (L ? 1 : 0);
  if (pi && Math.abs(pi.steer) > 0.04) steer = pi.steer;
  return {
    steer,
    throttle: down ? 0 : 1,
    brake: down ? 1 : 0,
    drift: keys.has('Space') || touchState.drift || !!(pi && pi.drift),
    boost: keys.has('ShiftLeft') || keys.has('ShiftRight') || touchState.boost || !!(pi && pi.boost),
  };
}

function onKeyDown(e) {
  const code = e.code;
  audio && audio.unlock();
  if (frontTitleOpen) {
    if (code === 'Enter' || code === 'Space' || code === 'NumpadEnter') {
      e.preventDefault();
      if (code === 'Space') keys.delete('Space');
      enterFromTitle();
      return;
    }
  }
  // v9 results 3-step flow: Enter / Space advances [계속하기 ▶]
  const resEl = $('results');
  if (resEl && !resEl.classList.contains('hidden') && resEl.classList.contains('res-v9')) {
    if (code === 'Enter' || code === 'Space' || code === 'NumpadEnter') {
      e.preventDefault();
      if (code === 'Space') keys.delete('Space');
      advanceResults();
      return;
    }
  }
  if (GAME_CODES.has(code)) {
    if (code === 'ArrowUp' || code === 'ArrowDown' || code === 'ArrowLeft' || code === 'ArrowRight' || code === 'Space') e.preventDefault();
    if (touchCapable) setKeyboardMode(true);
  }
  if (e.repeat) return;
  if (code === 'KeyC') { toggleCamera(); return; }
  if (code === 'KeyR') { resetToTrack(); return; }
  if (code === 'Escape') {
    if (!$('settings').classList.contains('hidden')) { closeSettings(); return; }
    togglePause(); return;
  }
  if (!$('shop').classList.contains('hidden')) {
    if (code === 'ArrowLeft') { e.preventDefault(); unlockAudioLite(); shopStep(-1); return; }
    if (code === 'ArrowRight') { e.preventDefault(); unlockAudioLite(); shopStep(1); return; }
    if (code === 'Escape') { closeShop(); return; }
  }
  if (code === 'KeyM') { toggleMute(); return; }
  keys.add(code);
}

function onKeyUp(e) {
  keys.delete(e.code);
}

function bindTouchButtons() {
  document.querySelectorAll('.tbtn').forEach((btn) => {
    const k = btn.dataset.k;
    btn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      audio && audio.unlock();
      if (touchCapable) setKeyboardMode(false);
      try { btn.setPointerCapture(e.pointerId); } catch (err) {}
      activePointers.set(e.pointerId, k);
      btn.classList.add('pressed');
      refreshTouchState();
    });
    const up = (e) => {
      if (activePointers.get(e.pointerId) === k) {
        activePointers.delete(e.pointerId);
        btn.classList.remove('pressed');
        refreshTouchState();
      }
    };
    btn.addEventListener('pointerup', up);
    btn.addEventListener('pointercancel', up);
    btn.addEventListener('lostpointercapture', up);
    btn.addEventListener('contextmenu', (e) => e.preventDefault());
  });
}

// ---------------------------------------------------------------------------
// Records / title DOM
// ---------------------------------------------------------------------------
function refreshTitleRecords() {
  document.querySelectorAll('[data-best]').forEach((el) => {
    const path = el.dataset.best;
    const v = records.get(path);
    if (path.endsWith('.lap')) el.textContent = v ? fmtTime(v) : '-:--.---';
    else if (path.endsWith('.score')) el.textContent = v ? Math.round(v).toLocaleString('en-US') : '0';
    else if (path.endsWith('.rank')) el.textContent = v ? `${v}위` : '-';
    else el.textContent = v || '-';
  });
  refreshHomeBest();
}

// home hub: DRIVER badge summary (fastest lap of any mode + best drift score)
function refreshHomeBest() {
  const lapEl = $('homeBestLap'), driftEl = $('homeBestDrift');
  if (!lapEl || !driftEl) return;
  let best = null;
  for (const m of ['drift', 'f1', 'street']) {
    const v = records.get(m + '.lap');
    if (v && (!best || v < best)) best = v;
  }
  lapEl.textContent = best ? fmtTime(best) : '-:--.---';
  driftEl.textContent = Math.round(records.get('drift.score') || 0).toLocaleString('en-US');
}

// home hub toast (e.g. SOON tile → "GARAGE · 곧 오픈!")
let homeToastTimeout = null;
function showHomeToast(html) {
  const el = $('homeToast'); if (!el) return;
  el.innerHTML = html;
  el.classList.add('show');
  clearTimeout(homeToastTimeout);
  homeToastTimeout = setTimeout(() => el.classList.remove('show'), 1600);
}

// settings sheet (home hub top bar ⚙)
function updateSettingsUI() {
  const muted = audio ? audio.muted : false;
  const s = $('setSound'); if (s) s.textContent = `사운드 · ${muted ? 'OFF' : 'ON'}`;
  const t = $('setTouch'); if (t) t.textContent = `터치 컨트롤 · ${touchUserToggle === null ? '자동' : touchUserToggle ? '켜짐' : '꺼짐'}`;
  const volEl = $('setBgmVol'), volVal = $('setBgmVal');
  if (volEl && bgm) {
    const v = Math.round(bgm.getUserVolume() * 100);
    volEl.value = String(v);
    if (volVal) volVal.textContent = v + '%';
  }
}
function openSettings() {
  updateSettingsUI();
  $('settings').classList.remove('hidden');
}
function closeSettings() {
  $('settings').classList.add('hidden');
  applyTouchUI();
}
function cycleTouchSetting() {
  touchUserToggle = touchUserToggle === null ? true : touchUserToggle === true ? false : null;
  updateSettingsUI();
  applyTouchUI();
}

// ---------------------------------------------------------------------------
// Audio, mute, camera, pause
// ---------------------------------------------------------------------------
function unlockAudioLite() { if (audio) audio.unlock(); if (bgm) bgm.unlock(); }
function toggleMute() {
  if (!audio) return;
  audio.unlock();
  audio.setMuted(!audio.muted);
  if (bgm) { bgm.unlock(); bgm.setMuted(audio.muted); }
  updateMuteButtons();
}
function sndIconSVG(muted, size = 15) {
  return muted
    ? `<svg class="snd-ico" viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true"><path d="M4 9.4 H8 L13 5.4 V18.6 L8 14.6 H4 Z"/><path class="snd-w" d="M16.4 9.2 L21 14.8 M21 9.2 L16.4 14.8"/></svg>`
    : `<svg class="snd-ico" viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true"><path d="M4 9.4 H8 L13 5.4 V18.6 L8 14.6 H4 Z"/><path class="snd-w" d="M16.2 9.2 a4.4 4.4 0 0 1 0 5.6 M18.8 6.6 a8.2 8.2 0 0 1 0 10.8"/></svg>`;
}
// Speaker icon + explicit ON/OFF label so the mute state is unmistakable (user feedback: "아이콘이 켜져 있는지 꺼져 있는지 모호")
function paintSndButton(el, muted, label) {
  if (!el) return;
  el.classList.add('snd-btn');
  el.classList.toggle('snd-on', !muted);
  el.classList.toggle('snd-off', muted);
  el.classList.toggle('off', muted);
  el.innerHTML = `${sndIconSVG(muted, 16)}<span class="snd-lbl">${label != null ? label : (muted ? 'OFF' : 'ON')}</span>`;
  el.setAttribute('aria-label', muted ? '소리 켜기' : '소리 끄기');
  el.title = muted ? '소리 켜기 (M)' : '소리 끄기 (M)';
}
function updateMuteButtons() {
  const muted = audio ? audio.muted : false;
  paintSndButton($('btnMute'), muted, muted ? 'OFF' : 'ON');
  paintSndButton($('homeMute'), muted, muted ? 'OFF' : 'ON');
  const tm = $('titleMute'); if (tm) { tm.textContent = muted ? '소리 OFF' : '소리 ON'; tm.classList.toggle('off', muted); }
  const pm = $('pauseMute'); if (pm) { pm.textContent = muted ? '소리 OFF' : '소리 ON'; pm.classList.toggle('off', muted); }
  updateSettingsUI();
}
const CAM_ORDER = ['bumper', 'hood', 'chase', 'far'];
const CAM_INFO = {
  bumper: { big: 'BUMPER CAM', sub: '범퍼 시점 · 56cm' },
  hood: { big: 'HOOD CAM', sub: '보닛 · 콕핏 시점' },
  chase: { big: 'CHASE CAM', sub: '체이스 시점' },
  far: { big: 'FAR CAM', sub: '원거리 시점' },
};
function updateCamButton(race) {
  const el = $('btnCam'); if (!el) return;
  const mode = (race || R) ? (race || R).camMode : 'chase';
  const idx = Math.max(0, CAM_ORDER.indexOf(mode));
  el.dataset.cam = CAM_ORDER[idx];
  el.classList.toggle('active', CAM_ORDER[idx] === 'bumper');
  el.setAttribute('aria-label', `시점 전환: ${CAM_INFO[CAM_ORDER[idx]].big}`);
  const lbl = $('btnCamLabel'); if (lbl) lbl.textContent = CAM_ORDER[idx].toUpperCase();
  const pips = $('camPips');
  if (pips) for (let i = 0; i < pips.children.length; i++) pips.children[i].classList.toggle('on', i === idx);
}
function toggleCamera() {
  if (state.screen !== 'race' || !R || R.phase === 'finished') return;
  const cur = CAM_ORDER.indexOf(R.camMode);
  R.camMode = CAM_ORDER[(cur + 1) % CAM_ORDER.length];
  const info = CAM_INFO[R.camMode];
  showToast(info.big, info.sub, '', 0.95);
  updateCamButton(R);
}

function setPaused(p, auto) {
  if (state.screen !== 'race' || !R || R.phase === 'finished') return;
  if (state.paused === p) return;
  state.paused = p;
  if (!auto) state.autoPaused = false;
  $('pause').classList.toggle('hidden', !p || auto);
  if (!auto) $('pauseMute').textContent = audio && audio.muted ? '소리 OFF' : '소리 ON';
  keys.clear();
  if (p) {
    activePointers.clear(); document.querySelectorAll('.tbtn.pressed').forEach((b) => b.classList.remove('pressed')); refreshTouchState();
    if (audio) audio.stopRace();
  } else if (audio && state.screen === 'race' && R && R.phase !== 'finished') {
    audio.setMode(R.mode);
    audio.engineOn(true);
  }
}
function togglePause() {
  if (state.screen !== 'race' || !R) return;
  if (R.phase === 'finished') return;
  if (state.autoPaused) return;
  setPaused(!state.paused);
}

// ---------------------------------------------------------------------------
// Toast / countdown lights
// ---------------------------------------------------------------------------
let toastTimeout = null;
function showToast(big, small, cls, dur) {
  const el = $('hudToast');
  el.innerHTML = `${big}${small ? `<small>${small}</small>` : ''}`;
  el.className = 'toast show' + (cls ? ' ' + cls : '');
  clearTimeout(toastTimeout);
  toastTimeout = setTimeout(() => { el.classList.remove('show'); }, (dur || 1.6) * 1000);
}

// ---------------------------------------------------------------------------
// Scene / renderer setup
// ---------------------------------------------------------------------------
function initGL() {
  const glCanvas = $('gl');
  renderer = new THREE.WebGLRenderer({ canvas: glCanvas, antialias: (window.devicePixelRatio || 1) < 1.6, powerPreference: 'high-performance', alpha: false, stencil: false });
  renderer.setClearColor(0x060810, 1);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  initCarEnvironment(renderer);
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(60, 1, 0.1, 1500);
  camera.position.set(0, 3, -10);
  camLookCur.set(0, 1, 0);
  fxCanvas = $('fx');
  fxCtx = fxCanvas.getContext('2d');
  // headlight pool shown in bumper view (the car mesh itself is hidden there)
  const poolCan = makeCanvas(128, 128, (c) => {
    const g = c.createRadialGradient(64, 64, 2, 64, 64, 64);
    g.addColorStop(0, 'rgba(255,244,214,0.9)'); g.addColorStop(0.45, 'rgba(255,236,190,0.3)'); g.addColorStop(1, 'rgba(255,236,190,0)');
    c.fillStyle = g; c.fillRect(0, 0, 128, 128);
  });
  const poolT = new THREE.CanvasTexture(poolCan);
  poolT.colorSpace = THREE.SRGBColorSpace;
  const poolG = new THREE.PlaneGeometry(1, 1); poolG.rotateX(-Math.PI / 2);
  bumperPool = new THREE.Mesh(poolG, new THREE.MeshBasicMaterial({ map: poolT, color: 0xffeecc, transparent: true, opacity: 0.32, depthWrite: false, blending: THREE.AdditiveBlending }));
  bumperPool.visible = false;
  bumperPool.frustumCulled = false;
  scene.add(bumperPool);
  audio = new RaceAudio();
  bgm = new BgmPlayer();
  bgm.setMuted(audio.muted);
  records.load();
  updateMuteButtons();
  // 3D showroom shares this single WebGLRenderer / canvas (one WebGL context for iOS Safari)
  try {
    showroom = createShowroom(renderer);
    showroom.resize(window.innerWidth, window.innerHeight);
    const gc = $('gl');
    if (gc) {
      gc.style.touchAction = 'none';
      // WebGL context loss recovery: allow restore; on real devices reload cleanly (progress is saved in localStorage).
      gc.addEventListener('webglcontextlost', (e) => {
        if (e && e.preventDefault) e.preventDefault();
        // headless automated QA keeps running after a software-GL context restore (real devices reload below); silence post-restore link noise
        if (IS_AUTOMATED && renderer && renderer.debug) renderer.debug.checkShaderErrors = false;
      }, false);
      gc.addEventListener('webglcontextrestored', () => {
        if (IS_AUTOMATED) { if (renderer && renderer.debug) renderer.debug.checkShaderErrors = false; return; }
        try { location.reload(); } catch (err) {}
      }, false);
      gc.addEventListener('pointerdown', (e) => {
        if (state.screen !== 'home' || !showroom) return;
        showroom.dragStart(e.clientX, e.clientY);
        try { gc.setPointerCapture(e.pointerId); } catch (err) {}
      });
      gc.addEventListener('pointermove', (e) => {
        if (state.screen !== 'home' || !showroom) return;
        showroom.dragMove(e.clientX, e.clientY);
      });
      const endDrag = () => { if (showroom) showroom.dragEnd(); };
      gc.addEventListener('pointerup', endDrag);
      gc.addEventListener('pointercancel', endDrag);
      gc.addEventListener('contextmenu', (e) => e.preventDefault());
      // mouse wheel / trackpad scroll gently turns the turntable (same soft feel as drag)
      gc.addEventListener('wheel', (e) => {
        if (state.screen !== 'home' || !showroom) return;
        e.preventDefault();
        const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY * 0.65;
        showroom.dragWheel(d);
      }, { passive: false });
    }
  } catch (e) { showroom = null; }
}

let maxDpr = 1.5;
let dpr = 1.5;
function detectEnv() {
  touchCapable = (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) || (navigator.maxTouchPoints || 0) > 0 || 'ontouchstart' in window;
  maxDpr = touchCapable || isPhoneSized() ? 1.25 : 1.5;
  dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
}
function onResize() {
  if (!renderer) return;
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setPixelRatio(dpr);
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  fxDpr = Math.min(window.devicePixelRatio || 1, 1.25);
  fxCanvas.width = Math.round(w * fxDpr);
  fxCanvas.height = Math.round(h * fxDpr);
  if (showroom) showroom.resize(w, h);
  updateShowroomShift();
  applyTouchUI();
}

let fpsAcc = 0, fpsFrames = 0;
function adaptQuality(dt) {
  if (IS_AUTOMATED) return;
  fpsAcc += dt; fpsFrames++;
  if (fpsAcc < 1.6) return;
  const avg = fpsAcc / fpsFrames;
  fpsAcc = 0; fpsFrames = 0;
  let next = dpr;
  if (avg > 0.032 && dpr > 0.68) next = Math.max(0.68, dpr * 0.84);
  else if (avg < 0.0165 && dpr < maxDpr) next = Math.min(maxDpr, dpr * 1.08);
  if (Math.abs(next - dpr) > 0.01) {
    dpr = next;
    renderer.setPixelRatio(dpr);
    renderer.setSize(window.innerWidth, window.innerHeight, false);
  }
}

// ---------------------------------------------------------------------------
// Mode building
// ---------------------------------------------------------------------------
function buildMode(mode, opts = {}) {
  if (world) { world.dispose(); world = null; }
  if (playerCar) { disposeCar(playerCar); playerCar = null; }
  for (const c of aiCars) disposeCar(c);
  aiCars = [];
  curMode = mode;
  const mapId = opts.mapId || MODES[mode].map || DEFAULT_MAP[mode] || 'touge';
  track = buildTrack(TRACK_DEFS[mapId] || TRACK_DEFS.touge);
  world = buildWorld(scene, track, mode, { theme: track.theme });
  const cfg = MODES[mode];
  // player car = equipped garage car for this category (spec + tuned cosmetic look + tier body kit)
  const eqDef = garage.getEquippedDef(mode);
  const app = garage.getAppearance(eqDef.id);
  playerCar = buildCar(cfg.carKind, {
    color: app.color, accent: app.accent, wheelColor: app.wheelColor, spoiler: app.spoiler,
    wheelStyle: app.wheelStyle, exhaust: app.exhaust, neon: app.neon, decal: app.decal,
    tier: app.tier || 0, bodyKit: app.bodyKit || 'stock', carId: app.carId || eqDef.id,
    night: track.theme !== 'apexgp' && track.theme !== 'canyon', isPlayer: true,
  });
  playerCar.group.rotation.order = 'YXZ'; // v9: yaw -> pitch (ramp / air) -> roll
  scene.add(playerCar.group);
  const wantAI = opts.noAI ? 0 : (opts.aiCount != null ? opts.aiCount : cfg.ai.count);
  for (let i = 0; i < wantAI; i++) {
    const aiDef = garage.carsByCat(mode)[(i + 1) % Math.max(1, garage.carsByCat(mode).length)] || null;
    const car = buildCar(cfg.carKind, { color: cfg.ai.colors[i % cfg.ai.colors.length], accent: cfg.ai.accents[i % cfg.ai.accents.length], night: track.theme !== 'apexgp' && track.theme !== 'canyon', carId: aiDef ? aiDef.id : null });
    scene.add(car.group);
    aiCars.push(car);
  }
  document.body.dataset.mode = mode;
  document.body.dataset.gauge = cfg.gauge;
  document.body.dataset.map = track.id;
  ensureSmokePool();
  ensureSparkPool();
}
function disposeCar(car) {
  scene.remove(car.group);
  disposeCarModel(car);
}

// ---------------------------------------------------------------------------
// Smoke particles
// ---------------------------------------------------------------------------
let smokeTex = null;
function ensureSmokePool() {
  if (smokePool.length) return;
  smokeTex = new THREE.CanvasTexture(makeCanvas(64, 64, (c) => {
    const g = c.createRadialGradient(32, 32, 2, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,255,0.95)'); g.addColorStop(0.5, 'rgba(235,235,240,0.5)'); g.addColorStop(1, 'rgba(230,230,240,0)');
    c.fillStyle = g; c.fillRect(0, 0, 64, 64);
  }));
  smokeTex.colorSpace = THREE.SRGBColorSpace;
  for (let i = 0; i < 44; i++) {
    const mat = new THREE.SpriteMaterial({ map: smokeTex, color: 0xe8ecf4, transparent: true, opacity: 0, depthWrite: false });
    const sp = new THREE.Sprite(mat);
    sp.visible = false;
    scene.add(sp);
    smokePool.push({ sp, life: 0, maxLife: 1, vx: 0, vy: 0, vz: 0, s0: 0.8, s1: 3 });
  }
}
function spawnSmoke(x, y, z, vx, vz, strong) {
  let best = null;
  for (const p of smokePool) { if (p.life <= 0) { best = p; break; } }
  if (!best) return;
  best.life = best.maxLife = 0.65 + Math.random() * 0.35;
  best.s0 = 0.7 + Math.random() * 0.5; best.s1 = (strong ? 3.4 : 2.4) + Math.random() * 1.2;
  best.vx = vx + (Math.random() - 0.5) * 2.2; best.vz = vz + (Math.random() - 0.5) * 2.2; best.vy = 0.8 + Math.random() * 1.2;
  best.sp.position.set(x, y, z);
  best.sp.material.opacity = 0.5;
  best.sp.material.color.setHex(strong ? 0xf2f4f8 : 0xcfd4de);
  best.sp.scale.setScalar(best.s0);
  best.sp.visible = true;
}
function updateSmoke(dt) {
  for (const p of smokePool) {
    if (p.life <= 0) continue;
    p.life -= dt;
    if (p.life <= 0) { p.sp.visible = false; continue; }
    const t = 1 - p.life / p.maxLife;
    p.sp.position.x += p.vx * dt; p.sp.position.y += p.vy * dt; p.sp.position.z += p.vz * dt;
    p.vx *= (1 - 1.6 * dt); p.vz *= (1 - 1.6 * dt);
    p.sp.scale.setScalar(lerp(p.s0, p.s1, t));
    p.sp.material.opacity = 0.5 * (1 - t) * (1 - t);
  }
}
function clearSmoke() { for (const p of smokePool) { p.life = 0; p.sp.visible = false; } }

// v9 landing / boost sparks (additive orange-cyan sprites)
function ensureSparkPool() {
  if (sparkPool.length) return;
  if (!smokeTex) {
    smokeTex = new THREE.CanvasTexture(makeCanvas(64, 64, (c) => {
      const g = c.createRadialGradient(32, 32, 2, 32, 32, 32);
      g.addColorStop(0, 'rgba(255,255,255,0.95)'); g.addColorStop(0.5, 'rgba(235,235,240,0.5)'); g.addColorStop(1, 'rgba(230,230,240,0)');
      c.fillStyle = g; c.fillRect(0, 0, 64, 64);
    }));
    smokeTex.colorSpace = THREE.SRGBColorSpace;
  }
  sparkTex = smokeTex;
  for (let i = 0; i < 36; i++) {
    const mat = new THREE.SpriteMaterial({ map: sparkTex, color: 0xffb040, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
    const sp = new THREE.Sprite(mat);
    sp.visible = false;
    scene.add(sp);
    sparkPool.push({ sp, life: 0, maxLife: 0.4, vx: 0, vy: 0, vz: 0, s0: 0.5, s1: 0.1, grav: -14 });
  }
}
function spawnSpark(x, y, z, vx, vy, vz, color, life, size) {
  let best = null;
  for (const p of sparkPool) { if (p.life <= 0) { best = p; break; } }
  if (!best) return;
  best.life = best.maxLife = life || 0.36;
  best.vx = vx; best.vy = vy; best.vz = vz; best.grav = -16;
  best.s0 = size || 0.55; best.s1 = 0.08;
  best.sp.position.set(x, y, z);
  best.sp.material.color.setHex(color || 0xffb040);
  best.sp.material.opacity = 0.95;
  best.sp.scale.setScalar(best.s0);
  best.sp.visible = true;
}
function spawnLandSparks(x, z, impact) {
  const n = Math.round(clamp(impact * 1.3, 8, 22));
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, sp = 4 + Math.random() * 9;
    spawnSpark(x, 0.12, z, Math.cos(a) * sp, 2 + Math.random() * 4.5, Math.sin(a) * sp, i % 3 === 0 ? 0x2ad8ff : 0xffb040, 0.3 + Math.random() * 0.25, 0.5 + Math.random() * 0.4);
  }
}
function updateSparks(dt) {
  for (const p of sparkPool) {
    if (p.life <= 0) continue;
    p.life -= dt;
    if (p.life <= 0) { p.sp.visible = false; continue; }
    const t = 1 - p.life / p.maxLife;
    p.vy += p.grav * dt;
    p.sp.position.x += p.vx * dt; p.sp.position.y = Math.max(0.03, p.sp.position.y + p.vy * dt); p.sp.position.z += p.vz * dt;
    p.sp.scale.setScalar(lerp(p.s0, p.s1, t));
    p.sp.material.opacity = 0.95 * (1 - t);
  }
}

// ---------------------------------------------------------------------------
// Race reset / setup
// ---------------------------------------------------------------------------
function makePlayer(r) {
  return {
    x: 0, z: 0, yaw: 0, vx: 0, vz: 0, steer: 0, vLong: 0, vLat: 0, speed: 0, s: 0, lat: 0, idx: 0, lastCombo: 1,
    totalDist: 0, lapsDone: -1, gauge: 0, boosting: false, drsActive: false, drifting: false,
    slip: 0, slipAngle: 0, gear: 1, rpm: 0.15, kmh: 0, rank: 1,
    chainTime: 0, driftIdle: 0, pendingScore: 0, bankedScore: 0, totalScore: 0, bestCombo: 1, combo: 1,
    boostLatch: false, ersActive: false,
    // v9 ramp / air time
    y: 0, vy: 0, pitch: 0, inAir: false, onRamp: false, airTime: 0, airTotal: 0, airJumps: 0,
    suspY: 0, suspV: 0, sparkAcc: 0,
    finished: false, finishTime: 0, topKmh: 0, smokeAcc: 0, wallCooldown: 0,
  };
}

function placeCarAt(p, s, lat) {
  const pt = track.pointAt(s, lat, tmpP);
  // face along the track a little ahead so grid cars launch straight out of the final corner
  const ahead = track.pointAt(s + 14, lat, tmpP2);
  p.x = pt.x; p.z = pt.z; p.yaw = ahead.yaw;
  p.vx = 0; p.vz = 0; p.steer = 0; p.vLong = 0; p.vLat = 0; p.speed = 0; p.slip = 0;
  const nr = track.nearest(p.x, p.z, null, 0, tmpN);
  p.idx = nr.idx; p.s = nr.s; p.lat = nr.lat;
}

function resetRace(race) {
  const cfg = race.cfg, tr = race.track, p = race.player;
  const aiCount = race.multi ? 0 : (race.aiCount != null ? race.aiCount : cfg.ai.count);
  race.phase = 'countdown';
  race.cine = null;
  race.lightsSeen = 0;
  race.multiStartAt = race.multi ? (race.multi.startAt || 0) : 0;
  document.body.classList.remove('cine');
  race.countdownT = 0;
  race.lightsOn = 0;
  race.raceTime = 0;
  race.lapStart = 0;
  race.lapTimes = [];
  race.goTimer = 0;
  race.shake = 0;
  race.roll = 0;
  race.result = null;
  race.finishedShown = false;
  race.camMode = cfg.defaultCam;
  race.fov = cfg.fovBase;
  race.fxIntensity = 0;
  race.cornerInfo = null;
  race.lastToastLap = 0;
  race.goLightTimer = 0;
  // v9 FX + rule state
  race.fovPunch = 0; race.fovPunchV = 0;
  race.landFlash = 0; race.launchFlash = 0; race.boostFlash = 0;
  race.timeUp = false; race.koResult = null;
  race.ko = race.rule === 'knockout' ? { nextAt: (race.stage && race.stage.koInterval) || 20, interval: (race.stage && race.stage.koInterval) || 20, round: 0, eliminated: [], done: false } : null;
  race.cuts = race.stage && race.stage.rule === 'time' ? career.stageCuts(race.stage) : null;
  race.targets = race.stage && race.stage.rule === 'drift' ? career.stageTargets(race.stage) : null;
  clearSmoke();
  for (const sp of sparkPool) { sp.life = 0; sp.sp.visible = false; }
  // player
  Object.assign(p, makePlayer(race));
  const gridLat = Math.min(1.9, tr.halfWidth * 0.34);
  let gridOff = aiCount ? 20.5 : 6;
  let gridLane = aiCount ? -gridLat : 0;
  if (race.multi) {
    // multi grid: joinedAt order (host first). Each player gets their own row & side.
    const players = Object.values(race.multi.players || {}).sort((a, b) => (a.joinedAt || 0) - (b.joinedAt || 0) || String(a.pid).localeCompare(String(b.pid)));
    const myIdx = Math.max(0, players.findIndex((pl) => pl.pid === race.multi.pid));
    race.multi.myIdx = myIdx;
    gridOff = 6 + myIdx * 4.5;
    gridLane = (myIdx % 2 === 0 ? -1 : 1) * gridLat;
  }
  placeCarAt(p, mod(-gridOff, tr.L), gridLane);
  p.totalDist = -gridOff;
  p.gauge = cfg.phys.gaugeStart;
  p.lapsDone = Math.floor(p.totalDist / tr.L);
  // rivals
  race.ai = [];
  race.allCars = [p];
  if (aiCount) {
    const offs = [4, 9.5, 15];
    const ac = race.aiCfg || cfg.ai;
    const profile = tr.speedProfile(ac.aLat || 30, ac.brake || 20, ac.vmax || 60);
    race.aiProfile = profile;
    for (let i = 0; i < aiCount; i++) {
      const car = aiCars[i];
      const off = offs[i] ?? (15 + i * 5);
      const lat = (i % 2 === 0 ? 1 : -1) * gridLat;
      const pt = tr.pointAt(mod(-off, tr.L), lat, {});
      const nr = tr.nearest(pt.x, pt.z, null, 0, {});
      const ai = {
        id: i, name: cfg.ai.names[i] || ('RIVAL ' + (i + 1)), car, color: cfg.ai.colors[i % cfg.ai.colors.length],
        x: pt.x, z: pt.z, yaw: pt.yaw, speed: 0, s: nr.s, idx: nr.idx, lat, laneBias: lat * 0.55,
        totalDist: -off, gauge: 1, drsActive: false, skill: 0.985 + i * 0.012,
        finished: false, finishTime: 0, eliminated: false, brakingVis: false, prevTarget: 0,
      };
      race.ai.push(ai);
      race.allCars.push(ai);
      car.group.visible = true;
      car.group.position.set(ai.x, 0, ai.z);
      car.group.rotation.y = ai.yaw;
      car.setBrake(false); car.setBoost(false); car.setDRS(false);
    }
  }
  // place remote multiplayer cars on their grid slots
  if (race.multi && race.remotes) {
    const players = Object.values(race.multi.players || {}).sort((a, b) => (a.joinedAt || 0) - (b.joinedAt || 0) || String(a.pid).localeCompare(String(b.pid)));
    for (const rem of race.remotes) {
      const k = Math.max(0, players.findIndex((pl) => pl.pid === rem.pid));
      const off = 6 + k * 4.5;
      const lat = (k % 2 === 0 ? -1 : 1) * gridLat;
      const pt = tr.pointAt(mod(-off, tr.L), lat, {});
      const nr = tr.nearest(pt.x, pt.z, null, 0, {});
      rem.x = rem.tx = pt.x; rem.z = rem.tz = pt.z; rem.yaw = rem.tyaw = pt.yaw; rem.inited = true;
      rem.s = nr.s; rem.speed = 0; rem.totalDist = -off; rem.finished = false; rem.finishTime = 0; rem.boost = false; rem.steer = 0;
      rem.car.group.position.set(rem.x, 0, rem.z);
      rem.car.group.rotation.y = rem.yaw;
      rem.car.setBrake(false); rem.car.setBoost(false); rem.car.setDRS(false);
    }
  }
  race.totalCars = race.multi ? Math.max(1, Object.keys(race.multi.players || {}).length) : 1 + race.ai.length;
  // visuals
  playerCar.group.visible = true;
  playerCar.group.position.set(p.x, 0, p.z);
  playerCar.group.rotation.set(0, p.yaw, 0);
  playerCar.setBrake(false); playerCar.setBoost(false); playerCar.setDRS(false); playerCar.setSteer(0);
  world.setGantry(0);
  // HUD static bits
  $('hudModeName').textContent = cfg.title;
  $('hudSub').textContent = tr.name || cfg.sub;
  $('hudLap').textContent = `1/${race.totalLaps}`;
  $('posBox').classList.toggle('hidden', race.totalCars <= 1);
  $('gaugeLabel').textContent = cfg.gauge === 'drs' ? 'DRS' : 'BOOST';
  $('progDrs').style.display = cfg.gauge === 'drs' && tr.drsZone ? 'block' : 'none';
  if (cfg.gauge === 'drs' && tr.drsZone) {
    $('progDrs').style.left = (tr.drsZone.s0 / tr.L * 100).toFixed(2) + '%';
    $('progDrs').style.width = ((tr.drsZone.s1 - tr.drsZone.s0) / tr.L * 100).toFixed(2) + '%';
  }
  $('driftBadge').classList.remove('live');
  $('driftMult').textContent = 'x1';
  $('driftScore').textContent = '0';
  $('bankedVal').textContent = '0';
  updateCamButton(race);
  setupMinimap(race);
  setStartLightsDom(0, false, false);
  if (race.multi && race.multiStartAt) {
    // synced start: derive the 5-light countdown from the shared startAt timestamp
    const CD = mp.COUNTDOWN_SEC;
    const left = (race.multiStartAt - mp.serverNow()) / 1000;
    race.countdownT = clamp(CD - left, 0, CD);
    const t0 = 0.85, stepT = 0.5;
    const want = race.countdownT < t0 ? 0 : Math.min(5, Math.floor((race.countdownT - t0) / stepT) + 1);
    race.lightsOn = want;
    race.lightsSeen = Math.max(race.lightsSeen || 0, want);
    setStartLightsDom(want, true, false);
    world.setGantry(want);
  }
  // snap camera behind the grid
  const f = { x: Math.sin(p.yaw), z: Math.cos(p.yaw) };
  camera.position.set(p.x - f.x * 8, 3, p.z - f.z * 8);
  camLookCur.set(p.x + f.x * 8, 1.3, p.z + f.z * 8);
  camera.fov = cfg.fovBase + 4; camera.updateProjectionMatrix();
}

function setStartLightsDom(n, show, go) {
  const el = $('startLights');
  el.classList.toggle('show', show);
  const dots = el.children;
  for (let i = 0; i < dots.length; i++) {
    dots[i].classList.toggle('on', !go && i < n);
    dots[i].classList.toggle('go', !!go);
  }
}

// ---------------------------------------------------------------------------
// Start / stop modes
// ---------------------------------------------------------------------------
function launchRace(opts = {}) {
  const mode = opts.mode;
  if (!MODES[mode]) return;
  if (audio) audio.unlock();
  if (bgm) bgm.unlock();
  const cfg = MODES[mode];
  const mapId = opts.mapId || cfg.map || DEFAULT_MAP[mode];
  const aiCount = opts.noAI ? 0 : (opts.aiCount != null ? opts.aiCount : cfg.ai.count);
  buildMode(mode, { mapId, noAI: opts.noAI, aiCount });
  const eqDef = garage.getEquippedDef(mode);
  const carStats = garage.getStats(eqDef.id);
  const skill = Number(opts.aiSkill) || 1;
  const baseAi = cfg.ai;
  R = {
    mode, cfg, track, world, playerCar, ai: [], allCars: [],
    player: makePlayer(), phase: 'countdown', paused: false,
    stats: carStats, carDef: eqDef,
    countdownT: 0, lightsOn: 0, raceTime: 0, lapStart: 0, lapTimes: [], goTimer: 0,
    shake: 0, roll: 0, camMode: cfg.defaultCam, fov: cfg.fovBase, fxIntensity: 0, fovPunch: 0, fovPunchV: 0,
    totalLaps: opts.laps || cfg.laps, totalCars: 1 + aiCount, result: null, finishedShown: false,
    cornerInfo: null, mm: null, aiProfile: null,
    mapId, stage: opts.stage || null, rule: opts.rule || null, aiCount,
    aiCfg: {
      aLat: (baseAi.aLat || 30) * (0.9 + 0.1 * skill), brake: (baseAi.brake || 20) * (0.92 + 0.08 * skill),
      vmax: (baseAi.vmax || 60) * skill, accel: (baseAi.accel || 13) * (0.95 + 0.05 * skill), drsMul: baseAi.drsMul || 1,
    },
  };
  state.screen = 'race';
  state.paused = false;
  state.autoPaused = false;
  attractReady = false;
  demo = null;
  for (const id of ['home', 'settings', 'title', 'pause', 'results', 'seasonModal', 'multi', 'account']) { const el = $(id); if (el) el.classList.add('hidden'); }
  if (career.isOpen()) career.closeSeason();
  $('hud').classList.remove('hidden');
  document.body.dataset.mode = mode;
  audio.setMode(mode);
  audio.engineOn(true);
  if (bgm) bgm.setMode('race');
  resetRace(R);
  applyTouchUI();
  handleRotateLock();
}

function startMode(mode) {
  const cfg = MODES[mode];
  if (!cfg) return;
  launchRace({ mode, mapId: cfg.map || DEFAULT_MAP[mode], laps: cfg.laps, aiCount: cfg.ai.count, rule: mode === 'drift' ? 'free' : 'free' });
}

// v9 season career stage (rule / map / AI difficulty / laps come from career.js)
function startCareerStage(stage) {
  if (!stage) return;
  launchRace({
    mode: stage.cat, mapId: stage.map, stage, rule: stage.rule,
    laps: stage.laps || MODES[stage.cat].laps,
    aiCount: stage.aiCount || 0, aiSkill: stage.aiSkill || 1,
  });
}

function initAttract() {
  buildMode('drift');
  // attract demo (night mountain pass cruise behind the home / mode-select screens)
  const profile = track.speedProfile(30, 18, 40);
  demo = {
    s: track.L * 0.86, lat: 0, speed: 18, profile, t: 0, yaw: 0,
    x: 0, z: 0, smokeAcc: 0,
  };
  const pt = track.pointAt(demo.s, 0, tmpP);
  demo.x = pt.x; demo.z = pt.z; demo.yaw = pt.yaw; demo.speed = profile[Math.floor(demo.s / track.ds) % track.n];
  playerCar.group.position.set(demo.x, 0, demo.z);
  playerCar.group.rotation.y = demo.yaw;
  const f = { x: Math.sin(demo.yaw), z: Math.cos(demo.yaw) };
  camera.position.set(demo.x - f.x * 6.6, 2.6, demo.z - f.z * 6.6);
  camLookCur.set(demo.x + f.x * 6, 1.1, demo.z + f.z * 6);
  camera.fov = 62; camera.updateProjectionMatrix();
  attractReady = true;
  updateAttract(0.016);
}

// ---------------------------------------------------------------------------
// Home / shop / tuning UI (garage economy + 3D showroom)
// ---------------------------------------------------------------------------
const ui = { shopTab: 'drift', tuneTab: 'perf', shopIndex: 0 };

function refreshCreditsUI() {
  const cr = garage.formatCR(garage.getCR());
  const gem = String(garage.getGEM());
  for (const [id, v] of [['homeCr', cr], ['homeGem', gem], ['shopCr', cr], ['shopGem', gem], ['tuneCr', cr]]) {
    const el = $(id); if (el) el.textContent = v;
  }
}

function refreshHomeCarPlate() {
  const def = garage.getShowcaseDef(); if (!def) return;
  const st = garage.getStats(def.id);
  const cat = garage.CATEGORY_INFO[def.cat];
  const catEl = $('cpCat'); if (catEl) { catEl.textContent = cat.label; catEl.style.setProperty('--catc', cat.color); }
  const n = $('cpName'); if (n) n.textContent = def.name;
  const pr = $('cpPr'); if (pr) pr.textContent = st.pr;
}

function refreshModeCars() {
  for (const cat of garage.CATEGORY_ORDER) {
    const def = garage.getEquippedDef(cat); if (!def) continue;
    const st = garage.getStats(def.id);
    document.querySelectorAll(`[data-car-name="${cat}"]`).forEach((el) => { el.textContent = def.name; });
    document.querySelectorAll(`[data-car-pr="${cat}"]`).forEach((el) => { el.textContent = st.pr; });
  }
}

function syncShowroomToGarage() {
  if (!showroom) return;
  const id = garage.getShowcaseId();
  if (!garage.isOwned(id)) return;
  showroom.setCar(garage.getAppearance(id));
}

function stepShowcase(dir) {
  const def = garage.cycleShowcase(dir);
  if (!def) return;
  if (showroom) showroom.setCar(garage.getAppearance(def.id), { animate: true, dir });
  if (audio && audio.unlock) audio.unlock();
}

// ---- shop / garage drawer ----
function statBar(label, val) {
  const pct = clamp(Math.round(val), 4, 100);
  return `<div class="sb"><label>${label}</label><div class="sb-track"><i style="width:${pct}%"></i></div><b>${Math.round(val)}</b></div>`;
}

function shopDefs() { return garage.carsByCat(ui.shopTab); }
function shopCurrentDef() {
  const list = shopDefs(); if (!list.length) return null;
  ui.shopIndex = ((ui.shopIndex % list.length) + list.length) % list.length;
  return list[ui.shopIndex];
}
// Fullscreen showroom dealership: big name + spec card (left) · 3D car centre · arrows · price/action (bottom)
function renderShop(dir = 0) {
  if ($('shop').classList.contains('hidden')) return;
  const list = shopDefs(); if (!list.length) return;
  const def = shopCurrentDef();
  const cat = garage.CATEGORY_INFO[def.cat];
  const st = garage.getStats(def.id);
  const spec = garage.getCarSpec(def.id);
  const owned = garage.isOwned(def.id), eq = garage.isEquipped(def.id);
  const cr = garage.getCR();
  document.querySelectorAll('#shopTabs .dtab').forEach((b) => b.classList.toggle('on', b.dataset.stab === ui.shopTab));
  for (const c of ['drift', 'street', 'f1']) { const el = $('cnt_' + c); if (el) el.textContent = garage.carsByCat(c).length; }
  const tierNames = ['STOCK', 'SPORT', 'PRO', 'HYPER'];
  const info = $('shopInfo');
  if (info) info.innerHTML = `
    <div class="dl-badges"><span class="dl-cat" style="background:${cat.color}">${cat.label}</span><span class="dl-tier ${(def.tier || 0) >= 3 ? 'hyper' : ''}">TIER ${def.tier || 0} · ${tierNames[def.tier || 0] || 'STOCK'}</span>${owned ? `<span class="dl-owned">${eq ? '장착 중' : '보유 중'}</span>` : ''}</div>
    <h2 class="dl-name">${escHtml(def.name)}</h2>
    <p class="dl-tag">${escHtml(def.tagline || '')}</p>
    <div class="dl-spec">
      <div class="dl-pr-row"><label>PERFORMANCE · PR</label><b>${st.pr}</b></div>
      <div class="dl-nums">
        <div class="dl-num"><span>TOP SPEED</span><b>${spec.topKmh}<small>km/h</small></b></div>
        <div class="dl-num"><span>0-100</span><b>${spec.zeroTo100.toFixed(1)}<small>s</small></b></div>
      </div>
      <div class="dl-bar"><label>TOP SPEED</label><div class="track"><i style="width:${clamp(Math.round(spec.topSpeed), 4, 100)}%"></i></div><b>${spec.topSpeed}</b></div>
      <div class="dl-bar"><label>ACCEL</label><div class="track"><i style="width:${clamp(Math.round(spec.accel), 4, 100)}%"></i></div><b>${spec.accel}</b></div>
      <div class="dl-bar"><label>GRIP</label><div class="track"><i style="width:${clamp(Math.round(spec.grip), 4, 100)}%"></i></div><b>${spec.grip}</b></div>
      <div class="dl-bar amber"><label>BOOST</label><div class="track"><i style="width:${clamp(Math.round(spec.boost), 4, 100)}%"></i></div><b>${spec.boost}</b></div>
    </div>`;
  const cnt = $('shopCount'); if (cnt) cnt.innerHTML = `<b>${ui.shopIndex + 1}</b> / ${list.length}`;
  const priceEl = $('shopPrice');
  if (priceEl) priceEl.innerHTML = owned ? '보유 완료' : `${garage.formatCR(def.price)}<em>CR</em>`;
  const act = $('shopAction');
  if (act) {
    act.classList.remove('equip', 'equipped', 'poor');
    act.dataset.car = def.id;
    if (owned && eq) { act.textContent = '장착 중 ✓'; act.disabled = true; act.classList.add('equipped'); }
    else if (owned) { act.textContent = '장착하기'; act.disabled = false; act.classList.add('equip'); }
    else if (cr < def.price) { act.textContent = `구매하기 · ${garage.formatCR(def.price)} CR`; act.disabled = false; act.classList.add('poor'); }
    else { act.textContent = `구매하기 · ${garage.formatCR(def.price)} CR`; act.disabled = false; }
  }
  if (showroom) showroom.setCar(garage.getAppearance(def.id), dir ? { animate: true, dir } : {});
  refreshCreditsUI();
  updateShowroomShift();
}
function shopStep(d) {
  if ($('shop').classList.contains('hidden')) return;
  const n = shopDefs().length; if (!n) return;
  ui.shopIndex = (ui.shopIndex + d + n) % n;
  renderShop(d);
}
function updateShowroomShift() {
  if (!showroom || !showroom.setViewShift) return;
  const shopOpen = !$('shop').classList.contains('hidden');
  const tuneOpen = !$('tuning').classList.contains('hidden');
  let shift = 0;
  if (shopOpen) shift = -Math.round(window.innerWidth * 0.05);   // car sits slightly right of the left spec card
  else if (tuneOpen) {
    const dw = $('tuning').querySelector('.drawer');
    const w = dw ? dw.getBoundingClientRect().width : 0;
    shift = Math.round(Math.min(w, window.innerWidth * 0.72) / 2 - 8);
  }
  showroom.setViewShift(shift);
}
function openShop(tab, focusCarId) {
  if (tab && garage.CATEGORY_INFO[tab]) ui.shopTab = tab;
  $('tuning').classList.add('hidden');
  const list = shopDefs();
  const showcaseDef = garage.getShowcaseDef();
  const baseId = focusCarId || (showcaseDef && showcaseDef.cat === ui.shopTab ? showcaseDef.id : garage.getEquippedId(ui.shopTab));
  ui.shopIndex = Math.max(0, list.findIndex((c) => c.id === baseId));
  $('shop').classList.remove('hidden');
  document.body.classList.add('dealer-open');
  renderShop(0);
}
function closeShop() {
  $('shop').classList.add('hidden');
  document.body.classList.remove('dealer-open');
  updateShowroomShift();
  syncShowroomToGarage();
}

// ---- tuning drawer ----
function renderTuning() {
  const def = garage.getShowcaseDef(); if (!def) return;
  const st = garage.getStats(def.id);
  const cat = garage.CATEGORY_INFO[def.cat];
  const stState = garage.getCarState(def.id);
  const setT = (id, v) => { const el = $(id); if (el) el.textContent = v; };
  setT('tuneCat', `${cat.label} · ${cat.ko} TUNING`);
  setT('tuneCarName', def.name);
  setT('tunePr', st.pr);
  setT('tuneCr', garage.formatCR(garage.getCR()));
  document.querySelectorAll('#tuneTabs .ttab').forEach((b) => b.classList.toggle('on', b.dataset.ttab === ui.tuneTab));
  const body = $('tuneBody'); if (!body) return;
  const ownedStrip = `<div class="owned-strip">${garage.ownedIds().map((id) => {
    const d = garage.getCarDef(id), s = garage.getStats(id);
    return `<button class="own-chip ${id === def.id ? 'on' : ''}" data-pick-car="${id}" type="button"><b>${escHtml(d.name)}</b><em>PR ${s.pr}</em></button>`;
  }).join('')}</div>`;

  let content = '';
  if (ui.tuneTab === 'perf') {
    content = `<div class="perf-list">${garage.TUNE_PARTS.map((part) => {
      const lv = st.tune[part.id];
      const cost = garage.tuneCost(def.id, part.id);
      const maxed = cost == null;
      const poor = !maxed && garage.getCR() < cost;
      const pips = Array.from({ length: garage.TUNE_MAX }, (_, i) => `<i class="${i < lv ? 'on' : ''}"></i>`).join('');
      const btn = maxed
        ? `<button class="tune-btn maxed" type="button" disabled>MAX</button>`
        : `<button class="tune-btn ${poor ? 'poor' : ''}" data-upgrade="${part.id}" type="button"><span class="plus">+Lv</span><small>${garage.formatCR(cost)} CR</small></button>`;
      return `<div class="perf-row" data-part="${part.id}">
        <div class="pr-head"><b>${part.name}</b><span>${part.sub}</span></div>
        <div class="pr-mid"><div class="pr-pips">${pips}<em>Lv.${lv}/${garage.TUNE_MAX}</em></div></div>
        <span class="pr-fx">${part.effect}</span>
        ${btn}
      </div>`;
    }).join('')}</div><div class="tune-note">성능 튜닝은 차량마다 개별 저장되며 레이스 주행 물리에 바로 반영됩니다.</div>`;
  } else {
    const look = stState.look;
    const swatchRow = (slot, title, hint) => {
      const c2 = garage.getSlotCatalog(slot);
      const cur = c2.defs[look[slot]];
      const sw = c2.order.map((k) => {
        const d = c2.defs[k];
        const sel = look[slot] === k;
        const price = garage.cosmeticPrice(def.id, slot, k);
        const locked = price > 0;
        const hex = d.hex ? '#' + d.hex.toString(16).padStart(6, '0') : 'transparent';
        const isNone = slot === 'neon' && k === 'none';
        return `<button class="sw ${sel ? 'on' : ''} ${locked ? 'locked' : ''} ${isNone ? 'none' : ''}" data-slot="${slot}" data-key="${k}" type="button" style="--sw:${hex}" title="${d.name}${locked ? ` · ${price} CR` : ''}" aria-label="${d.name}">${isNone ? '<span>✕</span>' : ''}${locked ? `<i class="sw-pr">${price}</i>` : ''}</button>`;
      }).join('');
      return `<div class="look-sec"><div class="ls-head"><b>${title}</b><span>${cur.name}${hint ? ' · ' + hint : ''}</span></div><div class="sw-row">${sw}</div></div>`;
    };
    const chipsRow = (slot, title, hint) => {
      const c2 = garage.getSlotCatalog(slot);
      const cur = c2.defs[look[slot]];
      const chips = c2.order.map((k) => {
        const d = c2.defs[k];
        const sel = look[slot] === k;
        const price = garage.cosmeticPrice(def.id, slot, k);
        const locked = price > 0;
        return `<button class="opt ${sel ? 'on' : ''} ${locked ? 'locked' : ''}" data-slot="${slot}" data-key="${k}" type="button"><b>${d.name}</b><em>${locked ? `${garage.formatCR(price)} CR` : (sel ? '적용 중' : d.sub)}</em></button>`;
      }).join('');
      return `<div class="look-sec"><div class="ls-head"><b>${title}</b><span>${cur.name}${hint ? ' · ' + hint : ''}</span></div><div class="opt-row ${c2.order.length === 3 ? 'cols3' : ''}">${chips}</div></div>`;
    };
    content = `<div class="look-list">
      ${swatchRow('body', '페인트 컬러', '10종')}
      ${swatchRow('wheelColor', '휠 컬러', '5종')}
      ${chipsRow('wheelStyle', '휠 디자인', '10종')}
      ${chipsRow('spoiler', '스포일러 · 윙', '4종')}
      ${chipsRow('exhaust', '배기 · 디퓨저', '3종')}
      ${swatchRow('neon', '언더글로우 네온', '5종')}
    </div><div class="tune-note">외관 변경은 쇼룸과 인게임 레이스 차량에 실시간으로 반영됩니다.</div>`;
  }
  body.innerHTML = ownedStrip + content;
}

function openTuning(tab) {
  if (tab) ui.tuneTab = tab;
  const def = garage.getShowcaseDef(); if (!def) return;
  $('shop').classList.add('hidden');
  document.body.classList.remove('dealer-open');
  $('tuning').classList.remove('hidden');
  if (showroom) showroom.setCar(garage.getAppearance(def.id));
  renderTuning();
  refreshCreditsUI();
  updateShowroomShift();
}
function closeTuning() {
  $('tuning').classList.add('hidden');
  updateShowroomShift();
  syncShowroomToGarage();
}
function closeDrawers() {
  if (!$('shop').classList.contains('hidden')) closeShop();
  if (!$('tuning').classList.contains('hidden')) closeTuning();
}
function anyDrawerOpen() {
  return !$('shop').classList.contains('hidden') || !$('tuning').classList.contains('hidden');
}

// garage state changes -> refresh all bound UI + showroom car
garage.subscribe(() => {
  refreshCreditsUI();
  refreshHomeCarPlate();
  refreshModeCars();
  if (state.screen === 'race') return;
  if (!$('shop').classList.contains('hidden')) renderShop();
  if (!$('tuning').classList.contains('hidden')) renderTuning();
  syncShowroomToGarage();
});

// shared background screen: 'home' (3D showroom) or 'title' (mode select)
function setupAttractScreen(screen) {
  state.screen = screen === 'home' ? 'home' : 'title';
  state.paused = false;
  state.autoPaused = false;
  R = null;
  frontTitleOpen = false;
  document.body.classList.remove('front-title-open');
  if ($('frontTitle')) $('frontTitle').classList.add('hidden');
  $('hud').classList.add('hidden');
  $('touch').classList.add('hidden');
  $('pause').classList.add('hidden');
  $('results').classList.add('hidden');
  $('settings').classList.add('hidden');
  $('shop').classList.add('hidden');
  $('tuning').classList.add('hidden');
  if ($('account')) $('account').classList.add('hidden');
  if ($('multi')) $('multi').classList.add('hidden');
  if ($('ranking')) $('ranking').classList.add('hidden');
  rankUI.modal = false;
  document.body.classList.remove('dealer-open');
  mp.stopRoomListPoll();
  multiUI.open = false;
  document.body.classList.remove('cine');
  $('home').classList.toggle('hidden', state.screen !== 'home');
  $('title').classList.toggle('hidden', state.screen !== 'title');
  document.body.classList.remove('is-touch', 'kb-active');
  refreshTitleRecords();
  refreshCreditsUI();
  refreshHomeCarPlate();
  refreshModeCars();
  syncShowroomToGarage();
  if (showroom) showroom.resize(window.innerWidth, window.innerHeight);
  updateShowroomShift();
  if (bumperPool) bumperPool.visible = false;
  audio.setMode('drift');
  audio.stopRace();   // v8: leaving the race kills every engine/wind/skid/turbo/DRS gain instantly (no lingering whine)
  if (bgm) bgm.setMode('home');
  updateMuteButtons();
}

function setupHome() { setupAttractScreen('home'); refreshHomeRank(true); }
function setupTitle() { setupAttractScreen('title'); }

// ---------------------------------------------------------------------------
// v8 — full-screen front main title (double tap / Enter / Space → 3D showroom home)
// ---------------------------------------------------------------------------
function showFrontTitle() {
  if (state.screen !== 'home') return;
  if (!$('account').classList.contains('hidden')) return;
  frontTitleOpen = true;
  document.body.classList.add('front-title-open');
  $('home').classList.add('hidden');
  $('frontTitle').classList.remove('hidden');
}
function hideFrontTitle() {
  frontTitleOpen = false;
  document.body.classList.remove('front-title-open');
  if ($('frontTitle')) $('frontTitle').classList.add('hidden');
  if ($('home')) $('home').classList.remove('hidden');
}
function enterFromTitle() {
  if (!frontTitleOpen) return;
  hideFrontTitle();
  // synchronous inside the gesture → unlocks Web Audio + BGM on iOS Safari
  if (audio) audio.unlock();
  if (bgm) bgm.unlock();
  updateMuteButtons();
  refreshCreditsUI(); refreshHomeCarPlate(); refreshModeCars(); syncShowroomToGarage();
  if (audio && audio.lapBeep) audio.lapBeep();
  refreshHomeRank(false);
  if (mail) mail.onLoginChange();
}
// v8.1 (user correction): ONE tap / click anywhere on the title starts the game immediately
// (still synchronous inside the gesture, so iOS Safari unlocks Web Audio + BGM on that first tap).
function onFrontTitleTap(ev) {
  if (!frontTitleOpen) return;
  if (ev && ev.target && ev.target.closest && ev.target.closest('#ftSettings')) return;
  enterFromTitle();
}

// ---------------------------------------------------------------------------
// v8 — notice ticker · admin / mail UI refresh
// ---------------------------------------------------------------------------
function updateTicker(cfg) {
  const box = $('homeTicker'), txt = $('homeTickerText');
  if (!box || !txt) return;
  const t = cfg && cfg.ticker && cfg.ticker.text ? String(cfg.ticker.text) : '';
  if (!t) { box.classList.add('hidden'); return; }
  box.classList.remove('hidden');
  txt.textContent = t;
  txt.style.animation = 'none'; void txt.offsetWidth; txt.style.animation = '';
}
function refreshAdminUI() {
  const on = admin.isAdmin();
  document.body.classList.toggle('is-admin', on);
  const b = $('adminBtn'); if (b) b.classList.toggle('hidden', !on);
  if (!on) admin.closeAdmin();
}
function refreshCarNamesUI() {
  refreshHomeCarPlate();
  refreshModeCars();
  if (!$('shop').classList.contains('hidden')) renderShop();
  if (!$('tuning').classList.contains('hidden')) renderTuning();
  if (R && R.carDef) R.carDef = garage.getCarDef(R.carDef.id) || R.carDef;
}

// ---------------------------------------------------------------------------
// Attract / title demo
// ---------------------------------------------------------------------------
function updateAttract(dt) {
  if (!demo || !track) return;
  if (bumperPool) bumperPool.visible = false;
  if (playerCar) playerCar.group.visible = true;
  demo.t += dt;
  const tr = track;
  const idx = Math.floor(mod(demo.s / tr.ds, tr.n));
  let target = demo.profile[idx];
  // a bit slower for an elegant cruise
  target = Math.min(target, 36);
  if (demo.speed < target) demo.speed = Math.min(target, demo.speed + 9 * dt);
  else demo.speed = Math.max(target, demo.speed - 14 * dt);
  demo.s = mod(demo.s + demo.speed * dt, tr.L);
  const aheadIdx = Math.floor(mod((demo.s + 10) / tr.ds, tr.n));
  const kAhead = tr.kappa[aheadIdx];
  const targetLat = clamp(kAhead * 55, -3.3, 3.3) * 0.75;
  demo.lat = damp(demo.lat, targetLat, 1.5, dt);
  const pt = tr.pointAt(demo.s, demo.lat, tmpP);
  // drift-style nose angle in the corners + tiny weave
  const slipVis = clamp(kAhead * 36, -0.42, 0.42) * (1 + 0.25 * Math.sin(demo.t * 2.2));
  demo.x = pt.x; demo.z = pt.z;
  const yawVis = pt.yaw + slipVis;
  demo.yaw = pt.yaw;
  playerCar.group.position.set(demo.x, 0, demo.z);
  playerCar.group.rotation.y = yawVis;
  playerCar.setSteer(clamp(kAhead * 20 + slipVis * 1.2, -1, 1) * -1);
  playerCar.updateWheels(dt, demo.speed);
  playerCar.setBrake(demo.speed > target + 0.6);
  // smoke when sliding through corners
  if (Math.abs(slipVis) > 0.14 && demo.speed > 14) {
    demo.smokeAcc += dt * 26;
    const fx = Math.sin(pt.yaw), fz = Math.cos(pt.yaw);
    const rx = Math.cos(pt.yaw), rz = -Math.sin(pt.yaw);
    while (demo.smokeAcc > 1) {
      demo.smokeAcc -= 1;
      const side = Math.random() < 0.5 ? -1 : 1;
      spawnSmoke(demo.x - fx * 1.3 + rx * side * 0.8, 0.2, demo.z - fz * 1.3 + rz * side * 0.8, -fx * 2, -fz * 2, false);
    }
  }
  // chase camera
  const f = { x: Math.sin(pt.yaw), z: Math.cos(pt.yaw) };
  const tx = demo.x - f.x * 6.4, tz = demo.z - f.z * 6.4;
  camera.position.x = damp(camera.position.x, tx, 5, dt);
  camera.position.z = damp(camera.position.z, tz, 5, dt);
  camera.position.y = damp(camera.position.y, 2.55, 5, dt);
  camLookCur.x = damp(camLookCur.x, demo.x + f.x * 6, 7, dt);
  camLookCur.y = damp(camLookCur.y, 1.15, 7, dt);
  camLookCur.z = damp(camLookCur.z, demo.z + f.z * 6, 7, dt);
  camera.lookAt(camLookCur);
  camera.rotateZ(damp(0, -clamp(kAhead * 8, -1, 1) * 0.02, 6, dt));
  camera.fov = damp(camera.fov, 62 + clamp(demo.speed / 36, 0, 1) * 10 * 0.4, 3, dt);
  camera.updateProjectionMatrix();
  updateSmoke(dt);
  if (audio) audio.update({ rpm: 0.35 + 0.3 * Math.sin(demo.t * 1.3) * 0.5, throttle: 0.45, skid: Math.abs(slipVis) > 0.15 ? 0.35 : 0, boost: 0, active: true });
}

// ---------------------------------------------------------------------------
// Player physics
// ---------------------------------------------------------------------------
function stepPlayer(race, h, inp) {
  const p = race.player, cfg = race.cfg, ph = cfg.phys, tr = race.track;
  const st = race.stats || DEFAULT_CAR_STATS;
  // steering smoothing
  const steerTarget = inp.steer;
  const rate = Math.abs(steerTarget) > Math.abs(p.steer) ? 5.5 : 8.0;
  p.steer += clamp(steerTarget - p.steer, -rate * h, rate * h);

  const fx = Math.sin(p.yaw), fz = Math.cos(p.yaw);
  const rx = Math.cos(p.yaw), rz = -Math.sin(p.yaw);
  let vL = p.vx * fx + p.vz * fz;
  let vR = p.vx * rx + p.vz * rz;
  const absVL = Math.abs(vL);
  const driftNow = inp.drift && vL > ph.driftMinSpeed;
  p.drifting = driftNow;

  // ---------- boost / DRS / ERS overtake (always instant while charge remains) ----------
  // BOOST_MIN: charge required to (re)ignite. Once latched it keeps firing until released or 0%.
  const BOOST_MIN = 0.04;
  const isDrsCar = cfg.gauge === 'drs';
  const inDrsZone = isDrsCar && tr.inDrs(p.s);
  const minBoostSpeed = 1.0; // fires right after GO even at low speed — no dead presses
  if (race.phase === 'race' && inp.boost && vL > minBoostSpeed && (p.boostLatch ? p.gauge > 0 : p.gauge >= BOOST_MIN)) {
    p.boostLatch = true;
  } else {
    p.boostLatch = false;
  }
  const canBoost = !!p.boostLatch;
  if (canBoost) p.gauge = Math.max(0, p.gauge - ph.boostDrain * st.boostDrain * h);
  else if (race.phase === 'race') p.gauge = Math.min(1, p.gauge + ph.gaugeRegen * st.gaugeRegen * h);
  if (p.gauge <= 0.0001) p.boostLatch = false;
  const boosting = canBoost && p.gauge >= 0;
  p.boosting = boosting;
  // F1: ERS overtake boost fires anywhere; inside a DRS zone the rear wing opens too for extra punch.
  p.drsActive = boosting && inDrsZone;
  p.ersActive = boosting && isDrsCar && !inDrsZone;
  const boostMul = 1 + (ph.boostMul - 1) * st.boostPower;
  const vmax = ph.maxSpeed * st.topSpeed * (boosting ? boostMul * (p.drsActive ? 1.03 : 1) : 1);

  if (p.inAir) {
    // v9 air time: no tire forces in the air — keep launch momentum, a touch of air steering
    p.yaw -= p.steer * 0.55 * h;
    p.drifting = false;
  } else if (race.phase === 'race' || race.phase === 'finished') {
    const finished = race.phase === 'finished';
    const thr = finished ? 0 : inp.throttle;
    const brk = finished ? 0.45 : inp.brake;
    if (thr > 0 && vL < vmax) {
      const a = ph.accel * st.accel * (boosting ? ph.boostAccel : 1) * Math.max(0, 1 - Math.pow(Math.max(0, vL) / vmax, 2.0));
      vL += a * thr * h;
    }
    if (brk > 0) {
      if (vL > 0.6) vL -= ph.brake * st.brake * brk * h;
      else vL = Math.max(vL - ph.accel * 0.55 * st.rev * brk * h, -ph.revMax);
    }
    if (thr === 0 && brk === 0) vL -= vL * 0.32 * h;
    if (vL > vmax) vL -= (vL - vmax) * 2.2 * h;

    // lateral grip
    const grip = (driftNow ? ph.driftGrip : ph.grip) * st.grip;
    vR *= Math.exp(-grip * h);
    // slide scrubs speed
    const slipNow = Math.abs(Math.atan2(vR, Math.max(absVL, 0.5)));
    if (driftNow) vL -= vL * ph.driftScrub * slipNow * 4 * h;

    // yaw
    const speedFac = clamp(absVL / 6.5, 0, 1) / (1 + absVL * ph.steerFalloff);
    // p.steer: +1 = steer to the driver's right (screen right).
    // World axes: forward = (sin yaw, cos yaw); car-local +x points to the driver's LEFT (Three.js camera looks along +z), so
    // a right turn decreases yaw.
    let yawRate = -p.steer * ph.steerRate * st.steer * speedFac * (vL >= 0 ? 1 : -1);
    if (driftNow) yawRate *= ph.driftYawMul;
    // in F1, high downforce keeps the car planted
    if (cfg.key === 'f1' && absVL > 20) yawRate *= 1.06;
    p.yaw += yawRate * h;

    // self-aligning torque toward velocity direction (prevents spin-out, gives counter-steer feel)
    if (absVL > 3) {
      const slip = Math.atan2(vR, absVL);
      const align = driftNow ? ph.alignDrift : ph.alignGrip;
      if (driftNow) {
        p.yaw += slip * align * h * smoothstep(0.10, 0.38, Math.abs(slip));
        if (Math.abs(slip) > 0.95) p.yaw += slip * 4.2 * h;
      } else {
        p.yaw += slip * align * h * 0.6;
      }
    }
  } else {
    vL = 0; vR = 0;
  }

  // rebuild velocity and integrate
  p.vx = fx * vL + rx * vR;
  p.vz = fz * vL + rz * vR;
  p.x += p.vx * h;
  p.z += p.vz * h;
  p.vLong = vL; p.vLat = vR;
  p.speed = Math.hypot(p.vx, p.vz);
}

function postPlayer(race, dt, inp) {
  const p = race.player, cfg = race.cfg, tr = race.track;
  // nearest track sample + wall collision (in TRACK frame, robust to car orientation)
  let nr = tr.nearest(p.x, p.z, p.idx, 45, tmpN);
  const limit = tr.halfWidth + tr.wallMargin;
  let wallImpact = 0;
  if (Math.abs(nr.lat) > limit) {
    const sign = Math.sign(nr.lat);
    const excess = Math.abs(nr.lat) - limit;
    const nx = tr.rightX[nr.idx], nz = tr.rightZ[nr.idx];
    p.x -= nx * sign * excess; p.z -= nz * sign * excess;
    // kill outward velocity component (in track frame)
    const vOut = p.vx * nx + p.vz * nz;
    if (vOut * sign > 0) {
      wallImpact = Math.abs(vOut);
      p.vx -= nx * vOut * 1.15; p.vz -= nz * vOut * 1.15;
      const scrub = clamp(1 - wallImpact * 0.016, 0.74, 0.97);
      p.vx *= scrub; p.vz *= scrub;
    }
    // re-project onto the track after clamping
    nr = tr.nearest(p.x, p.z, nr.idx, 10, nr);
  }
  // safety net: if the car somehow left the circuit completely, put it back on the centre line
  if (nr.dist2 > 55 * 55) {
    const pt = tr.pointAt(nr.s, 0, tmpP);
    p.x = pt.x; p.z = pt.z; p.yaw = pt.yaw; p.vx = 0; p.vz = 0; p.vLong = 0; p.vLat = 0; p.speed = 0;
    nr = tr.nearest(p.x, p.z, null, 0, nr);
  }
  if (wallImpact > 2 && p.wallCooldown <= 0) {
    race.shake = Math.min(1, race.shake + wallImpact * 0.05);
    audio.crash(Math.min(1, wallImpact / 15));
    p.wallCooldown = 0.3;
  }
  p.wallCooldown = Math.max(0, p.wallCooldown - dt);

  // progress / laps
  const prevS = p.s;
  p.s = nr.s; p.idx = nr.idx; p.lat = nr.lat;
  if (race.phase === 'race') {
    const d = wrapDelta(p.s - prevS, tr.L);
    if (Math.abs(d) < 40) p.totalDist += d;
    const newLaps = Math.floor(p.totalDist / tr.L);
    if (newLaps > p.lapsDone && p.totalDist > 0) {
      p.lapsDone = newLaps;
      if (newLaps >= 1) onLapComplete(race, newLaps);
    }
  }

  // ---- v9 ramps & air time (DRIFT / STREET dynamic maps) ----
  if (race.phase === 'race') {
    if (!p.inAir) {
      const hit = tr.rampAt(p.s, nr.lat);
      let launchRamp = null;
      if (hit) {
        const r = hit.ramp;
        p.onRamp = true; p.rampId = r.id;
        p.y = r.height * hit.progress;
        p.pitch = damp(p.pitch, r.angle, 18, dt);
        // launch at the ramp edge — robust even when a frame skips over the very end
        const willPass = p.s + Math.max(0, p.vLong) * dt >= r.s1 - 0.05;
        if (hit.progress >= 0.97 || (hit.progress >= 0.5 && willPass)) launchRamp = r;
      } else if (p.onRamp) {
        const r = tr.ramps[p.rampId];
        p.onRamp = false;
        if (r && p.s > r.s1 - 0.5 && p.s < r.s1 + Math.max(15, Math.abs(p.vLong) * 0.4) && Math.abs(nr.lat - r.lat) <= r.width / 2 + 0.5) launchRamp = r;
        else { p.y = 0; p.pitch = damp(p.pitch, 0, 12, dt); }
      } else {
        p.y = 0;
        p.pitch = damp(p.pitch, 0, 12, dt);
      }
      if (launchRamp) {
        if (p.vLong > 14) {
          // LAUNCH!
          p.inAir = true; p.airTime = 0; p.onRamp = false;
          p.y = launchRamp.height;
          p.vy = p.vLong * launchRamp.slope * 1.5 + 1.6 + (p.boosting ? 1.2 : 0);
          race.launchFlash = 1;
          race.fovPunchV += 6.5;
          if (audio && audio.pop) audio.pop('light', 0.75);
          showToast('JUMP!', 'AIR TIME!', 'air', 0.7);
        } else { p.y = 0; p.onRamp = false; }
      }
    }
    if (p.inAir) {
      p.airTime += dt;
      p.vy -= 26 * dt;
      p.y += p.vy * dt;
      p.pitch = damp(p.pitch, Math.atan2(p.vy, Math.max(Math.abs(p.vLong), 6)) * 0.85, 10, dt);
      // flying over another ramp deck? touch down on it (counts as a landing) instead of clipping through
      const over = tr.rampAt(p.s, nr.lat);
      if (over) {
        const hh = over.ramp.height * over.progress;
        if (p.y < hh) {
          const impact = Math.max(0, -p.vy);
          const air = p.airTime;
          p.inAir = false; p.vy = 0; p.y = hh; p.pitch = over.ramp.angle;
          p.airTotal += air; p.airJumps++;
          p.suspV = -clamp(impact * 0.34, 1.2, 7);
          const bonus = clamp(0.08 + air * 0.22, 0, 0.4);
          p.gauge = Math.min(1, p.gauge + bonus);
          showToast(`AIR TIME! +${Math.round(air * 100)}`, `부스트 게이지 +${Math.round(bonus * 100)}%`, 'air', 1.7);
          race.landFlash = 1;
          race.shake = Math.min(1, race.shake + clamp(impact / 20, 0.16, 0.55));
          if (audio && audio.land) audio.land(clamp(impact / 16, 0.25, 1));
          spawnLandSparks(p.x, p.z, impact);
          p.airTime = 0;
        }
      }
      if (p.inAir && p.y <= 0) {
        const impact = Math.max(0, -p.vy);
        const air = p.airTime;
        p.y = 0; p.vy = 0; p.inAir = false; p.pitch = 0; p.onRamp = false;
        p.airTotal += air; p.airJumps++;
        p.suspV = -clamp(impact * 0.34, 1.2, 7);
        const bonus = clamp(0.08 + air * 0.22, 0, 0.4);
        p.gauge = Math.min(1, p.gauge + bonus);
        const pts = Math.round(air * 100);
        showToast(`AIR TIME! +${pts}`, `부스트 게이지 +${Math.round(bonus * 100)}%`, 'air', 1.7);
        race.landFlash = 1;
        race.shake = Math.min(1, race.shake + clamp(impact / 20, 0.16, 0.55));
        race.fovPunchV -= clamp(impact * 0.5, 2, 9);
        if (audio && audio.land) audio.land(clamp(impact / 16, 0.25, 1));
        spawnLandSparks(p.x, p.z, impact);
      }
    }
  } else if (p.inAir || p.y > 0) {
    p.y = 0; p.vy = 0; p.inAir = false; p.pitch = 0; p.onRamp = false;
  }
  // suspension bounce spring (visual)
  p.suspV += (-p.suspY * 190 - p.suspV * 15) * dt;
  p.suspY += p.suspV * dt;

  // drift scoring
  const slipAng = Math.abs(Math.atan2(p.vLat, Math.max(Math.abs(p.vLong), 0.5)));
  p.slipAngle = slipAng;
  if (race.phase === 'race') {
    const sliding = p.speed > 9 && slipAng > 0.16 && p.vLong > 0 && !p.inAir;
    if (sliding) {
      p.chainTime += dt;
      p.driftIdle = 0;
      const mult = Math.min(10, 1 + Math.floor(p.chainTime / 1.1));
      if (mult > (p.lastCombo || 1)) audio.comboChime(mult);
      p.lastCombo = mult;
      p.combo = mult;
      const gain = slipAng * 57.3 * p.speed * dt * 0.5 * mult;
      p.pendingScore += gain;
      p.bestCombo = Math.max(p.bestCombo, mult);
      p.gauge = Math.min(1, p.gauge + cfg.phys.driftGaugeRate * dt * (0.5 + slipAng));
      // tyre smoke
      p.smokeAcc += dt * (24 + slipAng * 30);
      const fx = Math.sin(p.yaw), fz = Math.cos(p.yaw);
      const rx = Math.cos(p.yaw), rz = -Math.sin(p.yaw);
      while (p.smokeAcc > 1) {
        p.smokeAcc -= 1;
        const side = Math.random() < 0.5 ? -1 : 1;
        spawnSmoke(p.x - fx * 1.35 + rx * side * 0.8, 0.18, p.z - fz * 1.35 + rz * side * 0.8, p.vx * 0.15, p.vz * 0.15, cfg.key === 'drift');
      }
    } else if (p.chainTime > 0) {
      p.driftIdle += dt;
      if (p.driftIdle > 0.55) bankDrift(race);
    }
  }

  // gear / rpm
  const ratio = clamp(Math.abs(p.vLong) / (cfg.phys.maxSpeed * cfg.phys.boostMul), 0, 1);
  if (race.phase === 'countdown') {
    p.gear = 1;
    p.rpm = 0.14 + inp.throttle * 0.58 + Math.sin(race.countdownT * 22) * 0.012 * inp.throttle;
  } else {
    p.gear = clamp(Math.floor(ratio * cfg.phys.gearCount) + 1, 1, cfg.phys.gearCount);
    const band = ratio * cfg.phys.gearCount - (p.gear - 1);
    p.rpm = clamp(0.2 + band * 0.8 + (p.boosting ? 0.06 : 0), 0.1, 1);
  }
  p.kmh = p.speed * 3.6;
  if (p.kmh > p.topKmh) p.topKmh = p.kmh;

  // rank
  let rank = 1;
  for (const ai of race.ai) {
    if (ai.finished || ai.totalDist > p.totalDist) rank++;
  }
  if (race.multi && race.remotes) {
    for (const rem of race.remotes) {
      if (rem.finished || (rem.totalDist || 0) > p.totalDist) rank++;
    }
  }
  p.rank = rank;
}

function bankDrift(race) {
  const p = race.player;
  if (p.pendingScore > 8) {
    p.bankedScore += p.pendingScore;
    p.totalScore = p.bankedScore;
  }
  p.pendingScore = 0;
  p.chainTime = 0;
  p.combo = 1;
  p.lastCombo = 1;
  p.driftIdle = 0;
  $('driftBadge').classList.remove('live');
}

function onLapComplete(race, lapsDone) {
  const p = race.player, tr = race.track;
  const lapTime = race.raceTime - race.lapStart;
  race.lapTimes.push(lapTime);
  race.lapStart = race.raceTime;
  const sessionBest = Math.min(...race.lapTimes);
  // DRIFT challenge stages end on the stage timer, not on laps
  if (lapsDone >= race.totalLaps && race.rule !== 'drift') {
    finishRace(race);
  } else {
    const isBest = lapTime <= sessionBest + 1e-6;
    showToast(`LAP ${lapsDone} · ${fmtTime(lapTime)}`, isBest ? '★ BEST LAP' : `LAP ${lapsDone + 1}/${race.totalLaps}`, '', 2.0);
    audio.lapBeep();
  }
}

function resetToTrack() {
  if (state.screen !== 'race' || !R || state.paused || R.phase === 'finished') return;
  const p = R.player, tr = R.track;
  const pt = tr.pointAt(p.s, 0, tmpP);
  p.x = pt.x; p.z = pt.z; p.yaw = pt.yaw; p.vx = 0; p.vz = 0; p.steer = 0; p.vLong = 0; p.vLat = 0; p.speed = 0;
  p.y = 0; p.vy = 0; p.pitch = 0; p.inAir = false; p.onRamp = false;
  const nr = tr.nearest(p.x, p.z, null, 0, tmpN);
  p.idx = nr.idx; p.lat = nr.lat;
  showToast('리셋', '', '', 0.7);
}

// ---------------------------------------------------------------------------
// AI rivals
// ---------------------------------------------------------------------------
function updateAI(race, dt) {
  const tr = race.track, p = race.player, cfg = race.cfg, profile = race.aiProfile;
  if (!profile) return;
  for (const ai of race.ai) {
    if (ai.eliminated) { ai.speed = 0; ai.brakingVis = false; if (ai.car && ai.car.group) ai.car.group.visible = false; continue; }
    const idx = Math.floor(mod(ai.s / tr.ds, tr.n));
    let vTarget = profile[idx] * ai.skill;
    const diff = p.totalDist - ai.totalDist;
    let rubber = 1;
    if (diff > 25) rubber = 1 + clamp((diff - 25) / 170, 0, 0.06);
    else if (diff < -30) rubber = 1 - clamp((-diff - 30) / 170, 0, 0.05);
    const inZone = tr.inDrs(ai.s);
    const drs = cfg.gauge === 'drs' && inZone && ai.gauge > 0.03 && ai.speed > 15 && !ai.finished;
    ai.drsActive = drs;
    if (drs) { ai.gauge = Math.max(0, ai.gauge - 0.16 * dt); vTarget *= (race.aiCfg && race.aiCfg.drsMul) || cfg.ai.drsMul || 1; }
    else ai.gauge = Math.min(1, ai.gauge + 0.10 * dt);
    vTarget *= rubber;
    if (ai.finished) vTarget = Math.min(vTarget, 22);
    if (race.phase === 'countdown') ai.speed = 0;

    const decel = ai.speed > vTarget + 0.3;
    ai.brakingVis = decel;
    const ac = race.aiCfg || cfg.ai;
    if (ai.speed < vTarget) ai.speed = Math.min(vTarget, ai.speed + (ac.accel || cfg.ai.accel) * dt);
    else ai.speed = Math.max(vTarget, ai.speed - (ac.brake || cfg.ai.brake) * dt);

    const ds = ai.speed * dt;
    ai.s = mod(ai.s + ds, tr.L);
    if (race.phase === 'race' || race.phase === 'finished') ai.totalDist += ds;
    if (!ai.finished && ai.totalDist >= race.totalLaps * tr.L && race.phase === 'race') {
      ai.finished = true; ai.finishTime = race.raceTime;
    }

    // lane target: personal bias + inside line + avoidance
    const aheadIdx = Math.floor(mod((ai.s + 13) / tr.ds, tr.n));
    let targetLat = ai.laneBias + clamp(tr.kappa[aheadIdx] * 42, -2.4, 2.4) * cfg.ai.lineAmount * 0.55;
    for (const other of race.allCars) {
      if (other === ai) continue;
      const gap = other.totalDist - ai.totalDist;
      if (gap > 0.4 && gap < 14 && Math.abs(other.lat - ai.lat) < 2.4) {
        targetLat = other.lat + (ai.lat >= other.lat ? 1 : -1) * 2.2;
      }
    }
    const maxLat = tr.halfWidth - 1.35;
    targetLat = clamp(targetLat, -maxLat, maxLat);
    ai.lat = damp(ai.lat, targetLat, 1.4, dt);
    const pt = tr.pointAt(ai.s, ai.lat, tmpP);
    ai.x = pt.x; ai.z = pt.z; ai.yaw = pt.yaw; ai.idx = idx;

    const car = ai.car;
    car.group.position.set(ai.x, 0, ai.z);
    car.group.rotation.y = ai.yaw;
    // kappa > 0 bends the track toward car-local +x (the driver's left) -> negative steer value means left
    car.setSteer(-clamp(tr.kappa[aheadIdx] * 22, -1, 1));
    car.updateWheels(dt, ai.speed);
    car.setBrake(decel);
    car.setBoost(drs);
    car.setDRS(drs);
  }
  // player <-> AI soft collisions
  if (race.phase === 'race') {
    for (const ai of race.ai) {
      if (ai.eliminated) continue;
      const dx = p.x - ai.x, dz = p.z - ai.z;
      const d = Math.hypot(dx, dz);
      if (d < 2.1) {
        const nx = dx / (d || 1), nz = dz / (d || 1);
        const push = 2.1 - d;
        p.x += nx * push * 0.85; p.z += nz * push * 0.85;
        const avx = ai.speed * Math.sin(ai.yaw), avz = ai.speed * Math.cos(ai.yaw);
        const rel = (p.vx - avx) * nx + (p.vz - avz) * nz;
        if (rel < 0) {
          p.vx -= nx * rel * 0.9; p.vz -= nz * rel * 0.9;
          ai.speed *= 0.985;
          race.shake = Math.min(1, race.shake + 0.22);
        }
        const nr = tr.nearest(p.x, p.z, p.idx, 12, tmpN);
        p.idx = nr.idx; p.s = nr.s; p.lat = nr.lat;
      }
    }
  }
}

// ---------------------------------------------------------------------------
// Countdown / race flow
// ---------------------------------------------------------------------------
function updateRaceFlow(race, dt) {
  if (race.phase === 'countdown') {
    if (race.multi && race.multiStartAt) {
      // synced start: everyone's 5 lights turn on/off against the shared startAt timestamp
      race.countdownT = mp.COUNTDOWN_SEC - (race.multiStartAt - mp.serverNow()) / 1000;
    } else {
      race.countdownT += dt;
    }
    const t0 = 0.85, stepT = 0.5;
    const want = Math.min(5, Math.max(0, Math.floor((race.countdownT - t0) / stepT) + 1));
    if (race.countdownT < t0) {
      setStartLightsDom(0, true, false);
      world.setGantry(0);
    } else if (race.countdownT < t0 + 5 * stepT) {
      if (want > race.lightsOn) {
        race.lightsOn = want;
        race.lightsSeen = Math.max(race.lightsSeen || 0, want);
        setStartLightsDom(race.lightsOn, true, false);
        world.setGantry(race.lightsOn);
        audio.countBeep();
      }
    } else {
      // GO!
      race.phase = 'race';
      race.raceTime = 0;
      race.lapStart = 0;
      race.goTimer = 1.15;
      setStartLightsDom(5, true, true);
      world.setGantry(6);
      showToast('GO!', '', 'go', 1.0);
      audio.goBeep();
    }
  }
  if (race.phase === 'race') {
    race.raceTime += dt;
    if (race.goTimer > 0) {
      race.goTimer -= dt;
      if (race.goTimer <= 0) {
        setStartLightsDom(0, false, false);
        world.setGantry(0);
      }
    }
    // v9 — DRIFT challenge: the stage timer ends the run and the score decides the stars
    if (race.rule === 'drift' && race.stage && race.stage.timeLimit && race.raceTime >= race.stage.timeLimit) {
      race.timeUp = true;
      finishRace(race);
      return;
    }
    if (race.rule === 'knockout' && race.ko && !race.ko.done) updateKnockout(race, dt);
  }
}

// v9 KNOCKOUT rule — every koInterval seconds the last-place car (player or AI) is eliminated; last one standing wins.
function updateKnockout(race, dt) {
  const ko = race.ko;
  if (!ko || ko.done) return;
  if (race.raceTime < ko.nextAt) return;
  const p = race.player;
  const alive = [{ isPlayer: true, d: p.totalDist }, ...race.ai.filter((a) => !a.eliminated).map((a) => ({ isPlayer: false, ai: a, d: a.totalDist }))];
  if (alive.length <= 1) return;
  let low = alive[0];
  for (const c of alive) if (c.d < low.d) low = c;
  const round = ko.round + 1;
  ko.round = round;
  if (low.isPlayer) {
    ko.eliminated.push('YOU');
    ko.done = true;
    race.koResult = { won: false, survived: Math.max(0, round - 1), place: alive.length, totalCars: race.totalCars, round };
    p.rank = alive.length;
    showToast('ELIMINATED!', `${round}라운드 탈락 · ${alive.length}위`, 'bad', 1.8);
    if (audio) audio.crash(0.6);
    finishRace(race);
    return;
  }
  const ai = low.ai;
  ai.eliminated = true;
  ai.finished = true;
  ai.finishTime = race.raceTime;
  if (ai.car && ai.car.group) ai.car.group.visible = false;
  ko.eliminated.push(ai.name);
  const remain = alive.length - 1;
  showToast(`${ai.name} OUT!`, `녹아웃 ${round} · 남은 ${remain}대`, '', 1.7);
  if (audio) audio.comboChime(2);
  if (remain <= 1) {
    ko.done = true;
    race.koResult = { won: true, survived: round, place: 1, totalCars: race.totalCars, round };
    finishRace(race);
    return;
  }
  ko.nextAt += ko.interval || 20;
}

function finishRace(race) {
  const p = race.player, cfg = race.cfg;
  if (race.phase === 'finished') return;
  bankDrift(race);
  race.phase = 'finished';
  p.finished = true;
  p.finishTime = race.raceTime;
  setStartLightsDom(0, false, false);
  world.setGantry(0);
  audio.engineOn(true);
  audio.finishBeep();
  if (bgm) bgm.setMode('finish');
  // cinematic ending: the car keeps cruising on autopilot with an orbiting camera
  race.cine = { t: 0 };
  document.body.classList.add('cine');
  const total = race.raceTime;
  const laps = race.lapTimes.slice();
  const sessionBest = laps.length ? Math.min(...laps) : total;
  let rank = p.rank;
  if (race.rule === 'knockout' && race.koResult) rank = race.koResult.won ? 1 : race.koResult.place;
  const res = { mode: race.mode, total, laps, sessionBest, rank, totalCars: race.totalCars, driftScore: p.bankedScore, maxCombo: p.bestCombo, topKmh: p.topKmh, newFlags: {},
    rule: race.rule || 'free', mapId: race.mapId || null, stageId: race.stage ? race.stage.id : null,
    timeUp: !!race.timeUp, cuts: race.cuts || null, knockout: race.koResult || null,
    airTotal: p.airTotal || 0, airJumps: p.airJumps || 0 };
  if (race.multi) {
    // finish place is decided by the server (report order) so every client shows identical standings
    const roomRes = (race.multi.room && race.multi.room.results) || {};
    res.rank = Math.max(1, Object.keys(roomRes).filter((k) => k !== race.multi.pid).length + 1);
    race.result = res;
    mp.reportFinish({ name: getDriverName(), finishTime: res.total, carId: race.carDef ? race.carDef.id : null, carName: race.carDef ? race.carDef.name : '' })
      .catch(() => null)
      .then((rec) => {
        if (rec && rec.place) { res.rank = Number(rec.place) || res.rank; p.rank = res.rank; }
        if (race.result === res) finalizeRace(race, res, true);
      });
    return;
  }
  finalizeRace(race, res, false);
}

// Shared tail of finishRace: standings -> records -> rewards -> results panel.
function finalizeRace(race, res, isMulti) {
  const p = race.player;
  res.standings = buildStandings(race, res);
  const mine = res.standings.find((s) => s.me);
  if (mine) { res.rank = mine.place; p.rank = mine.place; }
  const rank = res.rank;
  // persist records
  let saved = false;
  if (records.setBestLap(race.mode, res.sessionBest)) { res.newFlags.lap = true; saved = true; }
  if (race.mode === 'drift') {
    if (records.setBestScore(race.mode, p.bankedScore)) { res.newFlags.score = true; saved = true; }
  } else {
    if (records.setBestRank(race.mode, rank)) { res.newFlags.rank = true; saved = true; }
    if (records.setBestTotal(race.mode, res.total)) { res.newFlags.total = true; saved = true; }
  }
  if (saved) records.save();
  res.saved = saved;
  // CR / GEM rewards (garage economy)
  res.reward = garage.grantReward(race.mode, res);
  admin.logActivity('race', `${race.mode.toUpperCase()} 완주 · ${rank}위 · +${garage.formatCR(res.reward.cr)} CR / +${res.reward.gem} GEM`);
  if (isMulti) {
    const bonus = garage.grantMultiBonus(rank);
    res.multiBonus = bonus;
    res.reward.cr += bonus.cr;
    res.reward.lines.push({ label: bonus.label, cr: bonus.cr });
  }
  race.result = res;
  // v9 — season career: stars, first-clear / new-star bonus (CR + GEM, cloud synced via garage save)
  if (race.stage) {
    const ev = career.evaluateStars(race.stage, race, res);
    res.stars = ev.stars;
    res.starDetail = ev.detail;
    res.stageName = race.stage.name;
    res.stageIdx = race.stage.idx;
    res.stageCat = race.stage.cat;
    const ci = career.grantStage(race.stage, ev.stars);
    res.career = ci;
    for (const l of ci.lines) res.reward.lines.push({ label: l.label, cr: l.cr, gem: l.gem || 0 });
    res.reward.cr += ci.cr;
    res.reward.gem += ci.gem;
    admin.logActivity('career', `${race.stage.name} ★${ev.stars} (${ev.detail}) · +${ci.cr} CR / +${ci.gem} GEM`);
  }
  try { cloud.pushRecords(records.data); } catch (e) {}
  showResults(race);
  refreshTitleRecords();
  refreshHomeBest();
  refreshCreditsUI();
  applyTouchUI();
}

function escHtml(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function getDriverName() { return cloud.getNick() || mp.getRacerName(); }
function getMyDisplayName(race) { return cloud.getNick() || (race && race.multi ? mp.getRacerName() : 'YOU'); }

// Full finishing order for both single (player + AI rivals) and friend rooms (all connected drivers).
function buildStandings(race, res) {
  const L = race.track.L, totalLaps = race.totalLaps;
  const rows = [];
  if (race.multi) {
    const room = (race.multi.room) || {};
    const players = room.players || {};
    const results = room.results || {};
    const live = room.live || {};
    const myPid = race.multi.pid;
    for (const [pid, pl] of Object.entries(players)) {
      if (!pl || !pl.pid) continue;
      const isMe = pid === myPid;
      let finished = false, time = 0, dist = 0, placeHint = 0;
      const rr = results[pid];
      if (rr && rr.place) placeHint = Number(rr.place) || 0;
      if (isMe) {
        finished = true; time = res.total; dist = Math.max(race.player.totalDist, totalLaps * L + 0.01);
        if (!placeHint) placeHint = res.rank || 0;
      } else {
        const rem = race.remotes ? race.remotes.find((x) => x.pid === pid) : null;
        if (rr) { finished = true; time = Number(rr.finishTime) || 0; dist = totalLaps * L + 0.01; }
        else if (rem) { finished = !!rem.finished; time = rem.finishTime || 0; dist = Number(rem.totalDist) || 0; }
        else if (live[pid]) { finished = !!live[pid].finished; dist = Number(live[pid].d) || 0; }
      }
      rows.push({ name: pl.name || 'RACER', carName: pl.carName || '', me: isMe, finished, time, dist, placeHint, place: 0 });
    }
  } else if (race.rule === 'knockout') {
    // v9 knockout standings: survivors first (by distance), then eliminated cars (latest elimination ranks higher)
    const meName = getMyDisplayName(race);
    const p = race.player, ko = race.ko || {};
    const elimList = ko.eliminated || [];
    const alive = [], out = [];
    const totalLapsL = totalLaps * L;
    for (const ai of race.ai) {
      if (ai.eliminated) {
        out.push({ name: ai.name, carName: '', me: false, finished: true, time: ai.finishTime || 0, dist: ai.totalDist, eliminated: true, elimIdx: elimList.indexOf(ai.name) });
      } else {
        alive.push({ name: ai.name, carName: '', me: false, finished: false, time: 0, dist: ai.totalDist });
      }
    }
    const playerOut = !!race.koResult && !race.koResult.won;
    if (playerOut) {
      out.push({ name: meName, carName: race.carDef ? race.carDef.name : '', me: true, finished: true, time: res.total, dist: p.totalDist, eliminated: true, elimIdx: elimList.indexOf('YOU') });
    } else {
      alive.push({ name: meName, carName: race.carDef ? race.carDef.name : '', me: true, finished: true, time: res.total, dist: Math.max(p.totalDist, totalLapsL + 0.01) });
    }
    alive.sort((a, b) => (b.dist || 0) - (a.dist || 0));
    out.sort((a, b) => (b.elimIdx || 0) - (a.elimIdx || 0));
    const rows = [...alive, ...out];
    rows.forEach((r, i) => { r.place = i + 1; });
    return rows;
  } else {
    const meName = getMyDisplayName(race);
    for (const c of race.allCars) {
      if (c === race.player) {
        rows.push({ name: meName, carName: race.carDef ? race.carDef.name : '', me: true, finished: true, time: res.total, dist: Math.max(c.totalDist, totalLaps * L + 0.01), place: 0 });
      } else {
        rows.push({ name: c.name || 'RIVAL', carName: '', me: false, finished: !!c.finished, time: c.finishTime || 0, dist: Number(c.totalDist) || 0, place: 0 });
      }
    }
  }
  rows.sort((a, b) => {
    if (a.finished !== b.finished) return a.finished ? -1 : 1;
    if (a.finished) {
      if (a.placeHint && b.placeHint && a.placeHint !== b.placeHint) return a.placeHint - b.placeHint;
      return (a.time || 1e9) - (b.time || 1e9) || ((a.placeHint || 0) - (b.placeHint || 0));
    }
    return (b.dist || 0) - (a.dist || 0);
  });
  rows.forEach((r, i) => { r.place = (r.finished && r.placeHint) ? r.placeHint : (i + 1); });
  return rows;
}

function ordinal(n) {
  const v = Math.max(1, Math.round(Number(n) || 1));
  const suf = ['TH', 'ST', 'ND', 'RD'];
  const k = v % 100 >= 11 && v % 100 <= 13 ? 0 : (v % 10 <= 3 ? v % 10 : 0);
  return `${v}${suf[k]}`;
}

function renderResultsStandings(race) {
  const res = race.result; if (!res) return;
  const standings = res.standings || [];
  const el = $('resStandings'); if (!el) return;
  const totalLaps = race.totalLaps, L = race.track.L;
  el.innerHTML = standings.map((s) => {
    let right;
    if (s.eliminated) right = '<em class="rs-out">OUT</em>';
    else if (s.finished) right = fmtTime(s.time);
    else right = `+${Math.max(0, Math.round(totalLaps * L - (s.dist || 0)))}m`;
    return `<div class="res-standing ${s.me ? 'me' : ''} ${s.place === 1 ? 'first' : ''} ${s.eliminated ? 'elim' : ''}" data-place="${s.place}">
      <span class="rs-place">${s.place}</span>
      <span class="rs-name">${escHtml(s.name)}${s.me ? '<em>ME</em>' : ''}${s.carName ? `<small>${escHtml(s.carName)}</small>` : ''}</span>
      <b class="rs-time">${right}</b>
    </div>`;
  }).join('');
}

// ---- v9 results: 3-step flow (1 cinematic badge -> 2 standings -> 3 rewards) ----
function setResultsStep(n) {
  const el = $('results'); if (!el) return;
  const step = clamp(Number(n) || 1, 1, 3);
  el.dataset.step = String(step);
  el.querySelectorAll('.res-step').forEach((s) => s.classList.toggle('active', Number(s.dataset.step) === step));
  if (R && R.result) {
    if (step === 2) renderResultsStandings(R);
    if (step === 3) startRewardCountUp(R.result);
  }
}
function advanceResults() {
  const el = $('results');
  if (!el || el.classList.contains('hidden') || !R || !R.result) return;
  const cur = Number(el.dataset.step) || 1;
  if (cur < 3) { setResultsStep(cur + 1); if (audio && audio.lapBeep) audio.lapBeep(); }
}
let rewardCountRaf = 0;
function startRewardCountUp(res) {
  cancelAnimationFrame(rewardCountRaf);
  const rw = res.reward || { cr: 0, gem: 0 };
  const crEl = $('resCr'), gemEl = $('resGem');
  if (!crEl || !gemEl) return;
  const t0 = performance.now(), dur = 850;
  const tick = (now) => {
    const t = clamp((now - t0) / dur, 0, 1);
    const e = 1 - Math.pow(1 - t, 3);
    crEl.textContent = `+${garage.formatCR(rw.cr * e)}`;
    gemEl.textContent = `+${Math.round(rw.gem * e)}`;
    if (t < 1) rewardCountRaf = requestAnimationFrame(tick);
    else { crEl.textContent = `+${garage.formatCR(rw.cr)}`; gemEl.textContent = `+${rw.gem}`; }
  };
  crEl.textContent = '+0'; gemEl.textContent = '+0';
  rewardCountRaf = requestAnimationFrame(tick);
}

function showResults(race) {
  const res = race.result, cfg = race.cfg;
  const standings = res.standings && res.standings.length ? res.standings : buildStandings(race, res);
  res.standings = standings;
  const ranked = race.totalCars > 1 && res.rule !== 'time' && res.rule !== 'drift';
  // ---- Step 1: cinematic finish badge ----
  const badge = $('resBadge'), kicker = $('resBadgeKicker'), bsub = $('resBadgeSub');
  if (badge) {
    if (res.timeUp) badge.textContent = 'TIME UP';
    else if (ranked) badge.textContent = ordinal(res.rank);
    else badge.textContent = 'FINISH';
    badge.classList.toggle('win', ranked && res.rank === 1);
    badge.classList.toggle('fail', res.timeUp || (res.rule === 'knockout' && res.knockout && !res.knockout.won));
  }
  if (kicker) kicker.textContent = `${cfg.title} · ${race.track.name || cfg.sub}${race.multi ? ' · FRIEND ROOM' : ''}`;
  if (bsub) bsub.textContent = race.stage ? `STAGE ${race.stage.idx} · ${race.stage.name}` : (res.rule === 'knockout' ? 'KNOCKOUT SURVIVAL' : 'RACE COMPLETE');
  // ---- Step 2: standings card header ----
  $('resKicker').textContent = race.multi ? 'MULTI · FRIEND ROOM · RACE COMPLETE' : `${cfg.title} · ${race.track.name || cfg.sub}`;
  $('resTitle2').textContent = res.rule === 'knockout' ? '녹아웃 결과' : '순위';
  renderResultsStandings(race);
  // ---- Step 3: rewards & next actions ----
  $('resKicker3').textContent = race.stage ? `STAGE ${race.stage.idx} · ${race.stage.name} · REWARD` : 'RACE COMPLETE · REWARD';
  $('resTitle').textContent = res.timeUp ? 'TIME UP' : (ranked && res.rank === 1 ? 'WINNER!' : 'FINISH!');
  const rankEl = $('resRank');
  if (res.rule === 'drift') rankEl.textContent = `${Math.round(res.driftScore).toLocaleString('en-US')} PTS`;
  else if (res.rule === 'time') rankEl.textContent = fmtTime(res.total);
  else rankEl.textContent = `${res.rank}위 / ${standings.length}`;
  // stars (career stages)
  const starsEl = $('resStars');
  if (starsEl) {
    if (race.stage) {
      const got = Number(res.stars) || 0;
      starsEl.classList.remove('hidden');
      starsEl.innerHTML = [1, 2, 3].map((n) => `<i class="res-star ${got >= n ? 'on' : ''}" style="--d:${n * 120}ms">★</i>`).join('') + `<span class="res-star-txt">${got > 0 ? `★ ${got} 달성` : '목표 미달'}</span>`;
    } else { starsEl.classList.add('hidden'); starsEl.innerHTML = ''; }
  }
  const cnote = $('resCareerNote');
  if (cnote) {
    if (race.stage && res.career) {
      const ci = res.career;
      const bits = [];
      if (res.starDetail) bits.push(`기록: ${res.starDetail}`);
      if (ci.firstClear) bits.push('첫 클리어 보너스 획득!');
      else if (ci.improved) bits.push(`새 별 ${ci.best - ci.prev}개 달성!`);
      else if (ci.best >= 3) bits.push('최고 기록 ★3 유지');
      else if (res.stars === 0) bits.push('★1 목표를 넘겨야 클리어돼요');
      if (ci.unlockedNext && ci.nextStageName) bits.push(`다음 스테이지 해금: ${ci.nextStageName}`);
      cnote.innerHTML = bits.map((b) => `<span>${escHtml(b)}</span>`).join('');
      cnote.classList.remove('hidden');
    } else { cnote.classList.add('hidden'); cnote.innerHTML = ''; }
  }
  const rows = [];
  if (res.rule === 'drift') {
    rows.push(['DRIFT SCORE', Math.round(res.driftScore).toLocaleString('en-US')]);
    rows.push(['MAX COMBO', `x${res.maxCombo}`]);
    rows.push(['TOTAL TIME', fmtTime(res.total)]);
  } else if (res.rule === 'time' && res.cuts) {
    rows.push(['TOTAL TIME', fmtTime(res.total)]);
    res.cuts.forEach((c, i) => rows.push([`★${i + 1} 컷 타임`, fmtTime(c)]));
    rows.push(['BEST LAP', fmtTime(res.sessionBest)]);
  } else {
    rows.push(['TOTAL TIME', fmtTime(res.total)]);
    rows.push(['BEST LAP', fmtTime(res.sessionBest)]);
    rows.push(['TOP SPEED', `${Math.round(res.topKmh)} km/h`]);
    if (res.airJumps) rows.push(['AIR TIME', `${res.airTotal.toFixed(2)}s · ${res.airJumps}회`]);
    rows.push(['DRIFT SCORE', Math.round(res.driftScore).toLocaleString('en-US')]);
    if (res.rule !== 'knockout') res.laps.forEach((t, i) => rows.push([`LAP ${i + 1}`, fmtTime(t)]));
  }
  $('resRows').innerHTML = rows.map((r) => `<div class="res-row"><span>${r[0]}</span><b>${r[1]}</b></div>`).join('');
  // reward breakdown (CR / GEM)
  const rw = res.reward || { cr: 0, gem: 0, lines: [] };
  const rcEl = $('resCr'), rgEl = $('resGem');
  if (rcEl) rcEl.textContent = `+${garage.formatCR(rw.cr)}`;
  if (rgEl) rgEl.textContent = `+${rw.gem}`;
  const rlEl = $('resRewardLines');
  if (rlEl) rlEl.innerHTML = rw.lines.map((l, i) => `<span class="rw-line" style="--d:${i * 70}ms"><i>${escHtml(l.label)}</i><b>${l.cr ? `+${garage.formatCR(l.cr)} CR` : ''}${l.cr && l.gem ? ' · ' : ''}${l.gem ? `+${l.gem} GEM` : ''}</b></span>`).join('');
  const rtEl = $('resTotal');
  if (rtEl) rtEl.textContent = `보유: ${garage.formatCR(garage.getCR())} CR · ${garage.getGEM()} GEM`;
  const flags = res.newFlags;
  const rec = $('resRecord');
  if (flags.lap || flags.score || flags.rank || flags.total) {
    const parts = [];
    if (flags.lap) parts.push('BEST LAP');
    if (flags.score) parts.push('BEST DRIFT SCORE');
    if (flags.rank) parts.push('BEST RANK');
    if (flags.total) parts.push('BEST TOTAL');
    rec.textContent = `★ NEW RECORD — ${parts.join(' · ')}`;
    rec.classList.remove('hidden');
  } else rec.classList.add('hidden');
  // buttons
  const nextStage = race.stage ? career.getStage(race.stage.cat, race.stage.idx + 1) : null;
  const canNext = !!(race.stage && nextStage && res.career && res.career.best >= 1);
  $('resNextStage').classList.toggle('hidden', !canNext);
  if (canNext) $('resNextStage').textContent = `다음 스테이지 ▶`;
  $('resRetry').classList.toggle('hidden', !!race.multi);
  $('resRetry').textContent = race.stage ? '한 판 더 하기' : '한 판 더 하기';
  $('resQuit').classList.toggle('hidden', !!race.multi);
  if (race.stage) $('resQuit').textContent = '스테이지 목록';
  else $('resQuit').textContent = '모드 선택';
  $('resRoom').classList.toggle('hidden', !race.multi);
  $('resHome').classList.remove('hidden');
  const rEl = $('results');
  rEl.classList.remove('hidden');
  rEl.classList.add('res-v9');
  setResultsStep(1);
  $('touch').classList.add('hidden');
  window.__resultsShownAt = performance.now();
}

// ---------------------------------------------------------------------------
// Camera
// ---------------------------------------------------------------------------
function updateCamera(race, dt) {
  const p = race.player, cfg = race.cfg;
  if (race.phase === 'finished' && race.cine) { updateCineCamera(race, dt); return; }
  if (race.qaCam) {
    // QA orbit camera: az = 0 looks from the front (+z), az = PI from behind
    const c = race.qaCam;
    const fxc = Math.sin(p.yaw), fzc = Math.cos(p.yaw), rxc = Math.cos(p.yaw), rzc = -Math.sin(p.yaw);
    camera.position.set(p.x + (fxc * Math.cos(c.az) + rxc * Math.sin(c.az)) * c.dist, c.y, p.z + (fzc * Math.cos(c.az) + rzc * Math.sin(c.az)) * c.dist);
    camLookCur.set(p.x, c.look, p.z);
    camera.lookAt(camLookCur);
    camera.fov = c.fov; camera.updateProjectionMatrix();
    if (playerCar) playerCar.group.visible = true;
    return;
  }
  const speedRatio = clamp(p.speed / cfg.phys.maxSpeed, 0, 1.2);
  const boost = p.boosting ? 1 : 0;
  let mode = race.camMode;
  if (race.phase === 'countdown') mode = 'intro';
  // v9 dynamic FOV punch (boost / DRS / 280km/h+) — spring with elastic kick-back on landings
  const punchTarget = (race.phase === 'race' && mode !== 'intro') ? (p.boosting ? (p.drsActive ? 16 : 14) : (p.kmh > 280 ? 6 : 0)) : 0;
  race.fovPunchV = (race.fovPunchV || 0) + ((punchTarget - (race.fovPunch || 0)) * 60 - (race.fovPunchV || 0) * 8.5) * dt;
  race.fovPunch = clamp((race.fovPunch || 0) + race.fovPunchV * dt, -8, 28);
  const fx = Math.sin(p.yaw), fz = Math.cos(p.yaw);
  const rx = Math.cos(p.yaw), rz = -Math.sin(p.yaw);
  race.shake = Math.max(0, race.shake - dt * 1.9);
  const t = performance.now() * 0.001;
  let targetRoll = 0, targetFov = cfg.fovBase, fxI = 0;
  // bumper cam sits inside the car: hide the player mesh there, show a light pool instead
  if (playerCar) playerCar.group.visible = mode !== 'bumper';
  if (bumperPool) {
    if (mode === 'bumper' && cfg.key !== 'f1') {
      bumperPool.visible = true;
      bumperPool.position.set(p.x + fx * 6.8, 0.055, p.z + fz * 6.8);
      bumperPool.rotation.y = p.yaw;
      bumperPool.scale.set(5.4, 1, 11.5);
    } else bumperPool.visible = false;
  }

  if (mode === 'bumper') {
    const b = cfg.camBumper;
    camera.position.set(p.x + fx * b.z, b.h + p.y, p.z + fz * b.z);
    let lookYaw = p.yaw;
    if (p.speed > 6) {
      const velYaw = Math.atan2(p.vx, p.vz);
      const slip = wrapAngle(velYaw - p.yaw);
      lookYaw = p.yaw + clamp(slip, -0.65, 0.65) * 0.55;
    }
    const lookX = p.x + Math.sin(lookYaw) * 14, lookZ = p.z + Math.cos(lookYaw) * 14;
    const amp = (0.003 + Math.max(0, speedRatio - 0.5) * 0.03 + boost * 0.05 + race.shake * 0.12 + (p.kmh > 280 ? 0.006 : 0));
    const sx = (Math.sin(t * 37.1) + Math.sin(t * 53.7) * 0.6) * amp;
    const sy = (Math.sin(t * 41.3) + Math.sin(t * 61.1) * 0.6) * amp;
    camera.position.x += rx * sx; camera.position.z += rz * sx; camera.position.y += Math.abs(sy);
    camLookCur.x = damp(camLookCur.x, lookX + rx * sx * 0.4, 26, dt);
    camLookCur.y = damp(camLookCur.y, b.h + 0.12 + p.y + sy, 26, dt);
    camLookCur.z = damp(camLookCur.z, lookZ + rz * sx * 0.4, 26, dt);
    targetRoll = -p.steer * 0.05 - clamp(p.vLat / 42, -1, 1) * 0.03;
    targetFov = cfg.fovBase + Math.min(1, speedRatio) * cfg.fovRange + boost * 2 + race.fovPunch;
    fxI = clamp((speedRatio - 0.55) / 0.45, 0, 1) * 0.55 + boost * 0.6 + (p.drifting ? 0.14 : 0) + (p.kmh > 280 ? 0.25 : 0);
  } else if (mode === 'hood') {
    // bonnet / cockpit / F1 T-cam: the front of the car stays visible in frame
    const hd = cfg.camHood;
    camera.position.set(p.x + fx * hd.z, hd.h + p.y, p.z + fz * hd.z);
    let lookYaw = p.yaw;
    if (p.speed > 6) {
      const velYaw = Math.atan2(p.vx, p.vz);
      const slip = wrapAngle(velYaw - p.yaw);
      lookYaw = p.yaw + clamp(slip, -0.65, 0.65) * 0.45;
    }
    const lookX = p.x + Math.sin(lookYaw) * 16, lookZ = p.z + Math.cos(lookYaw) * 16;
    const amp = (0.002 + Math.max(0, speedRatio - 0.5) * 0.024 + boost * 0.04 + race.shake * 0.1 + (p.kmh > 280 ? 0.005 : 0));
    const sx = (Math.sin(t * 36.3) + Math.sin(t * 54.1) * 0.6) * amp;
    const sy = (Math.sin(t * 40.7) + Math.sin(t * 60.3) * 0.6) * amp;
    camera.position.x += rx * sx; camera.position.z += rz * sx; camera.position.y += Math.abs(sy);
    camLookCur.x = damp(camLookCur.x, lookX + rx * sx * 0.4, 26, dt);
    camLookCur.y = damp(camLookCur.y, hd.lookY + p.y + sy, 26, dt);
    camLookCur.z = damp(camLookCur.z, lookZ + rz * sx * 0.4, 26, dt);
    targetRoll = -p.steer * 0.03 - clamp(p.vLat / 42, -1, 1) * 0.02;
    targetFov = cfg.fovBase + Math.min(1, speedRatio) * cfg.fovRange * 0.9 + boost * 2 + race.fovPunch;
    fxI = clamp((speedRatio - 0.55) / 0.45, 0, 1) * 0.5 + boost * 0.6 + (p.drifting ? 0.12 : 0) + (p.kmh > 280 ? 0.25 : 0);
  } else if (mode === 'chase') {
    const c = cfg.camChase;
    const back = c.dist + boost * 0.45;
    const tx = p.x - fx * back, tz = p.z - fz * back;
    camera.position.x = damp(camera.position.x, tx, 9, dt);
    camera.position.y = damp(camera.position.y, c.h + p.y * 0.85, 7, dt);
    camera.position.z = damp(camera.position.z, tz, 9, dt);
    const amp = (0.002 + Math.max(0, speedRatio - 0.55) * 0.018 + boost * 0.03 + race.shake * 0.1 + (p.kmh > 280 ? 0.004 : 0));
    camera.position.x += rx * Math.sin(t * 33.1) * amp;
    camera.position.y += Math.sin(t * 47.3) * amp;
    camLookCur.x = damp(camLookCur.x, p.x + fx * c.lookAhead, 12, dt);
    camLookCur.y = damp(camLookCur.y, 1.1 + p.y * 0.9, 12, dt);
    camLookCur.z = damp(camLookCur.z, p.z + fz * c.lookAhead, 12, dt);
    targetRoll = -p.steer * 0.016;
    targetFov = cfg.chaseFov + Math.min(1, speedRatio) * cfg.fovRange * 0.8 + boost * 2 + race.fovPunch;
    fxI = clamp((speedRatio - 0.6) / 0.4, 0, 1) * 0.45 + boost * 0.55 + (p.kmh > 280 ? 0.25 : 0);
  } else if (mode === 'far') {
    const c = cfg.camFar;
    const back = c.dist + boost * 0.5;
    const tx = p.x - fx * back, tz = p.z - fz * back;
    camera.position.x = damp(camera.position.x, tx, 5.5, dt);
    camera.position.y = damp(camera.position.y, c.h + p.y * 0.9, 5, dt);
    camera.position.z = damp(camera.position.z, tz, 5.5, dt);
    camLookCur.x = damp(camLookCur.x, p.x + fx * c.lookAhead, 9, dt);
    camLookCur.y = damp(camLookCur.y, 0.85 + p.y * 0.9, 9, dt);
    camLookCur.z = damp(camLookCur.z, p.z + fz * c.lookAhead, 9, dt);
    targetRoll = -p.steer * 0.01;
    targetFov = cfg.chaseFov + 3 + Math.min(1, speedRatio) * cfg.fovRange * 0.6 + boost * 2 + race.fovPunch;
    fxI = clamp((speedRatio - 0.6) / 0.4, 0, 1) * 0.35 + boost * 0.45 + (p.kmh > 280 ? 0.25 : 0);
  } else { // countdown intro
    const c = cfg.camChase;
    const ang = p.yaw + 0.3;
    const dist = c.dist + 1.8 - Math.min(1.0, race.countdownT * 0.25);
    const tx = p.x - Math.sin(ang) * dist, tz = p.z - Math.cos(ang) * dist;
    camera.position.x = damp(camera.position.x, tx, 4, dt);
    camera.position.y = damp(camera.position.y, c.h + 0.45, 4, dt);
    camera.position.z = damp(camera.position.z, tz, 4, dt);
    camLookCur.x = damp(camLookCur.x, p.x + fx * 10, 6, dt);
    camLookCur.y = damp(camLookCur.y, 1.6, 6, dt);
    camLookCur.z = damp(camLookCur.z, p.z + fz * 10, 6, dt);
    targetFov = cfg.chaseFov + 4;
  }
  camera.lookAt(camLookCur);
  race.roll = damp(race.roll, targetRoll, 8, dt);
  camera.rotateZ(race.roll);
  race.fov = damp(race.fov, targetFov, boost ? 9 : 6, dt);
  if (Math.abs(camera.fov - race.fov) > 0.02) {
    camera.fov = race.fov;
    camera.updateProjectionMatrix();
  }
  race.fxIntensity = damp(race.fxIntensity || 0, fxI, 6, dt);
}

// ---------------------------------------------------------------------------
// Speed lines overlay (2D canvas)
// ---------------------------------------------------------------------------
function drawFx(fx) {
  const c = fxCtx, w = fxCanvas.width, h = fxCanvas.height;
  if (!c) return;
  c.clearRect(0, 0, w, h);
  const race = (fx && typeof fx === 'object') ? fx : null;
  const I = race ? (race.fxIntensity || 0) : (Number(fx) || 0);
  const land = race ? (race.landFlash || 0) : 0;
  const launch = race ? (race.launchFlash || 0) : 0;
  const boostOn = !!(race && race.player && race.player.boosting && race.phase === 'race');
  // CSS neon vignette + chromatic edge layers (cheap: opacity only)
  const vig = $('fxVig'), chromaEl = $('fxChrom');
  if (vig) vig.style.opacity = String(Math.min(1, (boostOn ? 0.6 : 0) + land * 0.75 + launch * 0.65 + I * 0.35).toFixed(3));
  if (chromaEl) chromaEl.style.opacity = String(Math.min(1, (boostOn ? 0.85 : 0) + launch * 0.95 + land * 0.55 + (I > 0.8 ? 0.3 : 0)).toFixed(3));
  const cx = w / 2, cy = h * 0.52, maxR = Math.hypot(cx, cy);
  if (I >= 0.04 || land > 0.02 || launch > 0.02) {
    // radial speed lines rushing in from the screen edges
    const n = Math.floor(18 + I * 58 + (boostOn ? 26 : 0) + launch * 30);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const r0 = maxR * (0.86 + Math.random() * 0.18);
      const len = maxR * (0.07 + Math.random() * 0.2) * (0.55 + I * 1.15 + launch);
      const x0 = cx + Math.cos(a) * r0, y0 = cy + Math.sin(a) * r0;
      const x1 = cx + Math.cos(a) * (r0 - len), y1 = cy + Math.sin(a) * (r0 - len);
      const roll = Math.random();
      let col;
      if (boostOn && roll < 0.35) col = `rgba(255,150,50,${(0.1 + 0.4 * I).toFixed(3)})`;
      else if (roll < 0.5) col = `rgba(130,228,255,${(0.1 + 0.42 * I).toFixed(3)})`;
      else col = `rgba(238,246,255,${(0.08 + 0.34 * I).toFixed(3)})`;
      c.strokeStyle = col;
      c.lineWidth = (0.8 + Math.random() * 1.8 + boostOn * Math.random() * 1.6) * fxDpr;
      c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke();
    }
    // thick boost streaks / launch burst
    const sN = Math.floor((boostOn ? 12 : 0) + launch * 22);
    for (let i = 0; i < sN; i++) {
      const a = Math.random() * Math.PI * 2;
      const r0 = maxR * (0.82 + Math.random() * 0.2), len = maxR * (0.18 + Math.random() * 0.26);
      c.strokeStyle = i % 2 ? 'rgba(255,176,32,0.5)' : 'rgba(160,235,255,0.45)';
      c.lineWidth = (2 + Math.random() * 2.4) * fxDpr;
      c.beginPath(); c.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0); c.lineTo(cx + Math.cos(a) * (r0 - len), cy + Math.sin(a) * (r0 - len)); c.stroke();
    }
  }
  if (land > 0.02) {
    // landing shockwave ring expanding from the bottom of the screen
    const t = 1 - land;
    const rad = maxR * (0.08 + t * 0.42);
    c.save();
    c.globalCompositeOperation = 'lighter';
    c.strokeStyle = `rgba(255,190,80,${(land * 0.85).toFixed(3)})`;
    c.lineWidth = (10 * land + 2) * fxDpr;
    c.beginPath(); c.ellipse(cx, h * 0.86, rad, rad * 0.28, 0, 0, Math.PI * 2); c.stroke();
    c.strokeStyle = `rgba(120,225,255,${(land * 0.7).toFixed(3)})`;
    c.lineWidth = (5 * land + 1) * fxDpr;
    c.beginPath(); c.ellipse(cx, h * 0.86, rad * 0.66, rad * 0.19, 0, 0, Math.PI * 2); c.stroke();
    c.restore();
  }
}

// ---------------------------------------------------------------------------
// Minimap
// ---------------------------------------------------------------------------
function setupMinimap(race) {
  const mmEl = $('minimap');
  const ctx = mmEl.getContext('2d');
  const tr = race.track, b = tr.bounds;
  const W = mmEl.width, H = mmEl.height;
  const pad = 14;
  const w = b.maxX - b.minX, h = b.maxZ - b.minZ;
  const sc = Math.min((W - pad * 2) / w, (H - pad * 2) / h);
  const ox = pad + (W - pad * 2 - w * sc) / 2 - b.minX * sc;
  const oy = pad + (H - pad * 2 - h * sc) / 2 - b.minZ * sc;
  const pts = [];
  for (let i = 0; i < tr.n; i += 3) pts.push([ox + tr.x[i] * sc, oy + tr.z[i] * sc]);
  const drsPts = [];
  if (tr.drsZone) {
    for (let i = 0; i < tr.n; i += 3) {
      const s = i * tr.ds;
      if (s >= tr.drsZone.s0 && s <= tr.drsZone.s1) drsPts.push([ox + tr.x[i] * sc, oy + tr.z[i] * sc]);
    }
  }
  race.mm = { ctx, W, H, sc, ox, oy, pts, drsPts, mmEl };
}

function drawMinimap(race) {
  const m = race.mm; if (!m) return;
  const ctx = m.ctx, tr = race.track, p = race.player;
  ctx.clearRect(0, 0, m.W, m.H);
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  // road
  ctx.beginPath();
  m.pts.forEach((pt, i) => (i ? ctx.lineTo(pt[0], pt[1]) : ctx.moveTo(pt[0], pt[1])));
  ctx.closePath();
  ctx.strokeStyle = 'rgba(255,255,255,0.24)'; ctx.lineWidth = 7; ctx.stroke();
  ctx.strokeStyle = 'rgba(8,11,20,0.92)'; ctx.lineWidth = 3.6; ctx.stroke();
  // DRS zone
  if (m.drsPts.length > 1) {
    ctx.beginPath();
    m.drsPts.forEach((pt, i) => (i ? ctx.lineTo(pt[0], pt[1]) : ctx.moveTo(pt[0], pt[1])));
    ctx.strokeStyle = 'rgba(42,216,255,0.95)'; ctx.lineWidth = 4; ctx.stroke();
  }
  // start line
  const s0 = [m.ox + tr.x[0] * m.sc, m.oy + tr.z[0] * m.sc];
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(s0[0] - 2.5, s0[1] - 2.5, 5, 5);
  // AI dots
  for (const ai of race.ai) {
    const x = m.ox + ai.x * m.sc, y = m.oy + ai.z * m.sc;
    ctx.beginPath(); ctx.arc(x, y, 4.2, 0, Math.PI * 2);
    ctx.fillStyle = '#' + ai.color.toString(16).padStart(6, '0');
    ctx.fill();
    ctx.lineWidth = 1.2; ctx.strokeStyle = 'rgba(0,0,0,0.6)'; ctx.stroke();
  }
  // multiplayer friends (cyan dots)
  for (const rem of race.remotes || []) {
    const x = m.ox + rem.x * m.sc, y = m.oy + rem.z * m.sc;
    ctx.beginPath(); ctx.arc(x, y, 4.2, 0, Math.PI * 2);
    ctx.fillStyle = '#8fe9ff'; ctx.fill();
    ctx.lineWidth = 1.2; ctx.strokeStyle = 'rgba(0,0,0,0.6)'; ctx.stroke();
  }
  // player arrow
  const px = m.ox + p.x * m.sc, py = m.oy + p.z * m.sc;
  const dx = Math.sin(p.yaw), dy = Math.cos(p.yaw);
  ctx.save();
  ctx.translate(px, py);
  ctx.rotate(Math.atan2(dy, dx) + Math.PI / 2);
  ctx.beginPath();
  ctx.moveTo(0, -7.5); ctx.lineTo(5.2, 5.5); ctx.lineTo(0, 2.8); ctx.lineTo(-5.2, 5.5);
  ctx.closePath();
  ctx.fillStyle = '#ffb020'; ctx.fill();
  ctx.lineWidth = 1.5; ctx.strokeStyle = '#fff'; ctx.stroke();
  ctx.restore();
}

// ---------------------------------------------------------------------------
// HUD update (cached writes)
// ---------------------------------------------------------------------------
const hudCache = {};
function setText(id, v) {
  if (hudCache[id] === v) return;
  hudCache[id] = v;
  $(id).textContent = v;
}
function updateHUD(race, dt) {
  const p = race.player, cfg = race.cfg, tr = race.track;
  updateRuleHUD(race, dt);
  setText('hudSpeed', String(Math.round(p.kmh)));
  setText('hudGear', String(p.gear));
  const rpmP = (p.rpm * 100).toFixed(1) + '%';
  if (hudCache.rpm !== rpmP) { hudCache.rpm = rpmP; $('rpmBar').style.setProperty('--p', rpmP); }
  const gs = p.gauge.toFixed(3);
  if (hudCache.gauge !== gs) {
    hudCache.gauge = gs; $('gaugeFill').style.transform = `scaleX(${gs})`;
    const ring = $('boostRing');
    if (ring) ring.style.strokeDashoffset = (282.74 * (1 - clamp(p.gauge, 0, 1))).toFixed(1);
  }
  const activeBoost = p.boosting;
  const boostReady = p.gauge >= 0.04;
  const boostState = activeBoost ? 'active' : boostReady ? 'ready' : 'empty';
  if (hudCache.boostState !== boostState) {
    hudCache.boostState = boostState;
    $('gaugeFill').parentElement.parentElement.classList.toggle('active', activeBoost);
    const bb = $('btnBoost');
    if (bb) {
      bb.classList.toggle('active', activeBoost);
      bb.classList.toggle('ready', boostReady && !activeBoost);
      bb.classList.toggle('empty', !boostReady && !activeBoost);
    }
  }
  const gLabel = cfg.gauge === 'drs'
    ? (p.drsActive ? 'DRS ON' : p.ersActive ? 'ERS ON' : 'DRS')
    : (p.boosting ? 'BOOST ON' : 'BOOST');
  setText('gaugeLabel', gLabel);

  const timeStr = fmtTime(Math.max(0, race.raceTime));
  setText('hudTime', timeStr);
  setText('hudLapTime', fmtTime(Math.max(0, race.raceTime - race.lapStart)));
  const recBest = records.get(race.mode + '.lap');
  const sessBest = race.lapTimes.length ? Math.min(...race.lapTimes) : null;
  let bestShown = null;
  if (recBest && sessBest) bestShown = Math.min(recBest, sessBest);
  else bestShown = recBest || sessBest;
  setText('hudBest', bestShown ? fmtTime(bestShown) : '-:--.---');

  const lapNum = clamp(Math.floor(Math.max(0, p.totalDist) / tr.L) + 1, 1, race.totalLaps);
  setText('hudLap', `${lapNum}/${race.totalLaps}`);
  if (race.totalCars > 1) setText('hudPos', `${p.rank}/${race.totalCars}`);

  const pct = clamp(mod(p.totalDist, tr.L) / tr.L, 0, 1);
  const pctS = pct.toFixed(4);
  if (hudCache.pct !== pctS) {
    hudCache.pct = pctS;
    $('progFill').style.transform = `scaleX(${pctS})`;
    $('progDot').style.left = (pct * 100).toFixed(2) + '%';
  }

  // drift badge
  const live = p.chainTime > 0.05 && (p.pendingScore > 1 || p.drifting);
  if (hudCache.live !== live) { hudCache.live = live; $('driftBadge').classList.toggle('live', live); }
  setText('driftMult', `x${p.combo}`);
  setText('driftScore', Math.round(p.pendingScore || 0).toLocaleString('en-US'));
  setText('bankedVal', Math.round(p.bankedScore || 0).toLocaleString('en-US'));

  // corner warning (throttled)
  race.cwT = (race.cwT || 0) + dt;
  if (race.cwT > 0.08) {
    race.cwT = 0;
    const info = tr.findNextCorner(p.s, 1 / 75);
    const el = $('cornerWarn');
    if (!info || info.dist > 150) {
      el.classList.add('hidden-w');
    } else {
      el.classList.remove('hidden-w');
      el.classList.toggle('left', info.dir === 'L');
      el.classList.toggle('hairpin', info.hairpin);
      setText('cwType', info.hairpin ? 'HAIRPIN' : (info.dir === 'R' ? 'CURVE RIGHT' : 'CURVE LEFT'));
      const d = Math.max(5, Math.round(info.dist / 5) * 5);
      setText('cwDist', `${d}m`);
    }
  }
}

// v9 — career rule / objective chip under the lap counter
function updateRuleHUD(race, dt) {
  const el = $('hudRule'); if (!el) return;
  const rule = race.rule;
  if (!rule || rule === 'free' || race.multi) { if (el.dataset.on !== '0') { el.dataset.on = '0'; el.classList.add('hidden'); } return; }
  if (el.dataset.on !== '1') { el.dataset.on = '1'; el.classList.remove('hidden'); }
  const stage = race.stage || {};
  let txt = '', cls = 'rule-chip rule-' + rule;
  if (rule === 'classic') txt = `CLASSIC · ${race.totalLaps}랩 · 현재 ${race.player.rank}/${race.totalCars}위`;
  else if (rule === 'drift') {
    const t = race.targets || [0, 0, 0];
    const sc = Math.round((race.player.bankedScore || 0) + (race.player.pendingScore || 0));
    const left = Math.max(0, (stage.timeLimit || 60) - race.raceTime);
    txt = `DRIFT · ${sc.toLocaleString('en-US')} / ${Math.round(t[0]).toLocaleString('en-US')} PTS · ${left.toFixed(1)}s`;
  } else if (rule === 'time') {
    const cuts = race.cuts || [];
    txt = `TIME ATTACK · ★1 컷 ${cuts.length ? fmtTime(cuts[0]) : '-'} · ${fmtTime(race.raceTime)}`;
    if (cuts.length && race.raceTime > cuts[0]) cls += ' warn';
  } else if (rule === 'knockout') {
    const ko = race.ko || {};
    const alive = 1 + race.ai.filter((a) => !a.eliminated).length;
    const left = Math.max(0, (ko.nextAt || 0) - race.raceTime);
    txt = `KNOCKOUT · 다음 탈락 ${left.toFixed(1)}s · 생존 ${alive}/${race.totalCars}`;
  }
  if (el.className !== cls) el.className = cls;
  setText('hudRule', txt);
}

// ---------------------------------------------------------------------------
// Main update
// ---------------------------------------------------------------------------
// ---------------------------------------------------------------------------
// Finish cinematic: autopilot cruise + smooth orbiting chase camera
// ---------------------------------------------------------------------------
function updateCinematic(race, dt) {
  const p = race.player, tr = race.track, cfg = race.cfg;
  race.cine.t += dt;
  const idx = Math.floor(mod(p.s / tr.ds, tr.n));
  let target = Math.min(tr.speedProfile(34, 22, 54)[idx] ?? 36, 46);
  target = Math.max(22, target * 0.82);
  p.speed += clamp(target - p.speed, -18 * dt, 14 * dt);
  const aheadIdx = Math.floor(mod((p.s + 12) / tr.ds, tr.n));
  const kA = tr.kappa[aheadIdx];
  const targetLat = clamp(kA * 46, -3.0, 3.0) * 0.7;
  p.lat = damp(p.lat, targetLat, 1.6, dt);
  const pt = tr.pointAt(p.s, p.lat, tmpP);
  const ds = p.speed * dt;
  p.s = mod(p.s + ds, tr.L);
  p.totalDist += ds;
  p.idx = Math.floor(mod(p.s / tr.ds, tr.n));
  const slipVis = clamp(kA * 30, -0.38, 0.38);
  p.x = pt.x; p.z = pt.z;
  p.yaw = pt.yaw + slipVis * 0.55;
  p.vx = Math.sin(pt.yaw) * p.speed; p.vz = Math.cos(pt.yaw) * p.speed;
  p.vLat = p.speed * Math.sin(slipVis); p.vLong = p.speed;
  p.steer = clamp(-kA * 18, -1, 1);
  p.drifting = Math.abs(slipVis) > 0.16;
  p.kmh = p.speed * 3.6;
  p.gear = clamp(Math.floor(p.speed / 11) + 1, 1, cfg.phys.gearCount);
  p.rpm = clamp(0.45 + 0.3 * Math.sin(race.cine.t * 2.6) + p.speed / 140, 0.2, 1);
  p.gauge = Math.min(1, (p.gauge || 0) + 0.08 * dt);
  // tyre smoke while sliding through corners
  if (Math.abs(slipVis) > 0.14 && p.speed > 14) {
    p.smokeAcc = (p.smokeAcc || 0) + dt * 24;
    const fx = Math.sin(pt.yaw), fz = Math.cos(pt.yaw), rx = Math.cos(pt.yaw), rz = -Math.sin(pt.yaw);
    while (p.smokeAcc > 1) {
      p.smokeAcc -= 1;
      const side = Math.random() < 0.5 ? -1 : 1;
      spawnSmoke(p.x - fx * 1.35 + rx * side * 0.8, 0.18, p.z - fz * 1.35 + rz * side * 0.8, -fx * 1.5, -fz * 1.5, cfg.key === 'drift');
    }
  }
}

function updateCineCamera(race, dt) {
  const p = race.player, t = race.cine.t;
  const fx = Math.sin(p.yaw), fz = Math.cos(p.yaw), rx = Math.cos(p.yaw), rz = -Math.sin(p.yaw);
  // slow orbit: starts at rear 3/4, swings around the side to a front 3/4 hero shot and keeps circling
  const ang = -0.55 + t * 0.22;
  const dist = 5.4 + 0.9 * Math.sin(t * 0.19 + 0.4);
  const h = 1.32 + 0.72 * (0.5 + 0.5 * Math.sin(t * 0.23 - 0.7));
  const cosA = Math.cos(ang), sinA = Math.sin(ang);
  const tx = p.x - fx * cosA * dist + rx * sinA * dist;
  const tz = p.z - fz * cosA * dist + rz * sinA * dist;
  if (race.cine.t <= dt * 1.5) {
    // first cinematic frame: snap close to the target so the cut feels intentional but smooth
    camera.position.set(tx, h, tz);
  }
  camera.position.x = damp(camera.position.x, tx, 3.2, dt);
  camera.position.y = damp(camera.position.y, h, 3.2, dt);
  camera.position.z = damp(camera.position.z, tz, 3.2, dt);
  camLookCur.x = damp(camLookCur.x, p.x + fx * 0.9, 6, dt);
  camLookCur.y = damp(camLookCur.y, 0.78 + (p.y || 0), 6, dt);
  camLookCur.z = damp(camLookCur.z, p.z + fz * 0.9, 6, dt);
  camera.lookAt(camLookCur);
  race.roll = damp(race.roll, -p.steer * 0.012, 4, dt);
  camera.rotateZ(race.roll);
  race.fov = damp(race.fov, 44 + Math.min(8, p.speed * 0.14), 3, dt);
  if (Math.abs(camera.fov - race.fov) > 0.02) { camera.fov = race.fov; camera.updateProjectionMatrix(); }
  race.fxIntensity = damp(race.fxIntensity || 0, 0.18, 4, dt);
  race.fovPunch = damp(race.fovPunch || 0, 0, 3, dt);
  if (playerCar) playerCar.group.visible = true;
  if (bumperPool) bumperPool.visible = false;
}

// ---------------------------------------------------------------------------
// Multiplayer friend room race: remote ghost cars (interpolated) + live sync
// ---------------------------------------------------------------------------
function startMultiRace(room) {
  if (!room || !room.mode) return;
  audio && audio.unlock();
  const mode = room.mode;
  buildMode(mode, { noAI: true });
  const cfg = MODES[mode];
  const eqDef = garage.getEquippedDef(mode);
  const carStats = garage.getStats(eqDef.id);
  const players = Object.values(room.players || {}).filter((pl) => pl && pl.pid).sort((a, b) => (a.joinedAt || 0) - (b.joinedAt || 0) || String(a.pid).localeCompare(String(b.pid)));
  const remotes = [];
  for (const pl of players) {
    if (pl.pid === mp.getPid()) continue;
    const lk = pl.look || {};
    const kind = lk.kind || (mode === 'f1' ? 'f1' : mode === 'drift' ? 'drift' : 'coupe');
    const car = buildCar(kind, {
      color: lk.color ?? 0x555b66, accent: lk.accent ?? 0x111318, wheelColor: lk.wheelColor ?? 0xd6dce6,
      spoiler: lk.spoiler || 'none', wheelStyle: lk.wheelStyle || '10spoke', exhaust: lk.exhaust || 'twin',
      neon: lk.neon ?? 0, decal: lk.decal === undefined ? null : lk.decal, tier: lk.tier || 0, bodyKit: lk.bodyKit || 'stock',
      carId: lk.carId || pl.carId || null,
      night: mode !== 'f1',
    });
    scene.add(car.group);
    remotes.push({ pid: pl.pid, name: pl.name || 'RACER', carName: pl.carName || '', look: lk, car, x: 0, z: 0, yaw: 0, tx: 0, tz: 0, tyaw: 0, speed: 0, steer: 0, boost: false, drift: false, totalDist: -100, finished: false, finishTime: 0, inited: false });
  }
  const myIdx = Math.max(0, players.findIndex((pl) => pl.pid === mp.getPid()));
  R = {
    mode, cfg, track, world, playerCar, ai: [], allCars: [], remotes,
    player: makePlayer(), phase: 'countdown', paused: false,
    stats: carStats, carDef: eqDef,
    countdownT: 0, lightsOn: 0, raceTime: 0, lapStart: 0, lapTimes: [], goTimer: 0,
    shake: 0, roll: 0, camMode: cfg.defaultCam, fov: cfg.fovBase, fxIntensity: 0,
    totalLaps: cfg.laps, totalCars: Math.max(1, players.length), result: null, finishedShown: false,
    cornerInfo: null, mm: null, aiProfile: null,
    multi: { code: room.code, pid: mp.getPid(), startAt: room.startAt, raceId: room.raceId, room, players, myIdx, liveAcc: 0, pubCount: 0 },
  };
  state.screen = 'race';
  state.paused = false; state.autoPaused = false;
  attractReady = false; demo = null;
  for (const id of ['home', 'settings', 'title', 'pause', 'results', 'multi', 'account']) { const el = $(id); if (el) el.classList.add('hidden'); }
  mp.stopRoomListPoll();
  multiUI.open = false;
  $('hud').classList.remove('hidden');
  document.body.dataset.mode = mode;
  audio.setMode(mode); audio.engineOn(true);
  if (bgm) bgm.setMode('race');
  resetRace(R);
  applyTouchUI();
  handleRotateLock();
}

function updateMulti(race, dt) {
  const m = race.multi; if (!m) return;
  const p = race.player, L = race.track.L, totalLaps = race.totalLaps;
  for (const rem of race.remotes) {
    if (!rem.inited) { rem.inited = true; rem.x = rem.tx; rem.z = rem.tz; rem.yaw = rem.tyaw; }
    const far = Math.hypot(rem.tx - rem.x, rem.tz - rem.z) > 14;
    if (far) { rem.x = rem.tx; rem.z = rem.tz; rem.yaw = rem.tyaw; }
    else { rem.x = damp(rem.x, rem.tx, 14, dt); rem.z = damp(rem.z, rem.tz, 14, dt); rem.yaw += wrapAngle(rem.tyaw - rem.yaw) * (1 - Math.exp(-14 * dt)); }
    const car = rem.car;
    car.group.position.set(rem.x, 0, rem.z);
    car.group.rotation.y = rem.yaw;
    car.setSteer(rem.steer || 0);
    car.updateWheels(dt, rem.speed || 0);
    car.setBoost(!!rem.boost);
    car.setDRS(!!rem.boost && race.cfg.key === 'f1');
    car.setBrake(false);
  }
  if (race.phase === 'race') {
    let rank = 1;
    for (const rem of race.remotes) if (rem.finished || (rem.totalDist || 0) > p.totalDist) rank++;
    p.rank = rank;
    m.liveAcc += dt;
    if (m.liveAcc >= 0.12) {
      m.liveAcc = 0; m.pubCount++;
      mp.publishLive({ x: p.x, z: p.z, yaw: p.yaw, speed: p.speed, steer: p.steer, boost: p.boosting ? 1 : 0, drift: p.drifting ? 1 : 0, s: p.s, d: p.totalDist, lap: Math.floor(Math.max(0, p.totalDist) / L) + 1, finished: false, kmh: p.kmh });
    }
  } else if (race.phase === 'finished' && race.cine) {
    m.liveAcc += dt;
    if (m.liveAcc >= 0.15) {
      m.liveAcc = 0; m.pubCount++;
      mp.publishLive({ x: p.x, z: p.z, yaw: p.yaw, speed: p.speed, steer: p.steer, boost: 0, drift: p.drifting ? 1 : 0, s: p.s, d: Math.max(p.totalDist, totalLaps * L + 1), lap: totalLaps, finished: true, kmh: p.kmh });
    }
  }
}

// called by js/multiplayer.js whenever the room node changes
function onMultiRoomUpdate(room) {
  if (!room) return;
  if (R && R.multi) {
    const prevState = R.multi.room ? R.multi.room.state : null;
    R.multi.room = room;
    const live = room.live || {};
    const results = room.results || {};
    for (const rem of R.remotes) {
      const l = live[rem.pid];
      if (l && typeof l.x === 'number') {
        rem.tx = l.x; rem.tz = l.z; rem.tyaw = l.yaw || 0;
        rem.speed = l.speed || 0; rem.steer = l.steer || 0; rem.boost = !!l.boost; rem.drift = !!l.drift;
        if (typeof l.d === 'number') rem.totalDist = Math.max(rem.totalDist, l.d);
        if (l.finished) rem.finished = true;
      }
      const rr = results[rem.pid];
      if (rr) { rem.finished = true; rem.finishTime = rr.finishTime || rem.finishTime; rem.totalDist = Math.max(rem.totalDist || 0, R.totalLaps * R.track.L + 1); }
    }
    if (R.phase === 'finished' && R.result) {
      if (room.state === 'lobby' && prevState !== 'lobby') {
        // the room returned to the lobby (host pressed 방으로 돌아가기) -> join them in the room lobby
        goToMultiLobby();
        return;
      }
      const prev = R.result.standings || [];
      const next = buildStandings(R, R.result);
      const sig = (arr) => arr.map((s) => `${s.name}:${s.place}:${s.finished ? 1 : 0}:${Math.round(s.time)}`).join('|');
      if (sig(prev) !== sig(next)) { R.result.standings = next; renderResultsStandings(R); }
    }
  } else if (multiUI.open && multiUI.inRoom) {
    renderLobby(room);
  }
}

function goToMultiLobby() {
  const room = mp.getRoom();
  $('results').classList.add('hidden');
  document.body.classList.remove('cine');
  audio.engineOn(true);
  setupHome();
  if (room) {
    // idempotent lobby reset: also clears any late live/results nodes written during the return transition
    try { mp.returnToLobby(); } catch (e) {}
    openMultiModal(true);
  }
}

function updateRace(dt) {
  const race = R;
  if (!race) return;
  const cine = race.phase === 'finished' && !!race.cine;
  const inp = cine ? { steer: 0, throttle: 1, brake: 0, drift: false, boost: false } : readInput();
  updateRaceFlow(race, dt);

  if (cine) {
    updateCinematic(race, dt);
  } else {
    // physics substeps
    const steps = dt > 0.02 ? 2 : 1;
    const h = dt / steps;
    for (let i = 0; i < steps; i++) stepPlayer(race, h, inp);
    postPlayer(race, dt, inp);
  }
  updateAI(race, dt);
  if (race.multi) updateMulti(race, dt);
  updateSmoke(dt);
  updateSparks(dt);
  updateCamera(race, dt);

  // car visuals (player) — y / pitch for ramps & air time, suspension bounce on landing
  const p = race.player;
  race.landFlash = Math.max(0, (race.landFlash || 0) - dt * 2.6);
  race.launchFlash = Math.max(0, (race.launchFlash || 0) - dt * 3.4);
  playerCar.group.position.set(p.x, p.y + Math.min(0, p.suspY * 0.5), p.z);
  playerCar.group.rotation.y = p.yaw;
  playerCar.group.rotation.x = -p.pitch + clamp(p.suspY * 0.05, -0.2, 0.2);
  playerCar.setSteer(p.steer);
  playerCar.updateWheels(dt, p.speed);
  playerCar.setBrake(cine ? false : (inp.brake > 0 || race.phase === 'finished' || (inp.throttle === 0 && p.speed > 4 && race.phase === 'race')));
  playerCar.setBoost(p.boosting && !cine);
  playerCar.setDRS(p.drsActive && race.cfg.key === 'f1' && !cine);
  // subtle body roll on the car mesh
  playerCar.group.rotation.z = damp(playerCar.group.rotation.z, clamp(-p.vLat * 0.006 - p.steer * 0.03, -0.08, 0.08), 8, dt);

  // v9 boost exhaust sparks
  if (p.boosting && !cine && race.phase === 'race') {
    p.sparkAcc = (p.sparkAcc || 0) + dt * 46;
    const fx_ = Math.sin(p.yaw), fz_ = Math.cos(p.yaw), rx_ = Math.cos(p.yaw), rz_ = -Math.sin(p.yaw);
    while (p.sparkAcc > 1) {
      p.sparkAcc -= 1;
      const side = Math.random() < 0.5 ? -1 : 1;
      spawnSpark(p.x - fx_ * 2.4 + rx_ * side * 0.42, p.y + 0.34, p.z - fz_ * 2.4 + rz_ * side * 0.42,
        -fx_ * (3 + Math.random() * 4) + rx_ * side * (Math.random() - 0.5) * 2, 0.4 + Math.random() * 1.4, -fz_ * (3 + Math.random() * 4) + rz_ * side * (Math.random() - 0.5) * 2,
        Math.random() < 0.3 ? 0x8fe9ff : 0xff8a1e, 0.2 + Math.random() * 0.2, 0.4 + Math.random() * 0.35);
    }
    race.boostFlash = Math.min(1, (race.boostFlash || 0) + dt * 6);
  } else race.boostFlash = Math.max(0, (race.boostFlash || 0) - dt * 4);

  updateHUD(race, dt);
  drawMinimap(race);
  drawFx(race);

  // audio
  const skidLat = clamp((Math.abs(p.vLat) - 2.5) / 12, 0, 1) * clamp(p.speed / 20, 0, 1);
  const skidBrake = inp.brake > 0 && p.speed > 14 ? 0.5 : 0;
  audio.update({
    rpm: p.rpm,
    throttle: inp.throttle,
    skid: Math.max(skidLat, skidBrake),
    boost: p.boosting && !cine ? 1 : 0,
    speed: clamp(p.speed / race.cfg.phys.maxSpeed, 0, 1.2),
    gear: p.gear,
    drs: p.drsActive && !cine ? 1 : 0,
    active: cine ? true : (!state.paused && race.phase !== 'finished'),
  });

  // results screen shows when finished (no auto close)
}

function frame(now) {
  requestAnimationFrame(frame);
  const dtRaw = (now - clockLast) / 1000;
  clockLast = now;
  const dt = clamp(isFinite(dtRaw) && dtRaw > 0 ? dtRaw : 0.016, 0.001, 0.05);
  if (state.screen === 'home' || state.screen === 'title') {
    if (showroom) { showroom.update(dt * qaSlowmo); if (!qaFreezeRender) showroom.render(); }
    drawFx(0);
  } else if (R) {
    if (!state.paused) {
      updateRace(dt);
      adaptQuality(dt);
      if (world) world.update(dt, now / 1000, camera.position);
    }
    if (!qaFreezeRender) renderer.render(scene, camera);
  }
  if (updateReady && now - lastBannerCheck > 350) { lastBannerCheck = now; refreshUpdateBanner(); }
}

// ---------------------------------------------------------------------------
// Portrait lock handling
// ---------------------------------------------------------------------------
const rotateMq = window.matchMedia('(orientation: portrait) and (max-width: 820px)');
function handleRotateLock() {
  const locked = rotateMq.matches;
  if (state.screen === 'race' && R && R.phase !== 'finished') {
    if (locked && !state.paused) {
      state.autoPaused = true;
      setPaused(true, true);
    } else if (!locked && state.autoPaused) {
      state.autoPaused = false;
      setPaused(false, true);
    }
  }
  applyTouchUI();
}

// ---------------------------------------------------------------------------
// LIVE RANKING (cloud /racing/leaderboard/{mode}) — home mini board + full modal
// ---------------------------------------------------------------------------
const rankUI = { mode: 'drift', list: {}, at: {}, loading: false, modal: false };
function fmtNum(n) { return (Math.round(Number(n) || 0)).toLocaleString('ko-KR'); }
function fmtRankTime(t) { return (isFinite(t) && t > 0) ? fmtTime(t) : '—'; }   // util.js fmtTime is already imported
function rankMetric(mode, e) {
  if (mode === 'drift') return { main: `${fmtNum(e.score)} PTS`, sub: `BEST LAP ${fmtRankTime(e.lap)}` };
  return { main: fmtRankTime(e.lap), sub: `BEST TOTAL ${fmtRankTime(e.total)}` };
}
function localBestTxt(mode) {
  const m = records.data[mode] || {};
  if (mode === 'drift') return Number(m.score) > 0 ? `${fmtNum(m.score)} PTS · BEST LAP ${fmtRankTime(m.lap)}` : '아직 기록 없음';
  return Number(m.lap) > 0 ? `BEST LAP ${fmtRankTime(m.lap)} · BEST TOTAL ${fmtRankTime(m.total)}` : '아직 기록 없음';
}
async function fetchRank(mode, force) {
  const now = Date.now();
  if (!force && rankUI.list[mode] && now - (rankUI.at[mode] || 0) < 20000) return rankUI.list[mode];
  let arr = [];
  try { arr = await cloud.listLeaderboard(mode); } catch (e) { arr = []; }
  arr = Array.isArray(arr) ? arr : [];
  arr = arr.filter((e) => e && (mode === 'drift' ? Number(e.score) > 0 : Number(e.lap) > 0));
  arr.sort((a, b) => mode === 'drift'
    ? (Number(b.score) - Number(a.score)) || ((Number(a.lap) || 1e9) - (Number(b.lap) || 1e9))
    : ((Number(a.lap) || 1e9) - (Number(b.lap) || 1e9)) || ((Number(a.total) || 1e9) - (Number(b.total) || 1e9)));
  rankUI.list[mode] = arr; rankUI.at[mode] = now;
  return arr;
}
async function refreshHomeRank(force) {
  const box = $('hrRows'), meEl = $('hrMe');
  if (!box) return;
  const mode = rankUI.mode;
  document.querySelectorAll('#hrTabs .hr-tab').forEach((b) => b.classList.toggle('on', b.dataset.rmode === mode));
  const arr = await fetchRank(mode, force);
  const c = cloud.getState();
  const top = arr.slice(0, 3);
  if (!top.length) {
    box.innerHTML = `<p class="hr-empty">아직 랭킹 기록이 없어요${c.loggedIn ? ' — 첫 기록을 남겨보세요!' : ''}</p>`;
  } else {
    box.innerHTML = top.map((e, i) => {
      const md = rankMetric(mode, e);
      return `<div class="hr-row ${c.loggedIn && e.id === c.id ? 'me' : ''}"><span class="hr-pos">${i + 1}</span><span class="hr-nick">${escHtml(e.nick || e.id)}</span><span class="hr-val">${md.main}</span></div>`;
    }).join('');
  }
  if (meEl) {
    const mine = arr.findIndex((e) => c.loggedIn && e.id === c.id);
    if (c.loggedIn && mine >= 0) meEl.innerHTML = `<b>#${mine + 1}</b> 내 순위 · ${escHtml(c.nick)} · ${rankMetric(mode, arr[mine]).main}`;
    else if (c.loggedIn) meEl.innerHTML = `<b>MY</b> ${localBestTxt(mode)} <em>· 완주하면 랭킹 등록</em>`;
    else meEl.innerHTML = `<b>MY</b> ${localBestTxt(mode)} <em>· 로그인하면 랭킹 등록</em>`;
  }
}
function rankRowHTML(e, i, isMe) {
  const md = rankMetric(rankUI.mode, e);
  return `<div class="rk-row ${isMe ? 'me' : ''} ${i < 3 ? 'top p' + (i + 1) : ''}">
    <span class="rk-pos">${i + 1}</span>
    <span class="rk-nick"><b>${escHtml(e.nick || e.id || 'DRIVER')}</b><em>${md.sub}</em></span>
    <span class="rk-main">${md.main}</span>
  </div>`;
}
async function renderRankingModal(force) {
  const listEl = $('rankList'), noteEl = $('rankNote');
  if (!listEl) return;
  document.querySelectorAll('#rankTabs .atab').forEach((b) => b.classList.toggle('on', b.dataset.rmode === rankUI.mode));
  const c = cloud.getState();
  listEl.innerHTML = '<p class="rk-empty">불러오는 중…</p>';
  const arr = await fetchRank(rankUI.mode, force);
  listEl.innerHTML = arr.length
    ? arr.slice(0, 20).map((e, i) => rankRowHTML(e, i, c.loggedIn && e.id === c.id)).join('')
    : '<p class="rk-empty">아직 등록된 랭킹 기록이 없어요. 첫 랩을 찍어보세요!</p>';
  if (noteEl) noteEl.innerHTML = `내 로컬 최고 기록: <b>${localBestTxt(rankUI.mode)}</b>${c.loggedIn ? ` · 계정 <b>@${escHtml(c.id)}</b> 기록은 완주 시 랭킹에 자동 등록됩니다.` : ' · <b>로그인</b>하면 클라우드 기록이 랭킹에 올라갑니다.'}`;
}
function openRankingModal() { rankUI.modal = true; $('ranking').classList.remove('hidden'); renderRankingModal(true); }
function closeRankingModal() { rankUI.modal = false; $('ranking').classList.add('hidden'); }

// ---------------------------------------------------------------------------
// Version check: version.json + Service Worker update → "새 업데이트가 있어요!" banner
// ---------------------------------------------------------------------------
let latestRemoteV = 0, updateReady = false, lastVerCheck = 0, swReg = null, updatingNow = false, lastBannerCheck = 0;
function showUpdateBanner(v) {
  const n = Number(v) || 0;
  if (n > latestRemoteV) latestRemoteV = n;
  updateReady = true;
  const el = $('updateBanner'); if (!el) return;
  const lbl = $('updateLabel'); if (lbl) lbl.textContent = latestRemoteV ? 'v' + latestRemoteV : 'NEW';
  el.classList.remove('hidden');
  refreshUpdateBanner();
}
function refreshUpdateBanner() {
  const el = $('updateBanner'); if (!el) return;
  if (!updateReady) { el.classList.add('hidden'); return; }
  // never disturb an active race (countdown / racing): it shows again on pause, results, home or title
  const inActiveRace = state.screen === 'race' && R && R.phase !== 'finished' && !state.paused;
  el.classList.toggle('in-race', !!inActiveRace);
  el.classList.remove('hidden');
}
async function checkForUpdate(force) {
  const now = Date.now();
  if (!force && now - lastVerCheck < 25000) return null;
  lastVerCheck = now;
  try { if (swReg && swReg.update) swReg.update(); } catch (e) {}
  try {
    const r = await fetch(`./version.json?_=${Date.now()}`, { cache: 'no-store' });
    if (!r.ok) return null;
    const j = await r.json();
    if (j && Number(j.v) > APP_VERSION) { showUpdateBanner(Number(j.v)); return j; }
  } catch (e) {}
  return null;
}
async function applyUpdate() {
  if (updatingNow) return;
  updatingNow = true;
  const btn = $('updateNow'); if (btn) { btn.disabled = true; btn.textContent = '업데이트 중…'; }
  try {
    if (latestRemoteV <= APP_VERSION) await checkForUpdate(true);
    try { if ('caches' in window) { const ks = await caches.keys(); await Promise.all(ks.map((k) => caches.delete(k))); } } catch (e) {}
    try {
      if ('serviceWorker' in navigator) {
        const reg = swReg || (await navigator.serviceWorker.getRegistration());
        if (reg && reg.waiting) reg.waiting.postMessage({ type: 'SKIP_WAITING' });
        if (reg && reg.active) reg.active.postMessage({ type: 'SKIP_WAITING' });
      }
    } catch (e) {}
    const target = latestRemoteV > APP_VERSION ? latestRemoteV : Date.now();
    setTimeout(() => { location.href = location.pathname + '?v=' + target + location.hash; }, 120);
  } catch (e) { updatingNow = false; }
}
function initUpdateWatcher() {
  checkForUpdate(true);
  setInterval(() => checkForUpdate(false), 150000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) checkForUpdate(false); else if (audio) audio._applyAudioSession && audio._applyAudioSession(); });
  window.addEventListener('focus', () => checkForUpdate(false));
  window.addEventListener('pageshow', () => checkForUpdate(false));
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.getRegistration().then((reg) => {
      if (!reg) return;
      swReg = reg;
      if (reg.waiting) showUpdateBanner(0);
      reg.addEventListener('updatefound', () => {
        const nw = reg.installing; if (!nw) return;
        nw.addEventListener('statechange', () => { if (nw.state === 'installed' && navigator.serviceWorker.controller) showUpdateBanner(0); });
      });
    }).catch(() => {});
  }
}

// ---------------------------------------------------------------------------
// Account / cloud save modal + driver badge
// ---------------------------------------------------------------------------
let acctTab = 'login';
let accountGate = false;   // true while the first-entry login gate is showing (no close X, ghost guest link, auto-close on login)
function refreshDriverBadge() {
  const st = cloud.getState();
  const nameEl = $('driverName'), dot = $('cloudDot');
  if (nameEl) nameEl.textContent = st.loggedIn ? st.nick : 'GUEST · 로그인';
  if (dot) {
    dot.dataset.state = st.loggedIn ? (st.status === 'synced' ? 'synced' : st.status === 'offline' ? 'offline' : 'syncing') : 'guest';
    dot.title = st.loggedIn
      ? (st.status === 'synced' ? '클라우드 동기화됨' : st.status === 'offline' ? '오프라인 · 재연결 대기' : '동기화 중…')
      : '로그인하면 클라우드에 자동 저장';
  }
}
function openAccountModal() {
  accountGate = false;
  $('account').classList.remove('gate');
  $('account').classList.remove('hidden');
  $('acctErr').textContent = '';
  // opening the account modal normally always lands on the login tab (logout -> login again is the common case)
  if (!cloud.getState().loggedIn) { acctTab = 'login'; setAcctTab('login'); }
  renderAccountView();
}
// First-entry gate: login / signup first over the dimmed 3D showroom (guest can still skip).
function openLoginGate() {
  if (cloud.getState().loggedIn) return;
  accountGate = true;
  acctTab = 'login';
  $('account').classList.add('gate');
  $('account').classList.remove('hidden');
  $('acctErr').textContent = '';
  renderAccountView();
}
function closeAccountModal() {
  $('account').classList.add('hidden');
  $('account').classList.remove('gate');
  accountGate = false;
}
function setAcctTab(tab) {
  acctTab = tab === 'signup' ? 'signup' : 'login';
  $('acctTabLogin').classList.toggle('on', acctTab === 'login');
  $('acctTabSignup').classList.toggle('on', acctTab === 'signup');
  $('acctNickRow').classList.toggle('hidden', acctTab !== 'signup');
  $('acctSubmit').textContent = acctTab === 'signup' ? '회원가입 · 클라우드 시작' : '로그인';
  $('acctTitle').textContent = acctTab === 'signup' ? '회원가입' : '로그인';
  $('acctErr').textContent = '';
}
function renderAccountView() {
  const st = cloud.getState();
  const logged = st.loggedIn;
  $('acctTabs').classList.toggle('hidden', logged);
  $('acctForm').classList.toggle('hidden', logged);
  $('acctInfo').classList.toggle('hidden', !logged);
  $('acctLoggedBtns').classList.toggle('hidden', !logged);
  if (logged) {
    $('acctTitle').textContent = '내 계정';
    $('acctNickOut').textContent = st.nick || st.id;
    $('acctIdOut').textContent = '@' + st.id;
    $('acctAvatar').textContent = String(st.nick || st.id || 'A').slice(0, 1).toUpperCase();
    const syncEl = $('acctSyncOut');
    if (syncEl) {
      syncEl.textContent = st.status === 'synced' ? (st.dirty || st.pushing ? '☁ 저장 중…' : '☁ 클라우드 동기화됨') : st.status === 'offline' ? '연결 대기 중 · 재시도합니다' : '동기화 중…';
      syncEl.dataset.state = st.status === 'synced' ? 'synced' : st.status === 'offline' ? 'offline' : 'syncing';
    }
  } else {
    setAcctTab(acctTab);
  }
  // gate look: clean login/signup card with only a small ghost "게스트로 둘러보기" link underneath
  const guestBtn = $('acctGuest'); if (guestBtn) guestBtn.classList.toggle('hidden', !(accountGate && !logged));
  const noteEl = $('acctNote'); if (noteEl) noteEl.classList.toggle('hidden', !!(accountGate && !logged));
  const xBtn = $('acctClose'); if (xBtn) xBtn.style.display = accountGate ? 'none' : '';
  refreshDriverBadge();
}
async function submitAccount(e) {
  if (e) e.preventDefault();
  const id = $('acctId').value.trim();
  const pw = $('acctPw').value;
  const nick = $('acctNick').value.trim();
  const err = $('acctErr');
  err.textContent = '';
  if (!id) { err.textContent = '아이디를 입력해 주세요.'; return; }
  if (!pw) { err.textContent = '비밀번호를 입력해 주세요.'; return; }
  if (acctTab === 'signup' && nick && nick.length < 2) { err.textContent = '닉네임은 2자 이상으로 정해 주세요.'; return; }
  const btn = $('acctSubmit');
  const was = acctTab === 'signup' ? '회원가입 · 클라우드 시작' : '로그인';
  btn.disabled = true;
  btn.textContent = acctTab === 'signup' ? '가입 중…' : '로그인 중…';
  try {
    if (acctTab === 'signup') {
      const st = await cloud.signup(id, pw, nick || id);
      showHomeToast(`<b>${escHtml(st.nick)}</b> 계정으로 클라우드 저장 시작!`);
      if (audio && audio.lapBeep) audio.lapBeep();
    } else {
      const st = await cloud.login(id, pw);
      showHomeToast(`<b>@${escHtml(st.id)}</b> 로그인 · 클라우드 기록을 불러왔어요!`);
      if (audio && audio.lapBeep) audio.lapBeep();
    }
    $('acctPw').value = '';
    if (accountGate) { closeAccountModal(); showFrontTitle(); }
    renderAccountView();
    admin.logActivity('login', acctTab === 'signup' ? '회원가입' : '로그인');
    refreshAdminUI();
    mail.onLoginChange();
  } catch (ex) {
    err.textContent = String(ex && ex.message ? ex.message : ex);
  } finally {
    btn.disabled = false;
    btn.textContent = was;
  }
}

// ---------------------------------------------------------------------------
// Multiplayer friend-room modal
// ---------------------------------------------------------------------------
function setMultiMsg(elId, text, isErr) {
  const el = $(elId); if (!el) return;
  el.textContent = text || '';
  el.classList.toggle('err', !!isErr);
}
function refreshMultiNameInput() {
  const el = $('multiName'); if (!el) return;
  if (!el.value) el.value = cloud.getNick() || mp.getRacerName();
}
function openMultiModal(showLobby) {
  multiUI.open = true;
  $('multi').classList.remove('hidden');
  $('account').classList.add('hidden');
  refreshMultiNameInput();
  const room = mp.getRoom();
  const inRoom = !!mp.getCode() && !!room;
  multiUI.inRoom = inRoom;
  if (inRoom && (showLobby || room.state === 'lobby')) {
    $('multiHome').classList.add('hidden');
    $('multiLobby').classList.remove('hidden');
    renderLobby(room);
  } else {
    $('multiHome').classList.remove('hidden');
    $('multiLobby').classList.add('hidden');
    setMultiMsg('multiMsg', '');
    mp.startRoomListPoll((list, err) => renderRoomList(list, err));
  }
}
function closeMultiModal(leave) {
  mp.stopRoomListPoll();
  multiUI.open = false;
  $('multi').classList.add('hidden');
  if (leave && mp.getCode()) {
    mp.leaveRoom();
    multiUI.inRoom = false;
  }
}
function renderRoomList(list, err) {
  const el = $('multiRooms'); if (!el) return;
  if (err) { el.innerHTML = `<p class="open-empty err">${escHtml(err.message || '목록을 불러오지 못했어요.')}</p>`; return; }
  if (!list || !list.length) { el.innerHTML = '<p class="open-empty">지금 열린 방이 없어요. 첫 방을 만들어 보세요!</p>'; return; }
  el.innerHTML = list.map((r) => {
    const modeKo = MODES[r.mode] ? `${MODES[r.mode].title} · ${MODES[r.mode].sub}` : String(r.mode).toUpperCase();
    return `<button class="room-row" type="button" data-code="${escHtml(r.code)}">
      <span class="rr-code">${escHtml(r.code)}</span>
      <span class="rr-info"><b>${escHtml(modeKo)}</b><em>${escHtml(r.hostName)} · ${r.count}/${r.maxPlayers}명</em></span>
      <span class="rr-go">입장 ▶</span>
    </button>`;
  }).join('');
}
function renderLobby(room) {
  if (!room) return;
  multiUI.inRoom = true;
  const isHost = room.hostId === mp.getPid();
  const modeKo = MODES[room.mode] ? `${MODES[room.mode].title} · ${MODES[room.mode].sub}` : String(room.mode || '').toUpperCase();
  $('lobbyModeKo').textContent = modeKo;
  $('lobbyPrivacy').textContent = room.isPublic === false ? '비공개 방' : '공개 방';
  $('lobbyCode').textContent = room.code || mp.getCode() || '------';
  $('lobbyTitle').textContent = isHost ? '내 방 · 로비' : '친구 방 · 로비';
  const players = Object.values(room.players || {}).filter((p) => p && p.pid).sort((a, b) => (a.joinedAt || 0) - (b.joinedAt || 0) || String(a.pid).localeCompare(String(b.pid)));
  const meId = mp.getPid();
  $('lobbyPlayers').innerHTML = players.map((p, i) => {
    const isMe = p.pid === meId;
    const isH = p.pid === room.hostId;
    const t = p.look && p.look.tier != null ? p.look.tier : 0;
    return `<div class="lp-row ${isMe ? 'me' : ''}">
      <span class="lp-idx">${i + 1}</span>
      <span class="lp-name"><b>${escHtml(p.name || 'RACER')}</b>${isH ? '<em class="lp-host">HOST</em>' : ''}${isMe ? '<em class="lp-me">ME</em>' : ''}<small>${escHtml(p.carName || '')} · TIER ${t}</small></span>
      <span class="lp-ready">READY</span>
    </div>`;
  }).join('');
  const startBtn = $('lobbyStart');
  startBtn.classList.toggle('hidden', !isHost);
  startBtn.disabled = false;
  $('lobbyNote').textContent = players.length <= 1
    ? '지금 혼자예요 — 친구가 6자리 코드나 열린 방 목록으로 들어오면 함께 출발! 방장은 바로 시작할 수도 있어요.'
    : (isHost ? '방장이 레이스를 시작하면 모두 함께 5등 신호등 카운트다운 후 출발!' : '방장이 레이스를 시작하면 자동으로 5등 신호등 카운트다운 후 출발합니다.');
}
function bindAccountUI() {
  $('driverBadge').addEventListener('click', () => { audio && audio.unlock(); openAccountModal(); });
  $('qrAccount') && $('qrAccount').addEventListener('click', () => { audio && audio.unlock(); openAccountModal(); });
  $('acctClose').addEventListener('click', () => closeAccountModal());
  $('account').addEventListener('click', (e) => { if (e.target === $('account') && !accountGate) closeAccountModal(); });
  $('acctGuest') && $('acctGuest').addEventListener('click', () => {
    closeAccountModal();
    if (state.screen === 'home') showFrontTitle();
    showHomeToast('게스트로 둘러보는 중 · 로그인하면 기록이 클라우드에 저장돼요.');
  });
  $('acctTabLogin').addEventListener('click', () => setAcctTab('login'));
  $('acctTabSignup').addEventListener('click', () => setAcctTab('signup'));
  $('acctForm').addEventListener('submit', submitAccount);
  $('acctLogout').addEventListener('click', () => {
    cloud.logout();
    closeAccountModal();
    showHomeToast('로그아웃했어요 · 게스트로 계속 달릴 수 있어요.');
  });
  $('acctSyncNow').addEventListener('click', async () => {
    const st = cloud.getState();
    if (!st.loggedIn) return;
    await cloud.pushNow(true);
    renderAccountView();
    showHomeToast('☁ 클라우드에 저장했어요!');
  });
}
function bindMultiUI() {
  $('btnMultiPlay').addEventListener('click', () => { audio && audio.unlock(); openMultiModal(); });
  $('multiClose').addEventListener('click', () => {
    const room = mp.getRoom();
    const inLobby = mp.getCode() && room && room.state === 'lobby';
    closeMultiModal(!!inLobby);
    if (inLobby) showHomeToast('방에서 나왔어요.');
  });
  $('multi').addEventListener('click', (e) => {
    if (e.target !== $('multi')) return;
    const room = mp.getRoom();
    const inLobby = mp.getCode() && room && room.state === 'lobby';
    closeMultiModal(!!inLobby);
  });
  document.querySelectorAll('#multiModeBtns .mbtn').forEach((b) => {
    b.addEventListener('click', () => {
      multiUI.mode = b.dataset.mmode;
      document.querySelectorAll('#multiModeBtns .mbtn').forEach((x) => x.classList.toggle('on', x === b));
    });
  });
  const setPub = (v) => {
    multiUI.isPublic = v;
    $('multiPublic').classList.toggle('on', v);
    $('multiPrivate').classList.toggle('on', !v);
  };
  $('multiPublic').addEventListener('click', () => setPub(true));
  $('multiPrivate').addEventListener('click', () => setPub(false));
  $('multiName').addEventListener('change', () => {
    const n = mp.setRacerName($('multiName').value);
    $('multiName').value = n;
  });
  $('multiCreate').addEventListener('click', async () => {
    if (audio) audio.unlock();
    if ($('multiName').value.trim()) mp.setRacerName($('multiName').value);
    setMultiMsg('multiMsg', '방을 만드는 중…');
    try {
      const room = await mp.createRoom(multiUI.mode, multiUI.isPublic);
      mp.stopRoomListPoll();
      $('multiHome').classList.add('hidden');
      $('multiLobby').classList.remove('hidden');
      renderLobby(room);
      setMultiMsg('multiMsg', '');
    } catch (e) { setMultiMsg('multiMsg', e.message || '방을 만들지 못했어요.', true); }
  });
  $('multiJoin').addEventListener('click', async () => {
    const code = mp.normCode($('multiCode').value);
    if (!code) { setMultiMsg('multiMsg', '6자리 방 코드를 입력해 주세요.', true); return; }
    await joinMultiByCode(code);
  });
  $('multiCode').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); $('multiJoin').click(); } });
  $('multiRefresh').addEventListener('click', () => {
    setMultiMsg('multiMsg', '');
    mp.startRoomListPoll((list, err) => renderRoomList(list, err));
  });
  $('multiRooms').addEventListener('click', async (e) => {
    const row = e.target.closest('.room-row'); if (!row) return;
    await joinMultiByCode(row.dataset.code);
  });
  $('lobbyStart').addEventListener('click', async () => {
    if (audio) audio.unlock();
    $('lobbyStart').disabled = true;
    try { await mp.startRace(); } catch (e) { setMultiMsg('lobbyMsg', e.message || '레이스를 시작하지 못했어요.', true); $('lobbyStart').disabled = false; }
  });
  $('lobbyLeave').addEventListener('click', async () => {
    await mp.leaveRoom();
    multiUI.inRoom = false;
    $('multiLobby').classList.add('hidden');
    $('multiHome').classList.remove('hidden');
    openMultiModal();
  });
  $('lobbyCopy').addEventListener('click', async () => {
    const code = $('lobbyCode').textContent || '';
    try { await navigator.clipboard.writeText(code); setMultiMsg('lobbyMsg', `방 코드 ${code} 복사 완료!`); }
    catch (e) { setMultiMsg('lobbyMsg', `방 코드: ${code}`); }
  });
}
async function joinMultiByCode(code) {
  if (audio) audio.unlock();
  if ($('multiName').value.trim()) mp.setRacerName($('multiName').value);
  setMultiMsg('multiMsg', '방에 입장하는 중…');
  try {
    const room = await mp.joinRoom(code);
    mp.stopRoomListPoll();
    $('multiHome').classList.add('hidden');
    $('multiLobby').classList.remove('hidden');
    renderLobby(room);
    setMultiMsg('multiMsg', '');
  } catch (e) { setMultiMsg('multiMsg', e.message || '방에 입장하지 못했어요.', true); }
}
function initMultiplayer() {
  mp.init({
    onRoom: (room) => onMultiRoomUpdate(room),
    onStart: (room) => { startMultiRace(room); },
    onClosed: (reason) => {
      multiUI.inRoom = false;
      if (R && R.multi) {
        $('results').classList.add('hidden');
        document.body.classList.remove('cine');
        showHomeToast(reason || '방이 닫혔어요.');
        setupHome();
      } else if (multiUI.open) {
        $('multiLobby').classList.add('hidden');
        $('multiHome').classList.remove('hidden');
        setMultiMsg('multiMsg', reason || '방이 닫혔어요.', true);
        mp.startRoomListPoll((list, err) => renderRoomList(list, err));
      }
    },
  });
}

// ---------------------------------------------------------------------------
// Boot
// ---------------------------------------------------------------------------
function bindUI() {
  // ---- home (3D showroom) ----
  const unlockAudio = () => { if (audio) audio.unlock(); if (bgm) bgm.unlock(); };
  const bindClick = (id, fn) => { const el = $(id); if (el) el.addEventListener('click', fn); };
  bindClick('btnPlayRace', () => { unlockAudio(); setupTitle(); });
  bindAccountUI();
  bindMultiUI();
  const bgmVolEl = $('setBgmVol');
  if (bgmVolEl) {
    bgmVolEl.addEventListener('input', () => {
      if (!bgm) return;
      bgm.setUserVolume(Number(bgmVolEl.value) / 100);
      const v = $('setBgmVal'); if (v) v.textContent = bgmVolEl.value + '%';
    });
  }
  bindClick('btnOpenShop', () => { unlockAudio(); openShop(); });
  bindClick('btnOpenTuning', () => { unlockAudio(); openTuning(); });
  bindClick('homeGarage', () => { unlockAudio(); openShop(garage.getShowcaseDef().cat); });
  bindClick('qrRanking', () => { unlockAudio(); openRankingModal(); });
  bindClick('qrSettings', () => { unlockAudio(); openSettings(); });
  bindClick('qrTuning', () => { unlockAudio(); openTuning(); });
  bindClick('carPrev', () => stepShowcase(-1));
  bindClick('carNext', () => stepShowcase(1));
  bindClick('homeMute', () => { unlockAudio(); toggleMute(); });
  // LIVE RANKING mini board tabs + full modal
  document.querySelectorAll('#hrTabs .hr-tab').forEach((b) => b.addEventListener('click', () => {
    rankUI.mode = b.dataset.rmode; refreshHomeRank(false); unlockAudio();
  }));
  bindClick('hrMore', () => { unlockAudio(); openRankingModal(); });
  $('rankClose').addEventListener('click', () => closeRankingModal());
  $('ranking').addEventListener('click', (e) => { if (e.target === $('ranking')) closeRankingModal(); });
  document.querySelectorAll('#rankTabs .atab').forEach((b) => b.addEventListener('click', () => {
    rankUI.mode = b.dataset.rmode; renderRankingModal(false); unlockAudio(); refreshHomeRank(false);
  }));
  const upBtn = $('updateNow'); if (upBtn) upBtn.addEventListener('click', () => { unlockAudio(); applyUpdate(); });
  bindClick('homeSettings', () => openSettings());
  bindClick('setSound', () => { unlockAudio(); toggleMute(); });
  bindClick('setTouch', () => cycleTouchSetting());
  bindClick('setClose', () => closeSettings());
  $('settings').addEventListener('click', (e) => { if (e.target === $('settings')) closeSettings(); });
  bindClick('titleHome', () => { unlockAudio(); setupHome(); });
  bindClick('titleBrand', () => { unlockAudio(); setupHome(); });
  // ---- v8 front main title (double tap / Enter / Space) ----
  const ftEl = $('frontTitle');
  if (ftEl) ftEl.addEventListener('click', onFrontTitleTap);
  bindClick('ftSettings', (e) => { if (e && e.stopPropagation) e.stopPropagation(); if (audio) audio.unlock(); openSettings(); });
  // ---- v8 mailbox + admin console + bug report ----
  bindClick('mailBtn', () => { unlockAudio(); if (!cloud.getId()) showHomeToast('로그인하면 우편함을 확인할 수 있어요.'); });
  bindClick('adminBtn', () => { unlockAudio(); admin.toggleAdmin(); });
  const adminCr = $('homeCrChip'), adminGem = $('homeGemChip');
  if (adminCr) adminCr.addEventListener('click', () => {
    if (!admin.isAdmin()) return;
    unlockAudio(); garage.addCurrency({ cr: 50000 });
    showHomeToast('<b>ADMIN</b> · CR +50,000 무료 충전!');
    admin.logActivity('charge', 'CR +50,000');
    if (audio && audio.comboChime) audio.comboChime(4);
  });
  if (adminGem) adminGem.addEventListener('click', () => {
    if (!admin.isAdmin()) return;
    unlockAudio(); garage.addCurrency({ gem: 500 });
    showHomeToast('<b>ADMIN</b> · GEM +500 무료 충전!');
    admin.logActivity('charge', 'GEM +500');
    if (audio && audio.comboChime) audio.comboChime(4);
  });
  bindClick('bugSend', async () => {
    const ta = $('bugText');
    try {
      await admin.submitBugReport(ta ? ta.value : '');
      if (ta) ta.value = '';
      showHomeToast('버그 제보 접수 완료! 감사합니다.');
      if (audio && audio.lapBeep) audio.lapBeep();
    } catch (ex) { showHomeToast(String(ex && ex.message ? ex.message : '제보를 보내지 못했어요')); }
  });

  // ---- fullscreen dealership (car shop) ----
  bindClick('shopClose', () => closeShop());
  document.querySelectorAll('#shopTabs .dtab').forEach((b) => {
    b.addEventListener('click', () => {
      if (ui.shopTab === b.dataset.stab) return;
      ui.shopTab = b.dataset.stab;
      ui.shopIndex = Math.max(0, shopDefs().findIndex((c) => c.id === garage.getEquippedId(ui.shopTab)));
      renderShop(1);
      unlockAudio();
    });
  });
  bindClick('shopPrev', () => { unlockAudio(); shopStep(-1); });
  bindClick('shopNext', () => { unlockAudio(); shopStep(1); });
  $('shopAction').addEventListener('click', () => {
    unlockAudio();
    const def = shopCurrentDef(); if (!def) return;
    if (garage.isOwned(def.id)) {
      const res = garage.equipCar(def.id);
      if (res.ok) {
        showHomeToast(`<b>${res.car.name}</b> 장착 완료!`);
        if (audio && audio.lapBeep) audio.lapBeep();
        renderShop(0);
      }
    } else {
      const res = garage.buyCar(def.id);
      if (res.ok) {
        admin.logActivity('buy', `${res.car.name} 구매 (-${garage.formatCR(res.spent)} CR)`);
        showHomeToast(`<b>${res.car.name}</b> 구매 완료! · -${garage.formatCR(res.spent)} CR`);
        if (audio && audio.lapBeep) audio.lapBeep();
        renderShop(0);
      } else if (res.reason === 'cr') {
        showHomeToast(`CR이 부족합니다 · ${garage.formatCR(res.need)} CR 더 필요`);
      }
    }
  });

  // ---- tuning drawer ----
  bindClick('tuneClose', () => closeTuning());
  $('tuning').addEventListener('click', (e) => { if (e.target === $('tuning')) closeTuning(); });
  document.querySelectorAll('#tuneTabs .ttab').forEach((b) => {
    b.addEventListener('click', () => { ui.tuneTab = b.dataset.ttab; renderTuning(); unlockAudio(); });
  });
  $('tuneBody').addEventListener('click', (e) => {
    unlockAudio();
    const def = garage.getShowcaseDef(); if (!def) return;
    const pick = e.target.closest('[data-pick-car]');
    if (pick) {
      const id = pick.dataset.pickCar;
      garage.equipCar(id);
      if (showroom) showroom.setCar(garage.getAppearance(id));
      renderTuning();
      return;
    }
    const up = e.target.closest('[data-upgrade]');
    if (up) {
      const partId = up.dataset.upgrade;
      const part = garage.TUNE_PARTS.find((x) => x.id === partId);
      const res = garage.upgradeTune(def.id, partId);
      if (res.ok) {
        admin.logActivity('tune', `${def.name} ${part ? part.name : partId} Lv.${res.level}`);
        showHomeToast(`<b>${def.name}</b> · ${part ? part.name : partId} Lv.${res.level} 완료! (-${garage.formatCR(res.spent)} CR)`);
        if (audio && audio.comboChime) audio.comboChime(2);
      } else if (res.reason === 'cr') {
        showHomeToast(`CR이 부족합니다 · ${garage.formatCR(res.need)} CR 더 필요`);
      }
      return;
    }
    const opt = e.target.closest('[data-slot]');
    if (opt) {
      const slot = opt.dataset.slot, key = opt.dataset.key;
      const res = garage.selectCosmetic(def.id, slot, key);
      if (res.ok) {
        if (res.spent) {
          const d = garage.getSlotCatalog(slot).defs[key];
          admin.logActivity('cosmetic', `${def.name} ${d.name} 해금 (-${garage.formatCR(res.spent)} CR)`);
          showHomeToast(`<b>${d.name}</b> 해금 완료! (-${garage.formatCR(res.spent)} CR)`);
          if (audio && audio.lapBeep) audio.lapBeep();
        }
      } else if (res.reason === 'cr') {
        showHomeToast(`CR이 부족합니다 · ${garage.formatCR(res.need)} CR 더 필요`);
      }
    }
  });

  // ---- mode cards (div[role=button] + nested car change button) ----
  document.querySelectorAll('.mode-card').forEach((card) => {
    card.addEventListener('click', (e) => {
      const chg = e.target.closest('[data-change-car]');
      if (chg) { e.stopPropagation(); unlockAudio(); openShop(chg.dataset.changeCar); return; }
      unlockAudio();
      startMode(card.dataset.mode);
    });
    card.addEventListener('keydown', (e) => {
      if (e.code === 'Enter' || e.code === 'Space') { e.preventDefault(); startMode(card.dataset.mode); }
    });
  });
  bindClick('titleMute', () => { unlockAudio(); toggleMute(); });
  // v9 — season career modal + APEX PAD smartphone controller
  document.querySelectorAll('[data-season]').forEach((b) => b.addEventListener('click', (e) => {
    e.preventDefault(); e.stopPropagation(); unlockAudio(); career.openSeason(b.dataset.season);
  }));
  bindClick('padBtn', () => { unlockAudio(); pad.openHostModal(); });
  bindClick('setPad', () => { unlockAudio(); closeSettings(); pad.openHostModal(); });
  bindClick('btnPad', () => { unlockAudio(); pad.openHostModal(); });
  bindClick('resNext1', () => advanceResults());
  bindClick('resNext2', () => advanceResults());
  bindClick('resNextStage', () => {
    if (!R || !R.stage) return;
    const next = career.getStage(R.stage.cat, R.stage.idx + 1);
    if (!next) return;
    $('results').classList.add('hidden'); document.body.classList.remove('cine'); audio.engineOn(true);
    startCareerStage(next);
  });
  $('btnCam').addEventListener('click', () => toggleCamera());
  $('btnMute').addEventListener('click', () => toggleMute());
  $('btnPause').addEventListener('click', () => togglePause());
  $('btnTouchToggle').addEventListener('click', () => {
    touchUserToggle = wantsTouchUI() ? false : true;
    applyTouchUI();
  });
  $('pauseResume').addEventListener('click', () => setPaused(false));
  $('pauseRestart').addEventListener('click', () => { if (R) { setPaused(false); resetRace(R); applyTouchUI(); } });
  $('pauseCam').addEventListener('click', () => { toggleCamera(); });
  $('pauseMute').addEventListener('click', () => toggleMute());
  $('pauseQuit').addEventListener('click', () => { $('pause').classList.add('hidden'); if (R && R.multi) mp.leaveRoom(); audio.stopRace(); setupTitle(); });
  $('pauseHome').addEventListener('click', () => { $('pause').classList.add('hidden'); if (R && R.multi) mp.leaveRoom(); audio.stopRace(); setupHome(); });
  $('resRetry').addEventListener('click', () => {
    if (!R) return;
    $('results').classList.add('hidden');
    document.body.classList.remove('cine');
    setPaused(false);
    resetRace(R);
    state.paused = false;
    audio.engineOn(true);
    if (bgm) bgm.setMode('race');
    applyTouchUI();
  });
  $('resQuit').addEventListener('click', () => {
    $('results').classList.add('hidden');
    document.body.classList.remove('cine');
    const st = R && R.stage;
    if (R && R.multi) mp.leaveRoom();
    setupTitle();
    if (st) setTimeout(() => career.openSeason(st.cat), 60);
  });
  $('resHome').addEventListener('click', () => {
    $('results').classList.add('hidden');
    document.body.classList.remove('cine');
    if (R && R.multi) mp.leaveRoom();
    setupHome();
  });
  $('resRoom').addEventListener('click', async () => {
    if (!R || !R.multi) return;
    try { await mp.returnToLobby(); } catch (e) {}
    goToMultiLobby();
  });

  // first-gesture audio unlock (sync on every plausible gesture, incl. iOS touchstart/touchend/click)
  if (audio) audio.attachGestureUnlock(window);
  if (bgm) bgm.attachGestureUnlock(window);
  window.addEventListener('pointerdown', (e) => {
    if (audio) audio.unlock();
    if (e.pointerType === 'touch' && touchCapable && kbMode) setKeyboardMode(false);
  }, true);
  window.addEventListener('keydown', onKeyDown, { passive: false });
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', () => {
    keys.clear();
    activePointers.clear();
    document.querySelectorAll('.tbtn.pressed').forEach((b) => b.classList.remove('pressed'));
    refreshTouchState();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      keys.clear();
      if (state.screen === 'race' && R && R.phase !== 'finished' && !state.paused) setPaused(true);
      // v8: background playback fix — pause BGM channels + suspend AudioContext immediately
      if (bgm) bgm.backgroundPause();
      if (audio) audio.suspend();
    } else {
      if (audio) audio.resume();
      if (bgm) bgm.backgroundResume();
    }
  });
  const bgOut = () => { if (bgm) bgm.backgroundPause(); if (audio) audio.suspend(); };
  const bgIn = () => { if (audio) audio.resume(); if (bgm) bgm.backgroundResume(); };
  window.addEventListener('pagehide', bgOut);
  window.addEventListener('blur', bgOut);
  window.addEventListener('pageshow', bgIn);
  window.addEventListener('focus', bgIn);
  window.addEventListener('resize', onResize);
  window.addEventListener('orientationchange', () => { setTimeout(() => { onResize(); handleRotateLock(); }, 120); });
  if (rotateMq.addEventListener) rotateMq.addEventListener('change', handleRotateLock);
  else if (rotateMq.addListener) rotateMq.addListener(handleRotateLock);
  bindTouchButtons();
}

function boot() {
  // v9 — optional APEX PAD smartphone controller mode (?pad=1&room=XXXX): skip the game/WebGL boot entirely
  if (pad.isPadMode()) { pad.bootPad(); return; }
  initGL();
  detectEnv();
  bindUI();
  initMultiplayer();
  career.init({ onStart: (stage) => startCareerStage(stage), onToast: (msg) => showHomeToast(msg) });
  pad.initHost({ onToast: (msg) => showHomeToast(msg) });
  cloud.init({
    getRecords: () => records.data,
    applyRecords: (data) => { records.replace(data); refreshTitleRecords(); refreshHomeBest(); },
    onAdopt: () => { refreshCreditsUI(); refreshHomeCarPlate(); refreshModeCars(); syncShowroomToGarage(); showHomeToast('다른 기기에서 더 최신 기록을 불러왔어요.'); },
  });
  cloud.subscribe(() => { refreshDriverBadge(); refreshAdminUI(); mail.onLoginChange(); if ($('account') && !$('account').classList.contains('hidden')) renderAccountView(); if (state.screen === 'home' && !rankUI.modal) refreshHomeRank(false); });
  onResize();
  setupHome();
  refreshDriverBadge();
  admin.initAdmin({ onToast: (msg) => showHomeToast(msg) });
  admin.onConfigChange((cfg) => { updateTicker(cfg); refreshCarNamesUI(); });
  admin.initConfig();
  mail.initMail({
    onToast: (msg) => showHomeToast(msg),
    onClaim: (m) => admin.logActivity('mailClaim', `${m.title} (+${m.cr} CR / +${m.gem} GEM)`),
  });
  refreshAdminUI();
  // First entry: if no saved account session is logged in, show the login / signup gate over the dimmed showroom.
  // A session restored by autoLogin goes straight to the showroom (gate skipped).
  cloud.autoLogin().then((st) => {
    const c = st || cloud.getState();
    refreshAdminUI(); mail.onLoginChange();
    if (c.loggedIn || c.hasSession) {
      setTimeout(() => {
        if (state.screen === 'home' && $('account').classList.contains('hidden') && !frontTitleOpen) showFrontTitle();
      }, 240);
      return;
    }
    setTimeout(() => {
      if (!cloud.getState().loggedIn && state.screen === 'home' && $('account').classList.contains('hidden')) openLoginGate();
    }, 420);
  }).catch(() => {});
  initUpdateWatcher();
  refreshHomeRank(false);
  clockLast = performance.now();
  requestAnimationFrame(frame);

  // debug/verification hook
  window.__apex = {
    getState() {
      if (state.screen === 'race' && R) {
        const p = R.player;
        return {
          screen: state.screen, mode: R.mode, phase: R.phase, paused: state.paused, autoPaused: state.autoPaused,
          countdownT: R.countdownT, lightsOn: R.lightsOn,
          camMode: R.camMode, kmh: Math.round(p.kmh), speed: p.speed, gear: p.gear, rpm: p.rpm,
          lap: Math.floor(Math.max(0, p.totalDist) / R.track.L) + 1, totalDist: p.totalDist,
          lapTimes: R.lapTimes.slice(), raceTime: R.raceTime, rank: p.rank, totalCars: R.totalCars,
          gauge: p.gauge, boosting: p.boosting, drsActive: p.drsActive, ersActive: !!p.ersActive, boostLatch: !!p.boostLatch,
          boostReady: p.gauge >= 0.04, inDrs: R.cfg.gauge === 'drs' && R.track.inDrs(p.s), drifting: p.drifting, slipAngle: p.slipAngle,
          combo: p.combo, pendingScore: p.pendingScore, bankedScore: p.bankedScore, bestCombo: p.bestCombo,
          s: p.s, lat: p.lat, x: p.x, z: p.z, yaw: p.yaw, len: R.track.L, drsZone: R.track.drsZone,
          steer: p.steer, vLong: p.vLong, vLat: p.vLat, pitch: p.pitch,
          // v9 — ramps / air time / rule / map / career
          y: p.y, vy: p.vy, inAir: !!p.inAir, onRamp: !!p.onRamp, airTime: p.airTime, airTotal: p.airTotal, airJumps: p.airJumps,
          mapId: R.mapId || null, mapName: R.track.name, rule: R.rule || null, stageId: R.stage ? R.stage.id : null,
          cuts: R.cuts || null, targets: R.targets || null, timeUp: !!R.timeUp,
          ko: R.ko ? { nextAt: R.ko.nextAt, round: R.ko.round, eliminated: R.ko.eliminated.slice(), done: !!R.ko.done } : null,
          koResult: R.koResult || null, ramps: (R.track.ramps || []).map((r) => ({ s0: r.s0, s1: r.s1, lat: r.lat, height: r.height, width: r.width })),
          fovPunch: R.fovPunch || 0, landFlash: R.landFlash || 0, launchFlash: R.launchFlash || 0, boostFlash: R.boostFlash || 0,
          stars: R.result ? (R.result.stars != null ? R.result.stars : null) : null,
          career: R.result && R.result.career ? R.result.career : null,
          resultsStep: ($('results') && $('results').classList.contains('res-v9')) ? Number($('results').dataset.step) || 0 : 0,
          resBadge: $('resBadge') ? $('resBadge').textContent : null,
          fxIntensity: R.fxIntensity, fov: camera.fov, aiCount: R.ai.length,
          carId: R.carDef ? R.carDef.id : null, carName: R.carDef ? R.carDef.name : null,
          stats: R.stats ? { pr: R.stats.pr, topSpeed: R.stats.topSpeed, accel: R.stats.accel, grip: R.stats.grip, boostPower: R.stats.boostPower, brake: R.stats.brake, steer: R.stats.steer, boostDrain: R.stats.boostDrain, gaugeRegen: R.stats.gaugeRegen } : null,
          reward: R.result && R.result.reward ? R.result.reward : null,
          playerCarLook: playerCar ? {
            bodyHex: '#' + playerCar.bodyMat.color.getHexString(),
            wheelHex: playerCar.rimMat ? '#' + playerCar.rimMat.color.getHexString() : null,
            spoiler: playerCar.spoiler, wheelStyle: playerCar.wheelStyle, exhaust: playerCar.exhaust,
            neon: !!(playerCar.neonGroup && playerCar.neonGroup.visible),
          } : null,
          camPos: camera.position.toArray().map((n) => Math.round(n * 100) / 100), carVisible: playerCar.group.visible,
          touchUI: wantsTouchUI(), kbActive: kbMode, touchCapable,
          keys: [...keys], touch: { ...touchState }, pointers: activePointers.size,
          aiTotal: R.ai.map((a) => ({ d: a.totalDist, s: a.s, drs: a.drsActive, fin: a.finished })),
          cine: R.cine ? { t: Math.round(R.cine.t * 100) / 100 } : null,
          lightsSeen: R.lightsSeen || 0,
          multi: R.multi ? {
            code: R.multi.code, pid: R.multi.pid, startAt: R.multi.startAt, raceId: R.multi.raceId, myIdx: R.multi.myIdx, pubCount: R.multi.pubCount,
            roomState: R.multi.room ? R.multi.room.state : null,
            remotes: (R.remotes || []).map((r) => ({ pid: r.pid, name: r.name, x: Math.round(r.x * 100) / 100, z: Math.round(r.z * 100) / 100, totalDist: Math.round(r.totalDist || 0), speed: Math.round((r.speed || 0) * 10) / 10, finished: !!r.finished, kind: r.car.kind, tier: r.car.tier, bodyHex: '#' + r.car.bodyMat.color.getHexString(), driver: r.car.group.visible })),
          } : null,
          standings: R.result ? (R.result.standings || []) : null,
          rewardLines: R.result && R.result.reward ? R.result.reward.lines : null,
          garage: { cr: garage.getCR(), gem: garage.getGEM(), showcase: garage.getShowcaseId(), equipped: { ...garage.getState().equipped }, owned: garage.ownedIds() },
        };
      }
      return {
        screen: state.screen, mode: curMode, touchUI: wantsTouchUI(), kbActive: document.body.classList.contains('kb-active'), touchCapable,
        showroom: showroom ? showroom.getState() : null,
        garage: { cr: garage.getCR(), gem: garage.getGEM(), showcase: garage.getShowcaseId(), equipped: { ...garage.getState().equipped }, owned: garage.ownedIds() },
        shopOpen: !$('shop').classList.contains('hidden'), tuningOpen: !$('tuning').classList.contains('hidden'),
        accountOpen: !$('account').classList.contains('hidden'), loginGate: accountGate, multiOpen: !$('multi').classList.contains('hidden'),
        resultsOpen: !$('results').classList.contains('hidden'), resultsTitle: $('resTitle') ? $('resTitle').textContent : null,
        frontTitle: frontTitleOpen, frontTitleVisible: !!$('frontTitle') && !$('frontTitle').classList.contains('hidden'),
        isAdmin: admin.isAdmin(), adminOpen: !!$('adminModal') && !$('adminModal').classList.contains('hidden'),
        mailOpen: !!$('mailModal') && !$('mailModal').classList.contains('hidden'),
        mail: mail.getMailDebug(), ticker: admin.getConfig() && admin.getConfig().ticker ? admin.getConfig().ticker.text : null,
        season: career.getDebug(), pad: pad.getDebug(), careerStars: garage.getCareerStars(),
      };
    },
    bgm: () => (bgm ? bgm.getDebug() : null),
    cloud: () => cloud.getState(),
    multi: () => mp.getDebug(),
    multiRooms: () => mp.listRooms(),
    setBgmMode: (m) => { if (bgm) bgm.setMode(m); return bgm ? bgm.getDebug() : null; },
    setBgmVolume: (v) => { if (bgm) bgm.setUserVolume(v); return bgm ? bgm.getDebug() : null; },
    openAccountModal, openMultiModal, closeAccountModal, openRankingModal, closeRankingModal,
    rank: () => ({ mode: rankUI.mode, modal: rankUI.modal, count: (rankUI.list[rankUI.mode] || []).length, top: (rankUI.list[rankUI.mode] || []).slice(0, 5), at: rankUI.at[rankUI.mode] || 0 }),
    audio: () => (audio ? audio.getDebug() : null),
    update: () => ({ ready: updateReady, remoteV: latestRemoteV, appV: APP_VERSION }),
    checkUpdate: (force) => checkForUpdate(force !== false),
    simulateUpdate: (v) => { showUpdateBanner(v); return { ready: updateReady, remoteV: latestRemoteV }; },
    startMultiRace: (room) => startMultiRace(room),
    startMode, setupTitle, setupHome, records, garage,
    career: () => career.getDebug(),
    openSeason: (cat) => career.openSeason(cat),
    closeSeason: () => career.closeSeason(),
    startCareerStage: (stageId) => { const st = career.STAGE_BY_ID[stageId]; if (!st) return false; startCareerStage(st); return true; },
    pad: () => pad.getDebug(),
    advanceResults: () => advanceResults(),
    setResultsStep: (n) => setResultsStep(n),
    openShop, closeShop, openTuning, closeTuning, closeDrawers, stepShowcase,
    showFrontTitle, hideFrontTitle, enterFromTitle,
    admin: () => ({ isAdmin: admin.isAdmin(), open: !!$('adminModal') && !$('adminModal').classList.contains('hidden') }),
    adminApi: admin, mailApi: mail,
    refreshConfig: () => admin.refreshConfig(),
    showroomState: () => (showroom ? showroom.getState() : null),
    qa: {
      freeze(on) { qaFreezeRender = !!on; return qaFreezeRender; },
      slowmo(k) { qaSlowmo = Math.max(0.01, Number(k) || 1); return qaSlowmo; },
      bgmAdvance() { return bgm ? bgm.qaAdvance() : null; },
      bgmEnded() { return bgm ? bgm.qaEnded() : null; },
      bgmSeekEnd(s) { return bgm ? bgm.qaSeekEnd(s === undefined ? 1.0 : Number(s)) : null; },
      bgmUnlock() { if (bgm) bgm.unlock(); return bgm ? bgm.getDebug() : null; },
      cloudPush() { return cloud.isLoggedIn() ? cloud.pushNow(true).then(() => cloud.getState()) : cloud.getState(); },
      finishNow(o) {
        if (!R || R.phase !== 'race') return false;
        const opt = (o && typeof o === 'object') ? o : {};
        R.lapTimes = [24.512, 23.871, 23.409];
        R.raceTime = opt.time != null ? Number(opt.time) : 71.792; R.lapStart = R.raceTime;
        R.player.bankedScore = opt.bankedScore != null ? Number(opt.bankedScore) : (R.mode === 'drift' ? 12480 : 3200);
        R.player.pendingScore = 0; R.player.chainTime = 0;
        R.player.bestCombo = R.mode === 'drift' ? 5 : 2;
        if (!R.player.topKmh) R.player.topKmh = 280;
        if (opt.timeUp) R.timeUp = true;
        finishRace(R);
        return true;
      },
      // v9 QA: synchronously step the race simulation (for knockout timers / timed rules in tests)
      sim(seconds, step) {
        if (!R) return 0;
        const h = step || 1 / 60;
        let n = Math.min(24000, Math.max(1, Math.round(seconds / h)));
        let ran = 0;
        for (let i = 0; i < n; i++) {
          if (R.phase !== 'race' || state.paused) break;
          updateRace(h); ran++;
        }
        return ran;
      },
      cam(o) {
        if (!R) return;
        if (!o) { R.qaCam = null; return; }
        R.qaCam = { az: o.az ?? Math.PI, dist: o.dist ?? 5.5, y: o.y ?? 1.3, look: o.look ?? 0.55, fov: o.fov ?? 34 };
        if (o.pin) {
          R.phase = 'countdown'; R.countdownT = 0.2; R.raceTime = 0; R.lightsOn = 0; R.goTimer = 0;
          const p = R.player; p.speed = 0; p.vx = 0; p.vz = 0; p.vLong = 0; p.vLat = 0; p.kmh = 0; p.steer = 0; p.rpm = 0.2;
        }
      },
      setGauge(v) { if (R) { R.player.gauge = clamp(v, 0, 1); R.player.boostLatch = false; } return R ? R.player.gauge : null; },
      // v9 QA: place the car just before a ramp at speed (to verify launch, air time, landing)
      toRamp(idx, speed) {
        if (!R || !R.track.ramps || !R.track.ramps.length) return false;
        const r = R.track.ramps[idx || 0];
        const p = R.player, tr = R.track;
        const s = r.s0 - (arguments[2] != null ? arguments[2] : 6);
        const lat = r.lat || 0;
        const pt = tr.pointAt(s, lat, {});
        p.x = pt.x; p.z = pt.z; p.yaw = pt.yaw; p.s = mod(s, tr.L); p.lat = lat;
        p.totalDist = Math.max(0, s); p.lapsDone = Math.floor(p.totalDist / tr.L);
        const v = speed || 40;
        p.vx = Math.sin(pt.yaw) * v; p.vz = Math.cos(pt.yaw) * v; p.vLong = v; p.vLat = 0; p.speed = v;
        p.y = 0; p.vy = 0; p.pitch = 0; p.inAir = false; p.onRamp = false; p.airTime = 0;
        const nr = tr.nearest(p.x, p.z, null, 0, {});
        p.idx = nr.idx; p.s = nr.s; p.lat = nr.lat;
        return { s: p.s, lat, ramp: r };
      },
      skipCountdown() { if (R && R.phase === 'countdown') { R.countdownT = 4.3; } return R ? R.phase : null; },
      setDist(d) { if (R) { const v = Number(d) || 0; R.player.totalDist = v; R.player.lapsDone = Math.floor(v / R.track.L); return R.player.totalDist; } return null; },
      ko() { return R && R.ko ? { nextAt: R.ko.nextAt, round: R.ko.round, eliminated: R.ko.eliminated.slice(), done: !!R.ko.done, result: R.koResult || null } : null; },
      toDrs() {
        if (!R || !R.track.drsZone) return false;
        const p = R.player, tr = R.track;
        const s = (tr.drsZone.s0 + tr.drsZone.s1) / 2;
        const pt = tr.pointAt(s, 0, {});
        p.x = pt.x; p.z = pt.z; p.yaw = pt.yaw; p.s = s; p.totalDist = Math.max(0, s); p.lapsDone = Math.floor(p.totalDist / tr.L);
        p.vx = Math.sin(pt.yaw) * 40; p.vz = Math.cos(pt.yaw) * 40;
        const nr = tr.nearest(p.x, p.z, null, 0, {});
        p.idx = nr.idx; p.lat = nr.lat; p.s = nr.s;
        return true;
      },
    },
    setTimeScale(scale) { /* reserved */ },
    audio: () => (audio ? audio.getDebug() : null),
    info: () => (renderer ? { calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, geometries: renderer.info.memory.geometries, textures: renderer.info.memory.textures } : null),
  };

  // PWA service worker (best-effort)
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      try { navigator.serviceWorker.register('./sw.js').catch(() => {}); } catch (e) {}
    });
  }
  // if load already fired
  if (document.readyState === 'complete' && 'serviceWorker' in navigator) {
    try { navigator.serviceWorker.register('./sw.js').catch(() => {}); } catch (e) {}
  }
}

boot();
