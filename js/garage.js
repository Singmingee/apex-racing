// APEX RACING — garage / economy / save module (localStorage persisted)
// Credits (CR), Gems (GEM), 24 cars (DRIFT / STREET / F1 × 8), performance tuning and cosmetics.
import { clamp } from './util.js?v=9';
import { MODEL_DB } from './modeldb.js?v=10';

const SAVE_KEY = 'apex.garage.v1';
const SAVE_VERSION = 3;

export const TUNE_MAX = 5;
// cost to go from Lv.0->1, 1->2, 2->3, 3->4, 4->5
export const TUNE_COSTS = [600, 1200, 2200, 3800, 6000];
export const START_CR = 2500;
export const START_GEM = 50;

// v10 — D → C → B → A → S class system (strict progression ceilings)
export const CLASS_ORDER = ['D', 'C', 'B', 'A', 'S'];
export const CLASS_INFO = {
  D: { id: 'D', label: 'CLASS D', ko: '입문', color: '#9fb0c6', priceMin: 0, priceMax: 25000 },
  C: { id: 'C', label: 'CLASS C', ko: '스포츠', color: '#35d6a4', priceMin: 30000, priceMax: 90000 },
  B: { id: 'B', label: 'CLASS B', ko: '퍼포먼스', color: '#2ad8ff', priceMin: 120000, priceMax: 300000 },
  A: { id: 'A', label: 'CLASS A', ko: '슈퍼카', color: '#ffb020', priceMin: 400000, priceMax: 950000 },
  S: { id: 'S', label: 'CLASS S', ko: '하이퍼 · 컨셉', color: '#ff3a5c', priceMin: 1200000, priceMax: 3500000 },
};
export const CLASS_CAP = { D: 400, C: 490, B: 580, A: 665, S: 780 };
export const CLASS_GAIN = { D: 0.55, C: 0.65, B: 0.75, A: 0.85, S: 1.0 };

export const TUNE_PARTS = [
  { id: 'engine', name: '엔진', sub: '최고속도 · 가속력', effect: '+최고속도 / +가속' },
  { id: 'brake', name: '브레이크', sub: '제동력 · 후진 반응', effect: '+제동력 / +후진' },
  { id: 'tire', name: '타이어 · 서스펜션', sub: '그립 · 코너링', effect: '+그립 / +조향' },
  { id: 'nitro', name: '니트로 · 부스트', sub: '부스트 출력 · 용량 · 충전', effect: '+부스트 출력 / +용량 / +충전' },
];

export const CATEGORY_ORDER = ['drift', 'street', 'f1'];
export const CATEGORY_INFO = {
  drift: { id: 'drift', label: 'DRIFT', ko: '드리프트', color: '#ffb020', mode: 'drift' },
  street: { id: 'street', label: 'STREET', ko: '일반', color: '#2ad8ff', mode: 'street' },
  f1: { id: 'f1', label: 'F1', ko: '오픈휠', color: '#ff3a4c', mode: 'f1' },
};

// ---------------------------------------------------------------------------
// Cosmetic catalogues
// ---------------------------------------------------------------------------
export const PAINTS = {
  silver: { id: 'silver', name: '실버', hex: 0xc8ced8, price: 0 },
  white: { id: 'white', name: '펄 화이트', hex: 0xf2f4f8, price: 0 },
  black: { id: 'black', name: '옵시디언 블랙', hex: 0x14171d, price: 380 },
  red: { id: 'red', name: '스칼렛 레드', hex: 0xd81f2a, price: 420 },
  teal: { id: 'teal', name: '시안 틸', hex: 0x17b6c9, price: 420 },
  blue: { id: 'blue', name: '로얄 블루', hex: 0x234fd6, price: 420 },
  orange: { id: 'orange', name: '선셋 오렌지', hex: 0xff6a1a, price: 420 },
  amber: { id: 'amber', name: '앰버 골드', hex: 0xff9a1f, price: 380 },
  emerald: { id: 'emerald', name: '에메랄드', hex: 0x1fc98f, price: 450 },
  violet: { id: 'violet', name: '바이올렛', hex: 0x8a4fff, price: 480 },
};
export const PAINT_ORDER = ['silver', 'white', 'black', 'red', 'teal', 'blue', 'orange', 'amber', 'emerald', 'violet'];

export const WHEEL_COLORS = {
  silver: { id: 'silver', name: '실버', hex: 0xd6dce6, price: 0 },
  black: { id: 'black', name: '블랙', hex: 0x1a1d24, price: 260 },
  gold: { id: 'gold', name: '골드', hex: 0xe0ad3c, price: 350 },
  bronze: { id: 'bronze', name: '브론즈', hex: 0xb5763a, price: 350 },
  white: { id: 'white', name: '화이트', hex: 0xf1f3f6, price: 300 },
};
export const WHEEL_COLOR_ORDER = ['silver', 'black', 'gold', 'bronze', 'white'];

export const SPOILERS = {
  none: { id: 'none', name: '순정', sub: '노 스포일러', price: 0 },
  lip: { id: 'lip', name: '립 스포일러', sub: '트렁크 립', price: 280 },
  gt: { id: 'gt', name: 'GT 윙', sub: '리어 윙', price: 420 },
  high: { id: 'high', name: '하이 윙', sub: '빅 다운포스', price: 620 },
};
export const SPOILER_ORDER = ['none', 'lip', 'gt', 'high'];

export const WHEEL_STYLES = {
  '5spoke': { id: '5spoke', name: '5스포크', sub: '클래식 5-스포크', price: 0 },
  '6spoke': { id: '6spoke', name: '6스포크 트윈', sub: '트윈 6-스포크', price: 300 },
  '7spoke': { id: '7spoke', name: '7스포크', sub: '7-스포크 알로이', price: 320 },
  '8spoke': { id: '8spoke', name: '8스포크', sub: '8-스포크 레이싱', price: 340 },
  '10spoke': { id: '10spoke', name: '10스포크', sub: '10-스포크 메쉬', price: 360 },
  yspoke: { id: 'yspoke', name: 'Y-스포크', sub: 'Y 스플릿 메쉬', price: 400 },
  turbine: { id: 'turbine', name: '터빈', sub: '터빈 에어로 블레이드', price: 460 },
  aerodisc: { id: 'aerodisc', name: '에어로 디스크', sub: '풀 커버 에어로', price: 420 },
  deepdish: { id: 'deepdish', name: '딥디쉬 5', sub: '딥립 5-스포크', price: 480 },
  starforged: { id: 'starforged', name: '스타 포지드', sub: '포지드 스타 스포크', price: 560 },
};
export const WHEEL_STYLE_ORDER = ['5spoke', '6spoke', '7spoke', '8spoke', '10spoke', 'yspoke', 'turbine', 'aerodisc', 'deepdish', 'starforged'];

export const EXHAUSTS = {
  single: { id: 'single', name: '싱글', sub: '센터 싱글 배기', price: 0 },
  twin: { id: 'twin', name: '트윈', sub: '듀얼 배기', price: 300 },
  quad: { id: 'quad', name: '쿼드', sub: '쿼드 배기 · 디퓨저', price: 520 },
};
export const EXHAUST_ORDER = ['single', 'twin', 'quad'];

export const NEONS = {
  none: { id: 'none', name: '없음', hex: 0, price: 0 },
  cyan: { id: 'cyan', name: '시안', hex: 0x2ad8ff, price: 380 },
  amber: { id: 'amber', name: '앰버', hex: 0xffb020, price: 380 },
  red: { id: 'red', name: '레드', hex: 0xff2f45, price: 380 },
  purple: { id: 'purple', name: '퍼플', hex: 0xa45bff, price: 450 },
};
export const NEON_ORDER = ['none', 'cyan', 'amber', 'red', 'purple'];

// ---------------------------------------------------------------------------
// Car line-up — 3 categories × 4 cars (each category has 1 free starter)
// ratings are 0..100-ish base performance points (topSpeed / accel / grip / boost)
// ---------------------------------------------------------------------------
// ---------------------------------------------------------------------------
// v10 car line-up — 32 real .glb vehicles across DRIFT / STREET / F1 and CLASS D → S.
// Every car has baseStats and a strict per-class maxStats/maxPR ceiling (getMaxStats).
// price ladder: D 0~2.2만 · C 3.4~8.8만 · B 13~30만 · A 62~86만 · S 160~280만 CR
// ---------------------------------------------------------------------------
export const CARS = [
  // ---------------- CLASS D (입문 · 0 ~ 22,000 CR) ----------------
  {
    id: 'zj_bluehour', cat: 'drift', cls: 'D', modelKey: 'zj_bluehour', name: 'APEX BLUEHOUR', brand: 'APEX', model: 'BLUEHOUR', price: 0, tier: 0, bodyKit: 'stock',
    tagline: '시안 틸 · 입문 드리프트 쿠페', stats: { topSpeed: 50, accel: 48, grip: 54, boost: 49 }, accent: 0x101318, decal: null,
    defaults: { body: 'teal', wheelColor: 'silver', spoiler: 'none', wheelStyle: '5spoke', exhaust: 'twin', neon: 'none' },
  },
  {
    id: 'zj_quickstep', cat: 'street', cls: 'D', modelKey: 'zj_quickstep', name: 'APEX 07 GT', brand: 'APEX', model: '07 GT', price: 0, tier: 0, bodyKit: 'stock',
    tagline: '선셋 오렌지 · 균형형 입문 스트리트 GT', stats: { topSpeed: 51, accel: 49, grip: 53, boost: 48 }, accent: 0x0e1420, decal: null,
    defaults: { body: 'orange', wheelColor: 'silver', spoiler: 'none', wheelStyle: '5spoke', exhaust: 'twin', neon: 'none' },
  },
  {
    id: 'rm_f1', cat: 'f1', cls: 'D', modelKey: 'rm_f1', name: 'APX-01 ROOKIE', brand: 'APX', model: '01 ROOKIE', price: 0, tier: 0, bodyKit: 'stock',
    tagline: '스칼렛 레드 · 입문 오픈휠', stats: { topSpeed: 52, accel: 51, grip: 56, boost: 50 }, accent: 0xf2f4f8, decal: null,
    defaults: { body: 'red', wheelColor: 'silver', spoiler: 'none', wheelStyle: '5spoke', exhaust: 'single', neon: 'none' },
  },
  {
    id: 'tr_gt', cat: 'street', cls: 'D', modelKey: 'tr_gt', name: 'TARMAC GT', brand: 'TARMAC', model: 'GT', price: 8000, tier: 1, bodyKit: 'stock',
    tagline: '스칼렛 레드 · 오픈톱 스포츠 쿠페', stats: { topSpeed: 54, accel: 52, grip: 57, boost: 51 }, accent: 0x14161b, decal: null,
    defaults: { body: 'red', wheelColor: 'silver', spoiler: 'none', wheelStyle: '6spoke', exhaust: 'twin', neon: 'none' },
  },
  {
    id: 'zj_skipjack', cat: 'drift', cls: 'D', modelKey: 'zj_skipjack', name: 'APEX SKIPJACK', brand: 'APEX', model: 'SKIPJACK', price: 12000, tier: 1, bodyKit: 'stock',
    tagline: '로얄 블루 · 경량 컴팩트 해치 드리프트', stats: { topSpeed: 55, accel: 53, grip: 59, boost: 53 }, accent: 0x101318, decal: null,
    defaults: { body: 'blue', wheelColor: 'black', spoiler: 'none', wheelStyle: '5spoke', exhaust: 'twin', neon: 'none' },
  },
  {
    id: 'rh_boxer', cat: 'drift', cls: 'D', modelKey: 'rh_boxer', name: 'KURO BOXER WRX', brand: 'KURO', model: 'BOXER WRX', price: 22000, tier: 1, bodyKit: 'stock',
    tagline: '로얄 블루 · 박서 터보 AWD 드리프트', stats: { topSpeed: 56, accel: 54, grip: 60, boost: 55 }, accent: 0x14161b, decal: null,
    defaults: { body: 'blue', wheelColor: 'gold', spoiler: 'none', wheelStyle: '5spoke', exhaust: 'quad', neon: 'none' },
  },

  // ---------------- CLASS C (스포츠 · 34,000 ~ 88,000 CR) ----------------
  {
    id: 'rh_beetle', cat: 'drift', cls: 'C', modelKey: 'rh_beetle', name: 'RETRO BEETLE R', brand: 'RETRO', model: 'BEETLE R', price: 34000, tier: 1, bodyKit: 'stock',
    tagline: '펄 화이트 · 클래식 리어엔진 드리프트', stats: { topSpeed: 63, accel: 61, grip: 67, boost: 62 }, accent: 0x14161b, decal: null,
    defaults: { body: 'white', wheelColor: 'silver', spoiler: 'none', wheelStyle: '5spoke', exhaust: 'twin', neon: 'none' },
  },
  {
    id: 'rh_dmc', cat: 'drift', cls: 'C', modelKey: 'rh_dmc', name: 'GULL DMC-12', brand: 'GULL', model: 'DMC-12', price: 42000, tier: 1, bodyKit: 'stock',
    tagline: '브러시드 스틸 · 각진 클래식 쿠페', stats: { topSpeed: 64, accel: 62, grip: 68, boost: 63 }, accent: 0x11141c, decal: null,
    defaults: { body: 'silver', wheelColor: 'silver', spoiler: 'none', wheelStyle: '5spoke', exhaust: 'twin', neon: 'cyan' },
  },
  {
    id: 'tr_v8_69', cat: 'street', cls: 'C', modelKey: 'tr_v8_69', name: 'TARMAC V8 69', brand: 'TARMAC', model: 'V8 69', price: 48000, tier: 1, bodyKit: 'stock',
    tagline: '크림슨 · V8 머슬카', stats: { topSpeed: 66, accel: 65, grip: 68, boost: 66 }, accent: 0xf2f4f8, decal: null,
    defaults: { body: 'red', wheelColor: 'black', spoiler: 'none', wheelStyle: '5spoke', exhaust: 'quad', neon: 'none' },
  },
  {
    id: 'zj_broadside', cat: 'drift', cls: 'C', modelKey: 'zj_broadside', name: 'APEX BROADSIDE', brand: 'APEX', model: 'BROADSIDE', price: 52000, tier: 2, bodyKit: 'wide',
    tagline: '앰버 골드 · 롱휠베이스 드리프트 머신', stats: { topSpeed: 67, accel: 64, grip: 70, boost: 65 }, accent: 0x101318, decal: null,
    defaults: { body: 'amber', wheelColor: 'black', spoiler: 'none', wheelStyle: '6spoke', exhaust: 'quad', neon: 'amber' },
  },
  {
    id: 'zj_windshift', cat: 'drift', cls: 'C', modelKey: 'zj_windshift', name: 'APEX WINDSHIFT', brand: 'APEX', model: 'WINDSHIFT', price: 66000, tier: 2, bodyKit: 'wide',
    tagline: '에메랄드 · 경량 슬릭 드리프트 쿠페', stats: { topSpeed: 68, accel: 67, grip: 73, boost: 68 }, accent: 0x0f1512, decal: null,
    defaults: { body: 'emerald', wheelColor: 'gold', spoiler: 'none', wheelStyle: '7spoke', exhaust: 'quad', neon: 'cyan' },
  },
  {
    id: 'dg_q50', cat: 'street', cls: 'C', modelKey: 'dg_q50', name: 'VELO Q50 RS', brand: 'VELO', model: 'Q50 RS', price: 70000, tier: 2, bodyKit: 'stock',
    tagline: '스칼렛 레드 · 트윈터보 스포츠 세단', stats: { topSpeed: 68, accel: 66, grip: 72, boost: 67 }, accent: 0x111318, decal: null,
    defaults: { body: 'red', wheelColor: 'black', spoiler: 'none', wheelStyle: '10spoke', exhaust: 'quad', neon: 'none' },
  },
  {
    id: 'zj_longnote', cat: 'drift', cls: 'C', modelKey: 'zj_longnote', name: 'APEX LONGNOTE', brand: 'APEX', model: 'LONGNOTE', price: 76000, tier: 2, bodyKit: 'wide',
    tagline: '바이올렛 · 오픈톱 와이드 드리프트', stats: { topSpeed: 68, accel: 67, grip: 73, boost: 68 }, accent: 0x101318, decal: null,
    defaults: { body: 'violet', wheelColor: 'bronze', spoiler: 'none', wheelStyle: 'turbine', exhaust: 'quad', neon: 'purple' },
  },
  {
    id: 'tr_egt', cat: 'street', cls: 'C', modelKey: 'tr_egt', name: 'TARMAC E-GT', brand: 'TARMAC', model: 'E-GT', price: 84000, tier: 2, bodyKit: 'stock',
    tagline: '딥 틸 · 일렉트릭 그랜드 투어러', stats: { topSpeed: 68, accel: 68, grip: 73, boost: 69 }, accent: 0x2ad8ff, decal: null,
    defaults: { body: 'teal', wheelColor: 'silver', spoiler: 'none', wheelStyle: 'aerodisc', exhaust: 'single', neon: 'cyan' },
  },
  {
    id: 'rh_xke', cat: 'drift', cls: 'C', modelKey: 'rh_xke', name: 'CLASSIC XKE', brand: 'CLASSIC', model: 'XKE', price: 88000, tier: 2, bodyKit: 'stock',
    tagline: '펄 화이트 · 60년대 클래식 GT 드리프트', stats: { topSpeed: 68, accel: 66, grip: 70, boost: 66 }, accent: 0x14161b, decal: null,
    defaults: { body: 'white', wheelColor: 'silver', spoiler: 'none', wheelStyle: '5spoke', exhaust: 'twin', neon: 'none' },
  },

  // ---------------- CLASS B (퍼포먼스 · 130,000 ~ 300,000 CR) ----------------
  {
    id: 'cc_rally', cat: 'street', cls: 'B', modelKey: 'cc_rally', name: 'CONCEPT RALLY-RAID', brand: 'CONCEPT', model: 'RALLY-RAID', price: 130000, tier: 2, bodyKit: 'wide',
    tagline: '그래파이트 · 올터레인 랠리 레이드', stats: { topSpeed: 76, accel: 74, grip: 80, boost: 75 }, accent: 0xffb020, decal: null,
    defaults: { body: 'silver', wheelColor: 'black', spoiler: 'none', wheelStyle: '5spoke', exhaust: 'quad', neon: 'amber' },
  },
  {
    id: 'rh_knight', cat: 'drift', cls: 'B', modelKey: 'rh_knight', name: 'KNIGHT TURBO', brand: 'KNIGHT', model: 'TURBO', price: 150000, tier: 2, bodyKit: 'wide',
    tagline: '옵시디언 블랙 · 나이트 드리프트 쿠페', stats: { topSpeed: 78, accel: 76, grip: 82, boost: 77 }, accent: 0xd81f2a, decal: null,
    defaults: { body: 'black', wheelColor: 'gold', spoiler: 'none', wheelStyle: 'yspoke', exhaust: 'quad', neon: 'red' },
  },
  {
    id: 'fr_458', cat: 'street', cls: 'B', modelKey: 'fr_458', name: 'ROSSO 458', brand: 'ROSSO', model: '458', price: 190000, tier: 2, bodyKit: 'stock',
    tagline: '로쏘 코르사 · 미드십 V8 스포츠카', stats: { topSpeed: 80, accel: 78, grip: 83, boost: 79 }, accent: 0xfce700, decal: null,
    defaults: { body: 'red', wheelColor: 'silver', spoiler: 'none', wheelStyle: '5spoke', exhaust: 'quad', neon: 'none' },
  },
  {
    id: 'rh_bulldog', cat: 'drift', cls: 'B', modelKey: 'rh_bulldog', name: 'BULLDOG V8', brand: 'BULLDOG', model: 'V8', price: 220000, tier: 2, bodyKit: 'wide',
    tagline: '플레임 리버리 · 롱휠베이스 V8 드리프트', stats: { topSpeed: 81, accel: 77, grip: 82, boost: 80 }, accent: 0xe79527, decal: null,
    defaults: { body: 'amber', wheelColor: 'black', spoiler: 'none', wheelStyle: 'deepdish', exhaust: 'quad', neon: 'amber' },
  },
  {
    id: 'tr_vxr12', cat: 'street', cls: 'B', modelKey: 'tr_vxr12', name: 'TARMAC VXR-12', brand: 'TARMAC', model: 'VXR-12', price: 250000, tier: 3, bodyKit: 'hyper',
    tagline: '선셋 오렌지 · 미드엔진 V12 슈퍼카', stats: { topSpeed: 81, accel: 79, grip: 84, boost: 80 }, accent: 0x14161b, decal: null,
    defaults: { body: 'orange', wheelColor: 'black', spoiler: 'none', wheelStyle: 'turbine', exhaust: 'quad', neon: 'orange' },
  },
  {
    id: 'tr_f1_2025', cat: 'f1', cls: 'B', modelKey: 'tr_f1_2025', name: 'LC-25 GRAND PRIX', brand: 'LC', model: '25 GP', price: 270000, tier: 2, bodyKit: 'stock',
    tagline: '스카이 블루 · 2025 그랑프리 프로토타입', stats: { topSpeed: 82, accel: 80, grip: 86, boost: 81 }, accent: 0xf9d300, decal: null,
    defaults: { body: 'blue', wheelColor: 'black', spoiler: 'none', wheelStyle: '5spoke', exhaust: 'single', neon: 'none' },
  },
  {
    id: 'dg_gt43', cat: 'street', cls: 'B', modelKey: 'dg_gt43', name: 'VELO GT 43', brand: 'VELO', model: 'GT 43', price: 300000, tier: 3, bodyKit: 'stock',
    tagline: '건메탈 실버 · 4도어 그랜드 투어러', stats: { topSpeed: 82, accel: 80, grip: 85, boost: 81 }, accent: 0x111318, decal: null,
    defaults: { body: 'silver', wheelColor: 'silver', spoiler: 'none', wheelStyle: '10spoke', exhaust: 'quad', neon: 'none' },
  },

  // ---------------- CLASS A (슈퍼카 · 620,000 ~ 860,000 CR) ----------------
  {
    id: 'rh_chiron', cat: 'street', cls: 'A', modelKey: 'rh_chiron', name: 'AZURE CHIRON', brand: 'AZURE', model: 'CHIRON', price: 620000, tier: 3, bodyKit: 'hyper',
    tagline: '투톤 블루 · 쿼드터보 하이퍼 GT', stats: { topSpeed: 90, accel: 88, grip: 92, boost: 88 }, accent: 0x0d1d3c, decal: null,
    defaults: { body: 'blue', wheelColor: 'silver', spoiler: 'none', wheelStyle: 'aerodisc', exhaust: 'quad', neon: 'cyan' },
  },
  {
    id: 'tr_296gt3', cat: 'street', cls: 'A', modelKey: 'tr_296gt3', name: 'ROSSO 296 GT3', brand: 'ROSSO', model: '296 GT3', price: 640000, tier: 3, bodyKit: 'hyper',
    tagline: '로쏘 코르사 · GT3 트랙 머신', stats: { topSpeed: 93, accel: 90, grip: 92, boost: 90 }, accent: 0xf2f4f8, decal: null,
    defaults: { body: 'red', wheelColor: 'gold', spoiler: 'none', wheelStyle: 'yspoke', exhaust: 'quad', neon: 'none' },
  },
  {
    id: 'tr_911gt3', cat: 'street', cls: 'A', modelKey: 'tr_911gt3', name: 'GT3 RS 992', brand: 'STUTTGART', model: 'GT3 RS', price: 720000, tier: 3, bodyKit: 'hyper',
    tagline: '레이싱 옐로우 · 트랙 포커스 GT3 RS', stats: { topSpeed: 94, accel: 91, grip: 94, boost: 91 }, accent: 0x1d2227, decal: null,
    defaults: { body: 'amber', wheelColor: 'black', spoiler: 'none', wheelStyle: 'yspoke', exhaust: 'quad', neon: 'none' },
  },
  {
    id: 'rh_p1', cat: 'street', cls: 'A', modelKey: 'rh_p1', name: 'VELOCITY P1', brand: 'VELOCITY', model: 'P1', price: 780000, tier: 3, bodyKit: 'hyper',
    tagline: '펄 화이트 · 하이브리드 하이퍼카', stats: { topSpeed: 95, accel: 92, grip: 94, boost: 92 }, accent: 0x14161b, decal: null,
    defaults: { body: 'white', wheelColor: 'black', spoiler: 'none', wheelStyle: 'turbine', exhaust: 'quad', neon: 'cyan' },
  },
  {
    id: 'tr_lmdh', cat: 'f1', cls: 'A', modelKey: 'tr_lmdh', name: 'LC-LMDH ENDURANCE', brand: 'LC', model: 'LMDH', price: 860000, tier: 3, bodyKit: 'hyper',
    tagline: '펄 화이트 · 르망 스타일 LMDh 프로토타입', stats: { topSpeed: 96, accel: 93, grip: 96, boost: 94 }, accent: 0x0095a6, decal: null,
    defaults: { body: 'white', wheelColor: 'black', spoiler: 'none', wheelStyle: '5spoke', exhaust: 'single', neon: 'cyan' },
  },

  // ---------------- CLASS S (하이퍼 · 미래형 컨셉 · 160만 ~ 280만 CR) ----------------
  {
    id: 'cc_hypercar', cat: 'street', cls: 'S', modelKey: 'cc_hypercar', name: 'CONCEPT HYPERCAR', brand: 'CONCEPT', model: 'HYPERCAR', price: 1600000, tier: 3, bodyKit: 'hyper',
    tagline: '사틴 그래파이트 · 미래형 컨셉 하이퍼카', stats: { topSpeed: 104, accel: 102, grip: 104, boost: 103 }, accent: 0x2ad8ff, decal: null,
    defaults: { body: 'black', wheelColor: 'silver', spoiler: 'none', wheelStyle: 'aerodisc', exhaust: 'quad', neon: 'cyan' },
  },
  {
    id: 'tr_f1_2026', cat: 'f1', cls: 'S', modelKey: 'tr_f1_2026', name: 'LC-26 F1 CONCEPT', brand: 'LC', model: '26 CONCEPT', price: 1800000, tier: 3, bodyKit: 'hyper',
    tagline: '스카이 블루 · 2026 F1 컨셉 프로토타입', stats: { topSpeed: 106, accel: 104, grip: 106, boost: 105 }, accent: 0xf9d300, decal: null,
    defaults: { body: 'blue', wheelColor: 'black', spoiler: 'none', wheelStyle: '5spoke', exhaust: 'single', neon: 'cyan' },
  },
  {
    id: 'cc_streamliner', cat: 'street', cls: 'S', modelKey: 'cc_streamliner', name: 'CONCEPT STREAMLINER', brand: 'CONCEPT', model: 'STREAMLINER', price: 2200000, tier: 3, bodyKit: 'hyper',
    tagline: '리퀴드 그래파이트 · 롱테일 스트림라이너', stats: { topSpeed: 108, accel: 106, grip: 108, boost: 107 }, accent: 0xffb020, decal: null,
    defaults: { body: 'black', wheelColor: 'silver', spoiler: 'none', wheelStyle: 'aerodisc', exhaust: 'single', neon: 'amber' },
  },
  {
    id: 'cc_endurance', cat: 'f1', cls: 'S', modelKey: 'cc_endurance', name: 'CONCEPT ENDURANCE', brand: 'CONCEPT', model: 'ENDURANCE', price: 2400000, tier: 3, bodyKit: 'hyper',
    tagline: '사틴 그래파이트 · 미래형 내구 프로토타입', stats: { topSpeed: 110, accel: 107, grip: 109, boost: 108 }, accent: 0xff3a5c, decal: null,
    defaults: { body: 'black', wheelColor: 'silver', spoiler: 'none', wheelStyle: 'aerodisc', exhaust: 'single', neon: 'red' },
  },
  {
    id: 'cc_wedge', cat: 'street', cls: 'S', modelKey: 'cc_wedge', name: 'CONCEPT WEDGE', brand: 'CONCEPT', model: 'WEDGE', price: 2800000, tier: 3, bodyKit: 'hyper',
    tagline: '그래파이트 · 80s 웨지 컨셉 하이퍼', stats: { topSpeed: 112, accel: 110, grip: 112, boost: 111 }, accent: 0xffb020, decal: null,
    defaults: { body: 'black', wheelColor: 'gold', spoiler: 'none', wheelStyle: 'aerodisc', exhaust: 'quad', neon: 'amber' },
  },
];

export const CAR_BY_ID = Object.fromEntries(CARS.map((c) => [c.id, c]));

export function getCarDef(id) { return CAR_BY_ID[id] || null; }
export function carsByCat(cat) { return CARS.filter((c) => c.cat === cat); }
export function carsByClass(cls) { return CARS.filter((c) => c.cls === cls); }
export function getClass(id) { const d = CAR_BY_ID[id]; return d ? d.cls : 'D'; }

const SLOT_CATALOG = {
  body: { defs: PAINTS, order: PAINT_ORDER, label: '페인트' },
  wheelColor: { defs: WHEEL_COLORS, order: WHEEL_COLOR_ORDER, label: '휠 컬러' },
  spoiler: { defs: SPOILERS, order: SPOILER_ORDER, label: '스포일러' },
  wheelStyle: { defs: WHEEL_STYLES, order: WHEEL_STYLE_ORDER, label: '휠 디자인' },
  exhaust: { defs: EXHAUSTS, order: EXHAUST_ORDER, label: '배기' },
  neon: { defs: NEONS, order: NEON_ORDER, label: '네온' },
};
export function getSlotCatalog(slot) { return SLOT_CATALOG[slot]; }

// ---------------------------------------------------------------------------
// Save state
// ---------------------------------------------------------------------------
let data = null;
const listeners = new Set();

function defaultCarState(def) {
  const d = def.defaults;
  const uniq = (arr) => [...new Set(arr)];
  return {
    owned: true,
    tune: { engine: 0, brake: 0, tire: 0, nitro: 0 },
    look: { body: d.body, wheelColor: d.wheelColor, spoiler: d.spoiler, wheelStyle: d.wheelStyle, exhaust: d.exhaust, neon: d.neon },
    unlocked: {
      body: uniq([d.body, 'silver', 'white']),
      wheelColor: uniq([d.wheelColor, 'silver']),
      spoiler: uniq([d.spoiler, 'none']),
      wheelStyle: uniq([d.wheelStyle, '5spoke']),
      exhaust: uniq([d.exhaust, 'single']),
      neon: uniq([d.neon, 'none']),
    },
  };
}

function freshData() {
  const owned = {};
  const equipped = {};
  for (const cat of CATEGORY_ORDER) {
    const starter = CARS.find((c) => c.cat === cat && c.price === 0);
    owned[starter.id] = defaultCarState(starter);
    equipped[cat] = starter.id;
  }
  return {
    v: SAVE_VERSION,
    cr: START_CR,
    gem: START_GEM,
    owned,
    equipped,
    showcase: equipped.street || equipped.drift,
    races: 0,
    career: { stars: {} },
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };
}

function sanitize(raw) {
  const base = freshData();
  if (!raw || typeof raw !== 'object') return base;
  const out = {
    v: SAVE_VERSION,
    cr: Number.isFinite(raw.cr) ? Math.max(0, Math.floor(raw.cr)) : base.cr,
    gem: Number.isFinite(raw.gem) ? Math.max(0, Math.floor(raw.gem)) : base.gem,
    owned: {},
    equipped: { ...base.equipped },
    showcase: base.showcase,
    races: Number.isFinite(raw.races) ? Math.floor(raw.races) : 0,
    career: { stars: {} },
    createdAt: raw.createdAt || base.createdAt,
    updatedAt: raw.updatedAt || Date.now(),
  };
  // v9 season career stars (cloud-synced with the garage save)
  if (raw.career && typeof raw.career === 'object' && raw.career.stars && typeof raw.career.stars === 'object') {
    for (const [k, v] of Object.entries(raw.career.stars)) {
      if (/^(drift|street|f1)-[1-6]$/.test(k)) {
        const n = Math.floor(Number(v));
        if (Number.isFinite(n) && n > 0) out.career.stars[k] = Math.min(3, n);
      }
    }
  }
  // starters are always owned
  for (const cat of CATEGORY_ORDER) {
    const starter = CARS.find((c) => c.cat === cat && c.price === 0);
    if (!out.owned[starter.id]) out.owned[starter.id] = defaultCarState(starter);
  }
  if (raw.owned && typeof raw.owned === 'object') {
    for (const def of CARS) {
      const src = raw.owned[def.id];
      if (!src || !src.owned) continue;
      const st = defaultCarState(def);
      if (src.tune) for (const p of TUNE_PARTS) {
        const lv = Number(src.tune[p.id]);
        if (Number.isFinite(lv)) st.tune[p.id] = clamp(Math.floor(lv), 0, TUNE_MAX);
      }
      // v1 -> v2: the old 'mesh' wheel becomes the Y-spoke mesh; every car starts from a clean stock body (no spoiler)
      const legacyV1 = !(Number(raw.v) >= 2);
      const fixKey = (slot, k) => {
        if (slot === 'wheelStyle' && k === 'mesh') return 'yspoke';
        return SLOT_CATALOG[slot].defs[k] ? k : null;
      };
      if (src.look) for (const slot of Object.keys(SLOT_CATALOG)) {
        const k = fixKey(slot, src.look[slot]);
        if (k) st.look[slot] = k;
      }
      if (legacyV1) {
        // stock look: old save spoilers (gt / high / lip) return to 순정 none
        st.look.spoiler = 'none';
      }
      if (src.unlocked) for (const slot of Object.keys(SLOT_CATALOG)) {
        const arr = Array.isArray(src.unlocked[slot]) ? src.unlocked[slot].map((k) => fixKey(slot, k)).filter(Boolean) : [];
        st.unlocked[slot] = [...new Set([...st.unlocked[slot], ...arr])];
      }
      // the selected look must be unlocked
      for (const slot of Object.keys(SLOT_CATALOG)) {
        if (!st.unlocked[slot].includes(st.look[slot])) st.unlocked[slot].push(st.look[slot]);
      }
      out.owned[def.id] = st;
    }
  }
  if (raw.equipped && typeof raw.equipped === 'object') {
    for (const cat of CATEGORY_ORDER) {
      const id = raw.equipped[cat];
      if (id && out.owned[id] && CAR_BY_ID[id] && CAR_BY_ID[id].cat === cat) out.equipped[cat] = id;
    }
  }
  if (raw.showcase && out.owned[raw.showcase]) out.showcase = raw.showcase;
  else out.showcase = out.equipped.street || out.equipped.drift;
  return out;
}

export function load() {
  let raw = null;
  try { raw = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null'); } catch (e) { raw = null; }
  data = sanitize(raw);
  return data;
}

export function save() {
  if (!data) return;
  data.updatedAt = Date.now();
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(data)); } catch (e) {}
}

export function subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); }
function notify() { save(); for (const fn of listeners) { try { fn(); } catch (e) {} } }

load();

// ---------------------------------------------------------------------------
// Queries
// ---------------------------------------------------------------------------
export function getCR() { return data.cr; }
export function getGEM() { return data.gem; }
export function getState() { return data; }
export function isOwned(id) { return !!(data.owned[id] && data.owned[id].owned); }
export function getCarState(id) { return data.owned[id] || null; }
export function getEquippedId(cat) { return data.equipped[cat]; }
export function getEquippedDef(cat) { return CAR_BY_ID[data.equipped[cat]] || null; }
export function getShowcaseId() { return data.showcase; }
export function getShowcaseDef() { return CAR_BY_ID[data.showcase] || CAR_BY_ID[data.equipped.street] || CAR_BY_ID[data.equipped.drift]; }
export function ownedIds() { return CARS.filter((c) => isOwned(c.id)).map((c) => c.id); }
export function isEquipped(id) {
  const def = CAR_BY_ID[id];
  return !!def && data.equipped[def.cat] === id;
}

export function formatCR(n) { return Math.round(n).toLocaleString('en-US'); }

// ---------------------------------------------------------------------------
// Admin / mail / cloud-config helpers
// ---------------------------------------------------------------------------
// Live car brand/model overrides published at /racing/config/carNames/{carId}
const nameListeners = new Set();
const carNameOverrides = {};
export function onCarNamesChange(fn) { nameListeners.add(fn); return () => nameListeners.delete(fn); }
export function applyCarNames(map) {
  let changed = false;
  for (const def of CARS) {
    const o = map && map[def.id];
    if (o && typeof o === 'object') {
      const brand = String(o.brand == null ? def.brand : o.brand).trim().slice(0, 18);
      const model = String(o.model == null ? def.model : o.model).trim().slice(0, 22);
      if (!brand && !model) continue;
      carNameOverrides[def.id] = { brand, model };
      const nm = (brand + ' ' + model).trim();
      if (nm && def.name !== nm) { def.name = nm; changed = true; }
    } else {
      // no override published -> restore the original brand + model name
      const base = `${def.brand} ${def.model}`.trim();
      if (carNameOverrides[def.id]) { delete carNameOverrides[def.id]; changed = true; }
      if (def.name !== base) { def.name = base; changed = true; }
    }
  }
  if (changed) { for (const fn of nameListeners) { try { fn(); } catch (e) {} } }
  return changed;
}
export function getCarBaseName(id) { const d = CAR_BY_ID[id]; return d ? d.name : id; }
export function getCarNameOverride(id) { return carNameOverrides[id] || null; }

// Admin free charge / mail rewards / penalties — persisted through the normal cloud save path.
export function addCurrency(o = {}) {
  const cr = Math.round(Number(o.cr) || 0), gem = Math.round(Number(o.gem) || 0);
  if (!cr && !gem) return { cr: 0, gem: 0 };
  data.cr = Math.max(0, data.cr + cr);
  data.gem = Math.max(0, data.gem + gem);
  notify();
  return { cr, gem };
}
export function setCurrency(cr, gem) {
  if (Number.isFinite(Number(cr))) data.cr = Math.max(0, Math.floor(Number(cr)));
  if (Number.isFinite(Number(gem))) data.gem = Math.max(0, Math.floor(Number(gem)));
  notify();
  return { cr: data.cr, gem: data.gem };
}

// v10 — class tuning gain factor: guarantees basePR + full tune never exceeds the class ceiling
function fullTunePRRaw() { return 5 * (1.4 * 2.0 + 2.0 * 1.5 + 1.8 * 1.7 + 2.2 * 1.3 + 0.8); } // 62.6
function basePR(def) { const b = def.stats; return b.topSpeed * 2.0 + b.accel * 1.5 + b.grip * 1.7 + b.boost * 1.3; }
export function getClassGain(id) {
  const def = CAR_BY_ID[id]; if (!def) return 0.75;
  const g = CLASS_GAIN[def.cls] || 0.75;
  const base = basePR(def), cap = CLASS_CAP[def.cls] || 9999;
  const full = fullTunePRRaw() * g;
  return (base + full > cap) ? Math.max(0.05, (cap - base) / fullTunePRRaw()) : g;
}

// Dealership spec sheet (base ratings -> headline numbers)
export function getCarSpec(id) {
  const def = CAR_BY_ID[id];
  if (!def) return null;
  const b = def.stats;
  const mx = getMaxStats(id);
  return {
    topKmh: Math.round(120 + b.topSpeed * 2.3),
    maxKmh: Math.round(120 + mx.ratings.topSpeed * 2.3),
    zeroTo100: Math.max(2.2, Math.round((9.6 - b.accel * 0.062) * 10) / 10),
    topSpeed: b.topSpeed, accel: b.accel, grip: b.grip, boost: b.boost,
    pr: Math.round(basePR(def)), maxPr: mx.pr, cls: def.cls, classCap: CLASS_CAP[def.cls] || 0,
  };
}

// Performance ceiling for a car: full tune of every part (level 5) under the class gain + ceiling.
export function getMaxStats(id) {
  const def = CAR_BY_ID[id];
  if (!def) return null;
  return computeStats(def, { engine: TUNE_MAX, brake: TUNE_MAX, tire: TUNE_MAX, nitro: TUNE_MAX });
}

function computeStats(def, t) {
  const g = getClassGain(def.id);
  const ts = def.stats.topSpeed + (t.engine || 0) * 1.4 * g;
  const ac = def.stats.accel + (t.engine || 0) * 2.0 * g;
  const gr = def.stats.grip + (t.tire || 0) * 1.8 * g;
  const bo = def.stats.boost + (t.nitro || 0) * 2.2 * g;
  const mult = (r) => 0.86 + r * 0.0028;
  const pr = Math.round(ts * 2.0 + ac * 1.5 + gr * 1.7 + bo * 1.3 + (t.brake || 0) * 0.8 * g);
  return {
    carId: def.id, cls: def.cls, pr,
    topSpeed: mult(ts), accel: mult(ac), grip: mult(gr), boostPower: mult(bo),
    brake: 1 + 0.03 * (t.brake || 0) * Math.min(1, g + 0.25), rev: 1 + 0.03 * (t.brake || 0) * Math.min(1, g + 0.25),
    steer: 1 + 0.012 * (t.tire || 0), boostDrain: 1 - 0.035 * (t.nitro || 0), gaugeRegen: 1 + 0.07 * (t.nitro || 0),
    ratings: { topSpeed: ts, accel: ac, grip: gr, boost: bo },
    tune: { ...t }, maxPr: null, cap: CLASS_CAP[def.cls] || 0,
  };
}

export function getStats(id, tuneOverride) {
  const def = CAR_BY_ID[id];
  if (!def) return null;
  const st = data.owned[id] || defaultCarState(def);
  const t = tuneOverride || st.tune;
  const out = computeStats(def, t);
  out.maxPr = Math.round(basePR(def) + fullTunePRRaw() * getClassGain(id));
  return out;
}

// Preview helper: returns CURRENT vs NEXT-LEVEL stats without touching the save.
export function previewTune(id, part) {
  const def = CAR_BY_ID[id]; const st = data.owned[id];
  if (!def || !st || !(part in st.tune)) return null;
  const lv = st.tune[part];
  if (lv >= TUNE_MAX) return null;
  const cur = getStats(id);
  const nt = { ...st.tune, [part]: lv + 1 };
  const next = computeStats(def, nt);
  next.maxPr = cur.maxPr;
  return { cur, next, cost: TUNE_COSTS[lv], level: lv + 1 };
}

export function getCarCapabilities(id) {
  const def = CAR_BY_ID[id];
  if (!def) return null;
  const md = MODEL_DB[def.modelKey];
  const c = md ? md.cap : { paint: false, wheelColor: false, wheelStyle: false, spoiler: false, exhaust: false, neon: true };
  return { perf: true, ...c };
}

export function getMaxTuneLevel(id, part) {
  const st = data.owned[id];
  return (st && part in st.tune) ? TUNE_MAX : 0;
}

export function getBestOwnedOfClass(cat, cls) {
  const list = CARS.filter((c) => (!cat || c.cat === cat) && c.cls === cls && isOwned(c.id));
  if (!list.length) return null;
  list.sort((a, b) => getStats(b.id).pr - getStats(a.id).pr);
  return list[0];
}

export function getAppearance(id) {
  const def = CAR_BY_ID[id];
  if (!def) return null;
  const st = data.owned[id] || defaultCarState(def);
  const look = st.look;
  return {
    carId: id,
    carName: def.name,
    cat: def.cat,
    tier: def.tier || 0,
    bodyKit: def.bodyKit || 'stock',
    kind: def.cat === 'drift' ? 'drift' : def.cat === 'f1' ? 'f1' : 'coupe',
    color: PAINTS[look.body].hex,
    accent: def.accent,
    wheelColor: WHEEL_COLORS[look.wheelColor].hex,
    spoiler: look.spoiler,
    wheelStyle: look.wheelStyle,
    exhaust: look.exhaust,
    neon: NEONS[look.neon] ? NEONS[look.neon].hex : 0,
    neonId: look.neon,
    decal: def.decal,
    bodyId: look.body,
    modelKey: def.modelKey || null,
    cls: def.cls || 'D',
    name: def.name,
    banks: def.banks || 0,
    caps: getCarCapabilities(id),
    useGLB: !!def.modelKey,
  };
}

// ---------------------------------------------------------------------------
// Actions — cars
// ---------------------------------------------------------------------------
export function buyCar(id) {
  const def = CAR_BY_ID[id];
  if (!def) return { ok: false, reason: 'unknown' };
  if (isOwned(id)) return { ok: false, reason: 'owned' };
  if (data.cr < def.price) return { ok: false, reason: 'cr', need: def.price - data.cr };
  data.cr -= def.price;
  data.owned[id] = defaultCarState(def);
  data.equipped[def.cat] = id;
  data.showcase = id;
  notify();
  return { ok: true, car: def, spent: def.price };
}

export function equipCar(id) {
  const def = CAR_BY_ID[id];
  if (!def) return { ok: false, reason: 'unknown' };
  if (!isOwned(id)) return { ok: false, reason: 'not-owned' };
  data.equipped[def.cat] = id;
  data.showcase = id;
  notify();
  return { ok: true, car: def };
}

export function setShowcase(id) {
  if (!isOwned(id)) return false;
  data.showcase = id;
  notify();
  return true;
}

// Cycle among owned cars in showcase (also equips that car for its category)
export function cycleShowcase(dir) {
  const ids = ownedIds();
  if (!ids.length) return null;
  const cur = Math.max(0, ids.indexOf(data.showcase));
  const next = ids[(cur + (dir < 0 ? -1 : 1) + ids.length) % ids.length];
  data.showcase = next;
  const def = CAR_BY_ID[next];
  data.equipped[def.cat] = next;
  notify();
  return def;
}

// ---------------------------------------------------------------------------
// Actions — performance tuning
// ---------------------------------------------------------------------------
export function tuneCost(id, part) {
  const st = data.owned[id];
  if (!st || !(part in st.tune)) return null;
  const lv = st.tune[part];
  if (lv >= TUNE_MAX) return null;
  return TUNE_COSTS[lv];
}

export function upgradeTune(id, part) {
  const st = data.owned[id];
  if (!st || !(part in st.tune)) return { ok: false, reason: 'unknown' };
  if (st.tune[part] >= TUNE_MAX) return { ok: false, reason: 'max' };
  const cost = TUNE_COSTS[st.tune[part]];
  if (data.cr < cost) return { ok: false, reason: 'cr', need: cost - data.cr };
  data.cr -= cost;
  st.tune[part] += 1;
  notify();
  return { ok: true, level: st.tune[part], spent: cost };
}

// ---------------------------------------------------------------------------
// Actions — cosmetics (unlock once with CR, then freely switch)
// ---------------------------------------------------------------------------
export function cosmeticPrice(id, slot, key) {
  const def = CAR_BY_ID[id];
  const st = data.owned[id];
  const cat = SLOT_CATALOG[slot];
  if (!def || !st || !cat || !cat.defs[key]) return null;
  if (st.unlocked[slot].includes(key)) return 0;      // already unlocked
  if (def.defaults[slot] === key) return 0;
  return cat.defs[key].price || 0;
}

export function isUnlocked(id, slot, key) {
  const st = data.owned[id];
  return !!(st && st.unlocked[slot] && st.unlocked[slot].includes(key));
}

export function selectCosmetic(id, slot, key) {
  const def = CAR_BY_ID[id];
  const st = data.owned[id];
  const cat = SLOT_CATALOG[slot];
  if (!def || !st || !cat || !cat.defs[key]) return { ok: false, reason: 'unknown' };
  const unlockedNow = isUnlocked(id, slot, key);
  let price = 0;
  if (!unlockedNow) {
    price = cosmeticPrice(id, slot, key);
    if (price == null) return { ok: false, reason: 'unknown' };
    if (data.cr < price) return { ok: false, reason: 'cr', need: price - data.cr };
    data.cr -= price;
    st.unlocked[slot].push(key);
  }
  st.look[slot] = key;
  notify();
  return { ok: true, unlockedNow: !unlockedNow, spent: unlockedNow ? 0 : price };
}

// ---------------------------------------------------------------------------
// Rewards
// ---------------------------------------------------------------------------
export function computeReward(mode, res) {
  const lines = [];
  let cr = 0, gem = 0;
  if (mode === 'drift') {
    const score = Math.max(0, res.driftScore || 0);
    const base = 1200;
    const bonus = clamp(Math.round(score / 12), 0, 2600);
    cr = base + bonus;
    lines.push({ label: '완주 보상', cr: base });
    if (bonus > 0) lines.push({ label: `드리프트 콤보 보너스 · ${Math.round(score).toLocaleString('en-US')} PTS`, cr: bonus });
    gem = score >= 6000 ? 8 : score >= 2500 ? 5 : 3;
  } else {
    const rankCr = { 1: 4500, 2: 3000, 3: 1950, 4: 1200 }[res.rank] || 1200;
    cr += rankCr;
    lines.push({ label: `${res.rank}위 완주 보상`, cr: rankCr });
    const lapCount = (res.laps && res.laps.length) || 3;
    const lapBonus = lapCount * 200;
    cr += lapBonus;
    lines.push({ label: `완주 랩 보너스 ×${lapCount}`, cr: lapBonus });
    const driftBonus = clamp(Math.round((res.driftScore || 0) / 15), 0, 900);
    if (driftBonus > 0) { cr += driftBonus; lines.push({ label: '드리프트 보너스', cr: driftBonus }); }
    gem = { 1: 8, 2: 5, 3: 3, 4: 2 }[res.rank] || 2;
  }
  return { cr, gem, lines };
}

export function grantReward(mode, res) {
  const reward = computeReward(mode, res);
  data.cr += reward.cr;
  data.gem += reward.gem;
  data.races += 1;
  notify();
  return reward;
}

// ---------------------------------------------------------------------------
// v9 season career (stage stars persist in the garage save -> cloud synced automatically)
export function getCareerStars() { return { ...(data.career && data.career.stars ? data.career.stars : {}) }; }
export function getStageStars(id) { return Number((data.career && data.career.stars && data.career.stars[id]) || 0); }
// Record the best star count for a stage. Returns { prev, best, improved } and notifies -> cloud push.
export function recordStageStars(id, stars) {
  const n = clamp(Math.floor(Number(stars) || 0), 0, 3);
  if (!data.career) data.career = { stars: {} };
  if (!data.career.stars) data.career.stars = {};
  const prev = Number(data.career.stars[id] || 0);
  const best = Math.max(prev, n);
  if (best > prev) {
    data.career.stars[id] = best;
    notify();
    return { prev, best, improved: true };
  }
  return { prev, best, improved: false };
}

// Multiplayer friend-room bonus — granted on top of the regular race payout.
export function grantMultiBonus(rank) {
  const cr = 600 + (rank === 1 ? 900 : 0);
  data.cr += cr;
  notify();
  return { cr, gem: 0, label: rank === 1 ? '멀티 우승 보너스' : '멀티 레이스 보너스' };
}

// ---------------------------------------------------------------------------
// Cloud sync helpers (js/cloud.js): export / import the persisted save
// ---------------------------------------------------------------------------
export function exportState() {
  try { return JSON.parse(JSON.stringify(data)); } catch (e) { return null; }
}

export function importState(raw) {
  if (!raw || typeof raw !== 'object') return false;
  data = sanitize(raw);
  notify();
  return true;
}

// ---------------------------------------------------------------------------
// Debug snapshot
// ---------------------------------------------------------------------------
export function getDebug() {
  return {
    cr: data.cr, gem: data.gem,
    equipped: { ...data.equipped }, showcase: data.showcase,
    owned: ownedIds(),
    cars: Object.fromEntries(CARS.map((c) => [c.id, {
      owned: isOwned(c.id), cls: c.cls, cat: c.cat, price: c.price, modelKey: c.modelKey, name: c.name,
      basePr: getCarSpec(c.id).pr, maxPr: getCarSpec(c.id).maxPr,
      pr: isOwned(c.id) ? getStats(c.id).pr : null,
      tune: isOwned(c.id) ? { ...data.owned[c.id].tune } : null,
      look: isOwned(c.id) ? { ...data.owned[c.id].look } : null,
      unlocked: isOwned(c.id) ? Object.fromEntries(Object.entries(data.owned[c.id].unlocked).map(([k, v]) => [k, [...v]])) : null,
    }])),
  };
}
