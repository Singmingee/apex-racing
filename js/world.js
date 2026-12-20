// Procedural scenery / lighting / sky for each racing mode.
import * as THREE from '../vendor/three.module.min.js';
import { clamp, lerp, makeCanvas, makeGlowCanvas, mulberry32, mod } from './util.js?v=7';

const DS = 2.0;

function canvasTex(w, h, draw, opts = {}) {
  const c = makeCanvas(w, h, draw);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = opts.wrapS ?? THREE.ClampToEdgeWrapping;
  t.wrapT = opts.wrapT ?? THREE.RepeatWrapping;
  t.anisotropy = opts.aniso ?? 4;
  t.needsUpdate = true;
  return t;
}

const FONT = '"Rajdhani", "Arial Black", "Noto Sans KR", sans-serif';

// ---------------------------------------------------------------------------
// Textures
// ---------------------------------------------------------------------------
function roadTexture(mode) {
  return canvasTex(256, 512, (ctx, w, h) => {
    const base = mode === 'f1' ? '#31343b' : mode === 'street' ? '#2a2d34' : '#23262e';
    ctx.fillStyle = base; ctx.fillRect(0, 0, w, h);
    const rnd = mulberry32(1337 + mode.length * 97);
    for (let i = 0; i < 3200; i++) {
      const g = 35 + Math.floor(rnd() * 70);
      ctx.fillStyle = `rgba(${g},${g + 2},${g + 7},${0.22 + rnd() * 0.32})`;
      ctx.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 2.4, 1 + rnd() * 2.4);
    }
    // worn racing groove
    const grad = ctx.createLinearGradient(0, 0, w, 0);
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(0.3, 'rgba(0,0,0,0.22)');
    grad.addColorStop(0.7, 'rgba(0,0,0,0.22)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad; ctx.fillRect(0, 0, w, h);
    // cracks
    ctx.strokeStyle = 'rgba(8,9,12,0.4)'; ctx.lineWidth = 1.2;
    for (let i = 0; i < 7; i++) {
      ctx.beginPath(); let x = rnd() * w, y = rnd() * h; ctx.moveTo(x, y);
      for (let k = 0; k < 4; k++) { x += (rnd() - 0.5) * 42; y += rnd() * 34; ctx.lineTo(x, y); }
      ctx.stroke();
    }
    // edge lines
    ctx.fillStyle = mode === 'drift' ? '#e9e2cf' : '#f1f4f8';
    ctx.fillRect(w * 0.03, 0, w * 0.026, h);
    ctx.fillRect(w * 0.944, 0, w * 0.026, h);
    // centre line
    if (mode === 'drift') { ctx.fillStyle = '#ffb937'; ctx.fillRect(w * 0.489, 0, w * 0.022, h * 0.42); }
    else if (mode === 'street') { ctx.fillStyle = '#e9edf2'; ctx.fillRect(w * 0.489, 0, w * 0.022, h * 0.36); }
  }, { wrapT: THREE.RepeatWrapping, aniso: 8 });
}

function checkerTexture() {
  return canvasTex(128, 32, (ctx, w, h) => {
    const cw = 16, ch = 16;
    for (let y = 0; y < h / ch; y++) for (let x = 0; x < w / cw; x++) {
      ctx.fillStyle = (x + y) % 2 ? '#f4f6f9' : '#101216';
      ctx.fillRect(x * cw, y * ch, cw, ch);
    }
  }, { wrapS: THREE.RepeatWrapping, wrapT: THREE.ClampToEdgeWrapping });
}

function guardTexture() {
  return canvasTex(64, 64, (ctx, w, h) => {
    ctx.fillStyle = '#aeb7c4'; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#c9d2de'; ctx.fillRect(0, 6, w, 10);       // top highlight
    ctx.fillStyle = '#5e6774'; ctx.fillRect(0, 46, w, 6);       // lower groove
    ctx.fillStyle = '#3f4652'; ctx.fillRect(4, 0, 7, h);        // post
    ctx.fillStyle = 'rgba(255,255,255,0.16)'; ctx.fillRect(14, 16, w - 20, 3);
  }, { wrapS: THREE.RepeatWrapping, wrapT: THREE.ClampToEdgeWrapping });
}

function sponsorWallTexture() {
  const brands = [
    ['APEX', '#e8edf3', '#101318'], ['NOVA', '#ff2d55', '#ffffff'], ['VOLT', '#2ad8ff', '#07141a'],
    ['ORBIT', '#ffd23a', '#1b1500'], ['KINETIC', '#f4f6f9', '#1a0d1f'], ['LUMEN', '#7c5cff', '#ffffff'],
  ];
  return canvasTex(1024, 64, (ctx, w, h) => {
    ctx.fillStyle = '#14171d'; ctx.fillRect(0, 0, w, h);
    const seg = w / 6;
    brands.forEach((b, i) => {
      ctx.fillStyle = b[1]; ctx.fillRect(i * seg + 3, 3, seg - 6, h - 6);
      ctx.fillStyle = b[2];
      ctx.font = `italic 900 40px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(b[0], i * seg + seg / 2, h / 2 + 2);
    });
  }, { wrapS: THREE.RepeatWrapping, wrapT: THREE.ClampToEdgeWrapping });
}
function curbTexture() {
  return canvasTex(16, 64, (ctx, w, h) => {
    ctx.fillStyle = '#e22a2f'; ctx.fillRect(0, 0, w, h / 2);
    ctx.fillStyle = '#f6f6f4'; ctx.fillRect(0, h / 2, w, h / 2);
  }, { wrapT: THREE.RepeatWrapping });
}

function barrierNeonTexture() {
  return canvasTex(128, 64, (ctx, w, h) => {
    ctx.fillStyle = '#201c2c'; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#2b263c'; ctx.fillRect(0, 0, w, 8);
    ctx.fillStyle = '#27d7ff'; ctx.fillRect(0, 30, w, 6);
    ctx.fillStyle = '#ff4fd8'; ctx.fillRect(0, 42, w, 3);
    ctx.fillStyle = '#14111c'; ctx.fillRect(6, 0, 8, h);
  }, { wrapS: THREE.RepeatWrapping, wrapT: THREE.ClampToEdgeWrapping });
}

function windowTexture() {
  const rnd = mulberry32(4242);
  return canvasTex(64, 128, (ctx, w, h) => {
    ctx.fillStyle = '#191631'; ctx.fillRect(0, 0, w, h);
    const cols = 4, rows = 12;
    const cw = w / cols, rh = h / rows;
    const palette = ['#ffd98c', '#ffe9b8', '#7fe7ff', '#ff8fd0', '#9aa9ff', '#ffd98c'];
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const lit = rnd() < 0.46;
      ctx.fillStyle = lit ? palette[Math.floor(rnd() * palette.length)] : '#241f42';
      ctx.globalAlpha = lit ? 0.65 + rnd() * 0.35 : 1;
      ctx.fillRect(c * cw + 3, r * rh + 3, cw - 6, rh - 7);
    }
    ctx.globalAlpha = 1;
  }, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping });
}

function chevronTexture(dir) {
  // dir: 'L' or 'R' (direction the chevrons point)
  return canvasTex(384, 168, (ctx, w, h) => {
    ctx.fillStyle = '#ffcc2e'; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#141414'; ctx.lineWidth = 16; ctx.strokeRect(8, 8, w - 16, h - 16);
    ctx.lineWidth = 22; ctx.lineCap = 'butt'; ctx.lineJoin = 'miter';
    const s = dir === 'R' ? 1 : -1;
    ctx.save(); ctx.translate(w / 2, h / 2); ctx.scale(s, 1);
    for (let i = -1; i <= 1; i++) {
      const cx = i * 92;
      ctx.beginPath();
      ctx.moveTo(cx - 28, -44); ctx.lineTo(cx + 22, 0); ctx.lineTo(cx - 28, 44);
      ctx.stroke();
    }
    ctx.restore();
  }, { wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping });
}

function hairpinTexture() {
  return canvasTex(320, 320, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.save(); ctx.translate(w / 2, h / 2); ctx.rotate(Math.PI / 4);
    const s = 196;
    ctx.fillStyle = '#f7f2ea'; ctx.fillRect(-s / 2, -s / 2, s, s);
    ctx.strokeStyle = '#df262b'; ctx.lineWidth = 34; ctx.strokeRect(-s / 2 + 13, -s / 2 + 13, s - 26, s - 26);
    ctx.restore();
    // U-turn arrow
    ctx.strokeStyle = '#15171c'; ctx.lineWidth = 22; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(w / 2 - 40, h / 2 + 58);
    ctx.lineTo(w / 2 - 40, h / 2 - 6);
    ctx.arc(w / 2, h / 2 - 6, 40, Math.PI, 0, false);
    ctx.lineTo(w / 2 + 40, h / 2 + 40);
    ctx.stroke();
    ctx.fillStyle = '#15171c';
    ctx.beginPath();
    ctx.moveTo(w / 2 + 40, h / 2 + 72); ctx.lineTo(w / 2 + 16, h / 2 + 36); ctx.lineTo(w / 2 + 64, h / 2 + 36);
    ctx.closePath(); ctx.fill();
  }, { wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping });
}

function bannerTexture(mode) {
  const cfg = {
    drift: { title: 'APEX DRIFT', sub: 'NIGHT PASS', a: '#ffb020', b: '#ff5d2a' },
    f1: { title: 'APEX GRAND PRIX', sub: 'DRS ZONE', a: '#ff2f45', b: '#ffffff' },
    street: { title: 'APEX STREET', sub: 'DUSK RING', a: '#2ad8ff', b: '#ff4fd8' },
  }[mode];
  return canvasTex(1024, 160, (ctx, w, h) => {
    ctx.fillStyle = '#0c0f17'; ctx.fillRect(0, 0, w, h);
    const g = ctx.createLinearGradient(0, 0, w, 0);
    g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.5, cfg.a + '55'); g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = cfg.a; ctx.fillRect(0, 0, w, 8); ctx.fillRect(0, h - 8, w, 8);
    ctx.font = `italic 900 86px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(cfg.title, w / 2, h / 2 - 4);
    ctx.font = `italic 700 34px ${FONT}`; ctx.fillStyle = cfg.b;
    ctx.fillText(cfg.sub, w / 2, h - 28);
  }, { wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping });
}

function neonTexture(text, color1, color2) {
  return canvasTex(512, 128, (ctx, w, h) => {
    ctx.fillStyle = '#0b0a14'; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = color1; ctx.lineWidth = 6; ctx.strokeRect(6, 6, w - 12, h - 12);
    ctx.shadowColor = color1; ctx.shadowBlur = 22;
    ctx.font = `italic 900 76px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = color2 || '#ffffff';
    ctx.fillText(text, w / 2, h / 2 + 4);
    ctx.shadowBlur = 0;
  }, { wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping });
}

function drsTexture() {
  return canvasTex(512, 160, (ctx, w, h) => {
    ctx.fillStyle = '#06161d'; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#2ad8ff'; ctx.lineWidth = 10; ctx.strokeRect(5, 5, w - 10, h - 10);
    ctx.shadowColor = '#2ad8ff'; ctx.shadowBlur = 20;
    ctx.font = `italic 900 100px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = '#54e6ff';
    ctx.fillText('DRS', w / 2, h / 2 + 4);
    ctx.shadowBlur = 0;
  }, { wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping });
}

function crowdTexture() {
  const rnd = mulberry32(99);
  return canvasTex(256, 64, (ctx, w, h) => {
    ctx.fillStyle = '#3b4654'; ctx.fillRect(0, 0, w, h);
    for (let r = 0; r < 4; r++) {
      ctx.fillStyle = r % 2 ? '#4a5666' : '#2e3742';
      ctx.fillRect(0, r * 16, w, 16);
      for (let x = 2; x < w; x += 6) {
        ctx.fillStyle = ['#ff6b6b', '#ffd93d', '#6bcbff', '#f2f2f2', '#b28dff', '#ff9f45'][Math.floor(rnd() * 6)];
        ctx.globalAlpha = 0.7 + rnd() * 0.3;
        ctx.fillRect(x + rnd() * 2, r * 16 + 4 + rnd() * 5, 3.6, 5);
      }
    }
    ctx.globalAlpha = 1;
  }, { wrapS: THREE.RepeatWrapping, wrapT: THREE.ClampToEdgeWrapping });
}

function pitTexture() {
  return canvasTex(512, 64, (ctx, w, h) => {
    ctx.fillStyle = '#d8dde4'; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#1c2028'; ctx.fillRect(0, 0, w, 12);
    const n = 8, bw = w / n;
    for (let i = 0; i < n; i++) {
      ctx.fillStyle = i % 2 ? '#20242c' : '#262b34';
      ctx.fillRect(i * bw + 5, 14, bw - 10, h - 14);
      ctx.fillStyle = ['#ff2f45', '#2ad8ff', '#ffd23a', '#7cff6b'][i % 4];
      ctx.fillRect(i * bw + 5, 14, bw - 10, 6);
      ctx.fillStyle = '#e8edf3'; ctx.font = `900 20px ${FONT}`; ctx.textAlign = 'center';
      ctx.fillText('0' + (i + 1), i * bw + bw / 2, 44);
    }
  }, { wrapS: THREE.RepeatWrapping, wrapT: THREE.ClampToEdgeWrapping });
}

function cloudTexture() {
  const rnd = mulberry32(777);
  return canvasTex(256, 128, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    for (let i = 0; i < 14; i++) {
      const x = 40 + rnd() * (w - 80), y = 46 + rnd() * 40, r = 24 + rnd() * 34;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, 'rgba(255,255,255,0.85)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
  }, { wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping });
}

function moonTexture() {
  return canvasTex(128, 128, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    const g = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    g.addColorStop(0, 'rgba(240,244,255,1)'); g.addColorStop(0.34, 'rgba(226,234,255,1)');
    g.addColorStop(0.4, 'rgba(190,210,255,0.4)'); g.addColorStop(0.62, 'rgba(150,180,255,0.12)'); g.addColorStop(1, 'rgba(150,180,255,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(160,178,214,0.5)';
    ctx.beginPath(); ctx.arc(w * 0.42, h * 0.44, 7, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.arc(w * 0.56, h * 0.55, 4, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.arc(w * 0.5, h * 0.36, 3, 0, 7); ctx.fill();
  }, { wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping });
}

// ---------------------------------------------------------------------------
// Geometry helpers
// ---------------------------------------------------------------------------
function closedRibbon(track, latA, latB, y, material, uvLen) {
  const n = track.n;
  const pos = new Float32Array((n + 1) * 2 * 3);
  const uv = new Float32Array((n + 1) * 2 * 2);
  const idx = [];
  const tmp = {};
  for (let i = 0; i <= n; i++) {
    const ii = i % n;
    const a = track.at(ii, latA, tmp);
    const ax = a.x, az = a.z;
    const b = track.at(ii, latB, tmp);
    const o = i * 6;
    pos[o] = ax; pos[o + 1] = y; pos[o + 2] = az;
    pos[o + 3] = b.x; pos[o + 4] = y; pos[o + 5] = b.z;
    uv[i * 4] = 0; uv[i * 4 + 1] = (i * DS) / uvLen;
    uv[i * 4 + 2] = 1; uv[i * 4 + 3] = (i * DS) / uvLen;
  }
  for (let i = 0; i < n; i++) {
    const a = i * 2, b = i * 2 + 1, c = i * 2 + 2, d = i * 2 + 3;
    idx.push(a, d, b, a, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, material);
  m.frustumCulled = false;
  return m;
}

function segmentedRibbon(track, latA, latB, y, material, uvLen, pred) {
  const n = track.n;
  const pos = [], uv = [], idx = [];
  const tmp = {};
  let v = 0;
  for (let i = 0; i < n; i++) {
    if (!pred(i)) continue;
    const i2 = (i + 1) % n;
    const a = track.at(i, latA, tmp); const ax = a.x, az = a.z;
    const b = track.at(i, latB, tmp); const bx = b.x, bz = b.z;
    const c = track.at(i2, latA, tmp); const cx = c.x, cz = c.z;
    const d = track.at(i2, latB, tmp); const dx = d.x, dz = d.z;
    pos.push(ax, y, az, bx, y, bz, cx, y, cz, dx, y, dz);
    const u0 = (i * DS) / uvLen, u1 = ((i + 1) * DS) / uvLen;
    uv.push(0, u0, 1, u0, 0, u1, 1, u1);
    idx.push(v, v + 3, v + 1, v, v + 2, v + 3);
    v += 4;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, material);
  m.frustumCulled = false;
  return m;
}

function verticalRibbon(track, lat, y0, y1, material, uvLen, pred) {
  const n = track.n;
  const pos = [], uv = [], idx = [];
  const tmp = {};
  let v = 0;
  for (let i = 0; i < n; i++) {
    if (pred && !pred(i)) continue;
    const i2 = (i + 1) % n;
    const a = track.at(i, lat, tmp); const ax = a.x, az = a.z;
    const c = track.at(i2, lat, tmp); const cx = c.x, cz = c.z;
    pos.push(ax, y0, az, ax, y1, az, cx, y0, cz, cx, y1, cz);
    // u runs along the track, v runs up the wall
    const u0 = (i * DS) / uvLen, u1 = ((i + 1) * DS) / uvLen;
    uv.push(u0, 0, u0, 1, u1, 0, u1, 1);
    idx.push(v, v + 2, v + 3, v, v + 3, v + 1);
    v += 4;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, material);
  m.frustumCulled = false;
  return m;
}

// ---------------------------------------------------------------------------
// Main world builder
// ---------------------------------------------------------------------------
export function buildWorld(scene, track, mode) {
  const group = new THREE.Group();
  const disposables = [];
  const trackD = (o) => { disposables.push(o); return o; };
  const add = (m) => { group.add(m); return m; };
  const rnd = mulberry32(mode.length * 733 + 17);
  const half = track.halfWidth;
  const tmp = {};

  // ---------------- sky + fog + lights ----------------
  const skyCfg = {
    drift: { top: 0x03040d, mid: 0x132348, bot: 0x05070f, fog: 0x070b1a, near: 50, far: 300, hemiS: 0x8fa8ff, hemiG: 0x12151f, hemiI: 1.6, dir: 0xaec4ff, dirI: 1.0 },
    f1: { top: 0x135fc4, mid: 0xb9dcf8, bot: 0x6b9cc0, fog: 0xc2dcf4, near: 150, far: 520, hemiS: 0xdff0ff, hemiG: 0x4d7a44, hemiI: 2.0, dir: 0xfff2dc, dirI: 2.4 },
    street: { top: 0x17123c, mid: 0xff8f63, bot: 0x3a2350, fog: 0x4a325e, near: 70, far: 380, hemiS: 0xffc9a3, hemiG: 0x241b38, hemiI: 1.6, dir: 0xffa470, dirI: 1.5 },
  }[mode];
  scene.fog = new THREE.Fog(skyCfg.fog, skyCfg.near, skyCfg.far);

  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: {
      cTop: { value: new THREE.Color(skyCfg.top) },
      cMid: { value: new THREE.Color(skyCfg.mid) },
      cBot: { value: new THREE.Color(skyCfg.bot) },
    },
    vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: 'uniform vec3 cTop; uniform vec3 cMid; uniform vec3 cBot; varying vec3 vP; void main(){ float t = normalize(vP).y; vec3 c = t > 0.0 ? mix(cMid, cTop, pow(clamp(t,0.0,1.0), 0.55)) : mix(cMid, cBot, clamp(-t*4.0,0.0,1.0)); gl_FragColor = vec4(c, 1.0); }',
  });
  trackD(skyMat);
  const sky = new THREE.Mesh(new THREE.SphereGeometry(700, 24, 12), skyMat);
  sky.frustumCulled = false;
  add(sky);

  const hemi = new THREE.HemisphereLight(skyCfg.hemiS, skyCfg.hemiG, skyCfg.hemiI);
  add(hemi);
  const dir = new THREE.DirectionalLight(skyCfg.dir, skyCfg.dirI);
  dir.position.set(80, 140, 60);
  add(dir);

  // celestial body direction relative to the main straight
  const yaw0 = track.yaw[Math.min(track.n - 1, 12)];
  const celAz = yaw0 - 0.35;
  const celDist = 600;

  if (mode === 'drift') {
    // stars
    const starPos = new Float32Array(900 * 3);
    const srnd = mulberry32(2024);
    for (let i = 0; i < 900; i++) {
      const az = srnd() * Math.PI * 2, el = Math.asin(0.08 + srnd() * 0.92);
      const r = 620;
      starPos[i * 3] = Math.cos(el) * Math.sin(az) * r;
      starPos[i * 3 + 1] = Math.sin(el) * r;
      starPos[i * 3 + 2] = Math.cos(el) * Math.cos(az) * r;
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    const sm = new THREE.PointsMaterial({ color: 0xd6e2ff, size: 1.7, sizeAttenuation: false, fog: false, transparent: true, opacity: 0.9, depthWrite: false });
    trackD(sg); trackD(sm);
    const stars = new THREE.Points(sg, sm); stars.frustumCulled = false; add(stars);
    // moon
    const moonTex = trackD(moonTexture());
    const moonMat = trackD(new THREE.SpriteMaterial({ map: moonTex, transparent: true, fog: false, depthWrite: false }));
    const moon = new THREE.Sprite(moonMat);
    moon.position.set(Math.sin(celAz) * celDist, 215, Math.cos(celAz) * celDist);
    moon.scale.setScalar(105);
    add(moon);
  } else if (mode === 'f1') {
    const glowC = makeGlowCanvas(128, 'rgba(255,252,235,1)', 'rgba(255,240,190,0.5)');
    const sunTex = trackD(new THREE.CanvasTexture(glowC)); sunTex.colorSpace = THREE.SRGBColorSpace;
    const sunMat = trackD(new THREE.SpriteMaterial({ map: sunTex, transparent: true, fog: false, depthWrite: false, blending: THREE.AdditiveBlending }));
    const sun = new THREE.Sprite(sunMat);
    sun.position.set(Math.sin(celAz) * celDist, 260, Math.cos(celAz) * celDist);
    sun.scale.setScalar(230);
    add(sun);
    // clouds
    const clTex = trackD(cloudTexture());
    for (let i = 0; i < 9; i++) {
      const m = trackD(new THREE.SpriteMaterial({ map: clTex, transparent: true, opacity: 0.75, fog: false, depthWrite: false }));
      const sp = new THREE.Sprite(m);
      const az = (i / 9) * Math.PI * 2 + rnd() * 0.4;
      const d = 480 + rnd() * 120;
      sp.position.set(Math.sin(az) * d, 120 + rnd() * 120, Math.cos(az) * d);
      sp.scale.set(180 + rnd() * 120, 70 + rnd() * 40, 1);
      add(sp);
    }
  } else {
    // dusk sun low on horizon
    const glowC = makeGlowCanvas(128, 'rgba(255,225,160,1)', 'rgba(255,140,80,0.55)');
    const sunTex = trackD(new THREE.CanvasTexture(glowC)); sunTex.colorSpace = THREE.SRGBColorSpace;
    const sunMat = trackD(new THREE.SpriteMaterial({ map: sunTex, transparent: true, fog: false, depthWrite: false, blending: THREE.AdditiveBlending }));
    const sun = new THREE.Sprite(sunMat);
    sun.position.set(Math.sin(celAz) * 600, 55, Math.cos(celAz) * 600);
    sun.scale.setScalar(300);
    add(sun);
  }

  // ---------------- ground, road, shoulders ----------------
  const groundColor = { drift: 0x0b1511, f1: 0x3f7d3f, street: 0x231f31 }[mode];
  const groundMat = trackD(new THREE.MeshLambertMaterial({ color: groundColor }));
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(1800, 1800), groundMat);
  ground.rotation.x = -Math.PI / 2; ground.position.y = -0.08;
  add(ground);

  const roadMat = trackD(new THREE.MeshLambertMaterial({ map: trackD(roadTexture(mode)) }));
  add(closedRibbon(track, -half, half, 0, roadMat, 8));

  const shoulderColor = { drift: 0x1a1c22, f1: 0x454c56, street: 0x2f2b3a }[mode];
  const shMat = trackD(new THREE.MeshLambertMaterial({ color: shoulderColor }));
  add(closedRibbon(track, -half - 1.15, -half, -0.02, shMat, 8));
  add(closedRibbon(track, half, half + 1.15, -0.02, shMat, 8));

  // ---------------- start line + gantry ----------------
  const stTex = trackD(checkerTexture());
  const stMat = trackD(new THREE.MeshBasicMaterial({ map: stTex }));
  {
    const g = new THREE.BufferGeometry();
    const pA = track.pointAt(-0.9, -half, {}), pB = track.pointAt(-0.9, half, {});
    const pC = track.pointAt(0.9, -half, {}), pD = track.pointAt(0.9, half, {});
    g.setAttribute('position', new THREE.Float32BufferAttribute([
      pA.x, 0.02, pA.z, pB.x, 0.02, pB.z, pC.x, 0.02, pC.z, pD.x, 0.02, pD.z,
    ], 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 1, 1], 2));
    g.setIndex([0, 3, 1, 0, 2, 3]);
    g.computeVertexNormals();
    trackD(g);
    add(new THREE.Mesh(g, stMat));
  }

  const gantry = new THREE.Group();
  const p0 = track.pointAt(0, 0, {});
  gantry.position.set(p0.x, 0, p0.z);
  gantry.rotation.y = p0.yaw;
  add(gantry);
  const postMat = trackD(new THREE.MeshLambertMaterial({ color: mode === 'f1' ? 0x23262d : 0x1d2029 }));
  const postGeo = trackD(new THREE.BoxGeometry(0.34, 6.6, 0.34));
  for (const sx of [-1, 1]) {
    const post = new THREE.Mesh(postGeo, postMat);
    post.position.set(sx * (half + 1.5), 3.3, 0);
    gantry.add(post);
  }
  const beam = new THREE.Mesh(trackD(new THREE.BoxGeometry((half + 1.5) * 2 + 0.6, 0.6, 0.44)), postMat);
  beam.position.set(0, 6.25, 0); gantry.add(beam);
  // banner (faces oncoming drivers: rotate PI so its front faces -z local)
  const banMat = trackD(new THREE.MeshBasicMaterial({ map: trackD(bannerTexture(mode)), side: THREE.DoubleSide }));
  const banner = new THREE.Mesh(trackD(new THREE.PlaneGeometry(half * 2 + 0.4, 1.55)), banMat);
  banner.position.set(0, 5.15, -0.05); banner.rotation.y = Math.PI;
  gantry.add(banner);

  const gantryMats = [];
  const gantryGlows = [];
  if (mode === 'f1') {
    const pod = new THREE.Mesh(trackD(new THREE.BoxGeometry(4.2, 1.05, 0.34)), trackD(new THREE.MeshLambertMaterial({ color: 0x0c0e12 })));
    pod.position.set(0, 7.1, -0.05); gantry.add(pod);
    const stick = new THREE.Mesh(trackD(new THREE.BoxGeometry(0.24, 0.5, 0.24)), postMat);
    stick.position.set(0, 6.75, 0); gantry.add(stick);
    const circleGeo = trackD(new THREE.CircleGeometry(0.3, 14));
    for (let i = 0; i < 5; i++) {
      const m = trackD(new THREE.MeshBasicMaterial({ color: 0x1d0f0f }));
      const c = new THREE.Mesh(circleGeo, m);
      c.position.set((i - 2) * 0.82, 7.1, -0.24);
      c.rotation.y = Math.PI;
      gantry.add(c);
      gantryMats.push(m);
    }
    const gt = trackD(new THREE.CanvasTexture(makeGlowCanvas(64)));
    gt.colorSpace = THREE.SRGBColorSpace;
    for (let i = 0; i < 5; i++) {
      const gm = trackD(new THREE.SpriteMaterial({ map: gt, color: 0xff2222, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
      const sp = new THREE.Sprite(gm);
      sp.position.set((i - 2) * 0.82, 7.1, -0.45);
      sp.scale.setScalar(1.5);
      gantry.add(sp); gantryGlows.push(sp);
    }
  }

  // ---------------- shared lamp glow texture ----------------
  const glowTexC = trackD(new THREE.CanvasTexture(makeGlowCanvas(128, 'rgba(255,255,255,1)', 'rgba(255,255,255,0.32)')));
  glowTexC.colorSpace = THREE.SRGBColorSpace;
  const poolTexC = trackD(new THREE.CanvasTexture(makeGlowCanvas(128, 'rgba(255,255,255,0.95)', 'rgba(255,255,255,0.28)')));
  poolTexC.colorSpace = THREE.SRGBColorSpace;

  // validity helper: is a world point at intended lat really clear of the road?
  const isRoadsideClear = (px_, pz_, minLat) => {
    const r = track.nearest(px_, pz_, null);
    return Math.abs(r.lat) >= minLat;
  };

  const lampSpots = [];
  const addStreetLamps = (spacing, margin, color, glowColor, glowSize, poolScale, poolOpacity, poleColor) => {
    const poleMat = trackD(new THREE.MeshLambertMaterial({ color: poleColor }));
    const headMat = trackD(new THREE.MeshBasicMaterial({ color }));
    const poleGeo = trackD(new THREE.CylinderGeometry(0.085, 0.12, 7.4, 6));
    const armGeo = trackD(new THREE.BoxGeometry(0.09, 0.09, 1.7));
    const headGeo = trackD(new THREE.BoxGeometry(0.34, 0.12, 0.62));
    const spots = [];
    for (let s = 10; s < track.L; s += spacing) {
      for (const side of [-1, 1]) {
        const ss = s + (side > 0 ? spacing * 0.5 : 0);
        const lat = side * (half + margin);
        const p = track.pointAt(ss, lat, {});
        if (!isRoadsideClear(p.x, p.z, half + 1.6)) continue;
        spots.push({ x: p.x, z: p.z, yaw: p.yaw, side });
      }
    }
    const N = spots.length;
    const poles = new THREE.InstancedMesh(poleGeo, poleMat, N);
    const arms = new THREE.InstancedMesh(armGeo, poleMat, N);
    const heads = new THREE.InstancedMesh(headGeo, headMat, N);
    const dummy = new THREE.Object3D();
    const gpos = new Float32Array(N * 3);
    const poolGeo = trackD(new THREE.PlaneGeometry(1, 1)); poolGeo.rotateX(-Math.PI / 2);
    const poolMat = trackD(new THREE.MeshBasicMaterial({ map: poolTexC, color: glowColor, transparent: true, opacity: poolOpacity, depthWrite: false, blending: THREE.AdditiveBlending }));
    const pools = new THREE.InstancedMesh(poolGeo, poolMat, N);
    spots.forEach((sp, i) => {
      // local right of track = (cos yaw, -sin yaw); lamp arm points toward road (opposite side)
      const rx_ = Math.cos(sp.yaw), rz_ = -Math.sin(sp.yaw);
      const inward = -sp.side;
      dummy.position.set(sp.x, 3.7, sp.z); dummy.rotation.set(0, sp.yaw, 0); dummy.scale.set(1, 1, 1);
      dummy.updateMatrix(); poles.setMatrixAt(i, dummy.matrix);
      const ax = sp.x + rx_ * inward * 0.8, az = sp.z + rz_ * inward * 0.8;
      dummy.position.set(ax, 7.35, az); dummy.rotation.set(0, sp.yaw + Math.PI / 2, 0);
      dummy.updateMatrix(); arms.setMatrixAt(i, dummy.matrix);
      const hx = sp.x + rx_ * inward * 1.55, hz = sp.z + rz_ * inward * 1.55;
      dummy.position.set(hx, 7.2, hz); dummy.rotation.set(0, sp.yaw, 0);
      dummy.updateMatrix(); heads.setMatrixAt(i, dummy.matrix);
      gpos[i * 3] = hx; gpos[i * 3 + 1] = 7.1; gpos[i * 3 + 2] = hz;
      dummy.position.set(sp.x + rx_ * inward * 3.2, 0.06, sp.z + rz_ * inward * 3.2);
      dummy.rotation.set(0, 0, 0); dummy.scale.set(poolScale, 1, poolScale);
      dummy.updateMatrix(); pools.setMatrixAt(i, dummy.matrix);
    });
    poles.instanceMatrix.needsUpdate = true; arms.instanceMatrix.needsUpdate = true;
    heads.instanceMatrix.needsUpdate = true; pools.instanceMatrix.needsUpdate = true;
    poles.frustumCulled = false; arms.frustumCulled = false; heads.frustumCulled = false; pools.frustumCulled = false;
    add(poles); add(arms); add(heads); add(pools);
    const gg = new THREE.BufferGeometry();
    gg.setAttribute('position', new THREE.BufferAttribute(gpos, 3));
    const gm = new THREE.PointsMaterial({ map: glowTexC, color: glowColor, size: glowSize, sizeAttenuation: true, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
    trackD(gg); trackD(gm);
    const pts = new THREE.Points(gg, gm); pts.frustumCulled = false;
    add(pts);
    lampSpots.push(...spots);
    return spots;
  };

  // ---------------- curve warning signs ----------------
  const addCurveSigns = (thresh, hairpinThresh, minGap = 14) => {
    const chevL = trackD(new THREE.MeshBasicMaterial({ map: trackD(chevronTexture('L')), transparent: true, side: THREE.DoubleSide }));
    const chevR = trackD(new THREE.MeshBasicMaterial({ map: trackD(chevronTexture('R')), transparent: true, side: THREE.DoubleSide }));
    const hairM = trackD(new THREE.MeshBasicMaterial({ map: trackD(hairpinTexture()), transparent: true, alphaTest: 0.25, side: THREE.DoubleSide }));
    const postM = trackD(new THREE.MeshLambertMaterial({ color: 0x30343d }));
    const postG = trackD(new THREE.BoxGeometry(0.1, 2.2, 0.1));
    const chevG = trackD(new THREE.PlaneGeometry(2.1, 0.92));
    const hairG = trackD(new THREE.PlaneGeometry(1.55, 1.55));
    const n = track.n;
    let last = -999;
    let count = 0;
    for (let i = 0; i < n && count < 26; i++) {
      const k = track.kappa[i];
      const ak = Math.abs(k);
      if (ak < thresh) continue;
      if (ak < Math.abs(track.kappa[(i - 1 + n) % n]) || ak < Math.abs(track.kappa[(i + 1) % n])) continue;
      if (i - last < minGap && i - last > 0) continue;
      last = i;
      const placeI = (i - 8 + n) % n;
      const side = k > 0 ? -1 : 1; // outside of the corner
      const lat = side * (half + (mode === 'f1' ? 5.0 : 1.95));
      const p = track.at(placeI, lat, {});
      if (!isRoadsideClear(p.x, p.z, half + 1.2)) continue;
      const g = new THREE.Group();
      g.position.set(p.x, 0, p.z);
      g.rotation.y = p.yaw + Math.PI; // face oncoming traffic
      const post = new THREE.Mesh(postG, postM);
      post.position.y = 1.1; g.add(post);
      if (ak >= hairpinThresh) {
        const board = new THREE.Mesh(hairG, hairM);
        board.position.y = 1.9; g.add(board);
      } else {
        // k > 0 bends toward car-local +x, i.e. the driver's LEFT -> left-pointing chevrons
        const board = new THREE.Mesh(chevG, k > 0 ? chevL : chevR);
        board.position.y = 1.85; g.add(board);
      }
      add(g);
      count++;
    }
  };

  // ==========================================================================
  // MODE: DRIFT — night mountain pass
  // ==========================================================================
  if (mode === 'drift') {
    // guard rails
    const gTex = trackD(guardTexture());
    const gMat = trackD(new THREE.MeshLambertMaterial({ map: gTex, side: THREE.DoubleSide, color: 0x8f98a6 }));
    add(verticalRibbon(track, -half - 1.15, 0.1, 0.85, gMat, 5));
    add(verticalRibbon(track, half + 1.15, 0.1, 0.85, gMat, 5));
    const railMat = trackD(new THREE.MeshLambertMaterial({ color: 0xcfd7e2, side: THREE.DoubleSide }));
    add(verticalRibbon(track, -half - 1.15, 0.85, 0.95, railMat, 5));
    add(verticalRibbon(track, half + 1.15, 0.85, 0.95, railMat, 5));

    // warm street lamps + glow + light pools
    addStreetLamps(46, 2.35, 0xffc477, 0xff9a3d, 4.8, 13, 0.30, 0x1a1d26);

    // tiny reflector studs along both edges
    {
      const arr = [];
      for (let i = 0; i < track.n; i += 7) {
        for (const side of [-1, 1]) {
          const p = track.at(i, side * (half + 0.85), tmp);
          arr.push(p.x, 0.55, p.z);
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3));
      const m = new THREE.PointsMaterial({ map: glowTexC, color: 0xffb347, size: 0.75, sizeAttenuation: true, transparent: true, opacity: 0.95, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
      trackD(g); trackD(m);
      const pts = new THREE.Points(g, m); pts.frustumCulled = false; add(pts);
    }

    // pine trees
    {
      const coneGeo = trackD(new THREE.ConeGeometry(1, 1, 6));
      const treeMat = trackD(new THREE.MeshLambertMaterial({ color: 0x0c211b }));
      const count = 300;
      const inst = new THREE.InstancedMesh(coneGeo, treeMat, count);
      const dummy = new THREE.Object3D();
      let placed = 0, guard = 0;
      while (placed < count && guard < 4000) {
        guard++;
        const i = Math.floor(rnd() * track.n);
        const side = rnd() < 0.5 ? -1 : 1;
        const lat = side * (half + 3.5 + rnd() * 26);
        const p = track.at(i, lat, {});
        if (Math.hypot(p.x, p.z) > track.radius + 70) continue;
        const r = track.nearest(p.x, p.z, null);
        if (Math.abs(r.lat) < half + 2.8) continue;
        const h = 5 + rnd() * 7.5, rad = h * (0.2 + rnd() * 0.1);
        dummy.position.set(p.x, h / 2 - 0.05, p.z);
        dummy.scale.set(rad, h, rad);
        dummy.rotation.set(0, rnd() * 3, 0);
        dummy.updateMatrix();
        inst.setMatrixAt(placed++, dummy.matrix);
      }
      inst.count = placed;
      inst.instanceMatrix.needsUpdate = true;
      inst.frustumCulled = false;
      add(inst);
    }

    // mountain silhouettes
    {
      const mGeo = trackD(new THREE.ConeGeometry(1, 1, 5));
      const mMat = trackD(new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false }));
      const N = 34;
      const inst = new THREE.InstancedMesh(mGeo, mMat, N);
      const dummy = new THREE.Object3D();
      const col = new THREE.Color();
      for (let i = 0; i < N; i++) {
        const az = (i / N) * Math.PI * 2 + rnd() * 0.18;
        const d = track.radius + 110 + rnd() * 230;
        const h = 55 + rnd() * 110;
        const rad = 70 + rnd() * 90;
        dummy.position.set(Math.sin(az) * d, h / 2 - 6, Math.cos(az) * d);
        dummy.rotation.set(0, rnd() * 3, 0);
        dummy.scale.set(rad, h, rad);
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);
        const t = rnd();
        col.setRGB(lerp(0.004, 0.014, t), lerp(0.008, 0.024, t), lerp(0.028, 0.075, t));
        inst.setColorAt(i, col);
      }
      inst.instanceMatrix.needsUpdate = true; if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
      inst.frustumCulled = false;
      add(inst);
    }

    addCurveSigns(1 / 70, 1 / 19, 12);
  }

  // ==========================================================================
  // MODE: F1 — grand prix circuit
  // ==========================================================================
  if (mode === 'f1') {
    // tarmac run-off between kerbs and barriers
    const runoffMat = trackD(new THREE.MeshLambertMaterial({ color: 0x48505b }));
    add(closedRibbon(track, -half - 4.45, -half - 1.3, -0.015, runoffMat, 8));
    add(closedRibbon(track, half + 1.3, half + 4.45, -0.015, runoffMat, 8));
    // curbs on corners
    const curbMat = trackD(new THREE.MeshLambertMaterial({ map: trackD(curbTexture()), side: THREE.DoubleSide }));
    const curbPred = (i) => Math.abs(track.kappa[i]) > 0.0095;
    add(segmentedRibbon(track, -half - 1.3, -half, 0.045, curbMat, 2.4, curbPred));
    add(segmentedRibbon(track, half, half + 1.3, 0.045, curbMat, 2.4, curbPred));

    // sponsor barrier walls — the right-hand ribbon is seen from the opposite side of the
    // same u-direction, so flip U on its own texture to keep the lettering readable.
    const wallTexL = trackD(sponsorWallTexture());
    const wallTexR = trackD(sponsorWallTexture());
    wallTexR.wrapS = THREE.RepeatWrapping;
    wallTexR.repeat.x = -1;
    wallTexR.offset.x = 1;
    wallTexR.needsUpdate = true;
    const wallMatL = trackD(new THREE.MeshLambertMaterial({ map: wallTexL, side: THREE.DoubleSide }));
    const wallMatR = trackD(new THREE.MeshLambertMaterial({ map: wallTexR, side: THREE.DoubleSide }));
    // lat < 0 is the ribbon on the driver's right-hand side (seen from the opposite face) -> flipped texture
    add(verticalRibbon(track, -half - 4.45, 0.05, 1.05, wallMatR, 22));
    add(verticalRibbon(track, half + 4.45, 0.05, 1.05, wallMatL, 22));

    // tire barriers at outside of sharp corners
    {
      const cylGeo = trackD(new THREE.CylinderGeometry(0.55, 0.55, 0.75, 8));
      const mat = trackD(new THREE.MeshLambertMaterial({ color: 0xffffff }));
      const n = track.n;
      const list = [];
      for (let i = 0; i < n; i++) {
        const ak = Math.abs(track.kappa[i]);
        if (ak < 0.022) continue;
        if (ak < Math.abs(track.kappa[(i - 1 + n) % n]) || ak < Math.abs(track.kappa[(i + 1) % n])) continue;
        const side = track.kappa[i] > 0 ? -1 : 1;
        for (let d = -5; d <= 5; d++) {
          const ii = (i + d + n) % n;
          const p = track.at(ii, side * (half + 5.15), {});
          list.push({ x: p.x, z: p.z, yaw: p.yaw, c: Math.abs(d) % 2 });
        }
      }
      const inst = new THREE.InstancedMesh(cylGeo, mat, list.length);
      const dummy = new THREE.Object3D(); const col = new THREE.Color();
      list.forEach((t, k) => {
        dummy.position.set(t.x, 0.375, t.z); dummy.rotation.set(0, 0, 0); dummy.scale.set(1, 1, 1); dummy.updateMatrix();
        inst.setMatrixAt(k, dummy.matrix);
        col.setHex(t.c ? 0xf2f4f7 : 0xe0252b); inst.setColorAt(k, col);
      });
      inst.instanceMatrix.needsUpdate = true; if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
      inst.frustumCulled = false; add(inst);
    }

    // grandstand + pit building along main straight
    {
      const crowdT = trackD(crowdTexture()); crowdT.repeat.set(6, 1);
      const gsMat = trackD(new THREE.MeshLambertMaterial({ map: crowdT }));
      const darkM = trackD(new THREE.MeshLambertMaterial({ color: 0x30363f }));
      // left side grandstand (s from 30 to 170)
      const sMid = 100;
      const pL = track.pointAt(sMid, -(half + 13.5), {});
      const gs = new THREE.Group(); gs.position.set(pL.x, 0, pL.z); gs.rotation.y = pL.yaw;
      const base = new THREE.Mesh(trackD(new THREE.BoxGeometry(11, 2.2, 130)), darkM); base.position.y = 1.1; gs.add(base);
      const stand = new THREE.Mesh(trackD(new THREE.BoxGeometry(9.5, 7.5, 126)), gsMat); stand.position.set(0.6, 5.6, 0); gs.add(stand);
      const roof = new THREE.Mesh(trackD(new THREE.BoxGeometry(12, 0.5, 132)), darkM); roof.position.set(0, 11.6, 0); gs.add(roof);
      add(gs);
      // right side pit building
      const pR = track.pointAt(sMid, half + 11.2, {});
      const pit = new THREE.Group(); pit.position.set(pR.x, 0, pR.z); pit.rotation.y = pR.yaw;
      const pitT = trackD(pitTexture()); pitT.repeat.set(5, 1);
      const pitMat = trackD(new THREE.MeshLambertMaterial({ map: pitT }));
      const body = new THREE.Mesh(trackD(new THREE.BoxGeometry(9, 6.5, 128)), pitMat); body.position.y = 3.25; pit.add(body);
      const proof = new THREE.Mesh(trackD(new THREE.BoxGeometry(11, 0.45, 130)), darkM); proof.position.set(-1, 6.8, 0); pit.add(proof);
      const tower = new THREE.Mesh(trackD(new THREE.BoxGeometry(3.5, 7, 22)), darkM); tower.position.set(0.8, 10.2, 10); pit.add(tower);
      add(pit);
    }

    // DRS zone gates + painted cyan edge lines
    {
      const dz = track.drsZone;
      const dMat = trackD(new THREE.MeshBasicMaterial({ map: trackD(drsTexture()), side: THREE.DoubleSide }));
      const pMat = trackD(new THREE.MeshLambertMaterial({ color: 0x1b1e25 }));
      const pGeo = trackD(new THREE.BoxGeometry(0.3, 5.6, 0.3));
      const bGeo = trackD(new THREE.BoxGeometry((half + 1.46) * 2 + 0.5, 0.4, 0.36));
      for (const s of [dz.s0 - 16, dz.s1 + 4]) {
        const pp = track.pointAt(s, 0, {});
        const g = new THREE.Group(); g.position.set(pp.x, 0, pp.z); g.rotation.y = pp.yaw;
        for (const sx of [-1, 1]) {
          const post = new THREE.Mesh(pGeo, pMat); post.position.set(sx * (half + 1.46), 2.8, 0); g.add(post);
        }
        const beam = new THREE.Mesh(bGeo, pMat); beam.position.set(0, 5.45, 0); g.add(beam);
        const board = new THREE.Mesh(trackD(new THREE.PlaneGeometry(3.4, 1.1)), dMat);
        board.position.set(0, 4.7, -0.05); board.rotation.y = Math.PI; g.add(board);
        add(g);
      }
      const cyanMat = trackD(new THREE.MeshBasicMaterial({ color: 0x2ad8ff }));
      const zonePred = (i) => {
        const s = i * DS;
        return s >= dz.s0 && s <= dz.s1;
      };
      add(segmentedRibbon(track, -half - 0.32, -half - 0.12, 0.05, cyanMat, 2, zonePred));
      add(segmentedRibbon(track, half + 0.12, half + 0.32, 0.05, cyanMat, 2, zonePred));
    }

    // big sponsor billboards outside corners
    {
      const texts = [['NOVA', '#ff2d55', '#ffffff'], ['VOLT', '#2ad8ff', '#e9fbff'], ['ORBIT', '#ffd23a', '#fff7d6'], ['LUMEN', '#7c5cff', '#f1ecff'], ['KINETIC', '#ff7a1a', '#fff1e3'], ['APEX', '#ffffff', '#ffffff']];
      const boardGeo = trackD(new THREE.PlaneGeometry(11, 2.75));
      const postGeo2 = trackD(new THREE.BoxGeometry(0.25, 3.4, 0.25));
      const pm = trackD(new THREE.MeshLambertMaterial({ color: 0x2a2f38 }));
      let placed = 0;
      for (let k = 0; k < 20 && placed < 8; k++) {
        const s = (k / 20) * track.L + 40;
        const p = track.pointAt(s, 0, {});
        const kappa = p.kappa;
        if (Math.abs(kappa) < 0.014) continue;
        const side = kappa > 0 ? -1 : 1;
        const lat = side * (half + 8.5);
        const pp = track.pointAt(s, lat, {});
        if (!isRoadsideClear(pp.x, pp.z, half + 5.5)) continue;
        const t = texts[placed % texts.length];
        const mat = trackD(new THREE.MeshBasicMaterial({ map: trackD(neonTexture(t[0], t[1], t[2])), side: THREE.DoubleSide }));
        const b = new THREE.Mesh(boardGeo, mat);
        b.position.set(pp.x, 3.9, pp.z);
        // face track centre: normal toward -side*right
        const rx_ = Math.cos(pp.yaw), rz_ = -Math.sin(pp.yaw);
        b.rotation.y = pp.yaw + (side > 0 ? Math.PI / 2 : -Math.PI / 2);
        add(b);
        for (const sx of [-1, 1]) {
          const post = new THREE.Mesh(postGeo2, pm);
          post.position.set(pp.x + Math.cos(pp.yaw) * sx * 4.2 + rx_ * side * 0.1, 1.7, pp.z - Math.sin(pp.yaw) * sx * 4.2 + rz_ * side * 0.1);
          add(post);
        }
        placed++;
      }
    }

    // trees outside the barriers
    {
      const coneGeo = trackD(new THREE.ConeGeometry(1, 1, 6));
      const treeMat = trackD(new THREE.MeshLambertMaterial({ color: 0x2e6b30 }));
      const count = 90;
      const inst = new THREE.InstancedMesh(coneGeo, treeMat, count);
      const dummy = new THREE.Object3D();
      let placed = 0, guard = 0;
      while (placed < count && guard < 2000) {
        guard++;
        const i = Math.floor(rnd() * track.n);
        const side = rnd() < 0.5 ? -1 : 1;
        const lat = side * (half + 9 + rnd() * 30);
        const p = track.at(i, lat, {});
        if (Math.hypot(p.x, p.z) > track.radius + 90) continue;
        const r = track.nearest(p.x, p.z, null);
        if (Math.abs(r.lat) < half + 8) continue;
        const h = 4.5 + rnd() * 4.5, rad = h * 0.28;
        dummy.position.set(p.x, h / 2, p.z); dummy.scale.set(rad, h, rad); dummy.rotation.set(0, rnd() * 3, 0); dummy.updateMatrix();
        inst.setMatrixAt(placed++, dummy.matrix);
      }
      inst.count = placed; inst.instanceMatrix.needsUpdate = true; inst.frustumCulled = false; add(inst);
    }
  }

  // ==========================================================================
  // MODE: STREET — dusk city ring
  // ==========================================================================
  if (mode === 'street') {
    // sidewalk
    const walkMat = trackD(new THREE.MeshLambertMaterial({ color: 0x4a4659 }));
    add(closedRibbon(track, -half - 3.1, -half - 1.4, 0.02, walkMat, 8));
    add(closedRibbon(track, half + 1.4, half + 3.1, 0.02, walkMat, 8));
    // neon barrier walls
    const bMat = trackD(new THREE.MeshLambertMaterial({ map: trackD(barrierNeonTexture()), side: THREE.DoubleSide }));
    add(verticalRibbon(track, -half - 1.35, 0.05, 0.95, bMat, 7));
    add(verticalRibbon(track, half + 1.35, 0.05, 0.95, bMat, 7));

    // street lamps
    addStreetLamps(52, 3.25, 0xffe2b0, 0xffb968, 5.0, 14, 0.34, 0x22202e);

    // skyline ring (window-lit towers)
    {
      const winT = trackD(windowTexture());
      const bMat2 = trackD(new THREE.MeshLambertMaterial({ map: winT, color: 0x8f8fb0, emissive: 0xffffff, emissiveMap: winT, emissiveIntensity: 0.5 }));
      const boxGeo = trackD(new THREE.BoxGeometry(1, 1, 1));
      const N = 120;
      const inst = new THREE.InstancedMesh(boxGeo, bMat2, N);
      const dummy = new THREE.Object3D();
      let placed = 0, guard = 0;
      while (placed < 60 && guard < 800) {
        guard++;
        const az = rnd() * Math.PI * 2;
        const d = track.radius + 25 + rnd() * 150;
        const w = 12 + rnd() * 14, h = 16 + rnd() * 48;
        const px_ = Math.sin(az) * d, pz_ = Math.cos(az) * d;
        const r = track.nearest(px_, pz_, null);
        if (Math.abs(r.lat) < half + 14) continue;
        dummy.position.set(px_, h / 2 - 0.1, pz_); dummy.rotation.set(0, rnd() * 0.6 - 0.3, 0); dummy.scale.set(w, h, w * (0.7 + rnd() * 0.5)); dummy.updateMatrix();
        inst.setMatrixAt(placed++, dummy.matrix);
      }
      // roadside mid-rise buildings
      guard = 0;
      while (placed < 100 && guard < 1600) {
        guard++;
        const i = Math.floor(rnd() * track.n);
        const side = rnd() < 0.5 ? -1 : 1;
        const lat = side * (half + 9 + rnd() * 16);
        const p = track.at(i, lat, {});
        if (Math.hypot(p.x, p.z) > track.radius + 45) continue;
        const r = track.nearest(p.x, p.z, null);
        if (Math.abs(r.lat) < half + 7.5) continue;
        const w = 7 + rnd() * 8, h = 6 + rnd() * 16;
        dummy.position.set(p.x, h / 2, p.z); dummy.rotation.set(0, p.yaw, 0); dummy.scale.set(w, h, w * (0.7 + rnd() * 0.4)); dummy.updateMatrix();
        inst.setMatrixAt(placed++, dummy.matrix);
      }
      inst.count = placed; inst.instanceMatrix.needsUpdate = true; inst.frustumCulled = false; add(inst);
    }

    // neon billboards
    {
      const texts = [['NOVA', '#ff4fd8', '#ffe3fb'], ['VOLT', '#2ad8ff', '#e3fbff'], ['ORBIT', '#ffd23a', '#fff6d2'], ['LUMEN', '#7c5cff', '#efeaff'], ['KINETIC', '#ff8a1e', '#fff0e0'], ['APEX', '#ff4fd8', '#ffffff']];
      const boardGeo = trackD(new THREE.PlaneGeometry(10.5, 2.6));
      const postGeo2 = trackD(new THREE.BoxGeometry(0.24, 3.2, 0.24));
      const pm = trackD(new THREE.MeshLambertMaterial({ color: 0x242031 }));
      let placed = 0;
      for (let k = 0; k < 24 && placed < 10; k++) {
        const s = (k / 24) * track.L + 30;
        const p = track.pointAt(s, 0, {});
        if (Math.abs(p.kappa) < 0.012 && k % 2) continue;
        const side = p.kappa > 0 ? -1 : 1;
        const pp = track.pointAt(s, side * (half + 6.2), {});
        if (!isRoadsideClear(pp.x, pp.z, half + 3.6)) continue;
        const t = texts[placed % texts.length];
        const mat = trackD(new THREE.MeshBasicMaterial({ map: trackD(neonTexture(t[0], t[1], t[2])), side: THREE.DoubleSide }));
        const b = new THREE.Mesh(boardGeo, mat);
        b.position.set(pp.x, 3.7, pp.z);
        b.rotation.y = pp.yaw + (side > 0 ? Math.PI / 2 : -Math.PI / 2);
        add(b);
        const rx_ = Math.cos(pp.yaw), rz_ = -Math.sin(pp.yaw);
        for (const sx of [-1, 1]) {
          const post = new THREE.Mesh(postGeo2, pm);
          post.position.set(pp.x + Math.cos(pp.yaw) * sx * 4.1 + rx_ * side * 0.1, 1.6, pp.z - Math.sin(pp.yaw) * sx * 4.1 + rz_ * side * 0.1);
          add(post);
        }
        placed++;
      }
    }

    // trees
    {
      const coneGeo = trackD(new THREE.ConeGeometry(1, 1, 6));
      const treeMat = trackD(new THREE.MeshLambertMaterial({ color: 0x173322 }));
      const count = 110;
      const inst = new THREE.InstancedMesh(coneGeo, treeMat, count);
      const dummy = new THREE.Object3D();
      let placed = 0, guard = 0;
      while (placed < count && guard < 2500) {
        guard++;
        const i = Math.floor(rnd() * track.n);
        const side = rnd() < 0.5 ? -1 : 1;
        const lat = side * (half + 3.6 + rnd() * 12);
        const p = track.at(i, lat, {});
        if (Math.hypot(p.x, p.z) > track.radius + 30) continue;
        const r = track.nearest(p.x, p.z, null);
        if (Math.abs(r.lat) < half + 3.3) continue;
        const h = 3.5 + rnd() * 3.5, rad = h * 0.3;
        dummy.position.set(p.x, h / 2, p.z); dummy.scale.set(rad, h, rad); dummy.rotation.set(0, rnd() * 3, 0); dummy.updateMatrix();
        inst.setMatrixAt(placed++, dummy.matrix);
      }
      inst.count = placed; inst.instanceMatrix.needsUpdate = true; inst.frustumCulled = false; add(inst);
    }

    addCurveSigns(1 / 32, 1 / 19, 16);
  }

  // ---------------- world API ----------------
  scene.add(group);
  const world = {
    mode,
    group,
    setGantry(n) {
      if (!gantryMats.length) return;
      for (let i = 0; i < 5; i++) {
        if (n === 6) { gantryMats[i].color.setHex(0x2aff6a); gantryGlows[i].material.color.setHex(0x2aff6a); gantryGlows[i].material.opacity = 0.85; }
        else if (i < n) { gantryMats[i].color.setHex(0xff2626); gantryGlows[i].material.color.setHex(0xff2222); gantryGlows[i].material.opacity = 0.85; }
        else { gantryMats[i].color.setHex(0x1d0f0f); gantryGlows[i].material.opacity = 0; }
      }
    },
    update(dt, elapsed) {},
    dispose() {
      scene.remove(group);
      group.traverse((o) => {
        if (o.geometry) o.geometry.dispose();
        if (o.material) {
          const mats = Array.isArray(o.material) ? o.material : [o.material];
          for (const m of mats) { if (m.map && m.map.dispose) m.map.dispose(); m.dispose(); }
        }
      });
      for (const d of disposables) { if (d && d.dispose) d.dispose(); }
      scene.fog = null;
    },
  };
  return world;
}
