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
import { buildAnyCar, disposeCarModel, getCarEnvMap } from './car.js?v=15';
import { getLoadProgress, preloadModel } from './models.js?v=15';
import { MODEL_DB as MODEL_TRIS } from './modeldb.js?v=15';
import { clamp, IS_IOS } from './util.js?v=15';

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
    const g = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    g.addColorStop(0, 'rgba(0,0,0,0.92)'); g.addColorStop(0.42, 'rgba(0,0,0,0.6)'); g.addColorStop(0.78, 'rgba(0,0,0,0.18)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  });
}
function softGlowTex() {
  return canvasTex(128, 128, (ctx, w, h) => {
    const g = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.35, 'rgba(230,240,255,0.5)'); g.addColorStop(1, 'rgba(210,228,255,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  });
}
function brandWallTex() {
  return canvasTex(1024, 224, (ctx, w, h) => {
    ctx.fillStyle = '#070a11'; ctx.fillRect(0, 0, w, h);
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, 'rgba(190,214,255,0.10)'); g.addColorStop(0.5, 'rgba(190,214,255,0.02)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    ctx.save();
    ctx.translate(92, h * 0.58);
    ctx.transform(1, 0, -0.16, 1, 0, 0);
    ctx.font = `italic 900 118px ${FONT}`; ctx.textBaseline = 'middle';
    ctx.fillStyle = '#dfe9ff'; ctx.shadowColor = 'rgba(140,190,255,0.45)'; ctx.shadowBlur = 26;
    ctx.fillText('/// APEX', 0, 0);
    const tw = ctx.measureText('/// APEX').width;
    ctx.fillStyle = '#ffb23a';
    ctx.fillText('RACING', tw + 34, 0);
    ctx.restore();
    ctx.fillStyle = 'rgba(216,180,119,0.85)'; ctx.fillRect(92, h * 0.80, w * 0.46, 3);
    ctx.font = `700 24px ${FONT}`; ctx.fillStyle = 'rgba(178,198,228,0.75)'; ctx.letterSpacing = '10px';
    ctx.fillText('PRIVATE AUTOMOTIVE STUDIO · EST. 2026', 96, h * 0.90);
  }, { redrawOnFonts: true, aniso: 8 });
}

export function christmasDateActive() { return false; }
export function christmasEnabled() { return false; }

export function createShowroom(renderer) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x05070c);
  scene.fog = new THREE.Fog(0x06080e, 20, 54);
  const envMap = getCarEnvMap();
  if (envMap) scene.environment = envMap;

  const camera = new THREE.PerspectiveCamera(34, 4 / 3, 0.05, 160);
  camera.position.set(6, 1.5, 4);

  const disposables = [];
  const track = (o) => { disposables.push(o); return o; };
  const studio = new THREE.Group();
  studio.name = 'studio';
  scene.add(studio);

  // ---------------- lighting: neutral luxury automotive studio (no festive colour cast) ----------------
  const hemi = new THREE.HemisphereLight(0xdfe8ff, 0x0a0c12, 0.55); studio.add(hemi);
  const key = new THREE.SpotLight(0xffffff, 520, 42, 0.70, 0.90, 1.65);
  key.position.set(3.6, 7.2, 4.4); key.target.position.set(0, 0.5, 0); studio.add(key); studio.add(key.target);
  const top = new THREE.SpotLight(0xf2f6ff, 300, 42, 0.80, 0.95, 1.65);
  top.position.set(0, 8.4, -0.6); top.target.position.set(0, 0.5, 0); studio.add(top); studio.add(top.target);
  const rimA = new THREE.SpotLight(0xcfe0ff, 340, 38, 0.75, 0.90, 1.65);
  rimA.position.set(-5.4, 3.2, -4.8); rimA.target.position.set(0, 0.55, 0); studio.add(rimA); studio.add(rimA.target);
  const rimB = new THREE.SpotLight(0xffe6c8, 230, 38, 0.80, 0.90, 1.65);
  rimB.position.set(5.0, 2.6, -5.2); rimB.target.position.set(0, 0.55, 0); studio.add(rimB); studio.add(rimB.target);
  const fill = new THREE.SpotLight(0xd8e4ff, 150, 38, 0.75, 0.95, 1.85);
  fill.position.set(-4.4, 3.8, 4.8); fill.target.position.set(0, 0.6, 0); studio.add(fill); studio.add(fill.target);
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
    const bwTex = track(brandWallTex());
    const bwMat = track(new THREE.MeshBasicMaterial({ map: bwTex, transparent: false, fog: true }));
    const signBarMat = track(new THREE.MeshBasicMaterial({ color: 0xffb23a, transparent: true, opacity: 0.7, fog: false }));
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

  const carShadowMat = track(new THREE.MeshBasicMaterial({ map: track(softShadowTex()), transparent: true, opacity: 0.88, depthWrite: false }));
  const carShadow = new THREE.Mesh(track(new THREE.PlaneGeometry(3.8, 6.6)), carShadowMat);
  carShadow.rotation.x = -Math.PI / 2; carShadow.position.y = 0.022; carShadow.renderOrder = 3; studio.add(carShadow);

  // ---------------- SINGLE-CAR SLOT (all showroom cars live here — nothing else may) ----------------
  const carSlot = new THREE.Group();
  carSlot.name = 'carSlot';
  scene.add(carSlot);
  // WeakMap (NOT userData — Object3D.clone() JSON-stringifies userData, which would walk the whole car!)
  const carRefs = new WeakMap();

  // ---------------- car instance + mirror reflection + LOADING TRANSITION ----------------
  const CAR_Y = 0.014;   // wheels rest directly on the flat studio floor
  let car = null, carId = null, carAppearance = null, carZoom = 1;
  let mirrorWrap = null, mirrorClone = null, mirrorMats = [];
  let swap = null, pulse = 0, leaving = null;   // v13: leaving = quick rollout of the outgoing car (wheels roll as it exits)
  const SLIDE_IN_DUR = 0.55;
  const fadedMats = [];
  // loading state: pending car while its GLB streams in (token cancels stale loads)
  let pending = null;
  let loadToken = 0;
  let loaderShown = false, loaderFrac = 0;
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
    scene.add(mirrorWrap);
  }
  function syncMirror() {
    if (mirrorClone && car) {
      mirrorClone.position.copy(car.group.position);
      mirrorClone.rotation.copy(car.group.rotation);
      mirrorClone.scale.copy(car.group.scale);
      mirrorClone.visible = car.group.visible && gfxQ === 'high';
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
    carRefs.set(built.group, built);
    if (enter) {
      built.group.position.set(dir * 0.5, CAR_Y, -dir * 6.8);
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
      // v13 — outgoing car rolls forward out of the spotlight on spinning tyres before the new car rolls in
      if (car && opts.animate !== false && dir !== 0) leaving = { t: 0, dur: 0.15, dir, z0: car.group.position.z, x0: car.group.position.x };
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

  // ---------------- CALM CINEMATIC HOME CAMERA (one continuous silky orbit, 3 eased 8–9 s sweeps) ----------------
  const HOME_SHOTS = [
    { name: 'hero-front-sweep', dur: 8.5 },   // wide front 3/4 → gentle push-in while drifting around the nose
    { name: 'profile-glide', dur: 8.0 },      // slow side-profile glide along the flank
    { name: 'rear-orbit', dur: 9.0 },         // low rear 3/4 orbit pulling gently back to the hero angle
  ];
  const SHOT_TOTAL = HOME_SHOTS.reduce((a, s) => a + s.dur, 0);
  const TAU = Math.PI * 2;
  const TH0 = 0.35;
  const shotEval = (i, u) => {
    const e = u * u * (3 - 2 * u);            // smooth ease-in-out for every sweep
    const b = baseR * carZoom;
    if (i === 0) {
      // θ: TH0 → TH0 + 1.85  (≈106°) while the camera eases in toward the car
      return { theta: TH0 + 1.85 * e, r: b * (1.16 - 0.13 * e), h: 1.60 - 0.18 * e, lookY: 0.56, lookZ: 0.10 * (1 - e), fov: 35 - 1.6 * e };
    }
    if (i === 1) {
      // θ: TH0 + 1.85 → TH0 + 3.70  — gliding around the side at steady framing
      return { theta: TH0 + 1.85 + 1.85 * e, r: b * (1.03 + 0.05 * Math.sin(Math.PI * u)), h: 1.42 - 0.10 * e, lookY: 0.58, lookZ: -0.04 * e, fov: 33.4 + 0.9 * e };
    }
    // θ: TH0 + 3.70 → TH0 + 2π (loops seamlessly back into shot 0)
    return { theta: TH0 + 3.70 + (TAU - 3.70) * e, r: b * (1.03 + 0.13 * e), h: 1.32 + 0.28 * e, lookY: 0.58, lookZ: -0.04 + 0.14 * e, fov: 34.3 + 0.7 * e };
  };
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

  function shotAt(t) {
    let tt = ((t % SHOT_TOTAL) + SHOT_TOTAL) % SHOT_TOTAL;
    let i = 0;
    for (; i < HOME_SHOTS.length; i++) { if (tt < HOME_SHOTS[i].dur) break; tt -= HOME_SHOTS[i].dur; }
    return shotEval(i, clamp(tt / HOME_SHOTS[i].dur, 0, 1));
  }
  function inspectTarget() {
    return { theta: INSPECT.theta, h: INSPECT.h, r: baseR * carZoom * INSPECT.rMul, lookY: INSPECT.lookY, lookZ: INSPECT.lookZ, fov: INSPECT.fov };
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
        // silky follow of the continuous eased orbit
        const k = 1 - Math.exp(-dt * 4.2);
        theta += (shot.theta - theta) * k;
        camH += (shot.h - camH) * k;
        camR += (shot.r - camR) * k;
        lookY += (shot.lookY - lookY) * k;
        lookZ += (shot.lookZ - lookZ) * k;
        camFov += (shot.fov - camFov) * k;
      }
    }
    camH = clamp(camH, 0.45, 3.5);
    camR = clamp(camR, baseR * 0.45, baseR * 1.7);
    applyCamera();

    // gentle slide-in of a newly mounted car (old car was already purged from the slot)
    if (swap && car) {
      swap.t += dt;
      const k = Math.min(1, swap.t / swap.dur);
      const e = 1 - Math.pow(1 - k, 3);
      const dir = swap.dir;
      const nz = -dir * 6.8 * (1 - e);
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
        car.group.position.set(bp ? bp.x : 0, CAR_Y, bp ? bp.z : 0);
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
    const d = Number(delta) || 0;
    manualR = clamp(manualR * Math.exp(d * 0.0011), baseR * 0.5, baseR * 1.55);
    lastTouch = wallNow(); camR = manualR;
    applyCamera();
  }
  function dragPinch(scale) {
    if (!scale || !isFinite(scale)) return;
    manual = true; dragging = false; returnBlend = 0;
    manualR = clamp(manualR / scale, baseR * 0.5, baseR * 1.55);
    lastTouch = wallNow(); camR = manualR;
    applyCamera();
  }

  // ---------------- theme API kept for compatibility (no festive theme in v12) ----------------
  function setChristmas() { /* removed in v12 — pure luxury studio only */ return 'standard'; }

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
      theme: 'standard', christmas: false, hangar: false, studio: true,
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

  applyCamera();
  return { scene, camera, setCar, updateAppearance, update, render, resize, setViewShift, setSceneMode, setQuality, setActive, getActive: () => active, dragStart, dragMove, dragEnd, dragWheel, dragPinch, getState, getCar: () => car, dispose, setChristmas, getTheme: () => 'standard', carSlot };
}
