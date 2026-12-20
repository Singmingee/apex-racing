// APEX RACING v11 — 3D HANGAR showroom (home / shop / garage / tuning backdrop)
// * Real .glb hangar stage (devvinish/ai-parabellum-game "SCI FI HANGAR" by Kerem Kavalci, CC BY 4.0) over the dark mirror floor.
// * Limited-time CHRISTMAS GARAGE theme (2026-12-20 → 2026-12-31, auto-reverts 2027-01-01; optional Settings toggle):
//   decorated tree, twinkling fairy lights, gift boxes, gently falling snow, warm gold / crimson / emerald rim lighting.
// * MULTI-SHOT CINEMATIC SHOWROOM CAMERA: hero front 3/4 push-in → hood/roof flyover → low wheel-to-taillight pan → rear 3/4,
//   with gentle blended cross-cuts, immediately yielding to manual drag / wheel orbit.
// * v11 loading fix: the previous car stays visible (dimmed) while the next .glb streams in — a sleek centered loading ring +
//   % overlay sits on the turntable, then the new car eases/slides in. Stale loads (fast clicking) are cancelled by token.
import * as THREE from '../vendor/three.module.min.js';
import { GLTFLoader } from '../vendor/loaders/GLTFLoader.js';
import { MeshoptDecoder } from '../vendor/libs/meshopt_decoder.module.js';
import { buildAnyCar, disposeCarModel, getCarEnvMap } from './car.js?v=12';
import { getLoadProgress, preloadModel } from './models.js?v=12';
import { MODEL_DB as MODEL_TRIS } from './modeldb.js?v=12';
import { clamp, damp, IS_IOS } from './util.js?v=12';

const MIRROR_HEAVY = false;
const FONT = '"Rajdhani", "Arial Black", "Noto Sans KR", sans-serif';

function canvasTex(w, h, draw, opts = {}) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  const paint = () => { ctx.clearRect(0, 0, w, h); draw(ctx, w, h); };
  paint();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = opts.aniso ?? 4;
  if (opts.repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(opts.repeat[0], opts.repeat[1]); }
  if (opts.redrawOnFonts && typeof document !== 'undefined' && document.fonts && document.fonts.ready) {
    document.fonts.ready.then(() => { try { paint(); t.needsUpdate = true; } catch (e) {} }).catch(() => {});
  }
  return t;
}

function floorTex() {
  return canvasTex(1024, 1024, (ctx, w, h) => {
    ctx.fillStyle = '#080b12'; ctx.fillRect(0, 0, w, h);
    const rnd = (() => { let s = 91; return () => ((s = (s * 16807) % 2147483647) / 2147483647); })();
    const n = 4, sz = w / n;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const v = 10 + Math.floor(rnd() * 10);
      ctx.fillStyle = `rgb(${v},${v + 3},${v + 8})`;
      ctx.fillRect(i * sz + 1, j * sz + 1, sz - 2, sz - 2);
    }
    for (let i = 0; i < 900; i++) {
      const v = 30 + Math.floor(rnd() * 90);
      ctx.fillStyle = `rgba(${v},${v + 6},${v + 14},${0.025 + rnd() * 0.04})`;
      ctx.beginPath(); ctx.arc(rnd() * w, rnd() * h, 2 + rnd() * 16, 0, Math.PI * 2); ctx.fill();
    }
    ctx.strokeStyle = 'rgba(120,140,170,0.16)'; ctx.lineWidth = 3;
    for (let i = 0; i <= n; i++) {
      ctx.beginPath(); ctx.moveTo(i * sz, 0); ctx.lineTo(i * sz, h); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, i * sz); ctx.lineTo(w, i * sz); ctx.stroke();
    }
  }, { repeat: [3, 3], aniso: 8 });
}

function softboxTex() {
  return canvasTex(256, 64, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#ffffff'); g.addColorStop(0.5, '#f4f8ff'); g.addColorStop(1, '#cfd8ea');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    const lip = ctx.createLinearGradient(0, 0, w, 0);
    lip.addColorStop(0, 'rgba(0,0,0,0.45)'); lip.addColorStop(0.12, 'rgba(0,0,0,0)'); lip.addColorStop(0.88, 'rgba(0,0,0,0)'); lip.addColorStop(1, 'rgba(0,0,0,0.45)');
    ctx.fillStyle = lip; ctx.fillRect(0, 0, w, h);
  });
}
function softShadowTex() {
  return canvasTex(256, 256, (ctx, w, h) => {
    const g = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    g.addColorStop(0, 'rgba(0,0,0,0.85)'); g.addColorStop(0.42, 'rgba(0,0,0,0.55)'); g.addColorStop(0.78, 'rgba(0,0,0,0.16)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  });
}

// ---- hangar environment GLB (loaded once, cached) ----
const envCache = { loading: null, gltf: null };
function loadHangar() {
  if (envCache.gltf) return Promise.resolve(envCache.gltf);
  if (envCache.loading) return envCache.loading;
  envCache.loading = new Promise((resolve, reject) => {
    const ld = new GLTFLoader();
    ld.setMeshoptDecoder(MeshoptDecoder);
    ld.load('assets/models/env/hangar.glb', (gltf) => { envCache.gltf = gltf; resolve(gltf); }, undefined, (e) => { envCache.loading = null; reject(e); });
  });
  return envCache.loading;
}

// ---- Christmas date gate: active 2026-12-20 → 2026-12-31 (auto reverts 2027-01-01) ----
export function christmasDateActive(now = new Date()) {
  const y = now.getFullYear(), m = now.getMonth() + 1, d = now.getDate();
  return (y === 2026 && m === 12 && d >= 20 && d <= 31);
}
export function christmasEnabled() {
  try {
    const pref = localStorage.getItem('apex.xmas.theme');
    if (pref === 'off') return false;
    if (pref === 'on') return christmasDateActive();
  } catch (e) {}
  return christmasDateActive();
}

export function createShowroom(renderer) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x05070c);
  const envMap = getCarEnvMap();
  if (envMap) scene.environment = envMap;

  const camera = new THREE.PerspectiveCamera(36, 4 / 3, 0.05, 160);
  camera.position.set(6, 1.5, 4);

  const disposables = [];
  const track = (o) => { disposables.push(o); return o; };

  // ---------------- lighting ----------------
  const hemi = new THREE.HemisphereLight(0x8fa6cc, 0x0a0c12, 0.46); scene.add(hemi);
  const key = new THREE.SpotLight(0xffffff, 440, 36, 0.62, 0.72, 1.7);
  key.position.set(4.2, 7.6, 4.6); key.target.position.set(0, 0.45, 0); scene.add(key); scene.add(key.target);
  const rimA = new THREE.SpotLight(0x35c8ff, 380, 32, 0.7, 0.8, 1.6);
  rimA.position.set(-5.6, 3.4, -4.4); rimA.target.position.set(0, 0.55, 0); scene.add(rimA); scene.add(rimA.target);
  const rimB = new THREE.SpotLight(0xffa63c, 320, 32, 0.75, 0.85, 1.6);
  rimB.position.set(5.4, 2.6, -5.2); rimB.target.position.set(0, 0.5, 0); scene.add(rimB); scene.add(rimB.target);
  const fill = new THREE.SpotLight(0xbcd4ff, 160, 32, 0.7, 0.9, 1.8);
  fill.position.set(-4.8, 4.4, 5.2); fill.target.position.set(0, 0.6, 0); scene.add(fill); scene.add(fill.target);
  const spotLights = [{ sp: key, base: 440 }, { sp: rimA, base: 380 }, { sp: rimB, base: 320 }, { sp: fill, base: 160 }];
  const THEMES = {
    standard: { hemiS: 0x8fa6cc, hemiG: 0x0a0c12, rimA: 0x35c8ff, rimB: 0xffa63c, fill: 0xbcd4ff, key: 0xffffff, ring: 0x6fdcff, ring2: 0xffb14a, band: 0.55 },
    christmas: { hemiS: 0xd8c0a8, hemiG: 0x140c0c, rimA: 0x35d27a, rimB: 0xff3a44, fill: 0xffd27a, key: 0xfff0d8, ring: 0x39e07d, ring2: 0xffcc55, band: 0.72 },
  };
  let themeName = 'standard';

  // ---------------- dark studio architecture (mirror floor stays — hangar rises around it) ----------------
  const voidMat = track(new THREE.MeshBasicMaterial({ color: 0x030409 }));
  const voidPlane = new THREE.Mesh(track(new THREE.PlaneGeometry(70, 70)), voidMat);
  voidPlane.rotation.x = -Math.PI / 2; voidPlane.position.y = -6.5; scene.add(voidPlane);

  const floorMat = track(new THREE.MeshBasicMaterial({ map: track(floorTex()), color: 0x2c384a, transparent: true, opacity: 0.42, depthWrite: false }));
  const floor = new THREE.Mesh(track(new THREE.PlaneGeometry(40, 40)), floorMat);
  floor.rotation.x = -Math.PI / 2; floor.position.y = 0.012; floor.renderOrder = 2; scene.add(floor);

  const cyMat = track(new THREE.MeshBasicMaterial({ color: 0x070a12, side: THREE.BackSide }));
  const cy = new THREE.Mesh(track(new THREE.CylinderGeometry(18, 18, 16, 48, 1, true)), cyMat);
  cy.position.y = 5; scene.add(cy);

  const bandTex = track(canvasTex(1024, 64, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, 'rgba(60,120,180,0)'); g.addColorStop(0.48, 'rgba(70,150,220,0.55)'); g.addColorStop(0.52, 'rgba(255,170,80,0.35)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  }));
  const bandMat = track(new THREE.MeshBasicMaterial({ map: bandTex, transparent: true, opacity: 0.5, side: THREE.BackSide, depthWrite: false }));
  const band = new THREE.Mesh(track(new THREE.CylinderGeometry(17.4, 17.4, 2.8, 48, 1, true)), bandMat);
  band.position.y = 2.6; scene.add(band);

  const sbTex = track(softboxTex());
  const sbMat = track(new THREE.MeshBasicMaterial({ map: sbTex, toneMapped: false, transparent: true, opacity: 0.85 }));
  for (const [x, z, w, d, rot] of [[0, 0, 5.6, 2.0, 0], [-4.6, -3.2, 4.4, 1.7, 0.5], [4.8, -2.6, 4.4, 1.7, -0.5], [0, 4.6, 5.0, 1.6, 0]]) {
    const sb = new THREE.Mesh(track(new THREE.BoxGeometry(w, 0.08, d)), sbMat);
    sb.position.set(x, 7.4, z); sb.rotation.y = rot; scene.add(sb);
  }

  const ringMat = track(new THREE.MeshBasicMaterial({ color: 0x6fdcff, transparent: true, opacity: 0.55 }));
  const ring = new THREE.Mesh(track(new THREE.TorusGeometry(3.35, 0.016, 8, 120)), ringMat);
  ring.rotation.x = Math.PI / 2; ring.position.y = 0.026; ring.renderOrder = 3; scene.add(ring);
  const ring2Mat = track(new THREE.MeshBasicMaterial({ color: 0xffb14a, transparent: true, opacity: 0.35 }));
  const ring2 = new THREE.Mesh(track(new THREE.TorusGeometry(4.1, 0.012, 8, 120)), ring2Mat);
  ring2.rotation.x = Math.PI / 2; ring2.position.y = 0.02; ring2.renderOrder = 3; scene.add(ring2);

  const carShadowMat = track(new THREE.MeshBasicMaterial({ map: track(softShadowTex()), transparent: true, opacity: 0.85, depthWrite: false }));
  const carShadow = new THREE.Mesh(track(new THREE.PlaneGeometry(3.6, 6.4)), carShadowMat);
  carShadow.rotation.x = -Math.PI / 2; carShadow.position.y = 0.022; carShadow.renderOrder = 3; scene.add(carShadow);

  // ---------------- v11 real 3D HANGAR environment stage ----------------
  let hangarGroup = null, hangarMats = [];
  loadHangar().then((gltf) => {
    try {
      const inst = gltf.scene.clone(true);
      // the source hangar carries a 213k-triangle surface-detail plane; the 16k-triangle base structure is the stage we need
      const rm = [];
      inst.traverse((o) => { if (o.isMesh && /Details_Cevre/i.test(o.name || '')) rm.push(o); });
      for (const o of rm) if (o.parent) o.parent.remove(o);
      inst.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(inst);
      const size = box.getSize(new THREE.Vector3());
      const ctr = box.getCenter(new THREE.Vector3());
      const s = 9.6 / Math.max(size.x, size.z);       // hangar deck ~9.6 m across (frames the 4.6 m hero car)
      const wrap = new THREE.Group();
      wrap.add(inst);
      inst.position.set(-ctr.x, -ctr.y, -ctr.z);        // center at origin
      wrap.scale.setScalar(s);
      wrap.position.y = -box.max.y * s - 0.14;          // deck top sits slightly below the glass floor (car wheels rest ON it)
      wrap.rotation.y = Math.PI * 0.25;
      inst.traverse((o) => {
        if (!o.isMesh) return;
        const ms = Array.isArray(o.material) ? o.material : [o.material];
        for (const m of ms) {
          if (!m) continue;
          m.envMap = envMap; if ('envMapIntensity' in m) m.envMapIntensity = 0.85;
          if (m.emissive) { m.emissiveIntensity = Math.max(m.emissiveIntensity || 0, 1.15); }
          hangarMats.push(m);
        }
      });
      hangarGroup = wrap;
      scene.add(wrap);
    } catch (e) {}
  }).catch(() => {});

  // ---------------- v11 Christmas garage props (tree / gifts / fairy lights / snow) ----------------
  const xmas = new THREE.Group();
  xmas.visible = false; scene.add(xmas);
  let fairyLights = [], fairyBase = [], snowPts = null, snowVel = null, starMesh = null, xmasTrees = [];
  (function buildChristmas() {
    const g = new THREE.Group();
    // decorated tree (layered cones + trunk + star + baubles)
    function makeTree(x, z, sc, rot) {
      const t = new THREE.Group();
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.09 * sc, 0.12 * sc, 0.55 * sc, 10), new THREE.MeshLambertMaterial({ color: 0x4a2e1a }));
      trunk.position.y = 0.27 * sc; t.add(trunk);
      const green = [0x0f6b3a, 0x0c5a30, 0x0a4a28];
      for (let i = 0; i < 3; i++) {
        const r = (0.72 - i * 0.17) * sc, h = 0.78 * sc;
        const cone = new THREE.Mesh(new THREE.ConeGeometry(r, h, 14), new THREE.MeshStandardMaterial({ color: green[i], roughness: 0.82, metalness: 0.05, emissive: 0x062a14, emissiveIntensity: 0.5 }));
        cone.position.y = (0.55 + i * 0.42) * sc + h * 0.32; t.add(cone);
      }
      // star
      const starMat = new THREE.MeshBasicMaterial({ color: 0xffe27a });
      const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.13 * sc, 0), starMat);
      star.position.y = 2.28 * sc; t.add(star);
      // baubles
      const cols = [0xff3a44, 0xffcc44, 0x3ad6ff, 0xff69b4, 0xffffff];
      for (let i = 0; i < 14; i++) {
        const a = i * 2.4, hh = (0.55 + (i % 3) * 0.4 + (i % 2) * 0.1) * sc;
        const rr = (0.68 - (i % 3) * 0.16) * sc;
        const b = new THREE.Mesh(new THREE.SphereGeometry(0.055 * sc, 8, 6), new THREE.MeshBasicMaterial({ color: cols[i % cols.length] }));
        b.position.set(Math.cos(a) * rr, hh + 0.12 * sc, Math.sin(a) * rr); t.add(b);
      }
      t.position.set(x, 0, z); t.rotation.y = rot || 0; t.userData.star = star;
      return t;
    }
    const treeA = makeTree(-5.4, -3.9, 1.3, 0.3); g.add(treeA);
    const treeB = makeTree(5.5, -4.0, 0.95, 1.2); g.add(treeB);
    xmasTrees = [treeA, treeB];
    starMesh = treeA.userData.star;
    // gift boxes
    const giftDefs = [
      [-4.3, -2.9, 0.62, 0.46, 0.58, 0xd81f2a, 0xffd24a], [-4.85, -2.15, 0.44, 0.36, 0.44, 0x1f8f4a, 0xffffff],
      [4.45, -3.0, 0.6, 0.42, 0.56, 0xffb020, 0xd81f2a], [4.95, -2.3, 0.42, 0.34, 0.42, 0x2a63d8, 0xffd24a],
      [-4.4, 2.6, 0.5, 0.38, 0.48, 0x1f8f4a, 0xffd24a], [4.5, 2.5, 0.56, 0.42, 0.52, 0xd81f2a, 0xffffff],
    ];
    for (const [x, z, w, h, d, col, rib] of giftDefs) {
      const bg = new THREE.Group();
      const bx = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ color: col, roughness: 0.55, metalness: 0.15 }));
      bx.position.y = h / 2; bg.add(bx);
      const r1 = new THREE.Mesh(new THREE.BoxGeometry(w * 0.18, h * 1.02, d * 1.02), new THREE.MeshStandardMaterial({ color: rib, roughness: 0.4, metalness: 0.4 }));
      r1.position.y = h / 2; bg.add(r1);
      const r2 = new THREE.Mesh(new THREE.BoxGeometry(w * 1.02, h * 1.02, d * 0.18), new THREE.MeshStandardMaterial({ color: rib, roughness: 0.4, metalness: 0.4 }));
      r2.position.y = h / 2; bg.add(r2);
      const bow = new THREE.Mesh(new THREE.TorusGeometry(w * 0.14, w * 0.045, 6, 12), new THREE.MeshStandardMaterial({ color: rib, roughness: 0.4, metalness: 0.4 }));
      bow.rotation.x = Math.PI / 2; bow.position.y = h + 0.02; bg.add(bow);
      bg.position.set(x, 0, z); bg.rotation.y = (x + z) * 0.7; g.add(bg);
    }
    // fairy lights — strings of twinkling bulbs around the hangar ring
    const bulbGeo = new THREE.SphereGeometry(0.055, 6, 5);
    const pal = [0xffd24a, 0xff3a44, 0x3ad6ff, 0x39e07d, 0xff7ad9, 0xffffff];
    for (let k = 0; k < 3; k++) {
      const R = 5.3 + k * 1.35, n = 30;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        const y = 2.6 + k * 1.15 + Math.sin(a * 5 + k) * 0.28;
        const m = new THREE.MeshBasicMaterial({ color: pal[(i + k) % pal.length] });
        const b = new THREE.Mesh(bulbGeo, m);
        b.position.set(Math.cos(a) * R, y, Math.sin(a) * R);
        g.add(b);
        fairyLights.push({ mat: m, base: pal[(i + k) % pal.length], phase: i * 0.72 + k * 1.9 });
      }
    }
    // gently falling snow particles
    const SN = IS_IOS ? 150 : 420;
    const pos = new Float32Array(SN * 3);
    snowVel = new Float32Array(SN * 3);
    for (let i = 0; i < SN; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 22; pos[i * 3 + 1] = Math.random() * 11; pos[i * 3 + 2] = (Math.random() - 0.5) * 22;
      snowVel[i * 3] = (Math.random() - 0.5) * 0.32; snowVel[i * 3 + 1] = -(0.35 + Math.random() * 0.55); snowVel[i * 3 + 2] = (Math.random() - 0.5) * 0.32;
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const snowTex = canvasTex(32, 32, (ctx, w, h) => {
      const rg = ctx.createRadialGradient(16, 16, 0, 16, 16, 16);
      rg.addColorStop(0, 'rgba(255,255,255,1)'); rg.addColorStop(0.5, 'rgba(255,255,255,0.65)'); rg.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = rg; ctx.fillRect(0, 0, w, h);
    });
    const sm = new THREE.PointsMaterial({ map: snowTex, color: 0xffffff, size: 0.16, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true });
    snowPts = new THREE.Points(sg, sm); snowPts.frustumCulled = false;
    g.add(snowPts);
    xmas.add(g);
  })();

  // ---------------- car instance + mirror reflection + LOADING TRANSITION (v11) ----------------
  const CAR_Y = 0.16;   // wheels rest on top of the hangar deck
  let car = null, carId = null, carAppearance = null, carZoom = 1;
  let mirrorWrap = null, mirrorClone = null, mirrorMats = [];
  let swap = null, swapOut = null, pulse = 0;
  const SLIDE_OUT_DUR = 0.2, SLIDE_IN_DUR = 0.34;
  const fadedMats = [];
  // v11 loading state: pending car while its GLB streams in (token cancels stale loads)
  let pending = null;         // { appearance, token, dir, animate, startedAt }
  let loadToken = 0;
  let loaderShown = false, loaderFrac = 0, loaderLabel = '';
  const loaderEl = () => (typeof document !== 'undefined' ? document.getElementById('showroomLoader') : null);
  function setLoaderUI(show, frac, label) {
    const el = loaderEl(); if (!el) return;
    if (show) { el.classList.remove('hidden'); } else { el.classList.add('hidden'); }
    const bar = el.querySelector('.srl-fill');
    const pct = el.querySelector('#srlPct');
    const lb = el.querySelector('#srlLabel');
    if (bar) bar.style.width = Math.round(clamp(frac, 0, 1) * 100) + '%';
    if (pct) pct.textContent = Math.round(clamp(frac, 0, 1) * 100) + '%';
    if (lb && label) lb.textContent = label;
    loaderShown = !!show;
  }

  function disposeMirror() {
    if (mirrorWrap) {
      scene.remove(mirrorWrap);
      mirrorWrap.traverse((o) => {
        if (o.material) {
          const ms = Array.isArray(o.material) ? o.material : [o.material];
          for (const m of ms) { if (m && m.__mirrorMat) m.dispose(); }
        }
      });
      mirrorWrap = null; mirrorClone = null; mirrorMats = [];
    }
  }
  function buildMirror(source) {
    disposeMirror();
    if (!source || !source.group) return;
    if (IS_IOS) return;   // v11 iOS Safari Jetsam guard: never double-render the car (no mirror clone on iOS/iPadOS)
    // perf guard: the mirrored clone doubles triangle count — skip for very heavy chassis (keeps iPad Safari smooth)
    const heavy = source.isGLB && source.modelKey && source.tris > 140000;
    if (heavy && !MIRROR_HEAVY) return;
    const clone = source.group.clone(true);
    mirrorWrap = new THREE.Group();
    mirrorWrap.scale.set(1, -1, 1);
    mirrorWrap.add(clone);
    clone.position.copy(source.group.position);
    clone.rotation.copy(source.group.rotation);
    clone.scale.copy(source.group.scale);
    clone.traverse((o) => {
      if (o.isSprite) { o.visible = false; return; }
      if (o === clone) return;
      if (o.material) {
        const ms = Array.isArray(o.material) ? o.material : [o.material];
        const cloned = ms.map((m) => {
          if (!m) return m;
          const mm = m.clone();
          mm.__mirrorMat = true;
          mm.transparent = true;
          mm.opacity = Math.min(0.56, (m.transparent ? m.opacity : 0.62) * 0.7 + 0.2);
          mm.depthWrite = false;
          mm.envMapIntensity = (m.envMapIntensity || 1) * 0.6;
          if (mm.color && m.color) mm.color.copy(m.color);
          mirrorMats.push({ orig: m, mir: mm });
          return mm;
        });
        o.material = Array.isArray(o.material) ? cloned : cloned[0];
      }
      o.renderOrder = 1;
    });
    clone.children.forEach((c) => { if (c.isMesh && c.geometry && c.geometry.type === 'PlaneGeometry') c.visible = false; });
    mirrorClone = clone;
    scene.add(mirrorWrap);
  }
  function syncMirror() {
    if (mirrorClone && car) {
      mirrorClone.position.copy(car.group.position);
      mirrorClone.rotation.copy(car.group.rotation);
      mirrorClone.scale.copy(car.group.scale);
      mirrorClone.visible = car.group.visible;
    }
    if (mirrorClone && car && carShadow) {
      const sz = car.size || [2.1, 1.2, 4.6];
      carShadow.scale.set(sz[0] * 0.62, sz[2] * 0.44, 1);
    }
  }

  function fadeCar(c, k) {
    if (!c) return;
    c.group.traverse((o) => {
      if (!o.material) return;
      const ms = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of ms) {
        if (!m.userData.__fadeBase) m.userData.__fadeBase = { op: m.opacity, tr: m.transparent };
        if (!m.__fadeTracked) { m.__fadeTracked = true; fadedMats.push(m); }
        m.opacity = m.userData.__fadeBase.op * k;
        m.transparent = true;
      }
    });
  }
  function unfadeAll() {
    for (const m of fadedMats) {
      const b = m.userData.__fadeBase;
      if (b) { m.opacity = b.op; m.transparent = b.tr; }
      delete m.userData.__fadeBase; m.__fadeTracked = false;
    }
    fadedMats.length = 0;
  }
  function disposeStage() {
    unfadeAll();
    disposeMirror();
    if (swapOut) { scene.remove(swapOut.group); disposeCarModel(swapOut); swapOut = null; }
    if (car) { scene.remove(car.group); disposeCarModel(car); car = null; }
    swap = null;
  }

  function buildAndPlace(appearance, enter, dir = 1, dur = SLIDE_IN_DUR, token) {
    carId = appearance.carId;
    carAppearance = { ...appearance };
    carZoom = appearance.kind === 'f1' ? 1.15 : 1.0;
    const built = buildAnyCar(appearance, {
      studio: true, roadPool: false, night: false,
      onReady: () => {
        if (built !== car || token !== loadToken) return;   // stale load → ignore
        hideLoaderIfIdle();
        buildMirror(car); syncMirror();
        pulse = 1;
      },
    });
    if (appearance.modelKey) built.tris = (MODEL_TRIS[appearance.modelKey] || 0);
    built.wheelStyleAllowed = !!(appearance.caps && appearance.caps.wheelStyle);
    built.group.position.set(0, CAR_Y, 0);
    if (built.shadow) built.shadow.visible = false;
    if (built.headPool) built.headPool.visible = false;
    built.group.userData.basePos = built.group.position.clone();
    built.group.userData.baseScale = built.group.scale.clone();
    car = built;
    if (enter) {
      car.group.position.set(dir * 0.45, CAR_Y, -dir * 8.4);
      car.group.scale.copy(car.group.userData.baseScale).multiplyScalar(0.9);
      car.group.rotation.x = 0.06;
      swap = { phase: 'in', t: 0, dir, outDur: SLIDE_OUT_DUR, inDur: dur };
      pulse = 1;
    }
    scene.add(car.group);
    spinAngle = 0;
  }

  function hideLoaderIfIdle() {
    if (pending) return;
    if (loaderShown) setLoaderUI(false, 1, '');
  }

  function setCar(appearance, opts = {}) {
    if (!appearance) return;
    const dir = opts.dir || 1;
    // fast path: same car, only look change → live update (no reload)
    if (!pending && !swap && car && carId === appearance.carId && !opts.force) {
      const prev = carAppearance || {};
      const geomSame = prev.kind === appearance.kind && prev.neonId === appearance.neonId;
      if (geomSame) { updateAppearance(appearance); return; }
    }
    const token = ++loadToken;
    // If the requested model is already cached & ready, swap immediately (zero wait, no loader flash)
    const wantKey = appearance.modelKey;
    const curReady = car && car.ready && car.modelKey === wantKey && !opts.force && carId === appearance.carId;
    if (curReady) { pending = null; setLoaderUI(false, 1, ''); if (opts.animate !== false && dir) { /* no-op */ } updateAppearance(appearance); return; }
    // v11: keep the previous car visible while the next .glb streams in; show ring + % overlay
    pending = { appearance: { ...appearance }, token, dir, animate: !!opts.animate && dir !== 0, outDur: opts.outDur || SLIDE_OUT_DUR, inDur: opts.inDur || SLIDE_IN_DUR };
    loaderFrac = 0;
    if (wantKey) {
      const cached = getLoadProgress(wantKey);
      if (cached && cached.done) { /* cached glb resolves in microtask — still show slide-in */ }
      else { try { preloadModel(wantKey); } catch (e) {} }   // actually kick off the GLB stream so progress % advances
      setLoaderUI(true, cached && cached.done ? 1 : 0, opts.label || '');
    } else {
      setLoaderUI(false, 1, '');
    }
    if (!car) {
      // nothing on stage yet → mount right away (loader overlay covers the empty pedestal)
      const p = pending; pending = null;
      buildAndPlace(p.appearance, p.animate, p.dir || 1, p.inDur, p.token);
    }
  }

  // called every frame: watch the pending load, then run the slide-out/slide-in once ready
  function pumpPending(dt) {
    if (!pending) return;
    const tok = pending.token;
    const app = pending.appearance;
    // progress % of the pending GLB
    const pr = app.modelKey ? getLoadProgress(app.modelKey) : null;
    const targetFrac = pr ? (pr.done ? 1 : clamp(pr.frac || 0, 0, 0.96)) : 0;
    loaderFrac = loaderFrac + (targetFrac - loaderFrac) * Math.min(1, dt * 8);
    if (loaderShown) {
      const el = loaderEl();
      if (el) {
        const bar = el.querySelector('.srl-fill'); const pct = el.querySelector('#srlPct');
        const shown = Math.round(clamp(loaderFrac, 0, 1) * 100);
        if (bar) bar.style.width = shown + '%';
        if (pct) pct.textContent = shown + '%';
      }
    }
    // poll readiness (car.readyPromise resolves via onReady, but we also check car.ready for the cached path)
    if (pr && pr.failed) { pending = null; setLoaderUI(false, 1, ''); return; }   // load failed → keep the current car on stage
    const ready = pr && pr.done;
    if (!ready) return;
    if (pending.token !== tok) return;
    const p = pending; pending = null;
    loaderFrac = 1;
    if (el_resetIfNoPending()) {}
    if (car && p.animate) {
      // slide the previous car out, then mount the new one sliding in
      swapOut = car; car = null;
      disposeMirror();
      swapOut.group.userData.basePos = swapOut.group.position.clone();
      swapOut.group.userData.baseScale = swapOut.group.scale.clone();
      swapOut.group.userData.baseRotX = swapOut.group.rotation.x;
      fadeCar(swapOut, 1);
      swap = {
        phase: 'out', t: 0, dir: p.dir, outDur: p.outDur, inDur: p.inDur, appearance: p.appearance, token: tok,
      };
      pulse = 1;
    } else {
      disposeStage();
      buildAndPlace(p.appearance, !!p.animate, p.dir || 1, p.inDur, tok);
      if (!p.appearance.modelKey) setLoaderUI(false, 1, '');
    }
  }
  function el_resetIfNoPending() { if (!pending) setLoaderUI(false, 1, ''); }

  // fast-path live preview updates (paint / wheel colour / wheel style / neon / accent)
  function updateAppearance(appearance) {
    if (!car || !appearance) return;
    const prev = carAppearance || {};
    carAppearance = { ...carAppearance, ...appearance };
    if (car.isGLB) {
      if (car.applyAppearance) car.applyAppearance(appearance);
    } else {
      if (appearance.color !== prev.color) car.bodyMat.color.setHex(appearance.color);
      if (appearance.accent !== prev.accent) car.accentMat.color.setHex(appearance.accent);
      if (appearance.wheelColor !== prev.wheelColor) { if (car.rimMat) car.rimMat.color.setHex(appearance.wheelColor); else car.rimMat = car.sh.rimMat; }
      if (appearance.neon !== prev.neon) {
        if (car.neonGroup) {
          if (appearance.neon) { car.neonGroup.visible = true; for (const m of car.neonMats) m.color.setHex(appearance.neon); }
          else car.neonGroup.visible = false;
        }
      }
    }
    if (mirrorMats.length) {
      for (const { orig, mir } of mirrorMats) {
        if (orig.color && mir.color) mir.color.copy(orig.color);
        if (orig.emissive && mir.emissive) mir.emissive.copy(orig.emissive);
      }
    }
  }

  // ---------------- v11 MULTI-SHOT CINEMATIC CAMERA CHOREOGRAPHY ----------------
  // Each shot defines a function u∈[0,1] → { theta, r, h, lookY, lookZ, fov }. Shots blend with a short cross-cut.
  const SHOTS = [
    { name: 'hero-front', dur: 5.2 },      // front 3/4 hero push-in
    { name: 'hood-flyover', dur: 4.6 },    // hood → roof flyover sweep
    { name: 'wheel-taillight', dur: 5.0 }, // low front-wheel → taillight pan along the side
    { name: 'rear-hero', dur: 4.4 },       // low rear 3/4 hero pull-out
  ];
  const SHOT_TOTAL = SHOTS.reduce((a, s) => a + s.dur, 0);
  const shotEval = (i, u) => {
    const e = u * u * (3 - 2 * u);
    const base = baseR * carZoom;
    if (i === 0) {
      // front 3/4 push-in: starts wide at theta≈+0.62 front-left, pushes toward the hood
      const th = 0.62 - 0.30 * e;
      const r = base * (1.18 - 0.36 * e);
      const h = 1.66 - 0.42 * e;
      return { theta: th, r, h, lookY: 0.58, lookZ: 0.18 * e, fov: 35 + 2 * e };
    }
    if (i === 1) {
      // hood → roof flyover: high sweep from front over the roof to the rear
      const th = 0.18 - 0.55 * e;
      const r = base * (0.86 - 0.20 * e);
      const h = 2.15 - 0.35 * e + Math.sin(u * Math.PI) * 0.45;
      return { theta: th, r, h, lookY: 0.42 + 0.5 * e, lookZ: 0.55 - 1.05 * e, fov: 39 };
    }
    if (i === 2) {
      // low wheel-to-taillight pan: low camera tracking from front wheel back to the taillight
      const th = 1.46 - 0.62 * e;        // sweeping around driver's-left side to rear-left
      const r = base * (0.74 + 0.05 * e);
      const h = 0.62 + 0.12 * Math.sin(u * Math.PI);
      return { theta: th, r, h, lookY: 0.62, lookZ: 0.42 - 0.95 * e, fov: 33 };
    }
    // rear 3/4 low hero pull-out
    const th = 2.52 + 0.42 * e;
    const r = base * (0.86 + 0.26 * e);
    const h = 1.02 + 0.4 * e;
    return { theta: th, r, h, lookY: 0.62, lookZ: -0.25 * (1 - e), fov: 36 };
  };
  const BLEND = 0.55;
  let time = 0;
  let theta = 0.6, camH = 1.4, camR = 8.4, lookY = 0.62, lookZ = 0, camFov = 36;
  // manual orbit (drag / wheel) — immediately overrides the cinematic shots; returns after 4.5 s idle
  let dragging = false, manual = false;
  let manualTheta = 0.62, manualH = 1.48, manualR = 8.4, manualVel = 0, returnBlend = 0;
  let lastTouch = -99;
  const wallNow = () => (typeof performance !== 'undefined' ? performance.now() : Date.now()) / 1000;
  let dragX = 0, dragY = 0, dragT = -1;
  const DRAG_SENS = 0.75, MAX_VEL = 1.7, VEL_DECAY = 3.4;
  const THETA_MIN = -2.6, THETA_MAX = 3.05;
  let baseR = 8.4, viewW = 1024, viewH = 768, shiftY = 0, shiftXPx = 0, spinAngle = 0;
  const lookTarget = new THREE.Vector3(0, 0.62, 0);

  function shotAt(t) {
    let tt = ((t % SHOT_TOTAL) + SHOT_TOTAL) % SHOT_TOTAL;
    let i = 0;
    for (; i < SHOTS.length; i++) { if (tt < SHOTS[i].dur) break; tt -= SHOTS[i].dur; }
    const u = clamp(tt / SHOTS[i].dur, 0, 1);
    const cur = shotEval(i, u);
    // gentle cross-cut blend with the next shot at the very end / previous shot at the start
    if (u > 1 - BLEND / SHOTS[i].dur) {
      const k = (u - (1 - BLEND / SHOTS[i].dur)) / (BLEND / SHOTS[i].dur);
      const ks = k * k * (3 - 2 * k);
      const nx = shotEval((i + 1) % SHOTS.length, 0);
      // linear blend of polar-ish params (theta wrap-safe since adjacent shots share similar angles)
      const mix = (a, b) => a + (b - a) * ks;
      return { theta: mix(cur.theta, nx.theta), r: mix(cur.r, nx.r), h: mix(cur.h, nx.h), lookY: mix(cur.lookY, nx.lookY), lookZ: mix(cur.lookZ, nx.lookZ), fov: mix(cur.fov, nx.fov) };
    }
    if (u < BLEND / SHOTS[i].dur) {
      const k = u / (BLEND / SHOTS[i].dur);
      const ks = k * k * (3 - 2 * k);
      const pv = shotEval((i - 1 + SHOTS.length) % SHOTS.length, 1);
      const mix = (a, b) => a + (b - a) * ks;
      return { theta: mix(pv.theta, cur.theta), r: mix(pv.r, cur.r), h: mix(pv.h, cur.h), lookY: mix(pv.lookY, cur.lookY), lookZ: mix(pv.lookZ, cur.lookZ), fov: mix(pv.fov, cur.fov) };
    }
    return cur;
  }

  function applyCamera() {
    const zoomOut = 1 + (Math.abs(shiftXPx) / Math.max(1, viewW)) * 0.75;
    const R = camR * zoomOut;
    camera.position.set(Math.sin(theta) * R, camH, Math.cos(theta) * R);
    lookTarget.set(Math.sin(theta) * lookZ, lookY, Math.cos(theta) * lookZ);
    camera.lookAt(lookTarget);
    if (Math.abs(camera.fov - camFov) > 0.02) { camera.fov = camFov; camera.updateProjectionMatrix(); }
  }
  function applyViewOffset() { camera.setViewOffset(viewW, viewH, shiftXPx, shiftY, viewW, viewH); camera.updateProjectionMatrix(); }
  function resize(width, height) {
    viewW = Math.max(1, width); viewH = Math.max(1, height);
    const aspect = viewW / viewH;
    camera.aspect = aspect;
    baseR = clamp(8.1 + (aspect - 1.333) * 3.4, 8.1, 11.6);
    const phone = aspect > 1.8 || viewH < 480;
    shiftY = Math.round(viewH * (phone ? 0.035 : 0.03));
    applyViewOffset();
  }
  function setViewShift(px) {
    const next = clamp(Math.round(px), -Math.round(viewW * 0.3), Math.round(viewW * 0.4));
    if (next === shiftXPx) return;
    shiftXPx = next;
    applyViewOffset();
  }

  function update(dt) {
    time += dt;
    pumpPending(dt);

    // camera: cinematic choreography, or manual orbit
    const shot = shotAt(time);
    if (manual) {
      const idleWall = wallNow() - lastTouch;
      if (!dragging && idleWall > 4.5) {
        returnBlend = Math.min(1, returnBlend + dt / 1.1);
        const k = returnBlend * returnBlend * (3 - 2 * returnBlend);
        theta = manualTheta + (shot.theta - manualTheta) * k;
        camH = manualH + (shot.h - manualH) * k;
        camR = manualR + (shot.r - manualR) * k;
        lookY = 0.62; lookZ = shot.lookZ * k; camFov = 36 + (shot.fov - 36) * k;
        manualVel = 0;
        if (returnBlend >= 1) { manual = false; returnBlend = 0; }
      } else {
        if (!dragging && Math.abs(manualVel) > 0.0004) {
          manualTheta = clamp(manualTheta + manualVel * dt, THETA_MIN, THETA_MAX);
          manualVel *= Math.exp(-VEL_DECAY * dt);
        }
        theta = manualTheta; camH = manualH; camR = manualR; lookY = 0.62; lookZ = 0.0; camFov = 36;
      }
    } else {
      // smooth approach to the choreographed shot (handles cross-cut blends smoothly)
      const k = 1 - Math.exp(-dt * 7.5);
      theta += (shot.theta - theta) * k;
      camH += (shot.h - camH) * k;
      camR += (shot.r - camR) * k;
      lookY += (shot.lookY - lookY) * k;
      lookZ += (shot.lookZ - lookZ) * k;
      camFov += (shot.fov - camFov) * k;
    }
    camH = clamp(camH, 0.42, 3.6);
    applyCamera();

    // swap slide animation (old car out → new car in)
    if (swap) {
      swap.t += dt;
      if (swap.phase === 'out') {
        if (!swapOut) {
          const app = swap.appearance, d = swap.dir, dur = swap.inDur, tk = swap.token;
          swap = null;
          buildAndPlace(app, true, d, dur, tk);
        } else {
          const k = Math.min(1, swap.t / swap.outDur);
          const dir = swap.dir;
          const eIn = k * k;
          const g = swapOut.group;
          const bp = g.userData.basePos, bs = g.userData.baseScale;
          g.position.z = (bp ? bp.z : 0) + dir * 9.2 * eIn;
          g.position.x = dir * 0.55 * eIn;
          if (bs) g.scale.copy(bs).multiplyScalar(1 - 0.14 * eIn);
          g.rotation.x = (g.userData.baseRotX || 0) + 0.05 * eIn;
          fadeCar(swapOut, 1 - k * k);
          if (k >= 1) {
            unfadeAll();
            scene.remove(g); disposeCarModel(swapOut); swapOut = null;
            const app = swap.appearance, d = swap.dir, dur = swap.inDur, tk = swap.token;
            swap = null;
            buildAndPlace(app, true, d, dur, tk);
          }
        }
      } else if (swap.phase === 'in') {
        const k = Math.min(1, swap.t / swap.inDur);
        if (car) {
          const dir = swap.dir;
          const eOut = 1 - Math.pow(1 - k, 3);
          car.group.position.z = -dir * 8.4 * (1 - eOut);
          car.group.position.x = dir * 0.45 * (1 - eOut);
          if (car.group.userData.baseScale) {
            car.group.scale.copy(car.group.userData.baseScale)
              .multiplyScalar(0.9 + 0.1 * eOut + 0.018 * Math.sin(Math.PI * k));
          }
          car.group.rotation.x = 0.06 * (1 - eOut) * Math.max(0, 1 - k);
        }
        if (k >= 1) {
          if (car) {
            const bp = car.group.userData.basePos;
            car.group.position.set(bp ? bp.x : 0, CAR_Y, bp ? bp.z : 0);
            if (car.group.userData.baseScale) car.group.scale.copy(car.group.userData.baseScale);
            car.group.rotation.x = 0;
          }
          swap = null;
        }
      }
    }
    if (pulse > 0) {
      pulse = Math.max(0, pulse - dt * 1.9);
      const bump = 1 + 0.5 * pulse * pulse + 0.05 * Math.sin(time * 20) * pulse;
      for (const L of spotLights) L.sp.intensity = L.base * bump;
    }
    if (car) {
      spinAngle += dt * 0.35;
      for (const wh of car.wheels) wh.spin.rotation.x = Math.sin(spinAngle) * 0.02;
    }
    syncMirror();
    ringMat.opacity = 0.45 + 0.2 * Math.sin(time * 1.1) + 0.25 * pulse;
    ring2Mat.opacity = 0.28 + 0.14 * Math.sin(time * 0.9 + 1.2);
    // Christmas animation: twinkling fairy lights, star pulse, falling snow, tree sway
    if (xmas.visible) {
      for (const fl of fairyLights) {
        const tw = 0.55 + 0.45 * Math.sin(time * 3.1 + fl.phase);
        fl.mat.color.setHex(fl.base);
        fl.mat.opacity = tw; fl.mat.transparent = true;
        if (fl.mat.__baseCol === undefined) fl.mat.__baseCol = fl.base;
        if (fl.mat.color.multiplyScalar) fl.mat.color.multiplyScalar(0.55 + 0.55 * tw);
      }
      if (starMesh) { const s = 1 + 0.35 * Math.sin(time * 4.2); starMesh.scale.setScalar(s); starMesh.rotation.y = time * 1.6; }
      if (snowPts) {
        const pos = snowPts.geometry.attributes.position.array;
        for (let i = 0; i < pos.length / 3; i++) {
          pos[i * 3] += (snowVel[i * 3] + Math.sin(time * 0.7 + i) * 0.12) * dt;
          pos[i * 3 + 1] += snowVel[i * 3 + 1] * dt;
          pos[i * 3 + 2] += (snowVel[i * 3 + 2] + Math.cos(time * 0.6 + i * 0.7) * 0.12) * dt;
          if (pos[i * 3 + 1] < 0) { pos[i * 3 + 1] = 11; pos[i * 3] = (Math.random() - 0.5) * 22; pos[i * 3 + 2] = (Math.random() - 0.5) * 22; }
        }
        snowPts.geometry.attributes.position.needsUpdate = true;
      }
      for (const t of xmasTrees) t.rotation.y += dt * 0.06;
    }
  }

  function dragStart(x, y) { dragging = true; manual = true; returnBlend = 0; manualVel = 0; dragT = -1; manualTheta = theta; manualH = camH; manualR = camR; dragX = x; dragY = y; lastTouch = wallNow(); }
  function dragMove(x, y) {
    if (!dragging) return;
    const now = wallNow();
    const dx = x - dragX, dy = y - dragY;
    dragX = x; dragY = y;
    const dTheta = -dx * 0.006 * DRAG_SENS;
    manualTheta = clamp(manualTheta + dTheta, THETA_MIN, THETA_MAX);
    manualH = clamp(manualH + dy * 0.004, 0.5, 3.2);
    const dtM = dragT >= 0 ? clamp(now - dragT, 0.008, 0.06) : 0.016;
    dragT = now;
    const v = clamp(dTheta / dtM, -MAX_VEL, MAX_VEL);
    manualVel = manualVel * 0.6 + v * 0.4;
    theta = manualTheta; camH = manualH;
    lastTouch = now;
    applyCamera();
  }
  function dragEnd() {
    if (!dragging) return;
    dragging = false; returnBlend = 0;
    const now = wallNow();
    if (dragT < 0 || now - dragT > 0.14) manualVel = 0;
    lastTouch = now;
  }
  function dragWheel(delta) {
    manual = true; dragging = false; returnBlend = 0;
    manualTheta = clamp(manualTheta - (Number(delta) || 0) * 0.0008, THETA_MIN, THETA_MAX);
    manualVel = 0; theta = manualTheta; camH = manualH; lastTouch = wallNow(); applyCamera();
  }

  // ---------------- theme (standard / limited Christmas) ----------------
  function setChristmas(on) {
    xmas.visible = !!on;
    themeName = on ? 'christmas' : 'standard';
    const T = THEMES[themeName];
    hemi.color.setHex(T.hemiS); hemi.groundColor.setHex(T.hemiG);
    rimA.color.setHex(T.rimA); rimB.color.setHex(T.rimB); fill.color.setHex(T.fill); key.color.setHex(T.key);
    ringMat.color.setHex(T.ring); ring2Mat.color.setHex(T.ring2);
    bandMat.opacity = T.band;
    // warm gold / crimson / emerald rim positions for Christmas
    if (on) {
      rimA.position.set(-5.6, 3.6, -4.4); rimB.position.set(5.4, 3.0, -5.2);
      rimA.intensity = 430; rimB.intensity = 380; fill.intensity = 220; key.intensity = 470;
    } else {
      rimA.position.set(-5.6, 3.4, -4.4); rimB.position.set(5.4, 2.6, -5.2);
      rimA.intensity = 380; rimB.intensity = 320; fill.intensity = 160; key.intensity = 440;
    }
    spotLights[0].base = key.intensity; spotLights[1].base = rimA.intensity; spotLights[2].base = rimB.intensity; spotLights[3].base = fill.intensity;
  }
  setChristmas(christmasEnabled());

  function render() { renderer.render(scene, camera); }

  function getState() {
    const shotInfo = shotAt(time);
    return {
      theta: Math.round(theta * 1000) / 1000, manual, dragging,
      swap: swap ? Math.round(Math.min(1, swap.t / (swap.phase === 'out' ? swap.outDur : swap.inDur)) * 100) / 100 : null,
      swapDir: swap ? swap.dir : 0, swapPhase: swap ? swap.phase : null,
      stageCars: (car ? 1 : 0) + (swapOut ? 1 : 0),
      loading: !!pending, loadingFrac: Math.round(loaderFrac * 100) / 100, loaderShown,
      shot: shotInfo ? Math.round(shotInfo.theta * 100) / 100 : 0, shotFov: Math.round(camFov * 10) / 10,
      height: Math.round(camH * 1000) / 1000, camR: Math.round(camR * 100) / 100,
      theme: themeName, christmas: xmas.visible, hangar: !!hangarGroup,
      carId, kind: car ? car.kind : null, isGLB: !!(car && car.isGLB), modelReady: !!(car && car.isGLB && car.ready), modelKey: car && car.modelKey || null,
      bodyHex: car ? '#' + car.bodyMat.color.getHexString() : null,
      wheelHex: car && car.rimMat ? '#' + car.rimMat.color.getHexString() : null,
      wheelStyle: car ? car.wheelStyle : null, wheelStyleMounted: car ? (car.wheelStyleMounted || null) : null, mountedWheels: car && car.isGLB ? (car.wheelStyleMounted ? 4 : 0) : 0,
      neonOn: !!(car && car.neonGroup && car.neonGroup.visible),
      mirror: !!mirrorClone, wheels: car ? (car.wheels || []).length : 0,
      camPos: camera.position.toArray().map((n) => Math.round(n * 100) / 100),
      baseR: Math.round(baseR * 100) / 100, aspect: Math.round(camera.aspect * 1000) / 1000,
    };
  }

  function dispose() {
    unfadeAll();
    disposeMirror();
    if (swapOut) { scene.remove(swapOut.group); disposeCarModel(swapOut); swapOut = null; }
    if (car) { scene.remove(car.group); disposeCarModel(car); car = null; }
    swap = null;
    for (const d of disposables) { if (d && d.dispose) d.dispose(); }
    disposables.length = 0;
  }

  applyCamera();
  return { scene, camera, setCar, updateAppearance, update, render, resize, setViewShift, dragStart, dragMove, dragEnd, dragWheel, getState, getCar: () => car, dispose, setChristmas, getTheme: () => themeName };
}
