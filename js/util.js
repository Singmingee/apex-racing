// Shared math + canvas texture helpers
// v11 — iOS / iPadOS detection (iPadOS 13+ Safari reports desktop "MacIntel" UA with maxTouchPoints > 1)
export const IS_IOS = (typeof navigator !== 'undefined') && ((/iPad|iPhone|iPod/.test(navigator.userAgent || '') && !window.MSStream) || (navigator.platform === 'MacIntel' && (navigator.maxTouchPoints || 0) > 1));
export const IS_LOW_MEM = IS_IOS || (typeof navigator !== 'undefined' && (navigator.deviceMemory || 8) <= 4);

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smoothstep = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
// frame-rate independent damping
export const damp = (cur, target, lambda, dt) => lerp(cur, target, 1 - Math.exp(-lambda * dt));
export const wrapAngle = (a) => {
  a = (a + Math.PI) % (Math.PI * 2);
  if (a < 0) a += Math.PI * 2;
  return a - Math.PI;
};
export const wrapDelta = (d, len) => {
  d = d % len;
  if (d > len / 2) d -= len;
  if (d < -len / 2) d += len;
  return d;
};
export const mod = (a, n) => ((a % n) + n) % n;

export function fmtTime(t) {
  if (t == null || !isFinite(t) || t <= 0) return '0:00.000';
  const m = Math.floor(t / 60);
  const s = Math.floor(t % 60);
  const ms = Math.floor((t * 1000) % 1000);
  return `${m}:${String(s).padStart(2, '0')}.${String(ms).padStart(3, '0')}`;
}

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function makeCanvas(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  draw(ctx, w, h);
  return c;
}

// Radial soft sprite texture (white core -> transparent), tint with material color
export function parseRGBA(s, def) {
  const m = /rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)/.exec(String(s || ''));
  if (!m) return def || [255, 255, 255, 1];
  return [Number(m[1]), Number(m[2]), Number(m[3]), m[4] == null ? 1 : Number(m[4])];
}
// v23 (#bloom speckles) — ANALYTIC soft-glow painter. iPadOS Safari rasterises Canvas2D gradients with per-channel
// dithering; on dark backgrounds + additive blending that showed up as purple/orange speckle dots around bright sprites
// (start lights, tail lights, clouds). Computing the falloff per pixel into ImageData leaves zero dither.
export function paintRadialGlow(ctx, w, h, cx, cy, radius, stops) {
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  const s = stops.slice().sort((a, b) => a[0] - b[0]);
  const r2 = radius * radius;
  for (let y = 0; y < h; y++) {
    const dy = y + 0.5 - cy;
    for (let x = 0; x < w; x++) {
      const dx = x + 0.5 - cx;
      const q = (dx * dx + dy * dy) / r2;
      const i = (y * w + x) * 4;
      let r = 0, g = 0, b = 0, a = 0;
      if (q < 1) {
        const t = Math.sqrt(q);
        let k = 0;
        while (k < s.length - 2 && t > s[k + 1][0]) k++;
        const s0 = s[k], s1 = s[k + 1];
        const u = Math.min(1, Math.max(0, (t - s0[0]) / Math.max(1e-6, s1[0] - s0[0])));
        r = s0[1] + (s1[1] - s0[1]) * u; g = s0[2] + (s1[2] - s0[2]) * u; b = s0[3] + (s1[3] - s0[3]) * u; a = s0[4] + (s1[4] - s0[4]) * u;
      }
      const al = d[i + 3] / 255;
      const na = a + al * (1 - a);
      if (na > 0.0005) {
        d[i] = Math.round((r * a + d[i] * al * (1 - a)) / na);
        d[i + 1] = Math.round((g * a + d[i + 1] * al * (1 - a)) / na);
        d[i + 2] = Math.round((b * a + d[i + 2] * al * (1 - a)) / na);
        d[i + 3] = Math.round(na * 255);
      }
    }
  }
  ctx.putImageData(img, 0, 0);
}
// analytic radial glow canvas: [0] inner → midStop → [1] fully transparent (no Canvas2D gradient = no iOS dither speckle)
export function makeGlowCanvas(size = 128, inner = 'rgba(255,255,255,1)', mid = 'rgba(255,255,255,0.35)', midStop = 0.35) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  const a = parseRGBA(inner, [255, 255, 255, 1]);
  const b = parseRGBA(mid, [255, 255, 255, 0.35]);
  paintRadialGlow(ctx, size, size, size / 2, size / 2, size / 2, [
    [0, a[0], a[1], a[2], a[3]], [midStop, b[0], b[1], b[2], b[3]], [1, b[0], b[1], b[2], 0],
  ]);
  return c;
}
