// Compact QR Code Model 2 encoder (byte mode, ECC M) for Cloudflare Workers.
// Zero Node-only dependencies. Versions 1-20 cover Swiss QR-bill payloads.

const ECC_M_BLOCKS = [
  null,
  { ec: 10, groups: [[1, 16]] },
  { ec: 16, groups: [[1, 28]] },
  { ec: 26, groups: [[1, 44]] },
  { ec: 18, groups: [[2, 32]] },
  { ec: 24, groups: [[2, 43]] },
  { ec: 16, groups: [[4, 27]] },
  { ec: 18, groups: [[4, 31]] },
  { ec: 22, groups: [[2, 38], [2, 39]] },
  { ec: 22, groups: [[3, 36], [2, 37]] },
  { ec: 26, groups: [[4, 43], [1, 44]] },
  { ec: 30, groups: [[1, 50], [4, 51]] },
  { ec: 22, groups: [[6, 36], [2, 37]] },
  { ec: 22, groups: [[8, 37], [1, 38]] },
  { ec: 24, groups: [[4, 40], [5, 41]] },
  { ec: 24, groups: [[5, 41], [5, 42]] },
  { ec: 28, groups: [[7, 45], [3, 46]] },
  { ec: 28, groups: [[10, 46], [1, 47]] },
  { ec: 26, groups: [[9, 43], [4, 44]] },
  { ec: 26, groups: [[3, 44], [11, 45]] },
  { ec: 26, groups: [[3, 41], [13, 42]] }
];

const ALIGNMENT = [
  null, [], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34],
  [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50], [6, 30, 54],
  [6, 32, 58], [6, 34, 62], [6, 26, 46, 66], [6, 26, 48, 70],
  [6, 26, 50, 74], [6, 30, 54, 78], [6, 30, 56, 82], [6, 30, 58, 86],
  [6, 34, 62, 90]
];

const FORMAT_M = [
  0x5412, 0x5125, 0x5e7c, 0x5b4b, 0x45f9, 0x40ce, 0x4f97, 0x4aa0
];

const VERSION_INFO = {
  7: 0x07c94, 8: 0x085bc, 9: 0x09a99, 10: 0x0a4d3, 11: 0x0bbf6,
  12: 0x0c762, 13: 0x0d847, 14: 0x0e60d, 15: 0x0f928, 16: 0x10b78,
  17: 0x1145d, 18: 0x12a17, 19: 0x13532, 20: 0x149a6
};

const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i += 1) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i += 1) GF_EXP[i] = GF_EXP[i - 255];
})();

function gfMul(a, b) {
  if (!a || !b) return 0;
  return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function rsGenerator(degree) {
  let poly = [1];
  for (let i = 0; i < degree; i += 1) {
    const next = new Array(poly.length + 1).fill(0);
    for (let j = 0; j < poly.length; j += 1) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], GF_EXP[i]);
    }
    poly = next;
  }
  return poly;
}

function rsEncode(data, ecCount) {
  const gen = rsGenerator(ecCount);
  const ecc = new Array(ecCount).fill(0);
  for (const byte of data) {
    const factor = byte ^ ecc[0];
    ecc.shift();
    ecc.push(0);
    if (!factor) continue;
    for (let i = 0; i < ecCount; i += 1) {
      ecc[i] ^= gfMul(gen[i + 1], factor);
    }
  }
  return ecc;
}

function dataCapacityBytes(version) {
  const spec = ECC_M_BLOCKS[version];
  let total = 0;
  for (const [count, dataCw] of spec.groups) total += count * dataCw;
  const headerBits = 4 + (version >= 10 ? 16 : 8);
  return Math.floor((total * 8 - headerBits) / 8);
}

function chooseVersion(byteLength) {
  for (let version = 1; version <= 20; version += 1) {
    if (byteLength <= dataCapacityBytes(version)) return version;
  }
  throw new Error('QR payload is too large');
}

function encodeData(bytes, version) {
  const spec = ECC_M_BLOCKS[version];
  let dataCw = 0;
  for (const [count, size] of spec.groups) dataCw += count * size;
  const bits = [];
  const pushBits = (value, length) => {
    for (let i = length - 1; i >= 0; i -= 1) bits.push((value >>> i) & 1);
  };
  pushBits(0b0100, 4);
  pushBits(bytes.length, version >= 10 ? 16 : 8);
  for (const byte of bytes) pushBits(byte, 8);
  const capacity = dataCw * 8;
  const terminator = Math.min(4, capacity - bits.length);
  for (let i = 0; i < terminator; i += 1) bits.push(0);
  while (bits.length % 8) bits.push(0);
  const data = [];
  for (let i = 0; i < bits.length; i += 8) {
    let value = 0;
    for (let j = 0; j < 8; j += 1) value = (value << 1) | bits[i + j];
    data.push(value);
  }
  const pads = [0xec, 0x11];
  let padIndex = 0;
  while (data.length < dataCw) {
    data.push(pads[padIndex % 2]);
    padIndex += 1;
  }
  return data;
}

function interleave(data, version) {
  const spec = ECC_M_BLOCKS[version];
  const blocks = [];
  let offset = 0;
  for (const [count, size] of spec.groups) {
    for (let i = 0; i < count; i += 1) {
      const slice = data.slice(offset, offset + size);
      offset += size;
      blocks.push({ data: slice, ecc: rsEncode(slice, spec.ec) });
    }
  }
  const out = [];
  const maxData = Math.max(...blocks.map((block) => block.data.length));
  for (let i = 0; i < maxData; i += 1) {
    for (const block of blocks) {
      if (i < block.data.length) out.push(block.data[i]);
    }
  }
  for (let i = 0; i < spec.ec; i += 1) {
    for (const block of blocks) out.push(block.ecc[i]);
  }
  return out;
}

function sizeFor(version) {
  return 21 + (version - 1) * 4;
}

function makeMatrix(size) {
  return Array.from({ length: size }, () => Array(size).fill(null));
}

function placeFinder(matrix, row, col) {
  for (let r = -1; r <= 7; r += 1) {
    for (let c = -1; c <= 7; c += 1) {
      const rr = row + r;
      const cc = col + c;
      if (rr < 0 || cc < 0 || rr >= matrix.length || cc >= matrix.length) continue;
      const inOuter = r >= 0 && r <= 6 && c >= 0 && c <= 6;
      const dark = inOuter && (r === 0 || r === 6 || c === 0 || c === 6 || (r >= 2 && r <= 4 && c >= 2 && c <= 4));
      matrix[rr][cc] = dark ? 1 : 0;
    }
  }
}

function placeAlignment(matrix, version) {
  const positions = ALIGNMENT[version];
  const size = matrix.length;
  for (const row of positions) {
    for (const col of positions) {
      if (matrix[row][col] !== null) continue;
      for (let r = -2; r <= 2; r += 1) {
        for (let c = -2; c <= 2; c += 1) {
          const dark = Math.max(Math.abs(r), Math.abs(c)) !== 1;
          matrix[row + r][col + c] = dark ? 1 : 0;
        }
      }
    }
  }
  for (let i = 8; i < size - 8; i += 1) {
    if (matrix[6][i] === null) matrix[6][i] = i % 2 === 0 ? 1 : 0;
    if (matrix[i][6] === null) matrix[i][6] = i % 2 === 0 ? 1 : 0;
  }
}

function reserveFormat(matrix) {
  const size = matrix.length;
  for (let i = 0; i < 9; i += 1) {
    if (matrix[8][i] === null) matrix[8][i] = 0;
    if (matrix[i][8] === null) matrix[i][8] = 0;
  }
  for (let i = 0; i < 8; i += 1) {
    if (matrix[8][size - 1 - i] === null) matrix[8][size - 1 - i] = 0;
    if (matrix[size - 1 - i][8] === null) matrix[size - 1 - i][8] = 0;
  }
  matrix[size - 8][8] = 1;
}

function placeVersion(matrix, version) {
  if (version < 7) return;
  const bits = VERSION_INFO[version];
  const size = matrix.length;
  for (let i = 0; i < 18; i += 1) {
    const bit = (bits >>> i) & 1;
    const r = Math.floor(i / 3);
    const c = i % 3;
    matrix[r][size - 11 + c] = bit;
    matrix[size - 11 + c][r] = bit;
  }
}

function maskBit(mask, row, col) {
  switch (mask) {
    case 0: return (row + col) % 2 === 0;
    case 1: return row % 2 === 0;
    case 2: return col % 3 === 0;
    case 3: return (row + col) % 3 === 0;
    case 4: return (Math.floor(row / 2) + Math.floor(col / 3)) % 2 === 0;
    case 5: return ((row * col) % 2) + ((row * col) % 3) === 0;
    case 6: return (((row * col) % 2) + ((row * col) % 3)) % 2 === 0;
    default: return (((row + col) % 2) + ((row * col) % 3)) % 2 === 0;
  }
}

function placeData(matrix, codewords) {
  const size = matrix.length;
  const bits = [];
  for (const byte of codewords) {
    for (let i = 7; i >= 0; i -= 1) bits.push((byte >>> i) & 1);
  }
  let bitIndex = 0;
  let upward = true;
  for (let col = size - 1; col > 0; col -= 2) {
    if (col === 6) col -= 1;
    for (let i = 0; i < size; i += 1) {
      const row = upward ? size - 1 - i : i;
      for (let dc = 0; dc < 2; dc += 1) {
        const c = col - dc;
        if (matrix[row][c] !== null) continue;
        matrix[row][c] = bitIndex < bits.length ? bits[bitIndex] : 0;
        bitIndex += 1;
      }
    }
    upward = !upward;
  }
}

function applyMask(matrix, reserved, mask) {
  const size = matrix.length;
  const out = matrix.map((row) => row.slice());
  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c < size; c += 1) {
      if (reserved[r][c]) continue;
      if (maskBit(mask, r, c)) out[r][c] ^= 1;
    }
  }
  return out;
}

function placeFormat(matrix, mask) {
  const bits = FORMAT_M[mask];
  const size = matrix.length;
  const positionsA = [
    [8, 0], [8, 1], [8, 2], [8, 3], [8, 4], [8, 5], [8, 7], [8, 8],
    [7, 8], [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8]
  ];
  const positionsB = [
    [size - 1, 8], [size - 2, 8], [size - 3, 8], [size - 4, 8],
    [size - 5, 8], [size - 6, 8], [size - 7, 8],
    [8, size - 8], [8, size - 7], [8, size - 6], [8, size - 5],
    [8, size - 4], [8, size - 3], [8, size - 2], [8, size - 1]
  ];
  for (let i = 0; i < 15; i += 1) {
    const bit = (bits >>> (14 - i)) & 1;
    matrix[positionsA[i][0]][positionsA[i][1]] = bit;
    matrix[positionsB[i][0]][positionsB[i][1]] = bit;
  }
}

function penalty(matrix) {
  const size = matrix.length;
  let score = 0;
  for (let r = 0; r < size; r += 1) {
    let run = 1;
    for (let c = 1; c < size; c += 1) {
      if (matrix[r][c] === matrix[r][c - 1]) run += 1;
      else {
        if (run >= 5) score += 3 + (run - 5);
        run = 1;
      }
    }
    if (run >= 5) score += 3 + (run - 5);
  }
  for (let c = 0; c < size; c += 1) {
    let run = 1;
    for (let r = 1; r < size; r += 1) {
      if (matrix[r][c] === matrix[r - 1][c]) run += 1;
      else {
        if (run >= 5) score += 3 + (run - 5);
        run = 1;
      }
    }
    if (run >= 5) score += 3 + (run - 5);
  }
  for (let r = 0; r < size - 1; r += 1) {
    for (let c = 0; c < size - 1; c += 1) {
      const v = matrix[r][c];
      if (v === matrix[r][c + 1] && v === matrix[r + 1][c] && v === matrix[r + 1][c + 1]) score += 3;
    }
  }
  const finder = [1, 0, 1, 1, 1, 0, 1, 0, 0, 0, 0];
  const finderRev = [0, 0, 0, 0, 1, 0, 1, 1, 1, 0, 1];
  const match = (line, pattern, start) => pattern.every((bit, i) => line[start + i] === bit);
  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c <= size - 11; c += 1) {
      if (match(matrix[r], finder, c) || match(matrix[r], finderRev, c)) score += 40;
    }
  }
  for (let c = 0; c < size; c += 1) {
    const col = matrix.map((row) => row[c]);
    for (let r = 0; r <= size - 11; r += 1) {
      if (match(col, finder, r) || match(col, finderRev, r)) score += 40;
    }
  }
  let dark = 0;
  for (const row of matrix) for (const cell of row) dark += cell;
  const percent = (dark * 100) / (size * size);
  score += Math.floor(Math.abs(percent - 50) / 5) * 10;
  return score;
}

export function encodeQrModules(text) {
  const bytes = Array.from(new TextEncoder().encode(String(text || '')));
  const version = chooseVersion(bytes.length);
  const data = encodeData(bytes, version);
  const codewords = interleave(data, version);
  const size = sizeFor(version);
  const base = makeMatrix(size);
  placeFinder(base, 0, 0);
  placeFinder(base, 0, size - 7);
  placeFinder(base, size - 7, 0);
  placeAlignment(base, version);
  reserveFormat(base);
  placeVersion(base, version);
  const reserved = base.map((row) => row.map((cell) => cell !== null));
  placeData(base, codewords);
  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c < size; c += 1) {
      if (base[r][c] === null) base[r][c] = 0;
    }
  }

  let best = null;
  let bestScore = Infinity;
  for (let mask = 0; mask < 8; mask += 1) {
    const masked = applyMask(base, reserved, mask);
    placeFormat(masked, mask);
    const score = penalty(masked);
    if (score < bestScore) {
      bestScore = score;
      best = masked;
    }
  }
  return { version, size, modules: best };
}

function swissCrossSvg(cx, cy, size) {
  const box = size * 0.18;
  const x = cx - box / 2;
  const y = cy - box / 2;
  const arm = box * 0.22;
  const inset = box * 0.18;
  return [
    `<rect x="${x}" y="${y}" width="${box}" height="${box}" fill="#ffffff"/>`,
    `<rect x="${x + inset}" y="${y + inset}" width="${box - inset * 2}" height="${box - inset * 2}" fill="#D52B1E"/>`,
    `<rect x="${cx - arm / 2}" y="${y + box * 0.28}" width="${arm}" height="${box * 0.44}" fill="#ffffff"/>`,
    `<rect x="${x + box * 0.28}" y="${cy - arm / 2}" width="${box * 0.44}" height="${arm}" fill="#ffffff"/>`
  ].join('');
}

export function qrSvg(text, options = {}) {
  const { size, modules } = encodeQrModules(text);
  const quiet = 4;
  const dim = size + quiet * 2;
  const scale = Number(options.scale) || 4;
  const pixel = dim * scale;
  const parts = [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${dim} ${dim}" width="${pixel}" height="${pixel}" role="img" aria-label="${options.label || 'QR code'}">`,
    `<rect width="${dim}" height="${dim}" fill="#ffffff"/>`
  ];
  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c < size; c += 1) {
      if (modules[r][c]) {
        parts.push(`<rect x="${c + quiet}" y="${r + quiet}" width="1" height="1" fill="#000000"/>`);
      }
    }
  }
  if (options.swissCross) {
    parts.push(swissCrossSvg(dim / 2, dim / 2, dim));
  }
  parts.push('</svg>');
  return parts.join('');
}

export function qrHasFinderPatterns(modules) {
  const size = modules.length;
  const check = (row, col) => {
    for (let r = 0; r < 7; r += 1) {
      for (let c = 0; c < 7; c += 1) {
        const dark = r === 0 || r === 6 || c === 0 || c === 6 || (r >= 2 && r <= 4 && c >= 2 && c <= 4);
        if (Boolean(modules[row + r][col + c]) !== dark) return false;
      }
    }
    return true;
  };
  return check(0, 0) && check(0, size - 7) && check(size - 7, 0);
}
