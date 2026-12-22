// APEX RACING v12 — luxury architectural studio showroom (home / shop / garage / tuning backdrop)
// * Pure luxury automotive-studio aesthetic: wide flat dark satin-concrete floor with a soft mirror reflection,
//   overhead linear softbox light strips, dark ribbed perimeter architecture with cool-white light slits and an
//   "APEX RACING" wall feature — ZERO pedestal/bowl clipping, ZERO festive colour cast.
// * SINGLE-CAR INVARIANT: every car lives inside ONE dedicated `carSlot` Group. Mounting a car unconditionally
//   purges (scene-remove + dispose) EVERY previous child first — rapid car clicks in SHOP can never stack cars.
// * CALM CINEMATIC CAMERA on HOME only: one continuous, silky 26-second orbit (3 eased 8–9 s sweeps, no cuts).
//   In SHOP / GARAGE / TUNE the scene switches to `inspect` mode: a steady 3/4 view with manual drag / wheel /
//   pinch control and NO auto-return while inspecting.
// * v11 loading fix kept: the previous car stays visible while the next .glb streams in (ring + % overlay),
//   then the new car slides in gently; stale loads are cancelled by token.
import * as THREE from '../vendor/three.module.min.js';
import { buildAnyCar, disposeCarModel, getCarEnvMap } from './car.js?v=25';
import { getLoadProgress, preloadModel } from './models.js?v=25';
import { MODEL_DB as MODEL_TRIS } from './modeldb.js?v=25';
import { clamp, IS_IOS, makeGlowCanvas, paintRadialGlow } from './util.js?v=25';
import { GLTFLoader } from '../vendor/loaders/GLTFLoader.js';
import { DRACOLoader } from '../vendor/loaders/DRACOLoader.js';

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

// v13 — satin epoxy concrete garage floor: big slabs, crisp seams, fine aggregate variation
function floorTex() {
  return canvasTex(1024, 1024, (ctx, w, h) => {
    ctx.fillStyle = '#0c1019'; ctx.fillRect(0, 0, w, h);
    const rnd = (() => { let s = 137; return () => ((s = (s * 16807) % 2147483647) / 2147483647); })();
    const n = 4, sz = w / n;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const v = 16 + Math.floor(rnd() * 12);
      const gr = ctx.createLinearGradient(i * sz, j * sz, (i + 1) * sz, (j + 1) * sz);
      gr.addColorStop(0, `rgb(${v},${v + 3},${v + 9})`); gr.addColorStop(0.5, `rgb(${v + 4},${v + 7},${v + 13})`); gr.addColorStop(1, `rgb(${v - 2},${v + 1},${v + 6})`);
      ctx.fillStyle = gr;
      ctx.fillRect(i * sz + 2, j * sz + 2, sz - 4, sz - 4);
    }
    // fine epoxy aggregate flecks + soft mottled sheen
    for (let i = 0; i < 1600; i++) {
      const v = 70 + Math.floor(rnd() * 120);
      ctx.fillStyle = `rgba(${v},${v + 6},${v + 14},${0.018 + rnd() * 0.03})`;
      ctx.beginPath(); ctx.arc(rnd() * w, rnd() * h, 1 + rnd() * 10, 0, Math.PI * 2); ctx.fill();
    }
    for (let i = 0; i < 260; i++) {
      ctx.fillStyle = `rgba(210,224,246,${0.05 + rnd() * 0.08})`;
      ctx.fillRect(rnd() * w, rnd() * h, 1.4, 1.4);
    }
    // crisp slab joints + inner highlight
    for (let i = 0; i <= n; i++) {
      ctx.strokeStyle = 'rgba(170,196,236,0.24)'; ctx.lineWidth = 3.2;
      ctx.beginPath(); ctx.moveTo(i * sz, 0); ctx.lineTo(i * sz, h); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, i * sz); ctx.lineTo(w, i * sz); ctx.stroke();
      ctx.strokeStyle = 'rgba(6,9,15,0.85)'; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(i * sz + 4, 0); ctx.lineTo(i * sz + 4, h); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, i * sz + 4); ctx.lineTo(w, i * sz + 4); ctx.stroke();
    }
  }, { repeat: [3, 3], aniso: 8 });
}

function softShadowTex() {
  return canvasTex(256, 256, (ctx, w, h) => {
    // v23: analytic radial falloff (no Canvas2D gradient dithering on iPad)
    paintRadialGlow(ctx, w, h, w / 2, h / 2, w / 2, [[0, 0, 0, 0, 0.96], [0.38, 0, 0, 0, 0.72], [0.72, 0, 0, 0, 0.26], [1, 0, 0, 0, 0]]);
  });
}
function softGlowTex() {
  return canvasTex(128, 128, (ctx, w, h) => {
    paintRadialGlow(ctx, w, h, w / 2, h / 2, w / 2, [[0, 255, 255, 255, 1], [0.35, 230, 240, 255, 0.5], [1, 210, 228, 255, 0]]);
  });
}
// v16 — clean architectural wall panels (user: "차고 옆에 게임 이름 있는 게 좀 짜쳐") — NO logo, NO wordmark, pure studio concrete + light trim
// v22 (#24008) — blue_turntable hidden: its baked-in coupe shell kept blocking the player's car on live iPad (saved users safely fall back to cinematic_garage)
export const SHOWROOM_THEMES = ['studio_v1', 'cinematic_garage', 'neon_gallery', 'vr_showroom', 'white_gallery', 'warm_garage', 'neon_bunker'];
function brandWallTex(theme = 'neon_bunker') {
  const C = {
    vr_showroom: { bg: '#0d131c', line: 'rgba(190,214,255,0.10)', trim: 'rgba(190,214,255,0.22)' },
    white_gallery: { bg: '#1d222b', line: 'rgba(200,220,245,0.08)', trim: 'rgba(200,220,245,0.20)' },
    warm_garage: { bg: '#15100b', line: 'rgba(245,220,180,0.10)', trim: 'rgba(255,190,120,0.24)' },
    neon_bunker: { bg: '#070a11', line: 'rgba(190,214,255,0.08)', trim: 'rgba(190,214,255,0.18)' },
    neon_gallery: { bg: '#0a0c11', line: 'rgba(255,200,140,0.07)', trim: 'rgba(255,196,120,0.22)' },
  }[theme] || { bg: '#070a11', line: 'rgba(190,214,255,0.08)', trim: 'rgba(190,214,255,0.18)' };
  return canvasTex(512, 160, (ctx, w, h) => {
    ctx.fillStyle = C.bg; ctx.fillRect(0, 0, w, h);
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, C.line); g.addColorStop(0.55, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    // subtle panel seams
    ctx.fillStyle = 'rgba(255,255,255,0.035)';
    for (let i = 1; i < 6; i++) ctx.fillRect(Math.round(w * i / 6), 0, 1, h);
    // hairline architectural trim along the bottom edge
    ctx.fillStyle = C.trim; ctx.fillRect(w * 0.06, h * 0.865, w * 0.88, 2);
  }, { redrawOnFonts: true, aniso: 8 });
}

export function christmasDateActive() { return false; }
export function christmasEnabled() { return false; }

export function createShowroom(renderer) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x05070c);
  scene.fog = new THREE.Fog(0x080a10, 34, 130);
  const envMap = getCarEnvMap();
  if (envMap) scene.environment = envMap;

  const camera = new THREE.PerspectiveCamera(34, 4 / 3, 0.05, 160);
  camera.position.set(6, 1.5, 4);

  const disposables = [];
  const track = (o) => { disposables.push(o); return o; };
  const studio = new THREE.Group();
  studio.name = 'studio';
  scene.add(studio);
  const lights = new THREE.Group();
  lights.name = 'showroomLights';
  scene.add(lights);

  // ---------------- lighting: neutral luxury automotive studio (no festive colour cast) ----------------
  const hemi = new THREE.HemisphereLight(0xdfe8ff, 0x0a0c12, 0.55); lights.add(hemi);
  const key = new THREE.SpotLight(0xffffff, 520, 42, 0.70, 0.90, 1.65);
  key.position.set(3.6, 7.2, 4.4); key.target.position.set(0, 0.5, 0); lights.add(key); lights.add(key.target);
  const top = new THREE.SpotLight(0xf2f6ff, 300, 42, 0.80, 0.95, 1.65);
  top.position.set(0, 8.4, -0.6); top.target.position.set(0, 0.5, 0); lights.add(top); lights.add(top.target);
  const rimA = new THREE.SpotLight(0xcfe0ff, 340, 38, 0.75, 0.90, 1.65);
  rimA.position.set(-5.4, 3.2, -4.8); rimA.target.position.set(0, 0.55, 0); lights.add(rimA); lights.add(rimA.target);
  const rimB = new THREE.SpotLight(0xffe6c8, 230, 38, 0.80, 0.90, 1.65);
  rimB.position.set(5.0, 2.6, -5.2); rimB.target.position.set(0, 0.55, 0); lights.add(rimB); lights.add(rimB.target);
  const fill = new THREE.SpotLight(0xd8e4ff, 150, 38, 0.75, 0.95, 1.85);
  fill.position.set(-4.4, 3.8, 4.8); fill.target.position.set(0, 0.6, 0); lights.add(fill); lights.add(fill.target);
  const spotLights = [{ sp: key, base: 520 }, { sp: top, base: 300 }, { sp: rimA, base: 340 }, { sp: rimB, base: 230 }, { sp: fill, base: 150 }];

  // ---------------- floor: wide flat satin-concrete slab with a soft car reflection ----------------
  const deepMat = track(new THREE.MeshBasicMaterial({ color: 0x03050a }));
  const deep = new THREE.Mesh(track(new THREE.CircleGeometry(48, 48)), deepMat);
  deep.rotation.x = -Math.PI / 2; deep.position.y = -4.2; studio.add(deep);

  const floorT = track(floorTex());
  const floorMat = track(new THREE.MeshStandardMaterial({
    map: floorT, color: 0xbccae2, roughness: 0.22, metalness: 0.56,
    envMap: envMap || null, envMapIntensity: 1.25,
    transparent: true, opacity: 0.86, depthWrite: false,
  }));
  const floor = new THREE.Mesh(track(new THREE.CircleGeometry(30, 72)), floorMat);
  floor.rotation.x = -Math.PI / 2; floor.position.y = 0.012; floor.renderOrder = 2; studio.add(floor);

  // subtle inlaid floor rings (champagne / cool silver) — thin, architectural, never neon
  const inlayMat = track(new THREE.MeshBasicMaterial({ color: 0xd9b77c, transparent: true, opacity: 0.62 }));
  const inlay = new THREE.Mesh(track(new THREE.RingGeometry(3.58, 3.635, 128)), inlayMat);
  inlay.rotation.x = -Math.PI / 2; inlay.position.y = 0.016; inlay.renderOrder = 3; studio.add(inlay);
  const inlay2Mat = track(new THREE.MeshBasicMaterial({ color: 0xbcd0ee, transparent: true, opacity: 0.22 }));
  const inlay2 = new THREE.Mesh(track(new THREE.RingGeometry(6.1, 6.135, 128)), inlay2Mat);
  inlay2.rotation.x = -Math.PI / 2; inlay2.position.y = 0.016; inlay2.renderOrder = 3; studio.add(inlay2);
  const spokeMat = track(new THREE.MeshBasicMaterial({ color: 0x9fb6da, transparent: true, opacity: 0.16 }));
  const spokeGeo = track(new THREE.BoxGeometry(0.03, 0.005, 2.5));
  for (let k = 0; k < 4; k++) {
    const sp = new THREE.Mesh(spokeGeo, spokeMat);
    const a = k * Math.PI / 2 + Math.PI / 4;
    sp.position.set(Math.sin(a) * 4.85, 0.018, Math.cos(a) * 4.85);
    sp.rotation.y = a; sp.renderOrder = 3; studio.add(sp);
  }

  // ---------------- architecture: curved dark ribbed showroom wall + light slits + columns ----------------
  const wallMat = track(new THREE.MeshBasicMaterial({ color: 0x090c14, side: THREE.BackSide, fog: true }));
  const wall = new THREE.Mesh(track(new THREE.CylinderGeometry(18.5, 18.5, 15, 72, 1, true)), wallMat);
  wall.position.y = 5.4; studio.add(wall);
  const capMat = track(new THREE.MeshBasicMaterial({ color: 0x05070c, side: THREE.DoubleSide }));
  const cap = new THREE.Mesh(track(new THREE.CircleGeometry(18.6, 48)), capMat);
  cap.rotation.x = Math.PI / 2; cap.position.y = 12.6; studio.add(cap);

  // perimeter fins (instanced) + cool-white LED slits on every third fin
  {
    const FIN = 48, R = 17.9;
    const finGeo = track(new THREE.BoxGeometry(0.5, 11.4, 0.34));
    const finMat = track(new THREE.MeshLambertMaterial({ color: 0x111724 }));
    const fins = new THREE.InstancedMesh(finGeo, finMat, FIN);
    const slitGeo = track(new THREE.BoxGeometry(0.06, 8.6, 0.12));
    const slitMat = track(new THREE.MeshBasicMaterial({ color: 0xcfe0ff, transparent: true, opacity: 0.34, fog: false }));
    const slits = new THREE.InstancedMesh(slitGeo, slitMat, Math.ceil(FIN / 3));
    const dummy = new THREE.Object3D();
    let si = 0;
    for (let i = 0; i < FIN; i++) {
      const a = (i / FIN) * Math.PI * 2;
      dummy.position.set(Math.sin(a) * R, 5.5, Math.cos(a) * R);
      dummy.rotation.set(0, a, 0); dummy.scale.set(1, 1, 1); dummy.updateMatrix();
      fins.setMatrixAt(i, dummy.matrix);
      if (i % 3 === 0) {
        dummy.position.set(Math.sin(a) * (R - 0.22), 5.1, Math.cos(a) * (R - 0.22));
        dummy.updateMatrix(); slits.setMatrixAt(si++, dummy.matrix);
      }
    }
    fins.instanceMatrix.needsUpdate = true; slits.instanceMatrix.needsUpdate = true;
    fins.frustumCulled = false; slits.frustumCulled = false;
    studio.add(fins); studio.add(slits);
  }
  // horizontal cool light band around the perimeter
  const bandMat = track(new THREE.MeshBasicMaterial({ color: 0x9dbbe4, transparent: true, opacity: 0.30, side: THREE.BackSide, fog: false }));
  const band = new THREE.Mesh(track(new THREE.CylinderGeometry(17.5, 17.5, 0.09, 72, 1, true)), bandMat);
  band.position.y = 2.35; studio.add(band);

  // brand wall panel angles + angular distance helper (v13: columns must NEVER cross the /// APEX RACING badge)
  const PANEL_ANGLES = [3.76, 0.62 + Math.PI / 2 + Math.PI];
  const angDiff = (a, b) => { const d = ((a - b) % (Math.PI * 2) + Math.PI * 3) % (Math.PI * 2) - Math.PI; return Math.abs(d); };
  // slender columns inside the hall (never between camera and car, never in front of the wall badge)
  {
    const colMat = track(new THREE.MeshLambertMaterial({ color: 0x141a26 }));
    const colGeo = track(new THREE.BoxGeometry(0.34, 9.6, 0.34));
    const stripMat = track(new THREE.MeshBasicMaterial({ color: 0xdce8ff, transparent: true, opacity: 0.34, fog: false }));
    const stripGeo = track(new THREE.BoxGeometry(0.045, 7.6, 0.37));
    for (let k = 0; k < 8; k++) {
      const a = k * Math.PI / 4 + Math.PI / 8;
      if (PANEL_ANGLES.some((pa) => angDiff(a, pa) < 0.48)) continue;   // v13: keep the /// APEX RACING sign unobstructed
      const r = 11.6;
      const col = new THREE.Mesh(colGeo, colMat);
      col.position.set(Math.sin(a) * r, 4.8, Math.cos(a) * r); col.rotation.y = a; studio.add(col);
      const st = new THREE.Mesh(stripGeo, stripMat);
      st.position.set(Math.sin(a) * (r - 0.02), 4.4, Math.cos(a) * (r - 0.02)); st.rotation.y = a; studio.add(st);
    }
  }
  // APEX RACING feature walls (two opposite brand panels — centred & unobstructed)
  {
    const bwTex = track(brandWallTex('neon_bunker'));
    const bwMat = track(new THREE.MeshBasicMaterial({ map: bwTex, transparent: false, fog: true }));
    const signBarMat = track(new THREE.MeshBasicMaterial({ color: 0x8fe4ff, transparent: true, opacity: 0.7, fog: false }));
    for (const a of PANEL_ANGLES) {
      const pn = new THREE.Mesh(track(new THREE.PlaneGeometry(9.2, 2.02)), bwMat);
      const r = 17.15;
      pn.position.set(Math.sin(a) * r, 3.5, Math.cos(a) * r);
      pn.rotation.y = a + Math.PI;
      studio.add(pn);
      const bar = new THREE.Mesh(track(new THREE.BoxGeometry(7.6, 0.045, 0.05)), signBarMat);
      bar.position.set(Math.sin(a) * (r - 0.06), 4.68, Math.cos(a) * (r - 0.06)); bar.rotation.y = a;
      studio.add(bar);
    }
  }
  // v13 — luxury underground supercar garage: backlit bays, dark slat walls, glass-partition glow, LED hex ceiling rig
  {
    const bayTex = (c0, c1) => canvasTex(96, 320, (ctx, w, h) => {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, c0); g.addColorStop(0.55, c1); g.addColorStop(1, 'rgba(4,6,12,0)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = 'rgba(255,255,255,0.22)'; ctx.fillRect(w * 0.46, 0, w * 0.08, h);
    });
    const bayCool = track(bayTex('rgba(86,150,255,0.72)', 'rgba(40,80,170,0.26)'));
    const bayWarm = track(bayTex('rgba(255,176,70,0.74)', 'rgba(170,84,24,0.24)'));
    const bayAngles = [2.15, 2.72, 4.62, 5.18, 0.95, 6.18, 1.52, 5.68];
    bayAngles.forEach((a, i) => {
      if (PANEL_ANGLES.some((pa) => angDiff(a, pa) < 0.36)) return;
      const r = 17.4;
      const mat = track(new THREE.MeshBasicMaterial({ map: i % 2 ? bayWarm : bayCool, transparent: true, opacity: 0.66, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide }));
      const pn = new THREE.Mesh(track(new THREE.PlaneGeometry(1.25, 5.4)), mat);
      pn.position.set(Math.sin(a) * r, 3.3, Math.cos(a) * r); pn.rotation.y = a + Math.PI; studio.add(pn);
    });
    // dark slat louvres flanking each brand badge
    const slatGeo = track(new THREE.BoxGeometry(0.09, 5.9, 0.22));
    const slatMat = track(new THREE.MeshLambertMaterial({ color: 0x121927 }));
    const slatAngles = [];
    for (const pa of PANEL_ANGLES) for (let j = -18; j <= 18; j++) { if (Math.abs(j) < 6) continue; slatAngles.push(pa + j * 0.04); }
    const slats = new THREE.InstancedMesh(slatGeo, slatMat, slatAngles.length);
    const sd = new THREE.Object3D();
    slatAngles.forEach((a, i) => {
      const r = 17.5; sd.position.set(Math.sin(a) * r, 3.15, Math.cos(a) * r); sd.rotation.set(0, a, 0); sd.scale.set(1, 1, 1); sd.updateMatrix(); slats.setMatrixAt(i, sd.matrix);
    });
    slats.instanceMatrix.needsUpdate = true; slats.frustumCulled = false; studio.add(slats);
    // glass showroom partition glow bays on both flanks
    const glassMat = track(new THREE.MeshBasicMaterial({ color: 0x9fd8ff, transparent: true, opacity: 0.10, depthWrite: false, side: THREE.DoubleSide, fog: false }));
    const frameMat = track(new THREE.MeshBasicMaterial({ color: 0xcfe6ff, transparent: true, opacity: 0.6, fog: false }));
    for (const a of [1.72, 1.16, 2.3]) {
      const g = new THREE.Group(); g.position.set(Math.sin(a) * 15.6, 2.2, Math.cos(a) * 15.6); g.rotation.y = a + Math.PI / 2;
      g.add(new THREE.Mesh(track(new THREE.PlaneGeometry(2.9, 3.2)), glassMat));
      for (const yy of [-1.62, 1.62]) { const bar = new THREE.Mesh(track(new THREE.BoxGeometry(3.0, 0.05, 0.05)), frameMat); bar.position.y = yy; g.add(bar); }
      for (const xx of [-1.48, 0, 1.48]) { const bar = new THREE.Mesh(track(new THREE.BoxGeometry(0.05, 3.3, 0.05)), frameMat); bar.position.x = xx; g.add(bar); }
      studio.add(g);
    }
    // signature LED hex ceiling rig + long linear strips
    const ledMat = track(new THREE.MeshBasicMaterial({ color: 0xf6faff, toneMapped: false, fog: false }));
    const glowT = track(softGlowTex());
    const hexBar = track(new THREE.BoxGeometry(3.55, 0.10, 0.16));
    const rig = new THREE.Group(); rig.position.set(0, 6.95, 0);
    for (let k = 0; k < 6; k++) {
      const a = k * Math.PI / 3 + Math.PI / 6;
      const bar = new THREE.Mesh(hexBar, ledMat);
      bar.position.set(Math.sin(a) * 3.08, 0, Math.cos(a) * 3.08); bar.rotation.y = a + Math.PI / 2; rig.add(bar);
      const halo = new THREE.Sprite(track(new THREE.SpriteMaterial({ map: glowT, transparent: true, opacity: 0.26, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })));
      halo.position.set(Math.sin(a) * 3.08, -0.35, Math.cos(a) * 3.08); halo.scale.set(4.2, 1.5, 1); rig.add(halo);
    }
    studio.add(rig);
    for (const [z, colHex] of [[-4.5, 0xdce9ff], [4.5, 0xffe9cc]]) {
      const barM = track(new THREE.MeshBasicMaterial({ color: colHex, toneMapped: false, fog: false }));
      const bar = new THREE.Mesh(track(new THREE.BoxGeometry(10.5, 0.08, 0.22)), barM); bar.position.set(0, 6.45, z); studio.add(bar);
      const halo = new THREE.Sprite(track(new THREE.SpriteMaterial({ map: glowT, transparent: true, opacity: 0.22, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })));
      halo.position.set(0, 6.02, z); halo.scale.set(13, 2.4, 1); studio.add(halo);
    }
    const rimPool = new THREE.Mesh(track(new THREE.PlaneGeometry(9.5, 9.5)), track(new THREE.MeshBasicMaterial({ map: glowT, color: 0xbfd6ff, transparent: true, opacity: 0.14, depthWrite: false, blending: THREE.AdditiveBlending })));
    rimPool.rotation.x = -Math.PI / 2; rimPool.position.set(0, 0.018, 0); rimPool.renderOrder = 3; studio.add(rimPool);
  }
  // overhead linear softbox fixtures + glow halos
  {
    const glowT = track(softGlowTex());
    const barMat = track(new THREE.MeshBasicMaterial({ color: 0xf1f6ff, toneMapped: false, fog: false }));
    const houseMat = track(new THREE.MeshBasicMaterial({ color: 0x0b0e15 }));
    const fixtures = [
      [0, 6.5, 0.3, 9.2, 0.40, 0],
      [-3.3, 6.3, -3.6, 5.6, 0.30, 0.42],
      [3.3, 6.3, -3.6, 5.6, 0.30, -0.42],
      [0, 6.3, 5.0, 5.2, 0.30, 0],
    ];
    for (const [x, y, z, w, d, rot] of fixtures) {
      const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = rot;
      const house = new THREE.Mesh(track(new THREE.BoxGeometry(w + 0.35, 0.22, d + 0.42)), houseMat);
      house.position.y = 0.08; g.add(house);
      const bar = new THREE.Mesh(track(new THREE.BoxGeometry(w, 0.05, d)), barMat);
      g.add(bar);
      const halo = new THREE.Sprite(track(new THREE.SpriteMaterial({ map: glowT, transparent: true, opacity: 0.30, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })));
      halo.position.y = -0.28; halo.scale.set(w * 1.15, 2.1, 1); g.add(halo);
      studio.add(g);
    }
    // faint cool light pools on the floor from the overhead rig
    const poolMat = track(new THREE.MeshBasicMaterial({ map: glowT, color: 0xcfe0ff, transparent: true, opacity: 0.12, depthWrite: false, blending: THREE.AdditiveBlending }));
    const pool = new THREE.Mesh(track(new THREE.PlaneGeometry(16, 16)), poolMat);
    pool.rotation.x = -Math.PI / 2; pool.position.set(0, 0.02, 0); pool.renderOrder = 3; studio.add(pool);
  }

  const carShadowMat = track(new THREE.MeshBasicMaterial({ map: track(softShadowTex()), transparent: true, opacity: 0.95, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }));
  const carShadow = new THREE.Mesh(track(new THREE.PlaneGeometry(1, 1)), carShadowMat);
  carShadow.rotation.x = -Math.PI / 2; carShadow.position.y = 0.018; carShadow.renderOrder = 3; scene.add(carShadow);

  // ============================================================================
  // v15 — THREE LUXURY GARAGE / SHOWROOM THEMES
  //   white_gallery · warm_garage · neon_bunker   (neon_bunker = the original dark studio above)
  //   Admin can switch the default for every player in real time (config.garageTheme).
  // ============================================================================
  const angDist = (a, b) => { const d = ((a - b) % (Math.PI * 2) + Math.PI * 3) % (Math.PI * 2) - Math.PI; return Math.abs(d); };
  const themeGroups = { neon_bunker: studio };

  // ---- SLATE MUSEUM GALLERY (internal id white_gallery): moody architectural slate concrete, recessed linear LED
  //      channels, vertical fins & a dark glass partition — sleek, never a blinding white box ----
  {
    const G = new THREE.Group(); G.name = 'theme_white_gallery'; G.visible = false; scene.add(G);
    const slateWallTex = track(canvasTex(1024, 512, (ctx, w, h) => {
      ctx.fillStyle = '#262b34'; ctx.fillRect(0, 0, w, h);
      let sd = 23; const rnd = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
      // large slate panels with subtle tonal variation
      for (let x = 0; x < w; x += 128) for (let y = 0; y < h; y += 128) {
        const v = 34 + Math.floor(rnd() * 10);
        ctx.fillStyle = `rgb(${v},${v + 4},${v + 10})`;
        ctx.fillRect(x + 1, y + 1, 126, 126);
      }
      for (let i = 0; i < 1500; i++) { const v = 90 + Math.floor(rnd() * 110); ctx.fillStyle = `rgba(${v},${v + 6},${v + 14},${0.02 + rnd() * 0.035})`; ctx.beginPath(); ctx.arc(rnd() * w, rnd() * h, 1 + rnd() * 12, 0, Math.PI * 2); ctx.fill(); }
      ctx.strokeStyle = 'rgba(8,10,14,0.85)'; ctx.lineWidth = 3;
      for (let x = 0; x <= w; x += 128) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
      for (let y = 0; y <= h; y += 128) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
      ctx.strokeStyle = 'rgba(180,200,230,0.06)'; ctx.lineWidth = 1.5;
      for (let x = 2; x <= w; x += 128) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
    }, { repeat: [4, 1], aniso: 4 }));
    const dome = new THREE.Mesh(track(new THREE.CylinderGeometry(20, 20, 15.4, 72, 1, true)),
      track(new THREE.MeshBasicMaterial({ map: slateWallTex, side: THREE.BackSide, fog: true })));
    dome.position.y = 5.4; G.add(dome);
    const capW = new THREE.Mesh(track(new THREE.CircleGeometry(20.1, 48)), track(new THREE.MeshBasicMaterial({ color: 0x0d1016, side: THREE.DoubleSide, fog: true })));
    capW.rotation.x = Math.PI / 2; capW.position.y = 13.1; G.add(capW);
    // polished slate concrete floor (satin dark specular reflection)
    const slateFloorT = track(canvasTex(1024, 1024, (ctx, w, h) => {
      ctx.fillStyle = '#262b33'; ctx.fillRect(0, 0, w, h);
      let sd = 53; const rnd = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
      for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
        const v = 34 + Math.floor(rnd() * 10); const sz = w / 4;
        const gr = ctx.createLinearGradient(i * sz, j * sz, (i + 1) * sz, (j + 1) * sz);
        gr.addColorStop(0, `rgb(${v},${v + 3},${v + 8})`); gr.addColorStop(0.5, `rgb(${v + 5},${v + 8},${v + 13})`); gr.addColorStop(1, `rgb(${v - 2},${v + 1},${v + 6})`);
        ctx.fillStyle = gr; ctx.fillRect(i * sz + 2, j * sz + 2, sz - 4, sz - 4);
      }
      for (let i = 0; i < 1400; i++) { const v = 110 + Math.floor(rnd() * 100); ctx.fillStyle = `rgba(${v},${v + 6},${v + 12},${0.02 + rnd() * 0.03})`; ctx.beginPath(); ctx.arc(rnd() * w, rnd() * h, 1 + rnd() * 9, 0, Math.PI * 2); ctx.fill(); }
      ctx.strokeStyle = 'rgba(10,12,17,0.8)'; ctx.lineWidth = 4;
      for (let i = 0; i <= 4; i++) { ctx.beginPath(); ctx.moveTo(i * w / 4, 0); ctx.lineTo(i * w / 4, h); ctx.stroke(); ctx.beginPath(); ctx.moveTo(0, i * h / 4); ctx.lineTo(w, i * h / 4); ctx.stroke(); }
    }, { repeat: [2.4, 2.4], aniso: 8 }));
    const floorW = new THREE.Mesh(track(new THREE.CircleGeometry(32, 72)),
      track(new THREE.MeshStandardMaterial({ map: slateFloorT, color: 0xbfc7d4, roughness: 0.3, metalness: 0.44, envMap: envMap || null, envMapIntensity: 0.95 })));
    floorW.rotation.x = -Math.PI / 2; floorW.position.y = 0.0; G.add(floorW);
    // cool-silver inlaid rings
    const ringW = new THREE.Mesh(track(new THREE.RingGeometry(3.58, 3.635, 128)), track(new THREE.MeshBasicMaterial({ color: 0xaec2dd, transparent: true, opacity: 0.55 })));
    ringW.rotation.x = -Math.PI / 2; ringW.position.y = 0.014; G.add(ringW);
    const ringW2 = new THREE.Mesh(track(new THREE.RingGeometry(6.1, 6.135, 128)), track(new THREE.MeshBasicMaterial({ color: 0x8fa4c2, transparent: true, opacity: 0.3 })));
    ringW2.rotation.x = -Math.PI / 2; ringW2.position.y = 0.014; G.add(ringW2);
    // recessed ceiling linear LED channels (crisp thin light lines, restrained glow — no white-out)
    const glowW = track(softGlowTex());
    const stripMatW = track(new THREE.MeshBasicMaterial({ color: 0xeef5ff, fog: false }));
    const channelW = track(new THREE.MeshBasicMaterial({ color: 0x0b0e14, fog: false }));
    const stripsW = [[0, 0.2, 11.5, 0.16, 0], [-4.2, -3.8, 5.6, 0.14, 0.5], [4.2, -3.8, 5.6, 0.14, -0.5], [-4.2, 4.6, 5.6, 0.14, -0.5], [4.2, 4.6, 5.6, 0.14, 0.5]];
    for (const [x, z, w2, d2, rot] of stripsW) {
      const g = new THREE.Group(); g.position.set(x, 7.1, z); g.rotation.y = rot;
      const ch = new THREE.Mesh(track(new THREE.BoxGeometry(w2 + 0.5, 0.26, d2 + 0.5)), channelW); ch.position.y = 0.1; g.add(ch);
      const bar = new THREE.Mesh(track(new THREE.BoxGeometry(w2, 0.04, d2)), stripMatW); bar.position.y = -0.02; g.add(bar);
      const halo = new THREE.Sprite(track(new THREE.SpriteMaterial({ map: glowW, transparent: true, opacity: 0.10, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })));
      halo.position.y = -0.25; halo.scale.set(w2 * 1.05, 1.35, 1); g.add(halo);
      G.add(g);
    }
    // architectural vertical fins around the perimeter with slim light slits
    {
      const FIN = 44, R = 18.3;
      const finGeo = track(new THREE.BoxGeometry(0.42, 11.6, 0.30));
      const finMat = track(new THREE.MeshLambertMaterial({ color: 0x1b2029 }));
      const fins = new THREE.InstancedMesh(finGeo, finMat, FIN);
      const slitGeo = track(new THREE.BoxGeometry(0.045, 8.2, 0.10));
      const slitMat = track(new THREE.MeshBasicMaterial({ color: 0xcfe0f8, transparent: true, opacity: 0.22, fog: false }));
      const slits = new THREE.InstancedMesh(slitGeo, slitMat, Math.ceil(FIN / 4));
      const dm = new THREE.Object3D(); let si = 0;
      for (let i = 0; i < FIN; i++) {
        const a = (i / FIN) * Math.PI * 2;
        dm.position.set(Math.sin(a) * R, 5.6, Math.cos(a) * R); dm.rotation.set(0, a, 0); dm.scale.set(1, 1, 1); dm.updateMatrix(); fins.setMatrixAt(i, dm.matrix);
        if (i % 4 === 0) { dm.position.set(Math.sin(a) * (R - 0.20), 5.3, Math.cos(a) * (R - 0.20)); dm.updateMatrix(); slits.setMatrixAt(si++, dm.matrix); }
      }
      fins.instanceMatrix.needsUpdate = true; slits.instanceMatrix.needsUpdate = true; fins.frustumCulled = false; slits.frustumCulled = false;
      G.add(fins); G.add(slits);
      // soft cove light line at the wall base
      const coveW = new THREE.Mesh(track(new THREE.CylinderGeometry(18.05, 18.05, 0.07, 72, 1, true)), track(new THREE.MeshBasicMaterial({ color: 0x9fc4e8, transparent: true, opacity: 0.26, side: THREE.BackSide, fog: false })));
      coveW.position.y = 0.32; G.add(coveW);
    }
    // dark glass partition with brushed steel frames on the left flank
    {
      const glassW = track(new THREE.MeshBasicMaterial({ color: 0x8fb8dc, transparent: true, opacity: 0.09, depthWrite: false, side: THREE.DoubleSide, fog: false }));
      const frameW = track(new THREE.MeshBasicMaterial({ color: 0x9aa8bc, transparent: true, opacity: 0.5, fog: false }));
      for (const a of [1.15, 1.66, 2.22]) {
        const g = new THREE.Group(); g.position.set(Math.sin(a) * 15.4, 2.4, Math.cos(a) * 15.4); g.rotation.y = a + Math.PI / 2;
        g.add(new THREE.Mesh(track(new THREE.PlaneGeometry(3.2, 3.6)), glassW));
        for (const yy of [-1.82, 1.82]) { const bar = new THREE.Mesh(track(new THREE.BoxGeometry(3.3, 0.055, 0.055)), frameW); bar.position.y = yy; g.add(bar); }
        for (const xx of [-1.64, 0, 1.64]) { const bar = new THREE.Mesh(track(new THREE.BoxGeometry(0.055, 3.7, 0.055)), frameW); bar.position.x = xx; g.add(bar); }
        G.add(g);
      }
    }
    // VZ wall plaques (slate palette)
    const bwW = track(brandWallTex('white_gallery'));
    const bwMatW = track(new THREE.MeshBasicMaterial({ map: bwW, fog: true }));
    const barMatW = track(new THREE.MeshBasicMaterial({ color: 0x8fe4ff, transparent: true, opacity: 0.7, fog: false }));
    for (const a of PANEL_ANGLES) {
      const pn = new THREE.Mesh(track(new THREE.PlaneGeometry(9.2, 2.02)), bwMatW);
      pn.position.set(Math.sin(a) * 17.15, 3.5, Math.cos(a) * 17.15); pn.rotation.y = a + Math.PI; G.add(pn);
      const bar = new THREE.Mesh(track(new THREE.BoxGeometry(7.6, 0.045, 0.05)), barMatW);
      bar.position.set(Math.sin(a) * 17.09, 4.68, Math.cos(a) * 17.09); bar.rotation.y = a; G.add(bar);
    }
    // soft contact shadow pool underneath the car
    const floorShadeW = new THREE.Mesh(track(new THREE.PlaneGeometry(12, 12)), track(new THREE.MeshBasicMaterial({ map: glowW, color: 0x000000, transparent: true, opacity: 0.30, depthWrite: false })));
    floorShadeW.rotation.x = -Math.PI / 2; floorShadeW.position.y = 0.016; G.add(floorShadeW);
    themeGroups.white_gallery = G;
  }

  // ---- WARM GARAGE: board-formed concrete + walnut slats + recessed amber cove light + dark glass bay ----
  {
    const G = new THREE.Group(); G.name = 'theme_warm_garage'; G.visible = false; scene.add(G);
    const concTex = track(canvasTex(1024, 512, (ctx, w, h) => {
      ctx.fillStyle = '#241b13'; ctx.fillRect(0, 0, w, h);
      let sd = 17; const rnd = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
      for (let y = 0; y < h; y += 44) {
        const v = 30 + Math.floor(rnd() * 18);
        ctx.fillStyle = `rgb(${v + 10},${v + 4},${Math.max(8, v - 6)})`;
        ctx.fillRect(0, y, w, 41);
        ctx.fillStyle = 'rgba(0,0,0,0.42)'; ctx.fillRect(0, y + 41, w, 3);
        for (let x = 26 + Math.floor(rnd() * 40); x < w; x += 120 + Math.floor(rnd() * 90)) {
          ctx.fillStyle = 'rgba(8,5,3,0.55)'; ctx.beginPath(); ctx.arc(x, y + 21, 4.2, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = 'rgba(255,220,180,0.06)'; ctx.beginPath(); ctx.arc(x - 1, y + 20, 2.4, 0, Math.PI * 2); ctx.fill();
        }
      }
    }, { repeat: [3, 1], aniso: 4 }));
    const wallW2 = new THREE.Mesh(track(new THREE.CylinderGeometry(19, 19, 15, 72, 1, true)),
      track(new THREE.MeshBasicMaterial({ map: concTex, side: THREE.BackSide, fog: true })));
    wallW2.position.y = 5.4; G.add(wallW2);
    const capW2 = new THREE.Mesh(track(new THREE.CircleGeometry(19.1, 48)), track(new THREE.MeshBasicMaterial({ color: 0x0c0805, side: THREE.DoubleSide })));
    capW2.rotation.x = Math.PI / 2; capW2.position.y = 12.9; G.add(capW2);
    // warm polished concrete floor
    const floorT2 = track(canvasTex(1024, 1024, (ctx, w, h) => {
      ctx.fillStyle = '#2a2119'; ctx.fillRect(0, 0, w, h);
      let sd = 71; const rnd = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
      for (let i = 0; i < 1400; i++) { const v = 60 + Math.floor(rnd() * 90); ctx.fillStyle = `rgba(${v + 20},${v + 6},${v - 12},${0.03 + rnd() * 0.04})`; ctx.beginPath(); ctx.arc(rnd() * w, rnd() * h, 2 + rnd() * 14, 0, Math.PI * 2); ctx.fill(); }
      for (let i = 0; i <= 4; i++) { ctx.strokeStyle = 'rgba(12,8,5,0.75)'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(i * w / 4, 0); ctx.lineTo(i * w / 4, h); ctx.stroke(); ctx.beginPath(); ctx.moveTo(0, i * h / 4); ctx.lineTo(w, i * h / 4); ctx.stroke(); }
    }, { repeat: [2, 2], aniso: 4 }));
    const floorW2 = new THREE.Mesh(track(new THREE.CircleGeometry(30, 72)),
      track(new THREE.MeshStandardMaterial({ map: floorT2, color: 0x93887a, roughness: 0.72, metalness: 0.1, envMap: envMap || null, envMapIntensity: 0.22 })));
    floorW2.rotation.x = -Math.PI / 2; floorW2.position.y = 0.0; G.add(floorW2);
    // warm cove LED band + amber floor pool
    const covMat = track(new THREE.MeshBasicMaterial({ color: 0xffb35c, transparent: true, opacity: 0.5, side: THREE.BackSide, fog: false }));
    const cove = new THREE.Mesh(track(new THREE.CylinderGeometry(18.4, 18.4, 0.10, 72, 1, true)), covMat); cove.position.y = 4.55; G.add(cove);
    const cove2 = new THREE.Mesh(track(new THREE.CylinderGeometry(18.4, 18.4, 0.05, 72, 1, true)), covMat); cove2.position.y = 2.1; G.add(cove2);
    const glow2 = track(softGlowTex());
    const pool2 = new THREE.Mesh(track(new THREE.PlaneGeometry(22, 22)), track(new THREE.MeshBasicMaterial({ map: glow2, color: 0xffa050, transparent: true, opacity: 0.045, depthWrite: false, blending: THREE.AdditiveBlending })));
    pool2.rotation.x = -Math.PI / 2; pool2.position.y = 0.018; G.add(pool2);
    // walnut slat wall sections
    const slatGeo2 = track(new THREE.BoxGeometry(0.14, 6.4, 0.26));
    const slatMat2 = track(new THREE.MeshLambertMaterial({ color: 0x5a3a1e }));
    const slatAngles2 = [];
    for (const pa of PANEL_ANGLES) for (let j = -22; j <= 22; j++) { if (Math.abs(j) < 7) continue; slatAngles2.push(pa + j * 0.038); }
    for (const base of [1.15, 4.4]) for (let j = -7; j <= 7; j++) slatAngles2.push(base + j * 0.04);
    const slats2 = new THREE.InstancedMesh(slatGeo2, slatMat2, slatAngles2.length);
    { const sd2 = new THREE.Object3D(); slatAngles2.forEach((a, i) => { const r = 17.9; sd2.position.set(Math.sin(a) * r, 3.3, Math.cos(a) * r); sd2.rotation.set(0, a, 0); sd2.updateMatrix(); slats2.setMatrixAt(i, sd2.matrix); }); }
    slats2.instanceMatrix.needsUpdate = true; slats2.frustumCulled = false; G.add(slats2);
    // dark glass bay partition on the right flank
    const glass2 = track(new THREE.MeshBasicMaterial({ color: 0x7fc8d8, transparent: true, opacity: 0.12, depthWrite: false, side: THREE.DoubleSide, fog: false }));
    const frame2 = track(new THREE.MeshBasicMaterial({ color: 0xffc987, transparent: true, opacity: 0.55, fog: false }));
    for (const a of [1.68, 1.18, 2.55]) {
      const g = new THREE.Group(); g.position.set(Math.sin(a) * 15.2, 2.3, Math.cos(a) * 15.2); g.rotation.y = a + Math.PI / 2;
      g.add(new THREE.Mesh(track(new THREE.PlaneGeometry(3.1, 3.4)), glass2));
      for (const yy of [-1.72, 1.72]) { const bar = new THREE.Mesh(track(new THREE.BoxGeometry(3.2, 0.06, 0.06)), frame2); bar.position.y = yy; g.add(bar); }
      for (const xx of [-1.58, 0, 1.58]) { const bar = new THREE.Mesh(track(new THREE.BoxGeometry(0.06, 3.5, 0.06)), frame2); bar.position.x = xx; g.add(bar); }
      G.add(g);
    }
    // warm overhead track fixtures
    for (const [x, z, w2, d2, rot] of [[0, 0.3, 8.6, 0.36, 0], [-3.3, -3.4, 5.2, 0.28, 0.42], [3.3, -3.4, 5.2, 0.28, -0.42], [0, 4.9, 5.0, 0.28, 0]]) {
      const g = new THREE.Group(); g.position.set(x, 6.4, z); g.rotation.y = rot;
      g.add(new THREE.Mesh(track(new THREE.BoxGeometry(w2 + 0.36, 0.22, d2 + 0.4)), track(new THREE.MeshBasicMaterial({ color: 0x0e0906 }))));
      const bar = new THREE.Mesh(track(new THREE.BoxGeometry(w2, 0.05, d2)), track(new THREE.MeshBasicMaterial({ color: 0xffe6c4, fog: false }))); bar.position.y = -0.05; g.add(bar);
      const halo = new THREE.Sprite(track(new THREE.SpriteMaterial({ map: glow2, transparent: true, opacity: 0.10, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })));
      halo.position.y = -0.3; halo.scale.set(w2 * 1.1, 1.7, 1); g.add(halo);
      G.add(g);
    }
    // VZ brass-toned wall plaques
    const bwW2 = track(brandWallTex('warm_garage'));
    const bwMatW2 = track(new THREE.MeshBasicMaterial({ map: bwW2, fog: true }));
    const barMatW2 = track(new THREE.MeshBasicMaterial({ color: 0xffb45a, transparent: true, opacity: 0.7, fog: false }));
    for (const a of PANEL_ANGLES) {
      const pn = new THREE.Mesh(track(new THREE.PlaneGeometry(9.2, 2.02)), bwMatW2);
      pn.position.set(Math.sin(a) * 17.15, 3.5, Math.cos(a) * 17.15); pn.rotation.y = a + Math.PI; G.add(pn);
      const bar = new THREE.Mesh(track(new THREE.BoxGeometry(7.6, 0.045, 0.05)), barMatW2);
      bar.position.set(Math.sin(a) * 17.09, 4.68, Math.cos(a) * 17.09); bar.rotation.y = a; G.add(bar);
    }
    themeGroups.warm_garage = G;
  }

  // ============================================================================
  // v15 FLAGSHIP THEME — REAL VR SHOWROOM .glb ("Garage/Showroom VR ready" by matteo.pascale, CC BY 4.0 · 3.4 MB)
  // Architected hall: spiral staircase, glass mezzanine, recessed LED ceiling grids & dark wall screens.
  // Restyled in our obsidian/ice-blue palette, model shifted so the car bay sits exactly at world origin (y = 0).
  // ============================================================================
  // ============================================================================
  // v16 NEON GALLERY — built from the user-downloaded CC BY 4.0 show_gallery.glb (SPP Animation Studio):
  // keep ONLY its glowing portal frames (drop the low-poly placeholder car + huge shadow disc) and restyle
  // them into warm amber-gold / white light gates receding behind the turntable.
  {
    const G = new THREE.Group(); G.name = 'theme_neon_gallery'; G.visible = false; scene.add(G);
    themeGroups.neon_gallery = G;
    const ngLoader = new GLTFLoader();
    ngLoader.load('assets/models/showroom_neon_gallery.glb?v=25', (gltf) => {
      const root = gltf.scene;
      root.traverse((o) => {
        if (!o.isMesh) return;
        const mn = String(o.material && o.material.name || '');
        if (/car_body|car_tire|car_glass|clearcoat|car_shadow|shadow|wheel|tire/i.test(mn) || /^Object_(11|13|16|21|23|26|31|33|36|41|43|46|49|52|55)$/.test(o.name)) { o.visible = false; return; }
        const cold = () => { try { if (o.material && o.material.dispose) o.material.dispose(); } catch (e) {} };
        if (mn === 'Material.002' || /neon|frame|portal/i.test(mn)) {
          cold(); o.material = new THREE.MeshBasicMaterial({ color: 0xffc06a, toneMapped: false, transparent: true, opacity: 0.92, side: THREE.DoubleSide });
        } else if (mn === 'Material.001' || mn === 'Material.003') {
          cold(); o.material = new THREE.MeshBasicMaterial({ color: 0xf2f6ff, toneMapped: false, side: THREE.DoubleSide });
        } else {
          cold(); o.material = new THREE.MeshStandardMaterial({ color: 0x1a1f28, roughness: 0.42, metalness: 0.6, envMap: envMap || null, envMapIntensity: 0.8 });
        }
        o.frustumCulled = false;
      });
      // portal frames span z 2.84 → 38.8 at width 7.8 m → scale 1.9× & flip behind the car; first gate lands at z ≈ -10 m
      // (always behind the camera so the light gates never cross the lens, only frame the car as a glowing backdrop)
      root.scale.set(1.9, 1.9, 1.9);
      root.rotation.y = Math.PI;
      root.position.set(0, 3.4, -4.6);
      G.add(root);
      G.visible = themeName === 'neon_gallery';
      // dark slate concrete turntable floor + crisp thin amber-gold & white glowing rings (IMG_0990 mood)
      try {
        const fl = new THREE.Mesh(track(new THREE.CircleGeometry(30, 72)), track(new THREE.MeshStandardMaterial({ map: floorT, color: 0xb9c3d2, roughness: 0.3, metalness: 0.4, envMap: envMap || null, envMapIntensity: 1.15 })));
        fl.rotation.x = -Math.PI / 2; fl.position.y = 0.012; fl.renderOrder = 2; G.add(fl);
        const r1 = new THREE.Mesh(track(new THREE.RingGeometry(3.58, 3.64, 128)), track(new THREE.MeshBasicMaterial({ color: 0xffc27a, transparent: true, opacity: 0.92, toneMapped: false })));
        r1.rotation.x = -Math.PI / 2; r1.position.y = 0.02; G.add(r1);
        const r2 = new THREE.Mesh(track(new THREE.RingGeometry(3.72, 3.745, 128)), track(new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.6, toneMapped: false })));
        r2.rotation.x = -Math.PI / 2; r2.position.y = 0.02; G.add(r2);
        const r3 = new THREE.Mesh(track(new THREE.RingGeometry(6.1, 6.135, 128)), track(new THREE.MeshBasicMaterial({ color: 0xffd9a8, transparent: true, opacity: 0.34 })));
        r3.rotation.x = -Math.PI / 2; r3.position.y = 0.02; G.add(r3);
      } catch (e) {}
      // subtle dark-slate architectural backdrop + horizon glow (gives white & dark cars depth instead of a pure black void)
      try {
        const bgTex = canvasTex(64, 256, (ctx, w, h) => {
          const g = ctx.createLinearGradient(0, 0, 0, h);
          g.addColorStop(0.0, '#05070b'); g.addColorStop(0.42, '#0b111b'); g.addColorStop(0.66, '#182233');
          g.addColorStop(0.76, '#3a2a1c'); g.addColorStop(0.83, '#231a14'); g.addColorStop(1.0, '#07090e');
          ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
        }, { redrawOnFonts: false, aniso: 1 });
        const bk = new THREE.Mesh(track(new THREE.PlaneGeometry(90, 44)), track(new THREE.MeshBasicMaterial({ map: bgTex, fog: false, depthWrite: false, toneMapped: false })));
        bk.position.set(0, 19, -86); G.add(bk);
        const glowT = softGlowTex();
        const hz = new THREE.Mesh(track(new THREE.PlaneGeometry(70, 16)), track(new THREE.MeshBasicMaterial({ map: glowT, color: 0xffb45c, transparent: true, opacity: 0.20, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, toneMapped: false })));
        hz.position.set(0, 4.6, -84); G.add(hz);
        const hz2 = new THREE.Mesh(track(new THREE.PlaneGeometry(60, 26)), track(new THREE.MeshBasicMaterial({ map: glowT, color: 0x4d7bb8, transparent: true, opacity: 0.16, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, toneMapped: false })));
        hz2.position.set(0, 12, -85); G.add(hz2);
      } catch (e) {}
    }, undefined, (e) => { console.warn('neon gallery load failed', e); });
  }

  // ============================================================================
  // v17 CINEMATIC GARAGE — default showroom theme (CC BY 4.0 "Realistic Car Garage – Cinematic Automotive" by Sagar Modi)
  // Demo car removed, room merged by material + Draco compressed (showroom_cinematic_garage.glb, 1 MB).
  // ============================================================================
  {
    const G = new THREE.Group(); G.name = 'theme_cinematic_garage'; G.visible = false; scene.add(G);
    themeGroups.cinematic_garage = G;
    const cgLoader = new GLTFLoader();
    const cgDraco = new DRACOLoader(); cgDraco.setDecoderPath('vendor/libs/draco/gltf/'); cgLoader.setDRACOLoader(cgDraco);
    cgLoader.load('assets/models/showroom_cinematic_garage.glb?v=25', (gltf) => {
      const root = gltf.scene;
      root.traverse((o) => {
        if (!o.isMesh) return;
        const ms = Array.isArray(o.material) ? o.material : [o.material];
        for (const m of ms) {
          if (!m) continue;
          m.flatShading = false;
          m.side = THREE.DoubleSide;
          if ('envMap' in m) { m.envMap = envMap || null; m.envMapIntensity = 0.85; }
          if ('roughness' in m) m.roughness = Math.max(0.35, Math.min(1, m.roughness));
          if ('metalness' in m) m.metalness = Math.min(m.metalness, 0.72);
          m.needsUpdate = true;
        }
        o.frustumCulled = false;
      });
      root.position.set(0, 0, -1.35);   // v17: slide the bay 1.35 m back — more breathing room behind the car for rear hero cameras
      G.add(root);
      // warm industrial practical lights — soft ceiling wash + cyan floor strip glow (additive quads, zero draw-call cost)
      try {
        const glowT = softGlowTex();
        const warm = new THREE.Mesh(track(new THREE.PlaneGeometry(9, 9)), track(new THREE.MeshBasicMaterial({ map: glowT, color: 0xffd9a8, transparent: true, opacity: 0.16, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })));
        warm.rotation.x = -Math.PI / 2; warm.position.set(0, 3.15, -1.0); G.add(warm);
        const cool = new THREE.Mesh(track(new THREE.PlaneGeometry(13, 6)), track(new THREE.MeshBasicMaterial({ map: glowT, color: 0x5fb8ff, transparent: true, opacity: 0.10, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })));
        cool.rotation.x = -Math.PI / 2; cool.position.set(0, 0.03, -3.2); G.add(cool);
      } catch (e) {}
      G.visible = themeName === 'cinematic_garage';
    }, undefined, (e) => { console.warn('cinematic garage load failed', e); });
  }

  const VR_Z_SHIFT = -6.0;   // model z 6.0 → world 0 (open grand hall, 7 m ceiling, staircase & LED grids behind the car)
  {
    const G = new THREE.Group(); G.name = 'theme_vr_showroom'; G.visible = false; scene.add(G);
    themeGroups.vr_showroom = G;
    const vrLoader = new GLTFLoader();
    vrLoader.load('assets/models/showroom_vr.glb?v=25', (gltf) => {
      const root = gltf.scene;
      root.position.set(0, 0, VR_Z_SHIFT);
      root.traverse((o) => {
        if (!o.isMesh) return;
        const nm = String(o.material && o.material.name || '');
        const disposeOld = () => { try { if (o.material && o.material.dispose) o.material.dispose(); } catch (e) {} };
        let mat;
        if (nm === 'Material.007') {
          // floor → dark polished slate with mirror-like specular sheen
          mat = new THREE.MeshStandardMaterial({ color: 0x343c4a, roughness: 0.22, metalness: 0.5, envMap: envMap || null, envMapIntensity: 1.15 });
        } else if (nm === 'Material.003') {
          // main shell (walls / ceiling / frames)
          mat = new THREE.MeshStandardMaterial({ color: 0x2a313d, roughness: 0.8, metalness: 0.1 });
        } else if (nm === 'Material.004') {
          // back obsidian wall panel
          mat = new THREE.MeshStandardMaterial({ color: 0x0b111b, roughness: 0.22, metalness: 0.72, envMap: envMap || null, envMapIntensity: 0.9 });
        } else if (nm === 'Material.002') {
          // mezzanine glass parapet → smoked glass
          mat = new THREE.MeshStandardMaterial({ color: 0x1a2534, roughness: 0.12, metalness: 0.6, transparent: true, opacity: 0.62, envMap: envMap || null, envMapIntensity: 1.0 });
        } else if (nm === 'Material.001') {
          // hanging LED ceiling grid panels → bright ice-white light panels
          mat = new THREE.MeshBasicMaterial({ color: 0xeef5ff, fog: false });
        } else if (nm === 'Material' || nm === 'Material.006') {
          // ceiling grid frames
          mat = new THREE.MeshStandardMaterial({ color: 0x0c1119, roughness: 0.5, metalness: 0.5 });
        } else if (nm === 'ringhiera') {
          // mezzanine railing → brushed steel
          mat = new THREE.MeshStandardMaterial({ color: 0x9db0c6, roughness: 0.28, metalness: 0.88, envMap: envMap || null, envMapIntensity: 1.0 });
        } else if (nm === 'Material.008') {
          // spiral staircase steel spine
          mat = new THREE.MeshStandardMaterial({ color: 0xa8b8cc, roughness: 0.32, metalness: 0.82, envMap: envMap || null, envMapIntensity: 0.95 });
        } else if (nm === 'material_0') {
          // spiral staircase ribbon → frosted glass
          mat = new THREE.MeshStandardMaterial({ color: 0xbfd6ee, roughness: 0.16, metalness: 0.2, transparent: true, opacity: 0.5, envMap: envMap || null, envMapIntensity: 1.1 });
        } else {
          mat = new THREE.MeshStandardMaterial({ color: 0x2a303b, roughness: 0.7, metalness: 0.2 });
        }
        disposeOld(); o.material = mat;
      });
      G.add(root);
      // VZ wall plaque above the back obsidian wall + emissive screen panels on the side walls
      const bwVr = brandWallTex('vr_showroom');
      const plaque = new THREE.Mesh(new THREE.PlaneGeometry(7.6, 1.66), new THREE.MeshBasicMaterial({ map: bwVr, fog: true }));
      plaque.position.set(0, 5.35, -3.72 + VR_Z_SHIFT); G.add(plaque);
      const glowV = softGlowTex();
      const glowMat = new THREE.MeshBasicMaterial({ map: glowV, color: 0x8fd8ff, transparent: true, opacity: 0.16, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
      for (const sx of [-1, 1]) {
        const scr = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 1.7), new THREE.MeshBasicMaterial({ map: brandWallTex('vr_showroom'), transparent: true, opacity: 0.9, fog: true }));
        scr.position.set(sx * 8.86, 2.3, 2.4 + VR_Z_SHIFT); scr.rotation.y = -sx * Math.PI / 2; G.add(scr);
        const halo = new THREE.Mesh(new THREE.PlaneGeometry(7, 3.4), glowMat);
        halo.position.set(sx * 8.84, 2.3, 2.4 + VR_Z_SHIFT); halo.rotation.y = -sx * Math.PI / 2; G.add(halo);
      }
      // cool-silver inlaid floor ring around the car bay + soft floor reflection pool
      const ring = new THREE.Mesh(new THREE.RingGeometry(3.58, 3.64, 128), new THREE.MeshBasicMaterial({ color: 0xaec4de, transparent: true, opacity: 0.5 }));
      ring.rotation.x = -Math.PI / 2; ring.position.y = 0.012; G.add(ring);
      const ring2 = new THREE.Mesh(new THREE.RingGeometry(5.6, 5.63, 128), new THREE.MeshBasicMaterial({ color: 0x8a9db8, transparent: true, opacity: 0.24 }));
      ring2.rotation.x = -Math.PI / 2; ring2.position.y = 0.012; G.add(ring2);
      const pool = new THREE.Mesh(new THREE.PlaneGeometry(15, 15), new THREE.MeshBasicMaterial({ map: glowV, color: 0x9fc8ff, transparent: true, opacity: 0.10, depthWrite: false, blending: THREE.AdditiveBlending }));
      pool.rotation.x = -Math.PI / 2; pool.position.y = 0.014; G.add(pool);
      // high linear LED ceiling bars for light streaks
      const barMat = new THREE.MeshBasicMaterial({ color: 0xeaf3ff, fog: false });
      for (const [x, z, w2, rot] of [[0, 1.8, 9.0, 0], [-3.6, -1.4, 4.6, 0.5], [3.6, -1.4, 4.6, -0.5]]) {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(w2, 0.06, 0.16), barMat);
        bar.position.set(x, 6.86, z + VR_Z_SHIFT); bar.rotation.y = rot; G.add(bar);
      }
      G.visible = themeName === 'vr_showroom';
    }, undefined, (e) => { console.warn('vr showroom load failed', e); });
  }

  // ============================================================================
  // v19 SPRINT STUDIO V1 — default showroom (CC BY 4.0 "Studio V1 For Car" by Velocity Motion)
  // Sleek black reflective tiled studio tunnel · crisp vertical + overhead LED light ribs · ZERO pillars.
  // ============================================================================
  {
    const G = new THREE.Group(); G.name = 'theme_studio_v1'; G.visible = false; scene.add(G);
    themeGroups.studio_v1 = G;
    const ld = new GLTFLoader(); const dl = new DRACOLoader(); dl.setDecoderPath('vendor/libs/draco/gltf/'); ld.setDRACOLoader(dl);
    ld.load('assets/models/showroom_studio_v1.glb?v=25', (gltf) => {
      const root = gltf.scene;
      root.traverse((o) => {
        if (!o.isMesh) return;
        const nm = String((o.material && o.material.name) || o.name || '');
        const oldM = o.material;
        let m;
        if (/Tile|Slate|Floor/i.test(nm)) {
          // v20 (#22754/#22776): dark charcoal satin-slate floor — kills the harsh white spotlight blob & gives the tyres a deep contact shadow
          m = new THREE.MeshStandardMaterial({ map: oldM && oldM.map ? oldM.map : null, color: 0x2a2e36, roughness: 0.56, metalness: 0.34, envMap: envMap || null, envMapIntensity: 0.5, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 4 });
          if (m.map) { m.map.wrapS = THREE.RepeatWrapping; m.map.wrapT = THREE.RepeatWrapping; try { m.map.repeat.set(6, 6); } catch (e) {} }
        } else if (/light/i.test(nm)) {
          // softer LED rib intensity — no blown-out exposure
          m = new THREE.MeshBasicMaterial({ color: 0xc8d4ea, fog: false, toneMapped: false, side: THREE.DoubleSide });
        } else {
          m = new THREE.MeshStandardMaterial({ color: 0x121419, roughness: 0.46, metalness: 0.5, envMap: envMap || null, envMapIntensity: 0.65, side: THREE.DoubleSide });
        }
        try { if (oldM && oldM.dispose) oldM.dispose(); } catch (e) {}
        o.material = m; o.frustumCulled = false;
      });
      // v19 — widen the 6.4 m tunnel ×2.2 so the full car + hero camera orbit live comfortably inside the lit studio bay
      { const sm = root.getObjectByName('studio_Material'), sl = root.getObjectByName('studio_lights');
        if (sm) sm.scale.x = 2.2; if (sl) sl.scale.x = 2.2; }
      root.position.set(1.06, 0, -2.6);
      G.add(root);
      G.visible = themeName === 'studio_v1';
      occList.studio_v1 = null;
    }, undefined, (e) => { console.warn('studio_v1 load failed', e); });
  }

  // ============================================================================
  // v19 BLUE TURNTABLE — CC BY 4.0 "My Car in a Showroom" by JalenJacobson (built-in display car stripped)
  // Reflective blue-ring circular turntable · wood walls · windows · overhead circular softbox.
  // ============================================================================
  {
    const G = new THREE.Group(); G.name = 'theme_blue_turntable'; G.visible = false; scene.add(G);
    themeGroups.blue_turntable = G;
    const ld = new GLTFLoader(); const dl = new DRACOLoader(); dl.setDecoderPath('vendor/libs/draco/gltf/'); ld.setDRACOLoader(dl);
    ld.load('assets/models/showroom_blue_turntable.glb?v=25', (gltf) => {
      const root = gltf.scene;
      root.traverse((o) => {
        if (!o.isMesh) return;
        const ms = Array.isArray(o.material) ? o.material : [o.material];
        const matNames = ms.map((m) => String((m && m.name) || ''));
        // v21 (#23709) — strip the baked-in giant coupe shell + wheels that sat on the turntable in this CC scene;
        // keep the room walls, slats, turntable disc/ring, glass top and studio floor.
        const CAR_MATS = ['blinn15.002', 'blinn19.002', 'blinn18.002', 'blinn21.002', 'blinn10.002', 'blinn17', 'blinn21', 'material_1', 'lambert6.002', 'lambert3.002', 'blinn11.002', 'blinn12.002', 'lambert4.002', 'lambert2.002'];
        if (matNames.some((n) => CAR_MATS.includes(n))) { o.visible = false; return; }
        const conv = ms.map((m) => {
          if (!m) return m;
          const nm = String(m.name || '');
          if (/phong2\.001/.test(nm)) return new THREE.MeshBasicMaterial({ color: 0x35a2ff, fog: false, toneMapped: false });
          if (/blinn12\.002|phong1\.001/.test(nm)) return new THREE.MeshBasicMaterial({ color: 0xf4f8ff, fog: false, toneMapped: false });
          if ('envMap' in m) { m.envMap = envMap || null; m.envMapIntensity = /floor|Cylinder2|phong7|blinn13/.test(nm + o.name) ? 1.2 : 0.7; }
          if (m.isMeshStandardMaterial) { m.roughness = /floor|phong7|blinn13|material/i.test(nm) ? Math.min(m.roughness ?? 0.4, 0.26) : Math.max(m.roughness ?? 0.7, 0.45); m.metalness = /phong7|material|blinn7|blinn10/.test(nm) ? Math.max(m.metalness ?? 0.6, 0.7) : Math.min(m.metalness ?? 0.1, 0.25); }
          if (m.color && m.color.getHex() === 0x000000 && !/Cube__0/.test(nm)) { m.color.setHex(0x1a1e26); }
          m.needsUpdate = true;
          return m;
        });
        o.material = Array.isArray(o.material) ? conv : conv[0]; o.frustumCulled = false;
      });
      root.position.set(0, -0.30, -2.2);
      G.add(root);
      G.visible = themeName === 'blue_turntable';
      occList.blue_turntable = null;
    }, undefined, (e) => { console.warn('blue_turntable load failed', e); });
  }

  const THEME_CFG = {
    studio_v1: { hemi: [0xcfdcf5, 0x07080b, 0.34], key: [0xfff6ea, 205], top: [0xe6eefc, 95], rimA: [0x8fbcf5, 170], rimB: [0xfff2e0, 115], fill: [0xc6d6f0, 60], shadowOp: 1.0, bg: 0x030409, fog: [0x05070c, 24, 70], exposure: 0.76 },
    blue_turntable: { hemi: [0xdde8ff, 0x1a1a22, 0.85], key: [0xfff4e2, 600], top: [0xeef4ff, 380], rimA: [0x3aa0ff, 400], rimB: [0xffe2c0, 250], fill: [0xdfe9ff, 210], shadowOp: 0.85, bg: 0x0a0c12, fog: [0x0d1016, 30, 95], exposure: 1.05 },
    cinematic_garage: { hemi: [0xffe4c4, 0x0e1116, 0.60], key: [0xfff1dd, 430], top: [0xffe8cc, 240], rimA: [0xffa64d, 340], rimB: [0xffd7a0, 230], fill: [0xffe6cc, 140], shadowOp: 0.92, bg: 0x07090d, fog: [0x0a0c11, 30, 120], exposure: 1.04 },
    neon_gallery: { hemi: [0xffe6cc, 0x12141a, 0.50], key: [0xfff3e4, 470], top: [0xfff8ee, 250], rimA: [0xffb347, 380], rimB: [0xffd9a0, 260], fill: [0xfff0dc, 130], shadowOp: 0.9, bg: 0x0a0d13, fog: [0x0c1018, 34, 150], exposure: 1.02 },
    vr_showroom: { hemi: [0xd8e6ff, 0x1a212c, 0.78], key: [0xf6f9ff, 600], top: [0xeef4ff, 380], rimA: [0xffc27a, 360], rimB: [0xffe8d0, 250], fill: [0xdfe9ff, 230], shadowOp: 0.88, bg: 0x0c1118, fog: [0x11161f, 36, 150], exposure: 1.06 },
    white_gallery: { hemi: [0xcfe0ff, 0x151a22, 0.62], key: [0xf4f8ff, 520], top: [0xeaf2ff, 300], rimA: [0xffc27a, 330], rimB: [0xffe8d0, 210], fill: [0xdce8ff, 190], shadowOp: 0.84, bg: 0x14181f, fog: [0x181d25, 34, 130], exposure: 1.04 },
    warm_garage: { hemi: [0xffe2bd, 0x1a1109, 0.52], key: [0xfff0dc, 360], top: [0xffd9a8, 190], rimA: [0xffb45c, 260], rimB: [0xff9a46, 140], fill: [0xffe2c4, 110], shadowOp: 0.86, bg: 0x110b07, fog: [0x19110a, 34, 120], exposure: 0.98 },
    neon_bunker: { hemi: [0xdfe8ff, 0x0a0c12, 0.55], key: [0xffffff, 560], top: [0xf2f6ff, 300], rimA: [0xffc27a, 380], rimB: [0xffe6c8, 230], fill: [0xd8e4ff, 150], shadowOp: 0.88, bg: 0x05070c, fog: [0x06080e, 34, 120], exposure: 1.04 },
  };
  let themeName = 'cinematic_garage';
  function setTheme(name) {
    const n = SHOWROOM_THEMES.includes(name) ? name : 'cinematic_garage';
    themeName = n;
    for (const k of SHOWROOM_THEMES) { const g = themeGroups[k]; if (g) g.visible = (k === n); }
    const L = THEME_CFG[n];
    hemi.color.setHex(L.hemi[0]); hemi.groundColor.setHex(L.hemi[1]); hemi.intensity = L.hemi[2];
    key.color.setHex(L.key[0]); key.intensity = L.key[1];
    top.color.setHex(L.top[0]); top.intensity = L.top[1];
    rimA.color.setHex(L.rimA[0]); rimA.intensity = L.rimA[1];
    rimB.color.setHex(L.rimB[0]); rimB.intensity = L.rimB[1];
    fill.color.setHex(L.fill[0]); fill.intensity = L.fill[1];
    spotLights[0].base = L.key[1]; spotLights[1].base = L.top[1]; spotLights[2].base = L.rimA[1]; spotLights[3].base = L.rimB[1]; spotLights[4].base = L.fill[1];
    carShadowMat.opacity = L.shadowOp;
    scene.background = new THREE.Color(L.bg);
    scene.fog = new THREE.Fog(L.fog[0], L.fog[1], L.fog[2]);
    try { renderer.toneMappingExposure = L.exposure; } catch (e) {}
    if (mirrorClone) mirrorClone.visible = (n === 'neon_gallery' || n === 'vr_showroom' || n === 'neon_bunker' || n === 'warm_garage') && gfxQ === 'high' && !!(car && car.group.visible);
    try { placeCarOnFloor(); } catch (e) {}
    return themeName;
  }

  // ---------------- SINGLE-CAR SLOT (all showroom cars live here — nothing else may) ----------------
  const carSlot = new THREE.Group();
  carSlot.name = 'carSlot';
  scene.add(carSlot);
  // WeakMap (NOT userData — Object3D.clone() JSON-stringifies userData, which would walk the whole car!)
  const carRefs = new WeakMap();

  // ---------------- car instance + mirror reflection + LOADING TRANSITION ----------------
  // v21 — per-theme car ground height: each showroom room has its own floor elevation
  // v24 — CINEMATIC GARAGE floor measured again: the concrete bay floor is flat at y = 0.000 (the old -0.062 value
  //       came from the room's lowest prop and buried every tyre 6 cm under the floor); studio_v1 floor pad stays at +0.03
  const CAR_Y = 0.03;
  const CAR_GROUND = { cinematic_garage: 0, studio_v1: 0.03 };
  const carGroundY = () => (CAR_GROUND[themeName] != null ? CAR_GROUND[themeName] : CAR_Y);
  // v24 — per-car tyre contact: some source GLBs ship one axle a few cm higher (LaFerrari rear +3 cm, Jesko front +5 cm).
  // Measure the real lowest tread vertex of each wheel (precise, in the car's own frame), level the two axles with a tiny
  // pitch and lift the car so its lowest tread sits exactly on the room floor (carContact.pitch / .lift).
  let carContact = { pitch: 0, lift: 0 };
  const carSeatY = () => carGroundY() + (carContact.lift || 0);
  function measureCarContact(c) {
    carContact = { pitch: 0, lift: 0 };
    if (!c || !c.group || !c.isGLB) return;
    try {
      const g = c.group;
      g.updateWorldMatrix(true, true);
      const invG = new THREE.Matrix4().copy(g.matrixWorld).invert();
      const F = [], R = [];
      for (const w of (c.wheels || [])) {
        if (!w || !w.pivot) continue;
        const wb = new THREE.Box3(); const tw = new THREE.Box3();
        w.pivot.traverse((o) => { if (o.isMesh && o.visible) { tw.setFromObject(o, true); if (!tw.isEmpty() && isFinite(tw.min.x)) wb.union(tw); } });
        if (wb.isEmpty()) continue;
        wb.applyMatrix4(invG);
        (w.isFront ? F : R).push({ y: wb.min.y, z: w.pivot.position.z });
      }
      const pts = F.concat(R);
      if (!pts.length) return;
      let pitch = 0;
      if (F.length && R.length) {
        const zf = F.reduce((a, b) => a + b.z, 0) / F.length, zr = R.reduce((a, b) => a + b.z, 0) / R.length;
        const mf = Math.min(...F.map((a) => a.y)), mr = Math.min(...R.map((a) => a.y));
        const base = zf - zr;
        if (Math.abs(base) > 1.5 && Math.abs(mf - mr) > 0.008 && Math.abs(mf - mr) < 0.14) pitch = (mf - mr) / base;
      }
      if (Math.abs(pitch) > 0.03) pitch = 0;   // safety: never tilt more than ~1.7°
      let minY = Infinity;
      for (const p of pts) { const y = p.y * Math.cos(pitch) - p.z * Math.sin(pitch); if (y < minY) minY = y; }
      if (!isFinite(minY)) return;
      carContact = { pitch, lift: -minY };
    } catch (e) { carContact = { pitch: 0, lift: 0 }; }
  }
  const placeCarOnFloor = () => {
    const fy = carGroundY();
    const gy = carSeatY();
    if (carShadow) carShadow.position.y = fy + 0.012;
    if (mirrorWrap) mirrorWrap.position.y = fy * 2;
    if (car && car.group) {
      car.group.position.y = gy;
      car.group.rotation.x = carContact.pitch || 0;
      if (car.group.userData.basePos) car.group.userData.basePos.y = gy;
    }
    if (mirrorClone) mirrorClone.position.y = gy;
  };
  let car = null, carId = null, carAppearance = null, carZoom = 1;
  let mirrorWrap = null, mirrorClone = null, mirrorMats = [];
  let swap = null, pulse = 0, leaving = null;   // v13: leaving = quick rollout of the outgoing car (wheels roll as it exits)
  const SLIDE_IN_DUR = 0.20;   // v20 (#22673): snappy 0.20 s cross-slide reveal after the prefetched GLB is ready
  const fadedMats = [];
  // loading state: pending car while its GLB streams in (token cancels stale loads)
  let pending = null;
  let loadToken = 0;
  let loaderShown = false, loaderFrac = 0, loaderLabelTimer = 0;
  const loaderEl = () => (typeof document !== 'undefined' ? document.getElementById('showroomLoader') : null);
  function setLoaderUI(show, frac, label) {
    const el = loaderEl(); if (!el) return;
    if (show) el.classList.remove('hidden'); else el.classList.add('hidden');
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
    const heavy = source.isGLB && source.modelKey && source.tris > 140000;
    if (heavy) return;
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
          mm.opacity = Math.min(0.24, (m.transparent ? m.opacity : 0.62) * 0.34 + 0.05);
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
    mirrorClone = clone;
    mirrorWrap.position.y = carGroundY() * 2;
    scene.add(mirrorWrap);
  }
  function syncMirror() {
    if (mirrorClone && car) {
      mirrorClone.position.copy(car.group.position);
      mirrorClone.rotation.copy(car.group.rotation);
      mirrorClone.scale.copy(car.group.scale);
      mirrorClone.visible = car.group.visible && gfxQ === 'high' && themeName !== 'neon_gallery';
    }
    if (mirrorWrap) mirrorWrap.visible = themeName !== 'neon_gallery';
    if (mirrorClone && car && carShadow) {
      const sz = car.size || [2.1, 1.2, 4.6];
      carShadow.scale.set(sz[0] * 1.42, sz[2] * 1.18, 1);   // v20: tight deep contact shadow hugging the tyres (was a 13 m streak)
    }
    if (carShadow) { const gy = carGroundY(); carShadow.position.y = gy + 0.012; if (mirrorWrap) mirrorWrap.position.y = gy * 2; }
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

  function disposeObjectTree(obj) {
    try {
      obj.traverse((o) => {
        if (o.geometry && o.geometry.dispose) { try { o.geometry.dispose(); } catch (e) {} }
        if (o.material) {
          const ms = Array.isArray(o.material) ? o.material : [o.material];
          for (const m of ms) { if (m && m.dispose) { try { m.dispose(); } catch (e) {} } }
        }
      });
    } catch (e) {}
  }

  // HARD INVARIANT: empties the slot completely (remove + dispose), plus any stray showroom car groups.
  function purgeSlot() {
    unfadeAll();
    disposeMirror();
    for (const ch of [...carSlot.children]) {
      carSlot.remove(ch);
      const ref = carRefs.get(ch);
      if (ref) { try { disposeCarModel(ref); } catch (e) {} carRefs.delete(ch); }
      else { disposeObjectTree(ch); }
    }
    // defensive sweep: any previously-leaked car group tagged by us still attached directly to the scene
    for (const ch of [...scene.children]) {
      const ref = carRefs.get(ch);
      if (ch !== carSlot && ref) {
        scene.remove(ch);
        try { disposeCarModel(ref); } catch (e) {}
        carRefs.delete(ch);
      }
    }
    car = null; swap = null; leaving = null;
    carContact = { pitch: 0, lift: 0 };
  }

  function buildAndPlace(appearance, enter, dir = 1, dur = SLIDE_IN_DUR) {
    purgeSlot();                            // ← unconditional: one car in the studio, ever
    leaving = null;
    carId = appearance.carId;
    carAppearance = { ...appearance };
    carZoom = appearance.kind === 'f1' ? 1.15 : 1.0;
    const built = buildAnyCar(appearance, {
      studio: true, roadPool: false, night: false,
      onReady: () => {
        if (built !== car || built.disposed) return;   // stale / replaced → ignore
        hideLoaderIfIdle();
        measureCarContact(car);              // v24: seat the tyres exactly on the room floor (level axles + lift)
        placeCarOnFloor();
        buildMirror(car); syncMirror();
        pulse = 1;
      },
    });
    if (appearance.modelKey) built.tris = (MODEL_TRIS[appearance.modelKey] || 0);
    built.wheelStyleAllowed = !!(appearance.caps && appearance.caps.wheelStyle);
    built.group.position.set(0, carSeatY(), 0);
    if (built.shadow) built.shadow.visible = false;
    if (built.headPool) built.headPool.visible = false;
    built.group.userData.basePos = built.group.position.clone();
    built.group.userData.baseScale = built.group.scale.clone();
    carRefs.set(built.group, built);
    if (enter) {
      built.group.position.set(dir * 0.5, carSeatY(), -dir * 6.8);
      built.group.scale.copy(built.group.userData.baseScale).multiplyScalar(0.95);
    }
    carSlot.add(built.group);
    car = built;
    if (enter) { swap = { t: 0, dur, dir }; pulse = 1; }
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
    if (car && carId === appearance.carId && !opts.force && !pending) {
      const prev = carAppearance || {};
      if (prev.kind === appearance.kind && prev.neonId === appearance.neonId) { updateAppearance(appearance); return; }
    }
    const token = ++loadToken;
    const wantKey = appearance.modelKey;
    const curReady = car && car.ready && car.modelKey === wantKey && !opts.force && carId === appearance.carId;
    if (curReady) { pending = null; setLoaderUI(false, 1, ''); updateAppearance(appearance); return; }
    pending = { appearance: { ...appearance }, token, dir, animate: opts.animate !== false && dir !== 0, inDur: opts.inDur || SLIDE_IN_DUR };
    loaderFrac = 0;
    if (wantKey) {
      const cached = getLoadProgress(wantKey);
      if (!(cached && cached.done)) { try { preloadModel(wantKey); } catch (e) {} }
      setLoaderUI(true, cached && cached.done ? 1 : 0, opts.label || '');
      clearTimeout(loaderLabelTimer);
      loaderLabelTimer = setTimeout(() => {
        if (!loaderShown || !pending) return;
        const el = loaderEl(); if (!el) return;
        const lb = el.querySelector('#srlLabel');
        if (lb && !lb.textContent) lb.textContent = opts.label || '모델 불러오는 중...';
      }, 150);
      // v15 (IMG_0983): NEVER leave the stage empty — the previous car stays right there on the turntable
      // (with a sleek glowing loading ring overlay) until the new .glb has compiled, then it rolls/slides in.
      if (!car) { /* nothing on stage yet → pumpPending mounts as soon as the glb resolves */ }
    } else {
      // procedural car: mount right away (purges any previous car)
      pending = null;
      setLoaderUI(false, 1, '');
      buildAndPlace(appearance, !!opts.animate && dir !== 0, dir, SLIDE_IN_DUR);
    }
  }

  // called every frame: watch the pending load, then purge + mount the new car
  function pumpPending(dt) {
    if (!pending) return;
    // v13 — roll the outgoing car out (wheels spin with displacement), purge it, then mount the new car
    if (leaving) {
      leaving.t += dt;
      const lk = Math.min(1, leaving.t / leaving.dur);
      const le = lk * lk;
      if (car && car.group) {
        const tz = leaving.z0 + leaving.dir * 6.8 * le;
        const dz = tz - car.group.position.z;
        car.group.position.z = tz;
        car.group.position.x = leaving.x0 - leaving.dir * 0.2 * le;
        for (const wh of (car.wheels || [])) { if (wh && wh.spin) wh.spin.rotation.x += dz / (wh.radius || 0.34); }
      }
      if (lk >= 1) { leaving = null; purgeSlot(); }
      return;
    }
    const tok = pending.token;
    const app = pending.appearance;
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
    if (pr && pr.failed) { pending = null; setLoaderUI(false, 1, ''); return; }
    if (!(pr && pr.done)) return;
    if (pending.token !== tok || tok !== loadToken) return;
    const p = pending; pending = null;
    loaderFrac = 1; setLoaderUI(false, 1, '');
    buildAndPlace(p.appearance, !!p.animate, p.dir || 1, p.inDur);
  }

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

  // ---------------- v16 CINEMA DIP-TO-BLACK CUT-REEL (8 composed hero shots · hold + tiny drift → 0.28s fade → cut → 0.32s fade-in) ----------------
  // Order is shuffled per session (never the same shot twice in a row) so the reel never feels repetitive.
  // v17 CINEMA REEL PACING: 8.5–11.0 s calm holds with a gentle slow drift (user: ~5 s cuts felt too rushed)
  // v17 CINEMA REEL PACING: 8.6–10.8 s calm holds with a gentle slow drift; every shot framed so the WHOLE car fits comfortably
  const HERO_SHOTS = [
    { name: 'overhead-turntable', theta: 0.35, dTheta: 0.050, h: 2.55, r: 5.6, push: -0.03, lookY: 0.30, lookZ: 0.0, fov: 42, dur: 8.6 },
    { name: 'low-rear-3q-tail', theta: 2.52, dTheta: 0.048, h: 0.70, r: 7.2, push: 0.04, lookY: 0.54, lookZ: 0.05, fov: 34, dur: 9.4 },
    { name: 'front-wheel-caliper', theta: 0.98, dTheta: 0.040, h: 0.62, r: 5.9, push: 0.04, lookY: 0.50, lookZ: 0.35, fov: 36, dur: 8.8 },
    { name: 'low-front-3q-hero', theta: 0.52, dTheta: 0.042, h: 0.86, r: 7.5, push: -0.05, lookY: 0.52, lookZ: 0.10, fov: 35, dur: 10.2 },
    { name: 'side-profile', theta: 1.5708, dTheta: 0.036, h: 1.02, r: 7.9, push: -0.03, lookY: 0.55, lookZ: 0.0, fov: 32, dur: 9.8 },
    { name: 'grille-headlight', theta: 0.20, dTheta: 0.036, h: 0.72, r: 6.0, push: 0.04, lookY: 0.52, lookZ: 0.85, fov: 34, dur: 8.6 },
    { name: 'rear-wheel-exhaust', theta: 2.32, dTheta: 0.040, h: 0.60, r: 5.9, push: 0.04, lookY: 0.50, lookZ: -0.35, fov: 36, dur: 8.8 },
    { name: 'high-rear-quarter', theta: 3.72, dTheta: 0.048, h: 2.42, r: 7.4, push: -0.03, lookY: 0.48, lookZ: -0.1, fov: 34, dur: 10.8 },
  ];
  // session-shuffled play order (Fisher-Yates, then fix any immediate repeats)
  const HOME_SHOTS = (() => {
    const a = HERO_SHOTS.slice();
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    for (let i = 0; i < a.length; i++) {
      const prev = a[(i - 1 + a.length) % a.length], next = a[(i + 1) % a.length];
      if (a[i] === prev || a[i] === next) { const k = (i + 2) % a.length; [a[i], a[k]] = [a[k], a[i]]; }
    }
    return a;
  })();
  const SHOT_TOTAL = HOME_SHOTS.reduce((a, s) => a + s.dur, 0);
  const shotEval = (i, u) => {
    let s = HOME_SHOTS[i];
    // v17 cinematic garage: the low ceiling can't host the 9 m drone overhead — swap it for a wide high 3/4 hero that still fits the whole car
    // v19 (#22185): enclosed showrooms can't host the 9 m drone overhead — swap it for a wide high 3/4 hero that keeps the whole car in frame
    if (s.name === 'overhead-turntable' && (themeName === 'cinematic_garage' || themeName === 'studio_v1' || themeName === 'blue_turntable')) {
      s = themeName === 'cinematic_garage'
        ? { ...s, theta: 2.42, dTheta: 0.05, h: 2.40, r: 7.8, lookY: 0.46, lookZ: 0.0, fov: 36 }
        : { ...s, theta: 0.92, dTheta: 0.05, h: 2.34, r: 7.4, lookY: 0.46, lookZ: 0.0, fov: 36 };
    }
    // enclosed rooms: keep the camera below the ceiling & attractive (never a wall/ceiling clip)
    if (themeName === 'studio_v1' && s.h > 2.5) s = { ...s, h: 2.5 };
    if (themeName === 'cinematic_garage' && s.h > 2.6) s = { ...s, h: 2.6 };
    // wide phones (844×390) get a slight pull-back on macro shots so the car never fills the whole frame
    const phoneK = (viewW / Math.max(1, viewH) > 1.8 || viewH < 480) ? (s.r < 5.5 ? 1.42 : 1.12) : 1;
    // v22 (#23591) — wide phones (844×390) in the garage: the bay's charging pillar sits on the side/rear camera
    // arcs and covered the hero car, so every shot uses the clean front-3/4 hero arc there.
    if (themeName === 'cinematic_garage' && (viewW / Math.max(1, viewH) > 1.9) && s.theta > 1.2) {
      s = { ...s, theta: 0.52 - (s.theta - 2.0) * 0.12, dTheta: 0.03, h: 0.88, r: 7.5, lookY: 0.52, lookZ: 0.10, fov: 35 };
    }
    const b = baseR * carZoom * (s.r / 8.6) * phoneK;
    const drift = u - 0.5;   // tiny subtle parallax drift only — never a whip pan
    return {
      theta: s.theta + s.dTheta * drift,
      r: b * (1 + (s.push || 0) * drift),
      h: s.h + (s.h > 5 ? 0.08 : 0.03) * drift,
      lookY: s.lookY, lookZ: s.lookZ,
      fov: s.fov,
    };
  };
  // dip-to-black overlay (DOM) — clean 0.35s fade out / 0.35s fade in at each cut (z-index sits strictly between #gl and UI)
  let dipEl = null;
  function dipOverlay() {
    if (typeof document === 'undefined') return null;
    if (!dipEl) { dipEl = document.getElementById('camDip'); if (!dipEl) { dipEl = document.createElement('div'); dipEl.id = 'camDip'; dipEl.style.cssText = 'position:fixed;inset:0;background:#000;opacity:0;pointer-events:none;z-index:5;'; document.body.appendChild(dipEl); } }
    return dipEl;
  }
  const INSPECT = { theta: 0.66, h: 1.30, rMul: 1.04, lookY: 0.56, lookZ: 0.04, fov: 33.5 };

  let time = 0;
  let theta = 0.62, camH = 1.45, camR = 8.6, lookY = 0.58, lookZ = 0.05, camFov = 34;
  let sceneMode = 'home';          // 'home' = calm cinematic loop · 'inspect' = static + manual only · 'reveal' = 4s purchase orbit
  let revealT = 0;
  // manual orbit (drag / wheel / pinch)
  let dragging = false, manual = false;
  let manualTheta = 0.62, manualH = 1.45, manualR = 8.6, manualVel = 0, returnBlend = 0;
  let lastTouch = -99;
  const wallNow = () => (typeof performance !== 'undefined' ? performance.now() : Date.now()) / 1000;
  let dragX = 0, dragY = 0, dragT = -1;
  const DRAG_SENS = 0.75, MAX_VEL = 1.7, VEL_DECAY = 3.4;
  const THETA_MIN = -6.5, THETA_MAX = 6.5;
  let baseR = 8.4, viewW = 1024, viewH = 768, shiftY = 0, shiftXPx = 0, spinAngle = 0;
  const lookTarget = new THREE.Vector3(0, 0.58, 0);

  let homeShotIdx = -1;
  function shotAt(t) {
    let tt = ((t % SHOT_TOTAL) + SHOT_TOTAL) % SHOT_TOTAL;
    let i = 0;
    for (; i < HOME_SHOTS.length; i++) { if (tt < HOME_SHOTS[i].dur) break; tt -= HOME_SHOTS[i].dur; }
    const u = clamp(tt / HOME_SHOTS[i].dur, 0, 1);
    const pose = shotEval(i, u);
    pose.u = u; pose.dur = HOME_SHOTS[i].dur; pose.idx = i;
    return pose;
  }
  function inspectTarget() {
    return { theta: INSPECT.theta, h: INSPECT.h, r: baseR * carZoom * INSPECT.rMul, lookY: INSPECT.lookY, lookZ: INSPECT.lookZ, fov: INSPECT.fov };
  }

  // v19 (#22185) line-of-sight occlusion: ray from the car centre to the camera against the active showroom's wall/pillar meshes
  const occList = {}; let occRay = null;
  const occOrigin = new THREE.Vector3(), occDir = new THREE.Vector3();
  function applyCamera() {
    const zoomOut = 1 + (Math.abs(shiftXPx) / Math.max(1, viewW)) * 0.75;
    const widePhone = (viewW / Math.max(1, viewH)) > 1.9;
    const R = camR * (themeName === 'vr_showroom' ? (viewW / Math.max(1, viewH) > 1.8 ? 0.82 : 0.96) : themeName === 'cinematic_garage' ? (widePhone ? 0.88 : 1.03) : 1) * zoomOut;   // v22 (#23591) wide phones: pull the garage cam in so the bay pillar never blocks the hero car
    let px = Math.sin(theta) * R, pz = Math.cos(theta) * R;
    let py = camH;
    if (themeName === 'vr_showroom') { px = clamp(px, -7.9, 7.9); pz = clamp(pz, -9.6, 11.2); }  // never clip the real room walls
    if (themeName === 'neon_gallery') { pz = Math.min(pz, 2.4); }  // stay on the open side of the first light gate
    if (themeName === 'cinematic_garage') { px = clamp(px, -5.85, 5.85); pz = clamp(pz, -6.85, 9.3); py = Math.min(py, 2.72); }
    if (themeName === 'studio_v1') { px = clamp(px, -6.3, 6.3); pz = clamp(pz, -11.2, 11.2); py = clamp(py, 0.34, 2.66); }
    if (themeName === 'blue_turntable') { px = clamp(px, -7.2, 7.2); pz = clamp(pz, -11.0, 12.0); py = clamp(py, 0.34, 5.2); }
    let fovUse = camFov;
    const lx0 = Math.sin(theta) * lookZ, lz0 = Math.cos(theta) * lookZ;
    // HARD GATE: if a wall / pillar / ceiling mesh lies between the car and the camera, pull the camera forward along the sight line until clear
    try {
      const tg = themeGroups[themeName];
      if (tg && tg.visible) {
        let list = occList[themeName];
        if (!list) { list = []; tg.traverse((o) => { if (o.isMesh && o.geometry && o.visible) list.push(o); }); occList[themeName] = list; }
        if (list.length) {
          if (!occRay) occRay = new THREE.Raycaster();
          let dx = px - lx0, dy = py - lookY, dz = pz - lz0;
          const dist = Math.hypot(dx, dy, dz);
          if (dist > 0.05) {
            dx /= dist; dy /= dist; dz /= dist;
            occOrigin.set(lx0, lookY, lz0); occDir.set(dx, dy, dz);
            occRay.set(occOrigin, occDir); occRay.near = 0.05; occRay.far = dist;
            const hits = occRay.intersectObjects(list, false);
            if (hits && hits.length) {
              const hd = hits[0].distance;
              if (hd < dist - 0.02) {
                const safe = Math.max(1.15, hd - 0.45);
                px = lx0 + dx * safe; py = Math.max(0.34, lookY + dy * safe); pz = lz0 + dz * safe;
                fovUse = camFov + clamp((1 - safe / dist) * 30, 0, 12);
              }
            }
          }
        }
      }
    } catch (e) {}
    if (themeName === 'cinematic_garage' || themeName === 'studio_v1' || themeName === 'blue_turntable') {
      const dd = Math.max(1, Math.hypot(px, pz, py - lookY));
      if (dd < R - 0.05) fovUse = Math.max(fovUse, camFov + clamp((R / dd - 1) * 28, 0, themeName === 'studio_v1' ? 20 : 13));   // when clamped/occluded, widen FOV so the whole car still fits
    }
    camera.position.set(px, py, pz);
    lookTarget.set(lx0, lookY, lz0);
    camera.lookAt(lookTarget);
    if (Math.abs(camera.fov - fovUse) > 0.02) { camera.fov = fovUse; camera.updateProjectionMatrix(); }
  }
  function applyViewOffset() { camera.setViewOffset(viewW, viewH, shiftXPx, shiftY, viewW, viewH); camera.updateProjectionMatrix(); }
  function resize(width, height) {
    viewW = Math.max(1, width); viewH = Math.max(1, height);
    const aspect = viewW / viewH;
    camera.aspect = aspect;
    baseR = clamp(8.1 + (aspect - 1.333) * 3.0, 8.1, 10.4);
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

  // SHOP / GARAGE / TUNE enter `inspect`; purchase reveal uses `reveal` (4s low sweeping orbit).
  function setSceneMode(mode) {
    const next = mode === 'inspect' ? 'inspect' : mode === 'reveal' ? 'reveal' : 'home';
    if (next === sceneMode) return;
    sceneMode = next;
    dragging = false; manual = false; manualVel = 0; returnBlend = 0;
    if (next === 'reveal') revealT = 0;
    if (next !== 'home') { const d = dipOverlay(); if (d) d.style.opacity = '0'; }
    // v18 — entering SHOP/GARAGE (inspect): snap straight to the steady 3/4 inspect pose (no slow glide that could
    // pass through walls / inside the garage racks on low-FPS devices)
    if (next === 'inspect') {
      const tg = inspectTarget();
      theta = tg.theta; camH = tg.h; camR = tg.r; lookY = tg.lookY; lookZ = tg.lookZ; camFov = tg.fov;
      applyCamera();
    }
  }

  function update(dt) {
    time += dt;
    pumpPending(dt);

    if (sceneMode === 'reveal') {
      revealT = Math.min(1, revealT + dt / 4.0);
      const e = revealT * revealT * (3 - 2 * revealT);
      const tg = { theta: 0.35 + e * Math.PI * 1.18, r: baseR * carZoom * (0.74 + 0.14 * e), h: 0.72 + 0.44 * e, lookY: 0.54 + 0.04 * Math.sin(e * Math.PI), lookZ: 0.02, fov: 37 - 2.5 * e };
      theta = tg.theta; camH = tg.h; camR = tg.r; lookY = tg.lookY; lookZ = tg.lookZ; camFov = tg.fov;
      applyCamera(); spinAngle = Math.sin(time * 1.4) * 0.025;
      return;
    }

    let homeShot = null;
    if (sceneMode === 'inspect') {
      const tg = inspectTarget();
      if (manual) {
        // user is inspecting: hold exactly what they dragged/zoomed to — no auto-snap
        theta = manualTheta; camH = manualH; camR = manualR;
        lookY = tg.lookY; lookZ = tg.lookZ; camFov = tg.fov;
      } else {
        // gentle glide from wherever the camera is to the steady inspect pose
        const k = 1 - Math.exp(-dt * 3.2);
        theta += (tg.theta - theta) * k;
        camH += (tg.h - camH) * k;
        camR += (tg.r - camR) * k;
        lookY += (tg.lookY - lookY) * k;
        lookZ += (tg.lookZ - lookZ) * k;
        camFov += (tg.fov - camFov) * k;
      }
    } else {
      const shot = shotAt(time);
      homeShot = shot;
      if (manual) {
        const idleWall = wallNow() - lastTouch;
        if (!dragging && idleWall > 6.5) {
          returnBlend = Math.min(1, returnBlend + dt / 1.8);
          const k = returnBlend * returnBlend * (3 - 2 * returnBlend);
          theta = manualTheta + (shot.theta - manualTheta) * k;
          camH = manualH + (shot.h - manualH) * k;
          camR = manualR + (shot.r - manualR) * k;
          lookY = 0.56 + (shot.lookY - 0.56) * k; lookZ = shot.lookZ * k; camFov = 34 + (shot.fov - 34) * k;
          manualVel = 0;
          if (returnBlend >= 1) { manual = false; returnBlend = 0; }
        } else {
          if (!dragging && Math.abs(manualVel) > 0.0004) {
            manualTheta = clamp(manualTheta + manualVel * dt, THETA_MIN, THETA_MAX);
            manualVel *= Math.exp(-VEL_DECAY * dt);
          }
          theta = manualTheta; camH = manualH; camR = manualR; lookY = shot.lookY; lookZ = 0.0; camFov = 34;
        }
      } else {
        // v16 CINEMA DIP-TO-BLACK: snap to the composed pose (the cut happens while the screen is black) and only drift subtly
        theta = shot.theta; camH = shot.h; camR = shot.r; lookY = shot.lookY; lookZ = shot.lookZ; camFov = shot.fov;
        homeShotIdx = shot.idx;
      }
    }
    camH = clamp(camH, 0.38, themeName === 'cinematic_garage' ? 2.72 : themeName === 'studio_v1' ? 2.62 : themeName === 'blue_turntable' ? 5.0 : 10.5);
    camR = clamp(camR, baseR * 0.18, baseR * 1.7);
    applyCamera();
    { // v16 dip-to-black cut transitions on the home reel only (inspect/reveal/manual drag never dip)
      const d = dipOverlay();
      if (d) {
        let op = 0;
        if (sceneMode === 'home' && !manual && homeShot) {
          const tIn = (homeShot.u || 0) * homeShot.dur, tLeft = homeShot.dur - tIn;
          if (tIn < 0.35) op = Math.max(op, 1 - tIn / 0.35);
          if (tLeft < 0.35) op = Math.max(op, 1 - tLeft / 0.35);
        }
        d.style.opacity = op <= 0.001 ? '0' : String(Math.min(1, op).toFixed(3));
      }
    }

    // gentle slide-in of a newly mounted car (old car was already purged from the slot)
    if (swap && car) {
      swap.t += dt;
      const k = Math.min(1, swap.t / swap.dur);
      const e = 1 - Math.pow(1 - k, 3);
      const dir = swap.dir;
      const nz = -dir * 4.6 * (1 - e);
      const dz = nz - car.group.position.z;
      car.group.position.x = dir * 0.5 * (1 - e);
      car.group.position.z = nz;
      // v13 — ALL 4 wheels roll synchronously with the slide displacement (angle += dz / wheelRadius)
      for (const wh of (car.wheels || [])) { if (wh && wh.spin) wh.spin.rotation.x += dz / (wh.radius || 0.34); }
      if (car.group.userData.baseScale) {
        car.group.scale.copy(car.group.userData.baseScale).multiplyScalar(0.95 + 0.05 * e + 0.01 * Math.sin(Math.PI * k));
      }
      if (k >= 1) {
        const bp = car.group.userData.basePos;
        car.group.position.set(bp ? bp.x : 0, carSeatY(), bp ? bp.z : 0);
        if (car.group.userData.baseScale) car.group.scale.copy(car.group.userData.baseScale);
        swap = null;
      }
    }
    if (pulse > 0) {
      pulse = Math.max(0, pulse - dt * 1.9);
      const bump = 1 + 0.35 * pulse * pulse;
      for (const L of spotLights) L.sp.intensity = L.base * bump;
    }
    if (car) {
      spinAngle += dt * 0.30;   // parked cars keep static tyres — wheels only roll during the garage swap
    }
    syncMirror();
    inlayMat.opacity = 0.52 + 0.12 * Math.sin(time * 0.9) + 0.18 * pulse;
    bandMat.opacity = 0.26 + 0.05 * Math.sin(time * 0.6 + 1.2);
  }

  // v17 HOME camera lock: manual drag / wheel / pinch orbit is allowed ONLY inside SHOP / MY GARAGE / TUNE (inspect mode)
  function dragStart(x, y) { if (sceneMode !== 'inspect') return; dragging = true; manual = true; returnBlend = 0; manualVel = 0; dragT = -1; manualTheta = theta; manualH = camH; manualR = camR; dragX = x; dragY = y; lastTouch = wallNow(); }
  function dragMove(x, y) {
    if (sceneMode !== 'inspect' || !dragging) return;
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
    if (sceneMode !== 'inspect') return;
    manual = true; dragging = false; returnBlend = 0;
    const d = Number(delta) || 0;
    manualR = clamp(manualR * Math.exp(d * 0.0011), baseR * 0.5, baseR * 1.55);
    lastTouch = wallNow(); camR = manualR;
    applyCamera();
  }
  function dragPinch(scale) {
    if (sceneMode !== 'inspect') return;
    if (!scale || !isFinite(scale)) return;
    manual = true; dragging = false; returnBlend = 0;
    manualR = clamp(manualR / scale, baseR * 0.5, baseR * 1.55);
    lastTouch = wallNow(); camR = manualR;
    applyCamera();
  }

  // ---------------- v15 theme API (white_gallery / warm_garage / neon_bunker) ----------------
  function setChristmas(n) { return setTheme(typeof n === 'string' ? n : themeName); }
  const getTheme = () => themeName;

  let gfxQ = 'high';
  function setQuality(q) {
    gfxQ = q || 'high';
    const on = gfxQ === 'high';
    if (mirrorWrap) mirrorWrap.visible = on;
    if (mirrorClone) mirrorClone.visible = on && !!(car && car.group.visible);
  }
  let active = true;
  function setActive(on) { active = !!on; if (!active) setLoaderUI(false, 1, ''); }
  function render() { if (!active) return; renderer.render(scene, camera); }

  function getState() {
    const shotInfo = shotAt(time);
    return {
      theta: Math.round(theta * 1000) / 1000, manual, dragging, sceneMode, active,
      autoCamera: sceneMode === 'home' && !manual,
      swap: swap ? Math.round(Math.min(1, swap.t / swap.dur) * 100) / 100 : null,
      swapDir: swap ? swap.dir : 0, swapPhase: swap ? 'in' : (leaving ? 'out' : null), leaving: !!leaving,
      wheelSpin: car ? (car.wheels || []).map((w) => Math.round(w.spin.rotation.x * 1000) / 1000) : [],
      stageCars: carSlot.children.length,
      carSlotChildren: carSlot.children.length,
      loading: !!pending, loadingFrac: Math.round(loaderFrac * 100) / 100, loaderShown,
      shot: shotInfo ? Math.round(shotInfo.theta * 100) / 100 : 0, shotFov: Math.round(camFov * 10) / 10,
      height: Math.round(camH * 1000) / 1000, camR: Math.round(camR * 100) / 100,
      theme: themeName, vrReady: !!(themeGroups.vr_showroom && themeGroups.vr_showroom.children.length > 0), christmas: false, hangar: false, studio: true,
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
    purgeSlot();
    for (const d of disposables) { if (d && d.dispose) d.dispose(); }
    disposables.length = 0;
  }

  setTheme('cinematic_garage');
  applyCamera();
  return { scene, camera, setCar, updateAppearance, update, render, resize, setViewShift, setSceneMode, setQuality, setActive, getActive: () => active, dragStart, dragMove, dragEnd, dragWheel, dragPinch, getState, getCar: () => car, dispose, setChristmas, getTheme, setTheme, themes: SHOWROOM_THEMES, carSlot };
}
