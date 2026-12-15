// v1.9.86 回归：点头像/昵称打开 X 主页，悬停显示简介卡（纯本地数据，不发请求）
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8').replace(/\r\n/g, '\n');
const opts = read('src/options.js');
const html = read('src/options.html');
const inj = read('src/inject.js');
const css = read('src/options.css');
const man = JSON.parse(read('manifest.json'));

let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); pass++; console.log('  ok  ' + name); }
  catch (e) { fail++; console.log('  FAIL ' + name + ' :: ' + e.message); }
}
function slice(src, start, end) {
  const a = src.indexOf(start);
  assert.ok(a >= 0, '找不到起点: ' + start);
  const b = end ? src.indexOf(end, a + start.length) : src.length;
  assert.ok(b > a, '找不到终点: ' + end);
  return src.slice(a, b);
}

console.log('\n== 1. 简介字段：从关系列表响应里原样带出 ==');

t('mutNorm 输出 bio', () => {
  const body = slice(inj, 'function mutNorm(', '  // 从关注/粉丝页 DOM 读列表总数');
  assert.ok(/bio: mutBio\(L\)/.test(body), 'mutNorm 未带 bio 字段');
});

t('mutBio 把 t.co 短链还原成域名（vm 真跑）', () => {
  const src = slice(inj, 'function mutBio(', 'function mutNorm(');
  const ctx = { URL: URL, String: String };
  vm.createContext(ctx);
  vm.runInContext(src + '\nthis.mutBio = mutBio;', ctx);
  const L = {
    description: '币圈导航 | 传送门：https://t.co/abc123',
    entities: { description: { urls: [{ url: 'https://t.co/abc123', display_url: 'web123.fun', expanded_url: 'https://web123.fun/' }] } }
  };
  const got = ctx.mutBio(L);
  assert.ok(got.indexOf('web123.fun') >= 0, '未还原域名: ' + got);
  assert.ok(got.indexOf('t.co/abc123') < 0, '仍残留 t.co 短链: ' + got);
});

t('mutBio 没 entities 时退回展开后的主机名', () => {
  const src = slice(inj, 'function mutBio(', 'function mutNorm(');
  const ctx = { URL: URL, String: String };
  vm.createContext(ctx);
  vm.runInContext(src + '\nthis.mutBio = mutBio;', ctx);
  const L = { description: '看这里 https://t.co/zzz', entities: { description: { urls: [{ url: 'https://t.co/zzz', expanded_url: 'https://www.example.com/a/b' }] } } };
  const got = ctx.mutBio(L);
  assert.ok(got.indexOf('example.com') >= 0, '未用主机名兜底: ' + got);
  assert.ok(got.indexOf('www.') < 0, '未去掉 www: ' + got);
});

t('mutBio 空/异常数据不炸', () => {
  const src = slice(inj, 'function mutBio(', 'function mutNorm(');
  const ctx = { URL: URL, String: String };
  vm.createContext(ctx);
  vm.runInContext(src + '\nthis.mutBio = mutBio;', ctx);
  assert.strictEqual(ctx.mutBio(null), '');
  assert.strictEqual(ctx.mutBio({}), '');
  assert.strictEqual(ctx.mutBio({ description: 'hi' }), 'hi');
  // 超长简介要截断，防止异常数据把 storage 撑爆
  assert.ok(ctx.mutBio({ description: 'x'.repeat(2000) }).length <= 400, '未截断超长简介');
});

console.log('\n== 2. 列表行：头像/昵称可点可悬停 ==');

t('行内头像与昵称都带 data-card + data-h', () => {
  const body = slice(opts, "html += '<div class=\"mut-row\">'", "box.innerHTML = html;");
  assert.ok(/data-card="/.test(body), '缺少 data-card');
  assert.strictEqual((body.match(/data-h="/g) || []).length, 2, '头像和昵称应各带一个 data-h');
  assert.ok(/loading="lazy"/.test(body), '头像未懒加载');
  assert.ok(/referrerpolicy="no-referrer"/.test(body), '头像缺 referrerpolicy（X CDN 会拒）');
});

t('点击打开主页走 chrome.tabs.create，不新增 tabs 权限', () => {
  const fn = slice(opts, 'function openProfile(', 'function relLabel(');
  assert.ok(/chrome\.tabs\.create\(\{ url: url \}\)/.test(fn), '未走 tabs.create');
  assert.ok(/https:\/\/x\.com\//.test(fn), '链接不是 x.com');
  assert.ok(/replace\(\/\^@\//.test(fn), '未去掉 @ 前缀');
  // 以前踩过：读 tab.url 才需要 tabs 权限，创建标签页不需要。别为此扩权。
  assert.ok((man.permissions || []).indexOf('tabs') < 0, '不应为跳转新增 tabs 权限');
});

t('委托只绑一次（翻页重建 innerHTML 不会重复叠加）', () => {
  const fn = slice(opts, 'function hookProfile(', 'function render()');
  assert.ok(/if \(box\.__mcHooked\) return;/.test(fn), '缺少重复绑定保护');
  assert.ok(/box\.__mcHooked = true;/.test(fn), '未置标记');
  assert.ok(/box\.addEventListener\('click'/.test(fn), '缺少点击委托');
  assert.ok(/box\.addEventListener\('mouseover'/.test(fn), '缺少悬停委托');
  assert.ok(/box\.addEventListener\('mouseout'/.test(fn), '缺少移出委托');
});

t('render 每次都把最新的行传给 hookProfile', () => {
  assert.ok(/hookProfile\(box, rows, r\.cls\);/.test(opts), 'render 未调用 hookProfile');
  const fn = slice(opts, 'function hookProfile(', 'function render()');
  assert.ok(/curRows = rows; curCls = cls;/.test(fn), '未更新当前页数据');
});

console.log('\n== 3. 简介卡内容 ==');

t('卡片含头像/名称/昵称标签/粉丝/关注/注册/最后更新', () => {
  const fn = slice(opts, 'function showCard(', 'function hookProfile(');
  assert.ok(/mc-av/.test(fn), '缺头像');
  assert.ok(/mc-nm/.test(fn), '缺名称');
  assert.ok(/mc-hd/.test(fn), '缺 @handle');
  assert.ok(/mc-bio/.test(fn), '缺简介');
  assert.ok(/mc-nums/.test(fn), '缺关注/粉丝数');
  assert.ok(/注册 /.test(fn) && /最后更新 /.test(fn), '缺注册/最后更新时间');
  assert.ok(/mc-go/.test(fn) && /data-goprofile=/.test(fn), '缺打开主页按钮');
});

t('头像换 400x400 大图，卡片上不糊', () => {
  const fn = slice(opts, 'function showCard(', 'function hookProfile(');
  assert.ok(/_400x400/.test(fn) && /_normal/.test(fn), '未换大图');
});

t('简介为空时区分「真没简介」和「旧数据没这字段」', () => {
  const fn = slice(opts, 'function showCard(', 'function hookProfile(');
  assert.ok(/（无简介）/.test(fn), '缺无简介提示');
  assert.ok(/简介需重新检测后补齐/.test(fn), '缺旧数据提示');
});

t('关系标签只采信 X 的显式布尔，未知不猜', () => {
  const fn = slice(opts, 'function relLabel(', 'function hideCard(');
  assert.ok(/u\.followedBy === true/.test(fn), '未判 true');
  assert.ok(/u\.followedBy === false/.test(fn), '未判 false');
  assert.ok(/return '';/.test(fn), '未知时应返回空');
  assert.ok(!/!u\.followedBy/.test(fn), '不许把 null/undefined 当 false');
});

t('卡片越界会翻到上/左侧', () => {
  const fn = slice(opts, 'function showCard(', 'function hookProfile(');
  assert.ok(/window\.innerWidth - W - 10/.test(fn), '未做右边界翻转');
  assert.ok(/rect\.top - H - 8/.test(fn), '未做下边界翻转');
});

t('鼠标移进卡片不会立刻消失', () => {
  const fn = slice(opts, 'function ensureCard(', 'function showCard(');
  assert.ok(/mouseenter'[\s\S]{0,60}clearTimeout\(cardHideTimer\)/.test(fn), '卡片自身未取消隐藏');
});

t('卡片只用本地数据，不发任何请求', () => {
  const fn = slice(opts, 'function showCard(', 'function hookProfile(');
  assert.ok(!/fetch\(/.test(fn), '卡片不应发请求');
  assert.ok(!/sendMessage|cmd\(/.test(fn), '卡片不应向 X 页面发指令');
});

console.log('\n== 4. 样式 ==');

t('卡片样式齐全且用主题变量', () => {
  ['mut-card', 'mc-top', 'mc-av', 'mc-nm', 'mc-bio', 'mc-nums', 'mc-meta', 'mc-go'].forEach((k) => {
    assert.ok(css.indexOf('.' + (k === 'mut-card' ? 'mut-card' : 'mut-card .' + k)) >= 0, 'CSS 缺 ' + k);
  });
  assert.ok(/\.mut-card \{[^}]*position:fixed/.test(css), '卡片应 fixed 定位');
  assert.ok(/\.mut-card \{[^}]*z-index:99999/.test(css), '卡片层级不够');
  assert.ok(/\.mut-card \{[^}]*var\(--card\)/.test(css), '未跟随主题背景');
});

t('可点元素有 pointer 光标', () => {
  assert.ok(/\.mut-row img\[data-card\], \.mut-row \.who b\[data-card\] \{ cursor:pointer; \}/.test(css), '缺光标样式');
});

console.log('\n== 5. 版本与文档 ==');

t('版本已升到 ' + man.version, () => {
  assert.ok(Number(String(man.version).split('.')[2]) >= 86, '版本应不低于 1.9.86');
  assert.ok(read('README.md').includes('**当前版本 v' + man.version + '**'), 'README 版本未同步');
  assert.ok(read('CHANGELOG.md').includes('## v' + man.version), 'CHANGELOG 缺当前版本');
  assert.ok(read('src/popup.js').includes("'v" + man.version + "'"), '弹窗说明缺当前版本');
  assert.ok(read('STORE.md').includes('x-helper-store-v' + man.version + '.zip'), 'STORE 包名未同步');
});

console.log('\nPASS=' + pass + ' FAIL=' + fail);
process.exit(fail ? 1 : 0);
