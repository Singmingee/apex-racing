// SPRINT v29 — VehiclePhysicsProfile (종목별 물리 완전 분리) + 7대 AI 성격 아키타입 (절제된 러버밴딩)
// Pure ES module: no three.js / DOM dependencies, so it can be imported by game.js and by the unit sim harness.
//
// ── 3 disciplines (종목) ────────────────────────────────────────────────────────────────────────────────────────
//  RALLY  (mode drift  / map touge)  : LOW lateral tire friction → easy oversteer, generous suspension travel (3 sub-steps),
//                                       rear-biased centre of mass; holding COUNTER-STEER while sliding charges the BOOST
//                                       gauge ×1.50 faster.
//  F1     (mode f1     / map apexgp) : speed² aero DOWNFORCE (1 + 1.45·(v/vmax)² → ×2.45 at 95 m/s) → rail cornering,
//                                       yaw authority rises with aero load; attempting to DRIFT bleeds speed hard (×0.75·v per s).
//  STREET (mode street / map rain)   : arcade jumps (air-time nitro ×1.35, launch ×1.15, cap 0.50) + NEAR MISS proximity
//                                       box around rivals/roadside props → nitro fast-charges by speed (0.10 → 0.20 gauge).
//
// v29 physics unit: metres, seconds, m/s.  `vmax` is the mode's base top speed (drift 62, f1 95, street 70).

export const PHYSICS_VERSION = 29;

export function clamp01(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
function clampN(x, a, b) { return x < a ? a : x > b ? b : x; }

// ---------------------------------------------------------------------------
// 1. Discipline resolution — mode first, map as fallback (career / multi custom maps)
// ---------------------------------------------------------------------------
export function resolveDiscipline(src = {}) {
  const mode = String(src.mode || src.cfgKey || '').toLowerCase();
  const map = String(src.mapId || '').toLowerCase();
  if (mode === 'f1') return 'F1';
  if (mode === 'drift') return 'RALLY';
  if (mode === 'street') return 'STREET';
  if (map === 'apexgp' || map === 'monaco') return 'F1';
  if (map === 'touge' || map === 'touge_pass' || map === 'harbor' || map === 'canyon') return 'RALLY';
  return 'STREET';
}

// ---------------------------------------------------------------------------
// 2. VehiclePhysicsProfile — full numeric tuning table (tunable in one place)
// ---------------------------------------------------------------------------
export const VEHICLE_PHYSICS_PROFILES = {
  RALLY: {
    id: 'RALLY', mode: 'drift', map: 'touge', label: 'RALLY · LOOSE SURFACE',
    // lateral tire friction — deliberately LOW so the rear steps out early (oversteer friendly)
    tyres: {
      grip: 8.2,          // base lateral grip (v28: 8.5)
      driftGrip: 1.30,    // drift-button grip floor (v28: 1.45) → floor ratio 0.159
      gripMul: 0.88,      // class scaling base (0.88 + clsIdx·0.055)
      peakSlip: 0.170,    // slip-angle peak (rad) — later break-away
      slideRange: 0.580,  // slip range from peak → drift floor
      alignHigh: 0.80,    // self-aligning torque
      counter: 3.00,      // counter-steer exit assist
      trailRot: 0.60,     // trail-brake rotation
      driftScrub: 0.50,   // speed scrub while sliding
    },
    steer: { in: 4.6, out: 8.4, falloff: 1.28, yawGain: 1.06, driftYawMul: 1.42, highSpeedYawMul: 1.0 },
    aero: { downforceK: 0.05, downforceExp: 2, downforceYawGain: 0 },
    // suspension: long travel, soft long-stroke spring, 3 sub-steps per frame
    suspension: { travel: 1.50, k: 122, c: 12.0, substeps: 3, rollGain: 1.30, pitchGain: 1.25 },
    // mass: rear-biased centre of mass → rotates readily
    mass: { comFront: 0.45, yawInertia: 0.92, transfer: 1.18, baseWeight: 0.85 },
    // RALLY exclusive — counter-steer held while sliding → BOOST gauge charge ×1.5
    counterSteer: { chargeMul: 1.50, minSlip: 0.10, minSteer: 0.10 },
    air: { bonusMul: 1.00, bonusCap: 0.40, jumpMul: 1.00 },
    driftPenalty: 0,
  },
  F1: {
    id: 'F1', mode: 'f1', map: 'apexgp', label: 'F1 · HIGH DOWNFORCE',
    tyres: {
      grip: 16.0,
      driftGrip: 5.2,     // (v28: 5.5)
      gripMul: 0.90,
      peakSlip: 0.075,
      slideRange: 0.42,
      alignHigh: 1.22,
      counter: 2.20,
      trailRot: 0.30,
      driftScrub: 0.40,
    },
    steer: { in: 5.5, out: 10.0, falloff: 0.90, yawGain: 1.10, driftYawMul: 0.92, highSpeedYawMul: 1.06 },
    // speed² downforce: down = 1 + downforceK·(v/vmax)^exp   (95 m/s → ×2.45 · 70 m/s → ×1.79 · 40 m/s → ×1.26)
    aero: { downforceK: 1.45, downforceExp: 2, downforceYawGain: 0.10 },
    // suspension: stiff, short travel, 2 sub-steps
    suspension: { travel: 0.55, k: 420, c: 30.0, substeps: 2, rollGain: 0.55, pitchGain: 0.60 },
    // mass: near-central CoM, higher yaw inertia (planted rotation)
    mass: { comFront: 0.47, yawInertia: 1.08, transfer: 1.05, baseWeight: 0.75 },
    counterSteer: { chargeMul: 1.00, minSlip: 0, minSteer: 0 },
    air: { bonusMul: 0.65, bonusCap: 0.28, jumpMul: 0.90 },
    // attempting to drift = strong speed penalty (vL loses driftPenalty·vL per second + driftYawMul < 1)
    driftPenalty: 0.75,
  },
  STREET: {
    id: 'STREET', mode: 'street', map: 'rain', label: 'STREET · ARCADE',
    tyres: {
      grip: 10.5,
      driftGrip: 2.90,
      gripMul: 0.90,
      peakSlip: 0.105,
      slideRange: 0.50,
      alignHigh: 1.00,
      counter: 2.50,
      trailRot: 0.42,
      driftScrub: 0.45,
    },
    steer: { in: 4.6, out: 8.4, falloff: 1.14, yawGain: 0.96, driftYawMul: 1.28, highSpeedYawMul: 1.0 },
    aero: { downforceK: 0.22, downforceExp: 2, downforceYawGain: 0 },
    suspension: { travel: 1.00, k: 190, c: 15.0, substeps: 1, rollGain: 1.00, pitchGain: 1.00 },
    mass: { comFront: 0.50, yawInertia: 1.00, transfer: 1.00, baseWeight: 0.75 },
    counterSteer: { chargeMul: 1.00, minSlip: 0, minSteer: 0 },
    // arcade jump + air time nitro
    air: { bonusMul: 1.35, bonusCap: 0.50, jumpMul: 1.15 },
    driftPenalty: 0,
    // Near Miss proximity box (centre-to-centre lateral gap; car body width = 2.0 m → 0.05–1.35 m clearance)
    nearMiss: {
      boxLen: 9.5,        // along-track detection length (m, ± half)
      minGap: 2.05,       // closest centre gap that still counts (m)
      maxGap: 3.35,       // furthest centre gap that still counts (m)
      minSpeed: 18,       // m/s (≈ 65 km/h) — below this no near miss
      minRel: 4.0,        // m/s relative closing/passing speed
      baseGain: 0.10,     // gauge at minSpeed
      maxGain: 0.20,      // gauge at minSpeed + speedSpan
      speedSpan: 32,      // m/s over which the gain ramps base→max
      cooldown: 1.1,      // s per rival before it can trigger again
      propMargin: [0.10, 1.15],  // m outside the prop hit radius (r + 1.15)
      propGainMul: 0.75,
      propCooldown: 2.2,
      feed: 'NEAR MISS +니트로',
    },
  },
};

// Merge legacy `cfg.phys` (engine: maxSpeed/accel/brake/boost*) with the discipline profile → `race.vp`.
export function buildVehiclePhysicsProfile(discipline, basePhys = {}) {
  const d = VEHICLE_PHYSICS_PROFILES[discipline] || VEHICLE_PHYSICS_PROFILES.STREET;
  const vmax = Number(basePhys.maxSpeed) || 70;
  return {
    ...basePhys,                       // legacy engine values preserved verbatim (accel, brake, maxSpeed, boost..., gaugeRegen)
    discipline: d.id, label: d.label, vmax,
    // tyres (override legacy grip / driftGrip)
    grip: d.tyres.grip, driftGrip: d.tyres.driftGrip, peakSlip: d.tyres.peakSlip, slideRange: d.tyres.slideRange,
    alignHigh: d.tyres.alignHigh, counter: d.tyres.counter, trailRot: d.tyres.trailRot, driftScrub: d.tyres.driftScrub,
    driftYawMul: d.steer.driftYawMul, highSpeedYawMul: d.steer.highSpeedYawMul,
    // aero
    downforceK: d.aero.downforceK, downforceExp: d.aero.downforceExp, downforceYawGain: d.aero.downforceYawGain,
    // suspension
    suspTravel: d.suspension.travel, suspK: d.suspension.k, suspC: d.suspension.c, substeps: d.suspension.substeps,
    rollGain: d.suspension.rollGain, pitchGain: d.suspension.pitchGain,
    // mass / centre of mass
    comFront: d.mass.comFront, yawInertia: d.mass.yawInertia, massTransfer: d.mass.transfer,
    // discipline-exclusive mechanics
    counterSteerChargeMul: d.counterSteer.chargeMul, counterSteerMinSlip: d.counterSteer.minSlip, counterSteerMinSteer: d.counterSteer.minSteer,
    driftPenalty: d.driftPenalty,
    airBonusMul: d.air.bonusMul, airBonusCap: d.air.bonusCap, jumpMul: d.air.jumpMul,
    nearMiss: d.nearMiss || null,
    profile: d,
  };
}

// Speed² aero downforce multiplier (grips multiply by this).
export function downforceFactor(vp, speed) {
  if (!vp) return 1;
  const k = Number(vp.downforceK) || 0;
  if (k <= 0) return 1;
  const r = Math.max(0, Math.abs(speed)) / Math.max(1, vp.vmax || 70);
  return 1 + k * Math.pow(r, vp.downforceExp || 2);
}

// RALLY: counter-steer held against the slide while sliding → true (drives the ×1.5 gauge charge).
// steer: +1 = right; slipSigned = atan2(vLat, |vLong|); they must have opposite signs.
export function counterSteerHeld(vp, steer, slipSigned, sliding) {
  if (!vp || !(vp.counterSteerChargeMul > 1)) return false;
  if (!sliding) return false;
  const minS = vp.counterSteerMinSteer || 0, minSlip = vp.counterSteerMinSlip || 0;
  return Math.abs(steer) >= minS && Math.abs(slipSigned) >= minSlip && (steer * slipSigned) < -1e-4;
}

// STREET: near-miss nitro gain — faster pass → bigger charge (0.10 → 0.20 gauge).
export function nearMissGain(nm, speed) {
  if (!nm) return 0;
  const t = clamp01((Math.abs(speed) - nm.minSpeed) / Math.max(1, nm.speedSpan));
  return Math.round((nm.baseGain + (nm.maxGain - nm.baseGain) * t) * 10000) / 10000;
}

// Air-time landing nitro bonus per discipline (STREET 1.35× with a 0.50 cap).
export function airBonusFor(vp, airTime) {
  const mul = vp && vp.airBonusMul ? vp.airBonusMul : 1;
  const cap = vp && vp.airBonusCap ? vp.airBonusCap : 0.40;
  return Math.min(cap, Math.max(0, 0.08 + Math.max(0, airTime) * 0.22) * mul);
}

// ---------------------------------------------------------------------------
// 3. 7-rival AI personality archetypes (3 groups) + restrained rubber banding
// ---------------------------------------------------------------------------
export const AI_ARCHETYPES = {
  // 선두 그룹 2대 — fastest pace, defends the line inside fair bounds (capped shift, on-track only)
  AGGRESSIVE_BLOCKER: {
    id: 'AGGRESSIVE_BLOCKER', group: 'lead', label: '선두 그룹',
    pace: 1.015,
    boost: { threshold: 0.14, boostMul: 1.11 },
    blocking: { enabled: true, minGap: 0.6, range: 12.0, offset: 0.85, maxShift: 2.00, cover: 1.0 },
    mistakeRate: 0.0, mistakeCooldown: 0, mistakeDur: 0, mistakeSlow: 1.0, mistakeWide: 0,
    randomOffset: { amp: 0.0, freq: 0.0 },
    rubber: { up: 0, down: 0, start: 0, range: 1, max: 1, min: 1 },
  },
  // 중위 그룹 3대 — random line offset + cornering mistake rate → natural overtaking gaps
  MISTAKE_PRONE: {
    id: 'MISTAKE_PRONE', group: 'mid', label: '중위 그룹',
    pace: 0.985,
    boost: { threshold: 0.28, boostMul: 1.11 },
    blocking: { enabled: false, minGap: 0, range: 0, offset: 0, maxShift: 0, cover: 0 },
    mistakeRate: 0.50,        // 50 % of corner entries
    mistakeCooldown: 4.5,     // s between mistakes
    mistakeDur: 1.15,         // s
    mistakeSlow: 0.80,        // vTarget ×0.80 while the mistake lasts
    mistakeWide: 1.50,        // m wide off the line
    randomOffset: { amp: 1.25, freq: 0.23 },   // slow sinusoidal line wander (m, Hz)
    rubber: { up: 0, down: 0, start: 0, range: 1, max: 1, min: 1 },
  },
  // 추격 그룹 2대 — controlled tension: rubber band hard-capped at +4.5 % / −3.5 % (no cheat rubber)
  BALANCED_RUBBERBAND: {
    id: 'BALANCED_RUBBERBAND', group: 'chase', label: '추격 그룹',
    pace: 0.985,
    boost: { threshold: 0.22, boostMul: 1.11 },
    blocking: { enabled: false, minGap: 0, range: 0, offset: 0, maxShift: 0, cover: 0 },
    mistakeRate: 0.08, mistakeCooldown: 8.0, mistakeDur: 0.90, mistakeSlow: 0.88, mistakeWide: 0.90,
    randomOffset: { amp: 0.35, freq: 0.17 },
    rubber: { up: 0.045, down: 0.035, start: 20, range: 170, max: 1.045, min: 0.965 },
  },
};

// 7 rivals → [AGGRESSIVE_BLOCKER ×2, MISTAKE_PRONE ×3, BALANCED_RUBBERBAND ×2] (front rows → back rows).
// Other grid sizes scale the same 2 : 3 : 2 ratio deterministically.
export function aiArchetypePlan(count) {
  const n = Math.max(0, Math.min(12, Math.floor(Number(count) || 0)));
  if (n <= 0) return [];
  if (n === 1) return ['AGGRESSIVE_BLOCKER'];
  let lead = Math.max(1, Math.round(n * 2 / 7));
  let chase = Math.max(1, Math.round(n * 2 / 7));
  if (lead + chase > n) chase = Math.max(0, n - lead);
  const mid = Math.max(0, n - lead - chase);
  const plan = [];
  for (let i = 0; i < lead; i++) plan.push('AGGRESSIVE_BLOCKER');
  for (let i = 0; i < mid; i++) plan.push('MISTAKE_PRONE');
  for (let i = 0; i < chase; i++) plan.push('BALANCED_RUBBERBAND');
  return plan;
}

// Rubber band factor from the player↔rival distance gap (player.totalDist − ai.totalDist):
//   diff > 0 → rival is BEHIND the player → mild catch-up (up)
//   diff < 0 → rival is AHEAD of the player → mild hold-back (down)
// Only BALANCED_RUBBERBAND has a non-zero band, hard-clamped to [min, max] (1.045 / 0.965).
export function rubberBandFactor(arch, diff) {
  const rb = arch && arch.rubber;
  if (!rb || (!rb.up && !rb.down)) return 1;
  let f = 1;
  if (diff > rb.start) f = 1 + Math.min(rb.up, ((diff - rb.start) / rb.range) * rb.up);
  else if (diff < -rb.start) f = 1 - Math.min(rb.down, ((-diff - rb.start) / rb.range) * rb.down);
  return clampN(f, rb.min, rb.max);
}
