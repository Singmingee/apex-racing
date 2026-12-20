// APEX RACING v10 — real .glb vehicle registry (32 verified models, lazy-loaded from assets/models)
// Every entry keeps its author / license credit for the in-game CREDITS screen and assets/CREDITS.md.
// yaw: rotation applied to the raw GLB around Y so the nose faces +Z (game forward).
const D2R = Math.PI / 180;

export const MODEL_DB = {
  // ---------------- TARMAC (MIT runtime changes; models CC0 / CC BY 4.0) ----------------
  tr_f1_2025: {
    file: 'tr_f1_2025.glb', len: 5.44, tris: 195995, yaw: 0,
    paint: ['EXT_PAINT_PRIMARY'], accent: ['EXT_PAINT_ACCENT'], rim: ['EXT_RIM'], head: ['EXT_clearled_security'], tail: ['indicator_lights'],
    credit: { title: 'LC25 Prototype (F1 2025)', author: 'shunqi · steering wheel DeX', source: 'sketchfab.com', license: 'CC BY 4.0' },
  },
  tr_f1_2026: {
    file: 'tr_f1_2026.glb', len: 5.39, tris: 177190, yaw: 0,
    paint: ['EXT_PAINT_PRIMARY'], accent: ['EXT_PAINT_ACCENT'], rim: ['EXT_RIM'], head: ['EXT_clearled_security'], tail: ['indicator_lights'],
    credit: { title: 'LC26 Prototype (F1 2026 concept)', author: 'Qvist Designs · steering wheel DeX', source: 'qvistdesigns.framer.website', license: 'CC BY 4.0' },
  },
  tr_lmdh: {
    file: 'tr_lmdh.glb', len: 5.10, tris: 90300, yaw: 0,
    paint: ['paint_primary'], accent: ['paint_accent'], rim: ['rim_alloy'], head: ['light_003'], tail: ['light_002'],
    credit: { title: 'LC-LMDH Endurance Prototype', author: 'kilianhoffmann13', source: 'sketchfab.com', license: 'CC BY 4.0' },
  },
  tr_296gt3: {
    file: 'tr_296gt3.glb', len: 4.90, tris: 98708, yaw: -90 * D2R,
    paint: ['RossoCorsa'], accent: ['StripeWhite'], rim: ['Rim'], head: ['Headlight'], tail: ['Taillight'],
    credit: { title: 'Ferrari 296 GT3', author: 'WillItBlender', source: 'willitblender.dev', license: 'CC0 1.0' },
  },
  tr_911gt3: {
    file: 'tr_911gt3.glb', len: 4.75, tris: 176956, yaw: 0,
    paint: ['Racing yellow clearcoat'], accent: ['GT3 RS side stripe artwork'], rim: ['Forged graphite aluminum'], head: ['LED white'], tail: ['Ruby red tail LEDs'],
    credit: { title: 'Porsche 911 GT3 RS (992)', author: 'WillItBlender', source: 'willitblender.dev', license: 'CC0 1.0' },
  },
  tr_vxr12: {
    file: 'tr_vxr12.glb', len: 4.60, tris: 159952, yaw: 0,
    paint: ['paint'], accent: ['caliper'], rim: ['rim_paint'], head: [], tail: [],
    credit: { title: 'VXR-12 Mid-Engine Supercar', author: 'tevy.dev', source: 'tevy.dev/models/supercar', license: 'CC0 1.0' },
  },
  tr_egt: {
    file: 'tr_egt.glb', len: 4.68, tris: 125676, yaw: 0,
    paint: ['paint_body', 'paint'], accent: ['caliper'], rim: ['rim_paint'], head: ['light_front'], tail: ['light_rear'],
    credit: { title: 'E-GT Electric Grand Tourer', author: 'tevy.dev', source: 'tevy.dev/models/electric-gt', license: 'CC0 1.0' },
  },
  tr_v8_69: {
    file: 'tr_v8_69.glb', len: 4.90, tris: 54908, yaw: 0,
    paint: ['paint_body', 'paint'], accent: ['stripe_body'], rim: ['rim_paint'], head: ['light_front_body'], tail: ['light_rear_body'],
    credit: { title: "V8 '69 Muscle Car", author: 'tevy.dev', source: 'tevy.dev/models/muscle-car', license: 'CC0 1.0' },
  },
  tr_gt: {
    file: 'tr_gt.glb', len: 4.64, tris: 42954, yaw: 0,
    paint: ['Paint_Red'], accent: ['Caliper'], rim: ['Alloy'], head: ['Headlight'], tail: ['Taillight'],
    credit: { title: 'Sports Coupe (red)', author: 'WillItBlender', source: 'willitblender.dev', license: 'CC0 1.0' },
  },
  // ---------------- three.js examples ----------------
  fr_458: {
    file: 'fr_458.glb', len: 4.53, tris: 358788, yaw: 0,
    paint: ['Body_Color'], accent: ['Ferrari_Yellow'], rim: ['metal_gray'], head: ['Projector_Glass'], tail: ['Taillight_Glass'],
    credit: { title: 'Ferrari 458 Italia', author: 'three.js examples contributors', source: 'github.com/mrdoob/three.js', license: 'MIT' },
  },
  // ---------------- game-rhyflitzer (MIT code; models CC BY 4.0) ----------------
  rh_chiron: {
    file: 'rh_chiron.glb', len: 4.51, tris: 30182, yaw: -90 * D2R,
    paint: ['Paint'], accent: ['DarkBlue'], rim: ['Chrome'], head: ['LampHead'], tail: ['LampTail'],
    credit: { title: 'Hypercar (low-poly)', author: 'ALIEEEN (via game-rhyflitzer)', source: 'sketchfab.com/ALIEEEN', license: 'CC BY 4.0' },
  },
  rh_p1: {
    file: 'rh_p1.glb', len: 4.58, tris: 28188, yaw: -90 * D2R,
    paint: ['Paint'], accent: ['Caliper'], rim: ['Rim'], head: ['LampHead'], tail: ['LampTail'],
    credit: { title: 'McLaren P1 (low-poly)', author: 'hartwelkisaka (via game-rhyflitzer)', source: 'sketchfab.com/hartwelkisaka', license: 'CC BY 4.0' },
  },
  rh_dmc: {
    file: 'rh_dmc.glb', len: 4.26, tris: 7682, yaw: -90 * D2R,
    paint: ['Steel'], accent: ['Rim'], rim: ['Rim'], head: ['LampHead'], tail: ['LampTail'],
    credit: { title: 'DeLorean DMC-12 (low-poly)', author: 'JEX-D (via game-rhyflitzer)', source: 'sketchfab.com/JEX-D', license: 'CC BY 4.0' },
  },
  rh_xke: {
    file: 'rh_xke.glb', len: 4.44, tris: 27216, yaw: -90 * D2R,
    paint: ['Paint'], accent: ['Chrome'], rim: ['Chrome'], head: ['LampHead'], tail: ['LampTail'],
    credit: { title: '1962 Jaguar XKE Coupe (low-poly)', author: 'tonielpro520 (via game-rhyflitzer)', source: 'sketchfab.com/tonielpro520', license: 'CC BY 4.0' },
  },
  rh_boxer: {
    file: 'rh_boxer.glb', len: 4.39, tris: 17119, yaw: -90 * D2R,
    paint: ['Body'], accent: ['Rim'], rim: ['Rim'], head: ['LampHead'], tail: ['LampTail'],
    credit: { title: '2006 Impreza WRX STI (low-poly)', author: 'iammoney45 (via game-rhyflitzer)', source: 'sketchfab.com/iammoney45', license: 'CC BY 4.0' },
  },
  rh_knight: {
    file: 'rh_knight.glb', len: 4.85, tris: 12863, yaw: -90 * D2R,
    paint: ['Body'], accent: ['Hub'], rim: ['Hub'], head: ['LampHead'], tail: ['LampTail'],
    credit: { title: 'Knight Rider style coupe (low-poly)', author: 'thenerdybirdy (via game-rhyflitzer)', source: 'sketchfab.com/thenerdybirdy', license: 'CC BY 4.0' },
  },
  rh_bulldog: {
    file: 'rh_bulldog.glb', len: 5.54, tris: 16923, yaw: -90 * D2R,
    paint: ['Livery'], accent: ['Chrome'], rim: [], head: ['LampHead'], tail: ['LampTail'],
    credit: { title: 'Classic Sedan (low-poly)', author: 'popit228fm (via game-rhyflitzer)', source: 'sketchfab.com/popit228fm', license: 'CC BY 4.0' },
  },
  rh_beetle: {
    file: 'rh_beetle.glb', len: 3.81, tris: 38321, yaw: -90 * D2R,
    paint: ['Body'], accent: ['Trim'], rim: [], head: ['LampHead'], tail: ['LampTail'],
    credit: { title: 'VW Beetle (low-poly)', author: 'Libau Media (via game-rhyflitzer)', source: 'sketchfab.com/robinmikart', license: 'CC BY 4.0' },
  },
  // ---------------- drcollect/collect-cars (CC BY 4.0) ----------------
  cc_hypercar: {
    file: 'cc_hypercar.glb', len: 4.72, tris: 196500, yaw: 0,
    paint: ['Paint_SatinGraphite'], accent: ['Trim_Black'], rim: ['Wheel_Disc'], head: ['Light_White'], tail: ['Light_Red'],
    credit: { title: 'Concept Hypercar', author: 'drcollect', source: 'github.com/drcollect/collect-cars', license: 'CC BY 4.0' },
  },
  cc_endurance: {
    file: 'cc_endurance.glb', len: 4.91, tris: 247752, yaw: 0,
    paint: ['Paint_SatinGraphite'], accent: ['Trim_Black'], rim: ['Metal_Brushed'], head: ['Light_White'], tail: ['Light_Red'],
    credit: { title: 'Concept Endurance Prototype', author: 'drcollect', source: 'github.com/drcollect/collect-cars', license: 'CC BY 4.0' },
  },
  cc_streamliner: {
    file: 'cc_streamliner.glb', len: 5.22, tris: 389520, yaw: 0,
    paint: ['Streamliner_LiquidGraphite.001'], accent: ['Streamliner_BrightRing'], rim: ['Metal_Brushed'], head: ['Light_White'], tail: ['Light_White'],
    credit: { title: 'Concept Streamliner', author: 'drcollect', source: 'github.com/drcollect/collect-cars', license: 'CC BY 4.0' },
  },
  cc_wedge: {
    file: 'cc_wedge.glb', len: 4.43, tris: 71240, yaw: 0,
    paint: ['Wedge_Paint'], accent: ['Metal_Brushed'], rim: ['Metal_Brushed'], head: ['Light_White'], tail: ['Light_Red'],
    credit: { title: 'Concept 80s Wedge', author: 'drcollect', source: 'github.com/drcollect/collect-cars', license: 'CC BY 4.0' },
  },
  cc_rally: {
    file: 'cc_rally.glb', len: 4.65, tris: 127812, yaw: 0,
    paint: ['Paint_SatinGraphite'], accent: ['Metal_Brushed'], rim: ['Wheel_Disc'], head: ['Light_White'], tail: ['Light_White'],
    credit: { title: 'Concept Rally-Raid', author: 'drcollect', source: 'github.com/drcollect/collect-cars', license: 'CC BY 4.0' },
  },
  // ---------------- zuujis-cc0 (CC0 1.0) ----------------
  zj_bluehour: {
    file: 'zj_bluehour.glb', len: 4.63, tris: 24355, yaw: 0,
    paint: ['paint'], accent: ['rim'], rim: ['rim'], head: ['headlight'], tail: ['taillight'],
    credit: { title: 'Bluehour racer', author: 'Zuujis (Codex)', source: 'github.com/zuujis-cc0', license: 'CC0 1.0' },
  },
  zj_broadside: {
    file: 'zj_broadside.glb', len: 5.08, tris: 22681, yaw: 0,
    paint: ['paint'], accent: ['rim'], rim: ['rim'], head: ['headlight'], tail: ['taillight'],
    credit: { title: 'Broadside racer', author: 'Zuujis (Codex)', source: 'github.com/zuujis-cc0', license: 'CC0 1.0' },
  },
  zj_longnote: {
    file: 'zj_longnote.glb', len: 4.73, tris: 21978, yaw: 0,
    paint: ['paint'], accent: ['rim'], rim: ['rim'], head: ['headlight'], tail: ['taillight'],
    credit: { title: 'Longnote racer', author: 'Zuujis (Codex)', source: 'github.com/zuujis-cc0', license: 'CC0 1.0' },
  },
  zj_quickstep: {
    file: 'zj_quickstep.glb', len: 4.40, tris: 21775, yaw: 0,
    paint: ['paint'], accent: ['rim'], rim: ['rim'], head: ['headlight'], tail: ['taillight'],
    credit: { title: 'Quickstep racer', author: 'Zuujis (Codex)', source: 'github.com/zuujis-cc0', license: 'CC0 1.0' },
  },
  zj_skipjack: {
    file: 'zj_skipjack.glb', len: 4.25, tris: 23849, yaw: 0,
    paint: ['paint'], accent: ['rim'], rim: ['rim'], head: ['headlight'], tail: ['taillight'],
    credit: { title: 'Skipjack racer', author: 'Zuujis (Codex)', source: 'github.com/zuujis-cc0', license: 'CC0 1.0' },
  },
  zj_windshift: {
    file: 'zj_windshift.glb', len: 4.76, tris: 23595, yaw: 0,
    paint: ['paint'], accent: ['rim'], rim: ['rim'], head: ['headlight'], tail: ['taillight'],
    credit: { title: 'Windshift racer', author: 'Zuujis (Codex)', source: 'github.com/zuujis-cc0', license: 'CC0 1.0' },
  },
  // ---------------- dream-car-garage (CC BY 4.0 models) ----------------
  dg_gt43: {
    file: 'dg_gt43.glb', len: 4.87, tris: 389608, yaw: 0,
    paint: ['gtishka_body'], accent: ['stripe_paint'], rim: ['gtishka_zapekwheel2'], head: ['amg_headlight'], tail: ['amg_taillight'],
    credit: { title: 'AMG GT 4-Door Coupe (X290)', author: 'ZapupaNekra', source: 'sketchfab.com', license: 'CC BY 4.0' },
  },
  dg_q50: {
    file: 'dg_q50.glb', len: 4.77, tris: 582462, yaw: 0,
    paint: ['CarPaint'], accent: ['stripe_paint'], rim: ['Rim_RS_AO'], head: ['lamp_chrome'], tail: [],
    credit: { title: 'Q50 Red Sport 400', author: 'Ddiaz Design', source: 'sketchfab.com', license: 'CC BY 4.0' },
  },
  // ---------------- RM-RAIN-MASTER (F1 2022, CC BY 4.0) ----------------
  rm_f1: {
    file: 'rm_f1.glb', len: 4.46, tris: 48966, yaw: 0,
    paint: ['side_body', 'front_body', 'Rear_wing'], accent: ['middle'], rim: ['rim'], head: [], tail: [],
    credit: { title: 'F1 2022 car', author: 'Blender458', source: 'sketchfab.com/Blender458', license: 'CC BY 4.0' },
  },
};

// merge capability defaults: performance tuning is always available; exterior only when the model supports it cleanly
for (const id of Object.keys(MODEL_DB)) {
  const m = MODEL_DB[id];
  m.cap = {
    paint: m.paint.length > 0,
    wheelColor: m.rim.length > 0,
    wheelStyle: false,     // GLB rims are baked meshes — no bolted-on wheel swaps
    spoiler: false,        // factory wings / aero only — never bolt a floating wing onto a GT3/F1 body
    exhaust: false,        // exhaust tips are part of the body mesh
    neon: true,            // additive underglow quads work on every chassis
  };
}

export function getModelDef(key) { return MODEL_DB[key] || null; }
export const MODEL_KEYS = Object.keys(MODEL_DB);
