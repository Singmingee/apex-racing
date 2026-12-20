// APEX RACING — garage / economy / save module (localStorage persisted)
// Credits (CR), Gems (GEM), 24 cars (DRIFT / STREET / F1 × 8), performance tuning and cosmetics.
import { clamp } from './util.js?v=9';

const SAVE_KEY = 'apex.garage.v1';
const SAVE_VERSION = 2;

export const TUNE_MAX = 5;
// cost to go from Lv.0->1, 1->2, 2->3, 3->4, 4->5
export const TUNE_COSTS = [600, 1200, 2200, 3800, 6000];
export const START_CR = 2500;
export const START_GEM = 50;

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
export const CARS = [
  // ---------------- DRIFT (8) — 컴팩트 패스트백 → 각진 투어링 GT → 롱노즈 로우 쿠페 → 와이드 하이퍼 ----------------
  {
    id: 'apex86s', cat: 'drift', name: 'APEX 86 S', brand: 'APEX', model: '86 S', price: 0, tier: 0, bodyKit: 'stock', tagline: '앰버 · 컴팩트 패스트백 입문 드리프트',
    stats: { topSpeed: 58, accel: 55, grip: 68, boost: 55 },
    accent: 0x14161b, decal: ['86', 'DRIFT'],
    defaults: { body: 'amber', wheelColor: 'silver', spoiler: 'none', wheelStyle: 'deepdish', exhaust: 'twin', neon: 'none' },
  },
  {
    id: 'kuro_r32', cat: 'drift', name: 'KURO R32 GT', brand: 'KURO', model: 'R32 GT', price: 4500, tier: 1, bodyKit: 'sport', tagline: '미드나잇 블루 · 각진 투어링 박스 GT',
    stats: { topSpeed: 63, accel: 61, grip: 73, boost: 60 },
    accent: 0x11141c, decal: ['32', 'KURO'],
    defaults: { body: 'blue', wheelColor: 'black', spoiler: 'none', wheelStyle: '6spoke', exhaust: 'twin', neon: 'none' },
  },
  {
    id: 'touge_s15', cat: 'drift', name: 'TOUGE S15 PRO', brand: 'TOUGE', model: 'S15 PRO', price: 9500, tier: 1, bodyKit: 'sport', tagline: '에메랄드 민트 · 롱노즈 로우 슬릭 쿠페',
    stats: { topSpeed: 69, accel: 69, grip: 78, boost: 66 },
    accent: 0x0f1512, decal: ['15', 'TOUGE'],
    defaults: { body: 'emerald', wheelColor: 'gold', spoiler: 'none', wheelStyle: '7spoke', exhaust: 'quad', neon: 'cyan' },
  },
  {
    id: 'hiro_fc7', cat: 'drift', name: 'HIRO FC-7', brand: 'HIRO', model: 'FC-7', price: 12000, tier: 2, bodyKit: 'wide', tagline: '스칼렛 레드 · 루버 패스트백 로터리 터보',
    stats: { topSpeed: 72, accel: 72, grip: 80, boost: 68 },
    accent: 0x1b0f0c, decal: ['FC7', 'HIRO'],
    defaults: { body: 'red', wheelColor: 'bronze', spoiler: 'none', wheelStyle: 'yspoke', exhaust: 'twin', neon: 'none' },
  },
  {
    id: 'yama_350z', cat: 'drift', name: 'YAMA 350Z', brand: 'YAMA', model: '350Z', price: 13500, tier: 2, bodyKit: 'wide', tagline: '펄 화이트 · 롱노즈 V6 스플릿 핀',
    stats: { topSpeed: 74, accel: 74, grip: 82, boost: 70 },
    accent: 0x14161b, decal: ['350', 'YAMA'],
    defaults: { body: 'white', wheelColor: 'gold', spoiler: 'none', wheelStyle: '5spoke', exhaust: 'quad', neon: 'amber' },
  },
  {
    id: 'kaze_a90', cat: 'drift', name: 'KAZE A90', brand: 'KAZE', model: 'A90', price: 15000, tier: 2, bodyKit: 'wide', tagline: '로얄 블루 · 루프 스쿱 스트리트 머신',
    stats: { topSpeed: 76, accel: 76, grip: 83, boost: 73 },
    accent: 0x0f1218, decal: ['90', 'KAZE'],
    defaults: { body: 'blue', wheelColor: 'black', spoiler: 'none', wheelStyle: 'turbine', exhaust: 'quad', neon: 'cyan' },
  },
  {
    id: 'ronin_r34', cat: 'drift', name: 'RONIN R34', brand: 'RONIN', model: 'R34', price: 16500, tier: 3, bodyKit: 'hyper', tagline: '옵시디언 블랙 · 하이 데크리드 투어링 GT',
    stats: { topSpeed: 78, accel: 78, grip: 85, boost: 75 },
    accent: 0xd81f2a, decal: ['34', 'RONIN'],
    defaults: { body: 'black', wheelColor: 'gold', spoiler: 'none', wheelStyle: 'starforged', exhaust: 'quad', neon: 'red' },
  },
  {
    id: 'valkyrie_rx', cat: 'drift', name: 'VALKYRIE RX', brand: 'VALKYRIE', model: 'RX', price: 18000, tier: 3, bodyKit: 'hyper', tagline: '크림슨 골드 · 울트라 와이드 하이퍼 패스트백',
    stats: { topSpeed: 80, accel: 80, grip: 86, boost: 78 },
    accent: 0xe7b23a, decal: ['RX', 'VALKYRIE'],
    defaults: { body: 'red', wheelColor: 'gold', spoiler: 'none', wheelStyle: 'aerodisc', exhaust: 'quad', neon: 'amber' },
  },

  // ---------------- STREET (8) — 밸런스 GT → 쐐기형 V8 → 트윈터보 GT → 롱테일 트랙카 → 하이퍼 ----------------
  {
    id: 'apex07gt', cat: 'street', name: 'APEX 07 GT', brand: 'APEX', model: '07 GT', price: 0, tier: 0, bodyKit: 'stock', tagline: '틸 시안 · 균형형 미드십 GT',
    stats: { topSpeed: 60, accel: 58, grip: 64, boost: 56 },
    accent: 0x0e1420, decal: ['07', 'APEX'],
    defaults: { body: 'teal', wheelColor: 'silver', spoiler: 'none', wheelStyle: '10spoke', exhaust: 'twin', neon: 'none' },
  },
  {
    id: 'strada_v8', cat: 'street', name: 'STRADA V8', brand: 'STRADA', model: 'V8', price: 5000, tier: 1, bodyKit: 'sport', tagline: '펄 화이트 · 날카로운 쐐기형 V8 슈퍼카',
    stats: { topSpeed: 66, accel: 64, grip: 66, boost: 62 },
    accent: 0x15181f, decal: ['08', 'STRADA'],
    defaults: { body: 'white', wheelColor: 'silver', spoiler: 'none', wheelStyle: '5spoke', exhaust: 'quad', neon: 'none' },
  },
  {
    id: 'velo_m4', cat: 'street', name: 'VELO M4 CS', brand: 'VELO', model: 'M4 CS', price: 7500, tier: 1, bodyKit: 'sport', tagline: '앰버 골드 · 트윈터보 쿠페 GT',
    stats: { topSpeed: 69, accel: 67, grip: 68, boost: 65 },
    accent: 0x111318, decal: ['M4', 'VELO'],
    defaults: { body: 'amber', wheelColor: 'black', spoiler: 'none', wheelStyle: 'yspoke', exhaust: 'quad', neon: 'none' },
  },
  {
    id: 'solar_r10', cat: 'street', name: 'SOLAR R10', brand: 'SOLAR', model: 'R10', price: 11000, tier: 2, bodyKit: 'wide', tagline: '선셋 오렌지 · 더블 버블 트랙카',
    stats: { topSpeed: 74, accel: 72, grip: 74, boost: 70 },
    accent: 0x1a1208, decal: ['10', 'SOLAR'],
    defaults: { body: 'orange', wheelColor: 'black', spoiler: 'none', wheelStyle: 'turbine', exhaust: 'quad', neon: 'amber' },
  },
  {
    id: 'brera_gts', cat: 'street', name: 'BRERA GT-S', brand: 'BRERA', model: 'GT-S', price: 13000, tier: 2, bodyKit: 'wide', tagline: '에메랄드 · 롱테일 이탈리안 GT',
    stats: { topSpeed: 77, accel: 75, grip: 76, boost: 73 },
    accent: 0x0f1512, decal: ['GTS', 'BRERA'],
    defaults: { body: 'emerald', wheelColor: 'silver', spoiler: 'none', wheelStyle: '6spoke', exhaust: 'quad', neon: 'none' },
  },
  {
    id: 'tempest_rs', cat: 'street', name: 'TEMPEST RS', brand: 'TEMPEST', model: 'RS', price: 15500, tier: 2, bodyKit: 'wide', tagline: '선셋 오렌지 · 트랙 포커스 에어로 RS',
    stats: { topSpeed: 80, accel: 78, grip: 78, boost: 76 },
    accent: 0x17120c, decal: ['RS', 'TEMPEST'],
    defaults: { body: 'orange', wheelColor: 'bronze', spoiler: 'none', wheelStyle: 'starforged', exhaust: 'quad', neon: 'amber' },
  },
  {
    id: 'aether_v12', cat: 'street', name: 'AETHER V12', brand: 'AETHER', model: 'V12', price: 17500, tier: 3, bodyKit: 'hyper', tagline: '바이올렛 · 롱테일 V12 하이퍼 GT',
    stats: { topSpeed: 83, accel: 81, grip: 82, boost: 80 },
    accent: 0xffb020, decal: ['V12', 'AETHER'],
    defaults: { body: 'violet', wheelColor: 'gold', spoiler: 'none', wheelStyle: '7spoke', exhaust: 'quad', neon: 'purple' },
  },
  {
    id: 'phantom_one', cat: 'street', name: 'PHANTOM ONE', brand: 'PHANTOM', model: 'ONE', price: 22000, tier: 3, bodyKit: 'hyper', tagline: '건메탈 실버 · 극단적 로우 와이드 하이퍼카',
    stats: { topSpeed: 85, accel: 84, grip: 84, boost: 84 },
    accent: 0xffb020, decal: ['01', 'PHANTOM'],
    defaults: { body: 'silver', wheelColor: 'gold', spoiler: 'none', wheelStyle: 'deepdish', exhaust: 'quad', neon: 'cyan' },
  },

  // ---------------- F1 (8) — 클래식 슬림 → 하이노즈 → 볼륨 사이드포드 → 제로포드 샤크핀 → 캐노피 하이퍼 ----------------
  {
    id: 'apx01_rookie', cat: 'f1', name: 'APX-01 ROOKIE', brand: 'APX', model: '01 ROOKIE', price: 0, tier: 0, bodyKit: 'stock', tagline: '스칼렛 레드 · 슬림 클래식 오픈휠',
    stats: { topSpeed: 62, accel: 60, grip: 62, boost: 58 },
    accent: 0xf2f4f8, decal: null,
    defaults: { body: 'red', wheelColor: 'silver', spoiler: 'none', wheelStyle: '5spoke', exhaust: 'single', neon: 'none' },
  },
  {
    id: 'sprint_f3', cat: 'f1', name: 'SPRINT F3', brand: 'SPRINT', model: 'F3', price: 3500, tier: 1, bodyKit: 'sport', tagline: '틸 시안 · 경량 컴팩트 F3',
    stats: { topSpeed: 66, accel: 65, grip: 67, boost: 62 },
    accent: 0xffd23a, decal: null,
    defaults: { body: 'teal', wheelColor: 'silver', spoiler: 'none', wheelStyle: '6spoke', exhaust: 'single', neon: 'none' },
  },
  {
    id: 'veloce_f2', cat: 'f1', name: 'VELOCE F2', brand: 'VELOCE', model: 'F2', price: 6500, tier: 1, bodyKit: 'sport', tagline: '로얄 블루 · 하이 노즈 볼륨 사이드포드',
    stats: { topSpeed: 70, accel: 68, grip: 70, boost: 66 },
    accent: 0xffd23a, decal: null,
    defaults: { body: 'blue', wheelColor: 'silver', spoiler: 'none', wheelStyle: '7spoke', exhaust: 'twin', neon: 'none' },
  },
  {
    id: 'apex24_evo', cat: 'f1', name: 'APEX-24 EVO', brand: 'APEX', model: '24 EVO', price: 9500, tier: 1, bodyKit: 'sport', tagline: '에메랄드 · 밸런스드 24 에보 패키지',
    stats: { topSpeed: 72, accel: 71, grip: 73, boost: 69 },
    accent: 0xf2f4f8, decal: null,
    defaults: { body: 'emerald', wheelColor: 'black', spoiler: 'none', wheelStyle: '8spoke', exhaust: 'twin', neon: 'none' },
  },
  {
    id: 'titan_rs1', cat: 'f1', name: 'TITAN RS1', brand: 'TITAN', model: 'RS1', price: 12000, tier: 2, bodyKit: 'wide', tagline: '로얄 블루 · 머슬 롱휠베이스 RS1',
    stats: { topSpeed: 76, accel: 75, grip: 76, boost: 73 },
    accent: 0xffb020, decal: null,
    defaults: { body: 'blue', wheelColor: 'gold', spoiler: 'none', wheelStyle: '10spoke', exhaust: 'twin', neon: 'amber' },
  },
  {
    id: 'kinetic_f1', cat: 'f1', name: 'KINETIC F1', brand: 'KINETIC', model: 'F1', price: 14000, tier: 2, bodyKit: 'wide', tagline: '옵시디언 민트 · 언더컷 제로포드 샤크핀',
    stats: { topSpeed: 80, accel: 78, grip: 78, boost: 76 },
    accent: 0x2ee6a8, decal: null,
    defaults: { body: 'black', wheelColor: 'gold', spoiler: 'none', wheelStyle: 'yspoke', exhaust: 'twin', neon: 'cyan' },
  },
  {
    id: 'nova_x_aero', cat: 'f1', name: 'NOVA-X AERO', brand: 'NOVA-X', model: 'AERO', price: 18000, tier: 3, bodyKit: 'hyper', tagline: '바이올렛 · 캐노피 에어로 프로토타입',
    stats: { topSpeed: 83, accel: 82, grip: 82, boost: 81 },
    accent: 0x2ad8ff, decal: null,
    defaults: { body: 'violet', wheelColor: 'silver', spoiler: 'none', wheelStyle: 'turbine', exhaust: 'quad', neon: 'purple' },
  },
  {
    id: 'zero_x_pro', cat: 'f1', name: 'ZERO-X PRO', brand: 'ZERO-X', model: 'PRO', price: 28000, tier: 3, bodyKit: 'hyper', tagline: '샴페인 골드 · 아치 윙 X핀 미래형 하이퍼',
    stats: { topSpeed: 90, accel: 88, grip: 88, boost: 88 },
    accent: 0xd4a233, decal: null,
    defaults: { body: 'white', wheelColor: 'gold', spoiler: 'none', wheelStyle: 'aerodisc', exhaust: 'quad', neon: 'amber' },
  },
];

export const CAR_BY_ID = Object.fromEntries(CARS.map((c) => [c.id, c]));

export function getCarDef(id) { return CAR_BY_ID[id] || null; }
export function carsByCat(cat) { return CARS.filter((c) => c.cat === cat); }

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
    showcase: equipped.drift,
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
  else out.showcase = out.equipped.drift;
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
export function getShowcaseDef() { return CAR_BY_ID[data.showcase] || CAR_BY_ID[data.equipped.drift]; }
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

// Dealership spec sheet (derived from base ratings so every car has clear headline numbers)
export function getCarSpec(id) {
  const def = CAR_BY_ID[id];
  if (!def) return null;
  const b = def.stats;
  return {
    topKmh: Math.round(210 + b.topSpeed * 2.15),
    zeroTo100: Math.max(2.4, Math.round((9.6 - b.accel * 0.062) * 10) / 10),
    topSpeed: b.topSpeed, accel: b.accel, grip: b.grip, boost: b.boost,
    pr: Math.round(b.topSpeed * 2.0 + b.accel * 1.5 + b.grip * 1.7 + b.boost * 1.3),
  };
}

// ---------------------------------------------------------------------------
// Performance stats
// ---------------------------------------------------------------------------
export function getStats(id) {
  const def = CAR_BY_ID[id];
  if (!def) return null;
  const st = data.owned[id] || defaultCarState(def);
  const t = st.tune;
  const ts = def.stats.topSpeed + t.engine * 1.4;
  const ac = def.stats.accel + t.engine * 2.0;
  const gr = def.stats.grip + t.tire * 1.8;
  const bo = def.stats.boost + t.nitro * 2.2;
  const mult = (r) => 0.86 + r * 0.0028;
  const pr = Math.round(ts * 2.0 + ac * 1.5 + gr * 1.7 + bo * 1.3 + t.brake * 0.8);
  return {
    carId: id,
    pr,
    // physics multipliers applied on top of each mode's base physics (js/game.js)
    topSpeed: mult(ts),
    accel: mult(ac),
    grip: mult(gr),
    boostPower: mult(bo),
    brake: 1 + 0.03 * t.brake,
    rev: 1 + 0.03 * t.brake,
    steer: 1 + 0.012 * t.tire,
    boostDrain: 1 - 0.035 * t.nitro,
    gaugeRegen: 1 + 0.07 * t.nitro,
    // display ratings (0..100 scale with tuning)
    ratings: { topSpeed: ts, accel: ac, grip: gr, boost: bo },
    tune: { ...t },
  };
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
    const base = 400;
    const bonus = clamp(Math.round(score / 25), 0, 800);
    cr = base + bonus;
    lines.push({ label: '완주 보상', cr: base });
    if (bonus > 0) lines.push({ label: `드리프트 콤보 보너스 · ${Math.round(score).toLocaleString('en-US')} PTS`, cr: bonus });
    gem = score >= 6000 ? 5 : score >= 2500 ? 3 : 2;
  } else {
    const rankCr = { 1: 1500, 2: 1000, 3: 650, 4: 400 }[res.rank] || 400;
    cr += rankCr;
    lines.push({ label: `${res.rank}위 완주 보상`, cr: rankCr });
    const lapCount = (res.laps && res.laps.length) || 3;
    const lapBonus = lapCount * 80;
    cr += lapBonus;
    lines.push({ label: `완주 랩 보너스 ×${lapCount}`, cr: lapBonus });
    const driftBonus = clamp(Math.round((res.driftScore || 0) / 25), 0, 300);
    if (driftBonus > 0) { cr += driftBonus; lines.push({ label: '드리프트 보너스', cr: driftBonus }); }
    gem = { 1: 5, 2: 3, 3: 2, 4: 1 }[res.rank] || 1;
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
  const cr = 200 + (rank === 1 ? 300 : 0);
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
      owned: isOwned(c.id),
      pr: isOwned(c.id) ? getStats(c.id).pr : null,
      tune: isOwned(c.id) ? { ...data.owned[c.id].tune } : null,
      look: isOwned(c.id) ? { ...data.owned[c.id].look } : null,
      unlocked: isOwned(c.id) ? Object.fromEntries(Object.entries(data.owned[c.id].unlocked).map(([k, v]) => [k, [...v]])) : null,
    }])),
  };
}
