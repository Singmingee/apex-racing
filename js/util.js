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
export function makeGlowCanvas(size = 128, inner = 'rgba(255,255,255,1)', mid = 'rgba(255,255,255,0.35)') {
  return makeCanvas(size, size, (ctx, w, h) => {
    const g = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    g.addColorStop(0, inner);
    g.addColorStop(0.35, mid);
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  });
}
