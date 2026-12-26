/* X助手 · 二维码生成（照搬 XGuru 0.1.29 src/content/qr.js，AGPL-3.0，保留署名；
 * 字节模式、纠错 L/M/Q/H 优先 H 自动降级、版本 1–10、草料风 draw 绘制；
 * toSvg 为咱们既有绘制助手，encode 超长返回 null 为既有契约）
 * 纯函数：encode(text) -> boolean[][]（true=深色模块，不含静区）。 */
(function (root) {
  'use strict';

  // 纠错参数表（下标 1..10 为版本号），format 为 2-bit 格式信息纠错指示位
  const ECC_LEVELS = {
    L: { format: 1, ecc: [-1, 7, 10, 15, 20, 26, 18, 20, 24, 30, 18], blocks: [-1, 1, 1, 1, 1, 1, 2, 2, 2, 2, 4] },
    M: { format: 0, ecc: [-1, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26], blocks: [-1, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5] },
    Q: { format: 3, ecc: [-1, 13, 22, 18, 26, 18, 24, 18, 22, 20, 24], blocks: [-1, 1, 1, 2, 2, 4, 4, 6, 6, 8, 8] },
    H: { format: 2, ecc: [-1, 17, 28, 22, 16, 22, 28, 26, 26, 24, 28], blocks: [-1, 1, 1, 2, 4, 4, 4, 5, 6, 8, 8] },
  };
  const ECC_ORDER = ['H', 'Q', 'M', 'L'];

  function rawModules(ver) {
    let r = (16 * ver + 128) * ver + 64;
    if (ver >= 2) {
      const n = Math.floor(ver / 7) + 2;
      r -= (25 * n - 10) * n - 55;
      if (ver >= 7) r -= 36;
    }
    return r;
  }

  function dataCodewords(ver, spec) {
    return Math.floor(rawModules(ver) / 8) - spec.ecc[ver] * spec.blocks[ver];
  }

  function gfMul(x, y) {
    let z = 0;
    for (let i = 7; i >= 0; i--) {
      z = (z << 1) ^ ((z >>> 7) * 0x11d);
      z ^= ((y >>> i) & 1) * x;
    }
    return z & 0xff;
  }

  function rsDivisor(degree) {
    const r = new Array(degree).fill(0);
    r[degree - 1] = 1;
    let root = 1;
    for (let i = 0; i < degree; i++) {
      for (let j = 0; j < degree; j++) {
        r[j] = gfMul(r[j], root);
        if (j + 1 < degree) r[j] ^= r[j + 1];
      }
      root = gfMul(root, 0x02);
    }
    return r;
  }

  function rsRemainder(data, div) {
    const r = new Array(div.length).fill(0);
    for (const b of data) {
      const f = b ^ r.shift();
      r.push(0);
      div.forEach((c, i) => { r[i] ^= gfMul(c, f); });
    }
    return r;
  }

  function alignPositions(ver) {
    if (ver === 1) return [];
    const n = Math.floor(ver / 7) + 2;
    const step = Math.ceil((ver * 4 + 4) / (n * 2 - 2)) * 2;
    const out = [6];
    for (let pos = ver * 4 + 10; out.length < n; pos -= step) out.splice(1, 0, pos);
    return out;
  }

  function pickVersionAndLevel(byteLen, requestedEcc) {
    const candidates = requestedEcc ? [requestedEcc] : ECC_ORDER;
    for (const ecc of candidates) {
      const spec = ECC_LEVELS[ecc];
      for (let ver = 1; ver <= 10; ver++) {
        const countBits = ver <= 9 ? 8 : 16;
        if (4 + countBits + byteLen * 8 <= dataCodewords(ver, spec) * 8) {
          return { ver, ecc, spec, countBits };
        }
      }
    }
    return null;
  }

  function encode(text, opts) {
    if (text == null || String(text) === '') throw new Error('QR: empty text');
    const rawOpts = typeof opts === 'string' ? { ecc: opts } : (opts || {});
    let requestedEcc = null;
    if (rawOpts.ecc != null) {
      requestedEcc = String(rawOpts.ecc).toUpperCase();
      if (!ECC_LEVELS[requestedEcc]) throw new Error('QR: invalid ECC level');
    }

    const bytes = Array.from(new TextEncoder().encode(String(text)));
    const picked = pickVersionAndLevel(bytes.length, requestedEcc);
    if (!picked) throw new Error('QR: text too long');

    const { ver, ecc, spec, countBits } = picked;
    const size = ver * 4 + 17;
    const dcw = dataCodewords(ver, spec);

    // 1) 数据比特
    const bits = [];
    const put = (v, n) => { for (let i = n - 1; i >= 0; i--) bits.push((v >>> i) & 1); };
    put(4, 4);
    put(bytes.length, countBits);
    bytes.forEach((b) => put(b, 8));
    const cap = dcw * 8;
    put(0, Math.min(4, cap - bits.length));
    put(0, (8 - (bits.length % 8)) % 8);
    const data = [];
    for (let i = 0; i < bits.length; i += 8) data.push(parseInt(bits.slice(i, i + 8).join(''), 2));
    for (let pad = 0xec; data.length < dcw; pad ^= 0xec ^ 0x11) data.push(pad);

    // 2) 分块纠错并交织
    const nb = spec.blocks[ver];
    const eccLen = spec.ecc[ver];
    const rawCw = Math.floor(rawModules(ver) / 8);
    const nShort = nb - (rawCw % nb);
    const shortLen = Math.floor(rawCw / nb);
    const div = rsDivisor(eccLen);
    const blocks = [];
    for (let i = 0, k = 0; i < nb; i++) {
      const dat = data.slice(k, k + shortLen - eccLen + (i < nShort ? 0 : 1));
      k += dat.length;
      const rem = rsRemainder(dat, div);
      if (i < nShort) dat.push(0);
      blocks.push(dat.concat(rem));
    }
    const cw = [];
    for (let i = 0; i < blocks[0].length; i++) {
      for (let j = 0; j < nb; j++) {
        if (i !== shortLen - eccLen || j >= nShort) cw.push(blocks[j][i]);
      }
    }

    // 3) 功能图形
    const mod = Array.from({ length: size }, () => new Array(size).fill(false));
    const fn = Array.from({ length: size }, () => new Array(size).fill(false));
    const setF = (x, y, dark) => { mod[y][x] = dark; fn[y][x] = true; };
    for (let i = 0; i < size; i++) {
      setF(6, i, i % 2 === 0);
      setF(i, 6, i % 2 === 0);
    }
    const finder = (cx, cy) => {
      for (let dy = -4; dy <= 4; dy++) {
        for (let dx = -4; dx <= 4; dx++) {
          const d = Math.max(Math.abs(dx), Math.abs(dy));
          const x = cx + dx;
          const y = cy + dy;
          if (x >= 0 && x < size && y >= 0 && y < size) setF(x, y, d !== 2 && d !== 4);
        }
      }
    };
    finder(3, 3);
    finder(size - 4, 3);
    finder(3, size - 4);
    const ap = alignPositions(ver);
    for (let i = 0; i < ap.length; i++) {
      for (let j = 0; j < ap.length; j++) {
        if ((i === 0 && j === 0) || (i === 0 && j === ap.length - 1) || (i === ap.length - 1 && j === 0)) continue;
        for (let dy = -2; dy <= 2; dy++) {
          for (let dx = -2; dx <= 2; dx++) setF(ap[i] + dx, ap[j] + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
        }
      }
    }
    const drawFormat = (mask) => {
      const d = (spec.format << 3) | mask;
      let rem = d;
      for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
      const b = ((d << 10) | rem) ^ 0x5412;
      const bit = (i) => ((b >>> i) & 1) !== 0;
      for (let i = 0; i <= 5; i++) setF(8, i, bit(i));
      setF(8, 7, bit(6));
      setF(8, 8, bit(7));
      setF(7, 8, bit(8));
      for (let i = 9; i < 15; i++) setF(14 - i, 8, bit(i));
      for (let i = 0; i < 8; i++) setF(size - 1 - i, 8, bit(i));
      for (let i = 8; i < 15; i++) setF(8, size - 15 + i, bit(i));
      setF(8, size - 8, true);
    };
    drawFormat(0);
    if (ver >= 7) {
      let rem = ver;
      for (let i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25);
      const b = (ver << 12) | rem;
      for (let i = 0; i < 18; i++) {
        const dark = ((b >>> i) & 1) !== 0;
        const a = size - 11 + (i % 3);
        const c = Math.floor(i / 3);
        setF(a, c, dark);
        setF(c, a, dark);
      }
    }

    // 4) 放置数据
    let bitIdx = 0;
    for (let right = size - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      for (let v = 0; v < size; v++) {
        for (let j = 0; j < 2; j++) {
          const x = right - j;
          const up = ((right + 1) & 2) === 0;
          const y = up ? size - 1 - v : v;
          if (!fn[y][x] && bitIdx < cw.length * 8) {
            mod[y][x] = ((cw[bitIdx >>> 3] >>> (7 - (bitIdx & 7))) & 1) !== 0;
            bitIdx++;
          }
        }
      }
    }

    // 5) 选掩码（按 ISO/IEC 18004 四项罚分打分）
    const maskFn = [
      (x, y) => (x + y) % 2 === 0,
      (x, y) => y % 2 === 0,
      (x) => x % 3 === 0,
      (x, y) => (x + y) % 3 === 0,
      (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0,
      (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0,
      (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0,
      (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0,
    ];
    const applyMask = (m) => {
      for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (!fn[y][x] && maskFn[m](x, y)) mod[y][x] = !mod[y][x];
    };
    const matchRule3 = (arr, idx) => {
      if (idx + 10 >= size) return false;
      const p1 = arr[idx] && !arr[idx + 1] && arr[idx + 2] && arr[idx + 3] && arr[idx + 4] && !arr[idx + 5] && arr[idx + 6] && !arr[idx + 7] && !arr[idx + 8] && !arr[idx + 9] && !arr[idx + 10];
      const p2 = !arr[idx] && !arr[idx + 1] && !arr[idx + 2] && !arr[idx + 3] && arr[idx + 4] && !arr[idx + 5] && arr[idx + 6] && arr[idx + 7] && arr[idx + 8] && !arr[idx + 9] && arr[idx + 10];
      return p1 || p2;
    };
    const colLine = new Array(size);
    const penalty = () => {
      let p = 0;
      let dark = 0;
      for (let a = 0; a < size; a++) {
        let rc = 0, cc = 0, rv = null, cv = null;
        for (let b = 0; b < size; b++) {
          const r = mod[a][b];
          const c = mod[b][a];
          colLine[b] = c;
          if (r) dark++;
          if (r === rv) { rc++; if (rc === 5) p += 3; else if (rc > 5) p++; } else { rv = r; rc = 1; }
          if (c === cv) { cc++; if (cc === 5) p += 3; else if (cc > 5) p++; } else { cv = c; cc = 1; }
        }
        for (let b = 0; b <= size - 11; b++) {
          if (matchRule3(mod[a], b)) p += 40;
          if (matchRule3(colLine, b)) p += 40;
        }
      }
      for (let y = 0; y < size - 1; y++) {
        for (let x = 0; x < size - 1; x++) {
          const c = mod[y][x];
          if (c === mod[y][x + 1] && c === mod[y + 1][x] && c === mod[y + 1][x + 1]) p += 3;
        }
      }
      const total = size * size;
      p += Math.max(0, Math.ceil(Math.abs(dark * 20 - total * 10) / total) - 1) * 10;
      return p;
    };

    let best = 0;
    let bestP = Infinity;
    for (let m = 0; m < 8; m++) {
      applyMask(m);
      drawFormat(m);
      const p = penalty();
      if (p < bestP) { bestP = p; best = m; }
      applyMask(m);
    }
    applyMask(best);
    drawFormat(best);

    Object.defineProperties(mod, {
      version: { value: ver, enumerable: false },
      ecc: { value: ecc, enumerable: false },
    });
    return mod;
  }

  /* ---------- 草料风格几何布局与渲染 ---------- */

  function rr(g, x, y, w, h, r) {
    // 第三十一轮 B：r 为 NaN 时 Math.min 透传 NaN，arcTo 全静默失效卡片消失
    const rad = Math.max(0, Math.min(Number.isFinite(r) ? r : 0, w / 2, h / 2));
    g.beginPath();
    g.moveTo(x + rad, y);
    g.arcTo(x + w, y, x + w, y + h, rad);
    g.arcTo(x + w, y + h, x, y + h, rad);
    g.arcTo(x, y + h, x, y, rad);
    g.arcTo(x, y, x + w, y, rad);
    g.closePath();
  }

  function rrCorners(g, x, y, w, h, rTL, rTR, rBR, rBL) {
    const maxR = Math.min(w, h) / 2;
    const tl = Math.min(maxR, Math.max(0, rTL));
    const tr = Math.min(maxR, Math.max(0, rTR));
    const br = Math.min(maxR, Math.max(0, rBR));
    const bl = Math.min(maxR, Math.max(0, rBL));
    g.beginPath();
    g.moveTo(x + tl, y);
    g.lineTo(x + w - tr, y);
    if (tr > 0) g.arcTo(x + w, y, x + w, y + tr, tr);
    else g.lineTo(x + w, y);
    g.lineTo(x + w, y + h - br);
    if (br > 0) g.arcTo(x + w, y + h, x + w - br, y + h, br);
    else g.lineTo(x + w, y + h);
    g.lineTo(x + bl, y + h);
    if (bl > 0) g.arcTo(x, y + h, x, y + h - bl, bl);
    else g.lineTo(x, y + h);
    g.lineTo(x, y + tl);
    if (tl > 0) g.arcTo(x, y, x + tl, y, tl);
    else g.lineTo(x, y);
    g.closePath();
  }

  function computeLayout(x, y, size, n, opts) {
    const o = opts || {};
    // 第二十八轮 C：几何入参消毒。NaN pad/quiet/logoRatio 此前一路污染
    // gx/gy/clearModules（布局对象全 NaN、draw 静默画空）；非有限值回默认。
    const fin = (v, d) => (Number.isFinite(v) ? v : d);
    const sz = Math.max(0, fin(size, 0));
    // 第三十一轮 B：pad 无上限时 cardSize 可达 2e9、静区被 pad 撑满；
    // pad 语义是卡边距，钳到不超过码尺寸本身（海报实参 12/140 不受影响）。
    const pad = Math.min(sz, Math.max(0, fin(o.pad, 12)));
    const nn = Math.max(1, Math.floor(fin(n, 1)));
    const cardX = fin(x, 0) - pad;
    const cardY = fin(y, 0) - pad;
    const cardSize = sz + pad * 2;
    // ISO/IEC 18004 静区须 ≥4 模块。原版默认 2.5：海报实测（qs140/pad12/
    // v4-H）白边只有 2.83 模块，且 cell 4.24 非整数使 gx 取整把定位眼
    // 角模块中心切成白色；抬到 4 后 cell 恰为整数 4、静区达标、角模块
    // 中心回黑。调用方传更小值也不得低于规范下限。
    // 第三十一轮 B：quietModules 无上限时 cell→0、全部模块压成一点不可扫；钳 4~16
    const minQuiet = Math.min(16, Math.max(4, fin(o.quietModules, 4)));
    const cell = Math.min(sz / nn, cardSize / (nn + minQuiet * 2));
    const matrixPx = cell * nn;
    const ox = cardX + (cardSize - matrixPx) / 2;
    const oy = cardY + (cardSize - matrixPx) / 2;

    const gx = new Array(nn + 1);
    const gy = new Array(nn + 1);
    for (let i = 0; i <= nn; i++) {
      gx[i] = Math.round(ox + i * cell);
      gy[i] = Math.round(oy + i * cell);
    }

    let clearModules = 0;
    let clearStart = -1;
    let clearEnd = -1;
    let clearCorners = false;
    if (o.logo !== false) {
      const ratio = Math.min(0.26, Math.max(0.18, fin(o.logoRatio, 0.24)));
      const raw = Math.round((nn * ratio - 1) / 2) * 2 + 1;
      const maxSafe = Math.max(0, nn - 18);
      if (maxSafe >= 5) {
        clearModules = Math.min(maxSafe, Math.max(5, raw));
        clearStart = (nn - clearModules) >> 1;
        clearEnd = clearStart + clearModules - 1;
      }
    }

    return {
      cardX,
      cardY,
      cardSize,
      pad,
      n: nn,
      cell,
      matrixPx,
      ox,
      oy,
      gx,
      gy,
      clearModules,
      clearStart,
      clearEnd,
      clearCorners,
    };
  }

  function drawFallbackLogo(g, ix, iy, iw, ih) {
    g.fillStyle = '#1d9bf0';
    g.fillRect(ix, iy, iw, ih);

    // 白色上升折线箭头 + 金色节点，贴合品牌图标
    g.save();
    g.strokeStyle = '#ffffff';
    g.lineWidth = Math.max(1.5, iw * 0.13);
    g.lineCap = 'round';
    g.lineJoin = 'round';
    g.beginPath();
    g.moveTo(ix + iw * 0.2, iy + ih * 0.72);
    g.lineTo(ix + iw * 0.42, iy + ih * 0.5);
    g.lineTo(ix + iw * 0.56, iy + ih * 0.62);
    g.lineTo(ix + iw * 0.76, iy + ih * 0.36);
    g.stroke();

    g.fillStyle = '#ffffff';
    g.beginPath();
    g.moveTo(ix + iw * 0.8, iy + ih * 0.28);
    g.lineTo(ix + iw * 0.56, iy + ih * 0.32);
    g.lineTo(ix + iw * 0.76, iy + ih * 0.52);
    g.closePath();
    g.fill();

    g.fillStyle = '#f59e0b';
    g.beginPath();
    g.arc(ix + iw * 0.81, iy + ih * 0.24, Math.max(1.2, iw * 0.09), 0, Math.PI * 2);
    g.fill();
    g.restore();
  }

  function draw(g, url, x, y, size, opts) {
    // 第二十八轮 C：无效画布/几何直接回 null 不落笔——NaN 坐标此前被
    // canvas 静默吞掉，海报上只剩空白卡位且调用方无从知晓。
    if (!g || !Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(size) || size <= 0) return null;
    const o = opts || {};
    const matrix = encode(url, o.ecc ? { ecc: o.ecc } : undefined);
    if (!matrix || !matrix.length) return null;

    const eccUsed = matrix.ecc || (o.ecc ? String(o.ecc).toUpperCase() : 'H');
    const allowLogo = o.logo !== false && (eccUsed === 'H' || eccUsed === 'Q');
    const layout = computeLayout(x, y, size, matrix.length, allowLogo ? o : Object.assign({}, o, { logo: false }));
    const { cardX, cardY, cardSize, n, cell, gx, gy, clearModules, clearStart, clearEnd, clearCorners } = layout;

    const bg = o.bg || '#ffffff';
    const fg = o.fg || '#0f1419';
    const cardRadius = o.cardRadius ?? Math.round(Math.min(22, cardSize * 0.14));

    // 1) 圆角卡片底托与可选阴影/边框
    g.save();
    if (o.shadow === 'card') {
      g.shadowColor = 'rgba(15, 20, 25, 0.05)';
      g.shadowBlur = 28;
      g.shadowOffsetY = 8;
    } else if (o.shadow) {
      g.shadowColor = 'rgba(15, 20, 25, 0.14)';
      g.shadowBlur = 16;
      g.shadowOffsetY = 4;
    }
    g.fillStyle = bg;
    rr(g, cardX, cardY, cardSize, cardSize, cardRadius);
    g.fill();
    g.restore();

    if (o.border) {
      g.save();
      g.strokeStyle = o.border;
      g.lineWidth = 1.5;
      rr(g, cardX + 0.75, cardY + 0.75, cardSize - 1.5, cardSize - 1.5, Math.max(0, cardRadius - 0.75));
      g.stroke();
      g.restore();
    }

    // 2) 三个草料圆角定位眼（整数网格对齐）
    for (const [fx, fy] of [[0, 0], [n - 7, 0], [0, n - 7]]) {
      const ex = gx[fx];
      const ey = gy[fy];
      const ew = gx[fx + 7] - ex;
      const eh = gy[fy + 7] - ey;
      g.fillStyle = fg;
      // 第二十八轮 C：外眼圆角 1.65→1.5 cell。1.65 时圆弧恰切过角模块
      // 中心（几何余量仅 0.02 cell），gx 整数取整即把角/边模块中心切白
      // （72px 实测 12 处、旧海报参数 3 处）；1.5 后 ≥72px 中心全黑。
      rr(g, ex, ey, ew, eh, cell * 1.5);
      g.fill();

      const mx = gx[fx + 1];
      const my = gy[fy + 1];
      const mw = gx[fx + 6] - mx;
      const mh = gy[fy + 6] - my;
      g.fillStyle = bg;
      rr(g, mx, my, mw, mh, cell * 1.05);
      g.fill();

      const ix = gx[fx + 2];
      const iy = gy[fy + 2];
      const iw = gx[fx + 5] - ix;
      const ih = gy[fy + 5] - iy;
      g.fillStyle = fg;
      rr(g, ix, iy, iw, ih, cell * 0.65);
      g.fill();
    }

    // 3) 高对比度连体微圆角数据码点（跳过定位眼与中心挖空窗口）
    const isFinder = (r, c) => (r < 7 && c < 7) || (r < 7 && c >= n - 7) || (r >= n - 7 && c < 7);
    const inClear = (r, c) => clearModules > 0 && r >= clearStart && r <= clearEnd && c >= clearStart && c <= clearEnd;
    const isDataDark = (r, c) => r >= 0 && r < n && c >= 0 && c < n && matrix[r][c] && !isFinder(r, c) && !inClear(r, c);

    g.fillStyle = fg;
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        if (!isDataDark(r, c)) continue;
        const up = isDataDark(r - 1, c);
        const down = isDataDark(r + 1, c);
        const left = isDataDark(r, c - 1);
        const right = isDataDark(r, c + 1);
        const x0 = gx[c];
        const y0 = gy[r];
        const w = gx[c + 1] - x0;
        const h = gy[r + 1] - y0;
        const rad = Math.min(w, h) * 0.32;
        rrCorners(
          g,
          x0,
          y0,
          w,
          h,
          !up && !left ? rad : 0,
          !up && !right ? rad : 0,
          !down && !right ? rad : 0,
          !down && !left ? rad : 0
        );
        g.fill();
      }
    }

    // 4) 中心圆角白底托 + 圆角品牌图标
    if (clearModules > 0 && allowLogo) {
      const cx0 = gx[clearStart];
      const cy0 = gy[clearStart];
      const cw = gx[clearEnd + 1] - cx0;
      const ch = gy[clearEnd + 1] - cy0;
      const padOut = Math.max(1, Math.round(Math.min(cw, ch) * 0.03));
      const bx = cx0 + padOut;
      const by = cy0 + padOut;
      const bw = cw - padOut * 2;
      const bh = ch - padOut * 2;
      const outerR = bw * 0.26;

      g.fillStyle = bg;
      rr(g, bx, by, bw, bh, outerR);
      g.fill();

      g.save();
      g.strokeStyle = 'rgba(15, 20, 25, 0.08)';
      g.lineWidth = 1;
      rr(g, bx + 0.5, by + 0.5, bw - 1, bh - 1, Math.max(0, outerR - 0.5));
      g.stroke();
      g.restore();

      const padIn = Math.max(1, Math.round(Math.min(bw, bh) * 0.05));
      const ix = bx + padIn;
      const iy = by + padIn;
      const iw = bw - padIn * 2;
      const ih = bh - padIn * 2;
      const innerR = iw * 0.24;

      g.save();
      rr(g, ix, iy, iw, ih, innerR);
      g.clip();
      if (o.logo) {
        g.fillStyle = '#ffffff';
        g.fillRect(ix, iy, iw, ih);
        if ('imageSmoothingEnabled' in g) {
          g.imageSmoothingEnabled = true;
          g.imageSmoothingQuality = 'high';
        }
        const bleed = iw * (Number.isFinite(o.logoBleed) ? Math.min(0.5, Math.max(0, o.logoBleed)) : 0.05); // 第三十一轮 B：负/超大 bleed 让 drawImage 尺寸为负抛错或 logo 溢出挖空区
        // 损坏/未解码的 logo 图 drawImage 会抛 InvalidStateError，此前
        // 一路冒泡拖垮整张海报生成；降级品牌兜底图，码本身照常可扫。
        try { g.drawImage(o.logo, ix - bleed, iy - bleed, iw + bleed * 2, ih + bleed * 2); }
        catch (e) { drawFallbackLogo(g, ix, iy, iw, ih); }
      } else {
        drawFallbackLogo(g, ix, iy, iw, ih);
      }
      g.restore();
    }

    return layout;
  }

  function resolveIconUrl(opts) {
    if (opts && opts.assetBase) {
      return String(opts.assetBase).replace(/\/+$/, '') + '/icons/icon128.png';
    }
    try {
      if (typeof chrome !== 'undefined' && chrome.runtime && typeof chrome.runtime.getURL === 'function') {
        return chrome.runtime.getURL('icons/icon128.png');
      }
    } catch (_) {}
    return '';
  }

  /** 矩阵转 SVG 字符串（带静区），供面板直接内嵌。 */
  function toSvg(text, px) {
    const mod = encode(text);
    if (!mod) return '';
    // 第二十八轮 C：静区 2→4 模块（ISO/IEC 18004 下限；引导横幅底色
    // 是渐变、span 还有 6px 圆角裁切，2 模块白边被吃掉大半）。
    // crispEdges 防小尺寸（44px）缩放抗锯齿把模块糊成灰阶。
    const size = mod.length, quiet = 4, total = size + quiet * 2;
    const w = Number.isFinite(px) && px > 0 ? Math.min(1024, Math.max(16, Math.round(px))) : 72; // 钳尺寸防 Infinity/负数进 SVG 属性
    let d = '';
    mod.forEach((row, y) => row.forEach((v, x) => { if (v) d += 'M' + (x + quiet) + ' ' + (y + quiet) + 'h1v1h-1z'; }));
    return '<svg width="' + w + '" height="' + w + '" viewBox="0 0 ' + total + ' ' + total + '" shape-rendering="crispEdges" role="img" aria-label="QR">' +
      '<rect width="' + total + '" height="' + total + '" fill="#fff"/><path d="' + d + '" fill="#111"/></svg>';
  }

  const encodeOrig = encode;
  encode = function (text, opts) { try { return encodeOrig(text, opts); } catch (e) { return null; } }; // 超长/非法返回 null（既有契约）
  const api = { encode, draw, computeLayout, resolveIconUrl, ECC_LEVELS, toSvg };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.XAM = root.XAM || {};
  root.XAM.QrCore = api;
})(typeof window !== 'undefined' ? window : globalThis);
