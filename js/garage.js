// SPRINT — garage / economy / save module (localStorage persisted)
// Credits (CR), Gems (GEM), 45 cars (RALLY / STREET / F1), performance tuning and cosmetics.
import { clamp } from './util.js?v=24';
import { MODEL_DB } from './modeldb.js?v=24';

const SAVE_KEY = 'apex.garage.v1';
const SAVE_VERSION = 5;

export const TUNE_MAX = 5;
// cost to go from Lv.0->1, 1->2, 2->3, 3->4, 4->5
export const TUNE_COSTS = [600, 1200, 2200, 3800, 6000];
// v14 — every performance upgrade now also consumes matching tuning parts (tiered 1→5)
export const TUNE_PART_NEEDS = [1, 2, 3, 4, 5];
// v15 tutorial economy: brand-new accounts start at 0 CR with no cars and drop straight into the
// loaner tutorial (BMW M4 GT3 Evo). The tutorial pays up to 10,000 CR; the starter D-class
// SUBARU IMPREZA WRX STI costs 7,500 CR → ~2,500 CR leftover for first tuning parts.
export const START_CR = 0;
export const START_GEM = 50;
export const STARTER_ID = 'toyota_gr_yaris_2021';   // v16: real GR Yaris replaces the old low-poly starter
export const STARTER_PRICE = 7500;
export const TUTORIAL_LOANER_ID = 'tr_bmw_gt3';

// v14 — tuning parts economy (CR + matching Upgrade Parts)
export const PART_INFO = {
  engine: { id: 'engine', name: '엔진 키트', icon: '⚙', color: '#ff8a3c' },
  brake: { id: 'brake', name: '브레이크 키트', icon: '🛑', color: '#ff5a6e' },
  tire: { id: 'tire', name: '타이어·서스펜션 키트', icon: '◉', color: '#35d6a4' },
  nitro: { id: 'nitro', name: '니트로·부스트 키트', icon: '⚡', color: '#2ad8ff' },
};
export const PART_IDS = ['engine', 'brake', 'tire', 'nitro'];
export const PART_PACKS = [
  { id: 'pack_engine_cr', part: 'engine', amount: 4, price: 1400, cur: 'CR', name: '엔진 키트 ×4' },
  { id: 'pack_brake_cr', part: 'brake', amount: 4, price: 1300, cur: 'CR', name: '브레이크 키트 ×4' },
  { id: 'pack_tire_cr', part: 'tire', amount: 4, price: 1400, cur: 'CR', name: '타이어·서스펜션 키트 ×4' },
  { id: 'pack_nitro_cr', part: 'nitro', amount: 4, price: 1500, cur: 'CR', name: '니트로·부스트 키트 ×4' },
  { id: 'pack_engine_gem', part: 'engine', amount: 12, price: 30, cur: 'GEM', name: '엔진 키트 ×12' },
  { id: 'pack_brake_gem', part: 'brake', amount: 12, price: 30, cur: 'GEM', name: '브레이크 키트 ×12' },
  { id: 'pack_tire_gem', part: 'tire', amount: 12, price: 30, cur: 'GEM', name: '타이어·서스펜션 키트 ×12' },
  { id: 'pack_nitro_gem', part: 'nitro', amount: 12, price: 30, cur: 'GEM', name: '니트로·부스트 키트 ×12' },
  { id: 'pack_mixed', part: 'all', amount: 2, price: 6800, cur: 'CR', name: '올인원 튜닝 키트 (각 2개)' },
  { id: 'pack_mixed_gem', part: 'all', amount: 5, price: 75, cur: 'GEM', name: '프로 튜닝 키트 (각 5개)' },
];
export function partNeed(level) { return TUNE_PART_NEEDS[Math.max(0, Math.min(TUNE_MAX - 1, level))] || 1; }
export function packById(id) { return PART_PACKS.find((p) => p.id === id) || null; }

// v10 — D → C → B → A → S class system (strict progression ceilings)
export const CLASS_ORDER = ['D', 'C', 'B', 'A', 'S'];
export const CLASS_INFO = {
  D: { id: 'D', label: 'CLASS D', ko: '입문', color: '#9fb0c6', priceMin: 0, priceMax: 25000 },
  C: { id: 'C', label: 'CLASS C', ko: '스포츠', color: '#35d6a4', priceMin: 40000, priceMax: 90000 },
  B: { id: 'B', label: 'CLASS B', ko: '퍼포먼스', color: '#2ad8ff', priceMin: 140000, priceMax: 350000 },
  A: { id: 'A', label: 'CLASS A', ko: '슈퍼카', color: '#ffb020', priceMin: 500000, priceMax: 800000 },
  S: { id: 'S', label: 'CLASS S', ko: '하이퍼 · 컨셉', color: '#ff3a5c', priceMin: 1500000, priceMax: 2100000 },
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
// v15 — the DRIFT car category becomes RALLY (internal id 'drift' is kept so saves, career stars and
// leaderboards stay compatible; every visible label / icon / tuning is rally-spec).
export const CATEGORY_INFO = {
  drift: { id: 'drift', label: 'RALLY', ko: '랠리', color: '#ff8a1e', mode: 'drift', icon: 'rally' },
  street: { id: 'street', label: 'STREET', ko: '스트리트', color: '#2ad8ff', mode: 'street', icon: 'street' },
  f1: { id: 'f1', label: 'F1', ko: '오픈휠', color: '#ff3a4c', mode: 'f1', icon: 'f1' },
};
// accept 'rally' anywhere a category key is passed in
export function normCat(cat) { return cat === 'rally' ? 'drift' : cat; }

// ---------------------------------------------------------------------------
// Cosmetic catalogues
// ---------------------------------------------------------------------------
export const PAINTS = {
  silver: { id: 'silver', name: '실버', hex: 0xc8ced8, price: 0 },
  white: { id: 'white', name: '펄 화이트', hex: 0xf2f4f8, price: 0 },
  black: { id: 'black', name: '옵시디언 블랙', hex: 0x14171d, price: 380 },
  red: { id: 'red', name: '스칼렛 레드', hex: 0xc21723, price: 420 },   // v20: deeper metallic scarlet (was 0xd81f2a → read coral under bright studio light)
  teal: { id: 'teal', name: '시안 틸', hex: 0x17b6c9, price: 420 },
  blue: { id: 'blue', name: '로얄 블루', hex: 0x234fd6, price: 420 },
  orange: { id: 'orange', name: '선셋 오렌지', hex: 0xff6a1a, price: 420 },
  amber: { id: 'amber', name: '앰버 골드', hex: 0xff9a1f, price: 380 },
  emerald: { id: 'emerald', name: '에메랄드', hex: 0x1fc98f, price: 450 },
  violet: { id: 'violet', name: '바이올렛', hex: 0x8a4fff, price: 480 },
};
export const PAINT_ORDER = ['silver', 'white', 'black', 'red', 'teal', 'blue', 'orange', 'amber', 'emerald', 'violet'];

export const WHEEL_COLORS = {
  silver: { id: 'silver', name: '건메탈 실버', hex: 0x9aa5b4, price: 0 },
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
  stock: { id: 'stock', name: '순정 휠', sub: '제조사 순정 휠', price: 0 },
  'oem-macan': { id: 'oem-macan', name: '10-스포크 알로이', sub: 'OEM 퍼포먼스 투어링', price: 320 },
  'oem-mx5': { id: 'oem-mx5', name: 'Y-스포크 경량', sub: 'OEM 경량 Y-메쉬', price: 300 },
  'oem-gt43': { id: 'oem-gt43', name: '트윈 5-스포크', sub: 'OEM 그랜드 투어러', price: 340 },
  'oem-w202': { id: 'oem-w202', name: '클래식 멀티홀', sub: 'OEM 80s 클래식', price: 280 },
  'oem-mustang': { id: 'oem-mustang', name: '5-스포크 레이싱', sub: 'OEM 머슬 스타일', price: 360 },
  'oem-x5': { id: 'oem-x5', name: '스타 스포크', sub: 'OEM SUV 스타일', price: 320 },
  'oem-mazda3': { id: 'oem-mazda3', name: '메쉬 알로이', sub: 'OEM 컴팩트 스포츠', price: 340 },
  'oem-q50': { id: 'oem-q50', name: '터빈 알로이', sub: 'OEM 퍼포먼스 터빈', price: 420 },
};
export const WHEEL_STYLE_ORDER = ['stock', 'oem-macan', 'oem-mx5', 'oem-gt43', 'oem-w202', 'oem-mustang', 'oem-x5', 'oem-mazda3', 'oem-q50'];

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
// v11 — STYLE cosmetics shop (titles / nickname gradients / profile frames / plates / nitro flame colour)
// ---------------------------------------------------------------------------
export const COSMETICS = {
  title: {
    label: '칭호', order: ['title_rookie', 'title_apex', 'title_drift', 'title_xmas', 'title_storm', 'title_hell', 'title_legend'],
    defs: {
      title_rookie: { id: 'title_rookie', name: '루키 드라이버', price: 0, cur: 'CR' },
      title_apex: { id: 'title_apex', name: '에이펙스 레이서', price: 6000, cur: 'CR' },
      title_drift: { id: 'title_drift', name: '드리프트 스톰', price: 12000, cur: 'CR' },
      title_xmas: { id: 'title_xmas', name: '산타의 썰매꾼', price: 4500, cur: 'CR' },
      title_storm: { id: 'title_storm', name: '스카이라인 스톰', price: 50000, cur: 'CR' },
      title_hell: { id: 'title_hell', name: '그린 헬 정복자', price: 45, cur: 'GEM' },
      title_legend: { id: 'title_legend', name: '불멸의 레전드', price: 120, cur: 'GEM' },
    },
  },
  gradient: {
    label: '닉네임 그라데이션', order: ['grad_none', 'grad_cyan', 'grad_emerald', 'grad_gold', 'grad_crimson', 'grad_holiday'],
    defs: {
      grad_none: { id: 'grad_none', name: '기본 화이트', from: '#f2f5fa', to: '#f2f5fa', price: 0, cur: 'CR' },
      grad_cyan: { id: 'grad_cyan', name: '네온 시안', from: '#38e8ff', to: '#7c6bff', price: 5000, cur: 'CR' },
      grad_emerald: { id: 'grad_emerald', name: '에메랄드 플래시', from: '#5cffa8', to: '#1fb6ff', price: 5500, cur: 'CR' },
      grad_gold: { id: 'grad_gold', name: '골드 러시', from: '#ffe07a', to: '#ff8a1e', price: 6500, cur: 'CR' },
      grad_crimson: { id: 'grad_crimson', name: '크림슨 플레임', from: '#ff5a6e', to: '#ffb020', price: 7500, cur: 'CR' },
      grad_holiday: { id: 'grad_holiday', name: '홀리데이 레드→골드', from: '#ff3a4c', to: '#ffd24a', price: 12, cur: 'GEM' },
    },
  },
  frame: {
    label: '프로필 프레임', order: ['frame_none', 'frame_cyan', 'frame_gold', 'frame_crimson', 'frame_holiday'],
    defs: {
      frame_none: { id: 'frame_none', name: '기본 프레임', color: '#5b6678', price: 0, cur: 'CR' },
      frame_cyan: { id: 'frame_cyan', name: '시안 네온 프레임', color: '#2ad8ff', price: 4000, cur: 'CR' },
      frame_gold: { id: 'frame_gold', name: '골드 챔피언 프레임', color: '#ffc23a', price: 8000, cur: 'CR' },
      frame_crimson: { id: 'frame_crimson', name: '크림슨 레이서 프레임', color: '#ff3a5c', price: 9000, cur: 'CR' },
      frame_holiday: { id: 'frame_holiday', name: '크리스마스 리스 프레임', color: '#35c46a', price: 10, cur: 'GEM' },
    },
  },
  plate: {
    label: '번호판', order: ['plate_none', 'plate_black', 'plate_gold', 'plate_neon', 'plate_xmas'],
    defs: {
      plate_none: { id: 'plate_none', name: 'VZ-01', sub: '스탠다드', price: 0, cur: 'CR' },
      plate_black: { id: 'plate_black', name: 'VZ-77', sub: '블랙 에디션', price: 3000, cur: 'CR' },
      plate_gold: { id: 'plate_gold', name: 'GOLD-99', sub: '골드 플레이트', price: 6000, cur: 'CR' },
      plate_neon: { id: 'plate_neon', name: 'NEON-88', sub: '네온 글로우', price: 5000, cur: 'CR' },
      plate_xmas: { id: 'plate_xmas', name: 'XMAS-25', sub: '홀리데이 스페셜', price: 4500, cur: 'CR' },
    },
  },
  nitro: {
    label: '니트로 화염', order: ['nitro_cyan', 'nitro_gold', 'nitro_emerald', 'nitro_crimson', 'nitro_violet'],
    defs: {
      nitro_cyan: { id: 'nitro_cyan', name: '시안 플레임', hex: 0x66d8ff, price: 0, cur: 'CR' },
      nitro_gold: { id: 'nitro_gold', name: '골드 플레임', hex: 0xffc23a, price: 5000, cur: 'CR' },
      nitro_emerald: { id: 'nitro_emerald', name: '에메랄드 플레임', hex: 0x39ff9c, price: 5500, cur: 'CR' },
      nitro_crimson: { id: 'nitro_crimson', name: '크림슨 플레임', hex: 0xff3a4c, price: 6000, cur: 'CR' },
      nitro_violet: { id: 'nitro_violet', name: '바이올렛 플레임', hex: 0xb06bff, price: 6500, cur: 'CR' },
    },
  },
};
export const DEFAULT_COSMETIC_EQUIP = { title: 'title_rookie', gradient: 'grad_none', frame: 'frame_none', plate: 'plate_none', nitro: 'nitro_cyan' };
export const DEFAULT_COSMETIC_OWNED = { title_rookie: 1, grad_none: 1, frame_none: 1, plate_none: 1, nitro_cyan: 1 };

// ---------------------------------------------------------------------------
// v11 — SEASON BATTLE PASS (Tiers 1–30, free + premium CR/GEM track)
// ---------------------------------------------------------------------------
export const PASS_TIERS = 30;
export const PASS_XP_PER_TIER = 800;
export const PASS_PREMIUM_GEM = 300;
// v15 — Battle Pass economy nerf: NO free car rewards (user: "자동차도 주지말고"), tiny CR/GEM payouts,
// most tiers now grant modest tuning parts (engine / tire / brake / nitro ×1–2).
const PASS_FREE = [
  { cr: 300 }, { parts: { tire: 1 } }, { cr: 400 }, { cosmetic: ['grad_cyan', '닉네임 그라데이션 · 네온 시안'] }, { parts: { engine: 1 } },
  { cr: 500 }, { parts: { brake: 1 } }, { cosmetic: ['title_apex', '칭호 · 에이펙스 레이서'] }, { cr: 600 }, { parts: { nitro: 1 } },
  { cr: 700 }, { cosmetic: ['plate_xmas', '번호판 · XMAS-25'] }, { parts: { engine: 1, tire: 1 } }, { cr: 800 }, { cosmetic: ['frame_cyan', '프레임 · 시안 네온'] },
  { parts: { brake: 2 } }, { cr: 900 }, { parts: { nitro: 2 } }, { cr: 1000 }, { gem: 3 },
  { cosmetic: ['nitro_gold', '니트로 화염 · 골드'] }, { parts: { engine: 2, tire: 2 } }, { cr: 1200 }, { parts: { brake: 2, nitro: 2 } }, { gem: 5 },
  { cr: 1500 }, { parts: { engine: 3 } }, { cosmetic: ['frame_gold', '프레임 · 골드 챔피언'] }, { cr: 2000 }, { gem: 8 },
];
const PASS_PREM = [
  { cr: 500 }, { parts: { engine: 1 } }, { gem: 2 }, { parts: { tire: 2 } }, { cosmetic: ['title_xmas', '칭호 · 산타의 썰매꾼'] },
  { cr: 700 }, { parts: { brake: 1 } }, { gem: 3 }, { parts: { nitro: 1 } }, { cosmetic: ['grad_gold', '닉네임 그라데이션 · 골드 러시'] },
  { cr: 900 }, { parts: { engine: 2 } }, { gem: 5 }, { parts: { tire: 2 } }, { cosmetic: ['nitro_emerald', '니트로 화염 · 에메랄드'] },
  { cr: 1200 }, { parts: { brake: 2 } }, { gem: 6 }, { parts: { nitro: 2 } }, { cosmetic: ['plate_gold', '번호판 · GOLD-99'] },
  { cr: 1500 }, { parts: { engine: 2, tire: 2 } }, { gem: 8 }, { parts: { brake: 2, nitro: 2 } }, { cosmetic: ['frame_crimson', '프레임 · 크림슨 레이서'] },
  { cr: 2000 }, { gem: 10 }, { parts: { engine: 3, tire: 3 } }, { cosmetic: ['title_legend', '칭호 · 불멸의 레전드'] }, { gem: 15 },
];
export const PASS_REWARDS = Array.from({ length: PASS_TIERS }, (_, i) => ({
  tier: i + 1, free: PASS_FREE[i] || { cr: 300 }, premium: PASS_PREM[i] || { parts: { tire: 1 } },
}));
export function passRewardLabel(r) {
  if (!r) return '';
  if (r.car) return r.car[1];
  if (r.cosmetic) return r.cosmetic[1];
  const parts = [];
  if (r.parts) for (const [id, n] of Object.entries(r.parts)) { const pi = PART_INFO[id] || { icon: '🔧', name: id }; parts.push(`${pi.icon} ${pi.name} ×${n}`); }
  if (r.cr) parts.push(`${formatCR(r.cr)} CR`);
  if (r.gem) parts.push(`${r.gem} GEM`);
  return parts.join(' + ');
}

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
  // v10.1 — curated real .glb line-up (21 vehicles after quality audit), CLASS D -> S with strict PR bands.
  // ids/modelKeys unchanged so existing saves & cloud data keep working.
  {
    id: 'camaro_19', cat: 'street', cls: 'C', modelKey: 'camaro_19', name: 'CHEVROLET CAMARO SS 2019', brand: 'CHEVROLET', model: 'CAMARO SS', price: 84000, tier: 1, bodyKit: 'stock',
    tagline: '섀도우 그레이 · 6.2L V8 아메리칸 머슬', stats: { topSpeed: 66, accel: 64, grip: 66, boost: 64 }, accent: 0x111318, decal: null,
    defaults: { body: 'black', wheelColor: 'black', spoiler: 'none', wheelStyle: 'stock', exhaust: 'quad', neon: 'none' },
  },
  {
    id: 'tr_egt', cat: 'street', cls: 'C', modelKey: 'tr_egt', name: 'SPRINT E-GT ELECTRIC', brand: 'SPRINT', model: 'E-GT ELECTRIC', price: 78000, tier: 2, bodyKit: 'stock',
    tagline: '딥 틸 · 일렉트릭 그랜드 투어러', stats: { topSpeed: 67, accel: 66, grip: 72, boost: 67 }, accent: 0x2ad8ff, decal: null,
    defaults: { body: 'teal', wheelColor: 'silver', spoiler: 'none', wheelStyle: 'stock', exhaust: 'single', neon: 'none' },
  },
  {
    id: 'bmw_m4', cat: 'street', cls: 'B', modelKey: 'bmw_m4', name: 'BMW M4 COMPETITION', brand: 'BMW', model: 'M4 COMPETITION', price: 280000, tier: 2, bodyKit: 'stock',
    tagline: '알파인 화이트 · M 트윈터보 6기통 쿠페', stats: { topSpeed: 79, accel: 78, grip: 82, boost: 79 }, accent: 0x111318, decal: null,
    defaults: { body: 'white', wheelColor: 'black', spoiler: 'none', wheelStyle: 'stock', exhaust: 'quad', neon: 'none' },
  },
  // v20 (#23151) — bmw_m4_launch early-bird gift car RECALLED & removed from the roster (owners migrated in sanitize)
  {
    id: 'dg_macan', cat: 'drift', cls: 'B', modelKey: 'dg_macan', name: 'PORSCHE MACAN 2022', brand: 'PORSCHE', model: 'MACAN 2022', price: 210000, tier: 2, bodyKit: 'stock',
    tagline: '크림슨 레드 · 랠리 레이드 퍼포먼스 SUV', stats: { topSpeed: 75, accel: 73, grip: 80, boost: 76 }, accent: 0x111318, decal: null,
    defaults: { body: 'red', wheelColor: 'silver', spoiler: 'none', wheelStyle: 'stock', exhaust: 'quad', neon: 'none' },
  },
  {
    id: 'dg_gt43', cat: 'street', cls: 'B', modelKey: 'dg_gt43', name: 'MERCEDES-AMG GT 43 4-DOOR', brand: 'MERCEDES-AMG', model: 'GT 43 4-DOOR', price: 240000, tier: 2, bodyKit: 'stock',
    tagline: '건메탈 실버 · 4도어 그랜드 투어러', stats: { topSpeed: 79, accel: 77, grip: 84, boost: 79 }, accent: 0x111318, decal: null,
    defaults: { body: 'silver', wheelColor: 'silver', spoiler: 'none', wheelStyle: 'stock', exhaust: 'quad', neon: 'none' },
  },
  {
    id: 'tr_lmdh', cat: 'f1', cls: 'B', modelKey: 'tr_lmdh', name: 'SPRINT LMDH ENDURANCE', brand: 'SPRINT', model: 'LMDH ENDURANCE', price: 320000, tier: 2, bodyKit: 'stock',
    tagline: '펄 화이트 · 르망 스타일 LMDh 프로토타입', stats: { topSpeed: 82, accel: 80, grip: 87, boost: 82 }, accent: 0x0095a6, decal: null,
    defaults: { body: 'white', wheelColor: 'black', spoiler: 'none', wheelStyle: 'stock', exhaust: 'single', neon: 'none' },
  },
  {
    id: 'fr_458', cat: 'street', cls: 'A', modelKey: 'fr_458', name: 'FERRARI 458 ITALIA', brand: 'FERRARI', model: '458 ITALIA', price: 680000, tier: 3, bodyKit: 'stock',
    tagline: '로쏘 코르사 · 미드십 V8 스포츠카', stats: { topSpeed: 93, accel: 92, grip: 97, boost: 92 }, accent: 0x111318, decal: null,
    defaults: { body: 'red', wheelColor: 'black', spoiler: 'none', wheelStyle: 'stock', exhaust: 'quad', neon: 'none' },
  },
  {
    id: 'tr_vxr12', cat: 'street', cls: 'S', modelKey: 'tr_vxr12', name: 'SPRINT VXR-12 SUPERCAR', brand: 'SPRINT', model: 'VXR-12 SUPERCAR', price: 1700000, tier: 3, bodyKit: 'stock',
    tagline: '선셋 오렌지 · 미드엔진 V12 슈퍼카', stats: { topSpeed: 106, accel: 104, grip: 110, boost: 106 }, accent: 0x14161b, decal: null,
    defaults: { body: 'orange', wheelColor: 'black', spoiler: 'none', wheelStyle: 'stock', exhaust: 'quad', neon: 'none' },
  },
  {
    id: 'fr_laf', cat: 'street', cls: 'S', modelKey: 'ferrari_laferrari', name: 'FERRARI LAFERRARI', brand: 'FERRARI', model: 'LAFERRARI', price: 1650000, tier: 3, bodyKit: 'stock',
    tagline: '로쏘 코르사 · V12 하이브리드 하이퍼카 아이콘', stats: { topSpeed: 100, accel: 99, grip: 97, boost: 99 }, accent: 0x16181f, decal: null,
    defaults: { body: 'red', wheelColor: 'silver', spoiler: 'none', wheelStyle: 'stock', exhaust: 'quad', neon: 'none' },
  },
  // ---------------- v11 additions ----------------
  {
    id: 'tr_bmw_gt3', cat: 'street', cls: 'A', modelKey: 'tr_bmw_gt3', name: 'BMW M4 GT3 EVO', brand: 'BMW', model: 'M4 GT3 EVO', price: 740000, tier: 3, bodyKit: 'stock',
    tagline: '트랙 머신 · GT3 에보 레이스카', stats: { topSpeed: 95, accel: 94, grip: 100, boost: 94 }, accent: 0xf2f4f8, decal: null,
    defaults: { body: 'white', wheelColor: 'gold', spoiler: 'none', wheelStyle: 'stock', exhaust: 'quad', neon: 'none' },
  },
  // ---------------- v13 additions (9 rescued real-world cars: everyday / JDM / classic / SUV / muscle / GT3 / hypercar) ----------------
  {
    id: 'dg_w202', cat: 'street', cls: 'D', modelKey: 'dg_w202', name: 'MERCEDES-BENZ C-CLASS W202', brand: 'MERCEDES-BENZ', model: 'C220 W202', price: 24000, tier: 1, bodyKit: 'stock',
    tagline: '브릴리언트 실버 · 90s 클래식 세단', stats: { topSpeed: 56, accel: 54, grip: 58, boost: 55 }, accent: 0x14161b, decal: null,
    defaults: { body: 'silver', wheelColor: 'silver', spoiler: 'none', wheelStyle: 'stock', exhaust: 'twin', neon: 'none' },
  },
  {
    id: 'dg_cx5', cat: 'drift', cls: 'C', modelKey: 'dg_cx5', name: 'MAZDA CX-5 2020', brand: 'MAZDA', model: 'CX-5', price: 52000, tier: 1, bodyKit: 'stock',
    tagline: '스노우 화이트 · 랠리 레이드 스트리트 SUV', stats: { topSpeed: 62, accel: 60, grip: 66, boost: 62 }, accent: 0x14161b, decal: null,
    defaults: { body: 'white', wheelColor: 'silver', spoiler: 'none', wheelStyle: 'stock', exhaust: 'twin', neon: 'none' },
  },
  {
    id: 'dg_x5', cat: 'drift', cls: 'B', modelKey: 'dg_x5', name: 'BMW X5 xDrive35i', brand: 'BMW', model: 'X5 F15', price: 220000, tier: 2, bodyKit: 'stock',
    tagline: '카본 블랙 · 랠리 레이드 럭셔리 SAV', stats: { topSpeed: 75, accel: 74, grip: 79, boost: 76 }, accent: 0x14161b, decal: null,
    defaults: { body: 'black', wheelColor: 'silver', spoiler: 'none', wheelStyle: 'stock', exhaust: 'quad', neon: 'none' },
  },
  // v18 — av_911 (PORSCHE 911 CARRERA) retired: source mesh has melted front bumper/UV crush (IMG_1015).
  // The crisp PORSCHE 911 GT3 RS covers the 911 family. Saved owners are migrated in sanitizeSave().
  {
    id: 'dg_mustang', cat: 'street', cls: 'B', modelKey: 'dg_mustang', name: 'FORD MUSTANG GT 2024', brand: 'FORD', model: 'MUSTANG GT S650', price: 320000, tier: 2, bodyKit: 'stock',
    tagline: '레이스 레드 · 5.0L V8 S650 머슬카', stats: { topSpeed: 82, accel: 81, grip: 80, boost: 82 }, accent: 0x111318, decal: null,
    defaults: { body: 'red', wheelColor: 'black', spoiler: 'none', wheelStyle: 'stock', exhaust: 'quad', neon: 'none' },
  },
  {
    id: 'tr_amg_gt3', cat: 'street', cls: 'A', modelKey: 'tr_amg_gt3', name: 'MERCEDES-AMG GT3 EVO', brand: 'MERCEDES-AMG', model: 'AMG GT3 EVO', price: 760000, tier: 3, bodyKit: 'stock',
    tagline: '실버 리버리 · V8 GT3 레이스 머신', stats: { topSpeed: 95, accel: 94, grip: 100, boost: 95 }, accent: 0x111318, decal: null,
    defaults: { body: 'silver', wheelColor: 'black', spoiler: 'none', wheelStyle: 'stock', exhaust: 'quad', neon: 'none' },
  },
  // v18 — fr_sf90 (FERRARI SF90 SPIDER) retired as the duplicate Class S Ferrari: wrinkled bumper & crushed wheels
  // (IMG_1015 audit) vs the crisp v17 FERRARI SF90 STRADALE. Saved owners are migrated to ferrari_sf90_stradale.
  // ---------------- v14 additions — rich D/C starter ladder (game-rhyflitzer, CC BY 4.0 / CC BY-NC-SA 4.0) ----------------
  // ---------------- v15 RALLY additions — clean CC0 original rally-spec racers (zuujis-cc0 / free-game-assets-cars, CC0 1.0) ----------------
  // ---------------- v16 additions — 16 real CC BY 4.0 cars (hyper / GT3 / JDM / Korean legends / RALLY) ----------------
  {
    id: 'koenigsegg_jesko', cat: 'street', cls: 'S', modelKey: 'koenigsegg_jesko', name: 'KOENIGSEGG JESKO', brand: 'KOENIGSEGG', model: 'JESKO', price: 2050000, tier: 3, bodyKit: 'stock',
    tagline: '펄 화이트 · 트윈터보 V8 하이퍼카의 정점', stats: { topSpeed: 108, accel: 107, grip: 106, boost: 108 }, accent: 0x7cff2e, decal: null,
    defaults: { body: 'white', wheelColor: 'silver', spoiler: 'none', wheelStyle: 'stock', exhaust: 'twin', neon: 'none' },
  },
  {
    id: 'pagani_huayra', cat: 'street', cls: 'S', modelKey: 'pagani_huayra', name: 'PAGANI HUAYRA', brand: 'PAGANI', model: 'HUAYRA', price: 1520000, tier: 3, bodyKit: 'stock',
    tagline: '세이지 그린 · 트윈터보 V12 아트 하이퍼카', stats: { topSpeed: 101, accel: 100, grip: 100, boost: 101 }, accent: 0x1b1d22, decal: null,
    defaults: { body: 'white', wheelColor: 'black', spoiler: 'none', wheelStyle: 'stock', exhaust: 'quad', neon: 'none' },
  },
  {
    id: 'huayra_r_evo', cat: 'street', cls: 'S', modelKey: 'huayra_r_evo', name: 'PAGANI HUAYRA R EVO', brand: 'PAGANI', model: 'HUAYRA R EVO', price: 2100000, tier: 3, bodyKit: 'stock',
    tagline: '화이트 골드 리버리 · 트랙 전용 V12 R EVO', stats: { topSpeed: 110, accel: 109, grip: 110, boost: 110 }, accent: 0xb08a3c, decal: null,
    defaults: { body: 'white', wheelColor: 'gold', spoiler: 'none', wheelStyle: 'stock', exhaust: 'quad', neon: 'none' },
  },
  {
    id: 'huracan_sto', cat: 'street', cls: 'A', modelKey: 'huracan_sto', name: 'LAMBORGHINI HURACAN STO', brand: 'LAMBORGHINI', model: 'HURACAN STO', price: 795000, tier: 3, bodyKit: 'stock',
    tagline: '블루 아란치오 · 트랙 포커스 V10 슈퍼카', stats: { topSpeed: 96, accel: 96, grip: 100, boost: 96 }, accent: 0xff8a1e, decal: null,
    defaults: { body: 'white', wheelColor: 'black', spoiler: 'none', wheelStyle: 'stock', exhaust: 'twin', neon: 'none' },
  },
  {
    id: 'nissan_gtr_r35', cat: 'street', cls: 'A', modelKey: 'nissan_gtr_r35', name: 'NISSAN GT-R R35', brand: 'NISSAN', model: 'GT-R R35', price: 640000, tier: 3, bodyKit: 'stock',
    tagline: '펄 화이트 · 고질라 트윈터보 V6 JDM 아이콘', stats: { topSpeed: 94, accel: 95, grip: 96, boost: 94 }, accent: 0x14161b, decal: null,
    defaults: { body: 'white', wheelColor: 'black', spoiler: 'none', wheelStyle: 'stock', exhaust: 'quad', neon: 'none' },
  },
  {
    id: 'aston_vantage_gt3', cat: 'street', cls: 'A', modelKey: 'aston_vantage_gt3', name: 'ASTON MARTIN V12 VANTAGE GT3', brand: 'ASTON MARTIN', model: 'V12 VANTAGE GT3', price: 770000, tier: 3, bodyKit: 'stock',
    tagline: '브리티시 레이싱 그린 · V12 GT3 머신', stats: { topSpeed: 96, accel: 95, grip: 100, boost: 95 }, accent: 0x7dff6a, decal: null,
    defaults: { body: 'white', wheelColor: 'silver', spoiler: 'none', wheelStyle: 'stock', exhaust: 'single', neon: 'none' },
  },
  {
    id: 'mclaren_720s_gt3', cat: 'street', cls: 'A', modelKey: 'mclaren_720s_gt3', name: 'MCLAREN 720S GT3', brand: 'MCLAREN', model: '720S GT3', price: 790000, tier: 3, bodyKit: 'stock',
    tagline: '파파야 레드 리버리 · GT3 트윈터보 V8', stats: { topSpeed: 96, accel: 96, grip: 100, boost: 96 }, accent: 0xd81f2a, decal: null,
    defaults: { body: 'white', wheelColor: 'black', spoiler: 'none', wheelStyle: 'stock', exhaust: 'single', neon: 'none' },
  },
  {
    id: 'audi_r8', cat: 'street', cls: 'A', modelKey: 'audi_r8', name: 'AUDI R8 V10', brand: 'AUDI', model: 'R8 V10', price: 680000, tier: 3, bodyKit: 'stock',
    tagline: '코퍼 브론즈 · NA V10 미드십 슈퍼카', stats: { topSpeed: 95, accel: 94, grip: 96, boost: 95 }, accent: 0x14161b, decal: null,
    defaults: { body: 'orange', wheelColor: 'black', spoiler: 'none', wheelStyle: 'stock', exhaust: 'twin', neon: 'none' },
  },
  {
    id: 'hyundai_ioniq_5_n', cat: 'street', cls: 'B', modelKey: 'hyundai_ioniq_5_n', name: 'HYUNDAI IONIQ 5 N', brand: 'HYUNDAI', model: 'IONIQ 5 N', price: 265000, tier: 2, bodyKit: 'stock',
    tagline: '퍼포먼스 블루 · 641ps 고성능 EV', stats: { topSpeed: 86, accel: 89, grip: 86, boost: 88 }, accent: 0xd81f2a, decal: null,
    defaults: { body: 'blue', wheelColor: 'black', spoiler: 'none', wheelStyle: 'stock', exhaust: 'single', neon: 'none' },
  },
  {
    id: 'kia_stinger', cat: 'street', cls: 'B', modelKey: 'kia_stinger', name: 'KIA STINGER GT', brand: 'KIA', model: 'STINGER GT', price: 165000, tier: 2, bodyKit: 'stock',
    tagline: '스칼렛 레드 · 트윈터보 V6 그란 투리스모', stats: { topSpeed: 84, accel: 86, grip: 82, boost: 84 }, accent: 0x111318, decal: null,
    defaults: { body: 'red', wheelColor: 'silver', spoiler: 'none', wheelStyle: 'stock', exhaust: 'twin', neon: 'none' },
  },
  {
    id: 'kia_ev6_gt_line', cat: 'street', cls: 'B', modelKey: 'kia_ev6_gt_line', name: 'KIA EV6 GT-LINE', brand: 'KIA', model: 'EV6 GT-LINE', price: 185000, tier: 2, bodyKit: 'stock',
    tagline: '문 화이트 · 크로스오버 EV 크루저', stats: { topSpeed: 83, accel: 85, grip: 85, boost: 85 }, accent: 0x111318, decal: null,
    defaults: { body: 'white', wheelColor: 'black', spoiler: 'none', wheelStyle: 'stock', exhaust: 'single', neon: 'none' },
  },
  {
    id: 'hyundai_n_vision_74', cat: 'street', cls: 'S', modelKey: 'hyundai_n_vision_74', name: 'HYUNDAI N VISION 74', brand: 'HYUNDAI', model: 'N VISION 74', price: 1560000, tier: 3, bodyKit: 'stock',
    tagline: '레트로 퓨처 · 수소 하이브리드 콘셉트', stats: { topSpeed: 101, accel: 102, grip: 100, boost: 102 }, accent: 0xd81f2a, decal: null,
    defaults: { body: 'silver', wheelColor: 'black', spoiler: 'none', wheelStyle: 'stock', exhaust: 'single', neon: 'none' },
  },
  {
    id: 'mazda_rx7_fd', cat: 'drift', cls: 'B', modelKey: 'mazda_rx7_fd', name: 'MAZDA RX-7 FD', brand: 'MAZDA', model: 'RX-7 FD', price: 330000, tier: 2, bodyKit: 'stock',
    tagline: '선셋 옐로 · 13B 로터리 JDM 드리프트 레전드', stats: { topSpeed: 85, accel: 85, grip: 89, boost: 86 }, accent: 0x14161b, decal: null,
    defaults: { body: 'amber', wheelColor: 'silver', spoiler: 'none', wheelStyle: 'stock', exhaust: 'twin', neon: 'none' },
  },
  {
    id: 'toyota_yaris_wrc', cat: 'drift', cls: 'A', modelKey: 'toyota_yaris_wrc', name: 'TOYOTA GR YARIS RALLY WRC', brand: 'TOYOTA', model: 'GR YARIS WRC', price: 800000, tier: 3, bodyKit: 'stock',
    tagline: 'WRC 리버리 · 랠리 월드 챔피언 머신', stats: { topSpeed: 95, accel: 97, grip: 101, boost: 98 }, accent: 0xd81f2a, decal: null,
    defaults: { body: 'white', wheelColor: 'black', spoiler: 'none', wheelStyle: 'stock', exhaust: 'single', neon: 'none' },
  },
  {
    id: 'audi_sport_quattro', cat: 'drift', cls: 'B', modelKey: 'audi_sport_quattro', name: 'AUDI SPORT QUATTRO 1984', brand: 'AUDI', model: 'SPORT QUATTRO', price: 240000, tier: 2, bodyKit: 'stock',
    tagline: '그룹 B 전설 · 5기통 터보 콰트로', stats: { topSpeed: 82, accel: 84, grip: 87, boost: 85 }, accent: 0x111318, decal: null,
    defaults: { body: 'red', wheelColor: 'white', spoiler: 'none', wheelStyle: 'stock', exhaust: 'single', neon: 'none' },
  },
  {
    id: 'toyota_gr_yaris_2021', cat: 'drift', cls: 'D', modelKey: 'toyota_gr_yaris_2021', name: 'TOYOTA GR YARIS 2021', brand: 'TOYOTA', model: 'GR YARIS 2021', price: 19800, tier: 1, bodyKit: 'stock',
    tagline: '플래티넘 화이트 · 3기통 터보 GR-FOUR (입문 스타터)', stats: { topSpeed: 69, accel: 68, grip: 73, boost: 69 }, accent: 0x14161b, decal: null,
    defaults: { body: 'white', wheelColor: 'black', spoiler: 'none', wheelStyle: 'stock', exhaust: 'twin', neon: 'none' },
  },
  // ---------------- v17 additions — 9 new real cars (Class C / A / S street + F1 DREAM TEAM) ----------------
  {
    id: 'hyundai_elantra_n', cat: 'street', cls: 'C', modelKey: 'hyundai_elantra_n', name: 'HYUNDAI ELANTRA N 2024', brand: 'HYUNDAI', model: 'ELANTRA N', price: 72000, tier: 1, bodyKit: 'stock',
    tagline: '퍼포먼스 화이트 · 2.0L 터보 N 스포츠 세단', stats: { topSpeed: 67, accel: 67, grip: 72, boost: 68 }, accent: 0xd81f2a, decal: null,
    defaults: { body: 'white', wheelColor: 'black', spoiler: 'none', wheelStyle: 'stock', exhaust: 'twin', neon: 'none' },
  },
  {
    id: 'hyundai_veloster_n', cat: 'street', cls: 'C', modelKey: 'hyundai_veloster_n', name: 'HYUNDAI VELOSTER N 2022', brand: 'HYUNDAI', model: 'VELOSTER N', price: 58000, tier: 1, bodyKit: 'stock',
    tagline: '퍼포먼스 블루 · 핫해치 트랙 데이 머신', stats: { topSpeed: 66, accel: 66, grip: 70, boost: 67 }, accent: 0xd81f2a, decal: null,
    defaults: { body: 'blue', wheelColor: 'black', spoiler: 'none', wheelStyle: 'stock', exhaust: 'twin', neon: 'none' },
  },
  {
    id: 'porsche_gt3_rs', cat: 'street', cls: 'A', modelKey: 'porsche_gt3_rs', name: 'PORSCHE 911 GT3 RS', brand: 'PORSCHE', model: '911 GT3 RS', price: 795000, tier: 3, bodyKit: 'stock',
    tagline: '펄 화이트 · 4.0L 플랫-식스 트랙 웨폰', stats: { topSpeed: 96, accel: 95, grip: 101, boost: 96 }, accent: 0xd81f2a, decal: null,
    defaults: { body: 'white', wheelColor: 'silver', spoiler: 'none', wheelStyle: 'stock', exhaust: 'twin', neon: 'none' },
  },
  {
    id: 'lamborghini_revuelto', cat: 'street', cls: 'S', modelKey: 'lamborghini_revuelto', name: 'LAMBORGHINI REVUELTO', brand: 'LAMBORGHINI', model: 'REVUELTO', price: 1950000, tier: 3, bodyKit: 'stock',
    tagline: '아란치오 · V12 하이브리드 차세대 플래그십', stats: { topSpeed: 105, accel: 106, grip: 104, boost: 106 }, accent: 0xffd23a, decal: null,
    defaults: { body: 'orange', wheelColor: 'silver', spoiler: 'none', wheelStyle: 'stock', exhaust: 'quad', neon: 'none' },
  },
  {
    id: 'bugatti_bolide', cat: 'street', cls: 'S', modelKey: 'bugatti_bolide', name: 'BUGATTI BOLIDE', brand: 'BUGATTI', model: 'BOLIDE', price: 2100000, tier: 3, bodyKit: 'stock',
    tagline: '블루 리버리 · 8.0L W16 트랙 전용 하이퍼카', stats: { topSpeed: 108, accel: 110, grip: 110, boost: 110 }, accent: 0x2ad8ff, decal: null,
    defaults: { body: 'blue', wheelColor: 'black', spoiler: 'none', wheelStyle: 'stock', exhaust: 'quad', neon: 'none' },
  },
  {
    id: 'ferrari_sf90_stradale', cat: 'street', cls: 'S', modelKey: 'ferrari_sf90_stradale', name: 'FERRARI SF90 STRADALE', brand: 'FERRARI', model: 'SF90 STRADALE', price: 1850000, tier: 3, bodyKit: 'stock',
    tagline: '로쏘 코르사 · V8 플러그인 하이브리드 1000마력', stats: { topSpeed: 103, accel: 105, grip: 103, boost: 104 }, accent: 0xffd700, decal: null,
    defaults: { body: 'red', wheelColor: 'silver', spoiler: 'none', wheelStyle: 'stock', exhaust: 'quad', neon: 'none' },
  },
  // ---------------- v19 — 4 new verified CC BY 4.0 cars (clean Draco bake · dark matte rubber · full wheel rig) ----------------
  {
    id: 'lamborghini_veneno', cat: 'street', cls: 'S', modelKey: 'lamborghini_veneno', name: 'LAMBORGHINI VENENO', brand: 'LAMBORGHINI', model: 'VENENO', price: 2080000, tier: 3, bodyKit: 'stock',
    tagline: '메탈 그레이 · 6.5L V12 아벤타도르 50주년 하이퍼카', stats: { topSpeed: 109, accel: 110, grip: 108, boost: 110 }, accent: 0xc81f1f, decal: null,
    defaults: { body: 'silver', wheelColor: 'black', spoiler: 'none', wheelStyle: 'stock', exhaust: 'quad', neon: 'none' },
  },
  {
    id: 'hyundai_ioniq_6', cat: 'street', cls: 'B', modelKey: 'hyundai_ioniq_6', name: 'HYUNDAI IONIQ 6 2023', brand: 'HYUNDAI', model: 'IONIQ 6', price: 295000, tier: 2, bodyKit: 'stock',
    tagline: '일렉트릭 스트림라인 · 800V 초고속 충전 전기 세단', stats: { topSpeed: 84, accel: 86, grip: 84, boost: 82 }, accent: 0x111318, decal: null,
    defaults: { body: 'silver', wheelColor: 'black', spoiler: 'none', wheelStyle: 'stock', exhaust: 'single', neon: 'none' },
  },
  {
    id: 'tesla_model_3', cat: 'street', cls: 'C', modelKey: 'tesla_model_3', name: 'TESLA MODEL 3 2020', brand: 'TESLA', model: 'MODEL 3', price: 64000, tier: 1, bodyKit: 'stock',
    tagline: '펄 화이트 · 듀얼 모터 전기 스포츠 세단', stats: { topSpeed: 76, accel: 80, grip: 76, boost: 74 }, accent: 0x111318, decal: null,
    defaults: { body: 'white', wheelColor: 'black', spoiler: 'none', wheelStyle: 'stock', exhaust: 'single', neon: 'none' },
  },
  {
    id: 'toyota_corolla_2020', cat: 'street', cls: 'D', modelKey: 'toyota_corolla_2020', name: 'TOYOTA COROLLA 2020', brand: 'TOYOTA', model: 'COROLLA', price: 12500, tier: 1, bodyKit: 'stock',
    tagline: '실버 메탈릭 · 데일리 스타터 컴팩트 세단', stats: { topSpeed: 52, accel: 50, grip: 58, boost: 48 }, accent: 0x111318, decal: null,
    defaults: { body: 'silver', wheelColor: 'black', spoiler: 'none', wheelStyle: 'stock', exhaust: 'single', neon: 'none' },
  },
  {
    id: 'f1_sf23', cat: 'f1', cls: 'S', modelKey: 'f1_sf23', name: 'SCUDERIA FERRARI SF23 (#55)', brand: 'SCUDERIA FERRARI', model: 'SF23 #55', price: 2000000, tier: 3, bodyKit: 'stock',
    tagline: '로쏘 코르사 · 2023 F1 그랑프리 머신', stats: { topSpeed: 110, accel: 109, grip: 114, boost: 110 }, accent: 0xffd700, decal: null,
    defaults: { body: 'red', wheelColor: 'black', spoiler: 'none', wheelStyle: 'stock', exhaust: 'single', neon: 'none' },
  },
  {
    id: 'f1_rb19', cat: 'f1', cls: 'S', modelKey: 'f1_rb19', name: 'ORACLE RED BULL RB19 (#1)', brand: 'RED BULL RACING', model: 'RB19 #1', price: 2050000, tier: 3, bodyKit: 'stock',
    tagline: '네이비 리버리 · 2023 F1 챔피언십 우승 머신', stats: { topSpeed: 112, accel: 110, grip: 115, boost: 111 }, accent: 0xffd23a, decal: null,
    defaults: { body: 'blue', wheelColor: 'black', spoiler: 'none', wheelStyle: 'stock', exhaust: 'single', neon: 'none' },
  },
  {
    id: 'f1_mcl60', cat: 'f1', cls: 'S', modelKey: 'f1_mcl60', name: 'McLAREN MCL60 (#4)', brand: 'MCLAREN', model: 'MCL60 #4', price: 1980000, tier: 3, bodyKit: 'stock',
    tagline: '파파야 · 2023 F1 오렌지 스피드 머신', stats: { topSpeed: 110, accel: 110, grip: 114, boost: 110 }, accent: 0x2ad8ff, decal: null,
    defaults: { body: 'orange', wheelColor: 'black', spoiler: 'none', wheelStyle: 'stock', exhaust: 'single', neon: 'none' },
  },
  // ---------------- v20 additions (3 F1 + 3 modern rally, CC BY 4.0) — F1 ladder spreads D → C → B → A → S ----------------
  {
    id: 'f1_alpine_a523', cat: 'f1', cls: 'D', modelKey: 'f1_alpine_a523', name: 'ALPINE A523 (#10)', brand: 'ALPINE', model: 'A523 #10', price: 56000, tier: 1, bodyKit: 'stock',
    tagline: '블루 핑크 · 2023 F1 루키 스타터 머신', stats: { topSpeed: 58, accel: 56, grip: 63, boost: 58 }, accent: 0xff6ec7, decal: null,
    defaults: { body: 'blue', wheelColor: 'black', spoiler: 'none', wheelStyle: 'stock', exhaust: 'single', neon: 'none' },
  },
  {
    id: 'f1_aston_amr23', cat: 'f1', cls: 'C', modelKey: 'f1_aston_amr23', name: 'ASTON MARTIN AMR23 (#14)', brand: 'ASTON MARTIN', model: 'AMR23 #14', price: 176000, tier: 2, bodyKit: 'stock',
    tagline: '브리티시 레이싱 그린 · 2023 F1 포디움 헌터', stats: { topSpeed: 67, accel: 65, grip: 73, boost: 67 }, accent: 0xcedc1a, decal: null,
    defaults: { body: 'emerald', wheelColor: 'black', spoiler: 'none', wheelStyle: 'stock', exhaust: 'single', neon: 'none' },
  },
  {
    id: 'f1_mercedes_2023', cat: 'f1', cls: 'A', modelKey: 'f1_mercedes_2023', name: 'MERCEDES-AMG W14 (#63)', brand: 'MERCEDES-AMG', model: 'W14 #63', price: 780000, tier: 3, bodyKit: 'stock',
    tagline: '실버 애로우 · 2023 F1 제로포드 사양', stats: { topSpeed: 96, accel: 95, grip: 104, boost: 97 }, accent: 0x00d2be, decal: null,
    defaults: { body: 'silver', wheelColor: 'black', spoiler: 'none', wheelStyle: 'stock', exhaust: 'single', neon: 'none' },
  },
  {
    id: 'rally_vw_polo_r', cat: 'drift', cls: 'C', modelKey: 'rally_vw_polo_r', name: 'VOLKSWAGEN POLO R WRC', brand: 'VOLKSWAGEN', model: 'POLO R WRC', price: 74000, tier: 2, bodyKit: 'stock',
    tagline: '화이트 & 블루 · 4연속 월드 랠리 챔피언', stats: { topSpeed: 66, accel: 65, grip: 74, boost: 66 }, accent: 0x1c4fd8, decal: null,
    defaults: { body: 'white', wheelColor: 'white', spoiler: 'none', wheelStyle: 'stock', exhaust: 'single', neon: 'none' },
  },
  {
    id: 'rally_ford_fiesta_wrc', cat: 'drift', cls: 'B', modelKey: 'rally_ford_fiesta_wrc', name: 'FORD FIESTA WRC 2017', brand: 'FORD', model: 'FIESTA WRC', price: 262000, tier: 2, bodyKit: 'stock',
    tagline: '레드 랠리 스펙 · 2017 WRC 챔피언 머신', stats: { topSpeed: 80, accel: 79, grip: 87, boost: 80 }, accent: 0x1c4fd8, decal: null,
    defaults: { body: 'blue', wheelColor: 'white', spoiler: 'none', wheelStyle: 'stock', exhaust: 'single', neon: 'none' },
  },
  {
    id: 'rally_ford_puma_rally1', cat: 'drift', cls: 'A', modelKey: 'rally_ford_puma_rally1', name: 'FORD PUMA RALLY1 HYBRID', brand: 'FORD', model: 'PUMA RALLY1', price: 795000, tier: 3, bodyKit: 'stock',
    tagline: '하이브리드 랠리1 · 500마력 클래스 원 머신', stats: { topSpeed: 93, accel: 92, grip: 102, boost: 94 }, accent: 0x00a0e9, decal: null,
    defaults: { body: 'white', wheelColor: 'black', spoiler: 'none', wheelStyle: 'stock', exhaust: 'single', neon: 'none' },
  },

];

export const CAR_BY_ID = Object.fromEntries(CARS.map((c) => [c.id, c]));
// v11: bind each car to its real recorded engine family (from the model registry)
for (const c of CARS) { if (!c.eng) c.eng = (MODEL_DB[c.modelKey] && MODEL_DB[c.modelKey].eng) || 'synth'; }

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
      wheelStyle: uniq([d.wheelStyle, 'stock']),
      exhaust: uniq([d.exhaust, 'single']),
      neon: uniq([d.neon, 'none']),
    },
  };
}

function freshData() {
  // v15 — brand-new accounts start with 0 CR and no owned cars; they drop directly into the loaner
  // tutorial (BMW M4 GT3 Evo) and buy the 7,500 CR SUBARU IMPREZA WRX STI starter with tutorial earnings.
  return {
    v: SAVE_VERSION,
    cr: START_CR,
    gem: START_GEM,
    parts: { engine: 0, brake: 0, tire: 0, nitro: 0 },
    partsSeeded: true,
    tutorial: { completed: false, paid: false, cr: 0, skipped: false },
    daily: { date: '', creditRuns: 0, partsRuns: 0 },
    owned: {},
    equipped: {},
    showcase: TUTORIAL_LOANER_ID,
    races: 0,
    claimedLaunchM4: false,
    career: { stars: {} },
    pass: { xp: 0, premium: false, claimed: {} },
    cosmetics: { owned: Object.keys(DEFAULT_COSMETIC_OWNED).slice(), equipped: { ...DEFAULT_COSMETIC_EQUIP } },
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };
}

function todayKey() {
  try { return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()); }
  catch (e) { return new Date().toISOString().slice(0, 10); }
}

function sanitize(raw) {
  const base = freshData();
  if (!raw || typeof raw !== 'object') return base;
  const out = {
    v: SAVE_VERSION,
    cr: Number.isFinite(raw.cr) ? Math.max(0, Math.floor(raw.cr)) : base.cr,
    gem: Number.isFinite(raw.gem) ? Math.max(0, Math.floor(raw.gem)) : base.gem,
    parts: { engine: 0, brake: 0, tire: 0, nitro: 0 },
    partsSeeded: !!raw.partsSeeded,
    tutorial: { completed: false, paid: false, cr: 0, skipped: false },
    daily: { date: '', creditRuns: 0, partsRuns: 0 },
    owned: {},
    equipped: { ...base.equipped },
    showcase: base.showcase,
    races: Number.isFinite(raw.races) ? Math.floor(raw.races) : 0,
    claimedLaunchM4: false,   // v20 (#23151): launch gift recalled — flag always cleared
    career: { stars: {} },
    pass: { xp: 0, premium: false, claimed: {} },
    cosmetics: { owned: Object.keys(DEFAULT_COSMETIC_OWNED).slice(), equipped: { ...DEFAULT_COSMETIC_EQUIP } },
    createdAt: raw.createdAt || base.createdAt,
    updatedAt: raw.updatedAt || Date.now(),
  };
  // v14 tuning parts / tutorial / daily earning state
  if (raw.parts && typeof raw.parts === 'object') {
    for (const id of PART_IDS) out.parts[id] = Math.max(0, Math.min(9999, Math.floor(Number(raw.parts[id]) || 0)));
  }
  if (raw.tutorial && typeof raw.tutorial === 'object') {
    out.tutorial.completed = !!raw.tutorial.completed;
    out.tutorial.paid = !!raw.tutorial.paid;
    out.tutorial.skipped = !!raw.tutorial.skipped;
    out.tutorial.cr = Math.max(0, Math.min(10000, Math.floor(Number(raw.tutorial.cr) || 0)));
  } else if (raw.v != null || (raw.owned && Object.keys(raw.owned).length > 3) || (raw.races || 0) > 0) {
    // legacy v13 save: veterans should not be forced through the first-time tutorial or paid twice
    out.tutorial.completed = true; out.tutorial.skipped = true; out.tutorial.paid = true;
  }
  if (raw.daily && typeof raw.daily === 'object') {
    out.daily.date = typeof raw.daily.date === 'string' ? raw.daily.date.slice(0, 10) : '';
    out.daily.creditRuns = Math.max(0, Math.min(99, Math.floor(Number(raw.daily.creditRuns) || 0)));
    out.daily.partsRuns = Math.max(0, Math.min(99, Math.floor(Number(raw.daily.partsRuns) || 0)));
  }
  // v11 battle pass progress
  if (raw.pass && typeof raw.pass === 'object') {
    out.pass.xp = Number.isFinite(Number(raw.pass.xp)) ? Math.max(0, Math.floor(Number(raw.pass.xp))) : 0;
    out.pass.premium = !!raw.pass.premium;
    if (raw.pass.claimed && typeof raw.pass.claimed === 'object') {
      for (const [k, v] of Object.entries(raw.pass.claimed)) {
        const t = Math.floor(Number(k)); if (t >= 1 && t <= 30) out.pass.claimed[t] = v === 'prem' ? 'prem' : 'free';
      }
    }
  }
  // v11 cosmetics inventory / equipped
  if (raw.cosmetics && typeof raw.cosmetics === 'object') {
    const cat = COSMETICS;
    const own = new Set(out.cosmetics.owned);
    if (Array.isArray(raw.cosmetics.owned)) for (const k of raw.cosmetics.owned) {
      for (const slot of Object.keys(cat)) if (cat[slot].defs[k]) own.add(k);
    }
    out.cosmetics.owned = [...own];
    if (raw.cosmetics.equipped && typeof raw.cosmetics.equipped === 'object') {
      for (const slot of Object.keys(cat)) {
        const k = raw.cosmetics.equipped[slot];
        if (k && cat[slot].defs[k] && out.cosmetics.owned.includes(k)) out.cosmetics.equipped[slot] = k;
      }
    }
  }
  // v9 season career stars (cloud-synced with the garage save)
  if (raw.career && typeof raw.career === 'object' && raw.career.stars && typeof raw.career.stars === 'object') {
    for (const [k, v] of Object.entries(raw.career.stars)) {
      if (/^[a-z]+-[0-9]{1,2}$/.test(k)) {
        const n = Math.floor(Number(v));
        if (Number.isFinite(n) && n > 0) out.career.stars[k] = Math.min(3, n);
      }
    }
  }
  // v11: tr_gt / v15: rh_duck (broken 2CV geometry) retired — any saved/equipped reference is dropped
  for (const dead of ['bmw_m4_launch', 'dg_mazda3', 'dg_mx5', 'tr_v8_69', 'rm_f1', 'tr_f1_2025', 'tr_f1_2026', 'tr_gt', 'rh_duck', 'tr_911gt3', 'zz_quickstep', 'zz_windshift', 'zz_bluehour', 'zz_skipjack', 'cc_wedge', 'cc_rally', 'cc_hypercar', 'cc_endurance', 'tr_296gt3', 'rh_bulldog', 'rh_coupe', 'rh_pony', 'rh_beetle', 'rh_dmc', 'rh_estate', 'rh_mini', 'rh_xke', 'rh_tourer', 'rh_boxer', 'rh_chiron', 'rh_p1', 'av_911']) if (out.owned && out.owned[dead]) delete out.owned[dead];
  // v18 — retired duplicate SF90 Spider → surviving crisp SF90 Stradale (keeps tune / look / unlocked cosmetics)
  if (out.owned && out.owned.fr_sf90) { if (!out.owned.ferrari_sf90_stradale) out.owned.ferrari_sf90_stradale = out.owned.fr_sf90; delete out.owned.fr_sf90; }
  if (raw.equipped && raw.equipped.street === 'fr_sf90') raw.equipped.street = 'ferrari_sf90_stradale';
  if (raw.showcase === 'fr_sf90') raw.showcase = 'ferrari_sf90_stradale';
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
        if (slot === 'wheelStyle' && !WHEEL_STYLES[k]) return 'stock';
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
  // v15 — equipped fallback: if the saved equipped car is gone/unowned, equip the best owned car of that category
  for (const cat of CATEGORY_ORDER) {
    const cur = out.equipped[cat];
    if (cur && out.owned[cur]) continue;
    const own = CARS.filter((c) => c.cat === cat && out.owned[c.id]);
    if (!own.length) { delete out.equipped[cat]; continue; }
    own.sort((a, b) => getStatsFrom(out, a.id).pr - getStatsFrom(out, b.id).pr);
    out.equipped[cat] = own[0].id;
  }
  const anyOwned = CARS.find((c) => out.owned[c.id]);
  if (raw.showcase && out.owned[raw.showcase]) out.showcase = raw.showcase;
  else out.showcase = out.equipped.street || out.equipped.drift || (anyOwned ? anyOwned.id : TUTORIAL_LOANER_ID);
  return out;
}
// sanitize-time PR helper (uses an in-progress owned map without touching live data)
function getStatsFrom(out, id) {
  const def = CAR_BY_ID[id]; if (!def) return { pr: 0 };
  const st = out.owned[id] || defaultCarState(def);
  const b = def.stats;
  return { pr: Math.round(b.topSpeed * 2.0 + b.accel * 1.5 + b.grip * 1.7 + b.boost * 1.3) };
}

let _recalledOnLoad = false;
export function load() {
  let raw = null;
  try { raw = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null'); } catch (e) { raw = null; }
  data = sanitize(raw);
  // v20 (#23151) — sanitize() already strips recalled / retired cars from memory; persist the cleaned save immediately
  // and remember that a recall happened during load so maybeGrantLaunchGift() pushes the purge to the cloud once.
  _recalledOnLoad = false;
  try {
    if (raw && typeof raw === 'object') {
      const staleGift = !!((raw.owned && raw.owned.bmw_m4_launch) || raw.showcase === 'bmw_m4_launch' || raw.claimedLaunchM4 || (raw.equipped && Object.values(raw.equipped).includes('bmw_m4_launch')));
      const deadOwned = !!(raw.owned && Object.keys(raw.owned).some((k) => !CAR_BY_ID[k]));
      if (staleGift) _recalledOnLoad = true;
      if (staleGift || deadOwned) save();
    }
  } catch (e) {}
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
// v16 — compact wallet chips so 13-digit balances (1,290,3xx,xxx,xxx CR) never blow out the top bars / hide the × button
export function formatCRCompact(n) {
  n = Math.round(Number(n) || 0);
  if (n >= 1e12) return (n / 1e12).toFixed(2).replace(/\.?0+$/, '') + 'T';
  if (n >= 1e9) return (n / 1e9).toFixed(2).replace(/\.?0+$/, '') + 'B';
  if (n >= 1e6) return (n / 1e6).toFixed(2).replace(/\.?0+$/, '') + 'M';
  return n.toLocaleString('en-US');
}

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
  const need = partNeed(lv);
  return { cur, next, cost: TUNE_COSTS[lv], level: lv + 1, part: partNeedInfo(part), partsNeed: need, partsOwned: data.parts[part] || 0, hasParts: (data.parts[part] || 0) >= need };
}
export function partNeedInfo(partId) { return PART_INFO[partId] || { id: partId, name: partId, icon: '🔧', color: '#ffd166' }; }
export function getParts() { return { ...data.parts }; }
export function getPartCount(partId) { return data.parts[partId] || 0; }
export function addParts(obj = {}) {
  const got = {};
  for (const id of PART_IDS) {
    const n = Math.max(0, Math.floor(Number(obj[id]) || 0));
    if (n > 0) { data.parts[id] = Math.min(9999, (data.parts[id] || 0) + n); got[id] = n; }
  }
  if (Object.keys(got).length) notify();
  return got;
}
export function buyPartsPack(packId) {
  const pack = packById(packId);
  if (!pack) return { ok: false, reason: 'unknown' };
  if (pack.cur === 'GEM') {
    if (data.gem < pack.price) return { ok: false, reason: 'gem', need: pack.price - data.gem };
    data.gem -= pack.price;
  } else {
    if (data.cr < pack.price) return { ok: false, reason: 'cr', need: pack.price - data.cr };
    data.cr -= pack.price;
  }
  const got = {};
  if (pack.part === 'all') { for (const id of PART_IDS) { data.parts[id] += pack.amount; got[id] = pack.amount; } }
  else if (pack.part in data.parts) { data.parts[pack.part] += pack.amount; got[pack.part] = pack.amount; }
  notify();
  return { ok: true, pack, got, spent: pack.price, cur: pack.cur };
}

export function getTutorial() { return { ...(data.tutorial || { completed: false, paid: false, cr: 0, skipped: false }) }; }
export function markTutorialCompleted(skipped = false) {
  if (!data.tutorial) data.tutorial = { completed: false, paid: false, cr: 0, skipped: false };
  data.tutorial.completed = true;
  if (skipped) data.tutorial.skipped = true;
  notify();
  return { ...data.tutorial };
}
export function claimTutorialReward(earnedCr, coins = 0) {
  if (!data.tutorial) data.tutorial = { completed: false, paid: false, cr: 0, skipped: false };
  if (data.tutorial.paid) { data.tutorial.completed = true; notify(); return { ok: true, already: true, granted: 0, capped: 0 }; }
  const raw = Math.max(0, Math.floor(Number(earnedCr) || 0));
  const granted = Math.min(10000, raw);
  data.tutorial.paid = true; data.tutorial.completed = true; data.tutorial.cr = granted; data.tutorial.skipped = false;
  data.cr += granted;
  // small first-step tuning kit so the new driver can immediately try a part upgrade
  data.parts.engine += 1; data.parts.tire += 1;
  notify();
  return { ok: true, already: false, granted, capped: Math.max(0, raw - granted), parts: { engine: 1, tire: 1 }, coins };
}
export function resetTutorialProgress() {
  if (!data.tutorial) data.tutorial = { completed: false, paid: false, cr: 0, skipped: false };
  data.tutorial.completed = false; data.tutorial.skipped = false;
  notify();
  return { ...data.tutorial };
}

export function dailyState() {
  const today = todayKey();
  if (data.daily.date !== today) { data.daily = { date: today, creditRuns: 0, partsRuns: 0 }; }
  return { date: today, creditRuns: data.daily.creditRuns, partsRuns: data.daily.partsRuns, creditMax: 3, partsMax: 2, creditLeft: Math.max(0, 3 - data.daily.creditRuns), partsLeft: Math.max(0, 2 - data.daily.partsRuns) };
}
export function canRunDaily(kind) {
  const d = dailyState();
  if (kind === 'daily-credit') return d.creditRuns < d.creditMax;
  if (kind === 'daily-parts') return d.partsRuns < d.partsMax;
  return true;
}
export function recordDailyRun(kind) {
  dailyState();
  if (kind === 'daily-credit') data.daily.creditRuns += 1;
  if (kind === 'daily-parts') data.daily.partsRuns += 1;
  notify();
  return dailyState();
}

export function seedPartsIfNeeded() {
  // light starter kit for existing accounts that predate the v14 parts economy (runs exactly once)
  if (data.partsSeeded) return;
  const hasProgress = data.races > 0 || Object.keys(data.owned || {}).length > 3;
  if (hasProgress) { data.parts.engine = 2; data.parts.brake = 1; data.parts.tire = 2; data.parts.nitro = 1; }
  data.partsSeeded = true;
  if (hasProgress) notify(); else save();
}
seedPartsIfNeeded();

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
    eng: def.eng || 'synth',
    nitroColor: (COSMETICS.nitro.defs[(data.cosmetics && data.cosmetics.equipped.nitro)] || { hex: 0x66d8ff }).hex,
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
  const needParts = partNeed(st.tune[part]);
  if (data.cr < cost) return { ok: false, reason: 'cr', need: cost - data.cr, partsNeed: needParts, partsOwned: data.parts[part] || 0 };
  if ((data.parts[part] || 0) < needParts) return { ok: false, reason: 'parts', need: needParts - (data.parts[part] || 0), partId: part, partsNeed: needParts, partsOwned: data.parts[part] || 0, crNeed: 0 };
  data.cr -= cost;
  data.parts[part] -= needParts;
  st.tune[part] += 1;
  notify();
  return { ok: true, level: st.tune[part], spent: cost, partsSpent: needParts, partsLeft: data.parts[part] };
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
  const kind = res && res.earningKind;
  const cls = (res && res.carClass) || (res && res.cls) || 'D';
  // v14 repeatable earning modes — tighter, clearly-labelled curves
  let crMul = 1, partMul = 1, guaranteed = null;
  if (kind === 'quick-race') { crMul = 1.25; partMul = 1; reward.lines.push({ label: '퀵 레이스 · 파밍 보너스 +25%', cr: 0 }); }
  else if (kind === 'daily-credit') { crMul = 2.0; partMul = 1.5; reward.lines.push({ label: '⚡ 데일리 크레딧 런 +100%', cr: 0 }); }
  else if (kind === 'daily-parts') { crMul = 1.0; partMul = 2; guaranteed = { engine: 1, braked: 0 }; reward.lines.push({ label: '💰 부품 컵 · 파츠 드롭 강화', cr: 0 }); }
  if (crMul !== 1) { const extra = Math.round(reward.cr * (crMul - 1)); reward.cr += extra; if (extra > 0) reward.lines.push({ label: kind === 'daily-credit' ? '데일리 크레딧 추가' : '파밍 보너스', cr: extra }); }
  data.cr += reward.cr;
  data.gem += reward.gem;
  data.races += 1;
  // v14 — tuning parts drop scaled by placement + class (rank 1 = best drop; higher class rotates main kit)
  const rank = Math.max(1, Number(res && res.rank) || 4);
  const baseDrops = rank === 1 ? 3 : rank === 2 ? 2 : rank === 3 ? 1 : (Math.random() < 0.45 ? 1 : 0);
  const totalDrops = Math.max(0, Math.round(baseDrops * partMul));
  const classOrder = { D: 0, C: 1, B: 2, A: 3, S: 4 };
  const tier = classOrder[cls] || 0;
  const dropPool = tier >= 3 ? ['engine', 'nitro', 'tire', 'brake'] : ['engine', 'tire', 'brake', 'nitro'];
  const gotParts = {};
  for (let i = 0; i < totalDrops; i++) {
    let id = dropPool[(tier + i) % dropPool.length];
    if (kind === 'daily-parts') id = ['engine', 'tire', 'brake', 'nitro'][(i + tier) % 4];
    gotParts[id] = (gotParts[id] || 0) + 1;
  }
  if (kind === 'daily-parts') { gotParts.engine = (gotParts.engine || 0) + 1; gotParts.tire = (gotParts.tire || 0) + 1; }
  for (const [id, n] of Object.entries(gotParts)) data.parts[id] = Math.min(9999, (data.parts[id] || 0) + n);
  reward.parts = gotParts;
  const partTxt = Object.entries(gotParts).map(([id, n]) => `${PART_INFO[id].name} ×${n}`).join(' · ');
  if (partTxt) reward.lines.push({ label: `튜닝 부품 드롭 · ${partTxt}`, parts: gotParts });
  if (kind && (kind === 'daily-credit' || kind === 'daily-parts')) recordDailyRun(kind);
  // v11: race XP feeds the Season Battle Pass (tiers 1-30)
  const xpGain = 160 + Math.round(reward.cr / 22) + (res && res.rank === 1 ? 90 : 0) + Math.min(120, Math.floor((res && res.driftScore || 0) / 120));
  const p = addPassXp(xpGain);
  reward.passXp = xpGain;
  reward.passTierBefore = p.prev; reward.passTierAfter = p.tier;
  notify();
  return reward;
}

// v14 — brand emblems: crisp custom motorsport monogram SVG for every marque (no third-party logo files needed)
export const BRAND_MONOGRAMS = {
  APEX: { bg: '#ff8a1e', fg: '#120a00', mark: 'A' }, VZ: { bg: '#0c1424', fg: '#7fe6ff', mark: 'V' }, FERRARI: { bg: '#d81f2a', fg: '#fff6e8', mark: 'F' },
  PORSCHE: { bg: '#b88a2e', fg: '#16100a', mark: 'P' }, BMW: { bg: '#1c7ed6', fg: '#ffffff', mark: 'M' },
  'MERCEDES-AMG': { bg: '#9aa6b8', fg: '#0a0d14', mark: 'AMG' }, 'MERCEDES-BENZ': { bg: '#9aa6b8', fg: '#0a0d14', mark: 'MB' },
  BUGATTI: { bg: '#1a3d8f', fg: '#ffffff', mark: 'B' }, MCLAREN: { bg: '#ff7a1a', fg: '#101216', mark: 'M' },
  SUBARU: { bg: '#1b4fa8', fg: '#ffd24a', mark: 'S' }, JAGUAR: { bg: '#145c46', fg: '#ffffff', mark: 'J' },
  MAZDA: { bg: '#8f1f2a', fg: '#ffffff', mark: 'M' }, FORD: { bg: '#1c4fa0', fg: '#ffffff', mark: 'F' },
  CHEVROLET: { bg: '#c8a534', fg: '#17130a', mark: 'C' }, CONCEPT: { bg: '#141a26', fg: '#2ad8ff', mark: 'C' },
  DELOREAN: { bg: '#8e99a8', fg: '#12151c', mark: 'D' }, VOLKSWAGEN: { bg: '#2c5aa0', fg: '#ffffff', mark: 'VW' },
  MINI: { bg: '#e8e8e8', fg: '#111318', mark: 'MINI' }, SKODA: { bg: '#2c6f4f', fg: '#ffffff', mark: 'S' },
  CITROEN: { bg: '#b8a04a', fg: '#17130a', mark: 'C' }, 'ASTON MARTIN': { bg: '#1d5c45', fg: '#e8f2ec', mark: 'AM' },
  KOENIGSEGG: { bg: '#0d1118', fg: '#7cff2e', mark: 'K' }, PAGANI: { bg: '#1c1f26', fg: '#e6c273', mark: 'P' },
  LAMBORGHINI: { bg: '#1a1305', fg: '#f5c542', mark: 'L' }, NISSAN: { bg: '#c8102e', fg: '#ffffff', mark: 'N' },
  HYUNDAI: { bg: '#002c5f', fg: '#ffffff', mark: 'H' }, KIA: { bg: '#05141f', fg: '#e8eef5', mark: 'KIA' },
  AUDI: { bg: '#1b1e24', fg: '#e6e9ee', mark: 'A' }, TOYOTA: { bg: '#c8102e', fg: '#ffffff', mark: 'T' },
  'SCUDERIA FERRARI': { bg: '#d81f2a', fg: '#fff6e8', mark: 'SF' }, 'RED BULL RACING': { bg: '#0a1240', fg: '#ffd23a', mark: 'RB' },
};
export function brandBadgeHTML(brand, size = 22) {
  const key = String(brand || 'VZ').toUpperCase();
  const b = BRAND_MONOGRAMS[key] || { bg: '#1a2233', fg: '#e8f1ff', mark: key.slice(0, 2) || 'A' };
  const txt = b.mark.length > 2 ? b.mark.slice(0, 2) : b.mark;
  const fs = txt.length > 1 ? (txt.length === 2 ? 13 : 11) : 21;
  return `<span class="brand-emblem" aria-hidden="true" style="--be-s:${size}px;--be-bg:${b.bg};--be-fg:${b.fg}"><svg viewBox="0 0 40 40"><path class="be-shield" d="M20 2 L35 7 V20 C35 29 28.5 35 20 38 C11.5 35 5 29 5 20 V7 Z"/><text x="20" y="24" text-anchor="middle" font-size="${fs}" font-weight="900" font-style="italic" font-family="Rajdhani, Chakra Petch, sans-serif">${txt}</text></svg></span>`;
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
// v11 — Cosmetics shop API
// ---------------------------------------------------------------------------
export function getCosmeticDef(slot, key) { return COSMETICS[slot] && COSMETICS[slot].defs[key] || null; }
export function cosmeticOwned(key) { return !!(data.cosmetics && data.cosmetics.owned.includes(key)); }
export function getEquippedCosmetics() { return { ...(data.cosmetics ? data.cosmetics.equipped : DEFAULT_COSMETIC_EQUIP) }; }
export function buyCosmetic(slot, key) {
  const def = getCosmeticDef(slot, key);
  if (!def) return { ok: false, reason: 'unknown' };
  if (cosmeticOwned(key)) { data.cosmetics.equipped[slot] = key; notify(); return { ok: true, equipped: true, spent: 0 }; }
  const cur = def.cur === 'GEM' ? 'gem' : 'cr';
  const price = Number(def.price) || 0;
  if (cur === 'gem' && data.gem < price) return { ok: false, reason: 'gem', need: price - data.gem };
  if (cur === 'cr' && data.cr < price) return { ok: false, reason: 'cr', need: price - data.cr };
  if (cur === 'gem') data.gem -= price; else data.cr -= price;
  data.cosmetics.owned.push(key);
  data.cosmetics.equipped[slot] = key;
  notify();
  return { ok: true, unlocked: true, spent: price, cur };
}
export function equipCosmetic(slot, key) {
  const def = getCosmeticDef(slot, key);
  if (!def) return { ok: false, reason: 'unknown' };
  if (!cosmeticOwned(key)) return { ok: false, reason: 'locked' };
  data.cosmetics.equipped[slot] = key;
  notify();
  return { ok: true };
}
export function grantCosmetic(slot, key) {
  const def = getCosmeticDef(slot, key);
  if (!def) return false;
  if (!data.cosmetics.owned.includes(key)) data.cosmetics.owned.push(key);
  data.cosmetics.equipped[slot] = key;
  return true;
}

// ---------------------------------------------------------------------------
// v11 — Battle Pass API
// ---------------------------------------------------------------------------
export function passTier() { return clamp(1 + Math.floor((data.pass.xp || 0) / PASS_XP_PER_TIER), 1, PASS_TIERS); }
export function passState() {
  const xp = data.pass.xp || 0;
  const tier = passTier();
  const inTier = Math.floor(xp % PASS_XP_PER_TIER);
  const maxed = xp >= PASS_TIERS * PASS_XP_PER_TIER;
  return { xp, tier, inTier, maxed, need: PASS_XP_PER_TIER, premium: !!data.pass.premium, claimed: { ...(data.pass.claimed || {}) } };
}
export function addPassXp(n) {
  const add = Math.max(0, Math.floor(Number(n) || 0));
  if (!add) return { prev: passTier(), tier: passTier(), gained: 0 };
  const prev = passTier();
  const maxXp = PASS_TIERS * PASS_XP_PER_TIER;
  data.pass.xp = Math.min(maxXp, (data.pass.xp || 0) + add);
  notify();
  return { prev, tier: passTier(), gained: add };
}
export function passBuyPremium() {
  if (data.pass.premium) return { ok: true, already: true };
  if (data.gem < PASS_PREMIUM_GEM) return { ok: false, reason: 'gem', need: PASS_PREMIUM_GEM - data.gem };
  data.gem -= PASS_PREMIUM_GEM;
  data.pass.premium = true;
  notify();
  return { ok: true, spent: PASS_PREMIUM_GEM };
}
export function passClaim(tier, track) {
  const t = Math.floor(Number(tier));
  if (t < 1 || t > PASS_TIERS) return { ok: false, reason: 'tier' };
  if (t > passTier()) return { ok: false, reason: 'locked' };
  if (track === 'prem' && !data.pass.premium) return { ok: false, reason: 'premium' };
  const r = PASS_REWARDS[t - 1]; if (!r) return { ok: false, reason: 'tier' };
  const key = track === 'prem' ? `${t}_prem` : `${t}`;
  if (data.pass.claimed[key]) return { ok: false, reason: 'claimed' };
  const reward = track === 'prem' ? r.premium : r.free;
  if (reward.cr) data.cr += reward.cr;
  if (reward.gem) data.gem += reward.gem;
  if (reward.parts) for (const [id, n] of Object.entries(reward.parts)) { if (id in data.parts) data.parts[id] = Math.min(9999, (data.parts[id] || 0) + Math.max(0, Math.floor(Number(n) || 0))); }
  if (reward.cosmetic) { const slot = Object.keys(COSMETICS).find((sl) => COSMETICS[sl].defs[reward.cosmetic[0]]); if (slot) grantCosmetic(slot, reward.cosmetic[0]); }
  data.pass.claimed[key] = track === 'prem' ? 'prem' : 'free';
  notify();
  return { ok: true, reward, label: passRewardLabel(reward) };
}
export function passClaimAll() {
  const got = [];
  const tier = passTier();
  for (let t = 1; t <= tier; t++) {
    const r1 = passClaim(t, 'free'); if (r1.ok) got.push(r1.label);
    if (data.pass.premium) { const r2 = passClaim(t, 'prem'); if (r2.ok) got.push(r2.label); }
  }
  return got;
}
// v20 (#23151) — EARLY-BIRD LAUNCH GIFT DISABLED & RECALLED: bmw_m4_launch is never granted again.
export const LAUNCH_GIFT_ID = 'bmw_m4_launch';
export const LAUNCH_GIFT_DEADLINE = 0;
export function launchGiftWindowOpen() { return false; }
export function hasClaimedLaunchGift() { return false; }
export function claimLaunchGift() { return { granted: false, reason: 'disabled' }; }
// v20 (#23151) — RECALL: strip bmw_m4_launch from any garage (local/cloud) and fall back safely to the player's next owned car / starter
export function revokeLaunchGift() {
  if (!data) return false;
  let removed = false;
  if (data.owned && data.owned[LAUNCH_GIFT_ID]) { delete data.owned[LAUNCH_GIFT_ID]; removed = true; }
  if (data.equipped) for (const cat of Object.keys(data.equipped)) if (data.equipped[cat] === LAUNCH_GIFT_ID) { delete data.equipped[cat]; removed = true; }
  if (data.showcase === LAUNCH_GIFT_ID) { data.showcase = null; removed = true; }
  if (data.claimedLaunchM4) { data.claimedLaunchM4 = false; removed = true; }
  if (_recalledOnLoad) { _recalledOnLoad = false; removed = true; }   // already stripped by sanitize() on load → still report + sync cloud once
  if (removed) { repairEquip(); notify(); }
  return removed;
}
export function grantOwnedCar(id) {
  const def = CAR_BY_ID[id];
  if (!def || isOwned(id)) return false;
  data.owned[id] = defaultCarState(def);
  notify();
  return true;
}
// v15 — admin owned-car manager + account-isolation helpers
export function makeCarState(id) { const def = CAR_BY_ID[id]; return def ? defaultCarState(def) : null; }
function repairEquip() {
  for (const cat of CATEGORY_ORDER) {
    const cur = data.equipped[cat];
    if (cur && data.owned[cur] && CAR_BY_ID[cur] && CAR_BY_ID[cur].cat === cat) continue;
    const own = CARS.filter((c) => c.cat === cat && isOwned(c.id));
    if (!own.length) { delete data.equipped[cat]; continue; }
    own.sort((a, b) => getStats(b.id).pr - getStats(a.id).pr);
    data.equipped[cat] = own[0].id;
  }
  const anyOwned = CARS.find((c) => isOwned(c.id));
  if (!data.showcase || !isOwned(data.showcase)) data.showcase = data.equipped.street || data.equipped.drift || (anyOwned ? anyOwned.id : TUTORIAL_LOANER_ID);
}
// Grant or revoke one car on the signed-in save (admin console).
export function adminSetOwned(id, owned) {
  const def = CAR_BY_ID[id];
  if (!def) return { ok: false, reason: 'unknown' };
  if (owned) {
    if (!data.owned[id]) data.owned[id] = defaultCarState(def);
    else data.owned[id].owned = true;
    if (!data.equipped[def.cat]) data.equipped[def.cat] = id;
  } else {
    delete data.owned[id];
  }
  repairEquip();
  notify();
  return { ok: true, owned: !!data.owned[id] };
}
// Reset owned cars to the safe starter fallback (SUBARU IMPREZA WRX STI) so the game never ends up car-less.
export function resetOwnedCars() {
  data.owned = {}; data.equipped = {}; data.showcase = TUTORIAL_LOANER_ID;
  const starter = CAR_BY_ID[STARTER_ID] || CARS.find((c) => c.cat === 'street');
  if (starter) { data.owned[starter.id] = defaultCarState(starter); data.equipped[starter.cat] = starter.id; data.showcase = starter.id; }
  repairEquip();
  notify();
  return { owned: ownedIds(), showcase: data.showcase };
}
// v15 — full account wipe (logout / account switch): NOTHING from the previous account may survive.
export function resetAll() {
  data = freshData();
  save();
  notify();
  return data;
}

// ---------------------------------------------------------------------------
// Debug snapshot
// ---------------------------------------------------------------------------
export function getDebug() {
  return {
    cr: data.cr, gem: data.gem,
    pass: passState(), cosmetics: JSON.parse(JSON.stringify(data.cosmetics || {})),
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

// ============================================================================
// v21 — DEALS: weekly featured car (resets every Monday 00:00 KST) + daily parts bundles (resets 00:00 KST)
// ============================================================================
const KST_OFF = 9 * 3600 * 1000;
export function kstDayIndex(now = Date.now()) { return Math.floor((now + KST_OFF) / 86400000); }
export function kstDayEndsAt(now = Date.now()) { return (kstDayIndex(now) + 1) * 86400000 - KST_OFF; }
export function kstWeekIndex(now = Date.now()) {
  const d = kstDayIndex(now); const wd = (d + 3) % 7;   // 0 = Monday (1970-01-01 was a Thursday)
  return Math.floor((d - wd) / 7);
}
export function kstWeekEndsAt(now = Date.now()) {
  const d = kstDayIndex(now); const wd = (d + 3) % 7;
  return (d - wd + 7) * 86400000 - KST_OFF;
}
function dealHash(seed) {
  let x = (Math.imul(seed | 0, 2654435761) >>> 0);
  x ^= x >>> 15; x = Math.imul(x, 2246822519) >>> 0;
  x ^= x >>> 13; x = Math.imul(x, 3266489917) >>> 0;
  x ^= x >>> 16;
  return (x >>> 0) / 4294967296;
}
export function getWeeklyDeal(now = Date.now()) {
  const wi = kstWeekIndex(now);
  const pool = CARS.filter((c) => !c.hiddenFromShop && !c.notForSale && ['D', 'C', 'B', 'A'].includes(c.cls));
  if (!pool.length) return null;
  const unowned = pool.filter((c) => !isOwned(c.id));
  const use = unowned.length ? unowned : pool;
  const def = use[Math.floor(dealHash(wi * 97 + 13) * use.length) % use.length];
  const pct = 15 + Math.floor(dealHash(wi * 53 + 7) * 11);                 // -15% ~ -25%
  const base = Math.max(0, Math.floor(def.price || 0));
  const price = Math.min(base, Math.max(0, Math.round(base * (1 - pct / 100) / 100) * 100));
  return { carId: def.id, def, cls: def.cls, discountPct: pct, basePrice: base, price, endsAt: kstWeekEndsAt(now), owned: isOwned(def.id), weekIndex: wi };
}
export function getDailyDeal(now = Date.now()) {
  const di = kstDayIndex(now);
  const crPacks = PART_PACKS.filter((p) => p.cur === 'CR');
  const gemPacks = PART_PACKS.filter((p) => p.cur === 'GEM');
  const pick = (arr, salt) => arr[Math.floor(dealHash(di * 131 + salt) * arr.length) % arr.length];
  const p1 = pick(crPacks, 17), p2 = pick(gemPacks, 41);
  const d1 = 20 + Math.floor(dealHash(di * 71 + 5) * 16);                  // 20% ~ 35% off CR bundle
  const d2 = 15 + Math.floor(dealHash(di * 37 + 9) * 11);                  // 15% ~ 25% off GEM bundle
  const mk = (p, pct) => ({ packId: p.id, pack: p, discountPct: pct, basePrice: p.price, price: Math.max(1, Math.round(p.price * (1 - pct / 100))), endsAt: kstDayEndsAt(now) });
  return { deals: [mk(p1, d1), mk(p2, d2)], endsAt: kstDayEndsAt(now), dayIndex: di };
}
export function buyCarAtPrice(id, price) {
  const def = CAR_BY_ID[id]; if (!def) return { ok: false, reason: 'unknown' };
  if (isOwned(id)) return { ok: false, reason: 'owned' };
  const cost = Math.max(0, Math.round(Number(price) || 0));
  if (data.cr < cost) return { ok: false, reason: 'cr', need: cost - data.cr };
  data.cr -= cost; data.owned[id] = defaultCarState(def);
  data.equipped[def.cat] = id; data.showcase = id; notify();
  return { ok: true, car: def, spent: cost };
}
export function buyPartsPackAtPrice(packId, price) {
  const pack = packById(packId); if (!pack) return { ok: false, reason: 'unknown' };
  const cost = Math.max(0, Math.round(Number(price) || 0));
  if (pack.cur === 'GEM') { if (data.gem < cost) return { ok: false, reason: 'gem', need: cost - data.gem }; data.gem -= cost; }
  else { if (data.cr < cost) return { ok: false, reason: 'cr', need: cost - data.cr }; data.cr -= cost; }
  const got = {};
  if (pack.part === 'all') { for (const id of PART_IDS) { data.parts[id] += pack.amount; got[id] = pack.amount; } }
  else if (pack.part in data.parts) { data.parts[pack.part] += pack.amount; got[pack.part] = pack.amount; }
  notify();
  return { ok: true, pack, got, spent: cost, cur: pack.cur };
}
