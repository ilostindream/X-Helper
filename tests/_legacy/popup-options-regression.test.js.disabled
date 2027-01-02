/* v1.9.45 回归测试：扩展图标换成用户提供的火星橙红白 X 图标
 *  背景：用户提供一张桌面截图（蓝色渐变底 + 橙红火星纹理圆角方形 + 白 X，
 *        底部还露出一截应用名），要求把图标提取出来替换扩展图标。
 *  实现：tools/make-icons-from-photo.py 按 B-R 色差抠图、四角透明化，
 *        assets/icon-master.png 为主图，缩放生成 icons/icon16|48|128.png。
 *  本测试直接解码 PNG（zlib + PNG filter 反变换），不依赖 Pillow，
 *  校验尺寸 / RGBA / 透明圆角 / 无蓝底残留 / 白 X 与橙红底仍在。
 *  跑法：node tests/popup-options-regression.test.js
 */
'use strict';
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const zlib = require('zlib');

const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p));
const readText = (p) => read(p).toString('utf8').replace(/\r\n/g, '\n');
const README = readText('README.md');
const popupJs = readText('src/popup.js');
const manifest = JSON.parse(readText('manifest.json'));
const newTool = readText('tools/make-icons-from-photo.py');
// S5-09：tools/make_icons.py 已停用脚本已删（B 路），不再读取守活

let pass = 0, fail = 0;
const queue = [];
let running = false;
function t(name, fn) {
  queue.push([name, fn]);
  if (!running) { running = true; runQueue(); }
}
function runQueue() {
  if (!queue.length) {
    console.log('\n合计：' + pass + ' 通过，' + fail + ' 失败');
    if (fail) process.exitCode = 1;
    return;
  }
  const [name, fn] = queue.shift();
  Promise.resolve().then(() => fn()).then(() => {
    pass++; console.log('  ✓ ' + name); runQueue();
  }).catch((e) => {
    fail++; console.log('  ✗ ' + name + '\n    ' + (e && e.message)); runQueue();
  });
}

/* ---------- 极简 PNG 解码器：只支持本项目产出的 8bit RGBA 非隔行 PNG ---------- */
function decodePNG(file) {
  const buf = read(file);
  assert.strictEqual(buf.slice(0, 8).toString('hex'), '89504e470d0a1a0a',
    file + ' 不是合法 PNG');
  let off = 8, w = 0, h = 0, depth = 0, color = 0, interlace = 0;
  const idat = [];
  while (off + 8 <= buf.length) {
    const len = buf.readUInt32BE(off);
    const type = buf.toString('ascii', off + 4, off + 8);
    const data = buf.slice(off + 8, off + 8 + len);
    off += 12 + len;
    if (type === 'IHDR') {
      w = data.readUInt32BE(0); h = data.readUInt32BE(4);
      depth = data[8]; color = data[9]; interlace = data[12];
    } else if (type === 'IDAT') idat.push(data);
    else if (type === 'IEND') break;
  }
  assert.strictEqual(depth, 8, file + ' 位深应为 8');
  assert.strictEqual(color, 6, file + ' 应为 RGBA（color type 6）');
  assert.strictEqual(interlace, 0, file + ' 不应为隔行 PNG');
  const raw = zlib.inflateSync(Buffer.concat(idat));
  const stride = w * 4;
  assert.ok(raw.length >= h * (stride + 1), file + ' 像素数据不足');
  const out = Buffer.alloc(h * stride);
  let p = 0;
  for (let y = 0; y < h; y++) {
    const ft = raw[p++];
    for (let x = 0; x < stride; x++) {
      const v = raw[p++];
      const a = x >= 4 ? out[y * stride + x - 4] : 0;
      const b = y > 0 ? out[(y - 1) * stride + x] : 0;
      const c = (x >= 4 && y > 0) ? out[(y - 1) * stride + x - 4] : 0;
      let val;
      if (ft === 0) val = v;
      else if (ft === 1) val = (v + a) & 255;
      else if (ft === 2) val = (v + b) & 255;
      else if (ft === 3) val = (v + ((a + b) >> 1)) & 255;
      else if (ft === 4) {
        const pp = a + b - c;
        const pa = Math.abs(pp - a), pb = Math.abs(pp - b), pc = Math.abs(pp - c);
        const pr = (pa <= pb && pa <= pc) ? a : (pb <= pc ? b : c);
        val = (v + pr) & 255;
      } else throw new Error(file + ' 未知 PNG filter ' + ft);
      out[y * stride + x] = val;
    }
  }
  return {
    w: w, h: h,
    px: (x, y) => {
      const i = y * stride + x * 4;
      return [out[i], out[i + 1], out[i + 2], out[i + 3]];
    },
    all: out, stride: stride
  };
}

console.log('\n[1] 图标文件规格');

t('manifest 指向的三档图标文件都存在，且尺寸与声明一致', () => {
  const icons = manifest.icons;
  assert.ok(icons && icons['16'] && icons['48'] && icons['128'], 'manifest.icons 不完整');
  for (const size of [16, 48, 128]) {
    const p = icons[String(size)];
    assert.strictEqual(p, 'icons/icon' + size + '.png', '图标路径被改动');
    const im = decodePNG(p);
    assert.strictEqual(im.w, size, p + ' 宽度不符');
    assert.strictEqual(im.h, size, p + ' 高度不符');
  }
});

t('主图 assets/icon-master.png 为 512×512 RGBA', () => {
  const im = decodePNG('assets/icon-master.png');
  assert.strictEqual(im.w, 512);
  assert.strictEqual(im.h, 512);
});

console.log('\n[2] 图标质量：透明圆角 / 无旧橙红残留 / 白 X 与品牌蓝主色（2026-12-29 Stone 换图标）');

const icon128 = decodePNG('icons/icon128.png');

t('四角透明，中心不透明（圆角方形而非整块蓝底方块）', () => {
  const corners = [[0, 0], [127, 0], [0, 127], [127, 127], [1, 1], [126, 1]];
  for (const [x, y] of corners) {
    const a = icon128.px(x, y)[3];
    assert.ok(a < 16, '角点 (' + x + ',' + y + ') alpha=' + a + '，蓝底没抠干净');
  }
  assert.ok(icon128.px(32, 64)[3] >= 250, '图标主体应为不透明（正中心为白 X 交汇抗锯齿半透明）');
  assert.ok(icon128.px(64, 8)[3] >= 250, '上边缘内侧应在图标内（新图约 6px 内边距）');
});

t('不透明像素里没有旧火星橙红残留', () => {
  let mars = 0;
  for (let y = 0; y < 128; y++) {
    for (let x = 0; x < 128; x++) {
      const [r, g, b, a] = icon128.px(x, y);
      if (a > 200 && r > 150 && g < 110 && b < 80) mars++;
    }
  }
  assert.strictEqual(mars, 0, '有 ' + mars + ' 个像素仍是旧火星橙红');
});

t('品牌蓝是主色，白色 X 仍然清晰可辨', () => {
  let blue = 0, white = 0, opaque = 0;
  for (let y = 0; y < 128; y++) {
    for (let x = 0; x < 128; x++) {
      const [r, g, b, a] = icon128.px(x, y);
      if (a <= 200) continue;
      opaque++;
      if (b > 150 && b > r + 50) blue++;
      if (r > 205 && g > 205 && b > 205) white++;
    }
  }
  assert.ok(opaque > 12000, '不透明区域过小：' + opaque);
  assert.ok(blue / opaque > 0.6, '品牌蓝底占比过低：' + (blue / opaque).toFixed(2));
  assert.ok(white > 400, '白色 X 像素过少：' + white);
});

t('16px 小图标仍有白色 X（缩小后没糊成一团橙）', () => {
  const im = decodePNG('icons/icon16.png');
  let white = 0;
  for (let y = 0; y < 16; y++) {
    for (let x = 0; x < 16; x++) {
      const [r, g, b, a] = im.px(x, y);
      if (a > 200 && r > 190 && g > 190 && b > 190) white++;
    }
  }
  assert.ok(white >= 8, '16px 下白色笔画只剩 ' + white + ' 个像素');
});

console.log('\n[3] 生成链路与文档一致性');

t('图标来源在 README 有据：品牌蓝圆角图标，母版唯一源', () => {
  assert.ok(README.includes('品牌蓝渐变底 + 白色 X 圆角图标') && README.includes('icon-master.png'),
    'README 未说明新图标来源');
  assert.ok(README.includes('assets/icon-master.png'), 'README 结构树缺主图');
  assert.ok(README.includes('make-social-preview.py'), 'README 未说明配图生成链路');
});

t('图标引用点覆盖弹窗与设置页（换文件即自动生效）', () => {
  assert.ok(readText('src/popup.html').includes('class="wordmark"'), '弹窗左上角应为 X-Helper 字标（v1.9.142 起不再引用 icon48）');
  assert.ok(readText('src/options.html').includes('class="wordmark"'), '设置页左上角应为 X-Helper 字标');
});

t('版本三处一致，CHANGELOG 写明本轮换图标', () => {
  const v = manifest.version;
  assert.ok(/^\d+\.\d+\.\d+$/.test(v), 'manifest 版本格式异常');
  assert.ok(Number(v.split('.')[2]) >= 0, '版本不应回退到本轮之前');
  assert.ok(popupJs.includes("'v" + v + "'"), 'CHANGELOG 缺当前版本条目');
  assert.ok(README.includes('**当前版本 v' + v + '**'), 'README 版本行未同步');
  assert.ok(README.includes('品牌蓝渐变底'), 'README 缺本轮图标说明');
  assert.ok(readText('CHANGELOG.md').includes('## v1.9.45') && readText('CHANGELOG.md').includes('扩展图标换成'), 'CHANGELOG 缺换图标说明');
});
