/* X助手 · 二维码生成（干净室自写，按 ISO/IEC 18004 公开规格实现）
 * 字节模式、纠错等级 M、版本 1–10，足够放一条官网链接。
 * 纯函数：encode(text) -> boolean[][]（true=深色模块，不含静区），调用方自行绘制。
 * 不碰 DOM/网络/存储。 */
(function (root) {
  'use strict';

  // 每版：[总码字, 每块纠错码字, [[块数, 每块数据码字], ...]]（纠错等级 M）
  const TABLE = [
    null,
    [26, 10, [[1, 16]]],
    [44, 16, [[1, 28]]],
    [70, 26, [[1, 44]]],
    [100, 18, [[2, 32]]],
    [134, 24, [[2, 43]]],
    [172, 16, [[4, 27]]],
    [196, 18, [[4, 31]]],
    [242, 22, [[2, 38], [2, 39]]],
    [292, 22, [[3, 36], [2, 37]]],
    [346, 26, [[4, 43], [1, 44]]]
  ];
  const ALIGN = [null, [], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34],
    [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50]];
  const REMAINDER = [0, 0, 7, 7, 7, 7, 7, 0, 0, 0, 0];

  // GF(256)，本原多项式 x^8+x^4+x^3+x^2+1
  const EXP = new Array(512), LOG = new Array(256);
  (() => {
    let x = 1;
    for (let i = 0; i < 255; i++) { EXP[i] = x; LOG[x] = i; x <<= 1; if (x & 0x100) x ^= 0x11d; }
    for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255];
  })();
  const gfMul = (a, b) => (a && b) ? EXP[LOG[a] + LOG[b]] : 0;

  function rsDivisor(deg) {
    let poly = [1];
    for (let i = 0; i < deg; i++) {
      const next = new Array(poly.length + 1).fill(0);
      for (let j = 0; j < poly.length; j++) {
        next[j] ^= gfMul(poly[j], EXP[i]);
        next[j + 1] ^= poly[j];
      }
      poly = next;
    }
    return poly; // 低次在前，最高次系数为 1
  }
  function rsRemainder(data, divisor) {
    const deg = divisor.length - 1;
    const res = new Array(deg).fill(0);
    data.forEach((b) => {
      const factor = b ^ res.shift();
      res.push(0);
      for (let i = 0; i < deg; i++) res[i] ^= gfMul(divisor[deg - 1 - i], factor);
    });
    return res;
  }

  function utf8Bytes(text) {
    const out = [];
    const s = String(text || '');
    for (let i = 0; i < s.length; i++) {
      let cp = s.codePointAt(i);
      if (cp > 0xffff) i++;
      if (cp < 0x80) out.push(cp);
      else if (cp < 0x800) out.push(0xc0 | (cp >> 6), 0x80 | (cp & 0x3f));
      else if (cp < 0x10000) out.push(0xe0 | (cp >> 12), 0x80 | ((cp >> 6) & 0x3f), 0x80 | (cp & 0x3f));
      else out.push(0xf0 | (cp >> 18), 0x80 | ((cp >> 12) & 0x3f), 0x80 | ((cp >> 6) & 0x3f), 0x80 | (cp & 0x3f));
    }
    return out;
  }

  function dataCodewords(bytes, version) {
    const totalData = TABLE[version][2].reduce((s, g) => s + g[0] * g[1], 0);
    const bits = [];
    const put = (val, len) => { for (let i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1); };
    put(0b0100, 4);                       // 字节模式
    put(bytes.length, version >= 10 ? 16 : 8);
    bytes.forEach((b) => put(b, 8));
    const cap = totalData * 8;
    put(0, Math.min(4, cap - bits.length)); // 终止符
    while (bits.length % 8) bits.push(0);
    const out = [];
    for (let i = 0; i < bits.length; i += 8) {
      let v = 0;
      for (let j = 0; j < 8; j++) v = (v << 1) | bits[i + j];
      out.push(v);
    }
    for (let pad = 0xec; out.length < totalData; pad ^= 0xec ^ 0x11) out.push(pad);
    return out;
  }

  function interleave(data, version) {
    const [, ecLen, groups] = TABLE[version];
    const divisor = rsDivisor(ecLen);
    const blocks = [];
    let at = 0;
    groups.forEach(([count, len]) => {
      for (let i = 0; i < count; i++) {
        const block = data.slice(at, at + len); at += len;
        blocks.push({ data: block, ec: rsRemainder(block, divisor) });
      }
    });
    const out = [];
    const maxLen = Math.max.apply(null, blocks.map((b) => b.data.length));
    for (let i = 0; i < maxLen; i++) blocks.forEach((b) => { if (i < b.data.length) out.push(b.data[i]); });
    for (let i = 0; i < ecLen; i++) blocks.forEach((b) => out.push(b.ec[i]));
    return out;
  }

  function buildMatrix(version, codewords, mask) {
    const size = version * 4 + 17;
    const mod = Array.from({ length: size }, () => new Array(size).fill(null));
    const set = (x, y, v) => { if (x >= 0 && x < size && y >= 0 && y < size) mod[y][x] = v; };
    // 定位图案 + 分隔区
    const finder = (cx, cy) => {
      for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
        const d = Math.max(Math.abs(dx), Math.abs(dy));
        set(cx + dx, cy + dy, d !== 2 && d !== 4);
      }
    };
    finder(3, 3); finder(size - 4, 3); finder(3, size - 4);
    // 校正图案
    const centers = ALIGN[version];
    centers.forEach((cy, iy) => centers.forEach((cx, ix) => {
      // 只跳过与三个定位图案重叠的角组合；落在时序线上的校正图案照常画（覆盖该段时序）。
      const last = centers.length - 1;
      if ((ix === 0 && iy === 0) || (ix === last && iy === 0) || (ix === 0 && iy === last)) return;
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
        set(cx + dx, cy + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
      }
    }));
    // 时序图案
    for (let i = 0; i < size; i++) {
      if (mod[6][i] === null) mod[6][i] = i % 2 === 0;
      if (mod[i][6] === null) mod[i][6] = i % 2 === 0;
    }
    // 格式信息占位 + 暗模块
    for (let i = 0; i < 9; i++) {
      if (mod[8][i] === null) mod[8][i] = false;
      if (mod[i][8] === null) mod[i][8] = false;
    }
    for (let i = 0; i < 8; i++) {
      if (mod[8][size - 1 - i] === null) mod[8][size - 1 - i] = false;
      if (mod[size - 1 - i][8] === null) mod[size - 1 - i][8] = false;
    }
    mod[size - 8][8] = true;
    // 版本信息（v>=7）
    if (version >= 7) {
      let rem = version;
      for (let i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25);
      const bits = (version << 12) | (rem & 0xfff);
      for (let i = 0; i < 18; i++) {
        const bit = ((bits >>> i) & 1) === 1;
        mod[Math.floor(i / 3)][size - 11 + (i % 3)] = bit;
        mod[size - 11 + (i % 3)][Math.floor(i / 3)] = bit;
      }
    }
    // 数据位（之字形，自右下起，跳过第 6 列）
    const bits = [];
    codewords.forEach((b) => { for (let i = 7; i >= 0; i--) bits.push((b >>> i) & 1); });
    for (let i = 0; i < REMAINDER[version]; i++) bits.push(0);
    let at = 0;
    for (let right = size - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      for (let vert = 0; vert < size; vert++) {
        for (let j = 0; j < 2; j++) {
          const x = right - j;
          const upward = ((right + 1) & 2) === 0;
          const y = upward ? size - 1 - vert : vert;
          if (mod[y][x] === null) {
            let bit = at < bits.length ? bits[at++] === 1 : false;
            if (maskBit(mask, x, y)) bit = !bit;
            mod[y][x] = bit;
          }
        }
      }
    }
    drawFormat(mod, size, mask);
    return mod;
  }

  function maskBit(mask, x, y) {
    switch (mask) {
      case 0: return (x + y) % 2 === 0;
      case 1: return y % 2 === 0;
      case 2: return x % 3 === 0;
      case 3: return (x + y) % 3 === 0;
      case 4: return (Math.floor(y / 2) + Math.floor(x / 3)) % 2 === 0;
      case 5: { const p = x * y; return p % 2 + p % 3 === 0; }
      case 6: { const p = x * y; return (p % 2 + p % 3) % 2 === 0; }
      default: return ((x + y) % 2 + (x * y) % 3) % 2 === 0;
    }
  }

  function drawFormat(mod, size, mask) {
    const data = mask; // 纠错等级 M 的指示位为 00
    let rem = data;
    for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
    const bits = ((data << 10) | (rem & 0x3ff)) ^ 0x5412;
    const bit = (i) => ((bits >>> i) & 1) === 1;
    for (let i = 0; i <= 5; i++) mod[i][8] = bit(i);
    mod[7][8] = bit(6); mod[8][8] = bit(7); mod[8][7] = bit(8);
    for (let i = 9; i < 15; i++) mod[8][14 - i] = bit(i);
    for (let i = 0; i < 8; i++) mod[8][size - 1 - i] = bit(i);
    for (let i = 8; i < 15; i++) mod[size - 15 + i][8] = bit(i);
    mod[size - 8][8] = true;
  }

  function penalty(mod) {
    const size = mod.length;
    let score = 0;
    const runPenalty = (line) => {
      let s = 0, run = 1;
      for (let i = 1; i <= line.length; i++) {
        if (i < line.length && line[i] === line[i - 1]) run++;
        else { if (run >= 5) s += 3 + (run - 5); run = 1; }
      }
      return s;
    };
    for (let y = 0; y < size; y++) {
      score += runPenalty(mod[y]);
      score += runPenalty(mod.map((row) => row[y]));
    }
    for (let y = 0; y < size - 1; y++) for (let x = 0; x < size - 1; x++) {
      const v = mod[y][x];
      if (v === mod[y][x + 1] && v === mod[y + 1][x] && v === mod[y + 1][x + 1]) score += 3;
    }
    const patA = [true, false, true, true, true, false, true, false, false, false, false];
    const patB = [false, false, false, false, true, false, true, true, true, false, true];
    const matchAt = (line, at, pat) => pat.every((v, i) => line[at + i] === v);
    for (let y = 0; y < size; y++) {
      const col = mod.map((row) => row[y]);
      for (let x = 0; x + 11 <= size; x++) {
        if (matchAt(mod[y], x, patA) || matchAt(mod[y], x, patB)) score += 40;
        if (matchAt(col, x, patA) || matchAt(col, x, patB)) score += 40;
      }
    }
    let dark = 0;
    mod.forEach((row) => row.forEach((v) => { if (v) dark++; }));
    const pct = dark * 100 / (size * size);
    score += Math.floor(Math.abs(pct - 50) / 5) * 10;
    return score;
  }

  /** 编码文本；超长（>版本10 M 容量）返回 null。 */
  function encode(text) {
    const bytes = utf8Bytes(text);
    for (let version = 1; version <= 10; version++) {
      const totalData = TABLE[version][2].reduce((s, g) => s + g[0] * g[1], 0);
      const needBits = 4 + (version >= 10 ? 16 : 8) + bytes.length * 8;
      if (needBits > totalData * 8) continue;
      const codewords = interleave(dataCodewords(bytes, version), version);
      let best = null, bestScore = Infinity;
      for (let mask = 0; mask < 8; mask++) {
        const mod = buildMatrix(version, codewords, mask);
        const s = penalty(mod);
        if (s < bestScore) { bestScore = s; best = mod; }
      }
      return best;
    }
    return null;
  }

  /** 矩阵转 SVG 字符串（带静区），供面板直接内嵌。 */
  function toSvg(text, px) {
    const mod = encode(text);
    if (!mod) return '';
    const size = mod.length, quiet = 2, total = size + quiet * 2;
    const w = px || 72;
    let d = '';
    mod.forEach((row, y) => row.forEach((v, x) => { if (v) d += 'M' + (x + quiet) + ' ' + (y + quiet) + 'h1v1h-1z'; }));
    return '<svg width="' + w + '" height="' + w + '" viewBox="0 0 ' + total + ' ' + total + '" role="img" aria-label="QR">' +
      '<rect width="' + total + '" height="' + total + '" fill="#fff"/><path d="' + d + '" fill="#111"/></svg>';
  }

  const api = { encode, toSvg };
  root.XAM = root.XAM || {};
  root.XAM.QrCore = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
