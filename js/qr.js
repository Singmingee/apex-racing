// APEX RACING v9 — tiny dependency-free QR Code generator (byte mode, ECC level M, versions 1..10)
// Pure JS, offline — used to pair the APEX PAD smartphone controller by scanning the on-screen QR.

// --- Galois field GF(256) log/exp tables (primitive polynomial 0x11d) ---
const EXP = new Uint8Array(512);
const LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    EXP[i] = x; LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255];
})();
const gmul = (a, b) => (a && b ? EXP[LOG[a] + LOG[b]] : 0);

function rsGeneratorPoly(degree) {
  let poly = [1];
  for (let i = 0; i < degree; i++) {
    const next = new Array(poly.length + 1).fill(0);
    const factor = EXP[i];
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j];
      next[j + 1] ^= gmul(poly[j], factor);
    }
    poly = next;
  }
  return poly;
}

function rsEncode(data, ecLen) {
  const gen = rsGeneratorPoly(ecLen);
  const res = new Array(ecLen).fill(0);
  for (const d of data) {
    const factor = d ^ res[0];
    res.shift(); res.push(0);
    if (factor) {
      for (let j = 0; j < ecLen; j++) res[j] ^= gmul(gen[j + 1], factor);
    }
  }
  return res;
}

// ECC M: [totalCodewords, ecPerBlock, blocks[], dataCwPerBlock[]]
const VERSIONS = {
  1: { total: 26, ec: 10, blocks: [1], data: [16], align: [] },
  2: { total: 44, ec: 16, blocks: [1], data: [28], align: [6, 18] },
  3: { total: 70, ec: 26, blocks: [1], data: [44], align: [6, 22] },
  4: { total: 100, ec: 18, blocks: [2], data: [32], align: [6, 26] },
  5: { total: 134, ec: 24, blocks: [2], data: [43], align: [6, 30] },
  6: { total: 172, ec: 16, blocks: [4], data: [27], align: [6, 34] },
  7: { total: 196, ec: 18, blocks: [4], data: [31], align: [6, 22, 38] },
  8: { total: 242, ec: 22, blocks: [2, 2], data: [38, 39], align: [6, 24, 42] },
  9: { total: 292, ec: 22, blocks: [3, 2], data: [36, 37], align: [6, 26, 46] },
  10: { total: 346, ec: 26, blocks: [4, 1], data: [43, 44], align: [6, 28, 50] },
};
const VERSION_INFO = { 7: 0x07C94, 8: 0x085BC, 9: 0x09A99, 10: 0x0A4D3 };
const REMAINDER_BITS = { 1: 0, 2: 7, 3: 7, 4: 7, 5: 7, 6: 7, 7: 0, 8: 0, 9: 0, 10: 0 };

function utf8Bytes(str) {
  const out = [];
  for (let i = 0; i < str.length; i++) {
    let c = str.charCodeAt(i);
    if (c < 0x80) out.push(c);
    else if (c < 0x800) out.push(0xc0 | (c >> 6), 0x80 | (c & 0x3f));
    else if (c >= 0xd800 && c <= 0xdbff && i + 1 < str.length) {
      const c2 = str.charCodeAt(++i);
      const cp = 0x10000 + ((c - 0xd800) << 10) + (c2 - 0xdc00);
      out.push(0xf0 | (cp >> 18), 0x80 | ((cp >> 12) & 0x3f), 0x80 | ((cp >> 6) & 0x3f), 0x80 | (cp & 0x3f));
    } else out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 0x3f), 0x80 | (c & 0x3f));
  }
  return out;
}

function buildCodewords(bytes, version) {
  const v = VERSIONS[version];
  const dataCw = v.blocks.reduce((a, b, i) => a + b * v.data[i], 0);
  const bits = [];
  const push = (val, len) => { for (let i = len - 1; i >= 0; i--) bits.push((val >> i) & 1); };
  push(0b0100, 4);                 // byte mode
  push(bytes.length, version >= 10 ? 16 : 8);
  for (const b of bytes) push(b, 8);
  const capBits = dataCw * 8;
  for (let i = 0; i < 4 && bits.length < capBits; i++) bits.push(0);
  while (bits.length % 8 !== 0) bits.push(0);
  const dataBytes = [];
  for (let i = 0; i < bits.length; i += 8) {
    let b = 0;
    for (let k = 0; k < 8; k++) b = (b << 1) | bits[i + k];
    dataBytes.push(b);
  }
  const pads = [0xEC, 0x11];
  let pi = 0;
  while (dataBytes.length < dataCw) dataBytes.push(pads[pi++ % 2]);

  // split into blocks
  const blocks = [];
  let off = 0;
  for (let g = 0; g < v.blocks.length; g++) {
    for (let b = 0; b < v.blocks[g]; b++) {
      const len = v.data[g];
      const d = dataBytes.slice(off, off + len); off += len;
      blocks.push({ data: d, ec: rsEncode(d, v.ec) });
    }
  }
  // interleave
  const out = [];
  const maxData = Math.max(...blocks.map((b) => b.data.length));
  for (let i = 0; i < maxData; i++) for (const b of blocks) if (i < b.data.length) out.push(b.data[i]);
  for (let i = 0; i < v.ec; i++) for (const b of blocks) out.push(b.ec[i]);
  // remainder bits
  const rem = REMAINDER_BITS[version] || 0;
  for (let i = 0; i < rem; i++) out.push(0);
  return out;
}

function formatBits(mask) {
  const data = (0b00 << 3) | mask; // ECC level M = 00
  let rem = data << 10;
  for (let i = 14; i >= 10; i--) if ((rem >> i) & 1) rem ^= 0x537 << (i - 10);
  return ((data << 10) | rem) ^ 0x5412;
}

function maskFn(mask, r, c) {
  switch (mask) {
    case 0: return (r + c) % 2 === 0;
    case 1: return r % 2 === 0;
    case 2: return c % 3 === 0;
    case 3: return (r + c) % 3 === 0;
    case 4: return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
    case 5: return ((r * c) % 2) + ((r * c) % 3) === 0;
    case 6: return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
    default: return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
  }
}

function buildMatrix(version, codewords, mask) {
  const size = 17 + 4 * version;
  const m = Array.from({ length: size }, () => new Array(size).fill(null));
  const set = (r, c, v) => { if (r >= 0 && c >= 0 && r < size && c < size) m[r][c] = !!v; };

  // finder patterns + separators
  const finder = (row, col) => {
    for (let r = -1; r <= 7; r++) for (let c = -1; c <= 7; c++) {
      if (row + r <= -1 || size <= row + r || col + c <= -1 || size <= col + c) continue;
      set(row + r, col + c,
        (r >= 0 && r <= 6 && (c === 0 || c === 6)) ||
        (c >= 0 && c <= 6 && (r === 0 || r === 6)) ||
        (r >= 2 && r <= 4 && c >= 2 && c <= 4));
    }
  };
  finder(0, 0); finder(size - 7, 0); finder(0, size - 7);

  // timing patterns
  for (let i = 8; i < size - 8; i++) {
    if (m[i][6] == null) set(i, 6, i % 2 === 0);
    if (m[6][i] == null) set(6, i, i % 2 === 0);
  }

  // alignment patterns
  const pos = VERSIONS[version].align;
  for (const r of pos) for (const c of pos) {
    if (m[r][c] != null) continue;
    for (let dr = -2; dr <= 2; dr++) for (let dc = -2; dc <= 2; dc++) {
      set(r + dr, c + dc, dr === -2 || dr === 2 || dc === -2 || dc === 2 || (dr === 0 && dc === 0));
    }
  }

  // format information (reserve + write) — bit i (0 = LSB) per qrcode-generator layout
  const fb = formatBits(mask);
  for (let i = 0; i < 15; i++) {
    const mod = ((fb >> i) & 1) === 1;
    if (i < 6) set(i, 8, mod);
    else if (i < 8) set(i + 1, 8, mod);
    else set(size - 15 + i, 8, mod);
    if (i < 8) set(8, size - i - 1, mod);
    else if (i < 9) set(8, 15 - i - 1 + 1, mod);
    else set(8, 15 - i - 1, mod);
  }
  set(size - 8, 8, true); // dark module

  // version information (v7+)
  if (version >= 7) {
    const vb = VERSION_INFO[version];
    for (let i = 0; i < 18; i++) {
      const mod = ((vb >> i) & 1) === 1;
      set(Math.floor(i / 3), i % 3 + size - 8 - 3, mod);
      set(i % 3 + size - 8 - 3, Math.floor(i / 3), mod);
    }
  }

  // map data
  let inc = -1, row = size - 1, bitIndex = 7, byteIndex = 0;
  for (let col = size - 1; col > 0; col -= 2) {
    if (col === 6) col--;
    for (;;) {
      for (let c = 0; c < 2; c++) {
        if (m[row][col - c] == null) {
          let dark = false;
          if (byteIndex < codewords.length) dark = ((codewords[byteIndex] >>> bitIndex) & 1) === 1;
          if (maskFn(mask, row, col - c)) dark = !dark;
          m[row][col - c] = dark;
          bitIndex--;
          if (bitIndex === -1) { byteIndex++; bitIndex = 7; }
        }
      }
      row += inc;
      if (row < 0 || size <= row) { row -= inc; inc = -inc; break; }
    }
  }
  return m;
}

function penalty(m) {
  const size = m.length;
  let score = 0;
  // rule 1: rows / cols runs >= 5
  for (let i = 0; i < size; i++) {
    let run = 0, prev = null;
    for (let j = 0; j < size; j++) {
      if (m[i][j] === prev) run++; else { if (run >= 5) score += 3 + (run - 5); prev = m[i][j]; run = 1; }
    }
    if (run >= 5) score += 3 + (run - 5);
    run = 0; prev = null;
    for (let j = 0; j < size; j++) {
      if (m[j][i] === prev) run++; else { if (run >= 5) score += 3 + (run - 5); prev = m[j][i]; run = 1; }
    }
    if (run >= 5) score += 3 + (run - 5);
  }
  // rule 2: 2x2 blocks
  for (let r = 0; r < size - 1; r++) for (let c = 0; c < size - 1; c++) {
    const v = m[r][c];
    if (v === m[r][c + 1] && v === m[r + 1][c] && v === m[r + 1][c + 1]) score += 3;
  }
  // rule 3: finder-like pattern
  const pat = [true, false, true, true, true, false, true, false, false, false, false];
  const pat2 = [false, false, false, false, true, false, true, true, true, false, true];
  for (let r = 0; r < size; r++) for (let c = 0; c <= size - 11; c++) {
    let a = true, b = true;
    for (let k = 0; k < 11; k++) { if (m[r][c + k] !== pat[k]) a = false; if (m[r][c + k] !== pat2[k]) b = false; }
    if (a || b) score += 40;
  }
  for (let c = 0; c < size; c++) for (let r = 0; r <= size - 11; r++) {
    let a = true, b = true;
    for (let k = 0; k < 11; k++) { if (m[r + k][c] !== pat[k]) a = false; if (m[r + k][c] !== pat2[k]) b = false; }
    if (a || b) score += 40;
  }
  // rule 4: dark ratio
  let dark = 0;
  for (let r = 0; r < size; r++) for (let c = 0; c < size; c++) if (m[r][c]) dark++;
  const pct = (dark * 100) / (size * size);
  score += Math.floor(Math.abs(pct - 50) / 5) * 10;
  return score;
}

// Public: encode text -> { size, modules: boolean[][], version }
export function encodeQR(text) {
  const bytes = utf8Bytes(String(text || ''));
  let version = 0;
  for (let v = 1; v <= 10; v++) {
    const info = VERSIONS[v];
    const dataCw = info.blocks.reduce((a, b, i) => a + b * info.data[i], 0);
    const headerBits = 4 + (v >= 10 ? 16 : 8);
    if (dataCw * 8 >= headerBits + bytes.length * 8 + 4) { version = v; break; }
  }
  if (!version) throw new Error('QR: text too long');
  const codewords = buildCodewords(bytes, version);
  let best = null, bestScore = Infinity, bestMask = 0;
  for (let mask = 0; mask < 8; mask++) {
    const m = buildMatrix(version, codewords, mask);
    const sc = penalty(m);
    if (sc < bestScore) { bestScore = sc; best = m; bestMask = mask; }
  }
  return { size: best.length, modules: best, version, mask: bestMask };
}

// Render a QR to a canvas element (white quiet zone + dark modules for reliable camera scanning)
export function drawQR(canvas, text, opts = {}) {
  const qr = encodeQR(text);
  const quiet = opts.quiet != null ? opts.quiet : 4;
  const total = qr.size + quiet * 2;
  const px = opts.pixelSize || 0;
  const scale = px ? px / total : Math.max(2, Math.floor((opts.size || 240) / total));
  const dim = Math.round(total * scale);
  canvas.width = dim; canvas.height = dim;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = opts.light || '#ffffff';
  ctx.fillRect(0, 0, dim, dim);
  ctx.fillStyle = opts.dark || '#070910';
  for (let r = 0; r < qr.size; r++) for (let c = 0; c < qr.size; c++) {
    if (qr.modules[r][c]) ctx.fillRect(Math.round((c + quiet) * scale), Math.round((r + quiet) * scale), Math.ceil(scale), Math.ceil(scale));
  }
  return qr;
}
