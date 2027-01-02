// Procedural scenery / lighting / sky for each racing mode and v9 map theme.
import * as THREE from '../vendor/three.module.min.js';
import { GLTFLoader } from '../vendor/loaders/GLTFLoader.js';
import { DRACOLoader } from '../vendor/loaders/DRACOLoader.js';
import { MeshoptDecoder } from '../vendor/libs/meshopt_decoder.module.js';
import { clamp, lerp, makeCanvas, makeGlowCanvas, paintRadialGlow, parseRGBA, mulberry32, mod, IS_LOW_MEM } from './util.js?v=34';
import { getCarEnvMap } from './car.js?v=34';
import { setModelEnvMap } from './models.js?v=34';
import { enhanceWorld27 } from './world27.js?v=34';
import { mergeGeometries } from '../vendor/utils/BufferGeometryUtils.js';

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
const ROAD_STYLE = {
  touge:  { base: '#23262e', edge: '#e9e2cf', center: '#ffb937', centerLen: 0.42, wet: 0 },
  harbor: { base: '#1f2833', edge: '#dff6ff', center: '#27d7ff', centerLen: 0.38, wet: 0.12 },
  canyon: { base: '#3a2f2a', edge: '#ffe2b0', center: '#ffb937', centerLen: 0.34, wet: 0 },
  rain:   { base: '#1c212b', edge: '#e9f1fb', center: '#e9edf2', centerLen: 0.36, wet: 0.3 },
  // v30 — F1 GP golden-hour clarity: mid-gray tarmac albedo, crisp wide white edge lines, faint racing-line sheen
  apexgp: { base: '#535964', edge: '#ffffff', center: null, centerLen: 0, wet: 0, groove: 0.12, line: 0.065, edgeW: 0.030, edgeOff: 0.036, wear: 0.22 },
  monaco: { base: '#282b32', edge: '#f4f7fa', center: null, centerLen: 0, wet: 0.16 },
  drift:  { base: '#23262e', edge: '#e9e2cf', center: '#ffb937', centerLen: 0.42, wet: 0 },
  street: { base: '#2a2d34', edge: '#f1f4f8', center: '#e9edf2', centerLen: 0.36, wet: 0.1 },
  f1:     { base: '#31343b', edge: '#f1f4f8', center: null, centerLen: 0, wet: 0 },
  coast: { base: '#2b3039', edge: '#f2f5f8', center: '#ffc12a', centerLen: 0.42, wet: 0.16, ocean: 1 },
  coast_rocks: { base: '#2e333c', edge: '#f4f6f9', center: '#ffc12a', centerLen: 0.42, wet: 0.14, ocean: 1 },
};

// v19 — PBR roughness variation map: wet puddle mirror patches + dry aggregate grain (white = rough, black = mirror)
function roadRoughnessTex(mode) {
  const st = ROAD_STYLE[mode] || ROAD_STYLE.touge;
  return canvasTex(256, 512, (ctx, w, h) => {
    const rnd = mulberry32(911 + mode.length * 31);
    ctx.fillStyle = `rgb(${Math.round(150 + st.wet * 60)},${Math.round(150 + st.wet * 60)},${Math.round(150 + st.wet * 60)})`; ctx.fillRect(0, 0, w, h);
    // worn tyre grooves = slightly glossier (darker in roughness map)
    for (const cx of [w * 0.30, w * 0.70]) { const g = ctx.createLinearGradient(cx - w * 0.16, 0, cx + w * 0.16, 0); g.addColorStop(0, 'rgba(60,60,60,0)'); g.addColorStop(0.5, 'rgba(60,60,60,0.55)'); g.addColorStop(1, 'rgba(60,60,60,0)'); ctx.fillStyle = g; ctx.fillRect(cx - w * 0.16, 0, w * 0.32, h); }
    // puddles / wet sheen patches (dark = low roughness → real env reflections)
    const np = Math.round(10 + st.wet * 90);
    for (let i = 0; i < np; i++) {
      const x = rnd() * w, y = rnd() * h, r = 8 + rnd() * 34;
      const rg = ctx.createRadialGradient(x, y, 0, x, y, r);
      rg.addColorStop(0, `rgba(10,10,10,${(0.35 + st.wet * 0.6).toFixed(3)})`); rg.addColorStop(1, 'rgba(10,10,10,0)');
      ctx.fillStyle = rg; ctx.beginPath(); ctx.ellipse(x, y, r * 0.7, r * 1.6, 0, 0, Math.PI * 2); ctx.fill();
    }
    // aggregate grain noise
    for (let i = 0; i < 2600; i++) { const v = 120 + Math.floor(rnd() * 120); ctx.fillStyle = `rgba(${v},${v},${v},0.35)`; ctx.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 2, 1 + rnd() * 2); }
  }, { wrapT: THREE.RepeatWrapping, aniso: 4 });
}

function roadTexture(mode) {
  const st = ROAD_STYLE[mode] || ROAD_STYLE.touge;
  return canvasTex(512, 1024, (ctx, w, h) => {
    const rnd = mulberry32(20261220 + mode.length * 97);
    // base road surface with subtle vertical tone variation
    ctx.fillStyle = st.base; ctx.fillRect(0, 0, w, h);
    const bgr = ctx.createLinearGradient(0, 0, w, 0);
    bgr.addColorStop(0, 'rgba(0,0,0,0.30)'); bgr.addColorStop(0.22, 'rgba(0,0,0,0.05)');
    bgr.addColorStop(0.5, 'rgba(255,255,255,0.035)'); bgr.addColorStop(0.78, 'rgba(0,0,0,0.05)'); bgr.addColorStop(1, 'rgba(0,0,0,0.30)');
    ctx.fillStyle = bgr; ctx.fillRect(0, 0, w, h);
    // big aggregate patches (high-contrast re-surfaced bands)
    for (let i = 0; i < 16; i++) {
      const x = rnd() * w, y = rnd() * h, pw = 40 + rnd() * 150, ph = 30 + rnd() * 90;
      ctx.fillStyle = rnd() < 0.5 ? `rgba(255,255,255,${0.018 + rnd() * 0.022})` : `rgba(0,0,0,${0.06 + rnd() * 0.08})`;
      ctx.fillRect(x, y, pw, ph);
    }
    // coarse + fine stone grain
    for (let i = 0; i < 9000; i++) {
      const g = 24 + Math.floor(rnd() * 150);
      const a = 0.14 + rnd() * 0.4;
      ctx.fillStyle = `rgba(${g},${g + 2},${g + 6},${a.toFixed(3)})`;
      const sz = 0.7 + rnd() * 2.1;
      ctx.fillRect(rnd() * w, rnd() * h, sz, sz * (0.6 + rnd() * 0.9));
    }
    // bright aggregate sparkle flecks
    for (let i = 0; i < 1100; i++) {
      const g = 190 + Math.floor(rnd() * 60);
      ctx.fillStyle = `rgba(${g},${g},${g + 8},${(0.10 + rnd() * 0.2).toFixed(3)})`;
      ctx.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 1.4, 1 + rnd() * 1.4);
    }
    // worn racing groove (two darker tyre lanes) — v30: per-style intensity (F1 tarmac keeps its lanes readable)
    const grooveA = st.groove != null ? st.groove : 0.26;
    for (const cx of [w * 0.30, w * 0.70]) {
      const gg = ctx.createLinearGradient(cx - w * 0.14, 0, cx + w * 0.14, 0);
      gg.addColorStop(0, 'rgba(0,0,0,0)'); gg.addColorStop(0.5, `rgba(0,0,0,${grooveA})`); gg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = gg; ctx.fillRect(cx - w * 0.14, 0, w * 0.28, h);
    }
    // v30 — polished racing-line sheen (soft lighter bands along both tyre lanes; F1 GP clarity)
    if (st.line) {
      for (const cx of [w * 0.30, w * 0.70]) {
        const lg = ctx.createLinearGradient(cx - w * 0.11, 0, cx + w * 0.11, 0);
        lg.addColorStop(0, 'rgba(226,234,246,0)'); lg.addColorStop(0.5, `rgba(226,234,246,${st.line})`); lg.addColorStop(1, 'rgba(226,234,246,0)');
        ctx.fillStyle = lg; ctx.fillRect(cx - w * 0.11, 0, w * 0.22, h);
      }
    }
    // wet sheen: long mirror streaks + puddle glints
    if (st.wet > 0) {
      for (let i = 0; i < 70; i++) {
        const x = rnd() * w, y = rnd() * h, ww = 6 + rnd() * 46, hh = 60 + rnd() * 210;
        const g = ctx.createLinearGradient(x, y, x, y + hh);
        g.addColorStop(0, 'rgba(160,215,255,0)');
        g.addColorStop(0.5, `rgba(170,222,255,${(st.wet * (0.22 + rnd() * 0.55)).toFixed(3)})`);
        g.addColorStop(1, 'rgba(160,215,255,0)');
        ctx.fillStyle = g; ctx.fillRect(x, y, ww, hh);
      }
      for (let i = 0; i < 26; i++) {
        const x = rnd() * w, y = rnd() * h, r = 14 + rnd() * 46;
        const rg = ctx.createRadialGradient(x, y, 0, x, y, r);
        rg.addColorStop(0, `rgba(200,235,255,${(st.wet * 0.75).toFixed(3)})`); rg.addColorStop(1, 'rgba(200,235,255,0)');
        ctx.fillStyle = rg; ctx.beginPath(); ctx.ellipse(x, y, r * 0.6, r * 1.4, 0, 0, Math.PI * 2); ctx.fill();
      }
    }
    // tar seams + cracks
    ctx.strokeStyle = 'rgba(6,7,10,0.55)'; ctx.lineWidth = 2.4;
    for (let k = 0; k < 3; k++) {
      const y = (k + 0.3 + rnd() * 0.4) * h / 3;
      ctx.beginPath(); ctx.moveTo(0, y);
      for (let x = 0; x <= w; x += 42) ctx.lineTo(x, y + (rnd() - 0.5) * 9);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(8,9,12,0.42)'; ctx.lineWidth = 1.4;
    for (let i = 0; i < 10; i++) {
      ctx.beginPath(); let x = rnd() * w, y = rnd() * h; ctx.moveTo(x, y);
      for (let k = 0; k < 5; k++) { x += (rnd() - 0.5) * 60; y += 10 + rnd() * 48; ctx.lineTo(x, y); }
      ctx.stroke();
    }
    // crisp edge lines (double line + worn gaps) and centre dashes — v30: per-style width / wear (F1 GP wider, cleaner)
    const ew = st.edgeW != null ? st.edgeW : 0.024, ex0 = st.edgeOff != null ? st.edgeOff : 0.034, ex1 = 1 - ex0 - ew, wearA = st.wear != null ? st.wear : 0.35;
    ctx.fillStyle = st.edge;
    ctx.fillRect(w * ex0, 0, w * ew, h);
    ctx.fillRect(w * ex1, 0, w * ew, h);
    ctx.fillStyle = `rgba(0,0,0,${wearA})`;
    for (let i = 0; i < 26; i++) {
      const y = rnd() * h;
      ctx.fillRect(w * ex0, y, w * ew, 4 + rnd() * 18);
      ctx.fillRect(w * ex1, y, w * ew, 4 + rnd() * 18);
    }
    if (st.center) {
      ctx.fillStyle = st.center;
      const dashLen = h * st.centerLen * 0.55;
      for (let y = 0; y < h; y += h * 0.5) {
        ctx.fillRect(w * 0.486, y + 12, w * 0.028, dashLen - 24);
      }
    } else {
      // F1-style twin white edge groove + faint grid slots
      ctx.fillStyle = 'rgba(244,247,251,0.22)';
      ctx.fillRect(w * 0.10, 0, 2, h); ctx.fillRect(w * 0.90, 0, 2, h);
    }
  }, { wrapT: THREE.RepeatWrapping, aniso: 8 });
}

// v23 — procedural tiling PBR normal map for the asphalt: aggregate micro-grain bumps (value-noise height field →
// Sobel-style gradient normals). Combined with the albedo grain + roughness map the road reads as real tarmac.
function roadNormalTex(mode) {
  const W = 256, H = 512;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(W, H); const d = img.data;
  const rnd = mulberry32(4441 + mode.length * 53);
  const lattice = new Float32Array(32 * 64);
  for (let i = 0; i < lattice.length; i++) lattice[i] = rnd();
  const lat = (x, y) => lattice[(((y % 64) + 64) % 64) * 32 + (((x % 32) + 32) % 32)];
  const vnoise = (px, py, sc) => {
    const x = px / sc, y = py / sc; const x0 = Math.floor(x), y0 = Math.floor(y);
    const fx = x - x0, fy = y - y0; const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
    const a = lat(x0, y0), b = lat(x0 + 1, y0), e = lat(x0, y0 + 1), f = lat(x0 + 1, y0 + 1);
    const top = a + (b - a) * ux, bot = e + (f - e) * ux;
    return top + (bot - top) * uy;
  };
  const hm = new Float32Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    hm[y * W + x] = vnoise(x, y, 6) * 0.46 + vnoise(x, y, 2.6) * 0.34 + vnoise(x, y, 1.15) * 0.20;
  }
  const strength = 3.2;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const xl = (x - 1 + W) % W, xr = (x + 1) % W, yu = (y - 1 + H) % H, yd = (y + 1) % H;
    const dx = (hm[y * W + xr] - hm[y * W + xl]) * strength;
    const dy = (hm[yd * W + x] - hm[yu * W + x]) * strength;
    const inv = 1 / Math.sqrt(dx * dx + dy * dy + 1);
    const i = (y * W + x) * 4;
    d[i] = Math.round((-dx * inv * 0.5 + 0.5) * 255);
    d[i + 1] = Math.round((-dy * inv * 0.5 + 0.5) * 255);
    d[i + 2] = Math.round((inv * 0.5 + 0.5) * 255);
    d[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}

// v23 — layered rounded tree canopy (3 stacked soft blobs, ~unit height so it drop-replaces the old cone instancing)
function layeredCanopyGeo() {
  const parts = [];
  for (const [x, y, r, ry] of [[0, -0.20, 0.46, 0.44], [0.03, 0.06, 0.37, 0.38], [-0.02, 0.30, 0.26, 0.29]]) {
    const g = new THREE.SphereGeometry(r, 6, 4);
    g.scale(1, ry / r, 1); g.translate(x, y, 0);
    parts.push(g);
  }
  return mergeGeometries(parts);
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
    ['SPRINT', '#e8edf3', '#101318'], ['NOVA', '#ff2d55', '#ffffff'], ['VOLT', '#2ad8ff', '#07141a'],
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
    ctx.fillStyle = '#f01820'; ctx.fillRect(0, 0, w, h / 2);
    ctx.fillStyle = '#ffffff'; ctx.fillRect(0, h / 2, w, h / 2);
    // crisp darker grout line between the red & white blocks so the curb reads as 3D even at speed
    ctx.fillStyle = 'rgba(0,0,0,0.32)'; ctx.fillRect(0, h / 2 - 1, w, 2); ctx.fillRect(0, 0, w, 2); ctx.fillRect(0, h - 2, w, 2);
  }, { wrapT: THREE.RepeatWrapping });
}

function grassTexture() {
  return canvasTex(512, 512, (ctx, w, h) => {
    const r = mulberry32(7711);
    ctx.fillStyle = '#3c7a36'; ctx.fillRect(0, 0, w, h);
    // mowed lawn stripes (left-to-right bands)
    for (let i = 0; i < 8; i++) { ctx.fillStyle = i % 2 ? 'rgba(255,255,255,0.055)' : 'rgba(0,0,0,0.07)'; ctx.fillRect(0, i * h / 8, w, h / 8); }
    // fine grass speckle
    for (let i = 0; i < 5200; i++) {
      const g = 70 + Math.floor(r() * 90);
      ctx.fillStyle = `rgba(${Math.floor(g * 0.55)},${g + 30},${Math.floor(g * 0.45)},${(0.1 + r() * 0.25).toFixed(3)})`;
      ctx.fillRect(r() * w, r() * h, 1.6 + r() * 2.4, 1.4 + r() * 2.0);
    }
    // worn dry patches
    for (let i = 0; i < 24; i++) { ctx.fillStyle = `rgba(140,150,86,${(0.05 + r() * 0.08).toFixed(3)})`; ctx.beginPath(); ctx.ellipse(r() * w, r() * h, 12 + r() * 34, 8 + r() * 20, r() * 3, 0, 7); ctx.fill(); }
  }, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, aniso: 4 });
}
function fenceTexture() {
  return canvasTex(128, 128, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    // chain-link diamond mesh
    ctx.strokeStyle = 'rgba(210,222,236,0.85)'; ctx.lineWidth = 1.6;
    for (let i = -h; i < w + h; i += 16) { ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i + h, h); ctx.stroke(); }
    for (let i = -h; i < w + h; i += 16) { ctx.beginPath(); ctx.moveTo(i + h, 0); ctx.lineTo(i, h); ctx.stroke(); }
    // top rail
    ctx.fillStyle = 'rgba(235,242,250,0.95)'; ctx.fillRect(0, 0, w, 5);
  }, { wrapS: THREE.RepeatWrapping, wrapT: THREE.ClampToEdgeWrapping, aniso: 4 });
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

// ============================================================================
// v24 — ROUTE GUIDANCE for the real-road maps (CITY OVERPASS · DESERT CIRCUIT · GRAND PRIX RACEWAY · CHERRY MOUNTAIN · TOUGE PASS)
//  1) hologram turn-chevron walls (>>> / <<<) along the OUTSIDE of every corner — cyan for sweeping turns, amber for sharp junctions
//  2) subtle glowing route arrows painted on the asphalt along the active path (every ~26 m) so forks always point the right way
// ============================================================================
function routeChevronTexture(amber) {
  const core = amber ? [255, 176, 32] : [42, 216, 255];
  const soft = amber ? 'rgba(255,176,32,0.30)' : 'rgba(42,216,255,0.30)';
  const mid = amber ? 'rgba(255,206,110,0.88)' : 'rgba(110,236,255,0.85)';
  const hot = amber ? 'rgba(255,244,220,1)' : 'rgba(230,252,255,1)';
  return canvasTex(512, 128, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.lineJoin = 'miter'; ctx.lineCap = 'butt';
    const layers = [[soft, 28, 36], [mid, 14, 17], [hot, 5, 5]];
    for (const [col, blur, lw] of layers) {
      ctx.strokeStyle = col; ctx.shadowColor = `rgb(${core[0]},${core[1]},${core[2]})`; ctx.shadowBlur = blur; ctx.lineWidth = lw;
      for (let k = 0; k < 4; k++) {
        const cx = 64 + k * 128;
        ctx.beginPath(); ctx.moveTo(cx - 34, 20); ctx.lineTo(cx + 36, h / 2); ctx.lineTo(cx - 34, h - 20); ctx.stroke();
      }
    }
    ctx.shadowBlur = 0;
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(0.22, 'rgba(0,0,0,0.06)'); g.addColorStop(0.78, 'rgba(0,0,0,0.06)'); g.addColorStop(1, 'rgba(0,0,0,1)');
    ctx.globalCompositeOperation = 'destination-out'; ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    ctx.globalCompositeOperation = 'source-over';
  }, { wrapS: THREE.RepeatWrapping, wrapT: THREE.ClampToEdgeWrapping, aniso: 4 });
}
function routeArrowTexture(amber) {
  const core = amber ? '#ffb020' : '#2ad8ff';
  const glow = amber ? 'rgba(255,176,32,' : 'rgba(42,216,255,';
  return canvasTex(256, 320, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.lineJoin = 'miter'; ctx.lineCap = 'round';
    const layers = [[glow + '0.28)', 34, 46], [glow + '0.9)', 16, 24], ['rgba(240,252,255,0.98)', 4, 8]];
    for (const [col, blur, lw] of layers) {
      ctx.strokeStyle = col; ctx.shadowColor = core; ctx.shadowBlur = blur; ctx.lineWidth = lw;
      for (let k = 0; k < 2; k++) {
        const cy = 92 + k * 108;
        ctx.beginPath(); ctx.moveTo(34, cy + 58); ctx.lineTo(w / 2, cy - 44); ctx.lineTo(w - 34, cy + 58); ctx.stroke();
      }
    }
    ctx.shadowBlur = 0;
  }, { wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping });
}
function addRouteGuidance(track, group, own, anims = [], opts = {}) {
  try {
    const n = track.n, ds = track.ds || 2.0, half = track.halfWidth || 8;
    const sprint = !!track.sprint;
    const L = track.L || (sprint ? (n - 1) * ds : n * ds);
    const eAt = (i) => (track.hasElev && track.elevY ? track.elevY[sprint ? clamp(i, 0, n - 1) : (((i % n) + n) % n)] : 0);
    const iAt = (i) => (sprint ? clamp(i, 0, n - 1) : (((i % n) + n) % n));
    // ---- (1) corner chevron walls ----
    const cvCyan = own(routeChevronTexture(false));
    const cvAmber = own(routeChevronTexture(true));
    anims.push(cvCyan, cvAmber);
    const mkMat = (tex, op) => own(new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
    const thr = opts.kappaThr != null ? opts.kappaThr : 0.011;
    const runs = []; let cur = null;
    for (let i = 0; i < n; i++) {
      const k = track.kappa[i], ak = Math.abs(k);
      if (ak >= thr) {
        if (cur && Math.sign(cur.k) === Math.sign(k)) { cur.end = i; cur.kMax = Math.max(cur.kMax, ak); }
        else { if (cur) runs.push(cur); cur = { start: i, end: i, k, kMax: ak }; }
      } else if (cur && i - cur.end > 6) { runs.push(cur); cur = null; }
    }
    if (cur) runs.push(cur);
    const y0o = opts.wallY0 != null ? opts.wallY0 : 0.34, y1o = opts.wallY1 != null ? opts.wallY1 : 1.98;
    const outLat = opts.wallOut != null ? opts.wallOut : 1.05;
    const UVL = 4.6;
    const build = (amber) => {
      const pos = [], uv = [], idx = []; let v = 0, corners = 0;
      for (const run of runs) {
        const len = run.end - run.start;
        if (len < 4) continue;
        const isAmber = run.kMax >= (opts.amberK || 0.02);
        if (isAmber !== amber) continue;
        corners++;
        const side = run.k > 0 ? -1 : 1;          // outside of the corner
        const lat = side * (half + outLat);
        const a = run.start - 12, b = run.end + 3;
        for (let i = a; i < b; i++) {
          const i1 = iAt(i), i2 = iAt(i + 1);
          const p1 = track.at(i1, lat, {}), p2 = track.at(i2, lat, {});
          const e0 = eAt(i1), e1 = eAt(i2);
          pos.push(p1.x, y0o + e0, p1.z, p1.x, y1o + e0, p1.z, p2.x, y0o + e1, p2.z, p2.x, y1o + e1, p2.z);
          const u0 = (i * ds) / UVL, u1 = ((i + 1) * ds) / UVL;
          uv.push(u0, 0, u0, 1, u1, 0, u1, 1);
          idx.push(v, v + 2, v + 3, v, v + 3, v + 1);
          v += 4;
        }
      }
      return { pos, uv, idx, corners };
    };
    let cornerTotal = 0;
    for (const amber of [false, true]) {
      const g = build(amber);
      cornerTotal += g.corners;
      if (!g.idx.length) continue;
      const geo = own(new THREE.BufferGeometry());
      geo.setAttribute('position', new THREE.Float32BufferAttribute(g.pos, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(g.uv, 2));
      geo.setIndex(g.idx); geo.computeVertexNormals();
      const mesh = new THREE.Mesh(geo, mkMat(amber ? cvAmber : cvCyan, 0.92));
      mesh.frustumCulled = false; mesh.renderOrder = 3; mesh.name = amber ? 'routeChevronsAmber' : 'routeChevronsCyan';
      group.add(mesh);
    }
    // ---- (2) on-road route arrows along the active path ----
    const arrCyan = own(routeArrowTexture(false));
    const arrAmber = own(routeArrowTexture(true));
    const arrMatC = mkMat(arrCyan, 0.62);
    const arrMatA = mkMat(arrAmber, 0.78);
    const ARROW_GAP = opts.arrowGap || 26, AW = 2.35, AL = 3.4;
    const posC = [], uvC = [], idxC = []; const posA = [], uvA = [], idxA = [];
    let nC = 0, nA = 0;
    const tmpQ = {};
    const pushQuad = (pos, uv, idx, vCount, pt, yOff) => {
      const fx = Math.sin(pt.yaw), fz = Math.cos(pt.yaw), rx = Math.cos(pt.yaw), rz = -Math.sin(pt.yaw);
      const y = (pt.y || 0) + yOff;
      const cx = pt.x, cz = pt.z;
      const hw = AW / 2, hl = AL / 2;
      pos.push(cx - fx * hl - rx * hw, y, cz - fz * hl - rz * hw, cx - fx * hl + rx * hw, y, cz - fz * hl + rz * hw,
               cx + fx * hl - rx * hw, y, cz + fz * hl - rz * hw, cx + fx * hl + rx * hw, y, cz + fz * hl + rz * hw);
      uv.push(0, 0, 1, 0, 0, 1, 1, 1);
      idx.push(vCount, vCount + 2, vCount + 1, vCount + 1, vCount + 2, vCount + 3);
    };
    // amber arrow just before sharp corners, cyan arrows along the rest of the path
    const sharpS = [];
    for (const run of runs) { if (run.end - run.start >= 4 && run.kMax >= (opts.amberK || 0.02)) sharpS.push((run.start * ds)); }
    const nearSharp = (s) => { for (const ss of sharpS) { let d = Math.abs(s - ss); if (!sprint) d = Math.min(d, L - d); if (d < 20) return true; } return false; };
    for (let s = 12; s < L - 6; s += ARROW_GAP) {
      const pt = track.pointAt(s, 0, tmpQ);
      if (nearSharp(s)) { pushQuad(posA, uvA, idxA, nA * 4, pt, 0.07); nA++; }
      else { pushQuad(posC, uvC, idxC, nC * 4, pt, 0.07); nC++; }
    }
    const mkArrows = (pos, uv, idx, cnt, mat, name) => {
      if (!cnt) return;
      const geo = own(new THREE.BufferGeometry());
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      geo.setIndex(idx);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.frustumCulled = false; mesh.renderOrder = 2; mesh.name = name;
      group.add(mesh);
    };
    mkArrows(posC, uvC, idxC, nC, arrMatC, 'routeArrowsCyan');
    mkArrows(posA, uvA, idxA, nA, arrMatA, 'routeArrowsAmber');
    window.__routeGuideDbg = { corners: cornerTotal, arrowsCyan: nC, arrowsAmber: nA, threshold: thr };
    return { scrollTex: [cvCyan, cvAmber], arrowMats: [arrMatC, arrMatA] };
  } catch (e) { window.__routeGuideDbg = { error: String(e && e.stack || e) }; return { scrollTex: [], arrowMats: [] }; }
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

function bannerTexture(mode, trackName, subOverride) {
  let cfg = {
    drift: { title: 'SPRINT RALLY', sub: 'NIGHT PASS', a: '#ffb020', b: '#ff5d2a' },
    f1: { title: 'SPRINT GRAND PRIX', sub: 'DRS ZONE', a: '#ff2f45', b: '#ffffff' },
    street: { title: 'SPRINT STREET', sub: 'DUSK RING', a: '#2ad8ff', b: '#ff4fd8' },
  }[mode] || { title: 'SPRINT', sub: 'CIRCUIT', a: '#ffb020', b: '#ff5d2a' };
  if (trackName) cfg = { ...cfg, title: trackName };
  if (subOverride) cfg = { ...cfg, sub: subOverride };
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
  const puffs = [];
  for (let i = 0; i < 14; i++) { puffs.push([40 + rnd() * (256 - 80), 46 + rnd() * 40, 24 + rnd() * 34]); }
  // v23 — analytic gaussian puffs into ImageData (Canvas2D radial gradients got dithered into purple/orange speckles on iPad)
  const W = 256, H = 128;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(W, H); const d = img.data;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      let a = 0;
      for (const [px, py, pr] of puffs) {
        const dx = (x - px) / pr, dy = (y - py) / pr;
        const q = dx * dx + dy * dy;
        if (q < 1) { const f = 1 - q; a = a + f * f * 0.85 * (1 - a); }
      }
      const i = (y * W + x) * 4;
      d[i] = 255; d[i + 1] = 255; d[i + 2] = 255; d[i + 3] = Math.round(Math.min(1, a) * 255);
    }
  }
  ctx.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.ClampToEdgeWrapping; t.wrapT = THREE.ClampToEdgeWrapping; t.needsUpdate = true;
  return t;
}

function moonTexture() {
  return canvasTex(128, 128, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    // analytic core + halo (no Canvas2D gradient dithering)
    paintRadialGlow(ctx, w, h, w / 2, h / 2, w / 2, [
      [0.00, 240, 244, 255, 1], [0.68, 226, 234, 255, 1], [0.80, 190, 210, 255, 0.4], [0.90, 150, 180, 255, 0.12], [1.0, 150, 180, 255, 0],
    ]);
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
  const sprint = !!track.sprint;                 // v12: open sprint tracks never wrap back to the start
  const last = sprint ? n - 1 : n;
  const pos = new Float32Array((last + 1) * 2 * 3);
  const uv = new Float32Array((last + 1) * 2 * 2);
  const idx = [];
  const tmp = {};
  const hasEy = !!track.elevY;
  for (let i = 0; i <= last; i++) {
    const ii = sprint ? i : (i % n);
    const ey = hasEy ? track.elevY[ii] : 0;
    const a = track.at(ii, latA, tmp);
    const ax = a.x, az = a.z;
    const b = track.at(ii, latB, tmp);
    const o = i * 6;
    pos[o] = ax; pos[o + 1] = y + ey; pos[o + 2] = az;
    pos[o + 3] = b.x; pos[o + 4] = y + ey; pos[o + 5] = b.z;
    uv[i * 4] = 0; uv[i * 4 + 1] = (i * DS) / uvLen;
    uv[i * 4 + 2] = 1; uv[i * 4 + 3] = (i * DS) / uvLen;
  }
  for (let i = 0; i < last; i++) {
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
  const sprint = !!track.sprint;
  const segCount = sprint ? n - 1 : n;
  const pos = [], uv = [], idx = [];
  const tmp = {};
  let v = 0;
  const hasEy = !!track.elevY;
  for (let i = 0; i < segCount; i++) {
    if (!pred(i)) continue;
    const i2 = sprint ? i + 1 : (i + 1) % n;
    const e0 = hasEy ? track.elevY[i] : 0, e1 = hasEy ? track.elevY[i2] : 0;
    const a = track.at(i, latA, tmp); const ax = a.x, az = a.z;
    const b = track.at(i, latB, tmp); const bx = b.x, bz = b.z;
    const c = track.at(i2, latA, tmp); const cx = c.x, cz = c.z;
    const d = track.at(i2, latB, tmp); const dx = d.x, dz = d.z;
    pos.push(ax, y + e0, az, bx, y + e0, bz, cx, y + e1, cz, dx, y + e1, dz);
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
  const sprint = !!track.sprint;
  const segCount = sprint ? n - 1 : n;
  const pos = [], uv = [], idx = [];
  const tmp = {};
  let v = 0;
  const hasEy = !!track.elevY;
  for (let i = 0; i < segCount; i++) {
    if (pred && !pred(i)) continue;
    const i2 = sprint ? i + 1 : (i + 1) % n;
    const e0 = hasEy ? track.elevY[i] : 0, e1 = hasEy ? track.elevY[i2] : 0;
    const a = track.at(i, lat, tmp); const ax = a.x, az = a.z;
    const c = track.at(i2, lat, tmp); const cx = c.x, cz = c.z;
    pos.push(ax, y0 + e0, az, ax, y1 + e0, az, cx, y0 + e1, cz, cx, y1 + e1, cz);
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
// v11 — Nürburgring Nordschleife world: the real 20.7 km circuit mesh (meshopt GLB) + Nürburgring dusk light
// ---------------------------------------------------------------------------
const nordGlbCache = { gltf: null, loading: null };
const bdGlbCache = new Map();
let bdDracoLoader = null;
function loadBackdropGlb(url) {
  if (bdGlbCache.has(url)) return bdGlbCache.get(url);
  const p = new Promise((resolve, reject) => {
    const loader = new GLTFLoader();
    if (!bdDracoLoader) { bdDracoLoader = new DRACOLoader(); bdDracoLoader.setDecoderPath('vendor/libs/draco/gltf/'); }
    loader.setDRACOLoader(bdDracoLoader);
    loader.setMeshoptDecoder(MeshoptDecoder);
    loader.load(url, (gltf) => resolve(gltf), undefined, (e) => reject(e));
  }).catch(() => null);
  bdGlbCache.set(url, p);
  return p;
}
function loadNordGlb() {
  if (nordGlbCache.gltf) return Promise.resolve(nordGlbCache.gltf);
  if (nordGlbCache.loading) return nordGlbCache.loading;
  nordGlbCache.loading = new Promise((resolve, reject) => {
    const loader = new GLTFLoader();
    loader.setMeshoptDecoder(MeshoptDecoder);
    loader.load('assets/models/env/nordschleife.glb', (gltf) => { nordGlbCache.gltf = gltf; resolve(gltf); }, undefined, (e) => { nordGlbCache.loading = null; reject(e); });
  });
  return nordGlbCache.loading;
}
function alpineRidgeTex(seed, topCol, botCol, scale, alpha) {
  // seamless (periodic) alpine mountain silhouette strip
  return canvasTex(1024, 256, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.beginPath(); ctx.moveTo(0, h);
    for (let x = 0; x <= w; x += 4) {
      const t = (x / w) * Math.PI * 2;
      let y = 0;
      for (const [f, amp, ph] of scale) y += Math.sin(t * f + ph + seed) * amp;
      y += Math.sin(t * 19 + seed * 1.3) * 4 + Math.sin(t * 31 + seed) * 2;
      ctx.lineTo(x, h - Math.max(10, 92 + y * 2.6));
    }
    ctx.lineTo(w, h); ctx.closePath();
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, topCol); g.addColorStop(0.55, topCol); g.addColorStop(1, botCol);
    ctx.globalAlpha = alpha; ctx.fillStyle = g; ctx.fill();
    ctx.globalAlpha = 1;
    // v21 — vertical alpha fade: the ridge feet dissolve smoothly into the horizon haze (no hard band edge)
    ctx.globalCompositeOperation = 'destination-in';
    const ag = ctx.createLinearGradient(0, 0, 0, h);
    ag.addColorStop(0.0, 'rgba(0,0,0,1)'); ag.addColorStop(0.52, 'rgba(0,0,0,1)'); ag.addColorStop(0.78, 'rgba(0,0,0,0.55)'); ag.addColorStop(1.0, 'rgba(0,0,0,0)');
    ctx.fillStyle = ag; ctx.fillRect(0, 0, w, h);
    ctx.globalCompositeOperation = 'source-over';
  }, { wrapS: THREE.RepeatWrapping, wrapT: THREE.ClampToEdgeWrapping });
}


// ============================================================================
// v21 — REAL-GLB ROAD WORLD: the downloaded photogrammetry map GLB IS the road.
// No procedural asphalt ribbon / kerbs are drawn here — cars drive directly on the scanned road mesh.
// ============================================================================
function roadCheckerTexture() {
  return canvasTex(256, 64, (ctx, w, h) => {
    const c = 16;
    for (let y = 0; y < h; y += c) for (let x = 0; x < w; x += c) {
      ctx.fillStyle = ((x / c + y / c) % 2 === 0) ? '#f4f6fa' : '#0d1016';
      ctx.fillRect(x, y, c, c);
    }
  }, { wrapS: THREE.RepeatWrapping, wrapT: THREE.ClampToEdgeWrapping });
}
function roadBannerTexture(text, sub, accent) {
  return canvasTex(1024, 160, (ctx, w, h) => {
    ctx.fillStyle = '#0a0e16'; ctx.fillRect(0, 0, w, h);
    const g = ctx.createLinearGradient(0, 0, w, 0);
    g.addColorStop(0, accent || '#2ad8ff'); g.addColorStop(1, '#ffffff');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, 6); ctx.fillRect(0, h - 6, w, 6);
    // checkered ends
    for (const ox of [0, w - 96]) {
      for (let y = 0; y < h; y += 20) for (let x = 0; x < 96; x += 20) {
        ctx.fillStyle = (((x / 20) + (y / 20)) % 2 === 0) ? '#ffffff' : '#11151d';
        ctx.fillRect(ox + x, y, 20, 20);
      }
    }
    ctx.fillStyle = '#ffffff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = 'italic 900 78px "Chakra Petch","Arial Black",sans-serif';
    ctx.fillText(String(text || ''), w / 2, sub ? h * 0.42 : h / 2 + 4);
    if (sub) {
      ctx.fillStyle = 'rgba(190,225,255,0.92)'; ctx.font = '700 30px "Rajdhani","Noto Sans KR",sans-serif';
      ctx.fillText(String(sub), w / 2, h * 0.8);
    }
  }, { wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping });
}
function buildRoadWorld(scene, track, mode) {
  const group = new THREE.Group();
  const ownGeos = [], ownMats = [], ownTexs = [];
  const own = (o) => { if (o && o.isTexture) ownTexs.push(o); else if (o && o.isMaterial) ownMats.push(o); else if (o) ownGeos.push(o); return o; };
  const isCoast = track.theme === 'coast_cliff';
  const C = isCoast
    ? { top: 0x1256b0, mid: 0xc4e4f6, bot: 0x5387ad, fog: 0xbddcee, near: 190, far: 1250, hemiS: 0xeaf5ff, hemiG: 0x4a6a58, hemiI: 1.85, dir: 0xfff4dc, dirI: 2.35, amb: 0x7892a8, ambI: 0.30, sea: true }
    : { top: 0x1e63b4, mid: 0xd8ecf8, bot: 0x8fb3cd, fog: 0xc6ddee, near: 170, far: 1150, hemiS: 0xdcecff, hemiG: 0x3d5536, hemiI: 1.5, dir: 0xfff2d6, dirI: 2.25, amb: 0x6d8aa8, ambI: 0.34, sea: false };
  scene.fog = new THREE.Fog(C.fog, C.near, C.far);
  const skyMat = own(new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: {
      cTop: { value: new THREE.Color(C.top) }, cMid: { value: new THREE.Color(C.mid) }, cBot: { value: new THREE.Color(C.bot) },
      cSun: { value: new THREE.Color(0xfff2d4) }, sunDir: { value: new THREE.Vector3(-0.55, 0.30, 0.72).normalize() },
    },
    vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `uniform vec3 cTop; uniform vec3 cMid; uniform vec3 cBot; uniform vec3 cSun; uniform vec3 sunDir; varying vec3 vP;
      void main(){
        vec3 d = normalize(vP); float t = d.y;
        vec3 c = t > 0.0 ? mix(cMid, cTop, pow(clamp(t,0.0,1.0), 0.42)) : mix(cMid, cBot, clamp(-t*5.0,0.0,1.0));
        float hz = exp(-abs(t) * 8.5); c = mix(c, vec3(0.88, 0.93, 0.97), hz * 0.72);
        // v21 — soft procedural distant ridgelines drawn in the dome (fog-matched, zero hard edges)
        float az = atan(d.x, d.z);
        // layered alpine ridgelines: far (pale, sharp peaks) → near (deeper, softer shoulders)
        float rf = 0.060 + 0.040 * abs(sin(az * 1.5 + 0.35)) + 0.024 * (1.0 - abs(sin(az * 4.0 + 2.1))) + 0.012 * sin(az * 9.0 + 0.7) + 0.006 * sin(az * 17.0 + 1.9);
        float rn = 0.032 + 0.034 * abs(sin(az * 2.5 + 1.15)) + 0.018 * (1.0 - abs(sin(az * 6.5 + 0.4))) + 0.008 * sin(az * 13.0 + 2.1);
        float mf = (1.0 - smoothstep(rf - 0.004, rf + 0.004, t)) * step(0.0, t);
        float mn = (1.0 - smoothstep(rn - 0.004, rn + 0.004, t)) * step(0.0, t);
        c = mix(c, mix(vec3(0.82, 0.90, 0.96), vec3(0.55, 0.70, 0.85), clamp(t / 0.11, 0.0, 1.0)), mf * 0.60);
        c = mix(c, mix(vec3(0.78, 0.87, 0.94), vec3(0.40, 0.58, 0.74), clamp(t / 0.07, 0.0, 1.0)), mn * 0.70);
        float s = max(dot(d, sunDir), 0.0);
        c += cSun * (pow(s, 14.0) * 0.30 + pow(s, 90.0) * 0.26);
        gl_FragColor = vec4(c, 1.0);
      }`,
  }));
  const skyRoot = new THREE.Group(); skyRoot.name = 'roadSky'; group.add(skyRoot);
  const sky = new THREE.Mesh(own(new THREE.SphereGeometry(1350, 24, 12)), skyMat);
  sky.frustumCulled = false; skyRoot.add(sky);
  const hemi = new THREE.HemisphereLight(C.hemiS, C.hemiG, C.hemiI); group.add(hemi);
  const sun = new THREE.DirectionalLight(C.dir, C.dirI); sun.position.set(-500, 620, 700); group.add(sun);
  const amb = new THREE.AmbientLight(C.amb, C.ambI); group.add(amb);
  // sun glow + soft drifting clouds
  const sunTex = own(new THREE.CanvasTexture(makeGlowCanvas(128, 'rgba(255,252,240,1)', 'rgba(255,236,190,0.55)')));
  sunTex.colorSpace = THREE.SRGBColorSpace;
  const sunMat = own(new THREE.SpriteMaterial({ map: sunTex, transparent: true, fog: false, depthWrite: false, blending: THREE.AdditiveBlending }));
  const sunSp = new THREE.Sprite(sunMat); sunSp.position.set(-560, 260, 760); sunSp.scale.setScalar(190); skyRoot.add(sunSp);
  const clTex = own(cloudTexture());
  const clMat = own(new THREE.SpriteMaterial({ map: clTex, transparent: true, opacity: 0.55, fog: false, depthWrite: false, color: 0xffffff }));
  const crnd = mulberry32(isCoast ? 6120 : 4180);
  for (let i = 0; i < 12; i++) {
    const sp = new THREE.Sprite(clMat);
    const az = (i / 12) * Math.PI * 2 + crnd() * 0.4;
    const d = 780 + crnd() * 320;
    sp.position.set(Math.sin(az) * d, 230 + crnd() * 190, Math.cos(az) * d);
    sp.scale.set(230 + crnd() * 180, 64 + crnd() * 46, 1);
    skyRoot.add(sp);
  }
  if (!isCoast) {
    // v21 — distant ridgelines now live inside the sky dome shader (smooth, fog-matched); nothing else needed here
  } else {
    // coastal sea plane below the scanned cliff (distant hazy islands are drawn in the sky dome shader)
    const seaMat = own(new THREE.MeshStandardMaterial({ color: 0x1b6d9e, roughness: 0.22, metalness: 0.25 }));
    const sea = new THREE.Mesh(own(new THREE.PlaneGeometry(4200, 4200, 1, 1)), seaMat);
    sea.rotation.x = -Math.PI / 2; sea.position.y = -14; group.add(sea);
  }

  // ---- gantries (start / finish) + painted start-finish stripes riding the real scanned road ----
  const gantryLights = [];
  function addGantry(sPos, label, sub, accent, checker) {
    const pt = track.pointAt(sPos, 0, {});
    const g = new THREE.Group();
    g.position.set(pt.x, pt.y || 0, pt.z);
    g.rotation.y = pt.yaw;
    const w = track.halfWidth * 2 + 2.6, h = 6.4;
    const postMat = own(new THREE.MeshStandardMaterial({ color: 0x1a2029, roughness: 0.5, metalness: 0.6 }));
    const postGeo = own(new THREE.BoxGeometry(0.55, h, 0.55));
    for (const sx of [-1, 1]) {
      const post = new THREE.Mesh(postGeo, postMat);
      post.position.set(sx * (w / 2), h / 2, 0); g.add(post);
    }
    const beam = new THREE.Mesh(own(new THREE.BoxGeometry(w + 0.6, 0.5, 0.7)), postMat);
    beam.position.set(0, h, 0); g.add(beam);
    const banTex = own(roadBannerTexture(label, sub, accent));
    const banGeo = own(new THREE.PlaneGeometry(w - 1.2, 1.55));
    const banMat = own(new THREE.MeshBasicMaterial({ map: banTex, side: THREE.FrontSide, toneMapped: false }));
    const banF = new THREE.Mesh(banGeo, banMat); banF.position.set(0, h - 1.15, -0.02); banF.rotation.y = Math.PI; g.add(banF);   // readable from the approach
    const banB = new THREE.Mesh(banGeo, banMat); banB.position.set(0, h - 1.15, 0.02); g.add(banB);                              // readable from behind
    const ban = banF;
    for (const sx of [-1, 1]) {
      const lm = own(new THREE.MeshBasicMaterial({ color: checker ? 0xff2a3c : 0x2ad8ff, toneMapped: false }));
      const bar = new THREE.Mesh(own(new THREE.BoxGeometry(w - 1.2, 0.12, 0.12)), lm);
      bar.position.set(0, h - 2.05, 0.32); g.add(bar);
      gantryLights.push(lm);
    }
    // start/finish paint stripe on the scanned asphalt (just above the surface, never z-fighting)
    const stripeMat = own(new THREE.MeshBasicMaterial({
      map: checker ? own(roadCheckerTexture()) : null, color: checker ? 0xffffff : 0xf2f5f8,
      transparent: !checker, opacity: checker ? 1 : 0.85, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
      toneMapped: false,
    }));
    if (checker) stripeMat.map.repeat.set(1, 1);
    const stripe = new THREE.Mesh(own(new THREE.PlaneGeometry(track.halfWidth * 2, checker ? 1.6 : 0.28)), stripeMat);
    stripe.rotation.x = -Math.PI / 2; stripe.position.set(0, 0.035, 0); stripe.renderOrder = 2;
    g.add(stripe);
    group.add(g);
    return g;
  }
  addGantry(1.5, isCoast ? 'COAST CLIFF SPRINT' : 'TOUGE PASS SPRINT', isCoast ? 'A→B SPRINT · START' : 'A→B SPRINT · START', '#2ad8ff', false);
  addGantry(track.finishS || track.L, 'FINISH', 'A→B SPRINT · GOAL', '#ffb020', true);

  // ---- load the REAL scanned road GLB ----
  const glb = track.glb;
  let loaded = null;
  loadBackdropGlb(glb.url).then((gltf) => {
    if (!gltf || !gltf.scene || !group.parent) return;
    const inst = gltf.scene.clone(true);
    const s = glb.scale || 1;
    inst.scale.setScalar(s);
    inst.position.set(glb.gx || 0, glb.gy || 0, glb.gz || 0);
    inst.traverse((o) => {
      if (!o.isMesh) return;
      o.frustumCulled = true;
      const src = Array.isArray(o.material) ? o.material[0] : o.material;
      const map = src && src.map ? src.map : null;
      if (map) {
        // v21 (#23484): crisp texture filtering on real GPUs (4-8x aniso); software rasterizers stay at 1 for speed
        const soft = !!window.__softGL;
        const maxA = Number(window.__maxAniso) || 4;
        map.anisotropy = soft ? 1 : Math.max(1, Math.min(8, maxA));
        map.needsUpdate = true;
      }
      // photogrammetry scans carry baked daylight in their texture — render unlit so colours stay exactly as scanned
      const mb = own(new THREE.MeshBasicMaterial({ map, color: 0xffffff, toneMapped: false, fog: true }));
      o.material = mb;
    });
    loaded = inst; group.add(inst);
    try {
      inst.updateMatrixWorld(true);
      const bb = new THREE.Box3().setFromObject(inst);
      const stats = { meshes: 0, tris: 0, map: null };
      inst.traverse((o) => { if (o.isMesh) { stats.meshes++; const g2 = o.geometry; stats.tris += (g2.index ? g2.index.count : (g2.attributes.position ? g2.attributes.position.count : 0)) / 3; if (o.material && o.material.map && o.material.map.image) stats.map = [o.material.map.image.width, o.material.map.image.height]; } });
      window.__roadDbg = { url: glb.url, min: bb.min.toArray().map((v) => Math.round(v)), max: bb.max.toArray().map((v) => Math.round(v)), glb: { gx: glb.gx, gy: glb.gy, gz: glb.gz, s }, stats };
    } catch (e) {}
  }).catch((e) => { console.warn('[world] road map glb failed', e); });

  // ============================================================================
  // v21 (#23484) — ROAD MICRO-DETAIL OVERLAY: an ultra-thin conformal tarmac shader ribbon that follows the
  // EXACT scanned road centreline + elevation (same spline the cars drive on). It adds crisp asphalt grain,
  // darker tyre lanes, crisp white edge lines and a subtle dashed centre line — zero z-fighting (polygonOffset,
  // depthWrite off), feathered edges so it melts into the real scanned asphalt instead of looking like a ribbon.
  // ============================================================================
  let roadSkinMats = [];
  {
    const hw = track.halfWidth;
    const OV_HALF = Math.min(hw - 1.15, 4.7);            // stays on the scanned asphalt (real road is ~8-10 m wide)
    const EDGE_LAT = OV_HALF - 0.42;                     // crisp edge line sits just inside the feathered border
    const step = 2.0, n = Math.max(8, Math.floor(track.L / step));
    const pos = new Float32Array((n + 1) * 6), aLat = new Float32Array((n + 1) * 2), aS = new Float32Array((n + 1) * 2);
    const idx = new Uint32Array(n * 6);
    const tmp = {};
    for (let i = 0; i <= n; i++) {
      const ss = Math.min(track.L, i * step);
      const pt = track.pointAt(ss, 0, tmp);
      const rx = Math.cos(pt.yaw), rz = -Math.sin(pt.yaw);
      const y = (track.elevAt ? track.elevAt(ss) : (pt.y || 0)) + 0.07;
      const lx = pt.x - rx * OV_HALF, lz = pt.z - rz * OV_HALF, ux = pt.x + rx * OV_HALF, uz = pt.z + rz * OV_HALF;
      pos.set([lx, y, lz, ux, y, uz], i * 6);
      aLat[i * 2] = -OV_HALF; aLat[i * 2 + 1] = OV_HALF;
      aS[i * 2] = ss; aS[i * 2 + 1] = ss;
      if (i < n) { const o = i * 6, v = i * 2; idx.set([v, v + 1, v + 2, v + 1, v + 3, v + 2], o); }
    }
    const geo = own(new THREE.BufferGeometry());
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aLat', new THREE.BufferAttribute(aLat, 1));
    geo.setAttribute('aS', new THREE.BufferAttribute(aS, 1));
    geo.setIndex(new THREE.BufferAttribute(idx, 1));
    const skinMat = own(new THREE.ShaderMaterial({
      transparent: true, depthWrite: true, depthTest: true, side: THREE.DoubleSide,
      polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6,
      uniforms: { uHalf: { value: OV_HALF }, uEdge: { value: EDGE_LAT }, uDim: { value: isCoast ? 0.92 : 1.0 } },
      vertexShader: 'attribute float aLat; attribute float aS; varying float vLat; varying float vS; void main(){ vLat = aLat; vS = aS; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `
        uniform float uHalf; uniform float uEdge; uniform float uDim; varying float vLat; varying float vS;
        float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }
        float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y); }
        void main(){
          float al = abs(vLat);
          // feathered border → melts into the scanned asphalt; never a hard ribbon edge
          float mid = 1.0 - smoothstep(uHalf - 0.85, uHalf + 0.05, al);
          // crisp multi-scale asphalt aggregate grain + fine longitudinal brushing
          float g1 = noise(vec2(vLat * 3.1, vS * 3.1));
          float g2 = noise(vec2(vLat * 8.5, vS * 8.5));
          float g3 = noise(vec2(vLat * 23.0, vS * 6.5));
          float grain = g1 * 0.42 + g2 * 0.34 + g3 * 0.24;
          vec3 tarmac = mix(vec3(0.105, 0.115, 0.130), vec3(0.235, 0.245, 0.262), grain);
          // darker polished tyre lanes
          float lane = smoothstep(0.62, 0.0, abs(al - 1.55));
          tarmac *= mix(1.0, 0.86, lane * 0.85);
          // crisp white edge lines (slightly worn) — wear noise only evaluated near the edge lines
          float eM = smoothstep(0.14, 0.06, abs(al - uEdge));
          float eLine = eM * smoothstep(0.22, 0.62, noise(vec2(vS * 2.4, 7.3)));
          // subtle dashed centre line: 3 m dash / 5 m gap
          float dash = step(mod(vS, 8.0), 3.0) * smoothstep(0.065, 0.032, al);
          float paint = clamp(eLine * 0.85 + dash * 0.60, 0.0, 1.0);
          vec3 col = mix(tarmac * 0.92, vec3(0.90, 0.92, 0.94), paint) * uDim;
          // 100% solid opaque matte asphalt inside the lane (only the outer 0.85 m feather blends into the scanned shoulder)
          float alpha = mix(mid, 1.0, smoothstep(0.35, 0.9, mid));
          if (alpha < 0.02) discard;
          gl_FragColor = vec4(col, alpha);
        }`,
    }));
    roadSkinMats.push(skinMat);
    const skin = new THREE.Mesh(geo, skinMat);
    skin.renderOrder = 1; skin.frustumCulled = false; skin.name = 'roadSkin';
    group.add(skin);
  }

  const routeGuide = addRouteGuidance(track, group, own, [], { wallOut: 0.65 });

  scene.add(group);
  return {
    mode, theme: track.theme, group, hero: true,
    setGantry(n) {
      for (const lm of gantryLights) { if (lm.color) lm.color.setHex(n === 6 ? 0x2aff6a : (n === 0 ? 0xff2a3c : 0x2ad8ff)); }
    },
    setQuality(q) {},
    update(dt, elapsed, camPos) {
      if (camPos) skyRoot.position.set(camPos.x, camPos.y - 2.0, camPos.z);
      if (routeGuide) {
        for (const t of routeGuide.scrollTex) t.offset.x = (-elapsed * 0.9) % 1;
        const pulse = 0.58 + 0.14 * Math.sin(elapsed * 3.1);
        if (routeGuide.arrowMats[0]) routeGuide.arrowMats[0].opacity = pulse;
        if (routeGuide.arrowMats[1]) routeGuide.arrowMats[1].opacity = pulse + 0.16;
      }
    },
    dispose() {
      scene.remove(group);
      for (const g of ownGeos) { try { g.dispose(); } catch (e) {} }
      for (const m of ownMats) { try { m.dispose(); } catch (e) {} }
      for (const t of ownTexs) { try { t.dispose(); } catch (e) {} }
      scene.fog = null;
    },
  };
}

function buildNordWorld(scene, track, mode) {
  const group = new THREE.Group();
  // v12: crisp Alpine DAWN — bright blue zenith, pale warm horizon, cool-blue haze & layered mountain ridgelines
  const ownGeos = [], ownMats = [], ownTexs = [];
  const own = (o) => { if (o && o.isTexture) ownTexs.push(o); else if (o && o.isMaterial) ownMats.push(o); else if (o) ownGeos.push(o); return o; };
  scene.fog = new THREE.Fog(0xbdd3e8, 240, 2500);
  const skyMat = own(new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: {
      cTop: { value: new THREE.Color(0x1e5fae) },
      cMid: { value: new THREE.Color(0xdfe9f3) },
      cBot: { value: new THREE.Color(0x8ba1b6) },
      cSun: { value: new THREE.Color(0xfff0d2) },
      sunDir: { value: new THREE.Vector3(-0.62, 0.26, 0.74).normalize() },
    },
    vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: 'uniform vec3 cTop; uniform vec3 cMid; uniform vec3 cBot; uniform vec3 cSun; uniform vec3 sunDir; varying vec3 vP; void main(){ vec3 d = normalize(vP); float t = d.y; vec3 c = t > 0.0 ? mix(cMid, cTop, pow(clamp(t,0.0,1.0), 0.42)) : mix(cMid, cBot, clamp(-t*5.0,0.0,1.0)); float s = max(dot(d, sunDir), 0.0); c += cSun * (pow(s, 14.0) * 0.34 + pow(s, 90.0) * 0.28); gl_FragColor = vec4(c, 1.0); }',
  }));
  // everything sky/horizon lives in skyRoot which FOLLOWS the camera (the Nordschleife sits far from the world origin,
  // and the race camera far plane is 1500 m — so the dome must travel with the camera)
  const skyRoot = new THREE.Group(); skyRoot.name = 'nordSky'; group.add(skyRoot);
  const sky = new THREE.Mesh(own(new THREE.SphereGeometry(1300, 24, 12)), skyMat);   // inside the 1500 m camera far plane
  sky.frustumCulled = false; skyRoot.add(sky);
  const hemi = new THREE.HemisphereLight(0xdcebff, 0x3c4d35, 1.5); group.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff0d4, 2.35); sun.position.set(-1400, 800, 1000); group.add(sun);
  const amb = new THREE.AmbientLight(0x6a84a4, 0.38); group.add(amb);

  // sun glow + drifting alpine clouds
  const sunTex = own(new THREE.CanvasTexture(makeGlowCanvas(128, 'rgba(255,252,240,1)', 'rgba(255,232,180,0.55)')));
  sunTex.colorSpace = THREE.SRGBColorSpace;
  const sunMat = own(new THREE.SpriteMaterial({ map: sunTex, transparent: true, fog: false, depthWrite: false, blending: THREE.AdditiveBlending }));
  const sunSp = new THREE.Sprite(sunMat); sunSp.position.set(-620, 300, 860); sunSp.scale.setScalar(180); skyRoot.add(sunSp);
  const clTex = own(cloudTexture());
  const clMat = own(new THREE.SpriteMaterial({ map: clTex, transparent: true, opacity: 0.62, fog: false, depthWrite: false, color: 0xffffff }));
  const crnd = mulberry32(5150);
  for (let i = 0; i < 14; i++) {
    const sp = new THREE.Sprite(clMat);
    const az = (i / 14) * Math.PI * 2 + crnd() * 0.35;
    const d = 850 + crnd() * 300;
    sp.position.set(Math.sin(az) * d, 190 + crnd() * 200, Math.cos(az) * d);
    sp.scale.set(220 + crnd() * 160, 68 + crnd() * 44, 1);
    skyRoot.add(sp);
  }
  // layered mountain ridgelines (far → near) — always visible while the GLB streams in
  const ridgeDefs = [
    [1340, 430, alpineRidgeTex(1.3, '#9bbbd8', '#c3d7e8', [[1, 6, 0.3], [2, 4.5, 1.2], [5, 2.6, 0.4]], 0.92)],
    [1210, 350, alpineRidgeTex(2.1, '#6c93b9', '#a6c2db', [[2, 5, 0.8], [3, 3.6, 2.0], [7, 2.2, 1.1]], 0.95)],
    [1090, 290, alpineRidgeTex(3.7, '#41709a', '#7f9fbd', [[1, 4, 2.2], [3, 3.0, 0.5], [4, 2.4, 1.8], [9, 1.6, 0.9]], 0.97)],
  ];
  for (const [r, h, tex] of ridgeDefs) {
    own(tex);
    const mat = own(new THREE.MeshBasicMaterial({ map: tex, transparent: true, side: THREE.BackSide, fog: false, depthWrite: false }));
    const ring = new THREE.Mesh(own(new THREE.CylinderGeometry(r, r, h, 72, 1, true)), mat);
    ring.position.y = h * 0.5 - 55; ring.rotation.y = r * 0.01; ring.renderOrder = -2;
    skyRoot.add(ring);
  }
  // near forested hill band (deep green-blue) for depth under the ridge line
  const hillMat = own(new THREE.MeshBasicMaterial({ color: 0x3f6046, side: THREE.BackSide, fog: true }));
  const hills = new THREE.Mesh(own(new THREE.CylinderGeometry(990, 990, 190, 48, 1, true)), hillMat);
  hills.position.y = 40; skyRoot.add(hills);

  // v12 crisp road paint + kerbs riding the real centreline/elevation (visible immediately, aligned to the GLB road)
  const half = track.halfWidth;
  {
    const edgeMat = own(new THREE.MeshBasicMaterial({ color: 0xf4f6fa, transparent: true, opacity: 0.9, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }));
    const ctrMat = own(new THREE.MeshBasicMaterial({ color: 0xf2f4f8, transparent: true, opacity: 0.72, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }));
    const curbMat = own(new THREE.MeshBasicMaterial({ map: own(curbTexture()), transparent: true, opacity: 0.96, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }));
    const pEdge = 0.016;   // v20: road paint hugs the asphalt (was 7.5 cm — it sliced the bottom of tyres)
    for (const sx of [-1, 1]) {
      const a = sx > 0 ? half - 0.42 : -(half - 0.20), b = sx > 0 ? half - 0.20 : -(half - 0.42);
      const line = closedRibbon(track, a, b, pEdge, edgeMat, 8);
      line.renderOrder = 1; group.add(line);
    }
    const centre = segmentedRibbon(track, -0.09, 0.09, pEdge, ctrMat, 8, (i) => (i % 24) < 12);
    centre.renderOrder = 1; group.add(centre);
    // red/white kerbs hugging the inside & outside of corners
    const predK = (i) => Math.abs(track.kappa[i]) > 0.0085 || Math.abs(track.kappa[(i + 4) % track.n]) > 0.0085;
    for (const sx of [-1, 1]) {
      const a = sx > 0 ? half + 0.02 : -(half + 0.46), b = sx > 0 ? half + 0.46 : -(half + 0.02);
      const kerb = segmentedRibbon(track, a, b, 0.022, curbMat, 3, predK);
      kerb.renderOrder = 1; group.add(kerb);
    }
  }

  let loaded = null;
  loadNordGlb().then((gltf) => {
    const inst = gltf.scene.clone(true);
    // v13 z-fighting fix: the GLB ships hidden helper layers (Track_Surface_* / Track_Collider_*, extras.hidden=true) —
    // GLTFLoader ignores extras.hidden, so they rendered as pale-grey polygons z-fighting over the corner tarmac. Remove them.
    const hiddenHelpers = [];
    inst.traverse((o) => {
      if (!o.isMesh) return;
      const nm = String(o.name || '');
      // (a) hidden Track_Surface_* / Track_Collider_* helper layers (extras.hidden) — GLTFLoader renders them as pale overlays
      // (b) Grid_0..9_L/R are 8m×6m solid WHITE Paint slabs straddling the start grid — they z-fought over the tarmac as pale-grey patches.
      if (/^Track_(Surface|Collider)/.test(nm) || /^Grid_\d+_[LR]$/.test(nm) || (o.userData && o.userData.hidden === true)) hiddenHelpers.push(o);
    });
    for (const o of hiddenHelpers) { if (o.parent) o.parent.remove(o); }
    // lift the remaining StartLine paint quad 8 cm so it can never z-fight with the road surface
    inst.traverse((o) => { if (o.isMesh && String(o.name || '') === 'StartLine') { o.position.y += 0.08; if (o.material) { o.material.polygonOffset = true; o.material.polygonOffsetFactor = -1; o.material.polygonOffsetUnits = -1; } } });
    inst.traverse((o) => {
      if (!o.isMesh) return;
      o.frustumCulled = true;
      const ms = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of ms) {
        if (!m) continue;
        if (m.isMeshStandardMaterial || m.isMeshPhongMaterial) {
          m.envMap = null; m.metalness = Math.min(m.metalness ?? 0, 0.22); m.roughness = Math.max(m.roughness ?? 1, 0.70);
          // richer dawn-lit Eifel palette (material-name based; safe no-op for unknown names)
          const mn = String(m.name || '');
          if (m.color) {
            if (mn === 'Grass') m.color.multiplyScalar(1.0).lerp(new THREE.Color(0x477a3a), 0.45);
            else if (mn === 'Ground') m.color.lerp(new THREE.Color(0x3f6f37), 0.45);
            else if (mn === 'Foliage') m.color.lerp(new THREE.Color(0x3f7a3a), 0.6);
            else if (mn === 'Trunk') m.color.lerp(new THREE.Color(0x5c4632), 0.5);
            else if (mn === 'Asphalt') m.color.lerp(new THREE.Color(0x3a3e46), 0.45);
            else if (mn === 'Gravel') m.color.lerp(new THREE.Color(0xa8946f), 0.4);
            else if (mn === 'KerbRed') m.color.lerp(new THREE.Color(0xd4362e), 0.4);
            else if (mn === 'Armco') m.color.lerp(new THREE.Color(0xd3dbe4), 0.35);
          }
          m.needsUpdate = true;
        }
      }
    });
    loaded = inst; group.add(inst);
    try {
      const dbg = { removed: hiddenHelpers.map((o) => o.name), meshes: [] };
      inst.updateMatrixWorld(true);
      inst.traverse((o) => {
        if (!o.isMesh) return;
        const bb = new THREE.Box3().setFromObject(o);
        const sz = bb.getSize(new THREE.Vector3());
        dbg.meshes.push({ n: o.name, mat: o.material && o.material.name, sz: [Math.round(sz.x), Math.round(sz.y * 10) / 10, Math.round(sz.z)], y: [Math.round(bb.min.y), Math.round(bb.max.y)] });
      });
      window.__nordMeshDbg = dbg;
    } catch (e) {}
    // align the GLB terrain elevation to the centreline altitude using a raycast at the start/finish line
    try {
      inst.updateMatrixWorld(true);
      const rc = new THREE.Raycaster();
      const x0 = track.x[0], z0 = track.z[0];
      let by = null;
      for (const dx of [0, 4, -4, 8, -8, 14, -14]) {
        for (const dz of [0, 4, -4, 8, -8, 14, -14]) {
          rc.set(new THREE.Vector3(x0 + dx, 4000, z0 + dz), new THREE.Vector3(0, -1, 0));
          const hits = rc.intersectObject(inst, true);
          if (hits && hits.length) { by = hits[0].point.y; break; }
        }
        if (by != null) break;
      }
      const e0 = track.elevAt ? track.elevAt(0) : 0;
      if (by != null && isFinite(by)) {
        inst.position.y += (e0 - by);
        const bb = new THREE.Box3().setFromObject(inst);
        window.__nordDbg = { glbStartY: Math.round(by * 10) / 10, elev0: Math.round(e0 * 10) / 10, shift: Math.round((e0 - by) * 10) / 10, minY: Math.round(bb.min.y), maxY: Math.round(bb.max.y) };
        try {
          const probe = {};
          for (const sQ of [120, 400, 900]) {
            const y0 = (track.elevAt ? track.elevAt(sQ) : 0) + 40;
            const row = [];
            for (let lat = -6; lat <= 6; lat += 2) {
              const q = track.pointAt(sQ, lat, {});
              rc.set(new THREE.Vector3(q.x, y0 + 200, q.z), new THREE.Vector3(0, -1, 0));
              const hs = rc.intersectObject(inst, true);
              row.push(hs.length ? (hs[0].object.material && hs[0].object.material.name || '?') + '@' + Math.round((hs[0].point.y - y0) * 10) / 10 : 'none');
            }
            probe[sQ] = row;
          }
          window.__nordProbe = probe;
        } catch (e) {}
      }
    } catch (e) { /* raycast alignment is best-effort */ }
  }).catch((e) => { console.warn('[world] nordschleife glb failed', e); });
  scene.add(group);
  return {
    mode, theme: 'nord', group, hero: true,
    setGantry(n) {},
    setQuality(q) { group.visible = q !== 'low' ? true : q === 'low' ? true : true; },
    update(dt, elapsed, camPos) { if (camPos) skyRoot.position.set(camPos.x, camPos.y - 1.5, camPos.z); },
    dispose() {
      scene.remove(group);
      // GLB geometries/materials stay cached in nordGlbCache (reused on the next race) — free only our own resources
      for (const g of ownGeos) { try { g.dispose(); } catch (e) {} }
      for (const m of ownMats) { try { m.dispose(); } catch (e) {} }
      for (const t of ownTexs) { try { t.dispose(); } catch (e) {} }
      scene.fog = null;
    },
  };
}


// ===========================================================================
// v19 — SHARED BIOME PMREM SKY REFLECTION + PBR MATERIAL UPGRADE
// One tiny procedural sky/horizon scene per biome is prefiltered into a PMREM env map, so car paint,
// wet asphalt, metallic guardrails and glass buildings all reflect the SAME sky / sunset / neon glow.
// ===========================================================================
const BIOME_SKY = {
  touge:  { top: 0x03040d, mid: 0x14264c, bot: 0x05070f, glow: 0xff9a4a, ground: 0x0a0c12 },
  harbor: { top: 0x02060f, mid: 0x0d2c48, bot: 0x040a14, glow: 0x2ad8ff, ground: 0x0a121e },
  canyon: { top: 0x2a1440, mid: 0xff9a4d, bot: 0x5a2a1e, glow: 0xffd08a, ground: 0x3a1f1a },
  rain:   { top: 0x0a0f1a, mid: 0x2c4058, bot: 0x0a0d14, glow: 0xbcd2f0, ground: 0x141a26 },
  apexgp: { top: 0x243c78, mid: 0xffb66e, bot: 0x8a5a44, glow: 0xffe6c0, ground: 0x5a6d4c },   // v30 — golden-hour env (matches the sunset sky)
  monaco: { top: 0x0b1140, mid: 0xff9d6c, bot: 0x2a2c58, glow: 0xffb07a, ground: 0x232a44 },
  nord:   { top: 0x1e5fae, mid: 0xdfe9f3, bot: 0x8ba1b6, glow: 0xfff0d2, ground: 0x3c4d35 },
  metro:  { top: 0x06132b, mid: 0x2f5484, bot: 0x0b1322, glow: 0xffd9a0, ground: 0x152030 },
  coast:  { top: 0x0c3f86, mid: 0xa9d6f0, bot: 0x35638c, glow: 0xfff0cc, ground: 0x3c5646 },
  coast_rocks: { top: 0x0b4694, mid: 0xc6e2f4, bot: 0x40719a, glow: 0xfff6dc, ground: 0x41584a },
  desert:    { top: 0x1b64c8, mid: 0xbfe4f8, bot: 0xe4d2a8, glow: 0xfff2cc, ground: 0x9a6c40 },
  racetrack: { top: 0x1c62c8, mid: 0xcbe8fd, bot: 0xa9c6da, glow: 0xfff6e0, ground: 0x4f7a30 },
  city:      { top: 0x235fbe, mid: 0xd2e8f6, bot: 0xa8bfd0, glow: 0xfff4dc, ground: 0x55704a },
  cherry:    { top: 0x4a6fbe, mid: 0xf4dbe8, bot: 0xe6c8d6, glow: 0xffe0ee, ground: 0x8a7480 },
};
let _biomePmrem = null;
const _biomeEnvCache = new Map();
function makeBiomeEnv(renderer, rawTheme) {
  if (!renderer) return null;
  const theme = _biomeEnvCache.has(rawTheme) ? rawTheme : (BIOME_SKY[rawTheme] ? rawTheme : 'touge');
  if (_biomeEnvCache.has(theme)) return _biomeEnvCache.get(theme);
  const def = BIOME_SKY[theme];
  try {
    if (!_biomePmrem) _biomePmrem = new THREE.PMREMGenerator(renderer);
    const sc = new THREE.Scene();
    const domeMat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false,
      uniforms: { cTop: { value: new THREE.Color(def.top) }, cMid: { value: new THREE.Color(def.mid) }, cBot: { value: new THREE.Color(def.bot) }, cGlow: { value: new THREE.Color(def.glow) }, cGnd: { value: new THREE.Color(def.ground) } },
      vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: 'uniform vec3 cTop, cMid, cBot, cGlow, cGnd; varying vec3 vP; void main(){ vec3 d = normalize(vP); float h = d.y; vec3 c = h >= 0.0 ? mix(cMid, cTop, pow(clamp(h,0.0,1.0), 0.5)) : mix(cMid, cGnd, clamp(-h*3.0,0.0,1.0)); float band = exp(-abs(h)*7.0); c = mix(c, cGlow, band*0.55); gl_FragColor = vec4(c, 1.0); }',
    });
    sc.add(new THREE.Mesh(new THREE.SphereGeometry(50, 24, 12), domeMat));
    const sun = new THREE.Mesh(new THREE.SphereGeometry(5.5, 12, 8), new THREE.MeshBasicMaterial({ color: def.glow })); sun.position.set(-18, 15, 22); sc.add(sun);
    const stripMat = new THREE.MeshBasicMaterial({ color: def.glow });
    for (const [x, y, z, ry] of [[18, 7, -8, 0.8], [-20, 6, -14, -0.6], [4, 10, -24, 0.2]]) { const st = new THREE.Mesh(new THREE.BoxGeometry(18, 1.4, 0.4), stripMat); st.position.set(x, y, z); st.rotation.y = ry; sc.add(st); }
    const floor = new THREE.Mesh(new THREE.CircleGeometry(40, 32), new THREE.MeshBasicMaterial({ color: def.ground })); floor.rotation.x = -Math.PI / 2; floor.position.y = -6; sc.add(floor);
    const rt = _biomePmrem.fromScene(sc, 0.04);
    _biomeEnvCache.set(theme, rt.texture);
    sc.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
    return rt.texture;
  } catch (e) { return null; }
}

// Convert every flat Lambert prop of the world into a PBR MeshStandardMaterial lit by the shared biome env map.
function upgradeWorldMaterials(group, env) {
  const cache = new Map();
  const conv = (m, o) => {
    if (!m || !m.isMeshLambertMaterial) return m;
    if (cache.has(m)) return cache.get(m);
    const nm = String(m.name || '') + ' ' + String(o.name || '');
    const metal = /guard|rail|armco|steel|metal|chrome|barrier|post|pole|gantry|pipe|truss/i.test(nm);
    const sm = new THREE.MeshStandardMaterial({
      color: m.color ? m.color.clone() : new THREE.Color(0xffffff), map: m.map || null,
      emissive: m.emissive ? m.emissive.clone() : new THREE.Color(0x000000), emissiveMap: m.emissiveMap || null, emissiveIntensity: m.emissiveIntensity != null ? m.emissiveIntensity : 1,
      side: m.side, transparent: m.transparent, opacity: m.opacity, vertexColors: m.vertexColors, flatShading: m.flatShading,
    });
    sm.name = m.name || '';
    sm.roughness = metal ? 0.32 : 0.8;
    sm.metalness = metal ? 0.74 : 0.05;
    sm.envMap = env || null;
    sm.envMapIntensity = metal ? 1.05 : 0.3;
    cache.set(m, sm);
    return sm;
  };
  group.traverse((o) => {
    if (!o.isMesh || !o.material) return;
    if (Array.isArray(o.material)) o.material = o.material.map((m) => conv(m, o));
    else o.material = conv(o.material, o);
  });
}

// ============================================================================
// v23 — REAL-GLB GAME-TRACK WORLD: the downloaded hand-modeled circuit/sprint GLBs (DESERT CIRCUIT ·
// GRAND PRIX RACEWAY · CITY OVERPASS · CHERRY MOUNTAIN). The GLB is rendered with its OWN lit PBR
// materials + sky reflections; every car drives directly on the modelled road surface (no procedural ribbon).
// ============================================================================
const GLB_TRACK_CFG = {
  desert: {
    top: 0x1b64c8, mid: 0xbfe4f8, bot: 0xe4d2a8, fog: 0xe7d6b2, near: 200, far: 1150, hz: 0xf8e9c8,
    hemiS: 0xfff2d8, hemiG: 0x9a6c40, hemiI: 1.18, dir: 0xfff1cf, dirI: 1.62, amb: 0x7a6a58, ambI: 0.30,
    sun: [-0.55, 0.34, 0.72], sunCol: 0xfff4d8, cloudOp: 0.5, ridges: 0,
    ground: 0xE9D28E, groundY: -0.45, groundSize: 5200, mist: null,
  },
  racetrack: {
    top: 0x1c62c8, mid: 0xcbe8fd, bot: 0xa9c6da, fog: 0xcfe4f2, near: 200, far: 1150, hz: 0xe4eef6,
    hemiS: 0xeaf5ff, hemiG: 0x557a3c, hemiI: 1.14, dir: 0xfff6e2, dirI: 1.62, amb: 0x6d84a0, ambI: 0.26,
    sun: [-0.5, 0.36, 0.75], sunCol: 0xfff7e0, cloudOp: 0.55, ridges: 1,
    ground: 0x649836, groundY: -0.85, groundSize: 5200, mist: null,
  },
  city: {
    top: 0x235fbe, mid: 0xd2e8f6, bot: 0xa8bfd0, fog: 0xd4e6f2, near: 230, far: 1350, hz: 0xe8f0f6,
    hemiS: 0xeef6ff, hemiG: 0x56704a, hemiI: 1.16, dir: 0xfff4e0, dirI: 1.58, amb: 0x6d8298, ambI: 0.28,
    sun: [-0.5, 0.38, 0.72], sunCol: 0xfff6e2, cloudOp: 0.5, ridges: 1,
    ground: 0x869750, groundY: -0.95, groundSize: 5600, mist: null,
  },
  cherry: {
    top: 0x4a6fbe, mid: 0xf4dbe8, bot: 0xe6c8d6, fog: 0xf0dde7, near: 170, far: 1100, hz: 0xfdeef2,
    hemiS: 0xfff0f4, hemiG: 0x8a7480, hemiI: 1.15, dir: 0xffeedd, dirI: 1.58, amb: 0x8a7a90, ambI: 0.30,
    sun: [-0.52, 0.30, 0.75], sunCol: 0xfff0e0, cloudOp: 0.6, ridges: 1,
    ground: null, groundY: 0, groundSize: 0, mist: 0xf6e4ec,
  },
};
function buildGlbTrackWorld(scene, track, mode, opts = {}) {
  const cfg = GLB_TRACK_CFG[track.theme] || GLB_TRACK_CFG.desert;
  // per-theme material polish for the GLB's own PBR materials (the desert road ships untextured pure white,
  // the diorama circuit road is pure black — both are re-tinted to believable sun-lit asphalt)
  const THEME_MAT_FIX = {
    desert: (m) => { if (/asphalt/i.test(m.name || '')) { m.color.setHex(0x4a4743); m.roughness = 1.0; m.envMapIntensity = 0.12; } },
    racetrack: (m) => { if (/^asfalto$/i.test(m.name || '')) { m.color.setHex(0x2f3238); } },
    city: (m) => { if (/bridgesupport/i.test(m.name || '')) { m.emissiveIntensity = 0.22; } },
  }[track.theme];
  const group = new THREE.Group();
  const ownGeos = [], ownMats = [], ownTexs = [];
  const own = (o) => { if (o && o.isTexture) ownTexs.push(o); else if (o && o.isMaterial) ownMats.push(o); else if (o) ownGeos.push(o); return o; };
  scene.fog = new THREE.Fog(cfg.fog, cfg.near, cfg.far);
  let biomeEnv = null;
  try {
    biomeEnv = makeBiomeEnv(opts.renderer, cfg.biome || track.theme);
    if (biomeEnv) { scene.environment = biomeEnv; try { setModelEnvMap(biomeEnv); } catch (e) {} }
  } catch (e) {}
  // ---- sky dome (gradient + horizon haze + soft distant ridgelines, zero hard band cuts) ----
  const skyMat = own(new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: {
      cTop: { value: new THREE.Color(cfg.top) }, cMid: { value: new THREE.Color(cfg.mid) }, cBot: { value: new THREE.Color(cfg.bot) },
      cHz: { value: new THREE.Color(cfg.hz) }, cSun: { value: new THREE.Color(cfg.sunCol) },
      sunDir: { value: new THREE.Vector3(cfg.sun[0], cfg.sun[1], cfg.sun[2]).normalize() }, uRidge: { value: cfg.ridges },
    },
    vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `uniform vec3 cTop; uniform vec3 cMid; uniform vec3 cBot; uniform vec3 cHz; uniform vec3 cSun; uniform vec3 sunDir; uniform float uRidge; varying vec3 vP;
      void main(){
        vec3 d = normalize(vP); float t = d.y;
        vec3 c = t > 0.0 ? mix(cMid, cTop, pow(clamp(t,0.0,1.0), 0.44)) : mix(cMid, cBot, clamp(-t*4.5,0.0,1.0));
        float hz = exp(-abs(t) * 7.5); c = mix(c, cHz, hz * 0.78);
        if (uRidge > 0.5) {
          float az = atan(d.x, d.z);
          float rf = 0.055 + 0.038 * abs(sin(az * 1.5 + 0.35)) + 0.022 * (1.0 - abs(sin(az * 4.0 + 2.1))) + 0.010 * sin(az * 9.0 + 0.7);
          float rn = 0.030 + 0.032 * abs(sin(az * 2.5 + 1.15)) + 0.016 * (1.0 - abs(sin(az * 6.5 + 0.4)));
          float mf = (1.0 - smoothstep(rf - 0.004, rf + 0.004, t)) * step(0.0, t);
          float mn = (1.0 - smoothstep(rn - 0.004, rn + 0.004, t)) * step(0.0, t);
          c = mix(c, mix(cHz, mix(cMid, cTop, 0.35), 0.55), mf * 0.55);
          c = mix(c, mix(cHz, mix(cMid, cTop, 0.5), 0.72), mn * 0.62);
        }
        float s = max(dot(d, sunDir), 0.0);
        c += cSun * (pow(s, 14.0) * 0.26 + pow(s, 90.0) * 0.22);
        gl_FragColor = vec4(c, 1.0);
      }`,
  }));
  const skyRoot = new THREE.Group(); skyRoot.name = 'glbTrackSky'; group.add(skyRoot);
  const sky = new THREE.Mesh(own(new THREE.SphereGeometry(1250, 24, 12)), skyMat);
  sky.frustumCulled = false; skyRoot.add(sky);
  const hemi = new THREE.HemisphereLight(cfg.hemiS, cfg.hemiG, cfg.hemiI); group.add(hemi);
  const sunL = new THREE.DirectionalLight(cfg.dir, cfg.dirI); sunL.position.set(cfg.sun[0] * 700, cfg.sun[1] * 700, cfg.sun[2] * 700); group.add(sunL);
  const amb = new THREE.AmbientLight(cfg.amb, cfg.ambI); group.add(amb);
  // sun glow sprite + drifting clouds
  const sunTex = own(new THREE.CanvasTexture(makeGlowCanvas(128, 'rgba(255,252,240,1)', 'rgba(255,238,196,0.55)')));
  sunTex.colorSpace = THREE.SRGBColorSpace;
  const sunMat = own(new THREE.SpriteMaterial({ map: sunTex, transparent: true, fog: false, depthWrite: false, blending: THREE.AdditiveBlending }));
  const sunSp = new THREE.Sprite(sunMat); sunSp.position.set(cfg.sun[0] * 900, cfg.sun[1] * 820, cfg.sun[2] * 900); sunSp.scale.setScalar(210); skyRoot.add(sunSp);
  const clTex = own(cloudTexture());
  const clMat = own(new THREE.SpriteMaterial({ map: clTex, transparent: true, opacity: cfg.cloudOp || 0.5, fog: false, depthWrite: false, color: 0xffffff }));
  const crnd = mulberry32(track.theme.length * 977 + 31);
  const clouds = [];
  for (let i = 0; i < 12; i++) {
    const sp = new THREE.Sprite(clMat);
    const az = (i / 12) * Math.PI * 2 + crnd() * 0.4, d = 900 + crnd() * 360;
    sp.position.set(Math.sin(az) * d, 260 + crnd() * 200, Math.cos(az) * d);
    sp.scale.set(260 + crnd() * 200, 74 + crnd() * 48, 1);
    skyRoot.add(sp); clouds.push(sp);
  }
  // outer ground (hides the model edge → seamless horizon) or cloud-sea mist for the floating mountain road
  if (cfg.ground != null) {
    const gm = own(new THREE.MeshLambertMaterial({ color: cfg.ground }));
    const g = new THREE.Mesh(own(new THREE.PlaneGeometry(cfg.groundSize, cfg.groundSize, 1, 1)), gm);
    g.rotation.x = -Math.PI / 2; g.position.y = cfg.groundY; g.renderOrder = -1; group.add(g);
  }
  if (cfg.mist != null) {
    const mm = own(new THREE.MeshBasicMaterial({ color: cfg.mist, transparent: true, opacity: 0.92, fog: true, depthWrite: false }));
    const mp = new THREE.Mesh(own(new THREE.PlaneGeometry(5200, 5200, 1, 1)), mm);
    mp.rotation.x = -Math.PI / 2; mp.position.y = -26; mp.renderOrder = -1; group.add(mp);
  }

  // ---- start / finish gantries + painted checker line riding the modelled road ----
  const gantryLights = [];
  function addGantry(sPos, label, sub, accent, checker) {
    const pt = track.pointAt(sPos, 0, {});
    const g = new THREE.Group();
    g.position.set(pt.x, pt.y || 0, pt.z);
    g.rotation.y = pt.yaw;
    const w = track.halfWidth * 2 + 2.6, h = 6.4;
    const postMat = own(new THREE.MeshStandardMaterial({ color: 0x1a2029, roughness: 0.5, metalness: 0.6 }));
    const postGeo = own(new THREE.BoxGeometry(0.55, h, 0.55));
    for (const sx of [-1, 1]) {
      const post = new THREE.Mesh(postGeo, postMat);
      post.position.set(sx * (w / 2), h / 2, 0); g.add(post);
    }
    const beam = new THREE.Mesh(own(new THREE.BoxGeometry(w + 0.6, 0.5, 0.7)), postMat);
    beam.position.set(0, h, 0); g.add(beam);
    const banTex = own(roadBannerTexture(label, sub, accent));
    const banGeo = own(new THREE.PlaneGeometry(w - 1.2, 1.55));
    const banMat = own(new THREE.MeshBasicMaterial({ map: banTex, side: THREE.FrontSide, toneMapped: false }));
    const banF = new THREE.Mesh(banGeo, banMat); banF.position.set(0, h - 1.15, -0.02); banF.rotation.y = Math.PI; g.add(banF);
    const banB = new THREE.Mesh(banGeo, banMat); banB.position.set(0, h - 1.15, 0.02); g.add(banB);
    for (const sx of [-1, 1]) {
      const lm = own(new THREE.MeshBasicMaterial({ color: checker ? 0xff2a3c : 0x2ad8ff, toneMapped: false }));
      const bar = new THREE.Mesh(own(new THREE.BoxGeometry(w - 1.2, 0.12, 0.12)), lm);
      bar.position.set(0, h - 2.05, 0.32); g.add(bar);
      gantryLights.push(lm);
    }
    const stripeMat = own(new THREE.MeshBasicMaterial({
      map: checker ? own(roadCheckerTexture()) : null, color: checker ? 0xffffff : 0xf2f5f8,
      transparent: !checker, opacity: checker ? 1 : 0.85, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, toneMapped: false,
    }));
    if (checker) { stripeMat.map.repeat.set(Math.max(2, Math.round(track.halfWidth * 2 / 1.6)), 1); stripeMat.map.wrapS = THREE.RepeatWrapping; }
    const stripe = new THREE.Mesh(own(new THREE.PlaneGeometry(track.halfWidth * 2, checker ? 1.8 : 0.28)), stripeMat);
    stripe.rotation.x = -Math.PI / 2; stripe.position.set(0, 0.045, 0); stripe.renderOrder = 2;
    g.add(stripe);
    group.add(g);
    return g;
  }
  if (track.sprint) {
    addGantry(1.5, track.name, 'A→B SPRINT · START', '#2ad8ff', false);
    addGantry(track.finishS || track.L, 'FINISH', 'A→B SPRINT · GOAL', '#ffb020', true);
  } else {
    addGantry(1.5, track.name, 'CIRCUIT · START / FINISH', '#ffb020', true);
  }

  // ---- the real GLB track (own PBR materials, lit) ----
  const routeGuide = addRouteGuidance(track, group, own, [], { wallOut: 0.65 });
  const glb = track.glb;
  let loaded = null;
  loadBackdropGlb(glb.url).then((gltf) => {
    if (!gltf || !gltf.scene || !group.parent) return;
    const inst = gltf.scene.clone(true);
    const s = glb.scale || 1;
    inst.scale.setScalar(s);
    inst.position.set(glb.gx || 0, glb.gy || 0, glb.gz || 0);
    const soft = !!window.__softGL; const maxA = Number(window.__maxAniso) || 4;
    inst.traverse((o) => {
      if (!o.isMesh) return;
      o.frustumCulled = true;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of mats) {
        if (!m) continue;
        if (m.map) { m.map.anisotropy = soft ? 1 : Math.max(1, Math.min(8, maxA)); m.map.needsUpdate = true; }
        if ('envMapIntensity' in m) m.envMapIntensity = Math.max(m.envMapIntensity || 1, 0.8);
        if (THEME_MAT_FIX) THEME_MAT_FIX(m);
        m.needsUpdate = true;
      }
    });
    loaded = inst; group.add(inst);
    try {
      inst.updateMatrixWorld(true);
      const bb = new THREE.Box3().setFromObject(inst);
      const stats = { meshes: 0, tris: 0 };
      inst.traverse((o) => { if (o.isMesh) { stats.meshes++; const g2 = o.geometry; stats.tris += (g2.index ? g2.index.count : (g2.attributes.position ? g2.attributes.position.count : 0)) / 3; } });
      window.__glbTrackDbg = { url: glb.url, min: bb.min.toArray().map((v) => Math.round(v)), max: bb.max.toArray().map((v) => Math.round(v)), stats };
    } catch (e) {}
  }).catch((e) => { console.warn('[world] glb track failed', e); });

  scene.add(group);
  return {
    mode, theme: track.theme, group, hero: true,
    setGantry(n) {
      for (const lm of gantryLights) { if (lm.color) lm.color.setHex(n === 6 ? 0x2aff6a : (n === 0 ? 0xff2a3c : 0x2ad8ff)); }
    },
    setQuality(q) {},
    update(dt, elapsed, camPos) {
      if (camPos) skyRoot.position.set(camPos.x, camPos.y - 2.0, camPos.z);
      if (routeGuide) {
        for (const t of routeGuide.scrollTex) t.offset.x = (-elapsed * 0.9) % 1;
        const pulse = 0.58 + 0.14 * Math.sin(elapsed * 3.1);
        if (routeGuide.arrowMats[0]) routeGuide.arrowMats[0].opacity = pulse;
        if (routeGuide.arrowMats[1]) routeGuide.arrowMats[1].opacity = pulse + 0.16;
      }
      for (let i = 0; i < clouds.length; i++) {
        const c = clouds[i];
        c.position.x += dt * (1.1 + (i % 3) * 0.5);
        if (c.position.x > 1400) c.position.x = -1400;
      }
    },
    dispose() {
      scene.remove(group);
      for (const g of ownGeos) { try { g.dispose(); } catch (e) {} }
      for (const m of ownMats) { try { m.dispose(); } catch (e) {} }
      for (const t of ownTexs) { try { t.dispose(); } catch (e) {} }
      scene.fog = null;
    },
  };
}

// ---------------------------------------------------------------------------
// Main world builder
// ---------------------------------------------------------------------------
export function buildWorld(scene, track, mode, opts = {}) {
  const group = new THREE.Group();
  const disposables = [];
  const trackD = (o) => { disposables.push(o); return o; };
  const add = (m) => { group.add(m); return m; };
  const rawTheme = opts.theme || track.theme || ({ drift: 'touge', f1: 'apexgp', street: 'rain' }[mode]) || 'touge';
  if (rawTheme === 'nord') return buildNordWorld(scene, track, mode);
  if (track && track.glbRoad) return GLB_TRACK_CFG[track.theme] ? buildGlbTrackWorld(scene, track, mode, opts) : buildRoadWorld(scene, track, mode);
  const isMetro = rawTheme === 'metro';
  const theme = isMetro ? 'rain' : rawTheme;
  const rnd = mulberry32(theme.length * 733 + 17);
  const half = track.halfWidth;
  const tmp = {};
  // v19 — shared biome PMREM reflection map for the whole world + every car in the race
  const biomeEnv = makeBiomeEnv(opts.renderer, rawTheme);
  if (biomeEnv) { scene.environment = biomeEnv; try { setModelEnvMap(biomeEnv); } catch (e) {} }
  let rainGroup = null;
  let waterTex = null;
  let gfxQ = 'high';

  // ---------------- sky + fog + lights ----------------
  const skyCfg = {
    touge:  { top: 0x03040d, mid: 0x132348, bot: 0x05070f, fog: 0x070b1a, near: 50, far: 300, hemiS: 0x8fa8ff, hemiG: 0x12151f, hemiI: 1.6, dir: 0xaec4ff, dirI: 1.0 },
    harbor: { top: 0x02060f, mid: 0x0d2c48, bot: 0x040a14, fog: 0x06101e, near: 60, far: 330, hemiS: 0x8fd8ff, hemiG: 0x101826, hemiI: 1.7, dir: 0x9fd0ff, dirI: 1.05 },
    canyon: { top: 0x2a1440, mid: 0xff9a4d, bot: 0x5a2a1e, fog: 0xc06a3c, near: 90, far: 470, hemiS: 0xffd0a0, hemiG: 0x3a1f1a, hemiI: 1.9, dir: 0xffb070, dirI: 2.1 },
    rain:   { top: 0x0a0f1a, mid: 0x243447, bot: 0x0a0d14, fog: 0x1a2433, near: 60, far: 320, hemiS: 0xa8c4e8, hemiG: 0x141a26, hemiI: 1.55, dir: 0xbcd2f0, dirI: 1.15 },
    // v27 — SPRINT GRAND PRIX: golden-hour retune (warm low sun, amber haze, golden env map)
  // v30 — F1 GP readability: brighter amber sky light, warm ground bounce (no crushed undersides), cleaner warm-white key
  apexgp: { top: 0x1c3d86, mid: 0xffb46a, bot: 0x9a5a44, fog: 0xefa068, near: 150, far: 560, hemiS: 0xffe2c0, hemiG: 0x7e6853, hemiI: 2.35, dir: 0xffc690, dirI: 3.05 },
    monaco: { top: 0x0b1140, mid: 0xff9d6c, bot: 0x2a2c58, fog: 0x584468, near: 90, far: 470, hemiS: 0xffd2ae, hemiG: 0x232a44, hemiI: 1.85, dir: 0xffb07a, dirI: 1.7 },
    coast: { top: 0x0c3f86, mid: 0xa9d6f0, bot: 0x35638c, fog: 0x9cc3dc, near: 170, far: 640, hemiS: 0xe9f4ff, hemiG: 0x3c5646, hemiI: 2.05, dir: 0xfff0d0, dirI: 2.5 },
    coast_rocks: { top: 0x0b4694, mid: 0xc6e2f4, bot: 0x40719a, fog: 0xaad0e6, near: 180, far: 660, hemiS: 0xeaf5ff, hemiG: 0x41584a, hemiI: 2.1, dir: 0xfff3d8, dirI: 2.55 },
  }[theme] || { top: 0x03040d, mid: 0x132348, bot: 0x05070f, fog: 0x070b1a, near: 50, far: 300, hemiS: 0x8fa8ff, hemiG: 0x12151f, hemiI: 1.6, dir: 0xaec4ff, dirI: 1.0 };
  // v12: SKYLINE EXPRESS gets its own richer night-city atmosphere (deeper blue zenith, brighter haze, stronger lights)
  if (isMetro) Object.assign(skyCfg, { top: 0x06132b, mid: 0x2f5484, bot: 0x0b1322, fog: 0x162a46, near: 80, far: 460, hemiS: 0xbad4f6, hemiG: 0x152030, hemiI: 1.85, dir: 0xc8dcf6, dirI: 1.45 });
  // v15 clarity: push fog back (~45% further) so distant road, skyline & landmarks stay crisp
  scene.fog = new THREE.Fog(skyCfg.fog, Math.round(skyCfg.near * 1.45), Math.round(skyCfg.far * 1.42));

  // v23 — cohesive atmospheric sky dome: gradient + horizon haze + soft layered ridgelines + sun/moon glow
  // (smooth fog-matched bands everywhere — zero hard horizontal cuts between sky and ground).
  const skyRidge = (theme === 'apexgp' || theme === 'monaco' || theme === 'canyon') ? 1.0 : 0.7;
  const skySunCol = theme === 'canyon' ? 0xffd08a : theme === 'monaco' ? 0xffb07a : theme === 'apexgp' ? 0xffc27a : theme === 'rain' ? 0x9fb6d8 : 0x8fa8ff;
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: {
      cTop: { value: new THREE.Color(skyCfg.top) },
      cMid: { value: new THREE.Color(skyCfg.mid) },
      cBot: { value: new THREE.Color(skyCfg.bot) },
      cHz: { value: new THREE.Color(skyCfg.fog) },
      cSun: { value: new THREE.Color(skySunCol) },
      uSunDir: { value: new THREE.Vector3(-0.4, 0.3, 0.7).normalize() },
      uRidge: { value: skyRidge },
    },
    vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `uniform vec3 cTop; uniform vec3 cMid; uniform vec3 cBot; uniform vec3 cHz; uniform vec3 cSun; uniform vec3 uSunDir; uniform float uRidge; varying vec3 vP;
      void main(){
        vec3 d = normalize(vP); float t = d.y;
        vec3 c = t > 0.0 ? mix(cMid, cTop, pow(clamp(t,0.0,1.0), 0.5)) : mix(cMid, cBot, clamp(-t*4.0,0.0,1.0));
        float hz = exp(-abs(t) * 7.0); c = mix(c, cHz, hz * 0.82);
        float az = atan(d.x, d.z);
        float rf = 0.052 + 0.036 * abs(sin(az * 1.5 + 0.35)) + 0.020 * (1.0 - abs(sin(az * 4.0 + 2.1))) + 0.010 * sin(az * 9.0 + 0.7);
        float rn = 0.028 + 0.030 * abs(sin(az * 2.5 + 1.15)) + 0.014 * (1.0 - abs(sin(az * 6.5 + 0.4)));
        float mf = (1.0 - smoothstep(rf - 0.004, rf + 0.004, t)) * step(0.0, t);
        float mn = (1.0 - smoothstep(rn - 0.004, rn + 0.004, t)) * step(0.0, t);
        c = mix(c, mix(cHz, mix(cMid, cTop, 0.35), 0.55), mf * 0.55 * uRidge);
        c = mix(c, mix(cHz, mix(cMid, cTop, 0.5), 0.72), mn * 0.62 * uRidge);
        float s = max(dot(d, uSunDir), 0.0);
        c += cSun * (pow(s, 16.0) * 0.20 + pow(s, 90.0) * 0.16);
        gl_FragColor = vec4(c, 1.0);
      }`,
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
  // v30 — F1 GP: soft sky fill from the shaded side so grandstand shells / walls keep their shape instead of crushing to black
  if (theme === 'apexgp') {
    const fill = new THREE.DirectionalLight(0xa9c0e6, 0.62);
    fill.position.set(-90, 60, -70);
    add(fill);
  }

  // celestial body direction relative to the main straight
  const yaw0 = track.yaw[Math.min(track.n - 1, 12)];
  const celAz = yaw0 - 0.35;
  const celDist = 600;
  {
    const sunEl = { apexgp: 0.15, monaco: 0.14, canyon: 0.17 }[theme] ?? 0.36;
    skyMat.uniforms.uSunDir.value.set(Math.sin(celAz) * Math.cos(sunEl), Math.sin(sunEl), Math.cos(celAz) * Math.cos(sunEl)).normalize();
  }
  const sunDirV27 = skyMat.uniforms.uSunDir.value.clone();
  const sunPosV27 = sunDirV27.clone().multiplyScalar(600);

  if (theme === 'touge' || theme === 'harbor' || theme === 'rain') {
    // stars (dimmed in rain)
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
    const sm = new THREE.PointsMaterial({ color: 0xd6e2ff, size: 1.7, sizeAttenuation: false, fog: false, transparent: true, opacity: theme === 'rain' ? 0.25 : 0.9, depthWrite: false });
    trackD(sg); trackD(sm);
    const stars = new THREE.Points(sg, sm); stars.frustumCulled = false; add(stars);
    // moon
    const moonTex = trackD(moonTexture());
    const moonMat = trackD(new THREE.SpriteMaterial({ map: moonTex, transparent: true, fog: false, depthWrite: false, opacity: theme === 'rain' ? 0.35 : 1 }));
    const moon = new THREE.Sprite(moonMat);
    moon.position.set(Math.sin(celAz) * celDist, 215, Math.cos(celAz) * celDist);
    moon.scale.setScalar(105);
    add(moon);
  } else if (theme === 'apexgp') {
    const glowC = makeGlowCanvas(128, 'rgba(255,252,235,1)', 'rgba(255,240,190,0.5)');
    const sunTex = trackD(new THREE.CanvasTexture(glowC)); sunTex.colorSpace = THREE.SRGBColorSpace;
    const sunMat = trackD(new THREE.SpriteMaterial({ map: sunTex, transparent: true, fog: false, depthWrite: false, blending: THREE.AdditiveBlending, color: 0xffd49a }));
    const sun = new THREE.Sprite(sunMat);
    sun.position.set(Math.sin(celAz) * celDist, 128, Math.cos(celAz) * celDist);
    sun.scale.setScalar(260);
    add(sun);
    // clouds
    const clTex = trackD(cloudTexture());
    for (let i = 0; i < 9; i++) {
      const m = trackD(new THREE.SpriteMaterial({ map: clTex, transparent: true, opacity: 0.62, fog: false, depthWrite: false, color: 0xffc9a0 }));
      const sp = new THREE.Sprite(m);
      const az = (i / 9) * Math.PI * 2 + rnd() * 0.4;
      const d = 480 + rnd() * 120;
      sp.position.set(Math.sin(az) * d, 120 + rnd() * 120, Math.cos(az) * d);
      sp.scale.set(180 + rnd() * 120, 70 + rnd() * 40, 1);
      add(sp);
    }
  } else {
    // dusk / sunset sun low on the horizon (canyon, monaco)
    const warm = theme === 'canyon';
    const glowC = makeGlowCanvas(128, warm ? 'rgba(255,235,170,1)' : 'rgba(255,225,160,1)', warm ? 'rgba(255,120,60,0.6)' : 'rgba(255,140,80,0.55)');
    const sunTex = trackD(new THREE.CanvasTexture(glowC)); sunTex.colorSpace = THREE.SRGBColorSpace;
    const sunMat = trackD(new THREE.SpriteMaterial({ map: sunTex, transparent: true, fog: false, depthWrite: false, blending: THREE.AdditiveBlending }));
    const sun = new THREE.Sprite(sunMat);
    sun.position.set(Math.sin(celAz) * 600, warm ? 70 : 48, Math.cos(celAz) * 600);
    sun.scale.setScalar(warm ? 330 : 280);
    add(sun);
    const clTex = trackD(cloudTexture());
    for (let i = 0; i < 6; i++) {
      const m = trackD(new THREE.SpriteMaterial({ map: clTex, transparent: true, opacity: warm ? 0.5 : 0.42, fog: false, depthWrite: false, color: warm ? 0xffc9a0 : 0xe8b8c8 }));
      const sp = new THREE.Sprite(m);
      const az = (i / 6) * Math.PI * 2 + rnd() * 0.5;
      const d = 500 + rnd() * 100;
      sp.position.set(Math.sin(az) * d, 110 + rnd() * 90, Math.cos(az) * d);
      sp.scale.set(200 + rnd() * 130, 60 + rnd() * 40, 1);
      add(sp);
    }
  }

  // ---------------- ground, road, shoulders ----------------
  const groundColor = { touge: 0x0b1511, harbor: 0x06121f, canyon: 0x4a2a1e, rain: 0x141824, apexgp: 0x3f7d3f, monaco: 0x0a1a2a, coast: 0x0d3247, coast_rocks: 0x0e364d }[theme] ?? 0x0b1511;
  // v18 — F1 circuit gets a real mowed-lawn grass texture instead of a flat green sheet; Monaco gets a dark harbour plaza
  let groundMat;
  if (theme === 'apexgp') {
    const gT = trackD(grassTexture()); gT.repeat.set(80, 80);
    groundMat = trackD(new THREE.MeshLambertMaterial({ map: gT, color: 0xffffff }));
  } else if (theme === 'monaco') {
    const pT = trackD(canvasTex(256, 256, (ctx, w, h) => {
      const r = mulberry32(4407);
      ctx.fillStyle = '#1c2334'; ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 26; i++) { ctx.fillStyle = i % 2 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.12)'; ctx.fillRect(0, i * h / 26, w, h / 26 + 1); }
      for (let i = 0; i < 1400; i++) { const g = 40 + Math.floor(r() * 60); ctx.fillStyle = `rgba(${g},${g + 8},${g + 22},${(0.12 + r() * 0.2).toFixed(3)})`; ctx.fillRect(r() * w, r() * h, 2 + r() * 3, 2 + r() * 3); }
    }, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping }));
    pT.repeat.set(60, 60);
    groundMat = trackD(new THREE.MeshLambertMaterial({ map: pT, color: 0xffffff }));
  } else {
    groundMat = trackD(new THREE.MeshLambertMaterial({ color: groundColor }));
  }
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(1800, 1800), groundMat);

  // v18 (#21631) — crisp DOUBLE YELLOW centreline on mountain/touge & street (two solid amber stripes over the dashed paint)
  if (theme === 'touge' || theme === 'canyon' || theme === 'coast' || theme === 'coast_rocks') {
    const dyM = trackD(new THREE.MeshBasicMaterial({ color: 0xffb01e, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    add(closedRibbon(track, -0.34, -0.22, 0.012, dyM, 8));
    add(closedRibbon(track, 0.22, 0.34, 0.012, dyM, 8));
    // subtle glossy wet-sheen strip down the middle of the lanes (cheap additive highlight — no shader cost)
    const sheenM = trackD(new THREE.MeshBasicMaterial({ color: 0x9fd8ff, transparent: true, opacity: 0.055, blending: THREE.AdditiveBlending, depthWrite: false }));
    add(closedRibbon(track, -half * 0.62, -half * 0.28, 0.02, sheenM, 8));
    add(closedRibbon(track, half * 0.28, half * 0.62, 0.02, sheenM, 8));
  }
  if (theme === 'rain' || isMetro) {
    // v18 — glossy wet-asphalt sheen on SKYLINE EXPRESS / RAIN (soft additive lane reflections)
    const sheenM = trackD(new THREE.MeshBasicMaterial({ color: 0x8fc8ff, transparent: true, opacity: 0.075, blending: THREE.AdditiveBlending, depthWrite: false }));
    add(closedRibbon(track, -half * 0.66, -half * 0.3, 0.02, sheenM, 8));
    add(closedRibbon(track, half * 0.3, half * 0.66, 0.02, sheenM, 8));
  }  ground.rotation.x = -Math.PI / 2; ground.position.y = -0.08;
  add(ground);
  // sea shimmer plane for the harbour themes (harbor, monaco)
  if (theme === 'harbor' || theme === 'monaco' || theme === 'coast' || theme === 'coast_rocks') {
    waterTex = trackD(canvasTex(256, 256, (ctx, w, h) => {
      ctx.fillStyle = theme === 'harbor' ? '#04101f' : theme === 'monaco' ? '#0a1830' : '#16527e'; ctx.fillRect(0, 0, w, h);
      const wr = mulberry32(555);
      for (let i = 0; i < 130; i++) {
        const y = wr() * h, x = wr() * w, len = 12 + wr() * 46;
        ctx.strokeStyle = i % 3 === 0 ? 'rgba(120,220,255,0.28)' : 'rgba(255,170,210,0.14)';
        ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + len, y); ctx.stroke();
      }
    }, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, aniso: 2 }));
    waterTex.repeat.set(26, 26);
    const wMat = trackD(new THREE.MeshBasicMaterial({ map: waterTex, transparent: true, opacity: (theme === 'coast' || theme === 'coast_rocks') ? 0.88 : 0.62, depthWrite: false }));
    const water = new THREE.Mesh(new THREE.PlaneGeometry(1500, 1500), wMat);
    water.rotation.x = -Math.PI / 2; water.position.y = -0.05;
    add(water);
  }

  const roadStyle = ROAD_STYLE[theme] || ROAD_STYLE.touge;
  // v27 — road surface: PBR asphalt with anisotropic reflections on the tunnel-pass (touge) & grand-prix (apexgp) circuits
  // v27 — real anisotropy reflection is skipped on software GL (SwiftShader link limits) / QA flag → the original Standard PBR path
  const canAniso = !IS_LOW_MEM && !(typeof window !== 'undefined' && (window.__softGL || window.__apexNoAniso));
  const roadAniso = (theme === 'touge' || theme === 'apexgp') && canAniso;
  const roadMat = trackD(roadAniso ? new THREE.MeshPhysicalMaterial({
    map: trackD(roadTexture(theme)),
    roughnessMap: trackD(roadRoughnessTex(theme)),
    normalMap: trackD(roadNormalTex(theme)),
    normalScale: new THREE.Vector2(0.72, 0.72),
    roughness: 0.46, metalness: 0.18,
    anisotropy: 0.86, anisotropyRotation: 0.0,
    clearcoat: 0.22, clearcoatRoughness: 0.42,
    envMap: biomeEnv || getCarEnvMap() || null,
    envMapIntensity: theme === 'touge' ? 1.05 : 0.85,
    color: 0xffffff,
  }) : new THREE.MeshStandardMaterial({
    map: trackD(roadTexture(theme)),
    roughnessMap: trackD(roadRoughnessTex(theme)),
    normalMap: trackD(roadNormalTex(theme)),
    normalScale: new THREE.Vector2(isMetro || roadStyle.wet > 0 ? 0.26 : 0.30, isMetro || roadStyle.wet > 0 ? 0.26 : 0.30),
    roughness: isMetro ? 0.24 : roadStyle.wet > 0 ? 0.28 : 0.62,
    metalness: isMetro ? 0.38 : roadStyle.wet > 0 ? 0.32 : 0.05,
    envMap: biomeEnv || getCarEnvMap() || null,
    envMapIntensity: isMetro ? 1.3 : roadStyle.wet > 0 ? 1.18 : 0.42,
    color: isMetro ? 0xd9e6fa : 0xffffff,
  }));   // v23: + micro-grain normal map (PBR tiling asphalt)
  add(closedRibbon(track, -half, half, 0, roadMat, 8));

  const shoulderColor = { touge: 0x1a1c22, harbor: 0x1c2530, canyon: 0x5a3a28, rain: 0x20242e, apexgp: 0x5e6672, monaco: 0x30343d, coast: 0x8f9a8c, coast_rocks: 0x8c978a }[theme] ?? 0x1a1c22;
  const shMat = trackD(new THREE.MeshLambertMaterial({ color: shoulderColor }));
  add(closedRibbon(track, -half - 1.15, -half, -0.02, shMat, 8));
  add(closedRibbon(track, half, half + 1.15, -0.02, shMat, 8));

  // ============================================================================
  // v23 — SHARED TRACKSIDE KIT (procedural quality pass): crisp red/white apex kerbs + catch fencing on the
  // rally / street themes that had none (the F1 circuits build their own), matching the real GLB tracks.
  // ============================================================================
  if (theme === 'touge' || theme === 'rain' || theme === 'harbor' || theme === 'canyon') {
    const curbMatS = trackD(new THREE.MeshStandardMaterial({
      map: trackD(curbTexture()), side: THREE.DoubleSide, roughness: 0.5, metalness: 0.0,
      envMap: biomeEnv || null, envMapIntensity: 0.45, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2,
    }));
    const curbPredS = (i) => Math.abs(track.kappa[i]) > 0.0125;
    add(segmentedRibbon(track, -half - 0.86, -half, 0.024, curbMatS, 2.2, curbPredS));
    add(segmentedRibbon(track, half, half + 0.86, 0.024, curbMatS, 2.2, curbPredS));
    if (theme !== 'touge') {
      // chain-link catch fence above the barriers on the street circuits (2 draw calls + instanced steel posts)
      const fMatS = trackD(new THREE.MeshBasicMaterial({ map: trackD(fenceTexture()), transparent: true, opacity: 0.62, side: THREE.DoubleSide, depthWrite: false }));
      fMatS.map.repeat.set(1, 1);
      add(verticalRibbon(track, -half - 1.2, 1.0, 3.4, fMatS, 6));
      add(verticalRibbon(track, half + 1.2, 1.0, 3.4, fMatS, 6));
      const fPostG = trackD(new THREE.BoxGeometry(0.1, 3.5, 0.1));
      const fPostM = trackD(new THREE.MeshLambertMaterial({ color: 0x8c97a8 }));
      const fList = [];
      for (let sN = 0; sN < track.L; sN += 44) for (const sd of [-1, 1]) {
        const pp = track.pointAt(sN, sd * (half + 1.2), {});
        const nrF = track.nearest(pp.x, pp.z, null); if (Math.abs(nrF.lat) >= half + 0.9) fList.push(pp);
      }
      if (fList.length) {
        const pI = new THREE.InstancedMesh(fPostG, fPostM, fList.length); const dm = new THREE.Object3D();
        fList.forEach((pp, k) => { dm.position.set(pp.x, 2.75, pp.z); dm.rotation.set(0, pp.yaw, 0); dm.updateMatrix(); pI.setMatrixAt(k, dm.matrix); });
        pI.count = fList.length; pI.instanceMatrix.needsUpdate = true; pI.frustumCulled = false; add(pI);
      }
    }
  }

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
  const postMat = trackD(new THREE.MeshLambertMaterial({ color: theme === 'apexgp' || theme === 'monaco' ? 0x23262d : 0x1d2029 }));
  const postGeo = trackD(new THREE.BoxGeometry(0.34, 9.0, 0.34));
  for (const sx of [-1, 1]) {
    const post = new THREE.Mesh(postGeo, postMat);
    post.position.set(sx * (half + 2.75), 4.5, 0);   // v17 corridor clearance: legs outside half + 2.5 m
    gantry.add(post);
  }
  const beam = new THREE.Mesh(trackD(new THREE.BoxGeometry((half + 2.75) * 2 + 0.6, 0.6, 0.44)), postMat);
  beam.position.set(0, 8.7, 0); gantry.add(beam);   // v17: overhead bottom >= roadY + 6.5 m
  // banner (faces oncoming drivers: rotate PI so its front faces -z local)
  const banTex = trackD(bannerTexture(mode, track.name, theme === 'monaco' ? 'HARBOUR GP' : null));
  const banGeo = trackD(new THREE.PlaneGeometry(half * 2 + 0.4, 1.55));
  // v18 — back-to-back front-facing planes (front for oncoming drivers, its own un-mirrored face for the finish/reverse camera)
  const banMat = trackD(new THREE.MeshBasicMaterial({ map: banTex, side: THREE.FrontSide }));
  const banner = new THREE.Mesh(banGeo, banMat);
  banner.position.set(0, 7.45, -0.05); banner.rotation.y = Math.PI;
  gantry.add(banner);
  const bannerBack = new THREE.Mesh(banGeo, banMat);
  bannerBack.position.set(0, 7.45, 0.05); bannerBack.rotation.y = 0;
  gantry.add(bannerBack);

  const gantryMats = [];
  const gantryGlows = [];
  if (theme === 'apexgp' || theme === 'monaco') {
    const pod = new THREE.Mesh(trackD(new THREE.BoxGeometry(4.2, 1.05, 0.34)), trackD(new THREE.MeshLambertMaterial({ color: 0x0c0e12 })));
    pod.position.set(0, 9.6, -0.05); gantry.add(pod);
    const stick = new THREE.Mesh(trackD(new THREE.BoxGeometry(0.24, 0.5, 0.24)), postMat);
    stick.position.set(0, 9.2, 0); gantry.add(stick);
    const circleGeo = trackD(new THREE.CircleGeometry(0.3, 14));
    for (let i = 0; i < 5; i++) {
      const m = trackD(new THREE.MeshBasicMaterial({ color: 0x1d0f0f }));
      const c = new THREE.Mesh(circleGeo, m);
      c.position.set((i - 2) * 0.82, 9.55, -0.24);
      c.rotation.y = Math.PI;
      gantry.add(c);
      gantryMats.push(m);
    }
    const gt = trackD(new THREE.CanvasTexture(makeGlowCanvas(64)));
    gt.colorSpace = THREE.SRGBColorSpace;
    for (let i = 0; i < 5; i++) {
      const gm = trackD(new THREE.SpriteMaterial({ map: gt, color: 0xff2222, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
      const sp = new THREE.Sprite(gm);
      sp.position.set((i - 2) * 0.82, 9.55, -0.45);
      sp.scale.setScalar(1.5);
      gantry.add(sp); gantryGlows.push(sp);
    }
  }

  // ---------------- v22 (#23854): A→B SPRINT FINISH GATE (procedural sprints: metro · coast · coast_rocks) ----------------
  if (track.sprint) {
    const fs = track.finishS || track.L;
    const fE = (s) => ((track.hasElev && track.elevAt) ? track.elevAt(s) : 0);
    const stTexF = trackD(checkerTexture());
    stTexF.wrapS = stTexF.wrapT = THREE.ClampToEdgeWrapping;
    const stMatF = trackD(new THREE.MeshBasicMaterial({ map: stTexF, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6, toneMapped: false }));
    {
      const g = new THREE.BufferGeometry();
      const pA = track.pointAt(fs - 1.15, -half, {}), pB = track.pointAt(fs - 1.15, half, {});
      const pC = track.pointAt(fs + 1.15, -half, {}), pD = track.pointAt(fs + 1.15, half, {});
      const e0 = fE(fs - 1.15) + 0.035, e1 = fE(fs + 1.15) + 0.035;
      g.setAttribute('position', new THREE.Float32BufferAttribute([
        pA.x, e0, pA.z, pB.x, e0, pB.z, pC.x, e1, pC.z, pD.x, e1, pD.z,
      ], 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 1, 1], 2));
      g.setIndex([0, 3, 1, 0, 2, 3]);
      g.computeVertexNormals(); trackD(g);
      add(new THREE.Mesh(g, stMatF));
    }
    const fg = new THREE.Group();
    const pf = track.pointAt(fs, 0, {});
    fg.position.set(pf.x, fE(fs), pf.z); fg.rotation.y = pf.yaw;
    add(fg);
    const fPostMat = trackD(new THREE.MeshLambertMaterial({ color: 0x1c2028 }));
    const fPostGeo = trackD(new THREE.BoxGeometry(0.42, 8.4, 0.42));
    for (const sx of [-1, 1]) { const post = new THREE.Mesh(fPostGeo, fPostMat); post.position.set(sx * (half + 2.5), 4.2, 0); fg.add(post); }
    const fBeam = new THREE.Mesh(trackD(new THREE.BoxGeometry((half + 2.5) * 2 + 0.6, 0.55, 0.6)), fPostMat); fBeam.position.set(0, 8.2, 0); fg.add(fBeam);
    const fBanTex = trackD(bannerTexture(mode, 'FINISH', 'A→B SPRINT · GOAL'));
    const fBanGeo = trackD(new THREE.PlaneGeometry(half * 2 + 0.4, 1.65));
    const fBanMat = trackD(new THREE.MeshBasicMaterial({ map: fBanTex, side: THREE.FrontSide }));
    const fBanF = new THREE.Mesh(fBanGeo, fBanMat); fBanF.position.set(0, 6.95, -0.06); fBanF.rotation.y = Math.PI; fg.add(fBanF);
    const fBanB = new THREE.Mesh(fBanGeo, fBanMat); fBanB.position.set(0, 6.95, 0.06); fg.add(fBanB);
    for (const yy of [5.98, 7.92]) {
      const bm = trackD(new THREE.MeshBasicMaterial({ color: 0xffb020, toneMapped: false }));
      const bar = new THREE.Mesh(trackD(new THREE.BoxGeometry(half * 2 + 1.2, 0.1, 0.12)), bm);
      bar.position.set(0, yy, -0.2); fg.add(bar);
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
        const lat = side * (half + Math.max(margin, 2.8));   // v17: poles clear of the road corridor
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
      const lat = side * (half + Math.max(theme === 'apexgp' ? 5.0 : theme === 'monaco' ? 1.8 : 1.95, 2.75));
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
  // THEME: TOUGE — night mountain pass (blossom + pine silhouettes, neon guard rail)
  // ==========================================================================
  if (theme === 'touge') {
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
      const coneGeo = trackD(layeredCanopyGeo());   // v23 layered rounded canopy (was harsh cone)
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

    // v9 neon barrier strips along the guard rail top (cyan / magenta)
    {
      const nbA = trackD(new THREE.MeshBasicMaterial({ color: 0x27d7ff }));
      const nbB = trackD(new THREE.MeshBasicMaterial({ color: 0xff4fd8 }));
      add(verticalRibbon(track, -half - 1.15, 0.95, 1.03, nbA, 5));
      add(verticalRibbon(track, half + 1.15, 0.95, 1.03, nbB, 5));
    }

    // v9 cherry blossom silhouettes (pink crowns) mixed in with the pines
    {
      // v17 — FIX (floating purple rocks): proper grounded blossom trees — slender trunk + rounded soft crown seated ON the trunk,
      // always outside the road corridor (lat >= half + 4.6 m). No more icosahedron "rocks" hovering over the road.
      const crownGeo = trackD(new THREE.SphereGeometry(1, 10, 8));
      const crownMat = trackD(new THREE.MeshLambertMaterial({ color: 0x22463a, emissive: 0x08150f, emissiveIntensity: 0.25 }));   // v17: grounded green grove (pink crowns read as purple blobs in the night)
      const count = 72;
      const inst = new THREE.InstancedMesh(crownGeo, crownMat, count);
      const treeH = 2.7;
      const trunkGeo = trackD(new THREE.CylinderGeometry(0.2, 0.38, treeH, 7));
      const trunkMat = trackD(new THREE.MeshLambertMaterial({ color: 0x4a3029 }));
      const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, count);
      const dummy = new THREE.Object3D();
      let placed = 0, guard = 0;
      while (placed < count && guard < 2500) {
        guard++;
        const i = Math.floor(rnd() * track.n);
        const side = rnd() < 0.5 ? -1 : 1;
        const rand = rnd();
        const lat = side * (half + 4.8 + rand * 14);
        const p = track.at(i, lat, {});
        if (Math.hypot(p.x, p.z) > track.radius + 55) continue;
        const r = track.nearest(p.x, p.z, null);
        const rad = 0.95 + rnd() * 0.5;
        if (Math.abs(r.lat) < half + rad + 3.0) continue;
        const h = treeH * (0.9 + rnd() * 0.2);
        dummy.position.set(p.x, h + rad * 0.28, p.z); dummy.scale.set(rad, rad * 0.78, rad); dummy.rotation.set(0, rnd() * 3, 0); dummy.updateMatrix();
        inst.setMatrixAt(placed, dummy.matrix);
        dummy.position.set(p.x, h * 0.5, p.z); dummy.scale.set(1, h / treeH, 1); dummy.rotation.set(0, 0, 0); dummy.updateMatrix();
        trunks.setMatrixAt(placed, dummy.matrix);
        placed++;
      }
      inst.count = placed; trunks.count = placed;
      inst.instanceMatrix.needsUpdate = true; trunks.instanceMatrix.needsUpdate = true;
      inst.frustumCulled = false; trunks.frustumCulled = false;
      add(inst); add(trunks);
    }

    addCurveSigns(1 / 70, 1 / 19, 12);
  }

  // ==========================================================================
  // THEME: APEXGP — grand prix circuit
  // ==========================================================================
  if (theme === 'apexgp') {
    // tarmac run-off between kerbs and barriers
    const runoffMat = trackD(new THREE.MeshLambertMaterial({ color: 0x606875 }));   // v30 — tarmac run-off lifted for kerb/edge contrast
    add(closedRibbon(track, -half - 4.45, -half - 1.3, -0.015, runoffMat, 8));
    add(closedRibbon(track, half + 1.3, half + 4.45, -0.015, runoffMat, 8));
    // curbs on corners
    const curbMat = trackD(new THREE.MeshLambertMaterial({ map: trackD(curbTexture()), side: THREE.DoubleSide }));
    const curbPred = (i) => Math.abs(track.kappa[i]) > 0.0095;
    add(segmentedRibbon(track, -half - 1.3, -half, 0.02, curbMat, 2.4, curbPred));
    add(segmentedRibbon(track, half, half + 1.3, 0.02, curbMat, 2.4, curbPred));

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
      const darkM = trackD(new THREE.MeshLambertMaterial({ color: 0x5d6674 }));   // v30 — grandstand roofs/back walls readable in golden hour
      // left side grandstand (s from 30 to 170)
      const sMid = 100;
      const pL = track.pointAt(sMid, -(half + 15.5), {});
      const gs = new THREE.Group(); gs.position.set(pL.x, 0, pL.z); gs.rotation.y = pL.yaw;
      const base = new THREE.Mesh(trackD(new THREE.BoxGeometry(11, 2.2, 130)), darkM); base.position.y = 1.1; gs.add(base);
      const stand = new THREE.Mesh(trackD(new THREE.BoxGeometry(9.5, 7.5, 126)), gsMat); stand.position.set(0.6, 5.6, 0); gs.add(stand);
      const roof = new THREE.Mesh(trackD(new THREE.BoxGeometry(12, 0.5, 132)), darkM); roof.position.set(0, 11.6, 0); gs.add(roof);
      add(gs);
      // right side pit building
      const pR = track.pointAt(sMid, half + 15.5, {});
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
      const pGeo = trackD(new THREE.BoxGeometry(0.3, 8.0, 0.3));
      const bGeo = trackD(new THREE.BoxGeometry((half + 2.75) * 2 + 0.5, 0.4, 0.36));
      for (const s of [dz.s0 - 16, dz.s1 + 4]) {
        const pp = track.pointAt(s, 0, {});
        const g = new THREE.Group(); g.position.set(pp.x, 0, pp.z); g.rotation.y = pp.yaw;
        for (const sx of [-1, 1]) {
          const post = new THREE.Mesh(pGeo, pMat); post.position.set(sx * (half + 2.75), 4.0, 0); g.add(post);
        }
        const beam = new THREE.Mesh(bGeo, pMat); beam.position.set(0, 7.72, 0); g.add(beam);
        const board = new THREE.Mesh(trackD(new THREE.PlaneGeometry(3.4, 1.0)), dMat);
        board.position.set(0, 7.06, -0.05); board.rotation.y = Math.PI; g.add(board);
        add(g);
      }
      const cyanMat = trackD(new THREE.MeshBasicMaterial({ color: 0x2ad8ff }));
      const zonePred = (i) => {
        const s = i * DS;
        return s >= dz.s0 && s <= dz.s1;
      };
      add(segmentedRibbon(track, -half - 0.32, -half - 0.12, 0.02, cyanMat, 2, zonePred));
      add(segmentedRibbon(track, half + 0.12, half + 0.32, 0.02, cyanMat, 2, zonePred));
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

    // v18 — catch fencing above the barriers on both sides (chain-link diamond mesh, 2 draw calls)
    {
      const fMat = trackD(new THREE.MeshBasicMaterial({ map: trackD(fenceTexture()), transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false }));
      fMat.map.repeat.set(1, 1);
      add(verticalRibbon(track, -half - 4.45, 1.05, 4.25, fMat, 6));
      add(verticalRibbon(track, half + 4.45, 1.05, 4.25, fMat, 6));
      // slim steel posts every ~40 m holding the fence
      const postG = trackD(new THREE.BoxGeometry(0.12, 4.3, 0.12));
      const postM = trackD(new THREE.MeshLambertMaterial({ color: 0x8c97a8 }));
      const list = [];
      for (let sN = 0; sN < track.L; sN += 40) for (const sd of [-1, 1]) { const pp = track.pointAt(sN, sd * (half + 4.45), {}); if (isRoadsideClear(pp.x, pp.z, half + 3.8)) list.push(pp); }
      const pI = new THREE.InstancedMesh(postG, postM, list.length); const dm = new THREE.Object3D();
      list.forEach((pp, k) => { dm.position.set(pp.x, 2.2, pp.z); dm.rotation.set(0, pp.yaw, 0); dm.updateMatrix(); pI.setMatrixAt(k, dm.matrix); });
      pI.count = list.length; pI.instanceMatrix.needsUpdate = true; pI.frustumCulled = false; add(pI);
    }

    // v18 — floodlight / marshal towers around the circuit (instanced poles + glowing lamp heads)
    {
      const poleG = trackD(new THREE.CylinderGeometry(0.16, 0.24, 13, 6));
      const headG = trackD(new THREE.BoxGeometry(2.6, 0.55, 0.5));
      const poleM = trackD(new THREE.MeshLambertMaterial({ color: 0x59626f }));
      const headM = trackD(new THREE.MeshBasicMaterial({ color: 0xfff6e0 }));
      const spots = [];
      for (let sN = 36; sN < track.L; sN += 118) {
        const sd = (Math.floor(sN / 118) % 2) ? 1 : -1;
        const pp = track.pointAt(sN, sd * (half + 7.6), {});
        if (!isRoadsideClear(pp.x, pp.z, half + 5.6)) continue;
        spots.push(pp);
      }
      const pI = new THREE.InstancedMesh(poleG, poleM, spots.length), hI = new THREE.InstancedMesh(headG, headM, spots.length);
      const dm = new THREE.Object3D();
      spots.forEach((pp, k) => {
        dm.position.set(pp.x, 6.5, pp.z); dm.rotation.set(0, pp.yaw, 0); dm.updateMatrix(); pI.setMatrixAt(k, dm.matrix);
        const rx_ = Math.cos(pp.yaw), rz_ = -Math.sin(pp.yaw);
        dm.position.set(pp.x - rx_ * 0.9 * Math.sign(0.0001), 13.1, pp.z - rz_ * 0.9); dm.updateMatrix(); hI.setMatrixAt(k, dm.matrix);
      });
      pI.count = spots.length; hI.count = spots.length; pI.instanceMatrix.needsUpdate = true; hI.instanceMatrix.needsUpdate = true; pI.frustumCulled = false; hI.frustumCulled = false;
      add(pI); add(hI);
    }

    // v18 — three more covered grandstands around the lap (crowd texture + roof), keeping clear of the road
    {
      const crowdT2 = trackD(crowdTexture()); crowdT2.repeat.set(4, 1);
      const gsMat2 = trackD(new THREE.MeshLambertMaterial({ map: crowdT2 }));
      const darkM2 = trackD(new THREE.MeshLambertMaterial({ color: 0x59626f }));   // v30 — track-side grandstand shells lifted
      const spots = [[track.L * 0.30, -1, 11.5, 64], [track.L * 0.52, 1, 12.5, 78], [track.L * 0.76, -1, 11.5, 70], [track.L * 0.9, 1, 12.0, 56]];
      for (const [sN, sd, latOff, len] of spots) {
        const pp = track.pointAt(sN, sd * (half + latOff), {});
        if (!isRoadsideClear(pp.x, pp.z, half + 6.5)) continue;
        const gs = new THREE.Group(); gs.position.set(pp.x, 0, pp.z); gs.rotation.y = pp.yaw + (sd > 0 ? Math.PI : 0);
        const base = new THREE.Mesh(trackD(new THREE.BoxGeometry(9, 2.0, len)), darkM2); base.position.set(sd * -0.9, 1.0, 0); gs.add(base);
        const stand = new THREE.Mesh(trackD(new THREE.BoxGeometry(7.8, 6.4, len - 4)), gsMat2); stand.position.set(sd * -0.3, 5.1, 0); gs.add(stand);
        const roof = new THREE.Mesh(trackD(new THREE.BoxGeometry(10.4, 0.45, len + 2)), darkM2); roof.position.set(sd * -0.9, 10.4, 0); gs.add(roof);
        // roof support ribs
        for (const zz of [-len * 0.36, 0, len * 0.36]) { const rib = new THREE.Mesh(trackD(new THREE.BoxGeometry(0.3, 4.4, 0.3)), darkM2); rib.position.set(sd * -5.0, 8.2, zz); gs.add(rib); }
        add(gs);
      }
    }

    // v18 — hazy distant city skyline ring (instanced silhouettes far beyond the circuit — gives depth to the horizon)
    {
      const bGeo = trackD(new THREE.BoxGeometry(1, 1, 1));
      const bMat = trackD(new THREE.MeshLambertMaterial({ color: 0x9fb4cc }));
      const N = 86; const inst = new THREE.InstancedMesh(bGeo, bMat, N); const dm = new THREE.Object3D();
      let placed = 0, guard = 0;
      while (placed < N && guard < 4000) {
        guard++;
        const ang = rnd() * Math.PI * 2, dist = track.radius + 170 + rnd() * 130;
        const px = Math.cos(ang) * dist, pz = Math.sin(ang) * dist;
        const w = 14 + rnd() * 18, h = 26 + rnd() * 68;
        dm.position.set(px, h / 2 - 2, pz); dm.rotation.set(0, ang + rnd() * 0.6, 0); dm.scale.set(w, h, w * (0.8 + rnd() * 0.5)); dm.updateMatrix(); inst.setMatrixAt(placed++, dm.matrix);
      }
      inst.count = placed; inst.instanceMatrix.needsUpdate = true; inst.frustumCulled = false; add(inst);
      // a few landmark towers closer in
      const tMat = trackD(new THREE.MeshLambertMaterial({ color: 0x7e94ad }));
      for (let k = 0; k < 6; k++) {
        const ang = (k / 6) * Math.PI * 2 + 0.4, dist = track.radius + 110 + rnd() * 30;
        const h = 70 + rnd() * 50, w = 16 + rnd() * 8;
        const t = new THREE.Mesh(trackD(new THREE.BoxGeometry(w, h, w)), tMat); t.position.set(Math.cos(ang) * dist, h / 2 - 2, Math.sin(ang) * dist); t.rotation.y = ang; add(t);
      }
    }

    // v18 — denser mixed tree line outside the barriers (pines + rounded crowns, 2 instanced meshes)
    {
      const coneGeo = trackD(layeredCanopyGeo());   // v23 layered rounded canopy (was harsh cone)
      const crownGeo = trackD(new THREE.IcosahedronGeometry(1, 1));
      const treeMat = trackD(new THREE.MeshLambertMaterial({ color: 0x2f6f35 }));
      const crownMat = trackD(new THREE.MeshLambertMaterial({ color: 0x3b8640, flatShading: false }));
      const trunkMat = trackD(new THREE.MeshLambertMaterial({ color: 0x4a3a2a }));
      const trunkGeo = trackD(new THREE.CylinderGeometry(0.18, 0.26, 1, 5));
      const countP = 190, countC = 70, countT = 260;
      const pI = new THREE.InstancedMesh(coneGeo, treeMat, countP), cI = new THREE.InstancedMesh(crownGeo, crownMat, countC), tI = new THREE.InstancedMesh(trunkGeo, trunkMat, countT);
      const dummy = new THREE.Object3D();
      let np = 0, nc = 0, nt = 0, guard = 0;
      while ((np < countP || nc < countC) && guard < 6000) {
        guard++;
        const i = Math.floor(rnd() * track.n);
        const side = rnd() < 0.5 ? -1 : 1;
        const lat = side * (half + 8 + rnd() * 34);
        const p = track.at(i, lat, {});
        if (Math.hypot(p.x, p.z) > track.radius + 120) continue;
        const r = track.nearest(p.x, p.z, null);
        if (Math.abs(r.lat) < half + 7.5) continue;
        if (rnd() < 0.72) {
          if (np >= countP) continue;
          const h = 5 + rnd() * 5.2, rad = h * 0.27;
          dummy.position.set(p.x, h / 2 + 0.5, p.z); dummy.scale.set(rad, h, rad); dummy.rotation.set(0, rnd() * 3, 0); dummy.updateMatrix(); pI.setMatrixAt(np++, dummy.matrix);
          if (nt < countT) { dummy.position.set(p.x, 0.6, p.z); dummy.scale.set(1, 1.4, 1); dummy.rotation.set(0, 0, 0); dummy.updateMatrix(); tI.setMatrixAt(nt++, dummy.matrix); }
        } else {
          if (nc >= countC) continue;
          const rad = 1.9 + rnd() * 1.7, hh = 3.2 + rnd() * 1.6;
          dummy.position.set(p.x, hh + 1.8, p.z); dummy.scale.set(rad, hh, rad); dummy.rotation.set(0, rnd() * 3, 0); dummy.updateMatrix(); cI.setMatrixAt(nc++, dummy.matrix);
          if (nt < countT) { dummy.position.set(p.x, 1.0, p.z); dummy.scale.set(1.2, 2.0, 1.2); dummy.rotation.set(0, 0, 0); dummy.updateMatrix(); tI.setMatrixAt(nt++, dummy.matrix); }
        }
      }
      pI.count = np; cI.count = nc; tI.count = nt;
      pI.instanceMatrix.needsUpdate = true; cI.instanceMatrix.needsUpdate = true; tI.instanceMatrix.needsUpdate = true;
      pI.frustumCulled = false; cI.frustumCulled = false; tI.frustumCulled = false;
      add(pI); add(cI); add(tI);
    }
  }

  // ==========================================================================
  // THEME: RAIN — rainy downtown (wet road, skyline, tunnel arches, rain)
  // ==========================================================================
  if (theme === 'rain') {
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
      const coneGeo = trackD(layeredCanopyGeo());   // v23 layered rounded canopy (was harsh cone)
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

    // v9 wet puddles (glossy light-blue decals on the road)
    {
      const pGeo = trackD(new THREE.CircleGeometry(1, 12)); pGeo.rotateX(-Math.PI / 2);
      const pMat = trackD(new THREE.MeshBasicMaterial({ color: 0x8ad8ff, transparent: true, opacity: 0.17, depthWrite: false }));
      const N = 42;
      const inst = new THREE.InstancedMesh(pGeo, pMat, N);
      const dummy = new THREE.Object3D();
      for (let i = 0; i < N; i++) {
        const s = rnd() * track.L;
        const lat = (rnd() * 2 - 1) * (half - 1.4);
        const p = track.pointAt(s, lat, {});
        dummy.position.set(p.x, 0.012, p.z); dummy.rotation.set(0, rnd() * 3, 0); dummy.scale.set(1.4 + rnd() * 1.8, 1, 0.8 + rnd() * 1.4); dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);
      }
      inst.instanceMatrix.needsUpdate = true; inst.frustumCulled = false; add(inst);
    }

    // v9 tunnel arches over the road
    {
      const wallM = trackD(new THREE.MeshLambertMaterial({ color: 0x262b36 }));
      const roofM = trackD(new THREE.MeshLambertMaterial({ color: 0x1c2029 }));
      const lampM = trackD(new THREE.MeshBasicMaterial({ color: 0xffe2a8 }));
      const wallG = trackD(new THREE.BoxGeometry(0.9, 7.6, 4.4));
      const roofG = trackD(new THREE.BoxGeometry((half + 2.95) * 2 + 0.9, 0.7, 4.4));
      const lampG = trackD(new THREE.BoxGeometry((half + 2.95) * 2 - 1.4, 0.12, 0.7));
      const rLamp = trackD(new THREE.BoxGeometry(0.7, 0.12, 1.2));
      const archS = [0.22, 0.42, 0.62, 0.82, 0.94];
      for (const f of archS) {
        const s = track.L * f;
        const p = track.pointAt(s, 0, {});
        const g = new THREE.Group(); g.position.set(p.x, 0, p.z); g.rotation.y = p.yaw;
        for (const sx of [-1, 1]) {
          const w = new THREE.Mesh(wallG, wallM); w.position.set(sx * (half + 2.95), 3.8, 0); g.add(w);
        }
        const roof = new THREE.Mesh(roofG, roofM); roof.position.set(0, 7.95, 0); g.add(roof);
        const lamp = new THREE.Mesh(lampG, lampM); lamp.position.set(0, 7.56, 0); g.add(lamp);
        for (const sx of [-1, 1]) {
          const rl = new THREE.Mesh(rLamp, lampM); rl.position.set(sx * (half - 0.6), 0.06, 0); g.add(rl);
        }
        add(g);
      }
    }

    // v9 falling rain (line segments around the camera; world.update slides them down)
    {
      const N = 520;
      const pos = new Float32Array(N * 2 * 3);
      for (let i = 0; i < N; i++) {
        const x = (rnd() * 2 - 1) * 26, z = (rnd() * 2 - 1) * 26, y = rnd() * 26;
        pos[i * 6] = x; pos[i * 6 + 1] = y; pos[i * 6 + 2] = z;
        pos[i * 6 + 3] = x - 0.12; pos[i * 6 + 4] = y - 0.85; pos[i * 6 + 5] = z;
      }
      const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      const rm = new THREE.LineBasicMaterial({ color: 0xa8c8ff, transparent: true, opacity: 0.34, fog: false });
      trackD(rg); trackD(rm);
      const rain = new THREE.LineSegments(rg, rm); rain.frustumCulled = false;
      group.add(rain);
      rainGroup = { mesh: rain, pos, N };
    }

    addCurveSigns(1 / 32, 1 / 19, 16);
  }

  // ==========================================================================
  // THEME: HARBOR — night container port dock (containers, cranes, neon gates)
  // ==========================================================================
  if (theme === 'harbor') {
    // concrete quay wall + cyan / pink neon strip
    const qMat = trackD(new THREE.MeshLambertMaterial({ color: 0x232c39, side: THREE.DoubleSide }));
    add(verticalRibbon(track, -half - 1.15, 0.05, 0.9, qMat, 6));
    add(verticalRibbon(track, half + 1.15, 0.05, 0.9, qMat, 6));
    const cyMat = trackD(new THREE.MeshBasicMaterial({ color: 0x27d7ff, side: THREE.DoubleSide }));
    const pkMat = trackD(new THREE.MeshBasicMaterial({ color: 0xff4fd8, side: THREE.DoubleSide }));
    add(verticalRibbon(track, -half - 1.15, 0.9, 1.0, cyMat, 6));
    add(verticalRibbon(track, half + 1.15, 0.9, 1.0, pkMat, 6));

    // cool harbour lamps
    addStreetLamps(46, 2.5, 0xbfe9ff, 0x2ad8ff, 4.4, 12, 0.28, 0x1a2330);

    // shipping containers stacked outside the quay
    {
      const cGeo = trackD(new THREE.BoxGeometry(1, 1, 1));
      const cMat = trackD(new THREE.MeshLambertMaterial({ color: 0xffffff }));
      const palette = [0xff5a3c, 0x2ad8ff, 0xffd23a, 0x7c5cff, 0x38c172, 0xe8edf3, 0xff4fd8];
      const N = 170;
      const inst = new THREE.InstancedMesh(cGeo, cMat, N);
      const dummy = new THREE.Object3D(); const col = new THREE.Color();
      let placed = 0, guard = 0;
      while (placed < N && guard < 5000) {
        guard++;
        const i = Math.floor(rnd() * track.n);
        const side = rnd() < 0.5 ? -1 : 1;
        const lat = side * (half + 5.5 + rnd() * 22);
        const p = track.at(i, lat, {});
        if (Math.hypot(p.x, p.z) > track.radius + 80) continue;
        const r = track.nearest(p.x, p.z, null);
        if (Math.abs(r.lat) < half + 4.6) continue;
        if (placed + 2 >= N) break;
        const stack = 1 + Math.floor(rnd() * 3);
        const w = 2.5, h = 2.5, l = 5.6 + rnd() * 2.4;
        for (let k = 0; k < stack && placed < N; k++) {
          dummy.position.set(p.x, h / 2 + k * h, p.z);
          dummy.rotation.set(0, p.yaw + (rnd() < 0.5 ? 0 : Math.PI / 2), 0);
          dummy.scale.set(w, h - 0.06, l); dummy.updateMatrix();
          inst.setMatrixAt(placed, dummy.matrix);
          col.setHex(palette[Math.floor(rnd() * palette.length)]); inst.setColorAt(placed, col);
          placed++;
        }
      }
      inst.count = placed; inst.instanceMatrix.needsUpdate = true; if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
      inst.frustumCulled = false; add(inst);
    }

    // container cranes (portal frames) around the dock
    {
      const steel = trackD(new THREE.MeshLambertMaterial({ color: 0xd8a028 }));
      const dark = trackD(new THREE.MeshLambertMaterial({ color: 0x2a303a }));
      const legG = trackD(new THREE.BoxGeometry(1.1, 26, 1.1));
      const beamG = trackD(new THREE.BoxGeometry(6, 1.4, 28));
      const cabG = trackD(new THREE.BoxGeometry(3.4, 2.6, 3.4));
      for (let k = 0; k < 5; k++) {
        const s = track.L * (0.08 + k * 0.2) + 24;
        const p = track.pointAt(s, 0, {});
        const side = k % 2 ? 1 : -1;
        const q = track.pointAt(s, side * (half + 17), {});
        const r = track.nearest(q.x, q.z, null);
        if (Math.abs(r.lat) < half + 8) continue;
        const g = new THREE.Group(); g.position.set(q.x, 0, q.z); g.rotation.y = q.yaw;
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
          const leg = new THREE.Mesh(legG, steel); leg.position.set(sx * 4.2, 13, sz * 4.2); g.add(leg);
        }
        const beam = new THREE.Mesh(beamG, steel); beam.position.set(0, 26.5, 0); g.add(beam);
        const cab = new THREE.Mesh(cabG, dark); cab.position.set(0, 24.5, 0); g.add(cab);
        const tip = new THREE.Mesh(trackD(new THREE.BoxGeometry(1.0, 1.0, 16)), steel); tip.position.set(0, 27.4, 9); tip.rotation.x = 0.14; g.add(tip);
        add(g);
      }
    }

    // cyan / pink neon gates across the road
    {
      const postG = trackD(new THREE.BoxGeometry(0.32, 7.6, 0.32));
      const postM = trackD(new THREE.MeshLambertMaterial({ color: 0x1b2330 }));
      const beamA = trackD(new THREE.BoxGeometry((half + 2.75) * 2 + 0.4, 0.22, 0.22));
      const beamB = beamA.clone();
      const mCy = trackD(new THREE.MeshBasicMaterial({ color: 0x2ad8ff }));
      const mPk = trackD(new THREE.MeshBasicMaterial({ color: 0xff4fd8 }));
      for (let k = 0; k < 12; k++) {
        const s = track.L * (k / 12) + 34;
        const p = track.pointAt(s, 0, {});
        const g = new THREE.Group(); g.position.set(p.x, 0, p.z); g.rotation.y = p.yaw;
        for (const sx of [-1, 1]) {
          const post = new THREE.Mesh(postG, postM); post.position.set(sx * (half + 2.75), 3.8, 0); g.add(post);
          const strip = new THREE.Mesh(trackD(new THREE.BoxGeometry(0.1, 7.2, 0.36)), k % 2 ? mCy : mPk); strip.position.set(sx * (half + 2.75), 3.8, 0); g.add(strip);
        }
        const b1 = new THREE.Mesh(k % 2 ? beamA : beamB, k % 2 ? mCy : mPk); b1.position.set(0, 7.68, 0); g.add(b1);
        const b2 = new THREE.Mesh(k % 2 ? beamB : beamA, k % 2 ? mPk : mCy); b2.position.set(0, 7.28, 0); g.add(b2);
        add(g);
      }
    }

    // bollards with glowing caps along the quay
    {
      const bG = trackD(new THREE.CylinderGeometry(0.16, 0.2, 1.1, 6));
      const bM = trackD(new THREE.MeshLambertMaterial({ color: 0x39465a }));
      const cG = trackD(new THREE.SphereGeometry(0.13, 6, 5));
      const cM = trackD(new THREE.MeshBasicMaterial({ color: 0xffd23a }));
      const N = Math.floor(track.L / 18) * 2;
      const bI = new THREE.InstancedMesh(bG, bM, N); const cI = new THREE.InstancedMesh(cG, cM, N);
      const dummy = new THREE.Object3D(); let pl = 0;
      for (let s = 8; s < track.L && pl < N; s += 18) for (const side of [-1, 1]) {
        if (pl >= N) break;
        const p = track.pointAt(s, side * (half + 2.8), {});
        dummy.position.set(p.x, 0.55, p.z); dummy.rotation.set(0, 0, 0); dummy.scale.set(1, 1, 1); dummy.updateMatrix(); bI.setMatrixAt(pl, dummy.matrix);
        dummy.position.set(p.x, 1.16, p.z); dummy.updateMatrix(); cI.setMatrixAt(pl, dummy.matrix);
        pl++;
      }
      bI.count = pl; cI.count = pl; bI.instanceMatrix.needsUpdate = true; cI.instanceMatrix.needsUpdate = true;
      bI.frustumCulled = false; cI.frustumCulled = false; add(bI); add(cI);
    }

    addCurveSigns(1 / 70, 1 / 19, 14);
  }

  // ==========================================================================
  // THEME: CANYON — sunset red-rock canyon, sweeping bends
  // ==========================================================================
  if (theme === 'canyon') {
    // rust guard rails
    const railMat = trackD(new THREE.MeshLambertMaterial({ color: 0x6b4a36, side: THREE.DoubleSide }));
    add(verticalRibbon(track, -half - 1.15, 0.1, 0.75, railMat, 6));
    add(verticalRibbon(track, half + 1.15, 0.1, 0.75, railMat, 6));
    const topMat = trackD(new THREE.MeshLambertMaterial({ color: 0xd9b48a, side: THREE.DoubleSide }));
    add(verticalRibbon(track, -half - 1.15, 0.75, 0.86, topMat, 6));
    add(verticalRibbon(track, half + 1.15, 0.75, 0.86, topMat, 6));

    // warm sparse road lamps
    addStreetLamps(74, 2.7, 0xffd6a0, 0xff9a4d, 4.0, 10, 0.2, 0x3a281e);

    // red rock spires (instanced cones, vertex-coloured)
    {
      const rockG = trackD(new THREE.ConeGeometry(1, 1, 6));
      const rockM = trackD(new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true }));
      const N = 180;
      const inst = new THREE.InstancedMesh(rockG, rockM, N);
      const dummy = new THREE.Object3D(); const col = new THREE.Color();
      let placed = 0, guard = 0;
      const pal = [0x8a3f26, 0xa64a2a, 0xbd5a30, 0x7a3520, 0xc96a3a];
      while (placed < N && guard < 5000) {
        guard++;
        const i = Math.floor(rnd() * track.n);
        const side = rnd() < 0.5 ? -1 : 1;
        const lat = side * (half + 4 + rnd() * 34);
        const p = track.at(i, lat, {});
        if (Math.hypot(p.x, p.z) > track.radius + 95) continue;
        const r = track.nearest(p.x, p.z, null);
        if (Math.abs(r.lat) < half + 3.2) continue;
        const h = 5 + rnd() * 16, rad = 2.2 + rnd() * 4.8;
        dummy.position.set(p.x, h / 2 - 0.1, p.z); dummy.scale.set(rad, h, rad); dummy.rotation.set(0, rnd() * 3, 0); dummy.updateMatrix();
        inst.setMatrixAt(placed, dummy.matrix);
        col.setHex(pal[Math.floor(rnd() * pal.length)]); inst.setColorAt(placed, col);
        placed++;
      }
      inst.count = placed; inst.instanceMatrix.needsUpdate = true; if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
      inst.frustumCulled = false; add(inst);
    }

    // distant mesa ring
    {
      const mesaG = trackD(new THREE.CylinderGeometry(1, 1.18, 1, 7));
      const mesaM = trackD(new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true }));
      const N = 30;
      const inst = new THREE.InstancedMesh(mesaG, mesaM, N);
      const dummy = new THREE.Object3D(); const col = new THREE.Color();
      for (let i = 0; i < N; i++) {
        const az = (i / N) * Math.PI * 2 + rnd() * 0.2;
        const d = track.radius + 120 + rnd() * 230;
        const h = 40 + rnd() * 85, rad = 40 + rnd() * 70;
        dummy.position.set(Math.sin(az) * d, h / 2 - 5, Math.cos(az) * d);
        dummy.rotation.set(0, rnd() * 3, 0); dummy.scale.set(rad, h, rad * 0.8); dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);
        col.setHex([0xc4673a, 0xb0552e, 0xd47a46, 0x9c4526][i % 4]); inst.setColorAt(i, col);
      }
      inst.instanceMatrix.needsUpdate = true; if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
      inst.frustumCulled = false; add(inst);
    }

    addCurveSigns(1 / 50, 1 / 19, 14);
  }

  // ==========================================================================
  // THEME: MONACO — tight coastal harbour street circuit (F1)
  // ==========================================================================
  if (theme === 'monaco') {
    // sidewalk + close armco barriers (the wall sits right outside the collision limit)
    const walkMat = trackD(new THREE.MeshLambertMaterial({ color: 0x3a3f4a }));
    add(closedRibbon(track, -half - 1.3, -half - 0.12, 0.03, walkMat, 8));
    add(closedRibbon(track, half + 0.12, half + 1.3, 0.03, walkMat, 8));
    const curbMat = trackD(new THREE.MeshLambertMaterial({ map: trackD(curbTexture()), side: THREE.DoubleSide }));
    const curbPred = (i) => Math.abs(track.kappa[i]) > 0.0095;
    add(segmentedRibbon(track, -half - 1.28, -half, 0.02, curbMat, 2.4, curbPred));
    add(segmentedRibbon(track, half, half + 1.28, 0.02, curbMat, 2.4, curbPred));
    const wallTex = trackD(sponsorWallTexture());
    const wallMat = trackD(new THREE.MeshLambertMaterial({ map: wallTex, side: THREE.DoubleSide }));
    // v15 — IMG_0982: the right-hand barrier ribbon runs U in the opposite direction, so its own texture copy is
    // U-flipped (repeat.x=-1, offset.x=1) → every sponsor banner reads forward left-to-right on BOTH sides.
    const wallTexR = trackD(sponsorWallTexture());
    wallTexR.wrapS = THREE.RepeatWrapping; wallTexR.repeat.x = -1; wallTexR.offset.x = 1; wallTexR.needsUpdate = true;
    const wallMatR = trackD(new THREE.MeshLambertMaterial({ map: wallTexR, side: THREE.DoubleSide }));
    add(verticalRibbon(track, -half - 0.36, 0.05, 1.15, wallMatR, 22));
    add(verticalRibbon(track, half + 0.36, 0.05, 1.15, wallMat, 22));
    // red / white painted top edge of the barriers
    const topRed = trackD(new THREE.MeshBasicMaterial({ color: 0xff3a4c, side: THREE.DoubleSide }));
    add(verticalRibbon(track, -half - 0.36, 1.15, 1.3, topRed, 22));
    add(verticalRibbon(track, half + 0.36, 1.15, 1.3, topRed, 22));

    // warm harbour lamps
    addStreetLamps(44, 2.9, 0xffe2b0, 0xffb060, 4.4, 11, 0.3, 0x20242e);

    // grandstand + pit building along the main straight
    {
      const crowdT = trackD(crowdTexture()); crowdT.repeat.set(5, 1);
      const gsMat = trackD(new THREE.MeshLambertMaterial({ map: crowdT }));
      const darkM = trackD(new THREE.MeshLambertMaterial({ color: 0x2a303a }));
      const pL = track.pointAt(90, -(half + 11.0), {});
      const gs = new THREE.Group(); gs.position.set(pL.x, 0, pL.z); gs.rotation.y = pL.yaw;
      const base = new THREE.Mesh(trackD(new THREE.BoxGeometry(8, 2, 96)), darkM); base.position.y = 1; gs.add(base);
      const stand = new THREE.Mesh(trackD(new THREE.BoxGeometry(7, 6, 92)), gsMat); stand.position.set(0.5, 4.8, 0); gs.add(stand);
      const roof = new THREE.Mesh(trackD(new THREE.BoxGeometry(9.4, 0.4, 98)), darkM); roof.position.set(0, 9.6, 0); gs.add(roof);
      add(gs);
      const pR = track.pointAt(90, half + 11.6, {});
      const pit = new THREE.Group(); pit.position.set(pR.x, 0, pR.z); pit.rotation.y = pR.yaw;
      const pitT = trackD(pitTexture()); pitT.repeat.set(4, 1);
      const pitMat = trackD(new THREE.MeshLambertMaterial({ map: pitT }));
      const body = new THREE.Mesh(trackD(new THREE.BoxGeometry(7.4, 5.4, 94)), pitMat); body.position.y = 2.7; pit.add(body);
      const proof = new THREE.Mesh(trackD(new THREE.BoxGeometry(9, 0.4, 96)), darkM); proof.position.set(-0.8, 5.6, 0); pit.add(proof);
      add(pit);
    }

    // v18 — RIVIERA FACADES: warm stucco buildings aligned with the street (cream/ochre/terracotta tints,
    // soft window glow — no garish neon boxes) + a hazy far city ridge to fill the horizon.
    {
      const winT = trackD(windowTexture());
      const bMat2 = trackD(new THREE.MeshLambertMaterial({ map: winT, color: 0xffffff, emissive: 0xffe6b8, emissiveMap: winT, emissiveIntensity: 0.22 }));
      const boxGeo = trackD(new THREE.BoxGeometry(1, 1, 1));
      const palette = [0xe8dcc4, 0xd9c19a, 0xcfb08a, 0xc9d2dc, 0xe3cfae, 0xb99f86, 0xdcc7a8];
      const N = 96;
      const inst = new THREE.InstancedMesh(boxGeo, bMat2, N);
      const dummy = new THREE.Object3D(); const col = new THREE.Color();
      let placed = 0, guard = 0;
      while (placed < N && guard < 5000) {
        guard++;
        const i = Math.floor(rnd() * track.n);
        const side = rnd() < 0.5 ? -1 : 1;
        const lat = side * (half + 7.5 + rnd() * 22);
        const p = track.at(i, lat, {});
        if (Math.hypot(p.x, p.z) > track.radius + 70) continue;
        const r = track.nearest(p.x, p.z, null);
        if (Math.abs(r.lat) < half + 5.6) continue;
        const w = 7 + rnd() * 8, h = 9 + rnd() * 18;
        dummy.position.set(p.x, h / 2, p.z); dummy.rotation.set(0, p.yaw, 0); dummy.scale.set(w, h, w * (0.8 + rnd() * 0.5)); dummy.updateMatrix();
        inst.setMatrixAt(placed, dummy.matrix); col.setHex(palette[placed % palette.length]); inst.setColorAt(placed, col); placed++;
      }
      inst.count = placed; inst.instanceMatrix.needsUpdate = true; if (inst.instanceColor) inst.instanceColor.needsUpdate = true; inst.frustumCulled = false; add(inst);
      // rooftop cornices + balconies (instanced slim slabs) give the facades silhouette layers
      const slabMat = trackD(new THREE.MeshLambertMaterial({ color: 0xb08a64 }));
      const slabG = trackD(new THREE.BoxGeometry(1, 1, 1));
      const slI = new THREE.InstancedMesh(slabG, slabMat, placed);
      for (let k = 0; k < placed; k++) { inst.getMatrixAt(k, dummy.matrix); dummy.matrix.decompose(dummy.position, dummy.quaternion, dummy.scale); dummy.position.y += dummy.scale.y / 2 + 0.3; dummy.scale.set(dummy.scale.x * 1.08, 0.55, dummy.scale.z * 1.08); dummy.updateMatrix(); slI.setMatrixAt(k, dummy.matrix); }
      slI.count = placed; slI.instanceMatrix.needsUpdate = true; slI.frustumCulled = false; add(slI);
      // far hazy city ridge (silhouette ring beyond the harbour)
      const farMat = trackD(new THREE.MeshLambertMaterial({ color: 0x51607e }));
      const fI = new THREE.InstancedMesh(boxGeo, farMat, 80); let nf = 0, gf = 0;
      while (nf < 80 && gf < 3000) {
        gf++;
        const ang = rnd() * Math.PI * 2, dist = track.radius + 130 + rnd() * 120;
        const px = Math.cos(ang) * dist, pz = Math.sin(ang) * dist;
        const w = 12 + rnd() * 18, h = 18 + rnd() * 52;
        dummy.position.set(px, h / 2 - 3, pz); dummy.rotation.set(0, ang, 0); dummy.scale.set(w, h, w * (0.8 + rnd() * 0.5)); dummy.updateMatrix(); fI.setMatrixAt(nf++, dummy.matrix);
      }
      fI.count = nf; fI.instanceMatrix.needsUpdate = true; fI.frustumCulled = false; add(fI);
    }

    // v18 — PALM TREES along the promenade (instanced trunks + rounded fronds — replaces the old dark diamond blobs)
    {
      const trunkG = trackD(new THREE.CylinderGeometry(0.16, 0.3, 1, 6));
      const trunkM = trackD(new THREE.MeshLambertMaterial({ color: 0x6b5440 }));
      const frondG = trackD(new THREE.IcosahedronGeometry(1, 1));
      const frondM = trackD(new THREE.MeshLambertMaterial({ color: 0x2f7a44, flatShading: false }));
      const N = 54;
      const tI = new THREE.InstancedMesh(trunkG, trunkM, N), fI = new THREE.InstancedMesh(frondG, frondM, N);
      const dummy = new THREE.Object3D(); let np = 0, guard = 0;
      while (np < N && guard < 4000) {
        guard++;
        const i = Math.floor(rnd() * track.n);
        const side = rnd() < 0.5 ? -1 : 1;
        const lat = side * (half + 2.4 + rnd() * 2.2);
        const p = track.at(i, lat, {});
        if (!isRoadsideClear(p.x, p.z, half + 1.8)) continue;
        const r = track.nearest(p.x, p.z, null);
        if (Math.abs(r.lat) > half + 5.2) continue;
        const h = 5.2 + rnd() * 3.4;
        dummy.position.set(p.x, h / 2, p.z); dummy.rotation.set((rnd() - 0.5) * 0.14, rnd() * 3, (rnd() - 0.5) * 0.14); dummy.scale.set(1, h, 1); dummy.updateMatrix(); tI.setMatrixAt(np, dummy.matrix);
        dummy.position.set(p.x, h + 0.5, p.z); dummy.rotation.set((rnd() - 0.5) * 0.3, rnd() * 3, (rnd() - 0.5) * 0.3); dummy.scale.set(2.3 + rnd() * 0.6, 0.85 + rnd() * 0.25, 2.3 + rnd() * 0.6); dummy.updateMatrix(); fI.setMatrixAt(np, dummy.matrix);
        np++;
      }
      tI.count = np; fI.count = np; tI.instanceMatrix.needsUpdate = true; fI.instanceMatrix.needsUpdate = true; tI.frustumCulled = false; fI.frustumCulled = false;
      add(tI); add(fI);
    }

    // moored yachts on the harbour side
    {
      const hullM = trackD(new THREE.MeshLambertMaterial({ color: 0xf0f2f6 }));
      const cabM = trackD(new THREE.MeshLambertMaterial({ color: 0x2ad8ff, emissive: 0x0a3a4a }));
      for (let k = 0; k < 7; k++) {
        const s = track.L * (0.14 + k * 0.13);
        const side = k % 2 ? 1 : -1;
        const q = track.pointAt(s, side * (half + 24 + rnd() * 8), {});
        const r = track.nearest(q.x, q.z, null);
        if (Math.abs(r.lat) < half + 12) continue;
        const g = new THREE.Group(); g.position.set(q.x, 0.15, q.z); g.rotation.y = q.yaw + (rnd() - 0.5) * 0.6;
        const hull = new THREE.Mesh(trackD(new THREE.BoxGeometry(3.4, 1.4, 10 + rnd() * 4)), hullM); hull.position.y = 0.7; g.add(hull);
        const bow = new THREE.Mesh(trackD(new THREE.ConeGeometry(1.7, 3, 4)), hullM); bow.rotation.x = Math.PI / 2; bow.rotation.y = Math.PI / 4; bow.position.set(0, 0.7, 6.2); bow.scale.set(1, 1, 0.8); g.add(bow);
        const cab = new THREE.Mesh(trackD(new THREE.BoxGeometry(2.2, 1.4, 4.2)), cabM); cab.position.set(0, 1.9, -0.6); g.add(cab);
        add(g);
      }
    }

    // sponsor billboards outside the barriers
    {
      const texts = [['NOVA', '#ff2d55', '#ffffff'], ['VOLT', '#2ad8ff', '#e9fbff'], ['ORBIT', '#ffd23a', '#fff7d6'], ['LUMEN', '#7c5cff', '#f1ecff'], ['KINETIC', '#ff7a1a', '#fff1e3'], ['APEX', '#ffffff', '#ffffff']];
      const boardGeo = trackD(new THREE.PlaneGeometry(8.4, 2.1));
      let placed = 0;
      for (let k = 0; k < 20 && placed < 8; k++) {
        const s = (k / 20) * track.L + 40;
        const p = track.pointAt(s, 0, {});
        if (Math.abs(p.kappa) < 0.016) continue;
        const side = p.kappa > 0 ? -1 : 1;
        const pp = track.pointAt(s, side * (half + 3.4), {});
        if (!isRoadsideClear(pp.x, pp.z, half + 2.2)) continue;
        const t = texts[placed % texts.length];
        const mat = trackD(new THREE.MeshBasicMaterial({ map: trackD(neonTexture(t[0], t[1], t[2])), side: THREE.DoubleSide }));
        const b = new THREE.Mesh(boardGeo, mat);
        b.position.set(pp.x, 3.4, pp.z);
        b.rotation.y = pp.yaw + (side > 0 ? Math.PI / 2 : -Math.PI / 2);
        add(b);
        placed++;
      }
    }

    addCurveSigns(1 / 34, 1 / 19, 12);
  }

  // ==========================================================================
  // v10 — RUMBLE CURBS on every corner (outside + inside painted apex curbs)
  // ==========================================================================
  {
    const curbMat = trackD(new THREE.MeshLambertMaterial({ map: trackD(curbTexture()), side: THREE.DoubleSide, color: 0xf2f2f2 }));
    const isCorner = (i) => Math.abs(track.kappa[i]) > 1 / 72;
    add(segmentedRibbon(track, -half - 0.62, -half - 0.02, 0.018, curbMat, 3.2, isCorner));
    add(segmentedRibbon(track, half + 0.02, half + 0.62, 0.018, curbMat, 3.2, isCorner));
  }

  // ==========================================================================
  // v10 — HERO LANDMARKS: massive themed set pieces so every map feels like a place
  //   (all low/mid-poly silhouette + emissive canvas textures, instanced where repeated)
  // ==========================================================================
  {
    const dummy = new THREE.Object3D();
    const addLitTowerTex = (w, h, cols, rows, base, lit) => canvasTex(w, h, (ctx) => {
      ctx.fillStyle = base; ctx.fillRect(0, 0, w, h);
      const r2 = mulberry32(cols * 31 + rows * 7 + lit.length);
      const cw = w / cols, ch = h / rows;
      for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
        const on = r2() < 0.42;
        ctx.fillStyle = on ? lit[(x + y) % lit.length] : 'rgba(8,12,22,0.85)';
        ctx.fillRect(x * cw + cw * 0.16, y * ch + ch * 0.2, cw * 0.68, ch * 0.55);
      }
    }, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, aniso: 2 });

    // shared giant glowing portal arch helper (frames placed across the road)
    const addRoadArch = (sPos, w, h, colorHex, thickness = 0.55) => {
      const p = track.pointAt(sPos, 0, {});
      // v12: arches ride the track elevation (elevated SKYLINE EXPRESS decks & rolling maps) instead of sinking under the road
      const g = new THREE.Group(); g.position.set(p.x, p.y || 0, p.z); g.rotation.y = p.yaw;
      const m = trackD(new THREE.MeshBasicMaterial({ color: colorHex }));
      const frameM = trackD(new THREE.MeshLambertMaterial({ color: 0x11151d }));
      for (const sx of [-1, 1]) {
        const pil = new THREE.Mesh(trackD(new THREE.BoxGeometry(thickness * 1.5, h, thickness * 1.5)), frameM);
        pil.position.set(sx * (w / 2), h / 2, 0); g.add(pil);
        const strip = new THREE.Mesh(trackD(new THREE.BoxGeometry(0.12, h - 0.8, thickness * 1.62)), m);
        strip.position.set(sx * (w / 2), h / 2, 0); g.add(strip);
      }
      // arched crown built from 9 short beam segments
      const segs = 10, R = w / 2, rise = h * 0.26;
      for (let i = 0; i < segs; i++) {
        const t = i / (segs - 1);
        const x = -R + t * w;
        const y = h + Math.sin(t * Math.PI) * rise;
        const seg = new THREE.Mesh(trackD(new THREE.BoxGeometry(w / segs + 0.25, thickness * 1.5, thickness * 1.5)), i % 2 ? frameM : m);
        seg.position.set(x, y + 0.25, 0); g.add(seg);
      }
      const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexC, color: colorHex, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending }));
      glow.position.set(0, h + rise * 0.9, 0); glow.scale.set(w * 1.6, h * 0.9, 1); g.add(glow);
      add(g);
      return g;
    };

    if (theme === 'touge') {
      // cliff retaining walls hugging the mountain side of the pass
      const cliffTex = trackD(canvasTex(512, 256, (ctx, w, h) => {
        ctx.fillStyle = '#20262f'; ctx.fillRect(0, 0, w, h);
        const r2 = mulberry32(77);
        for (let i = 0; i < 900; i++) {
          const v = 30 + Math.floor(r2() * 60);
          ctx.fillStyle = `rgba(${v},${v + 4},${v + 10},${0.2 + r2() * 0.4})`;
          ctx.fillRect(r2() * w, r2() * h, 6 + r2() * 40, 4 + r2() * 22);
        }
        ctx.strokeStyle = 'rgba(8,10,14,0.5)'; ctx.lineWidth = 3;
        for (let x = 0; x <= w; x += w / 6) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
      }, { wrapS: THREE.RepeatWrapping, wrapT: THREE.ClampToEdgeWrapping, aniso: 4 }));
      const cliffMat = trackD(new THREE.MeshLambertMaterial({ map: cliffTex, side: THREE.DoubleSide, color: 0x8fa0b8 }));
      // high rock walls on alternating sides — vertical ribbon rising 16m
      add(verticalRibbon(track, half + 3.1, 0, 16, cliffMat, 14, (i) => (Math.floor(i / 34) % 2) === 0));
      add(verticalRibbon(track, -half - 3.1, 0, 16, cliffMat, 14, (i) => (Math.floor(i / 34) % 2) === 1));
      // rock cap silhouette tops
      const capMat = trackD(new THREE.MeshLambertMaterial({ color: 0x0d131c }));
      add(segmentedRibbon(track, -half - 6.4, -half - 3.05, 16, capMat, 16, (i) => (Math.floor(i / 34) % 2) === 1));
      add(segmentedRibbon(track, half + 3.05, half + 6.4, 16, capMat, 16, (i) => (Math.floor(i / 34) % 2) === 0));
      // giant mountain tunnel portals across the road (2)
      for (const frac of [0.36, 0.72]) {
        const p = track.pointAt(track.L * frac, 0, {});
        const g = new THREE.Group(); g.position.set(p.x, 0, p.z); g.rotation.y = p.yaw;
        const wallM = trackD(new THREE.MeshLambertMaterial({ color: 0x1a212b }));
        for (const sx of [-1, 1]) {
          const w = new THREE.Mesh(trackD(new THREE.BoxGeometry(7.5, 9.6, 3.4)), wallM);
          w.position.set(sx * (half + 6.4), 4.8, 0); g.add(w);
        }
        const top = new THREE.Mesh(trackD(new THREE.BoxGeometry((half + 10.2) * 2, 2.4, 3.4)), wallM);
        top.position.set(0, 9.0, 0); g.add(top);
        // inner tunnel shell (dark box tube)
        const shell = new THREE.Mesh(trackD(new THREE.BoxGeometry(half * 2 + 1.8, 7.7, 26)), trackD(new THREE.MeshLambertMaterial({ color: 0x080b10, side: THREE.BackSide })));
        shell.position.set(0, 3.85, 0); g.add(shell);
        // glowing amber portal rim + overhead lamps inside
        const em = trackD(new THREE.MeshBasicMaterial({ color: 0xffb648 }));
        const rim = new THREE.Mesh(trackD(new THREE.BoxGeometry(half * 2 + 2.0, 0.22, 0.22)), em);
        rim.position.set(0, 7.58, 13.2); g.add(rim);
        const rim2 = rim.clone(); rim2.position.z = -13.2; g.add(rim2);
        for (let k = -2; k <= 2; k++) {
          const lm = new THREE.Mesh(trackD(new THREE.BoxGeometry(half * 1.5, 0.1, 0.5)), em);
          lm.position.set(0, 7.38, k * 5); g.add(lm);
        }
        add(g);
      }
      // huge neon billboards on tall posts around the outer bends
      const bbTex = [['APEX NIGHTS', '#0b1020', '#2ad8ff', '#ffb020'], ['TOUGE LEGEND', '#170b22', '#ff58c8', '#2ad8ff'], ['NITRO', '#0a1410', '#3dff9a', '#ffb020']].map(([t, bg, c1, c2]) =>
        canvasTex(512, 192, (ctx, w, h) => {
          const g = ctx.createLinearGradient(0, 0, w, h); g.addColorStop(0, bg); g.addColorStop(1, '#05070c');
          ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
          ctx.strokeStyle = c1; ctx.lineWidth = 8; ctx.strokeRect(8, 8, w - 16, h - 16);
          ctx.fillStyle = c1; ctx.font = `italic 900 78px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.shadowColor = c1; ctx.shadowBlur = 22; ctx.fillText(t, w / 2, h * 0.46);
          ctx.shadowBlur = 0; ctx.fillStyle = c2; ctx.fillRect(w * 0.2, h * 0.78, w * 0.6, 8);
        }, { aniso: 4 }));
      for (let k = 0; k < 6; k++) {
        const sPos = track.L * (0.1 + k * 0.155);
        const side = k % 2 ? 1 : -1;
        const p = track.pointAt(sPos, side * (half + 7.5), {});
        if (!isRoadsideClear(p.x, p.z, half + 3)) continue;
        const g = new THREE.Group(); g.position.set(p.x, 0, p.z); g.rotation.y = p.yaw + (side > 0 ? Math.PI : 0);
        const post = new THREE.Mesh(trackD(new THREE.BoxGeometry(0.5, 11, 0.5)), trackD(new THREE.MeshLambertMaterial({ color: 0x1b212b })));
        post.position.y = 5.5; g.add(post);
        const bm = trackD(new THREE.MeshBasicMaterial({ map: bbTex[k % bbTex.length] }));
        const board = new THREE.Mesh(trackD(new THREE.PlaneGeometry(13, 4.9)), bm);
        board.position.set(0, 11.6, 0.05); g.add(board);
        const boardB = new THREE.Mesh(trackD(new THREE.PlaneGeometry(13, 4.9)), bm);
        boardB.position.set(0, 11.6, -0.05); boardB.rotation.y = Math.PI; g.add(boardB);   // v17: un-mirrored back face (no more 'X3PA')
        const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexC, color: 0x2ad8ff, transparent: true, opacity: 0.4, depthWrite: false, blending: THREE.AdditiveBlending }));
        glow.position.set(0, 11.6, 0); glow.scale.set(22, 9, 1); g.add(glow);
        add(g);
      }
      // distant city night skyline ring with lit windows
      const cityTex = trackD(addLitTowerTex(64, 128, 8, 22, '#0a0f1c', ['#ffd27a', '#8fd8ff', '#ff9a6a']));
      const cityGeo = trackD(new THREE.BoxGeometry(1, 1, 1));
      const cityMat = trackD(new THREE.MeshBasicMaterial({ map: cityTex, fog: false, color: 0x9fb0cc }));
      const NC = 54;
      const city = new THREE.InstancedMesh(cityGeo, cityMat, NC);
      const cr = mulberry32(411);
      for (let i = 0; i < NC; i++) {
        const az = (i / NC) * Math.PI * 2 + cr() * 0.08;
        const d = 430 + cr() * 120;
        const bw = 26 + cr() * 42, bh = 46 + cr() * 140, bd = 26 + cr() * 42;
        dummy.position.set(Math.sin(az) * d, bh / 2 - 2, Math.cos(az) * d);
        dummy.rotation.set(0, az + cr(), 0); dummy.scale.set(bw, bh, bd); dummy.updateMatrix();
        city.setMatrixAt(i, dummy.matrix);
      }
      city.instanceMatrix.needsUpdate = true; city.frustumCulled = false;
      add(city);
      // v17: removed the floating low-poly cherry-blossom clusters (they read as purple rocks in the night) —
      // the grounded blossom grove added in the shared touge block replaces them.
      // glowing portal arches at intervals
      for (const frac of [0.18, 0.52, 0.86]) addRoadArch(track.L * frac, half * 2 + 4.5, 7.6, 0x2ad8ff, 0.5);
    }

    if (theme === 'harbor') {
      // giant hero gantry cranes (bigger than the regular ones) + amber beacons
      for (const [frac, side] of [[0.12, -1], [0.5, 1]]) {
        const p = track.pointAt(track.L * frac, side * (half + 11), {});
        if (!isRoadsideClear(p.x, p.z, half + 4)) continue;
        const g = new THREE.Group(); g.position.set(p.x, 0, p.z); g.rotation.y = p.yaw + (side > 0 ? 0.3 : -0.3);
        const steel = trackD(new THREE.MeshLambertMaterial({ color: 0xd4472a }));
        const dark = trackD(new THREE.MeshLambertMaterial({ color: 0x171c26 }));
        const beamG = trackD(new THREE.BoxGeometry(1.4, 1.4, 30));
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
          const leg = new THREE.Mesh(trackD(new THREE.BoxGeometry(1.5, 44, 1.5)), dark);
          leg.position.set(sx * 7.5, 22, sz * 7.5); g.add(leg);
        }
        for (const y of [16, 33, 44]) {
          for (const sz of [-1, 1]) {
            const b = new THREE.Mesh(beamG, steel); b.position.set(0, y, sz * 7.5); g.add(b);
          }
          for (const sx of [-1, 1]) {
            const b = new THREE.Mesh(trackD(new THREE.BoxGeometry(1.4, 1.4, 15)), steel); b.position.set(sx * 7.5, y, 0); g.add(b);
          }
        }
        const boom = new THREE.Mesh(trackD(new THREE.BoxGeometry(1.2, 1.2, 46)), steel);
        boom.position.set(0, 46, 6); boom.rotation.x = 0.06; g.add(boom);
        const cab = new THREE.Mesh(trackD(new THREE.BoxGeometry(4.2, 3.4, 4.6)), dark); cab.position.set(0, 42, 0); g.add(cab);
        const cabinGlow = new THREE.Mesh(trackD(new THREE.BoxGeometry(3.6, 1.0, 0.2)), trackD(new THREE.MeshBasicMaterial({ color: 0xffd58a })));
        cabinGlow.position.set(0, 42.6, 2.35); g.add(cabinGlow);
        const beacon = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexC, color: 0xff3a2a, transparent: true, opacity: 0.95, depthWrite: false, blending: THREE.AdditiveBlending }));
        beacon.position.set(0, 48.5, 26); beacon.scale.setScalar(7); g.add(beacon);
        const flood = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexC, color: 0x8fe6ff, transparent: true, opacity: 0.6, depthWrite: false, blending: THREE.AdditiveBlending }));
        flood.position.set(0, 45, 12); flood.scale.set(18, 12, 1); g.add(flood);
        add(g);
      }
      // huge ship silhouettes on the water beside the track
      const shipTex = trackD(addLitTowerTex(128, 64, 14, 3, '#111a28', ['#ffd27a', '#8fd8ff', '#ff9a6a']));
      for (const [frac, side] of [[0.28, 1], [0.68, -1]]) {
        const p = track.pointAt(track.L * frac, side * (half + 46), {});
        if (Math.abs(track.nearest(p.x, p.z, null).lat) < half + 26) continue;
        const g = new THREE.Group(); g.position.set(p.x, 0.1, p.z); g.rotation.y = p.yaw + (side > 0 ? 0.4 : 2.6);
        const hull = new THREE.Mesh(trackD(new THREE.BoxGeometry(14, 7, 74)), trackD(new THREE.MeshLambertMaterial({ color: 0x141c2a })));
        hull.position.y = 2.5; g.add(hull);
        const bow = new THREE.Mesh(trackD(new THREE.ConeGeometry(9.9, 16, 4)), trackD(new THREE.MeshLambertMaterial({ color: 0x141c2a })));
        bow.rotation.x = Math.PI / 2; bow.rotation.y = Math.PI / 4; bow.scale.set(1, 1, 0.5); bow.position.set(0, 2.5, 42); g.add(bow);
        const deck = new THREE.Mesh(trackD(new THREE.BoxGeometry(12, 5, 52)), trackD(new THREE.MeshLambertMaterial({ color: 0x1e2a3c }))); deck.position.set(0, 8.5, -6); g.add(deck);
        const bridge = new THREE.Mesh(trackD(new THREE.BoxGeometry(10, 12, 9)), trackD(new THREE.MeshLambertMaterial({ color: 0xd8dde6 }))); bridge.position.set(0, 15, -28); g.add(bridge);
        const win = new THREE.Mesh(trackD(new THREE.BoxGeometry(10.2, 2.2, 9.2)), trackD(new THREE.MeshBasicMaterial({ map: shipTex }))); win.position.set(0, 18, -28); g.add(win);
        const mast = new THREE.Mesh(trackD(new THREE.CylinderGeometry(0.2, 0.2, 9, 5)), trackD(new THREE.MeshLambertMaterial({ color: 0x2a3444 }))); mast.position.set(0, 25, -28); g.add(mast);
        const bl = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexC, color: 0xffd58a, transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending }));
        bl.position.set(0, 28.5, -28); bl.scale.setScalar(7); g.add(bl);
        const pool = new THREE.Mesh(trackD(new THREE.PlaneGeometry(30, 84)), trackD(new THREE.MeshBasicMaterial({ map: poolTexC, color: 0x2ad8ff, transparent: true, opacity: 0.22, depthWrite: false, blending: THREE.AdditiveBlending })));
        pool.rotation.x = -Math.PI / 2; pool.position.set(0, 0.02, 0); g.add(pool);
        add(g);
      }
      // tall dock floodlight masts with glowing heads
      const mastM = trackD(new THREE.MeshLambertMaterial({ color: 0x232b38 }));
      const headM = trackD(new THREE.MeshBasicMaterial({ color: 0xd6f4ff }));
      const mastG = trackD(new THREE.CylinderGeometry(0.18, 0.34, 24, 6));
      const headG = trackD(new THREE.BoxGeometry(2.6, 0.5, 1.2));
      const NM = 12; const masts = new THREE.InstancedMesh(mastG, mastM, NM), heads = new THREE.InstancedMesh(headG, headM, NM);
      for (let i = 0; i < NM; i++) {
        const side = i % 2 ? 1 : -1;
        const p = track.pointAt((i / NM) * track.L + 9, side * (half + 9), {});
        dummy.position.set(p.x, 12, p.z); dummy.rotation.set(0, p.yaw, 0); dummy.scale.set(1, 1, 1); dummy.updateMatrix(); masts.setMatrixAt(i, dummy.matrix);
        dummy.position.set(p.x, 24, p.z); dummy.rotation.set(0, p.yaw, 0); dummy.updateMatrix(); heads.setMatrixAt(i, dummy.matrix);
      }
      masts.instanceMatrix.needsUpdate = true; heads.instanceMatrix.needsUpdate = true; masts.frustumCulled = false; heads.frustumCulled = false;
      add(masts); add(heads);
      for (const frac of [0.2, 0.58, 0.88]) addRoadArch(track.L * frac, half * 2 + 4.5, 7.8, 0x27d7ff, 0.55);
    }

    if (theme === 'canyon') {
      // layered red-rock mega cliffs beside the road (banded texture)
      const rockTex = trackD(canvasTex(256, 256, (ctx, w, h) => {
        ctx.fillStyle = '#8a3f2a'; ctx.fillRect(0, 0, w, h);
        const bands = ['#a04a2c', '#7a3522', '#c2673a', '#5e2a1e', '#b55634', '#8f4228'];
        for (let i = 0; i < 14; i++) {
          ctx.fillStyle = bands[i % bands.length];
          ctx.fillRect(0, i * (h / 14), w, h / 14 + 1);
          ctx.fillStyle = 'rgba(0,0,0,0.16)';
          ctx.fillRect(0, i * (h / 14), w, 2);
        }
        const r2 = mulberry32(303);
        for (let i = 0; i < 400; i++) { ctx.fillStyle = `rgba(30,10,4,${0.05 + r2() * 0.12})`; ctx.fillRect(r2() * w, r2() * h, 4 + r2() * 30, 2 + r2() * 6); }
      }, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, aniso: 4 }));
      const rockMat = trackD(new THREE.MeshLambertMaterial({ map: rockTex }));
      add(verticalRibbon(track, half + 3.2, 0, 22, rockMat, 18, (i) => (Math.floor(i / 40) % 2) === 0));
      add(verticalRibbon(track, -half - 3.2, 0, 22, rockMat, 18, (i) => (Math.floor(i / 40) % 2) === 1));
      // terraced mesa crowns above the cliffs
      const mesaMat = trackD(new THREE.MeshLambertMaterial({ color: 0x9a4a30 }));
      add(segmentedRibbon(track, -half - 7, -half - 3, 22, mesaMat, 16, (i) => (Math.floor(i / 40) % 2) === 1));
      add(segmentedRibbon(track, half + 3, half + 7, 22, mesaMat, 16, (i) => (Math.floor(i / 40) % 2) === 0));
      // natural rock arch bridge spanning the road (2)
      for (const frac of [0.32, 0.74]) {
        const p = track.pointAt(track.L * frac, 0, {});
        const g = new THREE.Group(); g.position.set(p.x, 0, p.z); g.rotation.y = p.yaw;
        const segs = 12, R = half + 8;
        for (let i = 0; i < segs; i++) {
          const t = i / (segs - 1), x = -R + t * R * 2, y = 8.5 + Math.sin(t * Math.PI) * 6.5;
          const band = new THREE.Mesh(trackD(new THREE.BoxGeometry((R * 2) / segs + 0.7, 3.0, 7.5)), rockMat);
          band.position.set(x, y, 0); band.rotation.z = -Math.cos(t * Math.PI) * 0.55; g.add(band);
        }
        add(g);
      }
      // suspension bridge pylons + cables over the main straight
      {
        const p = track.pointAt(track.L * 0.08, 0, {});
        const g = new THREE.Group(); g.position.set(p.x, 0, p.z); g.rotation.y = p.yaw;
        const pyM = trackD(new THREE.MeshLambertMaterial({ color: 0x3a2018 }));
        for (const sx of [-1, 1]) {
          for (const sz of [-16, 16]) {
            const tower = new THREE.Mesh(trackD(new THREE.BoxGeometry(1.6, 30, 1.6)), pyM);
            tower.position.set(sx * (half + 3.4), 15, sz); g.add(tower);
          }
          const cross = new THREE.Mesh(trackD(new THREE.BoxGeometry(1.0, 1.0, 34)), pyM);
          cross.position.set(sx * (half + 3.4), 28.5, 0); g.add(cross);
          // main cables as thin boxes stepped down toward the middle
          for (let k = 0; k <= 8; k++) {
            const z = -16 + k * 4;
            const drop = 12 - 7 * Math.sin((k / 8) * Math.PI);
            const cable = new THREE.Mesh(trackD(new THREE.BoxGeometry(0.16, 0.16, 4.4)), trackD(new THREE.MeshLambertMaterial({ color: 0xd9b9a0 })));
            cable.position.set(sx * (half + 3.4), 22.5 - (1 - drop / 12) * 1, z); cable.rotation.x = (k < 4 ? 0.25 : -0.25); g.add(cable);
            const hang = new THREE.Mesh(trackD(new THREE.BoxGeometry(0.1, 9.5, 0.1)), pyM);
            hang.position.set(sx * (half + 3.4), 16.5, z); g.add(hang);
          }
        }
        add(g);
      }
      // desert power transmission towers along the course
      const twM = trackD(new THREE.MeshLambertMaterial({ color: 0x2a1a14 }));
      const NT = 10;
      const poleG = trackD(new THREE.CylinderGeometry(0.22, 0.5, 20, 4));
      const armG = trackD(new THREE.BoxGeometry(7.5, 0.35, 0.35));
      const towers = new THREE.InstancedMesh(poleG, twM, NT), arms = new THREE.InstancedMesh(armG, twM, NT);
      for (let i = 0; i < NT; i++) {
        const side = i % 2 ? 1 : -1;
        const p = track.pointAt((i / NT) * track.L + 14, side * (half + 9.5), {});
        dummy.position.set(p.x, 10, p.z); dummy.rotation.set(0, p.yaw, 0); dummy.scale.set(1, 1, 1); dummy.updateMatrix(); towers.setMatrixAt(i, dummy.matrix);
        dummy.position.set(p.x, 18.2, p.z); dummy.updateMatrix(); arms.setMatrixAt(i, dummy.matrix);
      }
      towers.instanceMatrix.needsUpdate = true; arms.instanceMatrix.needsUpdate = true; towers.frustumCulled = false; arms.frustumCulled = false;
      add(towers); add(arms);
      // sunset backlight haze + dust motes
      const haze = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexC, color: 0xffa050, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending }));
      const hp = track.pointAt(track.L * 0.5, 0, {});
      haze.position.set(Math.sin(celAz) * 360, 60, Math.cos(celAz) * 360); haze.scale.set(520, 190, 1); add(haze);
      for (const frac of [0.22, 0.6, 0.9]) addRoadArch(track.L * frac, half * 2 + 4.5, 7.6, 0xffa040, 0.5);
    }

    if (theme === 'rain') {
      // mega-skyscrapers with lit window bands + neon crowns
      const megaTex = trackD(addLitTowerTex(64, 256, 7, 34, '#0b1220', ['#ffd27a', '#8fd8ff', '#ff8ad8', '#a8ffcf']));
      const megaGeo = trackD(new THREE.BoxGeometry(1, 1, 1));
      const megaMat = trackD(new THREE.MeshBasicMaterial({ map: megaTex, color: 0xbfd0e8 }));
      const NM = 34;
      const mega = new THREE.InstancedMesh(megaGeo, megaMat, NM);
      const mr = mulberry32(909);
      const crowns = [];
      for (let i = 0; i < NM; i++) {
        const az = (i / NM) * Math.PI * 2 + mr() * 0.1;
        const d = 300 + mr() * 170;
        const bh = 110 + mr() * 160, bw = 30 + mr() * 34;
        dummy.position.set(Math.sin(az) * d, bh / 2, Math.cos(az) * d);
        dummy.rotation.set(0, az + mr() * 0.6, 0); dummy.scale.set(bw, bh, bw); dummy.updateMatrix();
        mega.setMatrixAt(i, dummy.matrix);
        if (i % 3 === 0) crowns.push({ x: dummy.position.x, y: bh + 2, z: dummy.position.z, s: bw * 1.15, c: i % 2 ? 0xff4fd8 : 0x2ad8ff });
      }
      mega.instanceMatrix.needsUpdate = true; mega.frustumCulled = false; add(mega);
      for (const c of crowns) {
        const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexC, color: c.c, transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending }));
        sp.position.set(c.x, c.y, c.z); sp.scale.set(c.s, c.s * 0.5, 1); add(sp);
      }
      // elevated highway viaduct pillars marching beside the circuit
      const colM = trackD(new THREE.MeshLambertMaterial({ color: 0x2a3344 }));
      const deckM = trackD(new THREE.MeshLambertMaterial({ color: 0x232b3a }));
      const colG = trackD(new THREE.BoxGeometry(1.8, 16, 1.8));
      const NC = 20;
      const cols = new THREE.InstancedMesh(colG, colM, NC);
      const deckG = trackD(new THREE.BoxGeometry(9.5, 1.2, 20));
      const decks = new THREE.InstancedMesh(deckG, deckM, NC);
      for (let i = 0; i < NC; i++) {
        const side = i % 2 ? 1 : -1;
        const p = track.pointAt((i / NC) * track.L + 6, side * (half + 12.5), {});
        dummy.position.set(p.x, 8, p.z); dummy.rotation.set(0, p.yaw, 0); dummy.scale.set(1, 1, 1); dummy.updateMatrix(); cols.setMatrixAt(i, dummy.matrix);
        dummy.position.set(p.x, 16.6, p.z); dummy.updateMatrix(); decks.setMatrixAt(i, dummy.matrix);
      }
      cols.instanceMatrix.needsUpdate = true; decks.instanceMatrix.needsUpdate = true; cols.frustumCulled = false; decks.frustumCulled = false;
      add(cols); add(decks);
      // LED cross arches (cyan / magenta alternating)
      for (const [frac, col] of [[0.12, 0x2ad8ff], [0.36, 0xff4fd8], [0.62, 0x2ad8ff], [0.86, 0xffb020]]) addRoadArch(track.L * frac, half * 2 + 4.4, 7.8, col, 0.5);
    }

    if (theme === 'apexgp' || theme === 'monaco') {
      // giant main grandstand + pit building along the start straight
      {
        const pA = track.pointAt(-26, 0, {});
        const side = -1; // outer side of the straight
        const g = new THREE.Group();
        // v14.8 FIX: front row sits 10m OUTSIDE the barrier; tiers rise AWAY from the track,
        // roof/columns/scoreboard all well outside the corridor → zero pillars or awnings on the grid/camera!
        const standOut = half + 10;
        const px = pA.x + Math.cos(pA.yaw) * side * standOut;
        const pz = pA.z - Math.sin(pA.yaw) * side * standOut;
        g.position.set(px, 0, pz); g.rotation.y = pA.yaw;
        const conc = trackD(new THREE.MeshLambertMaterial({ color: theme === 'monaco' ? 0x35405a : 0x9aa6b8 }));
        const seatT = trackD(addLitTowerTex(64, 32, 10, 4, '#1a2233', ['#ffd27a', '#ff6a6a', '#8fd8ff', '#f2f4f8']));
        // stepped tiers rising 14m, 46m long
        for (let i = 0; i < 6; i++) {
          const tier = new THREE.Mesh(trackD(new THREE.BoxGeometry(2.6, 2.3, 46)), i % 2 ? conc : trackD(new THREE.MeshLambertMaterial({ map: seatT })));
          tier.position.set(side * i * 2.5, 1.6 + i * 2.3, 0); g.add(tier);   // outward (away from road)
        }
        // cantilever roof canopy (covers the seats only — innermost edge stays ~9m outside the barrier)
        const roof = new THREE.Mesh(trackD(new THREE.BoxGeometry(18, 0.6, 48)), trackD(new THREE.MeshLambertMaterial({ color: 0x161c28 })));
        roof.position.set(side * 8.0, 17.5, 0); roof.rotation.z = -side * 0.05; g.add(roof);
        const edge = new THREE.Mesh(trackD(new THREE.BoxGeometry(0.4, 0.5, 48)), trackD(new THREE.MeshBasicMaterial({ color: theme === 'monaco' ? 0xffd27a : 0x2ad8ff })));
        edge.position.set(side * 16.6, 17.1, 0); g.add(edge);
        for (const z of [-21, 0, 21]) {
          const col = new THREE.Mesh(trackD(new THREE.BoxGeometry(0.7, 17, 0.7)), conc);
          col.position.set(side * 15.4, 8.5, z); g.add(col);
        }
        // giant LED scoreboard above
        const sbTex = trackD(canvasTex(512, 192, (ctx, w, h) => {
          const gr = ctx.createLinearGradient(0, 0, w, h); gr.addColorStop(0, '#0a1626'); gr.addColorStop(1, '#07101c');
          ctx.fillStyle = gr; ctx.fillRect(0, 0, w, h);
          ctx.fillStyle = '#2ad8ff'; ctx.font = `italic 900 84px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.shadowColor = '#2ad8ff'; ctx.shadowBlur = 20; ctx.fillText('APEX GP', w / 2, h * 0.42);
          ctx.shadowBlur = 0; ctx.fillStyle = '#ffb020'; ctx.fillRect(w * 0.25, h * 0.78, w * 0.5, 10);
        }, { aniso: 4 }));
        const board = new THREE.Mesh(trackD(new THREE.PlaneGeometry(26, 9)), trackD(new THREE.MeshBasicMaterial({ map: sbTex, side: THREE.DoubleSide })));
        board.position.set(side * 9, 22.5, 0); board.rotation.y = side * -1.1; g.add(board);
        const bg = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexC, color: 0x2ad8ff, transparent: true, opacity: 0.45, depthWrite: false, blending: THREE.AdditiveBlending }));
        bg.position.set(side * 9, 22.5, 0); bg.scale.set(40, 16, 1); g.add(bg);
        add(g);
      }
      // tyre barriers stacked around the corners
      const tyreM = trackD(new THREE.MeshLambertMaterial({ color: 0x15171c }));
      const tyreR = trackD(new THREE.MeshLambertMaterial({ color: 0xd82a2a }));
      const tyreG = trackD(new THREE.CylinderGeometry(0.62, 0.62, 0.42, 10));
      const spots = [];
      const n = track.n;
      for (let i = 0; i < n; i += 4) {
        if (Math.abs(track.kappa[i]) < 1 / 60) continue;
        const side = track.kappa[i] > 0 ? -1 : 1;
        const p = track.at(i, side * (half + (theme === 'monaco' ? 1.1 : 3.2)), {});
        if (!isRoadsideClear(p.x, p.z, half + 0.6)) continue;
        spots.push({ x: p.x, z: p.z });
      }
      const cap = Math.min(spots.length, 120);
      for (const [mat, cnt, off] of [[tyreM, cap, 0], [tyreR, Math.floor(cap / 4), 0]]) {
        if (!cnt) continue;
        const inst = new THREE.InstancedMesh(tyreG, mat, cnt);
        for (let i = 0; i < cnt; i++) {
          const sp = spots[(i * (mat === tyreR ? 4 : 1) + off) % spots.length];
          dummy.position.set(sp.x, 0.24 + (mat === tyreM ? 0 : 0.44), sp.z); dummy.rotation.set(0, i, 0); dummy.scale.set(1, 1, 1); dummy.updateMatrix();
          inst.setMatrixAt(i, dummy.matrix);
        }
        inst.instanceMatrix.needsUpdate = true; inst.frustumCulled = false; add(inst);
      }
      if (theme === 'monaco') {
        // marina yachts with masts & deck lights on the harbour side
        for (const [frac, side] of [[0.2, 1], [0.5, -1], [0.8, 1]]) {
          const p = track.pointAt(track.L * frac, side * (half + 24), {});
          if (Math.abs(track.nearest(p.x, p.z, null).lat) < half + 12) continue;
          const g = new THREE.Group(); g.position.set(p.x, 0.05, p.z); g.rotation.y = p.yaw + 0.5;
          const hull = new THREE.Mesh(trackD(new THREE.BoxGeometry(4.4, 2.4, 16)), trackD(new THREE.MeshLambertMaterial({ color: 0xf2f4f8 })));
          hull.position.y = 0.6; g.add(hull);
          const cab = new THREE.Mesh(trackD(new THREE.BoxGeometry(3.4, 2.2, 6)), trackD(new THREE.MeshLambertMaterial({ color: 0xd9dee8 }))); cab.position.set(0, 2.6, -2); g.add(cab);
          const mast = new THREE.Mesh(trackD(new THREE.CylinderGeometry(0.1, 0.14, 12, 5)), trackD(new THREE.MeshLambertMaterial({ color: 0xbfc7d2 }))); mast.position.set(0, 9, 0); g.add(mast);
          const lightB = new THREE.Mesh(trackD(new THREE.BoxGeometry(3.5, 0.5, 6.2)), trackD(new THREE.MeshBasicMaterial({ color: 0xffd58a }))); lightB.position.set(0, 2.9, -2); g.add(lightB);
          const bl = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexC, color: 0xffd58a, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending }));
          bl.position.set(0, 15, 0); bl.scale.setScalar(5); g.add(bl);
          add(g);
        }
      } else {
        // giant corner LED boards
        for (const frac of [0.28, 0.7]) {
          const p = track.pointAt(track.L * frac, half + 7, {});
          if (!isRoadsideClear(p.x, p.z, half + 3)) continue;
          const g = new THREE.Group(); g.position.set(p.x, 0, p.z); g.rotation.y = p.yaw + Math.PI;
          const post = new THREE.Mesh(trackD(new THREE.BoxGeometry(0.4, 8, 0.4)), trackD(new THREE.MeshLambertMaterial({ color: 0x232a36 }))); post.position.y = 4; g.add(post);
          const bm = new THREE.Mesh(trackD(new THREE.PlaneGeometry(12, 4.5)), trackD(new THREE.MeshBasicMaterial({ color: 0xffb020, side: THREE.DoubleSide }))); bm.position.y = 9; g.add(bm);
          add(g);
        }
      }
      addRoadArch(track.L * 0.5, half * 2 + 4.5, 7.8, theme === 'monaco' ? 0xffd27a : 0xff3a4c, 0.55);
    }
  }

  // ==========================================================================
  // v9 JUMP RAMPS — sloped wedge + glowing chevrons (>>>) + neon side rails
  // ==========================================================================
  {
    const chevTex = canvasTex(128, 256, (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      // dark ramp deck
      const bg = ctx.createLinearGradient(0, h, 0, 0);
      bg.addColorStop(0, '#1a202b'); bg.addColorStop(1, '#232c3a');
      ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = 'rgba(255,255,255,0.16)'; ctx.lineWidth = 4; ctx.strokeRect(4, 4, w - 8, h - 8);
      // glowing chevrons pointing up (forward)
      ctx.lineJoin = 'miter'; ctx.lineCap = 'butt';
      for (let k = 0; k < 4; k++) {
        const y0 = h - 46 - k * 64;
        ctx.strokeStyle = k % 2 ? '#ffb020' : '#2ad8ff';
        ctx.shadowColor = ctx.strokeStyle; ctx.shadowBlur = 14;
        ctx.lineWidth = 15;
        ctx.beginPath();
        ctx.moveTo(16, y0); ctx.lineTo(w / 2, y0 - 30); ctx.lineTo(w - 16, y0);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(16, y0 + 24); ctx.lineTo(w / 2, y0 - 6); ctx.lineTo(w - 16, y0 + 24);
        ctx.stroke();
      }
      ctx.shadowBlur = 0;
    }, { wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping, aniso: 8 });
    const deckMat = trackD(new THREE.MeshBasicMaterial({ map: chevTex }));
    const sideMat = trackD(new THREE.MeshLambertMaterial({ color: 0x1a202b, side: THREE.DoubleSide }));
    const edgeCy = trackD(new THREE.MeshBasicMaterial({ color: 0x2ad8ff, side: THREE.DoubleSide }));
    const edgeAm = trackD(new THREE.MeshBasicMaterial({ color: 0xffb020, side: THREE.DoubleSide }));
    for (const r of track.ramps) {
      const w = r.width, L = r.len, h = r.height;
      const p0 = track.pointAt(r.s0, r.lat, {});
      const p1 = track.pointAt(r.s0 + r.len, r.lat, {});
      // v13 — wedge rides the real road elevation & grade (rolling maps: rain / canyon). 1:1 with track.ramps physics triggers.
      const g = new THREE.Group(); g.position.set(p0.x, p0.y || 0, p0.z);
      g.rotation.order = 'YXZ'; g.rotation.y = p0.yaw;
      g.rotation.x = -Math.atan2((p1.y || 0) - (p0.y || 0), r.len);
      const hw = w / 2;
      if (r.barrel) {
        // v15 — BARREL-ROLL RAMP: asymmetric twisted ribbon deck (banked ~66°) with gold/cyan edge rails
        const N = 14;
        const pos = [], uv = [], idx = [];
        const edgePts = { l: [], r: [] };
        for (let i = 0; i <= N; i++) {
          const t = i / N;
          const ysurf = h * t;
          const bank = t * 1.15;               // asymmetric twist toward the launch lip
          const cl = Math.cos(bank), sl = Math.sin(bank);
          const xl = -hw * cl, yl = Math.max(0.04, ysurf - hw * sl) + 0.03;
          const xr = hw * cl, yr = Math.max(0.04, ysurf + hw * sl) + 0.03;
          const zz = L * t;
          pos.push(xl, yl, zz, xr, yr, zz, xl, 0.02, zz, xr, 0.02, zz);
          uv.push(0, 1 - t, 1, 1 - t, 0, 1 - t, 1, 1 - t);
          edgePts.l.push([xl, yl + 0.06, zz]); edgePts.r.push([xr, yr + 0.06, zz]);
        }
        for (let i = 0; i < N; i++) {
          const a = i * 4, b = (i + 1) * 4;
          idx.push(a, b, b + 1, a, b + 1, a + 1);                 // twisted top deck
          idx.push(a, a + 2, b + 2, a, b + 2, b);                 // left skirt
          idx.push(a + 1, b + 1, b + 3, a + 1, b + 3, a + 3);     // right skirt
        }
        const e = N * 4;
        idx.push(e, e + 3, e + 1, e, e + 2, e + 3);               // end cap
        const bg = new THREE.BufferGeometry();
        bg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        bg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
        bg.setIndex(idx); bg.computeVertexNormals(); trackD(bg);
        const barrelMat = trackD(new THREE.MeshBasicMaterial({ map: chevTex, side: THREE.DoubleSide }));
        g.add(new THREE.Mesh(bg, barrelMat));
        // glowing banked edge rails following the twist
        const upV = new THREE.Vector3(0, 0, 1);
        for (const [pts, mat] of [[edgePts.l, edgeCy], [edgePts.r, edgeAm]]) {
          for (let i = 0; i < N; i++) {
            const a = pts[i], b = pts[i + 1];
            const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2];
            const len = Math.hypot(dx, dy, dz);
            const rg = trackD(new THREE.BoxGeometry(0.12, 0.16, len));
            const rail = new THREE.Mesh(rg, mat);
            rail.position.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
            rail.quaternion.setFromUnitVectors(upV, new THREE.Vector3(dx, dy, dz).normalize());
            g.add(rail);
          }
        }
        // twin barrel-roll beacons at the launch lip + violet entry glow pool
        for (const sx of [-1, 1]) {
          const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexC, color: sx < 0 ? 0x2ad8ff : 0xffb020, transparent: true, opacity: 0.95, depthWrite: false, blending: THREE.AdditiveBlending }));
          sp.position.set(sx * (hw + 0.25), h + 0.6, L);
          sp.scale.setScalar(2.8);
          g.add(sp);
        }
        const pool = new THREE.Mesh(trackD(new THREE.PlaneGeometry(w * 2.6, L * 1.8)), trackD(new THREE.MeshBasicMaterial({ map: poolTexC, color: 0xa05cff, transparent: true, opacity: 0.38, depthWrite: false, blending: THREE.AdditiveBlending })));
        pool.rotation.x = -Math.PI / 2; pool.position.set(0, 0.04, L * 0.32);
        g.add(pool);
        add(g);
        continue;
      }
      // triangular prism wedge (standard jump ramp)
      const verts = [
        // top slope (front-left, front-right, back-right, back-left)
        -hw, 0.02, 0, hw, 0.02, 0, hw, h + 0.02, L, -hw, h + 0.02, L,
        // back vertical face
        -hw, 0.02, L, hw, 0.02, L, hw, h + 0.02, L, -hw, h + 0.02, L,
        // left side triangle
        -hw, 0.02, 0, -hw, 0.02, L, -hw, h + 0.02, L,
        // right side triangle
        hw, 0.02, 0, hw, 0.02, L, hw, h + 0.02, L,
      ];
      const idx = [
        0, 2, 1, 0, 3, 2,       // top (winding so normal faces up-forward)
        4, 5, 6, 4, 6, 7,       // back
        8, 9, 10,               // left
        11, 13, 12,             // right
      ];
      const wg = new THREE.BufferGeometry();
      wg.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
      wg.setIndex(idx); wg.computeVertexNormals();
      trackD(wg);
      g.add(new THREE.Mesh(wg, sideMat));
      // chevron deck plane sitting just above the slope
      const slopeLen = Math.hypot(L, h) + 0.05;
      const dg = new THREE.PlaneGeometry(w - 0.16, slopeLen, 1, 1);
      dg.rotateX(-Math.PI / 2);
      // plane after rotateX(-PI/2): local +y -> world -z... map v along slope from front (z=0) to back (z=L)
      trackD(dg);
      const deck = new THREE.Mesh(dg, deckMat);
      deck.position.set(0, h / 2 + 0.06, L / 2);
      deck.rotation.x = -Math.atan2(h, L);
      g.add(deck);
      // glowing edge rails along the slope
      const railLen = Math.hypot(L, h);
      const railG = new THREE.BoxGeometry(0.1, 0.16, railLen);
      trackD(railG);
      for (const sx of [-1, 1]) {
        const rail = new THREE.Mesh(railG, sx < 0 ? edgeCy : edgeAm);
        rail.position.set(sx * (hw + 0.02), h / 2 + 0.12, L / 2);
        rail.rotation.x = -Math.atan2(h, L);
        g.add(rail);
        // launch-edge beacon
        const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexC, color: sx < 0 ? 0x2ad8ff : 0xffb020, transparent: true, opacity: 0.95, depthWrite: false, blending: THREE.AdditiveBlending }));
        sp.position.set(sx * (hw + 0.2), h + 0.5, L);
        sp.scale.setScalar(2.4);
        g.add(sp);
      }
      // entry glow pool on the road
      const pool = new THREE.Mesh(trackD(new THREE.PlaneGeometry(w * 2.2, L * 1.6)), trackD(new THREE.MeshBasicMaterial({ map: poolTexC, color: 0x2ad8ff, transparent: true, opacity: 0.32, depthWrite: false, blending: THREE.AdditiveBlending })));
      pool.rotation.x = -Math.PI / 2; pool.position.set(0, 0.04, L * 0.3);
      g.add(pool);
      add(g);
    }
  }

  // ---------------- v11 elevation: expressway support pillars + vertical-city skyline -------------
  if (track.elevY) {
    const pilMat = trackD(new THREE.MeshLambertMaterial({ color: isMetro ? 0x3a4252 : 0x2a303c }));
    const pilGeo = trackD(new THREE.BoxGeometry(1, 1, 1));
    const capMat = trackD(new THREE.MeshBasicMaterial({ color: isMetro ? 0x2ad8ff : 0xffb14a, transparent: true, opacity: 0.55 }));
    for (let i = 0; i < track.n; i += 14) {
      const ey = track.elevY[i];
      if (ey > 1.6) {
        for (const side of [-1, 1]) {
          const p = track.at(i, side * (half - 0.6), {});
          const h = ey + 0.6;
          const pil = new THREE.Mesh(pilGeo, pilMat);
          pil.scale.set(1.1, h, 1.1);
          pil.position.set(p.x, h / 2 - 0.55, p.z);
          add(pil);
        }
        // glowing edge strip under the deck lip
        const p0 = track.at(i, half + 0.25, {}), p1 = track.at(Math.min(track.n - 1, i + 14), half + 0.25, {});
        const len = Math.hypot(p1.x - p0.x, p1.z - p0.z);
        if (len > 1) {
          const cx = (p0.x + p1.x) / 2, cz = (p0.z + p1.z) / 2;
          const rot = Math.atan2(p1.x - p0.x, p1.z - p0.z);
          for (const side of [-1, 1]) {
            const pm = track.at(i, side * (half + 0.3), {}), pm2 = track.at(Math.min(track.n - 1, i + 14), side * (half + 0.3), {});
            const l2 = Math.hypot(pm2.x - pm.x, pm2.z - pm.z);
            const st = new THREE.Mesh(trackD(new THREE.BoxGeometry(0.14, 0.22, l2)), capMat);
            st.position.set((pm.x + pm2.x) / 2, (track.elevY[i] + track.elevY[Math.min(track.n - 1, i + 14)]) / 2 - 0.35, (pm.z + pm2.z) / 2);
            st.rotation.y = Math.atan2(pm2.x - pm.x, pm2.z - pm.z);
            add(st);
          }
        }
      }
    }
    // vertical city: dense illuminated skyline towers flanking the elevated expressway
    if (isMetro) {
      // v13 — vivid electric-twilight Tokyo-style window facades (multi-colour glowing panes)
      const towerTex = trackD(canvasTex(128, 256, (ctx, w, h) => {
        ctx.fillStyle = '#0b1220'; ctx.fillRect(0, 0, w, h);
        const r2 = mulberry32(911);
        const palette = ['#ffe0a0', '#8fe4ff', '#ff7ae0', '#9dffb0', '#fff2c8', '#ffb45c'];
        for (let y = 8; y < h - 8; y += 12) for (let x = 6; x < w - 8; x += 14) {
          const lit = r2() < 0.72;
          ctx.fillStyle = lit ? palette[Math.floor(r2() * palette.length)] : '#131c2c';
          ctx.globalAlpha = lit ? 0.68 + r2() * 0.32 : 0.85;
          ctx.fillRect(x, y, 8, 7);
        }
        ctx.globalAlpha = 1;
      }, { repeat: [1, 1] }));
      const towerMats = [
        trackD(new THREE.MeshLambertMaterial({ color: 0x1a2232, map: towerTex, emissive: 0x4a5f8e, emissiveMap: towerTex, emissiveIntensity: 1.15 })),
        trackD(new THREE.MeshLambertMaterial({ color: 0x241c2e, map: towerTex, emissive: 0x6a3f88, emissiveMap: towerTex, emissiveIntensity: 1.15 })),
      ];
      const bg = trackD(new THREE.BoxGeometry(1, 1, 1));
      const tr = mulberry32(4711);
      for (let i = 0; i < track.n; i += 22) {
        for (const side of [-1, 1]) {
          if (tr() < 0.22) continue;
          const off = half + 9 + tr() * 26;
          const p = track.at(i, side * off, {});
          const w = 10 + tr() * 16, h = 26 + tr() * 68, d = 10 + tr() * 16;
          const tw = new THREE.Mesh(bg, towerMats[tr() < 0.28 ? 1 : 0]);
          tw.scale.set(w, h, d);
          tw.position.set(p.x, h / 2 - 0.5, p.z);
          tw.rotation.y = p.yaw + (tr() - 0.5) * 0.2;
          add(tw);
          if (tr() < 0.4) {
            const crown = new THREE.Mesh(trackD(new THREE.BoxGeometry(1, 1, 1)), trackD(new THREE.MeshBasicMaterial({ color: tr() < 0.5 ? 0x2ad8ff : 0xff4f8a })));
            crown.scale.set(w * 0.9, 0.7, d * 0.9);
            crown.position.set(p.x, h + 0.2, p.z);
            crown.rotation.y = p.yaw;
            add(crown);
          }
        }
      }
    }
  }

  // ---------------- v13 — NEON HYPER-CITY dressing (SKYLINE EXPRESS + DOWNTOWN RAIN) ----------------
  if (theme === 'rain' || isMetro) {
    const rr = mulberry32(isMetro ? 90210 : 77121);
    const cyan = 0x2ad8ff, magenta = 0xff4fd8, amber = 0xffb020, violet = 0x9a6bff, green = 0x4dff9a;
    const glowT = trackD(makeGlowCanvas(128, 'rgba(255,255,255,1)', 'rgba(255,255,255,0.35)'));
    const glowCan = trackD(new THREE.CanvasTexture(glowT)); glowCan.colorSpace = THREE.SRGBColorSpace;

    // (a) glowing wet-asphalt light pools under the street lamps
    {
      const poolMat = trackD(new THREE.MeshBasicMaterial({ map: glowCan, color: isMetro ? 0xffd9a0 : 0xffc98a, transparent: true, opacity: isMetro ? 0.34 : 0.30, depthWrite: false, blending: THREE.AdditiveBlending }));
      const poolMat2 = trackD(new THREE.MeshBasicMaterial({ map: glowCan, color: 0x9fe4ff, transparent: true, opacity: 0.22, depthWrite: false, blending: THREE.AdditiveBlending }));
      const poolGeo = trackD(new THREE.PlaneGeometry(1, 1));
      for (let k = 0; k < (isMetro ? 46 : 52); k += 2) {
        const i = Math.floor((k / (isMetro ? 46 : 52)) * track.n);
        const side = (k % 4 === 0) ? 1 : -1;
        const p = track.at(i, side * (half * 0.42), {});
        const ey = p.y || 0;
        const m = new THREE.Mesh(poolGeo, k % 4 === 0 ? poolMat : poolMat2);
        m.rotation.x = -Math.PI / 2; m.rotation.z = p.yaw;
        m.position.set(p.x, ey + 0.035, p.z); m.scale.set(half * 1.5, 15, 1); m.renderOrder = 2;
        add(m);
      }
    }

    // (b) crisp luminous road-edge reflectors along both edges
    {
      const refGeo = trackD(new THREE.BoxGeometry(0.16, 0.10, 0.42));
      const refMats = [trackD(new THREE.MeshBasicMaterial({ color: cyan })), trackD(new THREE.MeshBasicMaterial({ color: amber })), trackD(new THREE.MeshBasicMaterial({ color: magenta }))];
      const step = Math.max(6, Math.floor(track.n / 140));
      let cnt = 0; const posList = [];
      for (let i = 0; i < track.n; i += step) {
        for (const side of [-1, 1]) {
          const p = track.at(i, side * (half - 0.08), {});
          posList.push({ x: p.x, y: (p.y || 0) + 0.09, z: p.z, yaw: p.yaw, c: (Math.floor(i / step) % 2 === 0) ? (side > 0 ? 1 : 0) : (side > 0 ? 0 : 2) });
        }
      }
      const dmy = new THREE.Object3D();
      refMats.forEach((m, mi) => {
        const list = posList.filter((q) => q.c === mi);
        const im = new THREE.InstancedMesh(refGeo, m, Math.max(1, list.length));
        list.forEach((q, idx) => { dmy.position.set(q.x, q.y, q.z); dmy.rotation.set(0, q.yaw, 0); dmy.scale.set(1, 1, 1); dmy.updateMatrix(); im.setMatrixAt(idx, dmy.matrix); });
        im.count = list.length; im.instanceMatrix.needsUpdate = true; im.frustumCulled = false; add(im);
      });
    }

    // (c) overhead lighted highway gantries / portals spanning the deck (LED bars + sign)
    {
      const frameM = trackD(new THREE.MeshLambertMaterial({ color: 0x1b2130 }));
      const boardPalette = [[cyan, 'SKYLINE'], [magenta, 'NEO TOKYO'], [amber, 'EXPRESS'], [violet, 'MIDNIGHT'], [green, 'VOLT CITY']];
      const boards = boardPalette.map(([c, txt]) => trackD(canvasTex(512, 128, (ctx, w, h) => {
        const col = '#' + c.toString(16).padStart(6, '0');
        ctx.fillStyle = '#070b14'; ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = col; ctx.lineWidth = 8; ctx.strokeRect(6, 6, w - 12, h - 12);
        ctx.fillStyle = col; ctx.font = `italic 900 74px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.shadowColor = col; ctx.shadowBlur = 24; ctx.fillText(txt, w / 2, h * 0.54);
      }, { aniso: 4 })));
      const barMats = [trackD(new THREE.MeshBasicMaterial({ color: cyan })), trackD(new THREE.MeshBasicMaterial({ color: magenta })), trackD(new THREE.MeshBasicMaterial({ color: amber }))];
      const nG = isMetro ? 9 : 8;
      for (let k = 0; k < nG; k++) {
        const sPos = track.L * ((k + 0.55) / nG);
        const p = track.pointAt(sPos, 0, {});
        const ey = p.y || 0;
        const g = new THREE.Group(); g.position.set(p.x, ey, p.z); g.rotation.y = p.yaw;
        const W = (half + 2.9) * 2, H = 7.1;
        for (const sx of [-1, 1]) {
          const pil = new THREE.Mesh(trackD(new THREE.BoxGeometry(0.42, H, 0.42)), frameM);
          pil.position.set(sx * (half + 2.75), H / 2, 0); g.add(pil);
        }
        const top = new THREE.Mesh(trackD(new THREE.BoxGeometry(W, 0.55, 0.5)), frameM);
        top.position.set(0, H, 0); g.add(top);
        const led = new THREE.Mesh(trackD(new THREE.BoxGeometry(W - 1.2, 0.16, 0.62)), barMats[k % 3]);
        led.position.set(0, H - 0.36, 0); g.add(led);
        const led2 = new THREE.Mesh(trackD(new THREE.BoxGeometry(W - 2.2, 0.10, 0.58)), barMats[(k + 1) % 3]);
        led2.position.set(0, H + 0.32, 0); g.add(led2);
        const gbMat = trackD(new THREE.MeshBasicMaterial({ map: boards[k % boards.length] }));
        const board = new THREE.Mesh(trackD(new THREE.PlaneGeometry(6.4, 1.6)), gbMat);
        board.position.set(0, H + 1.0, -0.16); g.add(board);
        const boardB = new THREE.Mesh(trackD(new THREE.PlaneGeometry(6.4, 1.6)), gbMat); boardB.position.set(0, H + 1.0, -0.155); boardB.rotation.y = Math.PI; g.add(boardB);   // v17 un-mirrored back
        const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowCan, color: [cyan, magenta, amber][k % 3], transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending }));
        halo.position.set(0, H - 0.3, 0); halo.scale.set(W * 1.15, 2.4, 1); g.add(halo);
        add(g);
      }
    }

    // (d) tall illuminated vertical billboards / neon signs flanking the high-speed corridor
    {
      const signDefs = [['NEO', '#ff4fd8'], ['VOLT', '#2ad8ff'], ['夜光', '#ffd23a'], ['LUMEN', '#9a6bff'], ['HYPER', '#4dff9a'], ['APEX', '#ff8a1e'], ['東京', '#2ad8ff'], ['STAR', '#ff4fd8']];
      const signTex = signDefs.map(([txt, col]) => trackD(canvasTex(160, 512, (ctx, w, h) => {
        ctx.fillStyle = '#060a13'; ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = col; ctx.lineWidth = 9; ctx.strokeRect(7, 7, w - 14, h - 14);
        ctx.fillStyle = col; ctx.shadowColor = col; ctx.shadowBlur = 20; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        const vertical = /[\u3040-\u9fff]/.test(txt) || txt.length <= 4;
        if (vertical) {
          const chars = txt.split(''); const fs = Math.min(112, (h - 60) / chars.length);
          ctx.font = `900 ${fs}px ${FONT}`;
          chars.forEach((ch, i) => ctx.fillText(ch, w / 2, 60 + fs * (i + 0.5) - 6));
        } else {
          ctx.font = `900 96px ${FONT}`; ctx.fillText(txt, w / 2, h / 2);
        }
      }, { aniso: 4 })));
      const postM = trackD(new THREE.MeshLambertMaterial({ color: 0x161c29 }));
      const geo = trackD(new THREE.PlaneGeometry(2.6, 8.2));
      const nS = isMetro ? 18 : 16;
      let placed = 0;
      for (let k = 0; k < nS * 2 && placed < nS; k++) {
        const sPos = ((k * 0.618) % 1) * track.L;
        const p0 = track.pointAt(sPos, 0, {});
        const side = k % 2 ? 1 : -1;
        const pp = track.pointAt(sPos, side * (half + 5.4), {});
        if (!isRoadsideClear(pp.x, pp.z, half + 3.4)) continue;
        const ey = pp.y || 0;
        const t = signTex[placed % signTex.length];
        const mat = trackD(new THREE.MeshBasicMaterial({ map: t }));
        const g = new THREE.Group(); g.position.set(pp.x, ey, pp.z); g.rotation.y = p0.yaw + (side > 0 ? Math.PI / 2 : -Math.PI / 2);
        const board = new THREE.Mesh(geo, mat); board.position.set(0, 7.4, 0.03); g.add(board);
        const boardB = new THREE.Mesh(geo, mat); boardB.position.set(0, 7.4, -0.03); boardB.rotation.y = Math.PI; g.add(boardB);   // v17: back-to-back plane — 'APEX' never reads mirrored ('X3PA')
        for (const sx of [-1, 1]) {
          const post = new THREE.Mesh(trackD(new THREE.BoxGeometry(0.22, 7.6, 0.22)), postM);
          post.position.set(sx * 1.0, 3.8, 0.02); g.add(post);
        }
        const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowCan, color: new THREE.Color(signDefs[placed % signDefs.length][1]), transparent: true, opacity: 0.34, depthWrite: false, blending: THREE.AdditiveBlending }));
        halo.position.set(0, 7.4, 0.1); halo.scale.set(6.5, 11, 1); g.add(halo);
        add(g); placed++;
      }
    }

    // (e) bold neon chevron turn arrows framing the high-speed corners
    {
      const chTextures = [amber, cyan, magenta].map((c) => trackD(canvasTex(256, 128, (ctx, w, h) => {
        const col = '#' + c.toString(16).padStart(6, '0');
        ctx.clearRect(0, 0, w, h);
        ctx.strokeStyle = col; ctx.lineWidth = 26; ctx.lineJoin = 'miter'; ctx.shadowColor = col; ctx.shadowBlur = 16;
        for (let k = 0; k < 3; k++) {
          const x0 = 34 + k * 68;
          ctx.beginPath(); ctx.moveTo(x0, 16); ctx.lineTo(x0 + 46, h / 2); ctx.lineTo(x0, h - 16); ctx.stroke();
        }
      })));
      const chGeo = trackD(new THREE.PlaneGeometry(5.0, 2.4));
      let placed = 0;
      for (let i = 6; i < track.n - 6 && placed < 16; i += 4) {
        const kA = Math.abs(track.kappa[i]);
        if (kA < 0.011) continue;
        if (placed > 0 && track.kappa[Math.max(0, i - 8)] && Math.abs(track.kappa[i - 4]) >= 0.011) continue;   // once per corner entry
        const side = track.kappa[i] > 0 ? 1 : -1;    // outside of the bend (same convention as billboards)
        const p = track.at(i, side * (half + 2.2), {});
        const ey = p.y || 0;
        const g = new THREE.Group(); g.position.set(p.x, ey, p.z); g.rotation.y = p.yaw + (side > 0 ? -Math.PI / 2 : Math.PI / 2);
        // face oncoming traffic: rotate the board so its normal points back along the track
        const board = new THREE.Mesh(chGeo, new THREE.MeshBasicMaterial({ map: chTextures[placed % chTextures.length], transparent: true, side: THREE.DoubleSide, depthWrite: false }));
        // re-orient: arrow board perpendicular to the road, visible to drivers approaching
        g.rotation.y = p.yaw;
        board.position.set(side * (half + 2.1), 1.75, 0);
        board.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2;
        g.add(board);
        const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowCan, color: [amber, cyan, magenta][placed % 3], transparent: true, opacity: 0.45, depthWrite: false, blending: THREE.AdditiveBlending }));
        glow.position.set(side * (half + 2.1), 1.75, 0); glow.scale.set(7, 4.4, 1); g.add(glow);
        add(g); placed++;
      }
      window.__neonCityDbg = { gantries: isMetro ? 9 : 8, signs: 18, chevrons: placed, theme: isMetro ? 'metro' : 'rain' };
    }
  }

  // ==========================================================================
  // v14 WORLD TOUR OVERHAUL — dramatic per-biome tunnel / bridge / cliff / landmark / weather layers
  // (all instanced or tiny shared-material meshes → minimal draw calls, iOS memory safe)
  // ==========================================================================
  (function addWorldTourV14() {
    const biome = rawTheme;
    const r2 = mulberry32(7741 + biome.length * 97);
    const yAt = (s) => (track.hasElev && track.elevAt ? track.elevAt(s) : 0);
    const rimM = trackD(new THREE.MeshBasicMaterial({ color: 0x9fe8ff, toneMapped: false }));
    const dummy = new THREE.Object3D(); const col = new THREE.Color();
    const clearAt = (px_, pz_, minLat) => { const rr = track.nearest(px_, pz_, null); return Math.abs(rr.lat) >= minLat; };
    const addTunnel = (sStart, len, opt = {}) => {
      const h = Math.max(opt.h || 6.6, 7.1), step = 8, N = Math.max(1, Math.round(len / step));
      const wallG = trackD(new THREE.BoxGeometry(0.9, h, step + 0.3));
      const roofG = trackD(new THREE.BoxGeometry((half + 2.9) * 2 + 1.2, 0.8, step + 0.3));
      const stripG = trackD(new THREE.BoxGeometry(0.14, 0.18, step * 0.76));
      const ledG = trackD(new THREE.BoxGeometry(1.5, 0.12, step * 0.78));
      // v25 (#24403) — bright, see-through tunnels: self-lit interior walls/roof + glowing LED ceiling strips + portal rims, so a
      // tunnel never reads as a solid pitch-black wall when entering or exiting.
      const wallM = trackD(new THREE.MeshLambertMaterial({ color: opt.dark || 0x1b1e26, emissive: opt.dark || 0x1b1e26, emissiveIntensity: 0.42 }));
      const roofM = trackD(new THREE.MeshLambertMaterial({ color: opt.roof || 0x14171e, emissive: opt.roof || 0x14171e, emissiveIntensity: 0.38 }));
      const stripM = trackD(new THREE.MeshBasicMaterial({ color: opt.accent || 0xffb020 }));
      const ledM = trackD(new THREE.MeshBasicMaterial({ color: 0xeef6ff }));
      const wallI = new THREE.InstancedMesh(wallG, wallM, N * 2);
      const roofI = new THREE.InstancedMesh(roofG, roofM, N);
      const stripI = new THREE.InstancedMesh(stripG, stripM, N * 2);
      const ledI = new THREE.InstancedMesh(ledG, ledM, N);
      for (let k = 0; k < N; k++) {
        const s = sStart + k * step;
        const p = track.pointAt(s, 0, {});
        const y = yAt(s), cy = Math.cos(p.yaw), sy = -Math.sin(p.yaw);
        for (let si = 0; si < 2; si++) {
          const side = si ? 1 : -1;
          dummy.position.set(p.x + cy * side * (half + 2.9), y + h / 2, p.z + sy * side * (half + 2.9)); dummy.rotation.set(0, p.yaw, 0); dummy.scale.set(1, 1, 1); dummy.updateMatrix(); wallI.setMatrixAt(k * 2 + si, dummy.matrix);
          dummy.position.set(p.x + cy * side * (half + 2.9), y + h - 0.3, p.z + sy * side * (half + 2.9)); dummy.updateMatrix(); stripI.setMatrixAt(k * 2 + si, dummy.matrix);
        }
        dummy.position.set(p.x, y + h + 0.35, p.z); dummy.rotation.set(0, p.yaw, 0); dummy.scale.set(1, 1, 1); dummy.updateMatrix(); roofI.setMatrixAt(k, dummy.matrix);
        dummy.position.set(p.x, y + h - 0.32, p.z); dummy.rotation.set(0, p.yaw, 0); dummy.scale.set(1, 1, 1); dummy.updateMatrix(); ledI.setMatrixAt(k, dummy.matrix);
      }
      wallI.instanceMatrix.needsUpdate = true; roofI.instanceMatrix.needsUpdate = true; stripI.instanceMatrix.needsUpdate = true; ledI.instanceMatrix.needsUpdate = true;
      wallI.frustumCulled = false; roofI.frustumCulled = false; stripI.frustumCulled = false; ledI.frustumCulled = false;
      add(wallI); add(roofI); add(stripI); add(ledI);
      // glowing portal rims on BOTH ends of the tunnel (bright frame around the opening → entry/exit is clearly marked)
      for (const se of [sStart - 0.4, sStart + len + 0.4]) {
        const p = track.pointAt(se, 0, {}); const y = yAt(se);
        const rx_ = Math.cos(p.yaw), rz_ = -Math.sin(p.yaw);
        for (const side of [-1, 1]) {
          const bar = new THREE.Mesh(trackD(new THREE.BoxGeometry(0.32, h, 0.32)), rimM);
          bar.position.set(p.x + rx_ * side * (half + 2.85), y + h / 2, p.z + rz_ * side * (half + 2.85)); bar.rotation.y = p.yaw; add(bar);
        }
        const top = new THREE.Mesh(trackD(new THREE.BoxGeometry((half + 2.85) * 2 + 0.5, 0.34, 0.34)), rimM);
        top.position.set(p.x, y + h - 0.05, p.z); top.rotation.y = p.yaw; add(top);
      }
    };
    const addBridge = (sStart, len, opt = {}) => {
      const colr = opt.color || 0xd8462e; const h = opt.h || 22;
      const steel = trackD(new THREE.MeshLambertMaterial({ color: colr }));
      const towerG = trackD(new THREE.BoxGeometry(0.9, h, 0.9));
      const beamG = trackD(new THREE.BoxGeometry((half + 2.9) * 2, 0.55, 0.55));
      const cablePts = [];
      const sEnd = sStart + len;
      for (const ss of [sStart, sEnd]) {
        const p = track.pointAt(ss, 0, {}); const y = yAt(ss);
        for (const side of [-1, 1]) {
          const rx_ = Math.cos(p.yaw), rz_ = -Math.sin(p.yaw);
          const tw = new THREE.Mesh(towerG, steel); tw.position.set(p.x + rx_ * side * (half + 2.9), y + h / 2, p.z + rz_ * side * (half + 2.9)); add(tw);
        }
        const bm = new THREE.Mesh(beamG, steel); bm.position.set(p.x, y + h, p.z); bm.rotation.y = p.yaw; add(bm);
      }
      for (const side of [-1, 1]) {
        for (let k = 0; k < 10; k++) {
          const f = k / 10, s = sStart + len * f; const p = track.pointAt(s, 0, {}); const y = yAt(s);
          const rx_ = Math.cos(p.yaw), rz_ = -Math.sin(p.yaw);
          const sag = Math.sin(f * Math.PI) * 3.8;
          cablePts.push(p.x + rx_ * side * (half + 2.9), y + h - 1.2 - sag, p.z + rz_ * side * (half + 2.9));
        }
      }
      const cg = new THREE.BufferGeometry(); cg.setAttribute('position', new THREE.Float32BufferAttribute(cablePts, 3));
      const cm = trackD(new THREE.LineBasicMaterial({ color: opt.cable || 0xe8eef8 })); trackD(cg);
      const cl = new THREE.Line(cg, cm); cl.frustumCulled = false; add(cl);
    };
    const addCliffs = (palette, count, latMin, latMax, hMin, hMax) => {
      const geo = trackD(new THREE.IcosahedronGeometry(1, 0));
      const mat = trackD(new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true }));
      const inst = new THREE.InstancedMesh(geo, mat, count);
      let placed = 0, guard = 0;
      while (placed < count && guard < count * 20) {
        guard++;
        const i = Math.floor(r2() * track.n), side = r2() < 0.5 ? -1 : 1;
        const rad = 1.4 + r2() * 2.5;
        // push rocks well outside the road + their full footprint radius (never protrude onto the racing surface)
        const lat = side * (half + latMin + rad + 2.2 + r2() * Math.max(2, latMax - latMin));
        const p = track.at(i, lat, {});
        if (Math.hypot(p.x, p.z) > track.radius + 140) continue;
        if (!clearAt(p.x, p.z, half + rad * 1.05 + 1.2)) continue;
        const h = hMin + r2() * (hMax - hMin);
        dummy.position.set(p.x, (p.y || 0) + h * 0.36, p.z); dummy.rotation.set(0, r2() * 3, r2() * 0.2 - 0.1); dummy.scale.set(rad, h * 0.55, rad * (0.8 + r2() * 0.5)); dummy.updateMatrix();
        inst.setMatrixAt(placed, dummy.matrix); col.setHex(palette[placed % palette.length]); inst.setColorAt(placed, col); placed++;
      }
      inst.count = placed; inst.instanceMatrix.needsUpdate = true; if (inst.instanceColor) inst.instanceColor.needsUpdate = true; inst.frustumCulled = false; add(inst);
    };
    const addLandmark = (f, side, latOff, build) => {
      const s = track.L * f; const p = track.pointAt(s, side * (half + latOff), {});
      const g = new THREE.Group(); g.position.set(p.x, p.y || 0, p.z); g.rotation.y = p.yaw + (side > 0 ? Math.PI / 2 : -Math.PI / 2);
      build(g); add(g); return g;
    };
    const box = (g, w, h, d, x, y, z, color, emissive = 0x000000) => {
      const m = new THREE.Mesh(trackD(new THREE.BoxGeometry(w, h, d)), trackD(new THREE.MeshLambertMaterial({ color, emissive, emissiveIntensity: emissive ? 0.7 : 0 })));
      m.position.set(x, y, z); g.add(m); return m;
    };
    const neonBar = (g, w, h, d, x, y, z, color) => {
      const m = new THREE.Mesh(trackD(new THREE.BoxGeometry(w, h, d)), trackD(new THREE.MeshBasicMaterial({ color }))); m.position.set(x, y, z); g.add(m); return m;
    };

    // ----- per-biome identity -----
    if (biome === 'touge') {
      // v17: touge no longer sprouts giant flat-shaded icosahedron 'cliffs' (read as floating purple low-poly rocks on night_touge) —
      // the ridge is formed by the terrain + pine forest + rock walls instead.
      addTunnel(track.L * 0.58, 72, { dark: 0x171b22, roof: 0x10141a, accent: 0xffb020, h: 6.4 });
      addLandmark(0.34, 1, 13, (g) => {
        box(g, 2.0, 18, 2.0, -4.5, 9, 0, 0xc22e2a); box(g, 2.0, 18, 2.0, 4.5, 9, 0, 0xc22e2a);
        box(g, 16, 1.5, 2.6, 0, 17.6, 0, 0xd93832); box(g, 13, 1.1, 2.0, 0, 14.2, 0, 0xd93832);
        neonBar(g, 11.5, 0.22, 2.2, 0, 16.5, 0, 0x2ad8ff);
      });
      const lanTex = trackD(canvasTex(64, 64, (ctx, w, h) => { const gr = ctx.createRadialGradient(w/2,h/2,2,w/2,h/2,w/2); gr.addColorStop(0,'#fff3cc'); gr.addColorStop(0.4,'rgba(255,150,60,0.75)'); gr.addColorStop(1,'rgba(255,90,20,0)'); ctx.fillStyle=gr; ctx.fillRect(0,0,w,h); }));
      const lan = trackD(new THREE.SpriteMaterial({ map: lanTex, color: 0xffb060, transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending }));
      for (let i = 0; i < 26; i++) {
        const sp = new THREE.Sprite(lan); const ss = track.L * r2(); const pp = track.pointAt(ss, (r2() - 0.5) * (half + 30), {});
        sp.position.set(pp.x, (pp.y || 0) + 8 + r2() * 22, pp.z); sp.scale.setScalar(1.6 + r2() * 1.6); add(sp);
      }
    } else if (biome === 'harbor') {
      addCliffs([0x16212d, 0x1c2836, 0x111925], 40, 8, 28, 5, 14);
      addBridge(track.L * 0.16, 92, { color: 0x2ad8ff, cable: 0xbfeaff, h: 20 });
      addLandmark(0.44, 1, 22, (g) => {
        const ring = new THREE.Mesh(trackD(new THREE.TorusGeometry(13, 0.36, 8, 32)), trackD(new THREE.MeshBasicMaterial({ color: 0xff4fd8 }))); ring.position.set(0, 16, 0); g.add(ring);
        const ring2 = new THREE.Mesh(trackD(new THREE.TorusGeometry(9, 0.22, 6, 28)), trackD(new THREE.MeshBasicMaterial({ color: 0x2ad8ff }))); ring2.position.set(0, 16, 0); g.add(ring2);
        const spoke = new THREE.BufferGeometry(); const spArr = [];
        for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; spArr.push(0, 16, 0, Math.cos(a) * 13, 16 + Math.sin(a) * 13, 0); }
        spoke.setAttribute('position', new THREE.Float32BufferAttribute(spArr, 3)); trackD(spoke); const sl = new THREE.LineSegments(spoke, trackD(new THREE.LineBasicMaterial({ color: 0x9feaff }))); g.add(sl);
        box(g, 1.2, 16, 1.2, -5, 8, 0, 0x1e2836); box(g, 1.2, 16, 1.2, 5, 8, 0, 0x1e2836); box(g, 4, 0.8, 2, 0, 3.6, 0, 0x1e2836);
      });
      addLandmark(0.7, -1, 19, (g) => {
        box(g, 5.2, 22, 5.2, 0, 11, 0, 0xe8edf3); box(g, 6.2, 1.0, 6.2, 0, 22.6, 0, 0xff3a4c); box(g, 4.0, 2.2, 4.0, 0, 24.0, 0, 0x1c2636); neonBar(g, 0.7, 2.6, 0.7, 0, 25.8, 0, 0xffd23a);
      });
    } else if (biome === 'canyon') {
      addCliffs([0x9c4526, 0xb0552e, 0xc4673a, 0x7c3520], 110, 5, 22, 12, 32);
      const arch = new THREE.Mesh(trackD(new THREE.TorusGeometry(half + 3.4, 2.2, 6, 14, Math.PI)), trackD(new THREE.MeshLambertMaterial({ color: 0xa64a2a, flatShading: true })));
      { const p = track.pointAt(track.L * 0.54, 0, {}); const g = new THREE.Group(); g.position.set(p.x, yAt(track.L * 0.54) + 0.2, p.z); g.rotation.y = p.yaw; arch.position.y = 0; g.add(arch); add(g); }
      addLandmark(0.78, 1, 18, (g) => {
        box(g, 10, 26, 7, 0, 13, 0, 0x8a3f26, 0x2a0d05); box(g, 14, 3, 9, 0, 26.5, 0, 0xb0552e, 0x2a0d05); box(g, 3, 22, 0.4, 2, 14, 3.7, 0x8fd8ff);
      });
    } else if (biome === 'rain' || biome === 'metro') {
      if (biome === 'rain') {
        addCliffs([0x1c2230, 0x232a3a, 0x161b27], 40, 9, 28, 8, 20);
        addBridge(track.L * 0.12, 96, { color: 0xff3a4c, cable: 0xffd9de, h: 24 });
        addTunnel(track.L * 0.66, 96, { dark: 0x202634, roof: 0x151a24, accent: 0x2ad8ff, h: 6.8 });
        addLandmark(0.52, 1, 20, (g) => {
          box(g, 8, 54, 8, 0, 27, 0, 0x1b2234); box(g, 5.5, 16, 5.5, 0, 62, 0, 0x24304a); box(g, 1.2, 14, 1.2, 0, 77, 0, 0x9fb0c6); neonBar(g, 1.8, 1.8, 1.8, 0, 84.5, 0, 0xff3a4c); neonBar(g, 8.3, 0.3, 8.3, 0, 50, 0, 0x2ad8ff);
        });
      } else {
        addBridge(track.L * 0.24, 110, { color: 0x2ad8ff, cable: 0xc8f4ff, h: 26 });
        addTunnel(track.L * 0.7, 104, { dark: 0x1a2334, roof: 0x111826, accent: 0xff4fd8, h: 7.0 });
        addLandmark(0.5, -1, 22, (g) => {
          box(g, 9, 64, 9, 0, 32, 0, 0x162236); box(g, 6, 18, 6, 0, 73, 0, 0x1f3050); box(g, 1.4, 16, 1.4, 0, 90, 0, 0x9fb0c6); neonBar(g, 2.2, 2.2, 2.2, 0, 98.5, 0, 0x2ad8ff); neonBar(g, 9.4, 0.35, 9.4, 0, 60, 0, 0xff4fd8);
        });
      }
    } else if (biome === 'apexgp') {
      // v18: flat-shaded green rock blobs removed — replaced by the dense tree line + skyline
      const s0 = 46;
      for (let k = 0; k < 5; k++) {
        const p = track.pointAt(s0 + k * 26, -(half + 22), {});
        const g = new THREE.Group(); g.position.set(p.x, yAt(s0 + k * 26), p.z); g.rotation.y = p.yaw; add(g);
        box(g, 4.2, 9.5, 22, 0, 4.75, 0, 0xdfe6f0); box(g, 4.6, 1.1, 23, 0, 9.9, 0, 0x1a2232); box(g, 0.3, 2.0, 21, 2.2, 5.2, 0, 0xff3a4c);
      }
      addLandmark(0.34, 1, 17, (g) => {
        box(g, 10, 20, 8, 0, 10, 0, 0x1d2433); box(g, 12, 4, 6, 0, 21, 0, 0x0f141e); box(g, 8.5, 3.8, 0.4, 0, 21, 3.2, 0x102030); neonBar(g, 7.2, 2.5, 0.2, 0, 21, 3.5, 0x2ad8ff);
      });
      addLandmark(0.62, -1, 26, (g) => {
        const b = new THREE.Mesh(trackD(new THREE.SphereGeometry(1, 12, 8)), trackD(new THREE.MeshLambertMaterial({ color: 0xeef4fb, emissive: 0x22334a, emissiveIntensity: 0.4 }))); b.scale.set(11, 3.2, 3.4); b.position.set(0, 24, 0); g.add(b);
        box(g, 2.4, 1.4, 1.8, 0, 20.5, 0, 0x27364f); box(g, 7, 0.35, 0.35, 0, 25.4, 0, 0xff3a4c); neonBar(g, 1.2, 0.6, 0.2, 0, 20.6, 0.95, 0x2ad8ff);
      });
    } else if (biome === 'monaco') {
      // v18: dark diamond 'cliff' blobs removed — replaced by riviera facades, palms & far city ridge above
      addTunnel(track.L * 0.06, 76, { dark: 0x252b38, roof: 0x181d27, accent: 0xffd27a, h: 6.6 });
      addTunnel(track.L * 0.58, 72, { dark: 0x252b38, roof: 0x181d27, accent: 0xffd27a, h: 6.6 });
      addLandmark(0.4, 1, 25, (g) => {
        box(g, 7.5, 3.0, 24, 0, 1.5, 0, 0xf4f7fb); box(g, 5.8, 2.4, 15, 0, 4.1, -1.5, 0xe7edf5); box(g, 4.2, 2.0, 9, 0, 6.2, -2.6, 0xdbe3ee); box(g, 1.0, 6.5, 1.0, 0, 9.8, -4.2, 0xcbd5e2);
        neonBar(g, 5.6, 0.35, 13.5, 0, 4.6, -1.5, 0xffd27a); neonBar(g, 7.7, 0.28, 24.2, 0, 2.0, 0, 0x2ad8ff);
      });
      addLandmark(0.72, -1, 22, (g) => {
        box(g, 9, 16, 8, 0, 8, 0, 0xd9c3a0); box(g, 6, 8, 6, 0, 20, 0, 0xe7d5b8); box(g, 4, 5, 4, 0, 26.5, 0, 0xf0e1c8); neonBar(g, 9.2, 0.4, 8.2, 0, 18.2, 0, 0xffd27a);
      });
    } else if (biome === 'nord') {
      const s = track.L * 0.022; const p = track.pointAt(s, half + 34, {});
      const g = new THREE.Group(); g.position.set(p.x, (p.y || 0) - 2, p.z); add(g);
      box(g, 14, 18, 10, 0, 9, 0, 0x313a46, 0x080c10); box(g, 5, 26, 5, -6, 13, 0, 0x39434f, 0x080c10); box(g, 5, 30, 5, 6, 15, 0, 0x39434f, 0x080c10);
      const cone = new THREE.Mesh(trackD(new THREE.ConeGeometry(3.6, 6, 6)), trackD(new THREE.MeshLambertMaterial({ color: 0x222a34 }))); cone.position.set(-6, 28.5, 0); g.add(cone);
      const cone2 = cone.clone(); cone2.position.set(6, 33.5, 0); g.add(cone2);
      neonBar(g, 14.2, 0.35, 10.2, 0, 14, 0, 0xffb060);
    }
  })();

  // ============================================================================
  // v18 — REAL-WORLD BACKDROP SETPIECES (baked CC city / mountain dioramas, Draco ≤ 0.9 MB each)
  //   placed beyond the circuit as layered horizon scenery (fog-blended, async load — never blocks race start)
  // ============================================================================
  const bdDebug = [];
  (function addRealBackdrops() {
    const cfgAll = {
      touge: [
        // v18.5 — the tall mountain diorama fought the night-touge chase sightline (dark overhang above the road), so it moved to
        // CANYON; touge keeps only low night-city blocks tucked outside the corridor ring.
        { url: 'assets/models/env/bd_city_tokyo.glb?v=34', diam: 64, y: -1.2, tint: 0.55, emissive: 0xffd9a0, emissiveI: 0.5, spots: [{ angle: 1.6, dist: 1.45, scale: 1.0, rot: 0.2 }, { angle: 4.4, dist: 1.5, scale: 1.05, rot: 2.9 }] },
      ],
      canyon: [
        { url: 'assets/models/env/bd_touge_mountain.glb?v=34', diam: 300, y: -70, tint: 0.75, spots: [{ angle: 0.9, dist: 2.3, scale: 1.0, rot: 0.4 }, { angle: 3.5, dist: 2.4, scale: 1.1, rot: 2.6 }] },
      ],
      rain: [
        { url: 'assets/models/env/bd_city_seoul.glb?v=34', diam: 420, y: -8, tint: 0.5, emissive: 0x9ab8ff, emissiveI: 0.3, spots: [{ angle: 0.5, dist: 1.7, scale: 1.0, rot: 0.15 }, { angle: 3.6, dist: 1.8, scale: 1.1, rot: 2.6 }] },
        { url: 'assets/models/env/bd_city_tokyo.glb?v=34', diam: 150, y: -0.8, tint: 0.8, emissive: 0xffe2b0, emissiveI: 0.6, spots: [{ angle: 2.1, dist: 1.3, scale: 1.0, rot: 1.1 }, { angle: 5.15, dist: 1.34, scale: 1.05, rot: 3.4 }] },
        { url: 'assets/models/env/bd_overpass.glb?v=34', diam: 190, y: -3, tint: 0.45, spots: [{ angle: 4.2, dist: 1.45, scale: 1.0, rot: 0.6 }] },
      ],
      apexgp: [
        // v25 (#24403) — the old bd_overpass diorama (green highway-island scan, 76 m tall) hovered above the skyline like a
        // glitched dark-green striped ceiling sheet (IMG_1059). Removed — the procedural skyline ring + landmarks carry the horizon.
        { url: 'assets/models/env/bd_city_seoul.glb?v=34', diam: 560, y: -4, tint: 0.95, spots: [{ angle: 0.2, dist: 1.9, scale: 1.0, rot: 0.8 }, { angle: 3.2, dist: 1.9, scale: 1.08, rot: 2.2 }] },
      ],
      monaco: [
        { url: 'assets/models/env/bd_city_seoul.glb?v=34', diam: 480, y: -10, tint: 0.55, emissive: 0xffc07a, emissiveI: 0.35, spots: [{ angle: 1.1, dist: 1.7, scale: 1.0, rot: 0.5 }, { angle: 4.3, dist: 1.72, scale: 1.1, rot: 2.6 }] },
        { url: 'assets/models/env/bd_overpass.glb?v=34', diam: 240, y: -4, tint: 0.55, spots: [{ angle: 2.7, dist: 1.55, scale: 1.0, rot: 1.2 }] },
      ],
      // v19 — A→B COAST SPRINTS: the full drone photogrammetry diorama wraps the whole sprint (gentle Draco bake, zero crushed cliffs)
      coast: [ { url: 'assets/models/env/coast_tunnel.glb?v=34', diam: 460, y: -15, tint: 1.0, center: true, rot: 0.42, side: 1 } ],
      coast_rocks: [ { url: 'assets/models/env/coast_rocks.glb?v=34', diam: 460, y: -12, tint: 1.0, center: true, rot: 1.15, side: 1 } ],
    };
    const list = cfgAll[theme] || (isMetro ? cfgAll.rain : null);
    if (!list) return;
    let ccx = 0, ccz = 0, cn = 0;
    for (let i = 0; i < track.n; i += 6) { const q = track.at(i, 0, {}); ccx += q.x; ccz += q.z; cn++; }
    ccx /= Math.max(1, cn); ccz /= Math.max(1, cn);
    const trad = track.radius || 200;
    for (const cfg of list) {
      loadBackdropGlb(cfg.url).then((gltf) => {
        if (!gltf || !group.parent || !gltf.scene) return;
        const src = gltf.scene;
        src.updateMatrixWorld(true);
        let box; try { box = new THREE.Box3().setFromObject(src); } catch (e) { return; }
        const size = box.getSize(new THREE.Vector3()), ctr = box.getCenter(new THREE.Vector3());
        const span = Math.max(size.x, size.z) || 1;
        // apply look ONCE (clones share the same materials)
        src.traverse((o) => {
          if (!o.isMesh) return;
          o.frustumCulled = true;
          const ms = Array.isArray(o.material) ? o.material : [o.material];
          for (const m of ms) {
            if (!m) continue;
            if (m.color) m.color.multiplyScalar(cfg.tint == null ? 1 : cfg.tint);
            if (cfg.emissive != null && m.emissive) { m.emissive = new THREE.Color(cfg.emissive); m.emissiveIntensity = cfg.emissiveI || 0.3; }
            m.fog = true;
            if (m.isMeshStandardMaterial) { m.metalness = Math.min(m.metalness ?? 0, 0.15); m.roughness = Math.max(m.roughness ?? 1, 0.85); m.envMap = biomeEnv || null; m.envMapIntensity = 0.45; }
            m.needsUpdate = true;
          }
        });
        if (cfg.center) {
          // v20 (#22994) — the drone coastline scan is STRICTLY BESIDE the sprint course (never under/through the road!).
          // Clearance: diorama box edge stays >= trackHalfWidth + 26 m away from every point of the drivable spline.
          let tMinX = 1e9, tMaxX = -1e9, tMinZ = 1e9, tMaxZ = -1e9;
          for (let i = 0; i < track.n; i += 2) { const q = track.at(i, 0, {}); if (q.x < tMinX) tMinX = q.x; if (q.x > tMaxX) tMaxX = q.x; if (q.z < tMinZ) tMinZ = q.z; if (q.z > tMaxZ) tMaxZ = q.z; }
          const holder = new THREE.Group(); const pivot = new THREE.Group();
          src.position.set(-ctr.x, 0, -ctr.z);
          pivot.add(src); holder.add(pivot);
          holder.scale.setScalar(cfg.diam / Math.max(size.x, size.z));
          holder.rotation.y = cfg.rot || 0;
          const rad = (cfg.diam || 560) * 0.5;
          // conservative world-space AABB half-extent of the rotated diorama
          const hx = rad * (Math.abs(Math.cos(cfg.rot || 0)) + Math.abs(Math.sin(cfg.rot || 0))) * 0.72;
          const hz = hx;
          const margin = track.halfWidth + 26;
          const side = cfg.side || 1;
          const px = side > 0 ? tMaxX + margin + hx : tMinX - margin - hx;
          const pz = ccz + (cfg.zOff || 0);
          holder.position.set(px, cfg.y || 0, pz);
          holder.name = 'coastDiorama';
          group.add(holder);
          // v20 FIX: the estimate above can underestimate the real footprint (ships/islets poke past r) → measure the true
          // world AABB and push the diorama further aside so its box stays >= halfWidth + 16 m clear of the track bbox.
          try {
            holder.updateWorldMatrix(true, true);
            const wb = new THREE.Box3().setFromObject(holder);
            const need = side > 0 ? wb.min.x - (tMaxX + margin) : (tMinX - margin) - wb.max.x;
            if (need < 0) { holder.position.x += side > 0 ? -need : need; holder.updateWorldMatrix(true, true); }
            px = holder.position.x;
          } catch (e) {}
          bdDebug.push({ url: cfg.url, x: Math.round(px), z: Math.round(pz), diam: cfg.diam, center: true, clear: margin });
          if (typeof window !== 'undefined') window.__bdDebug = bdDebug;
          return;
        }
        let first = true;
        for (const sp of cfg.spots) {
          const obj = first ? src : src.clone(true); first = false;
          const holder = new THREE.Group();
          const pivot = new THREE.Group();
          obj.position.set(-ctr.x, -box.min.y, -ctr.z);
          pivot.add(obj);
          holder.add(pivot);
          const hs = (cfg.diam * (sp.scale || 1)) / span;
          holder.scale.setScalar(hs);
          // v18.3 — HARD GUARD: the nearest point of the backdrop must stay outside the track corridor ring (radius * 1.1),
          // so a diorama can never hang over the road or block the chase camera sightline
          const halfD = (cfg.diam * (sp.scale || 1)) * 0.5;
          const minDist = trad * 1.25 + halfD + 24;
          const distC = Math.max(trad * sp.dist, minDist);
          holder.position.set(ccx + Math.cos(sp.angle) * distC, cfg.y || 0, ccz + Math.sin(sp.angle) * distC);
          holder.rotation.y = sp.rot || 0;
          group.add(holder);
        }
        bdDebug.push(...cfg.spots.map((sp) => ({ url: cfg.url, x: Math.round(ccx + Math.cos(sp.angle) * trad * sp.dist), z: Math.round(ccz + Math.sin(sp.angle) * trad * sp.dist), diam: cfg.diam })));
        if (typeof window !== 'undefined') window.__bdDebug = bdDebug;
      }).catch(() => {});
    }
  })();

  // ============================================================================
  // v17 CORNER DIRECTION HOLOGRAM CHEVRON WALLS — translucent glowing cyan >>> chevrons scrolling toward the
  // turn direction, standing along the OUTSIDE guardrail of every sharp corner (all maps). Merged into 1 draw call.
  // ============================================================================
  const chevronAnims = [];
  (function addCornerHolograms() {
    const chTex = trackD(canvasTex(512, 128, (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      ctx.lineJoin = 'miter'; ctx.lineCap = 'butt';
      const layers = [['rgba(42,216,255,0.30)', 28, 36], ['rgba(110,236,255,0.85)', 14, 17], ['rgba(230,252,255,1)', 5, 5]];
      for (const [col, blur, lw] of layers) {
        ctx.strokeStyle = col; ctx.shadowColor = '#2ad8ff'; ctx.shadowBlur = blur; ctx.lineWidth = lw;
        for (let k = 0; k < 4; k++) {
          const cx = 64 + k * 128;
          ctx.beginPath(); ctx.moveTo(cx - 34, 20); ctx.lineTo(cx + 36, h / 2); ctx.lineTo(cx - 34, h - 20); ctx.stroke();
        }
      }
      ctx.shadowBlur = 0;
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(0.22, 'rgba(0,0,0,0.06)'); g.addColorStop(0.78, 'rgba(0,0,0,0.06)'); g.addColorStop(1, 'rgba(0,0,0,1)');
      ctx.globalCompositeOperation = 'destination-out'; ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
      ctx.globalCompositeOperation = 'source-over';
    }, { wrapS: THREE.RepeatWrapping, wrapT: THREE.ClampToEdgeWrapping, aniso: 4 }));
    const mat = trackD(new THREE.MeshBasicMaterial({ map: chTex, transparent: true, opacity: 0.92, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
    chevronAnims.push(chTex);
    const n = track.n;
    const thr = (rawTheme === 'rain' || rawTheme === 'metro') ? 0.0062 : rawTheme === 'nord' ? 0.0075 : 0.011;
    const runs = []; let cur = null;
    for (let i = 0; i < n; i++) {
      const k = track.kappa[i], ak = Math.abs(k);
      if (ak >= thr) {
        if (cur && Math.sign(cur.k) === Math.sign(k)) cur.end = i;
        else { if (cur) runs.push(cur); cur = { start: i, end: i, k }; }
      } else if (cur && i - cur.end > 6) { runs.push(cur); cur = null; }
    }
    if (cur) runs.push(cur);
    const pos = [], uv = [], idx = []; let v = 0; let corners = 0;
    const y0 = 0.42, y1 = 2.08, UVL = 4.6;
    const hasEy = !!track.elevY;
    for (const run of runs) {
      if (run.end - run.start < 6) continue;
      corners++;
      const side = run.k > 0 ? -1 : 1;         // outside of the corner (k > 0 = left turn -> outside is the right guardrail)
      const lat = side * (half + 1.98);
      const a = Math.max(0, run.start - 12), b = Math.min(n - 1, run.end + 2);
      for (let i = a; i < b; i++) {
        const i2 = track.sprint ? i + 1 : (i + 1) % n;
        const e0 = hasEy ? track.elevY[i] : 0, e1 = hasEy ? track.elevY[i2] : 0;
        const p1 = track.at(i, lat, {}), p2 = track.at(i2, lat, {});
        pos.push(p1.x, y0 + e0, p1.z, p1.x, y1 + e0, p1.z, p2.x, y0 + e1, p2.z, p2.x, y1 + e1, p2.z);
        const u0 = (i * DS) / UVL, u1 = ((i + 1) * DS) / UVL;
        uv.push(u0, 0, u0, 1, u1, 0, u1, 1);
        idx.push(v, v + 2, v + 3, v, v + 3, v + 1);
        v += 4;
      }
    }
    if (idx.length) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.setIndex(idx); g.computeVertexNormals();
      const mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false; mesh.renderOrder = 3; mesh.name = 'cornerHoloChevrons';
      add(mesh);
    }
    window.__chevronDbg = { corners, tris: idx.length / 3, threshold: thr, theme: rawTheme };
  })();

  // v19 — elevate every remaining flat Lambert prop (guardrails, curbs, shoulders, buildings, trees) to env-lit PBR
  try { upgradeWorldMaterials(group, biomeEnv); } catch (e) {}
  // v27 — AAA environment layer (interior-mapped glass towers / cliffs / truss grandstand / planar wet road reflection / clouds)
  let w27 = null;
  try {
    if ((rawTheme === 'rain' || rawTheme === 'touge' || rawTheme === 'apexgp') && !(typeof window !== 'undefined' && window.__apexNoW27)) {
      w27 = enhanceWorld27({ scene, group, track, theme: rawTheme, half, rnd, biomeEnv, renderer: opts.renderer, sunPos: sunPosV27, isRoadsideClear });
      w27.setQuality('high');
    }
  } catch (e) { w27 = null; }
  // ---------------- world API ----------------
  scene.add(group);
  const world = {
    mode, theme,
    group,
    getSunPos() { return sunDirV27; },
    getV27() { return w27 ? (w27.getDebug ? w27.getDebug() : w27.stats) : null; },
    setQuality(q) {
      gfxQ = q || 'high';
      if (rainGroup) rainGroup.mesh.visible = gfxQ !== 'low';
      if (waterTex) waterTex.anisotropy = gfxQ === 'high' ? 2 : 1;
      try { if (w27) w27.setQuality(gfxQ); } catch (e) {}
    },
    setGantry(n) {
      if (!gantryMats.length) return;
      for (let i = 0; i < 5; i++) {
        if (n === 6) { gantryMats[i].color.setHex(0x2aff6a); gantryGlows[i].material.color.setHex(0x2aff6a); gantryGlows[i].material.opacity = 0.85; }
        else if (i < n) { gantryMats[i].color.setHex(0xff2626); gantryGlows[i].material.color.setHex(0xff2222); gantryGlows[i].material.opacity = 0.85; }
        else { gantryMats[i].color.setHex(0x1d0f0f); gantryGlows[i].material.opacity = 0; }
      }
    },
    update(dt, elapsed, camPos) {
      if (waterTex) { waterTex.offset.x = (elapsed * 0.004) % 1; waterTex.offset.y = (elapsed * 0.006) % 1; }
      for (const ct of chevronAnims) ct.offset.x = (-elapsed * 0.9) % 1;   // v17: cyan chevrons scroll toward the turn direction
      if (rainGroup) {
        const pos = rainGroup.pos, n = rainGroup.N;
        const dy = dt * 34, dx = dt * 6;
        for (let i = 0; i < n; i++) {
          const o = i * 6;
          pos[o + 1] -= dy; pos[o + 4] -= dy; pos[o] -= dx; pos[o + 3] -= dx;
          if (pos[o + 4] < 0) { pos[o + 1] += 26; pos[o + 4] += 26; }
          if (pos[o] < -26) { pos[o] += 52; pos[o + 3] += 52; }
        }
        rainGroup.mesh.geometry.attributes.position.needsUpdate = true;
        if (camPos) { rainGroup.mesh.position.set(camPos.x, 0, camPos.z); }
      }
      try { if (w27) w27.update(dt, elapsed, camPos); } catch (e) {}
    },
    preRender(renderer2, camera2) {
      try { if (w27) w27.preRender(renderer2, camera2); } catch (e) {}
    },
    dispose() {
      try { if (w27) w27.dispose(); } catch (e) {}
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
      scene.environment = null;
      try { setModelEnvMap(getCarEnvMap()); } catch (e) {}
    },
  };
  return world;
}
