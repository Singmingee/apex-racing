// Procedural arcade car models (F1 open-wheel / sports coupe / drift coupe)
import * as THREE from '../vendor/three.module.min.js';

let shared = null;
function getShared() {
  if (shared) return shared;
  const tire = new THREE.MeshLambertMaterial({ color: 0x0c0d11 });
  const rim = new THREE.MeshLambertMaterial({ color: 0xb9c3d1 });
  const dark = new THREE.MeshLambertMaterial({ color: 0x14161c });
  const glass = new THREE.MeshLambertMaterial({ color: 0x0a1119 });
  const shadowGeo = new THREE.PlaneGeometry(1, 1);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.42, depthWrite: false });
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
  shared = { tire, rim, dark, glass, shadowGeo, shadowMat, glowTex, headTex, tailTex, poolTex, poolGeo };
  return shared;
}

function makeGlow(size = 128, inner = 'rgba(255,255,255,1)', mid = 'rgba(255,255,255,0.35)') {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, inner); g.addColorStop(0.4, mid); g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, size, size);
  return c;
}

function box(s, w, h, d, mat, x, y, z) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  s.group.add(m);
  return m;
}

function makeWheel(s, radius, width, x, z, isFront, rimMat, capColor) {
  const pivot = new THREE.Group();
  pivot.position.set(x, radius, z);
  const spin = new THREE.Group();
  const tg = new THREE.CylinderGeometry(radius, radius, width, 16);
  tg.rotateZ(Math.PI / 2);
  const tire = new THREE.Mesh(tg, s.tireMat);
  spin.add(tire);
  const rg = new THREE.CylinderGeometry(radius * 0.62, radius * 0.62, width + 0.025, 10);
  rg.rotateZ(Math.PI / 2);
  const rim = new THREE.Mesh(rg, rimMat || s.rimMat);
  spin.add(rim);
  if (capColor) {
    const cg = new THREE.CylinderGeometry(radius * 0.26, radius * 0.26, width + 0.05, 8);
    cg.rotateZ(Math.PI / 2);
    const cap = new THREE.Mesh(cg, new THREE.MeshLambertMaterial({ color: capColor }));
    spin.add(cap);
  }
  // spoke bar so rotation reads visually
  const spoke = new THREE.Mesh(new THREE.BoxGeometry(width + 0.035, radius * 1.02, 0.06), rimMat || s.rimMat);
  spin.add(spoke);
  pivot.add(spin);
  s.group.add(pivot);
  s.wheels.push({ pivot, spin, isFront });
}

export function buildCar(kind, opts = {}) {
  const sh = getShared();
  const color = opts.color ?? 0xff8a1e;
  const accent = opts.accent ?? 0x0f1116;
  const night = !!opts.night;
  const isPlayer = !!opts.isPlayer;

  const s = {
    kind,
    group: new THREE.Group(),
    wheels: [],
    tireMat: sh.tire, rimMat: sh.rim, darkMat: sh.dark,
  };
  const bodyMat = new THREE.MeshLambertMaterial({ color });
  const accentMat = new THREE.MeshLambertMaterial({ color: accent });
  s.bodyMat = bodyMat; s.accentMat = accentMat;

  // shared per-car tail light material
  const tailMat = new THREE.MeshBasicMaterial({ color: 0x6b1014 });
  s.tailMat = tailMat;

  // soft ground shadow
  const shadow = new THREE.Mesh(sh.shadowGeo, sh.shadowMat);
  shadow.scale.set(kind === 'f1' ? 2.6 : 2.5, 1, kind === 'f1' ? 6.0 : 5.2);
  shadow.position.y = 0.02;
  s.group.add(shadow);

  let tailSpritePositions = [];
  let flamePos = null;
  let headPositions = [];

  if (kind === 'f1') {
    // ---- F1 open-wheel ----
    box(s, 1.66, 0.06, 4.7, sh.dark, 0, 0.13, 0);                    // floor
    box(s, 0.78, 0.36, 2.45, bodyMat, 0, 0.43, 0.12);                // monocoque
    // nose cone (tapered, points +z)
    const noseGeo = new THREE.CylinderGeometry(0.085, 0.3, 1.75, 10);
    noseGeo.rotateX(Math.PI / 2);
    const nose = new THREE.Mesh(noseGeo, bodyMat);
    nose.position.set(0, 0.37, 1.72); s.group.add(nose);
    box(s, 0.2, 0.06, 0.5, accentMat, 0, 0.3, 2.42);                 // nose tip accent
    // sidepods
    box(s, 0.44, 0.36, 1.85, bodyMat, 0.66, 0.4, -0.38);
    box(s, 0.44, 0.36, 1.85, bodyMat, -0.66, 0.4, -0.38);
    box(s, 0.3, 0.22, 0.08, sh.glass, 0.66, 0.42, 0.56);             // intakes
    box(s, 0.3, 0.22, 0.08, sh.glass, -0.66, 0.42, 0.56);
    // engine cover + airbox
    box(s, 0.46, 0.44, 1.5, bodyMat, 0, 0.56, -0.78);
    box(s, 0.26, 0.3, 0.52, bodyMat, 0, 0.86, -0.22);
    box(s, 0.14, 0.1, 0.5, accentMat, 0, 0.99, -0.28);
    // cockpit + helmet + halo
    box(s, 0.5, 0.07, 0.72, sh.glass, 0, 0.63, 0.12);
    const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.165, 10, 8), new THREE.MeshLambertMaterial({ color: accent || 0xffffff }));
    helmet.position.set(0, 0.79, 0.02); s.group.add(helmet);
    const haloGeo = new THREE.TorusGeometry(0.33, 0.036, 5, 12);
    haloGeo.rotateX(Math.PI / 2);
    const halo = new THREE.Mesh(haloGeo, sh.dark);
    halo.position.set(0, 0.82, 0.16); halo.scale.set(1, 1, 1.25); s.group.add(halo);
    box(s, 0.05, 0.14, 0.05, sh.dark, 0, 0.78, 0.46);
    // sidepods accent stripes
    box(s, 0.46, 0.08, 1.2, accentMat, 0.66, 0.56, -0.5);
    box(s, 0.46, 0.08, 1.2, accentMat, -0.66, 0.56, -0.5);
    // front wing
    box(s, 1.94, 0.055, 0.46, sh.dark, 0, 0.15, 2.26);
    box(s, 1.7, 0.04, 0.26, accentMat, 0, 0.21, 2.06);
    box(s, 0.05, 0.26, 0.5, accentMat, 0.95, 0.2, 2.26);
    box(s, 0.05, 0.26, 0.5, accentMat, -0.95, 0.2, 2.26);
    // rear wing (DRS wing element is separate so it can tilt open)
    const wingPivot = new THREE.Group();
    wingPivot.position.set(0, 0.98, -2.12);
    const drsWing = new THREE.Group();
    const wingMesh = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.055, 0.46), bodyMat);
    wingMesh.position.z = -0.05;
    drsWing.add(wingMesh);
    wingPivot.add(drsWing);
    s.group.add(wingPivot);
    s.drsWing = drsWing;
    box(s, 0.05, 0.52, 0.52, accentMat, 0.57, 0.9, -2.16);
    box(s, 0.05, 0.52, 0.52, accentMat, -0.57, 0.9, -2.16);
    box(s, 0.08, 0.4, 0.3, sh.dark, 0, 0.76, -2.2);
    // diffuser + rain light
    box(s, 0.92, 0.24, 0.36, sh.dark, 0, 0.3, -2.32);
    box(s, 0.1, 0.13, 0.05, tailMat, 0, 0.52, -2.46);
    tailSpritePositions = [[0, 0.52, -2.55]];
    flamePos = [0, 0.5, -2.6];
    // wheels
    makeWheel(s, 0.36, 0.34, 0.93, 1.62, true, null, accent);
    makeWheel(s, 0.36, 0.34, -0.93, 1.62, true, null, accent);
    makeWheel(s, 0.36, 0.4, 0.96, -1.58, false, null, accent);
    makeWheel(s, 0.36, 0.4, -0.96, -1.58, false, null, accent);
    s.wheelRadius = 0.36;
  } else {
    // ---- sports / drift coupe ----
    const drift = kind === 'drift';
    box(s, 1.86, 0.5, 4.3, bodyMat, 0, 0.5, 0);                      // main body
    box(s, 1.7, 0.13, 1.05, bodyMat, 0, 0.8, 1.42);                  // hood
    box(s, 1.58, 0.42, 2.0, sh.glass, 0, 0.96, -0.22);               // cabin glass
    box(s, 1.5, 0.075, 1.5, bodyMat, 0, 1.2, -0.36);                 // roof
    box(s, 0.5, 0.3, 0.12, bodyMat, 0.78, 1.0, 0.6);                 // mirrors
    box(s, 0.5, 0.3, 0.12, bodyMat, -0.78, 1.0, 0.6);
    box(s, 1.92, 0.2, 0.32, sh.dark, 0, 0.34, 2.14);                 // front bumper
    box(s, 1.9, 0.22, 0.26, sh.dark, 0, 0.36, -2.12);                // rear bumper
    box(s, 0.08, 0.14, 2.5, sh.dark, 0.94, 0.26, 0);                 // side skirts
    box(s, 0.08, 0.14, 2.5, sh.dark, -0.94, 0.26, 0);
    // hood stripe + roof stripe
    box(s, 0.34, 0.015, 1.02, accentMat, 0, 0.872, 1.42);
    box(s, 0.34, 0.015, 1.46, accentMat, 0, 1.245, -0.36);
    if (drift) {
      // big rear wing
      box(s, 1.84, 0.055, 0.42, sh.dark, 0, 1.16, -1.98);
      box(s, 1.84, 0.02, 0.06, accentMat, 0, 1.2, -2.17);
      box(s, 0.06, 0.24, 0.14, sh.dark, 0.66, 1.03, -1.96);
      box(s, 0.06, 0.24, 0.14, sh.dark, -0.66, 1.03, -1.96);
      box(s, 1.86, 0.06, 0.22, sh.dark, 0, 0.9, -2.1);               // ducktail lip
    } else {
      box(s, 1.72, 0.055, 0.24, bodyMat, 0, 0.86, -2.1);             // subtle ducktail
    }
    // headlights + tail lights
    box(s, 0.4, 0.1, 0.06, new THREE.MeshBasicMaterial({ color: 0xfff3cc }), 0.58, 0.66, 2.16);
    box(s, 0.4, 0.1, 0.06, new THREE.MeshBasicMaterial({ color: 0xfff3cc }), -0.58, 0.66, 2.16);
    box(s, 0.44, 0.09, 0.06, tailMat, 0.58, 0.68, -2.16);
    box(s, 0.44, 0.09, 0.06, tailMat, -0.58, 0.68, -2.16);
    headPositions = [[0.58, 0.66, 2.24], [-0.58, 0.66, 2.24]];
    tailSpritePositions = [[0.58, 0.68, -2.26], [-0.58, 0.68, -2.26]];
    flamePos = [0, 0.34, -2.34];
    // wheels
    makeWheel(s, 0.36, 0.28, 0.86, 1.36, true, null, accent);
    makeWheel(s, 0.36, 0.28, -0.86, 1.36, true, null, accent);
    makeWheel(s, 0.36, drift ? 0.34 : 0.3, drift ? 0.89 : 0.87, -1.38, false, null, accent);
    makeWheel(s, 0.36, drift ? 0.34 : 0.3, drift ? -0.89 : -0.87, -1.38, false, null, accent);
    s.wheelRadius = 0.36;
  }

  // ---- emissive extras ----
  s.tailSprites = [];
  for (const p of tailSpritePositions) {
    const mat = new THREE.SpriteMaterial({ map: sh.tailTex, color: 0xff2a22, transparent: true, opacity: 0.3, depthWrite: false, blending: THREE.AdditiveBlending });
    const sp = new THREE.Sprite(mat);
    sp.position.set(p[0], p[1], p[2]);
    sp.scale.setScalar(kind === 'f1' ? 0.5 : 0.9);
    s.group.add(sp);
    s.tailSprites.push(sp);
  }
  s.headSprites = [];
  if (headPositions.length) {
    for (const p of headPositions) {
      const mat = new THREE.SpriteMaterial({ map: sh.headTex, color: 0xfff1c8, transparent: true, opacity: night ? 0.9 : 0.45, depthWrite: false, blending: THREE.AdditiveBlending });
      const sp = new THREE.Sprite(mat);
      sp.position.set(p[0], p[1], p[2]);
      sp.scale.setScalar(1.1);
      s.group.add(sp);
      s.headSprites.push(sp);
    }
    // soft pool of light on the road ahead (mostly for night)
    const poolMat = new THREE.MeshBasicMaterial({ map: sh.poolTex, color: 0xffecc2, transparent: true, opacity: night ? 0.42 : 0.16, depthWrite: false, blending: THREE.AdditiveBlending });
    const pool = new THREE.Mesh(sh.poolGeo, poolMat);
    pool.scale.set(7.5, 1, 15);
    pool.position.set(0, 0.05, 8.5);
    s.group.add(pool);
    s.headPool = pool;
  }
  // boost flame
  s.flameSprites = [];
  if (flamePos) {
    const fm = new THREE.SpriteMaterial({ map: sh.glowTex, color: 0x66d8ff, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending });
    const fl = new THREE.Sprite(fm);
    fl.position.set(flamePos[0], flamePos[1], flamePos[2]);
    fl.scale.setScalar(1.2);
    fl.visible = false;
    s.group.add(fl);
    s.flameSprites.push(fl);
    if (kind !== 'f1') {
      const fl2 = new THREE.Sprite(fm.clone());
      fl2.position.set(0.4, flamePos[1], flamePos[2]);
      fl2.scale.setScalar(0.8); fl2.visible = false; s.group.add(fl2);
      const fl3 = new THREE.Sprite(fm.clone());
      fl3.position.set(-0.4, flamePos[1], flamePos[2]);
      fl3.scale.setScalar(0.8); fl3.visible = false; s.group.add(fl3);
      s.flameSprites.push(fl2, fl3);
    }
  }

  s.braking = false;
  s.setBrake = (on) => {
    if (s.braking === on) return;
    s.braking = on;
    tailMat.color.setHex(on ? 0xff2f2f : 0x6b1014);
    for (const sp of s.tailSprites) sp.material.opacity = on ? 0.95 : 0.3;
  };
  let boostOn = false;
  s.setBoost = (on) => {
    if (boostOn === on) return;
    boostOn = on;
    for (const f of s.flameSprites) f.visible = on;
  };
  s.setDRS = (on) => {
    if (!s.drsWing) return;
    s.drsWing.rotation.x = on ? -0.62 : 0;
  };
  s.setSteer = (v) => {
    for (const w of s.wheels) if (w.isFront) w.pivot.rotation.y = v * 0.42;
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

// Free a car's own geometries/materials while keeping the shared module-level ones alive.
export function disposeCarModel(car) {
  const sh = getShared();
  const sharedMats = new Set([sh.tire, sh.rim, sh.dark, sh.glass, sh.shadowMat]);
  const sharedGeos = new Set([sh.shadowGeo, sh.poolGeo]);
  const sharedTex = new Set([sh.glowTex, sh.headTex, sh.tailTex, sh.poolTex]);
  car.group.traverse((o) => {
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
