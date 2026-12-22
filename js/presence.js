// APEX RACING v11 — Live online players presence + friend add + direct race invites (Firebase RTDB REST, /racing/)
//   /racing/presence/{pid}  { pid, uid, nick, title, mode, carId, at }     (heartbeat every 12 s; removed on pagehide)
//   /racing/invites/{pid}   { from, fromNick, code, mode, at }             (direct friend-room invite toast/accept)
// REST cannot register Firebase onDisconnect(), so presence uses a 35-second TTL heartbeat + keepalive DELETE on pagehide.
import * as garage from './garage.js?v=25';
import * as cloud from './cloud.js?v=25';

const BASE = 'https://card-game-e5dc6-default-rtdb.firebaseio.com/racing';
const enc = encodeURIComponent;
const url = (p) => BASE + p + '.json';
const FRIENDS_KEY = 'apex.friends.v1';
const TTL = 35000;
const HEARTBEAT_MS = 11000;

let pid = null, hooks = {};
let heartbeatTimer = null, pollTimer = null, friendReqTimer = null;
let lastReqCount = -1;
let onlineCache = [], lastCountCb = -1, lastMyInviteAt = 0, started = false;
let myRoomCode = null, myRoomMode = null;

function myPid() {
  if (pid) return pid;
  try { pid = localStorage.getItem('apex.pid.v1'); } catch (e) {}
  if (!pid) {
    const a = new Uint8Array(8);
    if (window.crypto && window.crypto.getRandomValues) window.crypto.getRandomValues(a);
    else for (let i = 0; i < 8; i++) a[i] = Math.floor(Math.random() * 256);
    pid = 'p' + Array.from(a, (b) => b.toString(16).padStart(2, '0')).join('');
    try { localStorage.setItem('apex.pid.v1', pid); } catch (e) {}
  }
  return pid;
}

async function req(path, opts = {}) {
  try {
    const init = { method: opts.method || 'GET', cache: 'no-store', headers: opts.headers || {} };
    if (opts.body !== undefined) init.body = typeof opts.body === 'string' ? opts.body : JSON.stringify(opts.body);
    if (opts.keepalive) init.keepalive = true;
    const r = await fetch(url(path), init);
    if (!r.ok) return null;
    const txt = await r.text();
    if (!txt) return null;
    try { return JSON.parse(txt); } catch (e) { return null; }
  } catch (e) { return null; }
}
const put = (path, body, keepalive) => req(path, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body, keepalive });
const del = (path, keepalive) => req(path, { method: 'DELETE', keepalive });

// ---- friends list (local) ----
// ============================================================================
// v20 (#22451) — CLOUD FRIENDS: /racing/friends/{uid} & /racing/friendRequests/{uid}
//   /racing/friends/{uid}/{friendId}            { id, nick, at }
//   /racing/friendRequests/{targetUid}/{fromId} { from, fromNick, at }
// Guests (not logged in) keep using the local device friends list above.
// ============================================================================
function myUid() { try { return cloud.getId() || null; } catch (e) { return null; } }
export function myCloudId() { return myUid(); }
export async function fetchFriendRequests() {
  const uid = myUid(); if (!uid) return [];
  const d = await req(`/friendRequests/${enc(uid)}`);
  if (!d || typeof d !== 'object') return [];
  return Object.values(d).filter((v) => v && v.from).sort((a, b) => (Number(b.at) || 0) - (Number(a.at) || 0));
}
export async function fetchCloudFriends() {
  const uid = myUid(); if (!uid) return [];
  const d = await req(`/friends/${enc(uid)}`);
  if (!d || typeof d !== 'object') return [];
  return Object.values(d).filter((v) => v && v.id);
}
export async function searchUsers(q) {
  const query = String(q || '').trim().replace(/^@+/, '').toLowerCase();
  if (!query) return [];
  const all = await req('/users');
  if (!all || typeof all !== 'object') return [];
  const me = myUid();
  const out = [];
  for (const [id, u] of Object.entries(all)) {
    if (!u || typeof u !== 'object' || !u.hash) continue;
    const uid = String(u.id || id); const nick = String(u.nick || uid);
    if (me && uid === me) continue;
    if (uid.toLowerCase().includes(query) || nick.toLowerCase().includes(query)) out.push({ id: uid, nick });
  }
  out.sort((a, b) => (a.id.toLowerCase() === query ? -1 : 0) - (b.id.toLowerCase() === query ? -1 : 0) || a.nick.localeCompare(b.nick));
  return out.slice(0, 24);
}
export async function acceptFriendRequest(fromId, fromNick) {
  const uid = myUid(); if (!uid || !fromId) return false;
  const meNick = cloud.getNick() || uid;
  await put(`/friends/${enc(uid)}/${enc(fromId)}`, { id: fromId, nick: fromNick || fromId, at: Date.now() });
  await put(`/friends/${enc(fromId)}/${enc(uid)}`, { id: uid, nick: meNick, at: Date.now() });
  await del(`/friendRequests/${enc(uid)}/${enc(fromId)}`);
  return true;
}
export async function declineFriendRequest(fromId) {
  const uid = myUid(); if (!uid || !fromId) return false;
  await del(`/friendRequests/${enc(uid)}/${enc(fromId)}`);
  return true;
}
export async function sendFriendRequest(targetId) {
  const uid = myUid(); if (!uid) return { ok: false, error: 'login' };
  if (!targetId || targetId === uid) return { ok: false, error: 'self' };
  const reqs = await fetchFriendRequests();
  if (reqs.some((r) => r.from === targetId)) { await acceptFriendRequest(targetId, (reqs.find((r) => r.from === targetId) || {}).fromNick || targetId); return { ok: true, accepted: true }; }
  await put(`/friendRequests/${enc(targetId)}/${enc(uid)}`, { from: uid, fromNick: cloud.getNick() || uid, at: Date.now() });
  return { ok: true };
}
export async function removeCloudFriend(fid) {
  const uid = myUid(); if (!uid || !fid) return false;
  await del(`/friends/${enc(uid)}/${enc(fid)}`);
  try { await del(`/friends/${enc(fid)}/${enc(uid)}`); } catch (e) {}
  return true;
}

export function getFriends() {
  try { return JSON.parse(localStorage.getItem(FRIENDS_KEY) || '[]') || []; } catch (e) { return []; }
}
function saveFriends(list) { try { localStorage.setItem(FRIENDS_KEY, JSON.stringify(list)); } catch (e) {} }
export function isFriend(fpid) { return getFriends().some((f) => f.pid === fpid); }
export function addFriend(p) {
  if (!p || !p.pid || p.pid === myPid()) return false;
  const list = getFriends();
  if (list.some((f) => f.pid === p.pid)) return false;
  list.push({ pid: p.pid, nick: p.nick || 'RACER', id: p.uid || null, at: Date.now() });
  saveFriends(list);
  return true;
}
export function removeFriend(fpid) { saveFriends(getFriends().filter((f) => f.pid !== fpid)); }

// ---- presence ----
export function setRoomInfo(code, mode) { myRoomCode = code || null; myRoomMode = mode || null; }

export async function beat() {
  const me = myPid();
  const def = garage.getShowcaseDef();
  const cs = garage.getEquippedCosmetics ? garage.getEquippedCosmetics() : {};
  const payload = {
    pid: me, uid: cloud.getId() || null, nick: cloud.getNick() || (typeof window !== 'undefined' && window.__apex && window.__apex.racerName ? window.__apex.racerName() : null) || 'GUEST',
    title: cs.title || null, mode: (def && def.cat) || 'street', carId: def ? def.id : null, carName: def ? def.name : '', at: Date.now(),
    racing: !!(typeof window !== 'undefined' && window.__apex && window.__apex.screen && window.__apex.screen() === 'race'),
  };
  await put(`/presence/${enc(me)}`, payload, false);
  return payload;
}

export async function fetchOnline() {
  const all = await req('/presence');
  const now = Date.now();
  const list = [];
  const me = myPid();
  if (all && typeof all === 'object') {
    for (const [k, v] of Object.entries(all)) {
      if (!v || typeof v !== 'object') continue;
      if (!v.at || now - Number(v.at) > TTL) continue;
      list.push({ pid: v.pid || k, uid: v.uid || null, nick: v.nick || 'RACER', title: v.title || null, mode: v.mode || 'street', carId: v.carId || null, carName: v.carName || '', at: Number(v.at) || 0, racing: !!v.racing, me: (v.pid || k) === me });
    }
  }
  list.sort((a, b) => (b.me ? 1 : 0) - (a.me ? 1 : 0) || (b.at - a.at));
  onlineCache = list;
  const count = list.length;
  if (count !== lastCountCb) { lastCountCb = count; if (hooks.onCount) { try { hooks.onCount(count, list); } catch (e) {} } }
  return list;
}

// ---- direct race invites ----
export async function sendInvite(targetPid, code, mode) {
  if (!targetPid || !code) return false;
  const me = myPid();
  const inv = {
    from: me, fromNick: cloud.getNick() || 'RACER', code: String(code).toUpperCase(), mode: mode || 'street', at: Date.now(),
  };
  await put(`/invites/${enc(targetPid)}`, inv, false);
  return true;
}
export async function clearInvite() { await del(`/invites/${enc(myPid())}`); }

async function pollInvites() {
  if (document.hidden) return;
  const inv = await req(`/invites/${enc(myPid())}`);
  if (!inv || typeof inv !== 'object' || !inv.code) return;
  if ((Number(inv.at) || 0) <= lastMyInviteAt) return;
  lastMyInviteAt = Number(inv.at) || Date.now();
  if (hooks.onInvite) { try { hooks.onInvite(inv); } catch (e) {} }
}

export function init(h = {}) {
  hooks = { ...(h || {}) };
  if (started) return;
  started = true;
  myPid();
  try { lastMyInviteAt = Number(localStorage.getItem('apex.invite.seen') || 0) || 0; } catch (e) {}
  beat();
  fetchOnline();
  heartbeatTimer = setInterval(() => { if (!document.hidden) { beat(); fetchOnline(); } }, HEARTBEAT_MS);
  pollTimer = setInterval(pollInvites, 7000);
  pollFriendRequests();
  friendReqTimer = setInterval(() => { if (!document.hidden) pollFriendRequests(); }, 13000);
  window.addEventListener('pagehide', () => { try { del(`/presence/${enc(myPid())}`, true); } catch (e) {} });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { beat(); fetchOnline(); pollInvites(); } });
}

export async function pollFriendRequests() {
  const uid = myUid(); if (!uid) { if (lastReqCount !== 0) { lastReqCount = 0; if (hooks.onFriendRequests) { try { hooks.onFriendRequests(0, []); } catch (e) {} } } return []; }
  const list = await fetchFriendRequests();
  const n = list.length;
  if (n !== lastReqCount) { lastReqCount = n; if (hooks.onFriendRequests) { try { hooks.onFriendRequests(n, list); } catch (e) {} } }
  return list;
}
export function markInviteSeen(at) { lastMyInviteAt = at; try { localStorage.setItem('apex.invite.seen', String(at)); } catch (e) {} }
export function getOnline() { return onlineCache.slice(); }
export function getDebug() { return { pid: pid || myPid(), online: onlineCache.length, friends: getFriends().length, pendingRequests: Math.max(0, lastReqCount), heartbeat: !!heartbeatTimer, poll: !!pollTimer, friendReqTimer: !!friendReqTimer, myRoomCode }; }
