// APEX RACING — main game loop, physics, AI, HUD, input
import * as THREE from '../vendor/three.module.min.js';
import { TRACK_DEFS, buildTrack } from './tracks.js';
import { buildWorld } from './world.js';
import { buildCar, disposeCarModel, initCarEnvironment } from './car.js';
import { RaceAudio } from './audio.js';
import { clamp, lerp, damp, wrapAngle, wrapDelta, mod, fmtTime, makeCanvas, smoothstep } from './util.js';
import * as garage from './garage.js';
import { createShowroom } from './showroom.js';

const $ = (id) => document.getElementById(id);
const IS_AUTOMATED = (typeof navigator !== 'undefined') && navigator.webdriver === true;

// ---------------------------------------------------------------------------
// Mode configuration
// ---------------------------------------------------------------------------
const MODES = {
  drift: {
    key: 'drift', title: 'DRIFT', sub: 'NIGHT PASS', carKind: 'drift',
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
    ai: { count: 0, colors: [], accents: [], names: [] },
  },
  f1: {
    key: 'f1', title: 'F1', sub: 'GRAND PRIX', carKind: 'f1',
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
    key: 'street', title: 'STREET', sub: 'DUSK RING', carKind: 'coupe',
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
const state = { screen: 'home', paused: false, autoPaused: false };
const camLookCur = new THREE.Vector3();
let fxCanvas, fxCtx, fxDpr = 1;
let smokePool = [];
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
  const L = keys.has('KeyA') || keys.has('ArrowLeft') || touchState.left;
  const Rt = keys.has('KeyD') || keys.has('ArrowRight') || touchState.right;
  // Auto-throttle: the car accelerates by itself after GO. Holding brake cuts throttle,
  // brakes hard, and once stopped keeps rolling into reverse until released.
  const down = keys.has('KeyS') || keys.has('ArrowDown') || touchState.brake;
  return {
    steer: (Rt ? 1 : 0) - (L ? 1 : 0),
    throttle: down ? 0 : 1,
    brake: down ? 1 : 0,
    drift: keys.has('Space') || touchState.drift,
    boost: keys.has('ShiftLeft') || keys.has('ShiftRight') || touchState.boost,
  };
}

function onKeyDown(e) {
  const code = e.code;
  audio && audio.unlock();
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
function toggleMute() {
  if (!audio) return;
  audio.unlock();
  audio.setMuted(!audio.muted);
  updateMuteButtons();
}
function updateMuteButtons() {
  const muted = audio ? audio.muted : false;
  $('btnMute').textContent = muted ? 'SND×' : 'SND';
  $('btnMute').classList.toggle('off', muted);
  $('titleMute').textContent = muted ? '소리 OFF' : '소리 ON';
  $('pauseMute').textContent = muted ? '소리 OFF' : '소리 ON';
  const hm = $('homeMute');
  if (hm) { hm.textContent = muted ? 'SND×' : 'SND'; hm.classList.toggle('off', muted); }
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
  if (p) { activePointers.clear(); document.querySelectorAll('.tbtn.pressed').forEach((b) => b.classList.remove('pressed')); refreshTouchState(); }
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
      gc.addEventListener('webglcontextlost', (e) => { if (e && e.preventDefault) e.preventDefault(); }, false);
      gc.addEventListener('webglcontextrestored', () => {
        if (IS_AUTOMATED) return; // headless QA keeps running with state checks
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
function buildMode(mode) {
  if (world) { world.dispose(); world = null; }
  if (playerCar) { disposeCar(playerCar); playerCar = null; }
  for (const c of aiCars) disposeCar(c);
  aiCars = [];
  curMode = mode;
  track = buildTrack(TRACK_DEFS[mode]);
  world = buildWorld(scene, track, mode);
  const cfg = MODES[mode];
  // player car = equipped garage car for this category (spec + tuned cosmetic look)
  const eqDef = garage.getEquippedDef(mode);
  const app = garage.getAppearance(eqDef.id);
  playerCar = buildCar(cfg.carKind, {
    color: app.color, accent: app.accent, wheelColor: app.wheelColor, spoiler: app.spoiler,
    wheelStyle: app.wheelStyle, exhaust: app.exhaust, neon: app.neon, decal: app.decal,
    night: mode !== 'f1', isPlayer: true,
  });
  scene.add(playerCar.group);
  for (let i = 0; i < cfg.ai.count; i++) {
    const car = buildCar(cfg.carKind, { color: cfg.ai.colors[i], accent: cfg.ai.accents[i], night: mode !== 'f1' });
    scene.add(car.group);
    aiCars.push(car);
  }
  document.body.dataset.mode = mode;
  document.body.dataset.gauge = cfg.gauge;
  ensureSmokePool();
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
  race.phase = 'countdown';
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
  clearSmoke();
  // player
  Object.assign(p, makePlayer(race));
  const gridLat = Math.min(1.9, tr.halfWidth * 0.34);
  const gridOff = cfg.ai.count ? 20.5 : 6;
  placeCarAt(p, mod(-gridOff, tr.L), cfg.ai.count ? -gridLat : 0);
  p.totalDist = -gridOff;
  p.gauge = cfg.phys.gaugeStart;
  p.lapsDone = Math.floor(p.totalDist / tr.L);
  // rivals
  race.ai = [];
  race.allCars = [p];
  if (cfg.ai.count) {
    const offs = [4, 9.5, 15];
    const profile = tr.speedProfile(cfg.ai.aLat, cfg.ai.brake, cfg.ai.vmax);
    race.aiProfile = profile;
    for (let i = 0; i < cfg.ai.count; i++) {
      const car = aiCars[i];
      const off = offs[i] ?? (15 + i * 5);
      const lat = (i % 2 === 0 ? 1 : -1) * gridLat;
      const pt = tr.pointAt(mod(-off, tr.L), lat, {});
      const nr = tr.nearest(pt.x, pt.z, null, 0, {});
      const ai = {
        id: i, name: cfg.ai.names[i], car, color: cfg.ai.colors[i],
        x: pt.x, z: pt.z, yaw: pt.yaw, speed: 0, s: nr.s, idx: nr.idx, lat, laneBias: lat * 0.55,
        totalDist: -off, gauge: 1, drsActive: false, skill: 0.985 + i * 0.012,
        finished: false, finishTime: 0, brakingVis: false, prevTarget: 0,
      };
      race.ai.push(ai);
      race.allCars.push(ai);
      car.group.position.set(ai.x, 0, ai.z);
      car.group.rotation.y = ai.yaw;
      car.setBrake(false); car.setBoost(false); car.setDRS(false);
    }
  }
  race.totalCars = 1 + race.ai.length;
  // visuals
  playerCar.group.position.set(p.x, 0, p.z);
  playerCar.group.rotation.y = p.yaw;
  playerCar.setBrake(false); playerCar.setBoost(false); playerCar.setDRS(false); playerCar.setSteer(0);
  world.setGantry(0);
  // HUD static bits
  $('hudModeName').textContent = cfg.title;
  $('hudSub').textContent = cfg.sub;
  $('hudLap').textContent = `1/${cfg.laps}`;
  $('posBox').classList.toggle('hidden', cfg.ai.count === 0);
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
function startMode(mode) {
  audio && audio.unlock();
  buildMode(mode);
  const cfg = MODES[mode];
  const eqDef = garage.getEquippedDef(mode);
  const carStats = garage.getStats(eqDef.id);
  R = {
    mode, cfg, track, world, playerCar, ai: [], allCars: [],
    player: makePlayer(), phase: 'countdown', paused: false,
    stats: carStats, carDef: eqDef,
    countdownT: 0, lightsOn: 0, raceTime: 0, lapStart: 0, lapTimes: [], goTimer: 0,
    shake: 0, roll: 0, camMode: cfg.defaultCam, fov: cfg.fovBase, fxIntensity: 0,
    totalLaps: cfg.laps, totalCars: 1 + cfg.ai.count, result: null, finishedShown: false,
    cornerInfo: null, mm: null, aiProfile: null,
  };
  state.screen = 'race';
  state.paused = false;
  state.autoPaused = false;
  attractReady = false;
  demo = null;
  $('home').classList.add('hidden');
  $('settings').classList.add('hidden');
  $('title').classList.add('hidden');
  $('pause').classList.add('hidden');
  $('results').classList.add('hidden');
  $('hud').classList.remove('hidden');
  document.body.dataset.mode = mode;
  audio.setMode(mode);
  audio.engineOn(true);
  resetRace(R);
  applyTouchUI();
  handleRotateLock();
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
const ui = { shopTab: 'drift', tuneTab: 'perf' };

function refreshCreditsUI() {
  const cr = garage.formatCR(garage.getCR());
  const gem = String(garage.getGEM());
  for (const [id, v] of [['homeCr', cr], ['homeGem', gem], ['shopCr', cr], ['tuneCr', cr]]) {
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
  const eq = $('cpEquip'); if (eq) eq.textContent = garage.isEquipped(def.id) ? '장착 중' : '보유';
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
  if (showroom) showroom.setCar(garage.getAppearance(def.id));
  if (audio && audio.unlock) audio.unlock();
}

// ---- shop / garage drawer ----
function statBar(label, val) {
  const pct = clamp(Math.round(val), 4, 100);
  return `<div class="sb"><label>${label}</label><div class="sb-track"><i style="width:${pct}%"></i></div><b>${Math.round(val)}</b></div>`;
}

function renderShop() {
  const list = $('shopList'); if (!list) return;
  document.querySelectorAll('#shopTabs .stab').forEach((b) => b.classList.toggle('on', b.dataset.stab === ui.shopTab));
  const cr = garage.getCR();
  list.innerHTML = garage.carsByCat(ui.shopTab).map((def) => {
    const owned = garage.isOwned(def.id);
    const eq = garage.isEquipped(def.id);
    const st = garage.getStats(def.id);
    const r = st.ratings;
    const cat = garage.CATEGORY_INFO[def.cat];
    const btn = owned
      ? (eq ? `<button class="car-btn equipped" data-act="equip" data-car="${def.id}" disabled>장착 중 ✓</button>`
            : `<button class="car-btn equip" data-act="equip" data-car="${def.id}">장착하기</button>`)
      : `<button class="car-btn buy ${cr < def.price ? 'poor' : ''}" data-act="buy" data-car="${def.id}">구매 · ${garage.formatCR(def.price)} CR</button>`;
    return `<article class="car-card ${owned ? 'owned' : 'locked'} ${eq ? 'is-eq' : ''}" data-card="${def.id}">
      <div class="cc-head">
        <div class="cc-title">
          <span class="cc-cat" style="--catc:${cat.color}">${cat.label}</span>
          <h3>${def.name}</h3>
          <p>${def.tagline}</p>
        </div>
        <div class="cc-pr"><label>PR</label><b>${st.pr}</b></div>
      </div>
      <div class="cc-stats">${statBar('TOP SPEED', r.topSpeed)}${statBar('ACCEL', r.accel)}${statBar('GRIP', r.grip)}${statBar('BOOST', r.boost)}</div>
      <div class="cc-foot">${btn}<span class="cc-state">${owned ? (eq ? '현재 장착' : '보유 중') : `${garage.formatCR(def.price)} CR`}</span></div>
    </article>`;
  }).join('');
}

function updateShowroomShift() {
  if (!showroom || !showroom.setViewShift) return;
  const dlg = !$('shop').classList.contains('hidden') ? $('shop') : (!$('tuning').classList.contains('hidden') ? $('tuning') : null);
  let shift = 0;
  if (dlg) {
    const dw = dlg.querySelector('.drawer');
    const w = dw ? dw.getBoundingClientRect().width : 0;
    shift = Math.round(Math.min(w, window.innerWidth * 0.72) / 2);
  }
  showroom.setViewShift(shift);
}
function openShop(tab) {
  if (tab && garage.CATEGORY_INFO[tab]) ui.shopTab = tab;
  $('tuning').classList.add('hidden');
  $('shop').classList.remove('hidden');
  renderShop();
  refreshCreditsUI();
  updateShowroomShift();
}
function closeShop() {
  $('shop').classList.add('hidden');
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
    return `<button class="own-chip ${id === def.id ? 'on' : ''}" data-pick-car="${id}" type="button"><b>${d.name}</b><em>PR ${s.pr}</em></button>`;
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
        : `<button class="tune-btn ${poor ? 'poor' : ''}" data-upgrade="${part.id}" type="button">강화 · ${garage.formatCR(cost)} CR</button>`;
      return `<div class="perf-row" data-part="${part.id}">
        <div class="pr-head"><b>${part.name}</b><span>${part.sub}</span></div>
        <div class="pr-mid"><div class="pr-pips">${pips}<em>Lv.${lv}/${garage.TUNE_MAX}</em></div><span class="pr-fx">${part.effect}</span></div>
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
    const chipsRow = (slot, title) => {
      const c2 = garage.getSlotCatalog(slot);
      const cur = c2.defs[look[slot]];
      const chips = c2.order.map((k) => {
        const d = c2.defs[k];
        const sel = look[slot] === k;
        const price = garage.cosmeticPrice(def.id, slot, k);
        const locked = price > 0;
        return `<button class="opt ${sel ? 'on' : ''} ${locked ? 'locked' : ''}" data-slot="${slot}" data-key="${k}" type="button"><b>${d.name}</b><em>${locked ? `${price} CR` : (sel ? '적용 중' : d.sub)}</em></button>`;
      }).join('');
      return `<div class="look-sec"><div class="ls-head"><b>${title}</b><span>${cur.name}</span></div><div class="opt-row">${chips}</div></div>`;
    };
    content = `<div class="look-list">
      ${swatchRow('body', '페인트 컬러', '10종')}
      ${swatchRow('wheelColor', '휠 컬러', '5종')}
      ${chipsRow('spoiler', '스포일러 · 윙')}
      ${chipsRow('wheelStyle', '휠 디자인')}
      ${chipsRow('exhaust', '배기 · 디퓨저')}
      ${swatchRow('neon', '언더글로우 네온', '5종')}
    </div><div class="tune-note">외관 변경은 쇼룸과 인게임 레이스 차량에 실시간으로 반영됩니다.</div>`;
  }
  body.innerHTML = ownedStrip + content;
}

function openTuning(tab) {
  if (tab) ui.tuneTab = tab;
  const def = garage.getShowcaseDef(); if (!def) return;
  $('shop').classList.add('hidden');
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
  $('hud').classList.add('hidden');
  $('touch').classList.add('hidden');
  $('pause').classList.add('hidden');
  $('results').classList.add('hidden');
  $('settings').classList.add('hidden');
  $('shop').classList.add('hidden');
  $('tuning').classList.add('hidden');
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
  audio.engineOn(true);
  updateMuteButtons();
}

function setupHome() { setupAttractScreen('home'); }
function setupTitle() { setupAttractScreen('title'); }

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

  if (race.phase === 'race' || race.phase === 'finished') {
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

  // drift scoring
  const slipAng = Math.abs(Math.atan2(p.vLat, Math.max(Math.abs(p.vLong), 0.5)));
  p.slipAngle = slipAng;
  if (race.phase === 'race') {
    const sliding = p.speed > 9 && slipAng > 0.16 && p.vLong > 0;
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
  if (lapsDone >= race.totalLaps) {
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
    const idx = Math.floor(mod(ai.s / tr.ds, tr.n));
    let vTarget = profile[idx] * ai.skill;
    const diff = p.totalDist - ai.totalDist;
    let rubber = 1;
    if (diff > 25) rubber = 1 + clamp((diff - 25) / 170, 0, 0.06);
    else if (diff < -30) rubber = 1 - clamp((-diff - 30) / 170, 0, 0.05);
    const inZone = tr.inDrs(ai.s);
    const drs = cfg.gauge === 'drs' && inZone && ai.gauge > 0.03 && ai.speed > 15 && !ai.finished;
    ai.drsActive = drs;
    if (drs) { ai.gauge = Math.max(0, ai.gauge - 0.16 * dt); vTarget *= cfg.ai.drsMul; }
    else ai.gauge = Math.min(1, ai.gauge + 0.10 * dt);
    vTarget *= rubber;
    if (ai.finished) vTarget = Math.min(vTarget, 22);
    if (race.phase === 'countdown') ai.speed = 0;

    const decel = ai.speed > vTarget + 0.3;
    ai.brakingVis = decel;
    if (ai.speed < vTarget) ai.speed = Math.min(vTarget, ai.speed + cfg.ai.accel * dt);
    else ai.speed = Math.max(vTarget, ai.speed - cfg.ai.brake * dt);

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
    race.countdownT += dt;
    const t0 = 0.85, stepT = 0.5;
    const want = Math.min(5, Math.max(0, Math.floor((race.countdownT - t0) / stepT) + 1));
    if (race.countdownT < t0) {
      setStartLightsDom(0, true, false);
      world.setGantry(0);
    } else if (race.countdownT < t0 + 5 * stepT) {
      if (want > race.lightsOn) {
        race.lightsOn = want;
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
  }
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
  const total = race.raceTime;
  const laps = race.lapTimes.slice();
  const sessionBest = laps.length ? Math.min(...laps) : total;
  const rank = p.rank;
  const res = { mode: race.mode, total, laps, sessionBest, rank, totalCars: race.totalCars, driftScore: p.bankedScore, maxCombo: p.bestCombo, topKmh: p.topKmh, newFlags: {} };
  // persist records
  let saved = false;
  if (records.setBestLap(race.mode, sessionBest)) { res.newFlags.lap = true; saved = true; }
  if (race.mode === 'drift') {
    if (records.setBestScore(race.mode, p.bankedScore)) { res.newFlags.score = true; saved = true; }
  } else {
    if (records.setBestRank(race.mode, rank)) { res.newFlags.rank = true; saved = true; }
    if (records.setBestTotal(race.mode, total)) { res.newFlags.total = true; saved = true; }
  }
  if (saved) records.save();
  res.saved = saved;
  // CR / GEM rewards (garage economy)
  res.reward = garage.grantReward(race.mode, res);
  race.result = res;
  showResults(race);
  refreshTitleRecords();
  refreshHomeBest();
  applyTouchUI();
}

function showResults(race) {
  const res = race.result, cfg = race.cfg;
  $('resKicker').textContent = `${cfg.title} · ${cfg.sub} · RACE COMPLETE`;
  $('resTitle').textContent = 'FINISH!';
  const rankEl = $('resRank');
  const rows = [];
  if (race.mode === 'drift') {
    rankEl.textContent = `${Math.round(res.driftScore).toLocaleString('en-US')} PTS`;
    rows.push(['TOTAL TIME', fmtTime(res.total)]);
    rows.push(['BEST LAP', fmtTime(res.sessionBest)]);
    rows.push(['MAX COMBO', `x${res.maxCombo}`]);
    rows.push(['DRIFT SCORE', Math.round(res.driftScore).toLocaleString('en-US')]);
    res.laps.forEach((t, i) => rows.push([`LAP ${i + 1}`, fmtTime(t)]));
  } else {
    const ord = ['', '1위', '2위', '3위', '4위'];
    rankEl.textContent = `${ord[res.rank] || res.rank + '위'} / ${res.totalCars}`;
    rows.push(['TOTAL TIME', fmtTime(res.total)]);
    rows.push(['BEST LAP', fmtTime(res.sessionBest)]);
    rows.push(['TOP SPEED', `${Math.round(res.topKmh)} km/h`]);
    rows.push(['DRIFT SCORE', Math.round(res.driftScore).toLocaleString('en-US')]);
    res.laps.forEach((t, i) => rows.push([`LAP ${i + 1}`, fmtTime(t)]));
  }
  $('resRows').innerHTML = rows.map((r) => `<div class="res-row"><span>${r[0]}</span><b>${r[1]}</b></div>`).join('');
  // reward breakdown (CR / GEM)
  const rw = res.reward || { cr: 0, gem: 0, lines: [] };
  const rcEl = $('resCr'), rgEl = $('resGem');
  if (rcEl) rcEl.textContent = `+${garage.formatCR(rw.cr)}`;
  if (rgEl) rgEl.textContent = `+${rw.gem}`;
  const rlEl = $('resRewardLines');
  if (rlEl) rlEl.innerHTML = rw.lines.map((l) => `<span class="rw-line"><i>${l.label}</i><b>+${garage.formatCR(l.cr)} CR</b></span>`).join('');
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
  $('results').classList.remove('hidden');
  $('touch').classList.add('hidden');
}

// ---------------------------------------------------------------------------
// Camera
// ---------------------------------------------------------------------------
function updateCamera(race, dt) {
  const p = race.player, cfg = race.cfg;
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
    camera.position.set(p.x + fx * b.z, b.h, p.z + fz * b.z);
    let lookYaw = p.yaw;
    if (p.speed > 6) {
      const velYaw = Math.atan2(p.vx, p.vz);
      const slip = wrapAngle(velYaw - p.yaw);
      lookYaw = p.yaw + clamp(slip, -0.65, 0.65) * 0.55;
    }
    const lookX = p.x + Math.sin(lookYaw) * 14, lookZ = p.z + Math.cos(lookYaw) * 14;
    const amp = (0.003 + Math.max(0, speedRatio - 0.5) * 0.03 + boost * 0.03 + race.shake * 0.12);
    const sx = (Math.sin(t * 37.1) + Math.sin(t * 53.7) * 0.6) * amp;
    const sy = (Math.sin(t * 41.3) + Math.sin(t * 61.1) * 0.6) * amp;
    camera.position.x += rx * sx; camera.position.z += rz * sx; camera.position.y += Math.abs(sy);
    camLookCur.x = damp(camLookCur.x, lookX + rx * sx * 0.4, 26, dt);
    camLookCur.y = damp(camLookCur.y, b.h + 0.12 + sy, 26, dt);
    camLookCur.z = damp(camLookCur.z, lookZ + rz * sx * 0.4, 26, dt);
    targetRoll = -p.steer * 0.05 - clamp(p.vLat / 42, -1, 1) * 0.03;
    targetFov = cfg.fovBase + Math.min(1, speedRatio) * cfg.fovRange + boost * 7;
    fxI = clamp((speedRatio - 0.55) / 0.45, 0, 1) * 0.55 + boost * 0.6 + (p.drifting ? 0.14 : 0);
  } else if (mode === 'hood') {
    // bonnet / cockpit / F1 T-cam: the front of the car stays visible in frame
    const hd = cfg.camHood;
    camera.position.set(p.x + fx * hd.z, hd.h, p.z + fz * hd.z);
    let lookYaw = p.yaw;
    if (p.speed > 6) {
      const velYaw = Math.atan2(p.vx, p.vz);
      const slip = wrapAngle(velYaw - p.yaw);
      lookYaw = p.yaw + clamp(slip, -0.65, 0.65) * 0.45;
    }
    const lookX = p.x + Math.sin(lookYaw) * 16, lookZ = p.z + Math.cos(lookYaw) * 16;
    const amp = (0.002 + Math.max(0, speedRatio - 0.5) * 0.024 + boost * 0.022 + race.shake * 0.1);
    const sx = (Math.sin(t * 36.3) + Math.sin(t * 54.1) * 0.6) * amp;
    const sy = (Math.sin(t * 40.7) + Math.sin(t * 60.3) * 0.6) * amp;
    camera.position.x += rx * sx; camera.position.z += rz * sx; camera.position.y += Math.abs(sy);
    camLookCur.x = damp(camLookCur.x, lookX + rx * sx * 0.4, 26, dt);
    camLookCur.y = damp(camLookCur.y, hd.lookY + sy, 26, dt);
    camLookCur.z = damp(camLookCur.z, lookZ + rz * sx * 0.4, 26, dt);
    targetRoll = -p.steer * 0.03 - clamp(p.vLat / 42, -1, 1) * 0.02;
    targetFov = cfg.fovBase + Math.min(1, speedRatio) * cfg.fovRange * 0.9 + boost * 7;
    fxI = clamp((speedRatio - 0.55) / 0.45, 0, 1) * 0.5 + boost * 0.6 + (p.drifting ? 0.12 : 0);
  } else if (mode === 'chase') {
    const c = cfg.camChase;
    const back = c.dist + boost * 0.45;
    const tx = p.x - fx * back, tz = p.z - fz * back;
    camera.position.x = damp(camera.position.x, tx, 9, dt);
    camera.position.y = damp(camera.position.y, c.h, 7, dt);
    camera.position.z = damp(camera.position.z, tz, 9, dt);
    const amp = (0.002 + Math.max(0, speedRatio - 0.55) * 0.018 + boost * 0.016 + race.shake * 0.1);
    camera.position.x += rx * Math.sin(t * 33.1) * amp;
    camera.position.y += Math.sin(t * 47.3) * amp;
    camLookCur.x = damp(camLookCur.x, p.x + fx * c.lookAhead, 12, dt);
    camLookCur.y = damp(camLookCur.y, 1.1, 12, dt);
    camLookCur.z = damp(camLookCur.z, p.z + fz * c.lookAhead, 12, dt);
    targetRoll = -p.steer * 0.016;
    targetFov = cfg.chaseFov + Math.min(1, speedRatio) * cfg.fovRange * 0.8 + boost * 6;
    fxI = clamp((speedRatio - 0.6) / 0.4, 0, 1) * 0.45 + boost * 0.55;
  } else if (mode === 'far') {
    const c = cfg.camFar;
    const back = c.dist + boost * 0.5;
    const tx = p.x - fx * back, tz = p.z - fz * back;
    camera.position.x = damp(camera.position.x, tx, 5.5, dt);
    camera.position.y = damp(camera.position.y, c.h, 5, dt);
    camera.position.z = damp(camera.position.z, tz, 5.5, dt);
    camLookCur.x = damp(camLookCur.x, p.x + fx * c.lookAhead, 9, dt);
    camLookCur.y = damp(camLookCur.y, 0.85, 9, dt);
    camLookCur.z = damp(camLookCur.z, p.z + fz * c.lookAhead, 9, dt);
    targetRoll = -p.steer * 0.01;
    targetFov = cfg.chaseFov + 3 + Math.min(1, speedRatio) * cfg.fovRange * 0.6 + boost * 5;
    fxI = clamp((speedRatio - 0.6) / 0.4, 0, 1) * 0.35 + boost * 0.45;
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
  race.fov = damp(race.fov, targetFov, 5.5, dt);
  if (Math.abs(camera.fov - race.fov) > 0.02) {
    camera.fov = race.fov;
    camera.updateProjectionMatrix();
  }
  race.fxIntensity = damp(race.fxIntensity || 0, fxI, 6, dt);
}

// ---------------------------------------------------------------------------
// Speed lines overlay (2D canvas)
// ---------------------------------------------------------------------------
function drawFx(intensity) {
  const c = fxCtx, w = fxCanvas.width, h = fxCanvas.height;
  c.clearRect(0, 0, w, h);
  if (intensity < 0.04) return;
  const cx = w / 2, cy = h / 2, maxR = Math.hypot(cx, cy);
  const n = Math.floor(16 + intensity * 26);
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const r0 = maxR * (0.5 + Math.random() * 0.32);
    const len = maxR * (0.05 + Math.random() * 0.16) * (0.6 + intensity);
    const x0 = cx + Math.cos(a) * r0, y0 = cy + Math.sin(a) * r0 * 0.86;
    const x1 = cx + Math.cos(a) * (r0 + len), y1 = cy + Math.sin(a) * (r0 + len) * 0.86;
    const cyan = Math.random() < 0.3;
    c.strokeStyle = cyan
      ? `rgba(130,228,255,${(0.08 + 0.34 * intensity).toFixed(3)})`
      : `rgba(238,246,255,${(0.07 + 0.28 * intensity).toFixed(3)})`;
    c.lineWidth = (1 + Math.random() * 1.6) * fxDpr;
    c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke();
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
  if (cfg.ai.count) setText('hudPos', `${p.rank}/${race.totalCars}`);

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

// ---------------------------------------------------------------------------
// Main update
// ---------------------------------------------------------------------------
function updateRace(dt) {
  const race = R;
  if (!race) return;
  const inp = readInput();
  updateRaceFlow(race, dt);

  // physics substeps
  const steps = dt > 0.02 ? 2 : 1;
  const h = dt / steps;
  for (let i = 0; i < steps; i++) stepPlayer(race, h, inp);
  postPlayer(race, dt, inp);
  updateAI(race, dt);
  updateSmoke(dt);
  updateCamera(race, dt);

  // car visuals (player)
  const p = race.player;
  playerCar.group.position.set(p.x, 0, p.z);
  playerCar.group.rotation.y = p.yaw;
  playerCar.setSteer(p.steer);
  playerCar.updateWheels(dt, p.speed);
  playerCar.setBrake(inp.brake > 0 || race.phase === 'finished' || (inp.throttle === 0 && p.speed > 4 && race.phase === 'race'));
  playerCar.setBoost(p.boosting);
  playerCar.setDRS(p.drsActive && race.cfg.key === 'f1');
  // subtle body roll on the car mesh
  playerCar.group.rotation.z = damp(playerCar.group.rotation.z, clamp(-p.vLat * 0.006 - p.steer * 0.03, -0.08, 0.08), 8, dt);

  updateHUD(race, dt);
  drawMinimap(race);
  drawFx(race.fxIntensity);

  // audio
  const skidLat = clamp((Math.abs(p.vLat) - 2.5) / 12, 0, 1) * clamp(p.speed / 20, 0, 1);
  const skidBrake = inp.brake > 0 && p.speed > 14 ? 0.5 : 0;
  audio.update({
    rpm: p.rpm,
    throttle: inp.throttle,
    skid: Math.max(skidLat, skidBrake),
    boost: p.boosting ? 1 : 0,
    speed: clamp(p.speed / race.cfg.phys.maxSpeed, 0, 1.2),
    gear: p.gear,
    drs: p.drsActive ? 1 : 0,
    active: !state.paused && race.phase !== 'finished',
  });

  // results screen shows when finished (no auto close)
}

function frame(now) {
  requestAnimationFrame(frame);
  const dtRaw = (now - clockLast) / 1000;
  clockLast = now;
  const dt = clamp(isFinite(dtRaw) && dtRaw > 0 ? dtRaw : 0.016, 0.001, 0.05);
  if (state.screen === 'home' || state.screen === 'title') {
    if (showroom) { showroom.update(dt); showroom.render(); }
    drawFx(0);
  } else if (R) {
    if (!state.paused) {
      updateRace(dt);
      adaptQuality(dt);
      if (world) world.update(dt, now / 1000);
    }
    renderer.render(scene, camera);
  }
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
// Boot
// ---------------------------------------------------------------------------
function bindUI() {
  // ---- home (3D showroom) ----
  const unlockAudio = () => { if (audio) audio.unlock(); };
  const bindClick = (id, fn) => { const el = $(id); if (el) el.addEventListener('click', fn); };
  bindClick('btnPlayRace', () => { unlockAudio(); setupTitle(); });
  bindClick('btnMultiPlay', () => { unlockAudio(); showHomeToast('<b>멀티 플레이</b> · 곧 오픈!'); });
  bindClick('btnOpenShop', () => { unlockAudio(); openShop(); });
  bindClick('btnOpenTuning', () => { unlockAudio(); openTuning(); });
  bindClick('homeGarage', () => { unlockAudio(); openShop(garage.getShowcaseDef().cat); });
  bindClick('qrGarage', () => { unlockAudio(); openShop(garage.getShowcaseDef().cat); });
  bindClick('qrShop', () => { unlockAudio(); openShop(); });
  bindClick('qrTuning', () => { unlockAudio(); openTuning(); });
  bindClick('qrRanking', () => { unlockAudio(); showHomeToast('<b>RANKING</b> · 곧 오픈!'); });
  bindClick('carPrev', () => stepShowcase(-1));
  bindClick('carNext', () => stepShowcase(1));
  bindClick('homeMute', () => { unlockAudio(); toggleMute(); });
  bindClick('homeSettings', () => openSettings());
  bindClick('setSound', () => { unlockAudio(); toggleMute(); });
  bindClick('setTouch', () => cycleTouchSetting());
  bindClick('setClose', () => closeSettings());
  $('settings').addEventListener('click', (e) => { if (e.target === $('settings')) closeSettings(); });
  bindClick('titleHome', () => { unlockAudio(); setupHome(); });

  // ---- shop / garage drawer ----
  bindClick('shopClose', () => closeShop());
  $('shop').addEventListener('click', (e) => { if (e.target === $('shop')) closeShop(); });
  document.querySelectorAll('#shopTabs .stab').forEach((b) => {
    b.addEventListener('click', () => { ui.shopTab = b.dataset.stab; renderShop(); syncShowroomToGarage(); unlockAudio(); });
  });
  $('shopList').addEventListener('click', (e) => {
    unlockAudio();
    const btn = e.target.closest('button[data-act]');
    const card = e.target.closest('.car-card');
    if (btn) {
      const id = btn.dataset.car;
      if (btn.dataset.act === 'buy') {
        const res = garage.buyCar(id);
        if (res.ok) {
          showHomeToast(`<b>${res.car.name}</b> 구매 완료! · -${garage.formatCR(res.spent)} CR`);
          if (audio && audio.lapBeep) audio.lapBeep();
          if (showroom) showroom.setCar(garage.getAppearance(id));
        } else if (res.reason === 'cr') {
          showHomeToast(`CR이 부족합니다 · ${garage.formatCR(res.need)} CR 더 필요`);
        }
      } else if (btn.dataset.act === 'equip') {
        const res = garage.equipCar(id);
        if (res.ok) {
          if (showroom) showroom.setCar(garage.getAppearance(id));
          showHomeToast(`<b>${res.car.name}</b> 장착 완료!`);
        }
      }
      return;
    }
    if (card) {
      const id = card.dataset.card;
      if (garage.isOwned(id)) {
        garage.equipCar(id);
        if (showroom) showroom.setCar(garage.getAppearance(id));
      } else if (showroom) {
        showroom.setCar(garage.getAppearance(id)); // preview an unowned car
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
  $('pauseQuit').addEventListener('click', () => { $('pause').classList.add('hidden'); audio.engineOn(true); setupTitle(); });
  $('pauseHome').addEventListener('click', () => { $('pause').classList.add('hidden'); audio.engineOn(true); setupHome(); });
  $('resRetry').addEventListener('click', () => { if (R) { $('results').classList.add('hidden'); setPaused(false); resetRace(R); state.paused = false; applyTouchUI(); } });
  $('resQuit').addEventListener('click', () => { $('results').classList.add('hidden'); setupTitle(); });
  $('resHome').addEventListener('click', () => { $('results').classList.add('hidden'); setupHome(); });

  // first-gesture audio unlock (sync on every plausible gesture, incl. iOS touchstart/touchend/click)
  if (audio) audio.attachGestureUnlock(window);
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
    }
  });
  window.addEventListener('resize', onResize);
  window.addEventListener('orientationchange', () => { setTimeout(() => { onResize(); handleRotateLock(); }, 120); });
  if (rotateMq.addEventListener) rotateMq.addEventListener('change', handleRotateLock);
  else if (rotateMq.addListener) rotateMq.addListener(handleRotateLock);
  bindTouchButtons();
}

function boot() {
  initGL();
  detectEnv();
  bindUI();
  onResize();
  setupHome();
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
          steer: p.steer, vLong: p.vLong, vLat: p.vLat, pitch: 0,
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
          garage: { cr: garage.getCR(), gem: garage.getGEM(), showcase: garage.getShowcaseId(), equipped: { ...garage.getState().equipped }, owned: garage.ownedIds() },
        };
      }
      return {
        screen: state.screen, mode: curMode, touchUI: wantsTouchUI(), kbActive: document.body.classList.contains('kb-active'), touchCapable,
        showroom: showroom ? showroom.getState() : null,
        garage: { cr: garage.getCR(), gem: garage.getGEM(), showcase: garage.getShowcaseId(), equipped: { ...garage.getState().equipped }, owned: garage.ownedIds() },
        shopOpen: !$('shop').classList.contains('hidden'), tuningOpen: !$('tuning').classList.contains('hidden'),
      };
    },
    startMode, setupTitle, setupHome, records, garage,
    openShop, closeShop, openTuning, closeTuning, closeDrawers, stepShowcase,
    showroomState: () => (showroom ? showroom.getState() : null),
    qa: {
      finishNow() {
        if (!R || R.phase !== 'race') return false;
        R.lapTimes = [24.512, 23.871, 23.409];
        R.raceTime = 71.792; R.lapStart = R.raceTime;
        R.player.bankedScore = R.mode === 'drift' ? 12480 : 3200;
        R.player.pendingScore = 0; R.player.chainTime = 0;
        R.player.bestCombo = R.mode === 'drift' ? 5 : 2;
        if (!R.player.topKmh) R.player.topKmh = 280;
        finishRace(R);
        return true;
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
