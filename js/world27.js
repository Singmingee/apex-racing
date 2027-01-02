// v27 — SPRINT AAA ENVIRONMENT LAYER (DOWNTOWN RAIN · NIGHT TOUGE · SPRINT GRAND PRIX)
// Layered on top of the existing v9–v26 procedural world without touching physics / gameplay geometry.
//   · rain   : modular setback glass towers with a GLSL interior-mapping window shader, rooftop AC/masts/aviation lights,
//              animated LED billboards, neon arches, searchlight beams, half-res realtime planar road reflection +
//              procedural puddle mask + animated rain-ripple normals, distant traffic light trails, flowing clouds.
//   · touge  : instanced cliff rock faces, masonry retaining walls, guardrail reflectors, cedar + autumn maple groves,
//              valley city bokeh, flowing night clouds, road anisotropy (applied in world.js).
//   · apexgp : golden-hour sky/lighting retune (world.js), curved truss grandstand, pit wall LED ribbon, floodlight towers,
//              drifting hot-air balloons + distant aircraft, sun god-rays, warm haze.
// All heavy effects are gated by the real graphics tier (high / mid / low = 절전): low turns planar reflection, volumetric
// shafts, god rays and extra dressing OFF. Everything is instanced / pooled; dispose() releases render targets & textures.
import * as THREE from '../vendor/three.module.min.js';
import { makeCanvas, makeGlowCanvas, mulberry32, clamp, lerp, mod } from './util.js?v=34';

const DS = 2.0;

function tex(w, h, draw, opts = {}) {
  const c = makeCanvas(w, h, draw);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = opts.linear ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  t.wrapS = opts.wrapS ?? THREE.ClampToEdgeWrapping;
  t.wrapT = opts.wrapT ?? THREE.RepeatWrapping;
  t.anisotropy = opts.aniso ?? 4;
  t.needsUpdate = true;
  return t;
}

// tileable value-noise grayscale canvas (clouds / puddle mask)
function noiseCanvas(seed, size = 256, cells = 8, oct = 4, lo = 0.25, hi = 0.75) {
  const r = mulberry32(seed);
  const grids = [];
  for (let o = 0; o < oct; o++) {
    const n = cells << o; const g = new Float32Array(n * n);
    for (let i = 0; i < n * n; i++) g[i] = r();
    grids.push({ n, g });
  }
  return tex(size, size, (ctx) => {
    const img = ctx.createImageData(size, size); const d = img.data;
    const sm = (t) => t * t * (3 - 2 * t);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      let v = 0, amp = 1, tot = 0;
      for (let o = 0; o < oct; o++) {
        const { n, g } = grids[o];
        const fx = (x / size) * n, fy = (y / size) * n;
        const x0 = Math.floor(fx) % n, y0 = Math.floor(fy) % n, x1 = (x0 + 1) % n, y1 = (y0 + 1) % n;
        const tx = sm(fx - Math.floor(fx)), ty = sm(fy - Math.floor(fy));
        const a = g[y0 * n + x0], b = g[y0 * n + x1], c = g[y1 * n + x0], e = g[y1 * n + x1];
        const top = a + (b - a) * tx, bot = c + (e - c) * tx;
        v += (top + (bot - top) * ty) * amp; tot += amp; amp *= 0.5;
      }
      v = clamp(v / tot, 0, 1);
      const q = Math.round(clamp(lo + (hi - lo) * v, 0, 1) * 255);
      const i = (y * size + x) * 4; d[i] = d[i + 1] = d[i + 2] = q; d[i + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
  }, { linear: true, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, aniso: 2 });
}

// ---------------------------------------------------------------------------
// Road-following ribbon builders (same vertex convention as world.js closedRibbon)
// ---------------------------------------------------------------------------
function ribbon(track, latA, latB, y, material, uvLen) {
  const n = track.n, last = track.sprint ? n - 1 : n;
  const pos = new Float32Array((last + 1) * 6);
  const uv = new Float32Array((last + 1) * 4);
  const idx = [];
  const tmp = {};
  const hasEy = !!track.elevY;
  for (let i = 0; i <= last; i++) {
    const ii = track.sprint ? i : (i % n);
    const ey = hasEy ? track.elevY[ii] : 0;
    const a = track.at(ii, latA, tmp); const ax = a.x, az = a.z;
    const b = track.at(ii, latB, tmp);
    const o = i * 6;
    pos[o] = ax; pos[o + 1] = y + ey; pos[o + 2] = az;
    pos[o + 3] = b.x; pos[o + 4] = y + ey; pos[o + 5] = b.z;
    uv[i * 4] = 0; uv[i * 4 + 1] = (i * DS) / uvLen;
    uv[i * 4 + 2] = 1; uv[i * 4 + 3] = (i * DS) / uvLen;
  }
  for (let i = 0; i < last; i++) { const a = i * 2, b = i * 2 + 1, c = i * 2 + 2, d = i * 2 + 3; idx.push(a, d, b, a, c, d); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  const m = new THREE.Mesh(g, material); m.frustumCulled = false;
  return m;
}

function segRibbon(track, latA, latB, y, material, uvLen, pred) {
  const n = track.n, segCount = track.sprint ? n - 1 : n;
  const pos = [], uv = [], idx = []; const tmp = {}; let v = 0;
  const hasEy = !!track.elevY;
  for (let i = 0; i < segCount; i++) {
    if (!pred(i)) continue;
    const i2 = track.sprint ? i + 1 : (i + 1) % n;
    const e0 = hasEy ? track.elevY[i] : 0, e1 = hasEy ? track.elevY[i2] : 0;
    const a = track.at(i, latA, tmp); const b = track.at(i, latB, tmp);
    const c = track.at(i2, latA, tmp); const d = track.at(i2, latB, tmp);
    pos.push(a.x, y + e0, a.z, b.x, y + e0, b.z, c.x, y + e1, c.z, d.x, y + e1, d.z);
    const u0 = (i * DS) / uvLen, u1 = ((i + 1) * DS) / uvLen;
    uv.push(0, u0, 1, u0, 0, u1, 1, u1);
    idx.push(v, v + 3, v + 1, v, v + 2, v + 3); v += 4;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  const m = new THREE.Mesh(g, material); m.frustumCulled = false;
  return m;
}

function wallRibbon(track, lat, y0, y1, material, uvLen, pred) {
  const n = track.n, segCount = track.sprint ? n - 1 : n;
  const pos = [], uv = [], idx = []; const tmp = {}; let v = 0;
  const hasEy = !!track.elevY;
  for (let i = 0; i < segCount; i++) {
    if (pred && !pred(i)) continue;
    const i2 = track.sprint ? i + 1 : (i + 1) % n;
    const e0 = hasEy ? track.elevY[i] : 0, e1 = hasEy ? track.elevY[i2] : 0;
    const a = track.at(i, lat, tmp), c = track.at(i2, lat, tmp);
    pos.push(a.x, y0 + e0, a.z, a.x, y1 + e0, a.z, c.x, y0 + e1, c.z, c.x, y1 + e1, c.z);
    const u0 = (i * DS) / uvLen, u1 = ((i + 1) * DS) / uvLen;
    uv.push(u0, 0, u0, 1, u1, 0, u1, 1);
    idx.push(v, v + 2, v + 3, v, v + 3, v + 1); v += 4;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  const m = new THREE.Mesh(g, material); m.frustumCulled = false;
  return m;
}

// ===========================================================================
// Main entry
// ===========================================================================
export function enhanceWorld27(ctx) {
  const { scene, group, track, theme: rawTheme, half, biomeEnv, renderer } = ctx;
  const theme = rawTheme === 'metro' ? 'rain' : rawTheme;
  const rnd = mulberry32(271828 + theme.length * 131 + Math.round(track.L || 0));
  const disposables = [];
  const T = (o) => { disposables.push(o); return o; };
  const wgroup = new THREE.Group(); wgroup.name = 'aaa27';
  group.add(wgroup);
  const add = (m) => { wgroup.add(m); return m; };
  const isRoadsideClear = ctx.isRoadsideClear || ((px, pz, minLat) => { const r = track.nearest(px, pz, null); return Math.abs(r.lat) >= minLat; });
  const fog = scene.fog || { color: new THREE.Color(0x101824), near: 80, far: 460 };
  const fogCol = new THREE.Color(fog.color.getHex());
  let gfxQ = 'high';
  const anims = [];         // update callbacks (dt, t)
  const qualityBits = [];   // { set(q) }
  const stats = {};
  const refs = {};
  let clockT = 0;
  const lastCam = { x: 0, z: 0, y: 0 };

  const glowTex = T(new THREE.CanvasTexture(makeGlowCanvas(128, 'rgba(255,255,255,1)', 'rgba(255,255,255,0.32)')));
  glowTex.colorSpace = THREE.SRGBColorSpace;

  // -------------------------------------------------------------------------
  // A. FLOWING CLOUDS DOME + GOD-RAY SUN CROWN (all three themes)
  // -------------------------------------------------------------------------
  {
    const cloudCfg = {
      rain:  { col: 0x2c3d55, alpha: 0.72, scale: 0.42, wind: 0.012 },
      touge: { col: 0x18233f, alpha: 0.42, scale: 0.34, wind: 0.006 },
      apexgp:{ col: 0xffc890, alpha: 0.62, scale: 0.30, wind: 0.010 },
    }[theme] || { col: 0x334455, alpha: 0.5, scale: 0.4, wind: 0.01 };
    const ntex = T(noiseCanvas(theme === 'rain' ? 6101 : theme === 'touge' ? 6202 : 6303, 256, 6, 4));
    const cloudMat = T(new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, depthTest: true, side: THREE.BackSide, fog: false,
      uniforms: {
        tNoise: { value: ntex }, uTime: { value: 0 }, uCol: { value: new THREE.Color(cloudCfg.col) },
        uAlpha: { value: cloudCfg.alpha }, uScale: { value: cloudCfg.scale }, uWind: { value: cloudCfg.wind },
      },
      vertexShader: `varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `uniform sampler2D tNoise; uniform float uTime; uniform vec3 uCol; uniform float uAlpha; uniform float uScale; uniform float uWind; varying vec3 vP;
        void main(){
          vec3 d = normalize(vP);
          float h = max(d.y, -0.04);
          vec2 uv = d.xz / (h + 0.38) * uScale;
          float n = texture2D(tNoise, uv + vec2(uTime * uWind, uTime * uWind * 0.4)).r * 0.62
                  + texture2D(tNoise, uv * 2.3 - vec2(uTime * uWind * 1.7, 0.0)).r * 0.38;
          float a = smoothstep(0.50, 0.80, n) * uAlpha * smoothstep(-0.01, 0.20, d.y);
          vec3 c = uCol * (0.72 + 0.55 * n);
          gl_FragColor = vec4(c, a);
        }`,
    }));
    const dome = new THREE.Mesh(T(new THREE.SphereGeometry(688, 24, 12)), cloudMat);
    dome.frustumCulled = false; dome.renderOrder = 1; dome.name = 'v27CloudDome';
    add(dome);
    anims.push((dt, t) => { cloudMat.uniforms.uTime.value = t; });
    stats.clouds = true;
  }
  // god rays + sun crown
  {
    const sunPos = ctx.sunPos ? ctx.sunPos.clone() : new THREE.Vector3(-120, 120, 260);
    const warm = theme === 'apexgp' ? ['rgba(255,236,200,0.95)', 'rgba(255,170,90,0.42)'] : theme === 'rain' ? ['rgba(190,215,255,0.5)', 'rgba(140,180,230,0.18)'] : ['rgba(200,220,255,0.6)', 'rgba(150,180,255,0.22)'];
    const rayCan = makeCanvas(256, 256, (c, w, h) => {
      const r = mulberry32(9182);
      c.translate(w / 2, h / 2);
      for (let i = 0; i < 34; i++) {
        const a = (i / 34) * Math.PI * 2 + r() * 0.18;
        const len = w * (0.28 + r() * 0.22), wd = 0.018 + r() * 0.055;
        const g = c.createLinearGradient(0, 0, Math.cos(a) * len, Math.sin(a) * len);
        g.addColorStop(0, warm[0]); g.addColorStop(0.45, warm[1]); g.addColorStop(1, 'rgba(0,0,0,0)');
        c.fillStyle = g; c.beginPath(); c.moveTo(0, 0);
        c.lineTo(Math.cos(a - wd) * len, Math.sin(a - wd) * len); c.lineTo(Math.cos(a + wd) * len, Math.sin(a + wd) * len); c.closePath(); c.fill();
      }
    });
    const rayTex = T(new THREE.CanvasTexture(rayCan)); rayTex.colorSpace = THREE.SRGBColorSpace;
    const rayMat = T(new THREE.SpriteMaterial({ map: rayTex, transparent: true, opacity: theme === 'apexgp' ? 0.85 : 0.5, depthWrite: false, depthTest: true, blending: THREE.AdditiveBlending, fog: false }));
    const rays = new THREE.Sprite(rayMat);
    const dir = sunPos.clone().normalize();
    rays.position.copy(dir.multiplyScalar(640));
    rays.scale.setScalar(theme === 'apexgp' ? 620 : 420);
    rays.name = 'v27GodRays';
    add(rays);
    qualityBits.push({ set(q) { rays.visible = q !== 'low'; } });
    anims.push((dt, t) => { rayMat.rotation = t * 0.012; rayMat.opacity = (theme === 'apexgp' ? 0.85 : 0.5) * (0.8 + 0.2 * Math.sin(t * 0.7)); });
    stats.godRays = true;
  }

  // -------------------------------------------------------------------------
  // B. DISTANT TRAFFIC LIGHT TRAILS (shader-animated points on far ring roads)
  // -------------------------------------------------------------------------
  {
    let cx = 0, cz = 0, cn = 0;
    for (let i = 0; i < track.n; i += 6) { const q = track.at(i, 0, {}); cx += q.x; cz += q.z; cn++; }
    cx /= Math.max(1, cn); cz /= Math.max(1, cn);
    const N = theme === 'apexgp' ? 120 : 190;
    const pos = new Float32Array(N * 3), aAng = new Float32Array(N), aRad = new Float32Array(N), aY = new Float32Array(N), aSpd = new Float32Array(N), aCol = new Float32Array(N * 3), aSz = new Float32Array(N);
    const R0 = track.radius + (theme === 'touge' ? 230 : 190);
    const c = new THREE.Color();
    for (let i = 0; i < N; i++) {
      const lane = i % 2;
      aAng[i] = rnd() * Math.PI * 2;
      aRad[i] = R0 + lane * 26 + rnd() * 40 + Math.floor(rnd() * 3) * 55;
      aY[i] = theme === 'touge' ? (-6 + rnd() * 26) : (theme === 'apexgp' ? 3 + rnd() * 10 : 10 + rnd() * 22);
      aSpd[i] = (lane ? 1 : -1) * (0.035 + rnd() * 0.05);
      c.setHex(theme === 'apexgp' ? (lane ? 0xffffff : 0xff4a3a) : (rnd() < 0.5 ? 0xfff0d0 : 0xff3a2a));
      aCol[i * 3] = c.r; aCol[i * 3 + 1] = c.g; aCol[i * 3 + 2] = c.b;
      aSz[i] = (theme === 'touge' ? 4.5 : 3.2) + rnd() * 3.0;
    }
    const g = T(new THREE.BufferGeometry());
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aAng', new THREE.BufferAttribute(aAng, 1));
    g.setAttribute('aRad', new THREE.BufferAttribute(aRad, 1));
    g.setAttribute('aY', new THREE.BufferAttribute(aY, 1));
    g.setAttribute('aSpd', new THREE.BufferAttribute(aSpd, 1));
    g.setAttribute('aCol', new THREE.BufferAttribute(aCol, 3));
    g.setAttribute('aSz', new THREE.BufferAttribute(aSz, 1));
    const m = T(new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
      uniforms: { uTime: { value: 0 }, uCenter: { value: new THREE.Vector2(cx, cz) }, uScale: { value: 1.0 }, uOpacity: { value: theme === 'touge' ? 0.85 : 0.7 } },
      vertexShader: `
        attribute float aAng; attribute float aRad; attribute float aY; attribute float aSpd; attribute vec3 aCol; attribute float aSz;
        uniform float uTime; uniform vec2 uCenter; uniform float uScale; uniform float uOpacity;
        varying vec3 vCol; varying float vA;
        void main(){
          float ang = aAng + uTime * aSpd;
          vec3 p = vec3(uCenter.x + cos(ang) * aRad, aY, uCenter.y + sin(ang) * aRad);
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          float d = max(-mv.z, 1.0);
          gl_PointSize = clamp(aSz * uScale * 320.0 / d, 1.0, 42.0);
          vCol = aCol;
          vA = uOpacity * clamp(1.0 - (d - 180.0) / 620.0, 0.15, 1.0);
        }`,
      fragmentShader: `
        varying vec3 vCol; varying float vA;
        void main(){
          vec2 q = gl_PointCoord - 0.5;
          float r = length(q) * 2.0;
          float a = smoothstep(1.0, 0.0, r);
          a = a * a;
          gl_FragColor = vec4(vCol * (1.2 + 1.6 * a), a * vA);
        }`,
    }));
    const pts = new THREE.Points(g, m); pts.frustumCulled = false; pts.name = 'v27LightTrails';
    add(pts);
    anims.push((dt, t) => { m.uniforms.uTime.value = t; });
    // glow point size in CSS px → compensate for drawing-buffer DPR
    anims.push(() => { if (renderer) { const pr = renderer.getPixelRatio() || 1; m.uniforms.uScale.value = pr * (renderer.domElement.height / Math.max(1, window.innerHeight || 1)) * 0.85; } });
    stats.lightTrails = N;
  }

  // -------------------------------------------------------------------------
  // C. THEME SPECIFIC SET PIECES
  // -------------------------------------------------------------------------
  if (theme === 'rain') buildRain();
  else if (theme === 'touge') buildTouge();
  else if (theme === 'apexgp') buildApexGP();

  function buildRain() {
    // ---------- C1. modular setback towers with interior-mapping windows ----------
    const towerMat = T(new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 }, uLitRatio: { value: 0.52 }, uTint: { value: new THREE.Color(0.88, 0.94, 1.04) },
        uFogColor: { value: fogCol }, uFogNear: { value: fog.near }, uFogFar: { value: fog.far },
        uEmissive: { value: 1.0 },
      },
      vertexShader: `
        varying vec3 vWorld; varying vec3 vNrm;
        void main(){
          #ifdef USE_INSTANCING
            mat4 im = instanceMatrix;
          #else
            mat4 im = mat4(1.0);
          #endif
          vec4 wp = modelMatrix * im * vec4(position, 1.0);
          vWorld = wp.xyz;
          vNrm = normalize(mat3(modelMatrix) * mat3(im) * normal);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }`,
      fragmentShader: `
        uniform float uTime; uniform float uLitRatio; uniform vec3 uTint; uniform vec3 uFogColor; uniform float uFogNear; uniform float uFogFar; uniform float uEmissive;
        varying vec3 vWorld; varying vec3 vNrm;
        float hash21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
        void main(){
          vec3 N = normalize(vNrm);
          vec3 col;
          if (abs(N.y) > 0.6) {
            float rn = hash21(floor(vWorld.xz * 0.35));
            col = vec3(0.016, 0.020, 0.028) + rn * 0.012;
          } else {
            vec3 Tn = normalize(cross(vec3(0.0, 1.0, 0.0), N));
            vec3 Bn = vec3(0.0, 1.0, 0.0);
            float u = dot(vWorld, Tn);
            float v = vWorld.y;
            vec2 cellSize = vec2(3.1, 3.5);
            vec2 fc = vec2(u, v) / cellSize;
            vec2 cell = floor(fc);
            vec2 f = fract(fc);
            float h1 = hash21(cell + 3.7);
            float h2 = hash21(cell * 1.7 + 11.3);
            vec3 facade = vec3(0.026, 0.032, 0.044) * (0.72 + 0.55 * hash21(vec2(cell.y, 1.0)));
            facade += vec3(0.02, 0.03, 0.045) * step(0.975, f.y);
            if (f.x < 0.085 || f.x > 0.915 || f.y < 0.14 || f.y > 0.885) {
              col = facade;
            } else {
              vec3 rd = normalize(vWorld - cameraPosition);
              float rx = dot(rd, Tn);
              float ry = dot(rd, Bn);
              float rz = dot(rd, -N);
              if (rz < 0.08) rz = 0.08;
              vec2 wuv = (f - vec2(0.5, 0.5125)) * cellSize * vec2(0.78, 0.74);
              float tBack = 2.8 / rz;
              float t = tBack; float hit = 0.0;
              if (ry < -0.0001) { float tf = (-1.15 - wuv.y) / ry; if (tf > 0.0 && tf < t) { t = tf; hit = 1.0; } }
              if (ry > 0.0001) { float tc = (1.45 - wuv.y) / ry; if (tc > 0.0 && tc < t) { t = tc; hit = 2.0; } }
              if (abs(rx) > 0.0001) { float ts = ((rx > 0.0 ? 2.1 : -2.1) - wuv.x) / rx; if (ts > 0.0 && ts < t) { t = ts; hit = 3.0; } }
              vec3 hp = vec3(wuv.x + rx * t, wuv.y + ry * t, rz * t);
              float warm = step(0.50, h2);
              vec3 lampCol = mix(vec3(0.60, 0.84, 1.0), vec3(1.0, 0.74, 0.42), warm);
              vec3 wall = lampCol * (0.42 + 0.30 * hash21(cell + 5.1));
              vec3 ci;
              if (hit < 0.5) {
                ci = wall;
                float pat = hash21(floor(hp.xy * 0.9) + cell);
                ci *= 0.72 + 0.38 * pat;
                if (h1 > 0.86 && abs(hp.x) < 0.75 && abs(hp.y - 0.15) < 0.42) ci = vec3(0.25, 0.46, 0.95) * (0.7 + 0.4 * sin(uTime * 3.0 + cell.x));
              } else if (hit < 1.5) {
                ci = vec3(0.13, 0.09, 0.062) * (0.7 + 0.5 * hash21(floor(hp.xz * 2.0)));
              } else if (hit < 2.5) {
                float lx = (abs(hp.x) < 0.85 && abs(hp.z - 1.2) < 0.35) ? 1.0 : 0.0;
                ci = mix(wall * 0.45, lampCol * 1.3, lx);
              } else {
                ci = wall * 0.62;
              }
              float lit = step(1.0 - uLitRatio, h1);
              vec3 dark = vec3(0.008, 0.013, 0.026) + vec3(0.05, 0.08, 0.13) * pow(1.0 - max(dot(-rd, N), 0.0), 3.0);
              vec3 glassTint = vec3(0.86, 0.93, 1.0);
              col = mix(dark, ci * glassTint * (1.55 + 1.35 * h2) * uEmissive, lit);
              float fres = pow(1.0 - clamp(dot(-rd, N), 0.0, 1.0), 4.0);
              col += vec3(0.10, 0.16, 0.26) * fres * 0.9;
              float frame = smoothstep(0.085, 0.10, f.x) * (1.0 - smoothstep(0.900, 0.915, f.x)) * smoothstep(0.14, 0.155, f.y) * (1.0 - smoothstep(0.870, 0.885, f.y));
              col = mix(facade, col, frame);
            }
          }
          float dist = distance(vWorld, cameraPosition);
          float fg = clamp((dist - uFogNear) / max(uFogFar - uFogNear, 1.0), 0.0, 1.0);
          col = mix(col, uFogColor, fg);
          gl_FragColor = vec4(col * uTint, 1.0);
        }`,
    }));

    const towerGeo = T(new THREE.BoxGeometry(1, 1, 1)); towerGeo.translate(0, 0.5, 0);
    const maxTowers = 150;
    const towers = [];
    const ccx0 = 0, ccz0 = 0;
    // corridor placement: roadside towers + outer skyline ring
    const tryTower = (px, pz, w, d, h, yawR) => {
      const nr = track.nearest(px, pz, null);
      const rad = Math.max(w, d) * 0.72;
      if (Math.abs(nr.lat) < half + 9 + rad) return false;
      for (const t of towers) { if (Math.hypot(t.x - px, t.z - pz) < (t.w + w) * 0.44 + 2) return false; }
      towers.push({ x: px, z: pz, w, d, h, yawR });
      return true;
    };
    // (1) roadside mid/high-rise along the route
    for (let s = 8; s < track.L && towers.length < 96; s += 11) {
      for (const side of [-1, 1]) {
        if (rnd() < 0.28) continue;
        const p0 = track.pointAt(s, 0, {});
        const lat = side * (half + 13 + rnd() * 24);
        const p = track.pointAt(s, lat, {});
        const w = 9 + rnd() * 11, d = 9 + rnd() * 11, h = 22 + rnd() * 58;
        tryTower(p.x, p.z, w, d, h, p0.yaw + (rnd() - 0.5) * 0.25);
      }
    }
    // (2) outer skyline ring (tall glass skyscrapers)
    for (let k = 0; k < 130 && towers.length < maxTowers; k++) {
      const az = rnd() * Math.PI * 2, dist = track.radius + 35 + rnd() * 150;
      const px = Math.sin(az) * dist, pz = Math.cos(az) * dist;
      const w = 13 + rnd() * 16, d = 13 + rnd() * 16, h = 55 + rnd() * 95;
      tryTower(px, pz, w, d, h, rnd() * 3);
    }
    const tiers = towers.length * 3;
    const inst = new THREE.InstancedMesh(towerGeo, towerMat, Math.max(1, tiers));
    const dm = new THREE.Object3D();
    const roofList = [];
    let ti = 0;
    for (const t of towers) {
      // base podium (setback #1)
      dm.position.set(t.x, 0, t.z); dm.rotation.set(0, t.yawR, 0); dm.scale.set(t.w, t.h * 0.62, t.d); dm.updateMatrix(); inst.setMatrixAt(ti++, dm.matrix);
      // mid tier (setback #2)
      dm.position.set(t.x, t.h * 0.62, t.z); dm.scale.set(t.w * 0.74, t.h * 0.26, t.d * 0.74); dm.updateMatrix(); inst.setMatrixAt(ti++, dm.matrix);
      // crown
      dm.position.set(t.x, t.h * 0.88, t.z); dm.scale.set(t.w * 0.46, t.h * 0.12, t.d * 0.46); dm.updateMatrix(); inst.setMatrixAt(ti++, dm.matrix);
      roofList.push({ x: t.x, z: t.z, y: t.h, w: t.w * 0.46, d: t.d * 0.46, yaw: t.yawR, base: t.w, h: t.h });
    }
    inst.count = ti; inst.instanceMatrix.needsUpdate = true; inst.frustumCulled = false; inst.name = 'v27RainTowers';
    add(inst);
    stats.towers = towers.length;

    // ---------- C2. balconies / columns / awnings (instanced modular detail) ----------
    {
      const slabGeo = T(new THREE.BoxGeometry(1, 1, 1));
      const slabMat = T(new THREE.MeshLambertMaterial({ color: 0x2a3140 }));
      const colMat = T(new THREE.MeshLambertMaterial({ color: 0x1d2330 }));
      const awnMat = T(new THREE.MeshLambertMaterial({ color: 0x384658, emissive: 0x0a1826, emissiveIntensity: 0.6 }));
      const slabs = [], cols = [], awns = [];
      for (const t of towers) {
        const nr = track.nearest(t.x, t.z, null);
        const nearRoad = Math.abs(nr.lat) < half + 46;
        if (!nearRoad) continue;
        const yawC = Math.atan2(t.x - nr.x || t.x, t.z - nr.z || t.z);
        const floors = Math.min(14, Math.floor(t.h * 0.62 / 3.5));
        for (let f = 1; f <= floors; f++) {
          if (rnd() < 0.35) continue;
          slabs.push({ x: t.x, y: f * 3.5, z: t.z, yaw: t.yawR, sx: t.w + 1.3, sy: 0.16, sz: t.d * 0.22 });
        }
        // ground-floor colonnade + awning facing the road side
        const ax = t.x + (t.x - nr.x) / Math.max(1, Math.hypot(t.x - nr.x, t.z - nr.z)) * -(t.w * 0.5 + 0.7);
        const az = t.z + (t.z - nr.z) / Math.max(1, Math.hypot(t.x - nr.x, t.z - nr.z)) * -(t.d * 0.5 + 0.7);
        for (let k = -1; k <= 1; k++) cols.push({ x: ax, y: 2.0, z: az, yaw: t.yawR, k });
        awns.push({ x: ax, y: 3.9, z: az, yaw: t.yawR, sx: Math.min(8, t.w * 0.6), sy: 0.22, sz: 1.6 });
      }
      const mk = (geo, mat, list, fn, name) => {
        if (!list.length) return null;
        const im = new THREE.InstancedMesh(geo, mat, list.length);
        list.forEach((o, i) => { fn(o); dm.updateMatrix(); im.setMatrixAt(i, dm.matrix); });
        im.count = list.length; im.instanceMatrix.needsUpdate = true; im.frustumCulled = false; im.name = name; add(im); return im;
      };
      mk(slabGeo, slabMat, slabs, (o) => { dm.position.set(o.x, o.y, o.z); dm.rotation.set(0, o.yaw, 0); dm.scale.set(o.sx, o.sy, o.sz); }, 'v27Balconies');
      mk(slabGeo, colMat, cols, (o) => {
        const rx = Math.cos(o.yaw), rz = -Math.sin(o.yaw);
        dm.position.set(o.x + rx * o.k * 2.2, o.y, o.z + rz * o.k * 2.2); dm.rotation.set(0, o.yaw, 0); dm.scale.set(0.34, 4.0, 0.34);
      }, 'v27Columns');
      const awnI = mk(slabGeo, awnMat, awns, (o) => { dm.position.set(o.x, o.y, o.z); dm.rotation.set(0, o.yaw, 0); dm.scale.set(o.sx, o.sy, o.sz); }, 'v27Awnings');
      stats.balconies = slabs.length; stats.awnings = awns.length;
    }

    // ---------- C3. rooftop AC units, masts, blinking aviation lights ----------
    {
      const acGeo = T(new THREE.BoxGeometry(1, 1, 1));
      const acMat = T(new THREE.MeshLambertMaterial({ color: 0x394252 }));
      const acList = [], mastList = [], aviPos = [];
      for (const t of roofList) {
        const n = 1 + Math.floor(rnd() * 3);
        for (let k = 0; k < n; k++) {
          acList.push({ x: t.x + (rnd() - 0.5) * t.w * 0.7, y: t.y + 0.7, z: t.z + (rnd() - 0.5) * t.d * 0.7, yaw: t.yaw, sx: 1.6 + rnd() * 1.4, sy: 1.1 + rnd() * 0.7, sz: 1.4 + rnd() * 1.2 });
        }
        if (t.h > 58) { mastList.push(t); aviPos.push(t.x, t.y + 4.6, t.z); }
      }
      if (acList.length) {
        const im = new THREE.InstancedMesh(acGeo, acMat, acList.length);
        acList.forEach((o, i) => { dm.position.set(o.x, o.y, o.z); dm.rotation.set(0, o.yaw, 0); dm.scale.set(o.sx, o.sy, o.sz); dm.updateMatrix(); im.setMatrixAt(i, dm.matrix); });
        im.count = acList.length; im.instanceMatrix.needsUpdate = true; im.frustumCulled = false; im.name = 'v27RoofAC'; add(im);
      }
      if (mastList.length) {
        const mastGeo = T(new THREE.CylinderGeometry(0.09, 0.16, 5, 5));
        const mastMat = T(new THREE.MeshBasicMaterial({ color: 0x7d8aa0 }));
        const im = new THREE.InstancedMesh(mastGeo, mastMat, mastList.length);
        mastList.forEach((t, i) => { dm.position.set(t.x, t.y + 2.5, t.z); dm.rotation.set(0, 0, 0); dm.scale.set(1, 1, 1); dm.updateMatrix(); im.setMatrixAt(i, dm.matrix); });
        im.count = mastList.length; im.instanceMatrix.needsUpdate = true; im.frustumCulled = false; add(im);
        const ag = T(new THREE.BufferGeometry()); ag.setAttribute('position', new THREE.Float32BufferAttribute(aviPos, 3));
        const am = T(new THREE.PointsMaterial({ map: glowTex, color: 0xff2a22, size: 4.2, sizeAttenuation: true, transparent: true, opacity: 0.95, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
        const ap = new THREE.Points(ag, am); ap.frustumCulled = false; ap.name = 'v27AviationLights'; add(ap);
        anims.push((dt, t) => { am.opacity = (Math.sin(t * 3.2) > 0.15) ? 0.95 : 0.12; });
        stats.aviationLights = mastList.length;
      }
    }

    // ---------- C4. animated LED billboards (scrolling emissive strips) ----------
    {
      const ledTexts = [
        ['SPRINT · NIGHT SERIES · SPRINT · NIGHT SERIES · ', '#2ad8ff', '#04121c'],
        ['VOLT CITY 2088 // HYPER LOOP OPEN // ', '#ff4fd8', '#160418'],
        ['DOWNTOWN RAIN GP — LAP RECORD 0:58.21 — ', '#ffd23a', '#1a1404'],
        ['NEO TOKYO EXPRESS ▲ OPEN 24H ▲ ', '#9a6bff', '#0c0618'],
      ];
      const mats = [];
      const ledGeo = T(new THREE.PlaneGeometry(1, 1));
      for (let k = 0; k < 6; k++) {
        const [txt, col, bg] = ledTexts[k % ledTexts.length];
        const ct = T(tex(1024, 128, (c, w, h) => {
          c.fillStyle = bg; c.fillRect(0, 0, w, h);
          for (let x = 0; x < w; x += 8) { c.fillStyle = 'rgba(255,255,255,0.035)'; c.fillRect(x, 0, 1, h); }
          for (let y = 0; y < h; y += 8) { c.fillStyle = 'rgba(0,0,0,0.16)'; c.fillRect(0, y, w, 1); }
          c.fillStyle = col; c.font = 'italic 900 78px "Rajdhani","Arial Black",sans-serif'; c.textBaseline = 'middle';
          c.shadowColor = col; c.shadowBlur = 18;
          c.fillText(txt + txt, 10, h * 0.54);
        }, { wrapS: THREE.RepeatWrapping, wrapT: THREE.ClampToEdgeWrapping, aniso: 4 }));
        ct.repeat.set(0.5, 1);
        const cm = T(new THREE.MeshBasicMaterial({ map: ct, side: THREE.DoubleSide, toneMapped: false, fog: true }));
        mats.push({ ct, speed: 0.04 + (k % 3) * 0.015 });
      }
      const frameMat = T(new THREE.MeshBasicMaterial({ color: 0x141a26 }));
      let placed = 0;
      for (let k = 0; k < 40 && placed < 6; k++) {
        const s = ((k + 0.5) / 12) * track.L;
        const side = k % 2 ? 1 : -1;
        const p = track.pointAt(s, side * (half + 6.4), {});
        if (!isRoadsideClear(p.x, p.z, half + 4.2)) continue;
        const g = new THREE.Group(); g.position.set(p.x, p.y || 0, p.z);
        g.rotation.y = p.yaw + (side > 0 ? Math.PI * 0.5 : -Math.PI * 0.5);
        const m = mats[placed % mats.length];
        const board = new THREE.Mesh(ledGeo, m.m); board.scale.set(7.6, 2.7, 1); board.position.set(0, 8.6, 0.05); g.add(board);
        const back = new THREE.Mesh(ledGeo, frameMat); back.scale.set(7.9, 3.0, 1); back.position.set(0, 8.6, -0.06); g.add(back);
        for (const sx of [-1, 1]) { const post = new THREE.Mesh(ledGeo, frameMat); post.scale.set(0.28, 8.4, 0.28); post.position.set(sx * 3.2, 4.2, -0.05); g.add(post); }
        const halo = new THREE.Sprite(T(new THREE.SpriteMaterial({ map: glowTex, color: 0x3fd0ff, transparent: true, opacity: 0.36, depthWrite: false, blending: THREE.AdditiveBlending })));
        halo.position.set(0, 8.6, 0.2); halo.scale.set(11, 5.4, 1); g.add(halo);
        add(g); placed++;
      }
      anims.push((dt) => { for (const m of mats) { m.ct.offset.x = (m.ct.offset.x + dt * m.speed) % 1; } });
      stats.ledBoards = placed;
    }

    // ---------- C5. neon arches spanning the road ----------
    {
      const archCols = [0x2ad8ff, 0xff4fd8, 0xffb020, 0x9a6bff];
      const archMats = archCols.map((c) => T(new THREE.MeshBasicMaterial({ color: c, toneMapped: false, transparent: true, opacity: 0.95 })));
      const poolMats = archCols.map((c) => T(new THREE.MeshBasicMaterial({ map: glowTex, color: c, transparent: true, opacity: 0.26, depthWrite: false, blending: THREE.AdditiveBlending })));
      const R = half + 3.4;
      const archGeo = T(new THREE.TorusGeometry(R, 0.34, 8, 30, Math.PI));
      const poolGeo = T(new THREE.PlaneGeometry(1, 1)); poolGeo.rotateX(-Math.PI / 2);
      let cnt = 0;
      for (let k = 0; k < 6; k++) {
        const s = ((k + 0.5) / 6) * track.L;
        const p = track.pointAt(s, 0, {});
        const ey = p.y || 0;
        const g = new THREE.Group(); g.position.set(p.x, ey + 0.1, p.z); g.rotation.y = p.yaw;
        const arch = new THREE.Mesh(archGeo, archMats[k % archMats.length]);
        arch.rotation.y = 0; g.add(arch); // torus arc lies in XY plane → spans across the road (local X), upright Y
        const pool = new THREE.Mesh(poolGeo, poolMats[k % poolMats.length]);
        pool.scale.set(half * 2.4, 1, 13); pool.position.set(0, 0.07, 0); pool.renderOrder = 2; g.add(pool);
        add(g); cnt++;
      }
      stats.neonArches = cnt;
    }

    // ---------- C6. searchlight beams (distant sky shafts) ----------
    {
      const shaftCan = makeCanvas(64, 256, (c, w, h) => {
        const g = c.createLinearGradient(0, 0, 0, h);
        g.addColorStop(0, 'rgba(190,225,255,0.0)'); g.addColorStop(0.35, 'rgba(170,215,255,0.20)');
        g.addColorStop(0.85, 'rgba(210,235,255,0.55)'); g.addColorStop(1, 'rgba(230,245,255,0.0)');
        c.fillStyle = g; c.fillRect(0, 0, w, h);
        const gx = c.createLinearGradient(0, 0, w, 0);
        gx.addColorStop(0, 'rgba(0,0,0,1)'); gx.addColorStop(0.35, 'rgba(0,0,0,0)'); gx.addColorStop(0.65, 'rgba(0,0,0,0)'); gx.addColorStop(1, 'rgba(0,0,0,1)');
        c.globalCompositeOperation = 'destination-out'; c.fillStyle = gx; c.fillRect(0, 0, w, h);
      });
      const shaftTex = T(new THREE.CanvasTexture(shaftCan)); shaftTex.colorSpace = THREE.SRGBColorSpace;
      const shaftMat = T(new THREE.MeshBasicMaterial({ map: shaftTex, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false, toneMapped: false }));
      const shaftGeo = T(new THREE.PlaneGeometry(34, 260)); shaftGeo.translate(0, 130, 0);
      const beams = new THREE.Group(); beams.name = 'v27Searchlights';
      let cx = 0, cz = 0, cn = 0; for (let i = 0; i < track.n; i += 8) { const q = track.at(i, 0, {}); cx += q.x; cz += q.z; cn++; } cx /= cn; cz /= cn;
      for (let k = 0; k < 4; k++) {
        const az = (k / 4) * Math.PI * 2 + 0.6;
        const d = track.radius + 90 + k * 30;
        const pivot = new THREE.Group(); pivot.position.set(cx + Math.cos(az) * d, 6, cz + Math.sin(az) * d);
        const tilt = new THREE.Group(); tilt.rotation.z = 0.62 + k * 0.08;
        for (let q = 0; q < 2; q++) { const pl = new THREE.Mesh(shaftGeo, shaftMat); pl.rotation.y = q * Math.PI / 2; tilt.add(pl); }
        pivot.add(tilt); beams.add(pivot);
        anims.push((dt, t) => { pivot.rotation.y = t * (0.22 + k * 0.05) + k * 1.7; });
      }
      add(beams);
      qualityBits.push({ set(q) { beams.visible = q !== 'low'; } });
      stats.searchlights = 4;
    }

    // ---------- C7. WET-ASPHALT PLANAR REFLECTION + PUDDLE MASK + RAIN RIPPLES ----------
    buildRainReflection();
  }

  // =========================================================================
  function buildRainReflection() {
    const maskTex = T(noiseCanvas(77123, 512, 7, 4, 0.18, 0.86));
    const overlayMat = T(new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
      uniforms: {
        tRefl: { value: null }, uTexMat: { value: new THREE.Matrix4() }, uTime: { value: 0 },
        tMask: { value: maskTex }, uStrength: { value: 0.92 }, uStatic: { value: 0 }, uLow: { value: 0 },
        uColor: { value: new THREE.Color(0x9fd0ff) },
      },
      vertexShader: `
        uniform mat4 uTexMat;
        varying vec4 vRefl; varying vec3 vWorld; varying vec2 vUv;
        void main(){
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorld = wp.xyz; vUv = uv;
          vRefl = uTexMat * wp;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }`,
      fragmentShader: `
        uniform sampler2D tRefl; uniform float uTime; uniform sampler2D tMask; uniform float uStrength; uniform float uLow; uniform vec3 uColor;
        varying vec4 vRefl; varying vec3 vWorld; varying vec2 vUv;
        float hash21(vec2 p){ p = fract(p * vec2(127.34, 411.21)); p += dot(p, p + 37.32); return fract(p.x * p.y); }
        float ripple(vec2 p, float t){
          vec2 c = floor(p); vec2 f = fract(p) - 0.5;
          float h = hash21(c);
          float phase = fract(t * (0.55 + h * 0.75) + h * 7.0);
          vec2 ctr = (vec2(hash21(c + 1.3), hash21(c + 2.7)) - 0.5) * 0.42;
          float d = length(f - ctr);
          float w = 0.035 + phase * 0.30;
          float ring = sin((d - phase * 0.34) * 58.0);
          float env = (1.0 - phase) * smoothstep(0.01, 0.05, d) * (1.0 - smoothstep(w, w + 0.08, d));
          return ring * env;
        }
        void main(){
          // procedural puddle mask in world space (two octaves) — puddle = glossy mirror
          float p1 = texture2D(tMask, vWorld.xz * 0.018).r;
          float p2 = texture2D(tMask, vWorld.xz * 0.052 + vec2(0.37, 0.11)).r;
          float raw = p1 * 0.64 + p2 * 0.36;
          float puddle = smoothstep(0.44, 0.60, raw);
          // subtle tyre-track wet lanes: always slightly wetter along the two wheel lanes
          float laneWet = smoothstep(0.30, 0.08, abs(abs(vUv.x - 0.5) - 0.22)) * 0.35;
          float wet = clamp(puddle * 0.92 + laneWet + 0.10, 0.0, 1.0);
          // fresnel: grazing view angles reflect much more strongly
          vec3 V = normalize(cameraPosition - vWorld);
          float fres = pow(1.0 - clamp(V.y, 0.0, 1.0), 2.2);
          fres = mix(0.16, 1.0, fres);
          if (uLow > 0.5) {
            // low tier static fallback: flat wet sheen (no RT, no ripples)
            gl_FragColor = vec4(uColor * (wet * 0.10 * (0.5 + 0.5 * fres)), 1.0);
            return;
          }
          vec2 ruv = vRefl.xy / max(vRefl.w, 1e-4);
          if (ruv.x < 0.0 || ruv.x > 1.0 || ruv.y < 0.0 || ruv.y > 1.0) discard;
          // animated raindrop concentric ripples distort the reflection inside puddles
          vec2 rp = vWorld.xz * 0.55;
          float rA = ripple(rp, uTime);
          float rB = ripple(rp + vec2(0.37, 0.19), uTime * 1.13 + 3.1);
          vec2 dis = vec2(rA, rB) * 0.014 * puddle;
          // tiny vertical stretch for wet-road streaking
          vec3 refl = texture2D(tRefl, ruv + dis).rgb;
          vec3 refl2 = texture2D(tRefl, ruv + dis + vec2(0.0, 0.012)).rgb;
          refl = mix(refl, refl2, 0.35);
          vec3 col = refl * wet * fres * uStrength;
          // raindrop highlight glints
          col += vec3(0.55, 0.68, 0.85) * max(rA, 0.0) * puddle * 0.10;
          gl_FragColor = vec4(max(col, vec3(0.0)), 1.0);
        }`,
    }));
    const overlay = ribbon(track, -half, half, 0.016, overlayMat, 24);
    overlay.name = 'v27WetRoadOverlay'; overlay.renderOrder = 2; overlay.frustumCulled = false;
    add(overlay);

    let rt = null, rtW = 0, rtH = 0, rtType = null;
    const vcam = new THREE.PerspectiveCamera();
    const texMat = overlayMat.uniforms.uTexMat.value;
    const bias = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
    const plane = new THREE.Plane(); const normal = new THREE.Vector3(0, 1, 0);
    const planePos = new THREE.Vector3(); const camPos = new THREE.Vector3(); const look = new THREE.Vector3();
    const rotM = new THREE.Matrix4(); const clip = new THREE.Vector4(); const qv = new THREE.Vector4();
    const view = new THREE.Vector3(); const target = new THREE.Vector3();
    let planeY = 0;
    let hasRT = false;

    function ensureRT(renderer2) {
      if (rt) return true;
      try {
        const gl = renderer2.getContext();
        const isGL2 = (typeof WebGL2RenderingContext !== 'undefined') && (gl instanceof WebGL2RenderingContext);
        const hf = isGL2 ? !!(gl.getExtension('EXT_color_buffer_half_float') || gl.getExtension('EXT_color_buffer_float')) : false;
        rtType = hf ? THREE.HalfFloatType : THREE.UnsignedByteType;
        rtW = Math.max(4, Math.round(renderer2.domElement.width * 0.5));
        rtH = Math.max(4, Math.round(renderer2.domElement.height * 0.5));
        rt = new THREE.WebGLRenderTarget(rtW, rtH, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, type: rtType, format: THREE.RGBAFormat, depthBuffer: true, stencilBuffer: false, generateMipmaps: false });
        rt.texture.colorSpace = THREE.LinearSRGBColorSpace;
        rt.texture.wrapS = THREE.ClampToEdgeWrapping; rt.texture.wrapT = THREE.ClampToEdgeWrapping;
        overlayMat.uniforms.tRefl.value = rt.texture;
        hasRT = true;
        return true;
      } catch (e) { rt = null; hasRT = false; return false; }
    }

    const apiRefl = {
      overlay, mat: overlayMat, frames: 0, lastNeed: 0,
      getDebug() { return { frames: apiRefl.frames, rt: !!rt, planeY: +planeY.toFixed(2), low: overlayMat.uniforms.uLow.value, strength: overlayMat.uniforms.uStrength.value, camBelow: apiRefl.lastNeed }; },
      setQuality(q) {
        overlayMat.uniforms.uLow.value = q === 'low' ? 1 : 0;
        overlay.visible = true;   // low tier still draws the cheap static wet sheen (no RT, no ripples)
      },
      update(dt, t, camX, camZ, camY, sHint) {
        overlayMat.uniforms.uTime.value = t;
        try {
          if (track.hasElev && track.elevAt) {
            const nr = track.nearest(camX, camZ, null, undefined, {});
            planeY = track.elevAt(nr.s || 0);
          } else planeY = 0;
        } catch (e) { planeY = 0; }
      },
      preRender(renderer2, camera) {
        if (gfxQ === 'low' || !camera) return;
        if (typeof window !== 'undefined' && window.__apexNoRefl) return;
        const cw = renderer2.domElement.width, ch = renderer2.domElement.height;
        const hw = Math.max(4, Math.round(cw * 0.5)), hh = Math.max(4, Math.round(ch * 0.5));
        if (!rt) { if (!ensureRT(renderer2)) return; }
        else if (rtW !== hw || rtH !== hh) {
          rtW = hw; rtH = hh; try { rt.setSize(hw, hh); } catch (e) {}
        }
        // mirror the camera across the horizontal road plane (standard planar-reflection virtual camera)
        camera.updateMatrixWorld();
        camPos.setFromMatrixPosition(camera.matrixWorld);
        view.set(camPos.x, camPos.y - planeY, camPos.z);
        apiRefl.lastNeed = +(view.y).toFixed(2);
        if (view.y <= 0.02) view.y = 0.02;              // camera below the plane → skip (no upside-down render)
        target.setFromMatrixPosition(camera.matrixWorld);
        camera.getWorldDirection(target); target.multiplyScalar(10).add(camPos);
        look.set(target.x, target.y - planeY, target.z);
        // reflected virtual camera position & target
        vcam.fov = camera.fov; vcam.aspect = camera.aspect; vcam.near = camera.near; vcam.far = camera.far;
        vcam.position.set(view.x, -view.y + planeY, view.z);
        vcam.up.set(0, 1, 0);
        vcam.lookAt(look.x, -look.y + planeY, look.z);
        vcam.updateMatrixWorld();
        vcam.projectionMatrix.copy(camera.projectionMatrix);
        // oblique near-plane clip (only geometry ABOVE the road plane is mirrored)
        planePos.set(0, planeY, 0);
        plane.setFromNormalAndCoplanarPoint(normal, planePos);
        plane.applyMatrix4(vcam.matrixWorldInverse);
        clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
        const pm = vcam.projectionMatrix;
        qv.x = (Math.sign(clip.x) + pm.elements[8]) / pm.elements[0];
        qv.y = (Math.sign(clip.y) + pm.elements[9]) / pm.elements[5];
        qv.z = -1.0;
        qv.w = (1.0 + pm.elements[10]) / pm.elements[14];
        clip.multiplyScalar(2.0 / (clip.x * qv.x + clip.y * qv.y + clip.z * qv.z + clip.w));
        pm.elements[2] = clip.x; pm.elements[6] = clip.y; pm.elements[10] = clip.z + 1.0 - 0.003; pm.elements[14] = clip.w;
        // texture matrix = bias * projection * viewInverse  (world → projective reflection UV)
        texMat.copy(bias).multiply(pm).multiply(vcam.matrixWorldInverse);
        const prevRT = renderer2.getRenderTarget();
        const prevAuto = renderer2.autoClear;
        const wasVisible = overlay.visible;
        overlay.visible = false;
        try {
          renderer2.setRenderTarget(rt);
          renderer2.autoClear = true;
          renderer2.render(scene, vcam);
          apiRefl.frames++;
        } catch (e) { /* ignore reflection frame */ }
        finally {
          overlay.visible = wasVisible;
          renderer2.setRenderTarget(prevRT || null);
          renderer2.autoClear = prevAuto;
        }
      },
      dispose() { try { if (rt) rt.dispose(); } catch (e) {} rt = null; },
    };
    qualityBits.push(apiRefl);
    anims.push((dt, t) => { overlayMat.uniforms.uTime.value = t; });
    refs.rainRefl = apiRefl;
    stats.planarReflection = true;
  }

  // =========================================================================
  function buildTouge() {
    // ---------- T1. cliff rock faces (instanced low-poly rocks along the pass) ----------
    {
      const rockGeo = T(new THREE.DodecahedronGeometry(1, 0));
      const rockMat = T(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92, metalness: 0.02, flatShading: true, envMap: biomeEnv || null, envMapIntensity: 0.35 }));
      const N = 260;
      const inst = new THREE.InstancedMesh(rockGeo, rockMat, N);
      const col = new THREE.Color(); const dm = new THREE.Object3D();
      let placed = 0, guard = 0;
      while (placed < N && guard < N * 14) {
        guard++;
        const i = Math.floor(rnd() * track.n), side = rnd() < 0.5 ? -1 : 1;
        // cluster cliff faces along the OUTSIDE of bends + occasional roadside walls
        const kOut = track.kappa[i] > 0 ? -1 : 1;
        const outside = (side === kOut && Math.abs(track.kappa[i]) > 0.008 && rnd() < 0.72);
        const rr = 2.4 + rnd() * 4.2;
        const lat = side * (half + 5.0 + rr + rnd() * (outside ? 14 : 9));
        const p = track.at(i, lat, {});
        if (Math.hypot(p.x, p.z) > track.radius + 110) continue;
        if (!isRoadsideClear(p.x, p.z, half + 3.4 + rr * 0.62)) continue;
        const h = (outside ? 9 + rnd() * 15 : 4 + rnd() * 9);
        dm.position.set(p.x, (p.y || 0) + h * 0.34, p.z);
        dm.rotation.set(rnd() * 0.5, rnd() * 3.1, rnd() * 0.5);
        dm.scale.set(rr * 0.92, h * 0.62, rr * (0.8 + rnd() * 0.5));
        dm.updateMatrix(); inst.setMatrixAt(placed, dm.matrix);
        const t = rnd();
        col.setRGB(0.045 + t * 0.03, 0.055 + t * 0.035, 0.07 + t * 0.045);
        inst.setColorAt(placed, col);
        placed++;
      }
      inst.count = placed; inst.instanceMatrix.needsUpdate = true; if (inst.instanceColor) inst.instanceColor.needsUpdate = true; inst.frustumCulled = false;
      inst.name = 'v27TougeCliffs'; add(inst);
      stats.cliffs = placed;
    }
    // ---------- T2. masonry retaining walls (石築) on cut slopes ----------
    {
      const wallTex = T(tex(256, 256, (c, w, h) => {
        c.fillStyle = '#20242c'; c.fillRect(0, 0, w, h);
        const r = mulberry32(5511);
        for (let row = 0; row < 8; row++) {
          const y0 = row * h / 8; const off = (row % 2) * 0.5;
          for (let k = -1; k < 5; k++) {
            const x0 = (k + off) * w / 4, ww = w / 4 - 2, hh = h / 8 - 2;
            const g = 38 + Math.floor(r() * 34);
            c.fillStyle = `rgb(${g},${g + 4},${g + 10})`;
            c.fillRect(x0 + 1, y0 + 1, ww, hh);
            c.fillStyle = 'rgba(255,255,255,0.05)'; c.fillRect(x0 + 1, y0 + 1, ww, 2);
            c.fillStyle = 'rgba(0,0,0,0.35)'; c.fillRect(x0 + 1, y0 + hh - 1, ww, 2);
          }
        }
      }, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, aniso: 4 }));
      const wallMat = T(new THREE.MeshStandardMaterial({ map: wallTex, color: 0xb8c0cc, roughness: 0.88, metalness: 0.0, side: THREE.DoubleSide, envMap: biomeEnv || null, envMapIntensity: 0.35 }));
      const pred = (i) => {
        const k = Math.abs(track.kappa[i]);
        if (k < 0.006) return false;
        const seg = Math.floor(i / 14) % 3;
        return seg !== 0;
      };
      const wl = wallRibbon(track, -(half + 2.35), -0.2, 4.6, wallMat, 6, pred);
      const wr = wallRibbon(track, (half + 2.35), -0.2, 4.6, wallMat, 6, pred);
      wl.name = 'v27RetainWallL'; wr.name = 'v27RetainWallR';
      add(wl); add(wr);
      stats.retainingWalls = 2;
    }
    // ---------- T3. guardrail reflectors (white/amber delineators, instanced) ----------
    {
      const refGeo = T(new THREE.BoxGeometry(0.10, 0.20, 0.30));
      const refMat = T(new THREE.MeshBasicMaterial({ color: 0xffe0a8, toneMapped: false }));
      const list = [];
      const step = Math.max(4, Math.floor(track.n / 260));
      for (let i = 0; i < track.n; i += step) {
        for (const side of [-1, 1]) {
          const p = track.at(i, side * (half + 1.12), {});
          list.push({ x: p.x, y: (p.y || 0) + 0.70, z: p.z, yaw: p.yaw, c: (Math.floor(i / step) % 2) });
        }
      }
      const inst = new THREE.InstancedMesh(refGeo, refMat, list.length);
      const dm = new THREE.Object3D(); const colr = new THREE.Color();
      list.forEach((o, i) => {
        dm.position.set(o.x, o.y, o.z); dm.rotation.set(0, o.yaw, 0); dm.scale.set(1, 1, 1); dm.updateMatrix();
        inst.setMatrixAt(i, dm.matrix);
        colr.setHex(o.c ? 0xffc266 : 0xfff2d8); inst.setColorAt(i, colr);
      });
      inst.count = list.length; inst.instanceMatrix.needsUpdate = true; if (inst.instanceColor) inst.instanceColor.needsUpdate = true; inst.frustumCulled = false;
      inst.name = 'v27GuardReflectors'; add(inst);
      stats.reflectors = list.length;
    }
    // ---------- T4. cedar groves + autumn maples ----------
    {
      const cedarParts = [];
      for (let k = 0; k < 4; k++) {
        const cg = new THREE.ConeGeometry(1 - k * 0.2, 0.48, 7);
        cg.translate(0, 0.22 + k * 0.26, 0);
        cedarParts.push(cg);
      }
      const cedarGeo = T(mergeSimple(cedarParts));
      const cedarMat = T(new THREE.MeshLambertMaterial({ color: 0x0e2a22, emissive: 0x04120d, emissiveIntensity: 0.5 }));
      const NC = 240;
      const cInst = new THREE.InstancedMesh(cedarGeo, cedarMat, NC);
      const dm = new THREE.Object3D(); let placed = 0, guard = 0;
      while (placed < NC && guard < 4000) {
        guard++;
        const i = Math.floor(rnd() * track.n), side = rnd() < 0.5 ? -1 : 1;
        const lat = side * (half + 6.5 + rnd() * 30);
        const p = track.at(i, lat, {});
        if (Math.hypot(p.x, p.z) > track.radius + 90) continue;
        if (!isRoadsideClear(p.x, p.z, half + 5.6)) continue;
        const h = 8 + rnd() * 9, rad = h * (0.16 + rnd() * 0.05);
        dm.position.set(p.x, 0.2, p.z); dm.rotation.set(0, rnd() * 3, 0); dm.scale.set(rad, h, rad); dm.updateMatrix();
        cInst.setMatrixAt(placed++, dm.matrix);
      }
      cInst.count = placed; cInst.instanceMatrix.needsUpdate = true; cInst.frustumCulled = false; cInst.name = 'v27Cedars'; add(cInst);
      // autumn maples (warm red-orange canopies) closer to the road for colour contrast
      const crownGeo = T(new THREE.SphereGeometry(1, 8, 6));
      const crownMat = T(new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0x180804, emissiveIntensity: 0.45 }));
      const trunkGeo = T(new THREE.CylinderGeometry(0.14, 0.24, 2.6, 6));
      const trunkMat = T(new THREE.MeshLambertMaterial({ color: 0x2a1c18 }));
      const NM = 64;
      const mInst = new THREE.InstancedMesh(crownGeo, crownMat, NM);
      const tInst = new THREE.InstancedMesh(trunkGeo, trunkMat, NM);
      const cCol = new THREE.Color(); placed = 0; guard = 0;
      while (placed < NM && guard < 2400) {
        guard++;
        const i = Math.floor(rnd() * track.n), side = rnd() < 0.5 ? -1 : 1;
        const lat = side * (half + 5.4 + rnd() * 14);
        const p = track.at(i, lat, {});
        if (Math.hypot(p.x, p.z) > track.radius + 60) continue;
        if (!isRoadsideClear(p.x, p.z, half + 4.6)) continue;
        const rad = 1.25 + rnd() * 0.9;
        dm.position.set(p.x, 3.4 + rad * 0.3, p.z); dm.rotation.set(0, rnd() * 3, 0); dm.scale.set(rad, rad * 0.82, rad); dm.updateMatrix();
        mInst.setMatrixAt(placed, dm.matrix);
        dm.position.set(p.x, 1.3, p.z); dm.scale.set(1, 1, 1); dm.updateMatrix(); tInst.setMatrixAt(placed, dm.matrix);
        const t = rnd();
        cCol.setRGB(0.42 + t * 0.28, 0.085 + t * 0.10, 0.045 + t * 0.03); mInst.setColorAt(placed, cCol);
        placed++;
      }
      mInst.count = placed; tInst.count = placed; mInst.instanceMatrix.needsUpdate = true; tInst.instanceMatrix.needsUpdate = true;
      if (mInst.instanceColor) mInst.instanceColor.needsUpdate = true;
      mInst.frustumCulled = false; tInst.frustumCulled = false; mInst.name = 'v27Maples';
      add(mInst); add(tInst);
      stats.cedars = NC; stats.maples = placed;
    }
    // ---------- T5. valley city bokeh (distant warm/cool lights in the valley) ----------
    {
      const N = 280;
      const pos = new Float32Array(N * 3), cols = new Float32Array(N * 3), sz = new Float32Array(N);
      const c = new THREE.Color();
      for (let i = 0; i < N; i++) {
        const az = rnd() * Math.PI * 2;
        const d = track.radius + 150 + rnd() * 300;
        pos[i * 3] = Math.sin(az) * d; pos[i * 3 + 1] = -30 + rnd() * 48; pos[i * 3 + 2] = Math.cos(az) * d;
        c.setHex(rnd() < 0.5 ? 0xffc27a : (rnd() < 0.5 ? 0xff7a4a : 0x9fd0ff));
        cols[i * 3] = c.r; cols[i * 3 + 1] = c.g; cols[i * 3 + 2] = c.b;
        sz[i] = 3 + rnd() * 7;
      }
      const g = T(new THREE.BufferGeometry());
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      g.setAttribute('aCol', new THREE.BufferAttribute(cols, 3));
      g.setAttribute('aSz', new THREE.BufferAttribute(sz, 1));
      const m = T(new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
        uniforms: { uTime: { value: 0 }, uPx: { value: 1 } },
        vertexShader: `attribute vec3 aCol; attribute float aSz; uniform float uPx; varying vec3 vC; varying float vF;
          void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv; float d = max(-mv.z, 1.0); gl_PointSize = clamp(aSz * uPx * 520.0 / d, 2.0, 46.0); vC = aCol; vF = clamp(1.0 - (d - 260.0) / 520.0, 0.1, 1.0); }`,
        fragmentShader: `varying vec3 vC; varying float vF; void main(){ float r = length(gl_PointCoord - 0.5) * 2.0; float a = smoothstep(0.85, 0.25, r); a = a * a * 0.85 * vF; gl_FragColor = vec4(vC * 1.5, a); }`,
      }));
      const pts = new THREE.Points(g, m); pts.frustumCulled = false; pts.name = 'v27ValleyBokeh'; add(pts);
      anims.push((dt, t) => { m.uniforms.uTime.value = t; if (renderer) m.uniforms.uPx.value = (renderer.getPixelRatio() || 1) * (renderer.domElement.height / Math.max(1, window.innerHeight || 1)) * 0.8; });
      stats.valleyBokeh = N;
    }
    // ---------- T6. low drifting valley mist sprites ----------
    {
      const mistTex = T(new THREE.CanvasTexture(makeGlowCanvas(128, 'rgba(170,195,235,0.42)', 'rgba(120,150,200,0.16)')));
      mistTex.colorSpace = THREE.SRGBColorSpace;
      const N = 22;
      for (let i = 0; i < N; i++) {
        const sp = new THREE.Sprite(T(new THREE.SpriteMaterial({ map: mistTex, transparent: true, opacity: 0.20 + rnd() * 0.12, depthWrite: false, blending: THREE.NormalBlending, fog: true })));
        const s = rnd() * track.L; const p = track.pointAt(s, (rnd() < 0.5 ? -1 : 1) * (half + 7 + rnd() * 16), {});
        sp.position.set(p.x, 1.2 + rnd() * 2.4, p.z); sp.scale.set(16 + rnd() * 20, 4 + rnd() * 4, 1);
        add(sp);
      }
      stats.mist = N;
    }
  }

  // =========================================================================
  function buildApexGP() {
    // ---------- G1. curved truss grandstand along the main straight (instanced parts) ----------
    {
      // crowd texture (colourful sprinkled seats)
      const crowdT = T(tex(256, 128, (c, w, h) => {
        c.fillStyle = '#4a5568'; c.fillRect(0, 0, w, h);   // v30 — lifted seat backdrop so the stand reads in golden hour
        const r = mulberry32(8181);
        const cols = ['#f2f4f8', '#ffd23a', '#2a6fd8', '#e23a3a', '#3ad8a0', '#ff8a1e', '#d8d8d8'];
        for (let y = 0; y < h; y += 4) for (let x = 0; x < w; x += 4) {
          if (r() < 0.86) { c.fillStyle = cols[Math.floor(r() * cols.length)]; c.globalAlpha = 0.55 + r() * 0.4; c.fillRect(x, y, 3, 3); }
        }
        c.globalAlpha = 1;
      }, { wrapS: THREE.RepeatWrapping, wrapT: THREE.ClampToEdgeWrapping, aniso: 4 }));
      crowdT.repeat.set(3, 1);
      const crowdMat = T(new THREE.MeshLambertMaterial({ map: crowdT }));
      const steelMat = T(new THREE.MeshStandardMaterial({ color: 0xd9dee6, roughness: 0.42, metalness: 0.65, envMap: biomeEnv || null, envMapIntensity: 0.9 }));
      const roofMat = T(new THREE.MeshStandardMaterial({ color: 0xf0f2f5, roughness: 0.5, metalness: 0.3, envMap: biomeEnv || null, envMapIntensity: 0.6, side: THREE.DoubleSide }));
      const unitGeo = T(new THREE.BoxGeometry(1, 1, 1));
      const seats = [], roofs = [], chords = [], diags = [], backs = [];
      const gen = [];
      for (let s = 30; s <= 182; s += 12.5) gen.push(s);
      for (let k = 0; k < gen.length; k++) {
        const s = gen[k];
        const p = track.pointAt(s, -(half + 14.5), {});
        const p0 = track.pointAt(s, 0, {});
        if (!isRoadsideClear(p.x, p.z, half + 6)) continue;
        const yaw = p0.yaw;
        const rx = Math.cos(yaw), rz = -Math.sin(yaw);
        const cx = p.x, cz = p.z, cy = p.y || 0;
        const len = 12.2, height = 8.2, depth = 10.5;
        seats.push({ x: cx, y: cy + 3.5, z: cz, yaw, sx: depth, sy: height, sz: len });
        backs.push({ x: cx - rx * (depth * 0.5 + 0.3), y: cy + 4.6, z: cz - rz * (depth * 0.5 + 0.3), yaw, sx: 0.6, sy: 9.2, sz: len });
        roofs.push({ x: cx + rx * 1.6, y: cy + 12.4, z: cz + rz * 1.6, yaw, sx: depth + 3.5, sy: 0.35, sz: len + 1.0, rz: 0.10 });
        // roof truss: top/bottom chords along the unit + diagonal lattice on the road-facing edge
        chords.push({ x: cx + rx * 6.2, y: cy + 12.2, z: cz + rz * 6.2, yaw, sx: 0.42, sy: 0.42, sz: len });
        chords.push({ x: cx + rx * 6.2, y: cy + 10.2, z: cz + rz * 6.2, yaw, sx: 0.42, sy: 0.42, sz: len });
        for (let d = -1; d <= 1; d++) {
          diags.push({ x: cx + rx * 6.2, y: cy + 11.2, z: cz + rz * 6.2, yaw, sx: 0.28, sy: 0.28, sz: 4.6, rx: d * 0.62 });
        }
        // columns holding the roof at the road-facing edge
        for (const zz of [-len * 0.42, 0, len * 0.42]) {
          const tx = Math.sin(yaw), tz = Math.cos(yaw);
          chords.push({ x: cx + rx * 6.2 + tx * zz, y: cy + 6.0, z: cz + rz * 6.2 + tz * zz, yaw, sx: 0.5, sy: 12.0, sz: 0.5 });
        }
      }
      if (seats.length) {
        const dm = new THREE.Object3D();
        const mk = (geo, mat, list, name) => {
          const im = new THREE.InstancedMesh(geo, mat, list.length);
          list.forEach((o, i) => {
            dm.position.set(o.x, o.y, o.z); dm.rotation.set(o.rx || 0, o.yaw, o.rz || 0); dm.scale.set(o.sx, o.sy, o.sz); dm.updateMatrix(); im.setMatrixAt(i, dm.matrix);
          });
          im.count = list.length; im.instanceMatrix.needsUpdate = true; im.frustumCulled = false; im.name = name; add(im); return im;
        };
        mk(unitGeo, crowdMat, seats, 'v27GrandstandSeats');
        mk(unitGeo, steelMat, backs, 'v27GrandstandBacks');
        mk(unitGeo, roofMat, roofs, 'v27GrandstandRoofs');
        mk(unitGeo, steelMat, chords, 'v27GrandstandTruss');
        mk(unitGeo, steelMat, diags, 'v27GrandstandDiag');
        stats.grandstandUnits = seats.length;
      }
    }
    // ---------- G2. pit wall LED ribbon along the pit lane (animated) ----------
    {
      const pitLedTex = T(tex(1024, 64, (c, w, h) => {
        c.fillStyle = '#f4f6f9'; c.fillRect(0, 0, w, h);
        c.fillStyle = '#12161e'; c.font = 'italic 900 44px "Rajdhani","Arial Black",sans-serif'; c.textBaseline = 'middle';
        for (let k = 0; k < 4; k++) c.fillText('SPRINT GRAND PRIX  ·  DRIVE THE GOLDEN HOUR  ·  ', 10 + k * 512, h * 0.55);
        for (let x = 0; x < w; x += 128) { c.fillStyle = k2(x) ? '#e2333a' : '#1e5fd0'; c.fillRect(x, 0, 64, 5); c.fillRect(x, h - 5, 64, 5); }
        function k2(x) { return (x / 128) % 2 === 0; }
      }, { wrapS: THREE.RepeatWrapping, wrapT: THREE.ClampToEdgeWrapping, aniso: 4 }));
      const pitMat = T(new THREE.MeshBasicMaterial({ map: pitLedTex, side: THREE.DoubleSide, toneMapped: false }));
      const wall = wallRibbon(track, -(half + 5.05), 0.25, 1.35, pitMat, 20, (i) => i * DS > 12 && i * DS < 210);
      wall.name = 'v27PitWallLED'; add(wall);
      anims.push((dt) => { pitLedTex.offset.x = (pitLedTex.offset.x + dt * 0.06) % 1; });
      stats.pitWallLED = true;
    }
    // ---------- G3. floodlight towers ----------
    {
      const poleGeo = T(new THREE.CylinderGeometry(0.26, 0.5, 26, 6));
      const poleMat = T(new THREE.MeshStandardMaterial({ color: 0x6d7686, roughness: 0.5, metalness: 0.55, envMap: biomeEnv || null, envMapIntensity: 0.7 }));
      const headGeo = T(new THREE.BoxGeometry(4.2, 1.5, 0.6));
      const headMat = T(new THREE.MeshBasicMaterial({ color: 0xfff4d8, toneMapped: false }));
      const spots = [];
      for (let k = 0; k < 9; k++) {
        const s = track.L * ((k + 0.35) / 9);
        const side = k % 2 ? 1 : -1;
        const pp = track.pointAt(s, side * (half + 9.2), {});
        if (!isRoadsideClear(pp.x, pp.z, half + 6.4)) continue;
        spots.push({ p: pp, side });
      }
      const pI = new THREE.InstancedMesh(poleGeo, poleMat, Math.max(1, spots.length));
      const hI = new THREE.InstancedMesh(headGeo, headMat, Math.max(1, spots.length));
      const dm = new THREE.Object3D();
      const gp = [];
      spots.forEach((sp, i) => {
        const ey = sp.p.y || 0;
        dm.position.set(sp.p.x, ey + 13, sp.p.z); dm.rotation.set(0, sp.p.yaw, 0); dm.scale.set(1, 1, 1); dm.updateMatrix(); pI.setMatrixAt(i, dm.matrix);
        const rx = Math.cos(sp.p.yaw), rz = -Math.sin(sp.p.yaw);
        const hx = sp.p.x - rx * sp.side * 1.1, hz = sp.p.z - rz * sp.side * 1.1;
        dm.position.set(hx, ey + 26, hz); dm.rotation.set(0, sp.p.yaw, 0); dm.updateMatrix(); hI.setMatrixAt(i, dm.matrix);
        gp.push(hx, ey + 26, hz);
      });
      pI.count = spots.length; hI.count = spots.length; pI.instanceMatrix.needsUpdate = true; hI.instanceMatrix.needsUpdate = true; pI.frustumCulled = false; hI.frustumCulled = false;
      add(pI); add(hI);
      const gg = T(new THREE.BufferGeometry()); gg.setAttribute('position', new THREE.Float32BufferAttribute(gp, 3));
      const gm = T(new THREE.PointsMaterial({ map: glowTex, color: 0xfff0cc, size: 16, sizeAttenuation: true, transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
      const gpts = new THREE.Points(gg, gm); gpts.frustumCulled = false; gpts.name = 'v27FloodGlow'; add(gpts);
      stats.floodTowers = spots.length;
    }
    // ---------- G4. drifting hot-air balloons + distant aircraft ----------
    {
      const balloonCols = [0xff5a3a, 0xffd23a, 0x3a8cff, 0xffffff];
      for (let k = 0; k < 4; k++) {
        const g = new THREE.Group();
        const env = new THREE.Mesh(T(new THREE.SphereGeometry(1, 14, 10)), T(new THREE.MeshLambertMaterial({ color: balloonCols[k % balloonCols.length], emissive: balloonCols[k % balloonCols.length], emissiveIntensity: 0.22 })));
        env.scale.set(8, 9.5, 8); g.add(env);
        const basket = new THREE.Mesh(T(new THREE.BoxGeometry(2.2, 1.8, 2.2)), T(new THREE.MeshLambertMaterial({ color: 0x3a2a1c })));
        basket.position.y = -12; g.add(basket);
        const az = 0.6 + k * 1.55, d = track.radius + 120 + k * 55;
        g.position.set(Math.cos(az) * d, 58 + k * 16, Math.sin(az) * d);
        g.name = 'v27Balloon'; add(g);
        const y0 = g.position.y, ph = k * 1.7;
        anims.push((dt, t) => {
          g.position.x += dt * (2.2 + k * 0.6);
          g.position.y = y0 + Math.sin(t * 0.4 + ph) * 2.4;
        });
      }
      // small aircraft with blinking navigation lights circling the circuit
      const acMat = T(new THREE.MeshBasicMaterial({ color: 0xe8eef6, fog: true }));
      for (let k = 0; k < 2; k++) {
        const ac = new THREE.Group();
        const body = new THREE.Mesh(T(new THREE.BoxGeometry(0.9, 0.5, 4.2)), acMat); ac.add(body);
        const wing = new THREE.Mesh(T(new THREE.BoxGeometry(5.2, 0.14, 0.9)), acMat); ac.add(wing);
        const nav = new THREE.Sprite(T(new THREE.SpriteMaterial({ map: glowTex, color: k ? 0xff3a2a : 0x7ad8ff, transparent: true, opacity: 0.95, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })));
        nav.position.set(0, 0.4, -2.2); nav.scale.setScalar(4.5); ac.add(nav);
        add(ac);
        const R = track.radius + 85 + k * 60, H = 70 + k * 26, sp = 0.035 + k * 0.012, ph = k * 2.4;
        anims.push((dt, t) => {
          const a = t * sp + ph;
          ac.position.set(Math.cos(a) * R, H + Math.sin(t * 0.3 + ph) * 3, Math.sin(a) * R);
          ac.rotation.y = -a;
          nav.material.opacity = (Math.sin(t * 5 + k) > 0) ? 0.95 : 0.08;
        });
      }
      stats.balloons = 4; stats.aircraft = 2;
    }
  }

  // simple merge of small geometries (cone stacks) without BufferGeometryUtils dependency
  function mergeSimple(list) {
    let total = 0; let hasIdx = false;
    for (const g of list) { const pos = g.attributes.position; total += (g.index ? g.index.count : pos.count); hasIdx = hasIdx || !!g.index; }
    const out = new THREE.BufferGeometry();
    const posArr = new Float32Array(total * 3), nrmArr = new Float32Array(total * 3);
    let o = 0;
    for (const g of list) {
      const p = g.attributes.position, n = g.attributes.normal;
      const idx = g.index ? g.index.array : null;
      const cnt = idx ? idx.length : p.count;
      for (let i = 0; i < cnt; i++) {
        const vi = idx ? idx[i] : i;
        posArr[o * 3] = p.getX(vi); posArr[o * 3 + 1] = p.getY(vi); posArr[o * 3 + 2] = p.getZ(vi);
        nrmArr[o * 3] = n ? n.getX(vi) : 0; nrmArr[o * 3 + 1] = n ? n.getY(vi) : 1; nrmArr[o * 3 + 2] = n ? n.getZ(vi) : 0;
        o++;
      }
    }
    out.setAttribute('position', new THREE.BufferAttribute(posArr.subarray(0, o * 3), 3));
    out.setAttribute('normal', new THREE.BufferAttribute(nrmArr.subarray(0, o * 3), 3));
    return out;
  }

  // -------------------------------------------------------------------------
  // Public API
  // -------------------------------------------------------------------------
  const draggableCleanup = [];
  // WebGL context loss safety: drop the planar-reflection render target so it is recreated cleanly after restore
  if (renderer && renderer.domElement && renderer.domElement.addEventListener) {
    const onRestore = () => { try { if (refs.rainRefl && refs.rainRefl.dispose) refs.rainRefl.dispose(); } catch (e) {} };
    try { renderer.domElement.addEventListener('webglcontextrestored', onRestore, false); draggableCleanup.push(() => { try { renderer.domElement.removeEventListener('webglcontextrestored', onRestore, false); } catch (e) {} }); } catch (e) {}
  }
  const api = {
    group: wgroup,
    theme,
    stats,
    setQuality(q) {
      gfxQ = q || 'high';
      for (const b of qualityBits) { try { b.set(gfxQ); } catch (e) {} }
    },
    update(dt, elapsed, camPos) {
      clockT = elapsed || 0;
      const cdt = Math.min(0.1, dt || 0);
      for (const fn of anims) { try { fn(cdt, clockT); } catch (e) {} }
      if (camPos) { lastCam.x = camPos.x; lastCam.y = camPos.y; lastCam.z = camPos.z; }
      if (refs.rainRefl) { try { refs.rainRefl.update(cdt, clockT, lastCam.x, lastCam.z, lastCam.y); } catch (e) {} }
    },
    preRender(r, camera) {
      if (refs.rainRefl) { try { refs.rainRefl.preRender(r, camera); } catch (e) {} }
    },
    getDebug() {
      const o = { ...stats };
      if (refs.rainRefl) o.reflection = refs.rainRefl.getDebug ? refs.rainRefl.getDebug() : null;
      return o;
    },
    dispose() {
      try { if (refs.rainRefl) refs.rainRefl.dispose(); } catch (e) {}
      for (const fn of draggableCleanup) { try { fn(); } catch (e) {} }
      try { group.remove(wgroup); } catch (e) {}
      for (const d of disposables) { try { if (d && d.dispose) d.dispose(); } catch (e) {} }
      disposables.length = 0;
    },
  };
  return api;
}
