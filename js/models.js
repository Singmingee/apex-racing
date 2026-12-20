// APEX RACING v10 — lazy .glb vehicle loader + normalizer (forward +Z, ground y=0, wheel pivots, paint/rim/neon API)
// Only the selected showroom car and the cars taking part in the current race are ever requested.
import * as THREE from '../vendor/three.module.min.js';
import { GLTFLoader } from '../vendor/loaders/GLTFLoader.js';
import { DRACOLoader } from '../vendor/loaders/DRACOLoader.js';
import { KTX2Loader } from '../vendor/loaders/KTX2Loader.js';
import { MeshoptDecoder } from '../vendor/libs/meshopt_decoder.module.js';
import { MODEL_DB } from './modeldb.js?v=10';

let loader = null, ktx2 = null, draco = null;
let envMap = null;
let shared = null;
const cache = new Map();      // modelKey -> Promise<{ scene, size, center }>
const stats = { requested: 0, loaded: 0, failed: 0, cacheHits: 0, bytes: 0, keys: [] };

function getShared() {
  if (shared) return shared;
  const glowCan = document.createElement('canvas'); glowCan.width = glowCan.height = 128;
  const g = glowCan.getContext('2d');
  const rg = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  rg.addColorStop(0, 'rgba(255,255,255,1)'); rg.addColorStop(0.42, 'rgba(255,255,255,0.36)'); rg.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = rg; g.fillRect(0, 0, 128, 128);
  const glowTex = new THREE.CanvasTexture(glowCan); glowTex.colorSpace = THREE.SRGBColorSpace;

  const shCan = document.createElement('canvas'); shCan.width = shCan.height = 128;
  const sg = shCan.getContext('2d');
  const srg = sg.createRadialGradient(64, 64, 6, 64, 64, 64);
  srg.addColorStop(0, 'rgba(0,0,0,0.78)'); srg.addColorStop(0.45, 'rgba(0,0,0,0.5)'); srg.addColorStop(1, 'rgba(0,0,0,0)');
  sg.fillStyle = srg; sg.fillRect(0, 0, 128, 128);
  const shadowTex = new THREE.CanvasTexture(shCan);

  const shadowGeo = new THREE.PlaneGeometry(1, 1); shadowGeo.rotateX(-Math.PI / 2);
  const glowGeo = new THREE.PlaneGeometry(1, 1); glowGeo.rotateX(-Math.PI / 2);

  shared = { glowTex, shadowTex, shadowGeo, glowGeo };
  return shared;
}

export function initModels(renderer, map) {
  if (map) envMap = map;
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

function loadGLTF(modelKey) {
  const def = MODEL_DB[modelKey];
  if (!def) return Promise.reject(new Error('unknown model ' + modelKey));
  if (cache.has(modelKey)) { stats.cacheHits++; return cache.get(modelKey); }
  stats.requested++; if (!stats.keys.includes(modelKey)) stats.keys.push(modelKey);
  const p = new Promise((resolve, reject) => {
    loader.load('assets/models/' + def.file, (gltf) => {
      stats.loaded++;
      resolve(gltf);
    }, undefined, (err) => {
      stats.failed++;
      cache.delete(modelKey);
      reject(err && err.message ? err : new Error('glb load failed: ' + modelKey));
    });
  });
  cache.set(modelKey, p);
  return p;
}

export function preloadModel(modelKey) { return loadGLTF(modelKey).catch(() => null); }
export function getModelStats() {
  return { ...stats, keys: stats.keys.slice(), cached: cache.size, inflight: [...cache.keys()] };
}

// ---- palette / material matching helpers ---------------------------------
function cloneMaterial(m, paintSet, rimSet, accentSet, headSet, tailSet) {
  let c = m.clone();
  const mk = (m.name || '');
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
  }
  if (tailSet.has(mk)) {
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
function setupWheels(root, group, box) {
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  const halfW = size.x / 2, halfL = size.z / 2;
  const candidates = [];
  let order = 0;
  root.updateMatrixWorld(true);
  root.traverse((o) => {
    if (!o.isMesh && o.children.length === 0) return;
    const nm = String(o.name || '');
    let roleHit = /wheel|tyre|tire|rim/i.test(nm);
    if (!roleHit && o.isMesh) {
      const ms = Array.isArray(o.material) ? o.material : [o.material];
      roleHit = ms.some((m) => m && /tire|tyre|rubber|rim|wheel/i.test(m.name || ''));
    }
    if (!roleHit) return;
    if (/steer/i.test(nm)) return;
    const b = new THREE.Box3().setFromObject(o);
    if (!isFinite(b.min.x)) return;
    const s = b.getSize(new THREE.Vector3()), c = b.getCenter(new THREE.Vector3());
    if (Math.max(s.x, s.y, s.z) > Math.min(size.x, size.z) * 0.48) return;
    if (s.y > size.y * 0.6) return;
    if (Math.abs(c.x - center.x) < size.x * 0.22) return;     // steering wheel / centre parts
    if (Math.abs(c.y - center.y) > size.y * 0.55) return;
    if (c.y > size.y * 0.5) return;                           // top-mounted bits
    if (Math.abs(c.z - center.z) < size.z * 0.12) return;
    candidates.push({ node: o, center: c, size: s, depth: 0, order: order++ });
  });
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
    if (!quads[q]) quads[q] = { nodes: [], min: c.center.clone(), max: c.center.clone(), sy: c.size.y };
    quads[q].nodes.push(c.node);
    quads[q].min.min(c.center); quads[q].max.max(c.center);
    quads[q].sy = Math.max(quads[q].sy, c.size.y);
  }
  const wheels = [];
  for (const [q, g] of Object.entries(quads)) {
    const mid = g.min.clone().add(g.max).multiplyScalar(0.5);
    // pivot in group-local space (group is at origin while rigging)
    const pivot = new THREE.Group(); pivot.position.copy(mid);
    const spin = new THREE.Group(); pivot.add(spin);
    for (const node of g.nodes) {
      try { spin.attach(node); } catch (e) { try { node.parent && node.parent.remove(node); spin.add(node); } catch (e2) {} }
    }
    group.add(pivot);
    wheels.push({
      pivot, spin, isFront: q[0] === 'F', baseYaw: 0, node: null,
      radius: Math.max(0.22, Math.min(0.55, g.sy * 0.5)), quad: q,
    });
  }
  return wheels;
}

export const RIG_REPORT = {};
export function createGLBCar(modelKey, appearance = {}, opts = {}) {
  const def = MODEL_DB[modelKey] || null;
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
  const shadowMat = new THREE.MeshBasicMaterial({ map: sh.shadowTex, transparent: true, opacity: 0.72, depthWrite: false });
  const shadow = new THREE.Mesh(sh.shadowGeo, shadowMat);
  shadow.scale.set(2.9, 1, 5.5);
  shadow.position.y = 0.025;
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
  car.setBrake = (on) => {
    if (car.braking === on) return; car.braking = on;
    for (const sp of car.tailSpriteObjs || []) sp.material.opacity = on ? 0.95 : (studio ? 0.22 : 0.42);
    for (const m of tailMats) if ('emissiveIntensity' in m) m.emissiveIntensity = on ? 1.35 : Math.max(0.55, m.__baseEmissive || 0.55);
  };
  let boostOn = false;
  car.setBoost = (on) => { if (boostOn === on) return; boostOn = on; for (const f of car.flameSprites) f.visible = on; };
  car.setDRS = () => {};
  car.steerAngle = 0;
  car.setSteer = (v) => { car.steerAngle = v; for (const w of car.wheels) if (w.isFront) w.pivot.rotation.y = w.baseYaw - v * 0.42; };
  car.updateWheels = (dt, speed) => { for (const w of car.wheels) w.spin.rotation.x += (speed * dt) / (w.radius || 0.34); };
  car.notch = (n) => { car.group.rotation.z = n.roll || 0; car.group.rotation.x = n.pitch || 0; };
  // live preview / appearance updates
  car.applyAppearance = (app) => {
    if (!app) return;
    if (app.color != null) { curColor = app.color; car.bodyMat.color.setHex(app.color); }
    if (app.wheelColor != null) { curRim = app.wheelColor; car.rimMat.color.setHex(app.wheelColor); }
    if (app.accent != null) { curAccent = app.accent; car.accentMat.color.setHex(app.accent); }
    if (app.neon !== undefined && app.neon !== look.neon) { look.neon = app.neon; buildNeon(app.neon); }
  };
  car.setPaint = (hex) => { curColor = hex; applyColor(); };
  car.setRimColor = (hex) => { curRim = hex; applyRim(); };
  car.setNeon = (hex) => { look.neon = hex; buildNeon(hex); };
  car.dispose = () => {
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
        if (!matCache.has(m)) matCache.set(m, cloneMaterial(m, paintSet, rimSet, accentSet, headSet, tailSet));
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

    // normalise orientation, scale, center, ground contact
    const norm = new THREE.Group();
    norm.add(inst);
    inst.rotation.y = def ? def.yaw : 0;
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
    car.modelGroup = norm;
    car.size = [size.x, size.y, size.z];
    car.center = [ctr2.x, ctr2.y, ctr2.z];

    // shadow size matches footprint
    shadow.scale.set(size.x * 1.32, 1, size.z * 1.16);

    // wheel rigging (skip F1 open-wheelers? still works — they expose WHEEL_* nodes)
    try { car.wheels = setupWheels(inst, group, box); } catch (e) { car.wheels = []; }
    RIG_REPORT[modelKey] = { wheels: car.wheels.length, front: car.wheels.filter((w) => w.isFront).length, quads: car.wheels.map((w) => w.quad).join(''), size: size.toArray().map((n) => Math.round(n * 100) / 100), wheelsNodes: car.wheels.map((w) => w.spin ? w.spin.children.length : 0) };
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
    // re-apply neon under the normalized footprint
    if (look.neon) buildNeon(look.neon);
    car.ready = true;
    if (typeof opts.onReady === 'function') { try { opts.onReady(car); } catch (e) {} }
  }).catch((err) => {
    car.failed = true;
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
