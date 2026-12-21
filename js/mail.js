// APEX RACING — v8 mailbox for every driver: /racing/mail/{uid}/{mailId}
// Mail shape: { id, title, body, cr, gem, from, at, claimed }
import * as garage from './garage.js?v=20';
import * as cloud from './cloud.js?v=20';
import { redeemCoupon, applyRewards, sanitizeRewards } from './coupons.js?v=20';

const BASE = 'https://card-game-e5dc6-default-rtdb.firebaseio.com/racing';
const enc = encodeURIComponent;
const url = (path) => BASE + path + '.json';

async function req(path, opts = {}) {
  const init = { method: opts.method || 'GET', cache: 'no-store', headers: opts.headers || {} };
  if (opts.body !== undefined) init.body = typeof opts.body === 'string' ? opts.body : JSON.stringify(opts.body);
  const r = await fetch(url(path), init);
  const txt = await r.text();
  if (!r.ok) throw new Error('firebase ' + r.status);
  if (!txt) return null;
  try { return JSON.parse(txt); } catch (e) { return txt; }
}
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

let hooks = { onToast: () => {}, onClaim: () => {} };
let mail = [];
let esMail = null, watchedUid = null, pollTimer = null;
let initialised = false;

export function initMail(h) {
  hooks = { ...hooks, ...(h || {}) };
  if (initialised) return;
  initialised = true;
  const btn = document.getElementById('mailBtn');
  if (btn) btn.addEventListener('click', () => { if (hooks.onOpen) hooks.onOpen(); openMailModal(); });
  const xs = document.getElementById('mailClose'); if (xs) xs.addEventListener('click', closeMailModal);
  const modal = document.getElementById('mailModal');
  if (modal) modal.addEventListener('click', (e) => { if (e.target === modal) closeMailModal(); });
  const all = document.getElementById('mailClaimAll'); if (all) all.addEventListener('click', () => claimAll());
  const cpBtn = document.getElementById('couponRedeem');
  const cpIn = document.getElementById('couponInput');
  const doRedeem = async () => {
    const code = cpIn ? cpIn.value : '';
    const msgEl = document.getElementById('couponMsg');
    if (msgEl) { msgEl.textContent = '쿠폰 확인 중…'; msgEl.className = 'coupon-msg'; }
    const res = await redeemCoupon(code);
    if (res.ok) {
      if (cpIn) cpIn.value = '';
      if (msgEl) { msgEl.textContent = `🎁 쿠폰 사용 완료! ${res.label || ''}`; msgEl.className = 'coupon-msg ok'; }
      hooks.onToast && hooks.onToast(`<b>🎁 쿠폰 사용 완료!</b> ${esc(res.label || '')}`);
      hooks.onClaim && hooks.onClaim({ title: '쿠폰', rewards: res.rewards, parts: res.parts, carId: res.rewards ? res.rewards.carId : null });
      hooks.onReward && hooks.onReward({ newCars: res.car && res.carNew ? [res.car] : [], rewards: res.rewards, source: 'coupon' });
      renderMailList();
    } else {
      if (msgEl) { msgEl.textContent = res.msg || '쿠폰을 사용할 수 없어요.'; msgEl.className = 'coupon-msg err'; }
      hooks.onToast && hooks.onToast(`<b>쿠폰 오류</b> ${esc(res.msg || '')}`);
    }
  };
  if (cpBtn) cpBtn.addEventListener('click', doRedeem);
  if (cpIn) cpIn.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); doRedeem(); } });
  const list = document.getElementById('mailList');
  if (list) list.addEventListener('click', (e) => {
    const b = e.target.closest('[data-claim]');
    if (b) claimMail(b.dataset.claim);
  });
  pollTimer = setInterval(() => { if (!document.hidden && cloud.getId()) refreshMail(); }, 45000);
}

export function onLoginChange() {
  const uid = cloud.getId();
  if (uid === watchedUid) return;
  stopWatch();
  mail = [];
  watchedUid = uid || null;
  if (!uid) { renderBadge(); renderMailList(); return; }
  watchMail(uid);
  refreshMail();
}

function stopWatch() { if (esMail) { try { esMail.close(); } catch (e) {} esMail = null; } }
function watchMail(uid) {
  stopWatch();
  watchedUid = uid;
  try {
    if (typeof EventSource === 'undefined') return;
    esMail = new EventSource(url(`/mail/${enc(uid)}`));
    esMail.addEventListener('put', (ev) => { try { const j = JSON.parse(ev.data); applyRaw(j && j.data); } catch (e) {} });
    esMail.addEventListener('patch', () => { refreshMail(); });
    esMail.onerror = () => {};
  } catch (e) {}
}

function applyRaw(data) {
  const out = [];
  if (data && typeof data === 'object') {
    for (const [k, v] of Object.entries(data)) {
      if (!v || typeof v !== 'object') continue;
      out.push({ id: v.id || k, key: k, title: v.title || '우편', body: v.body || '', cr: Math.max(0, Math.round(Number(v.cr) || 0)), gem: Math.max(0, Math.round(Number(v.gem) || 0)), parts: sanitizeRewards({ parts: v.parts }).parts, carId: v.carId && garage.getCarDef(v.carId) ? v.carId : null, cosmeticId: sanitizeRewards({ cosmeticId: v.cosmeticId }).cosmeticId, from: v.from || '운영자', at: Number(v.at) || 0, claimed: !!v.claimed });
    }
  }
  out.sort((a, b) => (b.at || 0) - (a.at || 0));
  mail = out;
  renderBadge();
  renderMailList();
  hooks.onChange && hooks.onChange(unclaimedCount());
}

export async function refreshMail() {
  const uid = cloud.getId();
  if (!uid) { mail = []; renderBadge(); renderMailList(); return mail; }
  try {
    const data = await req(`/mail/${enc(uid)}`);
    if (cloud.getId() !== uid) return mail;
    applyRaw(data);
  } catch (e) {}
  return mail;
}

export function unclaimedCount() { return mail.filter((m) => !m.claimed).length; }

function renderBadge() {
  const dot = document.getElementById('mailDot');
  if (!dot) return;
  const n = unclaimedCount();
  dot.textContent = n > 99 ? '99+' : String(n);
  dot.classList.toggle('hidden', n <= 0);
  dot.classList.toggle('show', n > 0);
}

function fmtTime(t) {
  try { const d = new Date(t); return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; } catch (e) { return '-'; }
}

function renderMailList() {
  const list = document.getElementById('mailList');
  if (!list) return;
  if (!cloud.getId()) {
    list.innerHTML = '<p class="mail-empty">로그인하면 우편함을 확인할 수 있어요.</p>';
    return;
  }
  if (!mail.length) {
    list.innerHTML = '<p class="mail-empty">받은 우편이 없어요.</p>';
  } else {
    list.innerHTML = mail.map((m) => {
      const rws = [];
      if (m.cr) rws.push(`<span class="ml-rw cr">+${garage.formatCR(m.cr)} CR</span>`);
      if (m.gem) rws.push(`<span class="ml-rw gem">+${m.gem} GEM</span>`);
      for (const [id, n] of Object.entries(m.parts || {})) rws.push(`<span class="ml-rw part">${garage.PART_INFO[id].icon} ${garage.PART_INFO[id].name} ×${n}</span>`);
      if (m.carId) { const d = garage.getCarDef(m.carId); rws.push(`<span class="ml-rw car">🚗 ${esc(d ? d.name : m.carId)}</span>`); }
      if (m.cosmeticId) {
        let cd = null; for (const sl of Object.keys(garage.COSMETICS)) { const x = garage.COSMETICS[sl].defs[m.cosmeticId]; if (x) { cd = x; break; } }
        rws.push(`<span class="ml-rw style">🎨 ${esc(cd ? cd.name : m.cosmeticId)}</span>`);
      }
      const reward = rws.join('');
      return `<div class="mail-card ${m.claimed ? 'claimed' : 'unclaimed'}">
        <div class="ml-head"><b>${esc(m.title)}</b><em>${fmtTime(m.at)}</em></div>
        ${m.body ? `<p class="ml-body">${esc(m.body)}</p>` : ''}
        <div class="ml-foot">
          <span class="ml-rws">${reward || '<span class="ml-rw none">보상 없음</span>'}</span>
          ${m.claimed ? '<span class="ml-done">수령 완료 ✓</span>' : `<button class="ml-claim" type="button" data-claim="${esc(m.key)}">보상 받기</button>`}
        </div>
      </div>`;
    }).join('');
  }
  const all = document.getElementById('mailClaimAll');
  if (all) {
    const n = unclaimedCount();
    all.disabled = n <= 0;
    all.textContent = n > 0 ? `모두 받기 (${n})` : '모두 받기';
  }
}

export function openMailModal() {
  const modal = document.getElementById('mailModal'); if (!modal) return;
  modal.classList.remove('hidden');
  renderMailList();
  refreshMail();
}
export function closeMailModal() {
  const modal = document.getElementById('mailModal'); if (modal) modal.classList.add('hidden');
}

async function claimOne(m) {
  const uid = cloud.getId();
  if (!uid || !m || m.claimed) return { ok: false };
  // mark claimed on the server FIRST → double-claim is impossible even on double taps
  try {
    await req(`/mail/${enc(uid)}/${esc(m.key)}/claimed`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: true });
  } catch (e) { return { ok: false }; }
  m.claimed = true;
  const res = applyRewards({ cr: m.cr, gem: m.gem, parts: m.parts, carId: m.carId, cosmeticId: m.cosmeticId }, { source: 'mail', mailId: m.id });
  if (hooks.onClaim) hooks.onClaim(m);
  return { ok: true, res, newCars: res.car && res.carNew ? [res.car] : [] };
}

export async function claimMail(key) {
  const m = mail.find((x) => x.key === key || x.id === key);
  if (!m || m.claimed) return false;
  const r = await claimOne(m);
  if (r.ok) {
    hooks.onToast && hooks.onToast(`<b>${esc(m.title)}</b> 보상 수령! ${r.res.label || ''}`);
    if (r.newCars.length && hooks.onReward) hooks.onReward({ newCars: r.newCars, rewards: r.res.rewards, source: 'mail' });
  }
  renderBadge(); renderMailList();
  return r.ok;
}

export async function claimAll() {
  const list = mail.filter((m) => !m.claimed);
  if (!list.length) return 0;
  let n = 0; const labels = []; const newCars = [];
  for (const m of list) {
    const r = await claimOne(m);
    if (r.ok) { n++; if (r.res.label) labels.push(r.res.label); if (r.newCars.length) newCars.push(...r.newCars); }
  }
  if (n) {
    hooks.onToast && hooks.onToast(`<b>우편 ${n}통</b> 보상 일괄 수령! ${labels.join(' · ').slice(0, 120)}`);
    if (newCars.length && hooks.onReward) hooks.onReward({ newCars, source: 'mail' });
  }
  renderBadge(); renderMailList();
  return n;
}

export function getMailDebug() { return { uid: watchedUid, count: mail.length, unclaimed: unclaimedCount(), mail: mail.map((m) => ({ id: m.id, title: m.title, cr: m.cr, gem: m.gem, parts: m.parts, carId: m.carId, cosmeticId: m.cosmeticId, claimed: m.claimed })) }; }
