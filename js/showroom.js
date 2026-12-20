// APEX RACING v10 — dark mirror-floor studio showroom (home / shop / tuning backdrop)
// Real .glb hero car on a reflective dark pedestal, overhead softbox reflections, crisp rim lights,
// contact shadow and a smooth sweeping orbit camera. Uses the shared WebGLRenderer (single context).
import * as THREE from '../vendor/three.module.min.js';
import { buildAnyCar, disposeCarModel, getCarEnvMap } from './car.js?v=10';
import { clamp, damp } from './util.js?v=10';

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
    // large polished dark slabs with subtle tone variation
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

function softEllipseTex() {
  return canvasTex(256, 256, (ctx, w, h) => {
    const g = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.45, 'rgba(255,255,255,0.42)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  });
}
function softShadowTex() {
  return canvasTex(256, 256, (ctx, w, h) => {
    const g = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    g.addColorStop(0, 'rgba(0,0,0,0.85)'); g.addColorStop(0.42, 'rgba(0,0,0,0.55)'); g.addColorStop(0.78, 'rgba(0,0,0,0.16)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  });
}

export function createShowroom(renderer) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x05070c);
  const envMap = getCarEnvMap();
  if (envMap) scene.environment = envMap;

  const camera = new THREE.PerspectiveCamera(36, 4 / 3, 0.05, 140);
  camera.position.set(6, 1.5, 4);

  const disposables = [];
  const track = (o) => { disposables.push(o); return o; };

  // ---------------- studio lighting ----------------
  scene.add(new THREE.HemisphereLight(0x8fa6cc, 0x0a0c12, 0.42));
  const key = new THREE.SpotLight(0xffffff, 420, 34, 0.62, 0.72, 1.7);
  key.position.set(4.2, 7.6, 4.6); key.target.position.set(0, 0.45, 0); scene.add(key); scene.add(key.target);
  const rimCyan = new THREE.SpotLight(0x35c8ff, 360, 30, 0.7, 0.8, 1.6);
  rimCyan.position.set(-5.6, 3.4, -4.4); rimCyan.target.position.set(0, 0.55, 0); scene.add(rimCyan); scene.add(rimCyan.target);
  const rimAmber = new THREE.SpotLight(0xffa63c, 300, 30, 0.75, 0.85, 1.6);
  rimAmber.position.set(5.4, 2.6, -5.2); rimAmber.target.position.set(0, 0.5, 0); scene.add(rimAmber); scene.add(rimAmber.target);
  const fill = new THREE.SpotLight(0xbcd4ff, 150, 30, 0.7, 0.9, 1.8);
  fill.position.set(-4.8, 4.4, 5.2); fill.target.position.set(0, 0.6, 0); scene.add(fill); scene.add(fill.target);
  const spotLights = [{ sp: key, base: 420 }, { sp: rimCyan, base: 360 }, { sp: rimAmber, base: 300 }, { sp: fill, base: 150 }];

  // ---------------- dark studio architecture ----------------
  // dark void floor catch plane below the mirror car reflection
  const voidMat = track(new THREE.MeshBasicMaterial({ color: 0x030409 }));
  const voidPlane = new THREE.Mesh(track(new THREE.PlaneGeometry(60, 60)), voidMat);
  voidPlane.rotation.x = -Math.PI / 2; voidPlane.position.y = -3.4; scene.add(voidPlane);

  // floor: dark glass/mirror slab (semi-transparent so the mirrored reflection shows through)
  const floorMat = track(new THREE.MeshPhysicalMaterial({
    map: track(floorTex()), color: 0x1a2230, roughness: 0.12, metalness: 0.9,
    transparent: true, opacity: 0.52, envMap: envMap || null, envMapIntensity: 1.05,
  }));
  const floor = new THREE.Mesh(track(new THREE.PlaneGeometry(36, 36)), floorMat);
  floor.rotation.x = -Math.PI / 2; floor.position.y = 0.012; floor.renderOrder = 2; scene.add(floor);

  // dark curved cyclorama wall (deep navy-black, no bright daylight box)
  const cyMat = track(new THREE.MeshBasicMaterial({ color: 0x070a12, side: THREE.BackSide }));
  const cyGeo = new THREE.CylinderGeometry(16, 16, 14, 48, 1, true);
  const cy = new THREE.Mesh(cyGeo, cyMat); cy.position.y = 5; scene.add(cy);
  // subtle horizon light band around the room
  const bandTex = track(canvasTex(1024, 64, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, 'rgba(60,120,180,0)'); g.addColorStop(0.48, 'rgba(70,150,220,0.55)'); g.addColorStop(0.52, 'rgba(255,170,80,0.35)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  }));
  const bandMat = track(new THREE.MeshBasicMaterial({ map: bandTex, transparent: true, opacity: 0.55, side: THREE.BackSide, depthWrite: false }));
  const band = new THREE.Mesh(track(new THREE.CylinderGeometry(15.6, 15.6, 2.6, 48, 1, true)), bandMat);
  band.position.y = 2.2; scene.add(band);

  // overhead softbox panels (visible fixtures + glow)
  const sbTex = track(softboxTex());
  const sbMat = track(new THREE.MeshBasicMaterial({ map: sbTex, toneMapped: false }));
  for (const [x, z, w, d, rot] of [[0, 0, 5.6, 2.0, 0], [-4.6, -3.2, 4.4, 1.7, 0.5], [4.8, -2.6, 4.4, 1.7, -0.5], [0, 4.6, 5.0, 1.6, 0]]) {
    const sb = new THREE.Mesh(track(new THREE.BoxGeometry(w, 0.08, d)), sbMat);
    sb.position.set(x, 6.4, z); sb.rotation.y = rot; scene.add(sb);
  }
  // slim rim light strips near the floor back
  const stripC = track(new THREE.MeshBasicMaterial({ color: 0x2ad8ff }));
  const stripA = track(new THREE.MeshBasicMaterial({ color: 0xffa63c }));
  const rs1 = new THREE.Mesh(track(new THREE.BoxGeometry(9.5, 0.07, 0.07)), stripC); rs1.position.set(-3.5, 0.16, -7.4); rs1.rotation.y = 0.5; scene.add(rs1);
  const rs2 = new THREE.Mesh(track(new THREE.BoxGeometry(9.5, 0.07, 0.07)), stripA); rs2.position.set(3.5, 0.16, -7.4); rs2.rotation.y = -0.5; scene.add(rs2);

  // glowing pedestal ring under the car
  const ringMat = track(new THREE.MeshBasicMaterial({ color: 0x6fdcff, transparent: true, opacity: 0.55 }));
  const ring = new THREE.Mesh(track(new THREE.TorusGeometry(3.35, 0.016, 8, 120)), ringMat);
  ring.rotation.x = Math.PI / 2; ring.position.y = 0.026; ring.renderOrder = 3; scene.add(ring);
  const ring2Mat = track(new THREE.MeshBasicMaterial({ color: 0xffb14a, transparent: true, opacity: 0.35 }));
  const ring2 = new THREE.Mesh(track(new THREE.TorusGeometry(4.1, 0.012, 8, 120)), ring2Mat);
  ring2.rotation.x = Math.PI / 2; ring2.position.y = 0.02; ring2.renderOrder = 3; scene.add(ring2);

  // soft additive sheen + contact shadow above the floor
  const sheenMat = track(new THREE.MeshBasicMaterial({ map: track(softEllipseTex()), color: 0x7fc4ff, transparent: true, opacity: 0.12, depthWrite: false, blending: THREE.AdditiveBlending }));
  const sheen = new THREE.Mesh(track(new THREE.PlaneGeometry(7.4, 9.4)), sheenMat);
  sheen.rotation.x = -Math.PI / 2; sheen.position.y = 0.018; sheen.renderOrder = 3; scene.add(sheen);
  const carShadowMat = track(new THREE.MeshBasicMaterial({ map: track(softShadowTex()), transparent: true, opacity: 0.85, depthWrite: false }));
  const carShadow = new THREE.Mesh(track(new THREE.PlaneGeometry(3.6, 6.4)), carShadowMat);
  carShadow.rotation.x = -Math.PI / 2; carShadow.position.y = 0.022; carShadow.renderOrder = 3; scene.add(carShadow);
  // reflection stays crisp: draw mirror before the glass floor overlay

  // ---------------- car instance + mirror reflection ----------------
  const CAR_Y = 0.02;
  let car = null, carId = null, carAppearance = null, carZoom = 1;
  let mirrorWrap = null, mirrorClone = null, mirrorMats = [];
  let swap = null, swapOut = null, pulse = 0;
  const SLIDE_OUT_DUR = 0.16, SLIDE_IN_DUR = 0.26;
  const fadedMats = [];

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
    // clone the displayed car; share cached GLB geometries/textures, clone materials as dark translucent glass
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
          mm.opacity = Math.min(0.62, (m.transparent ? m.opacity : 0.62) * 0.72 + 0.24);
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
    // hide the ground blob shadow inside the reflection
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
      // shadow follows footprint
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

  function buildAndPlace(appearance, enter, dir = 1, dur = SLIDE_IN_DUR) {
    carId = appearance.carId;
    carAppearance = { ...appearance };
    carZoom = appearance.kind === 'f1' ? 1.15 : 1.0;
    const built = buildAnyCar(appearance, {
      studio: true, roadPool: false, night: false,
      onReady: () => { if (car === built) { buildMirror(car); syncMirror(); } },
    });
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
    buildMirror(car);
    syncMirror();
  }

  function setCar(appearance, opts = {}) {
    if (!appearance) return;
    if (!swap && car && carId === appearance.carId && !opts.force) {
      const prev = carAppearance || {};
      const geomSame = prev.kind === appearance.kind && prev.neonId === appearance.neonId;
      if (geomSame) { updateAppearance(appearance); return; }
    }
    const dir = opts.dir || 1;
    const wantAnimate = !!opts.animate && dir !== 0;
    if (swap) {
      disposeStage();
      buildAndPlace(appearance, wantAnimate, dir, SLIDE_IN_DUR * 0.85);
      return;
    }
    if (car && wantAnimate) {
      swapOut = car; car = null;
      disposeMirror();
      swapOut.group.userData.basePos = swapOut.group.position.clone();
      swapOut.group.userData.baseScale = swapOut.group.scale.clone();
      swapOut.group.userData.baseRotX = swapOut.group.rotation.x;
      fadeCar(swapOut, 1);
      swap = { phase: 'out', t: 0, dir, outDur: opts.outDur || SLIDE_OUT_DUR, inDur: opts.inDur || SLIDE_IN_DUR, appearance: { ...appearance } };
      pulse = 1;
      return;
    }
    disposeStage();
    buildAndPlace(appearance, false);
  }

  // fast-path live preview updates (paint / wheel colour / neon / accent)
  function updateAppearance(appearance) {
    if (!car || !appearance) return;
    const prev = carAppearance || {};
    carAppearance = { ...carAppearance, ...appearance };
    if (car.isGLB) {
      if (car.applyAppearance) car.applyAppearance(appearance);
    } else {
      if (appearance.color !== prev.color) car.bodyMat.color.setHex(appearance.color);
      if (appearance.accent !== prev.accent) car.accentMat.color.setHex(appearance.accent);
      if (appearance.wheelColor !== prev.wheelColor) {
        if (car.rimMat) car.rimMat.color.setHex(appearance.wheelColor);
        else car.rimMat = car.sh.rimMat;
      }
      if (appearance.neon !== prev.neon) {
        if (car.neonGroup) {
          if (appearance.neon) { car.neonGroup.visible = true; for (const m of car.neonMats) m.color.setHex(appearance.neon); }
          else car.neonGroup.visible = false;
        }
      }
    }
    // sync mirror colours
    if (mirrorMats.length) {
      for (const { orig, mir } of mirrorMats) {
        if (orig.color && mir.color) mir.color.copy(orig.color);
        if (orig.emissive && mir.emissive) mir.emissive.copy(orig.emissive);
      }
    }
  }

  // ---------------- cinematic orbit camera ----------------
  const ORBIT = { mid: 1.55, amp: 0.82, min: 0.55, max: 2.55, period: 17, lookY: 0.62 };
  let time = 0, theta = ORBIT.mid, camH = 1.45;
  let dragging = false, manual = false;
  let manualTheta = ORBIT.mid, manualH = 1.48, returnBlend = 0;
  let lastTouch = -99;
  const wallNow = () => (typeof performance !== 'undefined' ? performance.now() : Date.now()) / 1000;
  let dragX = 0, dragY = 0, dragT = -1, manualVel = 0;
  const DRAG_SENS = 0.075, DRAG_BASE = 0.55, MAX_VEL = 1.7, VEL_DECAY = 3.4;
  const THETA_MIN = ORBIT.min - 0.35, THETA_MAX = ORBIT.max + 0.35;
  let baseR = 7.0, viewW = 1024, viewH = 768, shiftY = 0, shiftXPx = 0, spinAngle = 0;
  const lookTarget = new THREE.Vector3(0, ORBIT.lookY, 0);

  const w = (Math.PI * 2) / ORBIT.period;
  const autoTheta = (t) => ORBIT.mid + ORBIT.amp * Math.sin(t * w);
  const autoH = (t) => 1.38 + 0.24 * Math.sin(t * w * 2 + 0.7) + 0.08 * Math.sin(t * w + 1.9);
  const autoR = (t) => baseR * carZoom * (1 + 0.03 * Math.cos(t * w * 1.5 + 0.4));

  function applyCamera() {
    const zoomOut = 1 + (Math.abs(shiftXPx) / Math.max(1, viewW)) * 0.95;
    const R = autoR(time) * zoomOut;
    camera.position.set(Math.sin(theta) * R, camH, Math.cos(theta) * R);
    lookTarget.set(0, ORBIT.lookY, 0);
    camera.lookAt(lookTarget);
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
    const aT = autoTheta(time), aH = autoH(time);
    if (manual) {
      const idleWall = wallNow() - lastTouch;
      if (!dragging && idleWall > 2.5) {
        returnBlend = Math.min(1, returnBlend + dt / 0.9);
        const k = returnBlend * returnBlend * (3 - 2 * returnBlend);
        theta = manualTheta + (aT - manualTheta) * k;
        camH = manualH + (aH - manualH) * k;
        manualVel = 0;
        if (returnBlend >= 1) { manual = false; returnBlend = 0; }
      } else {
        if (!dragging && Math.abs(manualVel) > 0.0004) {
          manualTheta = clamp(manualTheta + manualVel * dt, THETA_MIN, THETA_MAX);
          manualVel *= Math.exp(-VEL_DECAY * dt);
        }
        theta = manualTheta; camH = manualH;
      }
    } else { theta = aT; camH = aH; }
    theta = clamp(theta, THETA_MIN, THETA_MAX);
    camH = clamp(camH, 0.95, 2.9);
    applyCamera();

    if (swap) {
      swap.t += dt;
      if (swap.phase === 'out') {
        if (!swapOut) {
          const app = swap.appearance, d = swap.dir, dur = swap.inDur;
          swap = null;
          buildAndPlace(app, true, d, dur);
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
            const app = swap.appearance, d = swap.dir, dur = swap.inDur;
            swap = null;
            buildAndPlace(app, true, d, dur);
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
  }

  function dragStart(x, y) { dragging = true; manual = true; returnBlend = 0; manualVel = 0; dragT = -1; manualTheta = theta; manualH = camH; dragX = x; dragY = y; lastTouch = wallNow(); }
  function dragMove(x, y) {
    if (!dragging) return;
    const now = wallNow();
    const dx = x - dragX, dy = y - dragY;
    dragX = x; dragY = y;
    const curR = Math.max(baseR * 0.8, 5);
    const dTheta = -dx * (2.2 / curR) * 0.42 * DRAG_SENS * DRAG_BASE;
    manualTheta = clamp(manualTheta + dTheta, THETA_MIN, THETA_MAX);
    manualH = clamp(manualH + dy * 0.0045 * 0.55, 1.0, 2.7);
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
    manualTheta = clamp(manualTheta - (Number(delta) || 0) * 0.0007, THETA_MIN, THETA_MAX);
    manualVel = 0; theta = manualTheta; camH = manualH; lastTouch = wallNow(); applyCamera();
  }

  function render() { renderer.render(scene, camera); }

  function getState() {
    return {
      theta: Math.round(theta * 1000) / 1000, autoTheta: Math.round(autoTheta(time) * 1000) / 1000,
      manual, dragging,
      swap: swap ? Math.round(Math.min(1, swap.t / (swap.phase === 'out' ? swap.outDur : swap.inDur)) * 100) / 100 : null,
      swapDir: swap ? swap.dir : 0, swapPhase: swap ? swap.phase : null,
      stageCars: (car ? 1 : 0) + (swapOut ? 1 : 0),
      velocity: Math.round(manualVel * 1000) / 1000,
      idle: Math.round((wallNow() - lastTouch) * 100) / 100,
      height: Math.round(camH * 1000) / 1000,
      carId, kind: car ? car.kind : null, isGLB: !!(car && car.isGLB), modelReady: !!(car && car.isGLB && car.ready), modelKey: car && car.modelKey || null,
      bodyHex: car ? '#' + car.bodyMat.color.getHexString() : null,
      wheelHex: car && car.rimMat ? '#' + car.rimMat.color.getHexString() : null,
      spoiler: car ? car.spoiler : null, wheelStyle: car ? car.wheelStyle : null, exhaust: car ? car.exhaust : null,
      tier: car ? (car.tier | 0) : null, bodyKit: car ? car.bodyKit : null,
      neonOn: !!(car && car.neonGroup && car.neonGroup.visible),
      mirror: !!mirrorClone,
      wheels: car ? (car.wheels || []).length : 0, frontWheels: car ? (car.wheels || []).filter((w) => w.isFront).length : 0, rigged: !!(car && car.wheels && car.wheels.length), hasSteer: !!(car && car.setSteer), carY: car ? Math.round(car.group.position.y * 1000) / 1000 : null, size: car && car.size ? car.size.map((n) => Math.round(n * 100) / 100) : null, modelGroupMinY: car && car.modelGroup ? Math.round(new THREE.Box3().setFromObject(car.modelGroup).min.y * 1000) / 1000 : null,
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
  return { scene, camera, setCar, updateAppearance, update, render, resize, setViewShift, dragStart, dragMove, dragEnd, dragWheel, getState, dispose };
}
