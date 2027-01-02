// APEX RACING — main game loop, physics, AI, HUD, input
import * as THREE from '../vendor/three.module.min.js';
import { TRACK_DEFS, buildTrack, DEFAULT_MAP } from './tracks.js?v=34';
import { buildWorld } from './world.js?v=34';
import { buildCar, buildAnyCar, buildAILodPack, buildRealAIPack, buildRealF1AIPack, disposeCarModel, initCarEnvironment, getCarEnvMap } from './car.js?v=34';
import { MODEL_DB, MODEL_KEYS } from './modeldb.js?v=34';
import { getModelStats, preloadModel, prefetchModelBytes, RIG_REPORT, auditCarGeometry } from './models.js?v=34';
import { RaceAudio } from './audio.js?v=34';
import { clamp, lerp, damp, wrapAngle, wrapDelta, mod, fmtTime, makeCanvas, makeGlowCanvas, smoothstep , IS_IOS, IS_LOW_MEM } from './util.js?v=34';
import * as garage from './garage.js?v=34';
import { createShowroom } from './showroom.js?v=34';
import { BgmPlayer } from './bgm.js?v=34';
import * as cloud from './cloud.js?v=34';
import * as mp from './multiplayer.js?v=34';
import * as admin from './admin.js?v=34';
import * as mail from './mail.js?v=34';
import * as career from './career.js?v=34';
import * as pad from './pad.js?v=34';
import * as presence from './presence.js?v=34';
import { buildProps } from './props.js?v=34';
import { initIconSweep } from './icons.js?v=34';
import { createPost27 } from './post27.js?v=34';
import { createVfx27 } from './vfx27.js?v=34';
import { resolveDiscipline, buildVehiclePhysicsProfile, downforceFactor, counterSteerHeld, nearMissGain, airBonusFor, AI_ARCHETYPES, aiArchetypePlan, rubberBandFactor, VEHICLE_PHYSICS_PROFILES, PHYSICS_VERSION } from './physics29.js?v=34';

const $ = (id) => document.getElementById(id);
const IS_AUTOMATED = (typeof navigator !== 'undefined') && navigator.webdriver === true;

// ---------------------------------------------------------------------------
// Mode configuration
// ---------------------------------------------------------------------------
const MODES = {
  drift: {
    key: 'drift', title: 'RALLY', sub: 'NIGHT PASS', carKind: 'drift', map: 'touge',
    carColor: 0xff8a1e, carAccent: 0x111318, gauge: 'boost', laps: 3, defaultCam: 'chase',
    fovBase: 60, fovRange: 26, chaseFov: 62,
    camBumper: { h: 0.56, z: 1.72 },
    camHood: { h: 1.02, z: 0.50, lookY: 0.68 },
    camChase: { h: 2.36, dist: 5.10, lookAhead: 6.4 },   // v19 (#22245) — raised chase: see the track, corners & rivals OVER the roof
    camFar: { h: 3.5, dist: 9.2, lookAhead: 6.2 },
    phys: {
      maxSpeed: 62, boostMul: 1.14, boostAccel: 1.7, accel: 15, brake: 26, revMax: 13,
      grip: 8.5, driftGrip: 1.45, steerRate: 2.55, steerFalloff: 0.024, driftYawMul: 1.42,
      alignDrift: 1.05, alignGrip: 3.6, driftMinSpeed: 7, gearCount: 6, driftScrub: 0.5,
      boostDrain: 0.24, gaugeStart: 0.42, gaugeRegen: 0.03, driftGaugeRate: 0.085,
    },
    // direct DRIFT mode stays solo (count 0); season stages set their own aiCount
    ai: {
      count: 7, aLat: 28, brake: 19, vmax: 58, accel: 12.5, lineAmount: 0.85, drsMul: 1.0,
      colors: [0xf2f4f6, 0xd81f2a, 0x1f5fd6, 0xf2c21b, 0xbfc6cf, 0xf06a1a, 0x0f6a46], accents: [0x101318, 0x101318, 0x101318, 0x101318, 0x101318, 0x101318, 0x101318],   // v17 realistic paints
      names: ['KAGE', 'RONIN', 'ONYX', 'VEGA', 'ORION', 'KITE', 'NEON'],
    },
  },
  f1: {
    key: 'f1', title: 'F1', sub: 'GRAND PRIX', carKind: 'f1', map: 'apexgp',
    carColor: 0xd81f2a, carAccent: 0xf2f4f8, gauge: 'drs', laps: 3, defaultCam: 'chase',
    fovBase: 58, fovRange: 30, chaseFov: 60,
    camBumper: { h: 0.62, z: 1.9 },
    camHood: { h: 1.30, z: -0.78, lookY: 0.92 },
    camChase: { h: 2.18, dist: 5.30, lookAhead: 7.0 },   // v19 (#22245) — raised chase: see the track, corners & rivals OVER the roof
    camFar: { h: 3.2, dist: 9.0, lookAhead: 6.4 },
    phys: {
      maxSpeed: 95, boostMul: 1.10, boostAccel: 1.75, accel: 23, brake: 34, revMax: 14,
      grip: 16, driftGrip: 5.5, steerRate: 2.75, steerFalloff: 0.022, driftYawMul: 1.16,
      alignDrift: 2.2, alignGrip: 5.5, driftMinSpeed: 9, gearCount: 8, driftScrub: 0.4,
      boostDrain: 0.16, gaugeStart: 1.0, gaugeRegen: 0.10, driftGaugeRate: 0.03,
    },
    ai: {
      count: 7, aLat: 46, brake: 25, vmax: 87, accel: 15.5, lineAmount: 0.85, drsMul: 1.085,
      colors: [0x1f5fd6, 0xf2f4f6, 0x0f6a46, 0xd81f2a, 0x6c7480, 0xbfc6cf, 0xf2c21b], accents: [0x101318, 0x101318, 0x101318, 0x101318, 0x101318, 0x101318, 0x101318],   // v17 realistic paints
      names: ['VEGA', 'ORION', 'KITE', 'NOVA', 'APEX', 'RIVET', 'ECHO'],
    },
  },
  street: {
    key: 'street', title: 'STREET', sub: 'DUSK RING', carKind: 'coupe', map: 'rain',
    carColor: 0x1fb9dd, carAccent: 0x0f1320, gauge: 'boost', laps: 3, defaultCam: 'chase',
    fovBase: 60, fovRange: 26, chaseFov: 62,
    camBumper: { h: 0.56, z: 1.75 },
    camHood: { h: 1.0, z: 0.45, lookY: 0.70 },
    camChase: { h: 2.32, dist: 5.05, lookAhead: 6.4 },   // v19 (#22245) — raised chase: see the track, corners & rivals OVER the roof
    camFar: { h: 3.4, dist: 9.2, lookAhead: 6.2 },
    phys: {
      maxSpeed: 70, boostMul: 1.12, boostAccel: 1.7, accel: 17, brake: 29, revMax: 13,
      grip: 10.5, driftGrip: 2.9, steerRate: 2.6, steerFalloff: 0.023, driftYawMul: 1.28,
      alignDrift: 1.6, alignGrip: 4.4, driftMinSpeed: 8, gearCount: 6, driftScrub: 0.45,
      boostDrain: 0.26, gaugeStart: 0.5, gaugeRegen: 0.05, driftGaugeRate: 0.06,
    },
    ai: {
      count: 7, aLat: 35, brake: 22, vmax: 64.5, accel: 13.5, lineAmount: 0.8, drsMul: 1.0,
      colors: [0xd81f2a, 0xf2c21b, 0x1f5fd6, 0xbfc6cf, 0xf06a1a, 0xf2f4f6, 0x0f6a46], accents: [0x101318, 0x101318, 0x101318, 0x101318, 0x101318, 0x101318, 0x101318],   // v17 realistic paints
      names: ['NOVA', 'RIVET', 'ECHO', 'KAGE', 'VOLT', 'LUMEN', 'ONYX'],
    },
  },
};

const DEFAULT_CAR_STATS = { topSpeed: 1, accel: 1, grip: 1, boostPower: 1, brake: 1, rev: 1, steer: 1, boostDrain: 1, gaugeRegen: 1, pr: 0 };

// ---------------------------------------------------------------------------
// Globals
// ---------------------------------------------------------------------------
let renderer, scene, camera, clockLast = 0;
let world = null, track = null, curMode = null;
let post27 = null;          // v27 — HDR post pipeline (bloom / ACES / radial blur / CA / speed lines) — off on 절전 tier
let vfx27 = null;           // v27 — pooled VFX (tyre smoke, F1 sparks, brake glow, backfire, headlight cones, flare)
let frameN27 = 0;           // v27 — rendered frame counter (QA freshness checks)
const TUNNEL27 = { rain: [[0.66, 96]], touge: [[0.58, 72]] };   // same ranges as the v14 world tunnels (eye adaptation)
let playerCar = null, aiCars = [];
let aiLodPack = null;   // v14 — 7-rival instanced low-poly LOD pack (8 draw calls total)
let showroom = null; // 3D showroom (home / garage / tuning backdrop)
let R = null; // active race state
let demo = null; // title attract state
let attractReady = false;
let audio = null;
const APP_VERSION = 34; // v30 SPRINT — F1 GRAND PRIX golden-hour readability (mid-gray tarmac albedo, wider crisp edge lines, racing-line sheen, bright kerbs, warm ground bounce/hemi lift, golden env map, lit grandstand shells) + discipline gimmick feedback (STREET near-miss wind-rush SFX + cyan sparks · RALLY counter-steer charge pulse/ticks/sparks · F1 DRS zone entry cyan→magenta mini flash); v29 physics/AI, v27 HDR/VFX, controls·pad·multiplayer·audio 100% preserved.
let bgm = null; // 27-track BGM player (home / race / finish playlists)
let qaFreezeRender = false; // QA hook: freeze rendering only (logic keeps running) for multi-page screenshots
let qaHoldLogic = false;    // v29 QA hook: detach the rAF race update so qa.sim() can step the simulation deterministically
let qaInput = null;         // v29 QA hook: explicit input override for deterministic physics sims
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
// v10 runtime state
let pickups = null;            // { group, list } nitro bottle pickups for the active track
let propSys = null;            // v11 CC0 breakable roadside props
let onlineCount = 0;
let skidSys = null;            // persistent fading rubber skid marks
let qaCaptureResolve = null;   // QA: resolves with a JPEG data URL on the next rendered frame
let qaCanvasResolve = null;    // v27 QA: resolves with a PNG data URL of the raw WebGL canvas right after the next rendered frame
let cineLights = null;         // finish-cinematic hero key/rim lights
let infectionGateGroup = null; // v14 ☣ infection gates
let infectionAuraTex = null, playerInfectionAura = null;
let tutCoinSys = null;         // v14 🎓 tutorial glowing CR coins (max 10,000 CR)
const TUT_COIN_N = 50, TUT_COIN_VAL = 200;   // 50 × 200 = exactly 10,000 CR hard cap
const TUT_STEPS = [
  { key: 'steer', icon: '◀ ▶', txt: '좌우 버튼을 슬라이드해서 조향하세요!' },
  { key: 'drift', icon: 'DRIFT', txt: 'DRIFT 버튼을 눌러 드리프트! (니트로는 즉시 꺼져요)' },
  { key: 'boost', icon: '⚡', txt: 'BOOST 버튼으로 니트로 가속!' },
  { key: 'jump', icon: '⤴', txt: '점프대에서 AIR TIME을 즐겨 보세요!' },
];
const INTRO_SEC = 5.0;         // 5-second no-skip map highlight flyover
const CD_SEC = 3.0;            // 3 · 2 · 1 · GO!
const ctrl = { mode: 'buttons', wheelSteer: 0, gyroSteer: 0, gyroReady: false, wheelAngle: 0 };
try { const cm = localStorage.getItem('apex.controls.mode'); if (cm === 'buttons' || cm === 'wheel' || cm === 'gyro') ctrl.mode = cm; } catch (e) {}
const CTRL_LABEL = { buttons: 'BTN', wheel: 'WHEEL', gyro: 'TILT' };
const CTRL_KO = { buttons: '방향키 버튼', wheel: '가상 핸들', gyro: '기울이기 자이로' };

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
// v13 — one-tap BOOST toggle + tap-to-engage DRIFT latch (arcade controls)
const tapPulse = { boost: false, drift: false };
const driveLatch = { boost: false, drift: false, driftGrace: 0, prevBoost: false, prevDrift: false };
let touchCapable = false, kbMode = false, touchUserToggle = null; // null = auto, false = forced off, true = forced on

// v26.2: also treat portrait phones (≤480px wide, ≤960px tall) as phone-sized so the touch HUD shows there too
const isPhoneSized = () => (window.innerWidth < 960 && window.innerHeight < 520) || (window.innerWidth <= 480 && window.innerHeight <= 960);

function refreshTouchState() {
  for (const k of Object.keys(touchState)) touchState[k] = false;
  for (const k of activePointers.values()) if (k in touchState) touchState[k] = true;
  document.body.classList.toggle('steer-left', !!touchState.left);
  document.body.classList.toggle('steer-right', !!touchState.right);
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
  const touchEl = $('touch');
  if (touchEl) {
    touchEl.classList.toggle('hidden', !(show && racing));
    touchEl.dataset.ctrl = ctrl.mode;
    const isButtons = ctrl.mode === 'buttons';
    const isWheel = ctrl.mode === 'wheel';
    const isGyro = ctrl.mode === 'gyro';
    const ww = $('wheelWrap'); if (ww) ww.classList.toggle('hidden', !isWheel);
    const gw = $('gyroWrap'); if (gw) gw.classList.toggle('hidden', !isGyro);
    const tl = touchEl.querySelector('.t-left'); if (tl) tl.classList.toggle('hidden', !isButtons);
  }
  const tt = $('btnTouchToggle'); if (tt) tt.classList.toggle('off', !show);
  const bc = $('btnCtrlMode'); if (bc) bc.textContent = CTRL_LABEL[ctrl.mode] || 'BTN';
  const pc = $('pauseCtrl'); if (pc) pc.textContent = `조작 방식 · ${CTRL_KO[ctrl.mode]}`;
  document.querySelectorAll('#setCtrl .seg-btn').forEach((b) => b.classList.toggle('on', b.dataset.ctrl === ctrl.mode));
  try { applyTouchLayout(); } catch (e) {}
}

// ---------------------------------------------------------------------------
// v15 — TOUCH CONTROL LAYOUT CUSTOMIZER (drag · resize 0.7×–1.4× · opacity · reset · localStorage)
// ---------------------------------------------------------------------------
const TOUCH_LAYOUT_KEY = 'apex.touchLayout.v1';
const TC_KEYS = ['left', 'right', 'brake', 'drift', 'boost'];
const TC_DEFAULT_POS = {
  left: { x: 0.09, y: 0.74 }, right: { x: 0.235, y: 0.74 },
  brake: { x: 0.885, y: 0.60 }, drift: { x: 0.74, y: 0.58 }, boost: { x: 0.635, y: 0.70 },
};
// v20 (#22440) — PER-BUTTON individual size: every button has its own saved scale (scales[k]); legacy global scale still supported
const TC_LABEL = { left: '◀ 왼쪽', right: '▶ 오른쪽', brake: 'BRAKE', drift: 'DRIFT', boost: 'NITRO' };
const tcDefaultScales = () => ({ left: 1, right: 1, brake: 1, drift: 1, boost: 1 });
let touchLayout = { pos: null, scale: 1, opacity: 1, scales: null };
(function loadTouchLayout() {
  try {
    const raw = JSON.parse(localStorage.getItem(TOUCH_LAYOUT_KEY) || 'null');
    if (raw && typeof raw === 'object') {
      touchLayout.scale = clamp(Number(raw.scale) || 1, 0.7, 1.4);
      touchLayout.opacity = clamp(Number(raw.opacity) || 1, 0.3, 1);
      const sc0 = clamp(Number(raw.scale) || 1, 0.7, 1.4);
      touchLayout.scales = tcDefaultScales();
      for (const k of TC_KEYS) touchLayout.scales[k] = raw.scales && isFinite(raw.scales[k]) ? clamp(Number(raw.scales[k]), 0.6, 1.6) : sc0;
      if (raw.pos && typeof raw.pos === 'object' && TC_KEYS.every((k) => raw.pos[k] && isFinite(raw.pos[k].x) && isFinite(raw.pos[k].y))) {
        touchLayout.pos = {};
        for (const k of TC_KEYS) touchLayout.pos[k] = { x: clamp(Number(raw.pos[k].x) || 0, 0.02, 0.98), y: clamp(Number(raw.pos[k].y) || 0, 0.02, 0.98) };
      }
    }
  } catch (e) {}
})();
function saveTouchLayout() { try { localStorage.setItem(TOUCH_LAYOUT_KEY, JSON.stringify(touchLayout)); } catch (e) {} }
function applyTouchLayout() {
  const touchEl = $('touch'); if (!touchEl) return;
  const btns = touchEl.querySelectorAll('.tbtn[data-k]');
  const hasPos = !!touchLayout.pos;
  // first clear translations & measure the natural layout rects
  const base = [];
  btns.forEach((b) => { b.style.translate = ''; b.style.scale = ''; b.style.opacity = ''; });
  btns.forEach((b) => { const r = b.getBoundingClientRect(); if (r.width > 0) base.push({ b, r }); });
  const W = window.innerWidth || 844, H = window.innerHeight || 390;
  for (const { b, r } of base) {
    const k = b.dataset.k; if (!TC_KEYS.includes(k)) continue;
    if (hasPos && touchLayout.pos && touchLayout.pos[k]) {
      const p = touchLayout.pos[k];
      const tx = clamp(p.x * W - (r.left + r.width / 2), -W * 0.45, W * 0.45);
      const ty = clamp(p.y * H - (r.top + r.height / 2), -H * 0.45, H * 0.45);
      b.style.translate = `${Math.round(tx)}px ${Math.round(ty)}px`;
    }
    const bsc = (touchLayout.scales && isFinite(touchLayout.scales[k])) ? touchLayout.scales[k] : touchLayout.scale;
    if (Math.abs(bsc - 1) > 0.001) b.style.scale = String(bsc);
    if (touchLayout.opacity < 0.999) b.style.opacity = String(touchLayout.opacity);
  }
}
let tcEditing = null;   // working copy while the customizer is open
function tcSelScale() { return (tcEditing && tcEditing.scales && isFinite(tcEditing.scales[tcEditing.sel])) ? tcEditing.scales[tcEditing.sel] : 1; }
function renderTouchCustomizer() {
  const stage = $('tcStage'); if (!stage || !tcEditing) return;
  stage.querySelectorAll('.tc-h[data-k]').forEach((h) => {
    const k = h.dataset.k; const p = tcEditing.pos[k] || TC_DEFAULT_POS[k];
    const scK = (tcEditing.scales && isFinite(tcEditing.scales[k])) ? tcEditing.scales[k] : tcEditing.scale;
    h.style.left = (p.x * 100).toFixed(2) + '%';
    h.style.top = (p.y * 100).toFixed(2) + '%';
    h.style.transform = `translate(-50%, -50%) scale(${scK})`;
    h.style.opacity = String(tcEditing.opacity);
    h.classList.toggle('tc-sel', tcEditing.sel === k);
  });
  // live mode: highlight the selected real button + show its name & own size in the bottom bar
  const touchEl = $('touch');
  if (touchEl) touchEl.querySelectorAll('.tbtn[data-k]').forEach((b) => b.classList.toggle('tc-sel', tcEditing.sel === b.dataset.k));
  const selName = TC_LABEL[tcEditing.sel] || tcEditing.sel;
  const sv = $('tcScaleVal'); if (sv) sv.textContent = `${selName} ${tcSelScale().toFixed(2)}×`;
  const lbl = $('tcScaleLbl'); if (lbl) lbl.textContent = `${selName} 크기`;
  const ov = $('tcOpacityVal'); if (ov) ov.textContent = Math.round(tcEditing.opacity * 100) + '%';
  const sc = $('tcScale'); if (sc) sc.value = String(Math.round(tcSelScale() * 100));
  const op = $('tcOpacity'); if (op) op.value = String(Math.round(tcEditing.opacity * 100));
  const hintSel = $('tcSelLabel'); if (hintSel) hintSel.textContent = `${selName} 선택됨 · 드래그로 위치 이동 · 슬라이더로 이 버튼만 크기 조절`;
}
function openTouchCustomizer() {
  const el = $('touchCustom'); if (!el) return;
  tcEditing = { scale: touchLayout.scale, opacity: touchLayout.opacity, pos: JSON.parse(JSON.stringify(touchLayout.pos || TC_DEFAULT_POS)), scales: Object.assign(tcDefaultScales(), touchLayout.scales || {}), sel: tcEditing && tcEditing.sel ? tcEditing.sel : 'drift' };
  document.body.classList.remove('tc-live');
  el.classList.remove('hidden');
  renderTouchCustomizer();
}
// v18 (#21555) — LIVE in-race Touch Button Customizer: opened from the Pause modal, full-screen directly over the frozen
// race canvas & real HUD (no scrim blur) so the player drags/resizes their ACTUAL on-screen buttons at 1:1 scale.
const liveTc = { active: false, backup: null };
function openLiveTouchCustomizer() {
  if (!R || state.screen !== 'race') { openTouchCustomizer(); return; }
  const el = $('touchCustom'); if (!el) return;
  liveTc.active = true;
  liveTc.backup = { scale: touchLayout.scale, opacity: touchLayout.opacity, pos: JSON.parse(JSON.stringify(touchLayout.pos || TC_DEFAULT_POS)), scales: Object.assign(tcDefaultScales(), touchLayout.scales || {}) };
  tcEditing = { scale: touchLayout.scale, opacity: touchLayout.opacity, pos: JSON.parse(JSON.stringify(touchLayout.pos || TC_DEFAULT_POS)), scales: Object.assign(tcDefaultScales(), touchLayout.scales || {}), sel: 'drift' };
  if (!state.paused) setPaused(true, false);
  $('pause').classList.add('hidden');
  document.body.classList.add('tc-live');
  el.classList.remove('hidden');
  // real HUD + real touch controls stay visible at 1:1 (no blur, no ghost mock)
  $('hud').classList.remove('hidden');
  $('touch').classList.remove('hidden');
  renderTouchCustomizer();
  applyLiveTcPreview();
}
function applyLiveTcPreview() {
  if (!liveTc.active || !tcEditing) return;
  // temporarily drive the real buttons with the working copy so drags / sliders are 1:1 live
  const real = touchLayout;
  touchLayout = { scale: tcEditing.scale, opacity: tcEditing.opacity, pos: tcEditing.pos, scales: tcEditing.scales };
  try { applyTouchLayout(); } catch (e) {}
  touchLayout = real;
  const tc = $('touch');
  if (tc) tc.classList.add('tc-editing');
  // v20: never remove the selected highlight (applyTouchLayout clears inline styles only — the class persists)
  if (tc) tc.querySelectorAll('.tbtn[data-k]').forEach((b) => b.classList.toggle('tc-sel', tcEditing.sel === b.dataset.k));
}
function closeLiveTouchCustomizer(save) {
  if (!liveTc.active) return;
  if (save && tcEditing) {
    touchLayout = { scale: 1, opacity: tcEditing.opacity, pos: JSON.parse(JSON.stringify(tcEditing.pos)), scales: Object.assign(tcDefaultScales(), tcEditing.scales) };
    for (const k of TC_KEYS) {
      touchLayout.pos[k] = { x: Math.round(touchLayout.pos[k].x * 1000) / 1000, y: Math.round(touchLayout.pos[k].y * 1000) / 1000 };
      touchLayout.scales[k] = Math.round(clamp(touchLayout.scales[k], 0.6, 1.6) * 100) / 100;
    }
    saveTouchLayout();
  } else if (liveTc.backup) {
    touchLayout = { scale: liveTc.backup.scale, opacity: liveTc.backup.opacity, pos: JSON.parse(JSON.stringify(liveTc.backup.pos)), scales: Object.assign(tcDefaultScales(), liveTc.backup.scales || {}) };
  }
  try { applyTouchLayout(); } catch (e) {}
  const tc = $('touch'); if (tc) { tc.classList.remove('tc-editing'); tc.querySelectorAll('.tbtn[data-k]').forEach((b) => b.classList.remove('tc-sel')); }
  liveTc.active = false; liveTc.backup = null; tcEditing = null;
  document.body.classList.remove('tc-live');
  const el = $('touchCustom'); if (el) el.classList.add('hidden');
  if (R && state.screen === 'race') { if ($('pause')) $('pause').classList.remove('hidden'); }   // back into the still-paused race (pause modal)
}
function closeTouchCustomizer() {
  if (liveTc.active) { closeLiveTouchCustomizer(false); return; }
  const el = $('touchCustom'); if (el) el.classList.add('hidden'); tcEditing = null;
}
function bindTouchCustomizer() {
  const open = $('setTouchCustom'); if (open) open.addEventListener('click', () => { if (audio) audio.unlock(); closeSettings(); openTouchCustomizer(); });
  const el = $('touchCustom'); if (!el) return;
  el.addEventListener('click', (e) => { if (e.target === el) closeTouchCustomizer(); });
  $('tcClose') && $('tcClose').addEventListener('click', () => closeTouchCustomizer());
  // (live mode: closeTouchCustomizer restores the backup & returns to the paused race)
  $('tcReset') && $('tcReset').addEventListener('click', () => {
    if (!tcEditing) return;
    tcEditing = { scale: 1, opacity: 1, pos: JSON.parse(JSON.stringify(TC_DEFAULT_POS)), scales: tcDefaultScales(), sel: tcEditing.sel || 'drift' };
    renderTouchCustomizer(); if (liveTc.active) applyLiveTcPreview();
  });
  $('tcSave') && $('tcSave').addEventListener('click', () => {
    if (!tcEditing) return;
    if (liveTc.active) { closeLiveTouchCustomizer(true); return; }   // v18: save & drop back into the paused race
    touchLayout = { scale: 1, opacity: tcEditing.opacity, pos: JSON.parse(JSON.stringify(tcEditing.pos)), scales: Object.assign(tcDefaultScales(), tcEditing.scales) };
    for (const k of TC_KEYS) { touchLayout.pos[k] = { x: Math.round(touchLayout.pos[k].x * 1000) / 1000, y: Math.round(touchLayout.pos[k].y * 1000) / 1000 }; touchLayout.scales[k] = Math.round(clamp(touchLayout.scales[k], 0.6, 1.6) * 100) / 100; }
    saveTouchLayout(); applyTouchLayout(); closeTouchCustomizer();
    showHomeToast('🎛 조작 버튼 배치를 저장했어요!');
  });
  // v18 (#21555) — Pause modal entry + drag the REAL on-screen touch buttons while tc-live is open
  const pOpen = $('pauseTouchCustom'); if (pOpen) pOpen.addEventListener('click', () => { if (audio) audio.unlock(); openLiveTouchCustomizer(); });
  {
    const tc = $('touch');
    if (tc) {
      let drag = null;
      const keys = ['left', 'right', 'brake', 'drift', 'boost'];
      tc.querySelectorAll('.tbtn[data-k]').forEach((b) => {
        b.addEventListener('pointerdown', (e) => {
          if (!liveTc.active || !tcEditing) return;
          const k = b.dataset.k; if (keys.indexOf(k) < 0) return;
          e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
          drag = { k, id: e.pointerId, el: b };
          try { b.setPointerCapture(e.pointerId); } catch (er) {}
          b.classList.add('tc-dragging');
          // v20 (#22440): tapping any button selects it — the slider then resizes ONLY this button
          if (tcEditing.sel !== k) { tcEditing.sel = k; renderTouchCustomizer(); }
          if (audio && audio.ui) audio.ui('tap');
        }, true);
        b.addEventListener('pointermove', (e) => {
          if (!liveTc.active || !tcEditing || !drag || drag.k !== b.dataset.k) return;
          e.preventDefault(); e.stopPropagation();
          const x = clamp(e.clientX / Math.max(1, window.innerWidth), 0.04, 0.96);
          const y = clamp(e.clientY / Math.max(1, window.innerHeight), 0.06, 0.94);
          tcEditing.pos[b.dataset.k] = { x, y };
          applyLiveTcPreview(); renderTouchCustomizer();
        }, true);
        const end = (e) => { if (drag && drag.k === b.dataset.k) { drag = null; b.classList.remove('tc-dragging'); try { if (e && e.pointerId != null) b.releasePointerCapture(e.pointerId); } catch (er) {} } };
        b.addEventListener('pointerup', end, true); b.addEventListener('pointercancel', end, true); b.addEventListener('lostpointercapture', end, true);
        b.addEventListener('click', (e) => { if (liveTc.active) { e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation(); } }, true);
      });
    }
  }
  $('tcScale') && $('tcScale').addEventListener('input', (e) => {
    if (!tcEditing) return;
    const v = clamp((Number(e.target.value) || 100) / 100, 0.6, 1.6);
    tcEditing.scales[tcEditing.sel || 'drift'] = v;
    renderTouchCustomizer(); if (liveTc.active) applyLiveTcPreview();
  });
  $('tcOpacity') && $('tcOpacity').addEventListener('input', (e) => { if (tcEditing) { tcEditing.opacity = clamp((Number(e.target.value) || 100) / 100, 0.3, 1); renderTouchCustomizer(); if (liveTc.active) applyLiveTcPreview(); } });
  // pointer drag on the mock handles
  const stage = $('tcStage');
  if (stage) {
    let drag = null;
    stage.querySelectorAll('.tc-h[data-k]').forEach((h) => {
      h.addEventListener('pointerdown', (e) => {
        if (!tcEditing) return;
        e.preventDefault(); e.stopPropagation();
        if (tcEditing.sel !== h.dataset.k) { tcEditing.sel = h.dataset.k; renderTouchCustomizer(); }
        drag = { k: h.dataset.k, id: e.pointerId };
        try { h.setPointerCapture(e.pointerId); } catch (er) {}
        h.classList.add('dragging');
      });
      h.addEventListener('pointermove', (e) => {
        if (!drag || drag.k !== h.dataset.k) return;
        const r = stage.getBoundingClientRect(); if (!r.width || !r.height) return;
        const x = clamp((e.clientX - r.left) / r.width, 0.04, 0.96);
        const y = clamp((e.clientY - r.top) / r.height, 0.06, 0.94);
        tcEditing.pos[h.dataset.k] = { x, y };
        h.style.left = (x * 100).toFixed(2) + '%'; h.style.top = (y * 100).toFixed(2) + '%';
      });
      const end = () => { if (drag && drag.k === h.dataset.k) { drag = null; h.classList.remove('dragging'); } };
      h.addEventListener('pointerup', end); h.addEventListener('pointercancel', end); h.addEventListener('lostpointercapture', end);
    });
  }
  window.addEventListener('resize', () => { try { applyTouchLayout(); } catch (e) {} });
}

function setKeyboardMode(on) {
  if (kbMode === on) return;
  kbMode = on;
  document.body.classList.toggle('kb-active', on);
  if (on && activePointers.size) { activePointers.clear(); document.querySelectorAll('.tbtn.pressed').forEach((b) => b.classList.remove('pressed')); refreshTouchState(); }
  applyTouchUI();
}

function readInput() {
  if (qaInput) return { ...qaInput };   // v29 QA: deterministic input override
  // optional APEX PAD smartphone controller (WebRTC / Firebase fallback) — merged only while connected
  const pi = pad.getInput();
  const L = keys.has('KeyA') || keys.has('ArrowLeft') || touchState.left;
  const Rt = keys.has('KeyD') || keys.has('ArrowRight') || touchState.right;
  // Auto-throttle: the car accelerates by itself after GO. Holding brake cuts throttle,
  // brakes hard, and once stopped keeps rolling into reverse until released.
  const down = keys.has('KeyS') || keys.has('ArrowDown') || touchState.brake || !!(pi && pi.brake);
  let steer = (Rt ? 1 : 0) - (L ? 1 : 0);
  if (steer === 0) {
    if (ctrl.mode === 'wheel' && Math.abs(ctrl.wheelSteer) > 0.02) steer = ctrl.wheelSteer;
    else if (ctrl.mode === 'gyro' && ctrl.gyroReady && Math.abs(ctrl.gyroSteer) > 0.03) steer = ctrl.gyroSteer;
  }
  if (pi && Math.abs(pi.steer) > 0.04) steer = pi.steer;
  const padBt = !!(pi && pi.boostTap), padDt = !!(pi && pi.driftTap);
  if (pi) { pi.boostTap = false; pi.driftTap = false; }
  return {
    steer,
    throttle: down ? 0 : 1,
    brake: down ? 1 : 0,
    drift: keys.has('Space') || touchState.drift || !!(pi && pi.drift),
    boost: keys.has('ShiftLeft') || keys.has('ShiftRight') || touchState.boost || !!(pi && pi.boost),
    padBt, padDt,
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
  if (code === 'ShiftLeft' || code === 'ShiftRight') tapPulse.boost = true;
  if (code === 'Space') tapPulse.drift = true;
  keys.add(code);
}

function onKeyUp(e) {
  keys.delete(e.code);
}

function bindTouchButtons() {
  // v14 — SLIDE-TO-STEER: one captured pointer zone across ◀ / ▶; drag thumb left↔right without lifting
  const zone = document.querySelector('#touch .t-left');
  const steerBtns = zone ? [...zone.querySelectorAll('.t-steer')] : [];
  const bL = steerBtns.find((b) => b.dataset.k === 'left'), bR = steerBtns.find((b) => b.dataset.k === 'right');
  const steerPts = new Map();
  const setSteerSide = (id, side) => {
    const prev = activePointers.get(id);
    if (prev === side) return;
    if (prev === 'left' || prev === 'right') { /* updated below */ }
    activePointers.set(id, side);
    // recompute pressed classes from live pointer map (supports multi-touch + slide)
    const hasL = [...activePointers.values()].includes('left'), hasR = [...activePointers.values()].includes('right');
    if (bL) { bL.classList.toggle('pressed', hasL); bL.classList.toggle('active', hasL); }
    if (bR) { bR.classList.toggle('pressed', hasR); bR.classList.toggle('active', hasR); }
    if (zone) { zone.classList.toggle('steering', hasL || hasR); zone.dataset.side = hasL ? 'left' : hasR ? 'right' : ''; }
    document.body.classList.toggle('steer-left', hasL); document.body.classList.toggle('steer-right', hasR);
    refreshTouchState();
  };
  const sideForX = (x) => {
    if (!bL || !bR) return 'left';
    const a = bL.getBoundingClientRect(), b = bR.getBoundingClientRect();
    const mid = (Math.min(a.left, b.left) + Math.max(a.right, b.right)) / 2;
    return x < mid ? 'left' : 'right';
  };
  if (zone) {
    zone.style.pointerEvents = 'auto';
    zone.addEventListener('pointerdown', (e) => {
      if (!e.target.closest('.t-steer')) return;
      e.preventDefault(); audio && audio.unlock();
      if (touchCapable) setKeyboardMode(false);
      try { zone.setPointerCapture(e.pointerId); } catch (err) {}
      steerPts.set(e.pointerId, { last: null });
      setSteerSide(e.pointerId, sideForX(e.clientX));
    });
    zone.addEventListener('pointermove', (e) => {
      if (!steerPts.has(e.pointerId)) return;
      // slide across the whole L/R zone — switches steer seamlessly without lifting
      setSteerSide(e.pointerId, sideForX(e.clientX));
    });
    const steerUp = (e) => {
      if (!steerPts.has(e.pointerId)) return;
      steerPts.delete(e.pointerId);
      activePointers.delete(e.pointerId);
      const hasL = [...activePointers.values()].includes('left'), hasR = [...activePointers.values()].includes('right');
      if (bL) { bL.classList.toggle('pressed', hasL); bL.classList.toggle('active', hasL); }
      if (bR) { bR.classList.toggle('pressed', hasR); bR.classList.toggle('active', hasR); }
      if (zone && !hasL && !hasR) { zone.classList.remove('steering'); zone.dataset.side = ''; }
      document.body.classList.toggle('steer-left', hasL); document.body.classList.toggle('steer-right', hasR);
      refreshTouchState();
    };
    zone.addEventListener('pointerup', steerUp);
    zone.addEventListener('pointercancel', steerUp);
    zone.addEventListener('lostpointercapture', steerUp);
    zone.addEventListener('contextmenu', (e) => e.preventDefault());
  }
  document.querySelectorAll('.tbtn:not(.t-steer)').forEach((btn) => {
    const k = btn.dataset.k;
    btn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      audio && audio.unlock();
      if (touchCapable) setKeyboardMode(false);
      try { btn.setPointerCapture(e.pointerId); } catch (err) {}
      activePointers.set(e.pointerId, k);
      if (k === 'boost') { tapPulse.boost = true; document.body.classList.add('boost-active'); }
      if (k === 'drift') { tapPulse.drift = true; document.body.classList.add('drift-active'); }
      btn.classList.add('pressed');
      refreshTouchState();
    });
    const up = (e) => {
      if (activePointers.get(e.pointerId) === k) {
        activePointers.delete(e.pointerId);
        btn.classList.remove('pressed');
        if (k === 'boost') document.body.classList.remove('boost-active');
        if (k === 'drift') document.body.classList.remove('drift-active');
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
function showHomeToast(html, ms) {
  const el = $('homeToast'); if (!el) return;
  el.innerHTML = html;
  el.classList.add('show');
  clearTimeout(homeToastTimeout);
  homeToastTimeout = setTimeout(() => el.classList.remove('show'), ms || 1600);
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
  document.querySelectorAll('#setCtrl .seg-btn').forEach((b) => b.classList.toggle('on', b.dataset.ctrl === ctrl.mode));
  const pc = $('pauseCtrl'); if (pc) pc.textContent = `조작 방식 · ${CTRL_KO[ctrl.mode]}`;
  const bc = $('btnCtrlMode'); if (bc) bc.textContent = CTRL_LABEL[ctrl.mode] || 'BTN';
  const xb = $('setXmas');
  if (xb) { const on = showroom ? showroom.getTheme() === 'christmas' : false; xb.textContent = `🎄 크리스마스 가라지 테마 · ${on ? 'ON' : 'OFF'}`; xb.classList.toggle('on', on); }
  const tutBtn = $('setTutorial'), tutSkip = $('setTutorialSkip');
  if (tutBtn || tutSkip) {
    const t = garage.getTutorial();
    if (tutBtn) tutBtn.textContent = t.paid ? '🎓 튜토리얼 다시 하기 (보상 수령 완료 · 연습 주행)' : t.completed ? '🎓 튜토리얼 다시 하기' : '🎓 첫 드라이빙 튜토리얼 시작';
    if (tutSkip) tutSkip.classList.toggle('hidden', !!(t.completed || t.paid));
  }
  const gfxBtn = $('setGfx'), gfxVal = $('setGfxVal');
  if (gfxVal) gfxVal.textContent = GFX_LABEL[gfxMode] || GFX_LABEL.auto;
  if (gfxBtn) gfxBtn.textContent = `그래픽: ${GFX_LABEL[gfxMode] || GFX_LABEL.auto}`;
  document.querySelectorAll('#setGfx .seg-btn').forEach((b) => b.classList.toggle('on', b.dataset.gfx === gfxMode));
}
function openSettings() {
  updateSettingsUI();
  refreshBgmUI();
  // v26.2: the settings sheet can be opened right from the finish cinematic (even though body.in-race hides it otherwise)
  const inCine = document.body.classList.contains('in-race') && R && R.phase === 'finished';
  document.body.classList.toggle('cine-settings-open', !!inCine);
  $('settings').classList.remove('hidden');
}
function closeSettings() {
  $('settings').classList.add('hidden');
  document.body.classList.remove('cine-settings-open');
  if (bgm && bgm.stopPreview) bgm.stopPreview();
  applyTouchUI();
  refreshBgmUI();
}
function cycleTouchSetting() {
  touchUserToggle = touchUserToggle === null ? true : touchUserToggle === true ? false : null;
  updateSettingsUI();
  applyTouchUI();
}

// ---- v10 control modes: Buttons / Steering Wheel / Tilt Gyro ----
function enableGyro(ask) {
  if (typeof window === 'undefined' || !('DeviceOrientationEvent' in window)) {
    showHomeToast('이 기기에서는 자이로 센서를 사용할 수 없어요'); return false;
  }
  const attach = () => {
    ctrl.gyroReady = true;
    window.addEventListener('deviceorientation', (ev) => {
      if (ctrl.mode !== 'gyro') return;
      let g = Number(ev.gamma) || 0;               // left/right tilt in landscape
      const beta = Number(ev.beta) || 0;
      if (Math.abs(window.orientation) === 90) g = (window.orientation === 90 ? -1 : 1) * (beta > 0 ? beta : beta);
      const dead = 2.5, span = 26;
      let v = (Math.abs(g) < dead) ? 0 : (g / span);
      ctrl.gyroSteer = Math.max(-1, Math.min(1, v));
    }, true);
    return true;
  };
  const DOE = window.DeviceOrientationEvent;
  if (ask && DOE && typeof DOE.requestPermission === 'function') {
    return DOE.requestPermission().then((st) => {
      if (st === 'granted') return attach();
      showHomeToast('자이로 권한이 필요해요 · 설정에서 허용해 주세요');
      return false;
    }).catch(() => false);
  }
  return attach();
}
function setCtrlMode(mode, silent) {
  if (!CTRL_LABEL[mode]) return;
  ctrl.mode = mode;
  try { localStorage.setItem('apex.controls.mode', mode); } catch (e) {}
  if (mode !== 'wheel') { ctrl.wheelSteer = 0; }
  if (mode === 'gyro') { enableGyro(true); }
  if (audio && audio.ui && !silent) audio.ui('switch');
  updateSettingsUI();
  applyTouchUI();
  const bc = $('btnCtrlMode'); if (bc) bc.textContent = CTRL_LABEL[mode] || 'BTN';
  if (state.screen === 'race' && R && R.phase !== 'finished' && !silent) showToast(`조작 방식 · ${CTRL_KO[mode]}`, '', '', 1.2);
}
function cycleCtrlMode() {
  const order = ['buttons', 'wheel', 'gyro'];
  setCtrlMode(order[(order.indexOf(ctrl.mode) + 1) % order.length]);
}
function setupSteerWheel() {
  const cv = $('steerWheel'); if (!cv) return;
  const ctx = cv.getContext('2d');
  const W = cv.width, H = cv.height;
  const draw = () => {
    ctx.clearRect(0, 0, W, H);
    const cx = W / 2, cy = H / 2, R = W * 0.42;
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(ctrl.wheelAngle);
    // rim
    ctx.lineWidth = 14; ctx.strokeStyle = 'rgba(150,180,220,0.28)'; ctx.beginPath(); ctx.arc(0, 0, R, 0, Math.PI * 2); ctx.stroke();
    ctx.lineWidth = 7; ctx.strokeStyle = ctrl.wheelAngle !== 0 ? '#2ad8ff' : 'rgba(220,236,255,0.85)'; ctx.beginPath(); ctx.arc(0, 0, R, -Math.PI * 0.75, Math.PI * 0.75); ctx.stroke();
    ctx.lineWidth = 7; ctx.beginPath(); ctx.arc(0, 0, R, Math.PI * 0.25, Math.PI * 0.75); ctx.stroke();
    // spokes
    ctx.strokeStyle = 'rgba(210,228,255,0.85)'; ctx.lineWidth = 9; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-R + 8, 0); ctx.lineTo(-R * 0.22, 0); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(R - 8, 0); ctx.lineTo(R * 0.22, 0); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, R * 0.2); ctx.lineTo(0, R - 6); ctx.stroke();
    // hub
    ctx.fillStyle = '#101622'; ctx.beginPath(); ctx.arc(0, 0, R * 0.25, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffb020'; ctx.font = 'italic 900 18px Rajdhani, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('///', 0, 1);
    ctx.restore();
    // top marker
    ctx.fillStyle = '#ffb020'; ctx.beginPath(); ctx.moveTo(cx, cy - R - 4); ctx.lineTo(cx - 8, cy - R - 16); ctx.lineTo(cx + 8, cy - R - 16); ctx.closePath(); ctx.fill();
  };
  let wheelDrag = null;
  const angleAt = (e) => {
    const rc = cv.getBoundingClientRect();
    const x = e.clientX - (rc.left + rc.width / 2), y = e.clientY - (rc.top + rc.height / 2);
    return Math.atan2(x, -y);     // 0 = top
  };
  cv.addEventListener('pointerdown', (e) => {
    e.preventDefault(); if (audio) audio.unlock();
    try { cv.setPointerCapture(e.pointerId); } catch (err) {}
    wheelDrag = { id: e.pointerId, a0: angleAt(e), base: ctrl.wheelAngle };
  });
  cv.addEventListener('pointermove', (e) => {
    if (!wheelDrag || e.pointerId !== wheelDrag.id) return;
    let da = angleAt(e) - wheelDrag.a0;
    while (da > Math.PI) da -= Math.PI * 2; while (da < -Math.PI) da += Math.PI * 2;
    ctrl.wheelAngle = Math.max(-1.9, Math.min(1.9, wheelDrag.base + da));
    ctrl.wheelSteer = Math.max(-1, Math.min(1, ctrl.wheelAngle / 1.35));
    draw();
  });
  const up = (e) => {
    if (!wheelDrag || e.pointerId !== wheelDrag.id) return;
    wheelDrag = null;
    const spring = () => {
      if (wheelDrag) return;
      ctrl.wheelAngle *= 0.72; ctrl.wheelSteer = Math.max(-1, Math.min(1, ctrl.wheelAngle / 1.35));
      draw();
      if (Math.abs(ctrl.wheelAngle) > 0.01) requestAnimationFrame(spring);
      else { ctrl.wheelAngle = 0; ctrl.wheelSteer = 0; draw(); }
    };
    spring();
  };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  cv.addEventListener('contextmenu', (e) => e.preventDefault());
  ctrl._drawWheel = draw;
  draw();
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
  refreshBgmUI();
}
// v26 — BGM now-playing bar (home) + settings BGM row / beat audition
function paintBgmMute(muted) {
  const el = $('bgmMute'); if (!el) return;
  el.classList.toggle('snd-on', !muted);
  el.classList.toggle('snd-off', muted);
  el.innerHTML = sndIconSVG(muted, 14);
  el.setAttribute('aria-label', muted ? '소리 켜기' : '소리 끄기');
  el.title = muted ? '소리 켜기 (M)' : '소리 끄기 (M)';
}
function refreshBgmUI() {
  paintBgmMute(audio ? audio.muted : false);
  const np = (bgm && bgm.nowPlaying) ? bgm.nowPlaying() : { tag: 'BGM', title: '—', n: 0, total: 0, beat: false, locked: false, preview: false };
  const title = (np && np.title) || '—';
  const bar = $('bgmBar');
  if (bar) {
    bar.classList.toggle('is-beat', !!np.beat);
    bar.classList.toggle('is-preview', !!np.preview);
    bar.classList.toggle('is-locked', !!np.locked);
  }
  const tg = $('bgmNowTag'); if (tg) tg.textContent = np.tag || 'BGM';
  const t = $('bgmNowTitle'); if (t) { t.textContent = title; t.title = title; }
  const cnt = $('bgmNowCount'); if (cnt) cnt.textContent = np.total ? `${String(np.n).padStart(2, '0')}/${String(np.total).padStart(2, '0')}` : '';
  const nx = $('bgmNext'); if (nx) { nx.disabled = !!np.locked; nx.title = np.locked ? '비트 루프 재생 중 (다음 곡 잠김)' : '다음 곡'; nx.setAttribute('aria-label', nx.title); }
  const sn = $('setBgmNow'); if (sn) sn.textContent = `${np.tag || 'BGM'} · ${title}`;
  const snx = $('setBgmNext'); if (snx) { snx.disabled = !!np.locked; snx.textContent = np.locked ? '비트 루프 중' : '다음 곡 ⏭'; }
  // v26.2 — FINISH BEAT list: 자동 매칭 + beat_01~10 (selected row · per-beat audition toggle)
  const listEl = $('setBeatList');
  if (listEl && bgm && bgm.getBeatList) {
    if (!listEl.dataset.filled) {
      const list = bgm.getBeatList();
      const auto = `<button class="sbb-item sbb-row sbb-auto" data-beat="0" type="button" role="radio" aria-checked="false">`
        + `<span class="sbb-idx">AUTO</span>`
        + `<span class="sbb-txt"><b>자동 매칭</b><small>보컬 짝꿍 곡 · 기본</small></span>`
        + `<span class="sbb-chk" aria-hidden="true">✓</span></button>`;
      listEl.innerHTML = auto + list.map((b) => `<div class="sbb-item" data-beat-row="${b.n}">`
        + `<button class="sbb-row" data-beat="${b.n}" type="button" role="radio" aria-checked="false">`
        + `<span class="sbb-idx">${String(b.n).padStart(2, '0')}</span>`
        + `<span class="sbb-txt"><b>${b.title}</b><small>${b.pair ? `RACE ${String(b.pair).padStart(2, '0')} 짝꿍` : '전용 비트'}</small></span>`
        + `<span class="sbb-chk" aria-hidden="true">✓</span></button>`
        + `<button class="sbb-pv" data-beat-pv="${b.n}" type="button" aria-label="${b.title} 미리듣기" title="미리듣기"><span class="pv-ico">▶</span></button>`
        + `</div>`).join('');
      listEl.dataset.filled = '1';
    }
    const dbg = bgm.getDebug ? bgm.getDebug() : {};
    const choice = bgm.getFinishBeatChoice ? bgm.getFinishBeatChoice() : 0;
    const pvIdx = (np && np.preview) ? (dbg.beatPreviewIdx || 0) : 0;
    listEl.querySelectorAll('[data-beat]').forEach((b) => {
      const on = Number(b.dataset.beat) === choice;
      b.classList.toggle('on', on);
      b.setAttribute('aria-checked', on ? 'true' : 'false');
    });
    listEl.querySelectorAll('[data-beat-pv]').forEach((b) => {
      const on = Number(b.dataset.beatPv) === pvIdx;
      b.classList.toggle('on', on);
      const ic = b.querySelector('.pv-ico'); if (ic) ic.textContent = on ? '■' : '▶';
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
      b.title = on ? '미리듣기 정지' : '미리듣기';
      b.setAttribute('aria-label', on ? '미리듣기 정지' : '미리듣기');
    });
    const nowEl = $('setBeatNow');
    if (nowEl) {
      const meta = choice > 0 ? bgm.getBeatList().find((b) => b.n === choice) : null;
      nowEl.textContent = meta ? `${String(choice).padStart(2, '0')} ${meta.title}` : '자동 매칭';
    }
    const box = $('setBeatBox');
    if (box) box.classList.toggle('is-cine', !!(bgm.getDebug && bgm.getDebug().mode === 'finish'));
  }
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
  // v11 iOS/iPadOS Jetsam (OOM) guard: default power profile, no MSAA, capped DPR (set in detectEnv/onResize), single renderer
  renderer = new THREE.WebGLRenderer({ canvas: glCanvas, antialias: true, powerPreference: 'high-performance', alpha: false, stencil: false });   // v17: MSAA ON everywhere (iPad too) — razor-sharp edges; FPS won via fewer draw calls, not blur
  try { renderer.capabilities.getMaxAnisotropy && (window.__maxAniso = renderer.capabilities.getMaxAnisotropy()); } catch (e) {}
  try { window.__glAttrs = renderer.getContext().getContextAttributes(); } catch (e) {}
  renderer.setClearColor(0x060810, 1);
  try {
    const _gl0 = renderer.getContext(); const _ext0 = _gl0.getExtension('WEBGL_debug_renderer_info');
    const _nm0 = _ext0 ? String(_gl0.getParameter(_ext0.UNMASKED_RENDERER_WEBGL) || '') : '';
    window.__softGL = /swiftshader|llvmpipe|software/i.test(_nm0);
    window.__maxAniso = (renderer.capabilities && renderer.capabilities.getMaxAnisotropy) ? renderer.capabilities.getMaxAnisotropy() : 4;
  } catch (e) {}
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  // v16 sharpness: filmic tone mapping + calibrated exposure so racing/cars look crisp & punchy (no milky wash)
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  initCarEnvironment(renderer);
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(60, 1, 0.1, 1500);
  camera.position.set(0, 3, -10);
  camLookCur.set(0, 1, 0);
  // v27 — AAA post-processing (HDR bloom / ACES / radial blur / CA) + pooled race VFX (safe no-op fallback if unsupported)
  try { post27 = createPost27(renderer, { mobile: IS_IOS || IS_LOW_MEM || isPhoneSized() || !!window.__softGL }); post27.setQuality(gfxTier); } catch (e) { post27 = null; }
  try { vfx27 = createVfx27(scene, camera, renderer, { mobile: IS_IOS || IS_LOW_MEM || isPhoneSized() }); vfx27.setQuality(gfxTier); } catch (e) { vfx27 = null; }
  fxCanvas = $('fx');
  fxCtx = fxCanvas.getContext('2d');
  // headlight pool shown in bumper view (the car mesh itself is hidden there)
  const poolCan = makeGlowCanvas(128, 'rgba(255,244,214,0.9)', 'rgba(255,236,190,0.3)', 0.45);   // v23: analytic (no iOS gradient dither speckle)
  const poolT = new THREE.CanvasTexture(poolCan);
  poolT.colorSpace = THREE.SRGBColorSpace;
  const poolG = new THREE.PlaneGeometry(1, 1); poolG.rotateX(-Math.PI / 2);
  bumperPool = new THREE.Mesh(poolG, new THREE.MeshBasicMaterial({ map: poolT, color: 0xffeecc, transparent: true, opacity: 0.32, depthWrite: false, blending: THREE.AdditiveBlending }));
  bumperPool.visible = false;
  bumperPool.frustumCulled = false;
  scene.add(bumperPool);
  audio = new RaceAudio();
  bgm = new BgmPlayer();
  bgm.attachRaceAudio(audio);
  bgm.setMuted(audio.muted);
  bgm.onChange = () => { try { refreshBgmUI(); } catch (e) {} };
  records.load();
  updateMuteButtons();
  // 3D showroom shares this single WebGLRenderer / canvas (one WebGL context for iOS Safari)
  try {
    showroom = createShowroom(renderer);
    showroom.resize(window.innerWidth, window.innerHeight);
    const gc = $('gl');
    if (gc) {
      gc.style.touchAction = 'none';
      // WebGL context loss recovery — v10.1: NEVER reload the page here (a reload sent iPad players back to the
      // main title mid-session). Three.js re-creates its GL state on restore and the next frame redraws the current screen.
      gc.addEventListener('webglcontextlost', (e) => {
        if (e && e.preventDefault) e.preventDefault();
        if (renderer && renderer.debug) renderer.debug.checkShaderErrors = false;
        window.__ctxLost = true;
      }, false);
      gc.addEventListener('webglcontextrestored', () => {
        window.__ctxLost = false;
        if (renderer && renderer.debug) renderer.debug.checkShaderErrors = false;
        try { if (showroom && typeof showroom.onContextRestored === 'function') showroom.onContextRestored(); } catch (e) {}
      }, false);
      // v12: single-finger / mouse drag orbits, two-finger pinch zooms (manual only in SHOP/GARAGE/TUNE)
      const gcPointers = new Map();
      let pinchDist = 0;
      const gcDist = () => { const p = [...gcPointers.values()]; return p.length >= 2 ? Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) : 0; };
      gc.addEventListener('pointerdown', (e) => {
        if (state.screen !== 'home' || !showroom) return;
        gcPointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (gcPointers.size === 1) { showroom.dragStart(e.clientX, e.clientY); }
        else if (gcPointers.size === 2) { if (showroom.dragEnd) showroom.dragEnd(); pinchDist = gcDist(); }
        try { gc.setPointerCapture(e.pointerId); } catch (err) {}
      });
      gc.addEventListener('pointermove', (e) => {
        if (state.screen !== 'home' || !showroom) return;
        if (gcPointers.has(e.pointerId)) gcPointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (gcPointers.size >= 2) {
          const d = gcDist();
          if (pinchDist > 0 && d > 0 && showroom.dragPinch) showroom.dragPinch(d / pinchDist);
          pinchDist = d;
          return;
        }
        showroom.dragMove(e.clientX, e.clientY);
      });
      const endDrag = (e) => {
        if (e && e.pointerId != null) gcPointers.delete(e.pointerId);
        pinchDist = 0;
        if (showroom) showroom.dragEnd();
      };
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

let maxDpr = 2.0;
let dpr = 1.5;
// v14 — adaptive performance optimizer + Settings 그래픽: 자동 / 고화질 / 절전(부드럽게)
const GFX_LABEL = { auto: '자동', high: '고화질', saver: '절전(부드럽게)' };
let gfxMode = 'auto';
let gfxTier = 'high';       // current dynamic tier: high | mid | low
let gfxAutoTier = 'high';
let gfxGoodWindows = 0, gfxBadWindows = 0, lowBatteryFlag = false, saveDataFlag = false;
try { const gm = localStorage.getItem('apex.gfx'); if (gm === 'auto' || gm === 'high' || gm === 'saver') gfxMode = gm; } catch (e) {}
function setGfxMode(m, silent) {
  if (!GFX_LABEL[m]) return;
  gfxMode = m; try { localStorage.setItem('apex.gfx', m); } catch (e) {}
  gfxAutoTier = 'high'; gfxTier = m === 'saver' ? 'low' : m === 'high' ? 'high' : 'high';
  gfxGoodWindows = 0; gfxBadWindows = 0;
  applyGfxTier();
  if (!silent) { updateSettingsUI(); showHomeToast(`그래픽: ${GFX_LABEL[m]}`); }
}
function applyGfxTier() {
  const tier = gfxMode === 'saver' ? 'low' : gfxMode === 'high' ? 'high' : gfxAutoTier;
  gfxTier = tier;
  // v17 SMART SHARPNESS vs FPS SPLIT: HOME/SHOP/GARAGE/TUNE/PRE-RACE → DPR up to 2.0 on every device · RACING → 1.6 iPad / 2.0 desktop, ALWAYS MSAA on.
  const inRaceNow = state.screen === 'race' && R && R.phase !== 'finished';
  const desktop = !(IS_IOS || touchCapable || isPhoneSized() || IS_LOW_MEM);
  const hiCap = inRaceNow ? (desktop ? 2.0 : 1.6) : 2.0;
  const cap = tier === 'low' ? 0.9 : tier === 'mid' ? 1.25 : hiCap;
  maxDpr = cap;
  dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
  if (renderer) {
    renderer.setPixelRatio(dpr);
    renderer.setSize(window.innerWidth, window.innerHeight, false);
  }
  document.body.dataset.gfx = tier;
  document.body.classList.toggle('gfx-low', tier === 'low');
  document.body.classList.toggle('gfx-mid', tier === 'mid');
  document.body.classList.toggle('low-power', tier === 'low');
  try { if (world && world.setQuality) world.setQuality(tier); } catch (e) {}
  try { if (post27) post27.setQuality(tier); } catch (e) {}
  try { if (vfx27) vfx27.setQuality(tier); } catch (e) {}   // v27 — 절전(low) → post/refl/volumetric OFF
  try { if (showroom && showroom.setQuality) showroom.setQuality(tier); } catch (e) {}
  fxDpr = Math.min(window.devicePixelRatio || 1, 1.0);
  if (fxCanvas) { fxCanvas.width = Math.round(window.innerWidth * fxDpr); fxCanvas.height = Math.round(window.innerHeight * fxDpr); }
  if (renderer) renderer.setPixelRatio(dpr);
}
function detectEnv() {
  touchCapable = (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) || (navigator.maxTouchPoints || 0) > 0 || 'ontouchstart' in window;
  saveDataFlag = !!(navigator.connection && navigator.connection.saveData);
  try {
    if (navigator.getBattery) navigator.getBattery().then((b) => {
      lowBatteryFlag = !!(b && !b.charging && b.level <= 0.22);
      if (b && b.addEventListener) b.addEventListener('levelchange', () => { lowBatteryFlag = !b.charging && b.level <= 0.22; });
    }).catch(() => {});
  } catch (e) {}
  const desktopInit = !(IS_IOS || touchCapable || isPhoneSized() || IS_LOW_MEM);
  maxDpr = 2.0;   // v17: showroom/menus render at full Retina 2.0× (racing 1.6× via applyGfxTier; saver/OOM tiers still lower)
  dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
  if (gfxMode === 'saver') gfxTier = 'low';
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
let perfDbg = { avgMs: 16.7, fps: 60, frames: 0, tier: 'high', windows: 0, minMs: 16.7, maxMs: 16.7 };
function adaptQuality(dt) {
  if (IS_AUTOMATED && !window.__apexForceAdapt) return;
  fpsAcc += dt; fpsFrames++; perfDbg.frames++;
  if (fpsAcc < 1.2) return;
  const avg = fpsAcc / fpsFrames;
  const avgMs = avg * 1000;
  perfDbg.avgMs = Math.round(avgMs * 10) / 10; perfDbg.fps = Math.round(1 / avg); perfDbg.windows++;
  perfDbg.tier = gfxTier; perfDbg.frames = perfDbg.frames;
  fpsAcc = 0; fpsFrames = 0;
  if (gfxMode === 'high') { if (gfxTier !== 'high') applyGfxTier(); return; }
  if (gfxMode === 'saver') { if (gfxTier !== 'low') applyGfxTier(); return; }
  // AUTO mode: dynamic quality scaler (low power mode / older iPads / save-data / battery saver)
  const slow = avgMs > 28 || saveDataFlag || lowBatteryFlag;
  const verySlow = avgMs > 48;
  if (slow) { gfxBadWindows++; gfxGoodWindows = 0; } else if (avgMs < 19.5) { gfxGoodWindows++; gfxBadWindows = 0; } else { gfxGoodWindows = 0; gfxBadWindows = 0; }
  let next = gfxAutoTier;
  if (verySlow || gfxBadWindows >= 2) {
    next = gfxAutoTier === 'high' ? 'mid' : 'low';
    gfxBadWindows = 0;
  }
  if (gfxGoodWindows >= 5 && gfxAutoTier !== 'high') {
    next = gfxAutoTier === 'low' ? 'mid' : 'high';
    gfxGoodWindows = 0;
  }
  if (next !== gfxAutoTier) { gfxAutoTier = next; applyGfxTier(); perfDbg.tier = gfxTier; }
  // fine DPR trim inside the tier when still slow
  if (avgMs > 38 && dpr > 0.65) {
    dpr = Math.max(0.65, dpr * 0.88);
    renderer.setPixelRatio(dpr); renderer.setSize(window.innerWidth, window.innerHeight, false);
  }
}

// ---------------------------------------------------------------------------
// Mode building
// ---------------------------------------------------------------------------
function buildMode(mode, opts = {}) {
  if (propSys) { try { propSys.dispose(); } catch (e) {} propSys = null; }
  if (world) { world.dispose(); world = null; }
  if (playerCar) { disposeCar(playerCar); playerCar = null; }
  for (const c of aiCars) disposeCar(c);
  aiCars = [];
  if (aiLodPack) { try { aiLodPack.dispose(); } catch (e) {} aiLodPack = null; }
  if (pickups) { scene.remove(pickups.group); disposeSceneGroup(pickups.group); pickups = null; }
  curMode = mode;
  const mapId = opts.mapId || MODES[mode].map || DEFAULT_MAP[mode] || 'touge';
  track = buildTrack(TRACK_DEFS[mapId] || TRACK_DEFS.touge);
  world = buildWorld(scene, track, mode, { theme: track.theme, renderer });
  try { propSys = buildProps(scene, track, mode, { onBreak: (item, power) => onPropBreak(item, power) }); } catch (e) { propSys = null; }
  const cfg = MODES[mode];
  const night = !['apexgp', 'canyon', 'touge_pass', 'coast_cliff', 'desert', 'racetrack', 'city', 'cherry'].includes(track.theme);
  // player car = chosen / equipped garage car (real .glb model, lazily loaded)
  const eqDef = opts.carDef || garage.getEquippedDef(mode) || bestOwnedAny() || garage.getCarDef(garage.STARTER_ID);
  const app = garage.getAppearance(eqDef.id);
  playerCar = buildAnyCar(app, { night, isPlayer: true, kind: cfg.carKind });
  playerCar.group.rotation.order = 'YXZ'; // yaw -> pitch (ramp / air) -> roll
  scene.add(playerCar.group);
  try { if (vfx27 && track) vfx27.attach(playerCar, track.theme, track, cfg.carKind); } catch (e) {}
  // v14 — AI rivals use ONE instanced ultra-low-poly LOD pack (8 draw calls · ~600 tris total).
  // Player car keeps its full real .glb hero model; zero heavy GLB clones for the 7-car grid.
  const wantAI = opts.noAI ? 0 : (opts.aiCount != null ? opts.aiCount : cfg.ai.count);
  if (wantAI > 0) {
    // v15 — EVERY race mode uses REAL .glb shared-geometry InstancedMesh AI packs (zero block/Minecraft cars!).
    // The placeholder box pack is drawn only for the few frames while the real GLBs stream in, then swapped out.
    const lowMem = IS_IOS || IS_LOW_MEM || gfxTier === 'low';
    const variantCount = lowMem ? 2 : 4;
    aiLodPack = buildAILodPack(cfg.carKind, wantAI, cfg.ai.colors, { night, variantCount });
    scene.add(aiLodPack.group);
    if (!lowMem) aiLodPack.group.visible = false;   // capable devices: never show placeholder boxes — real GLB pack swaps in silently
    for (let i = 0; i < wantAI; i++) aiCars.push(makeAICarProxy(i, cfg.carKind));
    const placeholder = aiLodPack;
    const allIdx = Array.from({ length: wantAI }, (_, i) => i);
    const splitN = (n) => Array.from({ length: n }, (_, k) => ({ slots: allIdx.filter((i) => i % n === k) }));
    let gridDefs;
    if (cfg.carKind === 'f1') {
      // v20: full 6-car F1 rival roster (classic trio + new Mercedes / Aston / Alpine LODs — wheels kept 100% clean)
      const keys = lowMem ? ['f1_rb19_lod', 'f1_mcl60_lod', 'f1_mercedes_2023_lod']
        : ['f1_rb19_lod', 'f1_mcl60_lod', 'f1_sf23_lod', 'f1_mercedes_2023_lod', 'f1_aston_amr23_lod', 'f1_alpine_a523_lod'];
      const s = splitN(keys.length);
      gridDefs = keys.map((key, k) => ({ key, slots: s[k].slots })).filter((g) => g.slots.length);
    } else if (cfg.carKind === 'drift') {
      // v20: modern rally rivals — Yaris WRC · Puma Rally1 · Fiesta WRC · Polo R WRC · Sport Quattro · Revuelto
      const keys = lowMem ? ['rally_vw_polo_r_lod', 'rally_ford_fiesta_wrc_lod', 'audi_sport_quattro_lod']
        : ['toyota_yaris_wrc_lod', 'rally_ford_puma_rally1_lod', 'rally_ford_fiesta_wrc_lod', 'rally_vw_polo_r_lod', 'audi_sport_quattro_lod', 'lamborghini_revuelto_lod'];
      const s = splitN(keys.length);
      gridDefs = keys.map((key, k) => ({ key, slots: s[k].slots })).filter((g) => g.slots.length);
    } else {
      const keys = lowMem ? ['lamborghini_revuelto_lod', 'bugatti_bolide_lod', 'audi_r8_lod']
        : ['lamborghini_revuelto_lod', 'bugatti_bolide_lod', 'audi_r8_lod', 'kia_stinger_lod', 'aston_vantage_gt3_lod'];
      const s = splitN(keys.length);
      gridDefs = keys.map((key, k) => ({ key, slots: s[k].slots })).filter((g) => g.slots.length);
    }
    Promise.all(gridDefs.map((g) => buildRealAIPack(g.key, g.slots.length, cfg.ai.colors, { night, light: lowMem, slots: g.slots })))
      .then((packs) => {
        if (aiLodPack !== placeholder) { for (const p of packs) { try { p.dispose(); } catch (e) {} } return; }
        const comp = makeRealAIGridPack(packs, wantAI);
        try { scene.remove(placeholder.group); placeholder.dispose(); } catch (e) {}
        aiLodPack = comp; scene.add(comp.group);
        if (R && R.ai) syncAILodPack(R);
      }).catch(() => {});
  }
  buildPickups(track, mode);
  initSkid();
  ensureCineLights();
  document.body.dataset.mode = mode;
  document.body.dataset.gauge = cfg.gauge;
  document.body.dataset.map = track.id;
  refreshTitleRecords();
  ensureSmokePool();
  ensureSparkPool();
}
// v15 — composite pack that combines several real-GLB model packs into one mixed 7-car AI grid.
function makeRealAIGridPack(packs, count) {
  const group = new THREE.Group();
  const owner = new Array(count).fill(null);
  for (const p of packs || []) { if (p && p.group) group.add(p.group); }
  // map global index → pack by probing with a no-op setCar? packs expose variantCounts + slots via closure;
  // game.js passes packs in slot order, so we track ranges by asking each pack which indices it accepts.
  return {
    group, isLodPack: true, isRealPack: true, variants: packs.length, variantCounts: packs.map((p) => p.variantCounts[0]),
    modelKeys: packs.map((p) => p.modelKey), tris: packs.reduce((a, p) => a + (p.tris || 0), 0),
    setCar(i, c) {
      for (const p of packs) {
        // each real pack ignores indices outside its slots
        const before = p._lastSet; p._lastSet = -1; p.setCar(i, c);
        if (p._lastSet === i) break;
      }
    },
    finish() { for (const p of packs) { try { p.finish(); } catch (e) {} } },
    dispose() { for (const p of packs) { try { p.dispose(); } catch (e) {} } if (group.parent) group.parent.remove(group); },
  };
}
function makeAICarProxy(i, kind) {
  const pos = { x: 0, y: 0, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; } };
  const rot = { x: 0, y: 0, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; } };
  const p = {
    isLodProxy: true, id: i, kind, aiDefId: null,
    group: { visible: true, position: pos, rotation: rot },
    _spin: 0, _steer: 0, _brake: false, _boost: false, _drs: false, _head: true,
    wheels: [], flameSprites: [], headSprites: [], tailSprites: [],
    setSteer(v) { this._steer = v || 0; },
    updateWheels(dt, speed) { this._spin += ((speed || 0) * dt) / 0.34; },
    setBrake(on) { this._brake = !!on; },
    setBoost(on) { this._boost = !!on; },
    setDRS(on) { this._drs = !!on; },
    setHead(on) { this._head = !!on; },
    setNeon() {}, setPaint() {}, notch() {},
  };
  return p;
}
function syncAILodPack(race) {
  if (!aiLodPack || !race) return;
  const t = performance.now() * 0.001;
  for (const ai of race.ai) {
    const c = ai.car; if (!c || !c.isLodProxy) continue;
    aiLodPack.setCar(ai.id, {
      visible: !!c.group.visible && (!ai.eliminated || (ai.wreckT || 0) > 0),
      x: c.group.position.x, y: c.group.position.y, z: c.group.position.z, yaw: c.group.rotation.y, roll: c.group.rotation.z || 0, pitch: c.group.rotation.x || 0,
      steer: c._steer, spin: c._spin, brake: c._brake, boost: c._boost, headOn: c._head,
      infected: !!ai.infected, t,
    });
  }
  aiLodPack.finish();
}
function disposeCar(car) {
  if (!car || car.isLodProxy) return;
  scene.remove(car.group);
  disposeCarModel(car);
}
function disposeSceneGroup(g) {
  if (!g) return;
  g.traverse((o) => {
    if (o.geometry && !o.geometry.userData || (o.geometry && o.geometry.type !== 'PlaneGeometry' && o.geometry.type !== 'Sprite')) { try { o.geometry.dispose(); } catch (e) {} }
    if (o.material) { const ms = Array.isArray(o.material) ? o.material : [o.material]; for (const m of ms) if (m && m.dispose) m.dispose(); }
  });
}

// ---------------------------------------------------------------------------
// v10 — Nitro bottle pickups (cyan / gold) along risk-reward track lines
// ---------------------------------------------------------------------------
let pickupGlowTex = null;
function buildPickups(track, mode) {
  try {
    if (!pickupGlowTex) {
      pickupGlowTex = new THREE.CanvasTexture(makeGlowCanvas(64, 'rgba(255,255,255,1)', 'rgba(255,255,255,0.5)'));
      pickupGlowTex.colorSpace = THREE.SRGBColorSpace;
    }
    const group = new THREE.Group();
    const list = [];
    const bodyG = new THREE.CylinderGeometry(0.20, 0.26, 0.70, 10);
    const capG = new THREE.CylinderGeometry(0.10, 0.14, 0.20, 8);
    const matCy = new THREE.MeshBasicMaterial({ color: 0x35e6ff });
    const matAm = new THREE.MeshBasicMaterial({ color: 0xffc23a });
    const N = 9;
    for (let i = 0; i < N; i++) {
      const s = mod(track.L * (0.085 + i * (0.84 / (N - 1))) + 14, track.L);
      const side = i % 2 ? 1 : -1;
      const lat = side * Math.max(1.5, track.halfWidth - 2.0);
      if (track.rampAt && track.rampAt(s, lat)) continue;
      const p = track.pointAt(s, lat, {});
      const gold = i % 3 === 2;
      const g = new THREE.Group(); g.position.set(p.x, 1.05, p.z);
      const body = new THREE.Mesh(bodyG, gold ? matAm : matCy); body.rotation.z = 0.28; g.add(body);
      const cap = new THREE.Mesh(capG, matCy); cap.position.set(0.105, 0.45, 0); g.add(cap);
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: pickupGlowTex, color: gold ? 0xffc23a : 0x35e6ff, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending }));
      sp.scale.setScalar(2.7); g.add(sp);
      group.add(g);
      list.push({ s, lat, x: p.x, z: p.z, group: g, active: true, respawn: 0, gold, baseY: 1.05, phase: i * 0.7 });
    }
    scene.add(group);
    pickups = { group, list };
  } catch (e) { pickups = null; }
}
function resetPickups() {
  if (!pickups) return;
  for (const pk of pickups.list) { pk.active = true; pk.respawn = 0; pk.group.visible = true; pk.group.scale.setScalar(1); }
}
// v11 — breakable CC0 roadside props: shatter debris + small nitro bonus + callout
function onPropBreak(item, power) {
  const race = R;
  if (!race || race.phase !== 'race') return;
  const p = race.player;
  p.gauge = Math.min(1, (p.gauge || 0) + 0.035);
  race.propSmashes = (race.propSmashes || 0) + 1;
  race.shake = Math.min(1, race.shake + 0.16);
  showCallout('SMASH!', 'pickup', 0.7);
  if (audio) audio.crash(0.4);
  for (let k = 0; k < 8; k++) {
    const a = Math.random() * Math.PI * 2, sp = 2 + Math.random() * 6;
    spawnSpark(item.x, 0.35, item.z, Math.cos(a) * sp, 1.2 + Math.random() * 3, Math.sin(a) * sp, k % 2 ? 0xffb040 : 0xff6a1a, 0.25 + Math.random() * 0.3, 0.4 + Math.random() * 0.3);
  }
}

function updatePickups(race, dt) {
  if (!pickups) return;
  const p = race.player;
  const t = performance.now() * 0.001;
  for (const pk of pickups.list) {
    if (!pk.active) {
      pk.respawn -= dt;
      if (pk.respawn <= 0) { pk.active = true; pk.group.visible = true; pk.group.scale.setScalar(1); }
      continue;
    }
    pk.group.position.y = pk.baseY + Math.sin(t * 2.4 + pk.phase) * 0.16;
    pk.group.rotation.y = t * 2.2 + pk.phase;
    if (race.phase !== 'race') continue;
    // player
    const d = Math.hypot(p.x - pk.x, p.z - pk.z);
    if (d < 2.5 - (pk.gold ? 0.4 : 0)) {
      pk.active = false; pk.respawn = 11; pk.group.visible = false;
      const gain = pk.gold ? 0.42 : 0.26;
      p.gauge = Math.min(1, (p.gauge || 0) + gain);
      race.pickupFlash = 1;
      showCallout(pk.gold ? 'GOLD NITRO!' : 'NITRO +' + Math.round(gain * 100) + '%', 'pickup');
      if (audio) { audio.ui('pickup'); if (pk.gold) audio.ui('nitro'); }
      continue;
    }
    // AI rivals also grab pickups
    for (const ai of race.ai) {
      if (ai.eliminated || ai.finished) continue;
      if (Math.hypot(ai.x - pk.x, ai.z - pk.z) < 2.3) {
        pk.active = false; pk.respawn = 12; pk.group.visible = false;
        ai.gauge = Math.min(1.2, (ai.gauge || 0.5) + (pk.gold ? 0.6 : 0.4));
        ai.boostT = Math.max(ai.boostT || 0, pk.gold ? 1.5 : 1.0);
        break;
      }
    }
  }
}

// ---------------------------------------------------------------------------
// v10 — persistent fading rubber skid marks (single dynamic mesh)
// ---------------------------------------------------------------------------
const SKID_MAX = 420;
function initSkid() {
  if (!skidSys) {
    const pos = new Float32Array(SKID_MAX * 4 * 3);
    const alpha = new Float32Array(SKID_MAX * 4);
    const idx = new Uint16Array(SKID_MAX * 6);
    for (let i = 0; i < SKID_MAX; i++) {
      const b = i * 4, o = i * 6;
      idx[o] = b; idx[o + 1] = b + 1; idx[o + 2] = b + 2; idx[o + 3] = b + 2; idx[o + 4] = b + 1; idx[o + 5] = b + 3;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aAlpha', new THREE.BufferAttribute(alpha, 1));
    geo.setIndex(new THREE.BufferAttribute(idx, 1));
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, side: THREE.DoubleSide,
      vertexShader: 'attribute float aAlpha; varying float vA; void main(){ vA = aAlpha; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'varying float vA; void main(){ if (vA <= 0.004) discard; gl_FragColor = vec4(0.012, 0.013, 0.017, vA); }',
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false; mesh.renderOrder = 1;
    scene.add(mesh);
    skidSys = { mesh, geo, alpha, life: new Float32Array(SKID_MAX), head: 0, alive: 0, emitAcc: 0, base: 0.66 };
  } else {
    skidSys.life.fill(0); skidSys.alpha.fill(0); skidSys.geo.attributes.aAlpha.needsUpdate = true; skidSys.alive = 0; skidSys.head = 0;
  }
}
function emitSkidQuad(x, z, yaw, width, len, strength) {
  if (!skidSys) return;
  const i = skidSys.head; skidSys.head = (skidSys.head + 1) % SKID_MAX;
  const sy = Math.sin(yaw), cy = Math.cos(yaw), rx = cy, rz = -sy;
  const hw = width / 2, hl = len / 2;
  const pts = [[-hw, hl], [hw, hl], [-hw, -hl], [hw, -hl]];
  const pos = skidSys.geo.attributes.position.array;
  for (let k = 0; k < 4; k++) {
    const px = pts[k][0], pz = pts[k][1], o = (i * 4 + k) * 3;
    pos[o] = x + rx * px + sy * pz; pos[o + 1] = 0.045; pos[o + 2] = z + rz * px + cy * pz;
  }
  skidSys.life[i] = 7.5;
  const a = skidSys.base * Math.max(0.35, Math.min(1, strength || 0.8));
  for (let k = 0; k < 4; k++) skidSys.alpha[i * 4 + k] = a;
  skidSys.alive++;
  skidSys.geo.attributes.position.needsUpdate = true;
  skidSys.geo.attributes.aAlpha.needsUpdate = true;
}
function updateSkid(dt) {
  if (!skidSys || !skidSys.alive) return;
  const life = skidSys.life, alpha = skidSys.alpha;
  let alive = 0;
  for (let i = 0; i < SKID_MAX; i++) {
    if (life[i] <= 0) continue;
    life[i] -= dt;
    if (life[i] <= 0) { for (let k = 0; k < 4; k++) alpha[i * 4 + k] = 0; continue; }
    alive++;
    const f = Math.min(1, life[i] / 2.4);      // fade out over the last 2.4s
    for (let k = 0; k < 4; k++) alpha[i * 4 + k] = skidSys.base * f;
  }
  skidSys.alive = alive;
  skidSys.geo.attributes.aAlpha.needsUpdate = true;
}

// ---------------------------------------------------------------------------
// v10 — finish-cinematic hero lights (enabled only during the finish sequence)
// ---------------------------------------------------------------------------
function ensureCineLights() {
  if (cineLights) return;
  const key = new THREE.SpotLight(0xfff2e2, 0, 46, 0.72, 0.66, 1.4);
  const rim = new THREE.SpotLight(0x3fd0ff, 0, 46, 0.85, 0.82, 1.4);
  const warm = new THREE.PointLight(0xff9a40, 0, 16, 2);
  scene.add(key); scene.add(key.target); scene.add(rim); scene.add(rim.target); scene.add(warm);
  cineLights = { key, rim, warm };
}
function setCineLights(on) {
  if (!cineLights) return;
  cineLights.key.intensity = on ? 70 : 0;
  cineLights.rim.intensity = on ? 55 : 0;
  cineLights.warm.intensity = 0;
}

// ---------------------------------------------------------------------------
// Smoke particles
// ---------------------------------------------------------------------------
let smokeTex = null;
function ensureSmokePool() {
  if (smokePool.length) return;
  smokeTex = new THREE.CanvasTexture(makeGlowCanvas(64, 'rgba(255,255,255,0.95)', 'rgba(235,235,240,0.5)', 0.5));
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
    smokeTex = new THREE.CanvasTexture(makeGlowCanvas(64, 'rgba(255,255,255,0.95)', 'rgba(235,235,240,0.5)', 0.5));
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
    offT: 0, recT: 0, recDur: 0, recFrom: null, recTo: null,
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
  // v29 — VehiclePhysicsProfile (종목별 물리) + AI 성격 아키타입 세팅 + 검수용 누적 통계
  race.discipline = resolveDiscipline({ mode: race.mode, mapId: race.mapId, cat: race.carDef && race.carDef.cat });
  race.vp = buildVehiclePhysicsProfile(race.discipline, cfg.phys);
  race.feel = null;
  race.v29 = { discipline: race.discipline, driftBase: 0, driftGain: 0, csFrames: 0, csTime: 0, csBase: 0, csGain: 0, nearMisses: 0, nearMissGain: 0, propNearMisses: 0, airBonus: 0, mistakes: 0, blocks: 0, blockFrames: 0, rubberMin: 1, rubberMax: 1, counterSteerFeed: 0, driftPenaltyLoss: 0 };
  race.v30 = { nearMissSfx: 0, csTicks: 0, csSparks: 0, drsEntries: 0 };   // v30 — gimmick feedback counters (QA/telemetry)
  race.phase = 'intro';
  race.introT = 0;
  race.cine = null;
  try { disposeAbStage(); } catch (e) {}
  race.sprintStage = null;
  race.lightsSeen = 0;
  race.multiStartAt = race.multi ? (race.multi.startAt || 0) : 0;
  document.body.classList.remove('cine');
  setCineLights(false);
  if (audio) { audio.setFinishMix(false); audio.engineOn(true); }
  race.countdownT = 0;
  race.lightsOn = 0;
  race.slowmo = null;
  race.wreck = null;
  race.pickupFlash = 0;
  resetPickups();
  if (propSys) propSys.reset();
  initSkid();
  setCountdownBig('');
  const cc = $('callout'); if (cc) cc.classList.remove('show', 'pop');
  const ic = $('introCap'); if (ic) { ic.classList.add('show'); ic.querySelector('b').textContent = tr.name || cfg.sub; ic.querySelector('em').textContent = cfg.title; }
  const cb = $('countdownBig'); if (cb) cb.classList.remove('show');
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
  race.noCine = false; race.eliminatedPlayer = false; race.elimWreckT = 0;
  updateElimDangerHud(false);
  document.body.classList.remove('infect-active');
  { const iv0 = $('infectVig'); if (iv0) iv0.classList.remove('on'); }
  const isElim = race.rule === 'knockout' || race.rule === 'elimination';
  race.ko = isElim ? { nextAt: (race.stage && race.stage.koInterval) || 20, interval: (race.stage && race.stage.koInterval) || 20, round: 0, eliminated: [], done: false } : null;
  race.cuts = race.stage && race.stage.rule === 'time' ? career.stageCuts(race.stage) : null;
  race.targets = null;
  // v14 ☣ INFECTION mode state (10s after launch -> last place infected · tag contagion · gates extend timer)
  race.infection = null;
  if (playerCar) setInfectionGlow(playerCar, false);
  for (const c of aiCars) setInfectionGlow(c, false);
  if (race.rule === 'infection') {
    race.infection = { active: false, patient: null, timer: 0, maxTimer: 14, nextAt: 10, gates: [], gatesPassed: {}, gateCount: 8, tags: 0, gateExtends: 0, cured: 0, startAt: 10 };
    ensureInfectionGates(race);
  } else hideInfectionGates();
  // v14 🎓 tutorial state + glowing coins (max 10,000 CR)
  race.tut = race.tutorial ? { coins: 0, coinCr: 0, flags: { steer: false, drift: false, boost: false, jump: false }, step: 0 } : null;
  if (race.tutorial) buildTutorialCoins(race); else { disposeTutorialCoins(); const th0 = $('tutorialHud'); if (th0) th0.classList.add('hidden'); }
  clearSmoke();
  for (const sp of sparkPool) { sp.life = 0; sp.sp.visible = false; }
  // player
  Object.assign(p, makePlayer(race));
  tapPulse.boost = false; tapPulse.drift = false;
  driveLatch.boost = false; driveLatch.drift = false; driveLatch.driftGrace = 0; driveLatch.prevBoost = false; driveLatch.prevDrift = false;
  const bBtn0 = $('btnBoost'); if (bBtn0) bBtn0.classList.remove('latched');
  const dBtn0 = document.querySelector('.tbtn.t-drift'); if (dBtn0) dBtn0.classList.remove('latched');
  const sprint = !!tr.sprint;
  // v13 — full 8-car grid: clean 2-column × 4-row STAGGERED slots centred on the road width
  // (works on every width incl. Nordschleife 8.9 m & SKYLINE EXPRESS 13.5 m; sprint grids start ahead of s=0)
  const gridTotal = 1 + aiCount;
  // v25 (#24484) — grid spacing MUST keep >= 2.7 m centre-to-centre lateral separation (car width ~2.0 m + mirror gap)
  // on EVERY track, or fall back to a single-file grid when the road is too narrow for two abreast → no two cars can EVER
  // spawn overlapping (CITY OVERPASS 8-car grid overlap fix).
  const GRID_ROW = 9.8, GRID_STAGGER = 3.2, GRID_MIN_SEP = 2.7, GRID_SINGLE_ROW = 6.8;
  const gridMaxLat = Math.max(0, tr.halfWidth - 1.15);
  const gridTwoAb = gridMaxLat * 2 >= GRID_MIN_SEP;
  const gridLat = gridTwoAb ? Math.min(2.0, Math.max(GRID_MIN_SEP / 2, Math.min(gridMaxLat, tr.halfWidth * 0.36))) : 0;
  const gridSlots = [];
  const gridSlotAt = (k) => gridSlots[k] || (gridTwoAb
    ? { dist: 6.0 + Math.floor(k / 2) * GRID_ROW + (k % 2) * GRID_STAGGER, lat: (k % 2 === 0 ? 1 : -1) * gridLat }
    : { dist: 6.0 + k * GRID_SINGLE_ROW, lat: 0 });
  if (gridTwoAb) { let r = 0; while (gridSlots.length < gridTotal) { for (let c = 0; c < 2 && gridSlots.length < gridTotal; c++) gridSlots.push({ dist: 6.0 + r * GRID_ROW + c * GRID_STAGGER, lat: (c === 0 ? 1 : -1) * gridLat }); r++; } }
  else { for (let k = 0; k < gridTotal; k++) gridSlots.push({ dist: 6.0 + k * GRID_SINGLE_ROW, lat: 0 }); }
  const aiSlots = gridSlots.slice(0, aiCount);
  let pSlot = gridSlots[aiCount] || gridSlotAt(aiCount);
  if (race.multi) {
    // multi grid: joinedAt order (host first). Each player gets their own staggered slot.
    const players = Object.values(race.multi.players || {}).sort((a, b) => (a.joinedAt || 0) - (b.joinedAt || 0) || String(a.pid).localeCompare(String(b.pid)));
    const myIdx = Math.max(0, players.findIndex((pl) => pl.pid === race.multi.pid));
    race.multi.myIdx = myIdx;
    pSlot = gridSlotAt(myIdx);
  } else if (!aiCount) pSlot = { dist: 6, lat: 0 };
  race.grid = { lat: gridLat, twoAb: gridTwoAb, minSep: gridTwoAb ? gridLat * 2 : 0, maxDist: Math.max(pSlot.dist, ...aiSlots.map((s) => s.dist), 8) };
  placeCarAt(p, sprint ? pSlot.dist : mod(-pSlot.dist, tr.L), pSlot.lat);
  p.totalDist = sprint ? pSlot.dist : -pSlot.dist;
  p.gauge = cfg.phys.gaugeStart;
  p.lapsDone = 0; p.lapMaxS = 0; p.lapSectors = 0; p.sprintMaxProg = 0; p.finished = false;
  // rivals
  race.ai = [];
  race.allCars = [p];
  if (aiCount) {
    const ac = race.aiCfg || cfg.ai;
    const profile = tr.speedProfile(ac.aLat || 30, ac.brake || 20, ac.vmax || 60);
    race.aiProfile = profile;
    const aiArchPlan = aiArchetypePlan(aiCount);   // v29 — 7 rivals: 2 lead blockers · 3 mistake-prone · 2 balanced rubber band
    for (let i = 0; i < aiCount; i++) {
      const car = aiCars[i];
      const slot = aiSlots[i] || gridSlotAt(i);
      const off = slot.dist, lat = slot.lat;
      const aiS = sprint ? off : mod(-off, tr.L);
      const pt = tr.pointAt(aiS, lat, {});
      const nr = tr.nearest(pt.x, pt.z, null, 0, {});
      // v14.2 — spread AI across 5+ lanes (no impenetrable horizontal wall!) & balance skill so P8 → P1 is achievable
      const halfLane = Math.max(1.4, tr.halfWidth - 1.9);
      const lanePattern = [-0.74, 0.0, 0.74, -0.38, 0.38, -0.56, 0.56];
      const laneBias = lanePattern[i % lanePattern.length] * halfLane + (sprint ? 0 : 0);
      // v29 — 3 personality groups (7 rivals → 2 AGGRESSIVE_BLOCKER · 3 MISTAKE_PRONE · 2 BALANCED_RUBBERBAND)
      const archId = aiArchPlan[i] || 'BALANCED_RUBBERBAND';
      const arch = AI_ARCHETYPES[archId] || AI_ARCHETYPES.BALANCED_RUBBERBAND;
      const ai = {
        id: i, name: cfg.ai.names[i] || ('RIVAL ' + (i + 1)), car, color: cfg.ai.colors[i % cfg.ai.colors.length],
        x: pt.x, z: pt.z, yaw: pt.yaw, speed: 0, s: sprint ? aiS : nr.s, idx: nr.idx, lat, gridLat: lat, laneBias,
        totalDist: sprint ? off : -off, gauge: 0.85, drsActive: false, skill: 0.955 + i * 0.007,
        // v29 personality state
        archetype: arch.id, arche: arch, archPhase: i * 1.913, mistakeT: 0, mistakeCooldownT: 0, mistakeSide: 1, mistakes: 0,
        blocks: 0, blockShift: 0, rubber: 1, _inCorner: false, _blocking: false,
        finished: false, finishTime: 0, eliminated: false, brakingVis: false, prevTarget: 0,
        boosting: false, boostT: 0, knockT: 0, startBoost: 0.8, infected: false,
        y: 0, vy: 0, pitch: 0, inAir: false, onRamp: false, airTime: 0, airJumps: 0, rampLove: (i % 3 !== 2 ? 1 : 0.75),
      };
      race.ai.push(ai);
      race.allCars.push(ai);
      car.group.visible = true;
      car.group.position.set(ai.x, pt.y || 0, ai.z);
      car.group.rotation.y = ai.yaw;
      car.setBrake(false); car.setBoost(false); car.setDRS(false);
    }
  }
  // place remote multiplayer cars on their grid slots
  if (race.multi && race.remotes) {
    const players = Object.values(race.multi.players || {}).sort((a, b) => (a.joinedAt || 0) - (b.joinedAt || 0) || String(a.pid).localeCompare(String(b.pid)));
    for (const rem of race.remotes || []) {
      const k = Math.max(0, players.findIndex((pl) => pl.pid === rem.pid));
      const rslot = gridSlotAt(k);
      const off = rslot.dist, lat = rslot.lat;
      const pt = tr.pointAt(mod(-off, tr.L), lat, {});
      const nr = tr.nearest(pt.x, pt.z, null, 0, {});
      rem.x = rem.tx = pt.x; rem.z = rem.tz = pt.z; rem.yaw = rem.tyaw = pt.yaw; rem.inited = true;
      rem.s = nr.s; rem.speed = 0; rem.totalDist = -off; rem.finished = false; rem.finishTime = 0; rem.boost = false; rem.steer = 0;
      rem.snaps = []; rem.lastSnapAt = 0; rem.snapSteer = 0; rem.drift = false;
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
  { const lu = $('hudLapUnit'); if (lu) lu.textContent = tr.sprint ? 'SPRINT' : 'LAP'; }
  clearFeed();
  hudCache.lu = tr.sprint ? 'SPRINT' : 'LAP'; hudCache.combo = 0;
  { const pb = $('posBox'); if (pb) pb.classList.toggle('hidden', race.totalCars <= 1); }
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
  race.cdRival = race.ai.length ? race.ai[Math.floor(Math.random() * race.ai.length)] : null;
  race._cdCamStep = -1; race._cdSnap = false; race._cdLookInit = -1;
  race._cdRivalIdx = race.ai.length ? Math.floor(Math.random() * race.ai.length) : -1;
  updateCamButton(race);
  setupMinimap(race);
  updateTutorialHUD(race);
  { const ht0 = $('hudToast'); if (ht0) ht0.classList.remove('show'); clearTimeout(toastTimeout); }
  setStartLightsDom(0, false, false);
  // snap camera behind the grid
  const f = { x: Math.sin(p.yaw), z: Math.cos(p.yaw) };
  camera.position.set(p.x - f.x * 8, (tr.elevAt ? tr.elevAt(p.s) : 0) + 3, p.z - f.z * 8);
  camLookCur.set(p.x + f.x * 8, (tr.elevAt ? tr.elevAt(p.s) : 0) + 1.3, p.z + f.z * 8);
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
  let mapId = opts.mapId || cfg.map || DEFAULT_MAP[mode];
  // v19 (#22419) HARD GATE: 최후의 승자(knockout/elimination) · 감염(infection) run CLOSED-LOOP circuits ONLY — never an A→B sprint track
  if ((opts.rule === 'elimination' || opts.rule === 'knockout' || opts.rule === 'infection') && TRACK_DEFS[mapId] && TRACK_DEFS[mapId].sprint) {
    mapId = mode === 'f1' ? 'monaco' : mode === 'drift' ? 'touge' : 'rain';
  }
  const aiCount = opts.noAI ? 0 : (opts.aiCount != null ? opts.aiCount : cfg.ai.count);
  const eqDef = opts.carDef || garage.getEquippedDef(mode) || bestOwnedAny() || garage.getCarDef(garage.STARTER_ID);
  buildMode(mode, { mapId, noAI: opts.noAI, aiCount, carDef: eqDef, classRace: opts.classRace || null });
  const carStats = garage.getStats(eqDef.id);
  const skill = Number(opts.aiSkill) || 1;
  const baseAi = cfg.ai;
  R = {
    mode, cfg, track, world, playerCar, ai: [], allCars: [],
    player: makePlayer(), phase: 'countdown', paused: false,
    stats: carStats, carDef: eqDef,
    countdownT: 0, lightsOn: 0, raceTime: 0, lapStart: 0, lapTimes: [], goTimer: 0,
    shake: 0, roll: 0, camMode: cfg.defaultCam, fov: cfg.fovBase, fxIntensity: 0, fovPunch: 0, fovPunchV: 0,
    // v25 (#25007) — OPEN A→B tracks are ALWAYS a single-lap sprint: never "CLASSIC · 3랩" on SKYLINE EXPRESS etc.
    totalLaps: (track && track.sprint) ? 1 : (opts.laps || cfg.laps), totalCars: 1 + aiCount, result: null, finishedShown: false,
    cornerInfo: null, mm: null, aiProfile: null,
    mapId, stage: opts.stage || null, rule: opts.rule || null, aiCount,
    earningKind: opts.earningKind || null, tutorial: !!opts.tutorial,
    classRace: opts.classRace || null, ink: !!opts.ink, carDef: eqDef,
    aiCfg: {
      aLat: (baseAi.aLat || 30) * (0.9 + 0.1 * skill), brake: (baseAi.brake || 20) * (0.92 + 0.08 * skill),
      vmax: (baseAi.vmax || 60) * skill, accel: (baseAi.accel || 13) * (0.95 + 0.05 * skill), drsMul: baseAi.drsMul || 1,
    },
  };
  state.screen = 'race';
  try { applyGfxTier(); } catch (e) {}
  state.paused = false;
  state.autoPaused = false;
  attractReady = false;
  demo = null;
  for (const id of ['home', 'settings', 'title', 'frontTitle', 'pause', 'results', 'seasonModal', 'stageSelect', 'multi', 'account', 'confirmModal', 'creditsModal', 'shop', 'tuning', 'garageView', 'purchaseReveal', 'preRaceModal', 'modeRuleModal', 'passModal', 'styleModal', 'onlineModal', 'padModal', 'adminModal', 'mailModal', 'ranking', 'inviteToast']) { const el = $(id); if (el) el.classList.add('hidden'); }
  document.body.classList.remove('tune-open', 'garage-open', 'dealer-open', 'prerace-open', 'reveal-open', 'stage-open', 'steer-left', 'steer-right', 'boost-active', 'drift-active', 'elim-alert');
  updateElimDangerHud(false);
  document.body.classList.add('in-race');
  // v18 — richer racing grade: slightly brighter ACES exposure + rim-lit vibe while racing (home showroom keeps 1.12)
  try { renderer.toneMappingExposure = 1.17; } catch (e) {}
  document.body.classList.add('race-grade');
  if (showroom && showroom.setActive) showroom.setActive(false);
  // Prevent iOS Safari edge swipe-back from leaving an active race: push a history sentinel and pause on back.
  try { history.pushState({ apexRace: Date.now() }, ''); } catch (e) {}
  if (career.isOpen()) career.closeSeason();
  $('hud').classList.remove('hidden');
  document.body.dataset.mode = mode;
  audio.setMode(mode, eqDef.cls || 'D', eqDef.eng || 'synth');
  if (window.__apex) window.__apex.__R = R;
  if (bgm) bgm.setMode('race');
  resetRace(R);
  // v10.1: keep engine/AI sounds silent during the 5-second map preview — they start when the intro ends
  audio.engineOn(true); if (audio.setFinishMix) audio.setFinishMix(false);   // v15: live engine + race BGM from frame 1 (intro flyover included)
  applyTouchUI();
  handleRotateLock();
}

function startMode(mode) {
  const cfg = MODES[mode];
  if (!cfg) return;
  launchRace({ mode, mapId: cfg.map || DEFAULT_MAP[mode], laps: cfg.laps, aiCount: cfg.ai.count, rule: mode === 'drift' ? 'free' : 'free' });
}

// v10 season career stage (class car / rule / map / AI difficulty / laps come from career.js)
function bestOwnedOfClass(cls) {
  const list = garage.CARS.filter((c) => c.cls === cls && garage.isOwned(c.id));
  list.sort((a, b) => garage.getStats(b.id).pr - garage.getStats(a.id).pr);
  return list[0] || null;
}
function bestOwnedAny() {
  const sd = garage.getShowcaseDef(); if (sd && garage.isOwned(sd.id)) return sd;
  const list = garage.CARS.filter((c) => garage.isOwned(c.id));
  list.sort((a, b) => garage.getStats(b.id).pr - garage.getStats(a.id).pr);
  return list[0] || null;
}
function raceLapsForMap(mapId) {
  const td = TRACK_DEFS[mapId];
  if (!td) return 2;
  if (td.sprint) return 1;
  return mapId === 'nord' ? 1 : 2;
}
function launchQuickRace(mapId, cls, car) {
  if (!TRACK_DEFS[mapId]) mapId = 'touge';
  const c = car || bestOwnedOfClass(cls) || bestOwnedAny();
  if (!c) { showHomeToast('보유 차량이 없어요 · SHOP에서 차량을 구매하세요'); return; }
  launchRace({
    mode: c.cat, mapId, stage: null, rule: 'classic', carDef: c, classRace: cls || c.cls,
    laps: raceLapsForMap(mapId), aiCount: 7, aiSkill: 0.9 + Math.min(0.12, clsRank(c.cls) * 0.025), earningKind: 'quick-race',
  });
}
function launchDaily(kind, mapId) {
  if (!TRACK_DEFS[mapId]) mapId = 'touge';
  if (!garage.canRunDaily(kind)) { showHomeToast('오늘 해당 데일리 레이스 횟수를 모두 사용했어요 · 내일 다시!'); return; }
  const c = bestOwnedAny(); if (!c) { showHomeToast('보유 차량이 없어요 · SHOP에서 구매하세요'); return; }
  launchRace({
    mode: c.cat, mapId, stage: null, rule: 'classic', carDef: c, classRace: null,
    laps: raceLapsForMap(mapId), aiCount: 7, aiSkill: 0.94, earningKind: kind,
  });
}

function startCareerStage(stage, carDef) {
  if (!stage) return;
  // v13 STRICT mode + class eligibility: DRIFT car can NEVER enter STREET / F1 stages (and vice versa)
  let car = carDef;
  if (!car || car.cat !== stage.cat || (stage.cls && car.cls !== stage.cls)) car = career.carForStage(stage);
  if (!car) {
    const ci = garage.CATEGORY_INFO[stage.cat] || { label: String(stage.cat).toUpperCase() };
    showHomeToast(`${ci.label} 모드 · CLASS ${stage.cls} 차량이 필요합니다 · SHOP에서 구매하세요`);
    if (audio && audio.ui) audio.ui('back');
    return;
  }
  launchRace({
    mode: stage.cat, mapId: stage.map, stage, rule: stage.rule, carDef: car, classRace: stage.cls || null,
    laps: stage.laps || MODES[stage.cat].laps,
    aiCount: stage.aiCount || 0, aiSkill: stage.aiSkill || 1,
  });
}
function startClassEvent(ev, car) {
  if (!ev || !car) return;
  if (car.cat !== ev.cat || car.cls !== ev.cls) car = career.carForClassEvent(ev);
  if (!car) { showHomeToast('해당 모드·클래스 차량이 필요합니다 · SHOP에서 구매하세요'); return; }
  const mapId = (DEFAULT_MAP[car.cat] || MODES[car.cat].map);
  launchRace({
    mode: car.cat, mapId, stage: null, rule: 'classic', carDef: car, classRace: ev.cls,
    laps: ev.laps || 3, aiCount: ev.aiCount || 3, aiSkill: ev.aiSkill || 1,
  });
}
// v20 (#22938/#22960) — PLAY HUB: the clean sharp frosted menu opened by PLAY / 플레이
function openPlayHub() {
  if (audio) audio.unlock(); if (bgm) bgm.unlock();
  if (audio && audio.ui) audio.ui('switch');
  if (state.screen !== 'home') { try { setupHome(); } catch (e) {} }
  const ph = $('playHub'); if (!ph) { openStageSelect(garage.getShowcaseDef().cat || 'street'); return; }
  for (const id of ['frontTitle', 'stageSelect', 'settings', 'multi', 'title']) { const el = $(id); if (el) el.classList.add('hidden'); }
  ph.classList.remove('hidden');
  document.body.classList.add('playhub-open');
  refreshCreditsUI(); refreshPassBadge();
  state.screen = 'home';
  closePlayHub._open = true;
}
function closePlayHub() {
  const ph = $('playHub'); if (ph) ph.classList.add('hidden');
  document.body.classList.remove('playhub-open');
  closePlayHub._open = false;
  setupHome(); updateShowroomShift();
}
function openStageSelect(cat, focus) {
  if (audio) audio.unlock(); if (bgm) bgm.unlock();
  if (audio && audio.ui) audio.ui('switch');
  const ph = $('playHub'); if (ph) ph.classList.add('hidden');
  document.body.classList.remove('playhub-open');
  // v13: PLAY ▶ goes straight to the full-screen Stage Select (legacy 3-card DRIFT/F1/STREET screen retired from the flow)
  if (state.screen !== 'home') setupHome();
  const sd = garage.getShowcaseDef();
  const c = (cat && garage.CATEGORY_INFO[cat]) ? cat : ((sd && garage.CATEGORY_INFO[sd.cat]) ? sd.cat : 'street');
  career.openSeason(c, null, focus || 'all');
}
// ============================================================================
// v20 (#22451) — FRIENDS / 친구 panel: cloud friends + requests + search + invites
// ============================================================================
const friendsUI = { open: false, friends: [], requests: [], results: [], online: [], msg: '', busy: false };
function _frSetMsg(txt, bad) { const el = $('friendMsg'); if (el) { el.textContent = txt || ''; el.classList.toggle('bad', !!bad); } }
function _frOnlineOf(f) {
  const on = presence.getOnline();
  if (f.pid) { const byPid = on.find((o) => o.pid === f.pid); if (byPid) return byPid; }
  if (f.id) { const byUid = on.find((o) => o.uid && o.uid === f.id); if (byUid) return byUid; }
  return null;
}
function _frRowStatus(o) {
  if (!o) return '<span class="fr-st off">오프라인</span>';
  return o.racing ? '<span class="fr-st racing">레이싱 중</span>' : '<span class="fr-st on">온라인</span>';
}
function renderFriends() {
  const reqEl = $('friendRequests'), listEl = $('friendList'), resEl = $('friendResults');
  if (reqEl) {
    reqEl.innerHTML = friendsUI.requests.length ? friendsUI.requests.map((r) => `<div class="fr-row">
      <span class="fr-av">${escHtml(String(r.fromNick || r.from || '?').slice(0, 1).toUpperCase())}</span>
      <span class="fr-name"><b>${escHtml(r.fromNick || r.from)}</b><small>@${escHtml(r.from)}</small></span>
      <button class="fr-act ok" type="button" data-fr-accept="${escHtml(r.from)}" data-fr-nick="${escHtml(r.fromNick || r.from)}">수락</button>
      <button class="fr-act" type="button" data-fr-decline="${escHtml(r.from)}">거절</button>
    </div>`).join('') : '<p class="fr-empty">받은 친구 요청이 없어요.</p>';
  }
  const fr = friendsUI.friends;
  if (listEl) {
    listEl.innerHTML = fr.length ? fr.map((f) => {
      const o = _frOnlineOf(f);
      const canInvite = !!(o && o.pid && o.pid !== presence.getDebug().pid);
      return `<div class="fr-row">
        <span class="fr-av">${escHtml(String(f.nick || f.id || '?').slice(0, 1).toUpperCase())}</span>
        <span class="fr-name"><b>${escHtml(f.nick || f.id)}</b><small>@${escHtml(f.id || f.pid || '')} ${_frRowStatus(o)}</small></span>
        <button class="fr-act ok" type="button" data-fr-invite="${escHtml((o && o.pid) || f.pid || '')}" ${canInvite ? '' : 'disabled'}>멀티 초대</button>
        <button class="fr-act danger" type="button" data-fr-remove="${escHtml(f.id || f.pid || '')}" data-fr-local="${f.local ? '1' : ''}">삭제</button>
      </div>`;
    }).join('') : '<p class="fr-empty">아직 친구가 없어요. 닉네임이나 아이디로 검색해 추가해 보세요.</p>';
  }
  if (resEl) {
    resEl.innerHTML = friendsUI.results.length ? friendsUI.results.map((u) => `<div class="fr-row">
      <span class="fr-av">${escHtml(String(u.nick || u.id || '?').slice(0, 1).toUpperCase())}</span>
      <span class="fr-name"><b>${escHtml(u.nick || u.id)}</b><small>@${escHtml(u.id)} ${u.online ? (u.online.racing ? '<span class="fr-st racing">레이싱 중</span>' : '<span class="fr-st on">온라인</span>') : '<span class="fr-st off">오프라인</span>'}</small></span>
      <button class="fr-act ok" type="button" data-fr-add="${escHtml(u.id)}" data-fr-pid="${escHtml(u.pid || '')}">${u.added ? '추가됨 ✓' : u.sent ? '요청 보냄' : '친구 추가'}</button>
    </div>`).join('') : '<p class="fr-empty">닉네임이나 아이디를 검색해 보세요.</p>';
  }
  const rc = $('friendReqCount'); if (rc) rc.textContent = String(friendsUI.requests.length);
  const fc = $('friendCount'); if (fc) fc.textContent = String(fr.length);
}
async function refreshFriends() {
  try {
    const uid = cloud.getId();
    const online = presence.getOnline();
    if (uid) {
      const [reqs, cf] = await Promise.all([presence.fetchFriendRequests(), presence.fetchCloudFriends()]);
      friendsUI.requests = reqs; friendsUI.friends = cf;
    } else {
      friendsUI.requests = [];
      friendsUI.friends = presence.getFriends().map((f) => ({ id: f.id || f.pid, pid: f.pid, nick: f.nick, local: true }));
    }
    friendsUI.friends.sort((a, b) => (_frOnlineOf(b) ? 1 : 0) - (_frOnlineOf(a) ? 1 : 0) || String(a.nick || '').localeCompare(String(b.nick || '')));
    renderFriends();
  } catch (e) { _frSetMsg('친구 목록을 불러오지 못했어요.', true); }
}
async function openFriendsModal() {
  if (audio) audio.unlock();
  friendsUI.open = true;
  friendsUI.results = []; _frSetMsg('');
  $('friendsModal').classList.remove('hidden');
  renderFriends();
  await refreshFriends();
}
function closeFriendsModal() { friendsUI.open = false; const el = $('friendsModal'); if (el) el.classList.add('hidden'); }
async function friendsSearch() {
  const q = String(($('friendSearch') || {}).value || '').trim();
  if (!q) { _frSetMsg('닉네임이나 아이디를 입력해 주세요.', true); return; }
  _frSetMsg('검색 중…');
  const uid = cloud.getId();
  const me = friendsUI.friends;
  let out = [];
  if (uid) {
    const users = await presence.searchUsers(q);
    const sentReqs = [];
    out = users.map((u) => ({ ...u, added: me.some((f) => f.id === u.id), sent: me.some((f) => f.id === u.id), online: presence.getOnline().find((o) => o.uid && o.uid === u.id) }));
  } else {
    out = presence.getOnline().filter((o) => !o.me && (String(o.nick).toLowerCase().includes(q.replace(/^@/, '').toLowerCase()) || String(o.pid).includes(q))).map((o) => ({ id: o.pid, pid: o.pid, nick: o.nick, added: me.some((f) => f.pid === o.pid), online: o }));
  }
  friendsUI.results = out;
  _frSetMsg(out.length ? `${out.length}명을 찾았어요.` : '일치하는 드라이버를 찾지 못했어요.', !out.length);
  renderFriends();
}
function refreshFriendDots(n) {
  for (const id of ['friendDot', 'stageFriendDot']) {
    const el = $(id); if (!el) continue;
    if (n > 0) { el.textContent = String(n); el.classList.remove('hidden'); } else el.classList.add('hidden');
  }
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
const ui = { shopTab: 'drift', tuneTab: 'perf', shopIndex: 0, shopCls: 'ALL', firstCarMode: false };

function refreshCreditsUI() {
  const fmtC = garage.formatCRCompact || garage.formatCR;
  const cr = fmtC(garage.getCR());
  const gem = fmtC(garage.getGEM());
  for (const [id, v] of [['homeCr', cr], ['homeGem', gem], ['shopCr', cr], ['shopGem', gem], ['garageCr', cr], ['garageGem', gem], ['tuneCr', cr], ['stageCr', cr], ['stageGem', gem], ['hubCr', cr], ['hubGem', gem]]) {
    const el = $(id); if (el) el.textContent = v;
  }
  for (const [id, raw] of [['homeCrChip', garage.getCR()], ['homeGemChip', garage.getGEM()], ['shopCr', garage.getCR()], ['shopGem', garage.getGEM()]]) {
    const el = $(id); if (el && el.parentElement && el.parentElement.classList && el.parentElement.classList.contains('cur-chip')) el.parentElement.title = String(raw);
  }
  const hc = $('homeCrChip'); if (hc) hc.title = String(garage.getCR()) + ' CR';
  const hg = $('homeGemChip'); if (hg) hg.title = String(garage.getGEM()) + ' GEM';
}

function refreshHomeCarPlate() {
  const def = garage.getShowcaseDef(); if (!def) return;
  const st = garage.getStats(def.id);
  const spec = garage.getCarSpec(def.id);
  const cat = garage.CATEGORY_INFO[def.cat];
  const ci = garage.CLASS_INFO[def.cls] || { label: 'CLASS ' + def.cls, color: '#9fb0c6' };
  const catEl = $('cpCat'); if (catEl) { catEl.textContent = cat.label; catEl.style.setProperty('--catc', cat.color); }
  const brandEl = $('cpBrand'); if (brandEl) brandEl.innerHTML = `${garage.brandBadgeHTML(def.brand, 26)}<span>${escHtml(def.brand || 'VZ')}</span>`;
  const clsEl = $('cpClass'); if (clsEl) { clsEl.innerHTML = `<em>CLASS</em><b>${def.cls}</b>`; clsEl.style.setProperty('--cc', ci.color); clsEl.className = 'hp-class cls-badge c-' + def.cls; }
  const catEl0 = $('cpCat'); const cati = garage.CATEGORY_INFO[def.cat] || { label: String(def.cat || '').toUpperCase(), color: '#2ad8ff' };
  if (catEl0) { catEl0.textContent = cati.label; catEl0.className = 'hp-cat cat-pill cp-' + def.cat; catEl0.style.setProperty('--catc', cati.color); }
  const n = $('cpName'); if (n) { n.textContent = def.name; fitDisplayName(n, 44, 20); }
  const pr = $('cpPr'); if (pr) pr.textContent = st.pr;
  const mx = $('cpMax'); if (mx) mx.textContent = spec ? spec.maxPr : '-';
}
// v18 — display name autofit: keeps long names (LAMBORGHINI HURACAN STO · MERCEDES-BENZ C-CLASS W202) on ONE unbroken line
function fitDisplayName(el, maxPx, minPx) {
  if (!el) return;
  try {
    el.style.whiteSpace = 'nowrap';
    let px = maxPx;
    el.style.fontSize = px + 'px';
    let guard = 0;
    while (el.scrollWidth > el.clientWidth + 1 && px > minPx && guard++ < 60) { px -= 1; el.style.fontSize = px + 'px'; }
    // v19: never cut a car name — if it still overflows at the minimum size, wrap cleanly on word boundaries (keep-all)
    if (el.scrollWidth > el.clientWidth + 1) { el.style.whiteSpace = 'normal'; el.style.wordBreak = 'keep-all'; el.style.overflowWrap = 'normal'; el.style.lineHeight = '1.04'; }
  } catch (e) {}
}

function refreshModeCars() {
  for (const cat of garage.CATEGORY_ORDER) {
    const def = garage.getEquippedDef(cat);
    if (!def) {
      document.querySelectorAll(`[data-car-name="${cat}"]`).forEach((el) => { el.textContent = '차량 미보유'; });
      document.querySelectorAll(`[data-car-pr="${cat}"]`).forEach((el) => { el.textContent = '—'; });
      continue;
    }
    const st = garage.getStats(def.id);
    document.querySelectorAll(`[data-car-name="${cat}"]`).forEach((el) => { el.textContent = def.name; });
    document.querySelectorAll(`[data-car-pr="${cat}"]`).forEach((el) => { el.textContent = st.pr; });
  }
}

function syncShowroomToGarage() {
  if (!showroom) return;
  const id = garage.getShowcaseId();
  // v15 — brand-new accounts show the tutorial loaner (BMW M4 GT3 Evo) in the showroom until they buy a car
  if (!garage.isOwned(id) && id !== garage.TUTORIAL_LOANER_ID) return;
  showroom.setCar(garage.getAppearance(id));
}

function stepShowcase(dir) {
  const def = garage.cycleShowcase(dir);
  if (!def) return;
  if (showroom) showroom.setCar(garage.getAppearance(def.id), { animate: true, dir });
  if (audio && audio.unlock) audio.unlock();
  if (audio && audio.ui) audio.ui('swipe');   // v20: sleek CC0 whoosh on the snappy 0.2 s cross-slide
}

// ---- shop / dealership (v10: class badges + class filter) ----
function clsRank(cls) { return Math.max(0, garage.CLASS_ORDER.indexOf(cls)); }
function sortByClassThenPR(list) {
  return list.slice().sort((a, b) => clsRank(a.cls) - clsRank(b.cls) || garage.getCarSpec(a.id).pr - garage.getCarSpec(b.id).pr || (a.price || 0) - (b.price || 0));
}
function groupByClassList(list) {
  return garage.CLASS_ORDER.map((cls) => ({ cls, items: list.filter((c) => c.cls === cls) })).filter((g) => g.items.length);
}
function stripClsHeadHTML(cls, extra) {
  const ci = garage.CLASS_INFO[cls] || { label: 'CLASS ' + cls, color: '#9fb0c6', ko: '' };
  return `<div class="strip-cls-head" style="--cc:${ci.color}"><span class="sch-badge"><em>CLASS</em><b>${cls}</b></span><i></i><em class="sch-txt">${escHtml(extra || ci.ko || '')}</em></div>`;
}
function shopDefs() {
  if (ui.shopTab === 'parts') return [];
  if (ui.firstCarMode) {
    // v15 tutorial first-car step: the street D starter (SUBARU IMPREZA WRX STI · 7,500 CR) + other street D cars
    const d = garage.CARS.filter((c) => c.cls === 'D' && c.cat === 'street');
    const cr = garage.getCR();
    const newAff = d.filter((c) => !garage.isOwned(c.id) && c.price <= cr);
    if (newAff.length) return sortByClassThenPR(newAff);
    const aff = d.filter((c) => c.price <= cr);
    return sortByClassThenPR(aff.length ? aff : d);
  }
  const catList = garage.carsByCat(ui.shopTab).filter((c) => !c.hiddenFromShop && !c.notForSale);   // v19: early-bird gift cars are never sold in the shop
  const list = ui.shopCls === 'ALL' ? catList : catList.filter((c) => c.cls === ui.shopCls);
  return sortByClassThenPR(list.length ? list : catList);
}
function shopCurrentDef() {
  const list = shopDefs(); if (!list.length) return null;
  ui.shopIndex = ((ui.shopIndex % list.length) + list.length) % list.length;
  return list[ui.shopIndex];
}
function clsBadgeHTML(cls) {
  const ci = garage.CLASS_INFO[cls] || { label: 'CLASS ' + cls, color: '#9fb0c6' };
  return `<span class="cls-badge c-${cls}" style="--cc:${ci.color}"><em>CLASS</em><b>${cls}</b></span>`;
}
function catPillHTML(cat) {
  const ci = garage.CATEGORY_INFO[cat] || { label: String(cat || '').toUpperCase(), color: '#cfd8e6' };
  return `<span class="cat-pill cp-${cat}" style="--catc:${ci.color}">${ci.label}</span>`;
}

// ============================================================================
// v21 DEALS — weekly featured car (Mon 00:00 KST) + daily parts bundles (00:00 KST)
// ============================================================================
function dealUnlockAudio() { try { if (audio) audio.unlock(); if (bgm) bgm.unlock(); } catch (e) {} }
function dealCdText(ms) {
  ms = Math.max(0, ms);
  const sTot = Math.floor(ms / 1000), d = Math.floor(sTot / 86400), hh = Math.floor((sTot % 86400) / 3600), mm = Math.floor((sTot % 3600) / 60), ss = sTot % 60;
  const p2 = (n) => String(n).padStart(2, '0');
  if (d >= 1) return `D-${d} ${p2(hh)}:${p2(mm)}`;
  return `${p2(hh)}:${p2(mm)}:${p2(ss)}`;
}
function dealSeenKey(kind) { return kind === 'popup' ? 'apex.deals.popupDay' : kind === 'off' ? 'apex.deals.dontShowDay' : 'apex.deals.seenDay'; }
function dealToday() { return String(garage.kstDayIndex(Date.now())); }
function dealIsSeenToday() { try { return localStorage.getItem(dealSeenKey('seen')) === dealToday(); } catch (e) { return false; } }
function dealMarkSeen() { try { localStorage.setItem(dealSeenKey('seen'), dealToday()); } catch (e) {} updateDealsBadge(); }
function dealWeeklyCardHTML(w, compact) {
  if (!w) return '';
  const c = w.def;
  const cls = (garage.CLASS_INFO[w.cls] || {}).color || '#9fb0c6';
  return `<article class="deal-card deal-weekly ${compact ? 'compact' : ''}" style="--dc:${cls}">
    <div class="dc-tag"><i>WEEKLY CAR</i><em>주간 차량 특가</em><span class="dc-off">-${w.discountPct}%</span></div>
    <div class="dc-main">
      <div class="dc-cls">${w.cls}</div>
      <div class="dc-info"><b class="dc-name">${escHtml(c.name)}</b><em class="dc-sub">${escHtml((garage.CATEGORY_INFO[c.cat] || {}).label || c.cat)} · CLASS ${w.cls}</em></div>
    </div>
    <div class="dc-foot">
      <div class="dc-price"><s>${garage.formatCR(w.basePrice)} CR</s><b>${garage.formatCR(w.price)} <i class="cur-cr">CR</i></b></div>
      <div class="dc-end"><label>RESETS IN</label><span data-deal-cd="week">${dealCdText(w.endsAt - Date.now())}</span></div>
      ${w.owned ? `<span class="dc-owned">보유 중 ✓</span>` : `<button class="dc-buy" data-deal-car="${w.carId}" type="button">구매</button>`}
    </div>
  </article>`;
}
function dealDailyCardHTML(dl, compact) {
  const p = dl.pack; const pInfo = p.part === 'all' ? { icon: '📦', name: '올인원 키트', color: '#ffd166' } : garage.PART_INFO[p.part];
  return `<article class="deal-card deal-daily ${compact ? 'compact' : ''}" style="--dc:${pInfo.color}">
    <div class="dc-tag"><i>DAILY BUNDLE</i><em>일일 부품 특가</em><span class="dc-off">-${dl.discountPct}%</span></div>
    <div class="dc-main">
      <div class="dc-cls">${pInfo.icon}</div>
      <div class="dc-info"><b class="dc-name">${escHtml(p.name)}</b><em class="dc-sub">${p.part === 'all' ? '모든 튜닝 부품 각 ' + p.amount + '개' : '부품 번들 · ' + p.cur}</em></div>
    </div>
    <div class="dc-foot">
      <div class="dc-price"><s>${garage.formatCR(dl.basePrice)} ${p.cur}</s><b>${garage.formatCR(dl.price)} <i class="cur-${p.cur === 'GEM' ? 'gem' : 'cr'}">${p.cur}</i></b></div>
      <div class="dc-end"><label>RESETS IN</label><span data-deal-cd="day">${dealCdText(dl.endsAt - Date.now())}</span></div>
      <button class="dc-buy" data-deal-pack="${p.id}" data-deal-price="${dl.price}" type="button">구매</button>
    </div>
  </article>`;
}
function renderDealsModal() {
  const body = $('dealsBody'); if (!body) return;
  const w = garage.getWeeklyDeal(), d = garage.getDailyDeal();
  body.innerHTML = `
    <section class="dm-sec"><h4><b>WEEKLY</b><em>주간 차량 특가 · 매주 월요일 00:00 KST 갱신</em></h4><div class="dm-cards">${dealWeeklyCardHTML(w)}</div></section>
    <section class="dm-sec"><h4><b>DAILY</b><em>일일 부품 특가 · 매일 자정 00:00 KST 갱신</em></h4><div class="dm-cards">${d.deals.map((dl) => dealDailyCardHTML(dl)).join('')}</div></section>`;
  dealMarkSeen();
}
// v22 (#23992) — DEALS rotating mini ticker (top-right, below SHOP): cross-fades through the active weekly/daily deals every ~4 s
const dealTick = { idx: 0, items: [], dayKey: '' };
function dealTickerItems() {
  const items = [];
  try {
    const w = garage.getWeeklyDeal();
    if (w) items.push({ tag: 'WEEKLY', off: w.discountPct, name: w.def ? w.def.name : '주간 차량', cd: 'week' });
    const d = garage.getDailyDeal();
    for (const dl of (d.deals || [])) {
      const p = dl.pack || {};
      const nm = p.part === 'all' ? '올인원 튜닝 키트' : ((garage.PART_INFO[p.part] || {}).name || String(p.part || '부품')).replace(/^[^A-Za-z가-힣]+/, '');
      items.push({ tag: 'DAILY', off: dl.discountPct, name: nm, cd: 'day' });
    }
  } catch (e) {}
  if (!items.length) items.push({ tag: 'DEALS', off: 0, name: '오늘의 특가를 확인하세요', cd: 'day' });
  return items;
}
function dealTickerRender(animate) {
  const el = $('dealsTick'); if (!el) return;
  const key = dealToday();
  if (dealTick.dayKey !== key || !dealTick.items.length) { dealTick.items = dealTickerItems(); dealTick.dayKey = key; dealTick.idx = 0; }
  const it = dealTick.items[dealTick.idx % dealTick.items.length];
  el.classList.remove('in'); void el.offsetWidth;
  el.innerHTML = `<i>${it.tag}</i><b>${it.off ? '-' + it.off + '%' : '특가'}</b><em>${escHtml(it.name)}</em>`;
  if (animate !== false) el.classList.add('in');
}
function dealTickerNext() {
  if (state.screen !== 'home') return;
  if (dealTick.dayKey !== dealToday()) { dealTick.items = dealTickerItems(); dealTick.dayKey = dealToday(); dealTick.idx = 0; }
  else dealTick.idx = (dealTick.idx + 1) % Math.max(1, dealTick.items.length);
  dealTickerRender(true);
}
function updateDealsBadge() {
  const dot = $('dealsDot'), cd = $('dealsCd');
  if (dot) dot.classList.toggle('on', !dealIsSeenToday());
  if (cd) { const d = garage.getDailyDeal(); cd.textContent = dealCdText(d.endsAt - Date.now()); }
  document.querySelectorAll('[data-deal-cd="week"]').forEach((el) => { el.textContent = dealCdText(garage.kstWeekEndsAt(Date.now()) - Date.now()); });
  document.querySelectorAll('[data-deal-cd="day"]').forEach((el) => { el.textContent = dealCdText(garage.kstDayEndsAt(Date.now()) - Date.now()); });
  dealTickerRender(false);
}
function openDealsModal() {
  dealUnlockAudio();
  const m = $('dealsModal'); if (!m) return;
  renderDealsModal();
  m.classList.remove('hidden');
  if (audio && audio.ui) audio.ui('open');
  updateDealsBadge();
}
function closeDealsModal() { const m = $('dealsModal'); if (m) m.classList.add('hidden'); }
function renderDealPopup() {
  const body = $('dealPopupBody'); if (!body) return;
  const w = garage.getWeeklyDeal(), d = garage.getDailyDeal();
  body.innerHTML = dealWeeklyCardHTML(w, true) + d.deals.map((dl) => dealDailyCardHTML(dl, true)).join('');
}
function showDealPopupIfDue() {
  try {
    if (state.screen !== 'home' || document.body.classList.contains('in-race')) return;
    if (dealIsSeenToday()) return;
    if (localStorage.getItem(dealSeenKey('popup')) === dealToday()) return;
    const pop = $('dealPopup'); if (!pop) return;
    if (!$('dealsModal').classList.contains('hidden')) return;
    renderDealPopup();
    pop.classList.remove('hidden');
    dealMarkSeen();
  } catch (e) {}
}
function closeDealPopup(rememberToday) {
  const pop = $('dealPopup'); if (pop) pop.classList.add('hidden');
  try {
    localStorage.setItem(dealSeenKey('popup'), dealToday());
    const cb = $('dealDontToday');
    if (rememberToday || (cb && cb.checked)) localStorage.setItem(dealSeenKey('off'), dealToday());
  } catch (e) {}
}
function dealsAfterBuy(ok, msg) {
  if (ok) {
    if (audio && audio.ui) audio.ui('buy');
    showHomeToast(msg);
    try { cloud.saveNow(); } catch (e) {}
    renderDealsModal(); renderDealPopup(); refreshCreditsUI();
    if (!$('shop').classList.contains('hidden')) renderShop(0);
  } else if (audio && audio.ui) audio.ui('back');
}
function buyDealCar(carId) {
  const w = garage.getWeeklyDeal();
  if (!w || w.carId !== carId || w.owned) return;
  const res = garage.buyCarAtPrice(carId, w.price);
  if (res.ok) { admin.logActivity('buy', `${res.car.name} 주간 특가 구매 (-${garage.formatCR(res.spent)} CR)`); dealsAfterBuy(true, `<b>${escHtml(res.car.name)}</b> 주간 특가 구매 완료! · -${w.discountPct}%`); }
  else { dealsAfterBuy(false, res.reason === 'cr' ? `CR이 부족합니다 · ${garage.formatCR(res.need)} CR 더 필요` : (res.reason === 'owned' ? '이미 보유 중인 차량입니다' : '구매할 수 없습니다')); }
}
function buyDealPack(packId, price) {
  const d = garage.getDailyDeal(); const dl = d.deals.find((x) => x.packId === packId);
  if (!dl || Math.round(Number(price)) !== dl.price) return;
  const res = garage.buyPartsPackAtPrice(packId, dl.price);
  if (res.ok) { admin.logActivity('shop', `일일 특가 ${res.pack.name} 구매 (-${garage.formatCR(res.spent)} ${res.cur})`); dealsAfterBuy(true, `<b>${escHtml(res.pack.name)}</b> 특가 구매 완료! · -${dl.discountPct}%`); }
  else { dealsAfterBuy(false, res.reason === 'gem' ? `GEM이 부족합니다 · ${res.need} GEM 더 필요` : `CR이 부족합니다 · ${garage.formatCR(res.need)} CR 더 필요`); }
}
function shopDealPrice(def) {
  try {
    const w = garage.getWeeklyDeal();
    if (w && w.carId === def.id && !garage.isOwned(def.id)) return { price: w.price, base: w.basePrice, pct: w.discountPct };
  } catch (e) {}
  return null;
}
// v21 WHAT'S NEW — shown once per app version
function maybeShowWhatsNew() {
  try {
    if (state.screen !== 'home' || document.body.classList.contains('in-race')) return;
    if (localStorage.getItem('apex.whatsNewV') === String(APP_VERSION)) return;
    const m = $('whatsNewModal'); if (!m) return;
    m.classList.remove('hidden');
  } catch (e) {}
}
function closeWhatsNew() {
  const m = $('whatsNewModal'); if (m) m.classList.add('hidden');
  try { localStorage.setItem('apex.whatsNewV', String(APP_VERSION)); } catch (e) {}
}

function renderPartsShop() {
  const wrap = $('partsShop'); if (!wrap) return;
  const parts = garage.getParts();
  const SHORT = { engine: '엔진', brake: '브레이크', tire: '타이어·서스', nitro: '니트로·부스트' };
  const wDeal = garage.getWeeklyDeal(), dDeal = garage.getDailyDeal();
  const gridPacks = garage.PART_PACKS.filter((pk) => pk.part !== 'all');   // 8 packs → balanced 4×2 grid (4 CR + 4 GEM)
  const totalParts = garage.PART_IDS.reduce((n, id) => n + (parts[id] || 0), 0);
  const cardHTML = (pk) => {
    const pInfo = garage.PART_INFO[pk.part];
    const bal = pk.cur === 'GEM' ? garage.getGEM() : garage.getCR();
    const can = bal >= pk.price;
    return `<article class="pack-card ${pk.cur === 'GEM' ? 'gem' : 'cr'}">
      <div class="pc-top"><span class="pc-ico">${pInfo.icon}</span><span class="pc-amt">×${pk.amount}</span><span class="pc-cur">${pk.cur}</span></div>
      <b class="pc-name">${escHtml(SHORT[pk.part] || pInfo.name)} 키트 ×${pk.amount}</b>
      <div class="pc-foot"><span class="pc-price">${garage.formatCR(pk.price)} <i class="cur-${pk.cur === 'GEM' ? 'gem' : 'cr'}">${pk.cur}</i></span><button class="pc-buy ${can ? '' : 'lack'}" data-pack-buy="${pk.id}" type="button" ${can ? '' : 'disabled'}>${can ? '구매' : '부족'}</button></div>
    </article>`;
  };
  wrap.innerHTML = `
    <div class="parts-head">
      <div class="parts-title"><p class="panel-kicker">/// SPRINT SHOP</p><h2 class="panel-title"><b>PARTS SHOP</b><em>튜닝 부품 상점</em></h2></div>
      <div class="parts-have">
        ${garage.PART_IDS.map((id) => `<div class="parts-have-row"><i>${garage.PART_INFO[id].icon}</i><span>${SHORT[id]}</span><b>${parts[id] || 0}</b></div>`).join('')}
      </div>
    </div>
    <section class="parts-deals">
      <h3 class="ps-sec-head"><b>DEALS</b><em>특가 · 매주 월요일 / 매일 자정 갱신</em></h3>
      <div class="ps-deal-row">
        ${dealWeeklyCardHTML(wDeal, true)}
        ${dDeal.deals.map((dl) => dealDailyCardHTML(dl, true)).join('')}
      </div>
    </section>
    <section class="parts-grid-sec">
      <h3 class="ps-sec-head"><b>PARTS</b><em>부품 · CR / GEM 번들</em></h3>
      <div class="parts-grid">${gridPacks.map(cardHTML).join('')}</div>
    </section>
    <p class="acct-note">레이스 완주(순위 · 클래스) · 최후의 승자/감염 모드 · 시즌 스테이지에서도 튜닝 부품이 드롭됩니다. 부품은 클라우드 저장에 함께 보관돼요.</p>`;
  const ow = $('shopOwned'); if (ow) ow.innerHTML = `<label>PARTS</label> <b>${totalParts}</b> <i>/</i> <span>보유 부품</span>`;
  for (const c of ['drift', 'street', 'f1']) { const el = $('cnt_' + c); if (el) el.textContent = garage.carsByCat(c).filter((x) => !x.hiddenFromShop && !x.notForSale).length; }
  updateDealsBadge();
}
function renderShop(dir = 0) {
  if ($('shop').classList.contains('hidden')) return;
  const spEl = $('shop');
  const banner = $('shopTutorialBanner'); if (banner) banner.classList.toggle('hidden', !ui.firstCarMode);
  document.querySelectorAll('#shopTabs .dtab').forEach((b) => b.classList.toggle('on', b.dataset.stab === ui.shopTab));
  if (ui.shopTab === 'parts') {
    spEl.classList.add('parts-mode');
    const ps = $('partsShop'); if (ps) ps.classList.remove('hidden');
    renderPartsShop();
    refreshCreditsUI();
    return;
  }
  spEl.classList.remove('parts-mode');
  const ps0 = $('partsShop'); if (ps0) ps0.classList.add('hidden');
  const list = shopDefs(); if (!list.length) return;
  const def = shopCurrentDef();
  const cat = garage.CATEGORY_INFO[def.cat];
  const st = garage.getStats(def.id);
  const spec = garage.getCarSpec(def.id);
  const owned = garage.isOwned(def.id), eq = garage.isEquipped(def.id);
  const cr = garage.getCR();
  document.querySelectorAll('#shopTabs .dtab').forEach((b) => b.classList.toggle('on', b.dataset.stab === ui.shopTab));
  for (const c of ['drift', 'street', 'f1']) { const el = $('cnt_' + c); if (el) el.textContent = garage.carsByCat(c).filter((x) => !x.hiddenFromShop && !x.notForSale).length; }
  // class filter chips → v18 slim vertical D~S rail on the far left
  const cf = $('shopClsFilter');
  if (cf) {
    cf.innerHTML = ['ALL', ...garage.CLASS_ORDER].map((k) => {
      const ci = k === 'ALL' ? { label: '전체', ko: 'ALL', color: '#dfe8f5' } : garage.CLASS_INFO[k];
      const shopable = garage.carsByCat(ui.shopTab).filter((c) => !c.hiddenFromShop && !c.notForSale);
      const cnt = k === 'ALL' ? shopable.length : shopable.filter((c) => c.cls === k).length;
      return `<button class="clsf ${k === 'ALL' ? 'all' : 'cls'} ${ui.shopCls === k ? 'on' : ''}" data-shop-cls="${k}" type="button" style="--cc:${ci.color}" title="${k === 'ALL' ? '전체 클래스' : 'CLASS ' + k}"><b>${k === 'ALL' ? 'ALL' : k}</b><em>${cnt}</em></button>`;
    }).join('');
  }
  const tierNames = ['STOCK', 'SPORT', 'PRO', 'HYPER'];
  const caps = garage.getCarCapabilities(def.id);
  // v18 — borderless typography stats overlay with current › max-tune preview numbers
  const mxS = garage.getMaxStats(def.id);
  const topMax = Math.round(120 + mxS.ratings.topSpeed * 2.3);
  const accMax = Math.max(2.2, Math.round((9.6 - mxS.ratings.accel * 0.062) * 10) / 10);
  const gripMax = Math.round(mxS.ratings.grip), boostMax = Math.round(mxS.ratings.boost);
  const prPct = clamp(Math.round((st.pr / Math.max(1, spec.maxPr)) * 100), 4, 100);
  const numPair = (cur, mxv, dec) => {
    const cTxt = dec ? Number(cur).toFixed(1) : String(Math.round(cur));
    const up = dec ? (mxv > cur + 0.05) : (mxv > cur + 0.49);
    return `<span class="st-pill">${cTxt}</span>${up ? `<i class="sh-up" aria-hidden="true">›</i><span class="st-pill up">${dec ? Number(mxv).toFixed(1) : Math.round(mxv)}</span>` : ''}`;
  };
  const shIco = {
    speed: '<svg class="st-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 16.5 A8 8 0 1 1 20 16.5"/><path d="M12 16.5 L16.4 9.6"/><circle cx="12" cy="16.5" r="1.5"/></svg>',
    accel: '<svg class="st-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M13 3 L5 13.5 H11 L9.5 21 L19 10 H12.6 Z"/></svg>',
    grip: '<svg class="st-ico" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.2"/><circle cx="12" cy="12" r="2.8"/><path d="M12 3.8 V9.2 M12 14.8 V20.2 M3.8 12 H9.2 M14.8 12 H20.2"/></svg>',
    nitro: '<svg class="st-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3 C15 7 18 9.4 18 13.5 A6 6 0 0 1 6 13.5 C6 11 7.4 9.4 9 7.6 C9.4 9.4 10.3 10.2 11 10.4 C10.2 8 10.8 5.4 12 3 Z"/></svg>',
    tune: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="3.2"/><path d="M12 3 V6 M12 18 V21 M3 12 H6 M18 12 H21 M5.6 5.6 L7.8 7.8 M16.2 16.2 L18.4 18.4 M18.4 5.6 L16.2 7.8 M7.8 16.2 L5.6 18.4"/></svg>',
    paint: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 8.5 C5 6.6 7.5 5 12 5 C16.5 5 19 6.6 19 8.5 V11 C19 12.6 16.6 13.6 13 13.8 V16 A2.4 2.4 0 0 1 10.6 18.4 H10.2 A2.4 2.4 0 0 1 7.8 16 H7.2 C5.9 15.6 5 14.4 5 12.6 Z"/></svg>',
    driver: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8.4" r="3.8"/><path d="M4.6 20.4 C4.8 15.8 7.8 13.8 12 13.8 C16.2 13.8 19.2 15.8 19.4 20.4"/></svg>',
  };
  const info = $('shopInfo');
  if (info) info.innerHTML = `
    <div class="sh-head">
      <div class="sh-brand">${garage.brandBadgeHTML(def.brand, 34)}<span>${escHtml(def.brand || 'SPRINT')}</span></div>
      <div class="sh-badges">${clsBadgeHTML(def.cls)}<span class="sh-cat cp-${def.cat}" style="--catc:${cat.color}"><b>${cat.label}</b><em>${cat.ko || ''}</em></span>${owned ? `<span class="sh-own">${eq ? '장착 중' : '보유 중'}</span>` : ''}</div>
    </div>
    <h2 class="sh-name">${escHtml(def.name)}</h2>
    <p class="sh-tag">${escHtml(def.tagline || '')}</p>
    <div class="sh-rankrow"><label>RANK</label><b>${st.pr}</b><span class="sh-max">MAX <b>${spec.maxPr}</b></span></div>
    <div class="sh-prbar"><i style="width:${prPct}%"></i></div>
    <ul class="sh-stats">
      <li>${shIco.speed}<span class="st-lbl"><b>TOP SPEED</b><em>최고속도 · km/h</em></span><div>${numPair(spec.topKmh, topMax, false)}</div></li>
      <li>${shIco.accel}<span class="st-lbl"><b>ACCEL</b><em>가속 · 0–100</em></span><div>${numPair(spec.zeroTo100, accMax, true)}</div></li>
      <li>${shIco.grip}<span class="st-lbl"><b>HANDLING</b><em>핸들링 · grip</em></span><div>${numPair(spec.grip, gripMax, false)}</div></li>
      <li>${shIco.nitro}<span class="st-lbl"><b>NITRO</b><em>니트로 · boost</em></span><div>${numPair(spec.boost, boostMax, false)}</div></li>
    </ul>
    <div class="sh-tiles">
      <button class="sh-tile" data-shop-tile="tune" type="button" title="성능 튜닝">${shIco.tune}<b>TUNE</b><em>튜닝</em></button>
      <button class="sh-tile" data-shop-tile="paint" type="button" title="외관 · 도색">${shIco.paint}<b>PAINT</b><em>도색</em></button>
      <button class="sh-tile" data-shop-tile="driver" type="button" title="드라이버 계정">${shIco.driver}<b>DRIVER</b><em>드라이버</em></button>
    </div>`;
  fitDisplayName(info && info.querySelector('.sh-name'), 34, 17);
  const cnt = $('shopCount'); if (cnt) cnt.innerHTML = `<b>${ui.shopIndex + 1}</b> / ${list.length}`;
  const ownCnt = $('shopOwned'); if (ownCnt) ownCnt.innerHTML = `<label>OWNED</label> <b>${garage.ownedIds().length}</b> <i>/</i> <span>${garage.CARS.length}</span>`;
  // v18 — one clean horizontal bottom strip (owned = accent border, unowned = dim + price)
  const strip = $('shopStrip');
  if (strip) {
    strip.innerHTML = list.map((c, i) => {
      const own = garage.isOwned(c.id), eqd = garage.isEquipped(c.id);
      const wdS = own ? null : shopDealPrice(c);
      return `<button class="dl-card cls-${c.cls} ${i === ui.shopIndex ? 'on' : ''} ${own ? 'owned' : 'locked'}" data-shop-idx="${i}" type="button" title="${escHtml(c.name)}"><span class="dlc-cls">${c.cls}</span><span class="dlc-txt"><span class="dlc-name">${escHtml(c.name)}</span><em class="dlc-pr">${own ? (eqd ? '장착 중' : '보유') : (wdS ? `<i class="dlc-deal">-${wdS.pct}%</i> ` + garage.formatCR(wdS.price) + ' CR' : garage.formatCR(c.price) + ' CR')}</em></span></button>`;
    }).join('');
    const active = strip.querySelector('.dl-card.on');
    if (active && active.scrollIntoView) { try { active.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' }); } catch (e) {} }
  }
  const priceEl = $('shopPrice');
  const sDeal = owned ? null : shopDealPrice(def);
  const buyPrice = sDeal ? sDeal.price : def.price;
  if (priceEl) priceEl.innerHTML = owned ? (eq ? '장착 중' : '보유 완료') : (sDeal ? `<i class="sp-deal">WEEKLY DEAL -${sDeal.pct}%</i><s>${garage.formatCR(sDeal.base)}</s> ${garage.formatCR(sDeal.price)}<em>CR</em>` : `${garage.formatCR(def.price)}<em>CR</em>`);
  const act = $('shopAction');
  if (act) {
    act.classList.remove('equip', 'equipped', 'poor');
    act.dataset.car = def.id;
    if (owned && eq) { act.textContent = '장착 중 ✓'; act.disabled = true; act.classList.add('equipped'); }
    else if (owned) { act.textContent = '장착하기'; act.disabled = false; act.classList.add('equip'); }
    else if (cr < buyPrice) { act.textContent = `재화 부족 · ${garage.formatCR(buyPrice)} CR`; act.disabled = false; act.classList.add('poor'); }
    else { act.textContent = `구매하기 · ${garage.formatCR(buyPrice)} CR${sDeal ? ' (-' + sDeal.pct + '%)' : ''}`; act.disabled = false; }
  }
  if (showroom) showroom.setCar(garage.getAppearance(def.id), dir ? { animate: true, dir } : {});
  refreshCreditsUI();
  updateShowroomShift();
}
function prefetchShopNeighbors() {
  try {
    const list = shopDefs(); const n = list.length; if (!n) return;
    for (const off of [1, -1, 2]) {
      const c = list[(ui.shopIndex + off + n * 4) % n];
      if (c && c.modelKey) prefetchModelBytes(c.modelKey);
    }
  } catch (e) {}
}
function shopStep(d) {
  if ($('shop').classList.contains('hidden')) return;
  const n = shopDefs().length; if (!n) return;
  ui.shopIndex = (ui.shopIndex + d + n) % n;
  if (audio && audio.ui) audio.ui('swipe');
  renderShop(d);
  prefetchShopNeighbors();
}
function updateShowroomShift() {
  if (!showroom || !showroom.setViewShift) return;
  const shopOpen = !$('shop').classList.contains('hidden');
  const tuneOpen = !$('tuning').classList.contains('hidden');
  const garageOpen = $('garageView') && !$('garageView').classList.contains('hidden');
  let shift = 0;
  if (shopOpen) shift = -Math.round(window.innerWidth * 0.185);   // v20: nudge the car right so the shop stat panels never cross the nose
  else if (tuneOpen) shift = -Math.round(window.innerWidth * 0.075);
  else if (garageOpen) shift = Math.round(window.innerWidth * 0.06);
  // v15 — on HOME keep the hero car framed centre-left, clear of the right-side LIVE RANK board
  else if (state.screen === 'home' || state.screen === 'title') shift = Math.round(window.innerWidth * (window.innerWidth <= 900 ? 0.015 : 0.125));   // v22 (#23591) — phones: keep the car centred (the old 12.5% shift slid it behind the garage pillar)
  showroom.setViewShift(shift);
  // v12 (user): cinematic auto-camera ONLY on HOME — SHOP / GARAGE / TUNE hold a steady view with manual drag only
  const inspectOpen = shopOpen || tuneOpen || garageOpen || !!($('preRaceModal') && !$('preRaceModal').classList.contains('hidden'));
  if (showroom.setSceneMode) showroom.setSceneMode(inspectOpen ? 'inspect' : 'home');
}
function openShop(tab, focusCarId) {
  if (tab === 'parts') { ui.shopTab = 'parts'; ui.firstCarMode = false; }
  else if (tab && garage.CATEGORY_INFO[tab]) { ui.shopTab = tab; ui.firstCarMode = false; }
  $('tuning').classList.add('hidden');
  if ($('garageView')) $('garageView').classList.add('hidden');
  document.body.classList.remove('garage-open');
  const list = shopDefs();
  const showcaseDef = garage.getShowcaseDef();
  const baseId = focusCarId || (showcaseDef && showcaseDef.cat === ui.shopTab ? showcaseDef.id : garage.getEquippedId(ui.shopTab));
  ui.shopIndex = Math.max(0, list.findIndex((c) => c.id === baseId));
  $('shop').classList.remove('hidden');
  document.body.classList.add('dealer-open');
  if (audio && audio.ui) audio.ui('switch');
  renderShop(0);
  prefetchShopNeighbors();
}
function closeShop() {
  $('shop').classList.add('hidden');
  document.body.classList.remove('dealer-open');
  ui.firstCarMode = false;
  updateShowroomShift();
  syncShowroomToGarage();
}

// ---- v14 4-SECOND CAR PURCHASE REVEAL CINEMATIC ----
const revealState = { def: null, timers: [], tutorial: false, from: 'shop' };
function clearRevealTimers() { for (const t of revealState.timers) clearTimeout(t); revealState.timers = []; }
function closePurchaseReveal(goShop) {
  clearRevealTimers();
  const el = $('purchaseReveal'); if (el) el.className = 'overlay reveal hidden';
  document.body.classList.remove('reveal-open');
  revealState.def = null; revealState.tutorial = false;
  if (showroom && showroom.setSceneMode) showroom.setSceneMode('inspect');
  updateShowroomShift();
  if (goShop) { const sp = $('shop'); if (sp) sp.classList.remove('hidden'); document.body.classList.add('dealer-open'); renderShop(0); }
}
function showPurchaseReveal(def, opts = {}) {
  if (!def) return;
  clearRevealTimers();
  revealState.def = def; revealState.tutorial = !!opts.tutorial; revealState.from = opts.from || 'shop';
  const el = $('purchaseReveal'); if (!el) return;
  // hide underlying shop/garage so the real 3D studio car shines through the transparent reveal stage
  for (const id of ['shop', 'garageView', 'tuning', 'preRaceModal', 'mailModal', 'account']) { const x = $(id); if (x) x.classList.add('hidden'); }
  document.body.classList.remove('dealer-open', 'garage-open', 'tune-open', 'prerace-open');
  const ci = garage.CLASS_INFO[def.cls] || { label: 'CLASS ' + def.cls, color: '#9fb0c6', ko: '' };
  const spec = garage.getCarSpec(def.id);
  const em = $('rvEmblem'); if (em) em.innerHTML = garage.brandBadgeHTML(def.brand, 92);
  const br = $('rvBrand'); if (br) br.textContent = def.brand || 'VZ';
  const md = $('rvModel'); if (md) md.textContent = def.model || def.name;
  const cl = $('rvClass'); if (cl) { cl.innerHTML = `<span class="cls-badge c-${def.cls}" style="--cc:${ci.color}"><em>CLASS</em><b>${def.cls}</b></span><span class="rv-pr">PR <b>${spec.pr}</b></span>`; }
  const tg = $('rvTag'); if (tg) tg.textContent = opts.tutorial ? '🎓 첫 CLASS D 차량 획득!' : '구매 완료 · 새 차량이 도착했습니다';
  const hint = $('rvHint'); if (hint) hint.textContent = opts.tutorial ? '다음: 🔧 TUNE에서 튜닝 부품으로 업그레이드한 뒤 PLAY로 첫 레이스에 출전하세요!' : '';
  el.className = 'overlay reveal'; // p1 -> p4 phase classes drive the 4s cinematic
  document.body.classList.add('reveal-open');
  if (showroom) {
    showroom.setCar(garage.getAppearance(def.id), { animate: true, dir: 1 });
    if (showroom.setSceneMode) showroom.setSceneMode('reveal');
    if (showroom.setViewShift) showroom.setViewShift(0);
  }
  // 0.0–0.4s blackout/lights warming · 0.4s lights on · 1.8s brand slam · 2.4–4.0 orbit hero hold · 4.0s buttons ready
  revealState.timers.push(setTimeout(() => { el.classList.add('lights-on'); try { if (audio) audio.gridRev(0); } catch (e) {} }, 420));
  revealState.timers.push(setTimeout(() => { el.classList.add('phase-slam'); try { if (audio) { audio.gridRev(1); if (audio.vz && !audio.vz('prestige', 0.95)) audio.ui('buy'); } } catch (e) {} }, 1850));
  revealState.timers.push(setTimeout(() => { try { if (audio && audio.vz) audio.vz('coin', 0.7, 1.04); } catch (e) {} }, 2400));
  revealState.timers.push(setTimeout(() => { el.classList.add('phase-hold'); }, 2450));
  revealState.timers.push(setTimeout(() => { el.classList.add('ready'); }, 4000));
  if (audio && audio.ui) audio.ui('buy');
  try { if (audio && audio.vz) audio.vz('coin', 0.65); } catch (e) {}
}
function openFirstCarShop() {
  ui.firstCarMode = true; ui.shopTab = 'street'; ui.shopCls = 'D'; ui.shopIndex = 0;
  const list = shopDefs();
  const si = list.findIndex((c) => c.id === garage.STARTER_ID);
  if (si >= 0) ui.shopIndex = si;
  const sp = $('shop');
  for (const id of ['tuning', 'garageView', 'preRaceModal']) { const x = $(id); if (x) x.classList.add('hidden'); }
  document.body.classList.remove('garage-open', 'tune-open', 'prerace-open');
  if (sp) sp.classList.remove('hidden');
  document.body.classList.add('dealer-open');
  renderShop(0);
  updateShowroomShift();
}

// ---- v10.1 GARAGE (my cars showcase: spec panel + horizontal car strip + bold CTA bar) ----
const garageUI = { tab: 'street', focusId: null };
// v11 (user fix): MY GARAGE shows ONLY the cars the player actually owns — no locked cards, no prices.
// Buying happens in SHOP (차량 상점), reachable from the garage action bar.
function garageList() { return sortByClassThenPR(garage.carsByCat(garageUI.tab).filter((c) => garage.isOwned(c.id))); }
function garageFocusDef() {
  const list = garageList(); if (!list.length) return null;
  const f = list.find((c) => c.id === garageUI.focusId);
  return f || garage.getEquippedDef(garageUI.tab) || list[0];
}
function isGarageOpen() { const el = $('garageView'); return !!el && !el.classList.contains('hidden'); }
function openGarage(tab, focusId) {
  const sd = garage.getShowcaseDef();
  let t = (tab && garage.CATEGORY_INFO[tab]) ? tab : (sd ? sd.cat : 'street');
  if (!garageList().length && tab == null) { const firstOwned = garage.CARS.find((c) => garage.isOwned(c.id)); if (firstOwned) t = firstOwned.cat; }
  garageUI.tab = t;
  const list = garageList();
  const eqId = garage.getEquippedId(t);
  garageUI.focusId = (focusId && list.some((c) => c.id === focusId)) ? focusId : (list.some((c) => c.id === eqId) ? eqId : (list[0] && list[0].id));
  $('shop').classList.add('hidden'); $('tuning').classList.add('hidden');
  document.body.classList.remove('dealer-open', 'tune-open');
  $('garageView').classList.remove('hidden');
  document.body.classList.add('garage-open');
  if (audio && audio.ui) audio.ui('switch');
  renderGarage(0);
}
function closeGarage() {
  if (!isGarageOpen()) return;
  $('garageView').classList.add('hidden');
  document.body.classList.remove('garage-open');
  updateShowroomShift();
  syncShowroomToGarage();
  refreshHomeCarPlate(); refreshCreditsUI();
}
function renderGarage(dir = 0) {
  if (!isGarageOpen()) return;
  const list = garageList();
  if (!list.length) {
    const stripEl = $('garageStrip'); if (stripEl) stripEl.innerHTML = '<p class="gr-empty">이 카테고리의 보유 차량이 없어요 · 상점에서 차량을 구매해 보세요!</p>';
    const gc0 = $('garageCount'); if (gc0) gc0.textContent = '0대 보유';
    const infoEl = $('garageSpec'); if (infoEl) infoEl.innerHTML = '';
    const eqB = $('garageEquip'); if (eqB) eqB.disabled = true;
    const tuneB = $('garageTune'); if (tuneB) tuneB.disabled = true;
    document.querySelectorAll('#garageTabs .gtab').forEach((b) => b.classList.toggle('on', b.dataset.gtab === garageUI.tab));
    refreshCreditsUI(); return;
  }
  const def = garageFocusDef(); if (!def) return;
  garageUI.focusId = def.id;
  const st = garage.getStats(def.id), spec = garage.getCarSpec(def.id);
  const cat = garage.CATEGORY_INFO[def.cat];
  const ci = garage.CLASS_INFO[def.cls] || { label: 'CLASS ' + def.cls, color: '#9fb0c6' };
  const owned = garage.isOwned(def.id), eq = garage.isEquipped(def.id);
  const stData = garage.getCarState(def.id);
  const cr = garage.getCR();
  document.querySelectorAll('#garageTabs .gtab').forEach((b) => b.classList.toggle('on', b.dataset.gtab === garageUI.tab));
  const ownedCnt = list.length;
  const gc = $('garageCount'); if (gc) gc.textContent = `${ownedCnt}대 보유`;
  const tuneLv = stData ? Object.values(stData.tune).reduce((a, b) => a + (Number(b) || 0), 0) : 0;
  const tuneMax = stData ? Object.keys(stData.tune).length * garage.TUNE_MAX : 20;
  const info = $('garageSpec');
  if (info) info.innerHTML = `
    <div class="dl-badges">${clsBadgeHTML(def.cls)}<span class="dl-cat cat-pill cp-${def.cat}" style="--catc:${cat.color}; background:${cat.color}">${cat.label}</span><span class="dl-owned">${eq ? '장착 중' : '보유 중'}</span></div>
    <span class="gr-brand">${garage.brandBadgeHTML(def.brand, 26)}<span>${escHtml(def.brand || 'VZ')}</span></span>
    <h2 class="gr-name">${escHtml(def.name)}</h2>
    <p class="dl-tag">${escHtml(def.tagline || '')}</p>
    <div class="dl-spec">
      <div class="dl-pr-row"><label>PERFORMANCE · PR</label><b>${st.pr}</b><span class="dl-prmax">MAX <b>${spec.maxPr}</b></span></div>
      <div class="dl-nums">
        <div class="dl-num"><span>TOP SPEED</span><b>${spec.topKmh}<small>km/h</small></b></div>
        <div class="dl-num"><span>0-100</span><b>${spec.zeroTo100.toFixed(1)}<small>s</small></b></div>
      </div>
      <div class="dl-bar"><label>TOP SPEED</label><div class="track"><i style="width:${clamp(Math.round(spec.topSpeed), 4, 100)}%"></i></div><b>${spec.topSpeed}</b></div>
      <div class="dl-bar"><label>ACCEL</label><div class="track"><i style="width:${clamp(Math.round(spec.accel), 4, 100)}%"></i></div><b>${spec.accel}</b></div>
      <div class="dl-bar"><label>GRIP</label><div class="track"><i style="width:${clamp(Math.round(spec.grip), 4, 100)}%"></i></div><b>${spec.grip}</b></div>
      <div class="dl-bar amber"><label>BOOST</label><div class="track"><i style="width:${clamp(Math.round(spec.boost), 4, 100)}%"></i></div><b>${spec.boost}</b></div>
      <p class="dl-cap"><b>${owned ? `튜닝 ${tuneLv} / ${tuneMax}` : '미보유 차량'}</b> · 풀튜닝 상한 PR ${spec.maxPr}</p>
    </div>`;
  const strip = $('garageStrip');
  if (strip) {
    strip.innerHTML = groupByClassList(list).map((g) => `${stripClsHeadHTML(g.cls, `${g.items.length}대 · PR순`)}` + g.items.map((c) => {
      const eqd = garage.isEquipped(c.id);
      return `<button class="gr-card cls-${c.cls} ${c.id === def.id ? 'on' : ''} owned" data-garage-id="${c.id}" type="button">
        <span class="grc-top"><span class="grc-cls">${c.cls}</span><em>${eqd ? '장착 중' : '보유'}</em></span>
        <b class="grc-name">${garage.brandBadgeHTML(c.brand, 15)}${escHtml(c.name)}</b>
        <span class="grc-foot"><span>PR ${garage.getStats(c.id).pr}</span><span>${garage.CATEGORY_INFO[c.cat].label}</span></span>
      </button>`;
    }).join('')).join('');
    const act = strip.querySelector('.gr-card.on');
    if (act && act.scrollIntoView) { try { act.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' }); } catch (e) {} }
  }
  const eqBtn = $('garageEquip');
  if (eqBtn) {
    eqBtn.classList.remove('equipped', 'poor', 'primary');
    eqBtn.disabled = false;
    if (eq) { eqBtn.textContent = '장착 중 ✓'; eqBtn.disabled = true; eqBtn.classList.add('equipped'); }
    else { eqBtn.textContent = '장착하기'; eqBtn.classList.add('primary'); }
  }
  const tuneBtn = $('garageTune'); if (tuneBtn) { tuneBtn.disabled = false; tuneBtn.title = ''; }
  if (showroom) showroom.setCar(garage.getAppearance(def.id), dir ? { animate: true, dir } : {});
  try { const gl = garageList(); const n = gl.length; const gi = Math.max(0, gl.findIndex((c) => c.id === def.id)); for (const off of [1, -1, 2]) { const c = gl[(gi + off + n * 4) % n]; if (c && c.modelKey) prefetchModelBytes(c.modelKey); } } catch (e) {}
  refreshCreditsUI();
  updateShowroomShift();
}
function garageStep(d) {
  const list = garageList(); if (!list.length) return;
  const cur = Math.max(0, list.findIndex((c) => c.id === garageUI.focusId));
  const next = list[(cur + d + list.length) % list.length];
  garageUI.focusId = next.id;
  garage.setShowcase(next.id);
  if (audio && audio.ui) audio.ui('switch');
  renderGarage(d);
}

function renderCredits() {
  const body = $('creditsBody'); if (!body) return;
  const byKey = {};
  for (const c of garage.CARS) { if (c.modelKey) (byKey[c.modelKey] = byKey[c.modelKey] || []).push(c.name); }
  const seen = new Set();
  const rows = [];
  for (const k of Object.keys(MODEL_DB)) {
    const d = MODEL_DB[k]; const cr = d.credit || {};
    const sig = `${cr.title}|${cr.author}|${cr.license}`;
    if (seen.has(sig)) { const r = rows.find((x) => x.sig === sig); if (r) r.games.push(...(byKey[k] || [])); continue; }
    seen.add(sig);
    rows.push({ sig, title: cr.title || d.file || k, author: cr.author || '-', license: cr.license || '-', source: cr.source || '', game: byKey[k] || [], games: [...(byKey[k] || [])] });
  }
  body.innerHTML = rows.map((r) => `<div class="cred-row">
      <div class="cred-main"><b>${escHtml(r.title)}</b><span>${escHtml(r.game.join(' · '))}</span></div>
      <div class="cred-meta"><em>${escHtml(r.author)}</em><i class="cred-lic">${escHtml(r.license)}</i>${r.source ? `<a href="${escHtml(r.source)}" target="_blank" rel="noopener">원본 출처 ↗</a>` : ''}</div>
    </div>`).join('') + `<p class="cred-foot">총 ${Object.keys(MODEL_DB).length}개 .glb 모델 탑재 · 자세한 라이선스 전문은 assets/CREDITS.md 참고</p>`;
}

// ---- v10 full-screen tuning bay: preview first, confirm purchase second ----
const tuneUI = { tab: 'perf', slot: 'body', carId: null, previewTune: null, previewLook: null, pending: null };
const LOOK_SLOTS = [
  ['body', '페인트'], ['wheelColor', '휠 컬러'], ['wheelStyle', '휠 디자인'],
  ['spoiler', '스포일러'], ['exhaust', '배기'], ['neon', '언더글로우'],
];
const capOf = (caps, slot) => (slot === 'body' ? !!caps.paint : !!caps[slot]);
function tuneLookAppearance(def, look) {
  const base = garage.getAppearance(def.id);
  return {
    ...base,
    color: garage.PAINTS[look.body] ? garage.PAINTS[look.body].hex : base.color,
    wheelColor: garage.WHEEL_COLORS[look.wheelColor] ? garage.WHEEL_COLORS[look.wheelColor].hex : base.wheelColor,
    neon: garage.NEONS[look.neon] ? garage.NEONS[look.neon].hex : 0,
    neonId: look.neon, bodyId: look.body, spoiler: look.spoiler, wheelStyle: look.wheelStyle, exhaust: look.exhaust,
  };
}
function ensureTuneState(def) {
  const st = garage.getCarState(def.id);
  if (!st) return;
  if (tuneUI.carId !== def.id || !tuneUI.previewTune || !tuneUI.previewLook) {
    tuneUI.carId = def.id;
    tuneUI.previewTune = { ...st.tune };
    tuneUI.previewLook = { ...st.look };
    tuneUI.pending = null;
    const caps = garage.getCarCapabilities(def.id);
    if (tuneUI.tab === 'look' && !capOf(caps, tuneUI.slot)) {
      const first = LOOK_SLOTS.find(([k]) => capOf(caps, k));
      tuneUI.slot = first ? first[0] : 'body';
    }
  }
}
function validatePending(def) {
  const st = garage.getCarState(def.id); if (!st || !tuneUI.pending) return null;
  const pend = tuneUI.pending;
  if (pend.type === 'tune') return pend.level > st.tune[pend.part] ? pend : null;
  if (pend.type === 'cosmetic') {
    // re-resolve price in case it was unlocked meanwhile
    const price = garage.cosmeticPrice(def.id, pend.slot, pend.key);
    pend.price = price == null ? 0 : price;
    return st.look[pend.slot] === pend.key ? null : pend;
  }
  return null;
}
function resetTunePreview() {
  const def = garage.getShowcaseDef(); if (!def) return;
  const st = garage.getCarState(def.id); if (!st) return;
  tuneUI.previewTune = { ...st.tune };
  tuneUI.previewLook = { ...st.look };
  tuneUI.pending = null;
  if (showroom) showroom.updateAppearance(garage.getAppearance(def.id));
}
function renderTuning() {
  const def = garage.getShowcaseDef(); if (!def) return;
  ensureTuneState(def);
  const stState = garage.getCarState(def.id);
  const cur = garage.getStats(def.id);
  const prev = garage.getStats(def.id, tuneUI.previewTune);
  const max = garage.getMaxStats(def.id);
  const cat = garage.CATEGORY_INFO[def.cat];
  const ci = garage.CLASS_INFO[def.cls] || { label: 'CLASS ' + def.cls, color: '#9fb0c6' };
  const caps = garage.getCarCapabilities(def.id);
  const setT = (id, v) => { const el = $(id); if (el) el.textContent = v; };
  setT('tuneCat', `${cat.label} · ${cat.ko} TUNING`);
  setT('tuneCarName', def.name);
  setT('tunePr', prev.pr);
  setT('tuneMaxPr', max.pr);
  setT('tuneCr', garage.formatCR(garage.getCR()));
  const dEl = $('tunePrDelta'); if (dEl) dEl.textContent = prev.pr > cur.pr ? `+${prev.pr - cur.pr}` : '';
  const tCls = $('tuneClass'); if (tCls) { tCls.innerHTML = `<em>CLASS</em><b>${def.cls}</b>`; tCls.style.setProperty('--cc', ci.color); tCls.className = 'cls-badge c-' + def.cls; }
  document.querySelectorAll('#tuneTabs .ttab').forEach((b) => b.classList.toggle('on', b.dataset.ttab === tuneUI.tab));

  // stats panel (current / preview / chassis MAX marker)
  const statsEl = $('tuneStats');
  if (statsEl) {
    const rows = [
      ['TOP SPEED', cur.ratings.topSpeed, prev.ratings.topSpeed, max.ratings.topSpeed, ''],
      ['ACCEL', cur.ratings.accel, prev.ratings.accel, max.ratings.accel, ''],
      ['GRIP', cur.ratings.grip, prev.ratings.grip, max.ratings.grip, ''],
      ['BOOST', cur.ratings.boost, prev.ratings.boost, max.ratings.boost, 'amber'],
    ];
    const scaleMax = Math.max(max.ratings.topSpeed, max.ratings.accel, max.ratings.grip, max.ratings.boost) * 1.03;
    const pctOf = (v) => clamp((v / scaleMax) * 100, 2, 100).toFixed(1) + '%';
    let html = `<div class="ts-head"><span>스펙 미리보기</span><em>현재 / 미리보기 / MAX</em></div>`;
    for (const [label, cv, pv, mv, cls] of rows) {
      const delta = pv - cv;
      html += `<div class="ts-row ${cls}">
        <div class="ts-top"><label>${label}</label><b>${pv.toFixed(1)}</b>${delta > 0.01 ? `<i>+${delta.toFixed(1)}</i>` : ''}</div>
        <div class="ts-track"><span class="ts-cur" style="width:${pctOf(cv)}"></span><span class="ts-prev" style="width:${pctOf(pv)}"></span><span class="ts-max" style="left:${pctOf(mv)}"></span></div>
        <div class="ts-sub"><span>현재 ${cv.toFixed(1)}</span><span>MAX ${mv.toFixed(1)}</span></div>
      </div>`;
    }
    const prPct = pctOf(prev.pr), curPct = pctOf(cur.pr), maxPct = clamp((max.pr / (max.pr * 1.05)) * 100, 2, 100);
    html += `<div class="ts-pr">
      <div class="ts-top"><label>CLASS ${def.cls} PR</label><b>${prev.pr}</b>${prev.pr > cur.pr ? `<i>+${prev.pr - cur.pr}</i>` : ''}<em class="ts-prmax">MAX ${max.pr}</em></div>
      <div class="ts-track big"><span class="ts-cur" style="width:${clamp(cur.pr / (max.pr * 1.05) * 100, 2, 100).toFixed(1)}%"></span><span class="ts-prev" style="width:${clamp(prev.pr / (max.pr * 1.05) * 100, 2, 100).toFixed(1)}%"></span><span class="ts-max" style="left:${(clamp(max.pr / (max.pr * 1.05) * 100, 2, 100)).toFixed(1)}%"></span></div>
      <div class="ts-sub"><span>이 클래스 상한 PR ${max.pr} — 상위 클래스로 가야 더 올라갑니다</span></div>
    </div>`;
    statsEl.innerHTML = html;
  }

  const slotsEl = $('tuneSlots');
  const dockKey = tuneUI.tab === 'perf' ? 'perf' : tuneUI.slot;
  if (slotsEl) {
    const chips = tuneUI.tab === 'perf'
      ? garage.TUNE_PARTS.map((p) => `<span class="tslot static">${p.name}</span>`).join('')
      : LOOK_SLOTS.map(([k, label]) => {
          const ok = capOf(caps, k);
          return `<button class="tslot ${tuneUI.slot === k ? 'on' : ''} ${ok ? '' : 'off'}" data-tune-slot="${k}" type="button" ${ok ? '' : 'disabled title="이 차량은 .glb 구조상 이 외관 파츠를 지원하지 않습니다"'}>${label}${ok ? '' : ' 🔒'}</button>`;
        }).join('');
    slotsEl.innerHTML = chips;
  }

  const body = $('tuneBody'); if (!body) return;
  if (tuneUI.tab === 'perf') {
    const partsHave = garage.getParts();
    body.innerHTML = garage.TUNE_PARTS.map((part) => {
      const realLv = stState.tune[part.id];
      const pvLv = tuneUI.previewTune[part.id];
      const nextLv = Math.min(garage.TUNE_MAX, realLv + 1);
      const cost = realLv >= garage.TUNE_MAX ? null : garage.TUNE_COSTS[realLv];
      const need = realLv >= garage.TUNE_MAX ? 0 : garage.partNeed(realLv);
      const own = partsHave[part.id] || 0;
      const shortP = own < need;
      const isMax = realLv >= garage.TUNE_MAX;
      const selected = !!(tuneUI.pending && tuneUI.pending.type === 'tune' && tuneUI.pending.part === part.id);
      const pips = Array.from({ length: garage.TUNE_MAX }, (_, i) => `<i class="${i < pvLv ? 'on' : ''} ${i === pvLv - 1 && pvLv > realLv ? 'nv' : ''}"></i>`).join('');
      const pInfo = garage.PART_INFO[part.id] || { icon: '🔧', name: part.name };
      return `<button class="titem perf ${selected ? 'on' : ''} ${isMax ? 'maxed' : ''} ${shortP ? 'short-part' : ''}" data-tune-part="${part.id}" type="button" ${isMax ? 'disabled' : ''}>
        <div class="ti-head"><b>${pInfo.icon} ${part.name}</b><span>Lv.${realLv}${isMax ? ' · MAX' : ` → ${nextLv}`}/${garage.TUNE_MAX}</span></div>
        <div class="ti-pips">${pips}</div>
        <em class="ti-sub">${part.sub}</em>
        <span class="ti-parts ${shortP ? 'short' : 'ok'}">${isMax ? 'MAX 도달' : `${pInfo.name} <b>보유 ${own} / 필요 ${need}</b>`}</span>
        <i class="ti-price">${isMax ? 'MAX 상한 도달' : `${garage.formatCR(cost)} CR + 부품 ${need}`}</i>
      </button>`;
    }).join('') + `<button class="titem parts-shop-btn" data-open-parts="1" type="button"><b>🔧 튜닝 부품 상점</b><span>부족한 부품을 CR · GEM으로 구매 →</span></button>`;
  } else {
    const slot = tuneUI.slot;
    if (!capOf(caps, slot)) {
      body.innerHTML = `<div class="tune-unsupported"><b>이 차량은 해당 외관 튜닝을 지원하지 않아요</b><span>.glb 모델 구조상 어색하게 튀어나오는 파츠(임의 스포일러 · 휠 스왑 · 배기 교체)는 제공하지 않습니다. 성능 튜닝은 100% 지원됩니다.</span></div>`;
    } else {
      const c2 = garage.getSlotCatalog(slot);
      body.innerHTML = c2.order.map((k) => {
        const d = c2.defs[k];
        const isSel = tuneUI.previewLook[slot] === k;
        const isReal = stState.look[slot] === k;
        const price = garage.cosmeticPrice(def.id, slot, k);
        const locked = price > 0;
        const hex = d.hex ? '#' + d.hex.toString(16).padStart(6, '0') : '';
        const sw = slot === 'body' || slot === 'wheelColor' || slot === 'neon'
          ? `<span class="ti-sw ${k === 'none' ? 'none' : ''}" style="--sw:${hex || 'rgba(255,255,255,0.06)'}">${k === 'none' ? '✕' : ''}</span>` : '';
        return `<button class="titem look ${isSel ? 'on' : ''} ${isReal ? 'applied' : ''} ${locked ? 'locked' : ''}" data-look-slot="${slot}" data-look-key="${k}" type="button">
          ${sw}
          <div class="ti-head"><b>${d.name}</b><span>${isReal ? '현재 적용 중' : (isSel ? '미리보기 중' : d.sub || '')}</span></div>
          <i class="ti-price">${isReal ? '적용 중' : (locked ? `${garage.formatCR(price)} CR` : '보유 · 무료')}</i>
        </button>`;
      }).join('');
    }
  }
  // apply button state
  const apply = $('tuneApply');
  if (apply) {
    const pend = validatePending(def);
    if (pend) {
      apply.disabled = false;
      const price = pend.price || 0;
      apply.innerHTML = price > 0 ? `구매 / 장착 · <b>${garage.formatCR(price)} CR</b>` : `장착하기 · <b>무료</b>`;
      apply.title = pend.name || '';
    } else {
      apply.disabled = true;
      apply.innerHTML = '변경할 항목을 선택하세요';
    }
  }
  refreshCreditsUI();
}
function tunePickPart(def, partId) {
  const stState = garage.getCarState(def.id);
  const realLv = stState.tune[partId];
  if (realLv >= garage.TUNE_MAX) return;
  const part = garage.TUNE_PARTS.find((p) => p.id === partId) || { name: partId };
  // one pending preview at a time: start from the saved tune, preview the next level of this part
  tuneUI.previewTune = { ...stState.tune, [partId]: realLv + 1 };
  tuneUI.pending = { type: 'tune', part: partId, key: null, level: realLv + 1, price: garage.TUNE_COSTS[realLv], partsNeed: garage.partNeed(realLv), partsOwned: garage.getPartCount(partId), name: `${part.name} Lv.${realLv + 1}` };
  if (audio && audio.ui) audio.ui('tap');
  renderTuning();
}
function tunePickLook(def, slot, key) {
  const caps = garage.getCarCapabilities(def.id);
  if (!capOf(caps, slot)) { showHomeToast('이 차량은 해당 외관 파츠를 지원하지 않아요'); return; }
  const stState = garage.getCarState(def.id);
  const c2 = garage.getSlotCatalog(slot);
  const d = c2.defs[key]; if (!d) return;
  tuneUI.previewLook = { ...stState.look, [slot]: key };
  const price = garage.cosmeticPrice(def.id, slot, key) || 0;
  if (stState.look[slot] === key) tuneUI.pending = null;
  else tuneUI.pending = { type: 'cosmetic', slot, key, price, name: d.name };
  if (showroom) showroom.updateAppearance(tuneLookAppearance(def, tuneUI.previewLook));
  if (audio && audio.ui) audio.ui('tap');
  renderTuning();
}
function openTuneConfirm() {
  const def = garage.getShowcaseDef(); if (!def) return;
  const pend = validatePending(def); if (!pend) return;
  const cr = garage.getCR(), price = pend.price || 0;
  let needParts = 0, ownParts = 0, pInfo = null, shortParts = false;
  if (pend.type === 'tune') {
    needParts = garage.partNeed(pend.level - 1); ownParts = garage.getPartCount(pend.part); pInfo = garage.PART_INFO[pend.part]; shortParts = ownParts < needParts;
    pend.partsNeed = needParts; pend.partsOwned = ownParts;
  }
  const cfItem = $('cfItem'), cfRows = $('cfRows'), ok = $('cfOk');
  if (cfItem) cfItem.innerHTML = `<b>${escHtml(pend.name)}</b><span>${escHtml(def.name)} · ${escHtml(garage.CLASS_INFO[def.cls].label)}</span>`;
  if (cfRows) {
    cfRows.innerHTML = `
      <div class="cf-row"><span>항목 가격</span><b>${price > 0 ? garage.formatCR(price) + ' CR' : '무료 (보유)'}</b></div>
      ${pend.type === 'tune' ? `<div class="cf-row ${shortParts ? 'warn' : ''}"><span>${pInfo.icon} ${pInfo.name}</span><b>보유 ${ownParts} / 필요 ${needParts}${shortParts ? ` · ${needParts - ownParts}개 부족` : ''}</b></div>` : ''}
      <div class="cf-row"><span>보유 잔액</span><b>${garage.formatCR(cr)} CR</b></div>
      <div class="cf-row ${cr < price ? 'warn' : ''}"><span>구매 후 잔액</span><b>${garage.formatCR(Math.max(0, cr - price))} CR</b></div>
      ${cr < price ? `<div class="cf-row warn"><span>부족</span><b>${garage.formatCR(price - cr)} CR 부족</b></div>` : ''}`;
  }
  const cfParts = $('cfParts'); if (cfParts) cfParts.classList.toggle('hidden', !shortParts);
  if (ok) ok.disabled = cr < price || shortParts;
  $('confirmModal').classList.remove('hidden');
  if (audio && audio.ui) audio.ui('confirm');
}
function closeTuneConfirm() { const m = $('confirmModal'); if (m) m.classList.add('hidden'); }
function confirmTunePurchase() {
  const def = garage.getShowcaseDef(); if (!def) return;
  const pend = validatePending(def); if (!pend) { closeTuneConfirm(); return; }
  const res = pend.type === 'tune' ? garage.upgradeTune(def.id, pend.part) : garage.selectCosmetic(def.id, pend.slot, pend.key);
  if (res.ok) {
    if (pend.type === 'tune') admin.logActivity('tune', `${def.name} ${pend.name} (-${garage.formatCR(res.spent)} CR)`);
    else if (res.spent) admin.logActivity('cosmetic', `${def.name} ${pend.name} 해금 (-${garage.formatCR(res.spent)} CR)`);
    if (audio && audio.ui) audio.ui(pend.type === 'tune' ? 'tune' : 'buy');
    showHomeToast(res.spent ? `<b>${escHtml(pend.name)}</b> 완료! · -${garage.formatCR(res.spent)} CR` : `<b>${escHtml(pend.name)}</b> 장착 완료!`);
    const stState = garage.getCarState(def.id);
    tuneUI.previewTune = { ...stState.tune };
    tuneUI.previewLook = { ...stState.look };
    tuneUI.pending = null;
    closeTuneConfirm();
    try { cloud.saveNow(); } catch (e) {}
    renderTuning();
    if (showroom) showroom.setCar(tuneLookAppearance(def, tuneUI.previewLook));
  } else if (res.reason === 'cr') {
    showHomeToast(`CR이 부족합니다 · ${garage.formatCR(res.need)} CR 더 필요`);
    if (audio && audio.ui) audio.ui('back');
    closeTuneConfirm();
  } else if (res.reason === 'parts') {
    const pi = garage.PART_INFO[res.partId];
    showHomeToast(`<b>${pi.icon} ${pi.name} ${res.need}개 부족</b> · 부품 상점에서 구매하세요!`);
    if (audio && audio.ui) audio.ui('back');
    closeTuneConfirm();
  } else {
    closeTuneConfirm();
  }
}
function openTuning(tab) {
  if (tab) ui.tuneTab = tab;
  const def = garage.getShowcaseDef(); if (!def) return;
  if (!garage.isOwned(def.id)) {
    // v15 — new accounts only have the unowned tutorial loaner on display: send them to the shop instead
    showHomeToast('보유 차량을 먼저 구매하세요 · 상점으로 이동합니다');
    openShop(def.cat, def.id);
    return;
  }
  $('shop').classList.add('hidden');
  if ($('garageView')) $('garageView').classList.add('hidden');
  document.body.classList.remove('dealer-open', 'garage-open');
  tuneUI.carId = def.id; tuneUI.previewTune = null; tuneUI.previewLook = null; tuneUI.pending = null;
  tuneUI.tab = tab || 'perf';
  // pick first supported look slot if opening on look
  const st = garage.getCarState(def.id);
  if (st) {
    const caps = garage.getCarCapabilities(def.id);
    if (!capOf(caps, tuneUI.slot)) { const first = LOOK_SLOTS.find(([k]) => capOf(caps, k)); if (first) tuneUI.slot = first[0]; }
  }
  $('tuning').classList.remove('hidden');
  document.body.classList.add('tune-open');
  if (showroom) showroom.setCar(tuneLookAppearance(def, st ? st.look : {}));
  if (audio && audio.ui) audio.ui('switch');
  renderTuning();
  refreshCreditsUI();
  updateShowroomShift();
}
function closeTuning() {
  $('tuning').classList.add('hidden');
  document.body.classList.remove('tune-open');
  closeTuneConfirm();
  tuneUI.pending = null; tuneUI.previewTune = null; tuneUI.previewLook = null; tuneUI.carId = null;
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
  if (typeof isGarageOpen === 'function' && isGarageOpen()) { renderGarage(); return; }
  syncShowroomToGarage();
});

// shared background screen: 'home' (3D showroom) or 'title' (mode select)
function setupAttractScreen(screen) {
  { const cd = document.getElementById('camDip'); if (cd) cd.style.opacity = '0'; }
  state.screen = screen === 'home' ? 'home' : 'title';
  try { applyGfxTier(); } catch (e) {}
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
  if ($('garageView')) $('garageView').classList.add('hidden');
  document.body.classList.remove('tune-open', 'garage-open');
  if ($('confirmModal')) $('confirmModal').classList.add('hidden');
  if ($('creditsModal')) $('creditsModal').classList.add('hidden');
  $('stageSelect').classList.add('hidden');
  if (career.isOpen()) career.closeSeason();
  if ($('account')) $('account').classList.add('hidden');
  if ($('multi')) $('multi').classList.add('hidden');
  if ($('ranking')) $('ranking').classList.add('hidden');
  rankUI.modal = false;
  document.body.classList.remove('dealer-open', 'in-race', 'prerace-open', 'reveal-open', 'stage-open');
  for (const id of ['purchaseReveal', 'preRaceModal', 'passModal', 'styleModal', 'onlineModal', 'padModal', 'adminModal', 'mailModal', 'inviteToast', 'tutorialHud', 'elimDanger']) { const el = $(id); if (el) el.classList.add('hidden'); }
  document.body.classList.remove('elim-alert');
  disposeTutorialCoins();
  mp.stopRoomListPoll();
  multiUI.open = false;
  document.body.classList.remove('cine');
  try { disposeAbStage(); } catch (e) {} if (R) R.sprintStage = null;
  $('home').classList.toggle('hidden', state.screen !== 'home');
  $('title').classList.toggle('hidden', state.screen !== 'title');
  if (showroom && showroom.setActive) showroom.setActive(true);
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

function setupHome(force) {
  try { if (renderer) renderer.toneMappingExposure = 1.12; } catch (e) {}
  document.body.classList.remove('race-grade');
  // v14.7 single-source-of-truth guard: unintended/async callers can NEVER bring HOME over an active race
  if (!force && state.screen === 'race' && R && R.phase !== 'finished' && !state.paused) return;
  setupAttractScreen('home'); refreshHomeRank(true); try { updateShowroomShift(); } catch (e) {}
}
function setupTitle(force) {
  if (!force && state.screen === 'race' && R && R.phase !== 'finished' && !state.paused) return;
  setupAttractScreen('title');
}

// ---------------------------------------------------------------------------
// v8 — full-screen front main title (double tap / Enter / Space → 3D showroom home)
// ---------------------------------------------------------------------------
function showFrontTitle() {
  if (state.screen !== 'home') return;
  frontTitleOpen = true;
  document.body.classList.add('front-title-open');
  $('home').classList.add('hidden');
  $('frontTitle').classList.remove('hidden');
  // v19 SPRINT title: always showcase a flawless flagship hero car (never the starter / an older beater)
  try { if (showroom) showroom.setCar(garage.getAppearance('porsche_gt3_rs')); } catch (e) {}
}
function hideFrontTitle() {
  frontTitleOpen = false;
  document.body.classList.remove('front-title-open');
  if ($('frontTitle')) $('frontTitle').classList.add('hidden');
  if ($('home') && state.screen === 'home' && !document.body.classList.contains('in-race')) $('home').classList.remove('hidden');
}
// v19 (#22735) — early-bird launch gift: everyone (logged-in or guest) who enters before 2026-12-21 20:00 KST gets the limited BMW M4 (CLASS C, not for sale), exactly once, persisted immediately.
let launchGiftPendingToast = false;
function showLaunchGiftToast() {
  if (!launchGiftPendingToast) return;
  launchGiftPendingToast = false;
  try { showHomeToast('🎉 오픈 기념 선물! <b>BMW M4 (오픈 한정판)</b> 지급 완료!', 4600); } catch (e) {}
  try { if (audio && audio.ui) audio.ui('confirm'); } catch (e) {}
}
// v20 (#23151) — the bmw_m4_launch early-bird gift is DISABLED & RECALLED. No grant ever happens; instead any stale
// bmw_m4_launch in the save/cloud state is stripped (equipped/showcase fall back to the next owned car or starter).
function maybeGrantLaunchGift(silent) {
  try {
    if (!garage.revokeLaunchGift) return null;
    const had = garage.isOwned ? garage.isOwned(garage.LAUNCH_GIFT_ID) : false;
    const removed = garage.revokeLaunchGift();
    if (removed) {
      launchGiftPendingToast = false;
      try { if (cloud && cloud.saveNow && cloud.isLoggedIn && cloud.isLoggedIn()) cloud.saveNow(); } catch (e) {}
      try { refreshCreditsUI(); refreshHomeCarPlate(); refreshModeCars(); syncShowroomToGarage(); if (typeof refreshDriverBadge === 'function') refreshDriverBadge(); } catch (e) {}
      try { admin.logActivity('recall', '오픈 한정판 BMW M4 회수' + (had ? '' : ' (마무리)') ); } catch (e) {}
    }
    return { granted: false, removed };
  } catch (e) { return null; }
}
function enterFromTitle() {
  if (!frontTitleOpen || state.screen !== 'home' || document.body.classList.contains('in-race')) return;
  hideFrontTitle();
  try { maybeGrantLaunchGift(true); } catch (e) {}
  // synchronous inside the gesture → unlocks Web Audio + BGM on iOS Safari
  if (audio) audio.unlock();
  if (bgm) bgm.unlock();
  updateMuteButtons();
  refreshCreditsUI(); refreshHomeCarPlate(); refreshModeCars(); syncShowroomToGarage();
  if (audio && audio.lapBeep) audio.lapBeep();
  refreshHomeRank(false);
  if (mail) mail.onLoginChange();
  setTimeout(() => { try { showLaunchGiftToast(); } catch (e) {} }, 2900);
  setTimeout(() => { try { maybeShowWhatsNew(); } catch (e) {} }, 500);
  // v22 (#23992) — NO auto centre deal popup any more: the sleek top-right rotating DEALS ticker carries the deals on home
  setTimeout(() => { try { dealTickerRender(true); } catch (e) {} }, 700);
  setInterval(() => { try { dealTickerNext(); } catch (e) {} }, 4000);
  try { updateDealsBadge(); if (!window.__dealTick) window.__dealTick = setInterval(updateDealsBadge, 1000); } catch (e) {}
  maybeStartTutorial();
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
// v21 — REAL CAR FEEL: speed-sensitive steering, weight transfer, progressive grip → slip → drift curve.
// v29 — every discipline now reads its OWN VehiclePhysicsProfile (`race.vp`, see physics29.js): tire friction, suspension
// travel/stiffness/sub-steps and centre of mass are fully separated per discipline (RALLY / F1 / STREET).
const max0 = (v) => (v > 0 ? v : 0);
function computeCarFeel(race) {
  const cls = (race.carDef && race.carDef.cls) || 'D';
  const vp = race.vp || (race.vp = buildVehiclePhysicsProfile(
    resolveDiscipline({ mode: race.mode, mapId: race.mapId, cat: race.carDef && race.carDef.cat }),
    (race.cfg && race.cfg.phys) || {}));
  const d = vp.profile || VEHICLE_PHYSICS_PROFILES[vp.discipline] || VEHICLE_PHYSICS_PROFILES.STREET;
  const clsIdx = ({ D: 0, C: 1, B: 2, A: 3, S: 4 }[cls]) || 0;
  return {
    cls, clsIdx, discipline: vp.discipline,
    steerIn: d.steer.in + clsIdx * 0.42,
    steerOut: d.steer.out + clsIdx * 0.12,
    gripMul: d.tyres.gripMul + clsIdx * 0.055,
    falloffMul: d.steer.falloff - clsIdx * 0.06,
    yawGain: d.steer.yawGain + clsIdx * 0.035,
    // mass: centre of mass bias (comFront) + transfer gain scale the brake-dive / throttle-squat load transfer
    weight: (d.mass.baseWeight + clsIdx * 0.12) * d.mass.transfer * (0.5 + d.mass.comFront),
    peakSlip: d.tyres.peakSlip,
    slideRange: d.tyres.slideRange,
    downforceK: d.aero.downforceK,
    downforceExp: d.aero.downforceExp,
    downforceYawGain: d.aero.downforceYawGain,
    alignHigh: d.tyres.alignHigh,
    counter: d.tyres.counter,
    trailRot: d.tyres.trailRot,
    yawInertia: d.mass.yawInertia,
    suspK: d.suspension.k, suspC: d.suspension.c, suspTravel: d.suspension.travel,
    rollGain: d.suspension.rollGain, pitchGain: d.suspension.pitchGain,
  };
}

function stepPlayer(race, h, inp) {
  const p = race.player, cfg = race.cfg, tr = race.track;
  // v29 — discipline VehiclePhysicsProfile (tyres · aero · mass · engine merged from cfg.phys)
  const vp = race.vp || (race.vp = buildVehiclePhysicsProfile(
    resolveDiscipline({ mode: race.mode, mapId: race.mapId, cat: race.carDef && race.carDef.cat }),
    cfg.phys));
  const ph = vp;
  if (p.wreckedT > 0) { p.vx = 0; p.vz = 0; p.speed = 0; p.vLong = 0; p.vLat = 0; p.boosting = false; p.boostLatch = false; p.drifting = false; return; }
  const st = race.stats || DEFAULT_CAR_STATS;
  const feel = race.feel || (race.feel = computeCarFeel(race));
  // steering smoothing — quicker rack on higher classes / F1, calmer on a D hatchback
  const steerTarget = inp.steer;
  const rate = Math.abs(steerTarget) > Math.abs(p.steer) ? feel.steerIn : feel.steerOut;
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
  // v30 — F1: clean cyan→magenta mini feedback the moment the car enters the DRS zone at speed (once per zone entry)
  if (isDrsCar && race.phase === 'race') {
    if (inDrsZone && !p._inDrsPrev && p.kmh > 120) {
      race.drsInFlash = 1;
      if (race.v30) race.v30.drsEntries = (race.v30.drsEntries || 0) + 1;
      pushFeed('DRS ZONE', 'nitro', 1.2);
      if (audio && audio.drsZoneSfx) audio.drsZoneSfx();
    }
    p._inDrsPrev = inDrsZone;
  }
  const minBoostSpeed = 1.0; // fires right after GO even at low speed — no dead presses
  const infectedBoost = !!(race.infection && race.infection.active && race.infection.patient === 'player');
  if (infectedBoost) { p.gauge = 1; p.boostLatch = true; }
  else if (race.phase === 'race' && inp.boost && vL > minBoostSpeed && (p.boostLatch ? p.gauge > 0 : p.gauge >= BOOST_MIN)) {
    p.boostLatch = true;
  } else {
    p.boostLatch = false;
  }
  const canBoost = !!p.boostLatch;
  if (canBoost) p.gauge = Math.max(0, p.gauge - ph.boostDrain * st.boostDrain * h);
  else if (race.phase === 'race') p.gauge = Math.min(1, p.gauge + ph.gaugeRegen * st.gaugeRegen * h);
  if (p.gauge <= 0.0001) p.boostLatch = false;
  const boosting = canBoost && p.gauge >= 0;
  if (boosting && !p._wasBoosting && audio && audio.vz) { audio.vz('boost', 0.95); audio.vz('nitro', 0.85, 0.98, 0.02); audio.vz('whoosh', 0.6, 0.86, 0.03); }   // v22 (#23793) — ignition boom + jet whoosh layer
  p._wasBoosting = boosting;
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

    // v21 — WEIGHT TRANSFER: braking loads the front axle (stronger bite + rotation), throttle squats the rear (traction, less front bite)
    let aLong = p.vLongPrev != null ? (vL - p.vLongPrev) / Math.max(h, 1e-3) : 0;
    if (Math.abs(aLong) > 160) aLong = 0;   // teleport / reset guard
    p.vLongPrev = vL;
    p.load = damp(p.load || 0, clamp(aLong / 20, -1, 1), 7.5, h);
    const ld = p.load * feel.weight;
    const dive = Math.max(0, -ld), squat = Math.max(0, ld);

    // v21 — PROGRESSIVE GRIP → SLIP → DRIFT: grip peaks near the slip angle peakSlip, then bleeds smoothly toward the
    // drift-grip floor so cars feel planted until they genuinely break away, slide predictably, and recover on release.
    const slipRaw = Math.atan2(Math.abs(vR), Math.max(absVL, 0.5));
    const peak = feel.peakSlip * (1 + 0.25 * dive);
    const floorG = clamp(ph.driftGrip / Math.max(ph.grip, 1e-3), 0.12, 0.98);
    const prog = slipRaw <= peak ? 1 : clamp(1 - ((slipRaw - peak) / feel.slideRange) * (1 - floorG), floorG, 1);
    // trail-braking rotation: hard steering under braking at speed steps the rear out naturally (no drift button required)
    const trail = (brk > 0.35 && Math.abs(p.steer) > 0.55 && absVL > 13) ? clamp((brk - 0.35) * 2.2, 0, 1) * feel.trailRot : 0;
    p.trailing = trail;
    const down = downforceFactor(vp, absVL);    // v29 — speed² aero downforce (F1: 1 + 1.45·(v/95)² → ×2.45 at top speed, rail cornering)
    let grip = (driftNow ? ph.driftGrip : ph.grip * prog) * st.grip * feel.gripMul * down;
    grip *= (1 - 0.30 * squat) * (1 + 0.34 * dive);               // rear squat → lighter nose; brake dive → heavier front grip
    if (trail > 0) grip *= 1 - 0.45 * trail;
    vR *= Math.exp(-max0(grip) * h);
    // slide scrubs speed
    const slipNow = Math.abs(Math.atan2(vR, Math.max(absVL, 0.5)));
    if (driftNow || slipNow > peak) vL -= vL * ph.driftScrub * slipNow * 3.2 * h;
    // v29 — F1: attempting to DRIFT is punished hard (speed bleeds ×(1 − 0.75·h) per sub-step on top of the slide scrub)
    if (driftNow && vp.driftPenalty > 0) { const vB = vL; vL *= Math.max(0, 1 - vp.driftPenalty * h); if (race.v29) race.v29.driftPenaltyLoss += (vB - vL); }

    // yaw — speed-sensitive steering authority: crisp turn-in at low/mid speed, composed arcs at high speed
    const speedFac = clamp(absVL / 5.5, 0, 1) / (1 + absVL * ph.steerFalloff * feel.falloffMul);
    const steerFeel = feel.yawGain * (0.86 + 0.14 * clamp(absVL / 16, 0, 1));
    // p.steer: +1 = steer to the driver's right (screen right).
    // World axes: forward = (sin yaw, cos yaw); car-local +x points to the driver's LEFT (Three.js camera looks along +z), so
    // a right turn decreases yaw.
    let yawRate = -p.steer * ph.steerRate * st.steer * speedFac * steerFeel * (vL >= 0 ? 1 : -1);
    if (driftNow) yawRate *= ph.driftYawMul;
    if (trail > 0) yawRate *= 1 + 0.34 * trail;                    // trail-brake rotates the nose into the corner
    if (vp.highSpeedYawMul && vp.highSpeedYawMul !== 1 && absVL > 20) yawRate *= vp.highSpeedYawMul;
    if (feel.yawInertia) yawRate /= feel.yawInertia;                // v29 — mass: yaw inertia (RALLY 0.92 loose · F1 1.08 planted)
    if (vp.downforceYawGain > 0) yawRate *= 1 + (down - 1) * vp.downforceYawGain;   // F1 aero load adds turn-in authority at speed
    p.yaw += yawRate * h;

    // self-aligning torque toward the velocity direction + intuitive counter-steer drift exit
    if (absVL > 3) {
      const slip = Math.atan2(vR, absVL);
      const align = (driftNow ? ph.alignDrift : ph.alignGrip) * feel.alignHigh;
      const sliding = driftNow || Math.abs(slip) > peak * 1.15;
      if (sliding) {
        // v25 (#24500) — when the wheel is released on a slide (no drift latch, near-zero steer) the nose snaps straight back
        // toward the velocity vector within ~0.3 s instead of lingering on a sticky diagonal crab angle.
        const sstep = smoothstep(0.06, 0.34, Math.abs(slip));
        const str8 = (!driftNow && Math.abs(p.steer) < 0.15) ? Math.max(sstep, 0.85) : sstep;
        p.yaw += slip * align * h * str8;
        if (Math.abs(slip) > 0.95) p.yaw += slip * 3.4 * h;
        // steering against the slide straightens the car cleanly and fast (recover out of drift)
        if (p.steer * slip < -0.04) p.yaw += slip * feel.counter * h * Math.min(1, Math.abs(p.steer));
      } else {
        p.yaw += slip * align * h * 0.82;
      }
    }
    p.slidingNow = driftNow || (absVL > 6 && Math.abs(Math.atan2(vR, absVL)) > peak);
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
  const vp = race.vp || (race.vp = buildVehiclePhysicsProfile(
    resolveDiscipline({ mode: race.mode, mapId: race.mapId, cat: race.carDef && race.carDef.cat }),
    cfg.phys));
  p.counterSteer = false;
  // nearest track sample + wall collision (in TRACK frame, robust to car orientation)
  let nr = tr.nearest(p.x, p.z, p.idx, 45, tmpN);
  const limit = tr.halfWidth + tr.wallMargin;
  let wallImpact = 0, wallHeadOn = 0, wallSpeedBefore = p.speed;
  if (Math.abs(nr.lat) > limit) {
    const sign = Math.sign(nr.lat);
    const excess = Math.abs(nr.lat) - limit;
    const nx = tr.rightX[nr.idx], nz = tr.rightZ[nr.idx];
    p.x -= nx * sign * excess; p.z -= nz * sign * excess;
    // kill outward velocity component (in track frame)
    const vOut = p.vx * nx + p.vz * nz;
    if (vOut * sign > 0) {
      wallImpact = Math.abs(vOut);
      wallHeadOn = wallImpact / Math.max(0.1, wallSpeedBefore);
      p.vx -= nx * vOut * 1.15; p.vz -= nz * vOut * 1.15;
      const scrub = clamp(1 - wallImpact * 0.016, 0.74, 0.97);
      p.vx *= scrub; p.vz *= scrub;
    }
    // v25 (#24500) — CRAB-WALK FIX: while scraping the wall the old clamp slid the car sideways along the barrier with its nose
    // still angled diagonally. Now the nose is steered smoothly back parallel to the wall/velocity (like a guardrail) and any
    // steering pressed further INTO the barrier bleeds off — a diagonal crab angle can never stick.
    if ((sign > 0 && p.steer < 0) || (sign < 0 && p.steer > 0)) p.steer *= Math.max(0, 1 - 12 * dt);
    const spW = Math.hypot(p.vx, p.vz);
    if (spW > 2.5) {
      const vAng = Math.atan2(p.vx, p.vz);
      const dAng = wrapAngle(vAng - p.yaw);
      if (Math.abs(dAng) > 0.005 && Math.abs(dAng) < 1.35) p.yaw += dAng * Math.min(1, 18 * dt);
    }
    // re-project onto the track after clamping
    nr = tr.nearest(p.x, p.z, nr.idx, 10, nr);
  }
  // v19 (#22419) HARD END-OF-TRACK GATE (A→B sprint): the course ends at s=tr.L — brake & hold the car at the finish line,
  // so NO car can ever drive off the end of the map into the void.
  // v22 (#24154) — procedural sprint centrelines end at sample n-1 ((n-1)*ds); clamp the end gate to that reachable sample.
  // v25 (#25016) — physical end-of-course gate now sits at the END of the ~100 m run-off (track.L); the race itself finishes at tr.finishS.
  const trEnd = tr.sprint ? Math.min(tr.L, (tr.n - 1) * tr.ds + 0.4) : tr.L;
  if (tr.sprint && nr.s >= trEnd - 0.35) {
    const sHold = Math.max(0, trEnd - 0.55), latHold = clamp(nr.lat, -(tr.halfWidth - 0.9), tr.halfWidth - 0.9);
    const hp = tr.pointAt(sHold, latHold, tmpP);
    p.x = hp.x; p.z = hp.z; p.yaw = hp.yaw;
    p.vx *= 0.15; p.vz *= 0.15; p.vLong *= 0.15; p.vLat = 0; p.speed = Math.min(p.speed || 0, 2.5);
    nr = tr.nearest(p.x, p.z, null, 0, nr);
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
  // v10 WRECKED: only a severe, high-angle, very high-speed direct impact destroys the car
  // (light scrapes, drift clipping, low-speed bumps never wreck).
  if (race.phase === 'race' && wallImpact > 19 && wallSpeedBefore > 23 && wallHeadOn > 0.74 && !(p.invulnT > 0) && !(p.wreckedT > 0)) {
    triggerWreck(race, wallImpact);
  }
  p.wallCooldown = Math.max(0, p.wallCooldown - dt);
  if (p.invulnT > 0) p.invulnT = Math.max(0, p.invulnT - dt);

  // progress / laps
  const prevS = p.s;
  p.s = nr.s; p.idx = nr.idx; p.lat = nr.lat;
  if (race.phase === 'race') {
    if (tr.sprint) {
      // v11/v14 A→B SPRINT: point-to-point — finish ONLY at progress >= 99% / 100% of the course
      const d = p.s - prevS;
      if (Math.abs(d) < 60) p.totalDist += d;
      const fin = tr.finishS || tr.L;
      // v22 (#24154) — open sprint centrelines end at sample n-1, so `fin - 0.72` was unreachable on procedural sprints
      // (coast / metro / coast_rocks never finished). Use the last reachable centreline sample as the gate.
      const finReach = Math.min(fin, (tr.n - 1) * tr.ds + 0.4);
      if (p.s >= finReach - 0.72 || p.totalDist >= finReach - 0.35) p.totalDist = Math.max(p.totalDist, fin);   // crossed the finish gate
      p.sprintMaxProg = Math.max(p.sprintMaxProg || 0, p.totalDist / fin);
      if (p.sprintMaxProg >= 0.90) prewarmAbStage();   // v25 (#24283) — pre-warm the finish stage at ~90% → 0 ms hitch on crossing
      if (p.lapsDone < 1 && p.sprintMaxProg >= 0.99 && p.totalDist >= fin - 0.05) {
        p.totalDist = fin; p.lapsDone = 1;
        onLapComplete(race, 1);
      }
    } else {
      const d = wrapDelta(p.s - prevS, tr.L);
      if (Math.abs(d) < 40) p.totalDist += d;
      // v14 SECTOR / CHECKPOINT GUARD: a lap only counts on a genuine forward start-line crossing
      // AFTER covering >= 75% of the current lap since the previous crossing.
      // Spawn-wrap, reverse-across-line, teleports or glitches can NEVER increment a lap or finish early.
      const crossedFwd = prevS > tr.L * 0.72 && p.s < tr.L * 0.28;
      const crossedBack = prevS < tr.L * 0.28 && p.s > tr.L * 0.72;
      if (crossedFwd) {
        // 3-sector checkpoint guard: sectors 0-25%, 25-50%, 50-75% must ALL be visited before the line counts
        const sectorsOk = ((p.lapSectors || 0) & 7) === 7;
        const guardOk = sectorsOk && (p.lapMaxS || 0) >= tr.L * 0.75;
        const distOk = p.totalDist >= (p.lapsDone || 0) * tr.L + tr.L * 0.75 - 15;
        if (guardOk && distOk && p.totalDist > 0) {
          p.lapsDone = (p.lapsDone || 0) + 1;
          p.lapMaxS = 0; p.lapSectors = 0;
          onLapComplete(race, p.lapsDone);
        } else {
          // glitch / spawn / teleport crossing: ignore completely, restart lap progress tracking from the line
          p.lapMaxS = 0; p.lapSectors = 0;
        }
      } else if (!crossedBack) {
        p.lapMaxS = Math.max(p.lapMaxS || 0, p.s);
        const sec = Math.min(3, Math.max(0, Math.floor((p.s / tr.L) * 4)));
        p.lapSectors = (p.lapSectors || 0) | (1 << sec);
      }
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
          p.vy *= (vp.jumpMul || 1);   // v29 — STREET arcade jump hangs a little longer (1.15×)
          race.launchFlash = 1;
          race.fovPunchV += 6.5;
          if (audio && audio.pop) audio.pop('light', 0.75);
          if (launchRamp.barrel) {
            // v15 BARREL-ROLL ramp → smooth mid-air 360° corkscrew with bonus nitro on a clean landing
            p.barrelRoll = 0.0001; p.rollAnim = 0; p.airDurEst = clamp((p.vy / 26) * 2 * 0.86, 0.55, 1.8);
            showToast('BARREL ROLL!', '360° 코르크스크루!', 'air', 1.2);
          } else showToast('JUMP!', 'AIR TIME!', 'air', 0.7);
        } else { p.y = 0; p.onRamp = false; }
      }
    }
    if (p.inAir) {
      p.airTime += dt;
      if (p.barrelRoll > 0) p.rollAnim = Math.min(1, p.airTime / (p.airDurEst || 0.9));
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
          const bonus = airBonusFor(vp, air);   // v29 — discipline air-time bonus (STREET 1.35× · cap 0.50)
          p.gauge = Math.min(1, p.gauge + bonus);
          if (race.v29) race.v29.airBonus += bonus;
          showToast(`AIR TIME! +${Math.round(air * 100)}`, `부스트 게이지 +${Math.round(bonus * 100)}%`, 'air', 1.7);
          race.landFlash = 1;
          race.shake = Math.min(1, race.shake + clamp(impact / 20, 0.16, 0.55));
          if (audio && audio.land) audio.land(clamp(impact / 16, 0.25, 1));
          spawnLandSparks(p.x, p.z, impact);
          if (p.barrelRoll > 0) {
            p.barrelRoll = 0; p.rollAnim = 0; p.gauge = Math.min(1, p.gauge + 0.25);
            showToast('BARREL ROLL! 360°', '완벽 착지 · 니트로 +25% 보너스!', 'air', 1.8);
            spawnLandSparks(p.x, p.z, 14);
          }
          p.airTime = 0;
        }
      }
      if (p.inAir && p.y <= 0) {
        const impact = Math.max(0, -p.vy);
        const air = p.airTime;
        p.y = 0; p.vy = 0; p.inAir = false; p.pitch = 0; p.onRamp = false;
        p.airTotal += air; p.airJumps++;
        p.suspV = -clamp(impact * 0.34, 1.2, 7);
        const bonus = airBonusFor(vp, air);   // v29 — discipline air-time bonus (STREET 1.35× · cap 0.50)
        p.gauge = Math.min(1, p.gauge + bonus);
        if (race.v29) race.v29.airBonus += bonus;
        const pts = Math.round(air * 100);
        showToast(`AIR TIME! +${pts}`, `부스트 게이지 +${Math.round(bonus * 100)}%`, 'air', 1.7);
        race.landFlash = 1;
        race.shake = Math.min(1, race.shake + clamp(impact / 20, 0.16, 0.55));
        race.fovPunchV -= clamp(impact * 0.5, 2, 9);
        if (audio && audio.land) audio.land(clamp(impact / 16, 0.25, 1));
        spawnLandSparks(p.x, p.z, impact);
        if (p.barrelRoll > 0) {
          p.barrelRoll = 0; p.rollAnim = 0; p.gauge = Math.min(1, p.gauge + 0.25);
          showToast('BARREL ROLL! 360°', '완벽 착지 · 니트로 +25% 보너스!', 'air', 1.8);
          spawnLandSparks(p.x, p.z, 14);
        }
      }
    }
  } else if (p.inAir || p.y > 0) {
    p.y = 0; p.vy = 0; p.inAir = false; p.pitch = 0; p.onRamp = false;
  }
  // suspension bounce spring (visual) — v29 per-discipline travel & stiffness (RALLY long soft travel · F1 stiff short)
  const suspK = vp.suspK || 190, suspC = vp.suspC || 15, suspLim = 0.5 * (vp.suspTravel || 1);
  p.suspV += (-p.suspY * suspK - p.suspV * suspC) * dt;
  p.suspY += p.suspV * dt;
  if (p.suspY > suspLim) { p.suspY = suspLim; if (p.suspV > 0) p.suspV = 0; }
  else if (p.suspY < -suspLim) { p.suspY = -suspLim; if (p.suspV < 0) p.suspV = 0; }

  // drift scoring
  const slipAng = Math.abs(Math.atan2(p.vLat, Math.max(Math.abs(p.vLong), 0.5)));
  p.slipAngle = slipAng;
  if (race.phase === 'race') {
    const sliding = p.speed > 9 && slipAng > 0.16 && p.vLong > 0 && !p.inAir;
    if (sliding) {
      p.chainTime += dt;
      p.driftIdle = 0;
      const mult = Math.min(10, 1 + Math.floor(p.chainTime / 1.1));
      if (mult > (p.lastCombo || 1)) {
        audio.comboChime(mult);
        if (mult === 3 || mult === 5 || mult === 8) showCallout(mult >= 5 ? `PERFECT DRIFT ×${mult}` : 'PERFECT DRIFT', 'drift', 1.2);
      }
      p.lastCombo = mult;
      p.combo = mult;
      const gain = slipAng * 57.3 * p.speed * dt * 0.5 * mult;
      p.pendingScore += gain;
      p.bestCombo = Math.max(p.bestCombo, mult);
      // v29 — RALLY: holding COUNTER-STEER against the slide charges the BOOST gauge ×1.50 faster
      const slipSigned = Math.atan2(p.vLat, Math.max(Math.abs(p.vLong), 0.5));
      const csHeld = counterSteerHeld(vp, p.steer, slipSigned, true);
      const gaugeBase = cfg.phys.driftGaugeRate * dt * (0.5 + slipAng);
      const gaugeGain = gaugeBase * (csHeld ? vp.counterSteerChargeMul : 1);
      p.gauge = Math.min(1, p.gauge + gaugeGain);
      p.counterSteer = csHeld;
      if (race.v29) {
        race.v29.driftBase += gaugeBase; race.v29.driftGain += gaugeGain;
        if (csHeld) { race.v29.csFrames++; race.v29.csTime += dt; race.v29.csBase += gaugeBase; race.v29.csGain += gaugeGain; }
      }
      if (csHeld && race.raceTime - (p._csFeedAt == null ? -9 : p._csFeedAt) > 1.7) {
        p._csFeedAt = race.raceTime;
        pushFeed('COUNTER ×1.5', 'drift', 1.4);
        if (race.v29) race.v29.counterSteerFeed++;
      }
      // v30 — RALLY counter-steer charge feel: instant charge tick on engage, then a soft pulse every 0.30 s + tiny golden tyre sparks
      if (csHeld) {
        if (!p._csHeldPrev) { p._csHeldPrev = true; p.csTick = 0.30; p.csSparkAcc = Math.max(p.csSparkAcc || 0, 1.6); }   // rising edge → acknowledge immediately (tick + 1-2 sparks)
        else p.csTick = (p.csTick || 0) + dt;
        if (p.csTick >= 0.30) {
          p.csTick = 0;
          if (audio && audio.counterChargeSfx) audio.counterChargeSfx(clamp(slipAng / 0.6, 0, 1));
          if (race.v30) race.v30.csTicks = (race.v30.csTicks || 0) + 1;
        }
        p.csSparkAcc = (p.csSparkAcc || 0) + dt * 26;
        const fxs = Math.sin(p.yaw), fzs = Math.cos(p.yaw), rxC = Math.cos(p.yaw), rzC = -Math.sin(p.yaw);
        while (p.csSparkAcc > 1) {
          p.csSparkAcc -= 1;
          const sdc = Math.random() < 0.5 ? -1 : 1;
          spawnSpark(p.x - fxs * 1.35 + rxC * sdc * 0.85, 0.14, p.z - fzs * 1.35 + rzC * sdc * 0.85,
            p.vx * 0.35 + (Math.random() - 0.5) * 2.4, 1.0 + Math.random() * 2.2, p.vz * 0.35 + (Math.random() - 0.5) * 2.4,
            Math.random() < 0.5 ? 0xffd76a : 0xffb040, 0.14 + Math.random() * 0.14, 0.26 + Math.random() * 0.22);
          if (race.v30) race.v30.csSparks = (race.v30.csSparks || 0) + 1;
        }
      } else { p.csTick = 0; p.csSparkAcc = 0; p._csHeldPrev = false; }
      // tyre smoke
      p.smokeAcc += dt * (24 + slipAng * 30);
      const fx = Math.sin(p.yaw), fz = Math.cos(p.yaw);
      const rx = Math.cos(p.yaw), rz = -Math.sin(p.yaw);
      while (p.smokeAcc > 1) {
        p.smokeAcc -= 1;
        const side = Math.random() < 0.5 ? -1 : 1;
        spawnSmoke(p.x - fx * 1.35 + rx * side * 0.8, 0.18, p.z - fz * 1.35 + rz * side * 0.8, p.vx * 0.15, p.vz * 0.15, cfg.key === 'drift');
      }
      emitRearSkids(p, dt, 0.55 + slipAng * 0.8);
    } else if (p.chainTime > 0) {
      p.driftIdle += dt;
      if (p.driftIdle > 0.55) bankDrift(race);
    }
  }

  // v10 hard braking: rubber skid marks + smoke puffs
  if (race.phase === 'race' && !p.inAir && inp && inp.brake > 0 && p.speed > 13 && p.vLong > 6) {
    emitRearSkids(p, dt, 0.85);
    p.smokeAcc = (p.smokeAcc || 0) + dt * 22;
    const fxb = Math.sin(p.yaw), fzb = Math.cos(p.yaw), rxb = Math.cos(p.yaw), rzb = -Math.sin(p.yaw);
    while (p.smokeAcc > 1) {
      p.smokeAcc -= 1;
      const side = Math.random() < 0.5 ? -1 : 1;
      spawnSmoke(p.x - fxb * 1.35 + rxb * side * 0.8, 0.18, p.z - fzb * 1.35 + rzb * side * 0.8, p.vx * 0.12, p.vz * 0.12, true);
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
    for (const rem of race.remotes || []) {
      if (rem.finished || (rem.totalDist || 0) > p.totalDist) rank++;
    }
  }
  p.rank = rank;
}

function emitRearSkids(p, dt, strength) {
  p.skidAcc = (p.skidAcc || 0) + dt * 24;
  if (!skidSys) return;
  const fx = Math.sin(p.yaw), fz = Math.cos(p.yaw), rx = Math.cos(p.yaw), rz = -Math.sin(p.yaw);
  const vyaw = (Math.abs(p.vx) + Math.abs(p.vz) > 1) ? Math.atan2(p.vx, p.vz) : p.yaw;
  const len = Math.max(0.22, Math.min(1.1, p.speed * 0.042));
  while (p.skidAcc > 1) {
    p.skidAcc -= 1;
    for (const side of [-1, 1]) {
      emitSkidQuad(p.x - fx * 1.32 + rx * side * 0.80, p.z - fz * 1.32 + rz * side * 0.80, vyaw, 0.22, len, strength);
    }
  }
}

function triggerWreck(race, impact) {
  const p = race.player;
  p.wreckedT = 1.5;
  p.vx = 0; p.vz = 0; p.speed = 0; p.vLong = 0; p.vLat = 0; p.steer = 0;
  p.boosting = false; p.boostLatch = false; p.inAir = false; p.y = 0; p.pitch = 0; p.vy = 0;
  race.shake = 1;
  race.wreck = { t: 0, x: p.x, z: p.z };
  if (!race.multi) race.slowmo = { t: 0.34, scale: 0.35 };   // solo only — NEVER in multiplayer
  // debris / sparks explosion
  for (let i = 0; i < 30; i++) {
    const a = Math.random() * Math.PI * 2, sp = 4 + Math.random() * 13;
    spawnSpark(p.x, 0.3 + Math.random() * 0.5, p.z, Math.cos(a) * sp, 2 + Math.random() * 6, Math.sin(a) * sp, i % 3 === 0 ? 0x2ad8ff : (i % 3 === 1 ? 0xffb040 : 0xff4a20), 0.4 + Math.random() * 0.45, 0.55 + Math.random() * 0.5);
  }
  for (let i = 0; i < 10; i++) spawnSmoke(p.x + (Math.random() - 0.5) * 2, 0.4, p.z + (Math.random() - 0.5) * 2, (Math.random() - 0.5) * 4, (Math.random() - 0.5) * 4, true);
  showCallout('WRECKED!', 'bad', 1.6);
  if (audio) { audio.ui('wreck'); audio.crash(1); }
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
  if (race.phase !== 'race') return;
  // strict duplicate guard: lap numbers must advance exactly 1 → 2 → 3 …
  if (!lapsDone || lapsDone <= race.lapTimes.length) return;
  const p = race.player, tr = race.track;
  const lapTime = race.raceTime - race.lapStart;
  race.lapTimes.push(lapTime);
  race.lapStart = race.raceTime;
  const sessionBest = Math.min(...race.lapTimes);
  // DRIFT challenge stages end on the stage timer, not on laps. v25 (#25007): on an open A→B track the FIRST finish
  // crossing (progress ≥ 100 %) ALWAYS ends the race — regardless of mode/laps (hard finish guard, no end-wall pile-up).
  if ((lapsDone >= race.totalLaps && race.rule !== 'drift') || (tr.sprint && lapsDone >= 1 && race.rule !== 'drift')) {
    finishRace(race);
  } else {
    const isBest = lapTime <= sessionBest + 1e-6;
    showToast(`LAP ${lapsDone} · ${fmtTime(lapTime)}`, isBest ? '★ BEST LAP' : `LAP ${lapsDone + 1}/${race.totalLaps}`, '', 2.0);
    audio.lapBeep();
    if (audio.vz) audio.vz('checkpoint', 0.9);
  }
}

function respawnAfterWreck(race) {
  const p = race.player, tr = race.track;
  const pt = tr.pointAt(p.s, 0, tmpP);
  p.x = pt.x; p.z = pt.z; p.yaw = pt.yaw;
  p.vx = 0; p.vz = 0; p.steer = 0; p.vLong = 0; p.vLat = 0; p.speed = 0;
  p.y = 0; p.vy = 0; p.pitch = 0; p.inAir = false; p.onRamp = false;
  p.wreckedT = 0; p.invulnT = 2.0; p.wallCooldown = 0.4;
  const nr = tr.nearest(p.x, p.z, null, 0, tmpN);
  p.idx = nr.idx; p.s = nr.s; p.lat = nr.lat;
  race.wreck = null;
  showCallout('RESPAWN', '', 1.0);
}

// v24 — OFF-COURSE / WRONG-WAY AUTO-RECOVERY (real-road GLB maps: CITY OVERPASS · DESERT CIRCUIT · GRAND PRIX RACEWAY · CHERRY MOUNTAIN · TOUGE PASS)
// Drifting off the driving lane (median / wrong carriageway / verge) or turning back against the route for ~1.5 s
// flashes "OFF TRACK · 복귀 중" and glides the car back onto the nearest centre-line point, facing forward, at a safe speed.
const RECOVER_OFF_T = 1.55;   // seconds off-lane / wrong-way before recovery fires
const RECOVER_DUR = 0.42;     // glide back to the centre line
const RECOVER_SPEED = 16;     // m/s ≈ 58 km/h safe re-entry speed
function startRouteRecovery(race) {
  const p = race.player, tr = race.track;
  const sT = tr.sprint ? clamp(p.s, 0, tr.L) : mod(p.s, tr.L);
  const pt = tr.pointAt(sT, 0, tmpP);
  p.recT = RECOVER_DUR; p.recDur = RECOVER_DUR;
  p.recFrom = { x: p.x, z: p.z, yaw: p.yaw };
  p.recTo = { x: pt.x, z: pt.z, yaw: pt.yaw, s: sT };
  p.offT = 0; p.vx = 0; p.vz = 0; p.vLong = 0; p.vLat = 0; p.speed = 0; p.steer = 0;
  p.drifting = false; p.slip = 0; p.slipAngle = 0;
  showToast('OFF TRACK', '복귀 중…', '', 1.6);
  if (audio && audio.ui) { try { audio.ui('back'); } catch (e) {} }
}
function updateRouteRecovery(race, dt) {
  const p = race.player, tr = race.track;
  p.recT -= dt;
  const k = clamp(1 - Math.max(0, p.recT) / Math.max(0.001, p.recDur), 0, 1);
  const e = k * k * (3 - 2 * k);
  const f = p.recFrom, t = p.recTo;
  if (f && t) {
    p.x = f.x + (t.x - f.x) * e; p.z = f.z + (t.z - f.z) * e;
    p.yaw = f.yaw + wrapAngle(t.yaw - f.yaw) * e;
  }
  p.vx = 0; p.vz = 0; p.vLong = 0; p.vLat = 0; p.speed = 0;
  if (p.recT <= 0) {
    if (t) {
      const v = RECOVER_SPEED;
      p.x = t.x; p.z = t.z; p.yaw = t.yaw;
      p.vx = Math.sin(t.yaw) * v; p.vz = Math.cos(t.yaw) * v; p.vLong = v; p.vLat = 0; p.speed = v; p.kmh = v * 3.6;
      p.steer = 0;
      const nr = tr.nearest(p.x, p.z, null, 0, tmpN);
      p.idx = nr.idx; p.s = nr.s; p.lat = nr.lat;
    }
    p.recT = 0; p.recFrom = null; p.recTo = null;
    p.invulnT = Math.max(p.invulnT || 0, 0.9); p.wallCooldown = 0.5;
  }
}
function checkOffCourse(race, dt) {
  const p = race.player, tr = race.track;
  if (!tr.glbRoad) return;
  if (race.phase !== 'race' || p.finished || p.wreckedT > 0 || p.recT > 0) { p.offT = 0; return; }
  const hw = tr.halfWidth || 8;
  const wm = tr.wallMargin != null ? tr.wallMargin : 0.35;
  const latA = Math.abs(p.lat || 0);
  const ix = p.idx || 0;
  const along = (p.vx || 0) * tr.tanX[ix] + (p.vz || 0) * tr.tanZ[ix];
  const spd = p.speed || 0;
  const offLane = latA > hw + wm - 0.4;                   // pinned against the course edge / off the driving lane
  const wrongWay = along < -6 && spd > 6;                 // turned around and driving back against the route
  if (offLane || wrongWay) p.offT = (p.offT || 0) + dt;
  else p.offT = Math.max(0, (p.offT || 0) - dt * 2.2);
  if ((p.offT || 0) >= RECOVER_OFF_T) startRouteRecovery(race);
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
  const racing = race.phase === 'race' || race.phase === 'finished';
  if (race.phase === 'finished' && race.cine) {
    for (const ai of race.ai) { if (ai.car && ai.car.group) ai.car.group.visible = false; }
    for (const rem of race.remotes || []) { if (rem.car && rem.car.group) rem.car.group.visible = false; }
    syncAILodPack(race);
    return;
  }
  for (const ai of race.ai) {
    if (ai.eliminated) {
      ai.speed = 0; ai.brakingVis = false;
      if (ai.car && ai.car.group) {
        if ((ai.wreckT || 0) > 0) {
          ai.wreckT -= dt;
          const k = 1 - Math.max(0, ai.wreckT) / 1.25;
          const eyW = tr.elevAt ? tr.elevAt(ai.s) : 0;
          ai.car.group.visible = true;
          ai.car.group.position.set(ai.x, eyW + Math.sin(k * Math.PI) * 0.55, ai.z);
          ai.car.group.rotation.set(Math.sin(k * 22) * 0.25, ai.yaw + k * 0.55, k * 1.05);
          ai.car.setBoost(false); ai.car.setDRS(false); ai.car.setBrake(true);
        } else ai.car.group.visible = false;
      }
      continue;
    }
    const car = ai.car;
    // v10 KNOCKDOWN spin-out & respawn behind
    if (ai.knockT > 0) {
      ai.knockT -= dt;
      ai.y = 0; ai.vy = 0; ai.inAir = false; ai.pitch = 0;
      ai.speed = Math.max(0, ai.speed - 26 * dt);
      ai.boosting = false;
      if (car) {
        car.group.position.set(ai.x, tr.elevAt ? tr.elevAt(ai.s) : 0, ai.z);
        car.group.rotation.y = ai.yaw + ai.knockT * 11.5;
        car.group.rotation.z = Math.sin(ai.knockT * 20) * 0.14;
        car.setBoost(false); car.setDRS(false); car.setBrake(true);
        car.updateWheels(dt, ai.speed);
      }
      if (ai.knockT <= 0) {
        ai.totalDist -= 14; ai.s = mod(ai.s - 14, tr.L);
        ai.speed = profile[Math.floor(mod(ai.s / tr.ds, tr.n))] * 0.55;
        ai.lat *= 0.35;
        ai.boostT = Math.max(ai.boostT || 0, 0.9);
        if (car) { car.group.rotation.z = 0; car.setBrake(false); }
      }
      continue;
    }
    const idx = Math.floor(mod(ai.s / tr.ds, tr.n));
    // v29 — AI personality: archetype pace + restrained rubber band (BALANCED_RUBBERBAND only, hard cap +4.5 % / −3.5 %)
    const arche = ai.arche || AI_ARCHETYPES.BALANCED_RUBBERBAND;
    let vTarget = profile[idx] * ai.skill * (arche.pace || 1);
    const diff = p.totalDist - ai.totalDist;
    const rubber = rubberBandFactor(arche, diff);
    ai.rubber = rubber;
    if (race.v29) { if (rubber < race.v29.rubberMin) race.v29.rubberMin = rubber; if (rubber > race.v29.rubberMax) race.v29.rubberMax = rubber; }
    const aheadIdx = Math.floor(mod((ai.s + 13) / tr.ds, tr.n));
    const straight = Math.abs(tr.kappa[aheadIdx]) < 0.0085;
    // v10 boost logic: start burst + pickup boost (boostT) + straight-line nitro flames
    let boosting = false;
    const infectedAI = !!ai.infected;
    if (racing && !ai.finished) {
      if (infectedAI) { boosting = true; ai.gauge = 1; ai.boostT = 0.25; }
      else if (ai.boostT > 0) { boosting = true; ai.boostT -= dt; }
      else if (race.phase === 'race' && straight && ai.speed > 17 && (ai.gauge || 0) > ((arche.boost && arche.boost.threshold) || 0.22)) boosting = true;
    }
    ai.boosting = boosting;
    ai.drsActive = boosting;
    if (infectedAI) {
      vTarget *= 1.14; ai.gauge = 1;
    } else if (boosting) {
      ai.gauge = Math.max(0, (ai.gauge || 0) - 0.20 * dt);
      vTarget *= (arche.boost && arche.boost.boostMul) || 1.11;
    } else if (racing) {
      ai.gauge = Math.min(1, (ai.gauge || 0) + 0.085 * dt);
    }
    // v29 — MISTAKE_PRONE: on a corner entry roll the Mistake Rate → over-slow & run wide → natural overtaking gap
    if (racing && !ai.finished && race.phase === 'race') {
      if (ai.mistakeCooldownT > 0) ai.mistakeCooldownT -= dt;
      const cornerNow = Math.abs(tr.kappa[aheadIdx] || 0) > 0.0095;
      if (cornerNow && !ai._inCorner && ai.mistakeCooldownT <= 0 && (arche.mistakeRate || 0) > 0 && ai.speed > 14 && !ai.inAir) {
        if (Math.random() < arche.mistakeRate) {
          ai.mistakeT = arche.mistakeDur; ai.mistakeSide = (ai.id % 2 === 0) ? 1 : -1;
          ai.mistakeCooldownT = arche.mistakeCooldown;
          ai.mistakes = (ai.mistakes || 0) + 1;
          if (race.v29) race.v29.mistakes++;
        }
      }
      ai._inCorner = cornerNow;
      if (ai.mistakeT > 0) { ai.mistakeT -= dt; vTarget *= arche.mistakeSlow; }
    }
    vTarget *= rubber;
    if (ai.finished) vTarget = Math.min(vTarget, 22);
    if (tr.sprint && ai.s >= (tr.finishS || tr.L) - 0.86) vTarget = 0;   // v19: rivals brake at the finish gate (never beyond the course)
    if (!racing) { ai.speed = 0; }

    const decel = ai.speed > vTarget + 0.3;
    ai.brakingVis = decel;
    // v19 — ALIVE & AGGRESSIVE AI: tail-out drift angle + subtle body roll on medium/sharp corners, brake flare on entry
    { const kA = tr.kappa[aheadIdx] || 0, akA = Math.abs(kA);
      const cornering = racing && !ai.inAir && ai.speed > 19 && akA > 0.0105;
      const slipTarget = cornering ? -clamp(kA * 78, -0.32, 0.32) * clamp(ai.speed / 42, 0.5, 1.1) : 0;
      ai.slip = damp(ai.slip || 0, slipTarget, cornering ? 4.2 : 6.5, dt);
      const rollTarget = cornering ? -clamp(kA * 52, -0.11, 0.11) * clamp(ai.speed / 40, 0.5, 1.15) : 0;
      ai.bodyRoll = damp(ai.bodyRoll || 0, rollTarget, 5.0, dt);
      ai.driftVis = cornering && Math.abs(ai.slip) > 0.07;
      ai.brakeFlash = decel || (cornering && akA > 0.016 && ai.speed > 26);
    }
    const ac = race.aiCfg || cfg.ai;
    if (racing) {
      if (ai.speed < vTarget) ai.speed = Math.min(vTarget, ai.speed + (ac.accel || cfg.ai.accel) * (boosting ? 1.5 : 1) * dt);
      else ai.speed = Math.max(vTarget, ai.speed - (ac.brake || cfg.ai.brake) * dt);
    }

    const ds = racing ? ai.speed * dt : 0;
    ai.s = tr.sprint ? Math.min(Math.max(0, (tr.finishS || tr.L) - 0.8), ai.s + ds) : mod(ai.s + ds, tr.L);
    if (racing) ai.totalDist += ds;
    const finDist = tr.sprint ? (tr.finishS || tr.L) : race.totalLaps * tr.L;
    if (!ai.finished && ai.totalDist >= finDist && race.phase === 'race') {
      ai.finished = true; ai.finishTime = race.raceTime;
    }

    // v25 (#24484) — GRID LOCK: while the 3·2·1 countdown rolls, rivals STAY on their staggered grid slots (no lateral slide to
    // their racing lanes → grid cars can never converge and overlap before GO!)
    if (racing) {
    // lane target: personal spread lane + inside line + smart overtaking avoidance (never a wall)
    const maxLat = Math.max(0.4, tr.halfWidth - 1.3);
    let targetLat = ai.laneBias + clamp(tr.kappa[aheadIdx] * 42, -2.4, 2.4) * cfg.ai.lineAmount * 0.55;
    const naturalLat = targetLat;
    // v29 — MISTAKE_PRONE / chase: Random Offset — slow sinusoidal line wander around the natural racing line
    if (arche.randomOffset && arche.randomOffset.amp > 0 && !ai.finished) {
      const ph = race.raceTime * arche.randomOffset.freq * Math.PI * 2 + (ai.archPhase || 0);
      targetLat += (Math.sin(ph) * 0.62 + Math.sin(ph * 2.37 + 1.3) * 0.38) * arche.randomOffset.amp;
    }
    // v29 — AGGRESSIVE_BLOCKER: defend the line against the nearest chaser right behind — FAIR BOUNDS: only within
    // blockRange (12 m), lateral shift clamped to ±maxShift (2.0 m) off its own line and always inside the road.
    let blocking = false;
    if (arche.blocking && arche.blocking.enabled && !ai.finished && race.phase === 'race') {
      const blk = arche.blocking;
      let chaser = null, chaserGap = 1e9;
      const pGap = ai.totalDist - p.totalDist;              // > 0 → the chaser is behind this rival
      if (pGap > blk.minGap && pGap < blk.range) { chaser = p; chaserGap = pGap; }
      if (!chaser) {
        for (const other of race.allCars) {
          if (other === ai) continue;
          const g = ai.totalDist - other.totalDist;
          if (g > blk.minGap && g < blk.range && g < chaserGap) { chaser = other; chaserGap = g; }
        }
      }
      if (chaser) {
        const cLat = chaser.lat || 0;
        const cover = cLat + (cLat >= 0 ? 1 : -1) * blk.offset;
        const shift = clamp(cover - targetLat, -blk.maxShift, blk.maxShift);
        targetLat = clamp(targetLat + shift * blk.cover, -maxLat, maxLat);
        ai.blockShift = Math.round((targetLat - naturalLat) * 1000) / 1000;
        blocking = true;
      } else ai.blockShift = 0;
    }
    if (blocking && !ai._blocking) { ai.blocks = (ai.blocks || 0) + 1; if (race.v29) race.v29.blocks++; }
    if (blocking && race.v29) race.v29.blockFrames++;
    ai._blocking = blocking;
    // v14.2 — deliberate ramp seeking: steer toward slim jump ramps and launch airborne!
    let rampSeek = null;
    if (racing && !ai.inAir && !ai.finished && (ai.rampLove || 0) > 0.5 && tr.ramps && tr.ramps.length) {
      for (const r of tr.ramps) {
        const dR = tr.sprint ? (r.s0 - ai.s) : wrapDelta(r.s0 - ai.s, tr.L);
        if (dR > 3 && dR < 24 && Math.abs(r.lat) <= maxLat + 0.4) { rampSeek = r; break; }
      }
    }
    if (rampSeek) {
      const off = ((ai.id % 3) - 1) * 0.52;
      targetLat = clamp(rampSeek.lat + off, -Math.max(0.5, rampSeek.width / 2 - 0.35), Math.max(0.5, rampSeek.width / 2 - 0.35));
      // if another car is right beside on the ramp lane, pick the free side of that ramp
      for (const other of race.allCars) {
        if (other === ai) continue;
        const gap = other.totalDist - ai.totalDist;
        if (gap > -1.5 && gap < 7 && Math.abs((other.lat || 0) - targetLat) < 1.5) {
          const alt = targetLat > 0 ? targetLat - 1.1 : targetLat + 1.1;
          targetLat = clamp(alt, -Math.max(0.5, rampSeek.width / 2 - 0.35), Math.max(0.5, rampSeek.width / 2 - 0.35));
          break;
        }
      }
    } else {
      // avoidance: pick the side with MORE open room, never push into a wall or stack into other cars
      let blockedBy = null, bestGap = 1e9;
      for (const other of race.allCars) {
        if (other === ai) continue;
        const gap = other.totalDist - ai.totalDist;
        if (gap > 0.6 && gap < 12 && Math.abs((other.lat || 0) - ai.lat) < 2.05) {
          if (gap < bestGap) { bestGap = gap; blockedBy = other; }
        }
      }
      if (blockedBy) {
        const oLat = blockedBy.lat || 0;
        const leftRoom = oLat - (-maxLat), rightRoom = maxLat - oLat;
        const preferLeft = (ai.lat < oLat) || (Math.abs(ai.lat - oLat) < 0.4 && leftRoom > rightRoom);
        let cand = oLat + (preferLeft ? -2.45 : 2.45);
        if (Math.abs(cand) > maxLat) cand = oLat + (preferLeft ? 2.45 : -2.45);
        targetLat = clamp(cand, -maxLat, maxLat);
      } else {
        // gentle repulsion from cars alongside so packs fan out across the wider road
        for (const other of race.allCars) {
          if (other === ai) continue;
          const gap = other.totalDist - ai.totalDist;
          if (Math.abs(gap) <= 1.2 && Math.abs((other.lat || 0) - ai.lat) < 2.2) {
            const dir = ai.lat >= (other.lat || 0) ? 1 : -1;
            targetLat = clamp(targetLat + dir * 1.4, -maxLat, maxLat);
            break;
          }
        }
      }
    }
    // v29 — a cornering mistake runs the car wide off the line (natural overtaking gap for the pack behind)
    if (ai.mistakeT > 0 && (arche.mistakeWide || 0) > 0) targetLat = clamp(targetLat + (ai.mistakeSide || 1) * arche.mistakeWide, -maxLat, maxLat);
    targetLat = clamp(targetLat, -maxLat, maxLat);
    // v17 smooth AI: small dead-band on the lateral target stops micro left/right twitching while following splines / drafting
    if (Math.abs(targetLat - ai.lat) > 0.10 || rampSeek) ai.lat = damp(ai.lat, targetLat, rampSeek ? 2.8 : 1.8, dt);
    } else ai.lat = ai.gridLat != null ? ai.gridLat : ai.lat;
    const pt = tr.pointAt(ai.s, ai.lat, tmpP);
    ai.x = pt.x; ai.z = pt.z; ai.yaw = pt.yaw; ai.idx = idx;
    // v16 — exponential render-pose damping: rivals glide smoothly along the spline (no per-frame snapping/jitter)
    if (ai.rx == null) { ai.rx = ai.x; ai.rz = ai.z; ai.ryaw = ai.yaw; ai.ry = 0; ai.rpitch = 0; }
    { const dtc = Math.min(0.05, Math.max(0.001, dt)); const sm = 1 - Math.exp(-14 * dtc);
      ai.rx += (ai.x - ai.rx) * sm; ai.rz += (ai.z - ai.rz) * sm;
      let dy = ai.yaw - ai.ryaw; while (dy > Math.PI) dy -= Math.PI * 2; while (dy < -Math.PI) dy += Math.PI * 2;
      ai.ryaw += dy * (1 - Math.exp(-15 * dtc));
      ai.rpitch = damp(ai.rpitch || 0, ai.pitch || 0, 12, dtc); }

    // v14.2 — AI ramp physics: follow wedge height, launch at the ramp lip, fly with real y arc & landing sparks
    if (racing && !ai.finished) {
      if (!ai.inAir) {
        const hitR = tr.rampAt ? tr.rampAt(ai.s, ai.lat) : null;
        if (hitR) {
          const r = hitR.ramp;
          ai.onRamp = true; ai.y = r.height * hitR.progress; ai.pitch = r.angle;
          if ((hitR.progress >= 0.9 || hitR.progress >= 0.5 && ai.s + Math.max(0, ai.speed) * dt >= r.s1 - 0.05) && ai.speed > 14) {
            ai.inAir = true; ai.onRamp = false; ai.airTime = 0; ai.y = r.height;
            ai.vy = ai.speed * r.slope * 1.5 + 1.6 + (ai.boosting ? 1.2 : 0);
            ai.airJumps = (ai.airJumps || 0) + 1;
            if (r.barrel) { ai.barrelRoll = 0.0001; ai.rollAnim = 0; ai.airDurEst = clamp((ai.vy / 26) * 2 * 0.85, 0.55, 1.6); }
            if (Math.hypot(ai.x - p.x, ai.z - p.z) < 55) spawnSmoke(ai.x, ai.y + 0.2, ai.z, 0, 0, false);
          }
        } else { ai.onRamp = false; ai.y = 0; ai.pitch = damp(ai.pitch || 0, 0, 12, dt); }
      }
      if (ai.inAir) {
        ai.airTime = (ai.airTime || 0) + dt;
        if (ai.barrelRoll > 0) ai.rollAnim = Math.min(1, ai.airTime / (ai.airDurEst || 0.9));
        ai.vy -= 26 * dt;
        ai.y += ai.vy * dt;
        ai.pitch = damp(ai.pitch || 0, Math.atan2(ai.vy, Math.max(Math.abs(ai.speed), 6)) * 0.85, 10, dt);
        if (ai.y <= 0) {
          const impact = Math.max(0, -ai.vy);
          ai.y = 0; ai.vy = 0; ai.inAir = false; ai.pitch = 0; ai.onRamp = false; ai.barrelRoll = 0; ai.rollAnim = 0;
          const eyL = tr.elevAt ? tr.elevAt(ai.s) : 0;
          for (let k = 0; k < Math.min(10, 4 + Math.round(ai.airTime * 6)); k++) {
            const a = Math.random() * Math.PI * 2, sp = 2 + Math.random() * 6;
            spawnSpark(ai.x, eyL + 0.25, ai.z, Math.cos(a) * sp, 1.2 + Math.random() * 2.4, Math.sin(a) * sp, k % 2 ? 0xffb040 : 0xcfe4ff, 0.2 + Math.random() * 0.25, 0.35 + Math.random() * 0.3);
          }
          for (let k = 0; k < 3; k++) spawnSmoke(ai.x + (Math.random() - 0.5) * 1.4, eyL + 0.25, ai.z + (Math.random() - 0.5) * 1.4, (Math.random() - 0.5) * 2, (Math.random() - 0.5) * 2, false);
        }
      }
    } else if (race.phase === 'countdown') { ai.y = 0; ai.vy = 0; ai.inAir = false; ai.pitch = 0; }

    if (car) {
      car.group.visible = true;
      const eyA = tr.elevAt ? tr.elevAt(ai.s) : 0;
      const cdRev = race.phase === 'countdown';
      const revBeat = cdRev && (((Math.floor(performance.now() / 95) + ai.id) % 4) !== 0);
      const revShake = cdRev ? Math.abs(Math.sin(performance.now() * 0.022 + ai.id * 1.7)) * 0.012 : 0;
      const ryA = (ai.ry || 0) + ((eyA + (ai.y || 0)) - (ai.ry || 0)) * (1 - Math.exp(-16 * Math.min(0.05, Math.max(0.001, dt))));
      ai.ry = ryA;
      const rxA = ai.rx == null ? ai.x : ai.rx, rzA = ai.rz == null ? ai.z : ai.rz, ryawA = ai.ryaw == null ? ai.yaw : ai.ryaw;
      car.group.position.set(rxA, ryA + revShake, rzA);
      car.group.rotation.set(ai.rpitch || 0, ryawA + (ai.slip || 0), ai.barrelRoll > 0 ? (ai.rollAnim || 0) * Math.PI * 2 : (ai.bodyRoll || 0));
      if (car.setHead) car.setHead(true);
      car.setSteer(-clamp(tr.kappa[aheadIdx] * 22, -1, 1));
      car.updateWheels(dt, ai.speed);
      car.setBrake(ai.brakeFlash != null ? ai.brakeFlash : (decel && !boosting));
      car.setBoost(cdRev ? revBeat : boosting);
      car.setDRS((cdRev ? revBeat : boosting) && cfg.key === 'f1');
      // v19 pooled tire smoke while drifting through corners
      if (ai.driftVis && racing && !ai.inAir) {
        ai.smokeT = (ai.smokeT || 0) + dt;
        if (ai.smokeT > 0.085) {
          ai.smokeT = 0;
          const fx = Math.sin(ryawA), fz = Math.cos(ryawA), rxv = Math.cos(ryawA), rzv = -Math.sin(ryawA);
          for (const side of [-1, 1]) spawnSmoke(rxA - fx * 1.35 + rxv * side * 0.82, ryA + 0.16, rzA - fz * 1.35 + rzv * side * 0.82, -fx * 1.6 + (Math.random() - 0.5) * 1.4, -fz * 1.6 + (Math.random() - 0.5) * 1.4, false);
        }
      }
    }
  }
  // v25 (#24302) — SOLID CAR-TO-CAR COLLISION HITBOXES (player↔AI and AI↔AI, capsule closest-point push-out + bounce impulse)
  // + v10 KNOCKDOWN (boosting side-slam / pinning a rival against the wall)
  resolveCarCollisions(race, dt);
  syncAILodPack(race);
}

// ============================================================================
// v25 (#24302) — COLLISION HITBOXES: every car is a 2D CAPSULE (centre-line segment inflated by the real car half-width
// ≈ 1.0 m → 2.0 m wide, full car length ≈ 4.5–4.9 m). Each physics tick player↔AI and AI↔AI pairs get crisp positional
// push-out + glancing bounce impulse + bump SFX/sparks, so cars can never clip inside one another.
// ============================================================================
const CAR_HALF_W = 1.0;          // capsule radius (tube around the centre-line) → 2.0 m wide body
const CAR_AXIS_LEN = 4.6;        // default capsule full length (overridden by the player's model length)
const _capA = { x1: 0, z1: 0, x2: 0, z2: 0 }, _capB = { x1: 0, z1: 0, x2: 0, z2: 0 }, _segOut = { s: 0, t: 0, ax: 0, az: 0, bx: 0, bz: 0 };
function carCapsule(x, z, yaw, halfLen, r, out) {
  const fx = Math.sin(yaw), fz = Math.cos(yaw), hl = Math.max(0, halfLen - r);
  out.x1 = x - fx * hl; out.z1 = z - fz * hl; out.x2 = x + fx * hl; out.z2 = z + fz * hl;
  return out;
}
function closestSegSeg(p1x, p1z, q1x, q1z, p2x, p2z, q2x, q2z, out) {
  const d1x = q1x - p1x, d1z = q1z - p1z, d2x = q2x - p2x, d2z = q2z - p2z;
  const rx = p1x - p2x, rz = p1z - p2z;
  const a = d1x * d1x + d1z * d1z, e = d2x * d2x + d2z * d2z, f = d2x * rx + d2z * rz;
  const EPS = 1e-7; let s = 0, t = 0;
  if (a <= EPS && e <= EPS) { s = 0; t = 0; }
  else if (a <= EPS) { s = 0; t = clamp(f / e, 0, 1); }
  else {
    const c = d1x * rx + d1z * rz;
    if (e <= EPS) { t = 0; s = clamp(-c / a, 0, 1); }
    else {
      const b = d1x * d2x + d1z * d2z, denom = a * e - b * b;
      s = denom > EPS ? clamp((b * f - c * e) / denom, 0, 1) : 0;
      t = (b * s + f) / e;
      if (t < 0) { t = 0; s = clamp(-c / a, 0, 1); }
      else if (t > 1) { t = 1; s = clamp((b - c) / a, 0, 1); }
    }
  }
  out.s = s; out.t = t;
  out.ax = p1x + d1x * s; out.az = p1z + d1z * s;
  out.bx = p2x + d2x * t; out.bz = p2z + d2z * t;
  return out;
}
function resolveCarCollisions(race, dt) {
  if (race.phase !== 'race' || !race.ai) return;
  const tr = race.track, p = race.player;
  const pHalfLen = (() => { const k = race.carDef && race.carDef.modelKey; const d = (k && MODEL_DB[k]) || null; return Math.max(3.6, Math.min(5.2, (d && d.len ? d.len : CAR_AXIS_LEN))) * 0.5; })();
  const pR = CAR_HALF_W, aiR = CAR_HALF_W, aiHalf = CAR_AXIS_LEN * 0.5;
  const pActive = !(p.wreckedT > 0) && !(p.invulnT > 0) && !p.inAir && (p.y || 0) < 0.6;
  if (pActive) carCapsule(p.x, p.z, p.yaw, pHalfLen, pR, _capA);
  // ---- player ↔ AI ----
  if (pActive) {
    for (const ai of race.ai) {
      if (ai.eliminated || ai.knockT > 0 || ai.inAir) continue;
      if (Math.abs(p.x - ai.x) > 8 || Math.abs(p.z - ai.z) > 8) continue;
      carCapsule(ai.x, ai.z, ai.yaw, aiHalf, aiR, _capB);
      closestSegSeg(_capA.x1, _capA.z1, _capA.x2, _capA.z2, _capB.x1, _capB.z1, _capB.x2, _capB.z2, _segOut);
      let nx = _segOut.ax - _segOut.bx, nz = _segOut.az - _segOut.bz;
      const d = Math.hypot(nx, nz), minD = pR + aiR;
      if (d < minD - 0.002) {
        if (d < 1e-4) { nx = -Math.cos(ai.yaw); nz = Math.sin(ai.yaw); } else { nx /= d; nz /= d; }
        const pen = minD - d;
        // crisp positional push-out: player is pushed out 60%, the rival slides laterally away 40%
        p.x += nx * pen * 0.60; p.z += nz * pen * 0.60;
        const rX = tr.rightX[ai.idx], rZ = tr.rightZ[ai.idx];
        const dLat = -(nx * rX + nz * rZ) * pen * 0.48;
        const maxLat = Math.max(0.3, tr.halfWidth - 1.05);
        const nl = clamp((ai.lat || 0) + dLat, -maxLat, maxLat);
        if (nl !== ai.lat) { ai.lat = nl; const aq = tr.pointAt(ai.s, ai.lat, tmpP2); ai.x = aq.x; ai.z = aq.z; ai.yaw = aq.yaw; }
        const avx = ai.speed * Math.sin(ai.yaw), avz = ai.speed * Math.cos(ai.yaw);
        const rel = (p.vx - avx) * nx + (p.vz - avz) * nz;        // < 0 → approaching
        const latClose = Math.abs((p.vx - avx) * Math.cos(ai.yaw) - (p.vz - avz) * Math.sin(ai.yaw));
        const nearWall = Math.abs(ai.lat) > tr.halfWidth - 1.75;
        if (p.boosting && rel < -1.2 && (nearWall || latClose > 5.2) && !ai.finished) {
          // KNOCKDOWN!
          ai.knockT = 1.05;
          ai.speed *= 0.4;
          ai.boosting = false;
          p.gauge = Math.min(1, p.gauge + 0.2);
          race.knockdowns = (race.knockdowns || 0) + 1;
          if (!race.multi) race.slowmo = { t: 0.26, scale: 0.42 };   // solo only — ZERO slow-motion in multiplayer
          for (let k = 0; k < 20; k++) {
            const a = Math.random() * Math.PI * 2, sp = 3 + Math.random() * 10;
            spawnSpark(ai.x, 0.35 + Math.random() * 0.45, ai.z, Math.cos(a) * sp, 1.6 + Math.random() * 4.5, Math.sin(a) * sp, k % 2 ? 0xffb040 : 0x8fe9ff, 0.3 + Math.random() * 0.4, 0.5 + Math.random() * 0.45);
          }
          showCallout('KNOCKDOWN!', 'knock', 1.4);
          race.shake = Math.min(1, race.shake + 0.55);
          if (audio) { audio.ui('knockdown'); audio.crash(0.6); }
          continue;
        }
        if (rel < 0) {
          // glancing bounce impulse: separate the velocities along the contact normal (restitution 0.55) + rival scrubs a little speed
          p.vx -= nx * rel * 0.70; p.vz -= nz * rel * 0.70;
          ai.speed *= 0.985;
          const hit = -rel;
          race.shake = Math.min(1, race.shake + Math.min(0.32, 0.05 * hit));
          if (hit > 1.4 && race.raceTime - (race._bumpAt == null ? -9 : race._bumpAt) > 0.10) {
            race._bumpAt = race.raceTime;
            if (audio && audio.crash) audio.crash(Math.min(0.75, 0.09 * hit + 0.08));
            const hx = (_segOut.ax + _segOut.bx) * 0.5, hz = (_segOut.az + _segOut.bz) * 0.5;
            const nSp = Math.min(10, 3 + Math.round(hit * 0.7));
            for (let k = 0; k < nSp; k++) {
              const a = Math.random() * Math.PI * 2, sp = 1.5 + Math.random() * 4.5;
              spawnSpark(hx, 0.45 + Math.random() * 0.35, hz, Math.cos(a) * sp + nx * 2, 1.2 + Math.random() * 2.6, Math.sin(a) * sp + nz * 2, k % 2 ? 0xffc060 : 0xfff1c8, 0.16 + Math.random() * 0.18, 0.28 + Math.random() * 0.3);
            }
          }
        }
        const nr = tr.nearest(p.x, p.z, p.idx, 12, tmpN);
        p.idx = nr.idx; p.s = nr.s; p.lat = nr.lat;
      } else if (d < 3.35 && p.kmh > 90 && Math.abs(p.kmh - ai.speed * 3.6) > 28 && race.raceTime - (ai._nmT || -9) > 1.8 && !p.boosting) {
        ai._nmT = race.raceTime;
        pushFeed('NEAR MISS', 'amber', 1.5);
      }
    }
  }
  // ---- AI ↔ AI (lateral capsule separation along the racing line + gentle trailing-car lift) ----
  const aiList = race.ai, maxLatAI = Math.max(0.3, tr.halfWidth - 1.05), SEP = CAR_HALF_W * 2, LEN = CAR_AXIS_LEN;
  for (let i = 0; i < aiList.length; i++) {
    const a = aiList[i];
    if (a.eliminated || a.knockT > 0 || a.inAir) continue;
    for (let j = i + 1; j < aiList.length; j++) {
      const b = aiList[j];
      if (b.eliminated || b.knockT > 0 || b.inAir) continue;
      const dS = a.totalDist - b.totalDist;
      if (dS > LEN || dS < -LEN) continue;
      const dLat = (a.lat || 0) - (b.lat || 0);
      const ad = Math.abs(dLat);
      if (ad >= SEP) continue;
      const pen = SEP - ad, dir = dLat >= 0 ? 1 : -1;
      const push = pen * 0.55;
      a.lat = clamp((a.lat || 0) + dir * push, -maxLatAI, maxLatAI);
      b.lat = clamp((b.lat || 0) - dir * push, -maxLatAI, maxLatAI);
      // the car tucked behind lifts off the throttle a touch so packs never interpenetrate nose-to-tail
      const behind = dS > 0 ? b : a;
      behind.speed *= 0.975;
    }
  }
}

// ---------------------------------------------------------------------------
// v29 — STREET Near Miss: proximity box around rivals & roadside props → nitro fast charge
// Box: |along-track gap| ≤ boxLen/2 AND lateral centre gap ∈ [minGap, maxGap] AND passing speed ≥ minRel
// AND player speed ≥ minSpeed. Gain scales with speed (0.10 → 0.20 gauge); per-target cooldown; 1-line feed.
// ---------------------------------------------------------------------------
function checkNearMiss(race, dt) {
  race.nmFlash = Math.max(0, (race.nmFlash || 0) - dt * 2.6);
  race.drsInFlash = Math.max(0, (race.drsInFlash || 0) - dt * 1.6);   // v30 — F1 DRS zone entry mini flash decay
  const nm = race.vp && race.vp.nearMiss;
  if (!nm || race.multi || race.phase !== 'race') return;
  const p = race.player, tr = race.track;
  if (p.wreckedT > 0 || p.inAir || p.vLong <= 0 || p.speed < nm.minSpeed) return;
  const halfLen = nm.boxLen * 0.5;
  const v29 = race.v29 || (race.v29 = {});
  let hitGain = 0;
  for (const ai of race.ai) {
    if (ai.eliminated || ai.finished || ai.knockT > 0) continue;
    let ds = p.s - ai.s; if (!tr.sprint) ds = wrapDelta(ds, tr.L);
    if (Math.abs(ds) > halfLen) continue;
    const dLat = Math.abs((p.lat || 0) - (ai.lat || 0));
    if (dLat < nm.minGap || dLat > nm.maxGap) continue;
    if (Math.abs(p.vLong - ai.speed) < nm.minRel && !p.boosting) continue;
    if (race.raceTime - (ai._nmT == null ? -99 : ai._nmT) < nm.cooldown) continue;
    ai._nmT = race.raceTime;
    const gain = nearMissGain(nm, p.speed);
    p.gauge = Math.min(1, (p.gauge || 0) + gain);
    hitGain += gain; v29.nearMisses = (v29.nearMisses || 0) + 1; v29.nearMissGain = (v29.nearMissGain || 0) + gain;
  }
  // roadside props — brushing past a prop without hitting it also counts (smaller, separate cooldown)
  if (propSys && propSys.list && propSys.list.length) {
    const pm = nm.propMargin;
    for (const it of propSys.list) {
      if (it.broken) continue;
      let ds = p.s - it.s; if (!tr.sprint) ds = wrapDelta(ds, tr.L);
      if (Math.abs(ds) > 2.6) continue;
      const d = Math.hypot(p.x - it.x, p.z - it.z);
      const gap = d - (it.r + 1.15);      // 0 = the prop hit boundary (same radius as props.checkHit)
      if (gap <= pm[0] || gap > pm[1]) continue;
      if (race.raceTime - (it._nmT == null ? -99 : it._nmT) < nm.propCooldown) continue;
      it._nmT = race.raceTime;
      const gain = nearMissGain(nm, p.speed) * nm.propGainMul;
      p.gauge = Math.min(1, (p.gauge || 0) + gain);
      hitGain += gain; v29.propNearMisses = (v29.propNearMisses || 0) + 1; v29.nearMissGain = (v29.nearMissGain || 0) + gain;
    }
  }
  if (hitGain > 0) {
    race.nmFlash = 1;
    race.nmLastGain = hitGain;
    pushFeed(nm.feed || 'NEAR MISS +니트로', 'nitro', 1.5);
    // v30 — STREET near-miss feedback: synthesized wind-rush SFX + light cyan spark burst off the brushed side
    if (audio && audio.nearMissSfx) audio.nearMissSfx(Math.min(1, 0.35 + hitGain * 2.6));
    if (race.v30) race.v30.nearMissSfx = (race.v30.nearMissSfx || 0) + 1;
    const fxn = Math.sin(p.yaw), fzn = Math.cos(p.yaw), rxn = Math.cos(p.yaw), rzn = -Math.sin(p.yaw);
    const sideN = (p.lat || 0) >= 0 ? -1 : 1;
    for (let k = 0; k < 5; k++) {
      const a = Math.random() * Math.PI * 2, sp = 2 + Math.random() * 4;
      spawnSpark(p.x - fxn * (0.4 + Math.random() * 1.4) + rxn * sideN * 1.05, 0.3 + Math.random() * 0.35, p.z - fzn * (0.4 + Math.random() * 1.4) + rzn * sideN * 1.05,
        Math.cos(a) * sp * 0.6 + p.vx * 0.25, 1.2 + Math.random() * 2.4, Math.sin(a) * sp * 0.6 + p.vz * 0.25,
        k % 2 ? 0x8fe9ff : 0x2ad8ff, 0.16 + Math.random() * 0.14, 0.3 + Math.random() * 0.25);
    }
  }
}

// ---------------------------------------------------------------------------
// v10 — floating callouts (AIR TIME! / PERFECT DRIFT / KNOCKDOWN! / WRECKED!) & big countdown
// ---------------------------------------------------------------------------
// v19 — right-edge amber arcade event feed (borderless, crisp yellow underline, merges repeats into xN)
let feedItems = [];
function clearFeed() { const el = $('hudFeed'); if (el) el.innerHTML = ''; feedItems = []; }
function pushFeed(text, kind = 'amber', dur = 1.7) {
  try {
    const el = $('hudFeed'); if (!el) return;
    const now = performance.now();
    const last = feedItems[feedItems.length - 1];
    if (last && last.text === text && now - last.t < 2400 && last.el.isConnected) {
      last.n++; last.t = now; last.el.querySelector('.hf-txt').textContent = `${text} x${last.n}`;
      last.el.classList.remove('bump'); void last.el.offsetWidth; last.el.classList.add('bump');
      return;
    }
    const div = document.createElement('div');
    div.className = 'hf-item k-' + kind;
    div.innerHTML = '<i></i><span class="hf-txt"></span>';
    div.querySelector('.hf-txt').textContent = text;
    el.appendChild(div);
    requestAnimationFrame(() => { try { div.classList.add('on'); } catch (e) {} });
    const item = { text, el: div, t: now, n: 1 };
    feedItems.push(item);
    while (feedItems.length > 5) { const old = feedItems.shift(); try { old.el.remove(); } catch (e) {} }
    setTimeout(() => {
      try { if (!div.isConnected) return; div.classList.add('out'); setTimeout(() => { try { div.remove(); } catch (e) {} const ix = feedItems.indexOf(item); if (ix >= 0) feedItems.splice(ix, 1); }, 420); } catch (e) {}
    }, dur * 1000);
  } catch (e) {}
}
function feedFromCallout(text, cls) {
  const t = String(text || '');
  if (/KNOCKDOWN/i.test(t)) pushFeed('KNOCKDOWN', 'hit', 1.9);
  else if (/PERFECT DRIFT/i.test(t)) pushFeed('PERFECT RUN', 'drift', 1.9);
  else if (/AIR TIME/i.test(t)) pushFeed('AIR TIME', 'air', 1.8);
  else if (/NITRO/i.test(t)) pushFeed('NITRO PICK-UP', 'nitro', 1.7);
  else if (/SMASH/i.test(t)) pushFeed('SMASH', 'hit', 1.4);
  else if (/WRECKED/i.test(t)) pushFeed('WRECKED', 'bad', 1.8);
  else if (cls === 'drift') pushFeed('DRIFT', 'drift', 1.5);
  else if (cls === 'knock') pushFeed('KNOCKDOWN', 'hit', 1.9);
  else if (cls === 'pickup') pushFeed('NITRO PICK-UP', 'nitro', 1.7);
}
let calloutTimeout = null;
function showCallout(text, cls, dur) {
  feedFromCallout(text, cls);
  const el = $('callout'); if (!el) return;
  el.textContent = text;
  el.className = 'callout show ' + (cls || '');
  // restart CSS animation
  void el.offsetWidth;
  el.classList.add('pop');
  clearTimeout(calloutTimeout);
  calloutTimeout = setTimeout(() => { el.classList.remove('show', 'pop'); }, (dur || 1.3) * 1000);
}
let cdBigTimeout = null;
function setCountdownBig(txt, cls) {
  const el = $('countdownBig'); if (!el) return;
  if (!txt) { el.textContent = ''; el.className = 'countdown-big'; return; }
  el.textContent = txt;
  // v18 — each numeral gets its own sky placement class: 3 → upper right, 2 → upper left, 1 → tilted right edge
  const pos = txt === '3' ? ' cd3' : txt === '2' ? ' cd2' : txt === '1' ? ' cd1' : (txt === 'GO!' ? ' cdgo' : '');
  el.className = 'countdown-big show ' + (cls || '') + pos;
  void el.offsetWidth; el.classList.add('hit');
}

// ---------------------------------------------------------------------------
// Countdown / race flow
// ---------------------------------------------------------------------------
function updateRaceFlow(race, dt) {
  // ---------- v10 intro: 5-second no-skip map highlight drone flyover ----------
  if (race.phase === 'intro') {
    if (race.multi && race.multiStartAt) {
      const left = (race.multiStartAt - mp.serverNow()) / 1000;
      race.introT = Math.max(0, INTRO_SEC - Math.max(0, left - CD_SEC));
      if (left <= CD_SEC) {
        race.phase = 'countdown'; race.countdownT = clamp(mp.COUNTDOWN_SEC - left, 0, mp.COUNTDOWN_SEC);
        race.lightsOn = 0;
        const ic = $('introCap'); if (ic) ic.classList.remove('show');
        if (audio) audio.engineOn(true);
      }
    } else {
      race.introT = (race.introT || 0) + dt;
      if (race.introT >= INTRO_SEC) {
        race.phase = 'countdown'; race.countdownT = 0; race.lightsOn = 0; race.lightsSeen = 0;
        const ic = $('introCap'); if (ic) ic.classList.remove('show');
        if (audio) { audio.engineOn(true); audio.ui('start'); }
      }
    }
    return;
  }
  // ---------- 3 · 2 · 1 · GO! ----------
  if (race.phase === 'countdown') {
    // v18 — cinema letterbox bars slide in for the 3·2·1 start (own class so #hud numerals stay visible) and retract on GO!
    if (!document.body.classList.contains('cd-cine')) document.body.classList.add('cd-cine');
    if (race.multi && race.multiStartAt) {
      race.countdownT = Math.max(0, mp.COUNTDOWN_SEC - (race.multiStartAt - mp.serverNow()) / 1000);
    } else {
      race.countdownT += (window.__apexCdHold ? 0 : dt);
    }
    const goAt = (race.multi && race.multiStartAt) ? mp.COUNTDOWN_SEC : CD_SEC;
    const stepIdx = Math.min(2, Math.floor(race.countdownT / (goAt / 3)));   // 0,1,2 -> "3","2","1"
    const third = goAt / 3;
    const wantLights = race.countdownT < third ? 2 : race.countdownT < third * 2 ? 4 : 5;
    if (race.countdownT < goAt) {
      if (wantLights > race.lightsOn) {
        race.lightsOn = wantLights;
        race.lightsSeen = Math.max(race.lightsSeen || 0, wantLights);
        setStartLightsDom(race.lightsOn, true, false);
        world.setGantry(race.lightsOn);
      }
      const num = String(3 - stepIdx);
      if (race._cdShown !== num) {
        race._cdShown = num; setCountdownBig(num, 'num'); audio.countBeep(); if (stepIdx === 0 && audio.vz) audio.vz('countdown', 0.95); audio.gridRev(stepIdx); if (bgm) bgm.setDuck(0.94);
        // v14.10 — brief mode rule explanation appears with the "3" countdown and fades before GO! (never collides with GO!)
        if (stepIdx === 0) { const md = raceModeDesc(race); if (md && md.desc) showToast(md.title, md.desc, ((md.cls || '') + ' cdmode').trim(), 2.65); }
      }
    } else {
      // GO!
      race.phase = 'race';
      race.raceTime = 0; race.lapStart = 0; race.goTimer = 1.25;
      race._cdShown = null;
      race._cdGoSnap = true;                      // v18 — hard cut from the "1" front hero shot into the racing camera
      document.body.classList.remove('cd-cine', 'cine');      // letterbox bars retract on GO!
      race.lightsSeen = 5; race.lightsOn = 5;
      setStartLightsDom(5, true, true);
      world.setGantry(6);
      setCountdownBig('GO!', 'go');
      const icGO = $('introCap'); if (icGO) icGO.classList.remove('show');
      audio.goBeep();
      audio.ui('start');
      if (audio.vz) audio.vz('confirm_chime', 0.85);
      if (bgm) bgm.setDuck(1);
      // v14.10 — dismiss any countdown toast so GO! is clean and never overlaps a mode banner
      { const ht = $('hudToast'); if (ht) ht.classList.remove('show'); clearTimeout(toastTimeout); }
      // AI launch bursts!
      for (const ai of race.ai) { ai.boostT = Math.max(ai.boostT || 0, ai.startBoost || 1.0); }
      // v14.6 multiplayer: flush pre-race grid snapshots so remote cars launch immediately on GO!
      if (race.multi) { for (const rem of race.remotes || []) { rem.snaps = []; rem.lastSnapAt = 0; rem.speed = 0; rem.snapSteer = 0; rem.boost = false; } race._multiGoAt = performance.now(); }
      if (race.cfg && race.cfg.gauge) { /* keep player gauge from reset */ }
    }
    return;
  }
  if (race.phase === 'race') {
    race.raceTime += dt;
    if (race.goTimer > 0) {
      race.goTimer -= dt;
      if (race.goTimer <= 0) {
        setStartLightsDom(0, false, false);
        world.setGantry(0);
        setCountdownBig('');
      }
    }
    if ((race.rule === 'knockout' || race.rule === 'elimination') && race.ko && !race.ko.done) updateKnockout(race, dt);
    if (race.elimWreckT > 0) {
      race.elimWreckT -= dt;
      const pe = race.player; pe.speed = 0; pe.vx = 0; pe.vz = 0; pe.vLong = 0; pe.vLat = 0;
      if (race.elimWreckT <= 0) { race.elimWreckT = 0; race.noCine = true; finishRace(race); return; }
    }
    if (race.rule === 'infection' && race.infection) updateInfection(race, dt);
  }
}

// v9 KNOCKOUT rule — every koInterval seconds the last-place car (player or AI) is eliminated; last one standing wins.
function raceModeDesc(race) {
  const rule = race.rule || 'free';
  if (race.earningKind === 'quick-race') return { title: '퀵 레이스 · 파밍 컵', desc: '반복 주행으로 CR + 튜닝 부품을 모으세요!', cls: 'air' };
  if (race.earningKind === 'daily-credit') return { title: '⚡ 데일리 크레딧 런', desc: 'CR 2배 보상 · 하루 3회 도전 가능!', cls: 'air' };
  if (race.earningKind === 'daily-parts') return { title: '💰 데일리 부품 컵', desc: '튜닝 부품 2배 드롭 · 엔진/타이어 키트 보장!', cls: 'air' };
  if (rule === 'tutorial') return { title: '🎓 FIRST DRIVE TUTORIAL', desc: '슬라이드 조향 → DRIFT → BOOST → 점프대로 기본을 익히고 금화를 모으세요!', cls: 'air' };
  if (rule === 'elimination' || rule === 'knockout') return { title: '🔥 최후의 승자', desc: '최하위가 되면 탈락 카운트다운! 0이 되면 바로 폭발 탈락 — 최후의 1위가 우승!', cls: 'bad' };
  if (rule === 'infection') return { title: '☣ 감염 모드', desc: '출발 10초 후 최하위 감염 · 접촉 전염 · 무한 니트로 · 게이트로 시간 연장!', cls: 'bad' };
  if (rule === 'sprint') return { title: 'SPRINT · A→B', desc: '원샷 점대점 질주 — 100% 결승선을 먼저 통과하세요!', cls: 'air' };
  if (rule === 'time') return { title: 'TIME ATTACK', desc: '컷 타임 안에 완주해 ★1·★2·★3을 노리세요!', cls: 'air' };
  if (rule === 'classic' || rule === 'free') return { title: `CLASSIC · ${race.totalLaps} LAPS`, desc: `${race.totalLaps}랩 레이스 — ★1 완주 · ★2 2위 · ★3 1위!`, cls: '' };
  return { title: 'RACE START', desc: '', cls: '' };
}
function updateElimDangerHud(show, timeLeft) {
  const el = $('elimDanger'); if (!el) return;
  if (!show) {
    if (!el.classList.contains('hidden')) el.classList.add('hidden');
    document.body.classList.remove('elim-alert');
    return;
  }
  const n = Math.max(0, Math.ceil(timeLeft || 0));
  const num = $('elimDangerNum');
  if (num && num.textContent !== String(n)) { num.textContent = String(n); void num.offsetWidth; }
  el.classList.remove('hidden');
  el.classList.toggle('critical', n <= 5);
  document.body.classList.add('elim-alert');
}
function spawnExplosion(x, y, z, big = true) {
  const n = big ? 44 : 24;
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, sp = 3 + Math.random() * (big ? 14 : 8), up = 2 + Math.random() * (big ? 8 : 5);
    spawnSpark(x, y + Math.random() * 0.5, z, Math.cos(a) * sp, up, Math.sin(a) * sp,
      i % 3 === 0 ? 0xffe27a : i % 3 === 1 ? 0xff7a1a : 0xff2f1e, 0.45 + Math.random() * 0.55, 0.55 + Math.random() * 0.55);
  }
  for (let i = 0; i < (big ? 12 : 6); i++) {
    spawnSmoke(x + (Math.random() - 0.5) * 2.4, y + 0.3, z + (Math.random() - 0.5) * 2.4, (Math.random() - 0.5) * 7, 2 + Math.random() * 5, true);
  }
}
// v9/v14.3 ELIMINATION (최후의 승자) — every interval the last-place car is eliminated.
// • player in LAST place → big pulsing red danger countdown (탈락 위험! N..1) + red screen-edge pulse
// • countdown reaches 0 → NO finish cinematic: car explodes on the spot (sparks + crash SFX)
//   AI wrecks tilted while the race roars on; player gets a ~1.2s wreck impact then goes straight to Results.
function updateKnockout(race, dt) {
  const ko = race.ko;
  if (!ko || ko.done) { updateElimDangerHud(false); return; }
  const p = race.player;
  const alive = [{ isPlayer: true, d: p.totalDist }, ...race.ai.filter((a) => !a.eliminated).map((a) => ({ isPlayer: false, ai: a, d: a.totalDist }))];
  if (alive.length <= 1) { updateElimDangerHud(false); return; }
  let low = alive[0];
  for (const c of alive) if (c.d < low.d) low = c;
  const timeLeft = Math.max(0, ko.nextAt - race.raceTime);
  // danger countdown whenever the PLAYER is currently last
  updateElimDangerHud(low.isPlayer, timeLeft);
  if (race.raceTime < ko.nextAt) return;
  const round = ko.round + 1;
  ko.round = round;
  updateElimDangerHud(false);
  if (low.isPlayer) {
    ko.eliminated.push('YOU');
    ko.done = true;
    race.koResult = { won: false, survived: Math.max(0, round - 1), place: alive.length, totalCars: race.totalCars, round };
    p.rank = alive.length;
    // 💥 immediate explosion on the spot — NO finish cinematic
    const ey = race.track && race.track.elevAt ? race.track.elevAt(p.s) : 0;
    spawnExplosion(p.x, ey + 0.8, p.z, true);
    p.speed = 0; p.vx = 0; p.vz = 0; p.vLong = 0; p.vLat = 0; p.boosting = false; p.boostLatch = false; p.drifting = false; p.gauge = 0;
    if (playerCar) playerCar.group.visible = true;
    race.shake = 1; race.elimWreckT = 1.25; race.eliminatedPlayer = true;
    showCallout('💥 탈락!', 'bad', 2.0);
    showToast('ELIMINATED!', `최하위 탈락 · ${alive.length}위`, 'bad', 1.9);
    if (audio) { audio.crash(1); audio.ui('wreck'); audio.engineOn(false); }
    return;
  }
  const ai = low.ai;
  ai.eliminated = true;
  ai.finished = true;
  ai.finishTime = race.raceTime;
  ai.speed = 0; ai.boosting = false; ai.boostT = 0; ai.wreckT = 1.25;
  const eyA = race.track && race.track.elevAt ? race.track.elevAt(ai.s) : 0;
  spawnExplosion(ai.x, eyA + 0.75, ai.z, true);
  if (ai.car && ai.car.group) ai.car.group.visible = true;
  ko.eliminated.push(ai.name);
  const remain = alive.length - 1;
  showToast(`💥 ${ai.name} OUT!`, `최후의 승자 ${round}라운드 · 남은 ${remain}대`, 'bad', 1.8);
  if (audio) { audio.comboChime(2); audio.crash(0.65); }
  if (remain <= 1) {
    ko.done = true;
    race.koResult = { won: true, survived: round, place: 1, totalCars: race.totalCars, round };
    finishRace(race);
    return;
  }
  ko.nextAt += ko.interval || 20;
}

// ---------------------------------------------------------------------------
// v14 ☣ INFECTION MODE — 10s after launch the last-place car is infected (toxic green glow,
// unlimited nitro, contact contagion tag, glowing gates extend the countdown). Timer 0 → BOOM clean respawn.
// ---------------------------------------------------------------------------
function ensureInfectionGlowTex() {
  if (infectionAuraTex) return infectionAuraTex;
  infectionAuraTex = new THREE.CanvasTexture(makeGlowCanvas(128, 'rgba(150,255,120,0.95)', 'rgba(60,255,80,0.55)', 0.42));
  infectionAuraTex.colorSpace = THREE.SRGBColorSpace;
  return infectionAuraTex;
}
function makeInfectionAura(carGroup) {
  const mat = new THREE.SpriteMaterial({ map: ensureInfectionGlowTex(), color: 0x6dff7a, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending });
  const sp = new THREE.Sprite(mat);
  sp.position.set(0, 0.65, 0); sp.scale.set(4.4, 2.4, 1); sp.visible = false;
  if (carGroup) carGroup.add(sp);
  return sp;
}
function setInfectionGlow(car, on) {
  if (!car || !car.group || car.isLodProxy) return;
  if (!car._infectAura) car._infectAura = makeInfectionAura(car.group);
  car._infectAura.visible = !!on;
  if (on) { const t = performance.now() * 0.006; car._infectAura.material.opacity = 0.72 + Math.sin(t) * 0.24; }
  // v15 — visibly tint the infected car's body toxic neon green (restored exactly when cured / race ends)
  if (car.bodyMat && car.bodyMat.color) {
    if (on) {
      if (car._infectOrig == null) car._infectOrig = car.bodyMat.color.getHex();
      car.bodyMat.color.setHex(0x2eff5a);
    } else if (car._infectOrig != null) {
      car.bodyMat.color.setHex(car._infectOrig);
      car._infectOrig = null;
    }
  }
  if (car._infectAura && !on) car._infectAura.visible = false;
}
function ensureInfectionGates(race) {
  if (!infectionGateGroup) {
    infectionGateGroup = new THREE.Group();
    scene.add(infectionGateGroup);
  }
  while (infectionGateGroup.children.length) { const c = infectionGateGroup.children.pop(); if (c.geometry && c.geometry.__infGate) c.geometry.dispose(); if (c.material && c.material.__infGate) c.material.dispose(); }
  const tr = race.track, half = tr.halfWidth;
  const mat = new THREE.MeshBasicMaterial({ color: 0x45ff8a }); mat.__infGate = true;
  const matDim = new THREE.MeshBasicMaterial({ color: 0x1d7a45 }); matDim.__infGate = true;
  const postG = new THREE.BoxGeometry(0.34, 6.0, 0.34); postG.__infGate = true;
  const beamG = new THREE.BoxGeometry((half + 1.6) * 2, 0.34, 0.34); beamG.__infGate = true;
  const N = race.infection.gateCount || 8;
  const gates = [];
  for (let k = 0; k < N; k++) {
    const s = ((k + 0.6) / N) * tr.L;
    const p = tr.pointAt(s, 0, {});
    const g = new THREE.Group(); g.position.set(p.x, (tr.elevAt ? tr.elevAt(s) : 0), p.z); g.rotation.y = p.yaw;
    for (const sx of [-1, 1]) { const po = new THREE.Mesh(postG, mat); po.position.set(sx * (half + 1.45), 3.0, 0); g.add(po); }
    const bm = new THREE.Mesh(beamG, mat); bm.position.set(0, 6.0, 0); g.add(bm);
    g.userData.mat = mat; g.userData.gate = true;
    infectionGateGroup.add(g);
    gates.push({ s, group: g, done: false });
  }
  race.infection.gates = gates;
  infectionGateGroup.visible = true;
}
function hideInfectionGates() { if (infectionGateGroup) infectionGateGroup.visible = false; }
function resetInfectionGates(race) {
  if (!race.infection || !infectionGateGroup) return;
  race.infection.gatesPassed = {};
  for (const gt of race.infection.gates) { gt.done = false; gt.group.visible = true; gt.group.scale.setScalar(1); }
}
function choosePatient(race) {
  const p = race.player;
  const list = [{ isPlayer: true, d: p.totalDist }];
  for (const ai of race.ai) if (!ai.eliminated && !ai.finished) list.push({ isPlayer: false, ai, d: ai.totalDist });
  if (list.length < 2) return null;
  let low = list[0]; for (const c of list) if (c.d < low.d) low = c;
  return low.isPlayer ? 'player' : low.ai.id;
}
function setPatient(race, who) {
  const inf = race.infection; if (!inf) return;
  // clear old glow
  if (playerCar) setInfectionGlow(playerCar, false);
  for (const ai of race.ai) { ai.infected = false; if (ai.car) setInfectionGlow(ai.car, false); }
  inf.patient = who; inf.active = !!who; inf.timer = inf.maxTimer || 14;
  if (who === 'player') {
    setInfectionGlow(playerCar, true);
    showCallout('☣ INFECTED!', 'infect', 1.7);
    if (audio) audio.ui('start');
  } else if (who != null) {
    const ai = race.ai[who]; if (ai) { ai.infected = true; if (ai.car) setInfectionGlow(ai.car, true); ai.boostT = 0.4; }
    showCallout(`☣ ${ai ? ai.name : 'RIVAL'} INFECTED!`, 'infect', 1.5);
  }
}
function infectionExplode(race, who) {
  const inf = race.infection; if (!inf) return;
  if (who === 'player') {
    const p = race.player;
    for (let i = 0; i < 26; i++) { const a = Math.random() * Math.PI * 2, sp = 3 + Math.random() * 11; spawnSpark(p.x, 0.3 + Math.random() * 0.5, p.z, Math.cos(a) * sp, 1.5 + Math.random() * 5, Math.sin(a) * sp, i % 2 ? 0x6dff7a : 0xffb040, 0.35 + Math.random() * 0.4, 0.5 + Math.random() * 0.45); }
    for (let i = 0; i < 8; i++) spawnSmoke(p.x + (Math.random() - 0.5) * 2, 0.4, p.z + (Math.random() - 0.5) * 2, (Math.random() - 0.5) * 4, (Math.random() - 0.5) * 4, true);
    p.wreckedT = 1.15; p.vx = 0; p.vz = 0; p.speed = 0; p.vLong = 0; p.vLat = 0; p.inAir = false; p.y = 0; p.boosting = false; p.boostLatch = false;
    race.wreck = { t: 0, x: p.x, z: p.z }; race.shake = 1;
    showCallout('☣ BOOM!', 'bad', 1.5);
    if (audio) { audio.ui('wreck'); audio.crash(0.9); }
  } else {
    const ai = race.ai[who];
    if (ai) {
      for (let i = 0; i < 20; i++) { const a = Math.random() * Math.PI * 2, sp = 3 + Math.random() * 9; spawnSpark(ai.x, 0.35 + Math.random() * 0.4, ai.z, Math.cos(a) * sp, 1.5 + Math.random() * 4, Math.sin(a) * sp, i % 2 ? 0x6dff7a : 0xffb040, 0.3 + Math.random() * 0.35, 0.45 + Math.random() * 0.4); }
      ai.knockT = 1.05; ai.speed *= 0.35; ai.boostT = 0; ai.infected = false;
      if (ai.car) setInfectionGlow(ai.car, false);
      showCallout(`☣ ${ai.name} BOOM!`, 'infect', 1.3);
    }
    if (audio) audio.crash(0.5);
  }
  inf.active = false; inf.patient = null; inf.cured = (inf.cured || 0) + 1; inf.nextAt = race.raceTime + 8;
}
function updateInfection(race, dt) {
  const inf = race.infection; if (!inf || race.phase !== 'race') return;
  const tr = race.track, p = race.player;
  // v15 — crisp green edge vignette while the player is infected
  const pInf = !!(inf.active && inf.patient === 'player');
  if (document.body.classList.contains('infect-active') !== pInf) document.body.classList.toggle('infect-active', pInf);
  { const iv = $('infectVig'); if (iv && iv.classList.contains('on') !== pInf) iv.classList.toggle('on', pInf); }
  // gates pulse & expire visibility
  for (const gt of inf.gates || []) {
    if (gt.done) continue;
    gt.group.scale.setScalar(1 + Math.sin(performance.now() * 0.006 + gt.s) * 0.025);
  }
  if (!inf.active) {
    if (race.raceTime >= inf.nextAt) {
      const who = choosePatient(race);
      if (who != null) setPatient(race, who);
    }
    return;
  }
  inf.timer -= dt;
  // patient position helper
  const patPlayer = inf.patient === 'player';
  const patAI = patPlayer ? null : race.ai[inf.patient];
  if (!patPlayer && (!patAI || patAI.eliminated)) { setPatient(race, null); inf.nextAt = race.raceTime + 4; return; }
  // toxic green spores drifting off the infected car
  inf.fxAcc = (inf.fxAcc || 0) + dt;
  if (inf.fxAcc > 0.08) {
    inf.fxAcc = 0;
    const cx = patPlayer ? p.x : patAI.x, cz = patPlayer ? p.z : patAI.z;
    const cy = (patPlayer ? (p.y || 0) : (patAI.y || 0)) + 0.55;
    for (let k = 0; k < 2; k++) spawnSpark(cx + (Math.random() - 0.5) * 1.9, cy, cz + (Math.random() - 0.5) * 1.9, (Math.random() - 0.5) * 1.6, 1.0 + Math.random() * 1.8, (Math.random() - 0.5) * 1.6, k ? 0x6dff7a : 0x2eff5a, 0.3 + Math.random() * 0.25, 0.35 + Math.random() * 0.28);
  }
  // passing glowing gates extends timer (+3s)
  const patS = patPlayer ? p.s : patAI.s;
  const patLat = patPlayer ? p.lat : patAI.lat;
  for (let gi = 0; gi < (inf.gates || []).length; gi++) {
    const gt = inf.gates[gi]; if (gt.done) continue;
    if (Math.abs(wrapDelta(patS - gt.s, tr.L)) < 4.2 && Math.abs(patLat) < tr.halfWidth + 0.5 && !(patPlayer && p.inAir)) {
      gt.done = true; gt.group.visible = false; inf.gatesPassed[gi] = 1; inf.gateExtends++; inf.timer = Math.min(30, inf.timer + 3);
      showCallout('GATE +3s', 'infect', 1.0);
      if (audio && audio.ui) audio.ui('pickup');
    }
  }
  // contact contagion (tag): patient touches a healthy car -> that car becomes patient, old patient recovers
  const targets = [];
  if (patPlayer) { for (const ai of race.ai) if (!ai.eliminated && !ai.finished && ai.knockT <= 0) targets.push({ who: ai.id, x: ai.x, z: ai.z }); }
  else {
    if (!p.finished && p.wreckedT <= 0) targets.push({ who: 'player', x: p.x, z: p.z });
    for (const ai of race.ai) if (ai.id !== patAI.id && !ai.eliminated && !ai.finished && !ai.infected && ai.knockT <= 0) targets.push({ who: ai.id, x: ai.x, z: ai.z });
  }
  const px_ = patPlayer ? p.x : patAI.x, pz_ = patPlayer ? p.z : patAI.z;
  for (const t of targets) {
    if (Math.hypot(t.x - px_, t.z - pz_) < 2.7) {
      inf.tags++; inf.maxTimer = 14;
      setPatient(race, t.who);
      inf.timer = Math.min(22, (inf.maxTimer || 14) + 2);
      if (audio) audio.ui('knockdown');
      break;
    }
  }
  if (inf.timer <= 0) infectionExplode(race, inf.patient);
}

// ---------------------------------------------------------------------------
// v14 🎓 INTERACTIVE FIRST-TIME TUTORIAL — guided steering/drift/boost/jump with glowing CR coins
// (hard cap 10,000 CR per account, paid once; finish → SHOP filtered to affordable CLASS D starters)
// ---------------------------------------------------------------------------
function disposeTutorialCoins() {
  if (!tutCoinSys) return;
  try { scene.remove(tutCoinSys.mesh); tutCoinSys.mesh.geometry.dispose(); tutCoinSys.mesh.material.dispose(); } catch (e) {}
  tutCoinSys = null;
}
function buildTutorialCoins(race) {
  disposeTutorialCoins();
  const tr = race.track;
  const geo = new THREE.CylinderGeometry(0.42, 0.42, 0.10, 14);
  geo.rotateX(Math.PI / 2);
  const mat = new THREE.MeshStandardMaterial({ color: 0xffc23a, emissive: 0xffa200, emissiveIntensity: 1.35, metalness: 0.85, roughness: 0.22 });
  const mesh = new THREE.InstancedMesh(geo, mat, TUT_COIN_N);
  mesh.frustumCulled = false;
  const coins = [];
  for (let i = 0; i < TUT_COIN_N; i++) {
    const s = tr.L * (0.055 + (0.89 * i) / (TUT_COIN_N - 1));
    const idx = Math.max(0, Math.min(tr.n - 1, Math.floor((s / tr.ds) % tr.n)));
    const kp = tr.kappa[idx] || 0;
    let lat = clamp(-kp * 52, -(tr.halfWidth - 1.5), tr.halfWidth - 1.5) + Math.sin(i * 1.17) * 0.55;
    lat = clamp(lat, -(tr.halfWidth - 1.2), tr.halfWidth - 1.2);
    const pt = tr.pointAt(s, lat, {});
    const gy = pt.y + 1.15;
    coins.push({ s, lat, x: pt.x, z: pt.z, y: gy, active: true, phase: i * 0.37 });
  }
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  scene.add(mesh);
  tutCoinSys = { mesh, coins, dummy: new THREE.Object3D() };
  updateTutorialCoins(race, 0);
}
function updateTutorialCoins(race, dt) {
  if (!tutCoinSys || !race.tutorial) return;
  const sys = tutCoinSys, p = race.player, tr = race.track, t = performance.now() * 0.001;
  const tut = race.tut || (race.tut = { coins: 0, coinCr: 0, flags: { steer: false, drift: false, boost: false, jump: false }, step: 0 });
  for (let i = 0; i < sys.coins.length; i++) {
    const c = sys.coins[i];
    if (c.active && race.phase === 'race') {
      if (Math.hypot(p.x - c.x, p.z - c.z) < 2.45 && Math.abs((tr.elevAt ? tr.elevAt(p.s) : 0) + p.y + 0.8 - c.y) < 2.4) {
        c.active = false; tut.coins++; tut.coinCr = Math.min(10000, tut.coinCr + TUT_COIN_VAL);
        showCallout(`CR +${TUT_COIN_VAL}`, 'pickup', 0.75);
        if (audio && audio.ui) audio.ui('pickup');
        race.pickupFlash = 1;
      }
    }
    sys.dummy.position.set(c.x, c.y + Math.sin(t * 2.6 + c.phase) * 0.12, c.z);
    sys.dummy.rotation.set(0, t * 2.5 + c.phase, 0);
    const sc = c.active ? 1 : 0;
    sys.dummy.scale.set(sc, sc, sc);
    sys.dummy.updateMatrix();
    sys.mesh.setMatrixAt(i, sys.dummy.matrix);
  }
  sys.mesh.instanceMatrix.needsUpdate = true;
}
function updateTutorialHUD(race) {
  const el = $('tutorialHud'); if (!el) return;
  // v17: hide the tutorial banner immediately once the race finishes (it sat on top of the TUTORIAL CLEAR logo)
  if (!race || !race.tutorial || race.phase === 'finished') { el.classList.add('hidden'); el._tutSig = ''; return; }
  el.classList.remove('hidden');
  const tut = race.tut || { coins: 0, coinCr: 0, flags: {}, step: 0 };
  const f = tut.flags || {};
  let step = 0;
  for (const st of TUT_STEPS) { if (f[st.key]) step++; else break; }
  tut.step = Math.min(step, TUT_STEPS.length);
  // v17: DOM is only mutated when the tutorial step / coins / flags actually change (stable height, no icon flicker)
  const sig = `${tut.step}|${tut.coins}|${tut.coinCr}|${f.steer ? 1 : 0}${f.drift ? 1 : 0}${f.boost ? 1 : 0}${f.jump ? 1 : 0}`;
  if (el._tutSig === sig) return;
  el._tutSig = sig;
  const cur = TUT_STEPS[tut.step];
  const stepEl = $('tutStep'); if (stepEl) stepEl.innerHTML = cur ? `<span class="tut-ico">${cur.icon}</span><b>${escHtml(cur.txt)}</b>` : `<span class="tut-ico">FIN</span><b>결승선까지 질주! 금화를 모아 최대 10,000 CR 획득!</b>`;
  const coinEl = $('tutCoin'); if (coinEl) coinEl.innerHTML = `<em>🪙 ${tut.coins}/${TUT_COIN_N}</em><b>+${garage.formatCR(tut.coinCr)} CR</b> <small>/ 10,000</small>`;
  const dots = $('tutDots');
  if (dots) dots.innerHTML = TUT_STEPS.map((st, i) => `<span class="tut-dot ${f[st.key] ? 'done' : ''} ${i === tut.step ? 'now' : ''}" title="${escHtml(st.txt)}">${f[st.key] ? '✓' : st.icon}</span>`).join('');
}
function updateTutorialProgress(race, inp) {
  if (!race.tutorial) return;
  const p = race.player; const tut = race.tut || (race.tut = { coins: 0, coinCr: 0, flags: { steer: false, drift: false, boost: false, jump: false }, step: 0 });
  if (race.phase !== 'race') return;
  const f = tut.flags;
  if (!f.steer && Math.abs(inp.steer) > 0.35 && p.speed > 5) f.steer = true;
  if (!f.drift && (p.drifting || driveLatch.drift) && p.speed > 7) f.drift = true;
  if (!f.boost && p.boosting) f.boost = true;
  if (!f.jump && (p.inAir || (p.airJumps || 0) > 0)) f.jump = true;
}
function startTutorial() {
  if (audio) audio.unlock(); if (bgm) bgm.unlock();
  // v15 — the tutorial ONLY lends the A-class BMW M4 GT3 Evo (never permanently granted)
  const car = garage.getCarDef(garage.TUTORIAL_LOANER_ID) || garage.getCarDef('tr_bmw_gt3') || garage.getEquippedDef('street') || bestOwnedAny();
  if (!car) return;
  launchRace({ mode: 'street', mapId: 'touge', laps: 1, aiCount: 0, rule: 'tutorial', carDef: car, tutorial: true });
}
function skipTutorial() {
  const wasTut = (R && R.tutorial) || state.screen === 'race' && R && R.rule === 'tutorial';
  // v15 — skipping must NEVER leave a new account car-less: grant the 7,500 CR starter as a free fallback
  if (!garage.ownedIds().length) {
    garage.grantOwnedCar(garage.STARTER_ID);
    try { garage.equipCar(garage.STARTER_ID); garage.setShowcase(garage.STARTER_ID); } catch (e) {}
  }
  if (R && R.tutorial) {
    garage.markTutorialCompleted(true);
    try { cloud.saveNow(); } catch (e) {}
  }
  $('results').classList.add('hidden');
  document.body.classList.remove('cine');
  if (audio) audio.stopRace();
  setupHome(true);
  showHomeToast(wasTut ? '🎓 튜토리얼을 건너뛰었어요 · 설정에서 언제든 다시 시작할 수 있어요' : '튜토리얼을 건너뛰었어요');
}
function maybeStartTutorial() {
  try {
    const tut = garage.getTutorial();
    if (!tut.completed && !tut.paid) { setTimeout(() => { if (state.screen === 'home' && !frontTitleOpen) startTutorial(); }, 260); return true; }
  } catch (e) {}
  return false;
}

function finishRace(race) {
  const p = race.player, cfg = race.cfg;
  if (race.phase === 'finished') return;
  bankDrift(race);
  updateElimDangerHud(false);
  document.body.classList.remove('elim-alert');
  race.phase = 'finished';
  try { applyGfxTier(); } catch (e) {}
  try { updateTutorialHUD(race); } catch (e) {}
  p.finished = true;
  p.finishTime = race.raceTime;
  setStartLightsDom(0, false, false);
  world.setGantry(0);
  const noCine = !!race.noCine;
  if (noCine) {
    if (audio) audio.setFinishMix(true);
    if (bgm) bgm.setMode('finish');
    setCineLights(false);
    race.cine = null;
    document.body.classList.remove('cine');
    updateElimDangerHud(false);
  } else {
    audio.engineOn(true);
    audio.finishBeep();
    if (audio) audio.setFinishMix(true);          // v10: engine/rivals drop to a whisper, BGM rises to full (1.0)
    if (bgm) bgm.setMode('finish');
    setCineLights(true);
    if (race.track && race.track.sprint) {
      // v22 (#24121) — A→B SPRINT: NO rolling track cinematic. Cross the line → 0.3 s sweep/fade → dedicated FINISH STAGE
      // (glossy podium + animated LED wall + "{name} 완료!" → "{rank}위!") → straight into Victory / Rewards.
      setCineLights(false);
      race.cine = null;
      document.body.classList.remove('cine');
      race.sprintStage = { t: 0, on: false, done: false };
      document.body.classList.add('ab-stage');
    } else {
      // v10/v14 multi-cut cinematic finish: hero lights on, car cruises on the centre line
      race.cine = { t: 0, cut: -1 };
      { const cd = document.getElementById('camDip'); if (cd) cd.style.opacity = '0'; }
      document.body.classList.add('cine');
    }
  }
  const total = race.raceTime;
  const laps = race.lapTimes.slice();
  if (race.track && race.track.sprint && !laps.length) laps.push(total);
  const sessionBest = laps.length ? Math.min(...laps) : total;
  let rank = p.rank;
  if ((race.rule === 'knockout' || race.rule === 'elimination') && race.koResult) rank = race.koResult.won ? 1 : race.koResult.place;
  const res = { mode: race.mode, total, laps, sessionBest, rank, totalCars: race.totalCars, driftScore: p.bankedScore, maxCombo: p.bestCombo, topKmh: p.topKmh, newFlags: {},
    rule: race.rule || 'free', mapId: race.mapId || null, stageId: race.stage ? race.stage.id : null,
    earningKind: race.earningKind || null, carClass: race.carDef ? race.carDef.cls : 'D',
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
  if (race.tutorial) {
    const earned = race.tut ? race.tut.coinCr : 0;
    const trw = garage.claimTutorialReward(earned, race.tut ? race.tut.coins : 0);
    res.tutorialReward = trw;
    res.reward = { cr: trw.granted, gem: 0, lines: [], parts: trw.parts || null, passXp: 0 };
    if (trw.already) res.reward.lines.push({ label: '🎓 연습 주행 완료 · 보상은 이미 수령했어요 (최대 10,000 CR)', cr: 0 });
    else {
      res.reward.lines.push({ label: `🎓 튜토리얼 코인 보상 (${race.tut ? race.tut.coins : 0}/${TUT_COIN_N}개 · 최대 10,000 CR)`, cr: trw.granted });
      if (trw.capped > 0) res.reward.lines.push({ label: '🪙 10,000 CR 상한 적용', cr: 0 });
      if (trw.parts) res.reward.lines.push({ label: '🔧 첫 튜닝 키트 · 엔진 ×1 · 타이어 ×1', parts: trw.parts });
    }
    garage.addPassXp(80);
    try { cloud.saveNow(); } catch (e) {}
  } else {
  res.reward = garage.grantReward(race.mode, res);
  }
  if (res.reward && res.reward.passXp) {
    res.reward.lines.push({ label: `배틀패스 XP +${res.reward.passXp}`, cr: 0 });
    if (res.reward.passTierAfter > res.reward.passTierBefore) res.reward.lines.push({ label: `★ 배틀패스 TIER ${res.reward.passTierAfter} 도달!`, cr: 0 });
    refreshPassBadge();
  }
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
  const finDist = race.track.sprint ? (race.track.finishS || L) : totalLaps * L;   // v11 A→B sprint: finish at 100% of the course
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
        finished = true; time = res.total; dist = Math.max(race.player.totalDist, finDist + 0.01);
        if (!placeHint) placeHint = res.rank || 0;
      } else {
        const rem = race.remotes ? race.remotes.find((x) => x.pid === pid) : null;
        if (rr) { finished = true; time = Number(rr.finishTime) || 0; dist = finDist + 0.01; }
        else if (rem) { finished = !!rem.finished; time = rem.finishTime || 0; dist = Number(rem.totalDist) || 0; }
        else if (live[pid]) { finished = !!live[pid].finished; dist = Number(live[pid].d) || 0; }
      }
      rows.push({ name: pl.name || 'RACER', carName: pl.carName || '', me: isMe, finished, time, dist, placeHint, place: 0 });
    }
  } else if (race.rule === 'knockout' || race.rule === 'elimination') {
    // v14 최후의 승자 standings: survivors first (by distance), then eliminated cars (latest elimination ranks higher)
    const meName = getMyDisplayName(race);
    const p = race.player, ko = race.ko || {};
    const elimList = ko.eliminated || [];
    const alive = [], out = [];
    const totalLapsL = finDist;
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
        rows.push({ name: meName, carName: race.carDef ? race.carDef.name : '', me: true, finished: true, time: res.total, dist: Math.max(c.totalDist, finDist + 0.01), place: 0 });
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
  const finD = race.track.sprint ? (race.track.finishS || L) : totalLaps * L;
  el.innerHTML = standings.map((s) => {
    let right;
    if (s.eliminated) right = '<em class="rs-out">OUT</em>';
    else if (s.finished) right = fmtTime(s.time);
    else right = `+${Math.max(0, Math.round(finD - (s.dist || 0)))}m`;
    return `<div class="res-standing ${s.me ? 'me' : ''} ${s.place === 1 ? 'first' : ''} ${s.eliminated ? 'elim' : ''}" data-place="${s.place}">
      <span class="rs-place">${s.place}</span>
      <span class="rs-name">${escHtml(s.name)}${s.me ? '<em>ME</em>' : ''}${s.carName ? `<small>${escHtml(s.carName)}</small>` : ''}</span>
      <b class="rs-time">${right}</b>
    </div>`;
  }).join('');
}

// ---- v9 results: 3-step flow (1 cinematic badge -> 2 standings -> 3 rewards) ----
let badgeFadeT = 0;
function setResultsStep(n) {
  const el = $('results'); if (!el) return;
  const step = clamp(Number(n) || 1, 1, 3);
  el.dataset.step = String(step);
  if (step !== 1) { clearTimeout(badgeFadeT); const bw = $('resBadgeWrap'); if (bw) bw.classList.add('fade'); }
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
  if (cur < 3) {
    // v26: tapping 계속하기 on the finish cinematic ends the paired beat loop and brings the racing playlist back
    if (cur === 1) {
      if (bgm && bgm.endFinishCine) { try { bgm.endFinishCine(); } catch (e) {} }
      closeSettings();
    }
    setResultsStep(cur + 1);
    if (audio && audio.lapBeep) audio.lapBeep();
  }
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
    if (race.tutorial) badge.textContent = 'TUTORIAL CLEAR';
    else if (res.timeUp) badge.textContent = 'TIME UP';
    else if (ranked) badge.textContent = ordinal(res.rank);
    else badge.textContent = 'FINISH';
    badge.classList.toggle('win', race.tutorial || (ranked && res.rank === 1));
    badge.classList.toggle('fail', !race.tutorial && (res.timeUp || ((res.rule === 'knockout' || res.rule === 'elimination') && res.knockout && !res.knockout.won)));
  }
  if (kicker) kicker.textContent = race.tutorial ? `🎓 FIRST DRIVE TUTORIAL · ${race.track.name || cfg.sub}` : `${cfg.title} · ${race.track.name || cfg.sub}${race.multi ? ' · FRIEND ROOM' : ''}`;
  if (bsub) bsub.textContent = race.tutorial ? `🪙 ${race.tut ? race.tut.coins : 0}/${TUT_COIN_N} 코인 · 최대 10,000 CR` : race.stage ? `STAGE ${race.stage.idx} · ${race.stage.name}` : ((res.rule === 'knockout' || res.rule === 'elimination') ? '🔥 최후의 승자' : res.rule === 'infection' ? '☣ 감염 모드' : 'RACE COMPLETE');
  // ---- Step 2: standings card header ----
  $('resKicker').textContent = race.multi ? 'MULTI · FRIEND ROOM · RACE COMPLETE' : `${cfg.title} · ${race.track.name || cfg.sub}`;
  $('resTitle2').textContent = (res.rule === 'knockout' || res.rule === 'elimination') ? '최후의 승자 결과' : res.rule === 'infection' ? '감염 모드 결과' : '순위';
  renderResultsStandings(race);
  // ---- Step 3: rewards & next actions ----
  $('resKicker3').textContent = race.stage ? `STAGE ${race.stage.idx} · ${race.stage.name} · REWARD` : 'RACE COMPLETE · REWARD';
  $('resTitle').textContent = race.tutorial ? 'TUTORIAL CLEAR! 🎓' : res.timeUp ? 'TIME UP' : (ranked && res.rank === 1 ? 'WINNER!' : 'FINISH!');
  const rankEl = $('resRank');
  if (res.rule === 'time') rankEl.textContent = fmtTime(res.total);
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
  if (res.rule === 'time' && res.cuts) {
    rows.push(['TOTAL TIME', fmtTime(res.total)]);
    res.cuts.forEach((c, i) => rows.push([`★${i + 1} 컷 타임`, fmtTime(c)]));
    rows.push(['BEST LAP', fmtTime(res.sessionBest)]);
  } else {
    rows.push(['TOTAL TIME', fmtTime(res.total)]);
    rows.push(['BEST LAP', fmtTime(res.sessionBest)]);
    rows.push(['TOP SPEED', `${Math.round(res.topKmh)} km/h`]);
    if (res.airJumps) rows.push(['AIR TIME', `${res.airTotal.toFixed(2)}s · ${res.airJumps}회`]);
    rows.push(['DRIFT SCORE', Math.round(res.driftScore).toLocaleString('en-US')]);
    if (res.rule !== 'knockout' && res.rule !== 'elimination') res.laps.forEach((t, i) => rows.push([`LAP ${i + 1}`, fmtTime(t)]));
    if (res.rule === 'infection' && race.infection) rows.push(['감염 태그 / 게이트', `${race.infection.tags}회 / ${race.infection.gateExtends}회`]);
  }
  $('resRows').innerHTML = rows.map((r) => `<div class="res-row"><span>${r[0]}</span><b>${r[1]}</b></div>`).join('');
  // reward breakdown (CR / GEM)
  const rw = res.reward || { cr: 0, gem: 0, lines: [] };
  const rcEl = $('resCr'), rgEl = $('resGem');
  if (rcEl) rcEl.textContent = `+${garage.formatCR(rw.cr)}`;
  if (rgEl) rgEl.textContent = `+${rw.gem}`;
  const rlEl = $('resRewardLines');
  if (rlEl) rlEl.innerHTML = rw.lines.map((l, i) => {
    const ptxt = l.parts ? Object.entries(l.parts).map(([id, n]) => `${garage.PART_INFO[id].icon}${n}`).join(' ') : '';
    const val = `${l.cr ? `+${garage.formatCR(l.cr)} CR` : ''}${l.cr && l.gem ? ' · ' : ''}${l.gem ? `+${l.gem} GEM` : ''}${ptxt ? `${(l.cr || l.gem) ? ' · ' : ''}부품 ${ptxt}` : ''}`;
    return `<span class="rw-line" style="--d:${i * 70}ms"><i>${escHtml(l.label)}</i><b>${val}</b></span>`;
  }).join('');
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
  $('resNextStage').classList.toggle('hidden', !canNext || !!race.tutorial);
  if (canNext) $('resNextStage').textContent = `다음 스테이지 ▶`;
  $('resRetry').classList.toggle('hidden', !!race.multi || !!race.tutorial);
  $('resRetry').textContent = race.stage ? '한 판 더 하기' : '한 판 더 하기';
  $('resQuit').classList.toggle('hidden', !!race.multi || !!race.tutorial);
  if (race.stage) $('resQuit').textContent = '스테이지 목록';
  else $('resQuit').textContent = '모드 선택';
  const tutBtn = $('resTutorialShop'); if (tutBtn) tutBtn.classList.toggle('hidden', !race.tutorial);
  if (tutBtn) tutBtn.textContent = (res.tutorialReward && !res.tutorialReward.already) ? '🎓 튜토리얼 보상으로 첫 CLASS D 차량 구매 ▶' : '🛒 CLASS D 상점 보기 ▶';
  $('resRoom').classList.toggle('hidden', !race.multi);
  $('resHome').classList.remove('hidden');
  const rEl = $('results');
  rEl.classList.remove('hidden');
  rEl.classList.add('res-v9');
  setResultsStep(1);
  // v25 (#24649) — placement text pops CENTRED for ~2.0 s right after crossing the line, then smoothly fades out so the finish
  // cinematic plays clean & unobstructed full-screen with ONLY the [계속하기] button left on screen.
  { const bw = $('resBadgeWrap'); if (bw) { bw.classList.remove('fade'); clearTimeout(badgeFadeT); badgeFadeT = setTimeout(() => { try { if (bw.isConnected) bw.classList.add('fade'); } catch (e) {} }, 2000); } }
  $('touch').classList.add('hidden');
  window.__resultsShownAt = performance.now();
  // v18 — highlight reel button (F1 / every mode): builds 3–4 dramatic replay clips from the ~10 Hz pose buffer
  try {
    hlBuildClips(race);
    const hb = $('resHighlight'); if (hb) hb.classList.toggle('hidden', !hl.clips.length || !!race.sprintStage);
  } catch (e) { const hb = $('resHighlight'); if (hb) hb.classList.add('hidden'); }
  // v22 (#24121) — A→B sprint: the finish STAGE plays first; the results overlay (standings → rewards) opens when it ends
  if (race.sprintStage) rEl.classList.add('hidden');
}

// ---------------------------------------------------------------------------
// Camera
// ---------------------------------------------------------------------------
// v13 — high-energy 3-beat launch sequence (5 s, no skip) then 3·2·1·GO!
//   Beat 1: sweeping high-angle skyline + track entrance fly-in
//   Beat 2: dramatic low-angle glide past the 8 lined-up cars (headlights blazing)
//   Beat 3: smooth lock onto the player's rear 3/4 chase pose
function updateIntroCamera(race, dt) {
  const tr = race.track, p = race.player, cfg = race.cfg;
  const sprint = !!tr.sprint;
  const L = tr.L;
  const elevAt = (s) => ((tr.hasElev && tr.elevAt) ? tr.elevAt(s) : 0);
  const grid = race.grid || { lat: 1.8, maxDist: 20 };
  const gLat = grid.lat || 1.8;
  const maxD = grid.maxDist || 20;
  const gS = (dist) => (sprint ? clamp(5 + dist, 4, L - 6) : mod(-dist, L));
  const eS = (u) => u * u * (3 - 2 * u);
  const t = clamp((race.introT || 0) / INTRO_SEC, 0, 1);
  if (t < 0.36) {
    // Beat 1 — high-angle skyline / track entrance fly-in
    const u = eS(t / 0.36);
    const sC = gS(maxD + 84 - u * 66);
    const lat = Math.sin(u * Math.PI) * (tr.halfWidth + 8.5) * 0.9;
    const pt = tr.pointAt(sC, lat, tmpP);
    const py = Math.max(elevAt(sC) + 27 - u * 14 + Math.sin(u * Math.PI) * 4.5, elevAt(sC) + 4.5);
    camera.position.set(pt.x, py, pt.z);
    const sL = gS(maxD + 10 - u * 12);
    const lk = tr.pointAt(sL, 0, tmpP2);
    camLookCur.set(lk.x, elevAt(sL) + 1.2, lk.z);
    camera.lookAt(camLookCur);
    camera.rotateZ(Math.sin(u * Math.PI * 2) * 0.05);
    camera.fov = 54 + Math.sin(u * Math.PI) * 11;
  } else if (t < 0.72) {
    // Beat 2 — low-angle glide past the 8 lined-up cars
    const u = eS((t - 0.36) / 0.36);
    const sC = gS(maxD + 11 - u * (maxD + 18));
    const lat = gLat + 3.0 + (1 - u) * 1.1;
    const pt = tr.pointAt(sC, lat, tmpP);
    const py = Math.max(elevAt(sC) + 1.22 + Math.sin(u * Math.PI) * 0.55, elevAt(sC) + 0.72);
    camera.position.set(pt.x, py, pt.z);
    const lookD = maxD * 0.62 - u * (maxD * 1.0) + 4;
    const sL = gS(lookD);
    const lk = tr.pointAt(sL, -gLat * 0.35, tmpP2);
    camLookCur.set(lk.x, elevAt(sL) + 0.86, lk.z);
    camera.lookAt(camLookCur);
    camera.rotateZ(Math.sin(u * Math.PI * 2) * 0.032);
    camera.fov = 44 + Math.sin(u * Math.PI) * 12;
  } else {
    // Beat 3 — smooth lock onto the player's rear 3/4 chase pose
    const u = eS((t - 0.72) / 0.28);
    const fx = Math.sin(p.yaw), fz = Math.cos(p.yaw);
    const rx = Math.cos(p.yaw), rz = -Math.sin(p.yaw);
    const c = cfg.camChase;
    const eY = elevAt(p.s);
    const dist = c.dist + 2.4 * (1 - u);
    const sideOff = 1.55 * (1 - u);
    // beat-2 end pose (closed form, u=1) → seamless blend into the chase lock
    const sEnd = gS(maxD + 11 - (maxD + 18));
    const pe = tr.pointAt(sEnd, gLat + 3.0, tmpP);
    const ex = pe.x, ez = pe.z, ey = Math.max(elevAt(sEnd) + 1.22, elevAt(sEnd) + 0.72);
    const sLE = gS(maxD * 0.62 - maxD * 1.0 + 4);
    const le = tr.pointAt(sLE, -gLat * 0.35, tmpP2);
    const lxE = le.x, lyE = elevAt(sLE) + 0.86, lzE = le.z;
    const tx = p.x - fx * dist + rx * sideOff, tz = p.z - fz * dist + rz * sideOff;
    const ty = eY + c.h + 1.25 * (1 - u);
    camera.position.set(ex + (tx - ex) * u, ey + (ty - ey) * u, ez + (tz - ez) * u);
    camLookCur.set(lxE + (p.x + fx * 8 - lxE) * u, lyE + (eY + 1.15 - lyE) * u, lzE + (p.z + fz * 8 - lzE) * u);
    camera.lookAt(camLookCur);
    camera.fov = 56 - u * 2;
  }
  // camera must NEVER dip under the road deck (elevated SKYLINE EXPRESS & Nordschleife)
  const deckMin = elevAt(p.s) + 0.55;
  if (camera.position.y < deckMin) camera.position.y = deckMin;
  camera.updateProjectionMatrix();
  if (playerCar) { playerCar.group.visible = true; if (playerCar.setHead) playerCar.setHead(true); }
  if (bumperPool) bumperPool.visible = false;
  race.fov = camera.fov;
  race.fxIntensity = 0;
}

function updateCamera(race, dt) {
  const p = race.player, cfg = race.cfg;
  // v11 elevation: camera rides on the track's vertical profile (Nordschleife / metro / canyon / rain)
  const camElev = (race.track && race.track.hasElev && race.track.elevAt) ? race.track.elevAt(p.s) : 0;
  if (race.phase === 'intro') { updateIntroCamera(race, dt); if (audio && audio.introAmbience) audio.introAmbience(race.introT || 0); if (bgm) bgm.setDuck(1); return; }
  if (race.phase === 'finished' && race.cine) { updateCineCamera(race, dt); return; }
  if (race.qaCam) {
    // QA orbit camera: az = 0 looks from the front (+z), az = PI from behind
    const c = race.qaCam;
    const fxc = Math.sin(p.yaw), fzc = Math.cos(p.yaw), rxc = Math.cos(p.yaw), rzc = -Math.sin(p.yaw);
    camera.position.set(p.x + (fxc * Math.cos(c.az) + rxc * Math.sin(c.az)) * c.dist, (race.track.elevAt ? race.track.elevAt(p.s) : 0) + c.y, p.z + (fzc * Math.cos(c.az) + rzc * Math.sin(c.az)) * c.dist);
    camLookCur.set(p.x, (race.track.elevAt ? race.track.elevAt(p.s) : 0) + c.look, p.z);
    camera.lookAt(camLookCur);
    camera.fov = c.fov; camera.updateProjectionMatrix();
    if (playerCar) playerCar.group.visible = true;
    return;
  }
  const speedRatio = clamp(p.speed / cfg.phys.maxSpeed, 0, 1.2);
  const boost = p.boosting ? 1 : 0;
  let mode = race.camMode;
  // v18 — cinema 3·2·1 start countdown: 3 sweeping low camera angles (3: rival rear-left, 2: rival rear-right, 1: player front hero)
  let cdStep = -1;
  const inCd = race.phase === 'countdown';
  if (inCd) {
    const goAt = (race.multi && race.multiStartAt) ? mp.COUNTDOWN_SEC : CD_SEC;
    cdStep = Math.min(2, Math.floor(race.countdownT / (goAt / 3)));
    if (race._cdCamStep !== cdStep) {
      race._cdCamStep = cdStep; race._cdSnap = true; race._cdLookInit = -1;
      if (race._cdRivalIdx == null) race._cdRivalIdx = race.ai.length ? Math.floor(Math.random() * race.ai.length) : -1;
    }
    mode = 'countdown';
  }
  // GO! — clean cut from the "1" front hero shot into the player's racing camera
  if (race.phase === 'race' && race._cdGoSnap) {
    race._cdGoSnap = false; race._cdCamStep = -1; race._cdLookInit = -1; race.roll = 0;
    const cm = race.camMode;
    if (cm === 'chase' || cm === 'far') {
      const cc = cm === 'far' ? cfg.camFar : cfg.camChase;
      camera.position.set(p.x - Math.sin(p.yaw) * cc.dist, camElev + cc.h, p.z - Math.cos(p.yaw) * cc.dist);
      camLookCur.set(p.x + Math.sin(p.yaw) * cc.lookAhead, camElev + 1.05, p.z + Math.cos(p.yaw) * cc.lookAhead);
      race.fov = cm === 'far' ? cfg.chaseFov + 3 : cfg.chaseFov;
    } else if (cm === 'hood') {
      const hd = cfg.camHood; camera.position.set(p.x + Math.sin(p.yaw) * hd.z, camElev + hd.h, p.z + Math.cos(p.yaw) * hd.z);
      camLookCur.set(p.x + Math.sin(p.yaw) * 16, camElev + hd.lookY, p.z + Math.cos(p.yaw) * 16); race.fov = cfg.fovBase;
    } else if (cm === 'bumper') {
      const b = cfg.camBumper; camera.position.set(p.x + Math.sin(p.yaw) * b.z, camElev + b.h, p.z + Math.cos(p.yaw) * b.z);
      camLookCur.set(p.x + Math.sin(p.yaw) * 14, camElev + b.h + 0.12, p.z + Math.cos(p.yaw) * 14); race.fov = cfg.fovBase;
    }
  }
  // v9 dynamic FOV punch (boost / DRS / 280km/h+) — spring with elastic kick-back on landings (punchier in v18)
  const punchTarget = (race.phase === 'race' && mode !== 'intro' && mode !== 'countdown') ? (p.boosting ? (p.drsActive ? 13 : 11) : (p.kmh > 280 ? 5 : 0)) : 0;
  race.fovPunchV = (race.fovPunchV || 0) + ((punchTarget - (race.fovPunch || 0)) * 62 - (race.fovPunchV || 0) * 7.6) * dt;
  race.fovPunch = clamp((race.fovPunch || 0) + race.fovPunchV * dt, -8, 30);
  // v18 — spring pull-back on boost / nitro / DRS (overshoots, then settles)
  race.camPullV = (race.camPullV || 0) + (((boost ? 1 : 0) - (race.camPull || 0)) * 42 - (race.camPullV || 0) * 7.2) * dt;
  race.camPull = clamp((race.camPull || 0) + race.camPullV * dt, -0.35, 1.5);
  const fx = Math.sin(p.yaw), fz = Math.cos(p.yaw);
  const rx = Math.cos(p.yaw), rz = -Math.sin(p.yaw);
  race.shake = Math.max(0, race.shake - dt * 1.9);
  const t = performance.now() * 0.001;
  let targetRoll = 0, targetFov = cfg.fovBase, fxI = 0;
  // v27 — dynamic FOV stretch 60° → 90~100° at top speed (+ boost), trauma shake & boost spring-lag
  const fovRng27 = cfg.fovRange * 1.30;
  {
    const roughK = (race.track && race.track.theme === 'touge') ? clamp((p.speed - 10) / 26, 0, 1) * 0.30 : 0;
    const rpmK = clamp(((p.rpm || 0) - 0.70) / 0.30, 0, 1) * (p.boosting ? 0.55 : 0.20);
    const driftKt = p.drifting ? clamp(Math.abs(p.vLat || 0) / 12, 0, 1) * 0.32 : 0;
    const traumaT = clamp(rpmK + roughK + driftKt + (race.shake || 0) * 0.9, 0, 1.3);
    race.trauma = damp(race.trauma || 0, traumaT, 8, dt);
    race.lagV = (race.lagV || 0) + (((boost ? 1 : 0) - (race.lag || 0)) * 68 - (race.lagV || 0) * 6.2) * dt;
    race.lag = clamp((race.lag || 0) + race.lagV * dt, -0.45, 1.7);
  }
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

  if (mode === 'countdown') {
    // v18 — 3 dynamic sweeping low angles: "3" rival rear-left 3/4 · "2" rival rear-right 3/4 · "1" player straight-on front hero
    const tr = race.track;
    const goAt = (race.multi && race.multiStartAt) ? mp.COUNTDOWN_SEC : CD_SEC;
    const third = goAt / 3;
    const step = Math.min(2, Math.max(0, race._cdCamStep == null ? 0 : race._cdCamStep));
    const u = clamp((race.countdownT - step * third) / third, 0, 1);
    const eU = u * u * (3 - 2 * u);
    const isF1 = cfg.key === 'f1';
    // choose a rival that has open road on the camera side: step 0 → rival on the right half (camera sits to its LEFT); step 1 → rival on the left half (camera sits to its RIGHT)
    let ai = null;
    if (step < 2 && race.ai.length) {
      const n = race.ai.length, base = race._cdRivalIdx == null ? 0 : (((race._cdRivalIdx + step) % n) + n) % n;
      const pool = []; for (let k = 0; k < n; k++) { const a = race.ai[(base + k) % n]; if (step === 0 ? (a.lat || 0) < 0 : (a.lat || 0) > 0) pool.push(a); }
      ai = pool[0] || race.ai[base];
    }
    let cx0, cz0, cyaw, clat, cy0, ts;
    if (ai) { cx0 = ai.x; cz0 = ai.z; cyaw = ai.yaw; clat = ai.lat || 0; ts = ai.s || 0; cy0 = (tr.hasElev && tr.elevAt ? tr.elevAt(ts) : 0) + (ai.y || 0); }
    else { cx0 = p.x; cz0 = p.z; cyaw = p.yaw; clat = p.lat || 0; ts = p.s || 0; cy0 = camElev + (p.y || 0); }
    const fx0 = Math.sin(cyaw), fz0 = Math.cos(cyaw), rx0 = Math.cos(cyaw), rz0 = -Math.sin(cyaw);
    const maxLat = Math.max(0.4, (tr.halfWidth || 8) - 0.8);
    let camLat, offF, h, lookF, lookLat, lookY, roll0, fov0;
    if (step === 0) {
      // "3" — low REAR-LEFT 3/4 sweeping beside a rival
      camLat = clamp(clat - (isF1 ? 2.5 : 2.9) - eU * 0.8, -maxLat, maxLat);
      offF = -(isF1 ? 5.0 : 5.7) + eU * 0.9;
      h = (isF1 ? 0.74 : 0.68) + eU * 0.06;
      lookF = 1.3 + eU * 0.8; lookLat = camLat * 0.35; lookY = 0.80;
      roll0 = -0.032; fov0 = isF1 ? 40 : 42;
    } else if (step === 1) {
      // "2" — low REAR-RIGHT 3/4 sweeping beside another rival
      camLat = clamp(clat + (isF1 ? 2.5 : 2.9) + eU * 0.8, -maxLat, maxLat);
      offF = -(isF1 ? 5.0 : 5.7) + eU * 0.9;
      h = (isF1 ? 0.74 : 0.68) + eU * 0.06;
      lookF = 1.3 + eU * 0.8; lookLat = camLat * 0.35; lookY = 0.80;
      roll0 = 0.032; fov0 = isF1 ? 40 : 42;
    } else {
      // "1" — dramatic straight-on low FRONT hood/windshield hero shot facing the player's car
      // (v18.2: pulled in + offset laterally so the lens can NEVER sit inside the rival parked in the next grid row)
      camLat = clamp(clat - (isF1 ? 1.55 : 1.75) + eU * 0.45, -maxLat, maxLat);
      offF = (isF1 ? 4.1 : 5.0) - eU * 0.45;
      h = (isF1 ? 0.72 : 0.66) + eU * 0.05;
      lookF = -0.2; lookLat = clat * 0.62; lookY = 0.74;
      roll0 = 0.0; fov0 = isF1 ? 42 : 44;
    }
    const relLat = camLat - clat;
    const cx = cx0 + fx0 * offF + rx0 * relLat, cz = cz0 + fz0 * offF + rz0 * relLat;
    const trackYc = (tr.hasElev && tr.elevAt) ? tr.elevAt(ts) : 0;
    const cy = Math.max(cy0 + h, trackYc + 0.5);
    if (race._cdSnap) { camera.position.set(cx, cy, cz); race._cdSnap = false; }
    else {
      camera.position.x = damp(camera.position.x, cx, 10, dt);
      camera.position.y = damp(camera.position.y, cy, 10, dt);
      camera.position.z = damp(camera.position.z, cz, 10, dt);
    }
    const lx = cx0 + fx0 * lookF + rx0 * (lookLat - clat), lz = cz0 + fz0 * lookF + rz0 * (lookLat - clat);
    const ly = cy0 + lookY;
    if (race._cdLookInit !== step) { race._cdLookInit = step; camLookCur.set(lx, ly, lz); }
    else { camLookCur.x = damp(camLookCur.x, lx, 14, dt); camLookCur.y = damp(camLookCur.y, ly, 14, dt); camLookCur.z = damp(camLookCur.z, lz, 14, dt); }
    targetRoll = roll0; targetFov = fov0; fxI = 0.08;
  } else if (mode === 'bumper') {
    const b = cfg.camBumper;
    camera.position.set(p.x + fx * b.z, camElev + b.h + p.y, p.z + fz * b.z);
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
    camLookCur.y = damp(camLookCur.y, camElev + b.h + 0.12 + p.y + sy, 26, dt);
    camLookCur.z = damp(camLookCur.z, lookZ + rz * sx * 0.4, 26, dt);
    targetRoll = -p.steer * 0.05 - clamp(p.vLat / 42, -1, 1) * 0.03;
    targetFov = cfg.fovBase + Math.min(1, speedRatio) * fovRng27 + boost * 3.2 + race.fovPunch;
    fxI = clamp((speedRatio - 0.55) / 0.45, 0, 1) * 0.55 + boost * 0.6 + (p.drifting ? 0.14 : 0) + (p.kmh > 280 ? 0.25 : 0);
  } else if (mode === 'hood') {
    // bonnet / cockpit / F1 T-cam: the front of the car stays visible in frame
    const hd = cfg.camHood;
    camera.position.set(p.x + fx * hd.z, camElev + hd.h + p.y, p.z + fz * hd.z);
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
    camLookCur.y = damp(camLookCur.y, camElev + hd.lookY + p.y + sy, 26, dt);
    camLookCur.z = damp(camLookCur.z, lookZ + rz * sx * 0.4, 26, dt);
    targetRoll = -p.steer * 0.03 - clamp(p.vLat / 42, -1, 1) * 0.02;
    targetFov = cfg.fovBase + Math.min(1, speedRatio) * fovRng27 * 0.9 + boost * 3.2 + race.fovPunch;
    fxI = clamp((speedRatio - 0.55) / 0.45, 0, 1) * 0.5 + boost * 0.6 + (p.drifting ? 0.12 : 0) + (p.kmh > 280 ? 0.25 : 0);
  } else if (mode === 'chase') {
    const c = cfg.camChase;
    const back = c.dist + boost * 0.4 + (race.camPull || 0) * 0.5 + (race.lag || 0) * 0.38;        // v18/v27: closer hero cam + boost spring pull-back & rubber-band lag
    // v18 dynamic reactive physics: lateral swing + horizon roll on drift & slide
    const latV = clamp((p.vLat || 0) / 18, -1, 1);
    const driftK = clamp((p.drifting ? 0.7 : 0) + Math.abs(latV) * 0.5, 0, 1.25);
    const swing = clamp(-latV * 0.95 - (p.steer || 0) * 0.5, -1, 1) * (0.45 + driftK * 1.5);
    const tx = p.x - fx * (back + driftK * 0.3) + rx * swing * 0.85, tz = p.z - fz * (back + driftK * 0.3) + rz * swing * 0.85;
    camera.position.x = damp(camera.position.x, tx, 9 + driftK * 3.5, dt);
    // v12: elevation is tracked INSTANTLY (no vertical lag under an elevated deck) — only the body bob is damped
    const amp = (0.002 + Math.max(0, speedRatio - 0.55) * 0.018 + boost * 0.03 + race.shake * 0.14 + (p.kmh > 280 ? 0.004 : 0));
    const relY = damp(camera.position.y - camElev, c.h + p.y * 0.85 - driftK * 0.06 - (race.lag || 0) * 0.05, 7, dt);
    camera.position.y = camElev + relY + Math.sin(t * 47.3) * amp;
    camera.position.z = damp(camera.position.z, tz, 9 + driftK * 3.5, dt);
    camera.position.x += rx * Math.sin(t * 33.1) * amp;
    // v18 (#21631) — CORNER LOOK-AHEAD: bias the look target into the apex / forward curve direction ahead of the car
    const trK = race.track;
    const kIdx = trK && trK.kappa ? ((Math.floor((p.s + c.lookAhead * 0.8) / trK.ds) % trK.n) + trK.n) % trK.n : 0;
    const kAhead = trK && trK.kappa ? trK.kappa[kIdx] : 0;
    race._lookBias = damp(race._lookBias || 0, clamp(kAhead * 62, -1, 1) * (0.35 + Math.min(1, speedRatio) * 0.65), 4.5, dt);
    const lb = race._lookBias || 0;
    camLookCur.x = damp(camLookCur.x, p.x + fx * c.lookAhead + rx * (swing * 0.3 + lb * 3.6), 12, dt);
    camLookCur.y = camElev + damp(camLookCur.y - camElev, 0.84 + p.y * 0.9, 12, dt);
    camLookCur.z = damp(camLookCur.z, p.z + fz * c.lookAhead + rz * (swing * 0.3 + lb * 3.6), 12, dt);
    // micro-camera sway into the turn (subtle, feels alive)
    camera.position.x += rx * lb * 0.5; camera.position.z += rz * lb * 0.5;
    // crisp micro shake on jump landings / takedowns / wall bumps
    const shk = race.shake * race.shake;
    if (shk > 0.001) {
      camera.position.x += rx * Math.sin(t * 91) * shk * 0.11;
      camera.position.y += Math.sin(t * 107 + 1.1) * shk * 0.09;
      camLookCur.y += Math.sin(t * 99) * shk * 0.05;
    }
    targetRoll = -p.steer * 0.02 - latV * 0.055 - driftK * 0.028;
    targetFov = cfg.chaseFov + Math.min(1, speedRatio) * fovRng27 * 0.8 + boost * 3.4 + race.fovPunch;
    fxI = clamp((speedRatio - 0.6) / 0.4, 0, 1) * 0.45 + boost * 0.55 + (p.kmh > 280 ? 0.25 : 0);
  } else if (mode === 'far') {
    const c = cfg.camFar;
    const back = c.dist + boost * 0.5;
    const tx = p.x - fx * back, tz = p.z - fz * back;
    camera.position.x = damp(camera.position.x, tx, 5.5, dt);
    camera.position.y = camElev + damp(camera.position.y - camElev, c.h + p.y * 0.9, 5, dt);
    camera.position.z = damp(camera.position.z, tz, 5.5, dt);
    camLookCur.x = damp(camLookCur.x, p.x + fx * c.lookAhead, 9, dt);
    camLookCur.y = camElev + damp(camLookCur.y - camElev, 0.85 + p.y * 0.9, 9, dt);
    camLookCur.z = damp(camLookCur.z, p.z + fz * c.lookAhead, 9, dt);
    targetRoll = -p.steer * 0.01;
    targetFov = cfg.chaseFov + 3 + Math.min(1, speedRatio) * fovRng27 * 0.62 + boost * 3.0 + race.fovPunch;
    fxI = clamp((speedRatio - 0.6) / 0.4, 0, 1) * 0.35 + boost * 0.45 + (p.kmh > 280 ? 0.25 : 0);
  } else {
    // fallback static frame (unknown camera mode) — hold behind the player
    camera.position.set(p.x - fx * 5, camElev + 1.6, p.z - fz * 5);
    camLookCur.set(p.x + fx * 5, camElev + 1.0, p.z + fz * 5);
    targetFov = cfg.chaseFov;
  }
  function aiIsInfected(r) { return !!(r.infection && r.infection.active && r.infection.patient !== 'player'); }
  // hard guard: the chase camera can never dip below the road surface (elevated decks / steep climbs)
  const minCamY = camElev + 0.42;
  if (camera.position.y < minCamY) camera.position.y = minCamY;
  camera.lookAt(camLookCur);
  race.roll = damp(race.roll, targetRoll, 8, dt);
  camera.rotateZ(race.roll);
  // v27 trauma shake (high RPM / rally vibration / drift) — very small rotational jitter, scaled quadratically
  {
    const trm = (race.trauma || 0) * (race.trauma || 0);
    if (trm > 0.0006 && mode !== 'countdown') {
      camera.rotateX(Math.sin(t * 74.3) * 0.0045 * trm);
      camera.rotateY(Math.sin(t * 63.1 + 1.3) * 0.0055 * trm);
      camera.rotateZ(Math.sin(t * 91.7 + 0.4) * 0.0045 * trm);
    }
  }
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
  const bp = race ? (race.boostPulse || 0) : 0;
  if (vig) vig.style.opacity = String(Math.min(1, (boostOn ? 0.82 : 0) + bp * 0.5 + land * 0.75 + launch * 0.65 + I * 0.35).toFixed(3));
  if (chromaEl) chromaEl.style.opacity = String(Math.min(1, (boostOn ? 1.0 : 0) + bp * 0.6 + launch * 0.95 + land * 0.55 + (I > 0.8 ? 0.3 : 0)).toFixed(3));
  const cx = w / 2, cy = h * 0.52, maxR = Math.hypot(cx, cy);
  // v22 (#23782) — cyan edge glow + ignition shockwave ring on nitro activation
  if (boostOn || bp > 0.05) {
    const eg = c.createRadialGradient(cx, cy, Math.min(w, h) * 0.30, cx, cy, maxR * 1.02);
    eg.addColorStop(0, 'rgba(40,140,220,0)');
    eg.addColorStop(0.72, `rgba(50,170,255,${(0.10 * (boostOn ? 1 : 0) + 0.24 * bp).toFixed(3)})`);
    eg.addColorStop(1, `rgba(150,235,255,${(0.30 * (boostOn ? 1 : 0) + 0.42 * bp).toFixed(3)})`);
    c.fillStyle = eg; c.fillRect(0, 0, w, h);
  }
  if (bp > 0.03) {
    const tt = 1 - bp;                          // 0 → 1 expansion
    c.save(); c.globalCompositeOperation = 'lighter';
    for (let k = 0; k < 2; k++) {
      const rad = maxR * (0.10 + tt * 0.62) * (1 - k * 0.16);
      c.strokeStyle = k === 0 ? `rgba(130,230,255,${(bp * 0.85).toFixed(3)})` : `rgba(255,255,255,${(bp * 0.7).toFixed(3)})`;
      c.lineWidth = (16 * bp + 2 + k * 3) * fxDpr;
      c.beginPath(); c.arc(cx, cy, rad, 0, Math.PI * 2); c.stroke();
    }
    c.restore();
  }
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
  updateTutorialHUD(race);
  // v14 unmistakable steering / boost / drift screen-edge aura feedback
  if (wantsTouchUI() && !document.body.classList.contains('kb-active')) {
    document.body.classList.toggle('boost-active', !!(touchState.boost || p.boosting));
    document.body.classList.toggle('drift-active', !!(touchState.drift || p.drifting));
  }
  const spdTxt = String(Math.round(p.kmh));
  setText('hudSpeed', spdTxt);
  // v28.2 — digital speedometer tier: cyan (<130) → yellow (130–249) → magenta (250+); cached, minimal DOM writes
  const spdTier = p.kmh >= 250 ? 2 : p.kmh >= 130 ? 1 : 0;
  const spd3 = spdTxt.length >= 3 ? 1 : 0;
  if (hudCache.spdTier !== spdTier || hudCache.spd3 !== spd3) {
    hudCache.spdTier = spdTier; hudCache.spd3 = spd3;
    const spdEl = $('hudSpeed');
    const speedo = spdEl && spdEl.parentElement;
    if (speedo) {
      speedo.classList.toggle('spd-cyan', spdTier === 0);
      speedo.classList.toggle('spd-yellow', spdTier === 1);
      speedo.classList.toggle('spd-magenta', spdTier === 2);
      speedo.classList.toggle('spd-3d', spd3 === 1);
      speedo.dataset.spdTier = String(spdTier);
    }
  }
  setText('hudGear', String(p.gear));
  const rpmP = (p.rpm * 100).toFixed(1) + '%';
  if (hudCache.rpm !== rpmP) { hudCache.rpm = rpmP; $('rpmBar').style.setProperty('--p', rpmP); }
  const gs = p.gauge.toFixed(3);
  if (hudCache.gauge !== gs) {
    hudCache.gauge = gs; $('gaugeFill').style.transform = `scaleX(${gs})`;
    const ring = $('boostRing');
    if (ring) ring.style.strokeDashoffset = (282.74 * (1 - clamp(p.gauge, 0, 1))).toFixed(1);
    setText('nitroPct', Math.round(clamp(p.gauge, 0, 1) * 100) + '%');
    const nb = $('nitroBar');
    if (nb) { nb.classList.toggle('full', p.gauge >= 0.999); nb.classList.toggle('gold', p.gauge >= 0.999); }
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
  // v29 — RALLY counter-steer feedback (×1.5 gauge charge) + STREET near-miss flash: class/label only, no new HUD boxes
  const csOn = !!p.counterSteer && !!(race.vp && race.vp.counterSteerChargeMul > 1);
  const nmOn = (race.nmFlash || 0) > 0.02;
  const drsInOn = (race.drsInFlash || 0) > 0.02;   // v30 — F1 DRS zone entry cyan→magenta mini flash
  const hud29 = (csOn ? 1 : 0) + (nmOn ? 2 : 0) + (drsInOn ? 4 : 0);
  if (hudCache.hud29 !== hud29) {
    hudCache.hud29 = hud29;
    const nb = $('nitroBar'); if (nb) { nb.classList.toggle('cs', csOn); nb.classList.toggle('nm', nmOn); nb.classList.toggle('drsin', drsInOn); }
  }
  const gLabel = csOn ? 'COUNTER ×1.5' : cfg.gauge === 'drs'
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

  const lapNum = tr.sprint ? 1 : clamp((p.lapsDone || 0) + 1, 1, race.totalLaps);
  const pct = tr.sprint ? clamp(p.totalDist / (tr.finishS || tr.L), 0, 1) : clamp(mod(p.totalDist, tr.L) / tr.L, 0, 1);
  { const lu = $('hudLapUnit'); const t = tr.sprint ? 'SPRINT' : 'LAP'; if (lu && hudCache.lu !== t) { hudCache.lu = t; lu.textContent = t; } }
  if (tr.sprint) {
    setText('hudLap', `${Math.round(pct * 100)}%`);
    if (Math.floor(race.raceTime * 4) !== Math.floor((race.raceTime - dt) * 4)) {
      const remKm = Math.max(0, ((tr.finishS || tr.L) - p.totalDist) / 1000);
      setText('hudSub', `${tr.name} · ${remKm.toFixed(2)} km LEFT`);
    }
  } else setText('hudLap', `${lapNum}/${race.totalLaps}`);
  if (race.totalCars > 1) setText('hudPos', `${p.rank}/${race.totalCars}`);

  const pctS = pct.toFixed(4);
  if (hudCache.pct !== pctS) {
    hudCache.pct = pctS;
    $('progFill').style.transform = `scaleX(${pctS})`;
    $('progDot').style.left = (pct * 100).toFixed(2) + '%';
  }

  // drift badge
  const live = p.chainTime > 0.05 && (p.pendingScore > 1 || p.drifting);
  if (hudCache.live !== live) { hudCache.live = live; $('driftBadge').classList.toggle('live', live); }
  if (live && p.drifting && (p.combo | 0) !== hudCache.combo) { hudCache.combo = p.combo | 0; if (p.combo > 1) pushFeed('DRIFT', 'drift', 1.5); }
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
      setText('cwType', info.hairpin ? 'HAIRPIN 180°' : (info.dir === 'R' ? 'CURVE RIGHT' : 'CURVE LEFT'));
      const d = Math.max(5, Math.round(info.dist / 5) * 5);
      setText('cwDist', `${d}m`);
    }
  }
}

// v9 — career rule / objective chip under the lap counter
function updateRuleHUD(race, dt) {
  const el = $('hudRule'); if (!el) return;
  const rule = race.rule;
  if (!rule || rule === 'free' || rule === 'tutorial' || race.multi) { if (el.dataset.on !== '0') { el.dataset.on = '0'; el.classList.add('hidden'); } return; }
  if (el.dataset.on !== '1') { el.dataset.on = '1'; el.classList.remove('hidden'); }
  const stage = race.stage || {};
  let txt = '', cls = 'rule-chip rule-' + rule;
  if (rule === 'classic') txt = `CLASSIC · ${race.totalLaps}랩 · 현재 ${race.player.rank}/${race.totalCars}위`;
  else if (rule === 'infection') {
    const inf = race.infection || {};
    const gateDone = Object.keys(inf.gatesPassed || {}).length;
    if (!inf.active) txt = `☣ 감염 모드 · ${Math.max(0, (inf.nextAt || 10) - race.raceTime).toFixed(1)}s 후 최하위 감염 · ${race.player.rank}/${race.totalCars}위`;
    else if (inf.patient === 'player') txt = `☣ 감염됨! · ${Math.max(0, inf.timer).toFixed(1)}s · 무한 니트로 · 게이트 통과로 연장 (${gateDone}/${inf.gateCount})`;
    else {
      const pName = race.ai[inf.patient] ? race.ai[inf.patient].name : 'RIVAL';
      txt = `☣ ${pName} 감염 · ${Math.max(0, inf.timer).toFixed(1)}s · 접촉하면 내가 감염! · ${race.player.rank}/${race.totalCars}위`;
    }
  } else if (rule === 'time') {
    const cuts = race.cuts || [];
    txt = `TIME ATTACK · ★1 컷 ${cuts.length ? fmtTime(cuts[0]) : '-'} · ${fmtTime(race.raceTime)}`;
    if (cuts.length && race.raceTime > cuts[0]) cls += ' warn';
  } else if (rule === 'knockout' || rule === 'elimination') {
    const ko = race.ko || {};
    const alive = 1 + race.ai.filter((a) => !a.eliminated).length;
    const left = Math.max(0, (ko.nextAt || 0) - race.raceTime);
    txt = `🔥 최후의 승자 · 다음 탈락 ${left.toFixed(1)}s · 생존 ${alive}/${race.totalCars}`;
  } else if (rule === 'sprint') {
    const pct = Math.round(clamp(race.player.totalDist / (race.track.finishS || race.track.L), 0, 1) * 100);
    const remKm = Math.max(0, ((race.track.finishS || race.track.L) - race.player.totalDist) / 1000);
    txt = `A→B SPRINT · ${pct}% · ${remKm.toFixed(2)} km 남음 · ${race.player.rank}/${race.totalCars}위`;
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
  let target = Math.min(tr.speedProfile(34, 22, 52)[idx] ?? 36, 44);
  target = Math.max(24, target * 0.86);
  p.speed += clamp(target - p.speed, -18 * dt, 14 * dt);
  const aheadIdx = Math.floor(mod((p.s + 12) / tr.ds, tr.n));
  const kA = tr.kappa[aheadIdx];
  // v20: cruise smoothly around jump ramps (never ram a ramp wedge during the finish cinematic)
  let avoid = 0;
  if (tr.ramps && tr.ramps.length) {
    for (const r of tr.ramps) {
      const d = tr.sprint ? (r.s0 - p.s) : mod(r.s0 - p.s, tr.L);
      if (d > 0 && d < 52 && Math.abs(p.lat - (r.lat || 0)) < (r.width || 3) * 0.5 + 2.0) { avoid = (r.lat || 0) >= p.lat ? -1 : 1; break; }
    }
  }
  const targetLat = avoid ? avoid * clamp(tr.halfWidth - 2.4, 2.2, 4.4) : clamp(kA * 14, -0.85, 0.85);
  p.lat = damp(p.lat, targetLat, 2.6, dt);
  const pt = tr.pointAt(p.s, p.lat, tmpP);
  const ds = p.speed * dt;
  // v20 (#23005) — A→B sprint: never stop at the end-wall or teleport — loop seamlessly back to the start behind a short dip-to-black
  if (tr.sprint) {
    // v22 (#23854) — A→B SPRINT finish transition: the instant the finish line is crossed (and again if the cinematic loop
    // nears the end of the course) we fade to black (~0.30 s), cut the car onto a safe mid-course stretch and fade back in (0.38 s).
    if (!race.cine.fade) race.cine.fade = { phase: 'out', t: 0 };
    const F = race.cine.fade;
    const cel = document.getElementById('camDip');
    if (F.phase === 'out') {
      F.t += dt;
      if (cel) cel.style.opacity = clamp(F.t / 0.30, 0, 1).toFixed(3);
      if (F.t >= 0.30) {
        const ss = sprintCineSafeS(tr);
        p.s = ss; p.lat = 0; p.totalDist = ss; p.y = 0; p.vy = 0; p.inAir = false; p.onRamp = false; p.pitch = 0; p.suspY = 0;
        const ptS = tr.pointAt(p.s, 0, tmpP); p.x = ptS.x; p.z = ptS.z; p.yaw = ptS.yaw;
        p.idx = Math.floor(mod(p.s / tr.ds, tr.n));
        race.cine.camInit = false;
        F.phase = 'in'; F.t = 0;
      }
    } else if (F.phase === 'in') {
      F.t += dt;
      if (cel) cel.style.opacity = (1 - clamp(F.t / 0.38, 0, 1)).toFixed(3);
      if (F.t >= 0.38) { F.phase = 'done'; if (cel) cel.style.opacity = '0'; }
    }
    p.s = Math.max(0, Math.min(tr.L - 4, p.s + ds));
    if (F.phase === 'done' && p.s >= tr.L - 26) { race.cine.fade = { phase: 'out', t: 0 }; }
  } else p.s = mod(p.s + ds, tr.L);
  p.totalDist += ds;
  p.idx = Math.floor(mod(p.s / tr.ds, tr.n));
  const slipVis = clamp(kA * 20, -0.24, 0.24);
  p.x = pt.x; p.z = pt.z;
  p.yaw = pt.yaw + slipVis * 0.35;
  p.vx = Math.sin(pt.yaw) * p.speed; p.vz = Math.cos(pt.yaw) * p.speed;
  p.vLat = p.speed * Math.sin(slipVis); p.vLong = p.speed;
  p.steer = clamp(-kA * 16, -1, 1);
  p.drifting = Math.abs(slipVis) > 0.18;
  p.boosting = race.cine.t > 0.15 && race.cine.t < 1.15;   // brief afterburner burst on the low rear hero cut
  p.boostLatch = false;
  p.kmh = p.speed * 3.6;
  p.gear = clamp(Math.floor(p.speed / 11) + 1, 1, cfg.phys.gearCount);
  p.rpm = clamp(0.45 + 0.3 * Math.sin(race.cine.t * 2.6) + p.speed / 140, 0.2, 1);
  p.gauge = Math.min(1, (p.gauge || 0) + 0.08 * dt);
  // v15 — ramp physics sync during the finish cruise: follow the wedge surface, launch at the lip, fly an arc & land
  const rr = tr.rampAt ? tr.rampAt(p.s, p.lat) : null;
  if (!p.inAir) {
    if (rr) {
      const r = rr.ramp;
      p.onRamp = true; p.y = r.height * rr.progress; p.pitch = r.angle;
      if ((rr.progress >= 0.9 || (rr.progress >= 0.5 && p.s + p.speed * dt >= r.s1 - 0.05)) && p.speed > 12) {
        p.inAir = true; p.onRamp = false; p.airTime = 0; p.y = r.height;
        p.vy = p.speed * r.slope * 1.45 + 1.6; p.airJumps = (p.airJumps || 0) + 1;
        race.launchFlash = 1;
      }
    } else { p.onRamp = false; p.y = damp(p.y || 0, 0, 10, dt); p.pitch = damp(p.pitch || 0, 0, 10, dt); }
  } else {
    p.airTime = (p.airTime || 0) + dt;
    p.vy -= 26 * dt; p.y += p.vy * dt;
    p.pitch = damp(p.pitch || 0, Math.atan2(p.vy, Math.max(p.speed, 6)) * 0.8, 10, dt);
    const over = tr.rampAt ? tr.rampAt(p.s, p.lat) : null;
    const groundY = over ? over.ramp.height * over.progress : 0;
    if (p.y <= groundY) {
      const eyL = (tr.hasElev && tr.elevAt) ? tr.elevAt(p.s) : 0;
      p.y = groundY; p.vy = 0; p.inAir = false; p.pitch = over ? over.ramp.angle : 0;
      race.landFlash = 1;
      spawnLandSparks(p.x, p.z, 6);
      for (let k = 0; k < 4; k++) spawnSmoke(p.x + (Math.random() - 0.5) * 1.2, eyL + 0.25, p.z + (Math.random() - 0.5) * 1.2, (Math.random() - 0.5) * 2, (Math.random() - 0.5) * 2, false);
      if (audio && audio.land) audio.land(0.5);
    }
  }
  // tyre smoke while sliding through corners
  if (!p.inAir && Math.abs(slipVis) > 0.16 && p.speed > 14) {
    p.smokeAcc = (p.smokeAcc || 0) + dt * 22;
    const fx = Math.sin(pt.yaw), fz = Math.cos(pt.yaw), rx = Math.cos(pt.yaw), rz = -Math.sin(pt.yaw);
    while (p.smokeAcc > 1) {
      p.smokeAcc -= 1;
      const side = Math.random() < 0.5 ? -1 : 1;
      spawnSmoke(p.x - fx * 1.35 + rx * side * 0.8, (tr.elevAt ? tr.elevAt(p.s) : 0) + p.y + 0.18, p.z - fz * 1.35 + rz * side * 0.8, -fx * 1.5, -fz * 1.5, cfg.key === 'drift');
    }
  }
}

// v16 — CINEMA DIP-TO-BLACK FINISH CINEMATIC: 8 varied hero shots (shuffled per race, hold ~3.6–4.3 s with tiny drift,
// 0.28s fade-to-black → clean cut → 0.32s fade-in). car-local: offF forward, offR right, h = metres.
// v17 — FINISH CAMERA PULL-BACK ×~1.40 (user: 마무리 애니메이션이 너무 가까워서 수정): full winning car + road/skyline breathing room in every cut
// v19 (#22381) — FINISH CINEMATIC: calm, luxurious 5.8–6.8 s shots with a SMOOTH EASED CAMERA GLIDE between poses
// (NO dip-to-black cut flash, NO hard cuts — every angle change glides in 1.8 s ease-in-out).
// v20 (#23086/#23086): every cut frames the WHOLE winning car with breathing room — no more rear-bumper / door close-ups.
// offF = metres in front of the car (− behind), offR = metres to the side, h = camera height, look* = look-at offset.
const FINISH_SHOTS = [
  // v22 (#23749 / #24047) — 10 varied hero cuts, EVERY cut frames the WHOLE car dead-centre (polar rig around the car).
  // th = 0 straight ahead of the nose · +π/2 = car's +X side · π = straight behind. d = metres from car centre. h = camera height.
  { name: 'front-3q-hero', dur: 6.0, fn: (e) => ({ th: 0.62 - e * 0.26, d: 9.8 - e * 0.9, h: 1.32 + 0.14 * Math.sin(e * Math.PI), lookH: 0.55, fov: 33, roll: 0.010 }) },
  { name: 'front-wheel-caliper', dur: 5.4, fn: (e) => ({ th: 1.06 - e * 0.20, d: 5.0 - e * 0.45, h: 0.60 + 0.05 * Math.sin(e * Math.PI), lookF: 1.30 - e * 0.25, lookR: 0.55, lookH: 0.34, fov: 30, roll: 0.012 }) },
  { name: 'side-profile', dur: 6.0, fn: (e) => ({ th: 1.57 - e * 0.24, d: 10.2 - e * 0.8, h: 1.22 + 0.08 * Math.sin(e * Math.PI), lookH: 0.52, fov: 31, roll: 0 }) },
  { name: 'grille-headlight', dur: 5.4, fn: (e) => ({ th: 0.26 + e * 0.24, d: 6.9 - e * 0.6, h: 0.92 + 0.08 * Math.sin(e * Math.PI), lookF: 0.85, lookH: 0.50, fov: 31, roll: -0.008 }) },
  { name: 'rear-wide-3q', dur: 6.0, fn: (e) => ({ th: 2.60 + e * 0.28, d: 10.2 - e * 0.9, h: 1.55 + 0.10 * Math.sin(e * Math.PI), lookH: 0.52, fov: 33, roll: 0.008 }) },
  { name: 'aerial-orbit', dur: 6.4, fn: (e) => ({ th: 0.65 + e * 2.15, d: 10.6 + e * 0.6, h: 8.6 + e * 1.4, lookH: 0.36, fov: 36, roll: 0 }) },
  { name: 'rear-exhaust-low', dur: 5.6, fn: (e) => ({ th: 2.96 - e * 0.24, d: 7.8 - e * 0.6, h: 0.62 + 0.06 * Math.sin(e * Math.PI), lookH: 0.44, fov: 32, roll: -0.010 }) },
  { name: 'horizon-pan', dur: 6.4, fn: (e) => ({ th: 0.95 + e * 1.30, d: 12.2 - e * 1.0, h: 1.72 + 0.12 * Math.sin(e * Math.PI), lookH: 0.55, fov: 30, roll: 0 }) },
  { name: 'front-low-orbit', dur: 5.8, fn: (e) => ({ th: -0.55 + e * 0.52, d: 8.9 - e * 0.7, h: 0.78 + 0.08 * Math.sin(e * Math.PI), lookH: 0.46, fov: 34, roll: -0.012 }) },
  { name: 'rear-high-pullback', dur: 5.6, fn: (e) => ({ th: -2.62 + e * 0.34, d: 8.6 + e * 2.6, h: 3.0 + e * 0.9, lookH: 0.50, fov: 32, roll: 0.006 }) },
];
const FINISH_GLIDE = 1.45;   // seconds of eased arc from the previous shot's settled pose into the next one
let lastFinishOrder = null;
function makeFinishOrder() {
  const a = FINISH_SHOTS.map((_, i) => i);
  for (let i = 0; i < 4; i++) {
    for (let j = a.length - 1; j > 0; j--) { const k = Math.floor(Math.random() * (j + 1)); [a[j], a[k]] = [a[k], a[j]]; }
    if (a[0] !== 0) break;   // start with a different shot than last time
  }
  if (lastFinishOrder && a[0] === lastFinishOrder[0]) { const t = a[0]; a[0] = a[1]; a[1] = t; }
  lastFinishOrder = a.slice();
  return a;
}
function finishDip(el, op) {
  if (!el) return;
  el.style.opacity = op <= 0.001 ? '0' : String(Math.min(1, op).toFixed(3));
}
// v22 (#23854) — A→B sprints: pick a clean, gently curving mid-course stretch for the looping finish cinematic
// (never near the cliff-edge end of the map — the car is teleported here behind a short fade-to-black).
function sprintCineSafeS(tr) {
  if (tr.cineSafeS != null) return tr.cineSafeS;
  const L = tr.L; let best = L * 0.42, bestScore = 1e9;
  const elevAt = (s) => ((tr.hasElev && tr.elevAt) ? tr.elevAt(s) : 0);
  for (let s = L * 0.26; s <= L * 0.62; s += Math.max(8, L / 220)) {
    let kmax = 0, gmax = 0;
    for (let k = 0; k <= 46; k += 4) {
      const ss = s + k, i = Math.floor(mod(ss / tr.ds, tr.n));
      const kk = Math.abs(tr.kappa ? tr.kappa[i] : 0); if (kk > kmax) kmax = kk;
      const g = Math.abs(elevAt(ss + 2) - elevAt(ss - 2)) / 4; if (g > gmax) gmax = g;
    }
    const score = kmax * 1000 + gmax * 40 + Math.abs(s - L * 0.42) / L * 6;
    if (score < bestScore) { bestScore = score; best = s; }
  }
  tr.cineSafeS = best;
  return best;
}

function updateCineCamera(race, dt) {
  const p = race.player, tr = race.track, t = race.cine.t;
  const fx = Math.sin(p.yaw), fz = Math.cos(p.yaw), rx = Math.cos(p.yaw), rz = -Math.sin(p.yaw);
  if (!race.cine.order) race.cine.order = makeFinishOrder();
  const order = race.cine.order;
  const totalDur = order.reduce((a, i) => a + FINISH_SHOTS[i].dur, 0);
  const tLoop = mod(t, totalDur);
  let cutPos = 0, acc = 0, u = 0;
  for (let i = 0; i < order.length; i++) {
    const d = FINISH_SHOTS[order[i]].dur;
    if (tLoop < acc + d) { cutPos = i; u = tLoop - acc; break; }
    acc += d;
    if (i === order.length - 1) { cutPos = i; u = tLoop - acc; }
  }
  const cut = order[cutPos];
  const cutDur = FINISH_SHOTS[cut].dur;
  const prevCut = order[(cutPos - 1 + order.length) % order.length];
  const cycle = Math.floor(t / totalDur);
  const cutKey = cycle * 100 + cut;
  if (race.cine.cut !== cutKey) { race.cine.cut = cutKey; }
  const dipEl = document.getElementById('camDip');
  if (!tr.sprint && dipEl && dipEl.style.opacity !== '0') dipEl.style.opacity = '0';
  const k = clamp(u / cutDur, 0, 1);
  const e = k * 0.55 + (k * k * (3 - 2 * k)) * 0.45;   // gentle drift within one shot — never a whip pan
  const cur = FINISH_SHOTS[cut].fn(e, k);
  // smooth eased arc FROM the previous shot's settled pose INTO this shot during the first FINISH_GLIDE seconds
  const gl = clamp(u / FINISH_GLIDE, 0, 1);
  const gm = gl * gl * gl * (gl * (gl * 6 - 15) + 10);   // smootherstep (zero velocity & acceleration at both ends)
  let shape = cur;
  if (gm < 0.9999) {
    const prev = FINISH_SHOTS[prevCut].fn(1, 1);
    const L = (a, b) => (a || 0) + ((b || 0) - (a || 0)) * gm;
    const dth = wrapAngle(cur.th - prev.th);   // shortest arc around the car
    shape = { th: prev.th + dth * gm, d: L(prev.d, cur.d), h: L(prev.h, cur.h), lookF: L(prev.lookF, cur.lookF), lookR: L(prev.lookR, cur.lookR), lookH: L(prev.lookH, cur.lookH), fov: L(prev.fov, cur.fov), roll: L(prev.roll, cur.roll) };
  }
  const trackY = (tr.hasElev && tr.elevAt) ? tr.elevAt(p.s) : 0;
  const carY = trackY + (p.y || 0);
  const d = shape.d, th = shape.th;
  // keep the camera inside the road corridor; when the side distance is clamped, trade it for forward distance so the framing distance is preserved
  const maxL = Math.max(2.4, (tr.halfWidth || 6.5) - 0.7);
  let latOff = Math.sin(th) * d, fwdOff = Math.cos(th) * d;
  if (Math.abs(latOff) > maxL) {
    latOff = Math.sign(latOff) * maxL;
    fwdOff = (Math.cos(th) >= 0 ? 1 : -1) * Math.sqrt(Math.max(1.0, d * d - latOff * latOff));
  }
  const tx = p.x + fx * fwdOff + rx * latOff;
  const tz = p.z + fz * fwdOff + rz * latOff;
  let ty = carY + shape.h;
  const nr = tr.nearest(tx, tz, p.idx, 28, tmpN);
  const camTrackY = (tr.hasElev && tr.elevAt) ? tr.elevAt(nr.s) : 0;
  const minY = camTrackY + 0.65;
  if (ty < minY) ty = minY;
  const lx = p.x + fx * (shape.lookF || 0) + rx * (shape.lookR || 0), ly = carY + shape.lookH, lz = p.z + fz * (shape.lookF || 0) + rz * (shape.lookR || 0);
  // v22 (#23749) — RIGID follow. The old exponential position damping lagged ~0.15 s behind a 30 m/s car (~4.5 m),
  // halving every framing distance and cropping the car off the screen edge. The pose functions already glide smoothly.
  camera.position.set(tx, ty, tz);
  camLookCur.set(lx, ly, lz);
  camera.lookAt(camLookCur);
  race.roll = (shape.roll || 0) + Math.sin(t * 1.8) * 0.003;
  camera.rotateZ(race.roll);
  if (Math.abs(camera.fov - shape.fov) > 0.01) { camera.fov = shape.fov; camera.updateProjectionMatrix(); }
  race.fov = shape.fov;
  race.fxIntensity = damp(race.fxIntensity || 0, 0.12, 4, dt);
  race.fovPunch = 0; race.camPull = 0;
  race.cine.cutFlash = 0;
  document.body.classList.remove('cine-flash');
  if (playerCar) playerCar.group.visible = true;
  if (bumperPool) bumperPool.visible = false;
  // hero key/rim/warm lights locked to the car → winning paint & taillights glow in every cut
  if (cineLights) {
    const C = cineLights;
    const shName = FINISH_SHOTS[cut].name;
    const near = shName.indexOf('wheel') >= 0 || shName.indexOf('grille') >= 0 || shName.indexOf('exhaust') >= 0;
    const keyA = near ? 1.2 : 2.4;
    C.key.position.set(p.x + rx * (near ? 1.6 : 2.9) + fx * keyA, carY + (near ? 1.15 : 2.9), p.z + rz * (near ? 1.6 : 2.9) + fz * keyA);
    C.key.target.position.set(p.x + fx * (near ? 0.9 : 0), carY + (near ? 0.35 : 0.55), p.z + fz * (near ? 0.9 : 0));
    C.rim.position.set(p.x - rx * 3.4 - fx * 2.4, carY + 2.0, p.z - rz * 3.4 - fz * 2.4);
    C.rim.target.position.set(p.x, carY + 0.6, p.z);
    C.warm.position.set(p.x - fx * 2.8, carY + 1.1, p.z - fz * 2.8);
    C.warm.intensity = near ? 24 : 10;
  }
}

// ---------------------------------------------------------------------------
// Multiplayer friend room race: remote ghost cars (interpolated) + live sync
// ---------------------------------------------------------------------------
// v15 — lightweight shared-geometry remote car: one merged real-GLB InstancedMesh pack per peer
// (3 draw calls instead of ~60, shared textures/geometry → zero VRAM spikes on iPads in 4-player rooms).
// v17 — INVISIBLE-RIVAL FIX: model keys are validated against MODEL_DB (old/deleted cars fall back to the starter),
// and if the GLB pack fails or is still streaming a clean lightweight procedural car is mounted so a peer is NEVER invisible.
function makeRemotePackCar(look) {
  const color = look.color ?? 0x555b66;
  const kind = look.kind || 'coupe';
  const g = new THREE.Group();
  let pack = null, dead = false, fb = null, lastC = null;
  const fbOpts = () => ({ color, accent: look.accent ?? 0x111318, wheelColor: look.wheelColor ?? 0xd6dce6, spoiler: 'none', wheelStyle: '10spoke', exhaust: 'twin', neon: 0, decal: null, tier: look.tier || 0, bodyKit: 'stock', carId: look.carId || null, night: true });
  const proxy = {
    kind, tier: look.tier || 0, isGLB: true, isRemotePack: true, modelKey: look.modelKey, group: g, wheels: [], ready: false,
    bodyMat: { color: { getHex: () => color, setHex() {} }, __hex: color },
    setSteer() {}, updateWheels() {}, setBoost() {}, setDRS() {}, setBrake() {}, setReverse() {}, setHead() {},
    setCarState(c) {
      lastC = c;
      if (pack) { pack.setCar(0, c); pack.finish(); return; }
      if (fb) { fb.group.visible = true; fb.group.position.set(c.x, c.y || 0, c.z); fb.group.rotation.set(0, c.yaw || 0, 0); }
    },
    dispose() { dead = true; if (pack) { try { pack.dispose(); } catch (e) {} } pack = null; if (fb) { try { fb.dispose && fb.dispose(); } catch (e) {} } fb = null; try { scene.remove(g); } catch (e) {} },
  };
  const addFallback = () => {
    if (dead || pack || fb) return;
    try {
      fb = buildCar(kind, fbOpts());
      fb.group.visible = true; g.add(fb.group);
      if (lastC) { fb.group.position.set(lastC.x, lastC.y || 0, lastC.z); fb.group.rotation.set(0, lastC.yaw || 0, 0); }
      proxy.fallback = true; proxy.ready = true;
    } catch (e) {}
  };
  buildRealAIPack(look.modelKey, 1, [color], { night: true, slots: [0] }).then((p) => {
    if (dead || !R || !R.remotes || !R.remotes.some((r) => r.car === proxy)) { try { p.dispose(); } catch (e) {} return; }
    if (fb) { try { g.remove(fb.group); fb.dispose && fb.dispose(); } catch (e) {} fb = null; }
    pack = p; g.add(p.group); proxy.ready = true;
    if (lastC) { pack.setCar(0, lastC); pack.finish(); }
  }).catch(() => addFallback());
  return proxy;
}

// ===========================================================================
// v18 — MULTIPLAYER START FLOW: host Start → ALL players pick owned car → random map roulette → race
// ===========================================================================
const mpPre = { active: false, started: false, room: null, list: [], selId: null, timer: null, deadline: 0, rouletteT: null, holdT: null, finalName: '' };
function cancelMpPreStart() {
  try { clearInterval(mpPre.timer); clearTimeout(mpPre.rouletteT); clearTimeout(mpPre.holdT); } catch (e) {}
  mpPre.timer = null; mpPre.rouletteT = null; mpPre.holdT = null;
  mpPre.active = false; mpPre.started = false; mpPre.room = null;
  const a = $('mpSelect'); if (a) a.classList.add('hidden');
  const b = $('mpRoulette'); if (b) { b.classList.add('hidden'); b.classList.remove('done'); }
  document.body.classList.remove('mp-pre');
}
function openMultiPreStart(room) {
  if (!room || !room.mode) return;
  if (mpPre.active) { mpPre.room = room; return; }
  cancelMpPreStart();
  mpPre.active = true; mpPre.started = false; mpPre.room = room;
  const mode = room.mode;
  const mine = mp.myCarDef ? mp.myCarDef(mode) : null;
  let list = garage.CARS.filter((c) => c.cat === mode && garage.isOwned(c.id)).sort((a, b) => garage.getStats(b.id).pr - garage.getStats(a.id).pr);
  if (!list.length) { const eq = garage.getEquippedDef(mode); if (eq) list = [eq]; }
  mpPre.list = list;
  mpPre.selId = (mine && list.some((c) => c.id === mine.id)) ? mine.id : (list[0] ? list[0].id : null);
  for (const id of ['multi', 'preRaceModal', 'title']) { const el = $(id); if (el) el.classList.add('hidden'); }
  document.body.classList.add('mp-pre');
  const el = $('mpSelect'); if (el) el.classList.remove('hidden');
  const mEl = $('mpSelMode'); if (mEl) mEl.textContent = (MODES[mode] && MODES[mode].title) || String(mode).toUpperCase();
  const cEl = $('mpSelCode'); if (cEl) cEl.textContent = (room.code || mp.getCode() || '------');
  renderMpCarSelect();
  // auto-ready so nobody can stall the synchronized start
  const nowSrv = mp.serverNow ? mp.serverNow() : Date.now();
  const leftMs = Math.max(1200, (room.startAt || (nowSrv + 12000)) - nowSrv);
  const reserveMs = ((mp.MULTI_INTRO_SEC || 5) * 1000) + (mp.COUNTDOWN_SEC || 3.35) * 1000 + 600;
  mpPre.deadline = Date.now() + Math.max(1200, Math.min(9000, leftMs - reserveMs));
  clearInterval(mpPre.timer);
  const tick = () => {
    const left = Math.max(0, Math.ceil((mpPre.deadline - Date.now()) / 1000));
    const tEl = $('mpSelTimer'); if (tEl) tEl.textContent = left;
    if (left <= 0) { clearInterval(mpPre.timer); mpPre.timer = null; confirmMpCarSelect(true); }
  };
  tick(); mpPre.timer = setInterval(tick, 200);
}
function renderMpCarSelect() {
  const body = $('mpSelBody'); if (!body) return;
  const list = mpPre.list || [];
  if (!list.length) { body.innerHTML = '<p class="mps-empty">이 모드에 보유한 차량이 없어요 · 상점에서 먼저 구매하세요</p>'; return; }
  body.innerHTML = list.map((c) => {
    const st = garage.getStats(c.id);
    const on = c.id === mpPre.selId;
    return `<button class="mps-card cls-${c.cls} ${on ? 'on' : ''}" data-mp-car="${escHtml(c.id)}" type="button"><span class="mps-cls">${c.cls}</span><span class="mps-info"><b>${escHtml(c.name)}</b><em>PR ${st.pr} · ${escHtml(garage.CLASS_INFO[c.cls] ? garage.CLASS_INFO[c.cls].label : ('CLASS ' + c.cls))}</em></span>${on ? '<i class="mps-chk">✓</i>' : ''}</button>`;
  }).join('');
  body.querySelectorAll('[data-mp-car]').forEach((b) => b.addEventListener('click', () => {
    if (!mpPre.active || mpPre.started) return;
    mpPre.selId = b.dataset.mpCar; renderMpCarSelect();
    try { if (audio && audio.ui) audio.ui('tap'); } catch (e) {}
  }));
  const det = $('mpSelDetail'); const cur = list.find((c) => c.id === mpPre.selId) || list[0];
  if (det && cur) { const sp = garage.getCarSpec(cur.id); det.innerHTML = `<b>${escHtml(cur.name)}</b><span>PR ${garage.getStats(cur.id).pr} / MAX ${sp.maxPr} · ${sp.topKmh} km/h · 0–100 ${sp.zeroTo100.toFixed(1)}s</span>`; }
}
function confirmMpCarSelect(auto) {
  if (!mpPre.active || mpPre.started) return;
  mpPre.started = true;
  clearInterval(mpPre.timer); mpPre.timer = null;
  if (mpPre.selId && mp.setRoomCar) { try { mp.setRoomCar(mpPre.selId); } catch (e) {} }
  const el = $('mpSelect'); if (el) el.classList.add('hidden');
  try { if (audio && audio.ui) audio.ui('confirm'); } catch (e) {}
  startMpRoulette();
}
function startMpRoulette() {
  const room = mpPre.room || mp.getRoom() || {};
  const mode = room.mode || 'street';
  const pool = (mp.MODE_MAPS && (mp.MODE_MAPS[mode] || mp.MODE_MAPS.street)) || [];
  const names = pool.map((id) => (TRACK_DEFS[id] && TRACK_DEFS[id].name) || id);
  const finalId = room.trackId || pool[0] || '';
  const finalName = (TRACK_DEFS[finalId] && TRACK_DEFS[finalId].name) || finalId || 'RANDOM TRACK';
  mpPre.finalName = finalName;
  const rEl = $('mpRoulette'); if (rEl) { rEl.classList.remove('hidden', 'done'); }
  const nameEl = $('mpRouletteName'), subEl = $('mpRouletteSub');
  if (subEl) subEl.textContent = '🎲 랜덤 맵 결정 중…';
  const seq = []; const N = 20;
  if (names.length) { const startI = Math.floor(Math.random() * names.length); for (let i = 0; i < N; i++) seq.push(names[(startI + i) % names.length]); seq[seq.length - 1] = finalName; }
  else seq.push(finalName);
  let i = 0;
  const step = () => {
    if (nameEl) nameEl.textContent = seq[i];
    if (rEl) { rEl.classList.remove('tick'); void rEl.offsetWidth; rEl.classList.add('tick'); }
    try { if (audio && audio.ui && i % 2 === 0) audio.ui('tick'); } catch (e) {}
    i++;
    if (i < seq.length) { const d = 62 + Math.pow(i / seq.length, 2.3) * 240; mpPre.rouletteT = setTimeout(step, d); }
    else {
      if (rEl) rEl.classList.add('done');
      if (subEl) subEl.textContent = '🏁 ' + finalName + ' · 곧 출발!';
      mpPre.rouletteT = setTimeout(() => finishMpPreStart(), 900);
    }
  };
  step();
}
function finishMpPreStart() {
  const room = mpPre.room || mp.getRoom();
  if (!room) { cancelMpPreStart(); return; }
  const nowSrv = mp.serverNow ? mp.serverNow() : Date.now();
  const windowMs = ((mp.MULTI_INTRO_SEC || 5) * 1000) + (mp.COUNTDOWN_SEC || 3.35) * 1000 + 150;
  const waitMs = Math.max(0, (room.startAt || 0) - nowSrv - windowMs);
  const launch = () => {
    const rEl = $('mpRoulette'); if (rEl) { rEl.classList.add('hidden'); rEl.classList.remove('done'); }
    document.body.classList.remove('mp-pre');
    mpPre.active = false; mpPre.started = false;
    startMultiRace(mpPre.room || mp.getRoom() || room);
  };
  if (waitMs > 80 && mpPre.active) { mpPre.holdT = setTimeout(launch, waitMs); }
  else launch();
}

function startMultiRace(room) {
  if (!room || !room.mode) return;
  audio && audio.unlock();
  const mode = room.mode;
  const cfg = MODES[mode];
  // v15 — synced random-map roulette track rolled by the host (room.trackId)
  const rolled = room.trackId && TRACK_DEFS[room.trackId] ? room.trackId : null;
  const mapId = rolled || cfg.map || DEFAULT_MAP[mode];
  const eqDef = (() => { const d = mp.myCarDef ? mp.myCarDef(mode) : null; return (d && garage.isOwned(d.id)) ? d : (garage.getEquippedDef(mode) || d || garage.getCarDef(garage.STARTER_ID)); })();
  buildMode(mode, { noAI: true, mapId, carDef: eqDef });
  const carStats = garage.getStats(eqDef.id);
  const players = Object.values(room.players || {}).filter((pl) => pl && pl.pid).sort((a, b) => (a.joinedAt || 0) - (b.joinedAt || 0) || String(a.pid).localeCompare(String(b.pid)));
  const remotes = [];
  for (const pl of players) {
    if (pl.pid === mp.getPid()) continue;
    const lk = pl.look || {};
    const kind = lk.kind || (mode === 'f1' ? 'f1' : mode === 'drift' ? 'drift' : 'coupe');
    let buildLook = lk.modelKey ? { ...lk, kind } : (garage.getCarDef(pl.carId) ? { ...garage.getAppearance(pl.carId), kind } : null);
    // v17 — stale/deleted car ids from old app versions resolve safely to the starter car (never an invisible rival)
    const modelOk = (k) => !!(k && typeof MODEL_DB !== 'undefined' && MODEL_DB[k]);
    if (!buildLook || !modelOk(buildLook.modelKey)) {
      const stDef = garage.getCarDef(garage.STARTER_ID);
      if (stDef) buildLook = { ...garage.getAppearance(stDef.id), kind };
    }
    if (buildLook && buildLook.modelKey && MODEL_DB[buildLook.modelKey + '_lod']) buildLook = { ...buildLook, modelKey: buildLook.modelKey + '_lod' };
    const car = (buildLook && buildLook.modelKey && !(IS_IOS || IS_LOW_MEM) ) ? makeRemotePackCar(buildLook)
      : (buildLook ? buildAnyCar(buildLook)
      : buildCar(kind, {
        color: lk.color ?? 0x555b66, accent: lk.accent ?? 0x111318, wheelColor: lk.wheelColor ?? 0xd6dce6,
        spoiler: lk.spoiler || 'none', wheelStyle: lk.wheelStyle || '10spoke', exhaust: lk.exhaust || 'twin',
        neon: lk.neon ?? 0, decal: lk.decal === undefined ? null : lk.decal, tier: lk.tier || 0, bodyKit: lk.bodyKit || 'stock',
        carId: lk.carId || pl.carId || null,
        night: mode !== 'f1',
      }));
    if (car.group && !car.group.parent) scene.add(car.group);
    remotes.push({ pid: pl.pid, name: pl.name || 'RACER', carName: pl.carName || '', look: lk, car, x: 0, z: 0, yaw: 0, tx: 0, tz: 0, tyaw: 0, speed: 0, steer: 0, boost: false, drift: false, totalDist: -100, finished: false, finishTime: 0, inited: false, snaps: [], lastSnapAt: 0, snapSteer: 0 });
  }
  const myIdx = Math.max(0, players.findIndex((pl) => pl.pid === mp.getPid()));
  R = {
    mode, cfg, track, world, playerCar, ai: [], allCars: [], remotes,
    player: makePlayer(), phase: 'countdown', paused: false,
    stats: carStats, carDef: eqDef, mapId,
    countdownT: 0, lightsOn: 0, raceTime: 0, lapStart: 0, lapTimes: [], goTimer: 0,
    shake: 0, roll: 0, camMode: cfg.defaultCam, fov: cfg.fovBase, fxIntensity: 0,
    totalLaps: raceLapsForMap(mapId), totalCars: Math.max(1, players.length), result: null, finishedShown: false,
    cornerInfo: null, mm: null, aiProfile: null,
    multi: { code: room.code, pid: mp.getPid(), startAt: room.startAt, raceId: room.raceId, room, players, myIdx, liveAcc: 0, pubCount: 0 },
  };
  state.screen = 'race';
  try { applyGfxTier(); } catch (e) {}
  state.paused = false; state.autoPaused = false;
  attractReady = false; demo = null;
  for (const id of ['home', 'settings', 'title', 'pause', 'results', 'multi', 'account']) { const el = $(id); if (el) el.classList.add('hidden'); }
  mp.stopRoomListPoll();
  multiUI.open = false;
  $('hud').classList.remove('hidden');
  document.body.dataset.mode = mode;
  audio.setMode(mode, eqDef.cls || 'D', eqDef.eng || 'synth'); audio.engineOn(true);
  if (bgm) bgm.setMode('race');
  resetRace(R);
  applyTouchUI();
  handleRotateLock();
}

function updateMulti(race, dt) {
  const m = race.multi; if (!m) return;
  const p = race.player, L = race.track.L, totalLaps = race.totalLaps;
  const now = performance.now();
  const RENDER_DELAY_MS = 110;   // v14 snapshot interpolation buffer (~110ms) + velocity dead reckoning
  const _remNr = {};
  for (const rem of race.remotes || []) {
    if (!rem.inited) { rem.inited = true; rem.x = rem.tx; rem.z = rem.tz; rem.yaw = rem.tyaw; }
    let ix = null, iz = null, iyaw = null, isp = rem.speed || 0, ist = rem.snapSteer || 0, ib = false, ibr = false;
    const snaps = rem.snaps || (rem.snaps = []);
    if (snaps.length) {
      while (snaps.length > 2 && now - snaps[0].at > 1600) snaps.shift();
      const rt = now - RENDER_DELAY_MS;
      let a = null, b = null;
      for (let k = 0; k < snaps.length; k++) { if (snaps[k].at <= rt) a = snaps[k]; else { b = snaps[k]; break; } }
      if (a && b) {
        const span = Math.max(1, b.at - a.at);
        const f = clamp((rt - a.at) / span, 0, 1);
        // v15 — CUBIC HERMITE interpolation with yaw/speed endpoint tangents (silky velocity-continuous remote motion)
        const distAB = Math.hypot(b.x - a.x, b.z - a.z);
        const spanS = span / 1000;
        const straightLine = Math.max(a.speed, b.speed) * spanS * 2.4 + 3.0;
        if (distAB > straightLine || distAB > 16) { ix = lerp(a.x, b.x, f); iz = lerp(a.z, b.z, f); }
        else {
          const f2 = f * f, f3 = f2 * f;
          const h00 = 2 * f3 - 3 * f2 + 1, h10 = f3 - 2 * f2 + f, h01 = -2 * f3 + 3 * f2, h11 = f3 - f2;
          const m0x = Math.sin(a.yaw) * a.speed * spanS, m0z = Math.cos(a.yaw) * a.speed * spanS;
          const m1x = Math.sin(b.yaw) * b.speed * spanS, m1z = Math.cos(b.yaw) * b.speed * spanS;
          ix = h00 * a.x + h10 * m0x + h01 * b.x + h11 * m1x;
          iz = h00 * a.z + h10 * m0z + h01 * b.z + h11 * m1z;
        }
        iyaw = a.yaw + wrapAngle(b.yaw - a.yaw) * f;      // shortest-path heading slerp
        isp = lerp(a.speed, b.speed, f); ist = lerp(a.steer, b.steer, f); ib = b.boost; ibr = b.drift;
      } else {
        const base = b || a || snaps[snaps.length - 1];
        const ex = b ? 0 : clamp((rt - base.at) / 1000, 0, 0.34);   // velocity dead-reckoning between packets
        ix = base.x + Math.sin(base.yaw) * base.speed * ex; iz = base.z + Math.cos(base.yaw) * base.speed * ex;
        iyaw = base.yaw; isp = base.speed; ist = base.steer; ib = base.boost; ibr = base.drift;
      }
    }
    if (ix == null) {
      const far = Math.hypot(rem.tx - rem.x, rem.tz - rem.z) > 14;
      if (far) { rem.x = rem.tx; rem.z = rem.tz; rem.yaw = rem.tyaw; }
      else { rem.x = damp(rem.x, rem.tx, 14, dt); rem.z = damp(rem.z, rem.tz, 14, dt); rem.yaw += wrapAngle(rem.tyaw - rem.yaw) * (1 - Math.exp(-14 * dt)); }
    } else {
      // dead-reckoning + interpolation position; snap only on huge jumps (respawn/teleport)
      const jump = Math.hypot(ix - rem.x, iz - rem.z) > 16;
      if (jump) { rem.x = ix; rem.z = iz; rem.yaw = iyaw; }
      else {
        const k = 1 - Math.exp(-dt * 26);                 // tiny residual smoothing fights jitter without adding lag
        rem.x = lerp(rem.x, ix, k); rem.z = lerp(rem.z, iz, k);
        rem.yaw += wrapAngle(iyaw - rem.yaw) * (1 - Math.exp(-dt * 22));
      }
      rem.speed = isp; rem.snapSteer = ist; rem.boost = ib; rem.drift = ibr;
    }
    const car = rem.car;
    // v17: stay grounded on elevated decks (SKYLINE EXPRESS / Nord / rolling maps) — sample road elevation at the peer's position
    let ry = rem.ry || 0;
    if (race.track.elevAt && race.track.hasElev) {
      const nr = race.track.nearest(rem.x, rem.z, rem._ei == null ? null : rem._ei, 40, _remNr);
      rem._ei = nr.idx;
      const ty = race.track.elevAt(nr.s);
      ry = damp(ry, ty, 12, dt); rem.ry = ry;
    }
    car.group.position.set(rem.x, ry, rem.z);
    car.group.rotation.y = rem.yaw;
    if (car.isRemotePack) car.setCarState({ x: rem.x, y: ry, z: rem.z, yaw: rem.yaw, visible: true, t: now / 1000 });
    else { car.setSteer(rem.snapSteer || 0); car.updateWheels(dt, rem.speed || 0); car.setBoost(!!rem.boost); car.setDRS(!!rem.boost && race.cfg.key === 'f1'); car.setBrake(false); }
  }
  if (race.phase === 'race' || race.phase === 'countdown') {
    if (race.phase === 'race') {
      let rank = 1;
      for (const rem of race.remotes || []) if (rem.finished || (rem.totalDist || 0) > p.totalDist) rank++;
      p.rank = rank;
    }
    m.liveAcc += dt;
    // publish grid state during countdown + fast ~14Hz during racing → snapshots are always fresh when GO fires
    if (m.liveAcc >= (race.phase === 'race' ? 0.065 : 0.1)) {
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
  try { if (room && room.code) presence.setRoomInfo(room.code, room.mode); } catch (e) {}
  if (!room) return;
  // v18 — host returned the room to lobby while the car-select / roulette was open → abort it
  if (mpPre.active && room.state === 'lobby') cancelMpPreStart();
  // v20 (#22475) — if every opponent leaves (or the host aborts) before the countdown ends, cancel cleanly back to the lobby
  if (R && R.multi && R.phase !== 'finished' && !R._mpAbort) {
    const roomPlayers = room.players && typeof room.players === 'object' ? Object.values(room.players).filter((pl) => pl && pl.pid) : [];
    if (room.state === 'lobby' || (R.phase === 'countdown' && roomPlayers.length < 2)) {
      R._mpAbort = true;
      cancelMpPreStart();
      try { mp.returnToLobby(); } catch (e) {}
      showHomeToast('상대가 나가서 대기실로 돌아왔어요');
      setupHome();
      openMultiModal(true);
      return;
    }
  }
  if (mpPre.active && mpPre.room && room.trackId && !mpPre.rouletteT && !mpPre.holdT && !mpPre.started) { /* trackId now known */ }
  if (R && R.multi) {
    const prevState = R.multi.room ? R.multi.room.state : null;
    R.multi.room = room;
    const live = room.live || {};
    const results = room.results || {};
    // v14.6 remove disconnected peers immediately so their ghost car never stays frozen on track
    if (room.players && typeof room.players === 'object') {
      for (let ri = (R.remotes || []).length - 1; ri >= 0; ri--) {
        const rem = R.remotes[ri];
        if (!room.players[rem.pid]) {
          try { if (rem.car && rem.car.isRemotePack) rem.car.dispose(); else { if (rem.car && rem.car.group) scene.remove(rem.car.group); disposeCarModel(rem.car); } } catch (e) {}
          R.remotes.splice(ri, 1);
        }
      }
      R.multi.players = room.players;
      R.totalCars = Math.max(1, Object.keys(room.players).length);
    }
    for (const rem of R.remotes) {
      const l = live[rem.pid];
      if (l) {
        let x, z, yaw, speed, steer, boost, drift, d, fin = false;
        // compact q may arrive as an Array OR an RTDB numeric-key object {"0":...} — handle both
        let q = l.q;
        if (typeof q === 'string') { try { q = JSON.parse(q); } catch (e) { q = null; } }
        const compact = q && typeof q === 'object' && q[0] != null;
        if (compact) {
          x = Number(q[0]) / 10; z = Number(q[1]) / 10; yaw = Number(q[2]) / 1000; speed = Number(q[3]) / 10; steer = Number(q[4]) / 100;
          const f = Number(l.f) || 0; boost = !!(f & 1); drift = !!(f & 2); fin = !!(f & 4);
          d = typeof l.d === 'number' ? l.d / 10 : rem.totalDist;
        } else if (typeof l.x === 'number') {
          x = l.x; z = l.z; yaw = l.yaw || 0; speed = l.speed || 0; steer = l.steer || 0; boost = !!l.boost; drift = !!l.drift; d = l.d; fin = !!l.finished;
        } else { x = null; }
        if (x != null && isFinite(x) && isFinite(z)) {
          const at = performance.now();
          rem.tx = x; rem.tz = z; rem.tyaw = yaw; rem.lastSnapAt = at;
          // avoid duplicate identical snapshot (poll can return same payload twice) — keep buffer clean
          const prev = rem.snaps[rem.snaps.length - 1];
          if (!prev || Math.abs(prev.x - x) > 0.01 || Math.abs(prev.z - z) > 0.01 || Math.abs(prev.speed - speed) > 0.01) {
            rem.snaps.push({ at, x, z, yaw, speed, steer, boost, drift });
            if (rem.snaps.length > 18) rem.snaps.shift();
          } else { prev.at = Math.max(prev.at, at - 20); prev.speed = speed; prev.yaw = yaw; }
          rem.speed = speed; rem.steer = steer;
          if (typeof d === 'number') rem.totalDist = Math.max(rem.totalDist || -100, d);
          if (fin) rem.finished = true;
        }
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

// ===========================================================================
// v18 — POST-RACE HIGHLIGHT REEL (lightweight ~10 Hz pose ring buffer → broadcast replay of 3–4 moments)
// ===========================================================================
const HL_HZ = 10;
const hl = { active: false, clips: [], idx: 0, t: 0, cur: null, fade: 0 };
function recHighlight(race, dt) {
  if (race.phase !== 'race') return;
  if (!race.hl) race.hl = { frames: [], acc: 0, rank: 99, events: [], t: 0 };
  const h = race.hl;
  h.acc += dt;
  const p = race.player;
  // rank tracking → overtake events
  let rank = 1;
  for (const ai of race.ai) if (!ai.eliminated && (ai.totalDist || 0) > (p.totalDist || 0)) rank++;
  if (rank < h.rank && race.raceTime > 1.2) h.events.push({ t: race.raceTime, kind: 'overtake', rank });
  h.rank = rank;
  if (h.acc < 1 / HL_HZ) return;
  const step = Math.floor(h.acc * HL_HZ); h.acc -= step / HL_HZ;
  if (h.frames.length > 4200) h.frames.splice(0, 400);
  const r2 = (n) => Math.round(n * 100) / 100, r3 = (n) => Math.round(n * 1000) / 1000;
  const cars = [];
  for (const ai of race.ai) {
    if (ai.eliminated) continue;
    if (Math.hypot(ai.x - p.x, ai.z - p.z) > 46) continue;
    cars.push([ai.id, r2(ai.x), r2(ai.y || 0), r2(ai.z), r3(ai.yaw || 0), ai.s || 0, r2(ai.steer || 0), ai.boosting ? 1 : 0]);
  }
  h.frames.push({ t: r2(race.raceTime), x: r2(p.x), y: r2(p.y || 0), z: r2(p.z), yaw: r3(p.yaw || 0), st: r2(p.steer || 0), sp: r2(p.speed || 0), s: r2(p.s || 0), b: p.boosting ? 1 : 0, d: p.drifting ? 1 : 0, c: cars });
}
function hlBuildClips(race) {
  hl.clips = [];
  const h = race && race.hl; const frames = (h && h.frames) || [];
  if (frames.length < 28) return;
  const t0 = frames[0].t, tEnd = frames[frames.length - 1].t;
  const isF1 = race.cfg.key === 'f1';
  // 1) START LAUNCH
  hl.clips.push({ t0: Math.max(t0, 0.1), t1: Math.min(tEnd, 3.4), cam: 'trackside', label: isF1 ? 'LIGHTS OUT · LAUNCH' : 'START LAUNCH' });
  // 2) OVERTAKE (rank-up event mid-race)
  const ov = (h.events || []).filter((e) => e.t > 4 && e.t < tEnd - 4);
  if (ov.length) {
    const e = ov[Math.min(ov.length - 1, Math.floor(ov.length / 2))];
    const a = Math.max(t0, e.t - 2.3);
    hl.clips.push({ t0: a, t1: Math.min(tEnd, e.t + 1.3), cam: 'lowcurb', label: 'OVERTAKE' });
  }
  // 3) BOOST / DRS STRAIGHT (peak boost on the straightest stretch outside other clips)
  let bestT = null, bestScore = -1;
  const inClip = (t) => hl.clips.some((c) => t > c.t0 - 1.2 && t < c.t1 + 1.2);
  for (const f of frames) {
    if (f.t < 3.8 || f.t > tEnd - 3.8 || inClip(f.t)) continue;
    const k = race.track.kappa ? Math.abs(race.track.kappa[Math.floor((f.s || 0) / race.track.ds) % race.track.n]) : 0.01;
    const sc = f.b * 3 + (f.sp / race.cfg.phys.maxSpeed) * 2 - k * 42 + (f.d ? 1.5 : 0);
    if (sc > bestScore) { bestScore = sc; bestT = f.t; }
  }
  if (bestT != null) hl.clips.push({ t0: Math.max(t0, bestT - 1.6), t1: Math.min(tEnd, bestT + 1.4), cam: isF1 ? 'trackside' : 'heli', label: isF1 ? 'DRS STRAIGHT' : 'BOOST RUN' });
  // 4) FINISH LINE
  hl.clips.push({ t0: Math.max(t0 + 0.5, tEnd - 3.2), t1: tEnd, cam: 'frontlow', label: 'FINISH LINE' });
  hl.clips.sort((a, b) => a.t0 - b.t0);
  if (hl.clips.length > 5) hl.clips.length = 5;
}
function hlSample(frames, T) {
  const n = frames.length; if (!n) return null;
  let lo = 0, hi = n - 1;
  while (lo < hi - 1) { const mid = (lo + hi) >> 1; if (frames[mid].t <= T) lo = mid; else hi = mid; }
  const a = frames[lo], b = frames[hi];
  const span = Math.max(0.001, b.t - a.t);
  const f = clamp((T - a.t) / span, 0, 1);
  const L = (x, y) => x + (y - x) * f;
  const out = { x: L(a.x, b.x), y: L(a.y, b.y), z: L(a.z, b.z), yaw: a.yaw + wrapAngle(b.yaw - a.yaw) * f, st: L(a.st, b.st), sp: L(a.sp, b.sp), s: a.s + wrapAngle(b.s - a.s) * 0 * f + (b.s - a.s) * f, b: a.b, d: a.d, c: [] };
  const bmap = new Map((b.c || []).map((q) => [q[0], q]));
  for (const qa of a.c || []) {
    const qb = bmap.get(qa[0]);
    if (qb) out.c.push([qa[0], L(qa[1], qb[1]), L(qa[2], qb[2]), L(qa[3], qb[3]), qa[4] + wrapAngle(qb[4] - qa[4]) * f, L(qa[5], qb[5]), L(qa[6], qb[6]), qa[7]]);
    else out.c.push(qa);
  }
  return out;
}
function hlCamPose(race, pose, type, tt, dur) {
  const tr = race.track, half = tr.halfWidth || 8;
  const pt = race.track.pointAt(pose.s, 0, {});
  const fx = Math.sin(pt.yaw), fz = Math.cos(pt.yaw), rx = Math.cos(pt.yaw), rz = -Math.sin(pt.yaw);
  const elev = (s) => ((tr.hasElev && tr.elevAt) ? tr.elevAt(s) : 0);
  const at = (ds, lat, h) => {
    const p = race.track.pointAt(pose.s + ds, lat, {});
    return { x: p.x, y: elev(pose.s + ds) + h, z: p.z };
  };
  // v22 (#23749/#24047) — every highlight camera keeps the WHOLE car centred (wider distances + 38–44° lenses)
  if (type === 'trackside') {
    // front-3/4 broadcast tracking camera sweeping alongside the car
    const cp = at(8.6 - tt * 0.22, -(half - 1.2), 1.42 + Math.min(0.3, Math.abs(tt - dur * 0.5) * 0.06));
    return { ...cp, fov: 38 };
  }
  if (type === 'lowcurb') {
    // low kerb-level side tracking shot looking slightly up at the car
    const cp = at(6.6 - tt * 0.18, -(half - 2.2), 0.62);
    return { ...cp, fov: 40 };
  }
  if (type === 'frontlow') {
    // low front hero chase — nose towards the lens
    const a0 = tt / Math.max(0.5, dur);
    const cp = at(7.6 - a0 * 1.0, (a0 - 0.5) * 2.4, 0.78 + 0.06 * Math.sin(a0 * Math.PI));
    return { ...cp, fov: 36 };
  }
  // helicopter — hovering above the centre line trailing the car, slowly drifting
  const a = tt / Math.max(0.5, dur);
  const cp = at(-5.0 - a * 2.4, Math.sin(a * 2.2) * (half * 0.45), 9.6 + Math.sin(a * 3) * 1.0);
  return { ...cp, fov: 44 };
}
function startHighlightReplay() {
  const race = R; if (!race || !hl.clips.length) return;
  hl.active = true; hl.idx = 0; hl.t = hl.clips[0].t0; hl.cur = hl.clips[0]; hl.fade = 0; hl.camInit = false;
  const rEl = $('results'); if (rEl) rEl.classList.add('hidden');
  document.body.classList.add('cine', 'hl-replay');
  const hEl = $('hlHud'); if (hEl) hEl.classList.remove('hidden');
  const lEl = $('hlLabel'); if (lEl) lEl.textContent = hl.cur.label;
  const cEl = $('hlCount'); if (cEl) cEl.textContent = `1 / ${hl.clips.length}`;
  try { if (audio && audio.engineOn) audio.engineOn(true); } catch (e) {}
}
function exitHighlightReplay() {
  if (!hl.active) return;
  hl.active = false; hl.cur = null;
  document.body.classList.remove('hl-replay');
  const hEl = $('hlHud'); if (hEl) hEl.classList.add('hidden');
  const d = $('camDip'); if (d) d.style.opacity = '0';
  const rEl = $('results'); if (rEl) rEl.classList.remove('hidden');
  if (R) document.body.classList.add('cine');
}
function updateHighlightReplay(race, dt) {
  const clip = hl.cur;
  if (!clip || !race.hl || !race.hl.frames) { exitHighlightReplay(); return; }
  hl.t += dt * 0.92;
  if (hl.t >= clip.t1) {
    hl.idx++;
    if (hl.idx >= hl.clips.length) { exitHighlightReplay(); return; }
    hl.cur = hl.clips[hl.idx]; hl.t = hl.cur.t0; hl.fade = 0; hl.camInit = false;
    const lEl = $('hlLabel'); if (lEl) lEl.textContent = hl.cur.label;
    const cEl = $('hlCount'); if (cEl) cEl.textContent = `${hl.idx + 1} / ${hl.clips.length}`;
    clip.cam = hl.cur.cam;
  }
  const cur = hl.cur;
  const pose = hlSample(race.hl.frames, hl.t); if (!pose) return;
  const tr = race.track;
  const eyP = (tr.hasElev && tr.elevAt) ? tr.elevAt(pose.s) : 0;
  const p = race.player;
  p.x = pose.x; p.z = pose.z; p.yaw = pose.yaw; p.s = pose.s; p.steer = pose.st; p.speed = pose.sp; p.y = pose.y;
  if (playerCar) {
    playerCar.group.visible = true;
    playerCar.group.position.set(pose.x, eyP + pose.y, pose.z);
    playerCar.group.rotation.set(0, pose.yaw, clamp(-pose.st * 0.03, -0.07, 0.07));
    playerCar.setSteer(pose.st); playerCar.setBrake(false); playerCar.setBoost(!!pose.b); playerCar.setDRS(!!pose.b && race.cfg.key === 'f1');
    playerCar.updateWheels(dt, Math.max(pose.sp || 0, 6));
  }
  const cmap = new Map(pose.c.map((q) => [q[0], q]));
  for (const ai of race.ai) {
    const q = cmap.get(ai.id); if (!q) continue;
    ai.x = q[1]; ai.y = q[2]; ai.z = q[3]; ai.yaw = q[4]; ai.s = q[5]; ai.steer = q[6]; ai.boosting = !!q[7];
    if (ai.car && ai.car.group) {
      const eyA = (tr.hasElev && tr.elevAt) ? tr.elevAt(ai.s) : 0;
      ai.car.group.visible = true;
      ai.car.group.position.set(q[1], eyA + q[2], q[3]);
      ai.car.group.rotation.set(0, q[4], 0);
      ai.car.setSteer(q[6] || 0); ai.car.setBrake(false); ai.car.setBoost(!!q[7]); ai.car.setDRS(!!q[7] && race.cfg.key === 'f1');
      ai.car.updateWheels(dt, 30);
    }
  }
  const cam = hlCamPose(race, pose, cur.cam, hl.t - cur.t0, cur.t1 - cur.t0);
  // v22 (#23749) — rigid follow (the old 0.24 s damping trailed the car by ~9 m at race speed and cropped it off-frame)
  camera.position.set(cam.x, cam.y, cam.z); hl.camInit = true;
  camLookCur.set(pose.x, eyP + 0.62 + pose.y, pose.z);
  camera.lookAt(camLookCur);
  camera.fov += (cam.fov - camera.fov) * (1 - Math.exp(-5 * Math.max(0.001, Math.min(0.05, dt))));
  camera.updateProjectionMatrix();
  const d = $('camDip'); if (d) d.style.opacity = '0';
}

// ============================================================================
// v22 (#24121) — A→B SPRINT FINISH STAGE (sprint races only; regular circuits keep the 10-cut rolling cinematic)
//   finish line crossed → 0.3 s sweep/fade → glossy podium stage (animated LED festival wall + diagonal checkered strip)
//   → player car glides into a crisp front-3/4 hero pose → "{name} 완료!" bursts to "{rank}위!" → Victory / Rewards.
// ============================================================================
// ============================================================================
// v25 (#24283) — A→B SPRINT FINISH STAGE — SMOOTH CONTINUOUS A→B CROSSING
//   · PRE-WARMED at ~90% race progress (`prewarmAbStage`) → 0 ms canvas/shader hitch when the finish line is crossed
//   · 0.24 s WHIP-ZOOM CUT: the car keeps its momentum + spinning wheels straight into the bright glossy stage
//   · the car actively DRIVES FORWARD and physically crosses the diagonal white checkered finish line (front-3/4 tracking
//     glide, animated wheels, moving contact shadow), LED equalizer wall pulsing behind → "{name} 완료!" → "{rank}위!"
//     → seamless straight into Victory / Rewards.
// ============================================================================
const AB_STAGE = { dur: 3.5, cut: 0.24, cross: 0.70, wordAt: 0.80, burstAt: 1.55, v0: 9.5, tstop: 2.0, z0: -5.0 };
let abStageRes = null;
function abStageCarZ(T) {
  const t = clamp(T, 0, AB_STAGE.tstop);
  const z = AB_STAGE.z0 + AB_STAGE.v0 * (t - (t * t) / (2 * AB_STAGE.tstop));
  // tiny grace roll after the stop so the pose never looks frozen
  const over = Math.max(0, T - AB_STAGE.tstop);
  return z + Math.min(0.35, over * 0.22);
}
function abStageCarV(T) {
  if (T >= AB_STAGE.tstop) return T < AB_STAGE.tstop + 0.8 ? 0.22 : 0;
  return AB_STAGE.v0 * (1 - T / AB_STAGE.tstop);
}
function disposeAbStage() {
  if (!abStageRes) return;
  try {
    if (playerCar && playerCar.group && playerCar.group.parent === abStageRes.scene && scene) scene.add(playerCar.group);
    abStageRes.scene.traverse((o) => { if (o.geometry) { try { o.geometry.dispose(); } catch (e) {} } if (o.material) { const ms = Array.isArray(o.material) ? o.material : [o.material]; for (const m of ms) { try { if (m.map) m.map.dispose(); m.dispose(); } catch (e) {} } } });
  } catch (e) {}
  abStageRes = null;
  const ov = document.getElementById('abStage'); if (ov) { ov.classList.add('hidden'); ov.classList.remove('burst', 'out'); }
  document.body.classList.remove('ab-stage');
}
function ensureAbStage() {
  if (abStageRes) return abStageRes;
  const s = new THREE.Scene();
  s.background = new THREE.Color(0x0d1c2a);
  const cam = new THREE.PerspectiveCamera(30, 1.333, 0.1, 220);
  s.add(new THREE.HemisphereLight(0xeaf4ff, 0x3a4654, 1.2));
  const key = new THREE.DirectionalLight(0xffffff, 2.3); key.position.set(4.5, 7.5, 7.5); s.add(key);
  const fill = new THREE.DirectionalLight(0xbfe8ff, 1.0); fill.position.set(-6, 3.5, 5); s.add(fill);
  const rimL = new THREE.DirectionalLight(0x9ff6ff, 0.9); rimL.position.set(-2, 4.5, -6); s.add(rimL);
  // glossy light-silver/gray reflective stage floor: flat surround + high-res hero floor (sheen + diagonal white checkered
  // finish strip baked into ONE static texture = rock-solid on every GPU, crisp texel density near the crossing point)
  const baseFloorMat = new THREE.MeshBasicMaterial({ color: 0xb7c0cc, toneMapped: false });
  const baseFloor = new THREE.Mesh(new THREE.PlaneGeometry(180, 100), baseFloorMat);
  baseFloor.rotation.x = -Math.PI / 2; baseFloor.position.set(0, -0.004, 14); s.add(baseFloor);
  const HW = 26, HD = 16, HCZ = 1.5;        // hero floor: x ∈ [-13, 13], z ∈ [-6.5, 9.5]
  const FCW = 1024, FCH = 640;
  const fCan = document.createElement('canvas'); fCan.width = FCW; fCan.height = FCH;
  const fg = fCan.getContext('2d');
  const grad = fg.createLinearGradient(0, 0, 0, FCH);
  grad.addColorStop(0, '#eef2f7'); grad.addColorStop(0.16, '#e4e9ef'); grad.addColorStop(0.34, '#d2d9e2'); grad.addColorStop(0.62, '#bcc4cf'); grad.addColorStop(1, '#a9b2be');
  fg.fillStyle = grad; fg.fillRect(0, 0, FCW, FCH);
  { // pale festival-lights reflection band near the horizon + soft specular glow
    const g2 = fg.createLinearGradient(0, 0, 0, FCH * 0.40);
    g2.addColorStop(0, 'rgba(120,228,240,0.50)'); g2.addColorStop(0.3, 'rgba(160,234,242,0.26)'); g2.addColorStop(0.62, 'rgba(255,255,255,0.20)'); g2.addColorStop(1, 'rgba(255,255,255,0)');
    fg.fillStyle = g2; fg.fillRect(0, 0, FCW, FCH * 0.40);
    const g3 = fg.createRadialGradient(FCW * 0.56, FCH * 0.30, 10, FCW * 0.56, FCH * 0.30, FCW * 0.5);
    g3.addColorStop(0, 'rgba(255,255,255,0.30)'); g3.addColorStop(1, 'rgba(255,255,255,0)');
    fg.fillStyle = g3; fg.fillRect(0, 0, FCW, FCH);
  }
  const hx2c = (x) => ((x + HW / 2) / HW) * FCW, hz2c = (z) => ((z + HD / 2 - HCZ + HCZ) / HD) * FCH;
  { // crisp diagonal white checkered finish strip — the car physically drives across it (z ≈ 0.55, diagonal across the lane)
    fg.save();
    fg.translate(hx2c(-0.55), hz2c(0.55)); fg.rotate(-0.66);
    const cw = 24, rows = 3, cols = 16;
    fg.fillStyle = 'rgba(255,255,255,0.95)';
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) if (((r + c) & 1) === 0) fg.fillRect(c * cw - (cols * cw) / 2, (r - rows / 2) * cw, cw - 2, cw - 2);
    fg.restore();
  }
  { // feather the hero floor edges into the flat surround
    fg.globalCompositeOperation = 'destination-out';
    const f1 = fg.createLinearGradient(0, 0, FCW, 0); f1.addColorStop(0, 'rgba(0,0,0,1)'); f1.addColorStop(0.08, 'rgba(0,0,0,0)'); f1.addColorStop(0.92, 'rgba(0,0,0,0)'); f1.addColorStop(1, 'rgba(0,0,0,1)');
    fg.fillStyle = f1; fg.fillRect(0, 0, FCW, FCH);
    const f2 = fg.createLinearGradient(0, 0, 0, FCH); f2.addColorStop(0, 'rgba(0,0,0,0)'); f2.addColorStop(0.93, 'rgba(0,0,0,0)'); f2.addColorStop(1, 'rgba(0,0,0,0.9)');
    fg.fillStyle = f2; fg.fillRect(0, 0, FCW, FCH);
    fg.globalCompositeOperation = 'source-over';
  }
  const floorTex = new THREE.CanvasTexture(fCan); floorTex.colorSpace = THREE.SRGBColorSpace; floorTex.anisotropy = 4;
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(HW, HD), new THREE.MeshBasicMaterial({ map: floorTex, transparent: true, depthWrite: false, toneMapped: false }));
  floor.rotation.x = -Math.PI / 2; floor.position.set(0, 0, HCZ); floor.renderOrder = 1; s.add(floor);
  // soft floor reflection streak (bright glossy sheen under/behind the car) + moving contact shadow
  const shCan = document.createElement('canvas'); shCan.width = 128; shCan.height = 192;
  { const c = shCan.getContext('2d'); c.clearRect(0, 0, 128, 192);
    const rg = c.createRadialGradient(64, 96, 4, 64, 96, 94);
    rg.addColorStop(0, 'rgba(2,10,20,0.72)'); rg.addColorStop(0.5, 'rgba(2,10,20,0.40)'); rg.addColorStop(1, 'rgba(2,10,20,0)');
    c.save(); c.translate(64, 96); c.scale(0.72, 1); c.translate(-64, -96); c.fillStyle = rg; c.fillRect(0, 0, 128, 192); c.restore(); }
  const shTex = new THREE.CanvasTexture(shCan); shTex.colorSpace = THREE.SRGBColorSpace;
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 6.2), new THREE.MeshBasicMaterial({ map: shTex, transparent: true, depthWrite: false, toneMapped: false }));
  shadow.rotation.x = -Math.PI / 2; shadow.position.set(-1.5, 0.012, 0); shadow.renderOrder = 2; s.add(shadow);
  // crisp glossy reflection streak of the LED wall on the floor (additive, cheap)
  const glwCan = document.createElement('canvas'); glwCan.width = 64; glwCan.height = 128;
  { const c = glwCan.getContext('2d'); const lg = c.createLinearGradient(0, 0, 0, 128);
    lg.addColorStop(0, 'rgba(150,240,250,0.55)'); lg.addColorStop(0.5, 'rgba(120,220,240,0.18)'); lg.addColorStop(1, 'rgba(120,220,240,0)');
    c.fillStyle = lg; c.fillRect(0, 0, 64, 128); }
  const glwTex = new THREE.CanvasTexture(glwCan); glwTex.colorSpace = THREE.SRGBColorSpace;
  const gloss = new THREE.Mesh(new THREE.PlaneGeometry(3.0, 9.5), new THREE.MeshBasicMaterial({ map: glwTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
  gloss.rotation.x = -Math.PI / 2; gloss.position.set(-1.3, 0.008, -2.4); gloss.renderOrder = 2; s.add(gloss);
  // animated LED festival backdrop wall
  const wallCan = document.createElement('canvas'); wallCan.width = 512; wallCan.height = 150;
  const wallCtx = wallCan.getContext('2d');
  const wallTex = new THREE.CanvasTexture(wallCan); wallTex.colorSpace = THREE.SRGBColorSpace; wallTex.generateMipmaps = false; wallTex.minFilter = THREE.LinearFilter;
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(70, 20.4), new THREE.MeshBasicMaterial({ map: wallTex, toneMapped: false }));
  wall.position.set(0, 8.8, -6.4); s.add(wall);
  const trussMat = new THREE.MeshStandardMaterial({ color: 0x1a2430, roughness: 0.5, metalness: 0.5 });
  for (const sx of [-1, 1]) { const p = new THREE.Mesh(new THREE.BoxGeometry(1.0, 20, 1.4), trussMat); p.position.set(sx * 19.2, 9.2, -6.1); s.add(p); }
  abStageRes = { scene: s, cam, wallCan, wallCtx, wallTex, floor, wall, shadow, gloss };
  drawAbWall(abStageRes, 0, false);
  return abStageRes;
}
function drawAbWall(S, t, burst) {
  const ctx = S.wallCtx, W = S.wallCan.width, H = S.wallCan.height;
  const g = ctx.createLinearGradient(0, 0, W, 0);
  g.addColorStop(0, '#1278e2'); g.addColorStop(0.46, '#1faee8'); g.addColorStop(1, '#38e2c4');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  const rg = ctx.createRadialGradient(W * 0.5, H * 0.4, 10, W * 0.5, H * 0.4, W * 0.55);
  rg.addColorStop(0, 'rgba(255,255,255,0.22)'); rg.addColorStop(0.5, 'rgba(255,255,255,0.05)'); rg.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = rg; ctx.fillRect(0, 0, W, H);
  ctx.save(); ctx.globalAlpha = 0.16; ctx.fillStyle = '#ffffff';
  const sw = 46, off = (t * 26) % (sw * 2);
  for (let x = -H * 1.2 - sw * 2 + off; x < W + H; x += sw * 2) { ctx.beginPath(); ctx.moveTo(x, H); ctx.lineTo(x + H * 0.62, 0); ctx.lineTo(x + H * 0.62 + sw, 0); ctx.lineTo(x + sw, H); ctx.closePath(); ctx.fill(); }
  ctx.restore();
  // celebratory burst rays from the top-centre (soft during "완료!", bright during "{rank}위!")
  ctx.save(); ctx.globalAlpha = burst ? 0.5 : 0.14; ctx.fillStyle = '#ffffff';
  const cx = W * 0.5, cy = H * 0.34, rays = 22;
  for (let i = 0; i < rays; i++) {
    const a = (i / rays) * Math.PI * 2 + t * (burst ? 0.22 : 0.05);
    const r0 = H * 0.13, r1 = W * 0.72 + Math.sin(t * 3 + i) * 20;
    ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0); ctx.lineTo(cx + Math.cos(a - 0.022) * r1, cy + Math.sin(a - 0.022) * r1); ctx.lineTo(cx + Math.cos(a + 0.022) * r1, cy + Math.sin(a + 0.022) * r1); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
  ctx.save(); ctx.globalAlpha = 0.55; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2.4;
  for (let i = 0; i < 9; i++) {
    const yy = H * (0.16 + i * 0.075), len = 54 + (i % 3) * 16 + Math.sin(t * 4 + i) * 6;
    ctx.beginPath(); ctx.moveTo(8, yy); ctx.lineTo(8 + len, yy + 8); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(W - 8, yy); ctx.lineTo(W - 8 - len, yy + 8); ctx.stroke();
  }
  ctx.restore();
  // white equalizer wave / skyline bars along the bottom edge
  const bars = 64, bw = W / bars;
  ctx.fillStyle = '#ffffff';
  for (let i = 0; i < bars; i++) {
    const env = 0.35 + 0.65 * Math.pow(Math.abs(Math.sin(i * 0.19 + 0.8)), 0.8);
    const wob = Math.abs(Math.sin(i * 0.53 + t * 3.1) * 0.55 + Math.sin(i * 0.17 - t * 1.7) * 0.45);
    const hgt = (0.045 + 0.17 * env * (0.3 + 0.7 * wob)) * H * (burst ? 1.22 : 1.0);
    const rad = Math.min(10, bw * 0.5);
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(i * bw + 1, H - hgt, bw - 2, hgt + 12, rad); else ctx.rect(i * bw + 1, H - hgt, bw - 2, hgt + 12);
    ctx.fill();
  }
  S.wallTex.needsUpdate = true;
}
// v25 (#24283) — PRE-WARM: called once when race progress reaches ~90% so the stage canvases/textures/shader are ready BEFORE
// the finish line (0 ms hitch on crossing). Safe to call repeatedly.
function prewarmAbStage() {
  if (abStageRes || !renderer) return;
  try {
    const S = ensureAbStage();
    const c = S.cam; c.aspect = camera.aspect; c.updateProjectionMatrix();
    if (renderer.compile) { try { renderer.compile(S.scene, c); } catch (e) {} }
  } catch (e) {}
}
function startAbStage(race) {
  const S = ensureAbStage();
  race.sprintStage.on = true;
  race.sprintStage.t = 0;
  if (playerCar) { playerCar.group.visible = true; if (playerCar.group.parent !== S.scene) S.scene.add(playerCar.group); }
  const ov = document.getElementById('abStage');
  if (ov) {
    ov.classList.remove('hidden', 'burst', 'out');
    const nm = document.getElementById('abName');
    if (nm) nm.textContent = (getMyDisplayName(race) || 'DRIVER').toUpperCase();
    const wd = document.getElementById('abWord'); if (wd) { wd.textContent = '완료!'; wd.className = 'ab-word'; }
    const fd = document.getElementById('abFade'); if (fd) fd.style.opacity = '1';
  }
  if (bgm) { try { bgm.setDuck(1); bgm.setMode('finish'); } catch (e) {} }
  drawAbWall(S, 0, false);
}
function updateSprintStage(race, dt) {
  const S = race.sprintStage;
  if (!S.on) startAbStage(race);
  S.t += dt;
  if (window.__apexAbHoldT != null) S.t = Number(window.__apexAbHoldT);   // QA: pin the stage clock for deterministic beat screenshots
  const T = S.t, R3 = abStageRes; if (!R3) return;
  if (S.done) { S.wallAcc = (S.wallAcc || 0) + dt; if (S.wallAcc >= 0.06) { S.wallAcc = 0; drawAbWall(R3, T, true); } return; }
  const ov = document.getElementById('abStage');
  const fd = document.getElementById('abFade');
  // WHIP-ZOOM CUT: a snappy 0.24 s fade (not a long dip) while the camera whips in and the car keeps its momentum
  if (T < AB_STAGE.cut) { if (fd) fd.style.opacity = Math.max(0, 1 - T / AB_STAGE.cut).toFixed(3); }
  else if (fd && fd.style.opacity !== '0') fd.style.opacity = '0';
  const burst = T >= AB_STAGE.burstAt;
  // --- the car actively DRIVES FORWARD across the stage and physically crosses the diagonal checkered finish line ---
  const cz = abStageCarZ(T), cv = abStageCarV(T);
  const u = clamp(T / AB_STAGE.tstop, 0, 1);
  const ee = 1 - Math.pow(1 - u, 1.8);                  // eased sideways drift into the hero lane
  const cx = -2.05 + 1.35 * ee, cyaw = 0.16 + 0.26 * ee;
  if (playerCar) {
    const g = playerCar.group;
    g.position.set(cx, 0, cz);
    g.rotation.set(0, cyaw, 0);
    playerCar.setSteer(-clamp(0.32 * (1 - ee) * (T < 1.3 ? 1 : 0), 0, 1));
    playerCar.setBrake(T > AB_STAGE.tstop - 0.55);
    playerCar.setBoost(T < 0.42);
    playerCar.updateWheels(dt, cv);
  }
  if (R3.shadow) { R3.shadow.position.set(cx, 0.012, cz + 0.12); R3.shadow.rotation.z = -cyaw; }
  if (R3.gloss) { R3.gloss.position.set(cx + 0.1, 0.008, cz - 2.2); }
  // --- camera: WHIP-ZOOM IN (0.24 s) from a wide high frame to a tight front-3/4 tracking glide ahead of the car ---
  const ck = clamp(T / AB_STAGE.cut, 0, 1), ce = 1 - Math.pow(1 - ck, 3);
  const settle = clamp((T - 2.0) / 1.5, 0, 1);            // slow hero push-in after the car has crossed & settled
  const tx = cx + 2.65, tz = cz + 6.55 - settle * 0.55, ty = 1.20;
  const wx = cx + 5.2, wz = cz + 14.8, wy = 4.4;
  const cam = R3.cam;
  cam.aspect = camera.aspect; cam.fov = 46 - 15.5 * ce; cam.updateProjectionMatrix();
  cam.position.set(wx + (tx - wx) * ce + 0.04 * Math.sin(T * 0.8), wy + (ty - wy) * ce, wz + (tz - wz) * ce);
  cam.lookAt(cx + 0.1, 0.80, cz + 0.62);
  // typography beats: "{name} 완료!" pops right after the line is crossed (0.80 s) → bursts to "{rank}위!" at 1.55 s
  if (!S.wordIn && T >= AB_STAGE.wordAt) { S.wordIn = true; const wd = document.getElementById('abWord'); if (wd) wd.classList.add('in'); }
  if (!S.burst && burst) {
    S.burst = true;
    const wd = document.getElementById('abWord'); const rank = (race.result && race.result.rank) || 1;
    if (wd) { wd.textContent = `${rank}위!`; wd.classList.remove('in', 'pop'); void wd.offsetWidth; wd.classList.add('in', 'pop'); }
    if (ov) ov.classList.add('burst');
    if (audio && audio.vz) { try { audio.vz('prestige', 0.9); } catch (e) {} }
  }
  // LED wall refresh: fast equalizer during the whip-in, steady 12 Hz afterwards (cheap canvas upload)
  S.wallAcc = (S.wallAcc || 0) + dt;
  const wallStep = T < 0.5 ? 0.045 : 0.085;
  if (S.wallAcc >= wallStep) { S.wallAcc = 0; drawAbWall(R3, T, burst); }
  if (T >= AB_STAGE.dur) finishAbStage(race);
}
function finishAbStage(race) {
  const S = race.sprintStage; if (!S || S.done) return; S.done = true;
  const ov = document.getElementById('abStage');
  if (ov) { ov.classList.add('out'); setTimeout(() => { if (ov.classList.contains('out')) ov.classList.add('hidden'); }, 480); }
  // keep the podium stage as the live backdrop while the Victory / Rewards screen is open (static, wall still alive)
  const rEl = document.getElementById('results');
  if (rEl) { rEl.classList.remove('hidden'); setResultsStep(2); }
  window.__resultsShownAt = performance.now();
}

function updateRace(dt) {
  const race = R;
  if (!race) return;
  if (hl.active) { updateHighlightReplay(race, dt); return; }
  // v22 (#24121) — A→B sprint finish STAGE (replaces the rolling cinematic for sprint races only)
  if (race.phase === 'finished' && race.sprintStage) { updateSprintStage(race, dt); return; }
  // solo impact slow-motion (0.3s) — NEVER applied in multiplayer
  if (race.slowmo) {
    if (race.multi) race.slowmo = null;
    else { race.slowmo.t -= dt; if (race.slowmo.t <= 0) race.slowmo = null; }
  }
  const dtSim = (race.slowmo && !race.multi) ? dt * race.slowmo.scale : dt;
  const wreckedElim = (race.elimWreckT || 0) > 0;
  const cine = race.phase === 'finished' && !!race.cine;
  const noDrive = cine || wreckedElim;
  const inp = noDrive ? { steer: 0, throttle: 0, brake: 1, drift: false, boost: false } : readInput();
  let inpEff = inp;
  if (!noDrive && !qaInput) {
    // v13 arcade latches: BOOST = one-tap toggle until empty / tap again / brake · DRIFT = tap-to-engage until steer-release 0.35s / slow / boost / brake / tap again
    const rawBoost = !!inp.boost, rawDrift = !!inp.drift;
    if (inp.padBt) tapPulse.boost = true;
    if (inp.padDt) tapPulse.drift = true;
    const boostTap = (rawBoost && !driveLatch.prevBoost) || tapPulse.boost;
    const driftTap = (rawDrift && !driveLatch.prevDrift) || tapPulse.drift;
    driveLatch.prevBoost = rawBoost; driveLatch.prevDrift = rawDrift;
    tapPulse.boost = false; tapPulse.drift = false;
    const pL = race.player;
    if (race.phase === 'race') {
      if (boostTap && pL.gauge >= 0.04) driveLatch.boost = !driveLatch.boost;
      if (driveLatch.boost && (inp.brake > 0 || pL.gauge <= 0.002)) driveLatch.boost = false;
      if (driftTap) { driveLatch.drift = !driveLatch.drift; driveLatch.driftGrace = 0; }
      // v15 crisp drift exit: BOOST tap or BRAKE immediately ends drift; drifting cancels an active boost latch
      if (boostTap || inp.brake > 0) { driveLatch.drift = false; driveLatch.driftGrace = 0; }
      if (driftTap || driveLatch.drift || pL.drifting) driveLatch.boost = false;
      if (driveLatch.drift) {
        if (Math.abs(inp.steer) < 0.08) driveLatch.driftGrace += dt; else driveLatch.driftGrace = 0;
        // exits when: no steer for ~0.24s, or the car has straightened (low slip), or braked / too slow
        if (driveLatch.driftGrace > 0.24 || inp.brake > 0 || pL.kmh < 45) driveLatch.drift = false;
        else if (driveLatch.driftGrace > 0.08 && Math.abs(pL.slipAngle || 0) < 0.10 && Math.abs(inp.steer) < 0.3) driveLatch.drift = false;
      } else driveLatch.driftGrace = 0;
    } else { driveLatch.boost = false; driveLatch.drift = false; }
    inpEff = { ...inp, boost: driveLatch.boost, drift: driveLatch.drift };
    // if drift just became active, also kill the boost latch inside stepPlayer via inpEff.boost=false
    if (inpEff.drift) inpEff.boost = false;
    // ☣ infected patient gets unlimited nitro
    if (race.infection && race.infection.active && race.infection.patient === 'player') { inpEff.boost = true; race.player.gauge = 1; }
    const bEl = $('btnBoost'); if (bEl) bEl.classList.toggle('latched', driveLatch.boost);
    const dEl = document.querySelector('.tbtn.t-drift'); if (dEl) dEl.classList.toggle('latched', driveLatch.drift);
  }
  updateRaceFlow(race, dtSim);
  race._vfxInp = { throttle: inpEff.throttle || 0, brake: inpEff.brake || 0, boost: !!inpEff.boost };   // v27 VFX input snapshot

  if (cine) {
    updateCinematic(race, dtSim);
  } else if (race.phase === 'race' && !wreckedElim) {
    const pR = race.player;
    if (pR.recT > 0) {
      // v24 — off-course / wrong-way auto-recovery glide (no player input during the 0.42 s glide)
      updateRouteRecovery(race, dtSim);
    } else {
      // v29 — discipline suspension sub-steps (RALLY 3 · F1 2 · STREET 1)
      const steps = Math.max(dtSim > 0.02 ? 2 : 1, (race.vp && race.vp.substeps) || 1);
      const h = dtSim / steps;
      for (let i = 0; i < steps; i++) stepPlayer(race, h, inpEff);
      postPlayer(race, dtSim, inpEff);
      checkOffCourse(race, dtSim);
    }
  }
  updateAI(race, dtSim);
  checkNearMiss(race, dtSim);   // v29 — STREET near-miss proximity box → nitro fast charge
  if (race.multi) updateMulti(race, dtSim);
  updatePickups(race, dt);
  updateTutorialProgress(race, inpEff);
  updateTutorialCoins(race, dt);
  if (propSys) { propSys.update(dtSim); propSys.checkHit(race, dtSim); }
  updateSkid(dt);
  updateSmoke(dt);
  updateSparks(dt);
  updateCamera(race, dt);
  // v27 — tunnel eye adaptation (toneMappingExposure surge on exit, dim entry), measured at the player's s
  try {
    const trEye = race.track, pEye = race.player;
    let inTun = false;
    if (trEye && pEye) {
      const ranges = TUNNEL27[trEye.theme];
      if (ranges) {
        const sNow = trEye.sprint ? pEye.s : mod(pEye.s || 0, trEye.L);
        for (const rg of ranges) { const s0 = trEye.L * rg[0], s1 = s0 + rg[1]; if (sNow >= s0 && sNow <= s1) { inTun = true; break; } }
      }
    }
    if (race._eyePrevInTun && !inTun) race.eyeKick = 1;   // just exited the tunnel → bright flash
    race._eyePrevInTun = inTun;
    race.eyeKick = Math.max(0, (race.eyeKick || 0) - dt * 1.05);
    race._eyeInTun = inTun;
    const ek = (race.eyeKick || 0) * (race.eyeKick || 0);
    const expT = 1.17 * (inTun ? 0.80 : 1.0) * (1 + ek * 0.9);
    if (renderer) renderer.toneMappingExposure = damp(renderer.toneMappingExposure, expT, inTun ? 3.2 : 16, dt);
  } catch (e) {}
  try { if (vfx27 && race.phase !== 'intro') vfx27.update(dt, race); } catch (e) {}

  // wreck timer + respawn (real time)
  const p = race.player;
  if (p.wreckedT > 0) {
    p.wreckedT -= dt;
    if (race.wreck) race.wreck.t += dt;
    if (p.wreckedT <= 0) respawnAfterWreck(race);
  }

  // car visuals (player) — y / pitch for ramps & air time, suspension bounce on landing
  race.landFlash = Math.max(0, (race.landFlash || 0) - dt * 2.6);
  race.launchFlash = Math.max(0, (race.launchFlash || 0) - dt * 3.4);
  const trE = race.track;
  const eyP = trE && trE.elevAt ? trE.elevAt(p.s) : 0;
  const slopeP = trE && trE.hasElev ? Math.atan2(trE.elevAt(p.s + 2.5) - trE.elevAt(p.s - 2.5), 5) : 0;
  playerCar.group.position.set(p.x, eyP + p.y + Math.min(0, p.suspY * 0.5), p.z);
  playerCar.group.rotation.y = p.yaw;
  // v18 (#21631) — dynamic suspension: nose-dive under braking / drift entry, squat under boost & hard acceleration
  { const dv = (p.speed - (race._prevSpd == null ? p.speed : race._prevSpd)) / Math.max(0.001, dt); race._prevSpd = p.speed;
    const wf = race.feel ? race.feel.weight : 1;
    const pg = (race.feel && race.feel.pitchGain) || 1, rg = (race.feel && race.feel.rollGain) || 1;   // v29 — per-discipline body roll / dive (RALLY leans, F1 stays flat)
    const diveT = clamp(-dv * 0.0029, -0.024, 0.042) * wf * pg * (p.boosting && dv > 0 ? 1.25 : 1);
    race._bodyPitch = damp(race._bodyPitch || 0, diveT, 7.0, dt);
    race._bodyRoll = damp(race._bodyRoll || 0, clamp((-(p.vLat || 0) * 0.0034 - (p.steer || 0) * 0.017) * wf, -0.066 * rg, 0.066 * rg), 8, dt); }
  playerCar.group.rotation.x = -(p.pitch + slopeP) + clamp(p.suspY * 0.05, -0.2, 0.2) + (cine ? 0 : (race._bodyPitch || 0));
  playerCar.setSteer(p.steer);
  playerCar.updateWheels(dt, p.speed);
  playerCar.setBrake(cine ? false : (inp.brake > 0 || race.phase === 'finished' || (inp.throttle === 0 && p.speed > 4 && race.phase === 'race')));
  playerCar.setBoost(cine ? (race.cine.t > 0.15 && race.cine.t < 1.15) : (p.boosting && race.phase === 'race'));
  // v22 (#23782) — live nitro flame cones + ignition shockwave / spark burst
  if (playerCar.updateBoostFx) playerCar.updateBoostFx(performance.now(), (p.boosting && race.phase === 'race'), p.gauge);
  {
    const bOn = !!(p.boosting && race.phase === 'race' && !cine);
    if (bOn && !race._wasBoost) {
      race.boostPulse = 1;
      race.shake = Math.min(1, (race.shake || 0) + 0.4);
      const fxB = Math.sin(p.yaw), fzB = Math.cos(p.yaw), rxB = Math.cos(p.yaw), rzB = -Math.sin(p.yaw);
      for (let i = 0; i < 26; i++) {
        const side = i % 2 === 0 ? -1 : 1;
        spawnSpark(p.x - fxB * 2.3 + rxB * side * 0.34, 0.32 + Math.random() * 0.12, p.z - fzB * 2.3 + rzB * side * 0.34,
          -fxB * (4 + Math.random() * 7) + rxB * side * (Math.random() - 0.5) * 2.4, 0.3 + Math.random() * 1.8, -fzB * (4 + Math.random() * 7) + rzB * side * (Math.random() - 0.5) * 2.4,
          i % 3 === 0 ? 0xffffff : 0x5fd8ff, 0.22 + Math.random() * 0.25, 0.45 + Math.random() * 0.4);
      }
    }
    race._wasBoost = bOn;
    if (race.boostPulse > 0) race.boostPulse = Math.max(0, race.boostPulse - dt * 2.4);
  }
  playerCar.setDRS(p.drsActive && race.cfg.key === 'f1' && !cine);
  if (wreckedElim) {
    const k = 1 - Math.max(0, race.elimWreckT) / 1.25;
    playerCar.group.position.y += Math.sin(k * Math.PI) * 0.55;
    playerCar.group.rotation.x += Math.sin(k * 24) * 0.22;
    playerCar.group.rotation.z = Math.sin(k * 27) * 0.3 * (1 - k * 0.5);
    playerCar.group.visible = true;
  } else playerCar.group.rotation.z = (p.barrelRoll > 0 ? (p.rollAnim || 0) * Math.PI * 2 : clamp(-p.vLat * 0.006 - p.steer * 0.03, -0.08, 0.08) + (cine ? 0 : (race._bodyRoll || 0)));
  // wreck hiding + 2s invulnerability blink
  if (wreckedElim) playerCar.group.visible = true;
  else if (p.wreckedT > 0) playerCar.group.visible = false;
  else if (p.invulnT > 0 && Math.floor(performance.now() / 85) % 2 === 0 && race.camMode !== 'bumper') playerCar.group.visible = false;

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
  try { recHighlight(race, dtSim); } catch (e) {}

  // audio: class engine + skid + nitro + nearest rival proximity with stereo pan & doppler
  const skidLat = clamp((Math.abs(p.vLat) - 2.5) / 12, 0, 1) * clamp(p.speed / 20, 0, 1);
  const skidBrake = inp.brake > 0 && p.speed > 14 ? 0.5 : 0;
  audio.update({
    rpm: p.rpm,
    throttle: inp.throttle,
    skid: Math.max(skidLat, skidBrake),
    boost: p.boosting && !cine && race.phase === 'race' ? 1 : 0,
    speed: clamp(p.speed / race.cfg.phys.maxSpeed, 0, 1.2),
    gear: p.gear,
    drs: p.drsActive && !cine ? 1 : 0,
    active: cine ? true : (!state.paused && race.phase !== 'finished'),
  });
  // nearest rival (AI or multiplayer ghost)
  if (race.phase === 'race' && !cine) {
    let nr = null, nd = 1e9;
    for (const ai of race.ai) { if (ai.eliminated) continue; const d = Math.hypot(ai.x - p.x, ai.z - p.z); if (d < nd) { nd = d; nr = { x: ai.x, z: ai.z, speed: ai.speed, boost: ai.boosting, rpm: clamp(ai.speed / 60, 0.2, 1) }; } }
    for (const rem of race.remotes || []) { const d = Math.hypot(rem.x - p.x, rem.z - p.z); if (d < nd) { nd = d; nr = { x: rem.x, z: rem.z, speed: rem.speed || 0, boost: !!rem.boost, rpm: clamp((rem.speed || 0) / 60, 0.2, 1) }; } }
    if (nr) {
      const dx = nr.x - p.x, dz = nr.z - p.z;
      const rx = Math.cos(p.yaw), rz = -Math.sin(p.yaw);
      const pan = clamp((dx * rx + dz * rz) / Math.max(1.5, nd), -1, 1);
      const closing = (race._nrPrev != null) ? (race._nrPrev - nd) / Math.max(0.001, dt) : 0;
      race._nrPrev = nd;
      audio.updateRival({ active: nd < 80, rpm: nr.rpm, throttle: 1, boost: nr.boost, dist: nd, pan, doppler: 1 + clamp(closing * 0.006, -0.22, 0.22) });
    } else audio.updateRival({ active: false });
    if (bgm) bgm.setDuck(race.phase === 'race' ? (p.boosting ? 0.84 : 0.94) : 1);   // v16: race BGM louder (0.80 base), gentle duck so engine + BGM both cut through
  } else audio.updateRival({ active: false });
}

function frame(now) {
  requestAnimationFrame(frame);
  const dtRaw = (now - clockLast) / 1000;
  clockLast = now;
  const dt = clamp(isFinite(dtRaw) && dtRaw > 0 ? dtRaw : 0.016, 0.001, 0.05);
  if (state.screen === 'home' || state.screen === 'title') {
    if (showroom) { showroom.update(dt * qaSlowmo); if (!qaFreezeRender) showroom.render(); }
    adaptQuality(dt);
    drawFx(0);
  } else if (R) {
    if (!state.paused) {
      if (!qaHoldLogic) updateRace(dt);
      adaptQuality(dt);
      if (world) world.update(dt, now / 1000, camera.position);
    }
    if (!qaFreezeRender) { frameN27++;
      if (R.sprintStage && R.sprintStage.on && abStageRes && typeof abStageRes.scene !== 'undefined') { abStageRes.cam.aspect = camera.aspect; abStageRes.cam.updateProjectionMatrix(); renderer.render(abStageRes.scene, abStageRes.cam); }
      else if (post27 && post27.active && !window.__apexNoPost) {
        // v27 — planar reflection pre-pass (rain) then HDR post pipeline (bloom · ACES · radial blur · CA · speed lines)
        if (world && world.preRender) { try { world.preRender(renderer, camera); } catch (e) {} }
        const pp = (R && R.player) || {};
        const cfgP = (R && R.cfg) || { phys: { maxSpeed: 70 } };
        const sr = clamp((pp.speed || 0) / Math.max(1, (cfgP.phys && cfgP.phys.maxSpeed) || 70), 0, 1.25);
        const racing = R && R.phase === 'race';
        const boostK = (pp.boosting && racing) ? 1 : 0;
        const fxI = clamp((R && R.fxIntensity) || 0, 0, 1.5);
        const highSpd = clamp((sr - 0.78) / 0.22, 0, 1) * (racing ? 1 : 0.3);
        post27.render(scene, camera, {
          exposure: renderer.toneMappingExposure || 1.12,
          bloom: 0.5,
          threshold: 1.02,
          vignette: 0.40 + boostK * 0.07,
          ca: clamp(highSpd * 0.55 + boostK * 0.55 + fxI * 0.2, 0, 1),
          radial: clamp(highSpd * 0.55 + boostK * 0.72 + fxI * 0.14, 0, 1.15),
          speed: clamp(highSpd * 0.65 + boostK * 0.7 + fxI * 0.2, 0, 1.2),
          flash: clamp(((R && R.eyeKick) || 0), 0, 1) * 0.55,
          time: now / 1000,
        });
      }
      else renderer.render(scene, camera);
    }
    if (qaCaptureResolve) { try { const u = renderer.domElement.toDataURL('image/jpeg', 0.86); const r = qaCaptureResolve; qaCaptureResolve = null; r(u); } catch (e) { qaCaptureResolve = null; } }
    if (qaCanvasResolve) { try { const u = renderer.domElement.toDataURL('image/png'); const r = qaCanvasResolve; qaCanvasResolve = null; r(u); } catch (e) { qaCanvasResolve = null; } }
  }
  if (updateReady && now - lastBannerCheck > 350) { lastBannerCheck = now; refreshUpdateBanner(); }
}

// ---------------------------------------------------------------------------
// Portrait lock handling
// ---------------------------------------------------------------------------
// v26.2: portrait phones (≤480px wide) use the dedicated smartphone layout (no rotate lock); portrait tablets keep the lock
const rotateMq = window.matchMedia('(orientation: portrait) and (min-width: 481px) and (max-width: 820px)');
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
// v18 — showroom theme migration flag (first v18 load always lands on CINEMATIC GARAGE)
function themeMigratedV18() { try { return localStorage.getItem('apex.themeMigratedV18') === '1'; } catch (e) { return false; } }
function migrateThemeV18() { try { localStorage.setItem('apex.themeMigratedV18', '1'); localStorage.removeItem('apex.showroom.theme'); localStorage.removeItem('apex.xmas.theme'); } catch (e) {} }
function themeMigratedV19() { try { return localStorage.getItem('apex.themeMigratedV19') === '1'; } catch (e) { return false; } }
function migrateThemeV19() { try { localStorage.setItem('apex.themeMigratedV19', '1'); } catch (e) {} }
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
    if (j && Number(j.v) > APP_VERSION) {
      const target = Number(j.v);
      showUpdateBanner(target);
      // v18 — stale build (e.g. a tablet still showing an old cached copy): clear caches and reload cleanly ONCE per session,
      // never interrupting an active race.
      try {
        const k = 'apex.autoReloadV';
        const done = Number(sessionStorage.getItem(k) || 0);
        const inActiveRace = state.screen === 'race' && R && R.phase !== 'finished' && !state.paused;
        if (done < target && !inActiveRace && !updatingNow && !frontTitleOpen) {
          sessionStorage.setItem(k, String(target));
          updatingNow = true;
          try { if ('caches' in window) { const ks = await caches.keys(); await Promise.all(ks.map((c) => caches.delete(c))); } } catch (e) {}
          try { if ('serviceWorker' in navigator) { const reg = swReg || (await navigator.serviceWorker.getRegistration()); if (reg && reg.active) reg.active.postMessage({ type: 'SKIP_WAITING' }); } } catch (e) {}
          setTimeout(() => { location.href = location.pathname + '?v=' + target + location.hash; }, 80);
        }
      } catch (e) {}
      return j;
    }
  } catch (e) {}
  return null;
}
async function applyUpdate() {
  if (updatingNow) return;
  if (state.screen === 'race' && R && R.phase !== 'finished' && !state.paused) {
    showHomeToast('레이스 중에는 업데이트를 적용할 수 없어요 · 정지 메뉴나 홈에서 다시 시도하세요');
    return;
  }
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
  const cs = garage.getEquippedCosmetics();
  const grad = garage.COSMETICS.gradient.defs[cs.gradient] || garage.COSMETICS.gradient.defs.grad_none;
  const titleDef = garage.COSMETICS.title.defs[cs.title] || garage.COSMETICS.title.defs.title_rookie;
  if (nameEl) {
    nameEl.textContent = st.loggedIn ? st.nick : 'GUEST · 로그인';
    nameEl.style.backgroundImage = `linear-gradient(90deg, ${grad.from}, ${grad.to})`;
    nameEl.style.webkitBackgroundClip = 'text'; nameEl.style.backgroundClip = 'text';
    nameEl.style.color = (grad.from !== grad.to) ? 'transparent' : '';
    nameEl.style.setProperty('--grad-a', grad.from); nameEl.style.setProperty('--grad-b', grad.to);
    nameEl.style.filter = (grad.from !== grad.to) ? 'drop-shadow(0 0 6px rgba(120,200,255,0.25))' : '';
  }
  const badge = $('driverBadge');
  if (badge) { badge.title = `계정 · 클라우드 저장 · 칭호: ${titleDef.name}`; badge.dataset.title = titleDef.name; }
  const avEl = $('driverAv');
  if (avEl) { const nm = st.loggedIn ? String(st.nick || 'R').trim() : 'R'; avEl.textContent = (nm[0] || 'R').toUpperCase(); }
  const tEl = $('driverTitle');
  if (tEl) { tEl.textContent = titleDef.name; tEl.classList.remove('hidden'); }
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
    // v15 — brand-new accounts (!tutorialDone) drop straight into the playable coin tutorial race (zero menu detour)
    const tut = garage.getTutorial();
    if (!tut.completed && !tut.paid) {
      hideFrontTitle();
      setTimeout(() => { if (!frontTitleOpen && state.screen === 'home') startTutorial(); }, 180);
    } else {
      setupHome(true);
      refreshHomeCarPlate(); syncShowroomToGarage();
    }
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
  // v15 — lobby car selector (owned cars of this room's mode) + synced random map reveal
  const carSel = $('lobbyCar');
  if (carSel) {
    const mine = mp.myCarDef ? mp.myCarDef(room.mode) : null;
    const list = garage.CARS.filter((c) => c.cat === room.mode && garage.isOwned(c.id)).sort((a, b) => garage.getStats(b.id).pr - garage.getStats(a.id).pr);
    if (list.length) {
      carSel.disabled = false;
      carSel.innerHTML = list.map((c) => `<option value="${escHtml(c.id)}" ${mine && c.id === mine.id ? 'selected' : ''}>[${c.cls}] ${escHtml(c.name)} · PR ${garage.getStats(c.id).pr}</option>`).join('');
    } else {
      carSel.disabled = true;
      carSel.innerHTML = `<option value="">보유 차량 없음 · 상점에서 이 모드 차량을 구매하세요</option>`;
    }
  }
  const mapEl = $('lobbyMapName');
  if (mapEl) { const mid = mp.getLobbyMapId(); mapEl.textContent = mid && TRACK_DEFS[mid] ? TRACK_DEFS[mid].name : '🎲 랜덤 맵 · 레이스 시작 시 결정'; }
  const startBtn = $('lobbyStart');
  startBtn.classList.toggle('hidden', !isHost);
  // v20 (#22475) — SOLO-START GUARD: a friend room needs at least 2 real players before the host can start
  const canStart = players.length >= 2;
  startBtn.disabled = !canStart;
  startBtn.textContent = canStart ? '레이스 시작' : '상대 대기 중 · 최소 2명 필요';
  startBtn.classList.toggle('solo-lock', !canStart);
  $('lobbyNote').textContent = !canStart
    ? '상대 대기 중 · 최소 2명이 필요해요. 친구가 6자리 코드나 열린 방 목록으로 들어오면 시작할 수 있어요.'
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
    // v15 — account isolation: wipe previous account state, return to the main title and show the login modal
    if (R && R.multi) { try { mp.leaveRoom(); } catch (e) {} }
    cloud.logout();
    closeAccountModal();
    closeDrawers();
    if (audio) { try { audio.stopRace(); } catch (e) {} }
    setupHome(true);
    showFrontTitle();
    openLoginGate();
    showHomeToast('로그아웃했어요 · 다른 계정으로 로그인해 주세요.');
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
  if ($('btnMultiPlay')) $('btnMultiPlay').addEventListener('click', () => { audio && audio.unlock(); openMultiModal(); });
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
    const r0 = mp.getRoom(); const n0 = r0 && r0.players ? Object.values(r0.players).filter((pl) => pl && pl.pid).length : 0;
    if (n0 < 2) { setMultiMsg('lobbyMsg', '상대 대기 중 · 최소 2명이 필요해요.', true); if (r0) renderLobby(r0); return; }
    $('lobbyStart').disabled = true;
    try { await mp.startRace(); } catch (e) { setMultiMsg('lobbyMsg', e.message || '레이스를 시작하지 못했어요.', true); $('lobbyStart').disabled = false; }
  });
  // v18 — multiplayer pre-start car select → random map roulette → race
  { const mg = $('mpSelGo'); if (mg) mg.addEventListener('click', () => { if (audio) audio.unlock(); confirmMpCarSelect(false); }); }
  $('lobbyLeave').addEventListener('click', async () => {
    await mp.leaveRoom();
    multiUI.inRoom = false;
    $('multiLobby').classList.add('hidden');
    $('multiHome').classList.remove('hidden');
    openMultiModal();
  });
  $('lobbyCar') && $('lobbyCar').addEventListener('change', async (e) => {
    const ok = await mp.setRoomCar(e.target.value);
    if (ok) { if (audio && audio.ui) audio.ui('switch'); setMultiMsg('lobbyMsg', '차량 선택이 방 멤버에게 공유됐어요!'); }
    else setMultiMsg('lobbyMsg', '이 모드에서 사용할 수 없는 차량이에요.', true);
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
    admin.logActivity('mp', `방 ${code} 참가 · ${(room && room.mode ? room.mode : 'multi').toUpperCase()}`);
  } catch (e) { setMultiMsg('multiMsg', e.message || '방에 입장하지 못했어요.', true); }
}
function initMultiplayer() {
  mp.init({
    onRoom: (room) => onMultiRoomUpdate(room),
    onStart: (room) => { openMultiPreStart(room); },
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
// v11 — LIVE ONLINE players, friends & race invites
// ---------------------------------------------------------------------------
function refreshOnlineBadge(n) {
  onlineCount = n == null ? onlineCount : n;
  const el = $('onlineBadge');
  if (el) { const b = el.querySelector('b'); if (b) b.textContent = String(onlineCount); }
}
async function openOnlineModal() {
  const m = $('onlineModal'); if (!m) return;
  m.classList.remove('hidden');
  const body = $('onlineBody'); if (body) body.innerHTML = '<p class="adm-empty">접속자 불러오는 중…</p>';
  const list = await presence.fetchOnline();
  refreshOnlineBadge(list.length);
  renderOnlineList(list);
}
function closeOnlineModal() { const m = $('onlineModal'); if (m) m.classList.add('hidden'); }
function renderOnlineList(list) {
  const body = $('onlineBody'); if (!body) return;
  if (!list || !list.length) { body.innerHTML = '<p class="adm-empty">지금 접속 중인 드라이버가 없어요.</p>'; return; }
  body.innerHTML = list.map((p) => {
    const fr = presence.isFriend(p.pid);
    const titleDef = p.title && garage.COSMETICS.title.defs[p.title];
    const catInfo = garage.CATEGORY_INFO[p.mode] || garage.CATEGORY_INFO.street;
    return `<div class="on-row ${p.me ? 'me' : ''}">
      <span class="on-dot"></span>
      <span class="on-info"><b>${escHtml(p.nick)}</b><em>${titleDef ? escHtml(titleDef.name) + ' · ' : ''}${catInfo.label}${p.carName ? ' · ' + escHtml(p.carName) : ''}${p.me ? ' · 나' : ''}</em></span>
      ${p.me ? '<span class="on-me">ME</span>' : `<button class="on-btn friend ${fr ? 'on' : ''}" type="button" data-on-friend="${escHtml(p.pid)}" ${fr ? 'disabled' : ''}>${fr ? '친구 ✓' : '친구 추가'}</button><button class="on-btn invite" type="button" data-on-invite="${escHtml(p.pid)}">레이싱 신청</button>`}
    </div>`;
  }).join('');
}
async function requestRaceInvite(targetPid) {
  const p = presence.getOnline().find((x) => x.pid === targetPid); if (!p) return;
  let code = mp.getCode();
  let mode = null;
  if (!code) {
    // not in a room yet → create a private friend room in the player's current showroom category, then invite
    const cat = garage.getShowcaseDef().cat || 'street';
    try {
      const room = await mp.createRoom(cat, false);
      code = room.code; mode = room.mode;
      multiUI.inRoom = true; multiUI.open = true;
      presence.setRoomInfo(code, mode);
      admin.logActivity('mp', `비공개 방 ${code} 생성 (${String(mode || cat).toUpperCase()})`);
      showHomeToast(`비공개 방 <b>${code}</b> 생성 · <b>${escHtml(p.nick)}</b>님께 레이싱 신청을 보냈어요!`);
    } catch (e) { showHomeToast('방을 만들지 못했어요 · ' + escHtml(e && e.message ? e.message : '오류')); return; }
  } else {
    const room = mp.getRoom();
    mode = room ? room.mode : null;
  }
  await presence.sendInvite(targetPid, code, mode);
  admin.logActivity('mp', `레이싱 신청 → ${p.nick} (방 ${code})`);
  if (audio && audio.ui) audio.ui('confirm');
  showHomeToast(`<b>${escHtml(p.nick)}</b>님께 레이싱 신청 전송! 방 코드 <b>${escHtml(code)}</b>`);
  if (multiUI.inRoom && $('multi').classList.contains('hidden')) { openMultiModal(true); }
}
function onRaceInvite(inv) {
  admin.logActivity('mp', `레이싱 신청 받음 ← ${(inv && inv.fromNick) || 'RACER'} (방 ${(inv && inv.code) || '------'})`);
  // direct friend-room invite toast with accept / decline
  const el = $('inviteToast'); if (!el) return;
  el.classList.remove('hidden');
  const nm = $('inviteFrom'); if (nm) nm.textContent = inv.fromNick || 'RACER';
  const cd = $('inviteCode'); if (cd) cd.textContent = inv.code || '------';
  el.dataset.code = inv.code || ''; el.dataset.at = String(inv.at || 0);
}
async function acceptInvite(code) {
  const el = $('inviteToast'); if (el) el.classList.add('hidden');
  if (!code) return;
  try {
    await joinMultiByCode(code);
    if (multiUI.inRoom) openMultiModal(true); else openMultiModal();
  } catch (e) { showHomeToast('초대를 수락하지 못했어요 · ' + escHtml(e && e.message ? e.message : '')); }
}

// ---------------------------------------------------------------------------
// v11 — BATTLE PASS modal (Tiers 1–30, free + premium CR/GEM track)
// ---------------------------------------------------------------------------
function refreshPassBadge() {
  const st = garage.passState();
  const b = $('passBadge'); if (b) { const t = b.querySelector('b'); if (t) t.textContent = 'T' + st.tier + (st.premium ? ' ★' : ''); }
  const bs = $('passModal').classList.contains('hidden') ? null : renderPassModal;
  if (bs) bs();
}
function openPassModal() {
  const m = $('passModal'); if (!m) return;
  m.classList.remove('hidden');
  renderPassModal();
  if (audio && audio.ui) audio.ui('switch');
}
function closePassModal() { const m = $('passModal'); if (m) m.classList.add('hidden'); }
function renderPassModal() {
  const st = garage.passState();
  const wrap = $('passBody'); if (!wrap) return;
  const pct = st.maxed ? 100 : Math.round((st.inTier / st.need) * 100);
  const head = $('passHead');
  if (head) head.innerHTML = `
    <div class="psh-lv"><span>SEASON PASS · TIER</span><b>${st.tier}</b><em>/ ${garage.PASS_TIERS}</em></div>
    <div class="psh-bar"><i style="width:${pct}%"></i><span>${st.maxed ? 'MAX' : `${st.inTier} / ${st.need} XP`}</span></div>
    <div class="psh-cur"><span class="cur-chip cr slim"><i class="cc-ico">C</i><b>${garage.formatCR(garage.getCR())}</b><em>CR</em></span><span class="cur-chip gem slim"><i class="cc-ico">◆</i><b>${garage.getGEM()}</b><em>GEM</em></span></div>`;
  const buyBtn = $('passBuyPremium');
  if (buyBtn) { if (st.premium) { buyBtn.textContent = '프리미엄 패스 보유 중 ★'; buyBtn.disabled = true; buyBtn.classList.add('owned'); } else { buyBtn.innerHTML = `프리미엄 패스 구매 · <b>${garage.PASS_PREMIUM_GEM} GEM</b>`; buyBtn.disabled = false; buyBtn.classList.remove('owned'); } }
  const claimAll = $('passClaimAll');
  if (claimAll) {
    let avail = 0;
    for (let t = 1; t <= st.tier; t++) { if (!st.claimed[String(t)]) avail++; if (st.premium && !st.claimed[`${t}_prem`]) avail++; }
    claimAll.textContent = `모두 수령 (${avail})`; claimAll.disabled = avail === 0;
  }
  // tier rows (tier 30 at top → 1 at bottom, like a battle pass hero track)
  let html = '<div class="pass-tracks"><div class="pt-col tier-h"><span>TIER</span></div><div class="pt-col free"><span>FREE</span></div><div class="pt-col prem"><span>PREMIUM</span></div></div><div class="pass-rows">';
  for (let t = garage.PASS_TIERS; t >= 1; t--) {
    const r = garage.PASS_REWARDS[t - 1];
    const reached = t <= st.tier;
    const cur = t === st.tier;
    const cFree = !!st.claimed[String(t)];
    const cPrem = !!st.claimed[`${t}_prem`];
    const freeReward = r.free, premReward = r.premium;
    const freeHasCos = !!freeReward.cosmetic, premHasCos = !!premReward.cosmetic || !!premReward.car;
    html += `<div class="pass-row ${reached ? 'reached' : 'locked'} ${cur ? 'current' : ''} ${premHasCos ? 'has-prem-cos' : ''}" data-tier="${t}">
      <div class="pr-tier"><b>${t}</b><span>${cur ? 'NOW' : reached ? 'DONE' : ''}</span></div>
      <button class="pr-cell free ${cFree ? 'claimed' : ''} ${freeHasCos ? 'cos' : ''}" type="button" data-claim="${t}" data-track="free" ${reached && !cFree ? '' : 'disabled'}>${escHtml(garage.passRewardLabel(freeReward))}<em>${cFree ? '✓ 수령 완료' : reached ? '탭하여 수령' : '미도달'}</em></button>
      <button class="pr-cell prem ${cPrem ? 'claimed' : ''} ${premHasCos ? 'cos' : ''}" type="button" data-claim="${t}" data-track="prem" ${reached && st.premium && !cPrem ? '' : 'disabled'}>${escHtml(garage.passRewardLabel(premReward))}<em>${cPrem ? '✓ 수령 완료' : !st.premium ? '프리미엄 전용' : reached ? '탭하여 수령' : '미도달'}</em></button>
    </div>`;
  }
  html += '</div>';
  wrap.innerHTML = html;
  const curRow = wrap.querySelector('.pass-row.current');
  if (curRow && curRow.scrollIntoView) { try { curRow.scrollIntoView({ block: 'center' }); } catch (e) {} }
}
function passClaimClick(tier, track) {
  const res = garage.passClaim(tier, track);
  if (res.ok) {
    if (audio && audio.ui) audio.ui('buy');
    showHomeToast(`<b>TIER ${tier}</b> 보상 수령 · ${escHtml(res.label)}`);
    try { cloud.saveNow(); } catch (e) {}
    refreshCreditsUI(); refreshPassBadge();
  } else if (res.reason === 'premium') showHomeToast('프리미엄 패스 전용 보상입니다');
}

// ---------------------------------------------------------------------------
// v11 — STYLE cosmetics shop modal
// ---------------------------------------------------------------------------
const styleUI = { slot: 'title' };
function openStyleModal() {
  const m = $('styleModal'); if (!m) return;
  m.classList.remove('hidden');
  renderStyleModal();
  if (audio && audio.ui) audio.ui('switch');
}
function closeStyleModal() { const m = $('styleModal'); if (m) m.classList.add('hidden'); }
function renderStyleModal() {
  const wrap = $('styleBody'); if (!wrap) return;
  const slot = styleUI.slot;
  const eq = garage.getEquippedCosmetics();
  const tabs = $('styleTabs');
  if (tabs) tabs.innerHTML = Object.keys(garage.COSMETICS).map((k) => `<button class="sty-tab ${k === slot ? 'on' : ''}" data-sty-slot="${k}" type="button">${garage.COSMETICS[k].label}</button>`).join('') + `<button class="sty-tab ${slot === 'showroom' ? 'on' : ''}" data-sty-slot="showroom" type="button">쇼룸</button>`;
  const cur0 = $('styleCur'); if (cur0) cur0.innerHTML = `<span class="cur-chip cr slim"><i class="cc-ico">C</i><b>${garage.formatCR(garage.getCR())}</b><em>CR</em></span><span class="cur-chip gem slim"><i class="cc-ico">◆</i><b>${garage.getGEM()}</b><em>GEM</em></span>`;
  if (slot === 'showroom') {
    const curT = (showroom && showroom.getTheme) ? showroom.getTheme() : 'studio_v1';
    const list = [
      ['studio_v1', '스튜디오 V1', '블랙 타일 터널 · LED 리브', '기본'],
      // v25 (#24337) — blue_turntable re-bake still left torn room fragments → kept out of the picker (never ship a broken showroom)
      ['cinematic_garage', '시네마틱 가라지', '기둥 제거 · 앰버 조명', ''],
      ['vr_showroom', 'VR 쇼룸', '실사 GLB 갤러리', ''],
      ['white_gallery', '슬레이트 갤러리', '화이트 스튜디오', ''],
      ['neon_gallery', '네온 갤러리', '네온 라이트 게이트', ''],
      ['warm_garage', '웜 콘크리트', '월넛 · 웜 라이트', ''],
      ['neon_bunker', '웻 네온 벙커', '다크 벙커', ''],
    ];
    wrap.innerHTML = `<div class="sty-grid sty-themes">${list.map(([id, nm, sub, tag]) => `<button class="sty-item sty-theme ${curT === id ? 'on owned' : ''}" type="button" data-sty-theme="${id}">
      <span class="stt-txt"><b>${nm}</b><em>${sub}</em></span><i class="stt-tag">${curT === id ? '사용 중 ✓' : tag}</i>
    </button>`).join('')}</div>`;
    return;
  }
  const cat = garage.COSMETICS[slot];
  const cur = $('styleCur'); if (cur) cur.innerHTML = `<span class="cur-chip cr slim"><i class="cc-ico">C</i><b>${garage.formatCR(garage.getCR())}</b><em>CR</em></span><span class="cur-chip gem slim"><i class="cc-ico">◆</i><b>${garage.getGEM()}</b><em>GEM</em></span>`;
  const items = cat.order.map((k) => {
    const d = cat.defs[k];
    const owned = garage.cosmeticOwned(k);
    const equipped = eq[slot] === k;
    let preview = '';
    if (slot === 'gradient') preview = `<span class="sty-grad" style="background:linear-gradient(90deg, ${d.from}, ${d.to})">${escHtml(d.name)}</span>`;
    else if (slot === 'frame') preview = `<span class="sty-frame" style="--fc:${d.color}">${escHtml(d.name)}</span>`;
    else if (slot === 'nitro') preview = `<span class="sty-nitro" style="--nc:#${(d.hex || 0).toString(16).padStart(6, '0')}">${escHtml(d.name)}</span>`;
    else preview = `<span class="sty-crown">${escHtml(d.name)}</span>`;
    const priceTxt = owned ? '' : `${d.cur === 'GEM' ? '◆ ' : ''}${d.cur === 'GEM' ? d.price : garage.formatCR(d.price) + ' CR'}`;
    return `<button class="sty-item ${owned ? 'owned' : 'locked'} ${equipped ? 'on' : ''}" type="button" data-sty-key="${k}" data-sty-slot="${slot}">
      ${preview}<em>${equipped ? '장착 중 ✓' : owned ? '보유 · 장착' : priceTxt}</em>
    </button>`;
  }).join('');
  wrap.innerHTML = `<div class="sty-grid">${items}</div>`;
}
function stylePick(slot, key) {
  const def = garage.getCosmeticDef(slot, key); if (!def) return;
  const res = garage.buyCosmetic(slot, key);
  if (res.ok) {
    if (res.unlocked) { admin.logActivity('cosmetic', `STYLE ${def.name} 구매 (-${res.spent} ${res.cur === 'gem' ? 'GEM' : 'CR'})`); showHomeToast(`<b>${escHtml(def.name)}</b> 구매 · 장착 완료!`); if (audio && audio.ui) audio.ui('buy'); }
    else { showHomeToast(`<b>${escHtml(def.name)}</b> 장착 완료!`); if (audio && audio.ui) audio.ui('tap'); }
    try { cloud.saveNow(); } catch (e) {}
    refreshCreditsUI(); refreshDriverBadge(); refreshPassBadge();
    renderStyleModal();
    // apply live to the showroom car (nitro flame colour)
    if (showroom) { const sd = garage.getShowcaseDef(); if (sd) showroom.updateAppearance(garage.getAppearance(sd.id)); }
  } else showHomeToast(res.reason === 'gem' ? `GEM이 부족합니다 · ${res.need} GEM 더 필요` : `CR이 부족합니다 · ${garage.formatCR(res.need)} CR 더 필요`);
}

// ---------------------------------------------------------------------------
// v11 — PRE-RACE OWNED CAR SELECT (PLAY → stage → pick owned car → RACE ▶)
// ---------------------------------------------------------------------------
const preRaceUI = { stage: null, carId: null };
// v14.4 — Pre-Race mode rule popup with per-mode "다시 보지 않기" (localStorage)
const MODE_RULE_SEEN_KEY = 'apex.modeRuleSeen.v1';
const MODE_RULE_INFO = {
  classic: { title: 'CLASSIC 레이스', desc: '정해진 랩 수를 완주하는 기본 레이스 — 완주하면 스테이지 첫 클리어 보상(100% CR·GEM)을 받습니다!', points: ['정해진 랩 수를 완주하면 결승!', '★1 완주 · ★2 2위 · ★3 1위', '드리프트·부스트·점프대로 추월하고, 이미 클리어한 스테이지는 재완주 35% CR만 지급'] },
  time: { title: '⏱ TIME ATTACK', desc: '컷 타임 안에 완주해야 별을 얻는 타임 어택!', points: ['제한 없이 질주하되, 빠를수록 ★1·★2·★3 달성', '컷 타임을 넘기면 실패 (★0)', '드리프트보다 깔끔한 라인과 부스트 타이밍이 승부수!'] },
  sprint: { title: '🏁 A→B SPRINT', desc: '랩 반복 없이 A 지점에서 B 지점까지 원샷 질주!', points: ['진행률 100%(결승선)를 먼저 통과하면 결승', '랩 개념 없음 — 0% → 100% 한 번의 질주', '1위 ★3 · 2위 ★2 · 그 외 완주 ★1'] },
  elimination: { title: '🔥 최후의 승자', desc: '일정 시간마다 최하위 1대가 폭발 탈락 — 최후의 1대가 우승!', points: ['최하위가 되면 화면에 빨간 탈락 카운트다운이 표시됩니다!', '카운트다운 0초 → 그 자리에서 바로 폭발 탈락 (결과 화면이 안 열리고 차가 부서짐!)', 'AI도 탈락하며 최후의 1위만 남으면 우승!', '★1 생존 · ★2 결승 · ★3 우승'] },
  infection: { title: '☣ 감염 모드', desc: '출발 10초 후 최하위 차량이 감염됩니다 — 접촉 전염과 게이트로 시간을 연장하세요!', points: ['출발 10초 후 최하위 차량 감염 (이후 약 8초마다 재감염)', '감염되면 독성 네온 + 무한 니트로! 접촉한 상대에게 전염됩니다', '녹색 게이트를 통과하면 타이머 +3초, 타이머 0초 → 폭발 후 리스폰', '결승선을 먼저 통과하면 승리! ★1 완주 · ★2 2위 · ★3 1위'] },
  quick: { title: '⚡ 퀵 레이스 · 파밍 컵', desc: '어떤 트랙이든 보유 차량으로 반복 주행하며 CR과 튜닝 부품을 모으세요!', points: ['항상 열려 있는 반복 파밍 모드', '1위 보너스 대신 CR +25% · 튜닝 부품 드롭', '최하위 없이 완주만 하면 보상!'] },
  'daily-credit': { title: '⚡ 데일리 크레딧 런', desc: '하루 3회 한정 · CR 2배 보상 레이스!', points: ['완주 시 CR 2배 + 부품 드롭 1.5배', '하루 3회 (한국 시간 자정 초기화)', '실패해도 횟수 차감!'] },
  'daily-parts': { title: '💰 데일리 부품 컵', desc: '하루 2회 한정 · 튜닝 부품 2배 드롭 레이스!', points: ['부품 드롭 2배 + 엔진/타이어 키트 보장', '하루 2회 (한국 시간 자정 초기화)', '튜닝이 막혔다면 여기서 부품을 모으세요!'] },
};
function modeRuleSeenMap() { try { return JSON.parse(localStorage.getItem(MODE_RULE_SEEN_KEY) || '{}') || {}; } catch (e) { return {}; } }
function markModeRuleSeen(key) { try { const m = modeRuleSeenMap(); m[key] = 1; localStorage.setItem(MODE_RULE_SEEN_KEY, JSON.stringify(m)); } catch (e) {} }
function showModeRule(ruleKey, opts = {}) {
  const key = opts.seenKey || ruleKey;
  if (!opts.force && modeRuleSeenMap()[key]) { opts.onGo && opts.onGo(); return; }
  const info = MODE_RULE_INFO[ruleKey] || { title: opts.title || String(ruleKey || 'RACE'), desc: opts.desc || '레이스를 시작합니다!', points: [] };
  const m = $('modeRuleModal'); if (!m) { opts.onGo && opts.onGo(); return; }
  modeRuleUI.pending = { key, onGo: opts.onGo };
  const t = $('mrTitle'), d = $('mrDesc'), p = $('mrPoints'), k = $('mrKicker'), chk = $('mrDontShow');
  if (k) k.textContent = opts.kicker || 'MODE RULES · ' + String(key).toUpperCase();
  if (t) t.textContent = opts.title ? `${info.title} · ${opts.title}` : info.title;
  if (d) d.textContent = info.desc;
  if (p) p.innerHTML = (info.points || []).map((x) => `<li>${escHtml(x)}</li>`).join('');
  if (chk) chk.checked = false;
  m.classList.remove('hidden');
  if (audio && audio.ui) audio.ui('switch');
}
const modeRuleUI = { pending: null };
function closeModeRule() { const m = $('modeRuleModal'); if (m) m.classList.add('hidden'); modeRuleUI.pending = null; }
function openPreRace(stage) {
  if (!stage) return;
  showModeRule(stage.rule, { seenKey: 'rule:' + stage.rule, title: stage.name, onGo: () => openPreRaceNow(stage) });
}
function openPreRaceNow(stage) {
  if (!stage) return;
  const list = sortByClassThenPR(career.eligibleCarsForStage(stage));
  preRaceUI.stage = stage;
  const eq = garage.getEquippedId(stage.cat);
  const pref = list.find((c) => c.id === eq) || list.find((c) => garage.isEquipped(c.id)) || list[0] || null;
  preRaceUI.carId = pref ? pref.id : null;
  const m = $('preRaceModal'); if (!m) return;
  m.classList.remove('hidden');
  document.body.classList.add('prerace-open');
  renderPreRace();
  if (audio && audio.ui) audio.ui('switch');
  if (pref && showroom) showroom.setCar(garage.getAppearance(pref.id), { animate: true, dir: 1 });
  updateShowroomShift();
}
function closePreRace() {
  const m = $('preRaceModal'); if (m) m.classList.add('hidden');
  document.body.classList.remove('prerace-open');
  preRaceUI.stage = null; updateShowroomShift();
}
// v13 — redesigned PRE-RACE: live 3D car stays crystal-clear in the luxury garage; slim top bar + bottom owned-car dock
function renderPreRace() {
  const stage = preRaceUI.stage; if (!stage) return;
  const list = sortByClassThenPR(career.eligibleCarsForStage(stage));
  const def = list.find((c) => c.id === preRaceUI.carId) || list[0] || null;
  if (def) preRaceUI.carId = def.id;
  const rule = career.RULES[stage.rule] || { label: stage.rule, ko: stage.rule };
  const ci = garage.CLASS_INFO[stage.cls] || { label: 'CLASS ' + stage.cls, color: '#9fb0c6' };
  const cati = garage.CATEGORY_INFO[stage.cat] || { label: String(stage.cat).toUpperCase(), color: '#2ad8ff' };
  const obj = stage.rule === 'sprint' ? `A→B 스프린트 · ${(career.mapLength(stage.map) / 1000).toFixed(2)}km`
    : stage.rule === 'infection' ? '감염 모드 · 출발 10초 후 최하위 감염'
    : (stage.rule === 'knockout' || stage.rule === 'elimination') ? `${stage.koInterval}초 최후의 승자`
    : stage.rule === 'time' ? '타임 어택'
    : `${stage.laps}랩 레이스`;
  const gridTxt = stage.aiCount > 0 ? `${1 + stage.aiCount}대 그리드 · AI ${stage.aiCount}대` : '솔로 타임 어택';
  const head = $('preRaceHead');
  if (head) head.innerHTML = `
    <div class="prr-head-top"><span class="panel-kicker">PRE-RACE · CAR SELECT</span><span class="sc-rule r-${stage.rule}">${rule.label}</span></div>
    <h2 class="prr-stage">${escHtml(stage.name)}</h2>
    <div class="prr-meta">
      <span class="cls-badge c-${stage.cls}" style="--cc:${ci.color}"><em>CLASS</em><b>${stage.cls}</b></span>
      <span class="cat-pill cp-${stage.cat}" style="--catc:${cati.color}">${cati.label}</span>
      <span class="prr-map">${escHtml(career.mapName(stage.map))} · ${obj}</span>
      <span class="prr-grid">${gridTxt}</span>
      <span class="prr-reward">${garage.getStageStars(stage.id) >= 1 ? `🔁 재완주 +${garage.formatCR(Math.round(stage.reward.cr * 0.35))} CR (GEM 없음)` : `첫 클리어 ★1+ +${garage.formatCR(stage.reward.cr)} CR · +${stage.reward.gem} GEM`}</span>
      <span class="prr-rule-desc">📖 ${escHtml(rule.desc || '')}</span>
    </div>`;
  const body = $('preRaceBody');
  if (body) {
    if (!list.length) {
      body.innerHTML = `<div class="prr-empty"><b>${cati.label} · CLASS ${stage.cls} 차량이 없어요</b><span>이 스테이지에는 ${cati.label} 모드의 CLASS ${stage.cls} 차량만 출전할 수 있습니다.</span></div>`;
    } else {
      body.innerHTML = groupByClassList(list).map((g) => `
        ${stripClsHeadHTML(g.cls, `CLASS ${g.cls} 보유 ${g.items.length}대 · PR순`)}
        <div class="prr-grid">` + g.items.map((c, i) => {
        const st = garage.getStats(c.id);
        const on = c.id === preRaceUI.carId;
        const cci = garage.CLASS_INFO[c.cls] || { color: '#9fb0c6' };
        return `<button class="prr-card ${on ? 'on' : ''}" type="button" data-prerace-car="${c.id}" style="--cc:${cci.color}">
          <span class="prr-card-top"><span class="cls-badge c-${c.cls}" style="--cc:${cci.color}"><em>CLASS</em><b>${c.cls}</b></span><em class="prr-pr">PR ${st.pr}</em>${garage.isEquipped(c.id) ? '<em class="prr-eq">장착 중</em>' : ''}</span>
          <b class="prr-name">${garage.brandBadgeHTML(c.brand, 16)}${escHtml(c.name)}</b>
          <span class="prr-stats"><span class="prr-brand">${garage.brandBadgeHTML(c.brand, 18)}${escHtml(c.brand || 'VZ')}</span><span>MAX ${garage.getCarSpec(c.id).maxPr}</span></span>
          <span class="prr-bars"><i style="width:${clamp(st.ratings.topSpeed, 0, 100)}%"></i></span>
        </button>`;
      }).join('') + `</div>`).join('');
      const act = body.querySelector('.prr-card.on'); if (act && act.scrollIntoView) { try { act.scrollIntoView({ inline: 'center', block: 'nearest' }); } catch (e) {} }
    }
  }
  const det = $('preRaceDetail');
  if (det) {
    if (def) {
      const st = garage.getStats(def.id), spec = garage.getCarSpec(def.id);
      det.innerHTML = `<div class="prr-det-main"><b>${escHtml(def.name)}</b><em>${escHtml(def.tagline || '')}</em></div>
        <div class="prr-det-nums"><div><label>PR</label><b>${st.pr}</b><span>MAX ${spec.maxPr}</span></div><div><label>TOP</label><b>${spec.topKmh}<small>km/h</small></b></div><div><label>0-100</label><b>${spec.zeroTo100.toFixed(1)}<small>s</small></b></div></div>`;
    } else det.innerHTML = `<div class="prr-det-main"><b>출전 가능한 차량이 없습니다</b><em>${cati.label} 모드 · CLASS ${stage.cls} 차량이 필요합니다</em></div>`;
  }
  const raceBtn = $('preRaceGo');
  if (raceBtn) { raceBtn.disabled = !def; raceBtn.innerHTML = def ? `RACE ▶<em>${escHtml(def.name)}</em>` : 'RACE ▶ · 차량 필요'; }
  const shopBtn = $('preRaceShop');
  if (shopBtn) { shopBtn.classList.toggle('primary', !list.length); shopBtn.innerHTML = list.length ? '🛒 상점' : `해당 모드/클래스 차량 구매하기 → SHOP`; }
  const shopHint = $('preRaceShopHint');
  if (shopHint) { shopHint.style.display = list.length ? 'none' : ''; shopHint.textContent = list.length ? '' : `🔒 ${cati.label} 모드 · CLASS ${stage.cls} 차량만 출전 가능 — 상점에서 구매하세요!`; }
}
function confirmPreRace() {
  const stage = preRaceUI.stage; if (!stage) return;
  const def = garage.getCarDef(preRaceUI.carId);
  const list = career.eligibleCarsForStage(stage);
  const chosen = list.find((c) => c.id === preRaceUI.carId) || list[0] || null;
  if (!chosen || chosen.cat !== stage.cat || (stage.cls && chosen.cls !== stage.cls)) {
    if (audio && audio.ui) audio.ui('back');
    showHomeToast('해당 모드·클래스 차량만 출전할 수 있습니다 · SHOP에서 구매하세요');
    return;
  }
  if (garage.isOwned(chosen.id)) { garage.setShowcase(chosen.id); }
  closePreRace();
  startCareerStage(stage, chosen);
}
function startCareerStageWithPick(stage) { openPreRace(stage); }

// ---------------------------------------------------------------------------
// Boot
// ---------------------------------------------------------------------------
function bindUI() {
  // v13 — universal crisp UI click SFX on EVERY button / tab / mode pill / class chip / arrow / dock tile / modal control
  {
    let pendEl = null, before = -1;
    const SEL = 'button, [role="button"], .mode-card, .dl-card, .gr-card, .prr-card, .cp-arrow, .seg-btn, .st-tab, .dtab, .clsf, .gtab, .ttab, .dlc-cls, .grc-cls';
    document.addEventListener('pointerdown', () => { try { audio && audio.unlock && audio.unlock(); } catch (e) {} }, { capture: true, passive: true });
    document.addEventListener('click', (e) => {
      if (!audio) { pendEl = null; return; }
      const t = e.target && e.target.closest ? e.target.closest(SEL) : null;
      pendEl = (t && !t.disabled && !t.classList.contains('tbtn')) ? t : null;
      before = audio._uiSfx;
    }, true);
    document.addEventListener('click', () => {
      const el = pendEl; pendEl = null;
      if (!el || !audio) return;
      if (audio._uiSfx === before) {
        try { audio.unlock(); } catch (e) {}
        const cls = el.classList;
        const kind = (cls.contains('dtab') || cls.contains('st-tab') || cls.contains('gtab') || cls.contains('ttab') || cls.contains('clsf') || cls.contains('seg-btn')) ? 'switch'
          : (/close|back|cancel/i.test(el.id || '') || cls.contains('back-btn') || cls.contains('cp-arrow') && el.classList.contains('prev')) ? 'back' : 'tap';
        audio.ui(kind);
      }
    }, false);
  }
  // ---- home (3D showroom) ----
  const unlockAudio = () => { if (audio) audio.unlock(); if (bgm) bgm.unlock(); };
  const bindClick = (id, fn) => { const el = $(id); if (el) el.addEventListener('click', fn); };
  bindClick('btnPlayRace', () => { unlockAudio(); openPlayHub(); });
  // v20 PLAY HUB + Season quick-access bar + FRIENDS panel
  bindClick('playHubBack', () => { unlockAudio(); if (audio && audio.ui) audio.ui('back'); closePlayHub(); });
  bindClick('hubCareer', () => { unlockAudio(); openStageSelect(garage.getShowcaseDef().cat || 'street', 'career'); });
  bindClick('hubQuick', () => { unlockAudio(); openStageSelect(garage.getShowcaseDef().cat || 'street', 'quick'); });
  bindClick('hubMulti', () => { unlockAudio(); closePlayHub(); openMultiModal(); });
  bindClick('btnOpenFriends', () => { unlockAudio(); openFriendsModal(); });
  bindClick('friendsClose', () => { if (audio && audio.ui) audio.ui('back'); closeFriendsModal(); });
  if ($('friendsModal')) $('friendsModal').addEventListener('click', (e) => { if (e.target === $('friendsModal')) closeFriendsModal(); });
  bindClick('friendSearchBtn', () => { unlockAudio(); if (audio && audio.ui) audio.ui('tab'); friendsSearch(); });
  if ($('friendSearch')) $('friendSearch').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); friendsSearch(); } });
  if ($('friendsModal')) $('friendsModal').addEventListener('click', async (e) => {
    const acc = e.target.closest('[data-fr-accept]');
    if (acc) { unlockAudio(); acc.disabled = true; const ok = await presence.acceptFriendRequest(acc.dataset.frAccept, acc.dataset.frNick); if (audio && audio.ui) audio.ui(ok ? 'invite' : 'error'); _frSetMsg(ok ? '친구 요청을 수락했어요!' : '수락하지 못했어요.', !ok); await refreshFriends(); presence.pollFriendRequests(); return; }
    const dec = e.target.closest('[data-fr-decline]');
    if (dec) { unlockAudio(); dec.disabled = true; await presence.declineFriendRequest(dec.dataset.frDecline); _frSetMsg('친구 요청을 거절했어요.'); await refreshFriends(); presence.pollFriendRequests(); return; }
    const add = e.target.closest('[data-fr-add]');
    if (add) {
      unlockAudio(); add.disabled = true;
      const uid = cloud.getId();
      if (uid) {
        const r = await presence.sendFriendRequest(add.dataset.frAdd);
        if (r.ok) { if (audio && audio.ui) audio.ui(r.accepted ? 'invite' : 'friend'); _frSetMsg(r.accepted ? '친구가 되었어요!' : '친구 요청을 보냈어요!'); } else { if (audio && audio.ui) audio.ui('error'); _frSetMsg(r.error === 'self' ? '자기 자신은 추가할 수 없어요.' : '요청을 보내지 못했어요.', true); }
      } else {
        const pl = presence.getOnline().find((x) => x.pid === add.dataset.frPid || x.pid === add.dataset.frAdd);
        if (pl && presence.addFriend(pl)) { if (audio && audio.ui) audio.ui('confirm'); _frSetMsg('친구로 추가했어요! (게스트 목록은 이 기기에 저장돼요)'); } else _frSetMsg('추가하지 못했어요.', true);
      }
      await refreshFriends();
      friendsUI.results = friendsUI.results.map((u) => u.id === add.dataset.frAdd ? { ...u, added: true, sent: true } : u); renderFriends();
      return;
    }
    const inv = e.target.closest('[data-fr-invite]');
    if (inv) { unlockAudio(); if (inv.disabled) return; await requestRaceInvite(inv.dataset.frInvite); return; }
    const rem = e.target.closest('[data-fr-remove]');
    if (rem) {
      unlockAudio();
      const id = rem.dataset.frRemove;
      if (rem.dataset.frLocal === '1') { presence.removeFriend(id); _frSetMsg('친구를 삭제했어요.'); }
      else if (await presence.removeCloudFriend(id)) { _frSetMsg('친구를 삭제했어요.'); }
      if (audio && audio.ui) audio.ui('back');
      await refreshFriends();
      return;
    }
  });
  // Season page quick-access bar (mirrors the PLAY HUB tiles)
  if ($('stageQuickBar')) $('stageQuickBar').addEventListener('click', (e) => {
    const b = e.target.closest('[data-hub-act]'); if (!b) return;
    unlockAudio(); if (audio && audio.ui) audio.ui('tap');
    const act = b.dataset.hubAct;
    if (act === 'rank') openRankingModal();
    else if (act === 'pass') openPassModal();
    else if (act === 'style') openStyleModal();
    else if (act === 'mail') { if (!cloud.getId()) showHomeToast('로그인하면 우편함을 확인할 수 있어요.'); else { try { mail.openMailModal(); } catch (er) {} } }
    else if (act === 'driver') openAccountModal();
    else if (act === 'pad') pad.openHostModal();
    else if (act === 'friends') openFriendsModal();
  });
  bindClick('titleHome', () => { unlockAudio(); setupHome(); });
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
  // v26 — BGM now-playing bar (next · mute) + settings BGM row / beat audition
  bindClick('bgmNext', () => { unlockAudio(); if (bgm) bgm.nextTrack(); if (audio && audio.ui) audio.ui('switch'); refreshBgmUI(); });
  bindClick('bgmMute', () => { unlockAudio(); toggleMute(); refreshBgmUI(); });
  bindClick('setBgmNext', () => { unlockAudio(); if (bgm) bgm.nextTrack(); if (audio && audio.ui) audio.ui('switch'); refreshBgmUI(); });
  // v26.2 — FINISH BEAT list: tap a row to choose (persisted) · tap ▶ to audition (same seamless dual-source loop engine)
  const beatListEl = $('setBeatList');
  if (beatListEl) beatListEl.addEventListener('click', (e) => {
    const pv = e.target.closest('[data-beat-pv]');
    if (pv) {
      unlockAudio(); if (bgm && bgm.previewBeat) bgm.previewBeat(Number(pv.dataset.beatPv));
      if (audio && audio.ui) audio.ui('tap'); refreshBgmUI(); return;
    }
    const row = e.target.closest('[data-beat]');
    if (row) {
      unlockAudio(); if (bgm && bgm.setFinishBeatChoice) bgm.setFinishBeatChoice(Number(row.dataset.beat));
      if (audio && audio.ui) audio.ui('confirm'); refreshBgmUI();
    }
  });
  // v20 (#23265) — top-right green SHOP = parts & items shop; bottom-left CARS = the vehicle dealership
  bindClick('btnOpenShop', () => { unlockAudio(); openShop('parts'); });
  // v21 DEALS · WHAT'S NEW bindings
  bindClick('btnOpenDeals', () => openDealsModal());
  bindClick('dealsClose', () => closeDealsModal());
  bindClick('dealsOpenParts', () => { closeDealsModal(); openShop('parts'); });
  bindClick('dealPopupX', () => closeDealPopup(false));
  bindClick('dealPopupOpen', () => { closeDealPopup(false); openDealsModal(); });
  bindClick('whatsNewClose', () => closeWhatsNew());
  bindClick('whatsNewOk', () => closeWhatsNew());
  { const dm = $('dealsModal'); if (dm) dm.addEventListener('click', (e) => { if (e.target === dm) closeDealsModal(); }); }
  { const wn = $('whatsNewModal'); if (wn) wn.addEventListener('click', (e) => { if (e.target === wn) closeWhatsNew(); }); }
  document.addEventListener('click', (e) => {
    const cb = e.target.closest && e.target.closest('[data-deal-car]');
    if (cb) { e.preventDefault(); unlockAudio(); buyDealCar(cb.dataset.dealCar); return; }
    const pb = e.target.closest && e.target.closest('[data-deal-pack]');
    if (pb) { e.preventDefault(); unlockAudio(); buyDealPack(pb.dataset.dealPack, pb.dataset.dealPrice); return; }
  });
  bindClick('btnOpenCars', () => { unlockAudio(); openShop(garage.getShowcaseDef().cat || 'street'); });
  bindClick('btnOpenGarage', () => { unlockAudio(); openGarage(); });
  bindClick('btnOpenTuning', () => { unlockAudio(); openTuning(); });
  bindClick('homeGarage', () => { unlockAudio(); openGarage(); });
  // ---- v10.1 GARAGE overlay ----
  bindClick('garageClose', () => { unlockAudio(); if (audio && audio.ui) audio.ui('back'); closeGarage(); });
  if ($('garageView')) $('garageView').addEventListener('click', (e) => { if (e.target === $('garageView')) closeGarage(); });
  document.querySelectorAll('#garageTabs .gtab').forEach((b) => {
    b.addEventListener('click', () => {
      if (garageUI.tab === b.dataset.gtab) return;
      garageUI.tab = b.dataset.gtab; garageUI.focusId = null; unlockAudio();
      if (audio && audio.ui) audio.ui('switch');
      renderGarage(1);
    });
  });
  const gStrip = $('garageStrip');
  if (gStrip) gStrip.addEventListener('click', (e) => {
    const b = e.target.closest('[data-garage-id]'); if (!b) return;
    unlockAudio();
    const id = b.dataset.garageId; const def = garage.getCarDef(id); if (!def) return;
    const prevIdx = Math.max(0, garageList().findIndex((c) => c.id === garageUI.focusId));
    const nextIdx = Math.max(0, garageList().findIndex((c) => c.id === id));
    garageUI.focusId = id;
    if (garage.isOwned(id)) garage.setShowcase(id);
    if (audio && audio.ui) audio.ui('tap');
    renderGarage(nextIdx === prevIdx ? 0 : (nextIdx > prevIdx ? 1 : -1));
  });
  const gEquip = $('garageEquip');
  if (gEquip) gEquip.addEventListener('click', () => {
    unlockAudio();
    const def = garageFocusDef(); if (!def) return;
    if (!garage.isOwned(def.id)) { openShop(def.cat, def.id); return; }
    const res = garage.equipCar(def.id);
    if (res.ok) {
      showHomeToast(`<b>${escHtml(res.car.name)}</b> 장착 완료!`);
      if (audio && audio.lapBeep) audio.lapBeep();
      try { cloud.saveNow(); } catch (e) {}
      renderGarage(0);
    }
  });
  bindClick('garageTune', () => {
    unlockAudio();
    const def = garageFocusDef(); if (!def || !garage.isOwned(def.id)) return;
    garage.setShowcase(def.id);
    $('garageView').classList.add('hidden'); document.body.classList.remove('garage-open');
    openTuning();
  });
  bindClick('garageShop', () => { unlockAudio(); const def = garageFocusDef(); openShop(garageUI.tab, def ? def.id : null); });
  bindClick('garageRace', () => { unlockAudio(); const cat = garageUI.tab; closeGarage(); openStageSelect(cat); });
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
  document.querySelectorAll('#setCtrl .seg-btn').forEach((b) => b.addEventListener('click', () => { unlockAudio(); setCtrlMode(b.dataset.ctrl); }));
  bindClick('btnCtrlMode', () => { unlockAudio(); cycleCtrlMode(); });
  bindClick('pauseCtrl', () => { unlockAudio(); cycleCtrlMode(); updateSettingsUI(); });
  bindClick('pauseTouch', () => { touchUserToggle = wantsTouchUI() ? false : true; applyTouchUI(); });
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
  bindClick('shopBack', () => { unlockAudio(); closeShop(); });
  bindClick('shopJumpHome', () => { unlockAudio(); closeShop(); });
  bindClick('shopJumpShop', () => { unlockAudio(); if (ui.shopTab === 'parts') { ui.shopTab = 'drift'; ui.shopIndex = 0; renderShop(0); } });
  document.querySelectorAll('#shopTabs .dtab').forEach((b) => {
    b.addEventListener('click', () => {
      if (ui.shopTab === b.dataset.stab) return;
      ui.shopTab = b.dataset.stab; ui.firstCarMode = false;
      ui.shopIndex = Math.max(0, shopDefs().findIndex((c) => c.id === garage.getEquippedId(ui.shopTab)));
      if (ui.shopTab !== 'parts' && ui.shopCls !== 'ALL' && !garage.carsByCat(ui.shopTab).some((c) => c.cls === ui.shopCls)) ui.shopCls = 'ALL';
      renderShop(1);
      unlockAudio();
    });
  });
  bindClick('shopPrev', () => { unlockAudio(); shopStep(-1); });
  bindClick('shopNext', () => { unlockAudio(); shopStep(1); });
  const scf = $('shopClsFilter');
  if (scf) scf.addEventListener('click', (e) => {
    const b = e.target.closest('[data-shop-cls]'); if (!b) return;
    if (ui.shopTab === 'parts') return;
    unlockAudio(); ui.firstCarMode = false; ui.shopCls = b.dataset.shopCls; ui.shopIndex = 0;
    if (audio && audio.ui) audio.ui('switch');
    renderShop(0);
  });
  const shopInfoEl = $('shopInfo');
  if (shopInfoEl) shopInfoEl.addEventListener('click', (e) => {
    const b = e.target.closest('[data-shop-tile]'); if (!b) return;
    unlockAudio();
    const def = shopCurrentDef(); if (!def) return;
    const kind = b.dataset.shopTile;
    if (kind === 'driver') { try { openAccountModal(); } catch (er) {} return; }
    if (!garage.isOwned(def.id)) { showHomeToast('먼저 차량을 구매해 주세요'); if (audio && audio.ui) audio.ui('back'); return; }
    try { garage.setShowcase(def.id); } catch (er) {}
    openTuning(kind === 'paint' ? 'look' : 'perf');
  });
  const partsShopEl = $('partsShop');
  if (partsShopEl) partsShopEl.addEventListener('click', (e) => {
    const b = e.target.closest('[data-pack-buy]'); if (!b) return;
    unlockAudio();
    const res = garage.buyPartsPack(b.dataset.packBuy);
    if (res.ok) {
      const txt = Object.entries(res.got).map(([id, n]) => `${garage.PART_INFO[id].name} ×${n}`).join(' · ');
      showHomeToast(`<b>${res.pack.name}</b> 구매 완료! · ${txt}`);
      if (audio && audio.ui) audio.ui('buy');
      try { cloud.saveNow(); } catch (e) {}
      admin.logActivity('shop', `부품 팩 구매 ${res.pack.name} (-${garage.formatCR(res.spent)} ${res.cur})`);
      renderPartsShop(); refreshCreditsUI();
    } else {
      showHomeToast(res.reason === 'gem' ? `GEM이 부족합니다 · ${res.need} GEM 더 필요` : `CR이 부족합니다 · ${garage.formatCR(res.need)} CR 더 필요`);
      if (audio && audio.ui) audio.ui('back');
    }
  });
  const shopStripEl = $('shopStrip');
  if (shopStripEl) shopStripEl.addEventListener('click', (e) => {
    const b = e.target.closest('[data-shop-idx]'); if (!b) return;
    unlockAudio();
    const idx = Number(b.dataset.shopIdx); if (!Number.isFinite(idx)) return;
    const cur = ui.shopIndex;
    ui.shopIndex = Math.max(0, Math.min(shopDefs().length - 1, idx));
    if (audio && audio.ui) audio.ui('tap');
    renderShop(ui.shopIndex === cur ? 0 : (ui.shopIndex > cur ? 1 : -1));
  });
  $('shopAction').addEventListener('click', () => {
    unlockAudio();
    if (ui.shopTab === 'parts') return;
    const def = shopCurrentDef(); if (!def) return;
    if (garage.isOwned(def.id)) {
      const res = garage.equipCar(def.id);
      if (res.ok) {
        showHomeToast(`<b>${res.car.name}</b> 장착 완료!`);
        if (audio && audio.lapBeep) audio.lapBeep();
        try { cloud.saveNow(); } catch (e) {}
        renderShop(0);
      }
    } else {
      const wasFirstCar = ui.firstCarMode;
      const sd = shopDealPrice(def);
      const res = sd ? garage.buyCarAtPrice(def.id, sd.price) : garage.buyCar(def.id);
      if (res.ok) {
        admin.logActivity('buy', `${res.car.name} 구매 (-${garage.formatCR(res.spent)} CR)`);
        if (audio && audio.lapBeep) audio.lapBeep();
        try { cloud.saveNow(); } catch (e) {}
        ui.firstCarMode = false;
        showPurchaseReveal(res.car, { tutorial: wasFirstCar });
      } else if (res.reason === 'cr') {
        showHomeToast(`CR이 부족합니다 · ${garage.formatCR(res.need)} CR 더 필요`);
      }
    }
  });

  // ---- v10 full-screen tuning bay: preview → confirm modal → purchase ----
  bindClick('tuneClose', () => closeTuning());
  $('tuning').addEventListener('click', (e) => { if (e.target === $('tuning')) closeTuning(); });
  document.querySelectorAll('#tuneTabs .ttab').forEach((b) => {
    b.addEventListener('click', () => {
      tuneUI.tab = b.dataset.ttab; tuneUI.pending = null; unlockAudio();
      const def = garage.getShowcaseDef(); if (def) resetTunePreview();
      if (audio && audio.ui) audio.ui('switch');
      renderTuning();
    });
  });
  const tSlots = $('tuneSlots');
  if (tSlots) tSlots.addEventListener('click', (e) => {
    const b = e.target.closest('[data-tune-slot]'); if (!b || b.disabled) return;
    tuneUI.slot = b.dataset.tuneSlot; tuneUI.pending = null; unlockAudio();
    if (audio && audio.ui) audio.ui('tap');
    renderTuning();
  });
  $('tuneBody').addEventListener('click', (e) => {
    unlockAudio();
    const def = garage.getShowcaseDef(); if (!def) return;
    const openParts = e.target.closest('[data-open-parts]');
    if (openParts) { unlockAudio(); closeTuning(); openShop('parts'); return; }
    const partBtn = e.target.closest('[data-tune-part]');
    if (partBtn) { tunePickPart(def, partBtn.dataset.tunePart); return; }
    const lookBtn = e.target.closest('[data-look-slot]');
    if (lookBtn) { tunePickLook(def, lookBtn.dataset.lookSlot, lookBtn.dataset.lookKey); return; }
  });
  bindClick('tuneApply', () => { unlockAudio(); openTuneConfirm(); });
  bindClick('cfCancel', () => { closeTuneConfirm(); if (audio && audio.ui) audio.ui('back'); });
  bindClick('cfOk', () => { unlockAudio(); confirmTunePurchase(); });
  bindClick('cfParts', () => { unlockAudio(); closeTuneConfirm(); closeTuning(); openShop('parts'); });
  bindClick('tuneReset', () => { if (audio && audio.ui) audio.ui('back'); resetTunePreview(); renderTuning(); });

  // ---- credits modal ----
  bindClick('setCredits', () => { unlockAudio(); closeSettings(); renderCredits(); $('creditsModal').classList.remove('hidden'); });
  bindClick('creditsClose', () => $('creditsModal').classList.add('hidden'));
  $('creditsModal').addEventListener('click', (e) => { if (e.target === $('creditsModal')) $('creditsModal').classList.add('hidden'); });

  // ---- mode cards (div[role=button] + nested car change button) ----
  document.querySelectorAll('.mode-card').forEach((card) => {
    card.addEventListener('click', (e) => {
      const chg = e.target.closest('[data-change-car]');
      if (chg) { e.stopPropagation(); unlockAudio(); openShop(chg.dataset.changeCar); return; }
      unlockAudio();
      openStageSelect(card.dataset.mode);
    });
    card.addEventListener('keydown', (e) => {
      if (e.code === 'Enter' || e.code === 'Space') { e.preventDefault(); openStageSelect(card.dataset.mode); }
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
  bindClick('cineSettings', () => { unlockAudio(); openSettings(); });
  bindClick('resNext2', () => advanceResults());
  // v18 — highlight reel replay
  bindClick('resHighlight', () => { unlockAudio(); startHighlightReplay(); });
  bindClick('hlSkip', () => exitHighlightReplay());
  bindClick('resNextStage', () => {
    if (!R || !R.stage) return;
    const next = career.getStage(R.stage.cat, R.stage.idx + 1);
    if (!next) return;
    $('results').classList.add('hidden'); document.body.classList.remove('cine');
    if (audio) { audio.unlock(); audio.setFinishMix(false); audio.engineOn(true); } if (bgm) bgm.setMode('race');
    startCareerStage(next);
  });
  $('btnCam').addEventListener('click', () => toggleCamera());
  $('btnMute').addEventListener('click', () => toggleMute());
  $('btnPause').addEventListener('click', () => togglePause());
  const btt = $('btnTouchToggle');
  if (btt) btt.addEventListener('click', () => {
    touchUserToggle = wantsTouchUI() ? false : true;
    applyTouchUI();
  });
  // global subtle UI tap sound for buttons
  document.addEventListener('click', (e) => {
    const b = e.target.closest && e.target.closest('button');
    if (!b || b.disabled) return;
    if (audio && audio.ui && b.id !== 'btnCtrlMode' && !b.classList.contains('tbtn') && !b.classList.contains('seg-btn') && !b.classList.contains('ttab') && !b.classList.contains('dock-btn')) audio.ui('tap');
  });
  $('pauseResume').addEventListener('click', () => setPaused(false));
  $('pauseRestart').addEventListener('click', () => { if (R) { setPaused(false); resetRace(R); if (audio) { audio.unlock(); audio.setFinishMix(false); audio.engineOn(true); } if (bgm) { bgm.unlock(); bgm.setMode('race'); } applyTouchUI(); } });
  $('pauseCam').addEventListener('click', () => { toggleCamera(); });
  $('pauseMute').addEventListener('click', () => toggleMute());
  $('pauseQuit').addEventListener('click', () => { $('pause').classList.add('hidden'); if (R && R.multi) mp.leaveRoom(); audio.stopRace(); setupTitle(); });
  $('pauseHome').addEventListener('click', () => { $('pause').classList.add('hidden'); if (R && R.multi) mp.leaveRoom(); audio.stopRace(); setupHome(true); });
  // iOS Safari edge swipe-back / browser Back during a race -> pause only (never silently leave the race screen)
  window.addEventListener('popstate', () => {
    if (state.screen === 'race' && R && R.phase !== 'finished') {
      try { history.pushState({ apexRace: Date.now() }, ''); } catch (e) {}
      if (!state.paused) setPaused(true);
      showHomeToast('레이스 중에는 뒤로 나갈 수 없어요 · 정지 메뉴의 [홈으로]를 이용하세요');
    }
  });
  $('resRetry').addEventListener('click', () => {
    if (!R) return;
    $('results').classList.add('hidden');
    document.body.classList.remove('cine');
    setPaused(false);
    resetRace(R);
    state.paused = false;
    if (audio) { audio.unlock(); audio.setFinishMix(false); audio.engineOn(true); }
    if (bgm) { bgm.unlock(); bgm.setMode('race'); }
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
  if ($('resTutorialShop')) $('resTutorialShop').addEventListener('click', () => {
    unlockAudio();
    $('results').classList.add('hidden'); document.body.classList.remove('cine');
    if (audio) audio.stopRace();
    if (R && R.multi) mp.leaveRoom();
    setupHome();
    openFirstCarShop();
  });
  $('resRoom').addEventListener('click', async () => {
    if (!R || !R.multi) return;
    try { await mp.returnToLobby(); } catch (e) {}
    goToMultiLobby();
  });

  // ---- v11 PASS / STYLE / ONLINE / PRE-RACE modals ----
  bindClick('btnOpenPass', () => { unlockAudio(); openPassModal(); });
  bindClick('passClose', () => { if (audio && audio.ui) audio.ui('back'); closePassModal(); });
  if ($('passModal')) $('passModal').addEventListener('click', (e) => { if (e.target === $('passModal')) closePassModal(); });
  bindClick('passBuyPremium', () => {
    unlockAudio();
    const res = garage.passBuyPremium();
    if (res.ok) { showHomeToast('<b>프리미엄 배틀패스</b> 활성화 완료! ★'); if (audio && audio.ui) audio.ui('buy'); try { cloud.saveNow(); } catch (e) {} refreshCreditsUI(); refreshPassBadge(); }
    else showHomeToast(`GEM이 부족합니다 · ${res.need} GEM 더 필요`);
  });
  bindClick('passClaimAll', () => {
    unlockAudio();
    const got = garage.passClaimAll();
    if (got.length) { showHomeToast(`배틀패스 보상 ${got.length}개 수령 완료!`); if (audio && audio.ui) audio.ui('buy'); try { cloud.saveNow(); } catch (e) {} refreshCreditsUI(); refreshPassBadge(); }
  });
  if ($('passBody')) $('passBody').addEventListener('click', (e) => {
    const b = e.target.closest('[data-claim]'); if (!b || b.disabled) return;
    unlockAudio(); passClaimClick(Number(b.dataset.claim), b.dataset.track);
  });
  bindClick('btnOpenStyle', () => { unlockAudio(); openStyleModal(); });
  bindClick('styleClose', () => { if (audio && audio.ui) audio.ui('back'); closeStyleModal(); });
  if ($('styleModal')) $('styleModal').addEventListener('click', (e) => { if (e.target === $('styleModal')) closeStyleModal(); });
  if ($('styleTabs')) $('styleTabs').addEventListener('click', (e) => {
    const b = e.target.closest('[data-sty-slot]'); if (!b) return;
    unlockAudio(); styleUI.slot = b.dataset.stySlot; if (audio && audio.ui) audio.ui('tap'); renderStyleModal();
  });
  if ($('styleBody')) $('styleBody').addEventListener('click', (e) => {
    const th = e.target.closest('[data-sty-theme]');
    if (th) {
      unlockAudio();
      const id = th.dataset.styTheme;
      try { localStorage.setItem('apex.showroom.theme', id); localStorage.setItem('apex.themeMigratedV19', '1'); } catch (er) {}
      if (showroom && showroom.setTheme) { const t = showroom.setTheme(id); document.body.dataset.garageTheme = t; }
      if (audio && audio.ui) audio.ui('switch');
      renderStyleModal();
      return;
    }
    const b = e.target.closest('[data-sty-key]'); if (!b) return;
    unlockAudio(); stylePick(b.dataset.stySlot, b.dataset.styKey);
  });
  bindClick('onlineBadge', () => { unlockAudio(); openOnlineModal(); });
  bindClick('onlineClose', () => closeOnlineModal());
  if ($('onlineModal')) $('onlineModal').addEventListener('click', (e) => { if (e.target === $('onlineModal')) closeOnlineModal(); });
  if ($('onlineBody')) $('onlineBody').addEventListener('click', async (e) => {
    const fb = e.target.closest('[data-on-friend]');
    if (fb) {
      unlockAudio();
      const pid = fb.dataset.onFriend; const pl = presence.getOnline().find((x) => x.pid === pid);
      if (pl && presence.addFriend(pl)) { admin.logActivity('friend', `${pl.nick}님을 친구로 추가`); showHomeToast(`<b>${escHtml(pl.nick)}</b>님을 친구로 추가했어요!`); if (audio && audio.ui) audio.ui('confirm'); renderOnlineList(presence.getOnline()); }
      return;
    }
    const ib = e.target.closest('[data-on-invite]');
    if (ib) { unlockAudio(); await requestRaceInvite(ib.dataset.onInvite); return; }
  });
  bindClick('inviteAccept', () => { unlockAudio(); const el = $('inviteToast'); acceptInvite(el ? el.dataset.code : ''); });
  bindClick('inviteDecline', () => { const el = $('inviteToast'); if (el) el.classList.add('hidden'); presence.clearInvite(); });
  // v14.4 pre-race mode rule popup
  bindClick('mrCancel', () => { unlockAudio(); if (audio && audio.ui) audio.ui('back'); closeModeRule(); });
  bindClick('mrGo', () => {
    unlockAudio(); const pd = modeRuleUI.pending; const chk = $('mrDontShow');
    if (pd && chk && chk.checked) markModeRuleSeen(pd.key);
    closeModeRule();
    if (audio && audio.ui) audio.ui('start');
    if (pd && pd.onGo) pd.onGo();
  });
  if ($('modeRuleModal')) $('modeRuleModal').addEventListener('click', (e) => { if (e.target === $('modeRuleModal')) closeModeRule(); });
  // pre-race car select
  bindClick('preRaceClose', () => { if (audio && audio.ui) audio.ui('back'); const st = preRaceUI.stage; closePreRace(); if (st) career.openSeason(st.cat, st.cls); });
  if ($('preRaceModal')) $('preRaceModal').addEventListener('click', (e) => { if (e.target === $('preRaceModal')) { const st = preRaceUI.stage; closePreRace(); if (st) career.openSeason(st.cat, st.cls); } });
  if ($('preRaceBody')) $('preRaceBody').addEventListener('click', (e) => {
    const b = e.target.closest('[data-prerace-car]'); if (!b) return;
    unlockAudio(); preRaceUI.carId = b.dataset.preraceCar;
    if (audio && audio.ui) audio.ui('tap');
    renderPreRace();
    if (showroom) showroom.setCar(garage.getAppearance(preRaceUI.carId), { animate: true, dir: 1 });
  });
  bindClick('preRaceGo', () => { unlockAudio(); confirmPreRace(); });
  // v14 purchase reveal cinematic buttons
  // v17: rvDrive (바로 타기) button removed — 계속 둘러보기 (#rvBrowse) is the single reveal action
  bindClick('rvBrowse', () => {
    unlockAudio(); const tut = revealState.tutorial; const from = revealState.from;
    if (tut) {
      closePurchaseReveal(false); setupHome();
      showHomeToast('🎓 첫 차 구매 완료! 🔧 TUNE에서 튜닝 부품으로 업그레이드하고 PLAY로 레이스에 출전하세요!');
      setTimeout(() => { try { $('homeToast').classList.add('show'); } catch (e) {} }, 80);
    } else if (from === 'mail' || from === 'coupon') {
      closePurchaseReveal(false); setupHome();
      showHomeToast('🎁 새 차량이 차고에 보관되었습니다! PLAY → 모드 선택에서 바로 탈 수 있어요');
      setTimeout(() => { try { $('homeToast').classList.add('show'); } catch (e) {} }, 80);
    } else closePurchaseReveal(true);
  });
  bindClick('preRaceTune', () => {
    unlockAudio();
    const id = preRaceUI.carId; if (!id || !garage.isOwned(id)) return;
    garage.setShowcase(id);
    closePreRace();
    openTuning();
  });
  bindClick('preRaceShop', () => { unlockAudio(); const id = preRaceUI.carId; const st = preRaceUI.stage; const d = id ? garage.getCarDef(id) : null; const cat = st ? st.cat : (d ? d.cat : undefined); const cls = st ? st.cls : null; closePreRace(); ui.shopCls = cls || 'ALL'; openShop(cat, id); });
  // settings: limited Christmas garage toggle
  bindClick('setXmas', () => {
    unlockAudio();
    const cur = showroom ? showroom.getTheme() === 'christmas' : false;
    const next = !cur;
    try { localStorage.setItem('apex.xmas.theme', next ? 'on' : 'off'); } catch (e) {}
    if (showroom) showroom.setChristmas(next);
    updateSettingsUI();
    showHomeToast(next ? '🎄 크리스마스 가라지 테마 ON' : '크리스마스 테마 OFF');
  });
  // v14 settings: adaptive graphics preset + tutorial replay / skip
  document.querySelectorAll('#setGfx .seg-btn').forEach((b) => b.addEventListener('click', () => {
    unlockAudio(); setGfxMode(b.dataset.gfx); if (audio && audio.ui) audio.ui('switch');
  }));
  bindClick('setTutorial', () => {
    unlockAudio(); closeSettings();
    showHomeToast('🎓 첫 드라이빙 튜토리얼을 시작합니다!');
    setTimeout(() => startTutorial(), 60);
  });
  bindClick('setTutorialSkip', () => {
    unlockAudio(); if (!garage.ownedIds().length) { garage.grantOwnedCar(garage.STARTER_ID); try { garage.equipCar(garage.STARTER_ID); garage.setShowcase(garage.STARTER_ID); } catch (e) {} }
    garage.markTutorialCompleted(true); try { cloud.saveNow(); } catch (e) {}
    closeSettings(); updateSettingsUI();
    showHomeToast('🎓 튜토리얼을 건너뛰었어요 · 설정에서 언제든 다시 시작할 수 있어요');
  });
  const tutSkipBtn = $('tutSkip'); if (tutSkipBtn) tutSkipBtn.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); unlockAudio(); skipTutorial(); });
  // v10 full-screen stage select hookup
  career.init({
    onPreRace: (stage) => { unlockAudio(); openPreRace(stage); },
    onStart: (stage, car) => { unlockAudio(); startCareerStage(stage, car); },
    onClassEvent: (ev, car) => { unlockAudio(); startClassEvent(ev, car); },
    onFree: (cat) => { unlockAudio(); showModeRule('classic', { seenKey: 'rule:classic', title: 'FREE RUN', onGo: () => launchRace({ mode: cat, mapId: MODES[cat].map, laps: MODES[cat].laps, aiCount: MODES[cat].ai.count, rule: 'classic' }) }); },
    onQuickRace: ({ mapId, cls, car }) => { unlockAudio(); showModeRule('quick', { seenKey: 'rule:quick', onGo: () => launchQuickRace(mapId, cls, car) }); },
    onDaily: (kind, mapId) => { unlockAudio(); showModeRule(kind, { seenKey: 'rule:' + kind, onGo: () => launchDaily(kind, mapId) }); },
    onToast: (msg) => { if (audio && audio.ui) audio.ui('back'); showHomeToast(escHtml(msg)); },
    onClose: () => { refreshCreditsUI(); if (state.screen === 'race') return; setupHome(); updateShowroomShift(); },
  });
  setupSteerWheel();
  updateSettingsUI();
  applyTouchUI();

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
  // v15 — replace every raw OS emoji icon with our crisp custom motorsport SVG set (static + dynamic UI)
  try { initIconSweep(); } catch (e) { console.warn('icon sweep', e); }
  // v9 — optional APEX PAD smartphone controller mode (?pad=1&room=XXXX): skip the game/WebGL boot entirely
  if (pad.isPadMode()) { pad.bootPad(); return; }
  initGL();
  detectEnv();
  applyGfxTier();
  bindUI();
  try { bindTouchCustomizer(); } catch (e) { console.warn('touch customizer', e); }
  initMultiplayer();
  pad.initHost({ onToast: (msg) => showHomeToast(msg) });
  cloud.init({
    getRecords: () => records.data,
    applyRecords: (data) => { records.replace(data); refreshTitleRecords(); refreshHomeBest(); },
    onAdopt: () => { refreshCreditsUI(); refreshHomeCarPlate(); refreshModeCars(); syncShowroomToGarage(); showHomeToast('다른 기기에서 더 최신 기록을 불러왔어요.'); },
  });
  presence.init({
    onCount: (n) => { refreshOnlineBadge(n); if (friendsUI.open) refreshFriends(); },
    onInvite: (inv) => onRaceInvite(inv),
    onFriendRequests: (n) => refreshFriendDots(n),
  });
  cloud.subscribe(() => { refreshDriverBadge(); refreshAdminUI(); mail.onLoginChange(); try { presence.beat(); } catch (e) {} try { maybeGrantLaunchGift(); } catch (e) {} if ($('account') && !$('account').classList.contains('hidden')) renderAccountView(); if (state.screen === 'home' && !rankUI.modal) refreshHomeRank(false); });
  onResize();
  setupHome();
  // v10.1: the sleek Main Title always appears on first open (login gate, if needed, shows on top of it)
  try { maybeGrantLaunchGift(true); } catch (e) {}
  setTimeout(() => { try { if (!frontTitleOpen) showLaunchGiftToast(); } catch (e) {} }, 1400);
  try { showFrontTitle(); } catch (e) {}
  refreshDriverBadge();
  refreshPassBadge();
  refreshOnlineBadge(0);
  admin.initAdmin({ onToast: (msg) => showHomeToast(msg) });
  admin.onConfigChange((cfg) => {
    updateTicker(cfg); refreshCarNamesUI();
    // v18 — CINEMATIC GARAGE migration: a stale stored theme (remote /racing/config/garageTheme = neon_gallery etc.,
    // or a leftover local value) must NOT keep iPad users on the old showroom. On the first v18 load every user
    // lands on cinematic_garage; a theme deliberately chosen after v18 (themeMigratedV18 flag) sticks.
    // v19 — SPRINT STUDIO V1 migration: on the first v19 load every player (returning included) lands on the pillar-free
    // STUDIO V1 tunnel; a theme deliberately chosen after v19 (STYLE tab or ADMIN) sticks (localStorage apex.showroom.theme).
    {
      // v20 (#22843) — GLOBAL SHOWROOM THEME: the ADMIN choice (remote /racing/config/showroomTheme) always wins and applies
      // immediately to the live 3D scene; otherwise the local STYLE pick; otherwise the pillar-free CINEMATIC GARAGE default.
      let want = (cfg && cfg.garageTheme) ? cfg.garageTheme : null;
      if (!want) { try { want = localStorage.getItem('apex.showroom.theme'); } catch (e) {} }
      const themes = (showroom && showroom.themes) || [];
      if (!want || !themes.includes(want)) want = 'cinematic_garage';
      if (showroom && showroom.setTheme) { const t = showroom.setTheme(want); document.body.dataset.garageTheme = t; }
    }
  });
  admin.initConfig();
  mail.initMail({
    onToast: (msg) => showHomeToast(msg),
    onClaim: (m) => admin.logActivity('mailClaim', `${m.title} (+${m.cr} CR / +${m.gem} GEM)`),
    onReward: ({ newCars }) => {
      refreshCreditsUI(); refreshHomeCarPlate(); refreshModeCars(); syncShowroomToGarage();
      if (newCars && newCars.length) {
        try { mail.closeMailModal(); } catch (e) { const mm = $('mailModal'); if (mm) mm.classList.add('hidden'); }
        showPurchaseReveal(newCars[newCars.length - 1], { tutorial: false, from: 'mail' });
      }
    },
  });
  refreshAdminUI();
  // First entry: the Main Title is already on screen. Guests see the login gate on top of it;
  // a saved session restores silently underneath and stays on the title.
  const hadSession0 = !!cloud.getState().hasSession;
  cloud.autoLogin().then((st) => {
    const c = st || cloud.getState();
    refreshAdminUI(); mail.onLoginChange();
    if (c.loggedIn || c.hasSession || hadSession0) {
      if (state.screen === 'home' && !frontTitleOpen) showFrontTitle();
      // v15 — a saved brand-new account that reloaded mid-tutorial drops straight back into the tutorial race
      const tut = garage.getTutorial();
      if (c.loggedIn && !tut.completed && !tut.paid) {
        hideFrontTitle();
        setTimeout(() => { if (state.screen === 'home') startTutorial(); }, 220);
      }
      return;
    }
    setTimeout(() => {
      if (!cloud.getState().loggedIn && state.screen === 'home' && $('account').classList.contains('hidden')) {
        if (!frontTitleOpen) showFrontTitle();
        openLoginGate();
      }
    }, 420);
  }).catch(() => {
    if (state.screen === 'home' && !frontTitleOpen) showFrontTitle();
  });
  initUpdateWatcher();
  refreshHomeRank(false);
  clockLast = performance.now();
  requestAnimationFrame(frame);

  // debug/verification hook
  window.__apex = {
    screen: () => state.screen,
    gfxInfo() {
      try {
        const gl = renderer && renderer.getContext ? renderer.getContext() : null;
        const attrs = (gl && gl.getContextAttributes ? gl.getContextAttributes() : null) || window.__glAttrs || {};
        return { dpr: +dpr.toFixed(3), maxDpr, tier: gfxTier, gfxMode, cssW: window.innerWidth, cssH: window.innerHeight, canvasW: renderer.domElement.width, canvasH: renderer.domElement.height, devicePixelRatio: window.devicePixelRatio, antialias: !!attrs.antialias, anisotropy: window.__maxAniso || 1, screen: state.screen, phase: R ? R.phase : null, raceScreen: state.screen === 'race' };
      } catch (e) { return { error: String(e) }; }
    },
    getState() {
      if (state.screen === 'race' && R) {
        const p = R.player;
        return {
          screen: state.screen, mode: R.mode, phase: R.phase, paused: state.paused, autoPaused: state.autoPaused,
          countdownT: R.countdownT, lightsOn: R.lightsOn,
          camMode: R.camMode, kmh: Math.round(p.kmh), speed: p.speed, gear: p.gear, rpm: p.rpm,
          lap: R.track.sprint ? 1 : clamp((p.lapsDone || 0) + 1, 1, R.totalLaps), lapsDone: p.lapsDone || 0, lapMaxS: Math.round((p.lapMaxS || 0) * 10) / 10, sprintMaxProg: Math.round((p.sprintMaxProg || 0) * 1000) / 1000, totalDist: p.totalDist, totalLaps: R.totalLaps,
          lapTimes: R.lapTimes.slice(), raceTime: R.raceTime, rank: p.rank, totalCars: R.totalCars,
          infection: R.infection ? { active: R.infection.active, patient: R.infection.patient, timer: Math.round(R.infection.timer * 10) / 10, nextAt: R.infection.nextAt, tags: R.infection.tags, gateExtends: R.infection.gateExtends, gatesPassed: Object.keys(R.infection.gatesPassed || {}).length, gateCount: R.infection.gateCount } : null,
          tutorial: R.tut ? { coins: R.tut.coins, coinCr: R.tut.coinCr, flags: { ...R.tut.flags }, step: R.tut.step } : null,
          elimWreckT: Math.round((R.elimWreckT || 0) * 100) / 100, eliminatedPlayer: !!R.eliminatedPlayer, noCine: !!R.noCine,
          danger: { visible: !!($('elimDanger') && !$('elimDanger').classList.contains('hidden')), num: $('elimDangerNum') ? $('elimDangerNum').textContent : null, critical: !!($('elimDanger') && $('elimDanger').classList.contains('critical')) },
          earnKind: R.earningKind || null, gfxTier, gfxMode, perf: perfDbg,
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
          aiTotal: R.ai.map((a) => ({ d: a.totalDist, s: a.s, drs: a.drsActive, fin: a.finished, boost: !!a.boosting, gauge: Math.round((a.gauge || 0) * 100) / 100, knockT: Math.round((a.knockT || 0) * 100) / 100 })),
          cine: R.cine ? { t: Math.round(R.cine.t * 100) / 100, cut: R.cine.cut } : null,
          phase: R.phase, introT: Math.round((R.introT || 0) * 100) / 100, countdownT: Math.round((R.countdownT || 0) * 100) / 100,
          slowmo: R.slowmo ? { t: Math.round(R.slowmo.t * 100) / 100, scale: R.slowmo.scale } : null,
          timeUp: !!R.timeUp, pickups: pickups ? pickups.list.filter((pk) => pk.active).length : 0,
          skidAlive: (() => { let n = 0; if (skidSys) for (let i = 0; i < SKID_MAX; i++) if (skidSys.life[i] > 0) n++; return n; })(),
          knockdowns: R.knockdowns || 0, wreckedT: Math.round((R.player.wreckedT || 0) * 100) / 100, invulnT: Math.round((R.player.invulnT || 0) * 100) / 100,
          props: propSys ? { total: propSys.total, broken: propSys.brokenCount } : null, propSmashes: R.propSmashes || 0,
          sprint: !!R.track.sprint, elev: R.track.elevAt ? Math.round(R.track.elevAt(R.player.s) * 10) / 10 : 0,
          offT: Math.round((p.offT || 0) * 100) / 100, recT: Math.round((p.recT || 0) * 100) / 100,
          lightsSeen: R.lightsSeen || 0,
          multi: R.multi ? {
            code: R.multi.code, pid: R.multi.pid, startAt: R.multi.startAt, raceId: R.multi.raceId, myIdx: R.multi.myIdx, pubCount: R.multi.pubCount,
            roomState: R.multi.room ? R.multi.room.state : null,
            remotes: (R.remotes || []).map((r) => ({ pid: r.pid, name: r.name, x: Math.round(r.x * 100) / 100, z: Math.round(r.z * 100) / 100, totalDist: Math.round(r.totalDist || 0), speed: Math.round((r.speed || 0) * 10) / 10, finished: !!r.finished, kind: r.car.kind, tier: r.car.tier, bodyHex: '#' + r.car.bodyMat.color.getHexString(), driver: r.car.group.visible })),
          } : null,
          standings: R.result ? (R.result.standings || []) : null,
          rewardLines: R.result && R.result.reward ? R.result.reward.lines : null,
          carDef: R.carDef ? { id: R.carDef.id, cls: R.carDef.cls, modelKey: R.carDef.modelKey, name: R.carDef.name, cat: R.carDef.cat } : null,
          resultsOpen: !$('results').classList.contains('hidden'), resultsStep: Number($('results').dataset.step) || 0,
          multiSlowmo: !!(R.slowmo && R.multi),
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
        stageOpen: career.isOpen(), tune: () => ({ ...tuneUI, pending: tuneUI.pending ? { ...tuneUI.pending } : null }), ctrl: { ...ctrl },
        confirmOpen: !!$('confirmModal') && !$('confirmModal').classList.contains('hidden'),
        creditsOpen: !!$('creditsModal') && !$('creditsModal').classList.contains('hidden'),
        passOpen: !!$('passModal') && !$('passModal').classList.contains('hidden'),
        styleOpen: !!$('styleModal') && !$('styleModal').classList.contains('hidden'),
        onlineOpen: !!$('onlineModal') && !$('onlineModal').classList.contains('hidden'),
        preRaceOpen: !!$('preRaceModal') && !$('preRaceModal').classList.contains('hidden'),
        onlineCount, pass: garage.passState(), cosmetics: garage.getEquippedCosmetics(),
        presence: presence.getDebug(),
        gfxTier, gfxMode, perf: perfDbg,
        carDef: R ? { id: R.carDef ? R.carDef.id : null, cls: R.carDef ? R.carDef.cls : null, modelKey: R.carDef ? R.carDef.modelKey : null } : null,
      };
    },
    bgm: () => (bgm ? bgm.getDebug() : null),
    cloud: () => cloud.getState(),
    multi: () => mp.getDebug(),
    multiRooms: () => mp.listRooms(),
    setBgmMode: (m) => { if (bgm) bgm.setMode(m); return bgm ? bgm.getDebug() : null; },
    setBgmVolume: (v) => { if (bgm) bgm.setUserVolume(v); return bgm ? bgm.getDebug() : null; },
    openSettings, closeSettings,
    openAccountModal, openMultiModal, closeAccountModal, openRankingModal, closeRankingModal,
    rank: () => ({ mode: rankUI.mode, modal: rankUI.modal, count: (rankUI.list[rankUI.mode] || []).length, top: (rankUI.list[rankUI.mode] || []).slice(0, 5), at: rankUI.at[rankUI.mode] || 0 }),
    audio: () => (audio ? audio.getDebug() : null),
    update: () => ({ ready: updateReady, remoteV: latestRemoteV, appV: APP_VERSION }),
    presence: () => presence.getDebug(),
    openPassModal, closePassModal, openStyleModal, closeStyleModal, openOnlineModal, closeOnlineModal, openPreRace, closePreRace, confirmPreRace,
    pass: () => garage.passState(), cosmetics: () => garage.getEquippedCosmetics(),
    addOps: (d) => { garage.addCurrency(d); refreshCreditsUI(); refreshPassBadge(); },
    setXmasTheme: (on) => { if (showroom) { showroom.setChristmas(!!on); updateSettingsUI(); } return showroom ? showroom.getTheme() : null; },
    propInfo: () => (propSys ? { total: propSys.total, broken: propSys.brokenCount } : null),
    bgmFix: () => (bgm ? bgm.getDebug() : null),
    checkUpdate: (force) => checkForUpdate(force !== false),
    simulateUpdate: (v) => { showUpdateBanner(v); return { ready: updateReady, remoteV: latestRemoteV }; },
    startMultiRace: (room) => startMultiRace(room),
    startMode, setupTitle, setupHome, records, garage,
    career: () => career.getDebug(),
    openSeason: (cat) => career.openSeason(cat),
    closeSeason: () => career.closeSeason(),
    openStageSelect,
    careerData: () => ({ stages: career.STAGES, classEvents: career.CLASS_EVENTS }),
    startCareerStage: (stageId) => {
      const st = career.STAGE_BY_ID[stageId]; if (st) { startCareerStage(st); return true; }
      const ev = career.EVENT_BY_ID[stageId]; if (ev) { const car = career.carForClassEvent(ev); if (!car) return false; startClassEvent(ev, car); return true; }
      return false;
    },
    startClassEvent: (id) => { const ev = career.EVENT_BY_ID[id]; if (!ev) return false; const car = career.carForClassEvent(ev); if (!car) return false; startClassEvent(ev, car); return true; },
    scrollTo: (sel) => { const el = document.querySelector(sel); if (el) el.scrollIntoView({ block: 'center', inline: 'center' }); return !!el; },
    models: () => ({ count: Object.keys(MODEL_DB).length, keys: Object.keys(MODEL_DB), stats: getModelStats ? getModelStats() : null, db: MODEL_DB }),
    renderCredits, creditsCount: () => Object.keys(MODEL_DB).length,
    pad: () => pad.getDebug(),
    advanceResults: () => advanceResults(),
    setResultsStep: (n) => setResultsStep(n),
    openShop, closeShop, openTuning, closeTuning, closeDrawers, stepShowcase,
    showFrontTitle, hideFrontTitle, enterFromTitle,
    admin: () => ({ isAdmin: admin.isAdmin(), open: !!$('adminModal') && !$('adminModal').classList.contains('hidden') }),
    adminApi: admin, mailApi: mail,
    refreshConfig: () => admin.refreshConfig(),
    showroomState: () => (showroom ? showroom.getState() : null),
    showroomSet: (carId, animate) => { if (!showroom) return null; const def = garage.getCarDef(carId); if (!def) return null; showroom.setCar(garage.getAppearance(carId), { animate: animate !== false, dir: 1 }); return true; },
    showroomSetTheme: (t) => { if (!showroom || !showroom.setTheme) return null; try { localStorage.setItem('apex.showroom.theme', t); localStorage.setItem('apex.themeMigratedV18', '1'); localStorage.setItem('apex.themeMigratedV19', '1'); localStorage.setItem('apex.themeMigratedV20', '1'); } catch (e) {} const r = showroom.setTheme(t); document.body.dataset.garageTheme = r; return r; },
    showroomTheme: () => (showroom && showroom.getTheme ? showroom.getTheme() : null),
    openTouchCustomizer: () => { openTouchCustomizer(); return true; },
    openLiveTouchCustomizer: () => { openLiveTouchCustomizer(); return liveTc.active; },
    closeLiveTouchCustomizer: (save) => { closeLiveTouchCustomizer(!!save); return liveTc.active; },
    touchLayout: () => JSON.parse(JSON.stringify(touchLayout)),
    mpLobbySetCar: async (id) => mp.setRoomCar(id),
    mpLobbyCarDef: () => { const r = mp.getRoom(); const d = r ? mp.myCarDef(r.mode) : null; return d ? d.id : null; },
    showroomCar: () => (showroom && showroom.getCar ? showroom.getCar() : null),
    showroomScene: () => (showroom ? showroom.scene : null),
    showroomCamera: () => (showroom ? showroom.camera : null),
    qa: {
      freeze(on) { qaFreezeRender = !!on; return qaFreezeRender; },
      grabCanvas() { return new Promise((res) => { qaCanvasResolve = res; setTimeout(() => { if (qaCanvasResolve === res) { qaCanvasResolve = null; res(null); } }, 60000); }); },
      slowmo(k) { qaSlowmo = Math.max(0.01, Number(k) || 1); return qaSlowmo; },
      bgmAdvance() { return bgm ? bgm.qaAdvance() : null; },
      bgmEnded() { return bgm ? bgm.qaEnded() : null; },
      bgmSeekEnd(s) { return bgm ? bgm.qaSeekEnd(s === undefined ? 1.0 : Number(s)) : null; },
      bgmUnlock() { if (bgm) bgm.unlock(); return bgm ? bgm.getDebug() : null; },
      bgmForceTrack(n, kind) { return bgm ? bgm.qaForceTrack(kind || 'race', Number(n)) : null; },
      bgmBeatLoad(idx) { return bgm ? bgm.qaBeatLoad(Number(idx)) : Promise.resolve({ ok: false, error: 'no bgm' }); },
      bgmBeatPreview(idx) { return bgm ? bgm.previewBeat(Number(idx)) : null; },
      bgmBeatStop() { if (bgm) bgm.stopPreview(); return bgm ? bgm.getDebug() : null; },
      bgmBeatTap(ms, stepMs) { return bgm && bgm.qaBeatTap ? bgm.qaBeatTap(Number(ms) || 4000, Number(stepMs) || 50) : Promise.resolve({ ok: false }); },
      bgmEndCine() { return bgm ? bgm.endFinishCine() : null; },
      bgmFinishBeat(n) { return bgm ? bgm.setFinishBeatChoice(Number(n)) : null; },
      bgmFinishChoice() { return bgm && bgm.getFinishBeatChoice ? bgm.getFinishBeatChoice() : null; },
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
          if (state.paused) break;
          if (R.phase !== 'race' && !(R.phase === 'finished' && (R.cine || R.sprintStage))) break;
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
      // v29 QA hooks — deterministic physics/AI simulation
      detach(on) { qaHoldLogic = !!on; return qaHoldLogic; },
      setInput(inp) { qaInput = inp ? { steer: Number(inp.steer) || 0, throttle: inp.throttle == null ? 1 : Number(inp.throttle), brake: Number(inp.brake) || 0, drift: !!inp.drift, boost: !!inp.boost, padBt: false, padDt: false } : null; return qaInput ? { ...qaInput } : null; },
      straightS(minLen, kMax) {
        if (!R) return null; const tr = R.track, need = Math.max(30, Number(minLen) || 90), km = kMax == null ? 0.004 : Number(kMax);
        for (let s = 24; s < tr.L - need - 24; s += 6) { let ok = true; for (let d = -6; d <= need; d += 6) { if (Math.abs(tr.kappa[Math.floor(mod((s + d) / tr.ds, tr.n))] || 0) > km) { ok = false; break; } } if (ok) return s; }
        return null;
      },
      v29() {
        if (!R) return null; const vp = R.vp || null, f = R.feel || null, p = R.player;
        return {
          discipline: R.discipline || (vp && vp.discipline) || null,
          vp: vp ? { discipline: vp.discipline, grip: vp.grip, driftGrip: vp.driftGrip, peakSlip: vp.peakSlip, slideRange: vp.slideRange, downforceK: vp.downforceK, downforceExp: vp.downforceExp, downforceYawGain: vp.downforceYawGain, substeps: vp.substeps, suspTravel: vp.suspTravel, suspK: vp.suspK, suspC: vp.suspC, comFront: vp.comFront, yawInertia: vp.yawInertia, massTransfer: vp.massTransfer, counterSteerChargeMul: vp.counterSteerChargeMul, driftPenalty: vp.driftPenalty, driftYawMul: vp.driftYawMul, airBonusMul: vp.airBonusMul, airBonusCap: vp.airBonusCap, jumpMul: vp.jumpMul, nearMiss: vp.nearMiss } : null,
          feel: f ? { steerIn: f.steerIn, gripMul: f.gripMul, weight: f.weight, peakSlip: f.peakSlip, yawInertia: f.yawInertia, suspK: f.suspK, suspTravel: f.suspTravel, discipline: f.discipline } : null,
          stats: R.v29 ? { ...R.v29 } : null,
          counterSteer: !!p.counterSteer, gauge: p.gauge, speed: p.speed, kmh: p.kmh, slipAngle: p.slipAngle || 0, inAir: !!p.inAir, airTime: p.airTime, airJumps: p.airJumps || 0, y: p.y, suspY: p.suspY || 0,
          nmFlash: R.nmFlash || 0, nmLastGain: R.nmLastGain || 0,
          ai: R.ai.map((a) => ({ id: a.id, name: a.name, archetype: a.archetype, group: a.arche && a.arche.group, pace: a.arche && a.arche.pace, skill: a.skill, rubber: Math.round((a.rubber || 1) * 10000) / 10000, mistakes: a.mistakes || 0, blocks: a.blocks || 0, blockShift: a.blockShift || 0, mistakeT: Math.round((a.mistakeT || 0) * 100) / 100, blocking: !!a._blocking, lat: Math.round(a.lat * 1000) / 1000, speed: Math.round(a.speed * 10) / 10, s: Math.round(a.s * 10) / 10, totalDist: Math.round(a.totalDist * 10) / 10 })),
          feed: feedItems.map((x) => ({ text: x.text, n: x.n })),
        };
      },
      v30() {
        if (!R) return null;
        return { v30: R.v30 ? { ...R.v30 } : null, drsInFlash: R.drsInFlash || 0, nmFlash: R.nmFlash || 0,
          nmClass: (document.getElementById('nitroBar') || {}).className || '', feed: feedItems.map((x) => x.text),
          drsActive: !!R.player.drsActive, inDrs: !!(R.track && R.track.inDrs && R.track.inDrs(R.player.s)) };
      },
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
      grantCar(id) { return garage.grantOwnedCar(id); },
      addXp(n) { const r = garage.addPassXp(n); refreshPassBadge(); return r; },
      addCrGem(cr, gem) { garage.addCurrency({ cr: cr || 0, gem: gem || 0 }); refreshCreditsUI(); refreshPassBadge(); return { cr: garage.getCR(), gem: garage.getGEM() }; },
      setStars(obj) { const d = garage.getState(); d.career = d.career || { stars: {} }; d.career.stars = Object.assign({}, d.career.stars, obj || {}); garage.save(); return d.career.stars; },
      launch(o) { launchRace(o); return !!R; },
      skipCountdown() {
        if (!R) return null;
        if (R.phase === 'intro') { R.introT = INTRO_SEC; R.phase = 'countdown'; R.countdownT = 0; R.lightsOn = 0; R._cdShown = null; const ic = $('introCap'); if (ic) ic.classList.remove('show'); if (audio) audio.engineOn(true); }
        if (R.phase === 'countdown') { R.countdownT = CD_SEC + 0.05; if (audio) audio.engineOn(true); }
        return R.phase;
      },
      skipIntro() { if (R && R.phase === 'intro') { R.introT = INTRO_SEC; } return R ? R.phase : null; },
      // v18 QA hooks — quick race jump / highlight replay / multiplayer pre-start
      cdAt(t) { if (R) { R.phase = 'countdown'; R.countdownT = Math.max(0, Number(t) || 0); R.lightsOn = 0; R._cdShown = null; R._cdCamStep = -1; R._cdLookInit = -1; R._cdGoSnap = false; } return !!R; },
      hlStart() { startHighlightReplay(); return { active: hl.active, clips: hl.clips.map((c) => ({ label: c.label, cam: c.cam, t0: c.t0, t1: c.t1 })) }; },
      hlJump(i) { if (!hl.active || !hl.clips[i]) return null; hl.idx = i; hl.cur = hl.clips[i]; hl.t = hl.cur.t0 + 0.7; hl.fade = 0; hl.camInit = false; const l = $('hlLabel'); if (l) l.textContent = hl.cur.label; const c = $('hlCount'); if (c) c.textContent = `${i + 1} / ${hl.clips.length}`; return hl.cur.label; },
      hlExit() { exitHighlightReplay(); return hl.active; },
      hlState() { return { active: hl.active, idx: hl.idx, t: hl.t, clips: hl.clips.length, frames: R && R.hl ? R.hl.frames.length : 0, btn: !!($('resHighlight') && !$('resHighlight').classList.contains('hidden')) }; },
      mpPreOpen(room) { openMultiPreStart(room || { mode: 'street', code: 'QA0001', startAt: (mp.serverNow ? mp.serverNow() : Date.now()) + 60000, trackId: 'monaco' }); return mpPre.active; },
      mpPrePick(i) { const c = mpPre.list[i]; if (c) { mpPre.selId = c.id; renderMpCarSelect(); } return mpPre.selId; },
      mpPreConfirm() { if (mpPre.room) mpPre.room = { ...mpPre.room, startAt: 0 }; confirmMpCarSelect(false); return mpPre.started; },
      mpPreState() { return { active: mpPre.active, started: mpPre.started, sel: mpPre.selId, list: (mpPre.list || []).map((c) => c.id), roulette: !$('mpRoulette').classList.contains('hidden'), rouletteName: $('mpRouletteName') ? $('mpRouletteName').textContent : null, final: mpPre.finalName }; },
      mpSimRoom(room) { try { onMultiRoomUpdate(room); return true; } catch (e) { return String(e); } },
      mpLobbyMock(room) { multiUI.open = true; multiUI.inRoom = true; $('multi').classList.remove('hidden'); $('multiLobby').classList.remove('hidden'); $('multiHome').classList.add('hidden'); renderLobby(room); const b = $('lobbyStart'); return b ? { disabled: b.disabled, text: b.textContent, soloLock: b.classList.contains('solo-lock'), note: ($('lobbyNote') || {}).textContent, msg: ($('lobbyMsg') || {}).textContent } : null; },
      mpLobbyUi() { const b = $('lobbyStart'); return b ? { disabled: b.disabled, text: b.textContent, soloLock: b.classList.contains('solo-lock'), note: ($('lobbyNote') || {}).textContent, msg: ($('lobbyMsg') || {}).textContent, multiHidden: $('multi').classList.contains('hidden') } : null; },
      introTo(t) { if (R && R.phase === 'intro') { R.introT = clamp(Number(t) || 0, 0, INTRO_SEC - 0.02); } return R ? R.introT : null; },
      raceAudit() {
        if (!R) return null;
        const p = R.player, tr = R.track;
        const elevAt = (s) => ((tr.hasElev && tr.elevAt) ? tr.elevAt(s) : 0);
        return {
          carId: R.carDef && R.carDef.id, mode: R.mode, mapId: R.mapId || tr.id, totalCars: R.totalCars, aiCount: R.ai.length,
          grid: R.grid ? { lat: R.grid.lat, maxDist: R.grid.maxDist } : null,
          player: { lat: Math.round(p.lat * 100) / 100, s: Math.round(p.s * 10) / 10, totalDist: Math.round(p.totalDist * 10) / 10, times: 1 },
          ai: R.ai.map((a) => ({ name: a.name, lat: Math.round(a.lat * 100) / 100, s: Math.round(a.s * 10) / 10, totalDist: Math.round(a.totalDist * 10) / 10, aiDefId: a.car && a.car.aiDefId })),
          latch: { boost: !!driveLatch.boost, drift: !!driveLatch.drift },
          boostLatch: !!p.boostLatch, boosting: !!p.boosting, drifting: !!p.drifting, kmh: Math.round(p.kmh), gauge: Math.round(p.gauge * 1000) / 1000,
          phase: R.phase, introT: Math.round((R.introT || 0) * 100) / 100,
          camY: Math.round(camera.position.y * 100) / 100, deckY: Math.round(elevAt(p.s) * 100) / 100,
          btnLatched: { boost: !!($('btnBoost') && $('btnBoost').classList.contains('latched')), drift: !!(document.querySelector('.tbtn.t-drift') && document.querySelector('.tbtn.t-drift').classList.contains('latched')) },
          aiModels: [...new Set(R.ai.map((a) => a.car && a.car.aiDefId))],
        };
      },
      captureMap(mapId, tIntro, mode) {
        return new Promise((resolve) => {
          const mm = mode || ({ touge: 'drift', harbor: 'drift', canyon: 'street', rain: 'street', apexgp: 'f1', monaco: 'f1' }[mapId] || 'street');
          launchRace({ mode: mm, mapId, laps: 2, aiCount: 0 });
          if ($('hud')) $('hud').classList.add('hidden');
          if ($('touch')) $('touch').classList.add('hidden');
          const target = tIntro == null ? 1.15 : Number(tIntro);
          const t0 = performance.now();
          let locked = false;
          const tick = () => {
            if (R && R.phase === 'intro' && R.introT >= 0.35) {
              R.introT = target;
              if (!locked && R.introT >= target && performance.now() - t0 > 700) {
                locked = true;
                qaCaptureResolve = (url) => { if ($('hud')) $('hud').classList.remove('hidden'); setupHome(); resolve(url); };
                return; // next frame renders then resolves
              }
            }
            if (performance.now() - t0 > 14000) { if ($('hud')) $('hud').classList.remove('hidden'); resolve(null); return; }
            requestAnimationFrame(tick);
          };
          requestAnimationFrame(tick);
        });
      },
      setCtrl(m) { setCtrlMode(m, true); return ctrl.mode; },
      wheel(angle) { ctrl.wheelAngle = angle; ctrl.wheelSteer = clamp(angle / 1.35, -1, 1); if (ctrl._drawWheel) ctrl._drawWheel(); return ctrl.wheelSteer; },
      gyro(v) { ctrl.gyroReady = true; ctrl.gyroSteer = clamp(Number(v) || 0, -1, 1); return ctrl.gyroSteer; },
      wreck() { if (R && R.phase === 'race') { triggerWreck(R, 30); return true; } return false; },
      knockAi(i) { if (R && R.ai[i]) { R.ai[i].knockT = 1.05; return true; } return false; },
      setSlowmo(t) { if (R) R.slowmo = { t: Number(t) || 0.3, scale: 0.35 }; return !!R; },
      nearAi(i, dist, boost) { if (!R || !R.ai[i]) return false; const ai = R.ai[i], p = R.player; ai.x = p.x + Math.sin(p.yaw) * (dist || 6); ai.z = p.z + Math.cos(p.yaw) * (dist || 6); ai.s = mod(p.s + (dist || 6), R.track.L); ai.totalDist = p.totalDist + (dist || 6); if (boost) { ai.gauge = 1; ai.boostT = 1.2; } return true; },
      tune() { return { tab: tuneUI.tab, slot: tuneUI.slot, carId: tuneUI.carId, previewTune: tuneUI.previewTune ? { ...tuneUI.previewTune } : null, previewLook: tuneUI.previewLook ? { ...tuneUI.previewLook } : null, pending: tuneUI.pending ? { ...tuneUI.pending } : null }; },
      pickups() { return pickups ? pickups.list.map((pk) => ({ s: Math.round(pk.s), lat: Math.round(pk.lat * 100) / 100, active: pk.active, gold: pk.gold, x: pk.x, z: pk.z })) : []; },
      skid() { let alive = 0; if (skidSys) for (let i = 0; i < SKID_MAX; i++) if (skidSys.life[i] > 0) alive++; return { alive, max: SKID_MAX }; },
      callout() { const el = $('callout'); return el ? { text: el.textContent, cls: el.className, visible: el.classList.contains('show') } : null; },
      ctrl() { return { ...ctrl }; },
      rendererInfo() { return renderer ? { calls: renderer.info.render.calls, triangles: renderer.info.render.triangles } : null; },
      startWithCar(mode, carId, mapId, aiCount) {
        const def = garage.getCarDef(carId); if (!def) return false;
        launchRace({ mode, mapId: mapId || (MODES[mode] && MODES[mode].map), carDef: def, laps: 3, aiCount: aiCount == null ? 2 : aiCount });
        return true;
      },
      startSprint(mode, carId, mapId, aiCount, rule) {
        const def = garage.getCarDef(carId); if (!def) return false;
        launchRace({ mode, mapId: mapId || (MODES[mode] && MODES[mode].map), carDef: def, laps: 1, aiCount: aiCount == null ? 3 : aiCount, rule: rule || 'sprint' });
        return true;
      },
      introInfo() { return { introSec: INTRO_SEC, cdSec: CD_SEC, phase: R ? R.phase : null, introT: R ? Math.round((R.introT || 0) * 100) / 100 : null, multiCountdownSec: mp.COUNTDOWN_SEC }; },
      wheelState() {
        const c = playerCar; if (!c) return null;
        const ws = c.wheels || [];
        return {
          isGLB: !!c.isGLB, modelKey: c.modelKey || null, rigged: ws.length > 0, count: ws.length,
          frontCount: ws.filter((w) => w.isFront).length,
          spin: ws.map((w) => (w.spin ? Math.round(w.spin.rotation.x * 10000) / 10000 : null)),
          spinSum: Math.round(ws.reduce((a, w) => a + (w.spin ? w.spin.rotation.x : 0), 0) * 10000) / 10000,
          frontYaw: ws.filter((w) => w.isFront).map((w) => Math.round(((w.pivot ? w.pivot.rotation.y : 0) - (w.baseYaw || 0)) * 1000) / 1000),
          steer: c.steerAngle != null ? Math.round(c.steerAngle * 1000) / 1000 : null,
          y: c.group ? Math.round(c.group.position.y * 1000) / 1000 : null,
          x: c.group ? Math.round(c.group.position.x * 100) / 100 : null,
          z: c.group ? Math.round(c.group.position.z * 100) / 100 : null,
          groundOffset: c.groundOffset != null ? c.groundOffset : null,
        };
      },
      rigReport() { return RIG_REPORT; },
      worldInfo() {
        if (!R) return null;
        const tr = R.track; const out = { halfWidth: tr.halfWidth, L: tr.L, finishS: tr.finishS || tr.L, sprint: !!tr.sprint, mapId: R.mapId, glbRoad: !!tr.glbRoad, dioramas: [] };
        try {
          const g = (R.world && R.world.group) ? R.world.group : scene; const tmp = new THREE.Box3();
          g.traverse((o) => { if (o.name === 'coastDiorama') { tmp.setFromObject(o); out.dioramas.push({ min: tmp.min.toArray().map((v) => +v.toFixed(1)), max: tmp.max.toArray().map((v) => +v.toFixed(1)) }); } });
          let minClear = 1e9;
          for (let s = 0; s < tr.L; s += Math.max(4, tr.L / 240)) {
            const pt = tr.pointAt(s, 0, {});
            for (const d of out.dioramas) {
              const dx = Math.max(d.min[0] - pt.x, 0, pt.x - d.max[0]); const dz = Math.max(d.min[2] - pt.z, 0, pt.z - d.max[2]);
              const dist = Math.sqrt(dx * dx + dz * dz) - tr.halfWidth; if (dist < minClear) minClear = dist;
            }
          }
          out.minClear = out.dioramas.length ? +minClear.toFixed(1) : null;
          // road ribbon heights (paint / centre line / kerb) for the grounding audit
          out.ribbons = [];
          g.traverse((o) => { if (o.isMesh && o.geometry && o.geometry.attributes && o.geometry.attributes.position && /^(roadEdge|roadCtr|roadCurb|kerb|edge|ctr)/i.test(o.name || '')) { out.ribbons.push({ n: o.name, y: +o.position.y.toFixed(3) }); } });
        } catch (e) { out.err = String(e); }
        return out;
      },
      auditShowroom() { const c = showroom && showroom.getCar ? showroom.getCar() : null; if (!c) return null; try { return auditCarGeometry(c); } catch (e) { return { error: String(e && e.message ? e.message : e) }; } },
      auditRace() { if (!playerCar) return null; try { return auditCarGeometry(playerCar); } catch (e) { return { error: String(e && e.message ? e.message : e) }; } },
      setDist(d) { if (R) { const v = Number(d) || 0; R.player.totalDist = v; R.player.lapsDone = Math.floor(v / R.track.L); return R.player.totalDist; } return null; },
      tp(s, lat, speed) {
        if (!R) return null;
        const tr = R.track, p = R.player; const ss = mod(Number(s) || 0, tr.L);
        const pt = tr.pointAt(ss, lat || 0, {});
        p.x = pt.x; p.z = pt.z; p.yaw = pt.yaw; p.vx = Math.sin(pt.yaw) * (speed || 0); p.vz = Math.cos(pt.yaw) * (speed || 0);
        p.vLong = speed || 0; p.vLat = 0; p.speed = speed || 0;
        const nr = tr.nearest(p.x, p.z, null, 0, {}); p.idx = nr.idx; p.s = nr.s; p.lat = nr.lat;
        return { s: p.s, lat: p.lat };
      },
      skipTutorial() { skipTutorial(); return true; },
      launchGift() { return { deadline: garage.LAUNCH_GIFT_DEADLINE, open: garage.launchGiftWindowOpen(), claimed: garage.hasClaimedLaunchGift(), owned: garage.isOwned(garage.LAUNCH_GIFT_ID), result: garage.claimLaunchGift(), removed: garage.revokeLaunchGift() }; },
      showroomReady() { try { const c = showroom && showroom.getCar ? showroom.getCar() : null; return !!(c && c.group && c.group.visible); } catch (e) { return false; } },
      feed(text, kind) { pushFeed(String(text || 'DRIFT'), kind || 'amber', 6); return ($('hudFeed') || {}).children ? $('hudFeed').children.length : 0; },
      clearFeed() { clearFeed(); return true; },
      lapProbe(o = {}) {
        if (!R) return null;
        const tr = R.track, p = R.player;
        if (o.totalDist != null) p.totalDist = Number(o.totalDist);
        if (o.lapMaxS != null) p.lapMaxS = Number(o.lapMaxS);
        if (o.lapSectors != null) p.lapSectors = Number(o.lapSectors);
        if (o.sprintMaxProg != null) p.sprintMaxProg = Number(o.sprintMaxProg);
        if (o.lapsDone != null) p.lapsDone = Number(o.lapsDone);
        if (o.s != null) {
          const pt = tr.pointAt(Number(o.s), Number(o.lat) || 0, {}); const sp = Number(o.speed) || 38;
          p.x = pt.x; p.z = pt.z; p.yaw = pt.yaw; p.vx = Math.sin(pt.yaw) * sp; p.vz = Math.cos(pt.yaw) * sp; p.vLong = sp; p.vLat = 0; p.speed = sp;
          const nr = tr.nearest(p.x, p.z, null, 0, {}); p.idx = nr.idx; p.s = nr.s; p.lat = nr.lat;
        }
        return { lapsDone: p.lapsDone || 0, totalDist: p.totalDist, lapMaxS: p.lapMaxS || 0, lapSectors: p.lapSectors || 0, sprintMaxProg: p.sprintMaxProg || 0, s: p.s, times: R.lapTimes.length, phase: R.phase };
      },
      cineAt(t) { if (R && R.cine) { R.cine.t = Number(t) || 0; return { cut: Math.floor(R.cine.t / 2.2) }; } return null; },
      cdAt(t) { if (R) { R.phase = 'countdown'; R.countdownT = Number(t) || 0; R._cdShown = null; R._cdCamStep = -1; R._cdLookInit = -1; R._cdSnap = false; } return !!R; },
      abStageInfo() { if (!abStageRes) return null; const S = abStageRes; const fl = S.floor; let lights = 0; S.scene.traverse((o) => { if (o.isLight) lights++; }); return { lights, cam: S.cam.position.toArray().map(n=>+n.toFixed(2)), camLook: [S.cam.rotation.x, S.cam.rotation.y], floor: fl ? { vis: fl.visible, pos: fl.position.toArray(), rot: [fl.rotation.x, fl.rotation.y, fl.rotation.z], matType: fl.material.type, color: fl.material.color ? fl.material.color.getHexString() : null, hasMap: !!fl.material.map, env: !!fl.material.envMap, rough: fl.material.roughness, metal: fl.material.metalness } : null, kids: S.scene.children.map((o) => o.type + (o.geometry ? ':' + o.geometry.type : '')) }; },
      simAdapt(n = 120, dt = 0.03) { const orig = window.__apexForceAdapt; window.__apexForceAdapt = true; for (let i = 0; i < n; i++) { fpsAcc += dt; fpsFrames++; perfDbg.frames++; adaptQuality(dt); } window.__apexForceAdapt = false; return { gfxTier, gfxMode, auto: gfxAutoTier, body: document.body.className, perf: { ...perfDbg }, lowBatteryFlag, saveDataFlag }; },
      setTutCoins(n) { if (R && R.tut) { R.tut.coins = Math.max(0, Number(n) | 0); R.tut.coinCr = Math.min(10000, R.tut.coins * 200); return R.tut; } return null; },
      aiInfo() { return R ? R.ai.map((a) => ({ id: a.id, name: a.name, s: Math.round(a.s * 10) / 10, lat: Math.round(a.lat * 100) / 100, totalDist: Math.round(a.totalDist * 10) / 10, y: Math.round((a.y || 0) * 100) / 100, inAir: !!a.inAir, airJumps: a.airJumps || 0, eliminated: !!a.eliminated, wreckT: Math.round((a.wreckT || 0) * 100) / 100 })) : null; },
      variantInfo() { return aiLodPack ? { variants: aiLodPack.variants, counts: aiLodPack.variantCounts, realF1: !!aiLodPack.realF1, modelKey: aiLodPack.modelKey || null } : null; },
      tpAi(i, s, lat, speed) { if (!R || !R.ai[i]) return null; const a = R.ai[i], tr = R.track; const ss = tr.sprint ? s : mod(s, tr.L); const pt = tr.pointAt(ss, lat || 0, {}); a.x = pt.x; a.z = pt.z; a.yaw = pt.yaw; a.s = tr.sprint ? ss : tr.nearest(pt.x, pt.z, null, 0, {}).s; a.lat = lat || 0; a.totalDist = s; a.speed = speed || 0; return { s: a.s, lat: a.lat }; },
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
    openFirstCarShop, closePurchaseReveal, startTutorial, skipTutorial, setGfxMode, showPurchaseReveal,
    showroomSetMode: (m) => { if (showroom && showroom.setSceneMode) showroom.setSceneMode(m); return true; },
    audio: () => (audio ? audio.getDebug() : null),
    info: () => (renderer ? { calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, geometries: renderer.info.memory.geometries, textures: renderer.info.memory.textures } : null),
    gfx27: () => ({
      post: post27 ? post27.getDebug() : null, vfx: vfx27 ? vfx27.getDebug() : null,
      world27: (world && world.getV27) ? world.getV27() : null,
      exposure: renderer ? +renderer.toneMappingExposure.toFixed(3) : null, fov: camera ? +camera.fov.toFixed(1) : null,
      trauma: R ? +(R.trauma || 0).toFixed(3) : 0, eyeKick: R ? +(R.eyeKick || 0).toFixed(2) : 0, inTunnel: !!(R && R._eyeInTun),
      frames: frameN27, ctxLost: !!window.__ctxLost,
    }),
    postOff: (on) => { window.__apexNoPost = !!on; return !!window.__apexNoPost; },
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
