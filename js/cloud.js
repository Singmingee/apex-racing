// APEX RACING — account + cloud save (Firebase RTDB REST, /racing/ namespace only)
//   /racing/users/{id}           { id, nick, salt, hash, created, updatedAt }
//   /racing/users/{id}/garage    garage save (CR / GEM / cars / tuning / looks)   ← conditional If-Match
//   /racing/users/{id}/records   best laps / drift scores / ranks                ← conditional If-Match
// Safety rules (from the ASTRA: STARLIGHT rollback lesson):
//   1. Never PUT before the server GET has completed (stateSynced flag).
//   2. Every save is conditional: X-Firebase-ETag: true + If-Match: <etag>. HTTP 412 => re-read server, adopt newer.
//   3. Only dirty data is flushed on pagehide / visibilitychange (keepalive, If-Match).
import * as garage from './garage.js?v=24';

const BASE = 'https://card-game-e5dc6-default-rtdb.firebaseio.com/racing';
const SESS_KEY = 'apex.session.v1';
const SYNC_MARK_KEY = 'apex.syncmark.v1';   // { id, localUpdatedAt } — last local save stamp known to be on the server
const enc = encodeURIComponent;
const url = (path) => BASE + path + '.json';

let hooks = { getRecords: () => ({}), applyRecords: () => {} };
let auth = null;                    // { id, nick, created }
let status = 'guest';               // 'guest' | 'syncing' | 'synced' | 'offline' | 'error'
let synced = false;
let etagGarage = null, etagRecords = null;
let pushing = false, pushAgain = false, dirty = false, recordsDirty = false;
let applying = false;
let pushTimer = null;
let lastSyncAt = 0, lastError = '';
let gen = 0;
const listeners = new Set();

function notify() {
  for (const fn of listeners) { try { fn(getState()); } catch (e) {} }
}
export function subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); }

export function normId(v) { return String(v == null ? '' : v).trim().replace(/^@+/, '').toLowerCase(); }
export function validId(id) { return /^[a-z0-9_]{3,16}$/.test(id); }

async function hashPw(pw, salt) {
  const str = `${salt}|${pw}`;
  try {
    if (window.crypto && window.crypto.subtle && window.TextEncoder) {
      const buf = await window.crypto.subtle.digest('SHA-256', new TextEncoder().encode(str));
      return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('');
    }
  } catch (e) {}
  // fallback for non-secure contexts only
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return 'fnv1a-' + (h >>> 0).toString(16);
}
function newSalt() {
  const a = new Uint8Array(12);
  if (window.crypto && window.crypto.getRandomValues) window.crypto.getRandomValues(a);
  else for (let i = 0; i < a.length; i++) a[i] = Math.floor(Math.random() * 256);
  return Array.from(a, (b) => b.toString(16).padStart(2, '0')).join('');
}

async function req(path, opts = {}) {
  const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = setTimeout(() => { if (ctl) { try { ctl.abort(); } catch (e) {} } }, opts.timeout || 12000);
  try {
    const init = { method: opts.method || 'GET', cache: 'no-store', headers: opts.headers || {} };
    if (opts.body !== undefined) init.body = typeof opts.body === 'string' ? opts.body : JSON.stringify(opts.body);
    if (ctl) init.signal = ctl.signal;
    if (opts.keepalive) init.keepalive = true;
    const r = await fetch(url(path), init);
    clearTimeout(timer);
    const etag = r.headers ? r.headers.get('ETag') : null;
    const txt = await r.text();
    if (!r.ok) {
      const err = new Error('firebase ' + r.status + (txt ? ' ' + txt.slice(0, 140) : ''));
      err.status = r.status;
      throw err;
    }
    let data = null;
    if (txt) { try { data = JSON.parse(txt); } catch (e) { data = txt; } }
    return { data, etag, status: r.status };
  } finally { clearTimeout(timer); }
}
const getWithEtag = (path) => req(path, { headers: { 'X-Firebase-ETag': 'true' } });
const putWithEtag = (path, body, etag) => {
  const headers = { 'Content-Type': 'application/json', 'X-Firebase-ETag': 'true' };
  if (etag) headers['If-Match'] = etag;
  return req(path, { method: 'PUT', headers, body });
};
const isPrecondition = (e) => !!e && (e.status === 412 || e.status === 409 || /412|precondition|if-match/i.test(String(e.message || e)));
const putRaw = (path, body) => req(path, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body });

export function getState() {
  return {
    status, loggedIn: !!auth, synced, id: auth ? auth.id : null, nick: auth ? auth.nick : null,
    hasSession: !!readSession(),
    etagGarage: !!etagGarage, etagRecords: !!etagRecords,
    dirty, pushing, lastSyncAt, lastError,
  };
}
export function getNick() { return auth ? auth.nick : null; }
export function getId() { return auth ? auth.id : null; }
export function isLoggedIn() { return !!auth && !!synced; }

function setAuth(a) {
  auth = a;
  try {
    if (a) localStorage.setItem(SESS_KEY, JSON.stringify({ id: a.id, nick: a.nick, t: Date.now() }));
    else localStorage.removeItem(SESS_KEY);
  } catch (e) {}
}
function readSession() {
  try { const s = JSON.parse(localStorage.getItem(SESS_KEY) || 'null'); return s && s.id ? s : null; } catch (e) { return null; }
}
function readSyncMark() {
  try { const s = JSON.parse(localStorage.getItem(SYNC_MARK_KEY) || 'null'); return s && s.id ? s : null; } catch (e) { return null; }
}
function writeSyncMark(id) {
  try {
    const g = garage.getState();
    localStorage.setItem(SYNC_MARK_KEY, JSON.stringify({ id, at: Number((g && g.updatedAt) || Date.now()) }));
  } catch (e) {}
}

// ---- cloud save operations ------------------------------------------------
function markDirty() {
  if (!auth || !synced) return;
  dirty = true;
  clearTimeout(pushTimer);
  pushTimer = setTimeout(pushNow, 650);
  notify();
}

export async function pushNow(immediate) {
  if (!auth || !synced) return;
  if (pushing) { pushAgain = true; return; }
  pushing = true;
  const myGen = gen;
  const id = auth.id;
  dirty = false;
  try {
    if (recordsDirty) {
      recordsDirty = false;
      let recs = { ...(hooks.getRecords() || {}), updatedAt: Date.now() };
      try {
        const r = await putWithEtag(`/users/${enc(id)}/records`, recs, etagRecords);
        if (r.etag) etagRecords = r.etag;
        lastSyncAt = Date.now();
      } catch (e) {
        if (isPrecondition(e)) {
          // merge the best of both (lap/total = smaller, score = larger, rank = smaller) instead of overwriting newer records
          const f = await getWithEtag(`/users/${enc(id)}/records`);
          etagRecords = f.etag || etagRecords;
          recs = { ...mergeRecords(recs, f.data && typeof f.data === 'object' ? f.data : null), updatedAt: Date.now() };
          const r2 = await putWithEtag(`/users/${enc(id)}/records`, recs, etagRecords);
          if (r2.etag) etagRecords = r2.etag;
          hooks.applyRecords && hooks.applyRecords(recs);
          lastSyncAt = Date.now();
        } else throw e;
      }
    }
    const g = garage.exportState();
    if (g) g.updatedAt = Date.now();
    try {
      const r = await putWithEtag(`/users/${enc(id)}/garage`, g, etagGarage);
      if (r.etag) etagGarage = r.etag;
      else await refreshEtag('garage');
      writeSyncMark(id);
      lastSyncAt = Date.now();
      lastError = '';
      if (status !== 'synced') status = 'synced';
    } catch (e) {
      if (isPrecondition(e)) {
        // another device/tab updated the save — never overwrite blindly
        const f = await getWithEtag(`/users/${enc(id)}/garage`);
        etagGarage = f.etag || null;
        const srv = f.data && typeof f.data === 'object' ? f.data : null;
        const srvStamp = srv ? (Number(srv.updatedAt) || 0) : 0;
        const mine = g ? (Number(g.updatedAt) || 0) : 0;
        if (!srv || Math.abs(srvStamp - mine) < 5) {
          const r2 = await putWithEtag(`/users/${enc(id)}/garage`, g, etagGarage);
          if (r2.etag) etagGarage = r2.etag;
          writeSyncMark(id);
          lastSyncAt = Date.now();
        } else if (srvStamp < mine) {
          const r2 = await putWithEtag(`/users/${enc(id)}/garage`, g, etagGarage);
          if (r2.etag) etagGarage = r2.etag;
          writeSyncMark(id);
          lastSyncAt = Date.now();
        } else {
          // server is newer -> adopt it
          if (myGen === gen && auth && auth.id === id) {
            applying = true;
            try { garage.importState(srv); } finally { applying = false; }
            hooks.onAdopt && hooks.onAdopt('garage');
          }
          lastSyncAt = Date.now();
        }
      } else throw e;
    }
    pushing = false;
    publishLeaderboard().catch(() => {});
    if (pushAgain || dirty || recordsDirty) { pushAgain = false; pushNow(); }
    notify();
  } catch (e) {
    pushing = false;
    dirty = true;
    lastError = String(e && e.message ? e.message : e);
    if (auth && auth.id === id) {
      status = 'offline';
      clearTimeout(pushTimer);
      pushTimer = setTimeout(() => pushNow(), 4000);
    }
    notify();
  }
}

function mergeRecords(a, b) {
  const out = {};
  for (const m of ['drift', 'f1', 'street']) {
    const x = a && a[m] && typeof a[m] === 'object' ? a[m] : null;
    const y = b && b[m] && typeof b[m] === 'object' ? b[m] : null;
    if (!x && !y) continue;
    const r = {};
    const min = (k) => { const vals = [x, y].map((o) => (o ? Number(o[k]) : NaN)).filter((v) => Number.isFinite(v) && v > 0); return vals.length ? Math.min(...vals) : undefined; };
    const max = (k) => { const vals = [x, y].map((o) => (o ? Number(o[k]) : NaN)).filter((v) => Number.isFinite(v)); return vals.length ? Math.max(...vals) : undefined; };
    const lap = min('lap'), total = min('total'), rank = min('rank'), score = max('score');
    if (lap !== undefined) r.lap = lap;
    if (total !== undefined) r.total = total;
    if (rank !== undefined) r.rank = rank;
    if (score !== undefined) r.score = score;
    out[m] = r;
  }
  return out;
}

// Publish a lightweight per-mode summary for the LIVE RANKING board (/racing/leaderboard/{mode}/{id}).
async function publishLeaderboard() {
  if (!auth || !auth.id) return;
  const idv = auth.id;
  try {
    const recs = (hooks.getRecords && hooks.getRecords()) || {};
    const nick = (auth && auth.nick) || idv;
    for (const m of ['drift', 'f1', 'street']) {
      const r = recs[m] && typeof recs[m] === 'object' ? recs[m] : null;
      if (!r) continue;
      const lap = Number(r.lap) || 0, score = Number(r.score) || 0, total = Number(r.total) || 0, rank = Number(r.rank) || 0;
      if (lap <= 0 && score <= 0) continue;
      await putRaw(`/leaderboard/${m}/${enc(idv)}`, { id: idv, nick, lap, total, rank, score, updatedAt: Date.now() });
    }
  } catch (e) {}
}

// Immediate save (purchase / equip / tune): push to the cloud right away instead of waiting for the debounce.
export function saveNow() {
  if (!auth || !synced) return Promise.resolve(getState());
  dirty = true;
  clearTimeout(pushTimer);
  return pushNow(true).then(() => getState()).catch(() => getState());
}

// Public leaderboard fetch (no auth): returns [{ id, nick, lap, total, rank, score, updatedAt }]
export async function listLeaderboard(mode) {
  if (!['drift', 'f1', 'street'].includes(mode)) return [];
  try {
    const r = await req(`/leaderboard/${mode}`, { timeout: 6000 });
    const data = r && r.data;
    if (!data || typeof data !== 'object') return [];
    return Object.values(data).filter((v) => v && typeof v === 'object');
  } catch (e) { return []; }
}

async function refreshEtag(which) {
  if (!auth) return;
  try {
    const f = await getWithEtag(`/users/${enc(auth.id)}/${which}`);
    if (which === 'garage' && f.etag) etagGarage = f.etag;
    if (which === 'records' && f.etag) etagRecords = f.etag;
  } catch (e) {}
}

export function pushRecords(recordsData) {
  if (!auth || !synced) return;
  recordsDirty = true;
  dirty = true;
  clearTimeout(pushTimer);
  pushTimer = setTimeout(pushNow, 400);
  notify();
}

function adoptServerData(garageMeta, recordsMeta) {
  applying = true;
  try {
    if (garageMeta && garageMeta.data && typeof garageMeta.data === 'object') {
      garage.importState(garageMeta.data);
    }
    if (recordsMeta && recordsMeta.data && typeof recordsMeta.data === 'object') {
      hooks.applyRecords(recordsMeta.data);
    }
  } finally { applying = false; }
}

function updateLocalGarageStamp(srv, localStamp) {
  // local is newer than the server copy: bump the local updatedAt so the conditional PUT wins cleanly
  try {
    const g = garage.getState();
    if (g) g.updatedAt = Math.max(localStamp, (Number(srv && srv.updatedAt) || 0) + 1, Date.now());
    return true;
  } catch (e) { return false; }
}

async function loadAndApply(id, rec, opts = {}) {
  const [gm, rm] = await Promise.all([
    getWithEtag(`/users/${enc(id)}/garage`),
    getWithEtag(`/users/${enc(id)}/records`),
  ]);
  const gdata = gm.data && typeof gm.data === 'object' ? gm.data : null;
  const rdata = rm.data && typeof rm.data === 'object' ? rm.data : null;
  etagGarage = gm.etag || null;
  etagRecords = rm.etag || null;
  const localStamp = (garage.getState() && Number(garage.getState().updatedAt)) || 0;
  const mark = readSyncMark();
  const srvStamp = gdata ? (Number(gdata.updatedAt) || 0) : 0;
  // v10.1: never let a stale cloud copy wipe local progress made while offline (e.g. a car bought offline).
  // If this device already synced this account and the local save changed afterwards, keep local and push it.
  const unsyncedLocal = !!(gdata && mark && mark.id === id && localStamp > (Number(mark.at) || 0) + 500 && localStamp > srvStamp);
  if (gdata && !unsyncedLocal) adoptServerData({ data: gdata }, { data: rdata });
  else if (rdata) adoptServerData(null, { data: rdata });
  setAuth({ id, nick: rec.nick || rec.id || id, created: rec.created || 0 });
  synced = true; dirty = false; recordsDirty = false;
  status = 'synced'; lastError = ''; lastSyncAt = Date.now();
  publishLeaderboard().catch(() => {});
  if (!gdata || unsyncedLocal) {
    // signup / first save / offline progress: push local state, adopting the current server etag first
    if (unsyncedLocal) {
      try {
        const f = await getWithEtag(`/users/${enc(id)}/garage`);
        etagGarage = f.etag || etagGarage;
        if (gdata && updateLocalGarageStamp(gdata, localStamp)) { /* keep local */ }
      } catch (e) {}
    }
    await pushNow();
  } else {
    writeSyncMark(id);
    notify();
  }
}

// ---- auth -----------------------------------------------------------------
export async function signup(idRaw, pw, nickRaw) {
  const id = normId(idRaw);
  if (!validId(id)) throw new Error('아이디는 영문 소문자·숫자·밑줄 3~16자로 정해 주세요.');
  if (!pw || String(pw).length < 4) throw new Error('비밀번호는 4자 이상이어야 해요.');
  const nick = String(nickRaw || '').trim().slice(0, 12) || id;
  let existing = null;
  try { existing = (await req(`/users/${enc(id)}`)).data; } catch (e) { throw new Error('서버에 연결할 수 없어요. 인터넷 연결을 확인해 주세요.'); }
  if (existing && existing.hash) throw new Error('이미 사용 중인 아이디예요. 다른 아이디를 쓰거나 로그인해 주세요.');
  const salt = newSalt();
  const hash = await hashPw(pw, salt);
  const now = Date.now();
  const g = garage.exportState(); if (g) g.updatedAt = now;
  const r = { ...(hooks.getRecords() || {}), updatedAt: now };
  const rec = { id, nick, salt, hash, created: now, updatedAt: now, garage: g, records: r };
  try {
    await req(`/users/${enc(id)}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: rec });
  } catch (e) {
    throw new Error('서버에 가입 정보를 저장하지 못했어요. 인터넷 연결을 확인해 주세요.');
  }
  gen += 1;
  const myGen = gen;
  try {
    const [gm, rm] = await Promise.all([getWithEtag(`/users/${enc(id)}/garage`), getWithEtag(`/users/${enc(id)}/records`)]);
    if (myGen !== gen) return getState();
    etagGarage = gm.etag || null; etagRecords = rm.etag || null;
  } catch (e) {}
  setAuth({ id, nick, created: now });
  synced = true; status = 'synced'; dirty = false; recordsDirty = false; lastError = ''; lastSyncAt = Date.now();
  writeSyncMark(id);
  notify();
  return getState();
}

export async function login(idRaw, pw) {
  const id = normId(idRaw);
  if (!validId(id)) throw new Error('아이디는 영문 소문자·숫자·밑줄 3~16자예요.');
  let rec = null;
  try { rec = (await req(`/users/${enc(id)}`)).data; } catch (e) { throw new Error('서버에 연결할 수 없어요. 인터넷 연결을 확인해 주세요.'); }
  if (!rec || !rec.hash) throw new Error('그 아이디를 찾을 수 없어요. 아이디를 확인하거나 회원가입해 주세요.');
  if (rec.banned) throw new Error('이용이 제한된 계정이에요. 운영자에게 문의해 주세요.');
  const hash = await hashPw(pw, rec.salt || '');
  if (hash !== rec.hash) throw new Error('비밀번호가 맞지 않아요.');
  gen += 1;
  const myGen = gen;
  status = 'syncing'; notify();
  try {
    await loadAndApply(id, rec);
  } catch (e) {
    status = 'error'; lastError = String(e.message || e); notify();
    throw new Error('서버에서 기록을 불러오지 못했어요. 잠시 후 다시 시도해 주세요.');
  }
  if (myGen !== gen) return getState();
  return getState();
}

export async function autoLogin() {
  const s = readSession();
  if (!s) return getState();
  status = 'syncing'; notify();
  try {
    const rec = (await req(`/users/${enc(s.id)}`)).data;
    if (!rec || !rec.hash) { setAuth(null); status = 'guest'; notify(); return getState(); }
    if (rec.banned) { setAuth(null); status = 'guest'; lastError = 'banned'; notify(); return getState(); }
    await loadAndApply(s.id, rec);
    return getState();
  } catch (e) {
    status = 'offline'; lastError = String(e.message || e); notify();
    return getState();
  }
}

export function logout() {
  if (auth && synced && dirty) { try { flush(); } catch (e) {} }
  gen += 1;
  clearTimeout(pushTimer);
  pushing = false; pushAgain = false; dirty = false; recordsDirty = false;
  etagGarage = null; etagRecords = null; synced = false; applying = true;
  // v15 ACCOUNT ISOLATION: wipe the previous account's entire local save (cars, CR, GEM, tuning, parts,
  // career stars, tutorial state, cosmetics, pass) so the next login / signup / guest NEVER inherits a single item.
  try {
    setAuth(null);
    try { localStorage.removeItem(SESS_KEY); localStorage.removeItem(SYNC_MARK_KEY); } catch (e) {}
    try { garage.resetAll(); } catch (e) {}
    try { hooks.applyRecords && hooks.applyRecords({}); } catch (e) {}
    try { hooks.onWipe && hooks.onWipe(); } catch (e) {}
  } finally { applying = false; }
  status = 'guest'; lastError = ''; lastSyncAt = 0;
  notify();
}

function flush() {
  if (!auth || !synced || !dirty) return;
  clearTimeout(pushTimer);
  try {
    const g = garage.exportState(); if (g) g.updatedAt = Date.now();
    const headers = { 'Content-Type': 'application/json' };
    if (etagGarage) headers['If-Match'] = etagGarage;
    fetch(url(`/users/${enc(auth.id)}/garage`), { method: 'PUT', headers, body: JSON.stringify(g), keepalive: true }).catch(() => {});
  } catch (e) {}
}

export function init(h) {
  hooks = { ...hooks, ...(h || {}) };
  garage.subscribe(() => { if (applying) return; markDirty(); });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flush(); });
  window.addEventListener('pagehide', flush);
  // keep server data fresh when returning to a long-hidden tab
  let hiddenAt = 0;
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') { hiddenAt = Date.now(); return; }
    if (!auth || !synced || document.hidden || dirty || pushing) return;
    if (!hiddenAt || Date.now() - hiddenAt < 30000) return;
    const id = auth.id;
    getWithEtag(`/users/${enc(id)}/garage`).then((f) => {
      if (!auth || auth.id !== id || dirty || pushing) return;
      if (f.etag) etagGarage = f.etag;
      const srv = f.data && typeof f.data === 'object' ? f.data : null;
      const mine = (garage.getState() && Number(garage.getState().updatedAt)) || 0;
      if (srv && (Number(srv.updatedAt) || 0) > mine + 1000) {
        applying = true;
        try { garage.importState(srv); } finally { applying = false; }
        hooks.onAdopt && hooks.onAdopt('garage');
      }
    }).catch(() => {});
  });
}
