// Procedural closed circuits built from turtle segments (straights + constant-radius arcs).
// Segment formats: ['S', length] | ['L', angleDeg, radius] | ['R', angleDeg, radius]
// World convention: forward(yaw) = (sin yaw, cos yaw) in (x, z); right(yaw) = (cos yaw, -sin yaw).
// kappa > 0 means the track turns RIGHT as you drive forward.
// v11: Nürburgring Nordschleife (real OSM centreline + elevation), vertical city Expressway A→B SPRINT map,
//      and generic elevation profile support (track.elevY / track.elevAt(s)).
import { clamp, lerp, wrapAngle, wrapDelta, mod } from './util.js?v=26';
import { NORD_DATA } from './norddata.js?v=26';
import { ROADMAP_DATA } from './roadmaps.js?v=26';

export const DS = 2.0;
const K_CURV = 3; // +-samples used for curvature (6 m baseline)

// ---------------------------------------------------------------------------
// v9 — six dynamic map themes.
//   DRIFT / STREET maps (ramps = air time!):  touge · harbor · canyon · rain
//   F1 circuits:                               apexgp · monaco
// v11 additions:
//   nord  — real 20.7 km Nürburgring Nordschleife (ODbL centreline + EU-DEM elevation, 1-lap flagship circuit)
//   metro — SKYLINE EXPRESS (vertical city, elevated expressway, A→B SPRINT point-to-point)
// Each map: its own closed turtle layout, weather / time-of-day theme and ramp list.
// ramps: { at: fraction of the longest straight (0..1), lat, len, width, height }
// elev: optional elevation control points [[sFraction 0..1, heightM], ...] (smooth cosine blend)
// sprint: true → open A→B course (NO lap looping; finish at s = L)
// ---------------------------------------------------------------------------
export const TRACK_DEFS = {
  // 1) NIGHT TOUGE — night mountain pass (legacy DRIFT circuit) with 3 ramps
  touge: {
    id: 'touge',
    name: 'NIGHT TOUGE',
    theme: 'touge',
    width: 11.4, laps: 3, drs: false, wallMargin: 0.25,
    ramps: [
      { at: 0.27, lat: -1.9, len: 9, width: 2.9, height: 1.15 },
      { at: 0.55, lat: 1.9, len: 9, width: 2.9, height: 1.2 },
      { at: 0.83, lat: 0.0, len: 10, width: 3.4, height: 1.3, barrel: true },
    ],
    segs: [
      ['S', 162.1], ['L', 90, 34], ['S', 70], ['L', 168, 13], ['S', 62], ['R', 168, 12], ['S', 66],
      ['R', 60, 26], ['L', 60, 24], ['L', 90, 30], ['S', 80], ['L', 66, 24], ['R', 66, 22], ['S', 74],
      ['L', 90, 30], ['S', 68], ['L', 166, 12.5], ['S', 62], ['R', 166, 13], ['S', 84.6], ['L', 90, 32],
    ],
  },
  // 2) NEON HARBOR — night container port dock, cyan / pink neon gates + 3 ramps
  harbor: {
    id: 'harbor',
    name: 'NEON HARBOR',
    theme: 'harbor',
    width: 13.4, laps: 3, drs: false, wallMargin: 0.3,
    ramps: [
      { at: 0.24, lat: 2.1, len: 10, width: 3.0, height: 1.22 },
      { at: 0.52, lat: -2.1, len: 10, width: 3.0, height: 1.24 },
      { at: 0.8, lat: 0.0, len: 10, width: 3.5, height: 1.32, barrel: true },
    ],
    segs: [
      ['S', 161.6], ['L', 90, 32], ['S', 78.2], ['R', 45, 42], ['S', 105.5], ['L', 90, 24], ['S', 70.9], ['L', 60, 30],
      ['S', 111.7], ['L', 60, 30], ['S', 81.3], ['R', 60, 30], ['S', 86.9], ['R', 45, 36], ['S', 112.0], ['R', 60, 30],
      ['S', 38.1], ['L', 90, 20], ['S', 113.7], ['L', 90, 28], ['S', 74.2], ['L', 45, 42], ['S', 188.7], ['L', 45, 42], ['S', 179.4],
    ],
  },
  // 3) SUNSET CANYON — red rock canyon at dusk, long sweeping bends + 3 big jumps
  canyon: {
    id: 'canyon',
    name: 'SUNSET CANYON',
    theme: 'canyon',
    width: 12.6, laps: 3, drs: false, wallMargin: 0.3,
    // v11 verticality: long rolling ridges through the canyon
    elev: [[0, 0], [0.18, 14], [0.36, 5], [0.55, 22], [0.74, 9], [0.9, 17], [1, 0]],
    ramps: [
      { at: 0.26, lat: -1.9, len: 11, width: 3.1, height: 1.42 },
      { at: 0.55, lat: 1.9, len: 11, width: 3.5, height: 1.46, barrel: true },
      { at: 0.83, lat: 0.0, len: 12, width: 3.3, height: 1.48 },
    ],
    segs: [
      ['S', 196.4], ['L', 60, 30], ['S', 62.7], ['L', 50, 44], ['S', 67.1], ['L', 40, 55], ['S', 118.9], ['L', 40, 65],
      ['S', 116.8], ['L', 50, 60], ['S', 74.8], ['L', 60, 42], ['S', 101.9], ['L', 60, 42], ['S', 43.5],
    ],
  },
  // 4) DOWNTOWN RAIN — rainy city, wet road, skyline + tunnel arches + 3 ramps (v11: rolling overpass grades)
  rain: {
    id: 'rain',
    name: 'DOWNTOWN RAIN',
    theme: 'rain',
    width: 13.4, laps: 3, drs: false, wallMargin: 0.35,
    elev: [[0, 0], [0.14, 9], [0.3, 4], [0.46, 14], [0.62, 7], [0.8, 12], [1, 0]],
    ramps: [
      { at: 0.24, lat: 2.2, len: 10, width: 3.0, height: 1.2 },
      { at: 0.52, lat: -2.2, len: 10, width: 3.5, height: 1.3, barrel: true },
      { at: 0.8, lat: 0.0, len: 10, width: 3.2, height: 1.24 },
    ],
    segs: [
      ['S', 241.5], ['L', 80, 34], ['S', 80], ['R', 55, 30], ['S', 50], ['L', 65, 30], ['S', 66],
      ['L', 70, 30], ['S', 56], ['R', 55, 28], ['S', 44], ['L', 75, 40], ['S', 54], ['L', 85, 36],
      ['S', 54], ['R', 60, 30], ['S', 54], ['L', 65, 30], ['S', 66], ['R', 75, 32], ['S', 38],
      ['L', 70, 26], ['S', 54.1], ['L', 95, 34],
    ],
  },
  // 5) APEX GRAND PRIX — high-speed F1 circuit with DRS zone (legacy F1 layout)
  apexgp: {
    id: 'apexgp',
    name: 'APEX GRAND PRIX',
    theme: 'apexgp',
    width: 14, laps: 3, drs: true, wallMargin: 3.5,
    segs: [
      ['S', 478.7], ['L', 90, 34], ['S', 70], ['R', 55, 36], ['S', 55], ['L', 55, 36], ['S', 90],
      ['L', 95, 62], ['S', 130], ['R', 90, 44], ['S', 48], ['L', 85, 50], ['L', 60, 28], ['S', 28],
      ['R', 60, 28], ['S', 80], ['L', 90, 48], ['S', 227.2], ['R', 95, 38], ['S', 42], ['L', 60, 30],
      ['S', 38], ['L', 125, 40],
    ],
  },
  // 6) MONACO HARBOR GP — tight coastal harbour street circuit, barriers close to the road
  monaco: {
    id: 'monaco',
    name: 'MONACO HARBOR GP',
    theme: 'monaco',
    width: 12.2, laps: 3, drs: false, wallMargin: 0.7,
    segs: [
      ['S', 117.1], ['L', 90, 24], ['S', 91.8], ['R', 90, 20], ['S', 60.5], ['L', 90, 20], ['S', 54.3], ['L', 90, 20],
      ['S', 114.2], ['R', 90, 32], ['S', 45.2], ['L', 90, 32], ['S', 117.1], ['L', 90, 24], ['S', 65.0], ['L', 90, 20],
      ['S', 90.3], ['R', 90, 24], ['S', 44.9], ['R', 90, 32], ['S', 119.2], ['L', 90, 24], ['S', 77.4], ['L', 90, 28], ['S', 110.7],
    ],
  },
  // 7) v11 flagship — NÜRBURGRING NORDSCHLEIFE (real centreline + 290 m elevation drop, 20.7 km, 1 lap)
  nord: {
    id: 'nord',
    name: 'NORDSCHLEIFE',
    theme: 'nord',
    width: 8.9, laps: 1, drs: true, wallMargin: 1.35,
    ramp: [], ramps: [],
    nord: true,
    credit: 'Centreline © OpenStreetMap contributors (ODbL) · Elevation Copernicus EU-DEM · Mesh by Mr.xu (CC BY-SA 4.0)',
  },
  // 8) v11 vertical city — SKYLINE EXPRESS, elevated expressway A→B SPRINT (no lap looping!)
  metro: {
    id: 'metro',
    name: 'SKYLINE EXPRESS',
    theme: 'metro',
    width: 13.5, laps: 1, drs: false, wallMargin: 0.85, sprint: true, vertical: true,
    elev: [[0, 0], [0.08, 4], [0.2, 24], [0.32, 20], [0.44, 34], [0.56, 30], [0.68, 14], [0.78, 22], [0.9, 6], [1, 0]],
    ramps: [
      { at: 0.36, lat: -2.4, len: 11, width: 3.1, height: 1.32 },
      { at: 0.62, lat: 2.4, len: 11, width: 3.6, height: 1.38, barrel: true },
      { at: 0.86, lat: 0.0, len: 11, width: 3.3, height: 1.36 },
    ],
    segs: [
      ['S', 190], ['L', 22, 90], ['S', 170], ['R', 35, 70], ['S', 150], ['L', 14, 110], ['S', 210],
      ['R', 30, 80], ['S', 170], ['L', 26, 75], ['S', 140], ['R', 18, 95], ['S', 180],
      ['L', 24, 85], ['S', 130], ['R', 12, 120], ['S', 200],
    ],
  },
  // 9) v19 COAST TUNNEL SPRINT — A→B point-to-point sprint through the CC BY 4.0 drone scan (tunnel → coastline vista)
  coast: {
    id: 'coast', name: 'COAST TUNNEL SPRINT', theme: 'coast',
    width: 12.6, laps: 1, drs: false, wallMargin: 0.85, sprint: true,
    elev: [[0, 2], [0.14, 8], [0.3, 14], [0.46, 10], [0.62, 16], [0.78, 8], [0.9, 3], [1, 0]],
    segs: [
      ['S', 150], ['R', 55, 62], ['S', 90], ['L', 95, 54], ['S', 120], ['R', 75, 48], ['S', 80],
      ['L', 60, 66], ['S', 150], ['R', 88, 52], ['S', 60], ['L', 70, 58], ['S', 140], ['R', 40, 80], ['S', 120],
      ['L', 75, 60], ['S', 140], ['R', 95, 50], ['S', 110], ['L', 65, 68], ['S', 130], ['R', 55, 76], ['S', 150], ['L', 85, 56], ['S', 120],
    ],
  },
  // 10) v19 COAST ROCKS SPRINT — A→B cliffside ocean-road sprint over sweeping S-bends
  coast_rocks: {
    id: 'coast_rocks', name: 'COAST ROCKS SPRINT', theme: 'coast_rocks',
    width: 12.2, laps: 1, drs: false, wallMargin: 0.9, sprint: true,
    elev: [[0, 3], [0.14, 10], [0.3, 17], [0.45, 12], [0.6, 20], [0.74, 13], [0.88, 6], [1, 0]],
    segs: [
      ['S', 160], ['L', 70, 55], ['S', 100], ['R', 110, 46], ['S', 90], ['L', 80, 50], ['S', 120],
      ['R', 60, 70], ['S', 140], ['L', 95, 52], ['S', 70], ['R', 75, 58], ['S', 130], ['L', 45, 85], ['S', 110],
      ['R', 75, 54], ['S', 150], ['L', 110, 48], ['S', 100], ['R', 70, 64], ['S', 140], ['L', 60, 72], ['S', 130],
    ],
  },  // 11) v21 REAL-GLB ROAD MAP — TOUGE PASS SPRINT: centreline spline baked from the actual road mesh of the
  //     CC BY 4.0 mountain-pass photogrammetry scan (mountain_road_touge.glb). Cars drive directly on the scanned asphalt.
  touge_pass: {
    id: 'touge_pass', name: 'TOUGE PASS SPRINT', theme: 'touge_pass',
    roadmap: 'touge_pass', route: 'full',
    width: 12.0, laps: 1, drs: false, wallMargin: 0.35, sprint: true, ramps: [],
  },
  // 12) v21 REAL-GLB ROAD MAP — COAST CLIFF SPRINT: the real cliffside coastal road from the CC BY 4.0 coast scan.
  coast_cliff: {
    id: 'coast_cliff', name: 'COAST CLIFF SPRINT', theme: 'coast_cliff',
    roadmap: 'coast_cliff', route: 'full',
    width: 12.8, laps: 1, drs: false, wallMargin: 0.35, sprint: true, ramps: [],
  },
  // 13) v23 REAL-GLB GAME TRACKS — centreline + height baked from the road meshes of the downloaded game-track GLBs.
  //     Cars drive directly on the modelled road surface (no procedural ribbon is drawn over these maps).
  desert: {
    id: 'desert', name: 'DESERT CIRCUIT', theme: 'desert',
    roadmap: 'desert', route: 'full',
    width: 16.0, laps: 3, drs: false, wallMargin: 0.4, closed: true, ramps: [],
  },
  racetrack: {
    id: 'racetrack', name: 'GRAND PRIX RACEWAY', theme: 'racetrack',
    roadmap: 'racetrack', route: 'full',
    width: 16.0, laps: 3, drs: false, wallMargin: 0.35, closed: true, ramps: [],
  },
  city: {
    id: 'city', name: 'CITY OVERPASS', theme: 'city',
    roadmap: 'city', route: 'full',
    // v25 (#24484) — measured the paved right carriageway (Two_Lane 6.0 m) + paved side strip (Asphalt_Side ≈3 m):
    // 7.6 m lane centred 1.0 m left of the old v24 line (roadmaps.js route shifted) → genuinely 2-abreast, clamped inside
    // the concrete median (-4.0) and the outer shoulder edge (+4.5).
    width: 7.6, laps: 2, drs: false, wallMargin: 0.15, closed: true, ramps: [],
  },
  cherry: {
    id: 'cherry', name: 'CHERRY MOUNTAIN', theme: 'cherry',
    roadmap: 'cherry', route: 'full',
    width: 12.4, laps: 1, drs: false, wallMargin: 0.35, sprint: true, ramps: [],
  },
};

// legacy aliases so old references keep resolving to the v9 default map of each category
export const DEFAULT_MAP = { drift: 'touge', street: 'rain', f1: 'apexgp' };

function decodeNord(def) {
  const D = NORD_DATA;
  const n = D.n;
  const raw = (b64) => {
    const bin = atob(b64);
    const out = new Int16Array(n);
    for (let i = 0; i < n; i++) out[i] = (bin.charCodeAt(i * 2) | (bin.charCodeAt(i * 2 + 1) << 8)) << 16 >> 16;
    return out;
  };
  const xi = raw(D.x), zi = raw(D.z), yi = raw(D.y), yawi = raw(D.yaw);
  const x = new Float32Array(n), z = new Float32Array(n), elev = new Float32Array(n), yaw = new Float32Array(n);
  const sc = D.scale;
  for (let i = 0; i < n; i++) {
    x[i] = xi[i] / sc; z[i] = zi[i] / sc; elev[i] = D.yMin + yi[i] / sc; yaw[i] = yawi[i] * (Math.PI / 32767);
  }
  return { x, z, yaw, elev, n, L: D.L, ds: D.ds };
}

export function buildTrack(def) {
  if (def && def.nord) return buildNordTrack(def);
  if (def && def.roadmap) return buildRoadTrack(def);
  const STEP = 0.5;
  const sprint = !!def.sprint;
  const RUNOFF_M = 100;   // v25 (#25016) — A→B run-off: real drivable road appended past the 100 % finish line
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
  if (sprint) {
    const hr = (h * Math.PI) / 180;
    const n = Math.max(1, Math.round(DS / STEP));
    for (let k = 0; k <= n; k++) pts.push([px + Math.cos(hr) * (k * DS / n), pz + Math.sin(hr) * (k * DS / n)]);
    // v25 (#25016) — extend the open course ~100 m straight past the finish line (road / barriers / lamps keep going)
    // so crossing 100 % never faces a black void or an end-wall; the race still ends at finishS = L - RUNOFF_M.
    const nr = Math.round(RUNOFF_M / STEP);
    for (let k = 1; k <= nr; k++) pts.push([px + Math.cos(hr) * (DS + (k * RUNOFF_M) / nr), pz + Math.sin(hr) * (DS + (k * RUNOFF_M) / nr)]);
  }
  // ---- resample to uniform DS ----
  const m = pts.length;
  const cum = new Float64Array(m + (sprint ? 0 : 1));
  let total = 0;
  for (let i = 0; i < m; i++) {
    const a = pts[i], b = pts[sprint ? Math.min(m - 1, i + 1) : (i + 1) % m];
    if (!sprint && i === m - 1) total += Math.hypot(b[0] - a[0], b[1] - a[1]);
    else if (i < m - 1) total += Math.hypot(b[0] - a[0], b[1] - a[1]);
    cum[i] = total;
  }
  const n = Math.max(8, Math.round(total / DS));
  const rx = new Float32Array(n), rz = new Float32Array(n);
  let j = 0;
  for (let k = 0; k < n; k++) {
    const target = (total * k) / n;
    while (j < m - 2 && cum[j] < target) j++;
    const a = pts[j], b = pts[Math.min(m - 1, j + 1)];
    const s0 = j > 0 ? cum[j - 1] : 0;
    const t = clamp((target - s0) / Math.max(cum[j] - s0, 1e-6), 0, 1);
    rx[k] = a[0] + (b[0] - a[0]) * t;
    rz[k] = a[1] + (b[1] - a[1]) * t;
  }
  // open sprint: append the final point so the full length is drivable
  if (sprint) { const last = pts[m - 1]; rx[n - 1] = last[0]; rz[n - 1] = last[1]; }
  const L = n * DS;
  const sprFinishS = sprint ? Math.max(DS * 4, L - RUNOFF_M) : null;   // race finish line = 100 % of the real course (before the run-off)
  const Lc = sprFinishS || L;   // course length used for gameplay placement (ramps etc.)

  // ---- yaw (game convention) and curvature ----
  let yaw = new Float32Array(n);
  let kappa = new Float32Array(n);
  const idxOf = (i) => sprint ? clamp(i, 0, n - 1) : ((i % n) + n) % n;
  for (let i = 0; i < n; i++) {
    const a = idxOf(i - 1), b = idxOf(i + 1);
    yaw[i] = Math.atan2(rx[b] - rx[a], rz[b] - rz[a]);
  }
  for (let i = 0; i < n; i++) {
    const a = idxOf(i - K_CURV), b = idxOf(i + K_CURV);
    const span = Math.max(1, b - a) * DS;
    kappa[i] = wrapAngle(yaw[b] - yaw[a]) / span;
  }

  // ---- longest straight (circular run of |kappa| < 1/140) ----
  const good = new Uint8Array(n);
  for (let i = 0; i < n; i++) good[i] = Math.abs(kappa[i]) < 1 / 140 ? 1 : 0;
  let runStart = 0, runLen = 0;
  if (sprint) {
    let anchor = 0;
    for (let i = 0; i < n; i++) if (!good[i]) { anchor = i; break; }
    let run = 0, rs = 0;
    for (let d = 1; d <= n; d++) {
      const idx = Math.min(n - 1, anchor + d);
      if (good[idx]) { if (run === 0) rs = idx; run++; if (run > runLen) { runLen = run; runStart = rs; } }
      else run = 0;
      if (idx >= n - 1) break;
    }
  } else {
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
  // Finish line ~20m after the straight starts so the full straight follows the line (sprint keeps s=0 start)
  const startIdx = sprint ? 0 : (runStart + Math.min(10, Math.max(0, runLen - 20))) % n;
  const straightAheadM = Math.max(0, (runLen - 10)) * DS;

  const rot = (arr) => {
    if (sprint) return arr;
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

  const straightLenM = runLen * DS;
  const straightClear = Math.min(straightAheadM, straightLenM);
  // v13 — ramp hygiene: EVERY ramp must sit on a real straight, NEVER in the first 220 m after the start line
  // and NEVER in the final 80 m before the finish line. Each trigger is guaranteed a visible wedge at the same s/lat.
  const RAMP_MIN_S = 220, RAMP_END_MARGIN = 80;
  const buildRampList = (want, targets, springMode) => {
    const out = [];
    for (let k = 0; k < want.length; k++) {
      const w = want[k] || {};
      const len = w.len || (springMode ? 10 : 9);
      const width = w.width || (springMode ? 3.1 : 3.0);
      const height = w.height || (springMode ? 1.32 : 1.2);
      const lo = RAMP_MIN_S, hi = Lc - RAMP_END_MARGIN - len;
      if (hi < lo) continue;
      let best = null, bd = 1e9;
      for (let s = lo; s <= hi; s += 4) {
        let ok = true;
        for (let q = 0; q <= len + 8; q += 2) {
          const idx = ((Math.floor(mod(s + q, L) / DS) % n) + n) % n;
          if (Math.abs(kappa[idx]) > 0.011) { ok = false; break; }
        }
        if (!ok) continue;
        if (out.some((r) => s < r.s1 + 55 && s + len + 55 > r.s0)) continue;
        const d = Math.abs(s - (targets[k] || Lc * 0.5));
        if (d < bd) { bd = d; best = s; }
      }
      if (best == null) continue;   // no valid straight → no physics trigger (never an invisible ghost ramp)
      out.push({ id: out.length, s0: best, s1: best + len, len, width, lat: w.lat || 0, height, slope: height / len, angle: Math.atan2(height, len), barrel: !!w.barrel });
    }
    out.sort((a, b) => a.s0 - b.s0);
    out.forEach((r, i) => { r.id = i; });
    return out;
  };
  const ramps = sprint ? [] : buildRampList((def.ramps || []), (def.ramps || []).map((r) => (r.at == null ? 0.4 : r.at) * straightClear), false);

  const track = {
    def, id: def.id, name: def.name || def.id.toUpperCase(), theme: def.theme || def.id,
    n, ds: DS, L, x, z, yaw, kappa, halfWidth, width: def.width,
    wallMargin: def.wallMargin ?? 0.6,
    straightLen: runLen * DS, straightAheadM, drsZone, ramps,
    bounds: { minX, maxX, minZ, maxZ }, radius,
    sprint, vertical: !!def.vertical, finishS: sprFinishS || undefined,
    rightX: new Float32Array(n), rightZ: new Float32Array(n),
    tanX: new Float32Array(n), tanZ: new Float32Array(n),
  };
  for (let i = 0; i < n; i++) {
    track.rightX[i] = Math.cos(yaw[i]); track.rightZ[i] = -Math.sin(yaw[i]);
    track.tanX[i] = Math.sin(yaw[i]); track.tanZ[i] = Math.cos(yaw[i]);
  }
  // v11 elevation profile (optional): elevation in meters at every sample
  let elev = null;
  if (def.elev && def.elev.length) {
    elev = new Float32Array(n);
    const cp = def.elev.slice().sort((a, b) => a[0] - b[0]);
    for (let i = 0; i < n; i++) {
      const f = i / n;
      let a = cp[0], b = cp[cp.length - 1];
      for (let k = 0; k < cp.length - 1; k++) { if (f >= cp[k][0] && f <= cp[k + 1][0]) { a = cp[k]; b = cp[k + 1]; break; } }
      const t = b[0] > a[0] ? clamp((f - a[0]) / (b[0] - a[0]), 0, 1) : 0;
      const sm = 0.5 - 0.5 * Math.cos(t * Math.PI);
      elev[i] = a[1] + (b[1] - a[1]) * sm;
    }
  }
  attachTrackApi(track, elev, sprint);
  // v11/v13 sprint: jump ramps on long straights only — never in the first 220 m or last 80 m
  if (sprint) {
    const want = def.ramps || [];
    const targets = want.map((w) => mod((w.at == null ? 0.5 : w.at) * Lc, Lc));
    for (const r of buildRampList(want, targets, true)) track.ramps.push(r);
  }
  return track;
}

// ---------------------------------------------------------------------------
// v21 — REAL-GLB ROAD ROUTE: centreline + real scanned asphalt height baked from the map GLB itself.
// The renderer draws the scanned GLB as-is (no procedural ribbon); every car follows these samples and sits at elevY.
// ---------------------------------------------------------------------------
function buildRoadTrack(def) {
  const RM = ROADMAP_DATA[def.roadmap];
  const route = RM.routes[def.route || 'full'];
  const closed = !!(def.closed || RM.closed);
  const x = Float32Array.from(route.x), z = Float32Array.from(route.z);
  const elev = Float32Array.from(route.elev);
  const n = x.length;
  const ds = RM.ds || DS;
  const L = route.L != null ? route.L : (closed ? n : n - 1) * ds;
  const yaw = new Float32Array(n), kappa = new Float32Array(n);
  const idxOf = closed ? (i) => ((i % n) + n) % n : (i) => Math.max(0, Math.min(n - 1, i));
  for (let i = 0; i < n; i++) {
    const a = idxOf(i - 1), b = idxOf(i + 1);
    yaw[i] = Math.atan2(x[b] - x[a], z[b] - z[a]);
  }
  for (let i = 0; i < n; i++) {
    const a = idxOf(i - K_CURV), b = idxOf(i + K_CURV);
    const span = closed ? 2 * K_CURV * ds : Math.max(1, b - a) * ds;
    kappa[i] = wrapAngle(yaw[b] - yaw[a]) / span;
  }
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity, radius = 0;
  for (let i = 0; i < n; i++) {
    if (x[i] < minX) minX = x[i]; if (x[i] > maxX) maxX = x[i];
    if (z[i] < minZ) minZ = z[i]; if (z[i] > maxZ) maxZ = z[i];
    radius = Math.max(radius, Math.hypot(x[i], z[i]));
  }
  const halfWidth = def.width / 2;
  const track = {
    def, id: def.id, name: def.name, theme: def.theme || def.id,
    n, ds, L, x, z, yaw, kappa, halfWidth, width: def.width,
    wallMargin: def.wallMargin ?? 0.35,
    straightLen: 120, straightAheadM: 90,
    drsZone: null, ramps: [],
    bounds: { minX, maxX, minZ, maxZ }, radius,
    sprint: !closed, vertical: false, glbRoad: true, glbClosed: closed,
    finishS: closed ? undefined : (route.finishS != null ? route.finishS : L),
    glb: { url: RM.glb, gx: RM.gx, gy: RM.gy, gz: RM.gz, scale: RM.scale || 1, name: RM.name || def.name },
    rightX: new Float32Array(n), rightZ: new Float32Array(n),
    tanX: new Float32Array(n), tanZ: new Float32Array(n),
  };
  for (let i = 0; i < n; i++) {
    track.rightX[i] = Math.cos(yaw[i]); track.rightZ[i] = -Math.sin(yaw[i]);
    track.tanX[i] = Math.sin(yaw[i]); track.tanZ[i] = Math.cos(yaw[i]);
  }
  attachTrackApi(track, elev, !closed);
  return track;
}

// Nürburgring Nordschleife — real OSM centreline + elevation (samples already in driving order, s=0 = start/finish)
function buildNordTrack(def) {
  const D = decodeNord(def);
  const n = D.n;
  const x = D.x, z = D.z, yaw = D.yaw;
  const elev = D.elev;
  const kappa = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const a = (i - K_CURV + n) % n, b = (i + K_CURV) % n;
    kappa[i] = wrapAngle(yaw[b] - yaw[a]) / (2 * K_CURV * D.ds);
  }
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity, radius = 0;
  for (let i = 0; i < n; i++) {
    if (x[i] < minX) minX = x[i]; if (x[i] > maxX) maxX = x[i];
    if (z[i] < minZ) minZ = z[i]; if (z[i] > maxZ) maxZ = z[i];
    radius = Math.max(radius, Math.hypot(x[i], z[i]));
  }
  const halfWidth = def.width / 2;
  const track = {
    def, id: def.id, name: def.name, theme: 'nord',
    n, ds: D.ds, L: D.L, x, z, yaw, kappa, halfWidth, width: def.width,
    wallMargin: def.wallMargin ?? 1.35,
    straightLen: 2200, straightAheadM: 2200,
    drsZone: { s0: 19900, s1: 20500 },   // Döttinger Höhe straight
    ramps: [],
    bounds: { minX, maxX, minZ, maxZ }, radius,
    sprint: false, vertical: false, nord: true,
    rightX: new Float32Array(n), rightZ: new Float32Array(n),
    tanX: new Float32Array(n), tanZ: new Float32Array(n),
  };
  for (let i = 0; i < n; i++) {
    track.rightX[i] = Math.cos(yaw[i]); track.rightZ[i] = -Math.sin(yaw[i]);
    track.tanX[i] = Math.sin(yaw[i]); track.tanZ[i] = Math.cos(yaw[i]);
  }
  attachTrackApi(track, elev, false);
  return track;
}

function attachTrackApi(track, elev, sprint) {
  const { n, ds, x, z, yaw, kappa, L } = track;
  track.elevY = elev;
  track.hasElev = !!elev;
  track.elevAt = function (s) {
    if (!elev) return 0;
    let i0, i1, t;
    if (sprint) {
      const f = clamp(s / ds, 0, n - 1);
      i0 = Math.floor(f); i1 = Math.min(n - 1, i0 + 1); t = f - i0;
    } else {
      const f = mod(s / ds, n);
      i0 = Math.floor(f) % n; i1 = (i0 + 1) % n; t = f - Math.floor(f);
    }
    return elev[i0] + (elev[i1] - elev[i0]) * t;
  };
  track.elevIndex = function (i) { return elev ? elev[((i % n) + n) % n] : 0; };

  track.at = function (i, lat, out) {
    if (sprint) i = Math.max(0, Math.min(n - 1, i));
    i = ((i % n) + n) % n;
    out = out || {};
    out.x = x[i] + track.rightX[i] * lat;
    out.z = z[i] + track.rightZ[i] * lat;
    out.y = elev ? elev[i] : 0;
    out.yaw = yaw[i]; out.kappa = kappa[i];
    out.tx = track.tanX[i]; out.tz = track.tanZ[i];
    out.rx = track.rightX[i]; out.rz = track.rightZ[i];
    return out;
  };

  track.pointAt = function (s, lat, out) {
    out = out || {};
    let f;
    if (sprint) f = clamp(s / ds, 0, n - 1.0001);
    else f = mod(s / ds, n);
    const i0 = Math.floor(f) % n, i1 = sprint ? Math.min(n - 1, i0 + 1) : (i0 + 1) % n;
    const t = f - Math.floor(f);
    const cx = lerp(x[i0], x[i1], t), cz = lerp(z[i0], z[i1], t);
    const yw = yaw[i0] + wrapAngle(yaw[i1] - yaw[i0]) * t;
    const kp = lerp(kappa[i0], kappa[i1], t);
    const rx_ = Math.cos(yw), rz_ = -Math.sin(yw);
    out.x = cx + rx_ * lat; out.z = cz + rz_ * lat;
    out.y = elev ? lerp(elev[i0], elev[i1], t) : 0;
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
        const i = sprint ? clamp(hint + k, 0, n - 1) : (((hint + k) % n) + n) % n;
        const dx = px_ - x[i], dz = pz_ - z[i];
        const d = dx * dx + dz * dz;
        if (d < bestD) { bestD = d; best = i; }
      }
    }
    const dx = px_ - x[best], dz = pz_ - z[best];
    const sAlong = best * ds + dx * track.tanX[best] + dz * track.tanZ[best];
    out.idx = best;
    out.s = sprint ? clamp(sAlong, 0, L) : mod(sAlong, L);
    out.lat = dx * track.rightX[best] + dz * track.rightZ[best];
    out.dist2 = bestD;
    return out;
  };

  track.inDrs = function (s) {
    if (!track.drsZone) return false;
    s = sprint ? s : mod(s, L);
    return s >= track.drsZone.s0 && s <= track.drsZone.s1;
  };

  track.rampAt = function (s, lat) {
    s = sprint ? s : mod(s, L);
    for (const r of track.ramps) {
      if (s >= r.s0 && s <= r.s1 && Math.abs(lat - r.lat) <= r.width / 2 + 0.3) {
        return { ramp: r, progress: (s - r.s0) / r.len };
      }
    }
    return null;
  };

  track.speedProfile = function (aLat, brakeDecel, vmax) {
    const v = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const k = Math.max(Math.abs(kappa[i]), 1e-4);
      v[i] = Math.min(vmax, Math.sqrt(aLat / k));
    }
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 2 * n - 1; i >= 0; i--) {
        const c = i % n, nx = sprint ? Math.min(n - 1, c + 1) : (c + 1) % n;
        if (nx === c) continue;
        const lim = Math.sqrt(v[nx] * v[nx] + 2 * brakeDecel * ds);
        if (v[c] > lim) v[c] = lim;
      }
    }
    return v;
  };

  track.findNextCorner = function (s, minAbsK = 1 / 75) {
    const i0 = Math.floor(sprint ? s / ds : mod(s / ds, n));
    for (let k = 0; k < 90; k++) {
      const i = sprint ? Math.min(n - 1, i0 + k) : (i0 + k) % n;
      if (i >= n - 1 && sprint) break;
      const i2 = sprint ? Math.min(n - 1, i + 2) : (i + 2) % n;
      if (Math.abs(kappa[i]) >= minAbsK && Math.abs(kappa[i2]) >= minAbsK) {
        let peakI = i, peakK = kappa[i];
        for (let j = 0; j < 36; j++) {
          const ii = sprint ? Math.min(n - 1, i + j) : (i + j) % n;
          if (Math.abs(kappa[ii]) > Math.abs(peakK)) { peakK = kappa[ii]; peakI = ii; }
        }
        return {
          dist: k * ds,
          dir: peakK > 0 ? 'L' : 'R',
          hairpin: Math.abs(peakK) >= 1 / 19,
          kappa: peakK,
        };
      }
    }
    return null;
  };
}

export { wrapDelta };
