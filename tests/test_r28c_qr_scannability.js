/* 第二十八轮 C：分享海报/引导二维码可扫性深挖回归
 * 此前 qr-core 只有对齐搬运与浅断言（尺寸钳制/超长 null），从未用独立
 * 解码器验过编码正确性、logo 挖空的纠错余量、静区与实际绘制几何。
 * fixture 实证：编码核心本身无误（105 组往返全对），真实问题在绘制层——
 * 静区只有 2–2.83 模块（ISO/IEC 18004 要求 ≥4）、定位眼圆角切白角模块
 * 中心、NaN 几何静默画空、损坏 logo 图抛错拖垮整张海报。本文件逐项锁定。
 */
const path = require('path');
const assert = require('assert');
const QR = require(path.join(__dirname, '..', 'src/qr-core.js'));

let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); pass++; console.log('  ✓ ' + name); }
  catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + (e && e.message)); }
}

/* ---- 独立解码器（按 QR 规范重导：格式信息/去掩码/之字读码/去交织/
 *      RS 伴随式/字节段解析），不复用被测编码逻辑 ---- */
const ECC = {
  L: [[7,1],[10,1],[15,1],[20,1],[26,1],[18,2],[20,2],[24,2],[30,2],[18,4]],
  M: [[10,1],[16,1],[26,1],[18,2],[24,2],[16,4],[18,4],[22,4],[22,5],[26,5]],
  Q: [[13,1],[22,1],[18,2],[26,2],[18,4],[24,4],[18,6],[22,6],[20,8],[24,8]],
  H: [[17,1],[28,1],[22,2],[16,4],[22,4],[28,4],[26,5],[26,6],[24,8],[28,8]],
};
const ALIGN = [null, [], [6,18], [6,22], [6,26], [6,30], [6,34], [6,22,38], [6,24,42], [6,26,46], [6,28,50], [6,30,54]];
const FMT_ECC = { 1: 'L', 0: 'M', 3: 'Q', 2: 'H' };
const MASKS = [
  (x, y) => (x + y) % 2 === 0, (x, y) => y % 2 === 0, (x) => x % 3 === 0,
  (x, y) => (x + y) % 3 === 0, (x, y) => (Math.floor(y / 2) + Math.floor(x / 3)) % 2 === 0,
  (x, y) => (x * y) % 2 + (x * y) % 3 === 0, (x, y) => ((x * y) % 2 + (x * y) % 3) % 2 === 0,
  (x, y) => ((x + y) % 2 + (x * y) % 3) % 2 === 0,
];
const EXP = [], LOG = [];
{ let v = 1; for (let i = 0; i < 255; i++) { EXP[i] = v; LOG[v] = i; v <<= 1; if (v & 0x100) v ^= 0x11d; } for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255]; }
const gmul = (a, b) => (a && b ? EXP[LOG[a] + LOG[b]] : 0);

function fnMap(ver) {
  const n = ver * 4 + 17, f = Array.from({ length: n }, () => Array(n).fill(false));
  for (let i = 0; i < n; i++) { f[6][i] = f[i][6] = true; }
  const finder = (cx, cy) => { for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) { const x = cx + dx, y = cy + dy; if (x >= 0 && x < n && y >= 0 && y < n) f[y][x] = true; } };
  finder(3, 3); finder(n - 4, 3); finder(3, n - 4);
  const ap = ALIGN[ver];
  for (let i = 0; i < ap.length; i++) for (let j = 0; j < ap.length; j++) {
    if ((i === 0 && j === 0) || (i === 0 && j === ap.length - 1) || (i === ap.length - 1 && j === 0)) continue;
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) f[ap[j] + dy][ap[i] + dx] = true;
  }
  for (let i = 0; i < 9; i++) { f[8][i] = true; f[i][8] = true; }
  for (let i = 0; i < 8; i++) { f[8][n - 1 - i] = true; f[n - 1 - i][8] = true; }
  f[n - 8][8] = true;
  if (ver >= 7) for (let i = 0; i < 6; i++) for (let j = 0; j < 3; j++) { f[i][n - 11 + j] = true; f[n - 11 + j][i] = true; }
  return f;
}

function decode(mod) {
  const n = mod.length, ver = (n - 17) / 4, bit = (x, y) => (mod[y][x] ? 1 : 0);
  let fmt = 0;
  for (let i = 0; i <= 5; i++) fmt |= bit(8, i) << i;
  fmt |= bit(8, 7) << 6; fmt |= bit(8, 8) << 7; fmt |= bit(7, 8) << 8;
  for (let i = 9; i < 15; i++) fmt |= bit(14 - i, 8) << i;
  const unmasked = fmt ^ 0x5412, data5 = unmasked >>> 10;
  const ecc = FMT_ECC[data5 >>> 3], mask = data5 & 7;
  let rem = data5; for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
  const fmtOk = ((data5 << 10) | rem) === unmasked;
  const f = fnMap(ver), bits = [], pos = [];
  for (let right = n - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let v = 0; v < n; v++) for (let j = 0; j < 2; j++) {
      const x = right - j, up = ((right + 1) & 2) === 0, y = up ? n - 1 - v : v;
      if (!f[y][x]) { let b = mod[y][x] ? 1 : 0; if (MASKS[mask](x, y)) b ^= 1; bits.push(b); pos.push([x, y]); }
    }
  }
  const cw = [];
  for (let i = 0; i + 8 <= bits.length; i += 8) cw.push(parseInt(bits.slice(i, i + 8).join(''), 2));
  const [eccLen, nb] = ECC[ecc][ver - 1];
  const nShort = nb - (cw.length % nb), shortLen = Math.floor(cw.length / nb);
  const blocks = Array.from({ length: nb }, () => []), cwBlock = [];
  let idx = 0;
  for (let i = 0; i <= shortLen; i++) for (let j = 0; j < nb; j++) {
    if (i === shortLen - eccLen && j < nShort) continue; // 短块哑元位置
    blocks[j].push(cw[idx]); cwBlock[idx] = j; idx++;
  }
  const dataBytes = [];
  blocks.forEach((b, j) => dataBytes.push(...b.slice(0, shortLen - eccLen + (j < nShort ? 0 : 1))));
  const dbits = dataBytes.flatMap((b) => [...Array(8)].map((_, i) => (b >>> (7 - i)) & 1));
  const mode = parseInt(dbits.slice(0, 4).join(''), 2);
  const cntBits = ver <= 9 ? 8 : 16;
  const count = parseInt(dbits.slice(4, 4 + cntBits).join(''), 2);
  const bytes = [];
  for (let i = 0; i < count; i++) bytes.push(parseInt(dbits.slice(4 + cntBits + i * 8, 4 + cntBits + i * 8 + 8).join(''), 2));
  const syndZero = blocks.every((b) => {
    for (let i = 0; i < eccLen; i++) { let s = 0; for (const c of b) s = gmul(s, EXP[i]) ^ c; if (s) return false; }
    return true;
  });
  return { ver, ecc, mask, fmtOk, mode, count, syndZero, eccLen, pos, cw, cwBlock,
    text: new TextDecoder().decode(new Uint8Array(bytes)) };
}

/* ---- 编码往返：全版本 × 全纠错级 ---- */
t('独立解码往返：长度谱 × H/Q/M/L/自动，格式 BCH+RS 伴随式+载荷全对', () => {
  const cases = [1, 5, 11, 14, 20, 25, 32, 40, 52, 60, 80, 100, 119, 120, 150, 200, 250, 271].map((l) => 'x'.repeat(l));
  cases.push('https://xhelper.yoxp.com/', '中文测试🎉abc', 'https://x.com/a?b=1&c=%20#frag', '\n\t mixed\r\nline', '𝕏'.repeat(20));
  let total = 0;
  for (const text of cases) for (const ecc of [undefined, 'H', 'Q', 'M', 'L']) {
    const m = QR.encode(text, ecc ? { ecc } : undefined);
    if (!m) continue;
    total++;
    const d = decode(m);
    assert.ok(d.fmtOk && d.syndZero && d.mode === 4 && d.text === text && d.ecc === m.ecc && d.ver === m.version,
      JSON.stringify(text.slice(0, 16)) + ' ' + ecc + ' v' + d.ver + d.ecc);
  }
  assert.ok(total >= 100, '覆盖组数 ' + total);
});
t('容量边界：271 字节可编（v10-L）、272 回 null、空/null 回 null', () => {
  const m = QR.encode('x'.repeat(271));
  assert.strictEqual(m.version, 10); assert.strictEqual(m.ecc, 'L');
  assert.strictEqual(QR.encode('x'.repeat(272)), null);
  assert.strictEqual(QR.encode(''), null);
  assert.strictEqual(QR.encode(null), null);
});
t('纠错降级口径：官网 URL 自动选 v4-H，指定 L 选 v2', () => {
  const a = QR.encode('https://xhelper.yoxp.com/');
  assert.strictEqual(a.version, 4); assert.strictEqual(a.ecc, 'H');
  const b = QR.encode('https://xhelper.yoxp.com/', { ecc: 'l' });
  assert.strictEqual(b.version, 2); assert.strictEqual(b.ecc, 'L');
  assert.strictEqual(QR.encode('https://xhelper.yoxp.com/', { ecc: 'Z' }), null);
});

/* ---- logo 挖空纠错余量 ---- */
t('logo 中心挖空：H/Q 全版本每块受损码字 ≤ 纠错容量（未知位置口径）', () => {
  for (const ecc of ['H', 'Q']) {
    const seen = new Set();
    for (let len = 1; len <= 271; len++) {
      const m = QR.encode('x'.repeat(len), { ecc });
      if (!m || seen.has(m.version)) continue;
      seen.add(m.version);
      const L = QR.computeLayout(0, 0, 140, m.length, { pad: 12 });
      if (!L.clearModules) continue; // v1 不挖空
      const d = decode(m), f = fnMap(m.version);
      const posIndex = new Map(d.pos.map((p, i) => [p[0] + ',' + p[1], i]));
      const damaged = new Map();
      for (let y = L.clearStart; y <= L.clearEnd; y++) for (let x = L.clearStart; x <= L.clearEnd; x++) {
        if (f[y][x]) continue;
        const bi = posIndex.get(x + ',' + y);
        if (bi === undefined) continue;
        const cwIdx = Math.floor(bi / 8);
        if (cwIdx >= d.cw.length) continue;
        const blk = d.cwBlock[cwIdx];
        if (!damaged.has(blk)) damaged.set(blk, new Set());
        damaged.get(blk).add(cwIdx);
      }
      const cap = Math.floor(d.eccLen / 2);
      for (const s of damaged.values()) assert.ok(s.size <= cap, ecc + ' v' + m.version + ' 受损 ' + s.size + ' > 容量 ' + cap);
    }
    assert.strictEqual(seen.size, 10, ecc + ' 版本覆盖');
  }
});

/* ---- 静区与布局 ---- */
const quietOf = (L) => ((L.cardSize - L.matrixPx) / 2) / L.cell;
t('海报实参布局：静区恰 4 模块、cell 整数 4（旧 2.83 模块/cell 4.24）', () => {
  const L = QR.computeLayout(0, 0, 140, 33, { pad: 12 });
  assert.ok(Math.abs(quietOf(L) - 4) < 1e-9, 'quiet=' + quietOf(L));
  assert.strictEqual(L.cell, 4);
  assert.strictEqual(L.gx[0] - L.cardX, 16);
});
t('静区下限不可被调用方压低，传大值生效', () => {
  for (const q of [0, 1, 2.5, -3, NaN]) {
    const L = QR.computeLayout(0, 0, 140, 33, { pad: 12, quietModules: q });
    assert.ok(quietOf(L) >= 4 - 1e-9, 'q=' + q + ' quiet=' + quietOf(L));
  }
  assert.ok(Math.abs(quietOf(QR.computeLayout(0, 0, 140, 33, { pad: 12, quietModules: 10 })) - 10) < 1e-9);
});
t('布局入参消毒：NaN/负 pad、NaN logoRatio、无效 size 不产 NaN 几何', () => {
  for (const opts of [{ pad: NaN }, { pad: -5 }, { logoRatio: NaN }, { quietModules: NaN }]) {
    const L = QR.computeLayout(0, 0, 140, 33, opts);
    assert.ok([L.cardX, L.cardSize, L.cell, L.matrixPx, L.clearModules, ...L.gx].every(Number.isFinite), JSON.stringify(opts));
    assert.ok(L.clearModules > 0, 'logo 挖空仍生效 ' + JSON.stringify(opts));
  }
  for (const size of [0, -10, NaN, Infinity]) {
    const L = QR.computeLayout(0, 0, size, 33, { pad: 12 });
    assert.ok(Number.isFinite(L.cell) && Number.isFinite(L.cardSize), 'size=' + size);
  }
});

/* ---- draw 实际绘制光栅采样 ---- */
function arcToPts(p0, p1, p2, r) {
  const v1 = [p0[0] - p1[0], p0[1] - p1[1]], v2 = [p2[0] - p1[0], p2[1] - p1[1]];
  const l1 = Math.hypot(...v1), l2 = Math.hypot(...v2);
  if (!l1 || !l2 || !r) return [p1];
  const u1 = [v1[0] / l1, v1[1] / l1], u2 = [v2[0] / l2, v2[1] / l2];
  const cos = Math.max(-1, Math.min(1, u1[0] * u2[0] + u1[1] * u2[1]));
  const dist = r / Math.tan(Math.acos(cos) / 2);
  const t1 = [p1[0] + u1[0] * dist, p1[1] + u1[1] * dist], t2 = [p1[0] + u2[0] * dist, p1[1] + u2[1] * dist];
  const bis = [u1[0] + u2[0], u1[1] + u2[1]], bl = Math.hypot(...bis);
  const cd = r / Math.sin(Math.acos(cos) / 2);
  const o = [p1[0] + bis[0] / bl * cd, p1[1] + bis[1] / bl * cd];
  const a1 = Math.atan2(t1[1] - o[1], t1[0] - o[0]);
  let da = Math.atan2(t2[1] - o[1], t2[0] - o[0]) - a1;
  while (da > Math.PI) da -= 2 * Math.PI;
  while (da < -Math.PI) da += 2 * Math.PI;
  const pts = [t1];
  for (let i = 1; i < 16; i++) { const a = a1 + da * i / 16; pts.push([o[0] + r * Math.cos(a), o[1] + r * Math.sin(a)]); }
  pts.push(t2);
  return pts;
}
class Ctx {
  constructor() { this.shapes = []; this.path = []; this.cur = null; this.fillStyle = '#000'; this.clipPoly = null; this.stack = []; }
  save() { this.stack.push({ fillStyle: this.fillStyle, clipPoly: this.clipPoly }); }
  restore() { const s = this.stack.pop(); if (s) { this.fillStyle = s.fillStyle; this.clipPoly = s.clipPoly; } }
  beginPath() { this.path = []; this.cur = null; }
  moveTo(x, y) { this.path.push([x, y]); this.cur = [x, y]; }
  lineTo(x, y) { this.path.push([x, y]); this.cur = [x, y]; }
  arcTo(x1, y1, x2, y2, r) { const pts = arcToPts(this.cur, [x1, y1], [x2, y2], r); for (const p of pts) this.path.push(p); this.cur = pts[pts.length - 1]; }
  arc(x, y, r, a1, a2) { for (let i = 0; i <= 24; i++) { const a = a1 + (a2 - a1) * i / 24; const p = [x + r * Math.cos(a), y + r * Math.sin(a)]; this.path.push(p); this.cur = p; } }
  closePath() {}
  clip() { this.clipPoly = this.path.slice(); }
  fill() { this.shapes.push({ poly: this.path.slice(), color: this.fillStyle, clip: this.clipPoly }); }
  stroke() {}
  fillRect(x, y, w, h) { this.shapes.push({ poly: [[x, y], [x + w, y], [x + w, y + h], [x, y + h]], color: this.fillStyle, clip: this.clipPoly }); }
  drawImage(img, x, y, w, h) { this.shapes.push({ poly: [[x, y], [x + w, y], [x + w, y + h], [x, y + h]], color: 'LOGO', clip: this.clipPoly }); }
}
function inPoly(poly, x, y) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if (((yi > y) !== (yj > y)) && (x < (xj - xi) * (y - yi) / (yj - yi) + xi)) inside = !inside;
  }
  return inside;
}
const sample = (ctx, x, y) => { let c = null; for (const s of ctx.shapes) { if (s.clip && !inPoly(s.clip, x, y)) continue; if (inPoly(s.poly, x, y)) c = s.color; } return c; };

function centerMismatches(size, opts) {
  const g = new Ctx();
  const L = QR.draw(g, 'https://xhelper.yoxp.com/', 0, 0, size, opts);
  const m = QR.encode('https://xhelper.yoxp.com/'), n = m.length;
  let bad = 0, checked = 0;
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
    if (L.clearModules && r >= L.clearStart && r <= L.clearEnd && c >= L.clearStart && c <= L.clearEnd) continue;
    const col = sample(g, (L.gx[c] + L.gx[c + 1]) / 2, (L.gy[r] + L.gy[r + 1]) / 2);
    checked++;
    if ((col === '#0f1419') !== m[r][c]) bad++;
  }
  return { bad, checked, L, g };
}
t('海报绘制采样：140px 模块中心与矩阵全一致（旧定位眼角 3 处切白）', () => {
  const r = centerMismatches(140, { pad: 12, cardRadius: 20, shadow: 'card', border: '#e6ecef', fg: '#0f1419', bg: '#ffffff', logo: {} });
  assert.strictEqual(r.bad, 0, 'mismatch ' + r.bad + '/' + r.checked);
});
t('中尺寸绘制采样：72px 模块中心全一致（旧圆角 12 处切白）', () => {
  const r = centerMismatches(72, { pad: 12, fg: '#0f1419', bg: '#ffffff', logo: {} });
  assert.strictEqual(r.bad, 0, 'mismatch ' + r.bad + '/' + r.checked);
});
t('海报白静区实测 16px=4 模块（卡内）', () => {
  const { L, g } = centerMismatches(140, { pad: 12, fg: '#0f1419', bg: '#ffffff', logo: {} });
  const midY = (L.gy[16] + L.gy[17]) / 2;
  let white = 0;
  for (let x = L.gx[0] - 0.5; x > L.cardX - 40; x -= 0.5) { if (sample(g, x, midY) === '#ffffff') white += 0.5; else break; }
  assert.strictEqual(white, 16);
});
t('draw 无效入参回 null 且不落笔', () => {
  for (const [g, x, y, size] of [[null, 0, 0, 140], [new Ctx(), NaN, 0, 140], [new Ctx(), 0, Infinity, 140], [new Ctx(), 0, 0, 0], [new Ctx(), 0, 0, -5], [new Ctx(), 0, 0, NaN]]) {
    assert.strictEqual(QR.draw(g, 'https://xhelper.yoxp.com/', x, y, size, {}), null);
    if (g) assert.strictEqual(g.shapes.length, 0);
  }
  assert.strictEqual(QR.draw(new Ctx(), 'x'.repeat(300), 0, 0, 140, {}), null); // 超长不画半截卡
});
t('损坏 logo 图 drawImage 抛错时降级兜底、不拖垮绘制', () => {
  const g = new Ctx();
  g.drawImage = () => { throw new Error('InvalidStateError'); };
  const L = QR.draw(g, 'https://xhelper.yoxp.com/', 0, 0, 140, { pad: 12, fg: '#0f1419', bg: '#ffffff', logo: {} });
  assert.ok(L && L.clearModules > 0);
  assert.ok(g.shapes.some((s) => s.color === '#1d9bf0'), '兜底 logo 已画');
});

/* ---- toSvg ---- */
t('toSvg 静区 4 模块：viewBox=n+8、首个模块偏移 ≥4、crispEdges', () => {
  const svg = QR.toSvg('https://xhelper.yoxp.com/', 44);
  assert.ok(svg.includes('viewBox="0 0 41 41"'), svg.slice(0, 90)); // v4 n=33
  assert.ok(svg.includes('shape-rendering="crispEdges"'));
  const coords = [...svg.matchAll(/M(\d+) (\d+)h1v1h-1z/g)].map((m) => [Number(m[1]), Number(m[2])]);
  assert.ok(coords.length > 100);
  assert.ok(coords.every(([x, y]) => x >= 4 && y >= 4 && x < 37 && y < 37));
});
t('toSvg 尺寸钳制与空/超长回空串（既有契约不破）', () => {
  assert.ok(QR.toSvg('https://x.com', 44).includes('width="44"'));
  assert.ok(!QR.toSvg('https://x.com', Infinity).includes('Infinity'));
  assert.strictEqual(QR.toSvg(''), '');
  assert.strictEqual(QR.toSvg('x'.repeat(300)), '');
});

console.log('\n第二十八轮 C 区：' + pass + ' 通过，' + fail + ' 失败');
process.exit(fail ? 1 : 0);
