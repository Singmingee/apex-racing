// Procedural closed circuits built from turtle segments (straights + constant-radius arcs).
// Segment formats: ['S', length] | ['L', angleDeg, radius] | ['R', angleDeg, radius]
// World convention: forward(yaw) = (sin yaw, cos yaw) in (x, z); right(yaw) = (cos yaw, -sin yaw).
// kappa > 0 means the track turns RIGHT as you drive forward.
import { clamp, lerp, wrapAngle, wrapDelta, mod } from './util.js?v=6';

export const DS = 2.0;
const K_CURV = 3; // +-samples used for curvature (6 m baseline)

export const TRACK_DEFS = {
  drift: {
    id: 'drift',
    name: 'DRIFT',
    width: 10,
    laps: 3,
    drs: false,
    wallMargin: 0.25,
    segs: [
      ['S', 162.1], ['L', 90, 34], ['S', 70], ['L', 168, 13], ['S', 62], ['R', 168, 12], ['S', 66],
      ['R', 60, 26], ['L', 60, 24], ['L', 90, 30], ['S', 80], ['L', 66, 24], ['R', 66, 22], ['S', 74],
      ['L', 90, 30], ['S', 68], ['L', 166, 12.5], ['S', 62], ['R', 166, 13], ['S', 84.6], ['L', 90, 32],
    ],
  },
  f1: {
    id: 'f1',
    name: 'F1',
    width: 14,
    laps: 3,
    drs: true,
    wallMargin: 3.5,
    segs: [
      ['S', 478.7], ['L', 90, 34], ['S', 70], ['R', 55, 36], ['S', 55], ['L', 55, 36], ['S', 90],
      ['L', 95, 62], ['S', 130], ['R', 90, 44], ['S', 48], ['L', 85, 50], ['L', 60, 28], ['S', 28],
      ['R', 60, 28], ['S', 80], ['L', 90, 48], ['S', 227.2], ['R', 95, 38], ['S', 42], ['L', 60, 30],
      ['S', 38], ['L', 125, 40],
    ],
  },
  street: {
    id: 'street',
    name: 'STREET',
    width: 12,
    laps: 3,
    drs: false,
    wallMargin: 0.35,
    segs: [
      ['S', 241.5], ['L', 80, 34], ['S', 80], ['R', 55, 30], ['S', 50], ['L', 65, 30], ['S', 66],
      ['L', 70, 30], ['S', 56], ['R', 55, 28], ['S', 44], ['L', 75, 40], ['S', 54], ['L', 85, 36],
      ['S', 54], ['R', 60, 30], ['S', 54], ['L', 65, 30], ['S', 66], ['R', 75, 32], ['S', 38],
      ['L', 70, 26], ['S', 54.1], ['L', 95, 34],
    ],
  },
};

export function buildTrack(def) {
  const STEP = 0.5;
  // ---- dense sampling of turtle path ----
  let pts = [];
  let h = 0, px = 0, pz = 0;
  for (const s of def.segs) {
    const hr = (h * Math.PI) / 180;
    if (s[0] === 'S') {
      const L = s[1];
      const n = Math.max(1, Math.round(L / STEP));
      for (let k = 0; k < n; k++) {
        const t = (k * L) / n;
        pts.push([px + Math.cos(hr) * t, pz + Math.sin(hr) * t]);
      }
      px += Math.cos(hr) * L; pz += Math.sin(hr) * L;
    } else {
      const turn = s[0] === 'L' ? 1 : -1;
      const ang = s[1], R = s[2];
      const A = ((ang * Math.PI) / 180) * turn;
      // center = pos + leftNormal * R * turn
      const cx = px + -Math.sin(hr) * R * turn;
      const cz = pz + Math.cos(hr) * R * turn;
      const vx = px - cx, vz = pz - cz;
      const n = Math.max(1, Math.round((((ang * Math.PI) / 180) * R) / STEP));
      for (let k = 0; k < n; k++) {
        const a = (A * k) / n;
        pts.push([cx + vx * Math.cos(a) - vz * Math.sin(a), cz + vx * Math.sin(a) + vz * Math.cos(a)]);
      }
      const a = A;
      px = cx + vx * Math.cos(a) - vz * Math.sin(a);
      pz = cz + vx * Math.sin(a) + vz * Math.cos(a);
      h += ang * turn;
    }
  }
  // ---- resample to uniform DS ----
  const m = pts.length;
  const cum = new Float64Array(m);
  let total = 0;
  for (let i = 0; i < m; i++) {
    const a = pts[i], b = pts[(i + 1) % m];
    total += Math.hypot(b[0] - a[0], b[1] - a[1]);
    cum[i] = total;
  }
  const n = Math.round(total / DS);
  const rx = new Float64Array(n), rz = new Float64Array(n);
  let j = 0;
  for (let k = 0; k < n; k++) {
    const target = (total * k) / n;
    while (j < m - 2 && cum[j] < target) j++;
    const a = pts[j], b = pts[(j + 1) % m];
    const s0 = j > 0 ? cum[j - 1] : 0;
    const t = (target - s0) / Math.max(cum[j] - s0, 1e-6);
    rx[k] = a[0] + (b[0] - a[0]) * t;
    rz[k] = a[1] + (b[1] - a[1]) * t;
  }
  const L = n * DS;

  // ---- yaw (game convention) and curvature ----
  let yaw = new Float32Array(n);
  let kappa = new Float32Array(n);
  const computeYawKappa = () => {
    for (let i = 0; i < n; i++) {
      const a = (i - 1 + n) % n, b = (i + 1) % n;
      yaw[i] = Math.atan2(rx[b] - rx[a], rz[b] - rz[a]);
    }
    for (let i = 0; i < n; i++) {
      kappa[i] = wrapAngle(yaw[(i + K_CURV) % n] - yaw[(i - K_CURV + n) % n]) / (2 * K_CURV * DS);
    }
  };
  computeYawKappa();

  // ---- longest straight (circular run of |kappa| < 1/140) ----
  const good = new Uint8Array(n);
  for (let i = 0; i < n; i++) good[i] = Math.abs(kappa[i]) < 1 / 140 ? 1 : 0;
  let runStart = 0, runLen = 0;
  {
    let anchor = 0;
    for (let i = 0; i < n; i++) if (!good[i]) { anchor = i; break; }
    let run = 0, rs = 0;
    for (let d = 1; d <= n; d++) {
      const idx = (anchor + d) % n;
      if (good[idx]) {
        if (run === 0) rs = idx;
        run++;
        if (run > runLen) { runLen = run; runStart = rs; }
      } else run = 0;
    }
  }
  // Finish line ~20m after the straight starts so the full straight follows the line
  const startIdx = (runStart + Math.min(10, Math.max(0, runLen - 20))) % n;
  const straightAheadM = Math.max(0, (runLen - 10)) * DS;

  // rotate arrays so index 0 == finish line
  const rot = (arr) => {
    const out = new Float32Array(n);
    for (let i = 0; i < n; i++) out[i] = arr[(startIdx + i) % n];
    return out;
  };
  const x = rot(rx), z = rot(rz);
  yaw = rot(yaw); kappa = rot(kappa);

  // center the world around the origin
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (let i = 0; i < n; i++) {
    if (x[i] < minX) minX = x[i]; if (x[i] > maxX) maxX = x[i];
    if (z[i] < minZ) minZ = z[i]; if (z[i] > maxZ) maxZ = z[i];
  }
  const ox = (minX + maxX) / 2, oz = (minZ + maxZ) / 2;
  for (let i = 0; i < n; i++) { x[i] -= ox; z[i] -= oz; }
  minX -= ox; maxX -= ox; minZ -= oz; maxZ -= oz;
  let radius = 0;
  for (let i = 0; i < n; i++) radius = Math.max(radius, Math.hypot(x[i], z[i]));

  const halfWidth = def.width / 2;
  const drsZone = def.drs ? { s0: 70, s1: Math.max(120, Math.min(L * 0.5, straightAheadM - 30)) } : null;

  const track = {
    def, id: def.id, n, ds: DS, L, x, z, yaw, kappa, halfWidth, width: def.width,
    wallMargin: def.wallMargin ?? 0.6,
    straightLen: runLen * DS, straightAheadM, drsZone,
    bounds: { minX, maxX, minZ, maxZ }, radius,
    rightX: new Float32Array(n), rightZ: new Float32Array(n),
    tanX: new Float32Array(n), tanZ: new Float32Array(n),
  };
  for (let i = 0; i < n; i++) {
    track.rightX[i] = Math.cos(yaw[i]); track.rightZ[i] = -Math.sin(yaw[i]);
    track.tanX[i] = Math.sin(yaw[i]); track.tanZ[i] = Math.cos(yaw[i]);
  }

  track.at = function (i, lat, out) {
    i = ((i % n) + n) % n;
    out = out || {};
    out.x = x[i] + track.rightX[i] * lat;
    out.z = z[i] + track.rightZ[i] * lat;
    out.yaw = yaw[i]; out.kappa = kappa[i];
    out.tx = track.tanX[i]; out.tz = track.tanZ[i];
    out.rx = track.rightX[i]; out.rz = track.rightZ[i];
    return out;
  };

  track.pointAt = function (s, lat, out) {
    out = out || {};
    const f = mod(s / DS, n);
    const i0 = Math.floor(f) % n, i1 = (i0 + 1) % n;
    const t = f - Math.floor(f);
    const cx = lerp(x[i0], x[i1], t), cz = lerp(z[i0], z[i1], t);
    const yw = yaw[i0] + wrapAngle(yaw[i1] - yaw[i0]) * t;
    const kp = lerp(kappa[i0], kappa[i1], t);
    const rx_ = Math.cos(yw), rz_ = -Math.sin(yw);
    out.x = cx + rx_ * lat; out.z = cz + rz_ * lat;
    out.yaw = yw; out.kappa = kp;
    out.tx = Math.sin(yw); out.tz = Math.cos(yw);
    out.rx = rx_; out.rz = rz_;
    return out;
  };

  track.nearest = function (px_, pz_, hint, win, out) {
    out = out || {};
    let best = 0, bestD = Infinity;
    if (hint == null) {
      for (let i = 0; i < n; i++) {
        const dx = px_ - x[i], dz = pz_ - z[i];
        const d = dx * dx + dz * dz;
        if (d < bestD) { bestD = d; best = i; }
      }
    } else {
      win = win == null ? 30 : win;
      for (let k = -win; k <= win; k++) {
        const i = ((hint + k) % n + n) % n;
        const dx = px_ - x[i], dz = pz_ - z[i];
        const d = dx * dx + dz * dz;
        if (d < bestD) { bestD = d; best = i; }
      }
    }
    const dx = px_ - x[best], dz = pz_ - z[best];
    const sAlong = best * DS + dx * track.tanX[best] + dz * track.tanZ[best];
    out.idx = best;
    out.s = mod(sAlong, L);
    out.lat = dx * track.rightX[best] + dz * track.rightZ[best];
    out.dist2 = bestD;
    return out;
  };

  track.inDrs = function (s) {
    if (!drsZone) return false;
    s = mod(s, L);
    return s >= drsZone.s0 && s <= drsZone.s1;
  };

  // AI speed profile: corner speed from lateral accel + backward braking pass
  track.speedProfile = function (aLat, brakeDecel, vmax) {
    const v = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const k = Math.max(Math.abs(kappa[i]), 1e-4);
      v[i] = Math.min(vmax, Math.sqrt(aLat / k));
    }
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 2 * n - 1; i >= 0; i--) {
        const c = i % n, nx = (c + 1) % n;
        const lim = Math.sqrt(v[nx] * v[nx] + 2 * brakeDecel * DS);
        if (v[c] > lim) v[c] = lim;
      }
    }
    return v;
  };

  // Next upcoming corner (for HUD corner warning)
  track.findNextCorner = function (s, minAbsK = 1 / 75) {
    const i0 = Math.floor(mod(s / DS, n));
    for (let k = 0; k < 90; k++) {
      const i = (i0 + k) % n;
      if (Math.abs(kappa[i]) >= minAbsK && Math.abs(kappa[(i + 2) % n]) >= minAbsK) {
        let peakI = i, peakK = kappa[i];
        for (let j = 0; j < 36; j++) {
          const ii = (i + j) % n;
          if (Math.abs(kappa[ii]) > Math.abs(peakK)) { peakK = kappa[ii]; peakI = ii; }
        }
        return {
          dist: k * DS,
          // kappa > 0 turns yaw toward car-local +x, which is the driver's LEFT on screen
          dir: peakK > 0 ? 'L' : 'R',
          hairpin: Math.abs(peakK) >= 1 / 19,
          kappa: peakK,
        };
      }
    }
    return null;
  };

  return track;
}

export { wrapDelta };
