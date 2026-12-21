// APEX RACING — distance-free friend rooms (Firebase RTDB REST, /racing/rooms/{CODE} only)
//   /racing/rooms/{CODE}         { code, mode, isPublic, hostId, createdAt, updatedAt, state, startAt, raceId, maxPlayers, players, live, results }
//   /racing/rooms/{CODE}/players/{pid}  { pid, name, carId, carName, look, joinedAt, lastSeen }
//   /racing/rooms/{CODE}/live/{pid}     { x, z, yaw, speed, steer, boost, drift, s, d, lap, finished, t }
//   /racing/rooms/{CODE}/results/{pid}  { pid, name, place, finishTime, carId, carName, at }
// No geolocation / distance limits: join with a 6-char code or from the open room list, from anywhere.
import * as garage from './garage.js?v=24';

const BASE = 'https://card-game-e5dc6-default-rtdb.firebaseio.com/racing';
const ROOM_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const COUNTDOWN_SEC = 0.85 + 5 * 0.5;   // 3.35s (5 start lights, same as solo)
const START_LEAD_MS = 2200;                     // network margin before the lights begin (covers poll + track build)
export const MULTI_INTRO_SEC = 5.0;             // v10: synced 5-second drone flyover intro before the lights
export const MAX_PLAYERS = 4;

const enc = encodeURIComponent;
const url = (path) => BASE + path + '.json';
let serverOffset = 0;
let clockSyncedAt = 0;
export function serverNow() { return Date.now() + serverOffset; }
// Align the local clock with Firebase's server time (RTDB {'.sv':'timestamp'} round-trip).
// Needed for a truly simultaneous 5-light countdown across devices with different clocks.
async function syncClock() {
  if (Date.now() - clockSyncedAt < 60000) return;
  try {
    const t0 = Date.now();
    const r = await req(`/_clock/${enc(pid)}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: { t: { '.sv': 'timestamp' } }, timeout: 4000 });
    const t1 = Date.now();
    const srv = r && typeof r === 'object' ? Number(r.t) : 0;
    if (srv > 0) {
      const off = srv + (t1 - t0) / 2 - t1;
      if (Math.abs(off) < 60000) { serverOffset = off; clockSyncedAt = t1; }
    }
  } catch (e) {}
}
export const SELECT_WINDOW_MS = 11000;            // v18: all players pick their owned car (auto-ready) during the host's start lead
export function countdownMs() { return START_LEAD_MS + SELECT_WINDOW_MS + MULTI_INTRO_SEC * 1000 + COUNTDOWN_SEC * 1000; }

let pid = null;
let roomCode = null;
let room = null;
let isHostFlag = false;
let status = 'idle';          // 'idle' | 'connecting' | 'lobby' | 'error'
let lastError = '';
let pollTimer = null, listTimer = null;
let pollDelay = 900;
let polling = false;
let raceIdSeen = 0;
let lastLiveSent = 0;
let lastSeenSent = 0;
let pollCount = 0;
let liveFails = 0;
let hooks = { onRoom: () => {}, onStart: () => {}, onClosed: () => {} };
const listeners = new Set();

export function subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); }
function notify() { const s = getState(); for (const fn of listeners) { try { fn(s); } catch (e) {} } }

function pidGen() {
  let p = null;
  try { p = localStorage.getItem('apex.pid.v1'); } catch (e) {}
  if (!p) {
    const a = new Uint8Array(8);
    if (window.crypto && window.crypto.getRandomValues) window.crypto.getRandomValues(a);
    else for (let i = 0; i < 8; i++) a[i] = Math.floor(Math.random() * 256);
    p = 'p' + Array.from(a, (b) => b.toString(16).padStart(2, '0')).join('');
    try { localStorage.setItem('apex.pid.v1', p); } catch (e) {}
  }
  return p;
}

export function getPid() { return pid; }
export function getCode() { return roomCode; }
export function getRoom() { return room; }
export function isHost() { return !!isHostFlag; }
export function getRacerName() {
  let n = '';
  try { n = localStorage.getItem('apex.racer.v1') || ''; } catch (e) {}
  return n || ('RACER' + pid.slice(-3).toUpperCase());
}
export function setRacerName(name) {
  const n = String(name || '').trim().slice(0, 12);
  if (!n) return getRacerName();
  try { localStorage.setItem('apex.racer.v1', n); } catch (e) {}
  return n;
}
export function getState() {
  return { status, code: roomCode, isHost: isHostFlag, room, error: lastError, pid, serverOffset };
}

async function req(path, opts = {}) {
  const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = setTimeout(() => { if (ctl) { try { ctl.abort(); } catch (e) {} } }, opts.timeout || 9000);
  try {
    const init = { method: opts.method || 'GET', cache: 'no-store', headers: opts.headers || {} };
    if (opts.body !== undefined) init.body = typeof opts.body === 'string' ? opts.body : JSON.stringify(opts.body);
    if (ctl) init.signal = ctl.signal;
    if (opts.keepalive) init.keepalive = true;
    const r = await fetch(url(path), init);
    clearTimeout(timer);
    // sync clock with the server's Date header
    try { const d = r.headers && r.headers.get('Date'); if (d) { const off = Date.parse(d) - Date.now(); if (Math.abs(off) < 60000) serverOffset = off; } } catch (e) {}
    const txt = await r.text();
    if (!r.ok) { const err = new Error('firebase ' + r.status + (txt ? ' ' + txt.slice(0, 100) : '')); err.status = r.status; throw err; }
    if (!txt) return null;
    try { return JSON.parse(txt); } catch (e) { return null; }
  } finally { clearTimeout(timer); }
}
const put = (path, body, keepalive) => req(path, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body, keepalive });
const patch = (path, body) => req(path, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body });
const del = (path, keepalive) => req(path, { method: 'DELETE', keepalive });

function genCode() {
  let s = '';
  for (let i = 0; i < 6; i++) s += ROOM_ALPHABET[Math.floor(Math.random() * ROOM_ALPHABET.length)];
  return s;
}
export function validCode(c) { return /^[A-Z2-9]{6}$/.test(c) && !/[O0I1]/.test(c); }
export function normCode(c) { return String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6); }

// v15 — LOBBY CAR SELECTOR: each player picks any owned car of the room's mode (synced to every peer)
let selectedCarId = null;
export const MODE_MAPS = {
  drift: ['touge', 'harbor', 'canyon', 'rain', 'metro', 'touge_pass', 'cherry', 'desert', 'racetrack'],
  street: ['rain', 'canyon', 'harbor', 'monaco', 'metro', 'touge_pass', 'city', 'desert', 'racetrack', 'cherry'],
  f1: ['apexgp', 'monaco', 'metro', 'rain', 'racetrack', 'city', 'desert'],
};
function pickCarForMode(mode) {
  const sel = selectedCarId ? garage.getCarDef(selectedCarId) : null;
  if (sel && garage.isOwned(sel.id) && sel.cat === mode) return sel;
  const ownedInMode = garage.CARS.filter((c) => c.cat === mode && garage.isOwned(c.id));
  if (ownedInMode.length) {
    ownedInMode.sort((a, b) => garage.getStats(b.id).pr - garage.getStats(a.id).pr);
    return ownedInMode[0];
  }
  const anyOwned = garage.CARS.filter((c) => garage.isOwned(c.id));
  if (anyOwned.length) return anyOwned[0];
  // brand-new account / guest with no owned car yet: lobby preview uses the starter (never grants it)
  return garage.getCarDef(garage.STARTER_ID) || garage.getEquippedDef(mode) || garage.CARS[0];
}
export function getSelectedCarId() { return selectedCarId; }
export function setSelectedCarId(id) {
  const def = id ? garage.getCarDef(id) : null;
  if (!def || !garage.isOwned(def.id)) return false;
  selectedCarId = def.id;
  return true;
}
export async function setRoomCar(carId) {
  const def = carId ? garage.getCarDef(carId) : null;
  if (!def || !garage.isOwned(def.id)) return false;
  if (room && room.mode && def.cat !== room.mode) return false;
  selectedCarId = def.id;
  if (!room || !roomCode) return true;
  const look = garage.getAppearance(def.id);
  try { await patch(`/rooms/${enc(roomCode)}`, { [`players/${pid}/carId`]: def.id, [`players/${pid}/carName`]: def.name, [`players/${pid}/look`]: look, updatedAt: Date.now() }); } catch (e) {}
  if (room.players && room.players[pid]) room.players[pid] = { ...room.players[pid], carId: def.id, carName: def.name, look };
  notify();
  return true;
}
export function myCarDef(mode) { return pickCarForMode(mode); }
export function getLobbyMapId() { return room && room.trackId ? room.trackId : null; }

function myPlayer(mode, now) {
  const def = pickCarForMode(mode);
  const look = def ? garage.getAppearance(def.id) : null;
  return { pid, name: getRacerName(), carId: def ? def.id : null, carName: def ? def.name : '', look, joinedAt: now, lastSeen: now };
}

export function init(h) {
  hooks = { ...hooks, ...(h || {}) };
  pid = pidGen();
  window.addEventListener('pagehide', () => { if (roomCode) { try { leaveRoom({ keepalive: true, silent: true }); } catch (e) {} } });
}

function stopPolling() {
  if (pollTimer) { clearTimeout(pollTimer); pollTimer = null; }
  polling = false;
}

function schedulePoll(delay) {
  pollDelay = delay;
  if (pollTimer) clearTimeout(pollTimer);
  pollTimer = setTimeout(() => { pollTimer = null; poll(); }, delay);
}

async function poll() {
  if (!roomCode || polling) return;
  polling = true;
  const code = roomCode;
  try {
    const data = await req(`/rooms/${enc(code)}`);
    polling = false;
    if (code !== roomCode) return;
    if (!data || typeof data !== 'object') {
      handleClosed('방이 닫혔어요.');
      return;
    }
    room = data;
    roomCode = data.code || code;
    isHostFlag = data.hostId === pid;
    if (data.state === 'countdown' || data.state === 'racing') {
      schedulePoll(90);
    } else {
      schedulePoll(600);
    }
    // presence heartbeat
    const now = Date.now();
    pollCount++;
    if (now - lastSeenSent > 4000) {
      lastSeenSent = now;
      try { await patch(`/rooms/${enc(code)}`, isHostFlag ? { updatedAt: now, [`players/${pid}/lastSeen`]: now } : { [`players/${pid}/lastSeen`]: now }); } catch (e) {}
      if (code !== roomCode) return;
    }
    hooks.onRoom(room);
    notify();
    const rid = Number(data.raceId) || 0;
    if ((data.state === 'countdown' || data.state === 'racing') && rid !== raceIdSeen) {
      raceIdSeen = rid;
      hooks.onStart(room);
    } else if (data.state === 'lobby') {
      raceIdSeen = 0;
    }
  } catch (e) {
    polling = false;
    if (code !== roomCode) return;
    lastError = String(e && e.message ? e.message : e);
    notify();
    schedulePoll(1500);
  }
}

function handleClosed(reason) {
  stopPolling();
  roomCode = null; room = null; isHostFlag = false; status = 'idle'; lastError = reason || '';
  hooks.onClosed(reason || '방이 닫혔어요.');
  notify();
}

export async function listRooms() {
  let all = null;
  try { all = await req('/rooms'); } catch (e) { throw new Error('열린 방 목록을 불러오지 못했어요. 인터넷 연결을 확인해 주세요.'); }
  const out = [];
  const now = Date.now();
  if (all && typeof all === 'object') {
    for (const [code, r] of Object.entries(all)) {
      if (!r || typeof r !== 'object') continue;
      if (r.state !== 'lobby') continue;
      if (r.isPublic === false) continue;
      const players = r.players && typeof r.players === 'object' ? Object.values(r.players) : [];
      const active = players.filter((p) => p && p.pid && (!p.lastSeen || now - p.lastSeen < 3 * 60000));
      if (active.length >= MAX_PLAYERS) continue;
      if (r.updatedAt && now - r.updatedAt > 20 * 60000) continue;
      const hostP = active.find((p) => p.pid === r.hostId) || active[0];
      out.push({
        code: r.code || code, mode: r.mode || 'drift', isPublic: r.isPublic !== false,
        hostName: hostP ? hostP.name : '—', count: active.length, maxPlayers: r.maxPlayers || MAX_PLAYERS,
        names: active.map((p) => p.name), updatedAt: r.updatedAt || 0, createdAt: r.createdAt || 0,
        isMine: r.hostId === pid,
      });
    }
  }
  out.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  return out;
}

export function startRoomListPoll(fn, ms = 2500) {
  stopRoomListPoll();
  const run = async () => {
    try { const list = await listRooms(); fn(list, null); } catch (e) { fn(null, e); }
  };
  run();
  listTimer = setInterval(run, ms);
}
export function stopRoomListPoll() { if (listTimer) { clearInterval(listTimer); listTimer = null; } }

export async function createRoom(mode, isPublic) {
  if (!['drift', 'f1', 'street'].includes(mode)) throw new Error('모드를 선택해 주세요.');
  lastError = '';
  await syncClock();
  let code = null;
  for (let i = 0; i < 6; i++) {
    const c = genCode();
    let existing = null;
    try { existing = await req(`/rooms/${enc(c)}`); } catch (e) { throw new Error('서버에 연결할 수 없어요. 인터넷 연결을 확인해 주세요.'); }
    if (!existing) { code = c; break; }
  }
  if (!code) throw new Error('방 코드를 만들지 못했어요. 다시 시도해 주세요.');
  const now = Date.now();
  const me = myPlayer(mode, now);
  const rec = {
    code, mode, isPublic: !!isPublic, hostId: pid, createdAt: now, updatedAt: now,
    state: 'lobby', startAt: 0, raceId: 0, maxPlayers: MAX_PLAYERS, trackId: null,
    players: { [pid]: me }, live: null, results: null,
  };
  await put(`/rooms/${enc(code)}`, rec);
  resetSession();
  roomCode = code; room = rec; isHostFlag = true; status = 'lobby';
  raceIdSeen = 0;
  lastSeenSent = 0;
  schedulePoll(500);
  notify();
  return rec;
}

export async function joinRoom(codeRaw) {
  const code = normCode(codeRaw);
  if (!validCode(code)) throw new Error('방 코드는 숫자·영문 6자리예요.');
  await syncClock();
  const data = await req(`/rooms/${enc(code)}`).catch(() => { throw new Error('서버에 연결할 수 없어요. 인터넷 연결을 확인해 주세요.'); });
  if (!data || typeof data !== 'object') throw new Error('그 코드의 방을 찾을 수 없어요. 코드를 확인해 주세요.');
  if (data.state !== 'lobby') throw new Error('이미 레이스가 진행 중인 방이에요. 로비로 돌아오면 다시 입장할 수 있어요.');
  const players = data.players && typeof data.players === 'object' ? data.players : {};
  const others = Object.values(players).filter((p) => p && p.pid !== pid);
  if (others.length >= (data.maxPlayers || MAX_PLAYERS)) throw new Error('방이 가득 찼어요 (최대 4명).');
  const now = Date.now();
  const me = myPlayer(data.mode, now);
  await patch(`/rooms/${enc(code)}`, { [`players/${pid}`]: me, updatedAt: now });
  resetSession();
  roomCode = code; room = { ...data, players: { ...players, [pid]: me } }; isHostFlag = data.hostId === pid; status = 'lobby';
  raceIdSeen = 0; lastSeenSent = 0;
  schedulePoll(300);
  notify();
  return room;
}

function resetSession() {
  stopPolling();
  roomCode = null; room = null; isHostFlag = false; lastError = '';
  raceIdSeen = 0; lastSeenSent = 0; lastLiveSent = 0; liveFails = 0;
}

export async function startRace() {
  if (!roomCode || !room) throw new Error('방이 없어요.');
  if (!isHostFlag) throw new Error('방장만 레이스를 시작할 수 있어요.');
  // v20 (#22475) — SOLO-START GUARD: never launch a multiplayer race with fewer than 2 real players
  const active = room.players && typeof room.players === 'object' ? Object.values(room.players).filter((p) => p && p.pid) : [];
  if (active.length < 2) throw new Error('상대 대기 중 · 최소 2명이 필요해요.');
  await syncClock();
  const now = serverNow();
  const startAt = now + countdownMs();
  const raceId = (Number(room.raceId) || 0) + 1;
  // v15 — RANDOM MAP ROULETTE: the host rolls a track from the mode's map pool and syncs it to all members
  const pool = MODE_MAPS[room.mode] || MODE_MAPS.street;
  let trackId = pool[Math.floor(Math.random() * pool.length)];
  if (pool.length > 1 && trackId === room.trackId) trackId = pool[(pool.indexOf(trackId) + 1 + Math.floor(Math.random() * (pool.length - 1))) % pool.length];
  await patch(`/rooms/${enc(roomCode)}`, { state: 'countdown', startAt, raceId, trackId, results: null, live: null, updatedAt: Date.now() });
  // reflect immediately for the host; the poll will confirm
  room = { ...room, state: 'countdown', startAt, raceId, trackId, results: null, live: null };
  raceIdSeen = raceId;
  notify();
  hooks.onStart(room);
  schedulePoll(130);
  return room;
}

// v14 — compact quantized live state (~70% smaller RTDB payloads, adaptive 70–110ms send rate)
// q = [x*10, z*10, yaw*1000, speed*10, steer*100], f = boost|drift<<1|finished<<2, s/d = *10
function packLive(p) {
  return {
    q: [Math.round((Number(p.x) || 0) * 10), Math.round((Number(p.z) || 0) * 10), Math.round((Number(p.yaw) || 0) * 1000), Math.round((Number(p.speed) || 0) * 10), Math.round((Number(p.steer) || 0) * 100)],
    f: (p.boost ? 1 : 0) | (p.drift ? 2 : 0) | (p.finished ? 4 : 0),
    s: Math.round((Number(p.s) || 0) * 10), d: Math.round((Number(p.d) || 0) * 10),
    t: Date.now(),
  };
}
export async function publishLive(payload) {
  if (!roomCode) return;
  const now = Date.now();
  const minGap = liveFails > 0 ? 120 : 70;
  if (now - lastLiveSent < minGap) return;
  lastLiveSent = now;
  try {
    await put(`/rooms/${enc(roomCode)}/live/${pid}`, { ...packLive(payload), pid, t: now });
    liveFails = 0;
  } catch (e) { liveFails++; }
}

const wait = (ms) => new Promise((res) => setTimeout(res, ms));

export async function reportFinish(entry) {
  if (!roomCode) return null;
  const code = roomCode;
  const at = serverNow();   // server-synced finish timestamp — deterministic order even when finishes are near-simultaneous
  const rec = { pid, place: 1, name: entry.name || getRacerName(), finishTime: entry.finishTime || 0, carId: entry.carId || null, carName: entry.carName || '', at };
  try { await put(`/rooms/${enc(code)}/results/${pid}`, rec); } catch (e) {}
  let place = 1;
  // settle & normalise: order all finishers by (server finish time, pid) and patch places so every client agrees
  let allDone = false;
  for (let attempt = 0; attempt < 4; attempt++) {
    await wait(attempt === 0 ? 220 : 380);
    if (code !== roomCode) break;
    let cur = null;
    try { cur = await req(`/rooms/${enc(code)}/results`); } catch (e) {}
    const list = cur && typeof cur === 'object' ? Object.entries(cur).map(([k, v]) => ({ ...(v || {}), pid: (v && v.pid) || k })).filter((x) => x.pid) : [];
    if (!list.some((x) => x.pid === pid)) list.push({ ...rec });
    list.sort((a, b) => (Number(a.at) || 0) - (Number(b.at) || 0) || String(a.pid).localeCompare(String(b.pid)));
    let changed = false;
    for (let i = 0; i < list.length; i++) {
      const want = i + 1;
      if (Number(list[i].place) !== want) {
        changed = true;
        try { await patch(`/rooms/${enc(code)}/results/${list[i].pid}`, { place: want }); } catch (e) {}
        if (list[i].pid === pid) rec.place = want;
      }
      if (list[i].pid === pid) place = want;
    }
    // If everyone has now finished, mark the room as finished
    try {
      const data = await req(`/rooms/${enc(code)}`);
      if (data && data.players) {
        const total = Object.keys(data.players).length;
        const done = data.results ? Object.keys(data.results).length : 0;
        if (done >= total && data.state !== 'finished') await patch(`/rooms/${enc(code)}`, { state: 'finished', updatedAt: Date.now() });
        allDone = done >= total;
      }
    } catch (e) {}
    if (!changed && attempt >= 1) break;
    if (!changed && list.length >= 1 && attempt >= 1 && allDone) break;
  }
  rec.place = place;
  return rec;
}

export async function returnToLobby() {
  if (!roomCode) return;
  try { await patch(`/rooms/${enc(roomCode)}`, { state: 'lobby', startAt: 0, results: null, live: null, updatedAt: Date.now() }); } catch (e) {}
  if (room) { room = { ...room, state: 'lobby', startAt: 0, results: null, live: null }; }
  raceIdSeen = 0;
  status = 'lobby';
  schedulePoll(300);
  notify();
}

export async function leaveRoom(opts = {}) {
  const code = roomCode;
  if (!code) return;
  const oldRoom = room;
  const oldPid = pid;
  resetSession();
  status = 'idle';
  notify();
  try {
    if (opts.keepalive) { del(`/rooms/${enc(code)}/players/${oldPid}`, true); del(`/rooms/${enc(code)}/live/${oldPid}`, true); return; }
    del(`/_clock/${enc(oldPid)}`).catch(() => {});
    await del(`/rooms/${enc(code)}/players/${oldPid}`);
    await del(`/rooms/${enc(code)}/live/${oldPid}`);
    const data = await req(`/rooms/${enc(code)}`);
    if (!data) return;
    const remaining = data.players && typeof data.players === 'object' ? Object.entries(data.players).filter(([k]) => k !== oldPid) : [];
    if (!remaining.length) {
      await del(`/rooms/${enc(code)}`);
    } else if (data.hostId === oldPid) {
      await patch(`/rooms/${enc(code)}`, { hostId: remaining[0][0], updatedAt: Date.now() });
    } else if (data.state === 'countdown' || data.state === 'racing') {
      // someone left mid-race — fine, others keep racing
    }
  } catch (e) {}
}

export function getDebug() {
  return {
    pid, code: roomCode, status, isHost: isHostFlag, error: lastError,
    state: room ? room.state : null, mode: room ? room.mode : null, isPublic: room ? room.isPublic : null,
    hostId: room ? room.hostId : null, startAt: room ? room.startAt : 0, raceId: room ? room.raceId : 0, trackId: room ? room.trackId : null, selectedCarId,
    serverOffset, countdownMs: countdownMs(),
    players: room && room.players ? Object.values(room.players).map((p) => ({ pid: p.pid, name: p.name, carId: p.carId, carName: p.carName, tier: p.look ? p.look.tier : 0, isHost: p.pid === room.hostId, me: p.pid === pid })) : [],
    live: room && room.live ? Object.fromEntries(Object.entries(room.live).map(([k, v]) => [k, { x: v.x, z: v.z, s: v.s, d: v.d, speed: v.speed, fin: !!v.finished, t: v.t }])) : {},
    results: room && room.results ? room.results : null,
    liveFails, room,
  };
}
