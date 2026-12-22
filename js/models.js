// APEX RACING v10 — lazy .glb vehicle loader + normalizer (forward +Z, ground y=0, wheel pivots, paint/rim/neon API)
// Only the selected showroom car and the cars taking part in the current race are ever requested.
import * as THREE from '../vendor/three.module.min.js';
import { GLTFLoader } from '../vendor/loaders/GLTFLoader.js';
import { DRACOLoader } from '../vendor/loaders/DRACOLoader.js';
import { KTX2Loader } from '../vendor/loaders/KTX2Loader.js';
import { MeshoptDecoder } from '../vendor/libs/meshopt_decoder.module.js';
import { MODEL_DB } from './modeldb.js?v=26';
import { IS_IOS, makeGlowCanvas, paintRadialGlow } from './util.js?v=26';

let loader = null, ktx2 = null, draco = null;
let envMap = null;
let shared = null;
const cache = new Map();      // modelKey -> Promise<{ scene, size, center }>
const pins = new Map();       // modelKey -> live clone count (instances sharing cached geometries)
const lastUsed = new Map();   // modelKey -> counter (LRU order)
let useTick = 0;
const MAX_GLTF_CACHE = IS_IOS ? 1 : 2;   // v11 iOS Safari Jetsam guard: strictly ONE source GLB in RAM on iOS/iPadOS, 2 elsewhere
// v17 — BYTE-LEVEL PREFETCH (fetch + Cache API only, NO GPU decode): neighbours in SHOP / GARAGE stream in ahead of time
// so switching cars is near-instant without ever holding extra decoded meshes in memory on iOS/iPad.
const byteCache = new Map();
const BYTE_CACHE_MAX = 2;
export function prefetchModelBytes(modelKey) {
  const def = MODEL_DB[modelKey];
  if (!def || cache.has(modelKey) || byteCache.has(modelKey)) return;
  try {
    const url = 'assets/models/' + def.file + '?v=26';
    fetch(url, { priority: 'low' }).then((r) => (r.ok ? r.arrayBuffer() : null)).then((b) => {
      if (!b || cache.has(modelKey)) return;
      byteCache.set(modelKey, b);
      while (byteCache.size > BYTE_CACHE_MAX) { const k = byteCache.keys().next().value; if (k === modelKey) break; byteCache.delete(k); }
      try { if (typeof caches !== 'undefined' && caches.open) caches.open('apex-models-v19').then((c) => c.put(new Request(url), new Response(b.slice(0), { headers: { 'Content-Type': 'model/gltf-binary' } }))).catch(() => {}); } catch (e) {}
    }).catch(() => {});
  } catch (e) {}
}
export function clearByteCache() { byteCache.clear(); }
let rendererRef = null;
const stats = { requested: 0, loaded: 0, failed: 0, cacheHits: 0, evicted: 0, bytes: 0, keys: [], maxCache: IS_IOS ? 1 : 2 };

function getShared() {
  if (shared) return shared;
  // v23 (#bloom speckles): analytic per-pixel glow/shadow (Canvas2D gradients dither into purple/orange dots on iPad)
  const glowCan = makeGlowCanvas(128, 'rgba(255,255,255,1)', 'rgba(255,255,255,0.36)', 0.42);
  const glowTex = new THREE.CanvasTexture(glowCan); glowTex.colorSpace = THREE.SRGBColorSpace;

  const shCan = document.createElement('canvas'); shCan.width = shCan.height = 128;
  const sg = shCan.getContext('2d');
  paintRadialGlow(sg, 128, 128, 64, 64, 58, [[0, 0, 0, 0, 0.78], [0.5, 0, 0, 0, 0.5], [1, 0, 0, 0, 0]]);
  const shadowTex = new THREE.CanvasTexture(shCan);

  const shadowGeo = new THREE.PlaneGeometry(1, 1); shadowGeo.rotateX(-Math.PI / 2);
  const glowGeo = new THREE.PlaneGeometry(1, 1); glowGeo.rotateX(-Math.PI / 2);

  shared = { glowTex, shadowTex, shadowGeo, glowGeo };
  return shared;
}

export function initModels(renderer, map) {
  if (map) envMap = map;
  if (renderer) rendererRef = renderer;
  if (loader || !renderer) return;
  loader = new GLTFLoader();
  draco = new DRACOLoader();
  draco.setDecoderPath('vendor/libs/draco/gltf/');
  loader.setDRACOLoader(draco);
  try {
    ktx2 = new KTX2Loader().setTranscoderPath('vendor/libs/basis/').detectSupport(renderer);
    loader.setKTX2Loader(ktx2);
  } catch (e) { /* ktx2 optional */ }
  loader.setMeshoptDecoder(MeshoptDecoder);
}

export function setModelEnvMap(map) { envMap = map; }

const progressMap = new Map();   // modelKey -> { frac 0..1, done, failed } (v11 showroom loading ring)
export function getLoadProgress(modelKey) { return progressMap.get(modelKey) || null; }

function loadGLTF(modelKey) {
  const def = MODEL_DB[modelKey];
  if (!def) return Promise.reject(new Error('unknown model ' + modelKey));
  if (cache.has(modelKey)) { stats.cacheHits++; return cache.get(modelKey); }
  stats.requested++; if (!stats.keys.includes(modelKey)) stats.keys.push(modelKey);
  progressMap.set(modelKey, { frac: 0, done: false, failed: false });
  const p = new Promise((resolve, reject) => {
    const onProg = (ev) => {
      const cur = progressMap.get(modelKey) || { frac: 0, done: false, failed: false };
      if (ev && ev.total > 0) cur.frac = Math.max(cur.frac, Math.min(1, ev.loaded / ev.total));
      progressMap.set(modelKey, cur);
    };
    const src = 'assets/models/' + def.file + '?v=26';
    const onLoad = (gltf) => { stats.loaded++; progressMap.set(modelKey, { frac: 1, done: true, failed: false }); resolve(gltf); };
    const onErr = (err) => {
      stats.failed++; cache.delete(modelKey);
      progressMap.set(modelKey, { frac: 0, done: true, failed: true });
      reject(err && err.message ? err : new Error('glb load failed: ' + modelKey));
    };
    const pre = byteCache.get(modelKey);
    if (pre) {
      byteCache.delete(modelKey);
      progressMap.set(modelKey, { frac: 0.85, done: false, failed: false });
      try { loader.parse(pre, 'assets/models/', onLoad, onErr); } catch (e) { onErr(e); }
    } else {
      loader.load(src, onLoad, onProg, onErr);
    }
  });
  cache.set(modelKey, p);
  return p;
}

function evictCache(keepKey) {
  if (cache.size <= MAX_GLTF_CACHE) return;
  const cands = [...cache.keys()].filter((k) => k !== keepKey && !(pins.get(k) > 0))
    .sort((a, b) => (lastUsed.get(a) || 0) - (lastUsed.get(b) || 0));
  while (cache.size > MAX_GLTF_CACHE && cands.length) {
    const k = cands.shift();
    const p = cache.get(k);
    cache.delete(k);
    stats.evicted++;
    if (p && p.then) p.then((gltf) => {
      disposeGLTFScene(gltf);
      // v11 iOS Jetsam guard: drop Three.js render lists + orphaned GPU programs right after eviction
      try { if (rendererRef && rendererRef.renderLists && rendererRef.renderLists.dispose) rendererRef.renderLists.dispose(); } catch (e) {}
      try { if (rendererRef && rendererRef.info && rendererRef.info.programs) { /* program cache stays tiny; textures flagged for deletion are freed by dispose() */ } } catch (e) {}
    }).catch(() => {});
  }
}
function disposeGLTFScene(gltf) {
  try {
    const scene = gltf && gltf.scene;
    if (!scene) return;
    const mats = new Set(), texs = new Set();
    scene.traverse((o) => {
      if (o.geometry && o.geometry.dispose) { try { o.geometry.dispose(); } catch (e) {} }
      const ms = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : [];
      for (const m of ms) {
        if (!m) continue;
        mats.add(m);
        for (const key of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap', 'alphaMap', 'clearcoatMap', 'clearcoatNormalMap', 'clearcoatRoughnessMap', 'specularMap', 'specularIntensityMap', 'specularColorMap', 'sheenColorMap', 'sheenRoughnessMap', 'transmissionMap', 'thicknessMap', 'iridescenceMap', 'iridescenceThicknessMap']) {
          if (m[key] && m[key].dispose) texs.add(m[key]);
        }
      }
    });
    for (const t of texs) { try { t.dispose(); } catch (e) {} }
    for (const m of mats) { try { m.dispose(); } catch (e) {} }
  } catch (e) {}
}

export function pinGLTF(modelKey) { pins.set(modelKey, (pins.get(modelKey) || 0) + 1); lastUsed.set(modelKey, ++useTick); }
export function unpinGLTF(modelKey) { const n = Math.max(0, (pins.get(modelKey) || 1) - 1); if (n <= 0) pins.delete(modelKey); else pins.set(modelKey, n); try { evictCache(null); } catch (e) {} }
export function preloadModel(modelKey) { return loadGLTF(modelKey).catch(() => null); }
export function loadGLTFModel(modelKey) { return loadGLTF(modelKey); }

// v11 — real OEM alloy wheel packs (dream-car-garage CC BY 4.0) mounted onto the rigged wheel pivots
const wheelCache = new Map();
const wheelLoader = () => {
  if (loader) return loader;
  loader = new GLTFLoader();
  draco = new DRACOLoader(); draco.setDecoderPath('vendor/libs/draco/gltf/'); loader.setDRACOLoader(draco);
  loader.setMeshoptDecoder(MeshoptDecoder);
  return loader;
};
export function loadWheelPack(styleId) {
  if (wheelCache.has(styleId)) return wheelCache.get(styleId);
  const p = new Promise((resolve, reject) => {
    wheelLoader().load('assets/models/wheels/' + styleId + '.glb', (gltf) => resolve(gltf), undefined, (err) => { wheelCache.delete(styleId); reject(err); });
  });
  wheelCache.set(styleId, p);
  return p;
}

// Raw (un-normalised) GLB inspection — used by the QA tooling to find stray/outlier nodes.
export async function inspectGLB(modelKey) {
  const gltf = await loadGLTF(modelKey);
  const scene = gltf.scene;
  scene.updateMatrixWorld(true);
  const total = new THREE.Box3().setFromObject(scene);
  const parts = [];
  const tmp0 = new THREE.Box3();
  scene.traverse((o) => {
    if (!o.isMesh) return;
    tmp0.setFromObject(o);
    if (tmp0.isEmpty() || !isFinite(tmp0.min.x)) return;
    const sz = tmp0.getSize(new THREE.Vector3());
    parts.push({ name: String(o.name || ''), mat: Array.isArray(o.material) ? o.material.map((m) => m && m.name).join(',') : (o.material && o.material.name) || '', tris: o.geometry && o.geometry.index ? o.geometry.index.count / 3 : (o.geometry && o.geometry.attributes.position ? o.geometry.attributes.position.count / 3 : 0), min: tmp0.min.toArray().map((n) => +n.toFixed(2)), max: tmp0.max.toArray().map((n) => +n.toFixed(2)), size: sz.toArray().map((n) => +n.toFixed(2)) });
  });
  return { modelKey, size: total.getSize(new THREE.Vector3()).toArray(), min: total.min.toArray(), max: total.max.toArray(), animations: (gltf.animations || []).map((a) => a.name + ':' + a.tracks.length), parts, nodes: scene.children.map((c) => c.name) };
}
export function getModelStats() {
  return { ...stats, keys: stats.keys.slice(), cached: cache.size, inflight: [...cache.keys()] };
}

// ---- palette / material matching helpers ---------------------------------
function cloneMaterial(m, paintSet, rimSet, accentSet, headSet, tailSet, fixMap, meshName) {
  let c = m.clone();
  const mk = (m.name || '');
  const mkL = mk.toLowerCase(), meL = String(meshName || '').toLowerCase();
  const comb = mkL + ' ' + meL;
  const roleFixed = paintSet.has(mk) || rimSet.has(mk) || accentSet.has(mk) || headSet.has(mk) || tailSet.has(mk);
  // v13 per-model material overrides (fix blown-out matte rims, darken brake rotors, etc.)
  const fx = fixMap && fixMap[mk];
  if (fx) {
    if (fx.color != null && c.color && c.color.setHex) c.color.setHex(fx.color);
    if (fx.metallic != null) c.metalness = fx.metallic;
    if (fx.roughness != null) c.roughness = fx.roughness;
    if (fx.clearcoat != null && 'clearcoat' in c) c.clearcoat = fx.clearcoat;
    if (fx.envMapIntensity != null) c.envMapIntensity = fx.envMapIntensity;
    if (fx.emissive != null && c.emissive && c.emissive.setHex) c.emissive.setHex(fx.emissive);
    if (fx.emissiveIntensity != null && 'emissiveIntensity' in c) c.emissiveIntensity = fx.emissiveIntensity;
    if (fx.opacity != null) { c.opacity = fx.opacity; c.transparent = fx.opacity < 1; c.depthWrite = false; }
    c.needsUpdate = true;
  }
  // ===== v19 WHEEL HARDENING: role rims are always crisp metallic alloy (never matte pale discs) =====
  if (rimSet.has(mk)) {
    if ('metalness' in c) c.metalness = 0.88;
    if ('roughness' in c) c.roughness = 0.27;
    c.envMapIntensity = 1.3;
    c.side = THREE.DoubleSide;   // v20 (#23235): wheel rims / inner barrel faces are two-sided — no see-through holes
  }
  // v20 (#23235) TIRE HOLES AUDIT: every tyre material renders two-sided so sidewalls, inner barrel & tread backs never show gaps
  if (/(^|[^a-z])(tire|tyre|tread|rubber)([^a-z]|$)/.test(mkL) && !/steer/.test(mkL)) { c.side = THREE.DoubleSide; c.needsUpdate = true; }
  // ===== v14/v15/v20 HARD MATERIAL AUDIT: synthetic default 0.8-grey tires & white glass =====
  // 1) Tires → deep satin-black rubber (#111316 · roughness 0.78 · metalness 0.05) — real tread/normal maps stay intact
  if (!roleFixed && !fx && /(^|[^a-z])(tire|tyre|tread|rubber)([^a-z]|$)/.test(comb) && !/steer/.test(comb)) {
    if (c.color && c.color.setHex) c.color.setHex(0x111316);
    if ('roughness' in c) c.roughness = 0.78;
    if ('metalness' in c) c.metalness = 0.05;
    if ('envMapIntensity' in c) c.envMapIntensity = 0.3;
    c.needsUpdate = true;
  }
  // 2) Glass / windows → rich dark tinted automotive glass
  else if (!roleFixed && !fx && /(window|windshield|clearglass|glass_gray|glass_clear|glass black|mirror_glass|^lens$|\blens_clear\b)/.test(comb) && !/head|tail|red_glass|orange|light/.test(mkL)) {
    if (c.color && c.color.setHex) c.color.setHex(0x101620);
    if ('roughness' in c) c.roughness = 0.08;
    if ('metalness' in c) c.metalness = 0.6;
    c.transparent = true; c.opacity = /mirror_glass/.test(mkL) ? 0.92 : 0.82; c.depthWrite = false;
    if ('envMapIntensity' in c) c.envMapIntensity = 1.25;
    c.needsUpdate = true;
  }
  // 3) Named non-role materials that came from failed texture exports (camaro_19: matte/chrome/marker/caliper/rotor)
  else if (!roleFixed && !fx && !c.map) {
    if (mkL === 'matte') {
      if (c.color && c.color.setHex) c.color.setHex(0x16181e);
      if ('roughness' in c) c.roughness = 0.82; if ('metalness' in c) c.metalness = 0.05;
    } else if (mkL === 'chrome' || mkL === 'metal_chrome') {
      if (c.color && c.color.setHex) c.color.setHex(0xb9c3d0);
      if ('roughness' in c) c.roughness = 0.18; if ('metalness' in c) c.metalness = 0.92;
    } else if (/rotor|brake.?disc|brakedisc/.test(mkL)) {
      if (c.color && c.color.setHex) c.color.setHex(0x3a404a);
      if ('roughness' in c) c.roughness = 0.42; if ('metalness' in c) c.metalness = 0.85;
    } else if (/caliper/.test(mkL)) {
      if (c.color && c.color.setHex) c.color.setHex(0xc82328);
      if ('roughness' in c) c.roughness = 0.38; if ('metalness' in c) c.metalness = 0.35;
    } else if (/marker|reflector/.test(mkL)) {
      if (c.color && c.color.setHex) c.color.setHex(0x9a4a0c);
      if (c.emissive && c.emissive.setHex) c.emissive.setHex(0xff7a1a);
      if ('emissiveIntensity' in c) c.emissiveIntensity = 0.75;
    } else if (/lens/.test(mkL)) {
      if (c.color && c.color.setHex) c.color.setHex(0x18202c);
      if ('roughness' in c) c.roughness = 0.1; if ('metalness' in c) c.metalness = 0.55;
      c.transparent = true; c.opacity = 0.8; c.depthWrite = false;
    }
    c.needsUpdate = true;
  }
  if ('envMap' in c) {
    c.envMap = envMap || null;
    c.envMapIntensity = Math.max(0.55, Math.min(1.4, (c.envMapIntensity == null ? 1 : c.envMapIntensity)));
    c.needsUpdate = true;
  }
  // KHR_materials_transmission needs a second full scene render — swap to a cheap tinted glass
  if (c.transmission && c.transmission > 0) {
    c.transmission = 0;
    c.transparent = true;
    c.opacity = 0.78;
    c.roughness = Math.min(c.roughness ?? 0.1, 0.12);
    c.metalness = Math.max(c.metalness ?? 0, 0.5);
    c.depthWrite = false;
  }
  if (headSet.has(mk)) {
    c.emissive = c.emissive || new THREE.Color(0xffffff);
    if (c.emissive.setHex) c.emissive.setHex(0xfff2d8);
    c.emissiveIntensity = 0.9;
    c.toneMapped = true;
  }  if (tailSet.has(mk)) {
    if (c.emissive && c.emissive.setHex) c.emissive.setHex(0xff2a1c);
    if ('emissiveIntensity' in c) c.emissiveIntensity = 0.55;
  }
  c.__role = paintSet.has(mk) ? 'paint' : rimSet.has(mk) ? 'rim' : accentSet.has(mk) ? 'accent' : headSet.has(mk) ? 'head' : tailSet.has(mk) ? 'tail' : null;
  c.__baseColor = c.color ? c.color.getHex() : 0xffffff;
  c.__baseEmissive = ('emissiveIntensity' in c) ? c.emissiveIntensity : 0;
  return c;
}

function makeColorProxy(initialHex, onSet) {
  let hex = initialHex >>> 0;
  return {
    color: {
      setHex(h) { hex = h >>> 0; try { onSet(hex); } catch (e) {} return this; },
      getHex() { return hex; },
      getHexString() { return (hex >>> 0).toString(16).padStart(6, '0'); },
      set(h) { return this.setHex(h); },
    },
  };
}

// ---- wheel detection + pivot rigging --------------------------------------
// All geometry math is done in the car GROUP's local space (the frame in which norm lives).
// The group itself may already be added to the showroom / race scene and carry a
// position/rotation/scale at the moment the GLB finishes loading — so we never mix
// world-space boxes with group-local pivot positions (that was the v10 floating-wheel bug).
const _invG = new THREE.Matrix4();
const _boxTmp = new THREE.Box3();
const _v3a = new THREE.Vector3();
const _v3b = new THREE.Vector3();
const _v3c = new THREE.Vector3();

// v18 — strict wheel-token matcher: matches whole words only ('wheel', 'tire', 'tyre', 'rim' + plurals),
// so body trim ('trim'/'trim_metal'), 'SteeringWheel' etc. are never mistaken for wheel parts.
const RX_WHEEL_TOK = /(^|[^A-Za-z])(wheel|wheels|tyre|tyres|tire|tires|rim|rims)([^A-Za-z]|$)/i;

// v11 — some real-world GLBs (Sketchfab bakes) merge all four wheels of a part into ONE mesh per material
// (e.g. "wheel-tire", "Meshesm8rim1Mtl"). Split such merged wheel meshes into 4 quadrant wheel meshes
// (front/rear × left/right) so setupWheels can rig each corner with zero position drift.
function splitMergedWheels(inst, group, boxLocal) {
  inst.updateMatrixWorld(true); group.updateWorldMatrix(true, true);
  const size = boxLocal.getSize(new THREE.Vector3());
  const ctr = boxLocal.getCenter(new THREE.Vector3());
  const invG = new THREE.Matrix4().copy(group.matrixWorld).invert();
  const invInst = new THREE.Matrix4().copy(inst.matrixWorld).invert();
  const targets = [];
  const dbg = [];
  window.__splitDbg = dbg;
  inst.traverse((o) => {
    if (!o.isMesh) return;
    if (Array.isArray(o.material)) return;       // multi-material bakes keep the normal path
    const nm = String(o.name || '');
    const mn = String((o.material && o.material.name) || '');
    // v18 — word-boundary wheel tokens only: 'trim' / 'trim_metal' / 'SteeringWheel' must NEVER match 'rim' / 'wheel'
    const hit = RX_WHEEL_TOK.test(nm) || RX_WHEEL_TOK.test(mn);
    if (hit) {
      const bb = new THREE.Box3().setFromObject(o); const ss = bb.isEmpty() ? null : bb.getSize(new THREE.Vector3());
      dbg.push({ nm, mn, empty: bb.isEmpty(), s: ss ? ss.toArray().map((v) => Math.round(v * 10) / 10) : null, size: size.toArray().map((v) => Math.round(v * 10) / 10) });
    }
    if (!hit) return;
    if (/steer|caliper|brake|rotor|disc|exhaust|wake|badge|logo/i.test(nm) || /caliper|brake|rotor|disc/i.test(mn)) return;
    if (!o.geometry || !o.geometry.attributes || !o.geometry.attributes.position) return;
    const b = new THREE.Box3().setFromObject(o);
    if (b.isEmpty() || !isFinite(b.min.x)) return;
    b.applyMatrix4(invG);
    const s = b.getSize(new THREE.Vector3());
    const big = Math.max(s.x, s.y, s.z) > Math.min(size.x, size.z) * 0.48;
    if (!big) return;                              // already a single wheel — normal rigging handles it
    // a merged set of four wheels spans the wheelbase (z) or the width (x)
    if (s.z < size.z * 0.42 && s.x < size.x * 0.55) return;
    targets.push(o);
  });
  if (!targets.length) return 0;
  let made = 0;
  for (const o of targets) {
    const geo = o.geometry;
    const pos = geo.attributes.position;
    const idxAttr = geo.index;
    const triCount = idxAttr ? idxAttr.count / 3 : pos.count / 3;
    // v12: two separate transforms — geometry is rebuilt in INST-local space (child of inst, identity local),
    // while triangle centroids are classified in GROUP-local space (handles yaw rotation + scale-normalised insts)
    const mat = new THREE.Matrix4().multiplyMatrices(invInst, o.matrixWorld);
    const matG = new THREE.Matrix4().multiplyMatrices(invG, o.matrixWorld);
    // group triangles into 4 wheels by centroid quadrant in GROUP-local space
    const buckets = { FL: [], FR: [], RL: [], RR: [] };
    const v = new THREE.Vector3();
    const gi = idxAttr ? idxAttr.array : null;
    for (let t = 0; t < triCount; t++) {
      const ia = gi ? gi[t * 3] : t * 3, ib = gi ? gi[t * 3 + 1] : t * 3 + 1, ic = gi ? gi[t * 3 + 2] : t * 3 + 2;
      let x = 0, y = 0, z = 0;
      for (const ii of [ia, ib, ic]) { v.fromBufferAttribute(pos, ii).applyMatrix4(matG); x += v.x; y += v.y; z += v.z; }
      x /= 3; y /= 3; z /= 3;
      const q = (z > ctr.z ? 'F' : 'R') + (x > ctr.x ? 'L' : 'R');
      buckets[q].push(t);
    }
    const names = Object.keys(buckets).filter((q) => buckets[q].length > 4);
    if (names.length !== 4) continue;              // not a clean 4-wheel bake — leave untouched
    // v18 — per-quadrant shape guard: a real wheel quarter is round in YZ (h≈d) and thin in X.
    // Rejects body parts that merely share a 'Tires' material (e.g. 458 grills [0.5 x 0.08 x 0.53]).
    {
      let wheelLike = true; const qb = {}; const vv = new THREE.Vector3();
      for (const q of names) {
        let mnx = 1e9, mxx = -1e9, mny = 1e9, mxy = -1e9, mnz = 1e9, mxz = -1e9;
        for (const t of buckets[q]) for (const k of [0, 1, 2]) {
          const ii = gi ? gi[t * 3 + k] : t * 3 + k;
          vv.fromBufferAttribute(pos, ii).applyMatrix4(matG);
          if (vv.x < mnx) mnx = vv.x; if (vv.x > mxx) mxx = vv.x;
          if (vv.y < mny) mny = vv.y; if (vv.y > mxy) mxy = vv.y;
          if (vv.z < mnz) mnz = vv.z; if (vv.z > mxz) mxz = vv.z;
        }
        const bw = mxx - mnx, bh = mxy - mny, bd = mxz - mnz;
        qb[q] = { cx: (mnx + mxx) / 2, cz: (mnz + mxz) / 2, w: bw, h: bh, d: bd };
        const big = Math.max(bh, bd);
        if (big < size.y * 0.36) { wheelLike = false; break; }             // too small to be a wheel
        if (Math.abs(bh - bd) / big > 0.28) { wheelLike = false; break; }  // not round in the YZ wheel plane
        if (bw > big * 0.62) { wheelLike = false; break; }                  // too thick to be a single wheel
      }
      if (wheelLike) {
        // left/right centres must be roughly symmetric (a real 4-wheel set), otherwise it is a body part
        if (Math.abs(qb.FL.cx + qb.FR.cx) > Math.abs(qb.FL.cx) * 0.35 + 0.05 || Math.abs(qb.RL.cx + qb.RR.cx) > Math.abs(qb.RL.cx) * 0.35 + 0.05) wheelLike = false;
        if (Math.abs(qb.FL.cz - qb.FR.cz) > 0.25 || Math.abs(qb.RL.cz - qb.RR.cz) > 0.25) wheelLike = false;
      }
      if (!wheelLike) continue;
    }
    for (const q of names) {
      const tris = buckets[q];
      const remap = new Map(); const order = [];
      const newIdx = [];
      for (const t of tris) {
        for (let k = 0; k < 3; k++) {
          const old = gi ? gi[t * 3 + k] : t * 3 + k;
          let ni = remap.get(old);
          if (ni === undefined) { ni = order.length; remap.set(old, ni); order.push(old); }
          newIdx.push(ni);
        }
      }
      const ng = new THREE.BufferGeometry();
      // v12: dequantize attributes (KHR_mesh_quantization / normalized int16) into real Float32 values —
      // copying raw quantized arrays into Float32 corrupted the split wheels (the v11 rescue blocker).
      for (const [an, attr] of Object.entries(geo.attributes)) {
        const itemSize = attr.itemSize;
        const arr = new Float32Array(order.length * itemSize);
        const isNorm = !!attr.normalized || !(attr.array instanceof Float32Array);
        for (let i = 0; i < order.length; i++) {
          const oi = order[i];
          if (isNorm && attr.getX) {
            arr[i * itemSize] = attr.getX(oi);
            if (itemSize > 1) arr[i * itemSize + 1] = attr.getY(oi);
            if (itemSize > 2) arr[i * itemSize + 2] = attr.getZ(oi);
            if (itemSize > 3) arr[i * itemSize + 3] = attr.getW(oi);
          } else {
            for (let k = 0; k < itemSize; k++) arr[i * itemSize + k] = attr.array[oi * itemSize + k];
          }
        }
        ng.setAttribute(an, new THREE.BufferAttribute(arr, itemSize));
      }
      if (mat.elements.some((e, i) => Math.abs(e - (i % 5 === 0 ? 1 : 0)) > 1e-5)) ng.applyMatrix4(mat);
      ng.setIndex(newIdx);
      ng.computeBoundingBox(); ng.computeBoundingSphere();
      const nm2 = new THREE.Mesh(ng, o.material);
      nm2.name = `${o.name || 'wheel'}_w${q}`;
      nm2.frustumCulled = true;
      inst.add(nm2);
      made++;
    }
    if (o.parent) o.parent.remove(o);
  }
  inst.updateMatrixWorld(true);
  return made;
}

function setupWheels(root, group, boxLocal) {
  const size = boxLocal.getSize(new THREE.Vector3());
  const center = boxLocal.getCenter(new THREE.Vector3());
  group.updateWorldMatrix(true, true);
  root.updateWorldMatrix(true, true);
  _invG.copy(group.matrixWorld).invert();
  const candidates = [];
  let order = 0;
  const collect = (maxSyFrac, minOutFrac, requireRound) => {
    root.traverse((o) => {
      if (!o.isMesh && o.children.length === 0) return;
      const nm = String(o.name || '');
      let roleHit = RX_WHEEL_TOK.test(nm);
      if (/steer|wake blade|exhaust/i.test(nm)) roleHit = false;      // steering wheel / aero blades / exhaust rim trim
      if (!roleHit && o.isMesh) {
        const ms = Array.isArray(o.material) ? o.material : [o.material];
        roleHit = ms.some((m) => m && RX_WHEEL_TOK.test(m.name || ''));
      }
      if (!roleHit && requireRound && o.isMesh) {
        // unnamed F1/kit models: wheels are round in the YZ plane and sit outboard at the corners
        _boxTmp.setFromObject(o);
        if (!_boxTmp.isEmpty() && isFinite(_boxTmp.min.x)) {
          _boxTmp.applyMatrix4(_invG);
          const s0 = _boxTmp.getSize(_v3c);
          roleHit = Math.max(s0.y, s0.z) > 0.22 && Math.abs(s0.y - s0.z) / Math.max(s0.y, s0.z) < 0.3 && s0.x <= Math.max(s0.y, s0.z) * 0.9;
        }
      }
      if (!roleHit) return;
      if (/steer/i.test(nm)) return;
      _boxTmp.setFromObject(o);
      if (_boxTmp.isEmpty() || !isFinite(_boxTmp.min.x)) return;
      _boxTmp.applyMatrix4(_invG);                                      // -> group-local space
      const s = _boxTmp.getSize(_v3a), c = _boxTmp.getCenter(_v3b);
      if (Math.max(s.x, s.y, s.z) > Math.min(size.x, size.z) * 0.48) return;
      if (s.y > size.y * maxSyFrac) return;
      if (Math.abs(c.x - center.x) < size.x * minOutFrac) return;       // steering wheel / centre parts
      if (Math.abs(c.y - center.y) > size.y * 0.55) return;
      if (c.y > size.y * 0.5) return;                                  // top-mounted bits
      if (Math.abs(c.z - center.z) < size.z * 0.12) return;
      candidates.push({ node: o, box: _boxTmp.clone(), center: c.clone(), size: s.clone(), depth: 0, order: order++ });
    });
  };
  collect(0.8, 0.22, false);   // v13: tall SUV / hypercar tyres can reach ~60% of body height
  if (candidates.length < 4) {
    candidates.length = 0; order = 0;
    collect(0.8, 0.26, true);
  }
  if (!candidates.length) return [];
  // keep the highest ancestor per wheel (skip nodes whose ancestor is also a candidate)
  const candSet = new Set(candidates.map((c) => c.node));
  for (const c of candidates) {
    let p = c.node.parent, anc = false;
    while (p && p !== root) { if (candSet.has(p)) { anc = true; break; } p = p.parent; }
    c.ancestorSelected = anc;
  }
  const picks = candidates.filter((c) => !c.ancestorSelected);
  // cluster into 4 quadrants
  const quads = {};
  for (const c of picks) {
    const front = c.center.z > center.z;
    const left = c.center.x > center.x;       // +X = driver's left when facing +Z
    const q = (front ? 'F' : 'R') + (left ? 'L' : 'R');
    if (!quads[q]) quads[q] = { nodes: [], box: c.box.clone(), sy: c.size.y };
    quads[q].nodes.push(c.node);
    quads[q].box.union(c.box);
    quads[q].sy = Math.max(quads[q].sy, c.size.y);
  }
  const wheels = [];
  let maxDelta = 0;
  for (const [q, g] of Object.entries(quads)) {
    const mid = g.box.getCenter(new THREE.Vector3());
    // world-space wheel centres BEFORE rigging (for the zero-drift audit)
    const pre = new THREE.Vector3();
    for (const node of g.nodes) {
      _boxTmp.setFromObject(node);
      if (!_boxTmp.isEmpty()) pre.add(_boxTmp.getCenter(_v3a));
    }
    pre.multiplyScalar(1 / Math.max(1, g.nodes.length));
    // pivot in group-local space; add it to the group FIRST so attach() sees the real world matrix
    const pivot = new THREE.Group(); pivot.position.copy(mid);
    const spin = new THREE.Group(); pivot.add(spin);
    group.add(pivot);
    group.updateWorldMatrix(true, true);
    for (const node of g.nodes) {
      try { spin.attach(node); } catch (e) { try { node.parent && node.parent.remove(node); spin.add(node); } catch (e2) {} }
    }
    group.updateWorldMatrix(true, true);
    // v20 WHEEL CIRCULARITY: several source tyres are vertically squashed ellipses (ry < rz) → spinning them made the
    // bottom edge dip below the road by up to 14 cm. Squash the longer axis to match the vertical radius so the rolling wheel
    // turns as a true circle whose contact point stays at y = 0 (never inflate above the arch clearance).
    try {
      const invS = new THREE.Matrix4().copy(spin.matrixWorld).invert();
      let my = 1e9, My = -1e9, mz = 1e9, Mz = -1e9, cnt = 0;
      const m4 = new THREE.Matrix4();
      spin.traverse((o) => {
        if (!o.isMesh) return;
        const pos = o.geometry && o.geometry.attributes && o.geometry.attributes.position; if (!pos) return;
        m4.multiplyMatrices(invS, o.matrixWorld);
        const v = _v3a; const st = Math.max(1, Math.floor(pos.count / 500));
        for (let i = 0; i < pos.count; i += st) {
          v.fromBufferAttribute(pos, i).applyMatrix4(m4);
          if (v.y < my) my = v.y; if (v.y > My) My = v.y; if (v.z < mz) mz = v.z; if (v.z > Mz) Mz = v.z; cnt++;
        }
      });
      if (cnt > 8) {
        const ry = (My - my) / 2, rz = (Mz - mz) / 2, cy = (My + my) / 2, cz = (Mz + mz) / 2;
        if (ry > 0.15 && rz > ry * 1.045) {
          const k = Math.max(0.62, ry / rz);
          spin.scale.z = k; spin.position.z = cz * (1 - k);
        } else if (rz > 0.15 && ry > rz * 1.045) {
          const k = Math.max(0.62, rz / ry);
          spin.scale.y = k; spin.position.y = cy * (1 - k);
        }
        group.updateWorldMatrix(true, true);
      }
    } catch (e) {}
    // world-space wheel centre AFTER rigging — must match pre-rig position exactly
    const post = new THREE.Vector3();
    for (const node of g.nodes) {
      _boxTmp.setFromObject(node);
      if (!_boxTmp.isEmpty()) post.add(_boxTmp.getCenter(_v3a));
    }
    post.multiplyScalar(1 / Math.max(1, g.nodes.length));
    const delta = pre.distanceTo(post);
    if (isFinite(delta)) maxDelta = Math.max(maxDelta, delta);
    wheels.push({
      pivot, spin, isFront: q[0] === 'F', baseYaw: 0, node: null,
      radius: Math.max(0.22, Math.min(0.55, g.sy * 0.5)), quad: q, rigDelta: delta,
      localCenter: mid.toArray(),
    });
  }
  setupWheels.lastMaxDelta = maxDelta;
  return wheels;
}

// ---- geometry audit (QA / automated 32-model verification) -----------------
export function auditCarGeometry(car) {
  if (!car || !car.group) return null;
  const group = car.group;
  group.updateWorldMatrix(true, true);
  const invG = new THREE.Matrix4().copy(group.matrixWorld).invert();
  const wheelPivots = new Set((car.wheels || []).map((w) => w.pivot));
  const isUnder = (o, root) => { let p = o; while (p) { if (p === root) return true; p = p.parent; } return false; };
  const inWheel = (o) => { let p = o; while (p && p !== group) { if (wheelPivots.has(p)) return true; p = p.parent; } return false; };
  const bodyBox = new THREE.Box3(), wheelBox = new THREE.Box3(), tmp = new THREE.Box3();
  let meshes = 0, visibleMeshes = 0;
  group.traverse((o) => {
    if (!o.isMesh) return;
    meshes++;
    if (o.visible) visibleMeshes++;
    if (o === car.shadow || (car.neonGroup && isUnder(o, car.neonGroup))) return;
    if (!o.visible) return;
    tmp.setFromObject(o);
    if (tmp.isEmpty() || !isFinite(tmp.min.x)) return;
    tmp.applyMatrix4(invG);
    if (inWheel(o)) wheelBox.union(tmp); else bodyBox.union(tmp);
  });
  if (bodyBox.isEmpty()) return { error: 'no-body', meshes, visibleMeshes };
  const bSize = bodyBox.getSize(new THREE.Vector3());
  const bCenter = bodyBox.getCenter(new THREE.Vector3());
  const wheels = (car.wheels || []).map((w) => {
    const wb = new THREE.Box3();
    const tw = new THREE.Box3();
    w.pivot.traverse((o) => { if (!o.isMesh) return; tw.setFromObject(o); if (!tw.isEmpty() && isFinite(tw.min.x)) wb.union(tw); });
    if (wb.isEmpty()) return { quad: w.quad, error: 'empty' };
    const span = new THREE.Box3(wb.min.clone(), wb.max.clone());
    const cWorld = span.getCenter(new THREE.Vector3());
    // spin test: rotate 90° around the axle (X) — world centre must stay put
    const rx = w.spin.rotation.x; w.spin.rotation.x = rx + Math.PI / 2; group.updateMatrixWorld(true);
    const sb = new THREE.Box3(); w.pivot.traverse((o) => { if (!o.isMesh) return; tw.setFromObject(o); if (!tw.isEmpty() && isFinite(tw.min.x)) sb.union(tw); });
    const dSpin = sb.getCenter(new THREE.Vector3()).distanceTo(cWorld);
    w.spin.rotation.x = rx; group.updateMatrixWorld(true);
    // steer test (front wheels): yaw ±0.42 — centre must stay inside the arch
    let dSteer = 0;
    if (w.isFront) {
      const ry = w.pivot.rotation.y; w.pivot.rotation.y = ry + 0.42; group.updateMatrixWorld(true);
      const tb = new THREE.Box3(); w.pivot.traverse((o) => { if (!o.isMesh) return; tw.setFromObject(o); if (!tw.isEmpty() && isFinite(tw.min.x)) tb.union(tw); });
      dSteer = tb.getCenter(new THREE.Vector3()).distanceTo(cWorld);
      w.pivot.rotation.y = ry; group.updateMatrixWorld(true);
    }
    const local = span.clone().applyMatrix4(invG);
    const lc = local.getCenter(new THREE.Vector3()), ls = local.getSize(new THREE.Vector3());
    return {
      quad: w.quad, isFront: w.isFront, x: lc.x, y: lc.y, z: lc.z, w: ls.x, h: ls.y, d: ls.z,
      minY: local.min.y, maxY: local.max.y, rigDelta: w.rigDelta, spinDelta: dSpin, steerDelta: dSteer,
      nodes: w.spin.children.length,
      // v23 — per-mesh material dump (tire/sidewall QA): reads back the RUNTIME material state of every mesh in the wheel
      parts: (() => {
        const arr = [];
        w.pivot.traverse((o) => {
          if (!o.isMesh) return;
          const ms = Array.isArray(o.material) ? o.material : [o.material];
          const b3 = new THREE.Box3().setFromObject(o); const s3 = b3.getSize(new THREE.Vector3());
          for (const m of ms) {
            if (!m) continue;
            arr.push({ n: o.name, mat: m.name || m.type, c: m.color ? m.color.getHexString() : '', me: m.metalness != null ? +m.metalness.toFixed(2) : null, ro: m.roughness != null ? +m.roughness.toFixed(2) : null, op: m.opacity != null ? +m.opacity.toFixed(2) : 1, tr: !!m.transparent, en: m.envMapIntensity != null ? +m.envMapIntensity.toFixed(2) : null, ei: m.emissiveIntensity != null ? +m.emissiveIntensity.toFixed(2) : null, hasMap: !!m.map, w: +s3.x.toFixed(2), h: +s3.y.toFixed(2), dp: +s3.z.toFixed(2), vis: o.visible });
          }
        });
        return arr;
      })(),
    };
  });
  const halfW = bSize.x / 2, halfL = bSize.z / 2;
  const issues = [];
  if (Math.abs(bCenter.x) > 0.06) issues.push('body off-centre x=' + bCenter.x.toFixed(2));
  if (Math.abs(bCenter.z) > 0.06) issues.push('body off-centre z=' + bCenter.z.toFixed(2));
  if (bodyBox.min.y < -0.04) issues.push('body under ground minY=' + bodyBox.min.y.toFixed(2));
  const groundY = Math.min(bodyBox.min.y, wheelBox.isEmpty() ? 99 : wheelBox.min.y);
  if (Math.abs(groundY) > 0.06) issues.push('ground gap minY=' + groundY.toFixed(2));
  if (bSize.z < 3.6 || bSize.z > 5.6) issues.push('length=' + bSize.z.toFixed(2));
  if (bSize.x < 1.4 || bSize.x > 2.8) issues.push('width=' + bSize.x.toFixed(2));
  if (bSize.y < 0.8 || bSize.y > 2.2) issues.push('height=' + bSize.y.toFixed(2));
  if (wheels.length < 4) issues.push('wheels=' + wheels.length);
  for (const w of wheels) {
    if (w.error) { issues.push(w.quad + ':' + w.error); continue; }
    if (!(w.rigDelta < 0.01)) issues.push(w.quad + ' rigDelta=' + (w.rigDelta != null ? w.rigDelta.toFixed(3) : 'n/a'));
    if (Math.abs(w.x) > halfW + 0.15) issues.push(w.quad + ' |x|=' + Math.abs(w.x).toFixed(2) + '>' + (halfW + 0.15).toFixed(2));
    if (Math.abs(w.z) > halfL) issues.push(w.quad + ' |z|=' + Math.abs(w.z).toFixed(2) + '>' + halfL.toFixed(2));
    if (w.minY > 0.08) issues.push(w.quad + ' floats minY=' + w.minY.toFixed(2));
    if (w.y > bSize.y * 0.55) issues.push(w.quad + ' too high y=' + w.y.toFixed(2));
    if (w.spinDelta > 0.03) issues.push(w.quad + ' spinWobble=' + w.spinDelta.toFixed(3));
    if (w.steerDelta > 0.06) issues.push(w.quad + ' steerShift=' + w.steerDelta.toFixed(3));
  }
  return {
    modelKey: car.modelKey, ready: !!car.ready, failed: !!car.failed, meshes, visibleMeshes,
    body: { min: bodyBox.min.toArray(), max: bodyBox.max.toArray(), size: bSize.toArray(), center: bCenter.toArray(), groundY },
    wheels, issues, ok: issues.length === 0,
  };
}

// v20 — exact ground snap: measure the WHOLE car (body + all 4 rigged wheels) in the group frame and move body + wheel pivots together
// so the lowest tyre vertex sits at exactly y = 0 (never shifts wheels apart from the body).
function snapToGround(norm, group, wheels) {
  if (!norm || !group) return;
  group.updateWorldMatrix(true, true); norm.updateMatrixWorld(true);
  const invG = new THREE.Matrix4().copy(group.matrixWorld).invert();
  const box = new THREE.Box3();
  const tmp = new THREE.Box3();
  const addObj = (o) => { if (!o || !o.isMesh || !o.visible) return; tmp.setFromObject(o); if (!tmp.isEmpty() && isFinite(tmp.min.x)) box.union(tmp); };
  norm.traverse(addObj);
  for (const w of (wheels || [])) { if (w && w.pivot) w.pivot.traverse(addObj); }
  if (box.isEmpty()) return;
  box.applyMatrix4(invG);
  const dy = box.min.y;
  if (!isFinite(dy) || Math.abs(dy) < 0.0004) return;
  norm.position.y -= dy;
  for (const w of (wheels || [])) { if (w && w.pivot) w.pivot.position.y -= dy; }
  norm.updateMatrixWorld(true); group.updateWorldMatrix(true, true);
}

export const RIG_REPORT = {};
// v25 (#24314) — FERRARI LAFERRARI tire sidewalls: the source GLB's tire is an open-ended tread band (no rubber sidewall), so the
// bright rim barrel + thin dark band read as a gold drum with a floating crescent. Add matte-black rubber sidewall rings (#16181c).
function addLaFTireSidewalls(car) {
  const rubber = new THREE.MeshStandardMaterial({ color: 0x16181c, roughness: 0.93, metalness: 0.02, side: THREE.DoubleSide });
  rubber.name = 'tire_rubber_sidewall';
  rubber.__tireSide = true;
  for (const w of car.wheels) {
    if (!w.spin) continue;
    let tread = null;
    w.pivot.traverse((o) => { if (!tread && o.isMesh && /tread/i.test((o.material && o.material.name) || o.name || '')) tread = o; });
    if (!tread) continue;
    const tb = new THREE.Box3().setFromObject(tread);
    const tc = tb.getCenter(new THREE.Vector3()); const ts = tb.getSize(new THREE.Vector3());
    const R = Math.max(0.2, Math.min(ts.y, ts.z) * 0.5);
    const halfW = Math.max(0.08, ts.x * 0.5);
    const inner = R * 0.76;
    const geo = new THREE.RingGeometry(inner, R * 1.005, 48, 1);
    geo.__wheelInst = true;
    const cl = w.spin.worldToLocal(tc.clone());
    const sx = Math.sign(w.pivot.position.x || 1) || 1;
    for (const off of [halfW + 0.004, -halfW - 0.004]) {
      const ring = new THREE.Mesh(geo, rubber);
      ring.rotation.y = Math.PI / 2;
      ring.position.set(cl.x + off, cl.y, cl.z);
      ring.frustumCulled = false;
      w.spin.add(ring);
    }
  }
}

export function createGLBCar(modelKey, appearance = {}, opts = {}) {
  const def = MODEL_DB[modelKey] || null;
  if (!def) { const bad = new THREE.Group(); return { kind: 'coupe', isGLB: false, modelKey, group: bad, wheels: [], ready: true, failed: true, cap: {}, dispose() {} }; }
  pins.set(modelKey, (pins.get(modelKey) || 0) + 1);
  lastUsed.set(modelKey, ++useTick);
  const sh = getShared();
  const group = new THREE.Group();
  const studio = !!opts.studio;
  const car = {
    kind: def && def.file.startsWith('tr_f1') ? 'f1' : (appearance.kind || 'coupe'),
    isGLB: true, modelKey, group,
    wheels: [], tailSprites: [], headSprites: [], flameSprites: [], flameSpots: [],
    ownMats: [], ownTex: [], spoiler: appearance.spoiler || 'none',
    wheelStyle: appearance.wheelStyle || '5spoke', exhaust: appearance.exhaust || 'twin',
    tier: appearance.tier || 0, bodyKit: appearance.bodyKit || 'stock', accentColor: appearance.accent,
    envI: studio ? 1.35 : 1.1, ready: false, failed: false,
    cap: def ? def.cap : { paint: false, wheelColor: false, wheelStyle: false, spoiler: false, exhaust: false, neon: true },
    modelDef: def,
  };
  // ground contact shadow (procedural blob like the legacy car)
  const shadowMat = new THREE.MeshBasicMaterial({ map: sh.shadowTex, transparent: true, opacity: 0.82, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  const shadow = new THREE.Mesh(sh.shadowGeo, shadowMat);
  shadow.scale.set(2.9, 1, 5.5);
  shadow.position.y = 0.03;
  car.shadow = shadow;
  group.add(shadow);

  // proxies so existing look/stat code (bodyMat.color / rimMat.color) keeps working
  let curColor = appearance.color ?? 0xffffff;
  let curRim = appearance.wheelColor ?? 0xd6dce6;
  let curAccent = appearance.accent ?? 0x111318;
  let paintMats = [], rimMats = [], accentMats = [], headMats = [], tailMats = [];
  let look = { neon: appearance.neon || 0, neonId: appearance.neonId || 'none' };
  const applyColor = () => {
    for (const m of paintMats) { if (m.color) m.color.setHex(curColor); }
    if (car.bodyMat) car.bodyMat.__hex = curColor;
  };
  const applyRim = () => { for (const m of rimMats) { if (m.color) m.color.setHex(curRim); } };
  const applyAccent = () => { for (const m of accentMats) { if (m.color) m.color.setHex(curAccent); } };
  car.bodyMat = makeColorProxy(curColor, (h) => { curColor = h; for (const m of paintMats) m.color.setHex(h); });
  car.accentMat = makeColorProxy(curAccent, (h) => { curAccent = h; for (const m of accentMats) m.color.setHex(h); });
  car.rimMat = makeColorProxy(curRim, (h) => { curRim = h; for (const m of rimMats) m.color.setHex(h); });

  // neon underglow
  function buildNeon(hex) {
    if (car.neonGroup) { group.remove(car.neonGroup); car.neonGroup.traverse((o) => { if (o.material && o.material.dispose) o.material.dispose(); }); car.neonGroup = null; car.neonMats = null; }
    if (!hex) return;
    const ng = new THREE.Group();
    const matSide = new THREE.MeshBasicMaterial({ map: sh.glowTex, color: hex, transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending });
    const matCore = new THREE.MeshBasicMaterial({ map: sh.glowTex, color: hex, transparent: true, opacity: 0.45, depthWrite: false, blending: THREE.AdditiveBlending });
    for (const side of [-1, 1]) {
      const strip = new THREE.Mesh(sh.glowGeo, matSide);
      strip.scale.set(1.15, 1, 4.6); strip.position.set(side * 0.92, 0.04, -0.05); ng.add(strip);
    }
    const core = new THREE.Mesh(sh.glowGeo, matCore);
    core.scale.set(3.8, 1, 6.4); core.position.set(0, 0.032, -0.05); ng.add(core);
    car.neonMats = [matSide, matCore]; car.neonGroup = ng; group.add(ng);
  }
  buildNeon(look.neon);

  // behaviour API (same contract as procedural cars)
  car.braking = false;
  car.reverseOn = false;
  car._wheelToken = 0;
  car.setBrake = (on) => {
    if (car.braking === on) return; car.braking = on;
    for (const sp of car.tailSpriteObjs || []) sp.material.opacity = on ? 0.95 : (studio ? 0.22 : 0.42);
    if (car.reverseOn) return;
    for (const m of tailMats) if ('emissiveIntensity' in m) m.emissiveIntensity = on ? 1.35 : Math.max(0.55, m.__baseEmissive || 0.55);
  };
  // v11 — per-car authentic reverse lights (white) & headlight power control
  car.setReverse = (on) => {
    on = !!on;
    if (car.reverseOn === on) return;
    car.reverseOn = on;
    for (const m of tailMats) {
      if (m.emissive && m.emissive.setHex) m.emissive.setHex(on ? 0xffffff : 0xff2a1c);
      if ('emissiveIntensity' in m) m.emissiveIntensity = on ? 1.35 : (car.braking ? 1.35 : Math.max(0.55, m.__baseEmissive || 0.55));
    }
  };
  car.headOn = !studio;
  car.setHead = (on) => {
    on = !!on; car.headOn = on;
    for (const m of headMats) if ('emissiveIntensity' in m) m.emissiveIntensity = on ? 1.45 : 0.28;
    for (const sp of car.headSpriteObjs || []) sp.material.opacity = on ? 0.85 : 0.12;
  };
  // v11 — real OEM wheel pack mounting (stock wheel meshes hidden — ZERO overlap, matched diameter & offset)
  let wheelStyleCur = appearance.wheelStyle || 'stock';
  let wheelMounts = [];
  function clearMountedWheels() {
    for (const m of wheelMounts) {
      for (const ch of m.stockHidden) { try { ch.visible = true; } catch (e) {} }
      try { if (m.group.parent) m.group.parent.remove(m.group); } catch (e) {}
      m.group.traverse((o) => {
        if (o.geometry && o.geometry.__wheelInst) { try { o.geometry.dispose(); } catch (e) {} }
        if (o.material && o.material.__wheelInst) { try { o.material.dispose(); } catch (e) {} }
      });
    }
    wheelMounts = [];
  }
  function applyCurRimToWheels() {
    for (const m of wheelMounts) for (const mat of m.mats) if (mat.color) mat.color.setHex(curRim);
  }
  function mountWheelStyle(styleId) {
    clearMountedWheels();
    car.wheelStyleMounted = null;
    if (!styleId || styleId === 'stock' || !car.wheels || car.wheels.length < 4) return;
    if (!car.wheelStyleAllowed) return;   // legacy low-poly wheel boxes stay stock (their pivot boxes are not accurate)
    const token = ++car._wheelToken;
    loadWheelPack(styleId).then((gltf) => {
      if (car.disposed || car._wheelToken !== token) return;
      try {
        const src = gltf.scene;
        for (const w of car.wheels) {
          const spin = w.spin;
          const box = new THREE.Box3().setFromObject(w.pivot);
          const size = box.getSize(new THREE.Vector3());
          const R = Math.max(0.22, Math.min(0.52, Math.min(size.y, size.z) * 0.5));
          const width = Math.max(0.15, Math.min(0.34, size.x || 0.24));
          const sideSign = w.pivot.position.x >= 0 ? 1 : -1;      // +X = driver's left
          const stockHidden = spin.children.slice();
          for (const ch of stockHidden) ch.visible = false;
          const g = new THREE.Group(); g.__wheelInst = true;
          const wTire = Math.max(0.16, Math.min(0.30, width));
          const tireMat = new THREE.MeshStandardMaterial({ color: 0x0b0c10, roughness: 0.92, metalness: 0.02 });
          tireMat.__wheelInst = true;
          // v12: open-ended tyre barrel (NO solid caps — the spoked alloy face & sidewall rings stay visible)
          const tireGeo = new THREE.CylinderGeometry(R, R, wTire, 32, 1, true);
          tireGeo.rotateZ(Math.PI / 2); tireGeo.__wheelInst = true;
          g.add(new THREE.Mesh(tireGeo, tireMat));
          // rubber sidewall rings on both faces (hole = alloy radius) — realistic tyre profile
          const rimR = R * 0.70;
          const wallGeo = new THREE.RingGeometry(rimR * 0.95, R * 0.995, 32);
          wallGeo.rotateY(Math.PI / 2); wallGeo.__wheelInst = true;
          const wallMat = new THREE.MeshStandardMaterial({ color: 0x111319, roughness: 0.88, metalness: 0.04, side: THREE.DoubleSide });
          wallMat.__wheelInst = true;
          for (const sx of [-1, 1]) {
            const ring = new THREE.Mesh(wallGeo, wallMat);
            ring.position.x = sx * (wTire * 0.5 - 0.002);
            g.add(ring);
          }
          // dark inner barrel + brake disc so the wheel never looks see-through
          const barrelGeo = new THREE.CylinderGeometry(R * 0.66, R * 0.66, wTire * 0.86, 20, 1, true); barrelGeo.rotateZ(Math.PI / 2); barrelGeo.__wheelInst = true;
          const barrelMat = new THREE.MeshStandardMaterial({ color: 0x07080b, roughness: 0.85, metalness: 0.2, side: THREE.BackSide }); barrelMat.__wheelInst = true;
          g.add(new THREE.Mesh(barrelGeo, barrelMat));
          const discGeo = new THREE.CylinderGeometry(R * 0.52, R * 0.52, 0.028, 24); discGeo.rotateZ(Math.PI / 2); discGeo.__wheelInst = true;
          const discMat = new THREE.MeshStandardMaterial({ color: 0x3a3f48, roughness: 0.42, metalness: 0.85 }); discMat.__wheelInst = true;
          const disc = new THREE.Mesh(discGeo, discMat); disc.position.x = -sideSign * 0.02; g.add(disc);
          // v12 OEM alloy face — all 8 dream-car-garage packs share: X axis, outer face at x=0, body extends to -X
          const rim = src.clone(true);
          const rbox = new THREE.Box3().setFromObject(rim);
          const rsize = rbox.getSize(new THREE.Vector3());
          const rRad = Math.max(rsize.y, rsize.z) * 0.5 || 0.27;
          const sc = (rimR / rRad) * 1.02;
          const mats = [];
          rim.traverse((o) => {
            if (!o.isMesh) return;
            o.frustumCulled = true;
            const ms = Array.isArray(o.material) ? o.material : [o.material];
            const cl = ms.map((mm) => {
              if (!mm) return mm;
              const c = mm.clone(); c.__wheelInst = true;
              if ('transmission' in c && c.transmission > 0) { c.transmission = 0; c.transparent = false; c.opacity = 1; }
              const dark = /black|rubber|tire|tyre|disc|dark|plastic|trim|mirror|glass|lens|badge/i.test(String(mm.name || ''));
              if (c.color && !dark) c.color.setHex(curRim);
              if ('metalness' in c) c.metalness = dark ? Math.min(c.metalness ?? 0.3, 0.35) : Math.max(c.metalness ?? 0.6, 0.82);
              if ('roughness' in c) c.roughness = dark ? Math.max(c.roughness ?? 0.5, 0.52) : Math.min(c.roughness ?? 0.4, 0.30);
              if (c.envMap !== undefined && envMap) { c.envMap = envMap; c.envMapIntensity = 1.25; }
              c.side = THREE.DoubleSide;
              c.needsUpdate = true;
              mats.push(c); return c;
            });
            o.material = Array.isArray(o.material) ? cl : cl[0];
          });
          const rimWrap = new THREE.Group();
          rimWrap.add(rim);
          rimWrap.scale.setScalar(sc);
          // alloy face flush with the outer tyre sidewall, body reaching inward
          if (sideSign > 0) { rimWrap.position.x = wTire * 0.5 - 0.004; }
          else { rimWrap.rotation.y = Math.PI; rimWrap.position.x = -(wTire * 0.5 - 0.004); }
          g.add(rimWrap);
          spin.add(g);
          wheelMounts.push({ spin, group: g, mats, stockHidden });
        }
        car.wheelStyleMounted = styleId;
      } catch (e) {}
    }).catch(() => {});
  }
  car.mountWheelStyle = mountWheelStyle;
  let boostOn = false;
  car.setBoost = (on) => { if (boostOn === on) return; boostOn = on; for (const f of car.flameSprites) f.visible = on; if (car.flameGroup) car.flameGroup.visible = !!on; };
  car.setDRS = () => {};
  car.steerAngle = 0;
  car.setSteer = (v) => { car.steerAngle = v; for (const w of car.wheels) if (w.isFront) w.pivot.rotation.y = w.baseYaw - v * 0.42; };
  car.updateWheels = (dt, speed) => { for (const w of car.wheels) w.spin.rotation.x += (speed * dt) / (w.radius || 0.34); };
  car.notch = (n) => { car.group.rotation.z = n.roll || 0; car.group.rotation.x = n.pitch || 0; };
  // live preview / appearance updates
  car.applyAppearance = (app) => {
    if (!app) return;
    if (app.color != null) { curColor = app.color; car.bodyMat.color.setHex(app.color); }
    if (app.wheelColor != null) { curRim = app.wheelColor; car.rimMat.color.setHex(app.wheelColor); applyCurRimToWheels(); }
    if (app.accent != null) { curAccent = app.accent; car.accentMat.color.setHex(app.accent); }
    if (app.wheelStyle != null && app.wheelStyle !== wheelStyleCur) { wheelStyleCur = app.wheelStyle; if (car.ready) mountWheelStyle(wheelStyleCur); }
    if (app.neon !== undefined && app.neon !== look.neon) { look.neon = app.neon; buildNeon(app.neon); }
  };
  car.setPaint = (hex) => { curColor = hex; applyColor(); };
  car.setRimColor = (hex) => { curRim = hex; applyRim(); };
  car.setNeon = (hex) => { look.neon = hex; buildNeon(hex); };
  car.dispose = () => {
    if (car.__disposed) return;
    car.__disposed = true;
    try { clearMountedWheels(); } catch (e) {}
    // source geometry/textures stay cached in the GLTF cache; dispose only per-instance cloned materials and own textures
    group.traverse((o) => {
      if (o.material) {
        const ms = Array.isArray(o.material) ? o.material : [o.material];
        for (const m of ms) {
          if (!m || m.userData.__sharedModelMat) continue;
          if (m.map && m.map.userData && m.map.userData.__instance) m.map.dispose();
          m.dispose();
        }
      }
    });
    if (car.neonGroup) car.neonGroup.traverse((o) => { if (o.material && o.material.dispose) o.material.dispose(); });
    const n = Math.max(0, (pins.get(modelKey) || 1) - 1);
    if (n <= 0) pins.delete(modelKey); else pins.set(modelKey, n);
    // source GLB is no longer pinned by this instance -> let the LRU cache release it when over budget
    try { evictCache(modelKey); } catch (e) {}
  };

  // ---- async load & rig ----
  const loadP = loadGLTF(modelKey).then((gltf) => {
    if (car.disposed) return;
    const src = gltf.scene;
    const inst = src.clone(true);
    const paintSet = new Set(def ? def.paint : []);
    const rimSet = new Set(def ? def.rim : []);
    const accentSet = new Set(def ? def.accent : []);
    const headSet = new Set(def ? def.head : []);
    const tailSet = new Set(def ? def.tail : []);
    const matCache = new Map();
    inst.traverse((o) => {
      if (!o.isMesh) return;
      const ms = Array.isArray(o.material) ? o.material : [o.material];
      const cloned = ms.map((m) => {
        if (!m) return m;
        if (!matCache.has(m)) matCache.set(m, cloneMaterial(m, paintSet, rimSet, accentSet, headSet, tailSet, def ? def.matFix : null, o.name || ''));
        return matCache.get(m);
      });
      o.material = Array.isArray(o.material) ? cloned : cloned[0];
      o.frustumCulled = true;
    });
    for (const m of matCache.values()) {
      if (m.__role === 'paint') paintMats.push(m);
      else if (m.__role === 'rim') rimMats.push(m);
      else if (m.__role === 'accent') accentMats.push(m);
      else if (m.__role === 'head') headMats.push(m);
      else if (m.__role === 'tail') tailMats.push(m);
    }
    applyColor(); applyRim(); applyAccent();

    // normalise orientation, scale, center, ground contact — computed while norm is STILL DETACHED,
    // so the box is in the car's own local frame regardless of where/when the group sits in the scene.
    const norm = new THREE.Group();
    norm.add(inst);
    inst.rotation.y = def ? def.yaw : 0;
    if (def && def.yLift) inst.position.y += def.yLift;   // v11: lift models whose lowest vertex dips under y=0
    norm.updateMatrixWorld(true);
    let box = new THREE.Box3().setFromObject(norm);
    let size = box.getSize(new THREE.Vector3());
    const targetLen = (def && def.len) || (appearance.kind === 'f1' ? 5.2 : 4.7);
    const s = targetLen / Math.max(0.001, Math.max(size.x, size.z));
    norm.scale.multiplyScalar(s);
    norm.updateMatrixWorld(true);
    box = new THREE.Box3().setFromObject(norm);
    const ctr = box.getCenter(new THREE.Vector3());
    norm.position.x -= ctr.x; norm.position.z -= ctr.z; norm.position.y -= box.min.y;
    norm.updateMatrixWorld(true);
    box = new THREE.Box3().setFromObject(norm);
    size = box.getSize(new THREE.Vector3());
    const ctr2 = box.getCenter(new THREE.Vector3());

    group.add(norm);
    group.updateWorldMatrix(true, true);
    car.modelGroup = norm;
    car.size = [size.x, size.y, size.z];
    car.center = [ctr2.x, ctr2.y, ctr2.z];

    // shadow size matches footprint
    shadow.scale.set(size.x * 1.32, 1, size.z * 1.16);

    // wheel rigging (group-local box; rigging preserves every wheel mesh's exact world position)
    try { car.splitWheels = splitMergedWheels(inst, group, box); } catch (e) { car.splitWheels = -1; window.__splitErr = String(e && e.stack || e); }
    try { car.wheels = setupWheels(inst, group, box); } catch (e) { car.wheels = []; }
    try { if (modelKey === 'ferrari_laferrari') addLaFTireSidewalls(car); } catch (e) {}
    // v11: mount the selected real OEM wheel pack (if any) once the pivots exist
    // v20: NEVER force a generic aftermarket wheel pack onto a car — every car keeps its real factory wheels from its source GLB.
    if (wheelStyleCur && wheelStyleCur !== 'stock') mountWheelStyle(wheelStyleCur);
    // v20 GROUNDING: after wheel rigging, snap the whole car (norm + wheel pivots) so its lowest vertex sits at exactly y=0
    try { snapToGround(norm, group, car.wheels); } catch (e) {}
    RIG_REPORT[modelKey] = { split: car.splitWheels, wheels: car.wheels.length, front: car.wheels.filter((w) => w.isFront).length, quads: car.wheels.map((w) => w.quad).join(''), size: size.toArray().map((n) => Math.round(n * 100) / 100), wheelsNodes: car.wheels.map((w) => w.spin ? w.spin.children.length : 0), maxDelta: Math.round((setupWheels.lastMaxDelta || 0) * 100000) / 100000 };
    if (!car.wheels.length) {
      // some models parent wheel meshes under nodes not caught by name: try a looser material-only pass already included above
    }
    // head / tail glow sprites
    const frontZ = box.max.z - 0.25, rearZ = box.min.z - 0.05, frontY = size.y * 0.52;
    const spreadX = size.x * 0.30;
    if (!studio) {
      for (const side of [-1, 1]) {
        const hm = new THREE.SpriteMaterial({ map: sh.glowTex, color: 0xfff1c8, transparent: true, opacity: 0.75, depthWrite: false, blending: THREE.AdditiveBlending });
        const sp = new THREE.Sprite(hm); sp.position.set(side * spreadX, frontY, frontZ); sp.scale.setScalar(0.9);
        group.add(sp); (car.headSpriteObjs = car.headSpriteObjs || []).push(sp); car.headSprites.push(side);
      }
      for (const side of [-1, 1]) {
        const tm = new THREE.SpriteMaterial({ map: sh.glowTex, color: 0xff3020, transparent: true, opacity: 0.4, depthWrite: false, blending: THREE.AdditiveBlending });
        const sp = new THREE.Sprite(tm); sp.position.set(side * spreadX, size.y * 0.68, rearZ); sp.scale.setScalar(0.72);
        group.add(sp); (car.tailSpriteObjs = car.tailSpriteObjs || []).push(sp); car.tailSprites.push(side);
      }
    }
    // boost flame sprites at the rear
    const exN = appearance.kind === 'f1' || /f1/.test(modelKey) ? 1 : 2;
    for (let i = 0; i < exN; i++) {
      const fx = exN === 1 ? 0 : (i === 0 ? -size.x * 0.16 : size.x * 0.16);
      const fm = new THREE.SpriteMaterial({ map: sh.glowTex, color: 0x66d8ff, transparent: true, opacity: 0.92, depthWrite: false, blending: THREE.AdditiveBlending });
      const fl = new THREE.Sprite(fm); fl.position.set(fx, size.y * 0.30, rearZ - 0.22); fl.scale.setScalar(1.15); fl.visible = false;
      group.add(fl); car.flameSprites.push(fl); car.flameSpots.push([fx, size.y * 0.30, rearZ - 0.22]);
    }
    // v22 (#23782) — NITRO VFX: bright animated twin exhaust flame cones anchored at the tailpipes (blue-cyan outer + white-hot core,
    // amber-violet on max boost) with dynamic length & flicker. Driven per-frame by car.updateBoostFx(now, on, gauge).
    {
      const flameGroup = new THREE.Group(); flameGroup.visible = false; group.add(flameGroup);
      car.flameGroup = flameGroup; car.flameCones = [];
      const exY = size.y * 0.30, exZ = rearZ - 0.02;
      const exSpots = exN === 1 ? [[0, exY, exZ]] : [[-size.x * 0.16, exY, exZ], [size.x * 0.16, exY, exZ]];
      for (const [ex, ey, ez] of exSpots) {
        const outerMat = new THREE.MeshBasicMaterial({ color: 0x36c6ff, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, side: THREE.DoubleSide });
        const innerMat = new THREE.MeshBasicMaterial({ color: 0xf2fdff, transparent: true, opacity: 0.95, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, side: THREE.DoubleSide });
        const outerG = new THREE.ConeGeometry(0.115, 1.0, 12, 1, true); outerG.rotateX(-Math.PI / 2); outerG.translate(0, 0, -0.5);
        const innerG = new THREE.ConeGeometry(0.06, 0.78, 10, 1, true); innerG.rotateX(-Math.PI / 2); innerG.translate(0, 0, -0.39);
        const outer = new THREE.Mesh(outerG, outerMat); const inner = new THREE.Mesh(innerG, innerMat);
        outer.position.set(ex, ey, ez); inner.position.set(ex, ey, ez);
        outer.visible = inner.visible = false;
        flameGroup.add(outer); flameGroup.add(inner);
        car.flameCones.push({ outer, inner, outerMat, innerMat });
      }
      car.updateBoostFx = (now, on, gauge) => {
        if (!car.flameCones || !car.flameCones.length) return;
        const g = car.flameGroup; if (!g) return;
        g.visible = !!on; for (const c of car.flameCones) c.outer.visible = c.inner.visible = !!on;
        if (!on) return;
        const t = (typeof now === 'number' ? now : (typeof performance !== 'undefined' ? performance.now() : Date.now())) / 1000;
        const lvl = Math.max(0, Math.min(1, gauge == null ? 0.5 : gauge));
        const hot = lvl > 0.82;                       // max/perfect boost → amber-violet flame
        for (let i = 0; i < car.flameCones.length; i++) {
          const c = car.flameCones[i];
          const flick = 0.5 + 0.5 * Math.sin(t * 47 + i * 2.1) * Math.sin(t * 31 + i);
          const len = (1.25 + 0.85 * Math.abs(Math.sin(t * 26 + i * 1.7)) + 0.35 * lvl) * (hot ? 1.25 : 1.0);
          c.outer.scale.set(1.0 + 0.28 * flick, 1.0 + 0.28 * flick, len);
          c.inner.scale.set(0.95 + 0.22 * flick, 0.95 + 0.22 * flick, len * 0.72);
          c.outerMat.color.setHex(hot ? 0xff7a2a : (i % 2 === 0 ? 0x36c6ff : 0x6fe8ff));
          c.innerMat.color.setHex(hot ? 0xffe6c2 : 0xf2fdff);
        }
      };
    }
    // re-apply neon under the normalized footprint
    if (look.neon) buildNeon(look.neon);
    car.ready = true;
    lastUsed.set(modelKey, ++useTick);
    try { evictCache(modelKey); } catch (e) {}
    if (typeof opts.onReady === 'function') { try { opts.onReady(car); } catch (e) {} }
  }).catch((err) => {
    car.failed = true;
    const n = Math.max(0, (pins.get(modelKey) || 1) - 1);
    if (n <= 0) pins.delete(modelKey); else pins.set(modelKey, n);
    console.warn('[models] load failed', modelKey, err);
    if (typeof opts.onFail === 'function') { try { opts.onFail(err); } catch (e) {} }
  });
  car.readyPromise = loadP;
  car.disposed = false;
  return car;
}

// dispose helper aware of the stub
const _origDispose = null;
export function disposeGLBCar(car) {
  if (!car) return;
  car.disposed = true;
  try { car.dispose(); } catch (e) {}
}
