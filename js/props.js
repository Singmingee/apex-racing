// APEX RACING v11 — CC0 breakable roadside props (kayquer/race-track-street-props-low-poly-3d, CC0 1.0)
// Cones, tire stacks, chevron signs, hay bales, crates, barriers, totems & marker flags line every course.
// Hitting one shatters it into flying debris pieces (with a small nitro reward + callout in game.js).
import * as THREE from '../vendor/three.module.min.js';
import { GLTFLoader } from '../vendor/loaders/GLTFLoader.js';
import { MeshoptDecoder } from '../vendor/libs/meshopt_decoder.module.js';
import { mulberry32, mod, clamp } from './util.js?v=23';

const PROP_META = {
  traffic_cone: { file: 'traffic_cone', r: 0.5, h: 0.7, mass: 1, color: 0xff6a1a, edge: 0.15 },
  traffic_cone_small: { file: 'traffic_cone_small', r: 0.42, h: 0.45, mass: 1, color: 0xff6a1a, edge: 0.1 },
  chevron_sign_left: { file: 'chevron_sign_left', r: 1.0, h: 1.35, mass: 2, color: 0xffd24a, edge: 0.55 },
  chevron_sign_right: { file: 'chevron_sign_right', r: 1.0, h: 1.35, mass: 2, color: 0xffd24a, edge: 0.55 },
  chevron_sign_wide: { file: 'chevron_sign_wide', r: 1.4, h: 1.35, mass: 3, color: 0xffd24a, edge: 0.6 },
  tire_stack_3: { file: 'tire_stack_3', r: 0.62, h: 0.6, mass: 3, color: 0x14161b, edge: 0.45 },
  tire_stack_5_painted: { file: 'tire_stack_5_painted', r: 0.62, h: 1.0, mass: 4, color: 0xd81f2a, edge: 0.5 },
  old_tire: { file: 'old_tire', r: 0.55, h: 0.2, mass: 1, color: 0x14161b, edge: 0.35 },
  hay_bale_small: { file: 'hay_bale_small', r: 0.7, h: 0.42, mass: 2, color: 0xd9b24a, edge: 0.5 },
  hay_bale_stack: { file: 'hay_bale_stack', r: 0.95, h: 0.82, mass: 3, color: 0xd9b24a, edge: 0.6 },
  sandbag_wall: { file: 'sandbag_wall', r: 0.95, h: 0.46, mass: 4, color: 0xb09a72, edge: 0.6 },
  warning_sign: { file: 'warning_sign', r: 0.7, h: 2.3, mass: 1, color: 0xffd24a, edge: 0.5 },
  direction_arrow_sign: { file: 'direction_arrow_sign', r: 0.7, h: 2.2, mass: 1, color: 0x2ad8ff, edge: 0.5 },
  roadworks_sawhorse: { file: 'roadworks_sawhorse', r: 0.7, h: 1.0, mass: 1, color: 0xff6a1a, edge: 0.45 },
  striped_signal_drum: { file: 'striped_signal_drum', r: 0.55, h: 1.0, mass: 1, color: 0xff8a1e, edge: 0.4 },
  cardboard_box_stack: { file: 'cardboard_box_stack', r: 0.7, h: 0.72, mass: 1, color: 0xb08a5a, edge: 0.5 },
  wooden_crate_large: { file: 'wooden_crate_large', r: 0.8, h: 0.9, mass: 2, color: 0x9a7440, edge: 0.55 },
  bottle_crate: { file: 'bottle_crate', r: 0.45, h: 0.43, mass: 1, color: 0x2e8a5a, edge: 0.35 },
  plastic_drum: { file: 'plastic_drum', r: 0.5, h: 0.95, mass: 1, color: 0x2a63d8, edge: 0.4 },
  metal_drum_blue: { file: 'metal_drum_blue', r: 0.5, h: 0.89, mass: 1, color: 0x234a8a, edge: 0.4 },
  timing_totem: { file: 'timing_totem', r: 0.6, h: 1.8, mass: 2, color: 0x2ad8ff, edge: 0.6 },
  checkpoint_sign: { file: 'checkpoint_sign', r: 0.7, h: 1.65, mass: 1, color: 0x35d6a4, edge: 0.55 },
  marker_post_red: { file: 'marker_post_red', r: 0.35, h: 0.9, mass: 1, color: 0xd81f2a, edge: 0.45 },
  marker_flag: { file: 'marker_flag', r: 0.5, h: 1.45, mass: 1, color: 0xffd24a, edge: 0.4 },
  wheel_stack: { file: 'wheel_stack', r: 0.62, h: 0.88, mass: 3, color: 0x1a1d24, edge: 0.45 },
  tire_barrier: { file: 'tire_barrier', r: 1.1, h: 1.2, mass: 4, color: 0xd81f2a, edge: 0.7 },
  concrete_barrier: { file: 'concrete_barrier', r: 1.1, h: 0.8, mass: 5, color: 0x9aa6b8, edge: 0.8 },
  plastic_barrier_red: { file: 'plastic_barrier_red', r: 0.8, h: 0.82, mass: 5, color: 0xd81f2a, edge: 0.75 },
  plastic_barrier_white: { file: 'plastic_barrier_white', r: 0.8, h: 0.82, mass: 5, color: 0xf2f4f8, edge: 0.75 },
};
const TRACK_SETS = {
  drift: ['traffic_cone', 'tire_stack_3', 'chevron_sign_left', 'chevron_sign_right', 'marker_post_red', 'marker_flag', 'old_tire', 'cardboard_box_stack', 'wooden_crate_large', 'bottle_crate'],
  street: ['traffic_cone', 'striped_signal_drum', 'plastic_drum', 'metal_drum_blue', 'roadworks_sawhorse', 'warning_sign', 'direction_arrow_sign', 'timing_totem', 'hay_bale_stack', 'sandbag_wall', 'tire_barrier', 'concrete_barrier', 'plastic_barrier_red', 'plastic_barrier_white'],
  f1: ['traffic_cone', 'traffic_cone_small', 'tire_stack_5_painted', 'chevron_sign_wide', 'wheel_stack', 'checkpoint_sign', 'timing_totem', 'tire_barrier'],
  metro: ['traffic_cone', 'striped_signal_drum', 'plastic_barrier_red', 'plastic_barrier_white', 'direction_arrow_sign', 'roadworks_sawhorse', 'timing_totem', 'chest'],
};

let loader = null;
const glbCache = new Map(); // file -> Promise<gltf>
function getLoader() {
  if (loader) return loader;
  loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  return loader;
}
function loadProp(file) {
  if (glbCache.has(file)) return glbCache.get(file);
  const p = new Promise((resolve, reject) => {
    getLoader().load('assets/props/' + file + '.glb', (g) => resolve(g), undefined, (e) => { glbCache.delete(file); reject(e); });
  });
  glbCache.set(file, p);
  return p;
}

export function buildProps(scene, track, mode, hooks = {}) {
  const group = new THREE.Group();
  scene.add(group);
  const list = [];
  const debris = [];
  const disposables = [];
  const rnd = mulberry32(97 + (track.id || 'x').length * 31);
  const isMetro = track.theme === 'metro';
  const pool = isMetro ? TRACK_SETS.metro : (TRACK_SETS[mode] || TRACK_SETS.street);
  const half = track.halfWidth;
  const wall = track.wallMargin ?? 0.6;
  const skipNord = track.theme === 'nord' || !!track.glbRoad;

  if (!skipNord) {
    // place props along the course: alternating sides, mostly at the road edge (hittable), some decor further out
    const step = isMetro ? 42 : 34;
    const n = Math.floor(track.L / step);
    let lastType = null;
    for (let k = 0; k < n; k++) {
      const s = mod(18 + k * step + rnd() * 14, track.L);
      if (track.ramps && track.ramps.some((r) => s > r.s0 - 8 && s < r.s1 + 12)) continue;
      const side = (k % 2 === 0) ? 1 : -1;
      let type = pool[Math.floor(rnd() * pool.length)];
      if (type === 'chest') type = 'wooden_crate_large';
      if (type === lastType) type = pool[Math.floor(rnd() * pool.length)];
      if (type === 'chest') type = 'wooden_crate_large';
      lastType = type;
      const meta = PROP_META[type]; if (!meta) continue;
      // signs / tall posts sit just outside the drive line; small items sit at the very edge of the tarmac
      const tall = /sign|totem|flag|post/.test(type);
      const lat = side * (tall ? half + wall * 0.45 : (half - (meta.edge || 0.45)));
      const pt = track.pointAt(s, lat, {});
      const node = new THREE.Group();
      node.position.set(pt.x, pt.y || 0, pt.z);
      node.rotation.y = pt.yaw + (side > 0 ? Math.PI : 0) + (tall ? 0 : rnd() * 0.8);
      group.add(node);
      const item = { type, meta, s, lat, x: pt.x, y: (pt.y || 0), z: pt.z, r: meta.r, broken: false, node, whole: null, baseY: pt.y || 0 };
      list.push(item);
      loadProp(meta.file).then((gltf) => {
        if (item.disposed) return;
        const inst = gltf.scene.clone(true);
        inst.traverse((o) => { if (o.isMesh) { o.frustumCulled = true; } });
        // normalise to the real-world target height so every prop reads at a consistent scale
        const box = new THREE.Box3().setFromObject(inst);
        const sz = box.getSize(new THREE.Vector3());
        if (sz.y > 0.01) { const sc = meta.h / sz.y; inst.scale.multiplyScalar(sc); box.setFromObject(inst); }
        inst.position.y = -box.min.y;
        node.add(inst);
        item.whole = inst;
      }).catch(() => {});
    }
  }

  function shatter(item, dirX, dirZ, power) {
    item.broken = true;
    if (item.whole) item.whole.visible = false;
    const meta = item.meta;
    const pcs = 5 + Math.floor(rnd() * 3);
    for (let i = 0; i < pcs; i++) {
      const geo = new THREE.BoxGeometry(0.16 + rnd() * 0.22, 0.1 + rnd() * 0.2, 0.16 + rnd() * 0.22);
      const mat = new THREE.MeshLambertMaterial({ color: meta.color });
      disposables.push(geo, mat);
      const m = new THREE.Mesh(geo, mat);
      m.position.set(item.x + (rnd() - 0.5) * 0.5, item.baseY + 0.3 + rnd() * 0.6, item.z + (rnd() - 0.5) * 0.5);
      group.add(m);
      debris.push({
        mesh: m, life: 1.35 + rnd() * 0.5, t: 0,
        vx: dirX * (3 + power * 2) * (0.4 + rnd()) + (rnd() - 0.5) * 6,
        vy: 2.5 + rnd() * 4.5,
        vz: dirZ * (3 + power * 2) * (0.4 + rnd()) + (rnd() - 0.5) * 6,
        rx: (rnd() - 0.5) * 12, rz: (rnd() - 0.5) * 12,
      });
    }
    if (hooks.onBreak) { try { hooks.onBreak(item, power); } catch (e) {} }
  }

  function checkHit(race, dt) {
    if (!list.length) return 0;
    const p = race.player;
    let hits = 0;
    if (race.phase === 'race' && p.speed > 6 && !(p.inAir && p.y > 1.0)) {
      for (const it of list) {
        if (it.broken) continue;
        const dx = p.x - it.x, dz = p.z - it.z;
        const rr = it.r + 1.15;
        if (dx * dx + dz * dz < rr * rr) {
          const fx = Math.sin(p.yaw), fz = Math.cos(p.yaw);
          shatter(it, fx, fz, clamp(p.speed / 25, 0.4, 1.6));
          hits++;
          if (p.speed > 16) p.vx *= 0.96, p.vz *= 0.96;   // tiny scrub so breaking props never feels free
        }
      }
      // AI rivals also smash props they clip (no reward, just spectacle)
      for (const ai of race.ai) {
        if (ai.eliminated || ai.speed < 8) continue;
        for (const it of list) {
          if (it.broken) continue;
          const dx = ai.x - it.x, dz = ai.z - it.z;
          const rr = it.r + 1.05;
          if (dx * dx + dz * dz < rr * rr) shatter(it, Math.sin(ai.yaw), Math.cos(ai.yaw), 0.9);
        }
      }
    }
    return hits;
  }

  function update(dt) {
    for (let i = debris.length - 1; i >= 0; i--) {
      const d = debris[i];
      d.t += dt;
      d.vy -= 17 * dt;
      d.mesh.position.x += d.vx * dt; d.mesh.position.y += d.vy * dt; d.mesh.position.z += d.vz * dt;
      d.mesh.rotation.x += d.rx * dt; d.mesh.rotation.z += d.rz * dt;
      const fl = (d.mesh.position.y || 0) - 0.1;
      if (d.mesh.position.y < 0.08) { d.mesh.position.y = 0.08; d.vy *= -0.35; d.vx *= 0.72; d.vz *= 0.72; }
      const k = clamp(1 - (d.t - d.life * 0.65) / (d.life * 0.35), 0, 1);
      d.mesh.scale.setScalar(Math.max(0.01, k));
      if (d.t >= d.life) { group.remove(d.mesh); debris.splice(i, 1); }
    }
  }

  function reset() {
    for (const it of list) { it.broken = false; if (it.whole) it.whole.visible = true; }
    for (const d of debris) group.remove(d.mesh);
    debris.length = 0;
  }

  function dispose() {
    for (const it of list) it.disposed = true;
    scene.remove(group);
    for (const d of disposables) { try { d.dispose(); } catch (e) {} }
    disposables.length = 0;
  }

  return { group, list, checkHit, update, reset, dispose, get brokenCount() { return list.filter((x) => x.broken).length; }, get total() { return list.length; } };
}
