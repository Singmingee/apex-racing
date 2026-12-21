// APEX RACING — v8 admin console + live config (car names / ticker) + activity log
// Only the account whose login id is "singmingee" gets isAdmin() === true.
// Uses ONLY the /racing/ namespace of the shared Firebase RTDB.
import * as garage from './garage.js?v=15';
import * as cloud from './cloud.js?v=15';
import * as coupons from './coupons.js?v=15';

const BASE = 'https://card-game-e5dc6-default-rtdb.firebaseio.com/racing';
const enc = encodeURIComponent;
const url = (path) => BASE + path + '.json';
const ADMIN_ID = 'singmingee';

async function req(path, opts = {}) {
  const init = { method: opts.method || 'GET', cache: 'no-store', headers: opts.headers || {} };
  if (opts.body !== undefined) init.body = typeof opts.body === 'string' ? opts.body : JSON.stringify(opts.body);
  const r = await fetch(url(path), init);
  const txt = await r.text();
  if (!r.ok) throw new Error('firebase ' + r.status + (txt ? ' ' + txt.slice(0, 120) : ''));
  if (!txt) return null;
  try { return JSON.parse(txt); } catch (e) { return txt; }
}
const put = (path, body) => req(path, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body });
const patch = (path, body) => req(path, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body });
const del = (path) => req(path, { method: 'DELETE' });

export function isAdminId(id) { return String(id || '').trim().replace(/^@+/, '').toLowerCase() === ADMIN_ID; }
export function isAdmin() { return isAdminId(cloud.getId()); }

// ---------------------------------------------------------------------------
// Activity log — /racing/activityLogs/{key}
// ---------------------------------------------------------------------------
export function logActivity(type, detail) {
  try {
    const uid = cloud.getId() || 'guest';
    const nick = cloud.getNick() || 'GAME';
    const key = `${Date.now()}_${uid}_${Math.random().toString(36).slice(2, 7)}`;
    fetch(url(`/activityLogs/${enc(key)}`), {
      method: 'PUT', headers: { 'Content-Type': 'application/json' }, keepalive: true,
      body: JSON.stringify({ uid, nick, type: String(type || 'event').slice(0, 24), detail: String(detail || '').slice(0, 180), at: Date.now() }),
    }).catch(() => {});
  } catch (e) {}
}

// ---------------------------------------------------------------------------
// Live config: /racing/config { carNames, ticker } — pushed to every client
// ---------------------------------------------------------------------------
let cfg = { carNames: null, ticker: null };
let cfgListeners = [];
let esCfg = null, cfgPoll = null;
export function onConfigChange(fn) { cfgListeners.push(fn); return () => { cfgListeners = cfgListeners.filter((f) => f !== fn); }; }
export function getConfig() { return cfg; }
function applyConfig(data) {
  const d = data && typeof data === 'object' ? data : {};
  cfg = { carNames: d.carNames && typeof d.carNames === 'object' ? d.carNames : null, ticker: d.ticker && typeof d.ticker === 'object' ? d.ticker : (typeof d.ticker === 'string' ? { text: d.ticker } : null) };
  if (cfg.carNames) garage.applyCarNames(cfg.carNames);
  for (const fn of cfgListeners) { try { fn(cfg); } catch (e) {} }
}
export async function refreshConfig() {
  try { const d = await req('/config'); applyConfig(d); return cfg; } catch (e) { return cfg; }
}
export function initConfig() {
  refreshConfig();
  try {
    if (typeof EventSource !== 'undefined' && !esCfg) {
      esCfg = new EventSource(url('/config'));
      esCfg.addEventListener('put', (ev) => { try { const j = JSON.parse(ev.data); applyConfig(j && j.data); } catch (e) {} });
      esCfg.addEventListener('patch', (ev) => { refreshConfig(); });
      esCfg.onerror = () => { /* browser auto-reconnects; polling below is the fallback */ };
    }
  } catch (e) {}
  if (!cfgPoll) cfgPoll = setInterval(() => { if (!document.hidden) refreshConfig(); }, 7000);
}
// Admin: publish a car brand/model edit
export async function saveCarName(carId, brand, model) {
  const b = String(brand || '').trim().slice(0, 18), m = String(model || '').trim().slice(0, 22);
  if (!b && !m) throw new Error('브랜드 또는 모델명을 입력해 주세요.');
  await patch(`/config/carNames/${enc(carId)}`, { brand: b, model: m, at: Date.now() });
  const next = { ...(cfg.carNames || {}), [carId]: { brand: b, model: m } };
  applyConfig({ ...cfg, carNames: next });
  logActivity('carName', `${carId} → ${b} ${m}`);
}
export async function resetCarName(carId) {
  await del(`/config/carNames/${enc(carId)}`);
  const next = { ...(cfg.carNames || {}) };
  delete next[carId];
  applyConfig({ ...cfg, carNames: next });
}
export async function saveTicker(text) {
  const t = String(text || '').trim().slice(0, 200);
  if (!t) { await del('/config/ticker'); applyConfig({ ...cfg, ticker: null }); return; }
  await put('/config/ticker', { text: t, at: Date.now() });
  applyConfig({ ...cfg, ticker: { text: t, at: Date.now() } });
}

// ---------------------------------------------------------------------------
// Admin console (users / activity log / mail send / car names / ticker & bug reports)
// ---------------------------------------------------------------------------
let adminHooks = {};
let adminTab = 'users';
let usersCache = [];

export function initAdmin(hooks = {}) {
  adminHooks = hooks;
  const modal = document.getElementById('adminModal');
  if (!modal) return;
  modal.addEventListener('click', (e) => { if (e.target === modal) closeAdmin(); });
  const xs = document.getElementById('adminClose'); if (xs) xs.addEventListener('click', closeAdmin);
  document.querySelectorAll('#adminTabs .adtab').forEach((b) => b.addEventListener('click', () => { adminTab = b.dataset.atab; renderAdmin(); }));
  const ubody = document.getElementById('adminBody');
  if (ubody) {
    ubody.addEventListener('click', async (e) => {
      const el = e.target.closest('[data-act]');
      if (!el) return;
      const act = el.dataset.act;
      try {
        if (act === 'grant' || act === 'deduct') {
          const uid = el.dataset.uid;
          const crIn = document.querySelector(`[data-cr-for="${uid}"]`), gemIn = document.querySelector(`[data-gem-for="${uid}"]`);
          const cr = Math.max(0, Math.floor(Number(crIn && crIn.value) || 0));
          const gem = Math.max(0, Math.floor(Number(gemIn && gemIn.value) || 0));
          const sign = act === 'grant' ? 1 : -1;
          if (!cr && !gem) { toast('지급/차감할 CR 또는 GEM 수량을 입력하세요.'); return; }
          await adminAdjustUserCurrency(uid, sign * cr, sign * gem);
          toast(`${uid} · ${sign > 0 ? '+' : '-'}${cr} CR / ${sign > 0 ? '+' : '-'}${gem} GEM 완료`);
          renderAdmin();
        } else if (act === 'ban' || act === 'unban') {
          const uid = el.dataset.uid;
          await patch(`/users/${enc(uid)}`, { banned: act === 'ban', bannedAt: act === 'ban' ? Date.now() : null });
          logActivity('ban', `${uid} ${act === 'ban' ? '차단' : '해제'}`);
          toast(`${uid} ${act === 'ban' ? '차단' : '차단 해제'} 완료`);
          renderAdmin();
        } else if (act === 'saveName') {
          const cid = el.dataset.car;
          const b = document.querySelector(`[data-brand-for="${cid}"]`).value;
          const m = document.querySelector(`[data-model-for="${cid}"]`).value;
          await saveCarName(cid, b, m);
          toast(`${cid} 이름 저장 완료 → ${b} ${m}`);
          renderAdmin();
        } else if (act === 'resetName') {
          await resetCarName(el.dataset.car);
          toast('기본 이름으로 되돌렸어요');
          renderAdmin();
        } else if (act === 'tickerSave') {
          const inp = document.getElementById('adminTicker');
          await saveTicker(inp ? inp.value : '');
          toast('공지 티커 저장 완료');
          renderAdmin();
        } else if (act === 'sendMail') {
          await handleSendMail();
        } else if (act === 'mailTargetAll') {
          const inp = document.getElementById('adminMailTo'); if (inp) inp.value = '';
          const sel = document.getElementById('adminMailTarget'); if (sel) sel.value = '';
          toast('전체 유저에게 발송합니다.');
        } else if (act === 'saveCoupon') {
          await handleSaveCoupon();
        } else if (act === 'toggleCoupon') {
          await coupons.toggleCoupon(el.dataset.code, el.dataset.next === '1');
          toast(`쿠폰 ${el.dataset.code} ${el.dataset.next === '1' ? '중지' : '활성화'} 완료`);
          renderAdmin();
        } else if (act === 'delCoupon') {
          await coupons.deleteCoupon(el.dataset.code);
          logActivity('couponDel', el.dataset.code);
          toast(`쿠폰 ${el.dataset.code} 삭제 완료`);
          renderAdmin();
        } else if (act === 'refresh') {
          renderAdmin();
        }
      } catch (ex) { toast('실패: ' + (ex && ex.message ? ex.message : ex)); }
    });
  }
}
function toast(msg) { if (adminHooks.onToast) adminHooks.onToast(msg); }

export function openAdmin() {
  if (!isAdmin()) return;
  const modal = document.getElementById('adminModal'); if (!modal) return;
  modal.classList.remove('hidden');
  adminTab = 'users';
  renderAdmin();
}
export function closeAdmin() {
  const modal = document.getElementById('adminModal'); if (modal) modal.classList.add('hidden');
}
export function toggleAdmin() {
  const modal = document.getElementById('adminModal'); if (!modal) return;
  if (modal.classList.contains('hidden')) openAdmin(); else closeAdmin();
}

async function adminAdjustUserCurrency(uid, dcr, dgem) {
  const path = `/users/${enc(uid)}/garage`;
  const g = await req(path);
  const cur = g && typeof g === 'object' ? g : {};
  cur.cr = Math.max(0, Math.round(Number(cur.cr) || 0) + dcr);
  cur.gem = Math.max(0, Math.round(Number(cur.gem) || 0) + dgem);
  cur.updatedAt = Date.now();
  await put(path, cur);
  logActivity('adminGrant', `${uid} ${dcr >= 0 ? '+' : ''}${dcr} CR / ${dgem >= 0 ? '+' : ''}${dgem} GEM`);
  // if the admin adjusted themselves, refresh the live local save too
  if (uid === cloud.getId()) garage.setCurrency(cur.cr, cur.gem);
}

function fieldVal(id) { const el = document.getElementById(id); return el ? el.value : ''; }
function numVal(id) { return Math.max(0, Math.floor(Number(fieldVal(id)) || 0)); }
async function handleSendMail() {
  const selVal = (fieldVal('adminMailTarget') || '').trim().replace(/^@+/, '').toLowerCase();
  const manual = (fieldVal('adminMailTo') || '').trim().replace(/^@+/, '').toLowerCase();
  const toRaw = manual || selVal;
  const title = fieldVal('adminMailTitle').trim();
  const body = fieldVal('adminMailBody').trim();
  const cr = numVal('adminMailCr'), gem = numVal('adminMailGem');
  const parts = {};
  for (const id of garage.PART_IDS) { const n = numVal('adminMailPart_' + id); if (n > 0) parts[id] = n; }
  const carId = fieldVal('adminMailCar') || null;
  const cosmeticId = fieldVal('adminMailCosmetic') || null;
  const hasGift = !!(cr || gem || Object.keys(parts).length || carId || cosmeticId);
  if (!title && !body && !hasGift) { toast('우편 제목·내용 또는 선물을 하나 이상 지정하세요.'); return; }
  let targets = [];
  if (toRaw) targets = [toRaw];
  else targets = Object.keys(await req('/users') || {}).filter(Boolean);
  if (!targets.length) { toast('발송할 유저가 없습니다.'); return; }
  const mailId = `m${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const mail = { id: mailId, title: title || '🎁 운영자 선물 우편', body, cr, gem, parts, carId, cosmeticId, from: cloud.getNick() || 'ADMIN', at: Date.now(), claimed: false };
  for (const uid of targets) await put(`/mail/${enc(uid)}/${enc(mailId)}`, mail);
  logActivity('mailSend', `${toRaw || '전체'} · ${mail.title} (+${cr} CR / +${gem} GEM / ${parts ? JSON.stringify(parts) : ''}${carId ? ' car:' + carId : ''}${cosmeticId ? ' cos:' + cosmeticId : ''})`);
  for (const id of ['adminMailTitle', 'adminMailBody', 'adminMailCr', 'adminMailGem', 'adminMailPart_engine', 'adminMailPart_brake', 'adminMailPart_tire', 'adminMailPart_nitro']) { const el = document.getElementById(id); if (el) el.value = ''; }
  const cs = document.getElementById('adminMailCar'); if (cs) cs.value = '';
  const co = document.getElementById('adminMailCosmetic'); if (co) co.value = '';
  toast(`${targets.length}명에게 우편 발송 완료!${hasGift ? ' 🎁 선물 첨부' : ''}`);
}
async function handleSaveCoupon() {
  const code = coupons.normCode(fieldVal('admCpCode'));
  if (code.length < 3) { toast('쿠폰 코드는 3자 이상 입력하세요.'); return; }
  const parts = {};
  for (const id of garage.PART_IDS) { const n = numVal('admCpPart_' + id); if (n > 0) parts[id] = n; }
  const rewards = { cr: numVal('admCpCr'), gem: numVal('admCpGem'), parts, carId: fieldVal('admCpCar') || null, cosmeticId: fieldVal('admCpCos') || null };
  if (!coupons.rewardSummary(rewards)) { toast('CR·GEM·부품·차량·꾸미기 중 하나 이상의 보상을 지정하세요.'); return; }
  const exp = fieldVal('admCpExp');
  const maxUses = numVal('admCpMax');
  const oneEl = document.getElementById('admCpOne'); const onePerUser = oneEl ? !!oneEl.checked : true;
  await coupons.saveCoupon(code, { rewards, expiresAt: exp || 0, maxUses, onePerUser });
  logActivity('couponSave', `${code} · ${coupons.rewardSummary(rewards)} · max:${maxUses || '∞'}`);
  toast(`쿠폰 ${code} 저장 완료!`);
  renderAdmin();
}
function cosmeticOptionsHTML() {
  let html = '<option value="">— 꾸미기/칭호 없음 —</option>';
  for (const slot of Object.keys(garage.COSMETICS)) {
    const c = garage.COSMETICS[slot];
    html += `<optgroup label="${esc(c.label || slot)}">` + c.order.map((id) => { const d = c.defs[id]; return `<option value="${esc(id)}">${esc(d && d.name || id)} (${esc(c.label || slot)})</option>`; }).join('') + '</optgroup>';
  }
  return html;
}
function carOptionsHTML() {
  let html = '<option value="">— 차량 없음 —</option>';
  for (const cls of ['D', 'C', 'B', 'A', 'S']) {
    const cars = garage.CARS.filter((c) => c.cls === cls).sort((a, b) => (a.price || 0) - (b.price || 0));
    if (!cars.length) continue;
    html += `<optgroup label="CLASS ${cls} (${cars.length}대)">` + cars.map((c) => `<option value="${esc(c.id)}">${esc(c.brand)} ${esc(c.model)} · ${esc(c.name)} [${c.cat}]</option>`).join('') + '</optgroup>';
  }
  return html;
}
async function renderCoupons(body) {
  const list = await coupons.listCoupons();
  const cards = list.map((cp) => {
    const now = Date.now();
    const expired = cp.expiresAt && now > cp.expiresAt;
    const full = cp.maxUses > 0 && cp.uses >= cp.maxUses;
    const status = cp.disabled ? ['중지됨', 'off'] : expired ? ['만료됨', 'off'] : full ? ['소진됨', 'off'] : ['활성', 'on'];
    const expTxt = cp.expiresAt ? fmtDate(cp.expiresAt) : '무기한';
    return `<div class="adm-coupon ${cp.disabled ? 'off' : ''}">
      <div class="acp-top"><b class="acp-code">${esc(cp.code)}</b><span class="acp-state ${status[1]}">${status[0]}</span>
        <span class="acp-uses">사용 ${cp.uses}${cp.maxUses > 0 ? ' / ' + cp.maxUses : ' / ∞'}</span><span class="acp-exp">만료 ${expTxt}</span></div>
      <div class="acp-rw">🎁 ${esc(coupons.rewardSummary(cp.rewards) || '보상 없음')}</div>
      <div class="acp-ops"><button class="adm-btn" type="button" data-act="toggleCoupon" data-code="${esc(cp.code)}" data-next="${cp.disabled ? '0' : '1'}">${cp.disabled ? '다시 활성화' : '사용 중지'}</button><button class="adm-btn danger" type="button" data-act="delCoupon" data-code="${esc(cp.code)}">삭제</button></div>
    </div>`;
  }).join('');
  const partIn = garage.PART_IDS.map((id) => `<label><span>${garage.PART_INFO[id].icon} ${garage.PART_INFO[id].name}</span><input class="adm-in" id="admCpPart_${id}" type="number" min="0" placeholder="0" /></label>`).join('');
  body.innerHTML = `<div class="adm-sec-head"><b>🎫 쿠폰 코드 관리</b><span>/racing/coupons/{CODE} · 1인 1회 기본</span><button class="adm-btn" type="button" data-act="refresh">새로고침</button></div>
    <div class="adm-form adm-coupon-form">
      <label><span>쿠폰 코드 <em>(자동 대문자 · 영문/숫자/_/-)</em></span><input class="adm-in" id="admCpCode" maxlength="24" placeholder="예: APEX2026" /></label>
      <div class="adm-row"><label><span>CR 보상</span><input class="adm-in" id="admCpCr" type="number" min="0" placeholder="0" /></label><label><span>GEM 보상</span><input class="adm-in" id="admCpGem" type="number" min="0" placeholder="0" /></label></div>
      <div class="adm-row four">${partIn}</div>
      <div class="adm-row"><label><span>🚗 차량 선물 <em>(전체 로스터)</em></span><select class="adm-in" id="admCpCar">${carOptionsHTML()}</select></label><label><span>🎨 칭호/꾸미기</span><select class="adm-in" id="admCpCos">${cosmeticOptionsHTML()}</select></label></div>
      <div class="adm-row"><label><span>만료일 <em>(비우면 무기한)</em></span><input class="adm-in" id="admCpExp" type="date" /></label><label><span>최대 사용 횟수 <em>(0=무제한)</em></span><input class="adm-in" id="admCpMax" type="number" min="0" placeholder="0" /></label></div>
      <label class="adm-check"><input id="admCpOne" type="checkbox" checked /> <span>1인 1회 사용 제한</span></label>
      <button class="adm-btn ok big" type="button" data-act="saveCoupon">쿠폰 저장 / 발급</button>
    </div>
    <div class="adm-sec-head" style="margin-top:14px"><b>발급된 쿠폰</b><span>${list.length}개</span></div>
    <div class="adm-coupons">${cards || '<p class="adm-empty">아직 발급된 쿠폰이 없어요.</p>'}</div>`;
}

function timeAgo(t) {
  const d = Math.max(0, Date.now() - (Number(t) || 0));
  if (d < 60000) return '방금';
  if (d < 3600000) return Math.floor(d / 60000) + '분 전';
  if (d < 86400000) return Math.floor(d / 3600000) + '시간 전';
  return Math.floor(d / 86400000) + '일 전';
}
function fmtDate(t) {
  try { const d = new Date(t); return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; } catch (e) { return '-'; }
}
function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

export async function renderAdmin() {
  const body = document.getElementById('adminBody'); if (!body) return;
  document.querySelectorAll('#adminTabs .adtab').forEach((b) => b.classList.toggle('on', b.dataset.atab === adminTab));
  const head = document.getElementById('adminHead');
  if (head) head.innerHTML = `<span class="adm-badge">ADMIN</span><b>@${esc(cloud.getId() || '')}</b><em>${esc(cloud.getNick() || '')}</em>`;
  body.innerHTML = '<p class="adm-empty">불러오는 중…</p>';
  try {
    if (adminTab === 'users') await renderUsers(body);
    else if (adminTab === 'logs') await renderLogs(body);
    else if (adminTab === 'mail') await renderMailCompose(body);
    else if (adminTab === 'coupons') await renderCoupons(body);
    else if (adminTab === 'names') await renderCarNames(body);
    else if (adminTab === 'config') await renderConfigTab(body);
  } catch (e) {
    body.innerHTML = `<p class="adm-empty err">불러오지 못했어요: ${esc(e && e.message ? e.message : e)}</p>`;
  }
}

async function renderUsers(body) {
  const users = await req('/users');
  const list = Object.entries(users || {}).map(([id, u]) => ({ id, ...(u || {}) })).sort((a, b) => (b.updatedAt || b.created || 0) - (a.updatedAt || a.created || 0));
  usersCache = list;
  const rows = list.map((u) => {
    const g = u.garage || {};
    return `<div class="adm-user ${u.banned ? 'banned' : ''}">
      <div class="au-top">
        <span class="au-av">${esc(String(u.nick || u.id || '?').slice(0, 1).toUpperCase())}</span>
        <span class="au-id"><b>${esc(u.nick || u.id)}</b><em>@${esc(u.id)}${u.banned ? ' · 차단됨' : ''}</em></span>
        <span class="au-cur"><i>CR</i><b>${garage.formatCR(Number(g.cr) || 0)}</b><i>GEM</i><b>${Number(g.gem) || 0}</b></span>
      </div>
      <div class="au-ops">
        <input class="adm-in sm" type="number" min="0" placeholder="CR" data-cr-for="${esc(u.id)}" />
        <input class="adm-in sm" type="number" min="0" placeholder="GEM" data-gem-for="${esc(u.id)}" />
        <button class="adm-btn ok" type="button" data-act="grant" data-uid="${esc(u.id)}">+ 지급</button>
        <button class="adm-btn warn" type="button" data-act="deduct" data-uid="${esc(u.id)}">- 차감</button>
        ${u.banned ? `<button class="adm-btn" type="button" data-act="unban" data-uid="${esc(u.id)}">차단 해제</button>` : `<button class="adm-btn danger" type="button" data-act="ban" data-uid="${esc(u.id)}">차단</button>`}
      </div>
    </div>`;
  }).join('');
  body.innerHTML = `<div class="adm-sec-head"><b>유저 관리</b><span>${list.length}명 · /racing/users</span><button class="adm-btn" type="button" data-act="refresh">새로고침</button></div>${rows || '<p class="adm-empty">유저가 없어요.</p>'}`;
}

// 운영자·테스터 계정은 상세 활동 로그에서 제외한다 (실제 유저 기록만 보이도록)
export function isHiddenLogAccount(uid) {
  const u = String(uid || '').trim().replace(/^@+/, '').toLowerCase();
  return !u || isAdminId(u) || u === 'guest' || /^(tester|test[-_]|qa[-_]|dev[-_])/.test(u) || u === 'test' || u === 'qa';
}
async function renderLogs(body) {
  const logs = await req('/activityLogs');
  const all = Object.entries(logs || {}).map(([k, v]) => ({ k, ...(v || {}) }));
  const hidden = all.filter((l) => isHiddenLogAccount(l.uid)).length;
  const list = all.filter((l) => !isHiddenLogAccount(l.uid)).sort((a, b) => (b.at || 0) - (a.at || 0)).slice(0, 80);
  const src = { login: '접속', buy: '차량 구매', tune: '튜닝', cosmetic: '스타일', charge: '충전', race: '레이스', career: '스테이지', mp: '멀티', friend: '친구', mailClaim: '우편' };
  const rows = list.map((l) => `<div class="adm-log"><span class="al-type t-${esc(l.type || 'event')}">${esc(src[l.type] || l.type || 'event')}</span><span class="al-main"><b>${esc(l.nick || l.uid || '?')}</b> <em>@${esc(l.uid || '')}</em> · ${esc(l.detail || '')}</span><span class="al-at">${timeAgo(l.at)}</span></div>`).join('');
  body.innerHTML = `<div class="adm-sec-head"><b>활동 로그</b><span>최근 ${list.length}건 · 운영/테스터 ${hidden}건 제외</span><button class="adm-btn" type="button" data-act="refresh">새로고침</button></div><div class="adm-logs">${rows || '<p class="adm-empty">표시할 유저 활동 기록이 없어요.</p>'}</div>`;
}

async function renderMailCompose(body) {
  const users = usersCache.length ? usersCache : Object.entries(await req('/users') || {}).map(([id, u]) => ({ id, ...(u || {}) }));
  const opts = users.map((u) => `<option value="${esc(u.id)}">@${esc(u.id)} · ${esc(u.nick || u.id)}</option>`).join('');
  const partIn = garage.PART_IDS.map((id) => `<label><span>${garage.PART_INFO[id].icon} ${garage.PART_INFO[id].name}</span><input class="adm-in" id="adminMailPart_${id}" type="number" min="0" placeholder="0" /></label>`).join('');
  body.innerHTML = `<div class="adm-sec-head"><b>우편 발송 · 선물 첨부</b><span>/racing/mail/{uid}</span></div>
    <div class="adm-form">
      <label><span>받는 대상 <em>(전체 발송 또는 특정 유저)</em></span><select class="adm-in" id="adminMailTarget"><option value="">🌍 전체 발송 (모든 유저)</option>${opts}</select></label>
      <label><span>또는 유저 아이디 직접 입력 <em>(비우면 위 선택 사용)</em></span><input class="adm-in" id="adminMailTo" list="adminUserList" placeholder="예: seungmin304 (비우면 전체)" /><datalist id="adminUserList">${opts}</datalist></label>
      <label><span>제목</span><input class="adm-in" id="adminMailTitle" maxlength="60" placeholder="예: 🎁 v14 감사 선물 우편" /></label>
      <label><span>내용</span><textarea class="adm-in" id="adminMailBody" rows="2" maxlength="240" placeholder="본문을 적어 주세요"></textarea></label>
      <div class="adm-row"><label><span>CR 선물</span><input class="adm-in" id="adminMailCr" type="number" min="0" placeholder="0" /></label><label><span>GEM 선물</span><input class="adm-in" id="adminMailGem" type="number" min="0" placeholder="0" /></label></div>
      <div class="adm-row four">${partIn}</div>
      <div class="adm-row"><label><span>🚗 차량 선물 <em>(전체 로스터)</em></span><select class="adm-in" id="adminMailCar">${carOptionsHTML()}</select></label><label><span>🎨 칭호/꾸미기 선물</span><select class="adm-in" id="adminMailCosmetic">${cosmeticOptionsHTML()}</select></label></div>
      <button class="adm-btn ok big" type="button" data-act="sendMail">우편 선물 발송</button>
    </div>`;
}

async function renderCarNames(body) {
  const cats = [['drift', 'DRIFT'], ['street', 'STREET'], ['f1', 'F1']];
  let html = `<div class="adm-sec-head"><b>차량 브랜드 · 모델명 편집</b><span>/racing/config/carNames — 저장 즉시 전 유저 반영</span></div>`;
  for (const [cat, label] of cats) {
    html += `<div class="adm-cat-title">${label}</div>`;
    for (const def of garage.CARS.filter((c) => c.cat === cat)) {
      const ov = garage.getCarNameOverride(def.id);
      const brand = ov ? ov.brand : def.brand;
      const model = ov ? ov.model : def.model;
      html += `<div class="adm-car-row">
        <span class="acr-id">${esc(def.id)}</span>
        <input class="adm-in" data-brand-for="${esc(def.id)}" value="${esc(brand)}" maxlength="18" placeholder="브랜드" />
        <input class="adm-in" data-model-for="${esc(def.id)}" value="${esc(model)}" maxlength="22" placeholder="모델명" />
        <button class="adm-btn ok" type="button" data-act="saveName" data-car="${esc(def.id)}">저장</button>
        <button class="adm-btn" type="button" data-act="resetName" data-car="${esc(def.id)}">초기화</button>
      </div>`;
    }
  }
  body.innerHTML = html;
}

async function renderConfigTab(body) {
  const bugs = await req('/bugReports');
  const bugList = Object.entries(bugs || {}).map(([k, v]) => ({ k, ...(v || {}) })).sort((a, b) => (b.at || 0) - (a.at || 0)).slice(0, 40);
  const bugHtml = bugList.map((b) => `<div class="adm-bug"><div><b>${esc(b.nick || b.uid || '?')}</b> <em>@${esc(b.uid || '')}</em><span>${fmtDate(b.at)}</span></div><p>${esc(b.text || '')}</p></div>`).join('');
  body.innerHTML = `<div class="adm-sec-head"><b>실시간 공지 티커</b><span>/racing/config/ticker</span></div>
    <div class="adm-form">
      <label><span>홈 상단에 흐르는 공지 문구 <em>(비우면 끄기)</em></span><input class="adm-in" id="adminTicker" maxlength="200" value="${esc(cfg.ticker && cfg.ticker.text ? cfg.ticker.text : '')}" placeholder="예: v8 업데이트! 새 휠 10종과 관리자 우편이 열렸어요" /></label>
      <button class="adm-btn ok big" type="button" data-act="tickerSave">공지 저장</button>
    </div>
    <div class="adm-sec-head" style="margin-top:14px"><b>버그 제보함</b><span>${bugList.length}건 · /racing/bugReports</span><button class="adm-btn" type="button" data-act="refresh">새로고침</button></div>
    <div class="adm-bugs">${bugHtml || '<p class="adm-empty">접수된 버그 제보가 없어요.</p>'}</div>`;
}

// ---------------------------------------------------------------------------
// Regular user: submit a bug report (settings panel) → /racing/bugReports
// ---------------------------------------------------------------------------
export async function submitBugReport(text) {
  const t = String(text || '').trim().slice(0, 300);
  if (!t) throw new Error('내용을 입력해 주세요.');
  const key = `${Date.now()}_${cloud.getId() || 'guest'}_${Math.random().toString(36).slice(2, 6)}`;
  await put(`/bugReports/${enc(key)}`, { uid: cloud.getId() || 'guest', nick: cloud.getNick() || 'GUEST', text: t, at: Date.now() });
  logActivity('bugReport', t.slice(0, 80));
  return true;
}
