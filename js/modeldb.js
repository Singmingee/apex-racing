// APEX RACING v11 — curated real .glb vehicle registry (23 verified models, lazy-loaded from assets/models)
// Every entry keeps its author / license credit for the in-game CREDITS screen and assets/CREDITS.md.
// yaw: rotation applied to the raw GLB around Y so the nose faces +Z (game forward).
// tris: source triangle count (used to keep AI rivals light enough for iPad Safari memory budgets).
// eng: real recorded engine stem family wired into audio.js (v12/v10/v8cross/v8flat/flat6/v6tt/tti6/rotary/scv8/f1/ev).
const D2R = Math.PI / 180;

export const MODEL_DB = {
  // ---------------- TARMAC (MIT runtime changes; models CC0 / CC BY 4.0 / CC BY-NC-SA 4.0) ----------------
  tr_lmdh: {
    file: 'tr_lmdh.glb', len: 5.10, tris: 90300, yaw: 0, eng: 'v8cross',
    paint: ['paint_primary'], accent: ['paint_accent'], rim: ['rim_alloy'], head: ['light_003'], tail: ['light_002'],
    credit: { title: 'LC-LMDH Endurance Prototype', author: 'kilianhoffmann13', source: 'sketchfab.com', license: 'CC BY 4.0' },
  },
  tr_f1_2026: {
    file: 'tr_f1_2026.glb', len: 5.39, tris: 177190, yaw: 0, eng: 'f1',
    paint: ['EXT_PAINT_PRIMARY'], accent: ['EXT_PAINT_ACCENT'], rim: ['EXT_RIM'], head: ['EXT_clearled_security'], tail: ['indicator_lights'],
    credit: { title: 'LC26 Prototype (F1 2026 concept)', author: 'Qvist Designs · steering wheel DeX', source: 'qvistdesigns.framer.website', license: 'CC BY 4.0' },
  },
  tr_f1_2025: {
    file: 'tr_f1_2025.glb', len: 5.46, tris: 195995, yaw: 0, eng: 'f1',
    paint: ['EXT_PAINT_PRIMARY'], accent: ['EXT_PAINT_ACCENT'], rim: ['EXT_RIM'], head: ['EXT_clearled_security'], tail: ['indicator_lights'],
    credit: { title: 'LC25 Prototype (F1 2025 MCL39)', author: 'shunqi · steering wheel DeX', source: 'sketchfab.com (via TRAMAC)', license: 'CC BY 4.0' },
  },
  tr_296gt3: {
    file: 'tr_296gt3.glb', len: 4.90, tris: 98708, yaw: -90 * D2R, eng: 'v6tt',
    paint: ['RossoCorsa'], accent: ['StripeWhite'], rim: ['Rim'], head: ['Headlight'], tail: ['Taillight'],
    credit: { title: 'Ferrari 296 GT3', author: 'WillItBlender', source: 'willitblender.dev', license: 'CC0 1.0' },
  },
  tr_911gt3: {
    file: 'tr_911gt3.glb', len: 4.75, tris: 176956, yaw: 0, eng: 'flat6',
    paint: ['Racing yellow clearcoat'], accent: ['GT3 RS side stripe artwork'], rim: ['Forged graphite aluminum'], head: ['LED white'], tail: ['Ruby red tail LEDs'],
    credit: { title: 'Porsche 911 GT3 RS (992)', author: 'WillItBlender', source: 'willitblender.dev', license: 'CC0 1.0' },
  },
  tr_vxr12: {
    file: 'tr_vxr12.glb', len: 4.60, tris: 159952, yaw: 0, eng: 'v12',
    paint: ['paint'], accent: ['caliper'], rim: ['rim_paint'], head: [], tail: [],
    credit: { title: 'VXR-12 Mid-Engine Supercar', author: 'tevy.dev', source: 'tevy.dev/models/supercar', license: 'CC0 1.0' },
  },
  tr_egt: {
    file: 'tr_egt.glb', len: 4.68, tris: 125676, yaw: 0, eng: 'ev',
    paint: ['paint_body', 'paint'], accent: ['caliper'], rim: ['rim_paint'], head: ['light_front'], tail: ['light_rear'],
    credit: { title: 'E-GT Electric Grand Tourer', author: 'tevy.dev', source: 'tevy.dev/models/electric-gt', license: 'CC0 1.0' },
  },
  tr_v8_69: {
    file: 'tr_v8_69.glb', len: 4.90, tris: 54908, yaw: 0, eng: 'v8cross',
    paint: ['paint_body', 'paint'], accent: ['stripe_body'], rim: ['rim_paint'], head: ['light_front_body'], tail: ['light_rear_body'],
    credit: { title: "V8 '69 Muscle Car", author: 'tevy.dev', source: 'tevy.dev/models/muscle-car', license: 'CC0 1.0' },
  },
  // ---------------- v11 additions: real-world GT3 / JDM / US / KR-friendly roster ----------------
  tr_bmw_gt3: {
    file: 'tr_bmw_gt3.glb', len: 4.78, tris: 107980, yaw: 0, eng: 'tti6',
    paint: ['BMWMAT_GT3_EVO_car_paint1'], accent: ['carbon_1BMW_M4_GT3_EVO_Carbon1'], rim: ['TireBMW_M4GT3_2022_Wheel1A_3D_3DWheel1A_Material1'], head: ['BMWMAT_Lights1'], tail: ['BMWMAT_Lights1'],
    credit: { title: '2025 BMW M4 GT3 EVO G82', author: 'Ddiaz Design (via TRAMAC)', source: 'sketchfab.com/ddiaz-design', license: 'CC BY-NC-SA 4.0' },
  },
  ferrari_laferrari: {
    file: 'ferrari_laferrari.glb', len: 4.70, tris: 266331, yaw: Math.PI, eng: 'v12', yLift: 0.162,
    matFix: { 'rim.001': { metallic: 0.92, roughness: 0.24 }, 'rim.002': { metallic: 0.92, roughness: 0.24 }, 'rim.003': { metallic: 0.92, roughness: 0.24 }, 'rim.004': { metallic: 0.92, roughness: 0.24 }, 'disc.003': { color: 0x4d5158, metallic: 0.72, roughness: 0.42 }, 'disc.004': { color: 0x4d5158, metallic: 0.72, roughness: 0.42 }, 'disc.005': { color: 0x4d5158, metallic: 0.72, roughness: 0.42 }, 'disc.006': { color: 0x4d5158, metallic: 0.72, roughness: 0.42 },
      // v15 — IMG_0980: tire rubber ring glowed white/silver → force deep matte dark rubber (rims untouched)
      'material': { color: 0x181a1f, metallic: 0.04, roughness: 0.86, envMapIntensity: 0.22, emissiveIntensity: 0 },
      'tread.001': { color: 0x181a1f, metallic: 0.04, roughness: 0.86, envMapIntensity: 0.22, emissiveIntensity: 0 },
      'tread.002': { color: 0x181a1f, metallic: 0.04, roughness: 0.86, envMapIntensity: 0.22, emissiveIntensity: 0 },
      'tread.003': { color: 0x181a1f, metallic: 0.04, roughness: 0.86, envMapIntensity: 0.22, emissiveIntensity: 0 },
      'tread.004': { color: 0x181a1f, metallic: 0.04, roughness: 0.86, envMapIntensity: 0.22, emissiveIntensity: 0 } },
    paint: ['Body'], accent: ['Viper'], rim: ['rim.001', 'rim.002', 'rim.003', 'rim.004', 'chrome'], head: ['Front_headlights.001', 'head_lights_glasses.002', 'run_lights'], tail: ['tail_lights', 'Rear_headlights', 'red_light', 'break_lights.001'],
    credit: { title: 'Ferrari LaFerrari', author: 'wwwvecarzcom', source: 'sketchfab.com (via TencentYoutuResearch/Palm-Applications)', license: 'CC BY 4.0' },
  },
  // ---------------- three.js examples ----------------
  fr_458: {
    file: 'fr_458.glb', len: 4.53, tris: 358788, yaw: Math.PI, eng: 'v8flat',
    paint: ['Body_Color'], accent: ['Ferrari_Yellow'], rim: ['metal_gray'], head: ['Projector_Glass'], tail: ['Taillight_Glass'],
    // v15 — IMG_0972: 458 faced backwards in the studio (native nose = -Z) → yaw π; and its raw PBR values blew
    // out the white interior carpet + flat matte red paint + rims → rich, realistic satin red & dark cabin.
    matFix: {
      'Body_Color': { metallic: 0.42, roughness: 0.30, envMapIntensity: 1.05 },
      'metal_gray': { metallic: 0.86, roughness: 0.30, envMapIntensity: 0.85 },
      'Carpet': { color: 0x14161b, metallic: 0.02, roughness: 0.92 },
      'Interior_light': { color: 0x1d2028, metallic: 0.05, roughness: 0.82 },
      'Interior_dark': { color: 0x15171d, metallic: 0.04, roughness: 0.86 },
      'Leather': { color: 0x17191f, metallic: 0.04, roughness: 0.82 },
      'Leather_red': { color: 0x5a1418, metallic: 0.05, roughness: 0.78 },
      'plastic_gray': { color: 0x2a2d34, metallic: 0.1, roughness: 0.72 },
      'Carbon_Fiber': { color: 0x1a1d23, metallic: 0.35, roughness: 0.42 },
      'Glass_Gray': { color: 0x0e141d, metallic: 0.55, roughness: 0.08 },
      'Tires': { color: 0x181a1f, metallic: 0.04, roughness: 0.86, envMapIntensity: 0.25 },
    },
    credit: { title: 'Ferrari 458 Italia', author: 'three.js examples contributors', source: 'github.com/mrdoob/three.js', license: 'MIT' },
  },
  // ---------------- game-rhyflitzer (MIT code; models CC BY 4.0) ----------------
  rh_chiron: {
    file: 'rh_chiron.glb', len: 4.51, tris: 30182, yaw: -90 * D2R, eng: 'v12',
    paint: ['Paint'], accent: ['DarkBlue'], rim: ['Chrome'], head: ['LampHead'], tail: ['LampTail'],
    credit: { title: 'Bugatti Chiron (low-poly)', author: 'ALIEEEN (via game-rhyflitzer)', source: 'sketchfab.com/ALIEEEN', license: 'CC BY 4.0' },
  },
  rh_p1: {
    file: 'rh_p1.glb', len: 4.58, tris: 28188, yaw: -90 * D2R, eng: 'v8cross',
    paint: ['Paint'], accent: ['Caliper'], rim: ['Rim'], head: ['LampHead'], tail: ['LampTail'],
    credit: { title: 'McLaren P1 (low-poly)', author: 'hartwelkisaka (via game-rhyflitzer)', source: 'sketchfab.com/hartwelkisaka', license: 'CC BY 4.0' },
  },
  rh_dmc: {
    file: 'rh_dmc.glb', len: 4.26, tris: 7682, yaw: -90 * D2R, eng: 'v6tt',
    paint: ['Steel'], accent: ['Rim'], rim: ['Rim'], head: ['LampHead'], tail: ['LampTail'],
    credit: { title: 'DeLorean DMC-12 (low-poly)', author: 'JEX-D (via game-rhyflitzer)', source: 'sketchfab.com/JEX-D', license: 'CC BY 4.0' },
  },
  rh_xke: {
    file: 'rh_xke.glb', len: 4.44, tris: 27216, yaw: -90 * D2R, eng: 'tti6',
    paint: ['Paint'], accent: ['Chrome'], rim: ['Chrome'], head: ['LampHead'], tail: ['LampTail'],
    credit: { title: '1962 Jaguar XKE Coupe (low-poly)', author: 'tonielpro520 (via game-rhyflitzer)', source: 'sketchfab.com/tonielpro520', license: 'CC BY 4.0' },
  },
  rh_boxer: {
    file: 'rh_boxer.glb', len: 4.39, tris: 17119, yaw: -90 * D2R, eng: 'flat6',
    paint: ['Body'], accent: ['Rim'], rim: ['Rim'], head: ['LampHead'], tail: ['LampTail'],
    credit: { title: '2006 Impreza WRX STI (low-poly)', author: 'iammoney45 (via game-rhyflitzer)', source: 'sketchfab.com/iammoney45', license: 'CC BY 4.0' },
  },
  rh_bulldog: {
    file: 'rh_bulldog.glb', len: 5.54, tris: 16923, yaw: -90 * D2R, eng: 'v8cross',
    paint: ['Livery'], accent: ['Chrome'], rim: [], head: ['LampHead'], tail: ['LampTail'],
    credit: { title: 'Classic Sedan (low-poly)', author: 'popit228fm (via game-rhyflitzer)', source: 'sketchfab.com/popit228fm', license: 'CC BY 4.0' },
  },
  // ---------------- drcollect/collect-cars (CC BY 4.0) ----------------
  cc_hypercar: {
    file: 'cc_hypercar.glb', len: 4.72, tris: 196500, yaw: 0, eng: 'v10',
    paint: ['Paint_SatinGraphite'], accent: ['Trim_Black'], rim: ['Wheel_Disc'], head: ['Light_White'], tail: ['Light_Red'],
    credit: { title: 'Concept Hypercar', author: 'drcollect', source: 'github.com/drcollect/collect-cars', license: 'CC BY 4.0' },
  },
  cc_endurance: {
    file: 'cc_endurance.glb', len: 4.91, tris: 247752, yaw: 0, eng: 'v8cross',
    paint: ['Paint_SatinGraphite'], accent: ['Trim_Black'], rim: ['Metal_Brushed'], head: ['Light_White'], tail: ['Light_Red'],
    credit: { title: 'Concept Endurance Prototype', author: 'drcollect', source: 'github.com/drcollect/collect-cars', license: 'CC BY 4.0' },
  },
  cc_wedge: {
    file: 'cc_wedge.glb', len: 4.43, tris: 71240, yaw: 0, eng: 'v12',
    paint: ['Wedge_Paint'], accent: ['Metal_Brushed'], rim: ['Metal_Brushed'], head: ['Light_White'], tail: ['Light_Red'],
    credit: { title: 'Concept 80s Wedge', author: 'drcollect', source: 'github.com/drcollect/collect-cars', license: 'CC BY 4.0' },
  },
  cc_rally: {
    file: 'cc_rally.glb', len: 4.65, tris: 127812, yaw: 0, eng: 'v6tt',
    paint: ['Paint_SatinGraphite'], accent: ['Metal_Brushed'], rim: ['Wheel_Disc'], head: ['Light_White'], tail: ['Light_White'],
    credit: { title: 'Concept Rally-Raid', author: 'drcollect', source: 'github.com/drcollect/collect-cars', license: 'CC BY 4.0' },
  },
  // ---------------- dream-car-garage (CC BY 4.0 models) ----------------
  dg_gt43: {
    file: 'dg_gt43.glb', len: 4.87, tris: 389608, yaw: 0, eng: 'tti6',
    paint: ['gtishka_body'], accent: ['stripe_paint'], rim: ['gtishka_zapekwheel2'], head: ['amg_headlight'], tail: ['amg_taillight'],
    credit: { title: 'AMG GT 4-Door Coupe (X290)', author: 'ZapupaNekra', source: 'sketchfab.com', license: 'CC BY 4.0' },
  },
  // ---------------- v12 rescued real-world cars (wheel-split / quantised-bake fix) ----------------
  camaro_19: {
    file: 'camaro_19.glb', len: 4.90, tris: 58687, yaw: 0, eng: 'v8cross',
    paint: ['paint'], accent: ['trim'], rim: ['rim'], head: ['lamp'], tail: ['tail'],
    credit: { title: '2019 Chevrolet Camaro', author: 'neon1llc', source: 'github.com/neon1llc/neon1-site', license: 'CC BY 4.0' },
  },
  bmw_m4: {
    file: 'bmw_m4.glb', len: 4.79, tris: 179033, yaw: 0, eng: 'tti6',
    paint: ['Meshesbody151Mtl'], accent: ['Caliper1Mtl'], rim: ['Meshesm8rim1Mtl', 'Meshesm8rim0011Mtl'], head: ['Meshesheadlight51Mtl'], tail: ['Meshesredlight1Mtl'],
    credit: { title: 'BMW M4 Competition (M Package)', author: 'Vidheendu / AutoVerse', source: 'github.com/Vidheendu/AutoVerse', license: 'CC BY 4.0' },
  },
  dg_macan: {
    file: 'dg_macan.glb', len: 4.70, tris: 200456, yaw: Math.PI / 2, eng: 'v6tt',
    paint: ['Color1Mtl', 'roof_paint'], accent: ['mirror_cap', 'stripe_paint'], rim: ['rim'], head: ['headlight_lens'], tail: ['taillight_lens'],
    credit: { title: 'Porsche Macan', author: 'Chen931222 / dream-car-garage', source: 'github.com/Chen931222/dream-car-garage', license: 'CC BY 4.0' },
  },
  // ---------------- RM-RAIN-MASTER (F1 2022, CC BY 4.0) ----------------
  rm_f1: {
    file: 'rm_f1.glb', len: 4.46, tris: 48966, yaw: 0, eng: 'f1',
    paint: ['side_body', 'front_body', 'Rear_wing'], accent: ['middle'], rim: ['rim'], head: [], tail: [],
    credit: { title: 'F1 2022 car', author: 'Blender458', source: 'sketchfab.com/Blender458', license: 'CC BY 4.0' },
  },

  // ---------------- v13 rescued high-poly real-world cars (decimated to 37k~177k tris, textures <=640px) ----------------
  dg_w202: {
    file: 'dg_w202.glb', len: 4.50, tris: 133644, yaw: 0, eng: 'tti6',
    paint: ['carpaint'], accent: ['stripe_paint', 'roof_paint', 'mirror_cap', 'door_handle_trim'], rim: ['material'], head: ['headlight_lens'], tail: ['redglass'],
    credit: { title: 'Mercedes-Benz C-Class (W202) sedan', author: 'Nieve5677 (via Chen931222/dream-car-garage)', source: 'sketchfab.com / github.com/Chen931222/dream-car-garage', license: 'CC BY 4.0' },
  },
  dg_mx5: {
    file: 'dg_mx5.glb', len: 3.98, tris: 129643, yaw: 0, eng: 'tti6',
    paint: ['carpaint', 'carpaint_second'], accent: ['stripe_paint', 'mirror_cap', 'door_handle'], rim: ['material'], head: ['headlight_lens'], tail: ['redglass'],
    credit: { title: 'Mazda MX-5 (ND) 2014', author: 'Nieve5677 (via Chen931222/dream-car-garage)', source: 'sketchfab.com / github.com/Chen931222/dream-car-garage', license: 'CC BY 4.0' },
  },
  dg_mazda3: {
    file: 'dg_mazda3.glb', len: 4.46, tris: 127286, yaw: 0, eng: 'tti6',
    paint: ['Mazda_3MI_1218030001_089'], accent: ['mirror_cap', 'door_handle', 'roof_paint', 'stripe_paint'], rim: ['Mazda_3MI_Rim_018'], head: ['Mazda_3MI_Light_286', 'headlight_lens'], tail: ['taillight_lens', 'Mazda_3MI_Show_Glass_Out_068'],
    credit: { title: '2020 Mazda 3 Hatchback', author: 'Ddiaz Design (via Chen931222/dream-car-garage)', source: 'sketchfab.com / github.com/Chen931222/dream-car-garage', license: 'CC BY-NC-SA 4.0' },
  },
  dg_cx5: {
    file: 'dg_cx5.glb', len: 4.55, tris: 123688, yaw: 0, eng: 'tti6',
    paint: ['Paint_Color'], accent: ['mirror_cap', 'roof_paint', 'stripe_paint', 'stripe_roof'], rim: ['rim'], head: ['headlight_lens'], tail: ['taillight_lens'],
    credit: { title: 'Mazda CX-5 2020', author: 'ItsDiyor (via Chen931222/dream-car-garage)', source: 'sketchfab.com / github.com/Chen931222/dream-car-garage', license: 'CC BY 4.0' },
  },
  dg_x5: {
    file: 'dg_x5.glb', len: 4.88, tris: 37562, yaw: 0, eng: 'tti6',
    paint: ['carpaint'], accent: ['mirror_cap', 'door_handle', 'roof_paint', 'stripe_paint'], rim: ['car_bmw_x5_2015_Meshrim'], head: ['lights', 'headlight_lens'], tail: ['taillight_lens', 'red_glass'],
    credit: { title: '2015 BMW X5 (F15) xDrive35i', author: 'Ddiaz Design (via Chen931222/dream-car-garage)', source: 'sketchfab.com / github.com/Chen931222/dream-car-garage', license: 'CC BY-NC-SA 4.0' },
  },
  dg_mustang: {
    file: 'dg_mustang.glb', len: 4.81, tris: 144424, yaw: 0, eng: 'v8cross',
    paint: ['Ford_MustangGT_2024Coloured_Material', 'Ford_MustangGT_2024PaintA_Material'], accent: ['stripe_paint', 'mirror_cap', 'roof_paint', 'door_handle'], rim: ['Ford_MustangGT_2024_Wheel1A_3D_3DWheel1A_Material'], head: ['Ford_MustangGT_2024LightA_Material', 'headlight_lens'], tail: ['taillight_lens', 'RED_GLASS'],
    credit: { title: '2024 Ford Mustang GT (S650)', author: 'Ddiaz Design (via Chen931222/dream-car-garage)', source: 'sketchfab.com / github.com/Chen931222/dream-car-garage', license: 'CC BY-NC-SA 4.0' },
  },
  av_911: {
    file: 'av_911.glb', len: 4.32, tris: 152613, yaw: 0, eng: 'flat6',
    paint: ['paint'], accent: ['Material.001'], rim: ['silver'], head: ['lights'], tail: ['lights'],
    matFix: { 'coat': { opacity: 0.16, roughness: 0.08 } },
    credit: { title: 'Porsche 911 classic coupe', author: 'Vidheendu / AutoVerse', source: 'github.com/Vidheendu/AutoVerse', license: 'CC BY 4.0' },
  },
  tr_amg_gt3: {
    file: 'tr_amg_gt3.glb', len: 4.85, tris: 155696, yaw: 0, eng: 'v8cross',
    paint: ['MI_Mercedes_AMG_GT3_Evo_Livery'], accent: ['MI_Carbon_Fiber_Tile_Tow_Normalmap_Exterior_Details'], rim: ['MI_Mercedes_AMG_GT3_Evo_Rim_Inst'], head: ['MI_Mercedes_AMG_GT3_Evo_Lights'], tail: ['MI_Mercedes_AMG_GT3_Evo_Lights'],
    credit: { title: 'Mercedes-AMG GT3 Evo', author: 'Ddiaz Design (via TRAMAC)', source: 'sketchfab.com (via Unknown-fig/TRAMAC)', license: 'CC BY-NC-SA 4.0' },
  },
  ferrari_sf90: {
    file: 'ferrari_sf90.glb', len: 4.71, tris: 176653, yaw: 0, eng: 'v8cross',
    paint: ['Material.013'], accent: ['Material.007', 'Material.019'], rim: ['Material.011', 'Stainless Steel.002'], head: ['Material.040', 'Material.015'], tail: ['Material.012'],
    credit: { title: 'Ferrari SF90 Spider', author: 'mos9527 / Foundation-Resources', source: 'github.com/mos9527/Foundation-Resources', license: 'CC0 1.0' },
  },
  // ---------------- v14 additions — lightweight classic D/C starter ladder (game-rhyflitzer, CC BY 4.0 / CC BY-NC-SA 4.0) ----------------
  rh_beetle: {
    file: 'rh_beetle.glb', len: 4.08, tris: 38321, yaw: -90 * D2R, eng: 'flat6',
    paint: ['Body'], accent: ['Trim', 'Black'], rim: ['Chrome'], head: ['LampHead'], tail: ['LampTail'],
    credit: { title: 'VW Beetle Florida v2', author: 'Libau Media / freaxnx01 (game-rhyflitzer)', source: 'github.com/freaxnx01/game-rhyflitzer', license: 'CC BY 4.0' },
  },
  rh_mini: {
    file: 'rh_mini.glb', len: 3.25, tris: 9610, yaw: -90 * D2R, eng: 'v6tt',
    paint: ['Body'], accent: [], rim: [], head: ['LampHead'], tail: ['LampTail'],
    credit: { title: 'Mr Bean Car (Mini Classic)', author: 'Sxi.Sai / freaxnx01 (game-rhyflitzer)', source: 'github.com/freaxnx01/game-rhyflitzer', license: 'CC BY 4.0' },
  },
  rh_estate: {
    file: 'rh_estate.glb', len: 4.56, tris: 28029, yaw: -90 * D2R, eng: 'tti6',
    paint: ['Paint'], accent: ['Black', 'Chrome'], rim: ['Chrome'], head: ['LampHead'], tail: ['LampTail'],
    credit: { title: '2009 Skoda Octavia Combi', author: 'tonielpro520 / freaxnx01 (game-rhyflitzer)', source: 'github.com/freaxnx01/game-rhyflitzer', license: 'CC BY 4.0' },
  },
  rh_tourer: {
    file: 'rh_tourer.glb', len: 4.58, tris: 22012, yaw: -90 * D2R, eng: 'v12',
    paint: ['Paint'], accent: ['Trim', 'Black'], rim: ['Rims'], head: ['LampHead'], tail: ['LampTail'],
    credit: { title: 'Aston Martin DB5', author: 'AngryBearr / freaxnx01 (game-rhyflitzer)', source: 'github.com/freaxnx01/game-rhyflitzer', license: 'CC BY 4.0' },
  },
  rh_pony: {
    file: 'rh_pony.glb', len: 4.65, tris: 26937, yaw: -90 * D2R, eng: 'v8cross',
    paint: ['Paint'], accent: ['Black', 'Chrome'], rim: ['Chrome'], head: ['LampHead'], tail: ['LampTail'],
    credit: { title: '1965 Ford Mustang Convertible', author: 'kristian123 / freaxnx01 (game-rhyflitzer)', source: 'github.com/freaxnx01/game-rhyflitzer', license: 'CC BY 4.0' },
  },
  rh_coupe: {
    file: 'rh_coupe.glb', len: 4.38, tris: 26079, yaw: -90 * D2R, eng: 'tti6',
    paint: ['Paint'], accent: ['Trim', 'Black'], rim: ['Chrome'], head: ['LampHead'], tail: ['LampTail'],
    credit: { title: '2012 BMW 1M Coupe', author: 'OUTPISTON / freaxnx01 (game-rhyflitzer)', source: 'github.com/freaxnx01/game-rhyflitzer', license: 'CC BY-NC-SA 4.0' },
  },
  // ---------------- v15 RALLY additions — clean CC0 original rally-spec racers (zuujis-cc0, CC0 1.0) ----------------
  zz_quickstep: {
    file: 'zz_quickstep.glb', len: 4.45, tris: 21775, yaw: 0, eng: 'tti6',
    paint: ['paint'], accent: ['trim', 'chrome'], rim: ['rim'], head: ['headlight'], tail: ['taillight'],
    credit: { title: 'Zuujis Quickstep (original rally racer)', author: 'Zuujis / Codex', source: 'github.com/zuujis-cc0/free-game-assets-cars', license: 'CC0 1.0' },
  },
  zz_windshift: {
    file: 'zz_windshift.glb', len: 4.52, tris: 23595, yaw: 0, eng: 'v8cross',
    paint: ['paint'], accent: ['trim', 'chrome'], rim: ['rim'], head: ['headlight'], tail: ['taillight'],
    credit: { title: 'Zuujis Windshift (original rally racer)', author: 'Zuujis / Codex', source: 'github.com/zuujis-cc0/free-game-assets-cars', license: 'CC0 1.0' },
  },
  zz_bluehour: {
    file: 'zz_bluehour.glb', len: 4.58, tris: 24355, yaw: 0, eng: 'v10',
    paint: ['paint'], accent: ['trim', 'chrome'], rim: ['rim'], head: ['headlight'], tail: ['taillight'],
    credit: { title: 'Zuujis Blue Hour (original rally-spec prototype)', author: 'Zuujis / Codex', source: 'github.com/zuujis-cc0/free-game-assets-cars', license: 'CC0 1.0' },
  },
  zz_skipjack: {
    file: 'zz_skipjack.glb', len: 4.62, tris: 23849, yaw: 0, eng: 'v12',
    paint: ['paint'], accent: ['trim', 'chrome'], rim: ['rim'], head: ['headlight'], tail: ['taillight'],
    credit: { title: 'Zuujis Skipjack (original hyper rally prototype)', author: 'Zuujis / Codex', source: 'github.com/zuujis-cc0/free-game-assets-cars', license: 'CC0 1.0' },
  },
};

// merge capability defaults: performance tuning is always available; exterior only when the model supports it cleanly
for (const id of Object.keys(MODEL_DB)) {
  const m = MODEL_DB[id];
  m.cap = {
    paint: m.paint.length > 0,
    wheelColor: m.rim.length > 0,
    wheelStyle: (m.tris || 0) >= 90000,   // v11: real OEM alloy wheel packs mount on detailed modern rigs (legacy low-poly wheel boxes stay stock)
    spoiler: false,        // factory wings / aero only — never bolt a floating wing onto a GT3/F1 body
    exhaust: false,        // exhaust tips are part of the body mesh
    neon: true,            // additive underglow quads work on every chassis
  };
}

// heavy models (>150k triangles) are never assigned to AI rivals in a 4-car race (iPad Safari memory budget)
export function isHeavyModel(key) { const d = MODEL_DB[key]; return !!(d && d.tris > 150000); }

export function getModelDef(key) { return MODEL_DB[key] || null; }
export const MODEL_KEYS = Object.keys(MODEL_DB);
