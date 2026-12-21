// APEX RACING v9 — optional APEX PAD smartphone controller (QR pairing, WebRTC P2P ultra-low-latency + Firebase relay fallback)
//   Host (iPad / monitor): "📱 스마트폰 패드" button -> 4-digit pairing code + scannable QR (offline js/qr.js)
//   Phone (?pad=1&room=XXXX): full-screen landscape wireless wheel — gyro / touch steering, metallic BRAKE pedal, DRIFT, BOOST
//   Transport: 1) WebRTC DataChannel (ordered:false, maxRetransmits:0) via /racing/pads/{code} signaling
//              2) automatic fallback after ~4s: Firebase REST /racing/pads/{code}/input
// 100% optional — the game keeps working with touch / keyboard when no pad is connected.
import { drawQR } from './qr.js?v=22';

const BASE = 'https://card-game-e5dc6-default-rtdb.firebaseio.com/racing';
const enc = encodeURIComponent;
const url = (p) => BASE + p + '.json';
const ICE = [{ urls: 'stun:stun.l.google.com:19302' }];
const PAD_FALLBACK_MS = 4000;

const $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
// haptics: only after a real user gesture (avoids console noise / iOS no-op)
let hadGesture = false;
function vibe(ms) {
  try { if (hadGesture && navigator.vibrate) navigator.vibrate(ms); } catch (e) {}
}

async function req(path, opts = {}) {
  const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = setTimeout(() => { if (ctl) { try { ctl.abort(); } catch (e) {} } }, opts.timeout || 8000);
  try {
    const init = { method: opts.method || 'GET', cache: 'no-store', headers: opts.headers || {} };
    if (opts.body !== undefined) init.body = typeof opts.body === 'string' ? opts.body : JSON.stringify(opts.body);
    if (ctl) init.signal = ctl.signal;
    if (opts.keepalive) init.keepalive = true;
    const r = await fetch(url(path), init);
    clearTimeout(timer);
    const txt = await r.text();
    if (!r.ok) throw new Error('fb ' + r.status);
    if (!txt) return null;
    try { return JSON.parse(txt); } catch (e) { return null; }
  } finally { clearTimeout(timer); }
}
const put = (p, body, keepalive) => req(p, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body, keepalive });
const patch = (p, body, keepalive) => req(p, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body, keepalive });
const del = (p, keepalive) => req(p, { method: 'DELETE', keepalive });

export function isPadMode() {
  try { return new URLSearchParams(location.search).get('pad') === '1'; } catch (e) { return false; }
}

// ===========================================================================
// HOST (monitor / iPad)
// ===========================================================================
let hooks = { onToast: () => {} };
let host = null;
let connected = false;
let transport = 'none';
let lastInputAt = 0;
let modalOpen = false;
const hostInput = { steer: 0, brake: false, drift: false, boost: false, boostTap: false, driftTap: false, msgs: 0, lastMsgAt: 0 };

export function initHost(h) {
  hooks = { ...hooks, ...(h || {}) };
  const modal = $('padModal');
  if (modal) modal.addEventListener('click', (e) => { if (e.target === modal) closeHostModal(); });
  const closeBtn = $('padClose'); if (closeBtn) closeBtn.addEventListener('click', () => closeHostModal());
  const dis = $('padDisconnect'); if (dis) dis.addEventListener('click', () => { disconnectHost(); });
  const nb = $('padNewBtn'); if (nb) nb.addEventListener('click', () => { startHostSession(); });
  const again = $('padRegenerate'); if (again) again.addEventListener('click', () => { startHostSession(); });
  window.addEventListener('pagehide', () => { if (host) cleanupHost(true); });
  window.addEventListener('pointerdown', () => { hadGesture = true; }, true);
  window.addEventListener('keydown', () => { hadGesture = true; }, true);
}

export function openHostModal() {
  modalOpen = true;
  const m = $('padModal'); if (m) m.classList.remove('hidden');
  if (!host) startHostSession(); else renderHostModal();
}
export function closeHostModal() {
  modalOpen = false;
  const m = $('padModal'); if (m) m.classList.add('hidden');
  // waiting & not connected -> close the pairing room; a live connection stays up while the modal is closed
  if (host && !connected) cleanupHost(true);
}
export function isHostModalOpen() { return modalOpen; }

function randCode() { return String(Math.floor(1000 + Math.random() * 9000)); }
function padUrl(code) {
  return `${location.origin}${location.pathname}?pad=1&room=${code}`;
}

function renderHostModal() {
  const st = $('padStatus'), codeEl = $('padCode'), linkEl = $('padLink'), qrEl = $('padQr');
  const dis = $('padDisconnect'), nb = $('padNewBtn'), waitEl = $('padWaitWrap'), gen = $('padRegenerate');
  if (!host) {
    if (st) { st.textContent = '연결 해제됨'; st.className = 'pad-status-badge idle'; }
    if (codeEl) codeEl.textContent = '----';
    if (linkEl) linkEl.textContent = '';
    if (qrEl) { const c = qrEl.getContext('2d'); c.clearRect(0, 0, qrEl.width, qrEl.height); }
    if (dis) dis.classList.add('hidden');
    if (nb) nb.classList.remove('hidden');
    if (gen) gen.classList.add('hidden');
    if (waitEl) waitEl.classList.add('hidden');
    return;
  }
  if (codeEl) codeEl.textContent = host.code;
  if (linkEl) linkEl.textContent = host.padUrl;
  if (qrEl && host.qrDrawn !== host.code) {
    try { drawQR(qrEl, host.padUrl, { size: 216, quiet: 4 }); host.qrDrawn = host.code; } catch (e) {}
  }
  if (st) {
    if (connected) { st.textContent = transport === 'webrtc' ? 'PAD 연결됨 · P2P' : 'PAD 연결됨 · 릴레이'; st.className = 'pad-status-badge on'; }
    else { st.textContent = 'PAD 연결 대기 중…'; st.className = 'pad-status-badge wait'; }
  }
  if (dis) dis.classList.toggle('hidden', !connected);
  if (nb) nb.classList.add('hidden');
  if (gen) gen.classList.toggle('hidden', connected);
  if (waitEl) waitEl.classList.toggle('hidden', connected);
}

function setHostInput(msg) {
  if (!msg || typeof msg !== 'object') return;
  hostInput.steer = clamp(Number(msg.s) || 0, -1, 1);
  hostInput.brake = !!msg.b;
  hostInput.drift = !!msg.d;
  hostInput.boost = !!msg.f;
  if (msg.bt) hostInput.boostTap = true;     // v14 explicit one-tap latch events (immune to dropped hold frames)
  if (msg.dt) hostInput.driftTap = true;
  hostInput.msgs++; hostInput.lastMsgAt = performance.now();
  lastInputAt = performance.now();
  if (!connected) onPadConnected('webrtc');
}

function onPadConnected(mode) {
  const was = connected;
  connected = true; transport = mode;
  lastInputAt = performance.now();
  renderHostModal();
  if (!was) {
    hooks.onToast(`<b>APEX PAD</b> 연결됨! ${mode === 'webrtc' ? 'P2P 초저지연 직결' : 'Firebase 릴레이'}`);
    vibe(24);
  }
}

function onPadLost() {
  connected = false; transport = 'none';
  hostInput.steer = 0; hostInput.brake = false; hostInput.drift = false; hostInput.boost = false;
  renderHostModal();
}

function stopTimers(h) {
  if (!h) return;
  for (const k of ['signalTimer', 'relayTimer', 'fallbackTimer', 'iceTimer']) {
    if (h[k]) { clearTimeout(h[k]); clearInterval(h[k]); h[k] = null; }
  }
}

async function cleanupHost(deleteNode) {
  const h = host;
  host = null; connected = false; transport = 'none'; lastInputAt = 0;
  hostInput.steer = 0; hostInput.brake = false; hostInput.drift = false; hostInput.boost = false;
  if (!h) return;
  stopTimers(h);
  try { if (h.dc && h.dc.close) h.dc.close(); } catch (e) {}
  try { if (h.pc && h.pc.close) h.pc.close(); } catch (e) {}
  if (deleteNode && h.code) {
    // tell the phone first so it stops its relay writes, then delete and sweep once more
    try { await patch(`/pads/${enc(h.code)}`, { closed: true }, true); } catch (e) {}
    try { await del(`/pads/${enc(h.code)}`, true); } catch (e) {}
    setTimeout(() => { try { del(`/pads/${enc(h.code)}`, true); } catch (e) {} }, 700);
    setTimeout(() => { try { del(`/pads/${enc(h.code)}`, true); } catch (e) {} }, 1500);
  }
  renderHostModal();
}

export function disconnectHost() {
  cleanupHost(true);
  hooks.onToast('APEX PAD 연결을 해제했어요.');
}

async function startHostSession() {
  await cleanupHost(true);
  let code = randCode();
  for (let i = 0; i < 4; i++) {
    try { const ex = await req(`/pads/${enc(code)}`); if (!ex) break; } catch (e) { break; }
    code = randCode();
  }
  const h = {
    code, createdAt: Date.now(), pc: null, dc: null, offer: null, answerApplied: false,
    hostIce: [], padIceAdded: 0, signalTimer: null, relayTimer: null, fallbackTimer: null, iceTimer: null,
    relayActive: false, lastRelayT: 0, deleted: false, closed: false,
  };
  host = h;
  h.padUrl = padUrl(code);
  renderHostModal();
  try {
    const pc = new RTCPeerConnection({ iceServers: ICE });
    h.pc = pc;
    pc.onicecandidate = (e) => {
      if (e.candidate && host === h) {
        try { h.hostIce.push(e.candidate.toJSON ? e.candidate.toJSON() : e.candidate); } catch (err) {}
        if (!h.iceTimer) {
          h.iceTimer = setTimeout(() => {
            h.iceTimer = null;
            if (host === h) patch(`/pads/${enc(h.code)}`, { hostIce: h.hostIce }).catch(() => {});
          }, 120);
        }
      }
    };
    pc.onconnectionstatechange = () => {
      if (host !== h) return;
      const s = pc.connectionState;
      if (s === 'failed' || s === 'disconnected' || s === 'closed') {
        if (connected && transport === 'webrtc') onPadLost();
        if (s === 'failed' && !h.relayActive) startRelayPoll(h);
      }
    };
    const dc = pc.createDataChannel('apexpad', { ordered: false, maxRetransmits: 0 });
    h.dc = dc;
    dc.onopen = () => { if (host === h) { stopRelayPoll(h); onPadConnected('webrtc'); } };
    dc.onclose = () => { if (host === h && transport === 'webrtc') { onPadLost(); if (!h.relayActive) startRelayPoll(h); } };
    dc.onmessage = (ev) => {
      if (host !== h) return;
      try { const msg = JSON.parse(ev.data); setHostInput(msg); } catch (err) {}
    };
    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    h.offer = { type: pc.localDescription.type, sdp: pc.localDescription.sdp };
    if (host !== h) return;
    await put(`/pads/${enc(code)}`, {
      code, createdAt: h.createdAt, v: 9, offer: h.offer, hostIce: [],
    });
    // signaling poll: answer + pad ICE
    h.signalTimer = setInterval(() => pollSignal(h), 300);
    // automatic fallback: Firebase REST relay polling if WebRTC does not connect in ~4s
    h.fallbackTimer = setTimeout(() => { if (host === h && !connected) startRelayPoll(h); }, PAD_FALLBACK_MS);
  } catch (e) {
    // WebRTC unavailable: go straight to relay
    if (host === h) {
      await put(`/pads/${enc(code)}`, { code, createdAt: h.createdAt, v: 9, relayOnly: true }).catch(() => {});
      startRelayPoll(h);
    }
  }
}

async function pollSignal(h) {
  if (host !== h || h.closed) return;
  if (h.polling) return;
  h.polling = true;
  try {
    const data = await req(`/pads/${enc(h.code)}`);
    h.polling = false;
    if (host !== h) return;
    if (!data) { // room was deleted elsewhere
      h.closed = true;
      stopTimers(h);
      try { if (h.pc) h.pc.close(); } catch (e) {}
      if (connected || transport !== 'none') onPadLost();
      else { host = null; renderHostModal(); }
      return;
    }
    if (data.answer && !h.answerApplied && h.pc) {
      h.answerApplied = true;
      try { await h.pc.setRemoteDescription(data.answer); } catch (e) {}
    }
    if (Array.isArray(data.padIce) && h.pc) {
      for (let i = h.padIceAdded; i < data.padIce.length; i++) {
        try { await h.pc.addIceCandidate(data.padIce[i]); } catch (e) {}
      }
      h.padIceAdded = data.padIce.length;
    }
  } catch (e) { h.polling = false; }
}

function startRelayPoll(h) {
  if (!h || host !== h || h.relayActive) return;
  h.relayActive = true;
  if (h.fallbackTimer) { clearTimeout(h.fallbackTimer); h.fallbackTimer = null; }
  const loop = async () => {
    if (host !== h || h.closed) return;
    try {
      const inp = await req(`/pads/${enc(h.code)}/input`, { timeout: 3000 });
      if (host !== h) return;
      if (inp && typeof inp === 'object') {
        const t = Number(inp.t) || 0;
        if (t !== h.lastRelayT) {
          h.lastRelayT = t;
          hostInput.steer = clamp(Number(inp.s) || 0, -1, 1);
          hostInput.brake = !!inp.b; hostInput.drift = !!inp.d; hostInput.boost = !!inp.f;
          if (inp.bt) hostInput.boostTap = true;
          if (inp.dt) hostInput.driftTap = true;
          hostInput.msgs++; hostInput.lastMsgAt = performance.now();
          lastInputAt = performance.now();
          if (!connected || transport !== 'relay') onPadConnected(transport === 'webrtc' && connected ? 'webrtc' : 'relay');
        }
      }
    } catch (e) {}
    if (host === h && !h.closed) h.relayTimer = setTimeout(loop, 65);
  };
  h.relayTimer = setTimeout(loop, 0);
}
function stopRelayPoll(h) {
  h.relayActive = false;
  if (h.relayTimer) { clearTimeout(h.relayTimer); h.relayTimer = null; }
}

// Called every frame from js/game.js readInput(): fresh pad input or null
export function getInput() {
  if (!connected) return null;
  if (performance.now() - lastInputAt > 900) return null; // stale: treat as neutral (keys/touch still work)
  return hostInput;
}

export function getDebug() {
  const fresh = connected && performance.now() - lastInputAt < 900;
  return {
    padMode: isPadMode(), host: !!host, code: host ? host.code : null, modalOpen,
    connected, transport, ready: fresh, fresh: Math.max(0, Math.round(performance.now() - lastInputAt)),
    input: { steer: +hostInput.steer.toFixed(2), brake: hostInput.brake, drift: hostInput.drift, boost: hostInput.boost, boostTap: hostInput.boostTap, driftTap: hostInput.driftTap },
    msgs: hostInput.msgs, lastMsgMs: Math.round(performance.now() - hostInput.lastMsgAt),
    dcState: host && host.dc ? host.dc.readyState : null, relayActive: !!(host && host.relayActive),
    offerSent: !!(host && host.offer), answerApplied: !!(host && host.answerApplied),
    ice: host && host.pc ? { conn: host.pc.connectionState, ice: host.pc.iceConnectionState, gather: host.pc.iceGatheringState, hostIce: host.hostIce.length, padIceAdded: host.padIceAdded } : null,
    padUrl: host ? host.padUrl : null,
  };
}

// ===========================================================================
// PAD (phone) — ?pad=1&room=XXXX
// ===========================================================================
const padS = {
  room: null, booted: false,
  steerMode: 'gyro', gyroReady: false, gyroDenied: false, zero: null, rawTilt: 0, tilt: 0,
  touchL: false, touchR: false, brake: false, drift: false, boost: false, boostTap: false, driftTap: false, steer: 0,
  pc: null, dc: null, connected: false, transport: 'none', startedAt: 0,
  signalTimer: null, fallbackTimer: null, sendTimer: null,
  answerSent: false, offerApplied: false, hostIceAdded: 0, padIce: [], iceTimer: null,
  relayInFlight: false, lastRelayAt: 0, lastSendAt: 0, lastPayload: '', closed: false, hostGone: false,
};

export function bootPad() {
  if (padS.booted) return;
  padS.booted = true;
  document.body.classList.add('pad-mode');
  const ui = $('padUI'); if (ui) ui.classList.remove('hidden');
  bindPadUI();
  const q = new URLSearchParams(location.search);
  const room = String(q.get('room') || '').replace(/\D/g, '').slice(0, 4);
  if (/^\d{4}$/.test(room)) startPad(room);
  else { const en = $('padEnter'); if (en) en.classList.remove('hidden'); }
  window.__apexPad = {
    getState: () => padGetDebug(),
    setMode: (m) => setSteerMode(m),
    connect: (code) => startPad(String(code)),
  };
}

function padGetDebug() {
  return {
    room: padS.room, connected: padS.connected, transport: padS.transport, steerMode: padS.steerMode,
    gyroReady: padS.gyroReady, steer: +padS.steer.toFixed(2),
    brake: padS.brake, drift: padS.drift, boost: padS.boost, touchL: padS.touchL, touchR: padS.touchR,
    answerSent: padS.answerSent, offerApplied: padS.offerApplied, hostGone: padS.hostGone,
    signalActive: !!padS.signalTimer, polling: padPolling, relayInFlight: padS.relayInFlight,
    dcState: padS.dc ? padS.dc.readyState : null,
    ice: padS.pc ? { conn: padS.pc.connectionState, ice: padS.pc.iceConnectionState, gather: padS.pc.iceGatheringState, padIce: padS.padIce.length, hostIceAdded: padS.hostIceAdded, hasDc: !!padS.dc } : null,
  };
}

function padStatus(text, cls) {
  const el = $('padStatusLabel');
  if (!el) return;
  const s = el.querySelector('span');
  if (s) s.textContent = text;
  el.className = 'pad-status ' + (cls || '');
}

function bindPadUI() {
  // steering mode buttons
  document.querySelectorAll('#padSteerMode [data-smode]').forEach((b) => {
    b.addEventListener('click', () => setSteerMode(b.dataset.smode));
  });
  // sensor permission (iOS Safari 13+)
  const perm = $('padPerm');
  if (perm) perm.addEventListener('click', () => requestGyroPermission());
  const wheel = $('pgWheel');
  if (wheel) wheel.addEventListener('click', () => { padS.zero = null; vibe(12); });
  // touch handle
  bindHold($('padLeft'), () => { padS.touchL = true; }, () => { padS.touchL = false; }, 8);
  bindHold($('padRight'), () => { padS.touchR = true; }, () => { padS.touchR = false; }, 8);
  bindHold($('padBrake'), () => { padS.brake = true; }, () => { padS.brake = false; }, 10);
  bindTapHold($('padDrift'), () => { padS.drift = true; padS.driftTap = true; togglePadLatch('drift'); }, () => { padS.drift = false; }, 14);
  bindTapHold($('padBoost'), () => { padS.boost = true; padS.boostTap = true; togglePadLatch('boost'); }, () => { padS.boost = false; }, 22);
  // manual code entry
  const go = $('padCodeGo');
  if (go) go.addEventListener('click', () => {
    const v = String(($('padCodeInput') || {}).value || '').replace(/\D/g, '');
    if (v.length === 4) { const en = $('padEnter'); if (en) en.classList.add('hidden'); startPad(v); }
  });
  document.addEventListener('contextmenu', (e) => e.preventDefault());
  // first touch unlocks vibration-friendly context
  window.addEventListener('pointerdown', () => { hadGesture = true; }, { passive: true, capture: true });
}

function togglePadLatch(kind) {
  const b = $(kind === 'boost' ? 'padBoost' : 'padDrift');
  const other = $(kind === 'boost' ? 'padDrift' : 'padBoost');
  if (other) other.classList.remove('latched');
  if (b) b.classList.toggle('latched');
}
function bindTapHold(el, onDown, onUp, vib) {
  if (!el) return;
  el.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    try { el.setPointerCapture(e.pointerId); } catch (err) {}
    el.classList.add('pressed');
    onDown(); vibe(vib);
  });
  const up = () => { el.classList.remove('pressed'); onUp(); };
  el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); el.addEventListener('lostpointercapture', up);
}

function bindHold(el, onDown, onUp, vib) {
  if (!el) return;
  el.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    try { el.setPointerCapture(e.pointerId); } catch (err) {}
    el.classList.add('pressed');
    onDown();
    vibe(vib);
  });
  const up = () => { el.classList.remove('pressed'); onUp(); };
  el.addEventListener('pointerup', up);
  el.addEventListener('pointercancel', up);
  el.addEventListener('lostpointercapture', up);
}

function setSteerMode(m) {
  padS.steerMode = m === 'touch' ? 'touch' : 'gyro';
  document.querySelectorAll('#padSteerMode [data-smode]').forEach((b) => b.classList.toggle('on', b.dataset.smode === padS.steerMode));
  const g = $('padGyro'), t = $('padTouch');
  if (g) g.classList.toggle('hidden', padS.steerMode !== 'gyro');
  if (t) t.classList.toggle('hidden', padS.steerMode !== 'touch');
  const perm = $('padPerm'), hint = $('pgHint');
  if (padS.steerMode === 'gyro') {
    const needsPerm = typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function';
    if (padS.gyroReady) { if (perm) perm.classList.add('hidden'); if (hint) hint.textContent = '폰을 좌우로 기울여 조향 · 휠을 탭하면 중앙 보정'; }
    else if (needsPerm && !padS.gyroDenied) { if (perm) perm.classList.remove('hidden'); if (hint) hint.textContent = '아이폰은 [센서 허용]을 한 번 눌러 주세요'; }
    else enableGyroListener();
  } else {
    if (perm) perm.classList.add('hidden');
    if (hint) hint.textContent = '';
  }
  try { vibe(8); }
  catch (e) {}
}

function requestGyroPermission() {
  if (typeof DeviceOrientationEvent === 'undefined') { padS.gyroDenied = true; const h = $('pgHint'); if (h) h.textContent = '이 브라우저는 자이로 센서를 지원하지 않아요 — 터치 핸들을 써 주세요'; return; }
  if (typeof DeviceOrientationEvent.requestPermission === 'function') {
    DeviceOrientationEvent.requestPermission().then((res) => {
      if (res === 'granted') {
        padS.gyroDenied = false;
        const perm = $('padPerm'); if (perm) perm.classList.add('hidden');
        const hint = $('pgHint'); if (hint) hint.textContent = '폰을 좌우로 기울여 조향 · 휠을 탭하면 중앙 보정';
        enableGyroListener();
        vibe(16);
      } else {
        padS.gyroDenied = true;
        const h = $('pgHint'); if (h) h.textContent = '센서 권한이 거부됐어요 — 터치 핸들을 써 주세요';
      }
    }).catch(() => {
      padS.gyroDenied = true;
      const h = $('pgHint'); if (h) h.textContent = '센서 권한을 요청하지 못했어요 — 터치 핸들을 써 주세요';
    });
  } else enableGyroListener();
}

let gyroAttached = false;
function enableGyroListener() {
  if (gyroAttached) return;
  gyroAttached = true;
  const onOrient = (e) => {
    if (e.beta == null && e.gamma == null) return;
    const beta = e.beta || 0, gamma = e.gamma || 0;
    // screen orientation angle (0 portrait, 90 / -90 / 270 landscape)
    let ang = 0;
    try { ang = (screen.orientation && typeof screen.orientation.angle === 'number') ? screen.orientation.angle : (window.orientation || 0); } catch (err) { ang = 0; }
    const phi = (ang * Math.PI) / 180;
    const gxD = Math.sin((gamma * Math.PI) / 180); // gravity along device X
    const gyD = Math.sin((beta * Math.PI) / 180);  // gravity along device Y
    // gravity component along the SCREEN's horizontal axis (steering tilt, landscape)
    const sx = gxD * Math.cos(phi) + gyD * Math.sin(phi);
    padS.rawTilt = sx;
    if (padS.zero == null) padS.zero = sx;
    padS.gyroReady = true;
    const dead = 0.035;
    const d = sx - padS.zero;
    const t = Math.abs(d) < dead ? 0 : clamp((d - Math.sign(d) * dead) / 0.34, -1, 1);
    padS.tilt = t;
    const hint = $('pgHint'); if (hint && padS.steerMode === 'gyro') hint.textContent = '폰을 좌우로 기울여 조향 · 휠을 탭하면 중앙 보정';
  };
  window.addEventListener('deviceorientation', onOrient);
}

// ---- pad connection: WebRTC answerer + Firebase relay fallback ----
function startPad(code) {
  padS.room = code; padS.startedAt = performance.now();
  padS.connected = false; padS.transport = 'none'; padS.closed = false; padS.hostGone = false;
  padS.answerSent = false; padS.offerApplied = false; padS.hostIceAdded = 0; padS.padIce = [];
  const lbl = $('padRoomLabel'); if (lbl) lbl.textContent = code;
  padStatus('연결 중…', 'waiting');
  if (padS.steerMode === 'gyro') setSteerMode('gyro');
  // WebRTC setup
  try {
    const pc = new RTCPeerConnection({ iceServers: ICE });
    padS.pc = pc;
    pc.onicecandidate = (e) => {
      if (e.candidate) {
        try { padS.padIce.push(e.candidate.toJSON ? e.candidate.toJSON() : e.candidate); } catch (err) {}
        if (!padS.iceTimer) {
          padS.iceTimer = setTimeout(() => {
            padS.iceTimer = null;
            if (padS.room) patch(`/pads/${enc(padS.room)}`, { padIce: padS.padIce }).catch(() => {});
          }, 120);
        }
      }
    };
    pc.ondatachannel = (e) => {
      const dc = e.channel;
      padS.dc = dc;
      dc.onopen = () => {
        padS.connected = true; padS.transport = 'webrtc';
        padStatus('연결됨 · P2P', 'on');
        stopPadFallback();
        vibe(18);
      };
      dc.onclose = () => { if (padS.transport === 'webrtc') { padS.connected = false; padStatus('호스트 연결 끊김', 'err'); } };
      dc.onmessage = () => {};
    };
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'failed' && !padS.connected) startPadRelay('릴레이 연결 중…');
    };
  } catch (e) { padS.pc = null; }
  pollPadSignal();
  padS.signalTimer = setInterval(pollPadSignal, 260);
  padS.fallbackTimer = setTimeout(() => { if (!padS.connected) startPadRelay('릴레이 연결 중…'); }, PAD_FALLBACK_MS);
  if (!padS.sendTimer) padS.sendTimer = setInterval(padSendLoop, 16);
}

function stopPadFallback() {
  if (padS.fallbackTimer) { clearTimeout(padS.fallbackTimer); padS.fallbackTimer = null; }
}

function startPadRelay(msg) {
  if (padS.connected) return;
  padS.transport = 'relay';
  padStatus(msg || '릴레이 모드', 'waiting');
  stopPadFallback();
}

let padPolling = false;
async function pollPadSignal() {
  if (!padS.room || padS.closed || padS.hostGone || padPolling) return;
  if (padS.transport === 'webrtc' && padS.connected) return; // signaling no longer needed
  padPolling = true;
  try {
    const data = await req(`/pads/${enc(padS.room)}`);
    padPolling = false;
    if (!data || data.closed) {
      padS.hostGone = true;
      padS.connected = false;
      padStatus('호스트 화면이 닫혔어요', 'err');
      if (padS.signalTimer) { clearInterval(padS.signalTimer); padS.signalTimer = null; }
      return;
    }
    if (data.offer && padS.pc && !padS.offerApplied) {
      padS.offerApplied = true;
      try {
        await padS.pc.setRemoteDescription(data.offer);
        const ans = await padS.pc.createAnswer();
        await padS.pc.setLocalDescription(ans);
        padS.answerSent = true;
        await patch(`/pads/${enc(padS.room)}`, {
          answer: { type: padS.pc.localDescription.type, sdp: padS.pc.localDescription.sdp },
          padIce: padS.padIce, padAt: Date.now(),
        });
      } catch (e) { padS.offerApplied = false; }
    }
    if (Array.isArray(data.hostIce) && padS.pc) {
      for (let i = padS.hostIceAdded; i < data.hostIce.length; i++) {
        try { await padS.pc.addIceCandidate(data.hostIce[i]); } catch (e) {}
      }
      padS.hostIceAdded = data.hostIce.length;
    }
  } catch (e) { padPolling = false; }
}

function padSendLoop() {
  if (!padS.room) return;
  // steering value
  let steer = 0;
  if (padS.steerMode === 'gyro') steer = padS.gyroReady ? padS.tilt : 0;
  else steer = (padS.touchR ? 1 : 0) - (padS.touchL ? 1 : 0);
  padS.steer = clamp(steer, -1, 1);
  // visual wheel feedback
  const wheel = $('pgWheel');
  if (wheel && padS.steerMode === 'gyro') wheel.style.transform = `rotate(${(-padS.steer * 95).toFixed(1)}deg)`;
  const now = performance.now();
  const bt = padS.boostTap ? 1 : 0, dt = padS.driftTap ? 1 : 0;
  padS.boostTap = false; padS.driftTap = false;
  const payloadObj = { s: +padS.steer.toFixed(2), b: padS.brake, d: padS.drift, f: padS.boost, bt, dt, t: Date.now() };
  const key = `${payloadObj.s}|${payloadObj.b ? 1 : 0}|${payloadObj.d ? 1 : 0}|${payloadObj.f ? 1 : 0}|${bt}|${dt}`;
  // 1) WebRTC datachannel (unreliable / unordered = lowest latency, ~42 Hz steering updates)
  if (padS.dc && padS.dc.readyState === 'open') {
    if (key !== padS.lastPayload || bt || dt || now - padS.lastSendAt > 24) {
      try { padS.dc.send(JSON.stringify(payloadObj)); } catch (e) {}
      padS.lastPayload = key; padS.lastSendAt = now;
    }
    if (!padS.connected || padS.transport !== 'webrtc') {
      padS.connected = true; padS.transport = 'webrtc';
      padStatus('연결됨 · P2P', 'on');
      stopPadFallback();
      vibe(14);
    }
    return;
  }
  // 2) Firebase REST relay fallback
  if (padS.transport === 'relay' && !padS.relayInFlight && !padS.hostGone) {
    if (key !== padS.lastPayload || bt || dt || now - padS.lastRelayAt > 55) {
      padS.relayInFlight = true; padS.lastRelayAt = now; padS.lastPayload = key;
      fetch(url(`/pads/${enc(padS.room)}/input`), {
        method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payloadObj),
      }).then((r) => {
        padS.relayInFlight = false;
        if (r && r.ok && !padS.connected) {
          padS.connected = true;
          padStatus('연결됨 · 릴레이', 'relay');
          vibe(14);
        }
      }).catch(() => { padS.relayInFlight = false; });
    }
  }
}
