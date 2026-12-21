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
  // ---------------- v11 additions: real-world GT3 / JDM / US / KR-friendly roster ----------------
  tr_bmw_gt3: {
    file: 'tr_bmw_gt3.glb', len: 4.78, tris: 107980, yaw: 0, eng: 'tti6',
    paint: ['BMWMAT_GT3_EVO_car_paint1'], accent: ['carbon_1BMW_M4_GT3_EVO_Carbon1'], rim: ['TireBMW_M4GT3_2022_Wheel1A_3D_3DWheel1A_Material1'], head: ['BMWMAT_Lights1'], tail: ['BMWMAT_Lights1'],
    credit: { title: '2025 BMW M4 GT3 EVO G82', author: 'Ddiaz Design (via TRAMAC)', source: 'sketchfab.com/ddiaz-design', license: 'CC BY-NC-SA 4.0' },
  },
  ferrari_laferrari: {
    file: 'ferrari_laferrari.glb', len: 4.70, tris: 266331, yaw: Math.PI, eng: 'v12', yLift: 0.162,
    matFix: {             'rim.001': { color: 0x2a2e35, metallic: 0.86, roughness: 0.3, envMapIntensity: 1.1 }, 'rim.002': { color: 0x2a2e35, metallic: 0.86, roughness: 0.3, envMapIntensity: 1.1 }, 'rim.003': { color: 0x2a2e35, metallic: 0.86, roughness: 0.3, envMapIntensity: 1.1 }, 'rim.004': { color: 0x2a2e35, metallic: 0.86, roughness: 0.3, envMapIntensity: 1.1 }, 'disc.003': { color: 0x4d5158, metallic: 0.72, roughness: 0.42 }, 'disc.004': { color: 0x4d5158, metallic: 0.72, roughness: 0.42 }, 'disc.005': { color: 0x4d5158, metallic: 0.72, roughness: 0.42 }, 'disc.006': { color: 0x4d5158, metallic: 0.72, roughness: 0.42 },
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
    file: 'fr_458.glb', len: 4.53, tris: 25515, yaw: 0, eng: 'v8flat',
    paint: ['paint'], accent: ['mirrors'], rim: ['rim'], head: [], tail: ['taillight'],
    matFix: {
      'paint': { metallic: 0.5, roughness: 0.2, envMapIntensity: 1.35 },
      'rim': { color: 0x1a1c20, metallic: 0.86, roughness: 0.28, envMapIntensity: 1.2 },
      'tire_rubber': { color: 0x141518, metallic: 0.02, roughness: 0.9, envMapIntensity: 0.25 },
      'windows': { color: 0x0b1018, metallic: 0.45, roughness: 0.08, opacity: 0.42, transparent: true, envMapIntensity: 1.4 },
      'glass': { color: 0x0c121c, metallic: 0.5, roughness: 0.06, opacity: 0.5, transparent: true, envMapIntensity: 1.4 },
      'trim_dark': { color: 0x0c0d10, metallic: 0.3, roughness: 0.5 },
      'interior': { color: 0x15171c, metallic: 0.05, roughness: 0.86 },
    },
    credit: { title: 'Ferrari 458 Italia', author: 'Sketchfab CC BY 4.0 asset pack', source: 'sketchfab.com', license: 'CC BY 4.0' },
  },
  // ---------------- game-rhyflitzer (MIT code; models CC BY 4.0) ----------------
  // ---------------- drcollect/collect-cars (CC BY 4.0) ----------------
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
    file: 'bmw_m4.glb', len: 4.79, tris: 179033, yaw: 0, eng: 'tti6', defaultWheelPack: 'oem-q50',
    paint: ['Meshesbody151Mtl'], accent: ['Caliper1Mtl'], rim: ['Meshesm8rim1Mtl', 'Meshesm8rim0011Mtl'], head: ['Meshesheadlight51Mtl'], tail: ['Meshesredlight1Mtl'],
    matFix: { 'Meshesm8rim1Mtl': { color: 0x23262c, metallic: 0.88, roughness: 0.26 }, 'Meshesm8rim0011Mtl': { color: 0x141518, metallic: 0.05, roughness: 0.88 }, 'Mesheszx1Mtl': { color: 0xb9c2cf, metallic: 0.45, roughness: 0.28 } },
    credit: { title: 'BMW M4 Competition (M Package)', author: 'Vidheendu / AutoVerse', source: 'github.com/Vidheendu/AutoVerse', license: 'CC BY 4.0' },
  },
  dg_macan: {
    file: 'dg_macan.glb', len: 4.70, tris: 200456, yaw: Math.PI / 2, eng: 'v6tt',
    paint: ['Color1Mtl', 'roof_paint'], accent: ['mirror_cap', 'stripe_paint'], rim: ['rim'], head: ['headlight_lens'], tail: ['taillight_lens'],
    credit: { title: 'Porsche Macan', author: 'Chen931222 / dream-car-garage', source: 'github.com/Chen931222/dream-car-garage', license: 'CC BY 4.0' },
  },
  // ---------------- RM-RAIN-MASTER (F1 2022, CC BY 4.0) ----------------

  // ---------------- v13 rescued high-poly real-world cars (decimated to 37k~177k tris, textures <=640px) ----------------
  dg_w202: {
    file: 'dg_w202.glb', len: 4.50, tris: 133644, yaw: 0, eng: 'tti6',
    paint: ['carpaint', 'roof_paint', 'stripe_paint', 'stripe_roof'], accent: ['mirror_cap', 'door_handle_trim'], rim: ['material'],
    matFix: { 'material': { color: 0x353a43, metallic: 0.86, roughness: 0.28 }, 'tire': { color: 0x141518, metallic: 0.02, roughness: 0.9 } }, head: ['headlight_lens'], tail: ['redglass'],
    credit: { title: 'Mercedes-Benz C-Class (W202) sedan', author: 'Nieve5677 (via Chen931222/dream-car-garage)', source: 'sketchfab.com / github.com/Chen931222/dream-car-garage', license: 'CC BY 4.0' },
  },
  dg_mx5: {
    file: 'dg_mx5.glb', len: 3.98, tris: 129643, yaw: 0, defaultWheelPack: 'oem-mx5', eng: 'tti6',
    paint: ['carpaint', 'carpaint_second', 'roof_paint', 'stripe_paint', 'stripe_roof'], accent: ['mirror_cap', 'door_handle'], rim: ['material'],
    matFix: { 'material': { color: 0x353a43, metallic: 0.86, roughness: 0.28 } }, head: ['headlight_lens'], tail: ['redglass'],
    credit: { title: 'Mazda MX-5 (ND) 2014', author: 'Nieve5677 (via Chen931222/dream-car-garage)', source: 'sketchfab.com / github.com/Chen931222/dream-car-garage', license: 'CC BY 4.0' },
  },
  dg_mazda3: {
    file: 'dg_mazda3.glb', len: 4.46, tris: 127286, yaw: 0, eng: 'tti6',
    paint: ['Mazda_3MI_1218030001_089', 'roof_paint', 'stripe_paint', 'stripe_roof'], accent: ['mirror_cap', 'door_handle'], rim: ['Mazda_3MI_Rim_018'], head: ['Mazda_3MI_Light_286', 'headlight_lens'], tail: ['taillight_lens', 'Mazda_3MI_Show_Glass_Out_068'],
    credit: { title: '2020 Mazda 3 Hatchback', author: 'Ddiaz Design (via Chen931222/dream-car-garage)', source: 'sketchfab.com / github.com/Chen931222/dream-car-garage', license: 'CC BY-NC-SA 4.0' },
  },
  dg_cx5: {
    file: 'dg_cx5.glb', len: 4.55, tris: 123688, yaw: 0, eng: 'tti6', defaultWheelPack: 'oem-mx5',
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
  tr_amg_gt3: {
    file: 'tr_amg_gt3.glb', len: 4.85, tris: 155696, yaw: 0, eng: 'v8cross',
    paint: ['MI_Mercedes_AMG_GT3_Evo_Livery'], accent: ['MI_Carbon_Fiber_Tile_Tow_Normalmap_Exterior_Details'], rim: ['MI_Mercedes_AMG_GT3_Evo_Rim_Inst'], head: ['MI_Mercedes_AMG_GT3_Evo_Lights'], tail: ['MI_Mercedes_AMG_GT3_Evo_Lights'],
    credit: { title: 'Mercedes-AMG GT3 Evo', author: 'Ddiaz Design (via TRAMAC)', source: 'sketchfab.com (via Unknown-fig/TRAMAC)', license: 'CC BY-NC-SA 4.0' },
  },
  // ---------------- v14 additions — lightweight classic D/C starter ladder (game-rhyflitzer, CC BY 4.0 / CC BY-NC-SA 4.0) ----------------
  // ---------------- v15 RALLY additions — clean CC0 original rally-spec racers (zuujis-cc0, CC0 1.0) ----------------

  // ---------------- v16 — 16 new real CC BY 4.0 cars (baked & wheel-rigged, nose +Z) ----------------
  koenigsegg_jesko: {
    file: 'koenigsegg_jesko.glb', len: 4.61, tris: 31297, yaw: 0, eng: 'v8cross', defaultWheelPack: 'oem-q50',
    paint: ['Material.002'], accent: ['chassis_pivot_carpaint_custom_A__0'], rim: ['Material.001'], head: [], tail: [],
    credit: { title: 'Koenigsegg Jesko', author: 'JUSTGAME', source: 'sketchfab.com', license: 'CC BY 4.0' },
  },
  pagani_huayra: {
    file: 'pagani_huayra.glb', len: 4.60, tris: 31765, yaw: 0, eng: 'v12',
    paint: ['BODY'], accent: ['CARBON'], rim: ['material'], head: ['LIGHTS_POD'], tail: ['LIGHTS_GLASS'],
    credit: { title: 'Pagani Huayra (improved)', author: 'WolfGames36 / VuckyZ', source: 'sketchfab.com', license: 'CC BY 4.0' },
  },
  huayra_r_evo: {
    file: 'pagani_huayra_r_evo.glb', len: 4.79, tris: 301826, yaw: 0, eng: 'v12',
    paint: ['pagPagani_HuayraREvo_2024PaintA_Material1'], accent: ['pagPagani_HuayraREvo_2024Coloured_Material1'], rim: [], head: ['pagPagani_HuayraREvo_2024LightA_Material1'], tail: ['light_glass'],
    credit: { title: '2025 Pagani Huayra R Evo Roadster', author: 'SeatedSofa12345', source: 'sketchfab.com', license: 'CC BY 4.0' },
  },
  huracan_sto: {
    file: 'lamborghini_huracan_sto.glb', len: 4.52, tris: 246055, yaw: 0, eng: 'v10',
    paint: ['mat_carrozzeria'], accent: ['mat_carbonio'], rim: [], head: ['mat_fanali_light'], tail: ['mat_fanali_light'],
    credit: { title: 'Lamborghini Huracan STO 2020', author: 'Raakesh.Madan', source: 'sketchfab.com', license: 'CC BY 4.0' },
  },
  nissan_gtr_r35: {
    file: 'nissan_gtr_r35.glb', len: 4.65, tris: 16867, yaw: 0, eng: 'v6tt',
    paint: ['Meshpart5Mtl'], accent: ['Meshpart4Mtl'], rim: [], head: [], tail: [],
    credit: { title: '2009 Nissan GT-R R35', author: 'Mona x Supercars', source: 'sketchfab.com', license: 'CC BY 4.0' },
  },
  hyundai_ioniq_5_n: {
    file: 'hyundai_ioniq_5_n.glb', len: 4.71, tris: 295430, yaw: 0, eng: 'ev',
    paint: ['hHyundai_Ioniq5NRewardRecycled_2023Paint_Material1'], accent: ['red_paint'], rim: [], head: ['hHyundai_Ioniq5NRewardRecycled_2023LightA_Material1'], tail: ['red_glass'],
    credit: { title: '2024 Hyundai Ioniq 5 N', author: '007 / tangwang920', source: 'sketchfab.com', license: 'CC BY 4.0' },
  },
  kia_stinger: {
    file: 'kia_stinger.glb', len: 4.83, tris: 262269, yaw: 0, eng: 'v6tt', defaultWheelPack: 'oem-q50',
    paint: ['BODY'], accent: ['black_gloss'], rim: ['material', 'rim_blur'], head: ['flight_daylight', 'light_glass'], tail: ['tlight_glass_red', 'tlight_tex_bulk', 'tglass_line'],
    credit: { title: 'Kia Stinger (2018)', author: 'MattDoesBlender', source: 'sketchfab.com', license: 'CC BY 4.0' },
  },
  kia_ev6_gt_line: {
    file: 'kia_ev6_gt_line.glb', len: 4.68, tris: 367988, yaw: 0, eng: 'ev',
    paint: ['ev6_paint'], accent: ['ev6_trim'], rim: ['wheel_rim'], head: ['ev6_light'], tail: ['ev6_tail'],
    credit: { title: '2022 Kia EV6 GT-Line', author: 'Nazh Design', source: 'sketchfab.com', license: 'CC BY 4.0' },
  },
  hyundai_n_vision_74: {
    file: 'hyundai_n_vision_74.glb', len: 4.79, tris: 832566, yaw: 0, eng: 'ev',
    paint: ['Car_Paint'], accent: ['Carbon_Fiber_04'], rim: [], head: ['material'], tail: ['Red_LED'],
    credit: { title: '2023 Hyundai N Vision 74', author: 'Vishnushankar Sajan', source: 'sketchfab.com', license: 'CC BY 4.0' },
  },
  aston_vantage_gt3: {
    file: 'aston_vantage_gt3.glb', len: 4.46, tris: 413759, yaw: 0, eng: 'v12', defaultWheelPack: 'oem-mustang',
    paint: [], accent: ['mat_211'], rim: [], head: ['AR3DMat_PBR_Light_Cool_White'], tail: ['Glowing_red'],
    credit: { title: 'Aston Martin V12 Vantage GT3', author: 'MattDoesBlender', source: 'sketchfab.com', license: 'CC BY 4.0' },
  },
  mclaren_720s_gt3: {
    file: 'mclaren_720s_gt3.glb', len: 4.53, tris: 407194, yaw: 0, eng: 'v8cross',
    paint: ['Body'], accent: ['Chassis'], rim: ['Wheel'], head: [], tail: [],
    credit: { title: 'McLaren 720S GT3 (Inception)', author: 'toddeppe / MattDoesBlender', source: 'sketchfab.com', license: 'CC BY 4.0' },
  },
  audi_r8: {
    file: 'audi_r8.glb', len: 4.43, tris: 447204, yaw: 0, eng: 'v10',
    paint: ['body'], accent: ['secondary', 'carbon_fiber'], rim: [], head: ['white_lights'], tail: ['red_lights'],
    credit: { title: 'Audi R8', author: 'wallon', source: 'sketchfab.com', license: 'CC BY 4.0' },
  },
  mazda_rx7_fd: {
    file: 'mazda_rx7_fd.glb', len: 4.29, tris: 650294, yaw: 0, eng: 'rotary',
    paint: ['carpaint'], accent: ['black'], rim: ['chrome'], head: ['chrome'], tail: ['redglass'],
    credit: { title: '1999 Mazda RX-7 FD', author: 'Res1n', source: 'sketchfab.com', license: 'CC BY 4.0' },
  },
  toyota_yaris_wrc: {
    file: 'toyota_yaris_wrc.glb', len: 4.20, tris: 231372, yaw: 0, eng: 'tti6',
    paint: ['yaris_rally1_23_external_car_paint'], accent: ['yaris_rally1_23_mat_carbon'], rim: [], head: [], tail: [],
    credit: { title: 'Toyota GR Yaris Rally WRC', author: 'vecarz (www.vecarz.com)', source: 'vecarz.com', license: 'CC BY 4.0' },
  },
  audi_sport_quattro: {
    file: 'audi_sport_quattro.glb', len: 4.22, tris: 79976, yaw: 0, eng: 'tti6',
    paint: ['AudiMAT_Audi_S1_Red_Base1'], accent: ['AudiMAT_Details_EXT1'], rim: ['llanta'], head: ['AudiMAT_Lights1'], tail: ['AudiMAT_Lights1'],
    credit: { title: '1984 Audi Sport Quattro', author: '007 / tangwang920', source: 'sketchfab.com', license: 'CC BY 4.0' },
  },
  toyota_gr_yaris_2021: {
    file: 'toyota_gr_yaris_2021.glb', len: 3.99, tris: 431232, yaw: 0, eng: 'tti6',
    paint: ['YarisToyota_GRYarisRewardRecycled_2021Paint_Material1'], accent: ['YarisToyota_GRYarisRewardRecycled_2021Carbon1_Material1', 'YarisToyota_GRYarisRewardRecycled_2021Coloured_Material1'], rim: [], head: ['YarisToyota_GRYarisRewardRecycled_2021LightA_Material1'], tail: ['red_glass3'],
    credit: { title: '2021 Toyota GR Yaris', author: '007 / tangwang920', source: 'sketchfab.com', license: 'CC BY 4.0' },
  },
  // ---------------- v17 — 9 new real CC BY 4.0 cars (clean Draco bake, zero decimation) + F1 DREAM TEAM ----------------
  hyundai_elantra_n: {
    file: 'hyundai_elantra_n.glb', len: 4.68, tris: 258192, yaw: 0, eng: 'tti6',
    paint: ['paint'], accent: [], rim: [], head: ['headlight'], tail: ['taillight'],
    credit: { title: '2024 Hyundai Elantra N', author: 'Sketchfab creator (CC BY 4.0 asset pack)', source: 'sketchfab.com', license: 'CC BY 4.0' },
  },
  hyundai_veloster_n: {
    file: 'hyundai_veloster_n.glb', len: 4.24, tris: 406135, yaw: 0, eng: 'tti6',
    paint: ['paint'], accent: [], rim: ['rim'], head: ['headlight'], tail: [],
    credit: { title: '2022 Hyundai Veloster N', author: 'Sketchfab creator (CC BY 4.0 asset pack)', source: 'sketchfab.com', license: 'CC BY 4.0' },
  },
  porsche_gt3_rs: {
    file: 'porsche_gt3_rs.glb', len: 4.57, tris: 329710, yaw: 0, eng: 'flat6',
    paint: ['paint'], accent: ['caliper'], rim: ['rim'], head: ['headlight'], tail: ['taillight', 'taillight2'],
    credit: { title: 'Porsche 911 GT3 RS (992)', author: 'Sketchfab creator (CC BY 4.0 asset pack)', source: 'sketchfab.com', license: 'CC BY 4.0' },
  },
  lamborghini_revuelto: {
    file: 'lamborghini_revuelto.glb', len: 4.95, tris: 83902, yaw: 0, eng: 'v12',
    paint: ['paint'], accent: ['caliper'], rim: ['rim'], head: ['Headlight', 'headlight'], tail: ['taillight'],
    credit: { title: 'Lamborghini Revuelto', author: 'Sketchfab creator (CC BY 4.0 asset pack)', source: 'sketchfab.com', license: 'CC BY 4.0' },
  },
  bugatti_bolide: {
    file: 'bugatti_bolide.glb', len: 4.76, tris: 100213, yaw: 0, eng: 'v8cross', flipU: false, defaultWheelPack: 'oem-gt43',
    paint: ['paint'], accent: ['coloured'], rim: [], head: [], tail: ['taillight'],
    credit: { title: 'Bugatti Bolide', author: 'Sketchfab creator (CC BY 4.0 asset pack)', source: 'sketchfab.com', license: 'CC BY 4.0' },
  },
  ferrari_sf90_stradale: {
    file: 'ferrari_sf90_stradale.glb', len: 4.75, tris: 771706, yaw: 0, eng: 'v8cross',
    paint: ['paint'], accent: [], rim: ['wheel_rim'], head: ['headlight'], tail: ['taillight'],
    credit: { title: 'Ferrari SF90 Stradale', author: 'Sketchfab creator (CC BY 4.0 asset pack)', source: 'sketchfab.com', license: 'CC BY 4.0' },
  },
  f1_sf23: {
    livery: 'livery', file: 'f1_ferrari_sf23.glb', len: 5.40, tris: 713064, yaw: 0, eng: 'f1',
    paint: [], accent: [], rim: [], head: [], tail: [],
    credit: { title: 'Scuderia Ferrari F1 SF23 2023', author: 'Redgrund', source: 'sketchfab.com', license: 'CC BY 4.0' },
  },
  f1_rb19: {
    livery: 'livery', file: 'f1_redbull_rb19.glb', len: 5.40, tris: 674992, yaw: 0, eng: 'f1',
    paint: [], accent: [], rim: [], head: [], tail: [],
    credit: { title: 'Oracle Red Bull Racing F1 RB19 2023', author: 'Sketchfab creator (CC BY 4.0 asset pack)', source: 'sketchfab.com', license: 'CC BY 4.0' },
  },
  f1_mcl60: {
    livery: 'livery', file: 'f1_mclaren_mcl60.glb', len: 5.40, tris: 741712, yaw: 0, eng: 'f1',
    paint: [], accent: [], rim: [], head: [], tail: [],
    credit: { title: 'McLaren MCL60 F1 2023', author: 'Sketchfab creator (CC BY 4.0 asset pack)', source: 'sketchfab.com', license: 'CC BY 4.0' },
  },
  // ---------------- v19 — 4 new verified CC BY 4.0 cars + studio/turntable showrooms ----------------
  lamborghini_veneno: {
    file: 'lamborghini_veneno.glb', len: 4.92, tris: 919576, yaw: 0, eng: 'v12',
    paint: ['paint', 'veneno2'], accent: ['carbon_fiber'], rim: ['rim'], head: ['headlight_emitter', 'headlight_glass_light', 'front_light_bar'], tail: ['brake_lights'],
    matFix: {
      'rim': { color: 0x1b1d22, metallic: 0.88, roughness: 0.26, envMapIntensity: 1.25 },
      'tire_rubber': { color: 0x141518, metallic: 0.02, roughness: 0.9, envMapIntensity: 0.25 },
      'paint': { metallic: 0.62, roughness: 0.2, envMapIntensity: 1.35 },
      'veneno2': { metallic: 0.62, roughness: 0.22, envMapIntensity: 1.35 },
      'glass': { color: 0x0b1018, metallic: 0.5, roughness: 0.06, opacity: 0.55, transparent: true, envMapIntensity: 1.5 },
    },
    credit: { title: 'Lamborghini Veneno 2013', author: 'Sketchfab CC BY 4.0 asset pack', source: 'sketchfab.com', license: 'CC BY 4.0' },
  },
  hyundai_ioniq_6: {
    file: 'hyundai_ioniq_6.glb', len: 4.85, tris: 502431, yaw: 0, eng: 'ev',
    paint: ['M_2023_Hyundai_Ioniq_6_car_paint'], accent: [], rim: ['M_2023_Hyundai_Ioniq_6_E_XoXoX_RimFace_Metal_Trimcolor_10'], head: ['M_2023_Hyundai_Ioniq_6_led_light', 'M_2023_Hyundai_Ioniq_6_led'], tail: ['M_2023_Hyundai_Ioniq_6_brake_light', 'M_2023_Hyundai_Ioniq_6_brake_light_02'],
    matFix: {
      'M_2023_Hyundai_Ioniq_6_car_paint': { metallic: 0.62, roughness: 0.2, envMapIntensity: 1.35 },
      'M_2023_Hyundai_Ioniq_6_Tires': { color: 0x141518, metallic: 0.02, roughness: 0.9, envMapIntensity: 0.25 },
      'M_2023_Hyundai_Ioniq_6_E_XoXoX_RimFace_Metal_Trimcolor_10': { color: 0x1e2025, metallic: 0.86, roughness: 0.28, envMapIntensity: 1.2 },
      'M_2023_Hyundai_Ioniq_6_E_XoXoX_RimFace_Metal_Trimcolor_6': { color: 0x1e2025, metallic: 0.86, roughness: 0.28, envMapIntensity: 1.2 },
    },
    credit: { title: '2023 Hyundai Ioniq 6', author: 'Sketchfab CC BY 4.0 asset pack', source: 'sketchfab.com', license: 'CC BY 4.0' },
  },
  tesla_model_3: {
    file: 'tesla_model_3.glb', len: 4.69, tris: 176689, yaw: 0, eng: 'ev',
    paint: ['paint'], accent: [], rim: [], head: [], tail: [],
    matFix: {
      'paint': { metallic: 0.6, roughness: 0.22, envMapIntensity: 1.35 },
      'body_atlas': { roughness: 0.62, metalness: 0.2 },
      'body_atlas2': { roughness: 0.5, metalness: 0.3 },
    },
    credit: { title: 'Tesla Model 3 (2020)', author: 'Sketchfab CC BY 4.0 asset pack', source: 'sketchfab.com', license: 'CC BY 4.0' },
  },
  toyota_corolla_2020: {
    file: 'toyota_corolla_2020.glb', len: 4.63, tris: 188000, yaw: 0, eng: 'tti6',
    paint: ['paint'], accent: [], rim: [], head: [], tail: [],
    matFix: {
      'paint': { metallic: 0.58, roughness: 0.24, envMapIntensity: 1.3 },
      'Index_0_1': { roughness: 0.62, metalness: 0.2 },
      'Index_1_1': { roughness: 0.55, metalness: 0.25 },
    },
    credit: { title: 'Toyota Corolla (2020)', author: 'Sketchfab CC BY 4.0 asset pack', source: 'sketchfab.com', license: 'CC BY 4.0' },
  },
};

// v17 — lightweight AI-rival LOD variants (Draco, ~48–110k tris) used ONLY for AI packs & remote multiplayer peers
const LOD_KEYS = [['f1_sf23',114216],['f1_rb19',99004],['f1_mcl60',98295],['audi_r8',78981],['mazda_rx7_fd',92944],['kia_stinger',130889],['toyota_gr_yaris_2021',150767],['toyota_yaris_wrc',112560],['audi_sport_quattro',48386],['lamborghini_revuelto',53277],['bugatti_bolide',75345],['lamborghini_huracan_sto',124179],['aston_vantage_gt3',192463],['mclaren_720s_gt3',166820]];
for (const [k, tris] of LOD_KEYS) {
  const b = MODEL_DB[k]; if (!b) continue;
  MODEL_DB[k + '_lod'] = Object.assign({}, b, { file: 'lod/' + k + '_lod.glb', tris, paint: b.livery ? [] : ['lod_paint'], accent: [], rim: b.livery ? [] : ['lod_rim'], head: [], tail: [] });
}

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
