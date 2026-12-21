// APEX RACING v14 — gift / redeem coupon codes
// Admin creates /racing/coupons/{CODE}; each code supports CR, GEM, tuning parts, a full vehicle and/or cosmetic.
// Per-user claims are stored under /racing/coupons/{CODE}/claims/{uid}; expiry & maxUses enforced with If-Match retry.
import * as garage from './garage.js?v=22';
import * as cloud from './cloud.js?v=22';

const enc = encodeURIComponent;
function baseUrl() {
  try {
    if (typeof window !== 'undefined' && window.__APEX_RTDB_BASE) return String(window.__APEX_RTDB_BASE).replace(/\/+$/, '');
  } catch (e) {}
  return 'https://card-game-e5dc6-default-rtdb.firebaseio.com/racing';
}
const url = (p) => baseUrl() + p + '.json';

async function req(path, opts = {}) {
  const init = { method: opts.method || 'GET', cache: 'no-store', headers: opts.headers || {} };
  if (opts.body !== undefined) init.body = typeof opts.body === 'string' ? opts.body : JSON.stringify(opts.body);
  const r = await fetch(url(path), init);
  const txt = await r.text();
  const err = new Error('rtdb ' + r.status + (txt ? ' ' + txt.slice(0, 100) : ''));
  err.status = r.status;
  if (!r.ok) { err.etag = r.headers && r.headers.get && r.headers.get('ETag'); throw err; }
  let data = null;
  if (txt) { try { data = JSON.parse(txt); } catch (e) { data = txt; } }
  return { data, etag: r.headers && r.headers.get && r.headers.get('ETag'), status: r.status };
}
const put = (p, body) => req(p, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body });
const patch = (p, body, etag) => req(p, { method: 'PATCH', headers: Object.assign({ 'Content-Type': 'application/json' }, etag ? { 'If-Match': etag } : {}), body });
const del = (p) => req(p, { method: 'DELETE' });

export function normCode(c) {
  return String(c == null ? '' : c).trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 24);
}
export function sanitizeRewards(raw) {
  const r = raw && typeof raw === 'object' ? raw : {};
  const out = { cr: Math.max(0, Math.floor(Number(r.cr) || 0)), gem: Math.max(0, Math.floor(Number(r.gem) || 0)), parts: {}, carId: null, cosmeticId: null };
  if (r.parts && typeof r.parts === 'object') {
    for (const id of garage.PART_IDS) { const n = Math.max(0, Math.min(999, Math.floor(Number(r.parts[id]) || 0))); if (n > 0) out.parts[id] = n; }
  }
  if (r.carId && garage.getCarDef(r.carId)) out.carId = r.carId;
  if (r.cosmeticId) {
    const id = String(r.cosmeticId);
    for (const slot of Object.keys(garage.COSMETICS)) if (garage.COSMETICS[slot].defs[id]) { out.cosmeticId = id; break; }
  }
  return out;
}
export function rewardSummary(r) {
  const rw = sanitizeRewards(r);
  const bits = [];
  if (rw.cr) bits.push(`+${garage.formatCR(rw.cr)} CR`);
  if (rw.gem) bits.push(`+${rw.gem} GEM`);
  for (const [id, n] of Object.entries(rw.parts)) bits.push(`${garage.PART_INFO[id].name} ×${n}`);
  if (rw.carId) { const d = garage.getCarDef(rw.carId); bits.push(`차량 · ${d ? d.name : rw.carId}`); }
  if (rw.cosmeticId) {
    let def = null; for (const slot of Object.keys(garage.COSMETICS)) { const x = garage.COSMETICS[slot].defs[rw.cosmeticId]; if (x) { def = x; break; } }
    bits.push(`꾸미기 · ${def ? def.name : rw.cosmeticId}`);
  }
  return bits.join(' · ');
}
function expireToMs(v) {
  if (v == null || v === '') return 0;
  if (typeof v === 'number') return v > 0 ? v : 0;
  const s = String(v).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) { const t = Date.parse(s + 'T23:59:59+09:00'); return isFinite(t) ? t : 0; }
  const t = Date.parse(s); return isFinite(t) ? t : 0;
}
export function normalizeCoupon(code, raw) {
  const c = raw && typeof raw === 'object' ? raw : {};
  const claims = c.claims && typeof c.claims === 'object' ? c.claims : {};
  const uses = Math.max(Number(c.uses) || 0, Object.keys(claims).length);
  return {
    code: normCode(c.code || code), rewards: sanitizeRewards(c.rewards || c), expiresAt: expireToMs(c.expiresAt),
    maxUses: Math.max(0, Math.floor(Number(c.maxUses) || 0)), onePerUser: c.onePerUser !== false,
    disabled: !!c.disabled, uses, claims, createdAt: Number(c.createdAt) || 0, createdBy: c.createdBy || '',
  };
}

// Admin: create / update a coupon. Existing claims & uses are preserved on edit.
export async function saveCoupon(codeRaw, data = {}) {
  const code = normCode(codeRaw);
  if (code.length < 3) throw new Error('쿠폰 코드는 영문/숫자 3자 이상이어야 해요.');
  let existing = null;
  try { existing = (await req(`/coupons/${enc(code)}`)).data; } catch (e) {}
  const prev = existing || {};
  const rec = {
    code, rewards: sanitizeRewards(data.rewards || data), expiresAt: expireToMs(data.expiresAt),
    maxUses: Math.max(0, Math.floor(Number(data.maxUses) || 0)), onePerUser: data.onePerUser !== false,
    disabled: !!data.disabled, uses: Number(prev.uses) || 0, claims: prev.claims && typeof prev.claims === 'object' ? prev.claims : {},
    createdAt: Number(prev.createdAt) || Date.now(), createdBy: prev.createdBy || cloud.getId() || 'admin', at: Date.now(),
  };
  await put(`/coupons/${enc(code)}`, rec);
  return rec;
}
export async function toggleCoupon(codeRaw, disabled) {
  const code = normCode(codeRaw);
  await patch(`/coupons/${enc(code)}`, { disabled: !!disabled, at: Date.now() });
  return true;
}
export async function deleteCoupon(codeRaw) {
  const code = normCode(codeRaw);
  await del(`/coupons/${enc(code)}`);
  return true;
}
export async function listCoupons() {
  const out = [];
  try {
    const { data } = await req('/coupons');
    if (data && typeof data === 'object') for (const [k, v] of Object.entries(data)) out.push(normalizeCoupon(k, v));
  } catch (e) {}
  out.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  return out;
}

// Player: atomically-ish redeem a code (If-Match retry prevents double-claim races).
export async function redeemCoupon(codeRaw, opts = {}) {
  const code = normCode(codeRaw);
  const uid = opts.uid || cloud.getId();
  if (code.length < 3) return { ok: false, reason: 'code', msg: '쿠폰 코드를 정확히 입력해 주세요.' };
  if (!uid) return { ok: false, reason: 'login', msg: '로그인 후 쿠폰 코드를 사용할 수 있어요.' };
  for (let attempt = 0; attempt < 4; attempt++) {
    let got;
    try { got = await req(`/coupons/${enc(code)}`); }
    catch (e) { return { ok: false, reason: 'network', msg: '서버에 연결할 수 없어요 · 인터넷 연결을 확인해 주세요.' }; }
    if (!got.data || typeof got.data !== 'object') return { ok: false, reason: 'missing', msg: '존재하지 않는 쿠폰 코드예요.' };
    const cp = normalizeCoupon(code, got.data);
    if (cp.disabled) return { ok: false, reason: 'disabled', msg: '사용 중지된 쿠폰 코드예요.' };
    if (cp.expiresAt && Date.now() > cp.expiresAt) return { ok: false, reason: 'expired', msg: '유효기간이 지난 쿠폰 코드예요.' };
    if (cp.claims[uid]) return { ok: false, reason: 'claimed', msg: '이미 사용한 쿠폰 코드예요.' };
    if (cp.maxUses > 0 && cp.uses >= cp.maxUses) return { ok: false, reason: 'exhausted', msg: '쿠폰 사용 한도가 모두 소진됐어요.' };
    const nextUses = cp.uses + 1;
    try {
      await patch(`/coupons/${enc(code)}`, { uses: nextUses, [`claims/${enc(uid)}`]: { uid, at: Date.now(), rewards: cp.rewards }, at: Date.now() }, got.etag);
    } catch (e) {
      if (e && e.status === 412) continue;   // race: another redemption changed the coupon — retry with fresh ETag
      return { ok: false, reason: 'network', msg: '쿠폰 처리 중 오류가 발생했어요. 다시 시도해 주세요.' };
    }
    return applyRewards(cp.rewards, { source: 'coupon', code });
  }
  return { ok: false, reason: 'busy', msg: '다른 사용자가 처리 중이에요 · 잠시 후 다시 시도해 주세요.' };
}

// Shared grant routine (coupon & mail): applies CR, GEM, parts, car and/or cosmetic to the garage save.
export function applyRewards(rewardsRaw, meta = {}) {
  const rw = sanitizeRewards(rewardsRaw);
  const parts = [];
  if (rw.cr || rw.gem) { garage.addCurrency({ cr: rw.cr, gem: rw.gem }); if (rw.cr) parts.push(`+${garage.formatCR(rw.cr)} CR`); if (rw.gem) parts.push(`+${rw.gem} GEM`); }
  const gotParts = Object.keys(rw.parts).length ? garage.addParts(rw.parts) : {};
  for (const [id, n] of Object.entries(gotParts)) parts.push(`${garage.PART_INFO[id].name} ×${n}`);
  let car = null, carNew = false;
  if (rw.carId) { const def = garage.getCarDef(rw.carId); if (def) { car = def; carNew = garage.grantOwnedCar(rw.carId); parts.push(`차량 · ${def.name}${carNew ? '' : ' (이미 보유)'}`); } }
  let cosmetic = null;
  if (rw.cosmeticId) {
    for (const slot of Object.keys(garage.COSMETICS)) {
      const def = garage.COSMETICS[slot].defs[rw.cosmeticId];
      if (def) { garage.grantCosmetic(slot, rw.cosmeticId); cosmetic = def; parts.push(`꾸미기 · ${def.name}`); break; }
    }
  }
  try { if (meta.save !== false) cloud.saveNow(); } catch (e) {}
  return { ok: true, rewards: rw, parts: gotParts, car, carNew, cosmetic, label: parts.join(' · '), meta };
}
