// Procedural high-detail curved car models (F1 open-wheel / drift coupe / street GT coupe)
// 100% code-generated with Three.js r160: custom lofted hulls, ExtrudeGeometry + bevels,
// LatheGeometry tyres, TubeGeometry halos/flares, CatmullRomCurve3 + MeshPhysicalMaterial
// clearcoat paint and a light procedural PMREM studio environment for reflections.
import * as THREE from '../vendor/three.module.min.js';
import { mergeGeometries } from '../vendor/utils/BufferGeometryUtils.js';
import { createGLBCar, initModels, setModelEnvMap, loadGLTFModel, pinGLTF, unpinGLTF } from './models.js?v=23';
import { MODEL_DB } from './modeldb.js?v=23';

let shared = null;
let savedRenderer = null;

// Called once from game.js initGL() so the shared PMREM reflection map can be built.
export function initCarEnvironment(renderer) {
  savedRenderer = renderer || savedRenderer;
  const sh = getShared();
  if (savedRenderer && !sh.envMap) buildEnvMap(savedRenderer, sh);
  try { initModels(renderer, sh.envMap); setModelEnvMap(sh.envMap); } catch (e) {}
}

// Shared studio PMREM reflection map (reused by the 3D showroom floor/walls).
export function getCarEnvMap() {
  const sh = getShared();
  if (savedRenderer && !sh.envMap) buildEnvMap(savedRenderer, sh);
  return sh.envMap;
}

const WHEEL_STYLE_IDS = ['5spoke', '6spoke', '7spoke', '8spoke', '10spoke', 'yspoke', 'turbine', 'aerodisc', 'deepdish', 'starforged'];
function normWheelStyle(styleId) {
  if (styleId === 'mesh') return 'yspoke';
  return WHEEL_STYLE_IDS.includes(styleId) ? styleId : '5spoke';
}

// Wrap a list of absolute-space body parts in a group scaled vertically about baseY (wing/spoiler variants).
// worldY = baseY + factor * (partY - baseY)  ->  group.position.y = baseY * (1 - factor), scale.y = factor.
// (Earlier versions subtracted baseY from both the geometry and the mesh position, which dropped coupe wings
// and endplates ~0.8 m down onto the rear bumper / floor — the v5 screenshot bug.)
function scaleGroupY(list, baseY, factor) {
  const g = new THREE.Group();
  g.position.y = baseY * (1 - factor);
  g.scale.y = factor;
  for (const m of list) g.add(m);
  return g;
}

function buildEnvMap(renderer, sh) {
  try {
    const c = document.createElement('canvas');
    c.width = 512; c.height = 256;
    const ctx = c.getContext('2d');
    // v10 dark-studio softbox equirect: deep charcoal room, crisp white overhead softboxes, cool/warm rim strips
    const g = ctx.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0.00, '#0b0f16');
    g.addColorStop(0.30, '#141a24');
    g.addColorStop(0.46, '#2a3342');
    g.addColorStop(0.51, '#3a4658');
    g.addColorStop(0.56, '#12161e');
    g.addColorStop(1.00, '#05070b');
    ctx.fillStyle = g; ctx.fillRect(0, 0, 512, 256);
    // rectangular overhead softboxes (long crisp clearcoat reflections)
    const box = (x, y, w, h, col, alpha) => {
      ctx.save();
      ctx.shadowColor = col; ctx.shadowBlur = 18;
      ctx.fillStyle = col; ctx.globalAlpha = alpha;
      ctx.fillRect(x, y, w, h);
      ctx.restore();
    };
    box(70, 34, 120, 22, '#ffffff', 0.98);
    box(320, 40, 150, 24, '#fff8ee', 0.95);
    box(210, 78, 230, 10, '#dff1ff', 0.9);
    box(400, 96, 80, 12, '#ffe2bd', 0.8);
    box(20, 100, 70, 12, '#9fd4ff', 0.8);
    // thin rim light strips near the horizon
    box(40, 126, 160, 4, '#35c8ff', 0.85);
    box(320, 126, 160, 4, '#ffa63c', 0.85);
    // soft studio floor glow
    const floorG = ctx.createLinearGradient(0, 150, 0, 256);
    floorG.addColorStop(0, 'rgba(70,110,160,0.35)'); floorG.addColorStop(1, 'rgba(5,7,11,0)');
    ctx.fillStyle = floorG; ctx.fillRect(0, 150, 512, 106);
    // rounded blobs for soft radial highlights
    const blob = (x, y, rx, ry, col) => {
      const R = Math.max(rx, ry);
      const rg = ctx.createRadialGradient(x, y, 0, x, y, R);
      rg.addColorStop(0, col); rg.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.save(); ctx.translate(x, y); ctx.scale(rx / R, ry / R); ctx.translate(-x, -y);
      ctx.fillStyle = rg; ctx.beginPath(); ctx.arc(x, y, R, 0, Math.PI * 2); ctx.fill(); ctx.restore();
    };
    blob(130, 46, 80, 26, 'rgba(255,255,255,0.55)');
    blob(395, 52, 90, 30, 'rgba(255,250,238,0.45)');
    blob(256, 83, 200, 10, 'rgba(230,244,255,0.4)');
    const tex = new THREE.CanvasTexture(c);
    tex.mapping = THREE.EquirectangularReflectionMapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    const pmrem = new THREE.PMREMGenerator(renderer);
    const rt = pmrem.fromEquirectangular(tex);
    sh.envMap = rt.texture;
    sh.envRT = rt;
    tex.dispose();
    pmrem.dispose();
    for (const m of [sh.tireMat, sh.rimMat, sh.rimInnerMat, sh.darkMat, sh.glassMat, sh.chromeMat,
      sh.discMat, sh.caliperMat, sh.engineMat, sh.helmetMat, sh.brakeGlowMat]) {
      if (m && 'envMap' in m) { m.envMap = sh.envMap; m.needsUpdate = true; }
    }
  } catch (e) { /* reflection map is best-effort */ }
}

function makeGlow(size = 128, inner = 'rgba(255,255,255,1)', mid = 'rgba(255,254,250,0.35)') {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, inner); g.addColorStop(0.4, mid); g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, size, size);
  return c;
}

function canvasTex(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  draw(ctx, w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

function getShared() {
  if (shared) return shared;
  const FONT = '"Rajdhani", "Arial Black", "Noto Sans KR", sans-serif';
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x0b0c10, roughness: 0.9, metalness: 0.02 });
  const rimMat = new THREE.MeshPhysicalMaterial({ color: 0xd8dfe9, metalness: 0.78, roughness: 0.26, clearcoat: 0.5, clearcoatRoughness: 0.15, envMapIntensity: 1.2 });
  const rimInnerMat = new THREE.MeshStandardMaterial({ color: 0x4b525e, metalness: 0.8, roughness: 0.45, side: THREE.DoubleSide });
  const darkMat = new THREE.MeshPhysicalMaterial({ color: 0x07090c, metalness: 0.2, roughness: 0.52, clearcoat: 0.5, clearcoatRoughness: 0.34, envMapIntensity: 0.32 });
  const glassMat = new THREE.MeshPhysicalMaterial({ color: 0x070c14, metalness: 0.88, roughness: 0.06, clearcoat: 1.0, clearcoatRoughness: 0.03, envMapIntensity: 1.25 });
  const chromeMat = new THREE.MeshPhysicalMaterial({ color: 0xbfc7d2, metalness: 1.0, roughness: 0.16, clearcoat: 0.4, clearcoatRoughness: 0.1 });
  const caliperMat = new THREE.MeshPhysicalMaterial({ color: 0xe9b23a, metalness: 0.45, roughness: 0.38, clearcoat: 0.7, clearcoatRoughness: 0.12 });
  const discMat = new THREE.MeshStandardMaterial({ color: 0x454a54, metalness: 0.85, roughness: 0.38 });
  const engineMat = new THREE.MeshStandardMaterial({ color: 0x06070a, roughness: 0.85, metalness: 0.1 });
  const helmetMat = new THREE.MeshPhysicalMaterial({ color: 0xf3f5f9, metalness: 0.25, roughness: 0.22, clearcoat: 1.0, clearcoatRoughness: 0.05 });
  const brakeGlowMat = new THREE.MeshStandardMaterial({ color: 0x1a1c20, roughness: 0.8, metalness: 0.2 });

  const shadowGeo = new THREE.PlaneGeometry(1, 1);
  shadowGeo.rotateX(-Math.PI / 2);
  // v20 — real SOFT radial contact shadow (was a flat black rectangle): deep core under the car → feather to zero
  const shadowCv = document.createElement('canvas'); shadowCv.width = shadowCv.height = 128;
  { const g = shadowCv.getContext('2d'); const rg = g.createRadialGradient(64, 64, 4, 64, 64, 64);
    rg.addColorStop(0, 'rgba(0,0,0,0.92)'); rg.addColorStop(0.42, 'rgba(0,0,0,0.62)'); rg.addColorStop(0.78, 'rgba(0,0,0,0.22)'); rg.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = rg; g.fillRect(0, 0, 128, 128); }
  const shadowTex = new THREE.CanvasTexture(shadowCv); shadowTex.colorSpace = THREE.SRGBColorSpace;
  const shadowMat = new THREE.MeshBasicMaterial({ map: shadowTex, color: 0x000000, transparent: true, opacity: 0.58, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  // radial glow textures
  const glowTex = new THREE.CanvasTexture(makeGlow(128));
  glowTex.colorSpace = THREE.SRGBColorSpace;
  const headTex = new THREE.CanvasTexture(makeGlow(128, 'rgba(255,246,220,1)', 'rgba(255,236,190,0.35)'));
  headTex.colorSpace = THREE.SRGBColorSpace;
  const tailTex = new THREE.CanvasTexture(makeGlow(128, 'rgba(255,70,60,1)', 'rgba(255,40,40,0.35)'));
  tailTex.colorSpace = THREE.SRGBColorSpace;
  const poolTex = new THREE.CanvasTexture(makeGlow(128, 'rgba(255,244,214,0.85)', 'rgba(255,236,190,0.25)'));
  poolTex.colorSpace = THREE.SRGBColorSpace;
  const poolGeo = new THREE.PlaneGeometry(1, 1);
  poolGeo.rotateX(-Math.PI / 2);
  shared = {
    FONT, tireMat, rimMat, rimInnerMat, darkMat, glassMat, chromeMat, caliperMat, discMat, engineMat, helmetMat, brakeGlowMat,
    shadowGeo, shadowMat, shadowTex, glowTex, headTex, tailTex, poolTex, poolGeo, envMap: null, envRT: null,
  };
  return shared;
}

// ---------------------------------------------------------------------------
// Surface / geometry helpers
// ---------------------------------------------------------------------------
const stn = (z, hw, yBot, yTop, o = {}) => ({ z, hw, yBot, yTop, ...o });

// ---------------------------------------------------------------------------
// CHASSIS DATABASE — 24 unique body profiles (8 per category).
// Coupe: len/wid/hgt (whole-car proportions) · nose/tail (front/rear deck shape) ·
//        shoulderAdd/roofAdd (beltline & roof height) · cabinShift/cabinLen (greenhouse placement) ·
//        taperF/taperR (width taper) · boxy · louver · scoop · splitPin · tailBar
// F1:    len/wid/hgt · podW/podH/podL (sidepod volume) · finH (shark fin) · wingLayers · archWing · xFins · canopy
// ---------------------------------------------------------------------------
const CHASSIS_DB = {
  // DRIFT
  apex86s:     { len: 0.98, wid: 0.98, hgt: 1.00, nose: -0.01, tail: 0.015, cabinShift: -0.06, cabinLen: 0.95, roofAdd: 0.012, shoulderAdd: 0.012 },
  kuro_r32:    { len: 1.03, wid: 1.02, hgt: 1.04, nose: 0.02, tail: 0.045, cabinShift: -0.01, cabinLen: 1.03, roofAdd: 0.045, shoulderAdd: 0.032, boxy: true, taperF: -0.02 },
  touge_s15:   { len: 1.05, wid: 1.00, hgt: 0.94, nose: -0.04, tail: 0.02, cabinShift: -0.10, cabinLen: 0.90, roofAdd: -0.02, shoulderAdd: -0.004 },
  hiro_fc7:    { len: 1.00, wid: 1.01, hgt: 0.98, nose: -0.005, tail: 0.025, cabinShift: -0.03, cabinLen: 0.98, roofAdd: 0.022, shoulderAdd: 0.016, louver: true },
  yama_350z:   { len: 1.03, wid: 1.04, hgt: 0.96, nose: -0.025, tail: 0.0, cabinShift: -0.10, cabinLen: 0.86, roofAdd: 0.004, shoulderAdd: 0.022, taperF: 0.035, splitPin: true },
  kaze_a90:    { len: 1.04, wid: 1.03, hgt: 0.95, nose: -0.035, tail: 0.035, cabinShift: -0.07, cabinLen: 0.90, roofAdd: 0.0, shoulderAdd: 0.0, scoop: true, tailBar: true },
  ronin_r34:   { len: 1.03, wid: 1.05, hgt: 1.03, nose: 0.01, tail: 0.05, cabinShift: -0.015, cabinLen: 1.0, roofAdd: 0.03, shoulderAdd: 0.038, boxy: true, tailBar: true, taperF: -0.025 },
  valkyrie_rx: { len: 1.08, wid: 1.09, hgt: 0.90, nose: -0.05, tail: 0.01, cabinShift: -0.08, cabinLen: 0.84, roofAdd: -0.03, shoulderAdd: -0.008, scoop: true, tailBar: true, taperR: 0.05 },
  // STREET
  apex07gt:    { len: 1.00, wid: 1.00, hgt: 1.00, nose: -0.015, tail: 0.02, cabinShift: -0.03, cabinLen: 0.98, roofAdd: 0.012, shoulderAdd: 0.012 },
  strada_v8:   { len: 1.05, wid: 1.03, hgt: 0.93, nose: -0.05, tail: 0.03, cabinShift: 0.03, cabinLen: 0.90, roofAdd: -0.012, shoulderAdd: 0.006, louver: true, taperF: 0.045 },
  velo_m4:     { len: 1.02, wid: 1.03, hgt: 1.01, nose: 0.005, tail: 0.04, cabinShift: -0.02, cabinLen: 1.02, roofAdd: 0.026, shoulderAdd: 0.026, tailBar: true },
  solar_r10:   { len: 1.07, wid: 1.06, hgt: 0.92, nose: -0.04, tail: 0.05, cabinShift: 0.01, cabinLen: 0.86, roofAdd: 0.0, shoulderAdd: 0.016, scoop: true, splitPin: true },
  brera_gts:   { len: 1.01, wid: 1.04, hgt: 0.99, nose: -0.02, tail: 0.03, cabinShift: 0.0, cabinLen: 0.94, roofAdd: 0.02, shoulderAdd: 0.022, taperR: 0.04 },
  tempest_rs:  { len: 1.06, wid: 1.05, hgt: 0.94, nose: -0.045, tail: 0.052, cabinShift: 0.02, cabinLen: 0.90, roofAdd: 0.01, shoulderAdd: 0.01, splitPin: true, tailBar: true },
  aether_v12:  { len: 1.09, wid: 1.06, hgt: 0.91, nose: -0.05, tail: 0.04, cabinShift: 0.05, cabinLen: 0.88, roofAdd: 0.0, shoulderAdd: 0.016, louver: true, scoop: true, tailBar: true },
  phantom_one: { len: 1.08, wid: 1.10, hgt: 0.88, nose: -0.055, tail: 0.02, cabinShift: 0.0, cabinLen: 0.82, roofAdd: -0.02, shoulderAdd: 0.0, splitPin: true, tailBar: true, scoop: true, taperR: 0.055 },
  // F1
  apx01_rookie:{ len: 0.97, wid: 0.96, hgt: 1.00, podW: 0.86, podH: 0.90, podL: 0.95, finH: 0.7, wingLayers: 2 },
  sprint_f3:   { len: 0.93, wid: 0.94, hgt: 0.97, podW: 0.90, podH: 0.92, podL: 0.90, finH: 0.85, wingLayers: 2 },
  veloce_f2:   { len: 1.00, wid: 0.99, hgt: 1.01, podW: 1.05, podH: 1.06, podL: 1.00, finH: 1.0, wingLayers: 2 },
  apex24_evo:  { len: 1.02, wid: 1.02, hgt: 1.00, podW: 1.02, podH: 1.00, podL: 1.02, finH: 1.05, wingLayers: 2 },
  titan_rs1:   { len: 1.06, wid: 1.07, hgt: 1.04, podW: 1.16, podH: 1.12, podL: 1.05, finH: 1.15, wingLayers: 3 },
  kinetic_f1:  { len: 1.03, wid: 1.04, hgt: 0.98, podW: 0.80, podH: 0.80, podL: 1.04, finH: 1.75, wingLayers: 3 },
  nova_x_aero: { len: 1.07, wid: 1.05, hgt: 0.95, podW: 1.02, podH: 0.90, podL: 1.04, finH: 0.55, wingLayers: 2, canopy: true },
  zero_x_pro:  { len: 1.06, wid: 1.09, hgt: 0.94, podW: 1.10, podH: 0.94, podL: 1.02, finH: 1.30, wingLayers: 3, archWing: true, xFins: true, canopy: true },
};
const COUPE_TUNE_DEFAULT = { len: 1, wid: 1, hgt: 1, nose: 0, tail: 0, cabinShift: 0, cabinLen: 1, roofAdd: 0, shoulderAdd: 0, taperF: 0, taperR: 0 };
const F1_TUNE_DEFAULT = { len: 1, wid: 1, hgt: 1, podW: 1, podH: 1, podL: 1, finH: 1, wingLayers: 2 };
const CABIN_Z0 = 0.2;
function mapCabinZ(z, C) { return (z - CABIN_Z0) * (C.cabinLen || 1) + CABIN_Z0 + (C.cabinShift || 0); }
function morphStations(list, C, part) {
  return list.map((st) => {
    let z = st.z, hw = st.hw, yTop = st.yTop, yBot = st.yBot;
    if (part !== 'body') {
      z = mapCabinZ(z, C);
      yTop += (C.roofAdd || 0) * (part === 'roof' ? 1 : 0.85);
    } else if (st.z < 1.15 && st.z > -1.95) {
      yTop += (C.shoulderAdd || 0);
    }
    if (st.z > 1.2) { const k = Math.min(1, (st.z - 1.2) / 0.9); yTop += (C.nose || 0) * k; yBot += (C.nose || 0) * 0.25 * k; }
    if (st.z < -1.3) { const k = Math.min(1, (-st.z - 1.3) / 0.95); yTop += (C.tail || 0) * k; }
    const t = (st.z + 2.3) / 4.5;
    hw *= 1 + (C.taperF || 0) * Math.max(0, t - 0.5) + (C.taperR || 0) * Math.max(0, 0.5 - t);
    if (C.boxy && part === 'body') hw *= 1.012;
    return { ...st, z, hw, yTop, yBot };
  });
}
// Dark wheelhouse liner arch hugging each wheel (behind the body-colour over-fender).
// v7: the arc is centred on the wheel hub and stops at hub height (a0..a1) so it only wraps the
// upper/side shoulder of the tyre — it no longer dips below the hub or pokes out near the ground.
function archGeo(radius, thickness, depth) {
  const sp = new THREE.Shape();
  const a0 = 0.10, a1 = Math.PI - 0.10, n = 16;
  for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * (i / n); const zz = Math.cos(a) * radius, yy = Math.sin(a) * radius; if (i === 0) sp.moveTo(zz, yy); else sp.lineTo(zz, yy); }
  for (let i = n; i >= 0; i--) { const a = a0 + (a1 - a0) * (i / n); sp.lineTo(Math.cos(a) * (radius - thickness), Math.sin(a) * (radius - thickness)); }
  sp.closePath();
  const g = new THREE.ExtrudeGeometry(sp, { depth, bevelEnabled: false, curveSegments: 4 });
  g.translate(0, 0, -depth / 2);
  g.rotateY(Math.PI / 2);   // shape x -> world z, extrude depth -> world x
  return g;
}

function sampleStation(stations, z) {
  // stations are ordered front (+z) -> back (-z)
  if (z >= stations[0].z) return { ...stations[0], z };
  const last = stations[stations.length - 1];
  if (z <= last.z) return { ...last, z };
  for (let i = 0; i < stations.length - 1; i++) {
    const a = stations[i], b = stations[i + 1];
    if (z <= a.z && z >= b.z) {
      const t = (a.z - z) / (a.z - b.z);
      const L = (k, d) => (a[k] ?? d) + ((b[k] ?? d) - (a[k] ?? d)) * t;
      return {
        z, hw: L('hw'), yBot: L('yBot'), yTop: L('yTop'), cx: L('cx', 0),
        nTop: L('nTop', 3.0), nBot: L('nBot', 4.6), tuck: L('tuck', 0.06),
      };
    }
  }
  return { ...last, z };
}

// Lofted smooth hull: series of superellipse cross-sections swept along z.
function loftGeo(stations, opt = {}) {
  const radial = opt.radial ?? 18;
  const caps = opt.caps !== false;
  const n = stations.length;
  const ring = radial + 1;
  const pos = [], uv = [], idx = [];
  for (let i = 0; i < n; i++) {
    const st = stations[i];
    const cx = st.cx ?? 0;
    const cy = (st.yTop + st.yBot) / 2, hh = (st.yTop - st.yBot) / 2;
    const nTop = st.nTop ?? 3.0, nBot = st.nBot ?? 4.6;
    const tuck = st.tuck ?? 0.06;
    for (let j = 0; j <= radial; j++) {
      const t = (j / radial) * Math.PI * 2;
      const c = Math.cos(t), s = Math.sin(t);
      const nn = s >= 0 ? nTop : nBot;
      const sc = Math.sign(c) * Math.pow(Math.abs(c), 2 / nn);
      const ss = Math.sign(s) * Math.pow(Math.abs(s), 2 / nn);
      let x = cx + sc * st.hw;
      if (s < 0 && tuck) x = cx + sc * st.hw * (1 - tuck * Math.pow(-s, 1.2));
      const y = cy + ss * hh;
      pos.push(x, y, st.z);
      uv.push(j / radial, i / Math.max(1, n - 1));
    }
  }
  for (let i = 0; i < n - 1; i++) for (let j = 0; j < radial; j++) {
    const a = i * ring + j, b = (i + 1) * ring + j, c = i * ring + j + 1, d = (i + 1) * ring + j + 1;
    idx.push(a, b, c, b, d, c);
  }
  if (caps) {
    const s0 = stations[0];
    const c0 = pos.length / 3;
    pos.push(s0.cx ?? 0, (s0.yTop + s0.yBot) / 2, s0.z); uv.push(0.5, 0);
    for (let j = 0; j < radial; j++) idx.push(c0, j, j + 1);
    const s1 = stations[n - 1];
    const c1 = pos.length / 3;
    pos.push(s1.cx ?? 0, (s1.yTop + s1.yBot) / 2, s1.z); uv.push(0.5, 1);
    const base = (n - 1) * ring;
    for (let j = 0; j < radial; j++) idx.push(c1, base + j + 1, base + j);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  flipIfInward(g);
  return g;
}

// Make sure closed hulls face outward (signed volume check) so lighting is never inverted.
function flipIfInward(geo) {
  const pos = geo.attributes.position, idx = geo.index;
  if (!pos || !idx) return;
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  let vol = 0;
  for (let i = 0; i < idx.count; i += 3) {
    a.fromBufferAttribute(pos, idx.getX(i));
    b.fromBufferAttribute(pos, idx.getX(i + 1));
    c.fromBufferAttribute(pos, idx.getX(i + 2));
    vol += a.dot(b.cross(c));
  }
  if (vol < 0) {
    const arr = idx.array;
    for (let i = 0; i < arr.length; i += 3) { const t = arr[i + 1]; arr[i + 1] = arr[i + 2]; arr[i + 2] = t; }
    idx.needsUpdate = true;
    geo.computeVertexNormals();
  }
}

function loftMesh(stations, mat, opt = {}) {
  return new THREE.Mesh(loftGeo(stations, opt), mat);
}

// Extrude a plan-view (X = world x, Y = world z) shape vertically; thickness centered at yCenter.
function extrudeXZGeo(drawFn, thickness, bevel, curveSegments = 12) {
  const shape = new THREE.Shape();
  drawFn(shape);
  const g = new THREE.ExtrudeGeometry(shape, {
    depth: thickness, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel,
    bevelSegments: 2, curveSegments, steps: 1,
  });
  g.rotateX(Math.PI / 2);
  g.translate(0, thickness / 2, 0); // center around y = 0; caller translates
  g.computeVertexNormals();
  return g;
}
function extrudeXZ(drawFn, thickness, bevel, mat, yCenter, curveSegments = 12) {
  const g = extrudeXZGeo(drawFn, thickness, bevel, curveSegments);
  g.translate(0, yCenter ?? 0, 0);
  return new THREE.Mesh(g, mat);
}

// Extrude a side-profile (X = world z, Y = world y) shape along x; centered at xCenter.
function extrudeZYGeo(drawFn, thickness, bevel, curveSegments = 12) {
  const shape = new THREE.Shape();
  drawFn(shape);
  const g = new THREE.ExtrudeGeometry(shape, {
    depth: thickness, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel,
    bevelSegments: 2, curveSegments, steps: 1,
  });
  g.rotateY(-Math.PI / 2);
  g.translate(thickness / 2, 0, 0);
  g.computeVertexNormals();
  return g;
}
function extrudeZY(drawFn, thickness, bevel, mat, xCenter, curveSegments = 12) {
  const g = extrudeZYGeo(drawFn, thickness, bevel, curveSegments);
  g.translate(xCenter ?? 0, 0, 0);
  return new THREE.Mesh(g, mat);
}

function roundedRectPath(sp, cx, cy, w, h, r) {
  const x0 = cx - w / 2, x1 = cx + w / 2, y0 = cy - h / 2, y1 = cy + h / 2;
  r = Math.min(r, w / 2, h / 2);
  sp.moveTo(x0 + r, y0);
  sp.lineTo(x1 - r, y0);
  sp.quadraticCurveTo(x1, y0, x1, y0 + r);
  sp.lineTo(x1, y1 - r);
  sp.quadraticCurveTo(x1, y1, x1 - r, y1);
  sp.lineTo(x0 + r, y1);
  sp.quadraticCurveTo(x0, y1, x0, y1 - r);
  sp.lineTo(x0, y0 + r);
  sp.quadraticCurveTo(x0, y0, x0 + r, y0);
  return sp;
}
function ellipseShape(rx, ry) {
  const sp = new THREE.Shape();
  sp.absellipse(0, 0, rx, ry, 0, Math.PI * 2, false);
  return sp;
}
function plateMesh(shape, mat) { return new THREE.Mesh(new THREE.ShapeGeometry(shape, 14), mat); }

function drawAirfoil(sp, chord, thick) {
  const c = chord, t = thick;
  sp.moveTo(0, 0);
  sp.bezierCurveTo(-c * 0.08, t * 0.72, -c * 0.36, t * 0.86, -c * 0.64, t * 0.46);
  sp.bezierCurveTo(-c * 0.82, t * 0.24, -c * 0.94, t * 0.09, -c, t * 0.02);
  sp.lineTo(-c, -0.004);
  sp.bezierCurveTo(-c * 0.72, -t * 0.16, -c * 0.38, -t * 0.30, -c * 0.12, -t * 0.30);
  sp.quadraticCurveTo(-c * 0.03, -t * 0.20, 0, 0);
  sp.closePath();
}

function wingElement(chord, thick, span, mat, y, zFront, rotX = 0, xCenter = 0) {
  const geo = extrudeZYGeo((sp) => drawAirfoil(sp, chord, thick), span, Math.min(0.02, thick * 0.32), 10);
  const m = new THREE.Mesh(geo, mat);
  m.position.set(xCenter, y, zFront);
  m.rotation.x = rotX;
  return m;
}

function tubeMesh(points, radius, mat, opt = {}) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(p[0], p[1], p[2])));
  if (opt.closed) curve.closed = true;
  const geo = new THREE.TubeGeometry(curve, opt.segs ?? 32, radius, opt.radial ?? 7, !!opt.closed);
  return new THREE.Mesh(geo, mat);
}

// Tube that hugs a lofted greenhouse surface: each sample is (z, ring angle t) on the station surface,
// inset slightly along the surface normal so only the outer half of the tube shows (pillar frames).
function surfaceTube(stations, zs, ts, radius, mat, inset = 0.35, segs = 22, side = 1) {
  const pts = [];
  for (let i = 0; i < zs.length; i++) {
    const st = sampleStation(stations, zs[i]);
    const p = ringPoint(st, ts[i]);
    const n = ringNormalAt(stations, zs[i], ts[i]);
    p.addScaledVector(n, -radius * inset);
    pts.push([p.x * side, p.y, p.z]);
  }
  return tubeMesh(pts, radius, mat, { segs, radial: 6 });
}

function strutMesh(ax, ay, az, bx, by, bz, r, mat, radial = 6) {
  const va = new THREE.Vector3(ax, ay, az), vb = new THREE.Vector3(bx, by, bz);
  const dir = vb.clone().sub(va);
  const len = dir.length();
  const g = new THREE.CylinderGeometry(r, r, len, radial, 1);
  const m = new THREE.Mesh(g, mat);
  m.position.copy(va).add(vb).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  return m;
}

// Curved fender flare arch (tube swept over the wheel, widened laterally).
function flareMesh(x, wz, wy, R, tubeR, mat, a0 = -0.42, a1 = Math.PI + 0.42, latMul = 1.35) {
  const pts = [];
  const N = 9;
  for (let i = 0; i < N; i++) {
    const a = a0 + (a1 - a0) * (i / (N - 1));
    pts.push(new THREE.Vector3(0, wy + Math.sin(a) * R, wz + Math.cos(a) * R));
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  const geo = new THREE.TubeGeometry(curve, 26, tubeR, 8, false);
  geo.scale(latMul, 1, 1);
  geo.translate(x, 0, 0);
  return new THREE.Mesh(geo, mat);
}

// Ribbon that hugs the top of a lofted body between z0 (front) and z1 (rear).
function topRibbonGeo(stations, z0, z1, halfW, yOff, step = 0.12) {
  const cols = 5;
  const nSeg = Math.max(2, Math.ceil(Math.abs(z0 - z1) / step));
  const pos = [], idx = [];
  for (let i = 0; i <= nSeg; i++) {
    const z = z0 + (z1 - z0) * (i / nSeg);
    const st = sampleStation(stations, z);
    const cy = (st.yTop + st.yBot) / 2, hh = (st.yTop - st.yBot) / 2;
    const nTop = st.nTop ?? 3.0;
    for (let j = 0; j < cols; j++) {
      const fx = (j / (cols - 1)) * 2 - 1;
      const x = (st.cx || 0) + fx * halfW;
      const t = Math.min(0.999, Math.abs(x - (st.cx || 0)) / st.hw);
      const y = cy + hh * Math.pow(1 - Math.pow(t, nTop), 1 / nTop) + yOff;
      pos.push(x, y, z);
    }
  }
  for (let i = 0; i < nSeg; i++) for (let j = 0; j < cols - 1; j++) {
    const a = i * cols + j, b = a + cols, c = a + 1, d = b + 1;
    idx.push(a, c, b, b, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// Point on a loft cross-section ring at angle t (0 = +x side, PI/2 = top, PI = -x side, 3PI/2 = bottom)
function ringPoint(st, t) {
  const c = Math.cos(t), s = Math.sin(t);
  const nn = s >= 0 ? (st.nTop ?? 3.0) : (st.nBot ?? 4.6);
  const sc = Math.sign(c) * Math.pow(Math.abs(c), 2 / nn);
  const ss = Math.sign(s) * Math.pow(Math.abs(s), 2 / nn);
  let x = (st.cx || 0) + sc * st.hw;
  if (s < 0) x = (st.cx || 0) + sc * st.hw * (1 - (st.tuck ?? 0.06) * Math.pow(-s, 1.2));
  const cy = (st.yTop + st.yBot) / 2, hh = (st.yTop - st.yBot) / 2;
  return new THREE.Vector3(x, cy + ss * hh, st.z);
}
function ringNormalAt(stations, z, t) {
  const e = 0.03;
  const st = sampleStation(stations, z);
  const p0 = ringPoint(st, t);
  const dT = ringPoint(st, t + e).sub(ringPoint(st, t - e));
  const dZ = ringPoint(sampleStation(stations, z + 0.05), t).sub(ringPoint(sampleStation(stations, z - 0.05), t));
  const n = new THREE.Vector3().crossVectors(dT, dZ).normalize();
  const out = new THREE.Vector3(p0.x - (st.cx || 0), p0.y - (st.yTop + st.yBot) / 2, 0);
  if (n.dot(out) < 0) n.negate();
  return n;
}

// Curved surface patch hugging the body loft along its cross-section angle t(z) — used for flush LED headlights.
function curvePatchGeo(stations, o) {
  const rows = o.rows ?? 16, cols = o.cols ?? 3;
  const pos = [], uv = [], idx = [];
  for (let i = 0; i <= rows; i++) {
    const u = i / rows;
    const z = o.z0 + (o.z1 - o.z0) * u;
    const st = sampleStation(stations, z);
    const tc = o.tCenter(u), hw = o.halfWidth(u);
    for (let j = 0; j <= cols; j++) {
      const t = tc + (j / cols * 2 - 1) * hw;
      const p = ringPoint(st, t);
      const n = ringNormalAt(stations, z, t);
      pos.push(p.x + n.x * o.offset, p.y + n.y * o.offset, p.z + n.z * o.offset);
      uv.push(u, j / cols);
    }
  }
  for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) {
    const a = i * (cols + 1) + j, b = a + cols + 1, c = a + 1, d = b + 1;
    idx.push(a, b, c, b, d, c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// Decal patch on the body flank (side = +1 local +x / -1 local -x), mapped to XZ + height band.
function sidePatchGeo(stations, side, z0, z1, y0, y1, offset, rows = 12, cols = 4) {
  const pos = [], uv = [], idx = [];
  for (let i = 0; i <= rows; i++) {
    const z = z0 + (z1 - z0) * (i / rows);
    const st = sampleStation(stations, z);
    const cy = (st.yTop + st.yBot) / 2, hh = (st.yTop - st.yBot) / 2;
    const nTop = st.nTop ?? 3.0, nBot = st.nBot ?? 4.6, tuck = st.tuck ?? 0.06;
    for (let j = 0; j <= cols; j++) {
      const y = y0 + (y1 - y0) * (j / cols);
      const f = Math.max(-1, Math.min(1, (y - cy) / hh));
      const n = f >= 0 ? nTop : nBot;
      const sParam = Math.sign(f) * Math.pow(Math.abs(f), n / 2);
      let x = st.hw * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(f), n)), 1 / n);
      if (sParam < 0) x *= 1 - tuck * Math.pow(-sParam, 1.2);
      pos.push((st.cx || 0) + side * (x + offset), y, z);
      uv.push(side > 0 ? i / rows : 1 - i / rows, j / cols);
    }
  }
  for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) {
    const a = i * (cols + 1) + j, b = a + cols + 1, c = a + 1, d = b + 1;
    idx.push(a, b, c, b, d, c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// ---------------------------------------------------------------------------
// Wheel builder: lathed rounded slick tyre + extruded multi-spoke alloy face
// ---------------------------------------------------------------------------
function tireGeometry(R, width, rimR) {
  const sh = Math.min(0.048, (R - rimR) * 0.42, width * 0.22);
  const hw = width / 2;
  const pts = [];
  const push = (r, y) => pts.push(new THREE.Vector2(r, y));
  push(rimR, -hw);
  push(R - sh, -hw);
  for (let k = 1; k <= 4; k++) {
    const a = (k / 4) * Math.PI / 2;
    push(R - sh + Math.sin(a) * sh, -hw + sh - Math.cos(a) * sh);
  }
  for (let k = 0; k <= 2; k++) push(R + 0.004 * Math.sin((k / 2) * Math.PI), (-hw + sh) + (width - 2 * sh) * (k / 2));
  for (let k = 1; k <= 4; k++) {
    const a = (k / 4) * Math.PI / 2;
    push(R - sh + Math.cos(a) * sh, hw - sh + Math.sin(a) * sh);
  }
  push(rimR, hw);
  const g = new THREE.LatheGeometry(pts, 28);
  g.rotateZ(Math.PI / 2); // spin axis Y -> X
  return g;
}

// ---------------------------------------------------------------------------
// v8 — 10 genuinely different wheel designs
//   5spoke · 6spoke (twin) · 7spoke · 8spoke · 10spoke · yspoke (bars) ·
//   turbine (twisted blades) · aerodisc (aero cover) · deepdish (recessed face + wide lip) · starforged (star cut)
// ---------------------------------------------------------------------------
function spokeFaceGeo(rimR, opt = {}) {
  const { spokes = 5, windowFrac = 0.58, r0f = 0.26, r1f = 0.88, depth = 0.026, bevel = 0.010, twin = false, star = false } = opt;
  const shape = new THREE.Shape();
  shape.absarc(0, 0, rimR, 0, Math.PI * 2, false);
  const step = (Math.PI * 2) / spokes;
  const r0 = rimR * r0f, r1 = rimR * r1f;
  const addSlot = (a0, a1) => {
    const h = new THREE.Path();
    h.absarc(0, 0, r1, a0, a1, false);
    h.absarc(0, 0, r0, a1, a0, true);
    h.closePath();
    shape.holes.push(h);
  };
  if (twin) {
    // paired spokes: two narrow windows per sector separated by a thin bridge
    for (let k = 0; k < spokes; k++) {
      const base = k * step;
      for (const sgn of [-1, 1]) {
        const c = base + step * 0.5 + sgn * step * 0.165;
        addSlot(c - step * 0.075, c + step * 0.075);
      }
    }
  } else {
    const w = Math.min(0.86, windowFrac) * step;
    for (let k = 0; k < spokes; k++) {
      const a0 = k * step + (step - w) / 2;
      addSlot(a0, a0 + w);
    }
  }
  if (star) {
    // five circular machined holes between the wide spokes -> forged star pattern
    for (let k = 0; k < spokes; k++) {
      const a = k * step + step * 0.5;
      const hx = Math.cos(a) * rimR * 0.815, hy = Math.sin(a) * rimR * 0.815, hr = rimR * 0.062;
      const hp = new THREE.Path();
      hp.absarc(hx, hy, hr, 0, Math.PI * 2, true);
      shape.holes.push(hp);
    }
  }
  const g = new THREE.ExtrudeGeometry(shape, {
    depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel * 0.8, bevelSegments: 2, curveSegments: 10, steps: 1,
  });
  g.rotateY(Math.PI / 2);
  return g;
}

function yzPoint(ang, r) { return { y: Math.cos(ang) * r, z: Math.sin(ang) * r }; }
function barBetween(parent, a, b, thickX, width, mat, x = 0) {
  const dy = b.y - a.y, dz = b.z - a.z, len = Math.hypot(dy, dz);
  const m = new THREE.Mesh(new THREE.BoxGeometry(thickX, len, width), mat);
  m.position.set(x, (a.y + b.y) / 2, (a.z + b.z) / 2);
  m.rotation.x = Math.atan2(dz, dy);
  parent.add(m);
  return m;
}

function buildWheelFace(s, spin, rimR, hw, styleRaw, faceOuter) {
  const sh = s.sh;
  const rimM = s.rimMat || sh.rimMat;
  const style = normWheelStyle(styleRaw);
  const accentM = s.accentMat || sh.darkMat;

  // polished outer lip ring on every design (thicker on the deep dish)
  const deep = style === 'deepdish';
  const lip = new THREE.Mesh(new THREE.TorusGeometry(rimR * 0.95, deep ? 0.030 : 0.014, 6, 30), rimM);
  lip.rotation.y = Math.PI / 2;
  lip.position.x = deep ? hw - 0.030 : hw - 0.016;
  spin.add(lip);
  // inner barrel lip (adds depth behind the spokes)
  const innerLip = new THREE.Mesh(new THREE.TorusGeometry(rimR * (deep ? 0.84 : 0.885), 0.011, 6, 28), sh.rimInnerMat);
  innerLip.rotation.y = Math.PI / 2;
  innerLip.position.x = faceOuter - 0.020;
  spin.add(innerLip);

  if (style === 'yspoke') {
    const face = new THREE.Group(); face.position.x = faceOuter; spin.add(face);
    const hubR = rimR * 0.20;
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2 + 0.18;
      const p0 = yzPoint(a, hubR * 0.8);
      const p1 = yzPoint(a, rimR * 0.54);
      barBetween(face, p0, p1, 0.026, rimR * 0.115, rimM);
      for (const sgn of [-1, 1]) {
        const a2 = a + sgn * 0.27;
        const p2 = yzPoint(a2, rimR * 0.93);
        barBetween(face, p1, p2, 0.024, rimR * 0.078, rimM);
      }
    }
    const ring = new THREE.Mesh(new THREE.TorusGeometry(rimR * 0.50, 0.010, 6, 24), accentM);
    ring.rotation.y = Math.PI / 2; ring.position.x = faceOuter - 0.004;
    spin.add(ring);
  } else if (style === 'turbine') {
    const face = new THREE.Group(); face.position.x = faceOuter; spin.add(face);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(rimR * 0.44, rimR * 0.44, 0.020, 24).rotateZ(Math.PI / 2), rimM);
    face.add(hub);
    for (let k = 0; k < 12; k++) {
      const g = new THREE.Group();
      g.rotation.x = (k / 12) * Math.PI * 2;
      g.position.x = (k % 2) * 0.014 - 0.007;
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.020, rimR * 0.52, rimR * 0.22), rimM);
      blade.position.y = rimR * 0.66;
      blade.rotation.y = 0.62;
      g.add(blade);
      face.add(g);
    }
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(rimR * 0.20, rimR * 0.24, 0.036, 16).rotateZ(Math.PI / 2), accentM);
    cap.position.x = 0.014; face.add(cap);
  } else if (style === 'aerodisc') {
    const face = new THREE.Group(); face.position.x = faceOuter; spin.add(face);
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(rimR * 0.90, rimR * 0.90, 0.022, 32).rotateZ(Math.PI / 2), rimM);
    disc.position.x = 0.014; face.add(disc);
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2;
      const p = yzPoint(a, rimR * 0.66);
      const vent = new THREE.Mesh(new THREE.BoxGeometry(0.030, rimR * 0.10, rimR * 0.22), sh.darkMat);
      vent.position.set(0.008, p.y, p.z);
      vent.rotation.x = a;
      face.add(vent);
    }
    const groove = new THREE.Mesh(new THREE.TorusGeometry(rimR * 0.80, 0.007, 5, 30), sh.darkMat);
    groove.rotation.y = Math.PI / 2; groove.position.x = 0.026; face.add(groove);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(rimR * 0.26, rimR * 0.30, 0.036, 18).rotateZ(Math.PI / 2), accentM);
    cap.position.x = 0.030; face.add(cap);
  } else {
    // extruded alloy faces
    let geo;
    if (style === '5spoke') geo = spokeFaceGeo(rimR, { spokes: 5, windowFrac: 0.58, r0f: 0.30, r1f: 0.86 });
    else if (style === '6spoke') geo = spokeFaceGeo(rimR, { spokes: 6, r0f: 0.28, r1f: 0.87, twin: true });
    else if (style === '7spoke') geo = spokeFaceGeo(rimR, { spokes: 7, windowFrac: 0.60, r0f: 0.26, r1f: 0.88 });
    else if (style === '8spoke') geo = spokeFaceGeo(rimR, { spokes: 8, windowFrac: 0.58, r0f: 0.26, r1f: 0.88 });
    else if (style === '10spoke') geo = spokeFaceGeo(rimR, { spokes: 10, windowFrac: 0.58, r0f: 0.26, r1f: 0.88 });
    else if (style === 'deepdish') geo = spokeFaceGeo(rimR, { spokes: 5, windowFrac: 0.42, r0f: 0.26, r1f: 0.80, depth: 0.034, bevel: 0.012 });
    else if (style === 'starforged') geo = spokeFaceGeo(rimR, { spokes: 5, windowFrac: 0.30, r0f: 0.24, r1f: 0.84, star: true });
    else geo = spokeFaceGeo(rimR, { spokes: 6 });
    const face = new THREE.Mesh(geo, rimM);
    face.position.x = faceOuter - 0.036;
    spin.add(face);
  }

  // centre hub + accent lug nut (sits at the face plane)
  const hubGeo = new THREE.CylinderGeometry(rimR * 0.24, rimR * 0.30, 0.05, 14, 1).rotateZ(Math.PI / 2);
  const hub = new THREE.Mesh(hubGeo, rimM);
  hub.position.x = faceOuter - 0.008;
  spin.add(hub);
  const nutGeo = new THREE.CylinderGeometry(rimR * 0.10, rimR * 0.12, 0.05, 6, 1).rotateZ(Math.PI / 2);
  const nut = new THREE.Mesh(nutGeo, accentM);
  nut.position.x = faceOuter + 0.030;
  spin.add(nut);
}

function makeWheel(s, o) {
  const sh = s.sh;
  const R = o.radius, W = o.width, rimR = o.rimR;
  const hw = W / 2;
  const style = normWheelStyle(o.style);
  const baseYaw = o.x >= 0 ? 0 : Math.PI; // outer face (+x local) points outward on both sides
  const pivot = new THREE.Group();
  pivot.position.set(o.x, R, o.z);
  pivot.rotation.order = 'YXZ';
  pivot.rotation.y = baseYaw;
  if (o.camber) pivot.rotation.z = o.camber;
  const spin = new THREE.Group();
  pivot.add(spin);

  // tyre
  spin.add(new THREE.Mesh(tireGeometry(R, W, rimR), sh.tireMat));
  // coloured compound band on outer sidewall
  if (o.band != null) {
    const bandMat = new THREE.MeshBasicMaterial({ color: o.band });
    s.ownMats.push(bandMat);
    const ring = new THREE.Mesh(new THREE.RingGeometry(R * 0.795, R * 0.862, 36), bandMat);
    ring.rotation.y = Math.PI / 2;
    ring.position.x = hw + 0.004;
    spin.add(ring);
  }
  // rim barrel
  const barrelGeo = new THREE.CylinderGeometry(rimR * 0.98, rimR * 0.98, W * 0.84, 24, 1, true).rotateZ(Math.PI / 2);
  spin.add(new THREE.Mesh(barrelGeo, sh.rimInnerMat));
  // face plane: deep dish recesses its spokes far behind the lip
  const faceOuter = hw - (style === 'deepdish' ? 0.070 : style === 'turbine' ? 0.012 : 0.022);
  buildWheelFace(s, spin, rimR, hw, style, faceOuter);
  // brake disc (spins) + caliper (fixed to knuckle)
  const discX = Math.min(faceOuter - 0.085, hw - 0.105);
  const discGeo = new THREE.CylinderGeometry(rimR * 0.70, rimR * 0.70, 0.028, 24).rotateZ(Math.PI / 2);
  const disc = new THREE.Mesh(discGeo, sh.discMat);
  disc.position.x = discX;
  spin.add(disc);
  const calGeo = new THREE.TorusGeometry(rimR * 0.56, 0.042, 5, 8, 0.95).rotateY(Math.PI / 2);
  const cal = new THREE.Mesh(calGeo, sh.caliperMat);
  cal.position.x = discX;
  cal.rotation.x = o.isFront ? 2.15 : 2.35;
  cal.scale.set(1, 1, 1.15);
  pivot.add(cal);

  s.group.add(pivot);
  s.wheels.push({ pivot, spin, isFront: !!o.isFront, baseYaw, style });
}

// Door decal on a curved cylinder segment so it wraps the body flank.
function doorDecal(s, side, cx, cy, cz, radius, height, arcLen, tex) {
  const half = (arcLen / radius) / 2;
  // cylinder theta=0 faces +z; +x side is theta=PI/2, -x side is 3PI/2 (increasing theta -> car rear on +x, car front on -x)
  const center = side > 0 ? Math.PI / 2 : (Math.PI * 3) / 2;
  const geo = new THREE.CylinderGeometry(radius, radius, height, 10, 1, true, center - half, half * 2);
  const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  s.ownMats.push(mat);
  const m = new THREE.Mesh(geo, mat);
  m.position.set(0, cy, cz);
  s.group.add(m);
  return m;
}

function honeycombTex(cols = 10, rows = 6) {
  return canvasTex(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#05070a';
    ctx.fillRect(0, 0, w, h);
    const r = w / (cols * 1.732);
    const dx = r * 1.732, dy = r * 1.5;
    const hex = (cx, cy) => {
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = Math.PI / 6 + (i * Math.PI) / 3;
        const px = cx + Math.cos(a) * r * 0.86, py = cy + Math.sin(a) * r * 0.86;
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath();
    };
    for (let j = -1; j <= rows + 1; j++) {
      for (let i = -1; i <= cols + 1; i++) {
        const cx = i * dx + (j % 2 ? dx / 2 : 0), cy = j * dy;
        hex(cx, cy);
        ctx.fillStyle = 'rgba(8,11,16,0.95)'; ctx.fill();
        ctx.strokeStyle = 'rgba(92,104,124,0.55)'; ctx.lineWidth = 2.0; ctx.stroke();
        hex(cx, cy);
        ctx.strokeStyle = 'rgba(30,36,46,0.9)'; ctx.lineWidth = 0.9; ctx.stroke();
      }
    }
  });
}

function numberDecalTex(number, tag) {
  const sh = getShared();
  return canvasTex(512, 160, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    // angled racing slash + thin underline
    ctx.save();
    ctx.translate(14, 0);
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.beginPath(); ctx.moveTo(0, 24); ctx.lineTo(18, 24); ctx.lineTo(2, 138); ctx.lineTo(-16, 138); ctx.closePath(); ctx.fill();
    ctx.restore();
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.fillRect(28, h - 26, w - 60, 7);
    ctx.font = `italic 900 112px ${sh.FONT}`;
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(number, 44, h / 2 - 8);
    const nw = ctx.measureText(number).width;
    ctx.font = `italic 700 44px ${sh.FONT}`;
    ctx.fillStyle = 'rgba(255,255,255,0.86)';
    ctx.fillText(tag, 44 + nw + 22, h / 2 + 12);
  });
}

// ---------------------------------------------------------------------------
// F1 open-wheel machine
// ---------------------------------------------------------------------------
function buildF1(s) {
  const sh = s.sh, body = s.bodyMat, accent = s.accentMat, dark = sh.darkMat, glass = sh.glassMat;
  const C = (s.chassis && s.chassis.podW != null) ? s.chassis : F1_TUNE_DEFAULT;
  const parts = [];
  const add = (m) => { parts.push(m); return m; };
  const sides = [1, -1];

  // floor + edge fences
  add(extrudeXZ((sp) => {
    sp.moveTo(0.34, 1.86);
    sp.quadraticCurveTo(0.72, 1.72, 0.78, 1.28);
    sp.lineTo(0.80, 0.15);
    sp.bezierCurveTo(0.81, -0.55, 0.75, -1.20, 0.63, -1.72);
    sp.quadraticCurveTo(0.58, -2.02, 0.40, -2.16);
    sp.lineTo(-0.40, -2.16);
    sp.quadraticCurveTo(-0.58, -2.02, -0.63, -1.72);
    sp.bezierCurveTo(-0.75, -1.20, -0.81, -0.55, -0.80, 0.15);
    sp.lineTo(-0.78, 1.28);
    sp.quadraticCurveTo(-0.72, 1.72, -0.34, 1.86);
    sp.closePath();
  }, 0.035, 0.015, dark, 0.072));
  for (const side of sides) {
    add(extrudeZY((sp) => {
      sp.moveTo(0.30, 0.075); sp.lineTo(1.40, 0.075); sp.quadraticCurveTo(1.55, 0.10, 1.60, 0.20);
      sp.lineTo(1.54, 0.20); sp.quadraticCurveTo(1.48, 0.13, 1.36, 0.12); sp.lineTo(0.30, 0.12); sp.closePath();
    }, 0.022, 0.008, dark, side * 0.795));
  }

  // nose cone (slender curved taper)
  add(loftMesh([
    stn(2.46, 0.042, 0.262, 0.312, { nTop: 2.2, nBot: 2.4, tuck: 0 }),
    stn(2.32, 0.082, 0.248, 0.345, { nTop: 2.3, nBot: 2.6, tuck: 0 }),
    stn(2.04, 0.126, 0.232, 0.395, { nTop: 2.4, nBot: 2.9, tuck: 0 }),
    stn(1.68, 0.172, 0.222, 0.445, { nTop: 2.5, nBot: 3.1, tuck: 0.04 }),
    stn(1.33, 0.222, 0.222, 0.50, { nTop: 2.6, nBot: 3.3, tuck: 0.08 }),
    stn(1.00, 0.282, 0.225, 0.565, { nTop: 2.6, nBot: 3.5, tuck: 0.10 }),
    stn(0.80, 0.31, 0.23, 0.60, { nTop: 2.6, nBot: 3.5, tuck: 0.12 }),
  ], body, { radial: 18 }));
  // accent nose tip cap
  add(loftMesh([
    stn(2.475, 0.050, 0.257, 0.318, { nTop: 2.2, nBot: 2.4, tuck: 0 }),
    stn(2.39, 0.080, 0.244, 0.354, { nTop: 2.3, nBot: 2.6, tuck: 0 }),
    stn(2.26, 0.104, 0.234, 0.386, { nTop: 2.4, nBot: 2.9, tuck: 0 }),
    stn(2.22, 0.098, 0.238, 0.378, { nTop: 2.4, nBot: 2.9, tuck: 0 }),
  ], accent, { radial: 14 }));

  // monocoque / cockpit tub
  add(loftMesh([
    stn(0.98, 0.285, 0.225, 0.60, { nTop: 2.7, nBot: 3.5, tuck: 0.12 }),
    stn(0.80, 0.345, 0.19, 0.70, { nTop: 2.7, nBot: 3.5, tuck: 0.14 }),
    stn(0.52, 0.415, 0.15, 0.78, { nTop: 2.8, nBot: 3.5, tuck: 0.14 }),
    stn(0.15, 0.44, 0.13, 0.81, { nTop: 2.9, nBot: 3.5, tuck: 0.14 }),
    stn(-0.30, 0.42, 0.13, 0.81, { nTop: 2.9, nBot: 3.5, tuck: 0.14 }),
    stn(-0.62, 0.385, 0.13, 0.82, { nTop: 2.9, nBot: 3.5, tuck: 0.14 }),
  ], body, { radial: 20 }));
  // dark cockpit opening
  add(extrudeXZ((sp) => { roundedRectPath(sp, 0, 0.28, 0.40, 0.80, 0.17); }, 0.025, 0.01, sh.engineMat, 0.805));
  // headrest collar
  add(loftMesh([
    stn(-0.02, 0.26, 0.72, 0.90, { nTop: 2.4, nBot: 3.0, tuck: 0.1 }),
    stn(-0.16, 0.24, 0.72, 0.90, { nTop: 2.4, nBot: 3.0, tuck: 0.1 }),
  ], sh.engineMat, { radial: 14 }));

  // driver helmet + visor + crown stripe
  const hPos = new THREE.Vector3(0, 0.895, 0.24);
  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.158, 20, 14), sh.helmetMat);
  helmet.position.copy(hPos); helmet.scale.set(1, 0.98, 1.1);
  add(helmet);
  const stripe = new THREE.Mesh(new THREE.SphereGeometry(0.161, 18, 5, 0, Math.PI * 2, 0.30, 0.30), accent);
  stripe.position.copy(hPos); stripe.scale.copy(helmet.scale);
  add(stripe);
  const visor = new THREE.Mesh(new THREE.SphereGeometry(0.164, 16, 8, Math.PI / 2 - 0.82, 1.64, 1.14, 0.40), glass);
  visor.position.copy(hPos); visor.scale.copy(helmet.scale);
  add(visor);

  // halo (closed tube ring + centre pillar)
  add(tubeMesh([
    [0, 0.905, 0.70], [0.235, 0.895, 0.575], [0.345, 0.88, 0.30], [0.36, 0.87, 0.0],
    [0.295, 0.865, -0.22], [0.11, 0.86, -0.31], [-0.11, 0.86, -0.31], [-0.295, 0.865, -0.22],
    [-0.36, 0.87, 0.0], [-0.345, 0.88, 0.30], [-0.235, 0.895, 0.575],
  ], 0.034, dark, { closed: true, segs: 44, radial: 8 }));
  add(tubeMesh([[0, 0.905, 0.70], [0, 0.80, 0.82], [0, 0.62, 0.94]], 0.036, dark, { segs: 8, radial: 8 }));

  // mirrors
  for (const side of sides) {
    const pod = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 8), body);
    pod.scale.set(0.058, 0.038, 0.085);
    pod.position.set(side * 0.44, 0.845, 0.72);
    add(pod);
    add(strutMesh(side * 0.36, 0.80, 0.72, side * 0.43, 0.84, 0.72, 0.013, dark));
    const mir = new THREE.Mesh(new THREE.CircleGeometry(0.04, 10), glass);
    mir.scale.set(1, 0.7, 1); mir.rotation.y = Math.PI; mir.position.set(side * 0.44, 0.845, 0.638);
    add(mir);
  }

  // engine cover / shark fin / airbox
  add(loftMesh([
    stn(-0.42, 0.395, 0.13, 0.84, { nTop: 2.9, nBot: 3.5, tuck: 0.14 }),
    stn(-0.72, 0.375, 0.13, 0.93, { nTop: 2.7, nBot: 3.5, tuck: 0.16 }),
    stn(-1.08, 0.32, 0.14, 0.90, { nTop: 2.6, nBot: 3.5, tuck: 0.18 }),
    stn(-1.45, 0.245, 0.16, 0.78, { nTop: 2.6, nBot: 3.5, tuck: 0.2 }),
    stn(-1.80, 0.165, 0.20, 0.62, { nTop: 2.5, nBot: 3.5, tuck: 0.2 }),
    stn(-2.02, 0.105, 0.24, 0.50, { nTop: 2.3, nBot: 3.3, tuck: 0.2 }),
    stn(-2.12, 0.06, 0.28, 0.42, { nTop: 2.2, nBot: 3.0, tuck: 0.2 }),
  ], body, { radial: 20 }));
  add(extrudeZY((sp) => {
    sp.moveTo(-0.60, 0.86);
    sp.bezierCurveTo(-1.05, 1.00, -1.55, 0.93, -2.02, 0.54);
    sp.lineTo(-1.92, 0.46);
    sp.bezierCurveTo(-1.50, 0.72, -1.08, 0.86, -0.60, 0.80);
    sp.closePath();
  }, 0.024, 0.008, accent, 0));
  add(loftMesh([
    stn(-0.27, 0.078, 0.86, 1.005, { nTop: 2.2, nBot: 3.0, tuck: 0.1 }),
    stn(-0.44, 0.115, 0.80, 1.02, { nTop: 2.2, nBot: 3.0, tuck: 0.1 }),
    stn(-0.72, 0.115, 0.78, 0.985, { nTop: 2.3, nBot: 3.0, tuck: 0.1 }),
    stn(-1.00, 0.09, 0.78, 0.92, { nTop: 2.4, nBot: 3.0, tuck: 0.1 }),
  ], body, { radial: 16 }));
  const airHole = plateMesh(ellipseShape(0.066, 0.062), sh.engineMat);
  airHole.position.set(0, 0.935, -0.268);
  add(airHole);
  if (C.finH >= 1.15) {
    const fh = 0.14 * (C.finH - 1);
    add(extrudeZY((sp) => {
      sp.moveTo(-0.78, 0.95); sp.lineTo(-1.30, 1.01 + fh); sp.lineTo(-1.94, 0.78 + fh * 0.62); sp.lineTo(-1.94, 0.53); sp.closePath();
    }, 0.032, 0.008, body, 0));
    add(extrudeZY((sp) => {
      sp.moveTo(-0.82, 0.955); sp.lineTo(-1.30, 1.012 + fh); sp.lineTo(-1.94, 0.782 + fh * 0.62); sp.lineTo(-1.94, 0.74 + fh * 0.55); sp.lineTo(-1.30, 0.965 + fh); sp.lineTo(-0.82, 0.925); sp.closePath();
    }, 0.036, 0.006, accent, 0));
  }
  if (C.canopy) {
    const can = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 12), glass);
    can.scale.set(0.36, 0.265, 0.72); can.position.set(0, 0.80, 0.22);
    add(can);
    add(extrudeZY((sp) => { sp.moveTo(-0.55, 1.0); sp.quadraticCurveTo(0.15, 1.12, 0.86, 0.78); sp.lineTo(0.86, 0.70); sp.quadraticCurveTo(0.15, 1.03, -0.55, 0.94); sp.closePath(); }, 0.045, 0.006, body, 0));
  }

  // sidepods with coke-bottle waist, undercut + accent spine + dark intake
  for (const side of sides) {
    const pod = [
      stn(0.74, 0.16, 0.36, 0.60, { cx: side * 0.52, nTop: 2.5, nBot: 2.3, tuck: 0.24 }),
      stn(0.48, 0.245, 0.22, 0.665, { cx: side * 0.545, nTop: 2.6, nBot: 2.7, tuck: 0.34 }),
      stn(0.05, 0.275, 0.15, 0.685, { cx: side * 0.525, nTop: 2.7, nBot: 2.9, tuck: 0.40 }),
      stn(-0.45, 0.245, 0.15, 0.64, { cx: side * 0.465, nTop: 2.7, nBot: 3.0, tuck: 0.42 }),
      stn(-0.95, 0.175, 0.15, 0.53, { cx: side * 0.365, nTop: 2.8, nBot: 3.1, tuck: 0.42 }),
      stn(-1.40, 0.095, 0.17, 0.40, { cx: side * 0.25, nTop: 2.8, nBot: 3.1, tuck: 0.34 }),
      stn(-1.62, 0.052, 0.22, 0.33, { cx: side * 0.21, nTop: 2.6, nBot: 3.0, tuck: 0.28 }),
    ];
    // per-chassis sidepod volume (volume / undercut zero-pod / wide muscle pods)
    const podM = pod.map((p) => ({ ...p, z: -0.4 + (p.z + 0.4) * C.podL, hw: p.hw * C.podW, yTop: 0.15 + (p.yTop - 0.15) * C.podH }));
    add(loftMesh(podM, body, { radial: 18 }));
    const spine = podM.map((p) => ({
      z: p.z, cx: p.cx, hw: Math.max(0.028, p.hw * 0.36), yBot: p.yTop - 0.035, yTop: p.yTop + 0.012,
      nTop: 2.2, nBot: 2.6, tuck: 0.1,
    }));
    add(loftMesh(spine, accent, { radial: 10 }));
    const mouth = plateMesh(ellipseShape(0.112 * Math.min(1.15, C.podW), 0.092 * Math.min(1.12, C.podH)), sh.engineMat);
    mouth.position.set(side * 0.52, 0.485, 0.743);
    add(mouth);
  }

  // bargeboards
  for (const side of sides) {
    add(extrudeZY((sp) => {
      sp.moveTo(0.66, 0.11);
      sp.bezierCurveTo(0.84, 0.19, 0.93, 0.32, 0.91, 0.48);
      sp.lineTo(0.83, 0.48);
      sp.bezierCurveTo(0.83, 0.35, 0.76, 0.24, 0.62, 0.15);
      sp.closePath();
    }, 0.024, 0.008, dark, side * 0.78));
  }

  // front wing: 3 curved elements + endplates + nose struts (spoiler option = front-wing aero style)
  const spoilerId = s.spoiler || 'none';
  const fwParts = [];
  const fwadd = (m) => { fwParts.push(m); return m; };
  fwadd(wingElement(0.42, 0.052, 1.72, dark, 0.092, 2.56, 0.16));
  fwadd(wingElement(0.30, 0.040, 1.66, dark, 0.150, 2.54, 0.34));
  fwadd(wingElement(0.23, 0.036, 1.58, spoilerId === 'lip' ? dark : accent, 0.208, 2.50, 0.54));
  if (spoilerId === 'high') fwadd(wingElement(0.16, 0.030, 1.50, accent, 0.255, 2.46, 0.64));
  if (C.wingLayers >= 3) fwadd(wingElement(0.13, 0.026, 1.42, accent, 0.298, 2.42, 0.74));
  for (const side of sides) {
    fwadd(extrudeZY((sp) => {
      sp.moveTo(2.06, 0.05);
      sp.bezierCurveTo(2.26, 0.06, 2.48, 0.12, 2.64, 0.115);
      sp.lineTo(2.67, 0.15);
      sp.bezierCurveTo(2.56, 0.27, 2.34, 0.335, 2.12, 0.31);
      sp.bezierCurveTo(2.04, 0.24, 2.02, 0.12, 2.06, 0.05);
      sp.closePath();
    }, 0.028, 0.01, accent, side * 0.89));
    add(strutMesh(side * 0.085, 0.265, 2.24, side * 0.085, 0.175, 2.34, 0.022, dark));
  }
  const fwScale = { none: 1.0, lip: 0.88, gt: 1.08, high: 1.18 }[spoilerId] ?? 1.0;
  s.group.add(scaleGroupY(fwParts, 0.05, fwScale));

  // rear wing: endplates + main plane + DRS flap + pylons + beam wing (spoiler option scales the aero package)
  const wingParts = [];
  const wadd = (m) => { wingParts.push(m); return m; };
  for (const side of sides) {
    wadd(extrudeZY((sp) => {
      sp.moveTo(-1.94, 0.70);
      sp.bezierCurveTo(-1.90, 0.90, -1.96, 1.09, -2.12, 1.17);
      sp.bezierCurveTo(-2.20, 1.21, -2.30, 1.225, -2.36, 1.22);
      sp.bezierCurveTo(-2.42, 1.08, -2.40, 0.84, -2.31, 0.70);
      sp.lineTo(-2.16, 0.68);
      sp.closePath();
    }, 0.032, 0.012, accent, side * 0.60));
  }
  wadd(wingElement(0.34, 0.054, 1.16, dark, 0.96, -2.00, 0.18));
  const wingPivot = new THREE.Group();
  wingPivot.position.set(0, 1.075, -2.12);
  const drsWing = new THREE.Group();
  drsWing.add(wingElement(0.28, 0.040, 1.14, body, 0, 0.0, 0.24));
  wingPivot.add(drsWing);
  wadd(wingPivot);
  s.drsWing = drsWing;
  wadd(wingElement(0.17, 0.034, 1.08, dark, 0.575, -2.08, 0.20));
  if (spoilerId === 'gt') wadd(wingElement(0.12, 0.026, 1.12, accent, 1.05, -2.17, 0.42));
  if (spoilerId === 'high') wadd(wingElement(0.15, 0.030, 1.16, accent, 1.085, -2.19, 0.48));
  if (C.wingLayers >= 3) wadd(wingElement(0.12, 0.026, 1.10, accent, 1.118, -2.15, 0.5));
  for (const side of sides) {
    wadd(extrudeZY((sp) => {
      sp.moveTo(-1.80, 0.50);
      sp.quadraticCurveTo(-1.90, 0.72, -2.08, 0.91);
      sp.lineTo(-2.19, 0.90);
      sp.quadraticCurveTo(-2.04, 0.70, -1.98, 0.45);
      sp.closePath();
    }, 0.028, 0.008, dark, side * 0.20));
  }
  const wingScale = { none: 1.0, lip: 0.84, gt: 1.10, high: 1.24 }[spoilerId] ?? 1.0;
  s.group.add(scaleGroupY(wingParts, 0.68, wingScale));

  // diffuser + fins + crash structure + rain light
  add(extrudeZY((sp) => {
    sp.moveTo(-1.84, 0.05);
    sp.lineTo(-2.28, 0.05);
    sp.quadraticCurveTo(-2.33, 0.19, -2.31, 0.36);
    sp.lineTo(-2.20, 0.34);
    sp.bezierCurveTo(-2.14, 0.22, -2.02, 0.13, -1.88, 0.10);
    sp.closePath();
  }, 0.92, 0.014, dark, 0));
  for (const fx of [-0.36, -0.18, 0, 0.18, 0.36]) {
    add(extrudeZY((sp) => {
      sp.moveTo(-1.88, 0.04);
      sp.lineTo(-2.34, 0.04);
      sp.lineTo(-2.34, 0.29);
      sp.quadraticCurveTo(-2.10, 0.16, -1.90, 0.072);
      sp.closePath();
    }, 0.02, 0.006, dark, fx));
  }
  add(loftMesh([
    stn(-1.88, 0.17, 0.24, 0.58, { nTop: 2.6, nBot: 3.0, tuck: 0.15 }),
    stn(-2.14, 0.115, 0.30, 0.54, { nTop: 2.6, nBot: 3.0, tuck: 0.15 }),
    stn(-2.25, 0.085, 0.33, 0.51, { nTop: 2.4, nBot: 3.0, tuck: 0.1 }),
  ], dark, { radial: 12 }));
  const rain = plateMesh(roundedRectShapeVia(0.075, 0.105, 0.024), s.tailMat);
  rain.rotation.y = Math.PI;
  rain.position.set(0, 0.435, -2.256);
  add(rain);
  s.tailSprites.push({ pos: [0, 0.435, -2.36], scale: 0.5 });
  // exhaust / diffuser tip variants (single / twin / quad)
  const exId = s.exhaust || 'single';
  const exTips = exId === 'single' ? [[0, 0.42, 0.07]]
    : exId === 'twin' ? [[-0.12, 0.42, 0.055], [0.12, 0.42, 0.055]]
      : [[-0.08, 0.40, 0.042], [0.08, 0.40, 0.042], [-0.22, 0.45, 0.042], [0.22, 0.45, 0.042]];
  for (const [tx, ty, tr] of exTips) {
    const tip = new THREE.Mesh(new THREE.CylinderGeometry(tr, tr * 0.92, 0.14, 14, 1, true).rotateX(Math.PI / 2), sh.chromeMat);
    tip.position.set(tx, ty, -2.245);
    add(tip);
    const inner = new THREE.Mesh(new THREE.CircleGeometry(tr * 0.82, 12), sh.engineMat);
    inner.rotation.y = Math.PI; inner.position.set(tx, ty, -2.256);
    add(inner);
    s.flameSpots.push([tx, ty, -2.38]);
  }

  // suspension wishbones + pushrods + driveshafts
  for (const side of sides) {
    add(strutMesh(side * 0.30, 0.51, 1.32, side * 0.77, 0.45, 1.55, 0.018, dark));
    add(strutMesh(side * 0.30, 0.49, 1.74, side * 0.77, 0.45, 1.58, 0.018, dark));
    add(strutMesh(side * 0.27, 0.22, 1.32, side * 0.77, 0.28, 1.55, 0.018, dark));
    add(strutMesh(side * 0.27, 0.21, 1.74, side * 0.77, 0.28, 1.58, 0.018, dark));
    add(strutMesh(side * 0.34, 0.55, 1.45, side * 0.75, 0.34, 1.60, 0.014, dark));
    add(strutMesh(side * 0.21, 0.46, -1.36, side * 0.78, 0.47, -1.49, 0.018, dark));
    add(strutMesh(side * 0.16, 0.44, -1.66, side * 0.78, 0.47, -1.53, 0.018, dark));
    add(strutMesh(side * 0.21, 0.20, -1.36, side * 0.78, 0.26, -1.49, 0.018, dark));
    add(strutMesh(side * 0.16, 0.20, -1.66, side * 0.78, 0.26, -1.53, 0.018, dark));
    add(strutMesh(side * 0.21, 0.27, -1.51, side * 0.80, 0.365, -1.51, 0.030, dark));
  }

  // wheels: wide slick tyres w/ red sidewall band, alloy face from wheelStyle, brake disc + caliper
  const wsF = normWheelStyle(s.wheelStyle);
  const wheelOpts = [
    { x: 0.93, z: 1.55, radius: 0.36, width: 0.34, rimR: 0.235, style: wsF, isFront: true, band: 0xff2d3a },
    { x: -0.93, z: 1.55, radius: 0.36, width: 0.34, rimR: 0.235, style: wsF, isFront: true, band: 0xff2d3a },
    { x: 0.95, z: -1.51, radius: 0.365, width: 0.40, rimR: 0.235, style: wsF, isFront: false, band: 0xff2d3a },
    { x: -0.95, z: -1.51, radius: 0.365, width: 0.40, rimR: 0.235, style: wsF, isFront: false, band: 0xff2d3a },
  ];
  for (const o of wheelOpts) makeWheel(s, o);
  s.wheelRadius = 0.36;
  // signature F1 chassis parts: front arch wings (fender arcs) + X fins on the engine cover
  if (C.archWing) {
    for (const side of sides) {
      add(extrudeZY((sp) => {
        const r = 0.47, zc = 1.55, yc = 0.36, n = 14;
        for (let i = 0; i <= n; i++) { const a = Math.PI * (0.12 + 0.76 * i / n); const zz = zc + Math.cos(a) * r * 1.08, yy = yc + Math.sin(a) * r; if (i === 0) sp.moveTo(zz, yy); else sp.lineTo(zz, yy); }
        for (let i = n; i >= 0; i--) { const a = Math.PI * (0.12 + 0.76 * i / n); sp.lineTo(zc + Math.cos(a) * r * 0.84, yc + Math.sin(a) * r * 0.82); }
        sp.closePath();
      }, 0.26, 0.02, accent, side * 0.70));
      add(strutMesh(side * 0.42, 0.56, 1.64, side * 0.64, 0.42, 1.55, 0.02, dark));
    }
  }
  if (C.xFins) {
    for (const side of sides) {
      add(extrudeZY((sp) => { sp.moveTo(-1.0, 0.62); sp.lineTo(-1.5, 0.86); sp.lineTo(-1.55, 0.82); sp.lineTo(-1.05, 0.56); sp.closePath(); }, 0.03, 0.008, accent, side * 0.30));
      add(extrudeZY((sp) => { sp.moveTo(-1.0, 0.86); sp.lineTo(-1.5, 0.62); sp.lineTo(-1.55, 0.66); sp.lineTo(-1.05, 0.92); sp.closePath(); }, 0.03, 0.008, accent, side * 0.30));
    }
  }
  addTierKitF1(s, add, sides);
  addMerged(s, parts);
}

// Tier-specific aero kits for the open-wheel machine:
// 0 rookie stock · 1 sport (canards + endplate fins) · 2 pro (double canards, floor winglets, engine-cover stripe) ·
// 3 hyper (triple canards, extra front flap, accent airbox collar, glowing diffuser trim).
function addTierKitF1(s, add, sides) {
  const sh = s.sh, body = s.bodyMat, accent = s.accentMat, dark = sh.darkMat;
  const tier = s.tier | 0;
  if (tier <= 0) return;
  const nCan = tier >= 3 ? 3 : tier >= 2 ? 2 : 1;
  for (const side of sides) {
    for (let i = 0; i < nCan; i++) {
      const z0 = 2.0 - i * 0.13;
      const y = 0.35 + i * 0.052;
      const xIn = 0.17 + i * 0.018;
      add(canardMesh(side, xIn, xIn + 0.17 + tier * 0.022, z0, 0.15 + tier * 0.012, 0.09 + tier * 0.01, i === 0 ? accent : dark, y));
    }
    if (tier >= 1) {
      // front wing endplate top fin (accent)
      add(extrudeZY((sp) => {
        sp.moveTo(2.14, 0.30); sp.lineTo(2.32, 0.315); sp.lineTo(2.52, 0.42 + 0.02 * tier); sp.lineTo(2.30, 0.36); sp.closePath();
      }, 0.03, 0.008, accent, side * 0.90));
    }
    if (tier >= 2) {
      // floor edge winglets (two levels on tier 3)
      add(extrudeXZ((sp) => {
        const a = side * 0.66, b = side * (0.87 + tier * 0.02);
        sp.moveTo(a, 0.60); sp.lineTo(b, 0.30); sp.lineTo(b, -0.30); sp.lineTo(a, 0.02); sp.closePath();
      }, 0.02, 0.006, dark, 0.145));
      if (tier >= 3) add(extrudeXZ((sp) => {
        const a = side * 0.64, b = side * 0.90;
        sp.moveTo(a, -0.55); sp.lineTo(b, -0.80); sp.lineTo(b, -1.35); sp.lineTo(a, -1.15); sp.closePath();
      }, 0.018, 0.005, accent, 0.155));
      // sidepod top winglet
      add(extrudeXZ((sp) => {
        const a = side * 0.55, b = side * (0.70 + 0.04 * (tier - 2));
        sp.moveTo(a, 0.02); sp.lineTo(b, -0.18); sp.lineTo(b, -0.52); sp.lineTo(a, -0.40); sp.closePath();
      }, 0.016, 0.005, accent, 0.675));
    }
  }
  if (tier >= 2) {
    // engine cover centre stripe (two-tone livery)
    add(loftMesh([
      stn(-0.74, 0.050, 0.925, 0.948, { nTop: 2.2, nBot: 2.4, tuck: 0 }),
      stn(-1.08, 0.045, 0.890, 0.916, { nTop: 2.2, nBot: 2.4, tuck: 0 }),
      stn(-1.45, 0.036, 0.768, 0.796, { nTop: 2.2, nBot: 2.4, tuck: 0 }),
      stn(-1.80, 0.028, 0.606, 0.636, { nTop: 2.2, nBot: 2.4, tuck: 0 }),
    ], accent, { radial: 10 }));
  }
  if (tier >= 3) {
    // extra front wing flap
    add(wingElement(0.13, 0.026, 1.46, accent, 0.268, 2.44, 0.70));
    // accent collar around the airbox intake
    add(loftMesh([
      stn(-0.24, 0.098, 0.855, 1.018, { nTop: 2.2, nBot: 3.0, tuck: 0.1 }),
      stn(-0.31, 0.105, 0.845, 1.022, { nTop: 2.2, nBot: 3.0, tuck: 0.1 }),
    ], accent, { radial: 16 }));
    // glowing diffuser trim strip
    const glow = new THREE.MeshBasicMaterial({ color: s.accentColor ?? 0xffb020 });
    s.ownMats.push(glow);
    add(extrudeXZ((sp) => {
      sp.moveTo(0.0, -2.36); sp.lineTo(0.44, -2.35); sp.lineTo(0.47, -2.31); sp.lineTo(0.0, -2.33);
      sp.lineTo(-0.47, -2.31); sp.lineTo(-0.44, -2.35); sp.closePath();
    }, 0.016, 0.004, glow, 0.09));
  }
}

function roundedRectShapeVia(w, h, r) {
  const sp = new THREE.Shape();
  roundedRectPath(sp, 0, 0, w, h, r);
  return sp;
}

// Collapse a list of static body meshes into one mesh per material (huge draw-call saver for old iPads).
function addMerged(s, parts) {
  const buckets = new Map();
  for (const m of parts) {
    if (!m.isMesh) { s.group.add(m); continue; }
    m.updateMatrix();
    const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
    g.applyMatrix4(m.matrix);
    if (!g.attributes.normal) g.computeVertexNormals();
    if (!g.attributes.uv) {
      g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    }
    const key = m.material.uuid;
    if (!buckets.has(key)) buckets.set(key, { mat: m.material, list: [] });
    buckets.get(key).list.push(g);
    m.geometry.dispose();
  }
  for (const { mat, list } of buckets.values()) {
    let total = 0;
    for (const g of list) total += g.attributes.position.count;
    const pos = new Float32Array(total * 3), nrm = new Float32Array(total * 3), uv = new Float32Array(total * 2);
    let o = 0;
    for (const g of list) {
      pos.set(g.attributes.position.array, o * 3);
      nrm.set(g.attributes.normal.array, o * 3);
      uv.set(g.attributes.uv.array, o * 2);
      o += g.attributes.position.count;
      g.dispose();
    }
    const merged = new THREE.BufferGeometry();
    merged.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    merged.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
    merged.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    s.group.add(new THREE.Mesh(merged, mat));
  }
}

// ---------------------------------------------------------------------------
// Coupes (DRIFT JDM fastback / STREET mid-engine GT)
// ---------------------------------------------------------------------------
function buildCoupe(s, drift) {
  const sh = s.sh, body = s.bodyMat, accent = s.accentMat, dark = sh.darkMat, glass = sh.glassMat;
  const C = (s.chassis && s.chassis.podW == null) ? s.chassis : COUPE_TUNE_DEFAULT;
  const parts = [];
  const add = (m) => { parts.push(m); return m; };
  const sides = [1, -1];

  // ---- main curved body hull ----
  let bodyStations = drift ? [
    stn(2.18, 0.44, 0.20, 0.47, { nTop: 3.0, nBot: 4.2, tuck: 0.05 }),
    stn(2.06, 0.63, 0.165, 0.55, { nTop: 3.0, nBot: 4.4, tuck: 0.06 }),
    stn(1.84, 0.78, 0.155, 0.65, { nTop: 3.1, nBot: 4.6, tuck: 0.06 }),
    stn(1.44, 0.86, 0.15, 0.755, { nTop: 3.2, nBot: 4.8, tuck: 0.06 }),
    stn(0.96, 0.86, 0.15, 0.80, { nTop: 3.2, nBot: 4.8, tuck: 0.06 }),
    stn(0.46, 0.86, 0.145, 0.84, { nTop: 3.2, nBot: 4.8, tuck: 0.06 }),
    stn(-0.20, 0.865, 0.145, 0.865, { nTop: 3.2, nBot: 4.8, tuck: 0.06 }),
    stn(-0.76, 0.895, 0.145, 0.885, { nTop: 3.2, nBot: 4.8, tuck: 0.06 }),
    stn(-1.38, 0.925, 0.155, 0.875, { nTop: 3.2, nBot: 4.8, tuck: 0.06 }),
    stn(-1.86, 0.855, 0.185, 0.865, { nTop: 3.0, nBot: 4.6, tuck: 0.06 }),
    stn(-2.10, 0.80, 0.225, 0.89, { nTop: 2.9, nBot: 4.4, tuck: 0.05 }),
    stn(-2.24, 0.71, 0.28, 0.915, { nTop: 2.8, nBot: 4.2, tuck: 0.05 }),
    stn(-2.31, 0.60, 0.36, 0.89, { nTop: 2.6, nBot: 4.0, tuck: 0.04 }),
  ] : [
    stn(2.28, 0.40, 0.23, 0.425, { nTop: 2.8, nBot: 4.2, tuck: 0.05 }),
    stn(2.14, 0.60, 0.18, 0.505, { nTop: 3.0, nBot: 4.4, tuck: 0.06 }),
    stn(1.88, 0.78, 0.16, 0.60, { nTop: 3.1, nBot: 4.6, tuck: 0.06 }),
    stn(1.46, 0.87, 0.15, 0.71, { nTop: 3.2, nBot: 4.8, tuck: 0.06 }),
    stn(1.00, 0.87, 0.145, 0.76, { nTop: 3.2, nBot: 4.8, tuck: 0.06 }),
    stn(0.42, 0.87, 0.14, 0.81, { nTop: 3.2, nBot: 4.8, tuck: 0.06 }),
    stn(-0.22, 0.88, 0.14, 0.87, { nTop: 3.2, nBot: 4.8, tuck: 0.06 }),
    stn(-0.80, 0.95, 0.15, 0.95, { nTop: 3.2, nBot: 4.8, tuck: 0.06 }),
    stn(-1.36, 1.00, 0.16, 0.95, { nTop: 3.2, nBot: 4.8, tuck: 0.06 }),
    stn(-1.84, 0.95, 0.18, 0.92, { nTop: 3.1, nBot: 4.6, tuck: 0.06 }),
    stn(-2.14, 0.87, 0.22, 0.90, { nTop: 3.0, nBot: 4.4, tuck: 0.05 }),
    stn(-2.28, 0.78, 0.29, 0.895, { nTop: 2.8, nBot: 4.2, tuck: 0.05 }),
    stn(-2.34, 0.66, 0.38, 0.85, { nTop: 2.6, nBot: 4.0, tuck: 0.04 }),
  ];
  bodyStations = morphStations(bodyStations, C, 'body');
  add(loftMesh(bodyStations, body, { radial: 24 }));

  // ---- tinted glass greenhouse ----
  let glassStations = drift ? [
    stn(0.98, 0.64, 0.74, 0.825, { nTop: 2.5, nBot: 3.4, tuck: 0.1 }),
    stn(0.66, 0.63, 0.76, 1.00, { nTop: 2.5, nBot: 3.4, tuck: 0.1 }),
    stn(0.30, 0.60, 0.76, 1.16, { nTop: 2.5, nBot: 3.4, tuck: 0.1 }),
    stn(-0.14, 0.59, 0.76, 1.235, { nTop: 2.5, nBot: 3.4, tuck: 0.1 }),
    stn(-0.64, 0.58, 0.76, 1.215, { nTop: 2.5, nBot: 3.4, tuck: 0.1 }),
    stn(-1.10, 0.56, 0.76, 1.08, { nTop: 2.5, nBot: 3.4, tuck: 0.1 }),
    stn(-1.52, 0.52, 0.76, 0.93, { nTop: 2.5, nBot: 3.4, tuck: 0.1 }),
    stn(-1.74, 0.46, 0.76, 0.855, { nTop: 2.5, nBot: 3.4, tuck: 0.1 }),
  ] : [
    stn(1.06, 0.605, 0.71, 0.785, { nTop: 2.5, nBot: 3.4, tuck: 0.1 }),
    stn(0.72, 0.595, 0.73, 0.95, { nTop: 2.5, nBot: 3.4, tuck: 0.1 }),
    stn(0.40, 0.57, 0.75, 1.065, { nTop: 2.5, nBot: 3.4, tuck: 0.1 }),
    stn(0.04, 0.55, 0.77, 1.135, { nTop: 2.5, nBot: 3.4, tuck: 0.1 }),
    stn(-0.38, 0.54, 0.79, 1.15, { nTop: 2.5, nBot: 3.4, tuck: 0.1 }),
    stn(-0.84, 0.52, 0.81, 1.08, { nTop: 2.5, nBot: 3.4, tuck: 0.1 }),
    stn(-1.24, 0.50, 0.82, 0.965, { nTop: 2.5, nBot: 3.4, tuck: 0.1 }),
    stn(-1.55, 0.46, 0.82, 0.915, { nTop: 2.5, nBot: 3.4, tuck: 0.1 }),
  ];
  glassStations = morphStations(glassStations, C, 'glass');
  add(loftMesh(glassStations, glass, { radial: 22 }));

  // ---- body-colour roof cap ----
  let roofStations = drift ? [
    stn(0.34, 0.465, 1.05, 1.158, { nTop: 2.4, nBot: 2.8, tuck: 0.04 }),
    stn(0.08, 0.49, 1.12, 1.235, { nTop: 2.4, nBot: 2.8, tuck: 0.04 }),
    stn(-0.22, 0.50, 1.15, 1.252, { nTop: 2.4, nBot: 2.8, tuck: 0.04 }),
    stn(-0.60, 0.49, 1.135, 1.232, { nTop: 2.4, nBot: 2.8, tuck: 0.04 }),
    stn(-0.95, 0.45, 1.05, 1.142, { nTop: 2.4, nBot: 2.8, tuck: 0.04 }),
  ] : [
    stn(0.42, 0.45, 0.975, 1.075, { nTop: 2.4, nBot: 2.8, tuck: 0.04 }),
    stn(0.14, 0.47, 1.025, 1.133, { nTop: 2.4, nBot: 2.8, tuck: 0.04 }),
    stn(-0.16, 0.48, 1.045, 1.16, { nTop: 2.4, nBot: 2.8, tuck: 0.04 }),
    stn(-0.50, 0.47, 1.025, 1.143, { nTop: 2.4, nBot: 2.8, tuck: 0.04 }),
    stn(-0.80, 0.44, 0.975, 1.097, { nTop: 2.4, nBot: 2.8, tuck: 0.04 }),
  ];
  roofStations = morphStations(roofStations, C, 'roof');
  add(loftMesh(roofStations, body, { radial: 18 }));

  // ---- pillars: flush gloss-black A / B / C pillars hugging the glass surface ----
  {
    const aZ = (drift ? [0.99, 0.84, 0.68, 0.52, 0.36] : [1.07, 0.90, 0.72, 0.56, 0.42]).map((z) => mapCabinZ(z, C));
    const aT = [0.30, 0.42, 0.55, 0.66, 0.76];
    const cZ = (drift ? [-0.84, -1.00, -1.20, -1.45, -1.74] : [-0.72, -0.90, -1.10, -1.30, -1.54]).map((z) => mapCabinZ(z, C));
    const cT = drift ? [0.78, 0.70, 0.62, 0.52, 0.42] : [0.62, 0.58, 0.54, 0.48, 0.42];
    const bZ0 = mapCabinZ(drift ? -0.26 : -0.18, C);
    const bZs = [bZ0 + 0.02, bZ0 + 0.01, bZ0, bZ0 - 0.01, bZ0 - 0.02];
    const bTs = [0.20, 0.40, 0.60, 0.80, 0.98];
    for (const side of sides) {
      add(surfaceTube(glassStations, aZ, aT, drift ? 0.023 : 0.021, glass, 0.30, 18, side));
      add(surfaceTube(glassStations, cZ, cT, drift ? 0.034 : 0.032, glass, 0.32, 20, side));
      add(surfaceTube(glassStations, bZs, bTs, 0.020, glass, 0.30, 12, side));
    }
  }

  // ---- wheels + fender flares ----
  const wsC = normWheelStyle(s.wheelStyle);
  if (drift) {
    const camber = 0.055;
    makeWheel(s, { x: 0.825, z: 1.36, radius: 0.34, width: 0.27, rimR: 0.228, style: wsC, isFront: true, camber: 0.035 });
    makeWheel(s, { x: -0.825, z: 1.36, radius: 0.34, width: 0.27, rimR: 0.228, style: wsC, isFront: true, camber: 0.035 });
    makeWheel(s, { x: 0.86, z: -1.38, radius: 0.345, width: 0.345, rimR: 0.225, style: wsC, isFront: false, camber });
    makeWheel(s, { x: -0.86, z: -1.38, radius: 0.345, width: 0.345, rimR: 0.225, style: wsC, isFront: false, camber });
    for (const side of sides) {
      add(flareMesh(side * 0.862, 1.36, 0.34, 0.375, 0.028, body, -0.36, Math.PI + 0.36, 1.15));
      add(flareMesh(side * 0.93, -1.38, 0.345, 0.42, 0.032, body, -0.36, Math.PI + 0.36, 1.2));
    }
  } else {
    makeWheel(s, { x: 0.825, z: 1.42, radius: 0.34, width: 0.265, rimR: 0.24, style: wsC, isFront: true, camber: 0.02 });
    makeWheel(s, { x: -0.825, z: 1.42, radius: 0.34, width: 0.265, rimR: 0.24, style: wsC, isFront: true, camber: 0.02 });
    makeWheel(s, { x: 0.86, z: -1.36, radius: 0.345, width: 0.315, rimR: 0.245, style: wsC, isFront: false, camber: 0.03 });
    makeWheel(s, { x: -0.86, z: -1.36, radius: 0.345, width: 0.315, rimR: 0.245, style: wsC, isFront: false, camber: 0.03 });
    for (const side of sides) {
      add(flareMesh(side * 0.87, 1.42, 0.34, 0.365, 0.023, body, -0.36, Math.PI + 0.36, 1.1));
      add(flareMesh(side * 0.946, -1.36, 0.345, 0.412, 0.027, body, -0.36, Math.PI + 0.36, 1.15));
    }
  }
  s.wheelRadius = 0.34;

  // ---- aero bits: splitter (trimmed to a natural length just past the nose tip), side skirts, diffuser ----
  add(extrudeXZ((sp) => {
    if (drift) {
      sp.moveTo(0.0, 2.215);
      sp.quadraticCurveTo(0.40, 2.21, 0.62, 2.10);
      sp.lineTo(0.78, 2.00);
      sp.lineTo(0.83, 1.90);
      sp.lineTo(-0.83, 1.90);
      sp.lineTo(-0.78, 2.00);
      sp.lineTo(-0.62, 2.10);
      sp.quadraticCurveTo(-0.40, 2.21, 0.0, 2.215);
    } else {
      sp.moveTo(0.0, 2.29);
      sp.quadraticCurveTo(0.38, 2.285, 0.60, 2.17);
      sp.lineTo(0.76, 2.06);
      sp.lineTo(0.82, 1.95);
      sp.lineTo(-0.82, 1.95);
      sp.lineTo(-0.76, 2.06);
      sp.lineTo(-0.60, 2.17);
      sp.quadraticCurveTo(-0.38, 2.285, 0.0, 2.29);
    }
    sp.closePath();
  }, 0.028, 0.014, dark, drift ? 0.105 : 0.108));

  for (const side of sides) {
    add(extrudeZY((sp) => {
      sp.moveTo(0.91, 0.135);
      sp.lineTo(-0.91, 0.135);
      sp.lineTo(-0.91, 0.24);
      sp.quadraticCurveTo(0, 0.20, 0.91, 0.24);
      sp.closePath();
    }, 0.055, 0.012, dark, side * (drift ? 0.775 : 0.785)));
  }

  if (drift) {
    // carbon rear diffuser with fins + twin exhausts
    add(extrudeZY((sp) => {
      sp.moveTo(-1.84, 0.135);
      sp.lineTo(-2.23, 0.135);
      sp.quadraticCurveTo(-2.28, 0.22, -2.26, 0.36);
      sp.lineTo(-2.15, 0.35);
      sp.bezierCurveTo(-2.09, 0.25, -1.99, 0.19, -1.86, 0.165);
      sp.closePath();
    }, 1.00, 0.014, dark, 0));
    for (const fx of [-0.42, -0.21, 0, 0.21, 0.42]) {
      add(extrudeZY((sp) => {
        sp.moveTo(-1.88, 0.125);
        sp.lineTo(-2.26, 0.125);
        sp.lineTo(-2.26, 0.30);
        sp.quadraticCurveTo(-2.08, 0.22, -1.90, 0.155);
        sp.closePath();
      }, 0.022, 0.006, dark, fx));
    }
    addCoupeExhaust(s, drift, add);
  } else {
    // carbon rear diffuser + fins + exhausts
    add(extrudeZY((sp) => {
      sp.moveTo(-1.96, 0.14);
      sp.lineTo(-2.27, 0.14);
      sp.quadraticCurveTo(-2.32, 0.23, -2.30, 0.40);
      sp.lineTo(-2.19, 0.39);
      sp.bezierCurveTo(-2.13, 0.27, -2.05, 0.20, -1.98, 0.17);
      sp.closePath();
    }, 1.10, 0.014, dark, 0));
    for (const fx of [-0.48, -0.24, 0, 0.24, 0.48]) {
      add(extrudeZY((sp) => {
        sp.moveTo(-2.00, 0.13);
        sp.lineTo(-2.30, 0.13);
        sp.lineTo(-2.30, 0.33);
        sp.quadraticCurveTo(-2.14, 0.23, -2.02, 0.165);
        sp.closePath();
      }, 0.022, 0.006, dark, fx));
    }
    addCoupeExhaust(s, drift, add);
  }

  // ---- flush curved LED headlight slashes hugging the nose shoulders + dark grille ----
  if (drift) {
    for (const side of sides) {
      const geo = curvePatchGeo(bodyStations, {
        z0: 2.155, z1: 1.80, rows: 18, cols: 3, offset: 0.007,
        tCenter: (u) => 0.62 + 0.10 * u,
        halfWidth: (u) => 0.015 + 0.135 * Math.pow(Math.sin(Math.PI * Math.min(1, Math.max(0, 0.08 + u * 0.84))), 0.8),
      });
      if (side < 0) geo.scale(-1, 1, 1);
      add(new THREE.Mesh(geo, s.headMat));
      s.headSprites.push({ pos: [side * 0.50, 0.47, 2.12], scale: 0.75 });
    }
    // deep dark honeycomb grille (on the nose face) + slim DRL line above the LED slash
    const honey = honeycombTex(12, 4);
    s.ownTex.push(honey);
    const honeyMat = new THREE.MeshStandardMaterial({ map: honey, color: 0x6b7280, roughness: 0.62, metalness: 0.35, envMap: sh.envMap, envMapIntensity: 0.25 });
    s.ownMats.push(honeyMat);
    const grille = plateMesh(roundedRectShapeVia(0.74, 0.125, 0.040), honeyMat);
    grille.position.set(0, 0.322, 2.188);
    add(grille);
    const grilleFrame = plateMesh(roundedRectShapeVia(0.80, 0.165, 0.048), dark);
    grilleFrame.position.set(0, 0.322, 2.184);
    add(grilleFrame);
    for (const side of sides) {
      const drl = curvePatchGeo(bodyStations, {
        z0: 2.16, z1: 1.83, rows: 18, cols: 1, offset: 0.011,
        tCenter: (u) => 0.70 + 0.10 * u,
        halfWidth: () => 0.016,
      });
      if (side < 0) drl.scale(-1, 1, 1);
      add(new THREE.Mesh(drl, s.drlMat));
    }
  } else {
    for (const side of sides) {
      const geo = curvePatchGeo(bodyStations, {
        z0: 2.24, z1: 1.86, rows: 18, cols: 3, offset: 0.007,
        tCenter: (u) => 0.64 + 0.10 * u,
        halfWidth: (u) => 0.012 + 0.095 * Math.pow(Math.sin(Math.PI * Math.min(1, Math.max(0, 0.08 + u * 0.84))), 0.8),
      });
      if (side < 0) geo.scale(-1, 1, 1);
      add(new THREE.Mesh(geo, s.headMat));
      s.headSprites.push({ pos: [side * 0.45, 0.44, 2.19], scale: 0.7 });
    }
    const honey = honeycombTex(12, 4);
    s.ownTex.push(honey);
    const honeyMat = new THREE.MeshStandardMaterial({ map: honey, color: 0x6b7280, roughness: 0.62, metalness: 0.35, envMap: sh.envMap, envMapIntensity: 0.25 });
    s.ownMats.push(honeyMat);
    const grille = plateMesh(roundedRectShapeVia(0.72, 0.105, 0.040), honeyMat);
    grille.position.set(0, 0.308, 2.286);
    add(grille);
    const grilleFrame = plateMesh(roundedRectShapeVia(0.78, 0.145, 0.046), dark);
    grilleFrame.position.set(0, 0.308, 2.282);
    add(grilleFrame);
    for (const side of sides) {
      const drl = curvePatchGeo(bodyStations, {
        z0: 2.245, z1: 1.90, rows: 18, cols: 1, offset: 0.011,
        tCenter: (u) => 0.72 + 0.10 * u,
        halfWidth: () => 0.014,
      });
      if (side < 0) drl.scale(-1, 1, 1);
      add(new THREE.Mesh(drl, s.drlMat));
    }
  }

  // ---- tail lights ----
  if (drift) {
    // connected glowing LED blade
    add(tubeMesh([
      [-0.60, 0.725, -2.235], [-0.36, 0.745, -2.29], [0, 0.75, -2.305], [0.36, 0.745, -2.29], [0.60, 0.725, -2.235],
    ], 0.032, s.tailMat, { segs: 26, radial: 7 }));
    s.tailSprites.push({ pos: [0.56, 0.72, -2.34], scale: 0.85 }, { pos: [-0.56, 0.72, -2.34], scale: 0.85 });
  } else {
    // signature full-width light bar
    add(tubeMesh([
      [-0.72, 0.80, -2.24], [-0.45, 0.825, -2.31], [0, 0.835, -2.33], [0.45, 0.825, -2.31], [0.72, 0.80, -2.24],
    ], 0.030, s.tailMat, { segs: 28, radial: 7 }));
    for (const side of sides) {
      add(tubeMesh([
        [side * 0.72, 0.80, -2.24], [side * 0.78, 0.84, -2.19], [side * 0.80, 0.87, -2.12],
      ], 0.024, s.tailMat, { segs: 8, radial: 6 }));
    }
    s.tailSprites.push({ pos: [0.68, 0.81, -2.33], scale: 0.8 }, { pos: [-0.68, 0.81, -2.33], scale: 0.8 });
  }

  // ---- smoked 3D tail housings + secondary LED elements ----
  {
    if (drift) {
      const housing = plateMesh(roundedRectShapeVia(1.18, 0.105, 0.045), dark);
      housing.rotation.y = Math.PI; housing.position.set(0, 0.747, -2.282);
      add(housing);
      for (const side of sides) add(tubeMesh([[side * 0.50, 0.695, -2.296], [side * 0.55, 0.748, -2.300], [side * 0.51, 0.80, -2.292]], 0.017, s.tailMat, { segs: 8, radial: 6 }));
    } else {
      const housing = plateMesh(roundedRectShapeVia(1.36, 0.10, 0.042), dark);
      housing.rotation.y = Math.PI; housing.position.set(0, 0.828, -2.305);
      add(housing);
      for (const side of sides) {
        add(tubeMesh([[side * 0.36, 0.80, -2.318], [side * 0.46, 0.833, -2.326], [side * 0.55, 0.855, -2.312]], 0.016, s.tailMat, { segs: 8, radial: 6 }));
        add(tubeMesh([[side * 0.36, 0.848, -2.318], [side * 0.46, 0.82, -2.326], [side * 0.55, 0.80, -2.312]], 0.013, s.tailMat, { segs: 8, radial: 6 }));
      }
    }
  }

  // ---- mirrors ----
  for (const side of sides) {
    const mz = drift ? 0.78 : 0.86;
    const my = drift ? 0.895 : 0.875;
    const mx = drift ? 0.79 : 0.80;
    const pod = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 8), body);
    pod.scale.set(0.10, 0.055, 0.075);
    pod.position.set(side * mx, my, mz);
    add(pod);
    const glassM = new THREE.Mesh(new THREE.CircleGeometry(0.042, 10), glass);
    glassM.scale.set(1.25, 0.8, 1); glassM.rotation.y = Math.PI; glassM.position.set(side * mx, my, mz - 0.062);
    add(glassM);
    add(strutMesh(side * (mx - 0.12), my - 0.04, mz + 0.01, side * (mx - 0.02), my - 0.005, mz, 0.016, dark));
  }

  // ---- kind-specific styling ----
  if (drift) {
    // door number decal (curved with the flank)
    const dec = s.decal || ['86', 'DRIFT'];
    if (dec) {
      const tex = numberDecalTex(dec[0], dec[1]);
      s.ownTex.push(tex);
      const decalMat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
      s.ownMats.push(decalMat);
      for (const side of sides) add(new THREE.Mesh(sidePatchGeo(bodyStations, side, 0.68, -0.36, 0.42, 0.71, 0.006, 12, 3), decalMat));
    }
  } else {
    // mid-engine side air intake (gloss black scoop + accent lip)
    for (const side of sides) {
      add(extrudeZY((sp) => {
        sp.moveTo(-0.46, 0.78);
        sp.quadraticCurveTo(-0.72, 0.70, -1.04, 0.58);
        sp.quadraticCurveTo(-1.10, 0.52, -1.09, 0.45);
        sp.quadraticCurveTo(-0.78, 0.54, -0.50, 0.65);
        sp.quadraticCurveTo(-0.46, 0.70, -0.46, 0.78);
        sp.closePath();
      }, 0.05, 0.014, glass, side * 0.912));
      add(extrudeZY((sp) => {
        sp.moveTo(-0.24, 0.815);
        sp.quadraticCurveTo(-0.46, 0.77, -0.70, 0.655);
        sp.quadraticCurveTo(-0.73, 0.61, -0.70, 0.59);
        sp.quadraticCurveTo(-0.44, 0.70, -0.26, 0.745);
        sp.closePath();
      }, 0.035, 0.01, accent, side * 0.90));
    }
    // tier-based stripes: tier 0 clean stock, tier 1 thin pin, tier 2 bold stripes, tier 3 dual-tone livery
    const sTier = s.tier | 0;
    if (sTier >= 1) {
      const stripeMat = makeStripeMat(s, accent);
      const wHood = sTier >= 3 ? 0.205 : sTier >= 2 ? 0.115 : 0.032;
      const wRoof = sTier >= 3 ? 0.20 : sTier >= 2 ? 0.105 : 0.026;
      const wDeck = sTier >= 3 ? 0.17 : sTier >= 2 ? 0.105 : 0;
      add(new THREE.Mesh(topRibbonGeo(bodyStations, 2.02, 0.99, wHood, 0.006), stripeMat));
      if (sTier >= 2) add(new THREE.Mesh(topRibbonGeo(roofStations, 0.36, -0.78, wRoof, 0.008), stripeMat));
      if (wDeck) add(new THREE.Mesh(topRibbonGeo(bodyStations, -1.62, -2.20, wDeck, 0.006), stripeMat));
      if (sTier >= 3) {
        // gold pin edges flanking the wide dual-tone hood stripe
        const pinMat = makeStripeMat(s, 0xf2c14e);
        for (const side of sides) {
          add(new THREE.Mesh(sidePatchGeo(bodyStations, side, 1.05, -1.25, 0.63, 0.665, 0.0065, 12, 1), pinMat));
        }
      }
    }
    // door number decal (curved with the flank)
    const dec = s.decal || ['07', 'APEX'];
    if (dec) {
      const tex = numberDecalTex(dec[0], dec[1]);
      s.ownTex.push(tex);
      const decalMat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
      s.ownMats.push(decalMat);
      for (const side of sides) add(new THREE.Mesh(sidePatchGeo(bodyStations, side, 0.74, -0.42, 0.42, 0.71, 0.006, 12, 3), decalMat));
    }
  }

  // ---- realism details: dark wheelhouse recess liners · projector LED pods · lower intakes · license plate ----
  {
    const archR = [
      [0.862, 1.36, 0.335], [-0.862, 1.36, 0.335], [0.93, -1.38, 0.345], [-0.93, -1.38, 0.345],
    ];
    const archS = [
      [0.87, 1.42, 0.335], [-0.87, 1.42, 0.335], [0.946, -1.36, 0.345], [-0.946, -1.36, 0.345],
    ];
    const archGeoCache = {};
    for (const [ax, az, ar] of (drift ? archR : archS)) {
      const innerX = Math.abs(ax) - 0.075;
      const key = ar.toFixed(3);
      if (!archGeoCache[key]) archGeoCache[key] = archGeo(ar + 0.05, 0.045, 0.06);
      const liner = new THREE.Mesh(archGeoCache[key], dark);
      // centred on the wheel hub (wheel centre y = tyre radius), never on the ground
      liner.position.set(Math.sign(ax) * innerX, ar + 0.005, az);
      add(liner);
    }
    // door shut-lines, flush metallic handles + side gill behind the front wheel
    for (const side of sides) {
      const zA = drift ? 0.66 : 0.70, zB = drift ? -0.42 : -0.46;
      add(new THREE.Mesh(sidePatchGeo(bodyStations, side, zA + 0.011, zA - 0.011, 0.25, 0.76, 0.0055, 3, 4), dark));
      add(new THREE.Mesh(sidePatchGeo(bodyStations, side, zB + 0.011, zB - 0.011, 0.25, 0.76, 0.0055, 3, 4), dark));
      const hz = drift ? 0.12 : 0.16, hy = drift ? 0.69 : 0.70;
      const hst = sampleStation(bodyStations, hz);
      const handle = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.030, 0.155), sh.chromeMat);
      handle.position.set(side * (hst.hw + 0.006), hy, hz);
      add(handle);
      if (drift) {
        const gill = new THREE.Mesh(new THREE.BoxGeometry(0.030, 0.075, 0.21), dark);
        gill.position.set(side * 0.852, 0.455, 0.99);
        gill.rotation.y = side * -0.10;
        add(gill);
        const gillLip = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.016, 0.215), accent);
        gillLip.position.set(side * 0.852, 0.505, 0.99);
        gillLip.rotation.y = side * -0.10;
        add(gillLip);
      }
    }
    // slim projector LED lens pods inside the headlight slash area
    for (const side of sides) {
      const zH = drift ? 2.10 : 2.17, xH = drift ? 0.45 : 0.47, yH = drift ? 0.435 : 0.415;
      const housing = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.062, 0.045, 14).rotateX(Math.PI / 2), dark);
      housing.position.set(side * xH, yH, zH);
      add(housing);
      const lens = new THREE.Mesh(new THREE.CircleGeometry(0.034, 14), s.headMat);
      lens.position.set(side * xH, yH, zH + 0.024);
      add(lens);
    }
    // recessed lower side air intakes in the front bumper + accent blade
    for (const side of sides) {
      const zIn = drift ? 2.155 : 2.225, yIn = drift ? 0.215 : 0.20;
      const slot = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.085, 0.05), dark);
      slot.position.set(side * 0.47, yIn, zIn);
      slot.rotation.y = side * 0.26;
      add(slot);
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.018, 0.03), accent);
      blade.position.set(side * 0.465, yIn + 0.055, zIn + 0.004);
      blade.rotation.y = side * 0.26;
      add(blade);
    }
    // rear license plate recess + plate
    const plateZ = drift ? -2.33 : -2.365;
    const rec = new THREE.Mesh(new THREE.BoxGeometry(0.50, 0.15, 0.03), dark);
    rec.position.set(0, drift ? 0.51 : 0.53, plateZ);
    add(rec);
    const plateMat = new THREE.MeshBasicMaterial({ color: 0xdfe6ee });
    s.ownMats.push(plateMat);
    const plate = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.10, 0.012), plateMat);
    plate.position.set(0, drift ? 0.51 : 0.53, plateZ - 0.018);
    add(plate);
  }
  // ---- per-chassis signature parts (24-car line-up differentiation) ----
  if (C.louver) {
    const baseY = drift ? 1.13 : 1.09;
    const z0 = -1.02 + (C.cabinShift || 0);
    for (let i = 0; i < 4; i++) {
      const zl = z0 - i * 0.10;
      const yl = baseY - i * 0.055 + (C.roofAdd || 0) * 0.8;
      add(extrudeZY((sp) => { sp.moveTo(zl + 0.055, yl); sp.lineTo(zl - 0.02, yl + 0.045); sp.lineTo(zl - 0.02, yl + 0.078); sp.lineTo(zl + 0.055, yl + 0.034); sp.closePath(); }, 1.14, 0.008, dark, 0));
    }
  }
  if (C.scoop) {
    const roofY = (drift ? 1.25 : 1.16) + (C.roofAdd || 0) * 0.9;
    const sc = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 10), body);
    sc.scale.set(0.19, 0.05, 0.27);
    sc.position.set(0, roofY, -0.34 + (C.cabinShift || 0));
    add(sc);
    const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.045, 0.03), dark);
    mouth.position.set(0, roofY + 0.006, -0.34 + (C.cabinShift || 0) + 0.27);
    add(mouth);
  }
  if (C.splitPin) {
    for (const side of sides) {
      add(extrudeZY((sp) => { sp.moveTo(1.18, 0.60); sp.lineTo(1.03, 0.84); sp.lineTo(0.95, 0.84); sp.lineTo(1.10, 0.58); sp.closePath(); }, 0.028, 0.008, accent, side * 0.875));
    }
  }
  if (C.tailBar && drift) {
    add(tubeMesh([[-0.70, 0.72, -2.18], [-0.38, 0.75, -2.26], [0, 0.76, -2.285], [0.38, 0.75, -2.26], [0.70, 0.72, -2.18]], 0.02, s.tailMat, { segs: 22, radial: 6 }));
  }
  addTierKitCoupe(s, drift, bodyStations, roofStations, add, sides);
  addMerged(s, parts);
  addCoupeSpoiler(s, drift);
}

// Physical paint/stripe material that hugs the body lofts (polygon-offset against z-fighting).
function makeStripeMat(s, color) {
  const m = new THREE.MeshPhysicalMaterial({
    color, metalness: 0.35, roughness: 0.35, clearcoat: 0.9, clearcoatRoughness: 0.1,
    envMap: s.sh.envMap, envMapIntensity: s.envI, side: THREE.DoubleSide,
    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
  });
  s.ownMats.push(m);
  return m;
}

// Small horizontal front-bumper dive plane (canard) swept back along z.
function canardMesh(side, xIn, xOut, zFront, len, sweep, mat, y) {
  return extrudeXZ((sp) => {
    const a = side * xIn, b = side * xOut;
    sp.moveTo(a, zFront);
    sp.lineTo(b, zFront - sweep);
    sp.lineTo(b, zFront - sweep - len * 0.32);
    sp.lineTo(a, zFront - len);
    sp.closePath();
  }, 0.018, 0.006, mat, y);
}

// Tier-specific body kits for coupes: 0 stock · 1 sport (canards + skirt pin) ·
// 2 pro (widebody overfenders + roof scoop + aero blade + stripes) · 3 hyper (wide low aero, double canards, glow diffuser, two-tone).
function addTierKitCoupe(s, drift, bodyStations, roofStations, add, sides) {
  const sh = s.sh, body = s.bodyMat, accent = s.accentMat, dark = sh.darkMat;
  const tier = s.tier | 0;
  if (tier <= 0) return;

  const skirtX = drift ? 0.795 : 0.805;
  for (const side of sides) {
    // sport side skirt blade (deeper than the stock skirt) + accent lip pin
    add(extrudeZY((sp) => {
      sp.moveTo(0.98, 0.10); sp.lineTo(-0.98, 0.10); sp.lineTo(-0.98, 0.205);
      sp.quadraticCurveTo(-0.40, 0.170, 0.42, 0.170);
      sp.quadraticCurveTo(0.82, 0.175, 0.98, 0.225);
      sp.closePath();
    }, 0.05, 0.012, dark, side * skirtX));
    add(extrudeZY((sp) => {
      sp.moveTo(0.94, 0.205); sp.lineTo(-0.94, 0.205); sp.lineTo(-0.94, 0.226); sp.lineTo(0.94, 0.226); sp.closePath();
    }, 0.014, 0.005, accent, side * (skirtX + 0.03)));

    // front bumper canards: 1 (tier 1) · 2 (tier 2) · 3 stacked (tier 3)
    const nCan = tier >= 3 ? 3 : tier >= 2 ? 2 : 1;
    for (let i = 0; i < nCan; i++) {
      const z0 = (drift ? 2.03 : 2.11) - i * (tier >= 3 ? 0.155 : 0.19);
      const y = (drift ? 0.335 : 0.345) + i * 0.085;
      add(canardMesh(side, drift ? 0.76 : 0.78, 0.88 + tier * 0.03, z0, 0.15 + tier * 0.012, 0.09 + tier * 0.012, i === 0 ? accent : dark, y));
    }

    // two-tone accent pin along the shoulder (all tiers >= 1)
    add(new THREE.Mesh(sidePatchGeo(bodyStations, side, drift ? 1.02 : 1.10, drift ? -1.08 : -1.16, 0.62, 0.662, 0.0065, 12, 1), accent));
  }

  // ---- Tier 2+: widebody overfenders + roof scoop + side aero blade + strong stripes ----
  if (tier >= 2) {
    const wid = tier >= 3 ? 1.0 : 0.0;
    const fF = drift ? { x: 0.90 + 0.012 * wid, z: 1.36, y: 0.34, R: 0.395 + 0.02 * wid, tr: 0.050 } : { x: 0.90 + 0.012 * wid, z: 1.42, y: 0.34, R: 0.385 + 0.02 * wid, tr: 0.048 };
    const fR = drift ? { x: 0.952 + 0.012 * wid, z: -1.38, y: 0.345, R: 0.452 + 0.022 * wid, tr: 0.056 } : { x: 0.95 + 0.012 * wid, z: -1.36, y: 0.345, R: 0.438 + 0.022 * wid, tr: 0.054 };
    for (const side of sides) {
      add(flareMesh(side * fF.x, fF.z, fF.y, fF.R, fF.tr, body, -0.40, Math.PI + 0.40, 1.55));
      add(flareMesh(side * fR.x, fR.z, fR.y, fR.R, fR.tr, body, -0.40, Math.PI + 0.40, 1.6));
      // side aero blade behind the front wheel
      add(extrudeZY((sp) => {
        sp.moveTo(0.74, 0.12); sp.lineTo(0.72, 0.30); sp.lineTo(0.32, 0.335); sp.lineTo(-0.12, 0.245); sp.lineTo(-0.20, 0.12); sp.closePath();
      }, 0.028, 0.008, dark, side * (drift ? 0.845 : 0.855)));
    }
    // roof scoop
    if (drift) {
      add(loftMesh([
        stn(0.12, 0.082, 1.17, 1.238, { nTop: 2.2, nBot: 2.6, tuck: 0 }),
        stn(-0.08, 0.115, 1.19, 1.305, { nTop: 2.2, nBot: 2.6, tuck: 0 }),
        stn(-0.30, 0.10, 1.17, 1.292, { nTop: 2.2, nBot: 2.6, tuck: 0 }),
        stn(-0.58, 0.07, 1.13, 1.236, { nTop: 2.2, nBot: 2.6, tuck: 0 }),
      ], body, { radial: 12 }));
      const mouth = plateMesh(ellipseShape(0.06, 0.046), sh.engineMat);
      mouth.position.set(0, 1.205, 0.126);
      add(mouth);
    } else {
      add(loftMesh([
        stn(0.025, 0.078, 1.075, 1.143, { nTop: 2.2, nBot: 2.6, tuck: 0 }),
        stn(-0.18, 0.11, 1.10, 1.228, { nTop: 2.2, nBot: 2.6, tuck: 0 }),
        stn(-0.42, 0.095, 1.08, 1.218, { nTop: 2.2, nBot: 2.6, tuck: 0 }),
        stn(-0.66, 0.065, 1.02, 1.16, { nTop: 2.2, nBot: 2.6, tuck: 0 }),
      ], body, { radial: 12 }));
      const mouth = plateMesh(ellipseShape(0.054, 0.042), sh.engineMat);
      mouth.position.set(0, 1.108, 0.03);
      add(mouth);
    }
    // drift gets strong accent stripes at tier 2+ (street stripes are handled in its styling block)
    if (drift) {
      const stripeMat = makeStripeMat(s, s.accentColor ?? 0x111318);
      add(new THREE.Mesh(topRibbonGeo(bodyStations, 2.02, 1.0, tier >= 3 ? 0.17 : 0.085, 0.006), stripeMat));
      add(new THREE.Mesh(topRibbonGeo(roofStations, 0.30, -0.68, tier >= 3 ? 0.16 : 0.075, 0.008), stripeMat));
      if (tier >= 3) {
        const pinMat = makeStripeMat(s, 0xf2c14e);
        for (const side of sides) add(new THREE.Mesh(sidePatchGeo(bodyStations, side, 1.0, -1.32, 0.315, 0.36, 0.0065, 12, 1), pinMat));
      }
    }
  }

  // ---- Tier 3 hyper: wide low splitter lip, wider diffuser glow trim, two-tone wing endplate budget ----
  if (tier >= 3) {
    add(extrudeXZ((sp) => {
      if (drift) {
        sp.moveTo(0.0, 2.31); sp.quadraticCurveTo(0.46, 2.30, 0.70, 2.17); sp.lineTo(0.88, 2.03); sp.lineTo(0.90, 1.89);
        sp.lineTo(-0.90, 1.89); sp.lineTo(-0.88, 2.03); sp.lineTo(-0.70, 2.17); sp.quadraticCurveTo(-0.46, 2.30, 0.0, 2.31);
      } else {
        sp.moveTo(0.0, 2.39); sp.quadraticCurveTo(0.44, 2.38, 0.68, 2.25); sp.lineTo(0.86, 2.10); sp.lineTo(0.89, 1.95);
        sp.lineTo(-0.89, 1.95); sp.lineTo(-0.86, 2.10); sp.lineTo(-0.68, 2.25); sp.quadraticCurveTo(-0.44, 2.38, 0.0, 2.39);
      }
      sp.closePath();
    }, 0.022, 0.008, accent, drift ? 0.098 : 0.102));

    // glowing trim strip along the rear diffuser edge (accent colour)
    const glow = new THREE.MeshBasicMaterial({ color: s.accentColor ?? 0xffb020 });
    s.ownMats.push(glow);
    if (drift) {
      add(extrudeXZ((sp) => {
        sp.moveTo(0.0, -2.305); sp.lineTo(0.50, -2.295); sp.lineTo(0.54, -2.262); sp.lineTo(0.0, -2.282);
        sp.lineTo(-0.54, -2.262); sp.lineTo(-0.50, -2.295); sp.closePath();
      }, 0.016, 0.004, glow, 0.138));
    } else {
      add(extrudeXZ((sp) => {
        sp.moveTo(0.0, -2.335); sp.lineTo(0.55, -2.325); sp.lineTo(0.58, -2.292); sp.lineTo(0.0, -2.312);
        sp.lineTo(-0.58, -2.292); sp.lineTo(-0.55, -2.325); sp.closePath();
      }, 0.016, 0.004, glow, 0.143));
    }
    for (const side of sides) {
      add(extrudeZY((sp) => {
        sp.moveTo(-2.00, 0.14); sp.lineTo(-2.275, 0.155); sp.lineTo(-2.285, 0.39); sp.lineTo(-2.21, 0.375); sp.closePath();
      }, 0.028, 0.006, glow, side * (drift ? 0.50 : 0.56)));
    }
  }
}

// Exhaust / diffuser tip variants for coupes (single / twin / quad).
function addCoupeExhaust(s, drift, add) {
  const sh = s.sh;
  const ex = s.exhaust || 'twin';
  const ey = drift ? 0.43 : 0.45;
  const ez = drift ? -2.245 : -2.265;
  const tips = ex === 'single' ? [[0, ey + 0.015, 0.082]]
    : ex === 'quad' ? [[-0.46, ey, 0.045], [-0.25, ey, 0.045], [0.25, ey, 0.045], [0.46, ey, 0.045]]
      : (drift ? [[-0.34, ey, 0.058], [0.34, ey, 0.058]] : [[-0.29, ey, 0.056], [0.29, ey, 0.056]]);
  for (const [tx, ty, tr] of tips) {
    const tip = new THREE.Mesh(new THREE.CylinderGeometry(tr, tr * 0.9, 0.14, 16, 1, true).rotateX(Math.PI / 2), sh.chromeMat);
    tip.position.set(tx, ty, ez);
    add(tip);
    const inner = new THREE.Mesh(new THREE.CircleGeometry(tr * 0.83, 14), sh.engineMat);
    inner.rotation.y = Math.PI; inner.position.set(tx, ty, ez - 0.020);
    add(inner);
    const tipRim = new THREE.Mesh(new THREE.TorusGeometry(tr * 0.98, 0.010, 6, 18), sh.chromeMat);
    tipRim.position.set(tx, ty, ez - 0.068);
    add(tipRim);
    s.flameSpots.push([tx, ty, ez - 0.14]);
  }
}

// Spoiler variants for coupes: none / lip / gt / high (replaces the old hard-coded drift GT wing).
function addCoupeSpoiler(s, drift) {
  const sh = s.sh, dark = sh.darkMat, accent = s.accentMat, body = s.bodyMat;
  const id = s.spoiler || 'none';
  if (id === 'none') return;
  const sides = [1, -1];
  const zOff = drift ? 0 : -0.035;
  const topY = drift ? 0.90 : 0.875;
  if (id === 'lip') {
    const zLip = drift ? -2.16 : -2.20;
    s.group.add(wingElement(0.17, 0.030, drift ? 1.56 : 1.62, body, topY + 0.045, zLip, 0.20));
    s.group.add(wingElement(0.07, 0.018, drift ? 1.50 : 1.56, accent, topY + 0.088, zLip - 0.075, 0.36));
    return;
  }
  const high = id === 'high';
  const wingParts = [];
  const wadd = (m) => { wingParts.push(m); return m; };
  wadd(wingElement(0.36, 0.046, 1.74, dark, 1.175, -1.94 + zOff, 0.15));
  wadd(wingElement(0.15, 0.03, 1.72, dark, 1.10, -2.04 + zOff, 0.34));
  if (high) wadd(wingElement(0.12, 0.028, 1.78, accent, 1.255, -1.90 + zOff, 0.22));
  // tier 3 hyper: accent fins on the wing endplates
  if ((s.tier | 0) >= 3) {
    for (const side of sides) {
      wadd(extrudeZY((sp) => {
        sp.moveTo(-1.92 + zOff, 1.25); sp.lineTo(-2.04 + zOff, 1.36); sp.lineTo(-2.30 + zOff, 1.37); sp.lineTo(-2.20 + zOff, 1.27); sp.closePath();
      }, 0.05, 0.01, accent, side * 0.905));
    }
  }
  for (const side of sides) {
    wadd(extrudeZY((sp) => {
      sp.moveTo(-1.86 + zOff, 1.04);
      sp.quadraticCurveTo(-1.90 + zOff, 1.18, -1.98 + zOff, 1.30);
      sp.lineTo(-2.34 + zOff, 1.31);
      sp.quadraticCurveTo(-2.42 + zOff, 1.18, -2.36 + zOff, 0.98);
      sp.lineTo(-2.10 + zOff, 0.95);
      sp.quadraticCurveTo(-1.92 + zOff, 0.95, -1.86 + zOff, 1.04);
      sp.closePath();
    }, 0.035, 0.012, accent, side * 0.885));
    wadd(extrudeZY((sp) => {
      sp.moveTo(-1.79 + zOff, 0.84);
      sp.quadraticCurveTo(-1.83 + zOff, 1.00, -1.96 + zOff, 1.13);
      sp.lineTo(-2.06 + zOff, 1.11);
      sp.quadraticCurveTo(-1.96 + zOff, 0.96, -1.94 + zOff, 0.82);
      sp.closePath();
    }, 0.04, 0.01, dark, side * 0.52));
  }
  s.group.add(scaleGroupY(wingParts, 0.80, high ? 1.32 : 1.0));
}

// ---------------------------------------------------------------------------
// Build entry point
// ---------------------------------------------------------------------------
export function buildCar(kind, opts = {}) {
  const sh = getShared();
  if (savedRenderer && !sh.envMap) buildEnvMap(savedRenderer, sh);
  const color = opts.color ?? 0xff8a1e;
  const accent = opts.accent ?? 0x0f1116;
  const night = !!opts.night;
  const studio = !!opts.studio;
  const envI = studio ? 1.62 : night ? 1.32 : 1.18;

  // per-car alloy rim material so wheel colour can be set freely
  const rimMat = sh.rimMat.clone();
  rimMat.color.setHex(opts.wheelColor ?? 0xd6dce6);
  rimMat.envMap = sh.envMap;

  const s = {
    kind,
    sh,
    group: new THREE.Group(),
    wheels: [],
    tailSprites: [],
    headSprites: [],
    flameSprites: [],
    flameSpots: [],
    ownMats: [],
    ownTex: [],
    envI,
    spoiler: opts.spoiler || 'none',
    wheelStyle: opts.wheelStyle || '10spoke',
    exhaust: opts.exhaust || 'twin',
    decal: opts.decal === undefined ? null : opts.decal,
    tier: opts.tier != null ? Number(opts.tier) : 0,
    bodyKit: opts.bodyKit || 'stock',
    chassisId: opts.carId || null,
    chassis: (opts.carId && CHASSIS_DB[opts.carId]) || null,
    accentColor: accent,
    tireMat: sh.tireMat, rimMat, darkMat: sh.darkMat,
  };

  const bodyMat = new THREE.MeshPhysicalMaterial({
    color, metalness: studio ? 0.74 : night ? 0.58 : 0.64, roughness: studio ? 0.12 : 0.17, clearcoat: 1.0, clearcoatRoughness: studio ? 0.022 : 0.045,
    envMap: sh.envMap, envMapIntensity: envI, reflectivity: 0.9,
  });
  const accentMat = new THREE.MeshPhysicalMaterial({
    color: accent, metalness: studio ? 0.66 : night ? 0.52 : 0.56, roughness: studio ? 0.16 : 0.22, clearcoat: 0.98, clearcoatRoughness: 0.06,
    envMap: sh.envMap, envMapIntensity: envI, reflectivity: 0.85,
  });
  s.bodyMat = bodyMat; s.accentMat = accentMat;

  // shared per-car light materials
  const tailMat = new THREE.MeshBasicMaterial({ color: 0x6b1014 });
  s.tailMat = tailMat;
  const headMat = new THREE.MeshBasicMaterial({ color: 0xfff4d6, side: THREE.DoubleSide });
  s.headMat = headMat;
  const drlMat = new THREE.MeshBasicMaterial({ color: 0xf4fbff, side: THREE.DoubleSide });
  s.drlMat = drlMat;

  // soft ground shadow
  const shadow = new THREE.Mesh(sh.shadowGeo, sh.shadowMat);
  shadow.scale.set(kind === 'f1' ? 2.7 : 2.75, 1, kind === 'f1' ? 5.6 : 5.4);
  shadow.position.y = 0.02;
  s.shadow = shadow;
  s.group.add(shadow);

  if (kind === 'f1') buildF1(s);
  else buildCoupe(s, kind === 'drift');
  // ---- per-car chassis proportions (24-car line-up): whole-car proportion scale, tyres kept round ----
  if (s.chassis) {
    const C = s.chassis;
    s.group.scale.set(C.wid || 1, C.hgt || 1, C.len || 1);
    const invY = 1 / (C.hgt || 1);
    for (const w of s.wheels) w.pivot.scale.y = invY;
  }
  // NOTE: tier body kits are built inside each builder (coupe: addTierKitCoupe, F1: addTierKitF1)
  // NOTE: mesh merging happens at the end of each builder (draw calls stay low)

  // ---- emissive extras: tail glow sprites ----
  for (const t of s.tailSprites) {
    const mat = new THREE.SpriteMaterial({ map: sh.tailTex, color: 0xff2a22, transparent: true, opacity: 0.3, depthWrite: false, blending: THREE.AdditiveBlending });
    const sp = new THREE.Sprite(mat);
    sp.position.set(t.pos[0], t.pos[1], t.pos[2]);
    sp.scale.setScalar(t.scale ?? (kind === 'f1' ? 0.5 : 0.9));
    s.group.add(sp);
    s.tailSpriteObjs = s.tailSpriteObjs || [];
    s.tailSpriteObjs.push(sp);
  }
  // ---- head glow sprites + road light pool ----
  if (s.headSprites.length) {
    for (const hp of s.headSprites) {
      const mat = new THREE.SpriteMaterial({ map: sh.headTex, color: 0xfff1c8, transparent: true, opacity: studio ? 0.22 : night ? 0.9 : 0.45, depthWrite: false, blending: THREE.AdditiveBlending });
      const sp = new THREE.Sprite(mat);
      sp.position.set(hp.pos[0], hp.pos[1], hp.pos[2]);
      sp.scale.setScalar(hp.scale ?? 1.1);
      s.group.add(sp);
      s.headSpriteObjs = s.headSpriteObjs || [];
      s.headSpriteObjs.push(sp);
    }
    if (opts.roadPool !== false) {
      const poolMat = new THREE.MeshBasicMaterial({ map: sh.poolTex, color: 0xffecc2, transparent: true, opacity: night ? 0.42 : 0.16, depthWrite: false, blending: THREE.AdditiveBlending });
      const pool = new THREE.Mesh(sh.poolGeo, poolMat);
      pool.scale.set(7.5, 1, 15);
      pool.position.set(0, 0.05, 8.5);
      s.group.add(pool);
      s.headPool = pool;
    }
  }
  // ---- underglow neon (cyan / amber / red / purple) ----
  const neonHex = opts.neon ?? 0;
  if (neonHex) {
    const neonGroup = new THREE.Group();
    const matSide = new THREE.MeshBasicMaterial({ map: sh.glowTex, color: neonHex, transparent: true, opacity: 0.92, depthWrite: false, blending: THREE.AdditiveBlending });
    const matCore = new THREE.MeshBasicMaterial({ map: sh.glowTex, color: neonHex, transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending });
    s.neonMats = [matSide, matCore];
    for (const side of [-1, 1]) {
      const strip = new THREE.Mesh(sh.poolGeo, matSide);
      strip.scale.set(1.0, 1, 4.0);
      strip.position.set(side * 0.86, 0.035, -0.05);
      neonGroup.add(strip);
    }
    const core = new THREE.Mesh(sh.poolGeo, matCore);
    core.scale.set(3.6, 1, 6.0);
    core.position.set(0, 0.028, -0.05);
    neonGroup.add(core);
    s.neonGroup = neonGroup;
    s.group.add(neonGroup);
  }
  // ---- boost flame sprites at exhausts ----
  const fmBase = new THREE.SpriteMaterial({ map: sh.glowTex, color: 0x66d8ff, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending });
  s.flameSpots.forEach((fp, i) => {
    const mat = i === 0 ? fmBase : fmBase.clone();
    const fl = new THREE.Sprite(mat);
    fl.position.set(fp[0], fp[1], fp[2]);
    fl.scale.setScalar(i === 0 ? 1.15 : 0.85);
    fl.visible = false;
    s.group.add(fl);
    s.flameSprites.push(fl);
  });

  // ---- behaviour API (unchanged contract) ----
  s.braking = false;
  s.setBrake = (on) => {
    if (s.braking === on) return;
    s.braking = on;
    tailMat.color.setHex(on ? 0xff2f2f : 0x6b1014);
    for (const sp of s.tailSpriteObjs || []) sp.material.opacity = on ? 0.95 : 0.3;
  };
  let boostOn = false;
  s.setBoost = (on) => {
    if (boostOn === on) return;
    boostOn = on;
    for (const f of s.flameSprites) f.visible = on;
  };
  s.setDRS = (on) => {
    if (!s.drsWing) return;
    s.drsWing.rotation.x = on ? 0.4 : 0;
  };
  s.setSteer = (v) => {
    // v > 0 = steering to the driver's right (car-local -x)
    for (const w of s.wheels) if (w.isFront) w.pivot.rotation.y = w.baseYaw - v * 0.42;
  };
  s.updateWheels = (dt, speed) => {
    const spin = (speed * dt) / s.wheelRadius;
    for (const w of s.wheels) w.spin.rotation.x += spin;
  };
  s.notch = (notch) => { // body squat / roll feel (visual only)
    s.group.rotation.z = notch.roll || 0;
    s.group.rotation.x = notch.pitch || 0;
  };
  return s;
}

// ============================================================================
// v14 — ULTRA-LIGHTWEIGHT AI LOD PACK (performance hard gate)
// All 7 rivals are drawn with 8 InstancedMesh draw calls total (~600 tris for the whole pack)
// instead of 7 full GLB clones (150k+ tris & 100+ draw calls). One shared material per part.
// ============================================================================
function _lodBox(w, h, d, x, y, z) { const g = new THREE.BoxGeometry(w, h, d); g.translate(x, y, z); return g; }
function _lodMerge(arr) { const g = mergeGeometries(arr, false); for (const a of arr) a.dispose(); g.computeBoundingSphere(); return g; }
export function buildAILodPack(kind, count, colors = [0xff8a1e], opts = {}) {
  count = Math.max(0, count | 0);
  const sh = getShared();
  if (savedRenderer && !sh.envMap) buildEnvMap(savedRenderer, sh);
  const group = new THREE.Group();
  const night = opts.night !== false;
  const isF1 = kind === 'f1';
  // v14.1 — VARIED AI OPPONENT SILHOUETTES (purely visual; physics stays 100% current class/stage balanced).
  // Each silhouette is an InstancedMesh set → still only ~8 draw calls per silhouette.
  // iOS / low-power tier caps at 2 silhouettes, desktop gets 4 (zero VRAM spike; tiny ~80-tri geometries).
  const maxVar = opts.variantCount != null ? Math.max(1, Math.min(4, opts.variantCount | 0)) : (typeof navigator !== 'undefined' && ((navigator.deviceMemory || 8) <= 4) ? 2 : 4);
  const variantDefs = [0, 1, 2, 3].slice(0, isF1 ? Math.min(3, maxVar) : maxVar);
  const V = variantDefs.length;
  // ---- per-variant geometry definitions (origin = ground centre, forward +Z) ----
  function defVariant(v) {
    let body = [], glass = [], head = [], tail = [], flame = [], wheelLocal, wheelR = 0.34, width = 0.24;
    if (isF1) {
      // v14.8 — distinct F1 silhouettes (long-nose / high-wing / wide-body) with varied team liveries
      const noseL = [2.2, 2.55, 2.05][v % 3], topW = [1.42, 1.32, 1.52][v % 3], rearY = [0.96, 0.86, 1.08][v % 3];
      const podW = [1.42, 1.30, 1.55][v % 3], finH = v === 1 ? 0.34 : 0.14;
      body = [
        _lodBox(0.52, 0.26, noseL, 0, 0.36, 0.15 + noseL / 2), _lodBox(0.66, 0.42, 1.35, 0, 0.52, 0.35), _lodBox(0.58, 0.40, 1.55, 0, 0.52, -1.05),
        _lodBox(podW, 0.24, 1.35, 0, 0.30, -0.55), _lodBox(topW + 0.13, 0.07, 0.46, 0, 0.18, 0.15 + noseL + 0.02), _lodBox(topW, 0.08, 0.36, 0, rearY, -1.95), _lodBox(0.12, 0.55, 0.22, 0, 0.68, -1.94),
        _lodBox(0.10, finH, 1.25, 0, 0.78 + finH / 2, -1.15),
      ];
      glass = [_lodBox(0.50, 0.20, 0.62, 0, 0.66, 0.42), _lodBox(0.42, 0.14, 0.42, 0, 0.60, -0.05)];
      head = [_lodBox(0.16, 0.10, 0.06, 0, 0.48, 0.15 + noseL + 0.03)]; tail = [_lodBox(0.22, 0.14, 0.06, 0, rearY - 0.01, -2.14)]; flame = [_lodBox(0.18, 0.18, 1.05, 0, 0.62, -2.65)];
      wheelLocal = [[-0.82, 0.33, 1.42], [0.82, 0.33, 1.42], [-0.82, 0.34, -1.36], [0.82, 0.34, -1.36]]; wheelR = 0.33; width = 0.36;
    } else if (v === 1) {
      // compact hot hatch — short & tall silhouette
      body = [
        _lodBox(1.74, 0.48, 3.55, 0, 0.60, 0), _lodBox(1.66, 0.26, 0.95, 0, 0.85, 1.25), _lodBox(1.58, 0.58, 2.25, 0, 1.07, -0.35),
        _lodBox(1.70, 0.24, 0.80, 0, 0.82, -1.48), _lodBox(1.48, 0.07, 0.34, 0, 1.22, -1.86), _lodBox(0.18, 0.28, 0.18, -0.78, 1.08, 0.72), _lodBox(0.18, 0.28, 0.18, 0.78, 1.08, 0.72),
      ];
      glass = [_lodBox(1.48, 0.34, 1.85, 0, 1.14, -0.34), _lodBox(1.40, 0.18, 0.28, 0, 0.94, 1.16)];
      head = [_lodBox(0.40, 0.16, 0.07, -0.52, 0.70, 1.80), _lodBox(0.40, 0.16, 0.07, 0.52, 0.70, 1.80)];
      tail = [_lodBox(0.26, 0.34, 0.07, -0.64, 0.80, -1.80), _lodBox(0.26, 0.34, 0.07, 0.64, 0.80, -1.80)];
      flame = [_lodBox(0.20, 0.16, 0.7, -0.35, 0.30, -2.0)];
      wheelLocal = [[-0.80, 0.34, 1.16], [0.80, 0.34, 1.16], [-0.80, 0.34, -1.18], [0.80, 0.34, -1.18]];
    } else if (v === 2) {
      // wide low exotic wedge (higher-class silhouette, same physics)
      body = [
        _lodBox(1.98, 0.34, 4.36, 0, 0.48, 0), _lodBox(1.84, 0.16, 1.28, 0, 0.66, 1.44), _lodBox(1.36, 0.42, 1.72, 0, 0.80, -0.20),
        _lodBox(1.90, 0.16, 1.15, 0, 0.62, -1.60), _lodBox(1.92, 0.08, 0.30, 0, 1.02, -2.02), _lodBox(0.16, 0.22, 0.16, -0.88, 0.88, -2.02), _lodBox(0.16, 0.22, 0.16, 0.88, 0.88, -2.02),
        _lodBox(0.20, 0.10, 1.8, -0.95, 0.36, 0.2), _lodBox(0.20, 0.10, 1.8, 0.95, 0.36, 0.2),
      ];
      glass = [_lodBox(1.24, 0.26, 1.42, 0, 0.86, -0.18), _lodBox(1.16, 0.12, 0.22, 0, 0.72, 1.36)];
      head = [_lodBox(0.48, 0.09, 0.08, -0.62, 0.55, 2.16), _lodBox(0.48, 0.09, 0.08, 0.62, 0.55, 2.16)];
      tail = [_lodBox(0.56, 0.10, 0.07, -0.60, 0.64, -2.17), _lodBox(0.56, 0.10, 0.07, 0.60, 0.64, -2.17)];
      flame = [_lodBox(0.26, 0.16, 1.0, -0.32, 0.34, -2.6), _lodBox(0.26, 0.16, 1.0, 0.32, 0.34, -2.6)];
      wheelLocal = [[-0.96, 0.35, 1.42], [0.96, 0.35, 1.42], [-0.98, 0.36, -1.44], [0.98, 0.36, -1.44]]; wheelR = 0.35; width = 0.28;
    } else if (v === 3) {
      // boxy retro muscle / sedan silhouette
      body = [
        _lodBox(1.88, 0.50, 4.55, 0, 0.58, 0), _lodBox(1.78, 0.22, 1.25, 0, 0.84, 1.58), _lodBox(1.62, 0.40, 2.25, 0, 1.02, -0.35),
        _lodBox(1.80, 0.22, 1.05, 0, 0.84, -1.72), _lodBox(1.90, 0.08, 0.32, 0, 0.98, -2.22),
      ];
      glass = [_lodBox(1.50, 0.30, 1.85, 0, 1.08, -0.34), _lodBox(1.40, 0.15, 0.26, 0, 0.94, 1.36)];
      head = [_lodBox(0.26, 0.26, 0.07, -0.62, 0.68, 2.26), _lodBox(0.26, 0.26, 0.07, 0.62, 0.68, 2.26)];
      tail = [_lodBox(0.50, 0.13, 0.07, -0.58, 0.72, -2.29), _lodBox(0.50, 0.13, 0.07, 0.58, 0.72, -2.29)];
      flame = [_lodBox(0.22, 0.16, 0.85, -0.40, 0.32, -2.72), _lodBox(0.22, 0.16, 0.85, 0.40, 0.32, -2.72)];
      wheelLocal = [[-0.88, 0.35, 1.42], [0.88, 0.35, 1.42], [-0.88, 0.35, -1.46], [0.88, 0.35, -1.46]]; wheelR = 0.35; width = 0.26;
    } else {
      // sleek GT coupe (base silhouette)
      body = [
        _lodBox(1.84, 0.46, 4.28, 0, 0.56, 0), _lodBox(1.70, 0.24, 1.15, 0, 0.82, 1.48), _lodBox(1.54, 0.44, 1.95, 0, 1.00, -0.28),
        _lodBox(1.72, 0.20, 1.45, 0, 0.78, -1.42), _lodBox(1.62, 0.06, 0.34, 0, 0.98, -2.02),
      ];
      glass = [_lodBox(1.42, 0.28, 1.55, 0, 1.06, -0.28), _lodBox(1.32, 0.16, 0.30, 0, 0.88, 1.36)];
      head = [_lodBox(0.42, 0.14, 0.07, -0.58, 0.66, 2.13), _lodBox(0.42, 0.14, 0.07, 0.58, 0.66, 2.13)];
      tail = [_lodBox(0.46, 0.14, 0.06, -0.58, 0.72, -2.12), _lodBox(0.46, 0.14, 0.06, 0.58, 0.72, -2.12)];
      flame = [_lodBox(0.24, 0.18, 0.95, -0.42, 0.32, -2.60), _lodBox(0.24, 0.18, 0.95, 0.42, 0.32, -2.60)];
      wheelLocal = [[-0.88, 0.34, 1.38], [0.88, 0.34, 1.38], [-0.88, 0.34, -1.38], [0.88, 0.34, -1.38]];
    }
    return {
      bodyG: _lodMerge(body), glassG: _lodMerge(glass), headG: _lodMerge(head), tailG: _lodMerge(tail), flameG: _lodMerge(flame),
      wheelG: trackWheelGeo(wheelR, width), wheelLocal,
    };
  }
  function trackWheelGeo(r, w) { const g = new THREE.CylinderGeometry(r, r, w, 10); g.rotateZ(Math.PI / 2); return g; }
  // ---- shared materials ----
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 0.62, roughness: 0.30, envMap: sh.envMap || null, envMapIntensity: night ? 1.15 : 1.0 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x0a1220, metalness: 0.9, roughness: 0.12, envMap: sh.envMap || null, envMapIntensity: 1.25 });
  const headMat = new THREE.MeshBasicMaterial({ color: night ? 0xfff2cf : 0xf5f7ff });
  const tailMat = new THREE.MeshBasicMaterial({ color: 0xff3a2a });
  const flameMat = new THREE.MeshBasicMaterial({ color: 0x66d8ff, transparent: true, opacity: 0.88, depthWrite: false, blending: THREE.AdditiveBlending });
  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x14171f, metalness: 0.35, roughness: 0.78 });
  const auraMat = new THREE.MeshBasicMaterial({ map: sh.glowTex, color: 0x6dff7a, transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending });
  // ---- distribute cars across silhouettes (deterministic shuffled so the grid mixes them) ----
  const variantOf = new Int32Array(count), localOf = new Int32Array(count), varCaps = new Array(V).fill(0);
  // assign pattern e.g. 0,1,2,3,0,1,2 for 7 cars — guarantees visibly mixed grid
  for (let i = 0; i < count; i++) { const v = i % V; variantOf[i] = v; localOf[i] = varCaps[v]++; }
  const packs = variantDefs.map((v, vi) => {
    const d = defVariant(v), cap = Math.max(1, varCaps[vi]);
    const mk = (geo, mat) => { const m = new THREE.InstancedMesh(geo, mat, cap); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; m.count = varCaps[vi]; group.add(m); return m; };
    return {
      v, def: d, cap, count: varCaps[vi],
      body: mk(d.bodyG, bodyMat), glass: mk(d.glassG, glassMat), head: mk(d.headG, headMat), tail: mk(d.tailG, tailMat),
      flame: mk(d.flameG, flameMat), shadow: mk(sh.shadowGeo, sh.shadowMat), wheels: mk(d.wheelG, wheelMat), aura: mk(sh.glowGeo, auraMat),
    };
  });
  const col = new THREE.Color();
  const dummy = new THREE.Object3D();
  const zero = new THREE.Matrix4().makeScale(0, 0, 0);
  for (let i = 0; i < count; i++) {
    const p = packs[variantOf[i]], li = localOf[i];
    col.setHex(colors[i % colors.length] || 0xff8a1e); p.body.setColorAt(li, col);
    p.body.setMatrixAt(li, zero); p.glass.setMatrixAt(li, zero); p.head.setMatrixAt(li, zero); p.tail.setMatrixAt(li, zero); p.flame.setMatrixAt(li, zero); p.shadow.setMatrixAt(li, zero); p.aura.setMatrixAt(li, zero);
    for (let w = 0; w < 4; w++) p.wheels.setMatrixAt(li * 4 + w, zero);
  }
  for (const p of packs) {
    if (p.body.instanceColor) p.body.instanceColor.needsUpdate = true;
    p.body.instanceMatrix.needsUpdate = true; p.glass.instanceMatrix.needsUpdate = true; p.head.instanceMatrix.needsUpdate = true; p.tail.instanceMatrix.needsUpdate = true; p.flame.instanceMatrix.needsUpdate = true; p.shadow.instanceMatrix.needsUpdate = true; p.aura.instanceMatrix.needsUpdate = true; p.wheels.instanceMatrix.needsUpdate = true;
  }
  const proxy = {
    group, isLodPack: true, variants: V, variantCounts: varCaps.slice(),
    setCar(i, c) {
      if (i < 0 || i >= count) return;
      const p = packs[variantOf[i]], li = localOf[i], wl = p.def.wheelLocal;
      if (!c.visible) { p.body.setMatrixAt(li, zero); p.glass.setMatrixAt(li, zero); p.head.setMatrixAt(li, zero); p.tail.setMatrixAt(li, zero); p.flame.setMatrixAt(li, zero); p.shadow.setMatrixAt(li, zero); p.aura.setMatrixAt(li, zero); for (let w = 0; w < 4; w++) p.wheels.setMatrixAt(li * 4 + w, zero); return; }
      const { x, y, z, yaw, roll = 0, steer = 0, spin = 0, boost = false, headOn = true, infected = false, t = 0 } = c;
      dummy.position.set(x, y, z); dummy.rotation.set(0, yaw, roll); dummy.scale.set(1, 1, 1); dummy.updateMatrix();
      const m = dummy.matrix;
      p.body.setMatrixAt(li, m); p.glass.setMatrixAt(li, m); p.head.setMatrixAt(li, m); p.tail.setMatrixAt(li, m);
      dummy.position.set(x, y, z); dummy.rotation.set(0, 0, 0); dummy.scale.set(2.9, 1, 5.3); dummy.updateMatrix(); p.shadow.setMatrixAt(li, dummy.matrix);
      if (boost) { dummy.position.set(x, y, z); dummy.rotation.set(0, yaw, 0); dummy.scale.set(1, 1, 1); dummy.updateMatrix(); p.flame.setMatrixAt(li, dummy.matrix); }
      else p.flame.setMatrixAt(li, zero);
      const cy = Math.cos(yaw), sy = Math.sin(yaw);
      for (let w = 0; w < 4; w++) {
        const lx = wl[w][0], ly = wl[w][1], lz = wl[w][2];
        const wx = x + lx * cy + lz * sy, wz = z - lx * sy + lz * cy;
        dummy.position.set(wx, y + ly, wz); dummy.rotation.set(spin, yaw + (w < 2 ? -steer * 0.42 : 0), 0); dummy.scale.set(1, 1, 1); dummy.updateMatrix();
        p.wheels.setMatrixAt(li * 4 + w, dummy.matrix);
      }
      if (infected) {
        const pulse = 0.9 + Math.sin(t * 9 + i) * 0.16;
        dummy.position.set(x, y + 0.08, z); dummy.rotation.set(-Math.PI / 2, 0, 0); dummy.scale.set(5.6 * pulse, 3.2 * pulse, 1); dummy.updateMatrix(); p.aura.setMatrixAt(li, dummy.matrix);
      } else p.aura.setMatrixAt(li, zero);
    },
    finish() { for (const p of packs) { p.body.instanceMatrix.needsUpdate = true; p.glass.instanceMatrix.needsUpdate = true; p.head.instanceMatrix.needsUpdate = true; p.tail.instanceMatrix.needsUpdate = true; p.flame.instanceMatrix.needsUpdate = true; p.shadow.instanceMatrix.needsUpdate = true; p.aura.instanceMatrix.needsUpdate = true; p.wheels.instanceMatrix.needsUpdate = true; } },
    dispose() { group.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); }); if (group.parent) group.parent.remove(group); },
  };
  return proxy;
}

// ============================================================================
// v14.9 / v15 — REAL-GLB AI PACK: loads one CC0/CC-BY .glb, merges its geometry once into
// 3 buckets (team paint / accents / dark carbon+tyres) and draws rivals with InstancedMesh.
// Shared geometry (zero ×7 VRAM spike) + per-instance liveries = sleek real cars, only ~3 draw calls per model.
// v15: works for ANY roster model (F1 · STREET · RALLY) and accepts `opts.slots` so several models
// can be combined into one mixed 7-car grid (composite pack built in game.js).

// v19 — rig LOD wheel meshes (merged per material across 4 corners) into 4 rotating/steering pivots on the template before cloning.
function rigLodWheelTemplate(norm, templateSize) {
  norm.updateMatrixWorld(true);
  const invNorm = new THREE.Matrix4().copy(norm.matrixWorld).invert();
  const box = new THREE.Box3().setFromObject(norm);
  const ctr = box.clone().applyMatrix4(invNorm).getCenter(new THREE.Vector3());   // v22 — norm-local centre (matches vertex space)
  const wheelMeshes = [];
  norm.traverse((o) => {
    if (!o.isMesh) return;
    const mn = String(o.name || '');
    const mat = String((o.material && o.material.name) || '');
    // v22 (#23728/#23873) — ONLY real wheel nodes (baked `wheel_FL/FR/RL/RR` / LOD `wheel_rim`·`wheel_tire`).
    // Never sweep body trim that merely shares a rubber-ish material name (e.g. `lod_body_tire`) into the wheel pivots.
    const isWheelNode = /^(wheel|aiwheel)([_\-.\s]|$)/i.test(mn);
    if (isWheelNode && !/trim|steer/i.test(mn + ' ' + mat)) wheelMeshes.push(o);
  });
  if (!wheelMeshes.length) return [];
  const buckets = { FL: [], FR: [], RL: [], RR: [] };
  const v = new THREE.Vector3();
  for (const o of wheelMeshes) {
    const geo = o.geometry, pos = geo.attributes.position, idx = geo.index;
    if (!pos) continue;
    const tri = idx ? idx.count / 3 : pos.count / 3;
    const rel = new THREE.Matrix4().multiplyMatrices(invNorm, o.matrixWorld);
    for (let t = 0; t < tri; t++) {
      let x = 0, y = 0, z = 0;
      for (let k = 0; k < 3; k++) { const ii = idx ? idx.getX(t * 3 + k) : t * 3 + k; v.fromBufferAttribute(pos, ii).applyMatrix4(rel); x += v.x; y += v.y; z += v.z; }
      x /= 3; y /= 3; z /= 3;
      buckets[(z > ctr.z ? 'F' : 'R') + (x > ctr.x ? 'L' : 'R')].push({ o, t, rel });
    }
  }
  const meta = [];
  for (const q of ['FL', 'FR', 'RL', 'RR']) {
    const items = buckets[q]; if (items.length < 8) continue;
    const bb = new THREE.Box3(); const cen = new THREE.Vector3(); let n = 0;
    const bySrc = new Map();
    for (const it of items) {
      const geo = it.o.geometry, pos = geo.attributes.position, idx = geo.index;
      for (let k = 0; k < 3; k++) { const ii = idx ? idx.getX(it.t * 3 + k) : it.t * 3 + k; v.fromBufferAttribute(pos, ii).applyMatrix4(it.rel); bb.expandByPoint(v); cen.add(v); n++; }
      if (!bySrc.has(it.o)) bySrc.set(it.o, { rel: it.rel, tris: [] });
      bySrc.get(it.o).tris.push(it.t);
    }
    cen.multiplyScalar(1 / Math.max(1, n));
    const sz = bb.getSize(new THREE.Vector3());
    const pivot = new THREE.Group(); pivot.name = 'aiPivot_' + q; pivot.position.copy(cen);
    const spin = new THREE.Group(); spin.name = 'aiSpin_' + q; pivot.add(spin);
    for (const [srcO, info] of bySrc) {
      const geo = srcO.geometry, pos = geo.attributes.position, idx = geo.index;
      const remap = new Map(); const order = []; const newIdx = [];
      for (const t of info.tris) for (let k = 0; k < 3; k++) { const old = idx ? idx.getX(t * 3 + k) : t * 3 + k; let ni = remap.get(old); if (ni === undefined) { ni = order.length; remap.set(old, ni); order.push(old); } newIdx.push(ni); }
      const ng = new THREE.BufferGeometry();
      for (const an of Object.keys(geo.attributes)) {
        const attr = geo.attributes[an]; const is = attr.itemSize;
        if (!attr || !attr.array || attr.isInterleavedBufferAttribute) continue;
        const arr = new Float32Array(order.length * is);
        for (let i = 0; i < order.length; i++) for (let k = 0; k < is; k++) arr[i * is + k] = attr.array[order[i] * is + k];
        ng.setAttribute(an, new THREE.BufferAttribute(arr, is));
      }
      // v22 (#23728/#23873) — THE SHREDDED-WHEEL BUG: the welded index buffer `newIdx` was built but never attached,
      // so the GPU drew the unique vertex list as unindexed triangles → paper-thin broken slivers on every AI car.
      ng.setIndex(newIdx);
      // v22 — pivot-local transform: (rel · v) − cen. The old `rel · T(−cen)` subtracted a rotated centre.
      const m = info.rel.clone();
      m.elements[12] -= cen.x; m.elements[13] -= cen.y; m.elements[14] -= cen.z;
      ng.applyMatrix4(m);
      ng.computeBoundingSphere(); ng.computeBoundingBox();
      const mesh = new THREE.Mesh(ng, srcO.material);
      mesh.name = String(srcO.name || 'wheel') + '_' + q;
      mesh.frustumCulled = true;
      spin.add(mesh);
    }
    for (const srcO of bySrc.keys()) { if (srcO.parent) srcO.parent.remove(srcO); }
    norm.add(pivot);
    meta.push({ q, pivot, spin, isFront: q[0] === 'F', radius: Math.max(0.22, Math.min(0.5, sz.y * 0.5)) });
  }
  return meta;
}

export async function buildRealAIPack(modelKey, count, colors = [], opts = {}) {
  const def = MODEL_DB[modelKey]; if (!def) throw new Error('unknown AI model ' + modelKey);
  count = Math.max(1, count | 0);
  const slots = Array.isArray(opts.slots) ? opts.slots.slice(0, count) : null;   // slots[local] = global car index
  const slotMap = slots ? new Map(slots.map((g, l) => [g, l])) : null;
  pinGLTF(modelKey);   // v16: keep the AI pack's source GLB pinned so the LRU cache never disposes geometry our rival clones still draw
  let gltf;
  try { gltf = await loadGLTFModel(modelKey); } catch (e) { unpinGLTF(modelKey); throw e; }
  const sh = getShared(); if (savedRenderer && !sh.envMap) buildEnvMap(savedRenderer, sh);
  const night = opts.night !== false;
  const root = gltf.scene.clone(true);
  const norm = new THREE.Group(); norm.add(root);
  root.rotation.y = def.yaw || 0; if (def.yLift) root.position.y += def.yLift;
  norm.updateMatrixWorld(true);
  let box = new THREE.Box3().setFromObject(norm); let size = box.getSize(new THREE.Vector3());
  const targetLen = def.len || 4.6; const sc = targetLen / Math.max(0.001, Math.max(size.x, size.z));
  norm.scale.multiplyScalar(sc); norm.updateMatrixWorld(true);
  box = new THREE.Box3().setFromObject(norm); const ctr = box.getCenter(new THREE.Vector3());
  norm.position.x -= ctr.x; norm.position.z -= ctr.z; norm.position.y -= box.min.y;
  norm.updateMatrixWorld(true);
  { const s2 = box.getSize(new THREE.Vector3()); size = s2; }
  // v19 — rig the four LOD wheels so every rival spins its wheels, steers into corners and drifts
  let wheelMeta = [];
  try { wheelMeta = rigLodWheelTemplate(norm, size); } catch (e) { wheelMeta = []; }
  // v16 — CLEAN REAL-CAR RIVALS: clone the real GLB scene per rival (shared geometry, zero extra VRAM) and swap in a tiny set of
  // lightweight MeshStandardMaterials (team paint / accent / dark trim+tyres / smoked glass / lights). No merged blobs, no clearcoat,
  // no weird melty geometry — every rival now reads as a real, crisp car with correct silhouette & livery colour.
  const paintSet = new Set((def.paint || []).map((x) => String(x).toLowerCase()));
  const liveryName = def.livery ? String(def.livery).toLowerCase() : null;
  const accentSet = new Set((def.accent || []).concat(def.rim || []).map((x) => String(x).toLowerCase()));
  const group = new THREE.Group();
  // v21 (#23728) — AI pack materials are always solid opaque double-sided (LOD alloy wheels stay full-volume, never see-through slivers)
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x14171e, metalness: 0.3, roughness: 0.62, envMap: sh.envMap || null, envMapIntensity: 0.55, side: THREE.DoubleSide, transparent: false, opacity: 1, depthWrite: true, alphaTest: 0 });
  const accentMat = new THREE.MeshStandardMaterial({ color: 0x7d8697, metalness: 0.68, roughness: 0.3, envMap: sh.envMap || null, envMapIntensity: 1.0, side: THREE.DoubleSide, transparent: false, opacity: 1, depthWrite: true, alphaTest: 0 });
  // v22 (#24071) — dedicated AI wheel materials: matte-black rubber (never glossy/washed) + crisp alloy rim (so rims read as spokes, not a flat silver dome)
  const aiTireMat = new THREE.MeshStandardMaterial({ color: 0x0b0c0f, metalness: 0.0, roughness: 0.94, envMap: sh.envMap || null, envMapIntensity: 0.2, side: THREE.DoubleSide, transparent: false, opacity: 1, depthWrite: true, alphaTest: 0 });
  const aiRimMat = new THREE.MeshStandardMaterial({ color: 0x8b93a3, metalness: 0.86, roughness: 0.33, envMap: sh.envMap || null, envMapIntensity: 0.85, side: THREE.DoubleSide, transparent: false, opacity: 1, depthWrite: true, alphaTest: 0 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x0a0f17, metalness: 0.62, roughness: 0.08, transparent: true, opacity: 0.84, depthWrite: false, envMap: sh.envMap || null, envMapIntensity: 1.05 });
  const lightMat = new THREE.MeshBasicMaterial({ color: 0xfff2d8, toneMapped: false });
  const tailMat = new THREE.MeshBasicMaterial({ color: 0xff2d2d, toneMapped: false });
  const paintMats = [];
  const cars = [];
  const rigs = [], flames = [], brakes = [];
  for (let li = 0; li < count; li++) {
    const gi = slots ? slots[li] : li;
    const cg = norm.clone(true);
    const paintMat = new THREE.MeshStandardMaterial({ color: new THREE.Color().setHex(colors[gi % Math.max(1, colors.length)] || 0xd81f2a), metalness: 0.55, roughness: 0.3, envMap: sh.envMap || null, envMapIntensity: night ? 1.15 : 1.0, side: THREE.DoubleSide, transparent: false, opacity: 1, depthWrite: true, alphaTest: 0 });
    paintMats.push(paintMat);
    cg.traverse((o) => {
      if (o.isSprite) { o.visible = false; return; }
      if (!o.isMesh) return;
      const nmRaw = String(o.material && o.material.name || ''); const nm = nmRaw.toLowerCase();
      const isWheelNode = /^wheel([_\-.\s]|$)/i.test(String(o.name || ''));
      let m = darkMat;
      if (isWheelNode && /rim|alu|spoke/.test(nm)) m = aiRimMat;
      else if (isWheelNode && /tire|tyre|rubber|tread/.test(nm)) m = aiTireMat;
      else if (paintSet.has(nm)) m = paintMat;
      else if (accentSet.has(nm)) m = accentMat;
      else if (/tire|tyre|rubber|tread/.test(nm)) m = aiTireMat;
      else if (liveryName && nm === liveryName) { const om = o.material.clone(); om.envMap = sh.envMap || null; om.envMapIntensity = 1.0; om.flatShading = false; om.transparent = false; om.opacity = 1; om.alphaTest = 0; om.depthWrite = true; om.side = THREE.DoubleSide; om.needsUpdate = true; m = om; }
      else if (/window|glass|windshield/.test(nm)) m = glassMat;
      else if (/lamp|light|led|tail|head/.test(nm)) m = /tail|red|brake|rear/.test(nm) ? tailMat : lightMat;
      o.material = m; o.castShadow = false; o.receiveShadow = false; o.frustumCulled = true;
    });
    if (sh.shadowGeo && sh.shadowMat) {
      const disc = new THREE.Mesh(sh.shadowGeo, sh.shadowMat);
      disc.position.y = 0.03; disc.scale.set(2.45, 1, 5.0); disc.renderOrder = 1; cg.add(disc);
    }
    // v19 rival FX: pooled boost flame + brake-light flare sprites
    const flameMat = new THREE.SpriteMaterial({ map: sh.glowTex, color: 0x66d8ff, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
    const flame = new THREE.Sprite(flameMat); flame.position.set(0, size.y * 0.32, -(size.z * 0.5) - 0.22); flame.scale.setScalar(1.05); flame.visible = false; cg.add(flame);
    const brakeMat = new THREE.SpriteMaterial({ map: sh.glowTex, color: 0xff2a1c, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
    const brakeS = new THREE.Sprite(brakeMat); brakeS.position.set(0, size.y * 0.62, -(size.z * 0.5) - 0.04); brakeS.scale.set(size.x * 1.15, 0.85, 1); brakeS.visible = false; cg.add(brakeS);
    const rig = {};
    for (const w of wheelMeta) { const pv = cg.getObjectByName('aiPivot_' + w.q); const sp = cg.getObjectByName('aiSpin_' + w.q); if (pv && sp) rig[w.q] = { pivot: pv, spin: sp, isFront: w.isFront }; }
    rigs.push(rig); flames.push({ sp: flame, mat: flameMat }); brakes.push({ sp: brakeS, mat: brakeMat });
    cg.visible = false; group.add(cg); cars.push(cg);
  }
  const proxy = {
    group, isLodPack: true, isRealPack: true, realF1: modelKey === 'rm_f1', modelKey, variants: 1, variantCounts: [count], tris: def.tris || 0,
    setCar(i, c) {
      const li = slotMap ? slotMap.get(i) : i;
      if (li == null || li < 0 || li >= count) { proxy._lastSet = -1; return; }
      proxy._lastSet = i;
      const cg = cars[li];
      if (!c.visible) { cg.visible = false; return; }
      cg.visible = true;
      cg.position.set(c.x, c.y || 0, c.z);
      cg.rotation.set(c.pitch || 0, c.yaw || 0, c.roll || 0);
      const rig = rigs[li];
      if (rig) {
        const spin = c.spin || 0, st = -(c.steer || 0) * 0.42;
        for (const q of ['FL', 'FR', 'RL', 'RR']) { const w = rig[q]; if (!w) continue; w.spin.rotation.x = spin; if (w.isFront) w.pivot.rotation.y = st; }
      }
      const fl = flames[li], br = brakes[li], tt = c.t || 0;
      if (fl) { const on = !!c.boost; fl.sp.visible = on; if (on) { fl.mat.opacity = 0.72 + 0.22 * Math.sin(tt * 42 + li); fl.mat.color.setHex(c.infected ? 0xff4fd8 : (Math.sin(tt * 27 + li) > 0 ? 0x66d8ff : 0xff9a3c)); fl.sp.scale.setScalar(0.9 + 0.18 * Math.sin(tt * 55 + li * 2)); } }
      if (br) { const on = !!c.brake; br.sp.visible = on; if (on) br.mat.opacity = 0.62 + 0.28 * Math.sin(tt * 30 + li); }
    },
    finish() {},
    dispose() {
      for (const m of paintMats) { try { m.dispose(); } catch (e) {} }
      for (const m of [darkMat, accentMat, aiTireMat, aiRimMat, glassMat, lightMat, tailMat]) { try { m.dispose(); } catch (e) {} }
      for (const f of flames) { try { f.mat.dispose(); } catch (e) {} }
      for (const b of brakes) { try { b.mat.dispose(); } catch (e) {} }
      if (group.parent) group.parent.remove(group);
      try { unpinGLTF(modelKey); } catch (e) {}
    },
  };
  return proxy;
}
// backwards-compatible alias (v14 call sites / QA hooks)
export const buildRealF1AIPack = (modelKey, count, colors, opts) => buildRealAIPack(modelKey, count, colors, opts);

// v10: unified builder — real .glb model when the car has one, procedural fallback otherwise.
export function buildAnyCar(appearance, opts = {}) {
  if (appearance && appearance.modelKey && appearance.useGLB !== false) {
    return createGLBCar(appearance.modelKey, appearance, opts);
  }
  return buildCar(appearance && appearance.kind ? appearance.kind : 'coupe', {
    color: appearance && appearance.color, accent: appearance && appearance.accent,
    wheelColor: appearance && appearance.wheelColor, spoiler: appearance && appearance.spoiler,
    wheelStyle: appearance && appearance.wheelStyle, exhaust: appearance && appearance.exhaust,
    neon: appearance && appearance.neon, decal: appearance && appearance.decal,
    tier: appearance && appearance.tier, bodyKit: appearance && appearance.bodyKit,
    carId: appearance && appearance.carId, ...opts,
  });
}

// Free a car's own geometries/materials while keeping the shared module-level ones alive.
export function disposeCarModel(car) {
  if (!car) return;
  if (car.isGLB) { try { if (car.dispose) car.dispose(); } catch (e) {} return; }
  const sh = getShared();
  const sharedMats = new Set([sh.tireMat, sh.rimMat, sh.rimInnerMat, sh.darkMat, sh.glassMat, sh.chromeMat,
    sh.caliperMat, sh.discMat, sh.engineMat, sh.helmetMat, sh.brakeGlowMat, sh.shadowMat]);
  const sharedGeos = new Set([sh.shadowGeo, sh.poolGeo]);
  const sharedTex = new Set([sh.glowTex, sh.headTex, sh.tailTex, sh.poolTex, sh.envMap]);
  car.group.traverse((o) => {
    if (o.isSprite) return; // Sprite shares one module-level geometry
    if (o.geometry && !sharedGeos.has(o.geometry)) {
      if (o.geometry.attributes) o.geometry.dispose();
    }
    if (o.material) {
      const ms = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of ms) {
        if (sharedMats.has(m)) continue;
        if (m.map && !sharedTex.has(m.map)) m.map.dispose();
        m.dispose();
      }
    }
  });
}
