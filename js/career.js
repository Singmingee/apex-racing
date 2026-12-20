// APEX RACING v9 — season career (3 categories × 6 stages = 18 stages, ★1~3 unlock, CR/GEM rewards)
// 4 race rules: CLASSIC (rank) · DRIFT (score target) · TIME (cut time) · KNOCKOUT (last-place elimination)
import * as garage from './garage.js?v=9';
import { TRACK_DEFS, buildTrack } from './tracks.js?v=9';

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
};

// ★ thresholds are computed from the actual track length at race time (cutSpeeds = required average speed m/s)
export const STAGES = [
  // ---------------- DRIFT ----------------
  { id: 'drift-1', cat: 'drift', idx: 1, name: 'FIRST NIGHT', map: 'touge', rule: 'classic', laps: 2, aiCount: 3, aiSkill: 0.84,
    reward: { cr: 800, gem: 3, perStarCr: 150, perStarGem: 1 }, pr: 300, blurb: '야간 고갯길 첫 스프린트' },
  { id: 'drift-2', cat: 'drift', idx: 2, name: 'HARBOR SLIDE', map: 'harbor', rule: 'drift', timeLimit: 60, targets: [1200, 2400, 4000], aiCount: 0,
    reward: { cr: 1000, gem: 4, perStarCr: 180, perStarGem: 1 }, pr: 320, blurb: '항만 부두 드리프트 점수 챌린지' },
  { id: 'drift-3', cat: 'drift', idx: 3, name: 'CANYON CLOCK', map: 'canyon', rule: 'time', laps: 2, cutSpeeds: [24, 28, 32], aiCount: 0,
    reward: { cr: 1200, gem: 4, perStarCr: 200, perStarGem: 1 }, pr: 340, blurb: '석양 협곡 컷 타임 안에 완주' },
  { id: 'drift-4', cat: 'drift', idx: 4, name: 'RAIN ROYALE', map: 'rain', rule: 'knockout', koInterval: 20, aiCount: 3, aiSkill: 0.9,
    reward: { cr: 1400, gem: 5, perStarCr: 220, perStarGem: 1 }, pr: 360, blurb: '20초마다 최하위 탈락 — 최후 1위 생존!' },
  { id: 'drift-5', cat: 'drift', idx: 5, name: 'NEON DUEL', map: 'harbor', rule: 'classic', laps: 3, aiCount: 3, aiSkill: 0.97,
    reward: { cr: 1700, gem: 6, perStarCr: 260, perStarGem: 2 }, pr: 390, blurb: '네온 항만 3랩 정면 승부' },
  { id: 'drift-6', cat: 'drift', idx: 6, name: 'MIDNIGHT LEGEND', map: 'touge', rule: 'drift', timeLimit: 75, targets: [2600, 4600, 7200], aiCount: 0,
    reward: { cr: 2200, gem: 8, perStarCr: 320, perStarGem: 2 }, pr: 430, blurb: '75초 · 전설의 산악 드리프트' },

  // ---------------- STREET ----------------
  { id: 'street-1', cat: 'street', idx: 1, name: 'WET START', map: 'rain', rule: 'classic', laps: 2, aiCount: 3, aiSkill: 0.85,
    reward: { cr: 800, gem: 3, perStarCr: 150, perStarGem: 1 }, pr: 310, blurb: '비 오는 도심 첫 레이스' },
  { id: 'street-2', cat: 'street', idx: 2, name: 'DUSK SPRINT', map: 'canyon', rule: 'time', laps: 2, cutSpeeds: [26, 30, 34], aiCount: 0,
    reward: { cr: 1000, gem: 4, perStarCr: 180, perStarGem: 1 }, pr: 330, blurb: '석양 협곡 타임 어택' },
  { id: 'street-3', cat: 'street', idx: 3, name: 'NEON DRIFT', map: 'harbor', rule: 'drift', timeLimit: 60, targets: [1400, 2800, 4600], aiCount: 0,
    reward: { cr: 1200, gem: 4, perStarCr: 200, perStarGem: 1 }, pr: 350, blurb: '항만 60초 드리프트 스코어' },
  { id: 'street-4', cat: 'street', idx: 4, name: 'PASS IN THE RAIN', map: 'touge', rule: 'knockout', koInterval: 20, aiCount: 3, aiSkill: 0.92,
    reward: { cr: 1400, gem: 5, perStarCr: 220, perStarGem: 1 }, pr: 380, blurb: '산악 도로 녹아웃 서바이벌' },
  { id: 'street-5', cat: 'street', idx: 5, name: 'HARBOR CLOCK', map: 'harbor', rule: 'time', laps: 2, cutSpeeds: [27, 31, 35], aiCount: 0,
    reward: { cr: 1700, gem: 6, perStarCr: 260, perStarGem: 2 }, pr: 410, blurb: '항만 컷 타임 챌린지' },
  { id: 'street-6', cat: 'street', idx: 6, name: 'DOWNTOWN KING', map: 'rain', rule: 'classic', laps: 3, aiCount: 3, aiSkill: 1.0,
    reward: { cr: 2200, gem: 8, perStarCr: 320, perStarGem: 2 }, pr: 450, blurb: '빗길 도심 3랩 왕좌전' },

  // ---------------- F1 ----------------
  { id: 'f1-1', cat: 'f1', idx: 1, name: 'ROOKIE LIGHTS', map: 'apexgp', rule: 'classic', laps: 2, aiCount: 3, aiSkill: 0.86,
    reward: { cr: 1000, gem: 4, perStarCr: 180, perStarGem: 1 }, pr: 380, blurb: '그랑프리 데뷔전 · 2랩' },
  { id: 'f1-2', cat: 'f1', idx: 2, name: 'HARBOUR LAP', map: 'monaco', rule: 'time', laps: 2, cutSpeeds: [24, 28, 32], aiCount: 0,
    reward: { cr: 1200, gem: 4, perStarCr: 200, perStarGem: 1 }, pr: 400, blurb: '타이트 항만 시가지 컷 타임' },
  { id: 'f1-3', cat: 'f1', idx: 3, name: 'DRS HUNT', map: 'apexgp', rule: 'knockout', koInterval: 22, aiCount: 3, aiSkill: 0.92,
    reward: { cr: 1400, gem: 5, perStarCr: 220, perStarGem: 1 }, pr: 420, blurb: '22초마다 1대 탈락 — 서바이벌 GP' },
  { id: 'f1-4', cat: 'f1', idx: 4, name: 'BARRIER RUN', map: 'monaco', rule: 'classic', laps: 3, aiCount: 3, aiSkill: 0.95,
    reward: { cr: 1700, gem: 6, perStarCr: 260, perStarGem: 2 }, pr: 450, blurb: '배리어 바로 옆 고속 코너링 3랩' },
  { id: 'f1-5', cat: 'f1', idx: 5, name: 'TIME TRIAL GP', map: 'apexgp', rule: 'time', laps: 2, cutSpeeds: [34, 40, 46], aiCount: 0,
    reward: { cr: 1900, gem: 7, perStarCr: 280, perStarGem: 2 }, pr: 470, blurb: '그랑프리 서킷 타임 어택' },
  { id: 'f1-6', cat: 'f1', idx: 6, name: 'GRAND FINAL', map: 'monaco', rule: 'classic', laps: 3, aiCount: 3, aiSkill: 1.02,
    reward: { cr: 2500, gem: 9, perStarCr: 360, perStarGem: 2 }, pr: 500, blurb: '항만 3랩 최종 결승' },
];

export const STAGE_BY_ID = Object.fromEntries(STAGES.map((s) => [s.id, s]));
export function stagesOf(cat) { return STAGES.filter((s) => s.cat === cat).sort((a, b) => a.idx - b.idx); }
export function getStage(cat, idx) { return STAGES.find((s) => s.cat === cat && s.idx === Number(idx)) || null; }
export function mapName(mapId) { return (TRACK_DEFS[mapId] && TRACK_DEFS[mapId].name) || String(mapId).toUpperCase(); }

// cached track lengths for ★ cut-time display
const lenCache = {};
export function mapLength(mapId) {
  if (!lenCache[mapId]) {
    try { lenCache[mapId] = buildTrack(TRACK_DEFS[mapId]).L; } catch (e) { lenCache[mapId] = 1200; }
  }
  return lenCache[mapId];
}

// ★ cut times (seconds) for a TIME stage: cut[i] = laps * trackLength / cutSpeeds[i]
export function stageCuts(stage) {
  if (!stage || stage.rule !== 'time' || !stage.cutSpeeds) return null;
  const base = (stage.laps || 2) * mapLength(stage.map);
  return stage.cutSpeeds.map((v) => base / v);
}
// ★ score targets for a DRIFT stage
export function stageTargets(stage) {
  return stage && stage.targets ? stage.targets : null;
}

export function isUnlocked(cat, idx) {
  if (Number(idx) <= 1) return true;
  return garage.getStageStars(`${cat}-${Number(idx) - 1}`) >= 1;
}
export function stageStars(id) { return garage.getStageStars(id); }
export function categoryStars(cat) {
  return stagesOf(cat).reduce((a, s) => a + garage.getStageStars(s.id), 0);
}
export function totalStars() { return STAGES.reduce((a, s) => a + garage.getStageStars(s.id), 0); }

// ---------------------------------------------------------------------------
// Result evaluation — called from game.js when a career race finishes
//   race: live race object (R), res: result summary
// ---------------------------------------------------------------------------
export function evaluateStars(stage, race, res) {
  const rule = stage.rule;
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

// Grant stars + first-clear / new-star bonus (persisted in garage save -> cloud sync)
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
  const next = getStage(stage.cat, stage.idx + 1);
  const unlockedNext = !!(improved && rec.best >= 1 && next && rec.prev < 1);
  return { prev: rec.prev, best: rec.best, improved, firstClear: improved && rec.prev === 0, cr, gem, lines, unlockedNext, nextStageName: next ? next.name : null };
}

// ---------------------------------------------------------------------------
// UI — season modal (stage select)
// ---------------------------------------------------------------------------
let hooks = { onStart: (stage) => {}, onToast: () => {}, onClose: () => {} };
let ui = { open: false, cat: 'drift' };
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmtT = (t) => {
  if (!isFinite(t)) return '-:--.---';
  const m = Math.floor(t / 60), s = t - m * 60;
  return `${m}:${s.toFixed(3).padStart(6, '0')}`;
};

export function init(h) {
  hooks = { ...hooks, ...(h || {}) };
  const close = $('seasonClose'); if (close) close.addEventListener('click', () => closeSeason());
  const modal = $('seasonModal'); if (modal) modal.addEventListener('click', (e) => { if (e.target === modal) closeSeason(); });
  const tabs = $('seasonTabs');
  if (tabs) tabs.addEventListener('click', (e) => {
    const b = e.target.closest('[data-scat]'); if (!b) return;
    ui.cat = b.dataset.scat; renderSeason();
  });
  const list = $('seasonList');
  if (list) list.addEventListener('click', (e) => {
    const b = e.target.closest('[data-stage-start]'); if (!b) return;
    e.preventDefault(); e.stopPropagation();
    const stage = STAGE_BY_ID[b.dataset.stageStart];
    if (!stage) return;
    if (!isUnlocked(stage.cat, stage.idx)) { hooks.onToast('이전 스테이지를 ★1 이상으로 클리어하면 해금돼요.'); return; }
    closeSeason();
    hooks.onStart(stage);
  });
}

export function openSeason(cat) {
  if (cat && CATS.includes(cat)) ui.cat = cat;
  ui.open = true;
  const m = $('seasonModal'); if (m) m.classList.remove('hidden');
  renderSeason();
}
export function closeSeason() {
  ui.open = false;
  const m = $('seasonModal'); if (m) m.classList.add('hidden');
  hooks.onClose();
}
export function isOpen() { return ui.open; }
export function getUi() { return { ...ui }; }

function objectiveText(stage) {
  const rule = stage.rule;
  if (rule === 'classic') return `${stage.laps || 2}랩 · AI ${stage.aiCount || 3}대 · ★1 완주 / ★2 2위 / ★3 1위`;
  if (rule === 'drift') { const t = stage.targets || []; return `${stage.timeLimit || 60}초 · 목표 ${t.map((x) => Math.round(x).toLocaleString('en-US')).join(' / ')} PTS`; }
  if (rule === 'time') { const c = stageCuts(stage) || []; return `${stage.laps || 2}랩 · 컷 타임 ${c.map(fmtT).join(' / ')}`; }
  if (rule === 'knockout') return `${stage.koInterval || 20}초마다 최하위 탈락 · ★1 생존 / ★2 결승 / ★3 우승`;
  return '';
}

export function renderSeason() {
  if (!ui.open) return;
  const cat = ui.cat, info = CAT_INFO[cat];
  const tabsEl = $('seasonTabs');
  if (tabsEl) {
    tabsEl.innerHTML = CATS.map((c) => {
      const ci = CAT_INFO[c];
      const st = categoryStars(c);
      return `<button class="st-tab ${c === cat ? 'on' : ''}" data-scat="${c}" type="button" style="--tc:${ci.color}"><b>${ci.label}</b><span>★ ${st}/18</span></button>`;
    }).join('');
  }
  const title = $('seasonTitle');
  if (title) title.textContent = `${info.ko} 시즌`;
  const sub = $('seasonSub');
  if (sub) sub.textContent = `SEASON CAREER · ${info.label} · 6 STAGES · 총 ★ ${totalStars()}/54`;
  const eqDef = garage.getEquippedDef(info.mode);
  const myPr = eqDef ? garage.getStats(eqDef.id).pr : 0;
  const list = $('seasonList');
  if (!list) return;
  list.innerHTML = stagesOf(cat).map((s) => {
    const best = garage.getStageStars(s.id);
    const unlocked = isUnlocked(s.cat, s.idx);
    const rule = RULES[s.rule];
    const starsHtml = [1, 2, 3].map((n) => `<i class="st-star ${best >= n ? 'on' : ''}">★</i>`).join('');
    const prLow = myPr < s.pr;
    return `<div class="st-card ${unlocked ? '' : 'locked'} ${best >= 3 ? 'perfect' : ''}" data-stage="${s.id}">
      <div class="stc-no">${String(s.idx).padStart(2, '0')}</div>
      <div class="stc-main">
        <div class="stc-top"><b class="stc-name">${esc(s.name)}</b><span class="stc-rule r-${s.rule}">${rule.label}</span></div>
        <div class="stc-map"><span class="stc-mapname">${esc(mapName(s.map))}</span><em>${esc(s.blurb)}</em></div>
        <div class="stc-obj">${esc(objectiveText(s))}</div>
        <div class="stc-meta">
          <span class="stc-pr ${prLow ? 'low' : ''}">추천 PR <b>${s.pr}</b> <small>(내 PR ${myPr})</small></span>
          <span class="stc-reward">첫 클리어 <b>+${garage.formatCR(s.reward.cr)} CR</b> · <b>+${s.reward.gem} GEM</b></span>
        </div>
      </div>
      <div class="stc-right">
        <div class="stc-stars">${starsHtml}</div>
        ${unlocked
          ? `<button class="stc-go" data-stage-start="${s.id}" type="button">START ▶</button>`
          : `<span class="stc-lock">🔒 LOCKED</span>`}
      </div>
    </div>`;
  }).join('');
}
export function getDebug() {
  return { open: ui.open, cat: ui.cat, stars: garage.getCareerStars(), total: totalStars() };
}
