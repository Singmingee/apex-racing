// Procedural high-detail curved car models (F1 open-wheel / drift coupe / street GT coupe)
// 100% code-generated with Three.js r160: custom lofted hulls, ExtrudeGeometry + bevels,
// LatheGeometry tyres, TubeGeometry halos/flares, CatmullRomCurve3 + MeshPhysicalMaterial
// clearcoat paint and a light procedural PMREM studio environment for reflections.
import * as THREE from '../vendor/three.module.min.js';

let shared = null;
let savedRenderer = null;

// Called once from game.js initGL() so the shared PMREM reflection map can be built.
export function initCarEnvironment(renderer) {
  savedRenderer = renderer || savedRenderer;
  const sh = getShared();
  if (savedRenderer && !sh.envMap) buildEnvMap(savedRenderer, sh);
}

// Shared studio PMREM reflection map (reused by the 3D showroom floor/walls).
export function getCarEnvMap() {
  const sh = getShared();
  if (savedRenderer && !sh.envMap) buildEnvMap(savedRenderer, sh);
  return sh.envMap;
}

function wheelSpec(styleId, isF1) {
  if (styleId === '5spoke') return { spokes: 5, style: isF1 ? 'sport' : 'dish' };
  if (styleId === 'mesh') return { spokes: 16, style: 'mesh' };
  return { spokes: 10, style: isF1 ? 'f1' : 'sport' };
}

// Wrap a list of absolute-space body parts in a group scaled vertically about baseY (wing/spoiler variants).
function scaleGroupY(list, baseY, factor) {
  const g = new THREE.Group();
  g.position.y = baseY;
  g.scale.y = factor;
  for (const m of list) {
    if (m.isMesh) {
      m.geometry.translate(0, -baseY, 0);
      m.position.y -= baseY;
    } else {
      m.position.y -= baseY;
    }
    g.add(m);
  }
  return g;
}

function buildEnvMap(renderer, sh) {
  try {
    const c = document.createElement('canvas');
    c.width = 512; c.height = 256;
    const ctx = c.getContext('2d');
    // equirect studio: cool sky top -> bright horizon strip -> dark asphalt floor
    const g = ctx.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0.00, '#7fa8e0');
    g.addColorStop(0.28, '#c8dcf5');
    g.addColorStop(0.46, '#fff7e8');
    g.addColorStop(0.52, '#e6d9c4');
    g.addColorStop(0.58, '#5b6472');
    g.addColorStop(1.00, '#1a1e26');
    ctx.fillStyle = g; ctx.fillRect(0, 0, 512, 256);
    // soft studio light blobs -> crisp clearcoat highlights on curved panels
    const blob = (x, y, rx, ry, col) => {
      const R = Math.max(rx, ry);
      const rg = ctx.createRadialGradient(x, y, 0, x, y, R);
      rg.addColorStop(0, col); rg.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.save();
      ctx.translate(x, y); ctx.scale(rx / R, ry / R); ctx.translate(-x, -y);
      ctx.fillStyle = rg; ctx.beginPath(); ctx.arc(x, y, R, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    };
    blob(110, 50, 95, 34, 'rgba(255,255,255,0.98)');
    blob(385, 64, 120, 40, 'rgba(255,252,240,0.9)');
    blob(256, 117, 250, 16, 'rgba(255,255,255,0.85)');
    blob(40, 34, 60, 26, 'rgba(200,225,255,0.75)');
    blob(300, 150, 140, 22, 'rgba(140,165,205,0.45)');
    const tex = new THREE.CanvasTexture(c);
    tex.mapping = THREE.EquirectangularReflectionMapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    const pmrem = new THREE.PMREMGenerator(renderer);
    const rt = pmrem.fromEquirectangular(tex);
    sh.envMap = rt.texture;
    sh.envRT = rt;
    tex.dispose();
    pmrem.dispose();
    for (const m of [sh.tireMat, sh.rimMat, sh.rimInnerMat, sh.darkMat, sh.glassMat, sh.chromeMat,
      sh.discMat, sh.caliperMat, sh.engineMat, sh.helmetMat, sh.brakeGlowMat]) {
      if (m && 'envMap' in m) { m.envMap = sh.envMap; m.needsUpdate = true; }
    }
  } catch (e) { /* reflection map is best-effort */ }
}

function makeGlow(size = 128, inner = 'rgba(255,255,255,1)', mid = 'rgba(255,254,250,0.35)') {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, inner); g.addColorStop(0.4, mid); g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, size, size);
  return c;
}

function canvasTex(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  draw(ctx, w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

function getShared() {
  if (shared) return shared;
  const FONT = '"Rajdhani", "Arial Black", "Noto Sans KR", sans-serif';
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x0b0c10, roughness: 0.9, metalness: 0.02 });
  const rimMat = new THREE.MeshPhysicalMaterial({ color: 0xd8dfe9, metalness: 0.78, roughness: 0.26, clearcoat: 0.5, clearcoatRoughness: 0.15, envMapIntensity: 1.2 });
  const rimInnerMat = new THREE.MeshStandardMaterial({ color: 0x4b525e, metalness: 0.8, roughness: 0.45, side: THREE.DoubleSide });
  const darkMat = new THREE.MeshPhysicalMaterial({ color: 0x07090c, metalness: 0.2, roughness: 0.52, clearcoat: 0.5, clearcoatRoughness: 0.34, envMapIntensity: 0.32 });
  const glassMat = new THREE.MeshPhysicalMaterial({ color: 0x070c14, metalness: 0.88, roughness: 0.06, clearcoat: 1.0, clearcoatRoughness: 0.03, envMapIntensity: 1.25 });
  const chromeMat = new THREE.MeshPhysicalMaterial({ color: 0xbfc7d2, metalness: 1.0, roughness: 0.16, clearcoat: 0.4, clearcoatRoughness: 0.1 });
  const caliperMat = new THREE.MeshPhysicalMaterial({ color: 0xe9b23a, metalness: 0.45, roughness: 0.38, clearcoat: 0.7, clearcoatRoughness: 0.12 });
  const discMat = new THREE.MeshStandardMaterial({ color: 0x454a54, metalness: 0.85, roughness: 0.38 });
  const engineMat = new THREE.MeshStandardMaterial({ color: 0x06070a, roughness: 0.85, metalness: 0.1 });
  const helmetMat = new THREE.MeshPhysicalMaterial({ color: 0xf3f5f9, metalness: 0.25, roughness: 0.22, clearcoat: 1.0, clearcoatRoughness: 0.05 });
  const brakeGlowMat = new THREE.MeshStandardMaterial({ color: 0x1a1c20, roughness: 0.8, metalness: 0.2 });

  const shadowGeo = new THREE.PlaneGeometry(1, 1);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.42, depthWrite: false });
  // radial glow textures
  const glowTex = new THREE.CanvasTexture(makeGlow(128));
  glowTex.colorSpace = THREE.SRGBColorSpace;
  const headTex = new THREE.CanvasTexture(makeGlow(128, 'rgba(255,246,220,1)', 'rgba(255,236,190,0.35)'));
  headTex.colorSpace = THREE.SRGBColorSpace;
  const tailTex = new THREE.CanvasTexture(makeGlow(128, 'rgba(255,70,60,1)', 'rgba(255,40,40,0.35)'));
  tailTex.colorSpace = THREE.SRGBColorSpace;
  const poolTex = new THREE.CanvasTexture(makeGlow(128, 'rgba(255,244,214,0.85)', 'rgba(255,236,190,0.25)'));
  poolTex.colorSpace = THREE.SRGBColorSpace;
  const poolGeo = new THREE.PlaneGeometry(1, 1);
  poolGeo.rotateX(-Math.PI / 2);
  shared = {
    FONT, tireMat, rimMat, rimInnerMat, darkMat, glassMat, chromeMat, caliperMat, discMat, engineMat, helmetMat, brakeGlowMat,
    shadowGeo, shadowMat, glowTex, headTex, tailTex, poolTex, poolGeo, envMap: null, envRT: null,
  };
  return shared;
}

// ---------------------------------------------------------------------------
// Surface / geometry helpers
// ---------------------------------------------------------------------------
const stn = (z, hw, yBot, yTop, o = {}) => ({ z, hw, yBot, yTop, ...o });

function sampleStation(stations, z) {
  // stations are ordered front (+z) -> back (-z)
  if (z >= stations[0].z) return { ...stations[0], z };
  const last = stations[stations.length - 1];
  if (z <= last.z) return { ...last, z };
  for (let i = 0; i < stations.length - 1; i++) {
    const a = stations[i], b = stations[i + 1];
    if (z <= a.z && z >= b.z) {
      const t = (a.z - z) / (a.z - b.z);
      const L = (k, d) => (a[k] ?? d) + ((b[k] ?? d) - (a[k] ?? d)) * t;
      return {
        z, hw: L('hw'), yBot: L('yBot'), yTop: L('yTop'), cx: L('cx', 0),
        nTop: L('nTop', 3.0), nBot: L('nBot', 4.6), tuck: L('tuck', 0.06),
      };
    }
  }
  return { ...last, z };
}

// Lofted smooth hull: series of superellipse cross-sections swept along z.
function loftGeo(stations, opt = {}) {
  const radial = opt.radial ?? 18;
  const caps = opt.caps !== false;
  const n = stations.length;
  const ring = radial + 1;
  const pos = [], uv = [], idx = [];
  for (let i = 0; i < n; i++) {
    const st = stations[i];
    const cx = st.cx ?? 0;
    const cy = (st.yTop + st.yBot) / 2, hh = (st.yTop - st.yBot) / 2;
    const nTop = st.nTop ?? 3.0, nBot = st.nBot ?? 4.6;
    const tuck = st.tuck ?? 0.06;
    for (let j = 0; j <= radial; j++) {
      const t = (j / radial) * Math.PI * 2;
      const c = Math.cos(t), s = Math.sin(t);
      const nn = s >= 0 ? nTop : nBot;
      const sc = Math.sign(c) * Math.pow(Math.abs(c), 2 / nn);
      const ss = Math.sign(s) * Math.pow(Math.abs(s), 2 / nn);
      let x = cx + sc * st.hw;
      if (s < 0 && tuck) x = cx + sc * st.hw * (1 - tuck * Math.pow(-s, 1.2));
      const y = cy + ss * hh;
      pos.push(x, y, st.z);
      uv.push(j / radial, i / Math.max(1, n - 1));
    }
  }
  for (let i = 0; i < n - 1; i++) for (let j = 0; j < radial; j++) {
    const a = i * ring + j, b = (i + 1) * ring + j, c = i * ring + j + 1, d = (i + 1) * ring + j + 1;
    idx.push(a, b, c, b, d, c);
  }
  if (caps) {
    const s0 = stations[0];
    const c0 = pos.length / 3;
    pos.push(s0.cx ?? 0, (s0.yTop + s0.yBot) / 2, s0.z); uv.push(0.5, 0);
    for (let j = 0; j < radial; j++) idx.push(c0, j, j + 1);
    const s1 = stations[n - 1];
    const c1 = pos.length / 3;
    pos.push(s1.cx ?? 0, (s1.yTop + s1.yBot) / 2, s1.z); uv.push(0.5, 1);
    const base = (n - 1) * ring;
    for (let j = 0; j < radial; j++) idx.push(c1, base + j + 1, base + j);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  flipIfInward(g);
  return g;
}

// Make sure closed hulls face outward (signed volume check) so lighting is never inverted.
function flipIfInward(geo) {
  const pos = geo.attributes.position, idx = geo.index;
  if (!pos || !idx) return;
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  let vol = 0;
  for (let i = 0; i < idx.count; i += 3) {
    a.fromBufferAttribute(pos, idx.getX(i));
    b.fromBufferAttribute(pos, idx.getX(i + 1));
    c.fromBufferAttribute(pos, idx.getX(i + 2));
    vol += a.dot(b.cross(c));
  }
  if (vol < 0) {
    const arr = idx.array;
    for (let i = 0; i < arr.length; i += 3) { const t = arr[i + 1]; arr[i + 1] = arr[i + 2]; arr[i + 2] = t; }
    idx.needsUpdate = true;
    geo.computeVertexNormals();
  }
}

function loftMesh(stations, mat, opt = {}) {
  return new THREE.Mesh(loftGeo(stations, opt), mat);
}

// Extrude a plan-view (X = world x, Y = world z) shape vertically; thickness centered at yCenter.
function extrudeXZGeo(drawFn, thickness, bevel, curveSegments = 12) {
  const shape = new THREE.Shape();
  drawFn(shape);
  const g = new THREE.ExtrudeGeometry(shape, {
    depth: thickness, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel,
    bevelSegments: 2, curveSegments, steps: 1,
  });
  g.rotateX(Math.PI / 2);
  g.translate(0, thickness / 2, 0); // center around y = 0; caller translates
  g.computeVertexNormals();
  return g;
}
function extrudeXZ(drawFn, thickness, bevel, mat, yCenter, curveSegments = 12) {
  const g = extrudeXZGeo(drawFn, thickness, bevel, curveSegments);
  g.translate(0, yCenter ?? 0, 0);
  return new THREE.Mesh(g, mat);
}

// Extrude a side-profile (X = world z, Y = world y) shape along x; centered at xCenter.
function extrudeZYGeo(drawFn, thickness, bevel, curveSegments = 12) {
  const shape = new THREE.Shape();
  drawFn(shape);
  const g = new THREE.ExtrudeGeometry(shape, {
    depth: thickness, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel,
    bevelSegments: 2, curveSegments, steps: 1,
  });
  g.rotateY(-Math.PI / 2);
  g.translate(thickness / 2, 0, 0);
  g.computeVertexNormals();
  return g;
}
function extrudeZY(drawFn, thickness, bevel, mat, xCenter, curveSegments = 12) {
  const g = extrudeZYGeo(drawFn, thickness, bevel, curveSegments);
  g.translate(xCenter ?? 0, 0, 0);
  return new THREE.Mesh(g, mat);
}

function roundedRectPath(sp, cx, cy, w, h, r) {
  const x0 = cx - w / 2, x1 = cx + w / 2, y0 = cy - h / 2, y1 = cy + h / 2;
  r = Math.min(r, w / 2, h / 2);
  sp.moveTo(x0 + r, y0);
  sp.lineTo(x1 - r, y0);
  sp.quadraticCurveTo(x1, y0, x1, y0 + r);
  sp.lineTo(x1, y1 - r);
  sp.quadraticCurveTo(x1, y1, x1 - r, y1);
  sp.lineTo(x0 + r, y1);
  sp.quadraticCurveTo(x0, y1, x0, y1 - r);
  sp.lineTo(x0, y0 + r);
  sp.quadraticCurveTo(x0, y0, x0 + r, y0);
  return sp;
}
function ellipseShape(rx, ry) {
  const sp = new THREE.Shape();
  sp.absellipse(0, 0, rx, ry, 0, Math.PI * 2, false);
  return sp;
}
function plateMesh(shape, mat) { return new THREE.Mesh(new THREE.ShapeGeometry(shape, 14), mat); }

function drawAirfoil(sp, chord, thick) {
  const c = chord, t = thick;
  sp.moveTo(0, 0);
  sp.bezierCurveTo(-c * 0.08, t * 0.72, -c * 0.36, t * 0.86, -c * 0.64, t * 0.46);
  sp.bezierCurveTo(-c * 0.82, t * 0.24, -c * 0.94, t * 0.09, -c, t * 0.02);
  sp.lineTo(-c, -0.004);
  sp.bezierCurveTo(-c * 0.72, -t * 0.16, -c * 0.38, -t * 0.30, -c * 0.12, -t * 0.30);
  sp.quadraticCurveTo(-c * 0.03, -t * 0.20, 0, 0);
  sp.closePath();
}

function wingElement(chord, thick, span, mat, y, zFront, rotX = 0, xCenter = 0) {
  const geo = extrudeZYGeo((sp) => drawAirfoil(sp, chord, thick), span, Math.min(0.02, thick * 0.32), 10);
  const m = new THREE.Mesh(geo, mat);
  m.position.set(xCenter, y, zFront);
  m.rotation.x = rotX;
  return m;
}

function tubeMesh(points, radius, mat, opt = {}) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(p[0], p[1], p[2])));
  if (opt.closed) curve.closed = true;
  const geo = new THREE.TubeGeometry(curve, opt.segs ?? 32, radius, opt.radial ?? 7, !!opt.closed);
  return new THREE.Mesh(geo, mat);
}

function strutMesh(ax, ay, az, bx, by, bz, r, mat, radial = 6) {
  const va = new THREE.Vector3(ax, ay, az), vb = new THREE.Vector3(bx, by, bz);
  const dir = vb.clone().sub(va);
  const len = dir.length();
  const g = new THREE.CylinderGeometry(r, r, len, radial, 1);
  const m = new THREE.Mesh(g, mat);
  m.position.copy(va).add(vb).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  return m;
}

// Curved fender flare arch (tube swept over the wheel, widened laterally).
function flareMesh(x, wz, wy, R, tubeR, mat, a0 = -0.42, a1 = Math.PI + 0.42, latMul = 1.35) {
  const pts = [];
  const N = 9;
  for (let i = 0; i < N; i++) {
    const a = a0 + (a1 - a0) * (i / (N - 1));
    pts.push(new THREE.Vector3(0, wy + Math.sin(a) * R, wz + Math.cos(a) * R));
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  const geo = new THREE.TubeGeometry(curve, 26, tubeR, 8, false);
  geo.scale(latMul, 1, 1);
  geo.translate(x, 0, 0);
  return new THREE.Mesh(geo, mat);
}

// Ribbon that hugs the top of a lofted body between z0 (front) and z1 (rear).
function topRibbonGeo(stations, z0, z1, halfW, yOff, step = 0.12) {
  const cols = 5;
  const nSeg = Math.max(2, Math.ceil(Math.abs(z0 - z1) / step));
  const pos = [], idx = [];
  for (let i = 0; i <= nSeg; i++) {
    const z = z0 + (z1 - z0) * (i / nSeg);
    const st = sampleStation(stations, z);
    const cy = (st.yTop + st.yBot) / 2, hh = (st.yTop - st.yBot) / 2;
    const nTop = st.nTop ?? 3.0;
    for (let j = 0; j < cols; j++) {
      const fx = (j / (cols - 1)) * 2 - 1;
      const x = (st.cx || 0) + fx * halfW;
      const t = Math.min(0.999, Math.abs(x - (st.cx || 0)) / st.hw);
      const y = cy + hh * Math.pow(1 - Math.pow(t, nTop), 1 / nTop) + yOff;
      pos.push(x, y, z);
    }
  }
  for (let i = 0; i < nSeg; i++) for (let j = 0; j < cols - 1; j++) {
    const a = i * cols + j, b = a + cols, c = a + 1, d = b + 1;
    idx.push(a, c, b, b, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// Point on a loft cross-section ring at angle t (0 = +x side, PI/2 = top, PI = -x side, 3PI/2 = bottom)
function ringPoint(st, t) {
  const c = Math.cos(t), s = Math.sin(t);
  const nn = s >= 0 ? (st.nTop ?? 3.0) : (st.nBot ?? 4.6);
  const sc = Math.sign(c) * Math.pow(Math.abs(c), 2 / nn);
  const ss = Math.sign(s) * Math.pow(Math.abs(s), 2 / nn);
  let x = (st.cx || 0) + sc * st.hw;
  if (s < 0) x = (st.cx || 0) + sc * st.hw * (1 - (st.tuck ?? 0.06) * Math.pow(-s, 1.2));
  const cy = (st.yTop + st.yBot) / 2, hh = (st.yTop - st.yBot) / 2;
  return new THREE.Vector3(x, cy + ss * hh, st.z);
}
function ringNormalAt(stations, z, t) {
  const e = 0.03;
  const st = sampleStation(stations, z);
  const p0 = ringPoint(st, t);
  const dT = ringPoint(st, t + e).sub(ringPoint(st, t - e));
  const dZ = ringPoint(sampleStation(stations, z + 0.05), t).sub(ringPoint(sampleStation(stations, z - 0.05), t));
  const n = new THREE.Vector3().crossVectors(dT, dZ).normalize();
  const out = new THREE.Vector3(p0.x - (st.cx || 0), p0.y - (st.yTop + st.yBot) / 2, 0);
  if (n.dot(out) < 0) n.negate();
  return n;
}

// Curved surface patch hugging the body loft along its cross-section angle t(z) — used for flush LED headlights.
function curvePatchGeo(stations, o) {
  const rows = o.rows ?? 16, cols = o.cols ?? 3;
  const pos = [], uv = [], idx = [];
  for (let i = 0; i <= rows; i++) {
    const u = i / rows;
    const z = o.z0 + (o.z1 - o.z0) * u;
    const st = sampleStation(stations, z);
    const tc = o.tCenter(u), hw = o.halfWidth(u);
    for (let j = 0; j <= cols; j++) {
      const t = tc + (j / cols * 2 - 1) * hw;
      const p = ringPoint(st, t);
      const n = ringNormalAt(stations, z, t);
      pos.push(p.x + n.x * o.offset, p.y + n.y * o.offset, p.z + n.z * o.offset);
      uv.push(u, j / cols);
    }
  }
  for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) {
    const a = i * (cols + 1) + j, b = a + cols + 1, c = a + 1, d = b + 1;
    idx.push(a, b, c, b, d, c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// Decal patch on the body flank (side = +1 local +x / -1 local -x), mapped to XZ + height band.
function sidePatchGeo(stations, side, z0, z1, y0, y1, offset, rows = 12, cols = 4) {
  const pos = [], uv = [], idx = [];
  for (let i = 0; i <= rows; i++) {
    const z = z0 + (z1 - z0) * (i / rows);
    const st = sampleStation(stations, z);
    const cy = (st.yTop + st.yBot) / 2, hh = (st.yTop - st.yBot) / 2;
    const nTop = st.nTop ?? 3.0, nBot = st.nBot ?? 4.6, tuck = st.tuck ?? 0.06;
    for (let j = 0; j <= cols; j++) {
      const y = y0 + (y1 - y0) * (j / cols);
      const f = Math.max(-1, Math.min(1, (y - cy) / hh));
      const n = f >= 0 ? nTop : nBot;
      const sParam = Math.sign(f) * Math.pow(Math.abs(f), n / 2);
      let x = st.hw * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(f), n)), 1 / n);
      if (sParam < 0) x *= 1 - tuck * Math.pow(-sParam, 1.2);
      pos.push((st.cx || 0) + side * (x + offset), y, z);
      uv.push(side > 0 ? i / rows : 1 - i / rows, j / cols);
    }
  }
  for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) {
    const a = i * (cols + 1) + j, b = a + cols + 1, c = a + 1, d = b + 1;
    idx.push(a, b, c, b, d, c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// ---------------------------------------------------------------------------
// Wheel builder: lathed rounded slick tyre + extruded multi-spoke alloy face
// ---------------------------------------------------------------------------
function tireGeometry(R, width, rimR) {
  const sh = Math.min(0.048, (R - rimR) * 0.42, width * 0.22);
  const hw = width / 2;
  const pts = [];
  const push = (r, y) => pts.push(new THREE.Vector2(r, y));
  push(rimR, -hw);
  push(R - sh, -hw);
  for (let k = 1; k <= 4; k++) {
    const a = (k / 4) * Math.PI / 2;
    push(R - sh + Math.sin(a) * sh, -hw + sh - Math.cos(a) * sh);
  }
  for (let k = 0; k <= 2; k++) push(R + 0.004 * Math.sin((k / 2) * Math.PI), (-hw + sh) + (width - 2 * sh) * (k / 2));
  for (let k = 1; k <= 4; k++) {
    const a = (k / 4) * Math.PI / 2;
    push(R - sh + Math.cos(a) * sh, hw - sh + Math.sin(a) * sh);
  }
  push(rimR, hw);
  const g = new THREE.LatheGeometry(pts, 28);
  g.rotateZ(Math.PI / 2); // spin axis Y -> X
  return g;
}

function rimFaceGeometry(rimR, spokes, style) {
  const shape = new THREE.Shape();
  shape.absarc(0, 0, rimR, 0, Math.PI * 2, false);
  const windowFrac = style === 'mesh' ? 0.70 : style === 'f1' ? 0.60 : 0.58;
  const r0 = rimR * (style === 'dish' ? 0.30 : 0.25);
  const r1 = rimR * (style === 'dish' ? 0.86 : 0.88);
  const step = (Math.PI * 2) / spokes;
  const w = step * windowFrac;
  for (let k = 0; k < spokes; k++) {
    const a0 = k * step + (step - w) / 2;
    const a1 = a0 + w;
    const h = new THREE.Path();
    h.absarc(0, 0, r1, a0, a1, false);
    h.absarc(0, 0, r0, a1, a0, true);
    h.closePath();
    shape.holes.push(h);
  }
  const g = new THREE.ExtrudeGeometry(shape, {
    depth: 0.026, bevelEnabled: true, bevelThickness: 0.011, bevelSize: 0.009, bevelSegments: 2, curveSegments: 8, steps: 1,
  });
  g.rotateY(Math.PI / 2); // extrude axis Z -> X, face normal +x
  return g;
}

function makeWheel(s, o) {
  const sh = s.sh;
  const R = o.radius, W = o.width, rimR = o.rimR;
  const hw = W / 2;
  const baseYaw = o.x >= 0 ? 0 : Math.PI; // outer face (+x local) points outward on both sides
  const pivot = new THREE.Group();
  pivot.position.set(o.x, R, o.z);
  pivot.rotation.order = 'YXZ';
  pivot.rotation.y = baseYaw;
  if (o.camber) pivot.rotation.z = o.camber;
  const spin = new THREE.Group();
  pivot.add(spin);

  // tyre
  spin.add(new THREE.Mesh(tireGeometry(R, W, rimR), sh.tireMat));
  // coloured compound band on outer sidewall
  if (o.band != null) {
    const bandMat = new THREE.MeshBasicMaterial({ color: o.band });
    s.ownMats.push(bandMat);
    const ring = new THREE.Mesh(new THREE.RingGeometry(R * 0.795, R * 0.862, 36), bandMat);
    ring.rotation.y = Math.PI / 2;
    ring.position.x = hw + 0.004;
    spin.add(ring);
  }
  // rim barrel
  const barrelGeo = new THREE.CylinderGeometry(rimR * 0.98, rimR * 0.98, W * 0.84, 24, 1, true).rotateZ(Math.PI / 2);
  spin.add(new THREE.Mesh(barrelGeo, sh.rimInnerMat));
  // rim face (extruded alloy with spoke windows)
  const faceGeo = rimFaceGeometry(rimR, o.spokes, o.style || 'f1');
  const faceOuter = hw - (o.style === 'dish' ? 0.042 : 0.02);
  const face = new THREE.Mesh(faceGeo, s.rimMat || sh.rimMat);
  face.position.x = faceOuter - 0.037;
  spin.add(face);
  // centre hub + accent lug nut
  const hubGeo = new THREE.CylinderGeometry(rimR * 0.24, rimR * 0.30, 0.05, 14, 1).rotateZ(Math.PI / 2);
  const hub = new THREE.Mesh(hubGeo, s.rimMat || sh.rimMat);
  hub.position.x = faceOuter - 0.012;
  spin.add(hub);
  const nutGeo = new THREE.CylinderGeometry(rimR * 0.10, rimR * 0.12, 0.05, 6, 1).rotateZ(Math.PI / 2);
  const nut = new THREE.Mesh(nutGeo, s.accentMat);
  nut.position.x = faceOuter + 0.032;
  spin.add(nut);
  // brake disc (spins) + caliper (fixed to knuckle)
  const discGeo = new THREE.CylinderGeometry(rimR * 0.70, rimR * 0.70, 0.028, 24).rotateZ(Math.PI / 2);
  const disc = new THREE.Mesh(discGeo, sh.discMat);
  disc.position.x = faceOuter - 0.085;
  spin.add(disc);
  const calGeo = new THREE.TorusGeometry(rimR * 0.56, 0.042, 5, 8, 0.95).rotateY(Math.PI / 2);
  const cal = new THREE.Mesh(calGeo, sh.caliperMat);
  cal.position.x = faceOuter - 0.085;
  cal.rotation.x = o.isFront ? 2.15 : 2.35;
  cal.scale.set(1, 1, 1.15);
  pivot.add(cal);

  s.group.add(pivot);
  s.wheels.push({ pivot, spin, isFront: !!o.isFront, baseYaw });
}

// Door decal on a curved cylinder segment so it wraps the body flank.
function doorDecal(s, side, cx, cy, cz, radius, height, arcLen, tex) {
  const half = (arcLen / radius) / 2;
  // cylinder theta=0 faces +z; +x side is theta=PI/2, -x side is 3PI/2 (increasing theta -> car rear on +x, car front on -x)
  const center = side > 0 ? Math.PI / 2 : (Math.PI * 3) / 2;
  const geo = new THREE.CylinderGeometry(radius, radius, height, 10, 1, true, center - half, half * 2);
  const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  s.ownMats.push(mat);
  const m = new THREE.Mesh(geo, mat);
  m.position.set(0, cy, cz);
  s.group.add(m);
  return m;
}

function numberDecalTex(number, tag) {
  const sh = getShared();
  return canvasTex(512, 160, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    // angled racing slash + thin underline
    ctx.save();
    ctx.translate(14, 0);
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.beginPath(); ctx.moveTo(0, 24); ctx.lineTo(18, 24); ctx.lineTo(2, 138); ctx.lineTo(-16, 138); ctx.closePath(); ctx.fill();
    ctx.restore();
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.fillRect(28, h - 26, w - 60, 7);
    ctx.font = `italic 900 112px ${sh.FONT}`;
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(number, 44, h / 2 - 8);
    const nw = ctx.measureText(number).width;
    ctx.font = `italic 700 44px ${sh.FONT}`;
    ctx.fillStyle = 'rgba(255,255,255,0.86)';
    ctx.fillText(tag, 44 + nw + 22, h / 2 + 12);
  });
}

// ---------------------------------------------------------------------------
// F1 open-wheel machine
// ---------------------------------------------------------------------------
function buildF1(s) {
  const sh = s.sh, body = s.bodyMat, accent = s.accentMat, dark = sh.darkMat, glass = sh.glassMat;
  const parts = [];
  const add = (m) => { parts.push(m); return m; };
  const sides = [1, -1];

  // floor + edge fences
  add(extrudeXZ((sp) => {
    sp.moveTo(0.34, 1.86);
    sp.quadraticCurveTo(0.72, 1.72, 0.78, 1.28);
    sp.lineTo(0.80, 0.15);
    sp.bezierCurveTo(0.81, -0.55, 0.75, -1.20, 0.63, -1.72);
    sp.quadraticCurveTo(0.58, -2.02, 0.40, -2.16);
    sp.lineTo(-0.40, -2.16);
    sp.quadraticCurveTo(-0.58, -2.02, -0.63, -1.72);
    sp.bezierCurveTo(-0.75, -1.20, -0.81, -0.55, -0.80, 0.15);
    sp.lineTo(-0.78, 1.28);
    sp.quadraticCurveTo(-0.72, 1.72, -0.34, 1.86);
    sp.closePath();
  }, 0.035, 0.015, dark, 0.072));
  for (const side of sides) {
    add(extrudeZY((sp) => {
      sp.moveTo(0.30, 0.075); sp.lineTo(1.40, 0.075); sp.quadraticCurveTo(1.55, 0.10, 1.60, 0.20);
      sp.lineTo(1.54, 0.20); sp.quadraticCurveTo(1.48, 0.13, 1.36, 0.12); sp.lineTo(0.30, 0.12); sp.closePath();
    }, 0.022, 0.008, dark, side * 0.795));
  }

  // nose cone (slender curved taper)
  add(loftMesh([
    stn(2.46, 0.042, 0.262, 0.312, { nTop: 2.2, nBot: 2.4, tuck: 0 }),
    stn(2.32, 0.082, 0.248, 0.345, { nTop: 2.3, nBot: 2.6, tuck: 0 }),
    stn(2.04, 0.126, 0.232, 0.395, { nTop: 2.4, nBot: 2.9, tuck: 0 }),
    stn(1.68, 0.172, 0.222, 0.445, { nTop: 2.5, nBot: 3.1, tuck: 0.04 }),
    stn(1.33, 0.222, 0.222, 0.50, { nTop: 2.6, nBot: 3.3, tuck: 0.08 }),
    stn(1.00, 0.282, 0.225, 0.565, { nTop: 2.6, nBot: 3.5, tuck: 0.10 }),
    stn(0.80, 0.31, 0.23, 0.60, { nTop: 2.6, nBot: 3.5, tuck: 0.12 }),
  ], body, { radial: 18 }));
  // accent nose tip cap
  add(loftMesh([
    stn(2.475, 0.050, 0.257, 0.318, { nTop: 2.2, nBot: 2.4, tuck: 0 }),
    stn(2.39, 0.080, 0.244, 0.354, { nTop: 2.3, nBot: 2.6, tuck: 0 }),
    stn(2.26, 0.104, 0.234, 0.386, { nTop: 2.4, nBot: 2.9, tuck: 0 }),
    stn(2.22, 0.098, 0.238, 0.378, { nTop: 2.4, nBot: 2.9, tuck: 0 }),
  ], accent, { radial: 14 }));

  // monocoque / cockpit tub
  add(loftMesh([
    stn(0.98, 0.285, 0.225, 0.60, { nTop: 2.7, nBot: 3.5, tuck: 0.12 }),
    stn(0.80, 0.345, 0.19, 0.70, { nTop: 2.7, nBot: 3.5, tuck: 0.14 }),
    stn(0.52, 0.415, 0.15, 0.78, { nTop: 2.8, nBot: 3.5, tuck: 0.14 }),
    stn(0.15, 0.44, 0.13, 0.81, { nTop: 2.9, nBot: 3.5, tuck: 0.14 }),
    stn(-0.30, 0.42, 0.13, 0.81, { nTop: 2.9, nBot: 3.5, tuck: 0.14 }),
    stn(-0.62, 0.385, 0.13, 0.82, { nTop: 2.9, nBot: 3.5, tuck: 0.14 }),
  ], body, { radial: 20 }));
  // dark cockpit opening
  add(extrudeXZ((sp) => { roundedRectPath(sp, 0, 0.28, 0.40, 0.80, 0.17); }, 0.025, 0.01, sh.engineMat, 0.805));
  // headrest collar
  add(loftMesh([
    stn(-0.02, 0.26, 0.72, 0.90, { nTop: 2.4, nBot: 3.0, tuck: 0.1 }),
    stn(-0.16, 0.24, 0.72, 0.90, { nTop: 2.4, nBot: 3.0, tuck: 0.1 }),
  ], sh.engineMat, { radial: 14 }));

  // driver helmet + visor + crown stripe
  const hPos = new THREE.Vector3(0, 0.895, 0.24);
  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.158, 20, 14), sh.helmetMat);
  helmet.position.copy(hPos); helmet.scale.set(1, 0.98, 1.1);
  add(helmet);
  const stripe = new THREE.Mesh(new THREE.SphereGeometry(0.161, 18, 5, 0, Math.PI * 2, 0.30, 0.30), accent);
  stripe.position.copy(hPos); stripe.scale.copy(helmet.scale);
  add(stripe);
  const visor = new THREE.Mesh(new THREE.SphereGeometry(0.164, 16, 8, Math.PI / 2 - 0.82, 1.64, 1.14, 0.40), glass);
  visor.position.copy(hPos); visor.scale.copy(helmet.scale);
  add(visor);

  // halo (closed tube ring + centre pillar)
  add(tubeMesh([
    [0, 0.905, 0.70], [0.235, 0.895, 0.575], [0.345, 0.88, 0.30], [0.36, 0.87, 0.0],
    [0.295, 0.865, -0.22], [0.11, 0.86, -0.31], [-0.11, 0.86, -0.31], [-0.295, 0.865, -0.22],
    [-0.36, 0.87, 0.0], [-0.345, 0.88, 0.30], [-0.235, 0.895, 0.575],
  ], 0.034, dark, { closed: true, segs: 44, radial: 8 }));
  add(tubeMesh([[0, 0.905, 0.70], [0, 0.80, 0.82], [0, 0.62, 0.94]], 0.036, dark, { segs: 8, radial: 8 }));

  // mirrors
  for (const side of sides) {
    const pod = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 8), body);
    pod.scale.set(0.058, 0.038, 0.085);
    pod.position.set(side * 0.44, 0.845, 0.72);
    add(pod);
    add(strutMesh(side * 0.36, 0.80, 0.72, side * 0.43, 0.84, 0.72, 0.013, dark));
    const mir = new THREE.Mesh(new THREE.CircleGeometry(0.04, 10), glass);
    mir.scale.set(1, 0.7, 1); mir.rotation.y = Math.PI; mir.position.set(side * 0.44, 0.845, 0.638);
    add(mir);
  }

  // engine cover / shark fin / airbox
  add(loftMesh([
    stn(-0.42, 0.395, 0.13, 0.84, { nTop: 2.9, nBot: 3.5, tuck: 0.14 }),
    stn(-0.72, 0.375, 0.13, 0.93, { nTop: 2.7, nBot: 3.5, tuck: 0.16 }),
    stn(-1.08, 0.32, 0.14, 0.90, { nTop: 2.6, nBot: 3.5, tuck: 0.18 }),
    stn(-1.45, 0.245, 0.16, 0.78, { nTop: 2.6, nBot: 3.5, tuck: 0.2 }),
    stn(-1.80, 0.165, 0.20, 0.62, { nTop: 2.5, nBot: 3.5, tuck: 0.2 }),
    stn(-2.02, 0.105, 0.24, 0.50, { nTop: 2.3, nBot: 3.3, tuck: 0.2 }),
    stn(-2.12, 0.06, 0.28, 0.42, { nTop: 2.2, nBot: 3.0, tuck: 0.2 }),
  ], body, { radial: 20 }));
  add(extrudeZY((sp) => {
    sp.moveTo(-0.60, 0.86);
    sp.bezierCurveTo(-1.05, 1.00, -1.55, 0.93, -2.02, 0.54);
    sp.lineTo(-1.92, 0.46);
    sp.bezierCurveTo(-1.50, 0.72, -1.08, 0.86, -0.60, 0.80);
    sp.closePath();
  }, 0.024, 0.008, accent, 0));
  add(loftMesh([
    stn(-0.27, 0.078, 0.86, 1.005, { nTop: 2.2, nBot: 3.0, tuck: 0.1 }),
    stn(-0.44, 0.115, 0.80, 1.02, { nTop: 2.2, nBot: 3.0, tuck: 0.1 }),
    stn(-0.72, 0.115, 0.78, 0.985, { nTop: 2.3, nBot: 3.0, tuck: 0.1 }),
    stn(-1.00, 0.09, 0.78, 0.92, { nTop: 2.4, nBot: 3.0, tuck: 0.1 }),
  ], body, { radial: 16 }));
  const airHole = plateMesh(ellipseShape(0.066, 0.062), sh.engineMat);
  airHole.position.set(0, 0.935, -0.268);
  add(airHole);

  // sidepods with coke-bottle waist, undercut + accent spine + dark intake
  for (const side of sides) {
    const pod = [
      stn(0.74, 0.16, 0.36, 0.60, { cx: side * 0.52, nTop: 2.5, nBot: 2.3, tuck: 0.24 }),
      stn(0.48, 0.245, 0.22, 0.665, { cx: side * 0.545, nTop: 2.6, nBot: 2.7, tuck: 0.34 }),
      stn(0.05, 0.275, 0.15, 0.685, { cx: side * 0.525, nTop: 2.7, nBot: 2.9, tuck: 0.40 }),
      stn(-0.45, 0.245, 0.15, 0.64, { cx: side * 0.465, nTop: 2.7, nBot: 3.0, tuck: 0.42 }),
      stn(-0.95, 0.175, 0.15, 0.53, { cx: side * 0.365, nTop: 2.8, nBot: 3.1, tuck: 0.42 }),
      stn(-1.40, 0.095, 0.17, 0.40, { cx: side * 0.25, nTop: 2.8, nBot: 3.1, tuck: 0.34 }),
      stn(-1.62, 0.052, 0.22, 0.33, { cx: side * 0.21, nTop: 2.6, nBot: 3.0, tuck: 0.28 }),
    ];
    add(loftMesh(pod, body, { radial: 18 }));
    const spine = pod.map((p) => ({
      z: p.z, cx: p.cx, hw: Math.max(0.028, p.hw * 0.36), yBot: p.yTop - 0.035, yTop: p.yTop + 0.012,
      nTop: 2.2, nBot: 2.6, tuck: 0.1,
    }));
    add(loftMesh(spine, accent, { radial: 10 }));
    const mouth = plateMesh(ellipseShape(0.112, 0.092), sh.engineMat);
    mouth.position.set(side * 0.52, 0.485, 0.743);
    add(mouth);
  }

  // bargeboards
  for (const side of sides) {
    add(extrudeZY((sp) => {
      sp.moveTo(0.66, 0.11);
      sp.bezierCurveTo(0.84, 0.19, 0.93, 0.32, 0.91, 0.48);
      sp.lineTo(0.83, 0.48);
      sp.bezierCurveTo(0.83, 0.35, 0.76, 0.24, 0.62, 0.15);
      sp.closePath();
    }, 0.024, 0.008, dark, side * 0.78));
  }

  // front wing: 3 curved elements + endplates + nose struts (spoiler option = front-wing aero style)
  const spoilerId = s.spoiler || 'none';
  const fwParts = [];
  const fwadd = (m) => { fwParts.push(m); return m; };
  fwadd(wingElement(0.42, 0.052, 1.72, dark, 0.092, 2.56, 0.16));
  fwadd(wingElement(0.30, 0.040, 1.66, dark, 0.150, 2.54, 0.34));
  fwadd(wingElement(0.23, 0.036, 1.58, spoilerId === 'lip' ? dark : accent, 0.208, 2.50, 0.54));
  if (spoilerId === 'high') fwadd(wingElement(0.16, 0.030, 1.50, accent, 0.255, 2.46, 0.64));
  for (const side of sides) {
    fwadd(extrudeZY((sp) => {
      sp.moveTo(2.06, 0.05);
      sp.bezierCurveTo(2.26, 0.06, 2.48, 0.12, 2.64, 0.115);
      sp.lineTo(2.67, 0.15);
      sp.bezierCurveTo(2.56, 0.27, 2.34, 0.335, 2.12, 0.31);
      sp.bezierCurveTo(2.04, 0.24, 2.02, 0.12, 2.06, 0.05);
      sp.closePath();
    }, 0.028, 0.01, accent, side * 0.89));
    add(strutMesh(side * 0.085, 0.265, 2.24, side * 0.085, 0.175, 2.34, 0.022, dark));
  }
  const fwScale = { none: 1.0, lip: 0.88, gt: 1.08, high: 1.18 }[spoilerId] ?? 1.0;
  s.group.add(scaleGroupY(fwParts, 0.05, fwScale));

  // rear wing: endplates + main plane + DRS flap + pylons + beam wing (spoiler option scales the aero package)
  const wingParts = [];
  const wadd = (m) => { wingParts.push(m); return m; };
  for (const side of sides) {
    wadd(extrudeZY((sp) => {
      sp.moveTo(-1.94, 0.70);
      sp.bezierCurveTo(-1.90, 0.90, -1.96, 1.09, -2.12, 1.17);
      sp.bezierCurveTo(-2.20, 1.21, -2.30, 1.225, -2.36, 1.22);
      sp.bezierCurveTo(-2.42, 1.08, -2.40, 0.84, -2.31, 0.70);
      sp.lineTo(-2.16, 0.68);
      sp.closePath();
    }, 0.032, 0.012, accent, side * 0.60));
  }
  wadd(wingElement(0.34, 0.054, 1.16, dark, 0.96, -2.00, 0.18));
  const wingPivot = new THREE.Group();
  wingPivot.position.set(0, 1.075, -2.12);
  const drsWing = new THREE.Group();
  drsWing.add(wingElement(0.28, 0.040, 1.14, body, 0, 0.0, 0.24));
  wingPivot.add(drsWing);
  wadd(wingPivot);
  s.drsWing = drsWing;
  wadd(wingElement(0.17, 0.034, 1.08, dark, 0.575, -2.08, 0.20));
  if (spoilerId === 'gt') wadd(wingElement(0.12, 0.026, 1.12, accent, 1.05, -2.17, 0.42));
  if (spoilerId === 'high') wadd(wingElement(0.15, 0.030, 1.16, accent, 1.085, -2.19, 0.48));
  for (const side of sides) {
    wadd(extrudeZY((sp) => {
      sp.moveTo(-1.80, 0.50);
      sp.quadraticCurveTo(-1.90, 0.72, -2.08, 0.91);
      sp.lineTo(-2.19, 0.90);
      sp.quadraticCurveTo(-2.04, 0.70, -1.98, 0.45);
      sp.closePath();
    }, 0.028, 0.008, dark, side * 0.20));
  }
  const wingScale = { none: 1.0, lip: 0.84, gt: 1.10, high: 1.24 }[spoilerId] ?? 1.0;
  s.group.add(scaleGroupY(wingParts, 0.68, wingScale));

  // diffuser + fins + crash structure + rain light
  add(extrudeZY((sp) => {
    sp.moveTo(-1.84, 0.05);
    sp.lineTo(-2.28, 0.05);
    sp.quadraticCurveTo(-2.33, 0.19, -2.31, 0.36);
    sp.lineTo(-2.20, 0.34);
    sp.bezierCurveTo(-2.14, 0.22, -2.02, 0.13, -1.88, 0.10);
    sp.closePath();
  }, 0.92, 0.014, dark, 0));
  for (const fx of [-0.36, -0.18, 0, 0.18, 0.36]) {
    add(extrudeZY((sp) => {
      sp.moveTo(-1.88, 0.04);
      sp.lineTo(-2.34, 0.04);
      sp.lineTo(-2.34, 0.29);
      sp.quadraticCurveTo(-2.10, 0.16, -1.90, 0.072);
      sp.closePath();
    }, 0.02, 0.006, dark, fx));
  }
  add(loftMesh([
    stn(-1.88, 0.17, 0.24, 0.58, { nTop: 2.6, nBot: 3.0, tuck: 0.15 }),
    stn(-2.14, 0.115, 0.30, 0.54, { nTop: 2.6, nBot: 3.0, tuck: 0.15 }),
    stn(-2.25, 0.085, 0.33, 0.51, { nTop: 2.4, nBot: 3.0, tuck: 0.1 }),
  ], dark, { radial: 12 }));
  const rain = plateMesh(roundedRectShapeVia(0.075, 0.105, 0.024), s.tailMat);
  rain.rotation.y = Math.PI;
  rain.position.set(0, 0.435, -2.256);
  add(rain);
  s.tailSprites.push({ pos: [0, 0.435, -2.36], scale: 0.5 });
  // exhaust / diffuser tip variants (single / twin / quad)
  const exId = s.exhaust || 'single';
  const exTips = exId === 'single' ? [[0, 0.42, 0.07]]
    : exId === 'twin' ? [[-0.12, 0.42, 0.055], [0.12, 0.42, 0.055]]
      : [[-0.08, 0.40, 0.042], [0.08, 0.40, 0.042], [-0.22, 0.45, 0.042], [0.22, 0.45, 0.042]];
  for (const [tx, ty, tr] of exTips) {
    const tip = new THREE.Mesh(new THREE.CylinderGeometry(tr, tr * 0.92, 0.14, 14, 1, true).rotateX(Math.PI / 2), sh.chromeMat);
    tip.position.set(tx, ty, -2.245);
    add(tip);
    const inner = new THREE.Mesh(new THREE.CircleGeometry(tr * 0.82, 12), sh.engineMat);
    inner.rotation.y = Math.PI; inner.position.set(tx, ty, -2.256);
    add(inner);
    s.flameSpots.push([tx, ty, -2.38]);
  }

  // suspension wishbones + pushrods + driveshafts
  for (const side of sides) {
    add(strutMesh(side * 0.30, 0.51, 1.32, side * 0.77, 0.45, 1.55, 0.018, dark));
    add(strutMesh(side * 0.30, 0.49, 1.74, side * 0.77, 0.45, 1.58, 0.018, dark));
    add(strutMesh(side * 0.27, 0.22, 1.32, side * 0.77, 0.28, 1.55, 0.018, dark));
    add(strutMesh(side * 0.27, 0.21, 1.74, side * 0.77, 0.28, 1.58, 0.018, dark));
    add(strutMesh(side * 0.34, 0.55, 1.45, side * 0.75, 0.34, 1.60, 0.014, dark));
    add(strutMesh(side * 0.21, 0.46, -1.36, side * 0.78, 0.47, -1.49, 0.018, dark));
    add(strutMesh(side * 0.16, 0.44, -1.66, side * 0.78, 0.47, -1.53, 0.018, dark));
    add(strutMesh(side * 0.21, 0.20, -1.36, side * 0.78, 0.26, -1.49, 0.018, dark));
    add(strutMesh(side * 0.16, 0.20, -1.66, side * 0.78, 0.26, -1.53, 0.018, dark));
    add(strutMesh(side * 0.21, 0.27, -1.51, side * 0.80, 0.365, -1.51, 0.030, dark));
  }

  // wheels: wide slick tyres w/ red sidewall band, alloy face from wheelStyle, brake disc + caliper
  const wsF = wheelSpec(s.wheelStyle, true);
  const wheelOpts = [
    { x: 0.93, z: 1.55, radius: 0.36, width: 0.34, rimR: 0.235, spokes: wsF.spokes, style: wsF.style, isFront: true, band: 0xff2d3a },
    { x: -0.93, z: 1.55, radius: 0.36, width: 0.34, rimR: 0.235, spokes: wsF.spokes, style: wsF.style, isFront: true, band: 0xff2d3a },
    { x: 0.95, z: -1.51, radius: 0.365, width: 0.40, rimR: 0.235, spokes: wsF.spokes, style: wsF.style, isFront: false, band: 0xff2d3a },
    { x: -0.95, z: -1.51, radius: 0.365, width: 0.40, rimR: 0.235, spokes: wsF.spokes, style: wsF.style, isFront: false, band: 0xff2d3a },
  ];
  for (const o of wheelOpts) makeWheel(s, o);
  s.wheelRadius = 0.36;
  addMerged(s, parts);
}

function roundedRectShapeVia(w, h, r) {
  const sp = new THREE.Shape();
  roundedRectPath(sp, 0, 0, w, h, r);
  return sp;
}

// Collapse a list of static body meshes into one mesh per material (huge draw-call saver for old iPads).
function addMerged(s, parts) {
  const buckets = new Map();
  for (const m of parts) {
    if (!m.isMesh) { s.group.add(m); continue; }
    m.updateMatrix();
    const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
    g.applyMatrix4(m.matrix);
    if (!g.attributes.normal) g.computeVertexNormals();
    if (!g.attributes.uv) {
      g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    }
    const key = m.material.uuid;
    if (!buckets.has(key)) buckets.set(key, { mat: m.material, list: [] });
    buckets.get(key).list.push(g);
    m.geometry.dispose();
  }
  for (const { mat, list } of buckets.values()) {
    let total = 0;
    for (const g of list) total += g.attributes.position.count;
    const pos = new Float32Array(total * 3), nrm = new Float32Array(total * 3), uv = new Float32Array(total * 2);
    let o = 0;
    for (const g of list) {
      pos.set(g.attributes.position.array, o * 3);
      nrm.set(g.attributes.normal.array, o * 3);
      uv.set(g.attributes.uv.array, o * 2);
      o += g.attributes.position.count;
      g.dispose();
    }
    const merged = new THREE.BufferGeometry();
    merged.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    merged.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
    merged.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    s.group.add(new THREE.Mesh(merged, mat));
  }
}

// ---------------------------------------------------------------------------
// Coupes (DRIFT JDM fastback / STREET mid-engine GT)
// ---------------------------------------------------------------------------
function buildCoupe(s, drift) {
  const sh = s.sh, body = s.bodyMat, accent = s.accentMat, dark = sh.darkMat, glass = sh.glassMat;
  const parts = [];
  const add = (m) => { parts.push(m); return m; };
  const sides = [1, -1];

  // ---- main curved body hull ----
  const bodyStations = drift ? [
    stn(2.18, 0.44, 0.20, 0.47, { nTop: 3.0, nBot: 4.2, tuck: 0.05 }),
    stn(2.06, 0.63, 0.165, 0.55, { nTop: 3.0, nBot: 4.4, tuck: 0.06 }),
    stn(1.84, 0.78, 0.155, 0.65, { nTop: 3.1, nBot: 4.6, tuck: 0.06 }),
    stn(1.44, 0.86, 0.15, 0.755, { nTop: 3.2, nBot: 4.8, tuck: 0.06 }),
    stn(0.96, 0.86, 0.15, 0.80, { nTop: 3.2, nBot: 4.8, tuck: 0.06 }),
    stn(0.46, 0.86, 0.145, 0.84, { nTop: 3.2, nBot: 4.8, tuck: 0.06 }),
    stn(-0.20, 0.865, 0.145, 0.865, { nTop: 3.2, nBot: 4.8, tuck: 0.06 }),
    stn(-0.76, 0.895, 0.145, 0.885, { nTop: 3.2, nBot: 4.8, tuck: 0.06 }),
    stn(-1.38, 0.925, 0.155, 0.875, { nTop: 3.2, nBot: 4.8, tuck: 0.06 }),
    stn(-1.86, 0.855, 0.185, 0.865, { nTop: 3.0, nBot: 4.6, tuck: 0.06 }),
    stn(-2.10, 0.80, 0.225, 0.89, { nTop: 2.9, nBot: 4.4, tuck: 0.05 }),
    stn(-2.24, 0.71, 0.28, 0.915, { nTop: 2.8, nBot: 4.2, tuck: 0.05 }),
    stn(-2.31, 0.60, 0.36, 0.89, { nTop: 2.6, nBot: 4.0, tuck: 0.04 }),
  ] : [
    stn(2.28, 0.40, 0.23, 0.425, { nTop: 2.8, nBot: 4.2, tuck: 0.05 }),
    stn(2.14, 0.60, 0.18, 0.505, { nTop: 3.0, nBot: 4.4, tuck: 0.06 }),
    stn(1.88, 0.78, 0.16, 0.60, { nTop: 3.1, nBot: 4.6, tuck: 0.06 }),
    stn(1.46, 0.87, 0.15, 0.71, { nTop: 3.2, nBot: 4.8, tuck: 0.06 }),
    stn(1.00, 0.87, 0.145, 0.76, { nTop: 3.2, nBot: 4.8, tuck: 0.06 }),
    stn(0.42, 0.87, 0.14, 0.81, { nTop: 3.2, nBot: 4.8, tuck: 0.06 }),
    stn(-0.22, 0.88, 0.14, 0.87, { nTop: 3.2, nBot: 4.8, tuck: 0.06 }),
    stn(-0.80, 0.95, 0.15, 0.95, { nTop: 3.2, nBot: 4.8, tuck: 0.06 }),
    stn(-1.36, 1.00, 0.16, 0.95, { nTop: 3.2, nBot: 4.8, tuck: 0.06 }),
    stn(-1.84, 0.95, 0.18, 0.92, { nTop: 3.1, nBot: 4.6, tuck: 0.06 }),
    stn(-2.14, 0.87, 0.22, 0.90, { nTop: 3.0, nBot: 4.4, tuck: 0.05 }),
    stn(-2.28, 0.78, 0.29, 0.895, { nTop: 2.8, nBot: 4.2, tuck: 0.05 }),
    stn(-2.34, 0.66, 0.38, 0.85, { nTop: 2.6, nBot: 4.0, tuck: 0.04 }),
  ];
  add(loftMesh(bodyStations, body, { radial: 24 }));

  // ---- tinted glass greenhouse ----
  const glassStations = drift ? [
    stn(0.98, 0.64, 0.74, 0.825, { nTop: 2.5, nBot: 3.4, tuck: 0.1 }),
    stn(0.66, 0.63, 0.76, 1.00, { nTop: 2.5, nBot: 3.4, tuck: 0.1 }),
    stn(0.30, 0.60, 0.76, 1.16, { nTop: 2.5, nBot: 3.4, tuck: 0.1 }),
    stn(-0.14, 0.59, 0.76, 1.235, { nTop: 2.5, nBot: 3.4, tuck: 0.1 }),
    stn(-0.64, 0.58, 0.76, 1.215, { nTop: 2.5, nBot: 3.4, tuck: 0.1 }),
    stn(-1.10, 0.56, 0.76, 1.08, { nTop: 2.5, nBot: 3.4, tuck: 0.1 }),
    stn(-1.52, 0.52, 0.76, 0.93, { nTop: 2.5, nBot: 3.4, tuck: 0.1 }),
    stn(-1.74, 0.46, 0.76, 0.855, { nTop: 2.5, nBot: 3.4, tuck: 0.1 }),
  ] : [
    stn(1.06, 0.605, 0.71, 0.785, { nTop: 2.5, nBot: 3.4, tuck: 0.1 }),
    stn(0.72, 0.595, 0.73, 0.95, { nTop: 2.5, nBot: 3.4, tuck: 0.1 }),
    stn(0.40, 0.57, 0.75, 1.065, { nTop: 2.5, nBot: 3.4, tuck: 0.1 }),
    stn(0.04, 0.55, 0.77, 1.135, { nTop: 2.5, nBot: 3.4, tuck: 0.1 }),
    stn(-0.38, 0.54, 0.79, 1.15, { nTop: 2.5, nBot: 3.4, tuck: 0.1 }),
    stn(-0.84, 0.52, 0.81, 1.08, { nTop: 2.5, nBot: 3.4, tuck: 0.1 }),
    stn(-1.24, 0.50, 0.82, 0.965, { nTop: 2.5, nBot: 3.4, tuck: 0.1 }),
    stn(-1.55, 0.46, 0.82, 0.915, { nTop: 2.5, nBot: 3.4, tuck: 0.1 }),
  ];
  add(loftMesh(glassStations, glass, { radial: 22 }));

  // ---- body-colour roof cap ----
  const roofStations = drift ? [
    stn(0.34, 0.465, 1.05, 1.158, { nTop: 2.4, nBot: 2.8, tuck: 0.04 }),
    stn(0.08, 0.49, 1.12, 1.235, { nTop: 2.4, nBot: 2.8, tuck: 0.04 }),
    stn(-0.22, 0.50, 1.15, 1.252, { nTop: 2.4, nBot: 2.8, tuck: 0.04 }),
    stn(-0.60, 0.49, 1.135, 1.232, { nTop: 2.4, nBot: 2.8, tuck: 0.04 }),
    stn(-0.95, 0.45, 1.05, 1.142, { nTop: 2.4, nBot: 2.8, tuck: 0.04 }),
  ] : [
    stn(0.42, 0.45, 0.975, 1.075, { nTop: 2.4, nBot: 2.8, tuck: 0.04 }),
    stn(0.14, 0.47, 1.025, 1.133, { nTop: 2.4, nBot: 2.8, tuck: 0.04 }),
    stn(-0.16, 0.48, 1.045, 1.16, { nTop: 2.4, nBot: 2.8, tuck: 0.04 }),
    stn(-0.50, 0.47, 1.025, 1.143, { nTop: 2.4, nBot: 2.8, tuck: 0.04 }),
    stn(-0.80, 0.44, 0.975, 1.097, { nTop: 2.4, nBot: 2.8, tuck: 0.04 }),
  ];
  add(loftMesh(roofStations, body, { radial: 18 }));

  // ---- pillars (body colour tubes hugging the glass) ----
  for (const side of sides) {
    if (drift) {
      add(tubeMesh([
        [side * 0.628, 0.82, 0.97], [side * 0.61, 0.99, 0.67], [side * 0.545, 1.095, 0.47], [side * 0.472, 1.15, 0.34],
      ], 0.020, body, { segs: 14, radial: 6 }));
      add(tubeMesh([
        [side * 0.485, 1.205, -0.68], [side * 0.527, 1.055, -1.06], [side * 0.532, 0.925, -1.45], [side * 0.495, 0.86, -1.76],
      ], 0.030, body, { segs: 16, radial: 6 }));
    } else {
      add(tubeMesh([
        [side * 0.595, 0.785, 1.05], [side * 0.58, 0.94, 0.74], [side * 0.53, 1.04, 0.48], [side * 0.462, 1.08, 0.40],
      ], 0.018, body, { segs: 14, radial: 6 }));
      add(tubeMesh([
        [side * 0.47, 1.125, -0.32], [side * 0.515, 1.025, -0.72], [side * 0.525, 0.94, -1.14], [side * 0.495, 0.90, -1.52],
      ], 0.028, body, { segs: 16, radial: 6 }));
    }
  }

  // ---- wheels + fender flares ----
  const wsC = wheelSpec(s.wheelStyle, false);
  if (drift) {
    const camber = 0.055;
    makeWheel(s, { x: 0.825, z: 1.36, radius: 0.34, width: 0.27, rimR: 0.228, spokes: wsC.spokes, style: wsC.style, isFront: true, camber: 0.035 });
    makeWheel(s, { x: -0.825, z: 1.36, radius: 0.34, width: 0.27, rimR: 0.228, spokes: wsC.spokes, style: wsC.style, isFront: true, camber: 0.035 });
    makeWheel(s, { x: 0.86, z: -1.38, radius: 0.345, width: 0.345, rimR: 0.225, spokes: wsC.spokes, style: wsC.style, isFront: false, camber });
    makeWheel(s, { x: -0.86, z: -1.38, radius: 0.345, width: 0.345, rimR: 0.225, spokes: wsC.spokes, style: wsC.style, isFront: false, camber });
    for (const side of sides) {
      add(flareMesh(side * 0.862, 1.36, 0.34, 0.375, 0.028, body, -0.36, Math.PI + 0.36, 1.15));
      add(flareMesh(side * 0.93, -1.38, 0.345, 0.42, 0.032, body, -0.36, Math.PI + 0.36, 1.2));
    }
  } else {
    makeWheel(s, { x: 0.825, z: 1.42, radius: 0.34, width: 0.265, rimR: 0.24, spokes: wsC.spokes, style: wsC.style, isFront: true, camber: 0.02 });
    makeWheel(s, { x: -0.825, z: 1.42, radius: 0.34, width: 0.265, rimR: 0.24, spokes: wsC.spokes, style: wsC.style, isFront: true, camber: 0.02 });
    makeWheel(s, { x: 0.86, z: -1.36, radius: 0.345, width: 0.315, rimR: 0.245, spokes: wsC.spokes, style: wsC.style, isFront: false, camber: 0.03 });
    makeWheel(s, { x: -0.86, z: -1.36, radius: 0.345, width: 0.315, rimR: 0.245, spokes: wsC.spokes, style: wsC.style, isFront: false, camber: 0.03 });
    for (const side of sides) {
      add(flareMesh(side * 0.87, 1.42, 0.34, 0.365, 0.023, body, -0.36, Math.PI + 0.36, 1.1));
      add(flareMesh(side * 0.946, -1.36, 0.345, 0.412, 0.027, body, -0.36, Math.PI + 0.36, 1.15));
    }
  }
  s.wheelRadius = 0.34;

  // ---- aero bits: splitter, side skirts, diffuser ----
  add(extrudeXZ((sp) => {
    if (drift) {
      sp.moveTo(0.0, 2.36);
      sp.quadraticCurveTo(0.52, 2.36, 0.78, 2.24);
      sp.lineTo(0.86, 2.14);
      sp.lineTo(0.86, 1.94);
      sp.lineTo(-0.86, 1.94);
      sp.lineTo(-0.86, 2.14);
      sp.lineTo(-0.78, 2.24);
      sp.quadraticCurveTo(-0.52, 2.36, 0.0, 2.36);
    } else {
      sp.moveTo(0.0, 2.44);
      sp.quadraticCurveTo(0.48, 2.43, 0.74, 2.30);
      sp.lineTo(0.86, 2.20);
      sp.lineTo(0.86, 2.02);
      sp.lineTo(-0.86, 2.02);
      sp.lineTo(-0.86, 2.20);
      sp.lineTo(-0.74, 2.30);
      sp.quadraticCurveTo(-0.48, 2.43, 0.0, 2.44);
    }
    sp.closePath();
  }, 0.035, 0.016, dark, drift ? 0.115 : 0.12));

  for (const side of sides) {
    add(extrudeZY((sp) => {
      sp.moveTo(0.91, 0.135);
      sp.lineTo(-0.91, 0.135);
      sp.lineTo(-0.91, 0.24);
      sp.quadraticCurveTo(0, 0.20, 0.91, 0.24);
      sp.closePath();
    }, 0.055, 0.012, dark, side * (drift ? 0.775 : 0.785)));
  }

  if (drift) {
    // carbon rear diffuser with fins + twin exhausts
    add(extrudeZY((sp) => {
      sp.moveTo(-1.86, 0.075);
      sp.lineTo(-2.30, 0.075);
      sp.quadraticCurveTo(-2.36, 0.20, -2.33, 0.40);
      sp.lineTo(-2.22, 0.38);
      sp.bezierCurveTo(-2.16, 0.24, -2.02, 0.15, -1.88, 0.12);
      sp.closePath();
    }, 1.02, 0.014, dark, 0));
    for (const fx of [-0.42, -0.21, 0, 0.21, 0.42]) {
      add(extrudeZY((sp) => {
        sp.moveTo(-1.90, 0.06);
        sp.lineTo(-2.36, 0.06);
        sp.lineTo(-2.36, 0.34);
        sp.quadraticCurveTo(-2.12, 0.20, -1.92, 0.09);
        sp.closePath();
      }, 0.022, 0.006, dark, fx));
    }
    addCoupeExhaust(s, drift, add);
  } else {
    // carbon rear diffuser + fins + exhausts
    add(extrudeZY((sp) => {
      sp.moveTo(-1.98, 0.085);
      sp.lineTo(-2.32, 0.085);
      sp.quadraticCurveTo(-2.38, 0.22, -2.36, 0.42);
      sp.lineTo(-2.25, 0.40);
      sp.bezierCurveTo(-2.18, 0.26, -2.08, 0.17, -2.0, 0.14);
      sp.closePath();
    }, 1.12, 0.014, dark, 0));
    for (const fx of [-0.48, -0.24, 0, 0.24, 0.48]) {
      add(extrudeZY((sp) => {
        sp.moveTo(-2.02, 0.07);
        sp.lineTo(-2.37, 0.07);
        sp.lineTo(-2.37, 0.35);
        sp.quadraticCurveTo(-2.18, 0.22, -2.04, 0.10);
        sp.closePath();
      }, 0.022, 0.006, dark, fx));
    }
    addCoupeExhaust(s, drift, add);
  }

  // ---- flush curved LED headlight slashes hugging the nose shoulders + dark grille ----
  if (drift) {
    for (const side of sides) {
      const geo = curvePatchGeo(bodyStations, {
        z0: 2.155, z1: 1.80, rows: 18, cols: 3, offset: 0.007,
        tCenter: (u) => 0.62 + 0.10 * u,
        halfWidth: (u) => 0.015 + 0.135 * Math.pow(Math.sin(Math.PI * Math.min(1, Math.max(0, 0.08 + u * 0.84))), 0.8),
      });
      if (side < 0) geo.scale(-1, 1, 1);
      add(new THREE.Mesh(geo, s.headMat));
      s.headSprites.push({ pos: [side * 0.50, 0.47, 2.12], scale: 0.75 });
    }
    // front grille (on the nose face)
    const grille = plateMesh(roundedRectShapeVia(0.72, 0.115, 0.045), sh.engineMat);
    grille.position.set(0, 0.325, 2.186);
    add(grille);
  } else {
    for (const side of sides) {
      const geo = curvePatchGeo(bodyStations, {
        z0: 2.24, z1: 1.86, rows: 18, cols: 3, offset: 0.007,
        tCenter: (u) => 0.64 + 0.10 * u,
        halfWidth: (u) => 0.012 + 0.095 * Math.pow(Math.sin(Math.PI * Math.min(1, Math.max(0, 0.08 + u * 0.84))), 0.8),
      });
      if (side < 0) geo.scale(-1, 1, 1);
      add(new THREE.Mesh(geo, s.headMat));
      s.headSprites.push({ pos: [side * 0.45, 0.44, 2.19], scale: 0.7 });
    }
    const grille = plateMesh(roundedRectShapeVia(0.68, 0.09, 0.04), sh.engineMat);
    grille.position.set(0, 0.31, 2.284);
    add(grille);
  }

  // ---- tail lights ----
  if (drift) {
    // connected glowing LED blade
    add(tubeMesh([
      [-0.60, 0.725, -2.235], [-0.36, 0.745, -2.29], [0, 0.75, -2.305], [0.36, 0.745, -2.29], [0.60, 0.725, -2.235],
    ], 0.032, s.tailMat, { segs: 26, radial: 7 }));
    s.tailSprites.push({ pos: [0.56, 0.72, -2.34], scale: 0.85 }, { pos: [-0.56, 0.72, -2.34], scale: 0.85 });
  } else {
    // signature full-width light bar
    add(tubeMesh([
      [-0.72, 0.80, -2.24], [-0.45, 0.825, -2.31], [0, 0.835, -2.33], [0.45, 0.825, -2.31], [0.72, 0.80, -2.24],
    ], 0.030, s.tailMat, { segs: 28, radial: 7 }));
    for (const side of sides) {
      add(tubeMesh([
        [side * 0.72, 0.80, -2.24], [side * 0.78, 0.84, -2.19], [side * 0.80, 0.87, -2.12],
      ], 0.024, s.tailMat, { segs: 8, radial: 6 }));
    }
    s.tailSprites.push({ pos: [0.68, 0.81, -2.33], scale: 0.8 }, { pos: [-0.68, 0.81, -2.33], scale: 0.8 });
  }

  // ---- mirrors ----
  for (const side of sides) {
    const mz = drift ? 0.78 : 0.86;
    const my = drift ? 0.895 : 0.875;
    const mx = drift ? 0.79 : 0.80;
    const pod = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 8), body);
    pod.scale.set(0.10, 0.055, 0.075);
    pod.position.set(side * mx, my, mz);
    add(pod);
    const glassM = new THREE.Mesh(new THREE.CircleGeometry(0.042, 10), glass);
    glassM.scale.set(1.25, 0.8, 1); glassM.rotation.y = Math.PI; glassM.position.set(side * mx, my, mz - 0.062);
    add(glassM);
    add(strutMesh(side * (mx - 0.12), my - 0.04, mz + 0.01, side * (mx - 0.02), my - 0.005, mz, 0.016, dark));
  }

  // ---- kind-specific styling ----
  if (drift) {
    // door number decal (curved with the flank)
    const dec = s.decal || ['86', 'DRIFT'];
    if (dec) {
      const tex = numberDecalTex(dec[0], dec[1]);
      s.ownTex.push(tex);
      const decalMat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
      s.ownMats.push(decalMat);
      for (const side of sides) add(new THREE.Mesh(sidePatchGeo(bodyStations, side, 0.68, -0.36, 0.42, 0.71, 0.006, 12, 3), decalMat));
    }
  } else {
    // mid-engine side air intake (gloss black scoop + accent lip)
    for (const side of sides) {
      add(extrudeZY((sp) => {
        sp.moveTo(-0.46, 0.78);
        sp.quadraticCurveTo(-0.72, 0.70, -1.04, 0.58);
        sp.quadraticCurveTo(-1.10, 0.52, -1.09, 0.45);
        sp.quadraticCurveTo(-0.78, 0.54, -0.50, 0.65);
        sp.quadraticCurveTo(-0.46, 0.70, -0.46, 0.78);
        sp.closePath();
      }, 0.05, 0.014, glass, side * 0.912));
      add(extrudeZY((sp) => {
        sp.moveTo(-0.24, 0.815);
        sp.quadraticCurveTo(-0.46, 0.77, -0.70, 0.655);
        sp.quadraticCurveTo(-0.73, 0.61, -0.70, 0.59);
        sp.quadraticCurveTo(-0.44, 0.70, -0.26, 0.745);
        sp.closePath();
      }, 0.035, 0.01, accent, side * 0.90));
    }
    // racing stripes over hood / roof / deck
    const stripeMat = new THREE.MeshPhysicalMaterial({
      color: accent, metalness: 0.35, roughness: 0.35, clearcoat: 0.9, clearcoatRoughness: 0.1,
      envMap: sh.envMap, envMapIntensity: s.envI, side: THREE.DoubleSide,
      polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
    });
    s.ownMats.push(stripeMat);
    add(new THREE.Mesh(topRibbonGeo(bodyStations, 2.02, 0.99, 0.115, 0.006), stripeMat));
    add(new THREE.Mesh(topRibbonGeo(roofStations, 0.36, -0.78, 0.105, 0.008), stripeMat));
    add(new THREE.Mesh(topRibbonGeo(bodyStations, -1.62, -2.20, 0.105, 0.006), stripeMat));
    // door number decal (curved with the flank)
    const dec = s.decal || ['07', 'APEX'];
    if (dec) {
      const tex = numberDecalTex(dec[0], dec[1]);
      s.ownTex.push(tex);
      const decalMat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
      s.ownMats.push(decalMat);
      for (const side of sides) add(new THREE.Mesh(sidePatchGeo(bodyStations, side, 0.74, -0.42, 0.42, 0.71, 0.006, 12, 3), decalMat));
    }
  }
  addMerged(s, parts);
  addCoupeSpoiler(s, drift);
}

// Exhaust / diffuser tip variants for coupes (single / twin / quad).
function addCoupeExhaust(s, drift, add) {
  const sh = s.sh;
  const ex = s.exhaust || 'twin';
  const ey = drift ? 0.43 : 0.45;
  const ez = drift ? -2.35 : -2.36;
  const tips = ex === 'single' ? [[0, ey + 0.015, 0.082]]
    : ex === 'quad' ? [[-0.46, ey, 0.045], [-0.25, ey, 0.045], [0.25, ey, 0.045], [0.46, ey, 0.045]]
      : (drift ? [[-0.34, ey, 0.058], [0.34, ey, 0.058]] : [[-0.29, ey, 0.056], [0.29, ey, 0.056]]);
  for (const [tx, ty, tr] of tips) {
    const tip = new THREE.Mesh(new THREE.CylinderGeometry(tr, tr * 0.9, 0.17, 16, 1, true).rotateX(Math.PI / 2), sh.chromeMat);
    tip.position.set(tx, ty, ez);
    add(tip);
    const inner = new THREE.Mesh(new THREE.CircleGeometry(tr * 0.83, 14), sh.engineMat);
    inner.rotation.y = Math.PI; inner.position.set(tx, ty, ez - 0.015);
    add(inner);
    const tipRim = new THREE.Mesh(new THREE.TorusGeometry(tr * 0.98, 0.010, 6, 18), sh.chromeMat);
    tipRim.position.set(tx, ty, ez - 0.082);
    add(tipRim);
    s.flameSpots.push([tx, ty, ez - 0.15]);
  }
}

// Spoiler variants for coupes: none / lip / gt / high (replaces the old hard-coded drift GT wing).
function addCoupeSpoiler(s, drift) {
  const sh = s.sh, dark = sh.darkMat, accent = s.accentMat, body = s.bodyMat;
  const id = s.spoiler || 'none';
  if (id === 'none') return;
  const sides = [1, -1];
  const zOff = drift ? 0 : -0.035;
  const topY = drift ? 0.90 : 0.875;
  if (id === 'lip') {
    const zLip = drift ? -2.16 : -2.20;
    s.group.add(wingElement(0.17, 0.030, drift ? 1.56 : 1.62, body, topY + 0.045, zLip, 0.20));
    s.group.add(wingElement(0.07, 0.018, drift ? 1.50 : 1.56, accent, topY + 0.088, zLip - 0.075, 0.36));
    return;
  }
  const high = id === 'high';
  const wingParts = [];
  const wadd = (m) => { wingParts.push(m); return m; };
  wadd(wingElement(0.36, 0.046, 1.74, dark, 1.175, -1.94 + zOff, 0.15));
  wadd(wingElement(0.15, 0.03, 1.72, dark, 1.10, -2.04 + zOff, 0.34));
  if (high) wadd(wingElement(0.12, 0.028, 1.78, accent, 1.255, -1.90 + zOff, 0.22));
  for (const side of sides) {
    wadd(extrudeZY((sp) => {
      sp.moveTo(-1.86 + zOff, 1.04);
      sp.quadraticCurveTo(-1.90 + zOff, 1.18, -1.98 + zOff, 1.30);
      sp.lineTo(-2.34 + zOff, 1.31);
      sp.quadraticCurveTo(-2.42 + zOff, 1.18, -2.36 + zOff, 0.98);
      sp.lineTo(-2.10 + zOff, 0.95);
      sp.quadraticCurveTo(-1.92 + zOff, 0.95, -1.86 + zOff, 1.04);
      sp.closePath();
    }, 0.035, 0.012, accent, side * 0.885));
    wadd(extrudeZY((sp) => {
      sp.moveTo(-1.79 + zOff, 0.84);
      sp.quadraticCurveTo(-1.83 + zOff, 1.00, -1.96 + zOff, 1.13);
      sp.lineTo(-2.06 + zOff, 1.11);
      sp.quadraticCurveTo(-1.96 + zOff, 0.96, -1.94 + zOff, 0.82);
      sp.closePath();
    }, 0.04, 0.01, dark, side * 0.52));
  }
  s.group.add(scaleGroupY(wingParts, 0.80, high ? 1.32 : 1.0));
}

// ---------------------------------------------------------------------------
// Build entry point
// ---------------------------------------------------------------------------
export function buildCar(kind, opts = {}) {
  const sh = getShared();
  if (savedRenderer && !sh.envMap) buildEnvMap(savedRenderer, sh);
  const color = opts.color ?? 0xff8a1e;
  const accent = opts.accent ?? 0x0f1116;
  const night = !!opts.night;
  const studio = !!opts.studio;
  const envI = studio ? 1.28 : night ? 1.15 : 1.05;

  // per-car alloy rim material so wheel colour can be set freely
  const rimMat = sh.rimMat.clone();
  rimMat.color.setHex(opts.wheelColor ?? 0xd6dce6);
  rimMat.envMap = sh.envMap;

  const s = {
    kind,
    sh,
    group: new THREE.Group(),
    wheels: [],
    tailSprites: [],
    headSprites: [],
    flameSprites: [],
    flameSpots: [],
    ownMats: [],
    ownTex: [],
    envI,
    spoiler: opts.spoiler || 'none',
    wheelStyle: opts.wheelStyle || '10spoke',
    exhaust: opts.exhaust || 'twin',
    decal: opts.decal === undefined ? null : opts.decal,
    tireMat: sh.tireMat, rimMat, darkMat: sh.darkMat,
  };

  const bodyMat = new THREE.MeshPhysicalMaterial({
    color, metalness: studio ? 0.42 : night ? 0.24 : 0.32, roughness: studio ? 0.24 : 0.3, clearcoat: 1.0, clearcoatRoughness: studio ? 0.05 : 0.06,
    envMap: sh.envMap, envMapIntensity: envI,
  });
  const accentMat = new THREE.MeshPhysicalMaterial({
    color: accent, metalness: studio ? 0.4 : night ? 0.22 : 0.3, roughness: studio ? 0.28 : 0.34, clearcoat: 0.85, clearcoatRoughness: 0.12,
    envMap: sh.envMap, envMapIntensity: envI,
  });
  s.bodyMat = bodyMat; s.accentMat = accentMat;

  // shared per-car light materials
  const tailMat = new THREE.MeshBasicMaterial({ color: 0x6b1014 });
  s.tailMat = tailMat;
  const headMat = new THREE.MeshBasicMaterial({ color: 0xfff4d6, side: THREE.DoubleSide });
  s.headMat = headMat;

  // soft ground shadow
  const shadow = new THREE.Mesh(sh.shadowGeo, sh.shadowMat);
  shadow.scale.set(kind === 'f1' ? 2.7 : 2.75, 1, kind === 'f1' ? 5.6 : 5.4);
  shadow.position.y = 0.02;
  s.shadow = shadow;
  s.group.add(shadow);

  if (kind === 'f1') buildF1(s);
  else buildCoupe(s, kind === 'drift');
  // NOTE: mesh merging happens at the end of each builder (draw calls stay low)

  // ---- emissive extras: tail glow sprites ----
  for (const t of s.tailSprites) {
    const mat = new THREE.SpriteMaterial({ map: sh.tailTex, color: 0xff2a22, transparent: true, opacity: 0.3, depthWrite: false, blending: THREE.AdditiveBlending });
    const sp = new THREE.Sprite(mat);
    sp.position.set(t.pos[0], t.pos[1], t.pos[2]);
    sp.scale.setScalar(t.scale ?? (kind === 'f1' ? 0.5 : 0.9));
    s.group.add(sp);
    s.tailSpriteObjs = s.tailSpriteObjs || [];
    s.tailSpriteObjs.push(sp);
  }
  // ---- head glow sprites + road light pool ----
  if (s.headSprites.length) {
    for (const hp of s.headSprites) {
      const mat = new THREE.SpriteMaterial({ map: sh.headTex, color: 0xfff1c8, transparent: true, opacity: night ? 0.9 : studio ? 0.3 : 0.45, depthWrite: false, blending: THREE.AdditiveBlending });
      const sp = new THREE.Sprite(mat);
      sp.position.set(hp.pos[0], hp.pos[1], hp.pos[2]);
      sp.scale.setScalar(hp.scale ?? 1.1);
      s.group.add(sp);
      s.headSpriteObjs = s.headSpriteObjs || [];
      s.headSpriteObjs.push(sp);
    }
    if (opts.roadPool !== false) {
      const poolMat = new THREE.MeshBasicMaterial({ map: sh.poolTex, color: 0xffecc2, transparent: true, opacity: night ? 0.42 : 0.16, depthWrite: false, blending: THREE.AdditiveBlending });
      const pool = new THREE.Mesh(sh.poolGeo, poolMat);
      pool.scale.set(7.5, 1, 15);
      pool.position.set(0, 0.05, 8.5);
      s.group.add(pool);
      s.headPool = pool;
    }
  }
  // ---- underglow neon (cyan / amber / red / purple) ----
  const neonHex = opts.neon ?? 0;
  if (neonHex) {
    const neonGroup = new THREE.Group();
    const matSide = new THREE.MeshBasicMaterial({ map: sh.glowTex, color: neonHex, transparent: true, opacity: 0.92, depthWrite: false, blending: THREE.AdditiveBlending });
    const matCore = new THREE.MeshBasicMaterial({ map: sh.glowTex, color: neonHex, transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending });
    s.neonMats = [matSide, matCore];
    for (const side of [-1, 1]) {
      const strip = new THREE.Mesh(sh.poolGeo, matSide);
      strip.scale.set(1.0, 1, 4.0);
      strip.position.set(side * 0.86, 0.035, -0.05);
      neonGroup.add(strip);
    }
    const core = new THREE.Mesh(sh.poolGeo, matCore);
    core.scale.set(3.6, 1, 6.0);
    core.position.set(0, 0.028, -0.05);
    neonGroup.add(core);
    s.neonGroup = neonGroup;
    s.group.add(neonGroup);
  }
  // ---- boost flame sprites at exhausts ----
  const fmBase = new THREE.SpriteMaterial({ map: sh.glowTex, color: 0x66d8ff, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending });
  s.flameSpots.forEach((fp, i) => {
    const mat = i === 0 ? fmBase : fmBase.clone();
    const fl = new THREE.Sprite(mat);
    fl.position.set(fp[0], fp[1], fp[2]);
    fl.scale.setScalar(i === 0 ? 1.15 : 0.85);
    fl.visible = false;
    s.group.add(fl);
    s.flameSprites.push(fl);
  });

  // ---- behaviour API (unchanged contract) ----
  s.braking = false;
  s.setBrake = (on) => {
    if (s.braking === on) return;
    s.braking = on;
    tailMat.color.setHex(on ? 0xff2f2f : 0x6b1014);
    for (const sp of s.tailSpriteObjs || []) sp.material.opacity = on ? 0.95 : 0.3;
  };
  let boostOn = false;
  s.setBoost = (on) => {
    if (boostOn === on) return;
    boostOn = on;
    for (const f of s.flameSprites) f.visible = on;
  };
  s.setDRS = (on) => {
    if (!s.drsWing) return;
    s.drsWing.rotation.x = on ? 0.4 : 0;
  };
  s.setSteer = (v) => {
    // v > 0 = steering to the driver's right (car-local -x)
    for (const w of s.wheels) if (w.isFront) w.pivot.rotation.y = w.baseYaw - v * 0.42;
  };
  s.updateWheels = (dt, speed) => {
    const spin = (speed * dt) / s.wheelRadius;
    for (const w of s.wheels) w.spin.rotation.x += spin;
  };
  s.notch = (notch) => { // body squat / roll feel (visual only)
    s.group.rotation.z = notch.roll || 0;
    s.group.rotation.x = notch.pitch || 0;
  };
  return s;
}

// Free a car's own geometries/materials while keeping the shared module-level ones alive.
export function disposeCarModel(car) {
  const sh = getShared();
  const sharedMats = new Set([sh.tireMat, sh.rimMat, sh.rimInnerMat, sh.darkMat, sh.glassMat, sh.chromeMat,
    sh.caliperMat, sh.discMat, sh.engineMat, sh.helmetMat, sh.brakeGlowMat, sh.shadowMat]);
  const sharedGeos = new Set([sh.shadowGeo, sh.poolGeo]);
  const sharedTex = new Set([sh.glowTex, sh.headTex, sh.tailTex, sh.poolTex, sh.envMap]);
  car.group.traverse((o) => {
    if (o.isSprite) return; // Sprite shares one module-level geometry
    if (o.geometry && !sharedGeos.has(o.geometry)) {
      if (o.geometry.attributes) o.geometry.dispose();
    }
    if (o.material) {
      const ms = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of ms) {
        if (sharedMats.has(m)) continue;
        if (m.map && !sharedTex.has(m.map)) m.map.dispose();
        m.dispose();
      }
    }
  });
}
