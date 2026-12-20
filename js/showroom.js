// APEX RACING — bright modern architectural 3D showroom (home / garage / tuning backdrop)
// Uses the shared WebGLRenderer created in game.js (single WebGL context for iOS Safari safety).
import * as THREE from '../vendor/three.module.min.js';
import { buildCar, disposeCarModel, getCarEnvMap } from './car.js?v=9';
import { clamp, damp } from './util.js?v=9';

const FONT = '"Rajdhani", "Arial Black", "Noto Sans KR", sans-serif';

function canvasTex(w, h, draw, opts = {}) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  const paint = () => { ctx.clearRect(0, 0, w, h); draw(ctx, w, h); };
  paint();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = opts.aniso ?? 4;
  if (opts.repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(opts.repeat[0], opts.repeat[1]); }
  if (opts.flipX) { t.wrapS = THREE.RepeatWrapping; t.repeat.x = -1; t.offset.x = 1; }
  t.needsUpdate = true;
  if (opts.redrawOnFonts && typeof document !== 'undefined' && document.fonts && document.fonts.ready) {
    document.fonts.ready.then(() => { try { paint(); t.needsUpdate = true; } catch (e) {} }).catch(() => {});
  }
  return t;
}

// ---------------------------------------------------------------------------
// Canvas textures
// ---------------------------------------------------------------------------
function skyWindowTex() {
  return canvasTex(1024, 512, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0.00, '#5fa6e8');
    g.addColorStop(0.38, '#a9d2f4');
    g.addColorStop(0.62, '#e4f1fd');
    g.addColorStop(0.66, '#dcebf7');
    g.addColorStop(1.00, '#9fb5a8');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    // sun bloom
    const sun = ctx.createRadialGradient(w * 0.24, h * 0.2, 0, w * 0.24, h * 0.2, w * 0.42);
    sun.addColorStop(0, 'rgba(255,255,246,0.95)');
    sun.addColorStop(0.25, 'rgba(255,252,232,0.45)');
    sun.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = sun; ctx.fillRect(0, 0, w, h);
    // soft clouds
    const cloud = (x, y, rx, ry, a) => {
      ctx.save(); ctx.translate(x, y); ctx.scale(rx / ry, 1);
      const cg = ctx.createRadialGradient(0, 0, 0, 0, 0, ry);
      cg.addColorStop(0, `rgba(255,255,255,${a})`);
      cg.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = cg; ctx.beginPath(); ctx.arc(0, 0, ry, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    };
    cloud(w * 0.62, h * 0.26, 190, 48, 0.85);
    cloud(w * 0.70, h * 0.30, 120, 38, 0.75);
    cloud(w * 0.46, h * 0.18, 130, 34, 0.5);
    cloud(w * 0.86, h * 0.34, 110, 30, 0.6);
    // distant hills / greenery
    const hill = (pts, col) => {
      ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(0, h);
      pts.forEach(([x, y]) => ctx.lineTo(x * w, y * h));
      ctx.lineTo(w, h); ctx.closePath(); ctx.fill();
    };
    hill([[0, 0.70], [0.12, 0.62], [0.26, 0.67], [0.4, 0.60], [0.55, 0.66], [0.7, 0.61], [0.86, 0.67], [1, 0.63]], '#6f9d8b');
    hill([[0, 0.78], [0.1, 0.72], [0.22, 0.77], [0.36, 0.70], [0.5, 0.76], [0.66, 0.71], [0.8, 0.77], [1, 0.72]], '#4c7b62');
    hill([[0, 0.86], [0.2, 0.80], [0.42, 0.85], [0.62, 0.79], [0.82, 0.84], [1, 0.80]], '#35604c');
    // tree blobs
    const rnd = (() => { let s = 42; return () => ((s = (s * 16807) % 2147483647) / 2147483647); })();
    for (let i = 0; i < 26; i++) {
      const x = rnd() * w, y = h * (0.78 + rnd() * 0.1), r = 12 + rnd() * 22;
      ctx.fillStyle = `rgba(${34 + Math.floor(rnd() * 30)},${92 + Math.floor(rnd() * 40)},${64 + Math.floor(rnd() * 24)},0.9)`;
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    }
  });
}

function concreteWallTex(base = '#b9c3cf', joints = 6) {
  return canvasTex(1024, 512, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#93a0b1');
    g.addColorStop(0.25, base);
    g.addColorStop(0.78, '#cfd7e1');
    g.addColorStop(1, '#b3bdc9');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    // subtle concrete mottling
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 900; i++) {
      const v = 150 + Math.floor(rnd() * 70);
      ctx.fillStyle = `rgba(${v},${v + 4},${v + 10},${0.03 + rnd() * 0.05})`;
      ctx.fillRect(rnd() * w, rnd() * h, 4 + rnd() * 40, 3 + rnd() * 20);
    }
    // panel joints
    ctx.strokeStyle = 'rgba(70,82,98,0.34)'; ctx.lineWidth = 3;
    for (let i = 1; i < joints; i++) {
      const x = (w / joints) * i;
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 2;
    for (let i = 1; i < joints; i++) {
      const x = (w / joints) * i + 3;
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(70,82,98,0.25)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(0, h * 0.52); ctx.lineTo(w, h * 0.52); ctx.stroke();
  });
}

function logoWallTex() {
  return canvasTex(1024, 256, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.save();
    // slight italic shear like the reference wall lettering
    ctx.transform(1, 0, -0.16, 1, 44, 0);
    const text = 'APEX RACING';
    let size = 186;
    ctx.font = `italic 900 ${size}px ${FONT}`;
    let tw = ctx.measureText(text).width;
    if (tw > w - 90) {
      size = Math.floor(size * (w - 90) / tw);
      ctx.font = `italic 900 ${size}px ${FONT}`;
      tw = ctx.measureText(text).width;
    }
    const x = (w - 44 - tw) / 2;
    const y = h * 0.70;
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    // embossed channel letters: drop shadow (dark) -> highlight (light) -> face gradient
    ctx.fillStyle = 'rgba(22, 28, 38, 0.92)';
    ctx.fillText(text, x + 6, y + 8);
    ctx.fillStyle = 'rgba(244, 248, 253, 0.95)';
    ctx.fillText(text, x - 4, y - 4);
    const fg = ctx.createLinearGradient(0, y - size * 0.72, 0, y + 12);
    fg.addColorStop(0, '#58657a');
    fg.addColorStop(0.5, '#3c4658');
    fg.addColorStop(1, '#2a3342');
    ctx.fillStyle = fg;
    ctx.fillText(text, x, y);
    // thin accent slash under the wordmark
    ctx.fillStyle = 'rgba(255, 176, 32, 0.86)';
    ctx.fillRect(x + 8, y + 26, tw * 0.42, 9);
    ctx.restore();
  }, { redrawOnFonts: true, aniso: 8 });
}

function backdropTex() {
  // curved studio cyclorama: polished concrete + embossed APEX RACING + warm amber backlight, always behind the car
  return canvasTex(2048, 1024, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0.00, '#6f8298');
    g.addColorStop(0.18, '#9dacbe');
    g.addColorStop(0.48, '#c3cedb');
    g.addColorStop(0.80, '#d8e0e9');
    g.addColorStop(1.00, '#b6c2cf');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    // concrete mottling
    let seed = 23;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 1600; i++) {
      const v = 140 + Math.floor(rnd() * 70);
      ctx.fillStyle = `rgba(${v},${v + 5},${v + 12},${0.03 + rnd() * 0.05})`;
      ctx.fillRect(rnd() * w, rnd() * h, 6 + rnd() * 70, 4 + rnd() * 30);
    }
    // large panel joints
    ctx.strokeStyle = 'rgba(72, 86, 104, 0.3)'; ctx.lineWidth = 4;
    for (let i = 1; i < 12; i++) {
      const x = (w / 12) * i;
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)'; ctx.lineWidth = 2;
    for (let i = 1; i < 12; i++) {
      const x = (w / 12) * i + 4;
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
    }
    for (const yy of [0.33, 0.66]) {
      ctx.strokeStyle = 'rgba(72, 86, 104, 0.22)'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(0, h * yy); ctx.lineTo(w, h * yy); ctx.stroke();
    }
    // warm amber backlight rising from the bottom
    const glow = ctx.createRadialGradient(w * 0.5, h * 1.02, 30, w * 0.5, h * 1.02, w * 0.42);
    glow.addColorStop(0, 'rgba(255, 182, 92, 0.95)');
    glow.addColorStop(0.28, 'rgba(255, 172, 80, 0.55)');
    glow.addColorStop(0.62, 'rgba(255, 168, 76, 0.2)');
    glow.addColorStop(1, 'rgba(255, 170, 80, 0)');
    ctx.fillStyle = glow; ctx.fillRect(0, h * 0.42, w, h * 0.58);
    // amber emissive strip
    const stripG = ctx.createLinearGradient(w * 0.18, 0, w * 0.82, 0);
    stripG.addColorStop(0, 'rgba(255, 180, 94, 0)');
    stripG.addColorStop(0.14, 'rgba(255, 196, 120, 1)');
    stripG.addColorStop(0.5, 'rgba(255, 222, 168, 1)');
    stripG.addColorStop(0.86, 'rgba(255, 196, 120, 1)');
    stripG.addColorStop(1, 'rgba(255, 180, 94, 0)');
    ctx.fillStyle = stripG; ctx.fillRect(w * 0.18, h * 0.875, w * 0.64, 14);

    // embossed APEX RACING channel letters
    ctx.save();
    ctx.translate(w * 0.5, h * 0.555);
    ctx.transform(1, 0, -0.16, 1, 0, 0);
    const text = 'APEX RACING';
    let size = 150;
    ctx.font = `italic 900 ${size}px ${FONT}`;
    let tw = ctx.measureText(text).width;
    const target = w * 0.31;
    if (tw > target) {
      size = Math.floor(size * target / tw);
      ctx.font = `italic 900 ${size}px ${FONT}`;
      tw = ctx.measureText(text).width;
    }
    const x = -tw / 2, y = size * 0.34;
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = 'rgba(22, 28, 38, 0.9)';
    ctx.fillText(text, x + 6, y + 8);
    ctx.fillStyle = 'rgba(246, 250, 255, 0.92)';
    ctx.fillText(text, x - 4, y - 4);
    const fg = ctx.createLinearGradient(0, y - size * 0.7, 0, y + 12);
    fg.addColorStop(0, '#5a677c');
    fg.addColorStop(0.5, '#3d4759');
    fg.addColorStop(1, '#2a3342');
    ctx.fillStyle = fg;
    ctx.fillText(text, x, y);
    ctx.fillStyle = 'rgba(255, 176, 32, 0.88)';
    ctx.fillRect(x + 8, y + size * 0.16, tw * 0.42, 8);
    ctx.restore();
  }, { redrawOnFonts: true, aniso: 8, flipX: true });
}

function floorTex() {
  return canvasTex(1024, 1024, (ctx, w, h) => {
    ctx.fillStyle = '#a7b0bc'; ctx.fillRect(0, 0, w, h);
    let seed = 19;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    // 4x4 large polished concrete tiles
    const n = 4, s = w / n;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const v = 156 + Math.floor(rnd() * 26);
      ctx.fillStyle = `rgb(${v},${v + 6},${v + 14})`;
      ctx.fillRect(i * s + 2, j * s + 2, s - 4, s - 4);
    }
    for (let i = 0; i < 1400; i++) {
      const v = 130 + Math.floor(rnd() * 90);
      ctx.fillStyle = `rgba(${v},${v + 5},${v + 12},${0.03 + rnd() * 0.05})`;
      ctx.beginPath(); ctx.arc(rnd() * w, rnd() * h, 2 + rnd() * 16, 0, Math.PI * 2); ctx.fill();
    }
    ctx.strokeStyle = 'rgba(84, 94, 108, 0.55)'; ctx.lineWidth = 4;
    for (let i = 0; i <= n; i++) {
      ctx.beginPath(); ctx.moveTo(i * s, 0); ctx.lineTo(i * s, h); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, i * s); ctx.lineTo(w, i * s); ctx.stroke();
    }
  }, { repeat: [3, 3], aniso: 8 });
}

function warmGlowTex() {
  return canvasTex(256, 256, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, h, 0, 0);
    g.addColorStop(0, 'rgba(255, 178, 92, 0.95)');
    g.addColorStop(0.35, 'rgba(255, 170, 82, 0.5)');
    g.addColorStop(1, 'rgba(255, 170, 82, 0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  });
}

function coneTex() {
  return canvasTex(64, 256, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, 'rgba(255,248,232,0.55)');
    g.addColorStop(0.45, 'rgba(255,248,232,0.18)');
    g.addColorStop(1, 'rgba(255,248,232,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  });
}

function softEllipseTex() {
  return canvasTex(256, 256, (ctx, w, h) => {
    const g = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.45, 'rgba(255,255,255,0.42)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  });
}

function softShadowTex() {
  return canvasTex(256, 256, (ctx, w, h) => {
    const g = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    g.addColorStop(0, 'rgba(0,0,0,0.72)');
    g.addColorStop(0.42, 'rgba(0,0,0,0.46)');
    g.addColorStop(0.78, 'rgba(0,0,0,0.14)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  });
}

// ---------------------------------------------------------------------------
// Showroom
// ---------------------------------------------------------------------------
export function createShowroom(renderer) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0b1018);
  const envMap = getCarEnvMap();
  if (envMap) scene.environment = envMap;

  const camera = new THREE.PerspectiveCamera(38, 4 / 3, 0.1, 120);
  camera.position.set(6, 1.6, 4);

  const disposables = [];
  const track = (o) => { disposables.push(o); return o; };

  // ---------------- lights ----------------
  scene.add(new THREE.HemisphereLight(0xcfe2ff, 0x1a1f2a, 0.55));
  const sun = new THREE.DirectionalLight(0xdfe9ff, 0.8);
  sun.position.set(6.5, 9.5, 5.5);
  scene.add(sun);

  const spotDefs = [
    { pos: [3.1, 6.1, 3.3], tgt: [0, 0.55, 0.1], col: 0xfff1dd, intensity: 270, angle: 0.54, pen: 0.8 },
    { pos: [-3.8, 5.8, -2.6], tgt: [0, 0.7, 0], col: 0xa8d0ff, intensity: 150, angle: 0.6, pen: 0.9 },
    { pos: [-1.6, 4.6, 5.4], tgt: [0, 0.7, 0], col: 0xffd9aa, intensity: 105, angle: 0.62, pen: 0.9 },
  ];
  const spotTargets = [];
  const spotLights = [];
  for (const sd of spotDefs) {
    const sp = new THREE.SpotLight(sd.col, sd.intensity, 30, sd.angle, sd.pen, 2);
    sp.position.set(sd.pos[0], sd.pos[1], sd.pos[2]);
    const tgt = new THREE.Object3D();
    tgt.position.set(sd.tgt[0], sd.tgt[1], sd.tgt[2]);
    scene.add(tgt);
    sp.target = tgt;
    scene.add(sp);
    spotTargets.push(tgt);
    spotLights.push({ sp, base: sd.intensity });
  }
  // window sky light spilling into the hall
  const skyLight = new THREE.PointLight(0x9fc6ff, 24, 22, 2);
  skyLight.position.set(0.5, 3.2, -6.3);
  scene.add(skyLight);
  // warm amber backlight wash for the logo wall
  const amberA = new THREE.PointLight(0xffa653, 20, 11, 2);
  amberA.position.set(-5.4, 1.0, 1.2);
  scene.add(amberA);

  // ---------------- architecture ----------------
  // floor
  const floorMat = new THREE.MeshStandardMaterial({
    map: track(floorTex()), color: 0x6b778c, roughness: 0.2, metalness: 0.5, envMap: envMap || null, envMapIntensity: 1.2,
  });
  const floor = new THREE.Mesh(track(new THREE.PlaneGeometry(26, 26)), floorMat);
  floor.rotation.x = -Math.PI / 2;
  scene.add(floor);

  // ceiling (dark recessed slab)
  const ceilMat = new THREE.MeshStandardMaterial({ color: 0x0f131b, roughness: 0.85, metalness: 0.2 });
  const ceil = new THREE.Mesh(track(new THREE.PlaneGeometry(26, 26)), ceilMat);
  ceil.rotation.x = Math.PI / 2;
  ceil.position.y = 6.8;
  scene.add(ceil);
  // linear ceiling strip lights
  const stripMat = new THREE.MeshBasicMaterial({ color: 0xb9d2f2 });
  for (const x of [-4.2, -1.4, 1.4, 4.2]) {
    const strip = new THREE.Mesh(track(new THREE.BoxGeometry(0.16, 0.05, 13)), stripMat);
    strip.position.set(x, 6.76, 0.5);
    scene.add(strip);
  }

  // window wall (z = -8.4) — panoramic daylight glazing
  const winMat = new THREE.MeshBasicMaterial({ map: track(skyWindowTex()), color: 0x7f93b2, toneMapped: false });
  const winWall = new THREE.Mesh(track(new THREE.PlaneGeometry(17.2, 6.8)), winMat);
  winWall.position.set(0, 3.4, -8.4);
  scene.add(winWall);
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x171c26, roughness: 0.5, metalness: 0.6 });
  for (const x of [-8.5, -5.1, -1.7, 1.7, 5.1, 8.5]) {
    const mullion = new THREE.Mesh(track(new THREE.BoxGeometry(0.14, 6.8, 0.16)), frameMat);
    mullion.position.set(x, 3.4, -8.3);
    scene.add(mullion);
  }
  for (const y of [0.12, 2.35, 4.75, 6.78]) {
    const bar = new THREE.Mesh(track(new THREE.BoxGeometry(17.2, 0.14, 0.16)), frameMat);
    bar.position.set(0, y, -8.3);
    scene.add(bar);
  }
  // glass balustrade + rail in front of the glazing
  const glassMat = new THREE.MeshPhysicalMaterial({ color: 0x9fb8d8, roughness: 0.06, metalness: 0.0, transparent: true, opacity: 0.18, envMap: envMap || null, envMapIntensity: 1.2 });
  const balustrade = new THREE.Mesh(track(new THREE.PlaneGeometry(12.6, 1.05)), glassMat);
  balustrade.position.set(-0.8, 0.6, -6.9);
  scene.add(balustrade);
  const rail = new THREE.Mesh(track(new THREE.BoxGeometry(12.8, 0.07, 0.09)), frameMat);
  rail.position.set(-0.8, 1.15, -6.9);
  scene.add(rail);
  for (const x of [-6.9, -4.1, -1.3, 1.5, 4.3]) {
    const post = new THREE.Mesh(track(new THREE.BoxGeometry(0.07, 1.12, 0.07)), frameMat);
    post.position.set(x, 0.56, -6.9);
    scene.add(post);
  }

  // curved studio backdrop (cyclorama) behind the car — always framed behind the car from every orbit angle
  const CY_R = 7.0;
  const CY_CENTER = Math.PI + 1.55; // -x direction (directly behind the car at mid orbit)
  const CY_HALF = 1.02;
  const cyGeo = new THREE.CylinderGeometry(CY_R, CY_R, 6.9, 64, 1, true, CY_CENTER - CY_HALF, CY_HALF * 2);
  const cyMat = new THREE.MeshBasicMaterial({ map: track(backdropTex()), color: 0x7e8aa0, side: THREE.BackSide, toneMapped: false });
  const cyclorama = new THREE.Mesh(track(cyGeo), cyMat);
  cyclorama.position.y = 3.45;
  scene.add(cyclorama);
  // outer shell wall behind the cyclorama closes the room
  const shellWall = new THREE.Mesh(track(new THREE.PlaneGeometry(17.4, 6.8)), new THREE.MeshStandardMaterial({ color: 0x232c3a, roughness: 0.9 }));
  shellWall.rotation.y = Math.PI / 2;
  shellWall.position.set(-7.9, 3.4, 0);
  scene.add(shellWall);

  // rear wall (z = +8.4) — lounge side with sofa
  const rearTex = track(concreteWallTex('#aab5c3', 5));
  const rearWall = new THREE.Mesh(track(new THREE.PlaneGeometry(17.4, 6.8)), new THREE.MeshStandardMaterial({ map: rearTex, color: 0x74819a, roughness: 0.85 }));
  rearWall.rotation.y = Math.PI;
  rearWall.position.set(0, 3.4, 8.4);
  scene.add(rearWall);
  // window-side lounge bench + orange cushion (adds scale & life near the glazing)
  const sofaMat = new THREE.MeshStandardMaterial({ color: 0x2c3646, roughness: 0.86 });
  const cushionMat = new THREE.MeshStandardMaterial({ color: 0x5a6880, roughness: 0.9 });
  const sofa = new THREE.Group();
  const sBase = new THREE.Mesh(track(new THREE.BoxGeometry(2.3, 0.4, 0.85)), sofaMat); sBase.position.set(0, 0.2, 0); sofa.add(sBase);
  const sBack = new THREE.Mesh(track(new THREE.BoxGeometry(2.3, 0.42, 0.18)), sofaMat); sBack.position.set(0, 0.56, 0.36); sofa.add(sBack);
  for (const x of [-0.62, 0.12, 0.8]) {
    const c = new THREE.Mesh(track(new THREE.BoxGeometry(0.66, 0.14, 0.66)), cushionMat); c.position.set(x, 0.45, -0.04); sofa.add(c);
  }
  const pil = new THREE.Mesh(track(new THREE.BoxGeometry(0.38, 0.34, 0.12)), new THREE.MeshStandardMaterial({ color: 0xff941f, roughness: 0.8 }));
  pil.position.set(-0.72, 0.66, 0.2); pil.rotation.z = 0.14; sofa.add(pil);
  sofa.position.set(1.3, 0, -6.2);
  sofa.rotation.y = Math.PI + 0.12;
  scene.add(sofa);

  // right wall (behind camera) — neutral fill
  const rightWall = new THREE.Mesh(track(new THREE.PlaneGeometry(17.4, 6.8)), new THREE.MeshStandardMaterial({ color: 0x1f2733, roughness: 0.9 }));
  rightWall.rotation.y = -Math.PI / 2;
  rightWall.position.set(8.7, 3.4, 0);
  scene.add(rightWall);

  // planter with greenery along the window
  const planterMat = new THREE.MeshStandardMaterial({ color: 0x1b212b, roughness: 0.7 });
  const planter = new THREE.Mesh(track(new THREE.BoxGeometry(3.4, 0.62, 0.85)), planterMat);
  planter.position.set(4.6, 0.31, -7.55);
  scene.add(planter);
  const leafMats = [0x1f4430, 0x28573c, 0x18382a].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.92 }));
  for (let i = 0; i < 7; i++) {
    const b = new THREE.Mesh(track(new THREE.SphereGeometry(0.5, 12, 10)), leafMats[i % 3]);
    b.scale.set(0.95 + (i % 3) * 0.2, 0.8 + (i % 2) * 0.25, 0.8);
    b.position.set(3.25 + i * 0.45, 0.86 + (i % 2) * 0.14, -7.5 + (i % 2) * 0.1);
    scene.add(b);
  }

  // display pad under the car (glossy disc + thin light ring)
  const padMat = new THREE.MeshStandardMaterial({ color: 0x485468, roughness: 0.18, metalness: 0.55, envMap: envMap || null, envMapIntensity: 1.25 });
  const pad = new THREE.Mesh(track(new THREE.CylinderGeometry(3.5, 3.56, 0.05, 72)), padMat);
  pad.position.y = 0.025;
  scene.add(pad);
  const ringMat = new THREE.MeshBasicMaterial({ color: 0x9fe6ff, transparent: true, opacity: 0.55 });
  const ring = new THREE.Mesh(track(new THREE.TorusGeometry(3.5, 0.022, 8, 100)), ringMat);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.056;
  scene.add(ring);
  // soft glossy sheen beneath the car
  const sheenMat = new THREE.MeshBasicMaterial({ map: track(softEllipseTex()), color: 0x9fc4ff, transparent: true, opacity: 0.16, depthWrite: false, blending: THREE.AdditiveBlending });
  const sheen = new THREE.Mesh(track(new THREE.PlaneGeometry(7.4, 9.4)), sheenMat);
  sheen.rotation.x = -Math.PI / 2;
  sheen.position.set(0, 0.06, 0);
  scene.add(sheen);
  // soft radial contact shadow under the car (the car's own hard shadow plane is hidden in studio mode)
  const carShadowMat = new THREE.MeshBasicMaterial({ map: track(softShadowTex()), transparent: true, opacity: 0.82, depthWrite: false });
  const carShadow = new THREE.Mesh(track(new THREE.PlaneGeometry(3.5, 6.2)), carShadowMat);
  carShadow.rotation.x = -Math.PI / 2;
  carShadow.position.set(0, 0.062, -0.05);
  scene.add(carShadow);

  // visible spotlight fixtures + soft light cones
  const fixtureMat = new THREE.MeshStandardMaterial({ color: 0x0d1017, roughness: 0.5, metalness: 0.6 });
  const coneMatTex = track(coneTex());
  const coneMat = new THREE.MeshBasicMaterial({ map: coneMatTex, color: 0xffe9c8, transparent: true, opacity: 0.22, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
  for (const sd of spotDefs.slice(0, 2)) {
    const fx = new THREE.Mesh(track(new THREE.CylinderGeometry(0.2, 0.26, 0.28, 16)), fixtureMat);
    fx.position.set(sd.pos[0], 6.55, sd.pos[2]);
    scene.add(fx);
    const pole = new THREE.Mesh(track(new THREE.CylinderGeometry(0.035, 0.035, 0.3, 8)), fixtureMat);
    pole.position.set(sd.pos[0], 6.68, sd.pos[2]);
    scene.add(pole);
    // light cone from fixture to target
    const from = new THREE.Vector3(sd.pos[0], 6.4, sd.pos[2]);
    const to = new THREE.Vector3(sd.tgt[0], sd.tgt[1], sd.tgt[2]);
    const dir = to.clone().sub(from);
    const len = dir.length();
    const coneGeo = new THREE.ConeGeometry(2.1, len, 28, 1, true);
    coneGeo.translate(0, -len / 2, 0); // apex at origin, opens downward (-y)
    const cone = new THREE.Mesh(track(coneGeo), coneMat);
    cone.position.copy(from);
    cone.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), dir.normalize());
    scene.add(cone);
  }

  // ---------------- car instance ----------------
  let car = null;
  let carId = null;
  let carAppearance = null;
  // v7 · strictly separated two-phase slide swap — the turntable never holds more than ONE car:
  //   phase 'out' (160ms): current car accelerates off-frame + fades → disposed
  //   phase 'in'  (260ms): next car is built, slides in from the opposite side and brakes to a stop
  let swap = null;        // { phase: 'out' | 'in', t, dir, outDur, inDur, appearance }
  let swapOut = null;     // outgoing car group — alive only during the 'out' phase
  let pulse = 0;          // spotlight pulse triggered by a car change (0..1)
  const CAR_Y = 0.055;
  const SLIDE_OUT_DUR = 0.16;
  const SLIDE_IN_DUR = 0.26;
  const fadedMats = [];   // materials touched by the out-fade (restored before the model is disposed)

  function fadeCar(c, k) {
    if (!c) return;
    c.group.traverse((o) => {
      if (!o.material) return;
      const ms = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of ms) {
        if (!m.userData.__fadeBase) m.userData.__fadeBase = { op: m.opacity, tr: m.transparent };
        if (!m.__fadeTracked) { m.__fadeTracked = true; fadedMats.push(m); }
        m.opacity = m.userData.__fadeBase.op * k;
        m.transparent = true;
      }
    });
  }
  function unfadeAll() {
    for (const m of fadedMats) {
      const b = m.userData.__fadeBase;
      if (b) { m.opacity = b.op; m.transparent = b.tr; }
      delete m.userData.__fadeBase;
      m.__fadeTracked = false;
    }
    fadedMats.length = 0;
  }

  // Remove EVERY car group currently on stage (outgoing + incoming) → clean slate, at most 1 car afterwards.
  function disposeStage() {
    unfadeAll();
    if (swapOut) { scene.remove(swapOut.group); disposeCarModel(swapOut); swapOut = null; }
    if (car) { scene.remove(car.group); disposeCarModel(car); car = null; }
    swap = null;
  }

  function buildAndPlace(appearance, enter, dir = 1, dur = SLIDE_IN_DUR) {
    carId = appearance.carId;
    carAppearance = { ...appearance };
    carZoom = appearance.kind === 'f1' ? 1.17 : appearance.kind === 'drift' ? 1.02 : 1.0;
    const built = buildCar(appearance.kind, {
      color: appearance.color,
      accent: appearance.accent,
      wheelColor: appearance.wheelColor,
      spoiler: appearance.spoiler,
      wheelStyle: appearance.wheelStyle,
      exhaust: appearance.exhaust,
      neon: appearance.neon,
      decal: appearance.decal,
      tier: appearance.tier || 0,
      bodyKit: appearance.bodyKit || 'stock',
      carId: appearance.carId || null,
      studio: true,
      roadPool: false,
      night: false,
    });
    built.group.position.set(0, CAR_Y, 0);
    if (built.shadow) built.shadow.visible = false; // studio uses its own soft radial shadow
    if (built.headPool) built.headPool.visible = false;
    built.group.userData.basePos = built.group.position.clone();
    built.group.userData.baseScale = built.group.scale.clone();
    car = built;
    if (enter) {
      // waits just outside the frame on the side the outgoing car came from (brakes in on ease-out)
      car.group.position.set(dir * 0.45, CAR_Y, -dir * 8.4);
      car.group.scale.copy(car.group.userData.baseScale).multiplyScalar(0.9);
      car.group.rotation.x = 0.06;
      swap = { phase: 'in', t: 0, dir, outDur: SLIDE_OUT_DUR, inDur: dur };
      pulse = 1;
    }
    scene.add(car.group);
    spinAngle = 0;
  }

  // opts.animate + opts.dir (+1 = next → new car enters from the left, old exits right)
  function setCar(appearance, opts = {}) {
    if (!appearance) return;
    // fast path: same car already settled on stage → only refresh paint / wheels / neon
    if (!swap && car && carId === appearance.carId && !opts.force) {
      const prev = carAppearance || {};
      const geomSame = prev.kind === appearance.kind && prev.spoiler === appearance.spoiler
        && prev.wheelStyle === appearance.wheelStyle && prev.exhaust === appearance.exhaust
        && (prev.tier || 0) === (appearance.tier || 0)
        && String(prev.decal) === String(appearance.decal) && prev.neonId === appearance.neonId;
      if (geomSame) { updateAppearance(appearance); return; }
    }
    const dir = opts.dir || 1;
    const wantAnimate = !!opts.animate && dir !== 0;

    if (swap) {
      // rapid ‹ / › taps mid-transition: immediately dispose every leftover group, then show only the newest car
      disposeStage();
      if (wantAnimate) buildAndPlace(appearance, true, dir, SLIDE_IN_DUR * 0.85);
      else buildAndPlace(appearance, false);
      return;
    }

    if (car && wantAnimate) {
      // Phase 1 — the outgoing car leaves alone (slide + fade, 160ms). The next car is NOT built yet,
      // so two cars can never share the turntable.
      swapOut = car; car = null;
      swapOut.group.userData.basePos = swapOut.group.position.clone();
      swapOut.group.userData.baseScale = swapOut.group.scale.clone();
      swapOut.group.userData.baseRotX = swapOut.group.rotation.x;
      fadeCar(swapOut, 1);
      swap = { phase: 'out', t: 0, dir, outDur: opts.outDur || SLIDE_OUT_DUR, inDur: opts.inDur || SLIDE_IN_DUR, appearance: { ...appearance } };
      pulse = 1;
      return;
    }

    // instant switch (no animation, first car, or no previous car on stage)
    disposeStage();
    buildAndPlace(appearance, false);
  }

  // fast-path updates (paint / wheel colour / neon) without rebuilding geometry
  function updateAppearance(appearance) {
    if (!car || !appearance) return;
    const prev = carAppearance || {};
    carAppearance = { ...appearance };
    if (appearance.color !== prev.color) car.bodyMat.color.setHex(appearance.color);
    if (appearance.accent !== prev.accent) car.accentMat.color.setHex(appearance.accent);
    if (appearance.wheelColor !== prev.wheelColor) {
      if (car.rimMat) car.rimMat.color.setHex(appearance.wheelColor);
      else car.rimMat = car.sh.rimMat;
    }
    if (appearance.neon !== prev.neon) {
      if (car.neonGroup) {
        if (appearance.neon) {
          car.neonGroup.visible = true;
          for (const m of car.neonMats) m.color.setHex(appearance.neon);
        } else {
          car.neonGroup.visible = false;
        }
      }
    }
  }

  // ---------------- cinematic orbit camera ----------------
  const ORBIT = {
    mid: 1.55, amp: 0.80,
    min: 0.6, max: 2.55,
    period: 17,
    lookY: 0.62,
  };
  let time = 0;
  let theta = ORBIT.mid;
  let camH = 1.56;
  let dragging = false;
  let manual = false;
  let manualTheta = ORBIT.mid, manualH = 1.58, returnBlend = 0;
  let lastTouch = -99; // wall-clock seconds (performance.now) so the 2.5s auto-resume matches real time at any fps
  const wallNow = () => (typeof performance !== 'undefined' ? performance.now() : Date.now()) / 1000;
  let dragX = 0, dragY = 0, dragT = -1;
  let manualVel = 0;            // rad/s — released drag keeps coasting and decays (weighty turntable feel)
  const DRAG_SENS = 0.075;      // user feedback: previous drag felt way too fast → about 1/3 of the old feel after the extra factor below
  const DRAG_BASE = 0.55;       // fine-tune so a half-screen swipe ≈ 100° of turntable rotation (heavy, premium)
  // effective: dx * (2.2/curR) * 0.42 * DRAG_SENS * DRAG_BASE  ≈ 0.0065 rad per px
  const MAX_VEL = 1.7;          // rad/s cap for the inertia fling
  const VEL_DECAY = 3.4;        // exponential damping per second after release
  const THETA_MIN = ORBIT.min - 0.35, THETA_MAX = ORBIT.max + 0.35;
  let baseR = 7.4;
  let carZoom = 1;      // F1 cars are longer/wider → frame slightly further back in the showroom
  let viewW = 1024, viewH = 768, shiftY = 0, shiftXPx = 0;
  let spinAngle = 0;
  const lookTarget = new THREE.Vector3(0, ORBIT.lookY, 0);

  const w = (Math.PI * 2) / ORBIT.period;
  const autoTheta = (t) => ORBIT.mid + ORBIT.amp * Math.sin(t * w);
  const autoH = (t) => 1.58 + 0.28 * Math.sin(t * w * 2 + 0.7) + 0.1 * Math.sin(t * w + 1.9);
  const autoR = (t) => baseR * carZoom * (1 + 0.04 * Math.cos(t * w * 1.5 + 0.4));

  function applyCamera() {
    // when a side drawer covers part of the screen the car is shifted left and slightly zoomed out to stay fully framed
    const zoomOut = 1 + (Math.abs(shiftXPx) / Math.max(1, viewW)) * 0.95;
    const R = autoR(time) * zoomOut;
    camera.position.set(Math.sin(theta) * R, camH, Math.cos(theta) * R);
    lookTarget.set(0, ORBIT.lookY, 0);
    camera.lookAt(lookTarget);
  }

  function applyViewOffset() {
    camera.setViewOffset(viewW, viewH, shiftXPx, shiftY, viewW, viewH);
    camera.updateProjectionMatrix();
  }
  function resize(width, height) {
    viewW = Math.max(1, width); viewH = Math.max(1, height);
    const aspect = viewW / viewH;
    camera.aspect = aspect;
    baseR = clamp(7.25 + (aspect - 1.333) * 3.1, 7.25, 9.7);
    // nudge the car slightly upward so the bottom action bar never hides the wheels
    const phone = aspect > 1.8 || viewH < 480;
    shiftY = Math.round(viewH * (phone ? 0.055 : 0.045));
    applyViewOffset();
  }
  // shift the rendered showroom horizontally (px) so the car stays centered in the area not covered by a drawer
  // signed: negative px shifts the car to the RIGHT (dealership left spec card), positive to the LEFT (right drawer)
  function setViewShift(px) {
    const next = clamp(Math.round(px), -Math.round(viewW * 0.3), Math.round(viewW * 0.4));
    if (next === shiftXPx) return;
    shiftXPx = next;
    applyViewOffset();
  }

  function update(dt) {
    time += dt;
    const aT = autoTheta(time);
    const aH = autoH(time);
    if (manual) {
      const idleWall = wallNow() - lastTouch;
      if (!dragging && idleWall > 2.5) {
        // smoothly rejoin the cinematic orbit (eased blend over ~1s, no jump)
        returnBlend = Math.min(1, returnBlend + dt / 0.9);
        const k = returnBlend * returnBlend * (3 - 2 * returnBlend);
        theta = manualTheta + (aT - manualTheta) * k;
        camH = manualH + (aH - manualH) * k;
        manualVel = 0;
        if (returnBlend >= 1) { manual = false; returnBlend = 0; }
      } else {
        // inertia after release: keep turning gently and decay exponentially (heavy, high-end turntable)
        if (!dragging && Math.abs(manualVel) > 0.0004) {
          manualTheta = clamp(manualTheta + manualVel * dt, THETA_MIN, THETA_MAX);
          manualVel *= Math.exp(-VEL_DECAY * dt);
        }
        theta = manualTheta;
        camH = manualH;
      }
    } else {
      theta = aT;
      camH = aH;
    }
    theta = clamp(theta, THETA_MIN, THETA_MAX);
    camH = clamp(camH, 0.95, 2.9);
    applyCamera();
    // car-change slide: two strictly separated phases so the turntable never shows two cars
    //   'out': outgoing car accelerates off-frame + fades (k² easing) → disposed at the end
    //   'in' : new car slides in from the opposite side and brakes to a stop (cubic ease-out)
    if (swap) {
      swap.t += dt;
      if (swap.phase === 'out') {
        if (!swapOut) {
          const app = swap.appearance, d = swap.dir, dur = swap.inDur;
          swap = null;
          buildAndPlace(app, true, d, dur);
        } else {
          const k = Math.min(1, swap.t / swap.outDur);
          const dir = swap.dir;
          const eIn = k * k;                       // accelerate away
          const g = swapOut.group;
          const bp = g.userData.basePos, bs = g.userData.baseScale;
          g.position.z = (bp ? bp.z : 0) + dir * 9.2 * eIn;
          g.position.x = dir * 0.55 * eIn;
          if (bs) g.scale.copy(bs).multiplyScalar(1 - 0.14 * eIn);
          g.rotation.x = (g.userData.baseRotX || 0) + 0.05 * eIn;
          fadeCar(swapOut, 1 - k * k);
          if (k >= 1) {
            // fully off-frame + faded: dispose the outgoing car, then build & slide in the next one
            unfadeAll();
            scene.remove(g); disposeCarModel(swapOut); swapOut = null;
            const app = swap.appearance, d = swap.dir, dur = swap.inDur;
            swap = null;
            buildAndPlace(app, true, d, dur);
          }
        }
      } else if (swap.phase === 'in') {
        const k = Math.min(1, swap.t / swap.inDur);
        if (car) {
          const dir = swap.dir;
          const eOut = 1 - Math.pow(1 - k, 3);     // brake to a stop
          car.group.position.z = -dir * 8.4 * (1 - eOut);
          car.group.position.x = dir * 0.45 * (1 - eOut);
          if (car.group.userData.baseScale) {
            car.group.scale.copy(car.group.userData.baseScale)
              .multiplyScalar(0.9 + 0.1 * eOut + 0.018 * Math.sin(Math.PI * k));
          }
          car.group.rotation.x = 0.06 * (1 - eOut) * Math.max(0, 1 - k);
        }
        if (k >= 1) {
          if (car) {
            const bp = car.group.userData.basePos;
            car.group.position.set(bp ? bp.x : 0, CAR_Y, bp ? bp.z : 0);
            if (car.group.userData.baseScale) car.group.scale.copy(car.group.userData.baseScale);
            car.group.rotation.x = 0;
          }
          swap = null;
        }
      }
    }
    // spotlight pulse on car change
    if (pulse > 0) {
      pulse = Math.max(0, pulse - dt * 1.9);
      const bump = 1 + 0.55 * pulse * pulse + 0.06 * Math.sin(time * 20) * pulse;
      for (const L of spotLights) L.sp.intensity = L.base * bump;
    }
    // gentle showroom turntable life: wheels idle + subtle brake glow pulse off
    if (car) {
      spinAngle += dt * 0.35;
      for (const wh of car.wheels) wh.spin.rotation.x = Math.sin(spinAngle) * 0.02;
    }
    ringMat.opacity = 0.55 + 0.2 * Math.sin(time * 1.1) + 0.25 * pulse;
  }

  function dragStart(x, y) {
    dragging = true; manual = true; returnBlend = 0; manualVel = 0; dragT = -1;
    manualTheta = theta; manualH = camH;
    dragX = x; dragY = y;
    lastTouch = wallNow();
  }
  function dragMove(x, y) {
    if (!dragging) return;
    const now = wallNow();
    const dx = x - dragX, dy = y - dragY;
    dragX = x; dragY = y;
    const curR = Math.max(baseR * 0.8, 5);
    // 37% of the previous sensitivity: the car turns much more gently and stays controllable
    const dTheta = -dx * (2.2 / curR) * 0.42 * DRAG_SENS * DRAG_BASE;
    manualTheta = clamp(manualTheta + dTheta, THETA_MIN, THETA_MAX);
    manualH = clamp(manualH + dy * 0.0045 * 0.55, 1.0, 2.7);
    const dtM = dragT >= 0 ? clamp(now - dragT, 0.008, 0.06) : 0.016;
    dragT = now;
    const v = clamp(dTheta / dtM, -MAX_VEL, MAX_VEL);
    manualVel = manualVel * 0.6 + v * 0.4;
    theta = manualTheta; camH = manualH;
    lastTouch = now;
    applyCamera();
  }
  function dragEnd() {
    if (!dragging) return;
    dragging = false;
    returnBlend = 0;
    const now = wallNow();
    if (dragT < 0 || now - dragT > 0.14) manualVel = 0;   // no fling when the finger rested before lifting
    lastTouch = now;
  }
  // mouse wheel / trackpad scroll gently rotates the turntable (same soft feel)
  function dragWheel(delta) {
    manual = true; dragging = false; returnBlend = 0;
    manualTheta = clamp(manualTheta - (Number(delta) || 0) * 0.0007, THETA_MIN, THETA_MAX);
    manualVel = 0;
    theta = manualTheta; camH = manualH;
    lastTouch = wallNow();
    applyCamera();
  }

  function render() {
    renderer.render(scene, camera);
  }

  function getState() {
    return {
      theta: Math.round(theta * 1000) / 1000,
      autoTheta: Math.round(autoTheta(time) * 1000) / 1000,
      manual, dragging,
      swap: swap ? Math.round(Math.min(1, swap.t / (swap.phase === 'out' ? swap.outDur : swap.inDur)) * 100) / 100 : null,
      swapDir: swap ? swap.dir : 0,
      swapPhase: swap ? swap.phase : null,
      stageCars: (car ? 1 : 0) + (swapOut ? 1 : 0),
      velocity: Math.round(manualVel * 1000) / 1000,
      idle: Math.round((wallNow() - lastTouch) * 100) / 100,
      height: Math.round(camH * 1000) / 1000,
      carId,
      kind: car ? car.kind : null,
      bodyHex: car ? '#' + car.bodyMat.color.getHexString() : null,
      wheelHex: car && car.rimMat ? '#' + car.rimMat.color.getHexString() : null,
      spoiler: car ? car.spoiler : null,
      wheelStyle: car ? car.wheelStyle : null,
      exhaust: car ? car.exhaust : null,
      tier: car ? (car.tier | 0) : null,
      bodyKit: car ? car.bodyKit : null,
      neonOn: !!(car && car.neonGroup && car.neonGroup.visible),
      camPos: camera.position.toArray().map((n) => Math.round(n * 100) / 100),
      baseR: Math.round(baseR * 100) / 100,
      aspect: Math.round(camera.aspect * 1000) / 1000,
    };
  }

  function dispose() {
    unfadeAll();
    if (swapOut) { scene.remove(swapOut.group); disposeCarModel(swapOut); swapOut = null; }
    if (car) { scene.remove(car.group); disposeCarModel(car); car = null; }
    swap = null;
    for (const d of disposables) { if (d && d.dispose) d.dispose(); }
    disposables.length = 0;
  }

  applyCamera();

  return { scene, camera, setCar, updateAppearance, update, render, resize, setViewShift, dragStart, dragMove, dragEnd, dragWheel, getState, dispose };
}
