// VELOCITY ZERO — v15 custom motorsport vector icon system.
// Replaces every raw OS emoji used as a UI icon with crisp inline SVG line-art
// (24×24 grid, unified 1.9 stroke, currentColor) so buttons, tabs, badges, modals,
// Shop / Garage / Tune / Pass / Mail / Settings / Mode cards all share one obsidian / ice-blue / amber look.
// A lightweight DOM sweep + MutationObserver handles both static HTML and dynamically rendered templates.

const P = {
  star: '<path d="M12 2.8l2.85 5.78 6.38.93-4.62 4.5 1.09 6.36L12 17.37l-5.7 3 1.09-6.36-4.62-4.5 6.38-.93z" fill="currentColor" stroke="none"/>',
  starLine: '<path d="M12 3.2l2.75 5.58 6.15.9-4.45 4.34 1.05 6.13L12 17.22l-5.5 2.93 1.05-6.13L3.1 9.68l6.15-.9z"/>',
  biohazard: '<circle cx="12" cy="12" r="1.9"/><path d="M12 10.1c0-2.4 1.1-4.5 3.6-5.2M12 13.9c0 2.4-1.1 4.5-3.6 5.2M9.4 11.2c-2.1-1.2-3.1-3.3-2.6-5.9M14.6 12.8c2.1 1.2 3.1 3.3 2.6 5.9M9.6 13.9c-2.2 1-4.4.6-6.2-1.3M14.4 10.1c2.2-1 4.4-.6 6.2 1.3"/><circle cx="12" cy="12" r="5.1"/>',
  grad: '<path d="M2.5 8.6L12 4.4l9.5 4.2L12 12.8z"/><path d="M6.6 10.6v4.6c0 1.6 2.4 3 5.4 3s5.4-1.4 5.4-3v-4.6"/><path d="M21.5 8.8v5.6"/>',
  wrench: '<path d="M14.6 5.2a4.6 4.6 0 006 6l-2.3.4-2.5 2.5-2.1-2.1-6.9 6.9a1.6 1.6 0 01-2.3-2.3l6.9-6.9L9.3 7.6z"/><circle cx="17.4" cy="6.6" r="1.1" fill="currentColor" stroke="none"/>',
  bolt: '<path d="M13.4 2.5L4.6 13.4h5.9l-1 8.1 8.9-11.1h-6z" fill="currentColor" stroke="none"/>',
  boltLine: '<path d="M13.2 2.8L5.2 13h5.5l-.9 8.2L18.8 11h-5.6z"/>',
  gift: '<rect x="3.5" y="9" width="17" height="11.5" rx="1.6"/><path d="M2.5 5.8h19v3.2h-19zM12 5.8V20.5"/><path d="M12 5.8C10.8 3 7.3 2.3 6.2 3.8 5.1 5.3 6.9 5.8 8.3 5.8zM12 5.8c1.2-2.8 4.7-3.5 5.8-2 1.1 1.5-.7 2-2.1 2z"/>',
  phone: '<rect x="6.2" y="2.5" width="11.6" height="19" rx="2.4"/><path d="M10.2 5.2h3.6"/><circle cx="12" cy="18.3" r="0.9" fill="currentColor" stroke="none"/>',
  flame: '<path d="M12 2.8c.8 3.1 4.8 4.9 4.8 9.6a4.8 4.8 0 01-9.6 0c0-1.6.6-2.6 1.4-3.6.3 1.3 1 2.1 1.9 2.5-.3-2.8 1.5-6.1 1.5-8.5z"/><path d="M12 21.5c2.6 0 4.6-1.6 5.2-4"/>',
  lock: '<rect x="4.5" y="10.5" width="15" height="10.5" rx="2"/><path d="M7.8 10.5V7.6a4.2 4.2 0 018.4 0v2.9"/><circle cx="12" cy="15.6" r="1.4" fill="currentColor" stroke="none"/>',
  coin: '<circle cx="12" cy="12" r="8.6"/><path d="M12 6.9v10.2M14.8 9.1c-.7-.9-1.7-1.3-2.9-1.3-1.5 0-2.6.8-2.6 1.9 0 1.1.9 1.6 2.7 2 1.8.4 2.7 1 2.7 2.1 0 1.2-1.1 2-2.8 2-1.2 0-2.3-.4-3-1.3"/>',
  cash: '<rect x="2.8" y="6" width="18.4" height="12" rx="2"/><circle cx="12" cy="12" r="2.7"/><path d="M6.2 9.2v5.6M17.8 9.2v5.6"/>',
  car: '<path d="M3 14.2l1.8-5.1A2.4 2.4 0 017 7.5h10a2.4 2.4 0 012.2 1.6l1.8 5.1v3.6h-2.2M3 14.2v3.6h2.2M6 17.8h12"/><circle cx="7.2" cy="17.8" r="1.9"/><circle cx="16.8" cy="17.8" r="1.9"/><path d="M5.2 14.2h13.6"/>',
  loop: '<path d="M4 11.5a7.5 7.5 0 0112.9-4.6L19.5 9.5M19.5 4.2v5.3h-5.3M20 12.5a7.5 7.5 0 01-12.9 4.6L4.5 14.5M4.5 19.8v-5.3h5.3"/>',
  gear: '<circle cx="12" cy="12" r="3.1"/><path d="M12 2.8v2.6M12 18.6v2.6M4.5 7.2l2.2 1.3M17.3 15.5l2.2 1.3M4.5 16.8l2.2-1.3M17.3 8.5l2.2-1.3M2.8 12h2.6M18.6 12h2.6"/><circle cx="12" cy="12" r="6.6"/>',
  cart: '<path d="M2.6 4.2h2.8l2.4 10.5h10.4l2.1-7.6H6.4"/><circle cx="9.2" cy="19.2" r="1.6"/><circle cx="17.2" cy="19.2" r="1.6"/>',
  palette: '<path d="M12 3a9 9 0 100 18c1.3 0 2-.7 2-1.6 0-1.3-1.1-1.6-1.1-2.7 0-.9.7-1.5 1.8-1.5h2c2.2 0 3.8-1.4 3.8-3.8C20.5 6.2 16.7 3 12 3z"/><circle cx="7.8" cy="11.4" r="1.1" fill="currentColor" stroke="none"/><circle cx="10.5" cy="7.6" r="1.1" fill="currentColor" stroke="none"/><circle cx="14.9" cy="7.3" r="1.1" fill="currentColor" stroke="none"/><circle cx="17.6" cy="10.8" r="1.1" fill="currentColor" stroke="none"/>',
  burst: '<path d="M12 2.5l1.8 5.3 4.8-3.1-2.8 5.1 5.7 1.4-5.6 1.6 3.6 4.7-5.2-2.3-.7 5.8-2.3-5.4-4.9 3 2.8-5.1-5.6-1.3 5.4-1.8-3.4-4.6 5.1 2.2z"/>',
  cloud: '<path d="M7.2 18.5a4.2 4.2 0 01-.5-8.4 5.4 5.4 0 0110.4-1.2 4.6 4.6 0 01.6 9.1z"/>',
  ticket: '<path d="M3.5 8.2V6.4h17v1.8a2.3 2.3 0 000 4.6v1.8a2.3 2.3 0 000 0V17h-17v-1.8a2.3 2.3 0 000-4.6z"/><path d="M13.5 6.8v10.4" stroke-dasharray="1.6 2"/>',
  book: '<path d="M4 5.4c2.8-.8 5.5-.6 8 1 2.5-1.6 5.2-1.8 8-1v13c-2.8-.8-5.5-.6-8 1-2.5-1.6-5.2-1.8-8-1z"/><path d="M12 6.4v13"/>',
  tree: '<path d="M12 2.8l4.5 6.2h-2.6l3.4 5.4h-3.2l2.8 4.4H7.1l2.8-4.4H6.7l3.4-5.4H7.5z"/><path d="M12 18.8v2.8"/>',
  flag: '<path d="M5.5 21V3.2M5.5 4h12.2l-2.4 3.6 2.4 3.6H5.5"/>',
  dot: '<circle cx="12" cy="12" r="5.2" fill="currentColor" stroke="none"/>',
  stop: '<path d="M8.2 3.2h7.6l5 5v7.6l-5 5H8.2l-5-5V8.2z"/><path d="M9.2 9.2l5.6 5.6M14.8 9.2l-5.6 5.6"/>',
  party: '<path d="M4 20l4.6-12.4 7.8 7.8z"/><path d="M13.2 4.2l.6 2.4M17.6 6.4l-1.7 1.8M19.6 11.2l-2.3.4M15.4 3.2l.2 1.6"/>',
  globe: '<circle cx="12" cy="12" r="8.8"/><path d="M3.4 12h17.2M12 3.2c2.6 2.4 3.9 5.4 3.9 8.8s-1.3 6.4-3.9 8.8c-2.6-2.4-3.9-5.4-3.9-8.8S9.4 5.6 12 3.2z"/>',
  warn: '<path d="M12 3.4l9.4 16.4H2.6z"/><path d="M12 9.2v4.6"/><circle cx="12" cy="16.8" r="1" fill="currentColor" stroke="none"/>',
  box: '<path d="M3.4 7.6L12 3.2l8.6 4.4v8.8L12 20.8l-8.6-4.4z"/><path d="M3.6 7.8L12 12l8.4-4.2M12 12v8.6"/>',
  timer: '<circle cx="12" cy="13.4" r="7.4"/><path d="M12 9.4v4l2.6 1.8M9.4 2.8h5.2M12 2.8v3.2M18.6 6.2l1.4-1.4"/>',
  moon: '<path d="M19.4 14.6A7.8 7.8 0 019.4 4.6a8 8 0 1010 10z"/>',
  heart: '<path d="M12 20s-7.4-4.4-7.4-9.6A4.4 4.4 0 0112 7.4a4.4 4.4 0 017.4 3C19.4 15.6 12 20 12 20z"/>',
  swatch: '<circle cx="12" cy="12" r="8.4"/><path d="M12 3.6v16.8"/>',
  arrowUR: '<path d="M7 17L17 7M9 7h8v8"/>',
  swap: '<path d="M4 8.6h15M15.4 4.6l4 4-4 4M20 15.4H5M8.6 11.4l-4 4 4 4"/>',
  chevronL: '<path d="M14.5 5.5L8 12l6.5 6.5"/>',
  chevronR: '<path d="M9.5 5.5L16 12l-6.5 6.5"/>',
  doc: '<path d="M6 3.2h8l4.4 4.4v13.2H6z"/><path d="M14 3.4v4.4h4.4M8.8 12h6.6M8.8 15.4h6.6"/>',
  key: '<circle cx="8" cy="15.4" r="3.6"/><path d="M10.6 12.8L19 4.4M15 8.4l2.8 2.8M12.2 11.2l2 2"/>',
  crown: '<path d="M3.4 8l4.6 4 4-6.6 4 6.6 4.6-4-1.7 10.6H5.1z"/><path d="M5.4 21h13.2"/>',
  chat: '<path d="M4 5.2h16v11H9.6L4 20z"/>',
  eye: '<path d="M2.4 12S5.8 5.6 12 5.6 21.6 12 21.6 12 18.2 18.4 12 18.4 2.4 12 2.4 12z"/><circle cx="12" cy="12" r="2.8"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  check: '<path d="M4.6 12.6l4.7 4.7L19.4 6.8"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  home: '<path d="M3.4 11.4L12 3.6l8.6 7.8v9H3.4z"/><path d="M9.4 20.4v-6h5.2v6"/>',
  trophy: '<path d="M7.4 4h9.2v5.2a4.6 4.6 0 01-9.2 0z"/><path d="M7.4 5.6H4.2v1.8a3.2 3.2 0 003.2 3.2M16.6 5.6h3.2v1.8a3.2 3.2 0 01-3.2 3.2M12 14v3.6M8.2 20.4h7.6M9.6 17.6h4.8"/>',
  users: '<circle cx="9" cy="8.4" r="3.4"/><path d="M2.8 19.6c0-3.2 2.8-5.2 6.2-5.2s6.2 2 6.2 5.2"/><circle cx="17.2" cy="9.4" r="2.6"/><path d="M16.8 14.8c2.5.3 4.4 2 4.4 4.8"/>',
  send: '<path d="M21.2 3.2L2.8 10.4l7 2.6 2.6 7z"/><path d="M9.8 13l11.4-9.8"/>',
  shuffle: '<path d="M3.2 6.4h4.2c4.4 0 5 11.2 9.4 11.2h4M3.2 17.6h4.2c1.4 0 2.4-1 3.2-2.4M14.6 6.4c1.4 0 2.6.9 3.6 2.4"/><path d="M18 3.6l3 2.8-3 2.8M18 14.8l3 2.8-3 2.8"/>',
  mute: '<path d="M4 9.2h3.4L12 5v14l-4.6-4.2H4z"/><path d="M16 9.4l4.4 5.2M20.4 9.4L16 14.6"/>',
  sound: '<path d="M4 9.2h3.4L12 5v14l-4.6-4.2H4z"/><path d="M15.6 9a4.2 4.2 0 010 6M18.2 6.4a7.8 7.8 0 010 11.2"/>',
};

const EMOJI = {
  '\u2605': 'star', '\u2623': 'biohazard', '\uD83C\uDF93': 'grad', '\uD83D\uDD27': 'wrench', '\u26A1': 'bolt',
  '\uD83C\uDF81': 'gift', '\uD83D\uDCF1': 'phone', '\uD83D\uDD25': 'flame', '\uD83D\uDD12': 'lock', '\uD83E\uDE99': 'coin',
  '\uD83D\uDCB0': 'cash', '\uD83D\uDE97': 'car', '\uD83D\uDD01': 'loop', '\u2699': 'gear', '\uD83D\uDED2': 'cart',
  '\uD83C\uDFA8': 'palette', '\uD83D\uDCA5': 'burst', '\u2601': 'cloud', '\uD83C\uDFAB': 'ticket', '\uD83D\uDCD6': 'book',
  '\uD83C\uDF84': 'tree', '\uD83C\uDFC1': 'flag', '\uD83D\uDFE2': 'dot', '\uD83D\uDED1': 'stop', '\uD83C\uDF89': 'party',
  '\uD83C\uDF0D': 'globe', '\u26A0': 'warn', '\uD83D\uDCE6': 'box', '\u23F1': 'timer', '\uD83E\uDD0D': 'heart',
  '\uD83E\uDD0E': 'swatch', '\uD83C\uDF03': 'moon', '\uD83C\uDF06': 'trophy', '\uD83D\uDC64': 'users', '\uD83D\uDCE4': 'send',
  '\uD83D\uDD0A': 'sound', '\uD83D\uDD07': 'mute', '\uD83C\uDFB2': 'shuffle', '\uD83C\uDF1F': 'star', '\uD83D\uDD31': 'lock',
};

const KEYS = Object.keys(EMOJI);
const escRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const RX = new RegExp('(' + KEYS.map(escRe).join('|') + ')\\uFE0F?', 'g');
const TEST_RX = new RegExp('(' + KEYS.map(escRe).join('|') + ')\\uFE0F?');

export function iconSVG(name, cls = '') {
  const body = P[name] || P.star;
  return `<svg class="vzi ${cls}" viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" focusable="false">${body}</svg>`;
}

function sweepText(node) {
  const val = node.nodeValue; if (!val) return;
  TEST_RX.lastIndex = 0; if (!TEST_RX.test(val)) return;
  RX.lastIndex = 0;
  const frag = document.createDocumentFragment();
  let last = 0, m;
  while ((m = RX.exec(val))) {
    if (m.index > last) frag.appendChild(document.createTextNode(val.slice(last, m.index)));
    const wrap = document.createElement('span');
    wrap.className = 'vzi-w'; wrap.innerHTML = iconSVG(EMOJI[m[1]]);
    if (wrap.firstChild) frag.appendChild(wrap.firstChild);
    last = m.index + m[0].length;
  }
  if (last < val.length) frag.appendChild(document.createTextNode(val.slice(last)));
  if (node.parentNode) node.parentNode.replaceChild(frag, node);
}

export function sweepIcons(root) {
  const scope = root && root.nodeType === 1 ? root : document.body; if (!scope) return;
  const walker = document.createTreeWalker(scope, NodeFilter.SHOW_TEXT, {
    acceptNode(n) {
      if (!n.nodeValue || !TEST_RX.test(n.nodeValue)) return NodeFilter.FILTER_REJECT;
      const p = n.parentElement;
      if (!p || p.closest('script,style,textarea,noscript,svg,.vzi-w')) return NodeFilter.FILTER_REJECT;
      return NodeFilter.FILTER_ACCEPT;
    },
  });
  const list = []; while (walker.nextNode()) list.push(walker.currentNode);
  for (const n of list) sweepText(n);
  // strip emoji from placeholders / input values (text inputs stay plain, crisp & native)
  try {
    scope.querySelectorAll ? scope.querySelectorAll('input[placeholder],textarea[placeholder]').forEach((el) => {
      if (TEST_RX.test(el.placeholder || '')) { RX.lastIndex = 0; el.placeholder = el.placeholder.replace(RX, '').replace(/\s{2,}/g, ' ').trim(); }
    }) : null;
  } catch (e) {}
  RX.lastIndex = 0;
}

let observer = null, rafId = 0, pending = new Set();
export function initIconSweep() {
  if (typeof document === 'undefined') return;
  sweepIcons(document.body);
  if (observer) return;
  let sweeping = false;
  observer = new MutationObserver((muts) => {
    if (sweeping) return;
    for (const mu of muts) {
      if (mu.type === 'characterData') { if (mu.target && mu.target.nodeType === 3) { pending.add(mu.target.parentNode || document.body); } }
      else for (const n of mu.addedNodes) { if (n.nodeType === 1) pending.add(n); else if (n.nodeType === 3 && n.parentNode) pending.add(n.parentNode); }
    }
    if (!pending.size) return;
    if (rafId) return;
    rafId = requestAnimationFrame(() => {
      rafId = 0; const roots = Array.from(pending); pending.clear();
      sweeping = true;
      try { for (const r of roots) if (r && r.isConnected) sweepIcons(r.nodeType === 1 ? r : (r.parentElement || document.body)); } catch (e) {}
      try { observer.takeRecords(); } catch (e) {}
      sweeping = false;
    });
  });
  observer.observe(document.body, { childList: true, subtree: true, characterData: true });
}
