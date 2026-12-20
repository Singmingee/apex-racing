// APEX RACING v10 — full-screen Season / Stage Select with D→S class requirements + class-only events
// 3 categories × 6 stages (4 rules) + 5 CLASS-ONLY events. Stage cards show real map preview thumbnails.
import * as garage from './garage.js?v=14';
import { TRACK_DEFS, buildTrack } from './tracks.js?v=14';

export const CATS = ['drift', 'street', 'f1'];
export const CAT_INFO = {
  drift: { label: 'DRIFT', ko: '드리프트', color: '#ffb020', mode: 'drift' },
  street: { label: 'STREET', ko: '스트리트', color: '#2ad8ff', mode: 'street' },
  f1: { label: 'F1', ko: 'F1 그랑프리', color: '#ff3a4c', mode: 'f1' },
};
export const RULES = {
  classic: { id: 'classic', label: 'CLASSIC', ko: '클래식 레이스', desc: '완주 ★1 · 2위 ★2 · 1위 ★3' },
  drift: { id: 'drift', label: 'DRIFT', ko: '드리프트 챌린지', desc: '제한 시간 안 목표 드리프트 점수 돌파' },
  time: { id: 'time', label: 'TIME', ko: '타임 어택', desc: '컷 타임 안 완주 (★1/★2/★3)' },
  knockout: { id: 'knockout', label: 'KNOCKOUT', ko: '녹아웃', desc: '일정 시간마다 최하위 1대 탈락 · 최후의 1위 생존!' },
  sprint: { id: 'sprint', label: 'SPRINT', ko: 'A→B 스프린트', desc: '점대점 원샷 질주 · 0% → 100% (랩 반복 없음!)' },
};

const R_D = { cr: 4000, gem: 4, perStarCr: 800, perStarGem: 1 };
const R_C = { cr: 9000, gem: 6, perStarCr: 1500, perStarGem: 1 };
const R_B = { cr: 22000, gem: 10, perStarCr: 3500, perStarGem: 2 };
const R_A = { cr: 55000, gem: 16, perStarCr: 8000, perStarGem: 3 };
const R_S = { cr: 120000, gem: 25, perStarCr: 18000, perStarGem: 4 };

export const STAGES = [
  // ---------------- DRIFT (12 stages) ----------------
  { id: 'drift-1', cat: 'drift', idx: 1, cls: 'D', name: 'FIRST NIGHT', map: 'touge', rule: 'classic', laps: 2, aiCount: 7, aiSkill: 0.84, reward: R_D, pr: 330, blurb: '야간 고갯길 첫 스프린트' },
  { id: 'drift-2', cat: 'drift', idx: 2, cls: 'D', name: 'HARBOR SLIDE', map: 'harbor', rule: 'drift', timeLimit: 60, targets: [1200, 2400, 4000], aiCount: 0, reward: R_D, pr: 345, blurb: '항만 부두 드리프트 점수 챌린지' },
  { id: 'drift-3', cat: 'drift', idx: 3, cls: 'C', name: 'CANYON CLOCK', map: 'canyon', rule: 'time', laps: 2, cutSpeeds: [24, 28, 32], aiCount: 0, reward: R_C, pr: 420, blurb: '석양 협곡 컷 타임 안에 완주' },
  { id: 'drift-4', cat: 'drift', idx: 4, cls: 'C', name: 'RAIN ROYALE', map: 'rain', rule: 'knockout', koInterval: 20, aiCount: 7, aiSkill: 0.9, reward: R_C, pr: 445, blurb: '20초마다 최하위 탈락 — 최후 1위 생존!' },
  { id: 'drift-5', cat: 'drift', idx: 5, cls: 'B', name: 'NEON DUEL', map: 'harbor', rule: 'classic', laps: 3, aiCount: 7, aiSkill: 0.97, reward: R_B, pr: 505, blurb: '네온 항만 3랩 정면 승부' },
  { id: 'drift-6', cat: 'drift', idx: 6, cls: 'B', name: 'MIDNIGHT LEGEND', map: 'touge', rule: 'drift', timeLimit: 75, targets: [3000, 5200, 8000], aiCount: 0, reward: R_B, pr: 535, blurb: '75초 · 전설의 산악 드리프트' },
  { id: 'drift-7', cat: 'drift', idx: 7, cls: 'A', name: 'CANYON KING', map: 'canyon', rule: 'classic', laps: 3, aiCount: 7, aiSkill: 1.0, reward: R_A, pr: 595, blurb: '요동치는 협곡 능선 3랩 왕좌전' },
  { id: 'drift-8', cat: 'drift', idx: 8, cls: 'A', name: 'SKYLINE SPRINT', map: 'metro', rule: 'sprint', laps: 1, aiCount: 7, aiSkill: 0.98, reward: R_A, pr: 610, blurb: '고가도로 스카이라인 A→B 원샷 질주!' },
  { id: 'drift-9', cat: 'drift', idx: 9, cls: 'S', name: 'CITY LIGHTS', map: 'rain', rule: 'classic', laps: 3, aiCount: 7, aiSkill: 1.02, reward: R_S, pr: 665, blurb: '야간 도심 3랩 하이퍼 드리프트' },
  { id: 'drift-10', cat: 'drift', idx: 10, cls: 'S', name: 'DOCK KNOCKOUT', map: 'harbor', rule: 'knockout', koInterval: 18, aiCount: 7, aiSkill: 1.03, reward: R_S, pr: 680, blurb: '18초마다 1대 탈락 — 항만 생존전' },
  { id: 'drift-11', cat: 'drift', idx: 11, cls: 'S', name: 'GREEN HELL', map: 'nord', rule: 'classic', laps: 1, aiCount: 7, aiSkill: 0.98, reward: R_S, pr: 700, blurb: '뉘르부르크링 노르드슐라이페 20.7km 1랩!' },
  { id: 'drift-12', cat: 'drift', idx: 12, cls: 'S', name: 'EXPRESS FINAL', map: 'metro', rule: 'sprint', laps: 1, aiCount: 7, aiSkill: 1.05, reward: R_S, pr: 720, blurb: '스카이라인 익스프레스 최종 결승 스프린트' },

  // ---------------- STREET (12 stages) ----------------
  { id: 'street-1', cat: 'street', idx: 1, cls: 'D', name: 'WET START', map: 'rain', rule: 'classic', laps: 2, aiCount: 7, aiSkill: 0.85, reward: R_D, pr: 330, blurb: '비 오는 도심 첫 레이스' },
  { id: 'street-2', cat: 'street', idx: 2, cls: 'D', name: 'DUSK SPRINT', map: 'canyon', rule: 'time', laps: 2, cutSpeeds: [26, 30, 34], aiCount: 0, reward: R_D, pr: 350, blurb: '석양 협곡 타임 어택' },
  { id: 'street-3', cat: 'street', idx: 3, cls: 'C', name: 'NEON DRIFT', map: 'harbor', rule: 'drift', timeLimit: 60, targets: [1400, 2800, 4600], aiCount: 0, reward: R_C, pr: 425, blurb: '항만 60초 드리프트 스코어' },
  { id: 'street-4', cat: 'street', idx: 4, cls: 'C', name: 'PASS IN THE RAIN', map: 'touge', rule: 'knockout', koInterval: 20, aiCount: 7, aiSkill: 0.92, reward: R_C, pr: 450, blurb: '산악 도로 녹아웃 서바이벌' },
  { id: 'street-5', cat: 'street', idx: 5, cls: 'B', name: 'HARBOR CLOCK', map: 'harbor', rule: 'time', laps: 2, cutSpeeds: [27, 31, 35], aiCount: 0, reward: R_B, pr: 510, blurb: '항만 컷 타임 챌린지' },
  { id: 'street-6', cat: 'street', idx: 6, cls: 'B', name: 'CANYON RUN', map: 'canyon', rule: 'classic', laps: 3, aiCount: 7, aiSkill: 0.96, reward: R_B, pr: 525, blurb: '능선을 넘는 협곡 3랩 배틀' },
  { id: 'street-7', cat: 'street', idx: 7, cls: 'A', name: 'DOWNTOWN KING', map: 'rain', rule: 'classic', laps: 3, aiCount: 7, aiSkill: 1.0, reward: R_A, pr: 600, blurb: '빗길 도심 3랩 왕좌전' },
  { id: 'street-8', cat: 'street', idx: 8, cls: 'A', name: 'OVERPASS SPRINT', map: 'metro', rule: 'sprint', laps: 1, aiCount: 7, aiSkill: 0.98, reward: R_A, pr: 615, blurb: '고가 고속도로 A→B 스프린트!' },
  { id: 'street-9', cat: 'street', idx: 9, cls: 'S', name: 'MIDNIGHT MONACO', map: 'monaco', rule: 'classic', laps: 3, aiCount: 7, aiSkill: 1.02, reward: R_S, pr: 668, blurb: '해안 시가지 3랩 하이퍼 배틀' },
  { id: 'street-10', cat: 'street', idx: 10, cls: 'S', name: 'HARBOUR CLOCK', map: 'monaco', rule: 'time', laps: 2, cutSpeeds: [30, 34, 38], aiCount: 0, reward: R_S, pr: 688, blurb: '모나코 타임 어택' },
  { id: 'street-11', cat: 'street', idx: 11, cls: 'S', name: 'NORDSCHLEIFE 1 LAP', map: 'nord', rule: 'classic', laps: 1, aiCount: 7, aiSkill: 1.0, reward: R_S, pr: 710, blurb: '그린 헬 20.7km · 290m 고저차 1랩' },
  { id: 'street-12', cat: 'street', idx: 12, cls: 'S', name: 'EXPRESS FINAL', map: 'metro', rule: 'sprint', laps: 1, aiCount: 7, aiSkill: 1.04, reward: R_S, pr: 730, blurb: '스카이라인 익스프레스 최종 스프린트' },

  // ---------------- F1 (12 stages) ----------------
  { id: 'f1-1', cat: 'f1', idx: 1, cls: 'D', name: 'ROOKIE LIGHTS', map: 'apexgp', rule: 'classic', laps: 2, aiCount: 7, aiSkill: 0.86, reward: R_D, pr: 335, blurb: '그랑프리 데뷔전 · 2랩' },
  { id: 'f1-2', cat: 'f1', idx: 2, cls: 'D', name: 'HARBOUR LAP', map: 'monaco', rule: 'time', laps: 2, cutSpeeds: [24, 28, 32], aiCount: 0, reward: R_D, pr: 355, blurb: '타이트 항만 시가지 컷 타임' },
  { id: 'f1-3', cat: 'f1', idx: 3, cls: 'B', name: 'DRS HUNT', map: 'apexgp', rule: 'knockout', koInterval: 22, aiCount: 7, aiSkill: 0.92, reward: R_B, pr: 510, blurb: '22초마다 1대 탈락 — 서바이벌 GP' },
  { id: 'f1-4', cat: 'f1', idx: 4, cls: 'B', name: 'BARRIER RUN', map: 'monaco', rule: 'classic', laps: 3, aiCount: 7, aiSkill: 0.95, reward: R_B, pr: 535, blurb: '배리어 바로 옆 고속 코너링 3랩' },
  { id: 'f1-5', cat: 'f1', idx: 5, cls: 'A', name: 'TIME TRIAL GP', map: 'apexgp', rule: 'time', laps: 2, cutSpeeds: [34, 40, 46], aiCount: 0, reward: R_A, pr: 600, blurb: '그랑프리 서킷 타임 어택' },
  { id: 'f1-6', cat: 'f1', idx: 6, cls: 'A', name: 'CITY SPRINT GP', map: 'metro', rule: 'sprint', laps: 1, aiCount: 7, aiSkill: 0.96, reward: R_A, pr: 618, blurb: '고가도로 위 오픈휠 A→B 스프린트' },
  { id: 'f1-7', cat: 'f1', idx: 7, cls: 'A', name: 'PRINCIPALITY', map: 'monaco', rule: 'classic', laps: 3, aiCount: 7, aiSkill: 1.0, reward: R_A, pr: 635, blurb: '모나코 3랩 정면 승부' },
  { id: 'f1-8', cat: 'f1', idx: 8, cls: 'S', name: 'APEX FINAL', map: 'apexgp', rule: 'classic', laps: 3, aiCount: 7, aiSkill: 1.02, reward: R_S, pr: 670, blurb: '그랑프리 서킷 3랩 결승' },
  { id: 'f1-9', cat: 'f1', idx: 9, cls: 'S', name: 'GRAND FINAL', map: 'monaco', rule: 'classic', laps: 3, aiCount: 7, aiSkill: 1.03, reward: R_S, pr: 690, blurb: '항만 3랩 최종 결승' },
  { id: 'f1-10', cat: 'f1', idx: 10, cls: 'S', name: 'NORDSCHLEIFE TIME', map: 'nord', rule: 'time', laps: 1, cutSpeeds: [42, 47, 52], aiCount: 0, reward: R_S, pr: 705, blurb: '그린 헬 1랩 타임 어택 (컷 타임 ★1/★2/★3)' },
  { id: 'f1-11', cat: 'f1', idx: 11, cls: 'S', name: 'NORDSCHLEIFE GP', map: 'nord', rule: 'classic', laps: 1, aiCount: 7, aiSkill: 0.98, reward: R_S, pr: 715, blurb: '그린 헬 20.7km 라이벌 3대와 1랩 승부' },
  { id: 'f1-12', cat: 'f1', idx: 12, cls: 'S', name: 'EXPRESS SPRINT', map: 'metro', rule: 'sprint', laps: 1, aiCount: 7, aiSkill: 1.05, reward: R_S, pr: 740, blurb: '스카이라인 익스프레스 최종 스프린트' },
];

// v10 CLASS-ONLY events — only a car of the exact class can enter; uses the best owned car of that class
export const CLASS_EVENTS = [
  { id: 'class-D', cls: 'D', name: 'CLASS D 전용 · ROOKIE CUP', cat: 'street', map: 'rain', rule: 'classic', laps: 2, aiCount: 7, aiSkill: 0.86, reward: R_D },
  { id: 'class-C', cls: 'C', name: 'CLASS C 전용 · SPORT CUP', cat: 'drift', map: 'harbor', rule: 'classic', laps: 2, aiCount: 7, aiSkill: 0.9, reward: R_C },
  { id: 'class-B', cls: 'B', name: 'CLASS B 전용 · PERFORMANCE CUP', cat: 'street', map: 'canyon', rule: 'classic', laps: 3, aiCount: 7, aiSkill: 0.95, reward: R_B },
  { id: 'class-A', cls: 'A', name: 'CLASS A 전용 · SUPER CUP', cat: 'street', map: 'rain', rule: 'classic', laps: 3, aiCount: 7, aiSkill: 1.0, reward: R_A },
  { id: 'class-S', cls: 'S', name: 'CLASS S 전용 · APEX CROWN', cat: 'f1', map: 'apexgp', rule: 'classic', laps: 3, aiCount: 7, aiSkill: 1.04, reward: R_S },
];
export const EVENT_BY_ID = Object.fromEntries(CLASS_EVENTS.map((e) => [e.id, e]));

export const STAGE_BY_ID = Object.fromEntries(STAGES.map((s) => [s.id, s]));
export function stagesOf(cat) { return STAGES.filter((s) => s.cat === cat).sort((a, b) => a.idx - b.idx); }
export function getStage(cat, idx) { return STAGES.find((s) => s.cat === cat && s.idx === Number(idx)) || null; }
export function mapName(mapId) { return (TRACK_DEFS[mapId] && TRACK_DEFS[mapId].name) || String(mapId).toUpperCase(); }
export function mapPreview(mapId) { return `assets/maps/${mapId}.jpg`; }

// cached track lengths for ★ cut-time display
const lenCache = {};
export function mapLength(mapId) {
  if (!lenCache[mapId]) {
    try { lenCache[mapId] = buildTrack(TRACK_DEFS[mapId]).L; } catch (e) { lenCache[mapId] = 1200; }
  }
  return lenCache[mapId];
}
export function stageCuts(stage) {
  if (!stage || stage.rule !== 'time' || !stage.cutSpeeds) return null;
  const base = (stage.laps || 2) * mapLength(stage.map);
  return stage.cutSpeeds.map((v) => base / v);
}
export function stageTargets(stage) { return stage && stage.targets ? stage.targets : null; }

export function isUnlocked(cat, idx) {
  if (Number(idx) <= 1) return true;
  return garage.getStageStars(`${cat}-${Number(idx) - 1}`) >= 1;
}
export function stageStars(id) { return garage.getStageStars(id); }
export function categoryStars(cat) { return stagesOf(cat).reduce((a, s) => a + garage.getStageStars(s.id), 0); }
export function totalStars() { return STAGES.reduce((a, s) => a + garage.getStageStars(s.id), 0); }

// v11 pre-race select: every owned car eligible for this stage — same class + category first,
// then any owned car of the required class (so DRIFT/F1 seasons stay playable while the roster fills out), best-PR first
export function eligibleCarsForStage(stage) {
  if (!stage) return [];
  if (stage.ruleId === 'free') { const eq = garage.getEquippedDef(stage.cat); return eq && garage.isOwned(eq.id) ? [eq] : []; }
  // v13 STRICT: only cars of the SAME mode (DRIFT / STREET / F1) AND required class can enter — no cross-mode fallback
  const list = garage.CARS.filter((c) => c.cat === stage.cat && c.cls === stage.cls && garage.isOwned(c.id));
  list.sort((a, b) => garage.getStats(b.id).pr - garage.getStats(a.id).pr);
  return list;
}
// The car used for a stage: best owned car of the required class (same category preferred).
export function carForStage(stage) {
  if (!stage) return null;
  if (stage.ruleId === 'free') { return garage.getEquippedDef(stage.cat); }
  const list = eligibleCarsForStage(stage);
  return list[0] || null;
}
export function stageLockReason(stage) {
  if (!stage) return '스테이지를 찾을 수 없습니다';
  if (!isUnlocked(stage.cat, stage.idx || 1)) return '이전 스테이지를 ★1 이상으로 클리어하면 해금';
  const car = carForStage(stage);
  if (!car) { const ci = CAT_INFO[stage.cat] || { label: stage.cat }; return `${ci.label} 모드 · CLASS ${stage.cls} 차량을 보유해야 참가할 수 있습니다`; }
  return null;
}
export function classEventLockReason(ev) {
  const car = carForClassEvent(ev);
  if (!car) { const ci = CAT_INFO[ev.cat] || { label: ev.cat }; return `${ci.label} 모드 · CLASS ${ev.cls} 차량 미보유 — 상점에서 구매하세요`; }
  return null;
}
export function carForClassEvent(ev) {
  // strict: same mode + class, best PR owned
  const list = garage.CARS.filter((c) => c.cat === ev.cat && c.cls === ev.cls && garage.isOwned(c.id));
  list.sort((a, b) => garage.getStats(b.id).pr - garage.getStats(a.id).pr);
  return list[0] || null;
}

// ---------------------------------------------------------------------------
// Result evaluation
// ---------------------------------------------------------------------------
export function evaluateStars(stage, race, res) {
  const rule = stage.rule;
  if (rule === 'sprint') {
    const rank = res.rank || 1;
    const stars = rank === 1 ? 3 : rank <= 2 ? 2 : 1;
    return { stars, detail: `A→B 스프린트 ${rank}위 완주` };
  }
  if (rule === 'classic') {
    const rank = res.rank || 1;
    const stars = rank === 1 ? 3 : rank <= 2 ? 2 : 1;
    return { stars, detail: `${rank}위 완주` };
  }
  if (rule === 'drift') {
    const score = Math.max(0, Math.round((res.driftScore || 0) + (res.pendingScore || 0)));
    const t = stage.targets || [1000, 2000, 3000];
    const stars = score >= t[2] ? 3 : score >= t[1] ? 2 : score >= t[0] ? 1 : 0;
    return { stars, detail: `${score.toLocaleString('en-US')} PTS`, score };
  }
  if (rule === 'time') {
    const cuts = res.cuts || stageCuts(stage) || [999, 999, 999];
    if (res.timeUp) return { stars: 0, detail: '시간 초과' };
    const total = res.total || 0;
    const stars = total <= cuts[2] ? 3 : total <= cuts[1] ? 2 : total <= cuts[0] ? 1 : 0;
    return { stars, detail: `${total.toFixed(3)}s` };
  }
  if (rule === 'knockout') {
    const ko = res.knockout || race.koResult || {};
    if (ko.won) return { stars: 3, detail: '최후의 1위 생존!' };
    const survived = Number(ko.survived) || 0;
    const stars = survived >= 2 ? 2 : survived >= 1 ? 1 : 0;
    return { stars, detail: `${ko.place || 4}위 탈락` };
  }
  return { stars: 0, detail: '' };
}

export function grantStage(stage, stars) {
  const rec = garage.recordStageStars(stage.id, stars);
  const improved = rec.improved;
  let cr = 0, gem = 0;
  const lines = [];
  if (improved) {
    const firstClear = rec.prev === 0;
    const delta = rec.best - rec.prev;
    if (firstClear) {
      cr += stage.reward.cr; gem += stage.reward.gem;
      lines.push({ label: `스테이지 첫 클리어 보너스`, cr: stage.reward.cr, gem: stage.reward.gem });
    }
    const sc = delta * (stage.reward.perStarCr || 0), sg = delta * (stage.reward.perStarGem || 0);
    if (sc || sg) {
      cr += sc; gem += sg;
      lines.push({ label: `★ ${rec.prev} → ★ ${rec.best} (새 별 ${delta}개)`, cr: sc, gem: sg });
    }
    if (cr || gem) garage.addCurrency({ cr, gem });
  }
  const next = stage.id === 'free' ? null : getStage(stage.cat, stage.idx + 1);
  const unlockedNext = !!(improved && rec.best >= 1 && next && rec.prev < 1);
  return { prev: rec.prev, best: rec.best, improved, firstClear: improved && rec.prev === 0, cr, gem, lines, unlockedNext, nextStageName: next ? next.name : null };
}

// ---------------------------------------------------------------------------
// UI — full-screen stage select
// ---------------------------------------------------------------------------
let hooks = { onStart: (stage) => {}, onToast: () => {}, onClose: () => {}, onFree: () => {}, onClassEvent: () => {} };
let ui = { open: false, cat: 'drift', clsFilter: 'ALL' };
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmtT = (t) => {
  if (!isFinite(t)) return '-:--.---';
  const m = Math.floor(t / 60), s = t - m * 60;
  return `${m}:${s.toFixed(3).padStart(6, '0')}`;
};
const fmtCR = (n) => garage.formatCR(n);

export function init(h) {
  hooks = { ...hooks, ...(h || {}) };
  const close = $('stageClose'); if (close) close.addEventListener('click', () => closeSeason());
  const tabs = $('stageTabs');
  if (tabs) tabs.addEventListener('click', (e) => {
    const b = e.target.closest('[data-scat]'); if (!b) return;
    ui.cat = b.dataset.scat; renderSeason();
  });
  const list = $('stageList');
  if (list) list.addEventListener('click', (e) => {
    const free = e.target.closest('[data-free-race]');
    if (free) { e.preventDefault(); e.stopPropagation(); hooks.onFree(free.dataset.freeRace); return; }
    const ce = e.target.closest('[data-class-event]');
    if (ce) {
      e.preventDefault(); e.stopPropagation();
      const ev = EVENT_BY_ID[ce.dataset.classEvent]; if (!ev) return;
      const reason = classEventLockReason(ev);
      if (reason) { hooks.onToast(reason); return; }
      const car = carForClassEvent(ev);
      closeSeason();
      hooks.onClassEvent(ev, car);
      return;
    }
    const b = e.target.closest('[data-stage-start]'); if (!b) return;
    e.preventDefault(); e.stopPropagation();
    const stage = STAGE_BY_ID[b.dataset.stageStart];
    if (!stage) return;
    if (!isUnlocked(stage.cat, stage.idx || 1)) { hooks.onToast('이전 스테이지를 ★1 이상으로 클리어하면 해금'); return; }
    closeSeason();
    if (hooks.onPreRace) hooks.onPreRace(stage);
    else { const c0 = carForStage(stage); if (!c0) { hooks.onToast(stageLockReason(stage)); return; } hooks.onStart(stage, c0); }
  });
  const clsBar = $('stageClsFilter');
  if (clsBar) clsBar.addEventListener('click', (e) => {
    const b = e.target.closest('[data-clsf]'); if (!b) return;
    ui.clsFilter = b.dataset.clsf; renderSeason();
  });
}

export function openSeason(cat, clsFilter) {
  if (cat && CATS.includes(cat)) ui.cat = cat;
  if (clsFilter) ui.clsFilter = clsFilter;
  ui.open = true;
  document.body.classList.add('stage-open');
  const m = $('stageSelect'); if (m) m.classList.remove('hidden');
  renderSeason();
}
export function closeSeason() {
  ui.open = false;
  document.body.classList.remove('stage-open');
  const m = $('stageSelect'); if (m) m.classList.add('hidden');
  hooks.onClose();
}
export function isOpen() { return ui.open; }
export function getUi() { return { ...ui }; }

function objectiveText(stage) {
  const rule = stage.rule;
  if (rule === 'classic') return `${stage.laps || 2}랩 · AI ${stage.aiCount || 7}대 · 8대 그리드 · ★1 완주 / ★2 2위 / ★3 1위`;
  if (rule === 'drift') { const t = stage.targets || []; return `${stage.timeLimit || 60}초 · 목표 ${t.map((x) => Math.round(x).toLocaleString('en-US')).join(' / ')} PTS`; }
  if (rule === 'time') { const c = stageCuts(stage) || []; return `${stage.laps || 2}랩 · 컷 타임 ${c.map(fmtT).join(' / ')}`; }
  if (rule === 'knockout') return `${stage.koInterval || 20}초마다 최하위 탈락 · ★1 생존 / ★2 결승 / ★3 우승`;
  if (rule === 'sprint') return `A→B 원샷 스프린트 · ${(mapLength(stage.map) / 1000).toFixed(2)}km · AI ${stage.aiCount || 7}대 · 8대 그리드 · ★1 완주 / ★2 2위 / ★3 1위`;
  return '';
}

function clsBadge(cls) {
  const ci = garage.CLASS_INFO[cls] || { label: 'CLASS ' + cls, color: '#9fb0c6' };
  return `<span class="cls-badge c-${cls}" style="--cc:${ci.color}"><em>CLASS</em><b>${cls}</b></span>`;
}

function stageCardHTML(s) {
  const best = garage.getStageStars(s.id);
  const progLocked = !isUnlocked(s.cat, s.idx);
  const car = carForStage(s);
  // v13 — progression lock blocks the card; a missing mode/class car keeps the card openable so PRE-RACE can show the SHOP CTA
  const reason = progLocked ? '이전 스테이지를 ★1 이상으로 클리어하면 해금' : null;
  const rule = RULES[s.rule];
  const ci = garage.CLASS_INFO[s.cls] || { label: 'CLASS ' + s.cls, color: '#9fb0c6' };
  const starsHtml = [1, 2, 3].map((n) => `<i class="st-star ${best >= n ? 'on' : ''}">★</i>`).join('');
  const myCar = car ? `${esc(car.name)} · PR ${garage.getStats(car.id).pr}` : null;
  return `<article class="stage-card ${reason ? 'locked' : ''} ${best >= 3 ? 'perfect' : ''}" data-stage="${s.id}" data-cls="${s.cls}">
    <div class="sc-media" style="--map:url('${mapPreview(s.map)}')">
      <img class="sc-thumb" src="${mapPreview(s.map)}" alt="${esc(mapName(s.map))} 프리뷰" loading="lazy" />
      <span class="sc-no">STAGE ${String(s.idx).padStart(2, '0')}</span>
      <span class="sc-rule r-${s.rule}">${rule.label}</span>
      <span class="sc-class" style="--cc:${ci.color}"><em>CLASS</em><b>${s.cls}</b></span>
      <div class="sc-shade"></div>
      <div class="sc-head"><b class="sc-map">${esc(mapName(s.map))}</b><span class="sc-name">${esc(s.name)}</span></div>
    </div>
    <div class="sc-body">
      <p class="sc-obj">${esc(objectiveText(s))}<em>${esc(s.blurb)}</em></p>
      <div class="sc-meta">
        <span class="sc-pr">추천 PR <b>${s.pr}</b></span>
        <span class="sc-reward">첫 클리어 <b>+${fmtCR(s.reward.cr)} CR</b> · <b>+${fmtCR(s.reward.gem)} GEM</b></span>
      </div>
      <div class="sc-foot">
        <div class="stc-stars">${starsHtml}</div>
        ${reason
          ? `<span class="sc-lock" title="${esc(reason)}">🔒 ${esc(reason)}</span>`
          : `<span class="sc-mycar">${myCar ? esc(myCar) : `<em class="sc-need">${CAT_INFO[s.cat].label} · CLASS ${s.cls} 차량 미보유</em>`}</span><button class="sc-go ${car ? '' : 'sc-need'}" data-stage-start="${s.id}" type="button">${car ? 'START ▶' : '차량 선택 ▶'}</button>`}
      </div>
    </div>
  </article>`;
}

function freeCardHTML(cat) {
  const info = CAT_INFO[cat];
  const eq = garage.getEquippedDef(cat);
  const mapId = cat === 'drift' ? 'touge' : cat === 'street' ? 'rain' : 'apexgp';
  return `<article class="stage-card free-card" data-stage="free">
    <div class="sc-media" style="--map:url('${mapPreview(mapId)}')">
      <img class="sc-thumb" src="${mapPreview(mapId)}" alt="${esc(mapName(mapId))} 프리뷰" loading="lazy" />
      <span class="sc-no">FREE RACE</span>
      <span class="sc-rule r-free">${info.label}</span>
      <div class="sc-shade"></div>
      <div class="sc-head"><b class="sc-map">${esc(mapName(mapId))}</b><span class="sc-name">자유 주행 · 3랩</span></div>
    </div>
    <div class="sc-body">
      <p class="sc-obj">내 장착 차량으로 바로 달리는 프리 레이스<em>AI 라이벌 7대 · 8대 그리드 · 기록·보상 그대로</em></p>
      <div class="sc-meta"><span class="sc-mycar">${esc(eq ? eq.name : '')} · PR ${eq ? garage.getStats(eq.id).pr : '-'}</span></div>
      <div class="sc-foot"><span class="sc-mycar"></span><button class="sc-go" data-free-race="${cat}" type="button">START ▶</button></div>
    </div>
  </article>`;
}

function classEventCardHTML(ev) {
  const reason = classEventLockReason(ev);
  const car = carForClassEvent(ev);
  const ci = garage.CLASS_INFO[ev.cls] || { color: '#9fb0c6' };
  const mapId = car ? (car.cat === 'drift' ? 'touge' : car.cat === 'street' ? 'rain' : 'apexgp') : ev.map;
  return `<article class="class-event ${reason ? 'locked' : ''}" data-cls="${ev.cls}" style="--cc:${ci.color}">
    <div class="ce-media"><img src="${mapPreview(mapId)}" alt="" loading="lazy" /><span class="ce-badge"><em>CLASS</em><b>${ev.cls}</b></span></div>
    <div class="ce-body">
      <b class="ce-name">${esc(ev.name.split('·')[1] || ev.name)}</b>
      <em class="ce-sub">${esc(ev.name.split('·')[0].trim())} · ${ev.laps}랩 · AI ${ev.aiCount}대 · 8대 그리드</em>
      <div class="ce-row"><span>${car ? esc(car.name) : '보유 차량 없음'}</span><span>+${fmtCR(ev.reward.cr)} CR</span></div>
      ${reason ? `<span class="ce-lock">🔒 ${esc(reason)}</span>` : `<button class="sc-go" data-class-event="${ev.id}" type="button">${ev.cls} 전용 START ▶</button>`}
    </div>
  </article>`;
}

export function renderSeason() {
  if (!ui.open) return;
  const cat = ui.cat, info = CAT_INFO[cat];
  const tabsEl = $('stageTabs');
  if (tabsEl) {
    tabsEl.innerHTML = CATS.map((c) => {
      const ci = CAT_INFO[c];
      const st = categoryStars(c);
      return `<button class="st-tab ${c === cat ? 'on' : ''}" data-scat="${c}" type="button" style="--tc:${ci.color}"><b>${ci.label}</b><span>★ ${st}/36</span></button>`;
    }).join('');
  }
  const title = $('stageTitle');
  if (title) title.textContent = `${info.ko} 시즌`;
  const sub = $('stageSub');
  if (sub) sub.textContent = `SEASON CAREER · ${info.label} · 12 STAGES · CLASS D → S · 총 ★ ${totalStars()}/108`;
  const cr = $('stageCr'); if (cr) cr.textContent = fmtCR(garage.getCR());
  const gem = $('stageGem'); if (gem) gem.textContent = fmtCR(garage.getGEM());
  // class filter chips
  const clsBar = $('stageClsFilter');
  if (clsBar) {
    const all = ['ALL', ...garage.CLASS_ORDER];
    clsBar.innerHTML = all.map((k) => {
      const ci = k === 'ALL' ? { label: '전체', color: '#cfd8e6' } : garage.CLASS_INFO[k];
      return `<button class="clsf ${k === 'ALL' ? 'all' : 'cls'} ${ui.clsFilter === k ? 'on' : ''}" data-clsf="${k}" type="button" style="--cc:${ci.color}">${k === 'ALL' ? '전체' : `<b>${k}</b><span>CLASS</span>`}</button>`;
    }).join('');
  }
  const list = $('stageList');
  if (!list) return;
  const stages = stagesOf(cat).filter((s) => ui.clsFilter === 'ALL' || s.cls === ui.clsFilter);
  const classCards = ui.clsFilter === 'ALL' || ui.clsFilter ? CLASS_EVENTS.filter((ev) => ui.clsFilter === 'ALL' || ev.cls === ui.clsFilter).map(classEventCardHTML).join('') : '';
  list.innerHTML = `
    <div class="stage-grid">
      ${ui.clsFilter === 'ALL' ? freeCardHTML(cat) : ''}
      ${stages.map(stageCardHTML).join('')}
    </div>
    ${classCards ? `<div class="class-events-head"><p class="panel-kicker">CLASS-RESTRICTED · 클래스 전용 레이스</p><h3>해당 클래스 차량만 출전할 수 있는 전용 컵</h3></div><div class="class-event-grid">${classCards}</div>` : ''}
  `;
}
export function getDebug() {
  return { open: ui.open, cat: ui.cat, clsFilter: ui.clsFilter, stars: garage.getCareerStars(), total: totalStars() };
}
