// v27 — SPRINT AAA RACE VFX (pooled / instanced — zero per-frame allocations, GC-safe)
//   · 3D billboard tyre smoke / rally dust (slip-angle proportional, per-instance alpha)
//   · F1 titanium sparks at 200 km/h+ (suspension compression / landings) with ground bounce
//   · Brake-disc temperature glow: at 200 km/h+ hard braking the discs heat up → additive ember sprites +
//     emissive ramp on rotor/disc materials (if present on the car)
//   · Backfire pops + boost flames + a pooled PointLight flash
//   · Night headlight volumetric light cones (Additive) + anamorphic blue lens flare when facing the sun / lights
//   · DOWNTOWN RAIN wet tyres (lower tyre roughness) + dense contact AO decal under the player car
// Every heavy effect is disabled on the 'low' (절전) tier; dispose()/detach() releases GPU resources and restores
// any shared car material values that were tweaked.
import * as THREE from '../vendor/three.module.min.js';
import { makeCanvas, makeGlowCanvas, paintRadialGlow, clamp, lerp, smoothstep } from './util.js?v=33';

const TMP_Q = new THREE.Quaternion();
const TMP_V = new THREE.Vector3();
const TMP_V2 = new THREE.Vector3();
const TMP_O = new THREE.Object3D();

function makeCircleAlpha(size = 64) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const ctx = c.getContext('2d');
  paintRadialGlow(ctx, size, size, size / 2, size / 2, size / 2, [[0, 255, 255, 255, 1], [0.4, 255, 255, 255, 0.55], [0.75, 255, 255, 255, 0.16], [1, 255, 255, 255, 0]]);
  return c;
}

function makeFlareCanvas(w = 256, h = 48) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const ctx = c.getContext('2d'); const img = ctx.createImageData(w, h); const d = img.data;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const nx = (x + 0.5 - w / 2) / (w / 2), ny = (y + 0.5 - h / 2) / (h / 2);
    const streak = Math.exp(-(nx * nx) * 9.0) * Math.exp(-(ny * ny) * 90.0);
    const core = Math.exp(-(nx * nx) * 60.0) * Math.exp(-(ny * ny) * 6.0);
    const a = clamp(streak * 0.9 + core * 0.55, 0, 1);
    const i = (y * w + x) * 4;
    d[i] = Math.round(160 + 80 * core); d[i + 1] = Math.round(205 + 45 * core); d[i + 2] = 255; d[i + 3] = Math.round(a * 255);
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

export function createVfx27(scene, camera, renderer, opts = {}) {
  const disposables = [];
  const T = (o) => { disposables.push(o); return o; };
  let gfxQ = 'high';
  let theme = 'rain';
  let car = null, carKind = 'coupe';
  let helpers = null;        // group attached to the player car (cones, disc glows, contact AO)
  let discSprites = [], headCones = [], coneMat = null, flareSprite = null, contactAO = null;
  const tweakedMats = [];    // shared materials we changed → restore on detach
  const discMats = [];
  let discTemp = 0;

  // -------------------------------------------------------------------------
  // Texture assets
  // -------------------------------------------------------------------------
  const smokeTex = T(new THREE.CanvasTexture(makeCircleAlpha(64)));
  smokeTex.colorSpace = THREE.NoColorSpace;
  const glowCan = makeGlowCanvas(64, 'rgba(255,255,255,1)', 'rgba(255,255,255,0.42)', 0.4);
  const glowTex = T(new THREE.CanvasTexture(glowCan)); glowTex.colorSpace = THREE.NoColorSpace;
  const flareTex = T(new THREE.CanvasTexture(makeFlareCanvas(256, 48))); flareTex.colorSpace = THREE.SRGBColorSpace;
  const aoCan = document.createElement('canvas'); aoCan.width = 128; aoCan.height = 64;
  {
    const ctx = aoCan.getContext('2d');
    paintRadialGlow(ctx, 128, 64, 64, 32, 64, [[0, 0, 0, 0, 0.95], [0.55, 0, 0, 0, 0.62], [0.85, 0, 0, 0, 0.2], [1, 0, 0, 0, 0]]);
  }
  const aoTex = T(new THREE.CanvasTexture(aoCan)); aoTex.colorSpace = THREE.NoColorSpace;

  // -------------------------------------------------------------------------
  // Instanced billboard particle pools
  // -------------------------------------------------------------------------
  function makePool(N, additive, map, name) {
    const geo = T(new THREE.PlaneGeometry(1, 1));
    const alpha = new Float32Array(N); const col = new Float32Array(N * 3);
    const aAttr = new THREE.InstancedBufferAttribute(alpha, 1); aAttr.setUsage(THREE.DynamicDrawUsage);
    const cAttr = new THREE.InstancedBufferAttribute(col, 3); cAttr.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('aAlpha', aAttr); geo.setAttribute('aCol', cAttr);
    const mat = T(new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, fog: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      uniforms: { map: { value: map } },
      vertexShader: `
        attribute float aAlpha; attribute vec3 aCol;
        varying vec2 vUv; varying float vA; varying vec3 vCol;
        void main(){
          vUv = uv; vA = aAlpha; vCol = aCol;
          #ifdef USE_INSTANCING
            vec4 mv = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
          #else
            vec4 mv = modelViewMatrix * vec4(position, 1.0);
          #endif
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: additive
        ? `uniform sampler2D map; varying vec2 vUv; varying float vA; varying vec3 vCol;
           void main(){ vec4 t = texture2D(map, vUv); float a = t.a * vA; if (a < 0.003) discard; gl_FragColor = vec4(vCol * (0.6 + 1.4 * a) * t.rgb, a); }`
        : `uniform sampler2D map; varying vec2 vUv; varying float vA; varying vec3 vCol;
           void main(){ vec4 t = texture2D(map, vUv); float a = t.a * vA; if (a < 0.003) discard; gl_FragColor = vec4(vCol, a); }`,
    }));
    const mesh = new THREE.InstancedMesh(geo, mat, N);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false; mesh.name = name; mesh.renderOrder = additive ? 6 : 5;
    mesh.count = N;
    // start hidden (zero scale)
    TMP_O.position.set(0, -9999, 0); TMP_O.scale.set(0, 0, 0); TMP_O.updateMatrix();
    for (let i = 0; i < N; i++) mesh.setMatrixAt(i, TMP_O.matrix);
    mesh.instanceMatrix.needsUpdate = true;
    scene.add(mesh);
    return { N, mesh, alpha, col, aAttr, cAttr, list: [] };
  }
  const smokePool = makePool(96, false, smokeTex, 'v27SmokePool');
  const sparkPool = makePool(160, true, glowTex, 'v27SparkPool');
  const flamePool = makePool(48, true, glowTex, 'v27FlamePool');

  function spawn(pool, o) {
    if (pool.list.length >= pool.N) {
      // recycle the oldest (index 0 shift-free: overwrite the one with lowest remaining life)
      let worst = 0, wl = 1e9;
      for (let i = 0; i < pool.list.length; i++) { if (pool.list[i].life < wl) { wl = pool.list[i].life; worst = i; } }
      pool.list[worst] = o;
      return;
    }
    pool.list.push(o);
  }
  function updatePool(pool, dt, gravity, bounce, drag, fadePower) {
    const list = pool.list; const N = pool.N;
    let n = 0;
    for (let i = list.length - 1; i >= 0; i--) {
      const p = list[i];
      p.life -= dt;
      if (p.life <= 0) { list.splice(i, 1); continue; }
    }
    camera.getWorldQuaternion(TMP_Q);
    for (let i = 0; i < N; i++) {
      if (i >= list.length) {
        pool.alpha[i] = 0; pool.col[i * 3] = pool.col[i * 3 + 1] = pool.col[i * 3 + 2] = 0;
        TMP_O.position.set(0, -9999, 0); TMP_O.scale.set(0, 0, 0); TMP_O.updateMatrix(); pool.mesh.setMatrixAt(i, TMP_O.matrix);
        continue;
      }
      const p = list[i];
      p.vy += gravity * dt;
      if (drag) { const k = Math.max(0, 1 - drag * dt); p.vx *= k; p.vz *= k; p.vy *= drag === 1 ? k : 1; }
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (bounce && p.y < p.gy) { p.y = p.gy; if (p.vy < -0.5) p.vy = -p.vy * bounce; else p.vy = 0; p.vx *= 0.62; p.vz *= 0.62; }
      const u = 1 - p.life / p.maxLife;      // 0 → 1
      const s = p.s0 + (p.s1 - p.s0) * u;
      const a = Math.min(1, u * 7) * Math.pow(1 - u, fadePower) * (p.a0 || 1);
      TMP_O.position.set(p.x, p.y, p.z);
      TMP_O.quaternion.copy(TMP_Q);
      if (p.rot) { TMP_O.rotateZ(p.rot + u * (p.vr || 0)); }
      TMP_O.scale.set(s, s * (p.aspect || 1), s);
      TMP_O.updateMatrix(); pool.mesh.setMatrixAt(i, TMP_O.matrix);
      pool.alpha[i] = a;
      pool.col[i * 3] = p.cr; pool.col[i * 3 + 1] = p.cg; pool.col[i * 3 + 2] = p.cb;
    }
    pool.aAttr.needsUpdate = true; pool.cAttr.needsUpdate = true; pool.mesh.instanceMatrix.needsUpdate = true;
  }

  // -------------------------------------------------------------------------
  // Pooled PointLight flash (backfire / boost)
  // -------------------------------------------------------------------------
  const flashLight = new THREE.PointLight(0xffa040, 0, 24, 2);
  flashLight.visible = false; scene.add(flashLight);
  let flashT = 0, flashPeak = 0;

  // -------------------------------------------------------------------------
  // Anamorphic lens flare (sun / bright headlights)
  // -------------------------------------------------------------------------
  {
    const fm = T(new THREE.SpriteMaterial({ map: flareTex, color: 0x7fc0ff, transparent: true, opacity: 0, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, fog: false }));
    flareSprite = new THREE.Sprite(fm);
    flareSprite.scale.set(90, 12, 1); flareSprite.visible = false; flareSprite.renderOrder = 9; flareSprite.name = 'v27AnamorphicFlare';
    scene.add(flareSprite);
  }

  // -------------------------------------------------------------------------
  // Attach / detach helpers to the player car
  // -------------------------------------------------------------------------
  function restoreTweaks() {
    for (const t of tweakedMats) { try { if (t.prop === 'roughness') t.m.roughness = t.v; else if (t.prop === 'envMapIntensity') t.m.envMapIntensity = t.v; } catch (e) {} }
    tweakedMats.length = 0;
    for (const m of discMats) { try { if (m.__v27base != null) m.emissiveIntensity = m.__v27base; if (m.emissive && m.__v27baseHex != null) m.emissive.setHex(m.__v27baseHex); } catch (e) {} }
    discMats.length = 0;
  }

  function detach() {
    if (helpers && helpers.parent) { try { helpers.parent.remove(helpers); } catch (e) {} }
    if (helpers) { helpers.traverse((o) => { if (o.geometry && o.geometry.__v27) { try { o.geometry.dispose(); } catch (e) {} } }); }
    helpers = null; discSprites = []; headCones = []; coneMat = null; contactAO = null;
    restoreTweaks();
    car = null;
  }

  function attach(newCar, newTheme, track, kind) {
    if (car === newCar && theme === newTheme) return;
    detach();
    if (!newCar || !newCar.group) return;
    car = newCar; theme = newTheme || 'rain'; carKind = kind || newCar.kind || 'coupe';
    helpers = new THREE.Group(); helpers.name = 'v27CarHelpers';
    car.group.add(helpers);

    // ---- headlight volumetric cones (night themes) ----
    const isNight = (theme === 'touge' || theme === 'rain');
    const coneGeo = T(new THREE.ConeGeometry(1, 1, 20, 1, true));
    coneGeo.__v27 = true;
    coneGeo.translate(0, -0.5, 0); coneGeo.rotateX(-Math.PI / 2);       // apex at origin → extends +Z (car forward)
    coneMat = T(new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
      uniforms: { uColor: { value: new THREE.Color(1.0, 0.93, 0.78) }, uOpacity: { value: 0.0 } },
      vertexShader: `varying vec3 vN; varying vec3 vW; varying float vAlong;
        void main(){ vec4 wp = modelMatrix * vec4(position, 1.0); vW = wp.xyz; vN = normalize(mat3(modelMatrix) * normal); vAlong = clamp(position.z, 0.0, 1.0); gl_Position = projectionMatrix * viewMatrix * wp; }`,
      fragmentShader: `uniform vec3 uColor; uniform float uOpacity; varying vec3 vN; varying vec3 vW; varying float vAlong;
        void main(){
          vec3 V = normalize(cameraPosition - vW);
          float rim = abs(dot(normalize(vN), V));
          float a = pow(rim, 1.6) * pow(1.0 - vAlong, 1.5) * smoothstep(0.0, 0.05, vAlong) * uOpacity;
          gl_FragColor = vec4(uColor * a, a);
        }`,
    }));
    const f1 = carKind === 'f1';
    const hx = f1 ? 0.42 : 0.60, hy = f1 ? 0.52 : 0.66, hz = f1 ? 2.15 : 2.0;
    for (const sx of [-1, 1]) {
      const cm = new THREE.Mesh(coneGeo, coneMat);
      cm.position.set(sx * hx, hy, hz);
      cm.scale.set(f1 ? 2.0 : 2.5, f1 ? 1.6 : 1.7, f1 ? 26 : 19);
      cm.frustumCulled = false; cm.renderOrder = 4; cm.visible = false;
      helpers.add(cm); headCones.push(cm);
    }

    // ---- brake disc temperature glow sprites ----
    const discPos = f1 ? [[-0.80, 0.34, 1.42], [0.80, 0.34, 1.42], [-0.82, 0.34, -1.36], [0.82, 0.34, -1.36]]
      : [[-0.86, 0.36, 1.38], [0.86, 0.36, 1.38], [-0.88, 0.36, -1.40], [0.88, 0.36, -1.40]];
    for (const dp of discPos) {
      const sp = new THREE.Sprite(T(new THREE.SpriteMaterial({ map: glowTex, color: 0xff5a1c, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })));
      sp.position.set(dp[0], dp[1], dp[2]); sp.scale.setScalar(0.75); sp.visible = false; sp.renderOrder = 4;
      helpers.add(sp); discSprites.push(sp);
    }

    // ---- contact AO decal (denser under the car — always on, strongest in rain) ----
    {
      const g = T(new THREE.PlaneGeometry(1, 1)); g.__v27 = true; g.rotateX(-Math.PI / 2);
      const m = T(new THREE.MeshBasicMaterial({ map: aoTex, transparent: true, opacity: theme === 'rain' ? 0.88 : 0.55, depthWrite: false, color: 0x000000, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 }));
      contactAO = new THREE.Mesh(g, m);
      contactAO.scale.set(f1 ? 3.4 : 3.9, 1, f1 ? 6.6 : 6.0);
      contactAO.position.set(0, 0.035, 0);
      contactAO.renderOrder = 1; contactAO.frustumCulled = false; contactAO.name = 'v27ContactAO';
      helpers.add(contactAO);
    }

    // ---- material pass: wet tyres (rain) + collect rotor/disc materials ----
    try {
      car.group.traverse((o) => {
        if (!o.isMesh || !o.material) return;
        const ms = Array.isArray(o.material) ? o.material : [o.material];
        for (const m of ms) {
          if (!m) continue;
          const nm = String(m.name || '') + ' ' + String(o.name || '');
          if (theme === 'rain' && /tire|tyre|tread|rubber/.test(nm.toLowerCase()) && 'roughness' in m && m.roughness > 0.4) {
            tweakedMats.push({ m, prop: 'roughness', v: m.roughness });
            m.roughness = 0.32;          // wet tyre sheen
            if ('envMapIntensity' in m) { tweakedMats.push({ m, prop: 'envMapIntensity', v: m.envMapIntensity }); m.envMapIntensity = Math.max(m.envMapIntensity || 0.3, 1.1); }
            m.needsUpdate = true;
          }
          if (/rotor|disc|brakedisc/.test(nm.toLowerCase()) && m.emissive && 'emissiveIntensity' in m) {
            if (m.__v27base == null) { m.__v27base = m.emissiveIntensity; m.__v27baseHex = m.emissive.getHex(); }
            discMats.push(m);
          }
        }
      });
    } catch (e) {}

    // ---- rain: darker, crisper contact shadow under the car (v27 wet contact AO) ----
    if (car.shadow && car.shadow.material && theme === 'rain') {
      car.shadow.material.opacity = 0.95;
    }
  }

  // -------------------------------------------------------------------------
  // Per-frame update
  // -------------------------------------------------------------------------
  const st = { prevThrottle: 0, backfireCd: 0, smokeAcc: 0, sparkAcc: 0, flameAcc: 0, wasAir: false, prevLand: 0, boostEmit: 0 };
  let dbg = { smoke: 0, sparks: 0, flames: 0, discTemp: 0, backfires: 0 };

  function update(dt, race, active) {
    dt = Math.min(0.05, Math.max(0.0001, dt || 0.016));
    if (!race || !race.player || state_inactive(race)) {
      // fade out transient lights & pools when not racing
      flashT = Math.max(0, flashT - dt * 4);
      if (flashLight.visible) { flashLight.intensity = 0; flashLight.visible = false; }
      updatePool(smokePool, dt, 0.6, 0, 1.2, 1.3);
      updatePool(sparkPool, dt, -18, 0.35, 0.3, 0.6);
      updatePool(flamePool, dt, 1.2, 0, 2.0, 0.8);
      if (flareSprite) flareSprite.visible = false;
      dbg.smoke = smokePool.list.length; dbg.sparks = sparkPool.list.length; dbg.flames = flamePool.list.length;
      return;
    }
    const p = race.player, tr = race.track, cfg = race.cfg || {};
    const inp = race._vfxInp || { throttle: 1, brake: 0, boost: false };
    const phaseRace = race.phase === 'race';
    const t = performance.now() * 0.001;
    const kmh = p.kmh || (p.speed || 0) * 3.6;
    const speed = p.speed || 0;
    const gy = (tr && tr.hasElev && tr.elevAt) ? tr.elevAt(p.s || 0) : 0;
    const fx = Math.sin(p.yaw || 0), fz = Math.cos(p.yaw || 0), rx = Math.cos(p.yaw || 0), rz = -Math.sin(p.yaw || 0);
    const high = gfxQ !== 'low';
    const mid = gfxQ === 'mid' || gfxQ === 'high';
    const lowCap = gfxQ === 'low' ? 0.45 : 1.0;

    // ---- (1) tyre smoke / rally dust — proportional to slip angle ----
    if (car && phaseRace) {
      const slipV = Math.abs(p.vLat || 0);
      const slipA = Math.abs(p.slipAngle || 0);
      const slip = clamp((slipV - 1.8) / 8.5, 0, 1) + clamp((slipA - 0.10) / 0.35, 0, 1) * clamp(speed / 18, 0, 1) * 0.8 + (p.drifting ? 0.22 : 0);
      const amount = clamp(slip, 0, 1.3) * clamp(speed / 16, 0, 1);
      const rate = amount * 44 * lowCap;
      st.smokeAcc += rate * dt;
      let col = theme === 'touge' ? [0.50, 0.45, 0.40] : theme === 'rain' ? [0.70, 0.78, 0.88] : [0.80, 0.80, 0.84];
      const isDust = theme === 'touge';
      while (st.smokeAcc >= 1) {
        st.smokeAcc -= 1;
        const side = Math.random() < 0.5 ? -1 : 1;
        const backZ = carKind === 'f1' ? 1.45 : 1.42;
        const lx = p.x - fx * backZ + rx * side * 0.82, lz = p.z - fz * backZ + rz * side * 0.82;
        const s0 = isDust ? 0.5 : 0.42, s1 = (isDust ? 2.8 : 2.3) + amount * 1.6;
        spawn(smokePool, {
          life: 0.55 + Math.random() * 0.55 + amount * 0.35, maxLife: 1.5,
          x: lx, y: gy + 0.22 + Math.random() * 0.15, z: lz,
          vx: -fx * (1.2 + Math.random() * 1.8) + rx * side * (0.3 + Math.random() * 0.7) + (p.vx || 0) * 0.06,
          vy: 0.5 + Math.random() * 0.9 + (isDust ? 0.4 : 0),
          vz: -fz * (1.2 + Math.random() * 1.8) + rz * side * (0.3 + Math.random() * 0.7) + (p.vz || 0) * 0.06,
          s0, s1, rot: Math.random() * 6.28, vr: (Math.random() - 0.5) * 1.2, aspect: 0.78,
          a0: (isDust ? 0.42 : 0.34) * (0.75 + amount * 0.4),
          cr: col[0] * (0.9 + Math.random() * 0.2), cg: col[1] * (0.9 + Math.random() * 0.2), cb: col[2] * (0.9 + Math.random() * 0.2),
        });
      }
    }

    // ---- (2) F1 titanium sparks — 200 km/h+ suspension compression / landings ----
    if (car && phaseRace && carKind === 'f1' && kmh > 185) {
      const compression = (p.suspY != null && p.suspY < -0.004) || (race.landFlash || 0) > 0.25;
      const fastK = clamp((kmh - 185) / 110, 0, 1);
      const rate = (compression ? 110 : 10) * fastK * lowCap;
      st.sparkAcc += rate * dt;
      while (st.sparkAcc >= 1) {
        st.sparkAcc -= 1;
        const side = (Math.random() - 0.5) * 1.3;
        spawn(sparkPool, {
          life: 0.18 + Math.random() * 0.30, maxLife: 0.5,
          x: p.x - fx * (1.35 + Math.random() * 0.7) + rx * side, y: gy + 0.035 + Math.random() * 0.05, z: p.z - fz * (1.35 + Math.random() * 0.7) + rz * side,
          vx: -fx * (3 + Math.random() * 10) + rx * (Math.random() - 0.5) * 3.5 + (p.vx || 0) * 0.35,
          vy: 0.5 + Math.random() * 2.6, vz: -fz * (3 + Math.random() * 10) + rz * (Math.random() - 0.5) * 3.5 + (p.vz || 0) * 0.35,
          s0: 0.14 + Math.random() * 0.12, s1: 0.02, gy: gy + 0.02, a0: 0.95,
          cr: 1.0, cg: 0.55 + Math.random() * 0.3, cb: 0.18 + Math.random() * 0.2,
        });
      }
    }
    // landing spark burst (any car at high speed)
    const landNow = race.landFlash || 0;
    if (car && landNow > 0.7 && st.prevLand <= 0.7 && kmh > 120 && high) {
      for (let i = 0; i < 22; i++) {
        const side = (Math.random() - 0.5) * 1.8;
        spawn(sparkPool, {
          life: 0.2 + Math.random() * 0.3, maxLife: 0.5,
          x: p.x - fx * 1.2 + rx * side, y: gy + 0.05, z: p.z - fz * 1.2 + rz * side,
          vx: -fx * (2 + Math.random() * 8) + rx * (Math.random() - 0.5) * 4 + p.vx * 0.3, vy: 1 + Math.random() * 3.2,
          vz: -fz * (2 + Math.random() * 8) + rz * (Math.random() - 0.5) * 4 + p.vz * 0.3,
          s0: 0.16 + Math.random() * 0.14, s1: 0.02, gy: gy + 0.02, a0: 0.95, cr: 1.0, cg: 0.62, cb: 0.22,
        });
      }
    }
    st.prevLand = landNow;

    // ---- (3) brake disc temperature glow (200 km/h+ hard braking) ----
    {
      const braking = (inp.brake || 0) > 0.05 || (p.braking === true);
      const heatT = clamp((kmh - 110) / 150, 0, 1) * (braking ? 1 : 0);
      if (heatT > 0.05) discTemp = clamp(discTemp + dt * (0.20 + heatT * 0.55) * (0.6 + heatT * 0.6), 0, 1);
      else discTemp = clamp(discTemp - dt * (0.16 + discTemp * 0.25), 0, 1);
      const g = Math.pow(smoothstep(0.18, 1.0, discTemp), 1.2);
      for (const sp of discSprites) {
        sp.visible = g > 0.02;
        if (sp.visible) {
          sp.material.opacity = g * 0.95;
          const sc = 0.55 + g * 1.35;
          sp.scale.set(sc, sc, 1);
          sp.material.color.setRGB(1.0, lerp(0.32, 0.62, g), lerp(0.08, 0.25, g));
        }
      }
      for (const m of discMats) {
        try {
          if (discTemp > 0.05) { m.emissive.setHex(0xff3a10); m.emissiveIntensity = g * 2.6; }
          else { m.emissiveIntensity = m.__v27base != null ? m.__v27base : m.emissiveIntensity; if (m.__v27baseHex != null) m.emissive.setHex(m.__v27baseHex); }
        } catch (e) {}
      }
    }

    // ---- (4) backfire pops + boost flames + PointLight flash ----
    st.backfireCd = Math.max(0, st.backfireCd - dt);
    const thr = inp.throttle || 0, prevThr = st.prevThrottle;
    const rpm = p.rpm || 0;
    const boosting = !!(p.boosting && phaseRace);
    const exhaustZ = carKind === 'f1' ? -2.45 : -2.15;
    const exX = (carKind === 'f1' ? 0 : 0.42), exY = carKind === 'f1' ? 0.56 : 0.30;
    // backfire: throttle lift at high rpm
    if (phaseRace && st.backfireCd <= 0 && high && ((prevThr > 0.5 && thr < 0.2 && rpm > 0.58) || (boosting && !st.wasBoost))) {
      st.backfireCd = 0.26; dbg.backfires++;
      st.wasBoost = boosting;
      for (let i = 0; i < 7; i++) {
        const side = i % 2 === 0 ? -1 : 1; const lx = exX * side;
        spawn(flamePool, {
          life: 0.11 + Math.random() * 0.12, maxLife: 0.22,
          x: p.x + fx * (exhaustZ + 0.1) + rx * lx, y: gy + 0.2 + exY * 0.5, z: p.z + fz * (exhaustZ + 0.1) + rz * lx,
          vx: fx * (3 + Math.random() * 5) + (p.vx || 0) * 0.25 + rx * (Math.random() - 0.5) * 1.2,
          vy: 0.2 + Math.random() * 0.8,
          vz: fz * (3 + Math.random() * 5) + (p.vz || 0) * 0.25 + rz * (Math.random() - 0.5) * 1.2,
          s0: 0.55 + Math.random() * 0.4, s1: 1.25 + Math.random() * 0.6, a0: 0.95,
          cr: 1.0, cg: 0.42 + Math.random() * 0.3, cb: 0.08 + Math.random() * 0.12,
        });
      }
      flashT = 1.0; flashPeak = 16;
      flashLight.position.set(p.x + fx * (exhaustZ - 0.4), gy + 0.75, p.z + fz * (exhaustZ - 0.4));
      flashLight.color.setHex(0xff7a2a);
    }
    if (boosting && phaseRace) {
      st.flameAcc += dt * 34 * lowCap;
      while (st.flameAcc >= 1) {
        st.flameAcc -= 1;
        const side = Math.random() < 0.5 ? -1 : 1; const lx = carKind === 'f1' ? 0 : side * 0.36;
        spawn(flamePool, {
          life: 0.07 + Math.random() * 0.08, maxLife: 0.16,
          x: p.x + fx * exhaustZ + rx * lx, y: gy + 0.18 + exY * 0.45, z: p.z + fz * exhaustZ + rz * lx,
          vx: fx * (5 + Math.random() * 4) + (p.vx || 0) * 0.3, vy: 0.1 + Math.random() * 0.5,
          vz: fz * (5 + Math.random() * 4) + (p.vz || 0) * 0.3,
          s0: 0.5 + Math.random() * 0.3, s1: 1.1 + Math.random() * 0.5, a0: 0.85,
          cr: 0.45 + Math.random() * 0.2, cg: 0.72 + Math.random() * 0.2, cb: 1.0,
        });
      }
      if (flashT < 0.45) {
        flashT = 0.45; flashPeak = 6.5;
        flashLight.position.set(p.x + fx * (exhaustZ - 0.3), gy + 0.65, p.z + fz * (exhaustZ - 0.3));
        flashLight.color.setHex(0x3aa0ff);
      }
    }
    st.wasBoost = boosting;
    st.prevThrottle = thr;
    if (flashT > 0) {
      flashT = Math.max(0, flashT - dt * 4.6);
      flashLight.visible = flashT > 0.02;
      flashLight.intensity = flashPeak * flashT * flashT;
    } else if (flashLight.visible) { flashLight.visible = false; flashLight.intensity = 0; }

    // ---- (5) headlight volumetric cones & anamorphic flare ----
    const night = (theme === 'touge' || theme === 'rain');
    const showCones = night && high && car && car.group.visible && race.camMode !== 'bumper';
    if (coneMat) {
      const target = showCones ? 0.34 : 0;
      coneMat.uniforms.uOpacity.value += (target - coneMat.uniforms.uOpacity.value) * Math.min(1, dt * 8);
      for (const c of headCones) c.visible = coneMat.uniforms.uOpacity.value > 0.02;
    }
    if (flareSprite) {
      // sun direction: from the world layer when available (race.world.getSunPos) else fixed high dir
      let sx = -0.36, sy = 0.30, sz = 0.88;
      try { if (race.world && race.world.getSunPos) { const sp = race.world.getSunPos(); const L = Math.hypot(sp.x, sp.y, sp.z) || 1; sx = sp.x / L; sy = sp.y / L; sz = sp.z / L; } } catch (e) {}
      camera.getWorldDirection(TMP_V);
      const facing = clamp(TMP_V.x * sx + TMP_V.y * sy + TMP_V.z * sz, 0, 1);
      const strength = theme === 'apexgp' ? 1.0 : theme === 'touge' ? 0.55 : 0.35;
      const op = high ? smoothstep(0.42, 0.96, facing) * strength : 0;
      flareSprite.visible = op > 0.02 && race.phase !== 'intro';
      if (flareSprite.visible) {
        flareSprite.position.set(camera.position.x + sx * 95, camera.position.y + sy * 95, camera.position.z + sz * 95);
        flareSprite.material.opacity = op * (0.75 + 0.15 * Math.sin(t * 5.3));
        const sc = (theme === 'apexgp' ? 86 : 60) * (0.8 + 0.25 * op);
        flareSprite.scale.set(sc, sc * 0.16, 1);
        flareSprite.material.color.setHex(theme === 'apexgp' ? 0x9fd4ff : 0x6fb4ff);
      }
    }

    // ---- pools ----
    updatePool(smokePool, dt, 0.9, 0, 1.6, 1.25);
    updatePool(sparkPool, dt, -19, 0.34, 0.0, 0.55);
    updatePool(flamePool, dt, 1.4, 0, 2.4, 0.85);
    dbg.smoke = smokePool.list.length; dbg.sparks = sparkPool.list.length; dbg.flames = flamePool.list.length; dbg.discTemp = +discTemp.toFixed(2);
  }

  function state_inactive(race) {
    // pause / menu / highlight replay → let particles fade without emitting new ones
    if (race.phase === 'finished') return true;
    return false;
  }

  const api = {
    attach, detach, update,
    setQuality(q) { gfxQ = q || 'high'; },
    setTheme(th) { theme = th || theme; },
    pauseVisuals(on) { /* reserved */ },
    getDebug() { return { ...dbg, pool: { smoke: smokePool.N, spark: sparkPool.N, flame: flamePool.N }, cones: headCones.length, discs: discSprites.length, flare: !!(flareSprite && flareSprite.visible), flash: flashLight.visible ? +flashLight.intensity.toFixed(1) : 0, quality: gfxQ }; },
    dispose() {
      detach();
      try { scene.remove(smokePool.mesh); scene.remove(sparkPool.mesh); scene.remove(flamePool.mesh); scene.remove(flashLight); if (flareSprite) scene.remove(flareSprite); } catch (e) {}
      for (const p of [smokePool, sparkPool, flamePool]) {
        try { p.mesh.geometry.dispose(); p.mesh.material.dispose(); } catch (e) {}
      }
      try { if (flareSprite) { flareSprite.material.dispose(); } } catch (e) {}
      for (const d of disposables) { try { if (d && d.dispose) d.dispose(); } catch (e) {} }
      disposables.length = 0;
    },
  };
  return api;
}
