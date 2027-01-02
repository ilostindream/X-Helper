/* 第十九批轨I（Stone 定）：动态速览两标签页 + 共用顶栏/底栏优化。
 * 配色暖米白+品牌蓝 #3b82f6、暗色可读；今日活跃数值上色/汇总去橘/
 * 表头排序/展开搜人/清空二次确认/自动补全小开关；本页热点作者头像/
 * 短发布时间/增速分档/前三徽章/悬停定位复制/底栏排序胶囊。 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const src = (f) => fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8');
const content = src('content.js');
const panelCss = content.slice(content.indexOf('const PANEL_CSS'), content.indexOf('let host = null;'));
let pass = 0, fail = 0;
const test = (name, fn) => {
  try { fn(); pass++; console.log('  ✓ ' + name); }
  catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + e.message); }
};
const slice = (code, from, to) => {
  const i = code.indexOf(from); assert.ok(i >= 0, '缺切片起点 ' + from);
  const j = code.indexOf(to, i); assert.ok(j > i, '缺切片终点 ' + to);
  return code.slice(i, j);
};

// 纯判定真执行
const helpers = slice(content, '  function glanceVelClass(vph) {', '  // 流速徽章三档');
const sb = { console };
vm.runInNewContext(helpers + '\nthis.__api={glanceVelClass,glanceAge,glanceRankBadgeClass,glanceInitial,sortRankRows,sortActiveRows};', sb);
const A = sb.__api;

test('增速分档：≥150 琥珀档、80–149 蓝档、<80 暖灰档（边界含）', () => {
  assert.strictEqual(A.glanceVelClass(150), 'vhi');
  assert.strictEqual(A.glanceVelClass(9999), 'vhi');
  assert.strictEqual(A.glanceVelClass(149.9), 'vmid');
  assert.strictEqual(A.glanceVelClass(80), 'vmid');
  assert.strictEqual(A.glanceVelClass(79.9), 'vlo');
  assert.strictEqual(A.glanceVelClass(0), 'vlo');
  assert.strictEqual(A.glanceVelClass(NaN), 'vlo');
  assert.ok(panelCss.includes('.pane-hot .vel.vhi { color: #d97706; }'));
  assert.ok(panelCss.includes('.pane-hot .vel.vmid { color: #2563eb; }'));
  assert.ok(panelCss.includes('.pane-hot .vel.vlo { color: #8a8177; }'));
  assert.ok(content.includes("vel.className = 'vel ' + glanceVelClass(r.vph)"));
});

test('短发布时间 18m/2h/3d，缺失/未来/异常不编造', () => {
  const now = 1700000000000;
  assert.strictEqual(A.glanceAge(now - 18 * 60000, now), '18m');
  assert.strictEqual(A.glanceAge(now - 2 * 3600000, now), '2h');
  assert.strictEqual(A.glanceAge(now - 3 * 86400000, now), '3d');
  assert.strictEqual(A.glanceAge(now - 30000, now), '1m');
  assert.strictEqual(A.glanceAge(0, now), '');
  assert.strictEqual(A.glanceAge(NaN, now), '');
  assert.strictEqual(A.glanceAge(now + 60000, now), '');
  assert.ok(content.includes('const ageTxt = glanceAge(r.ts);'));
});

test('前三序号徽章类 + 4+ 普通灰字，配色金/暖灰蓝/浅铜', () => {
  assert.strictEqual(A.glanceRankBadgeClass(0), 'rank b1');
  assert.strictEqual(A.glanceRankBadgeClass(1), 'rank b2');
  assert.strictEqual(A.glanceRankBadgeClass(2), 'rank b3');
  assert.strictEqual(A.glanceRankBadgeClass(3), 'rank');
  assert.ok(panelCss.includes('.pane-hot .rank.b1 { background: linear-gradient(135deg, #f59e0b, #d97706);'));
  assert.ok(panelCss.includes('.pane-hot .rank.b2 { background: #8fa3b8; }'));
  assert.ok(panelCss.includes('.pane-hot .rank.b3 { background: #c98a5e; }'));
  assert.ok(panelCss.includes('.pane-hot .rank { width: 18px; flex: 0 0 18px; text-align: center; color: #a89c8d;'));
});

test('头像回退：有 URL 用小圆头像，无头像首字母圆标，不新增请求', () => {
  assert.strictEqual(A.glanceInitial('@alice', ''), 'A');
  assert.strictEqual(A.glanceInitial('', '小明'), '小');
  assert.strictEqual(A.glanceInitial('', ''), '?');
  assert.ok(content.includes("im.className = 'hav';") && content.includes('im.src = r.avatar;'));
  assert.ok(content.includes("fb.className = 'hav hav-fb';") && content.includes('fb.textContent = glanceInitial(r.handle, \'\');'));
  assert.ok(panelCss.includes('.pane-hot .hav { width: 20px; height: 20px; border-radius: 50%;'));
  // 头像只取已有数据：推文库字段/作者库/DOM 现成图，非 http(s) 丢弃
  assert.ok(content.includes("avatar: typeof it.avatar === 'string' ? it.avatar : ''"));
  assert.ok(content.includes('avatar: rec.avatar || prev.avatar'));
  assert.ok(content.includes('state.authors[hk] && state.authors[hk].avatar'));
  assert.ok(content.includes("if (!/^https?:\\/\\//.test(avatar)) avatar = '';"));
  assert.ok(!content.includes('velocitySvg(r.vph)'), '小推图标已换头像');
});

test('热点排序胶囊：按增速/按浏览全量先排后截，切换即时重排', () => {
  const rows = [
    { id: '1', vph: 10, views: 9000, ts: 3 },
    { id: '2', vph: 500, views: 100, ts: 2 },
    { id: '3', vph: 90, views: 5000, ts: 1 },
  ];
  assert.deepStrictEqual(A.sortRankRows(rows, 'vel').map((r) => r.id), ['2', '3', '1']);
  assert.deepStrictEqual(A.sortRankRows(rows, 'views').map((r) => r.id), ['1', '3', '2']);
  assert.deepStrictEqual(rows.map((r) => r.id), ['1', '2', '3'], '不原地改入参');
  assert.ok(content.includes('top = sortRankRows(rows, rankSortMode).slice(0, S.rankLimit || 8);'));
  assert.ok(content.includes('data-act="ranksort" data-mode="vel">按增速</button>'));
  assert.ok(content.includes('data-act="ranksort" data-mode="views">按浏览</button>'));
  assert.ok(content.includes("rankSortMode = mode; syncRankSortCapsule(); renderRank(true);"));
  assert.ok(panelCss.includes('.ft .seg button.on { background: #3b82f6;'));
  assert.ok(content.includes("if (hotacts) hotacts.hidden = cur !== 'hot';"));
});

test('悬停行浮现定位/复制：绝对定位不挤压，接现有 jumpToTweet/copyTextShared', () => {
  assert.ok(panelCss.includes('.pane-hot .rowacts { position: absolute;'));
  assert.ok(panelCss.includes('.pane-hot .row:hover .rowacts, .pane-hot .row:focus-within .rowacts { opacity: 1;'));
  assert.ok(content.includes("mkAct('locate', t('定位原帖')"));
  assert.ok(content.includes("mkAct('copy', t('复制链接')"));
  assert.ok(content.includes("copyTextShared(url).then((ok) => renderToast(ok ? t('已复制')"));
  assert.ok(content.includes("'https://x.com/i/status/' + id"), '无 handle 时 i/status 兜底链接');
});

test('今日活跃数值配色：0 淡暖灰，>0 发蓝/评绿/转粉；汇总深炭+暖灰去橘', () => {
  assert.ok(panelCss.includes('.n.z { color: #c4bbb0; font-weight: 400; }'));
  assert.ok(panelCss.includes('.n.p { color: #2563eb; }'));
  assert.ok(panelCss.includes('.n.c { color: #059669; }'));
  assert.ok(panelCss.includes('.n.r { color: #db2777; }'));
  assert.ok(content.includes("'<span class=\"n p' + (r.p ? '' : ' z is-zero')"), '发 0 走 is-zero 类');
  assert.ok(panelCss.includes('.sum { padding: 7px 14px 5px; color: #8a8177;'));
  assert.ok(panelCss.includes('.sum b { color: #2c2620; font-variant-numeric: tabular-nums; font-weight: 800; }'));
});

test('表头排序：粉丝/发/评/转点击升降序切换 + 指示，置顶行不参与', () => {
  const rows = [
    { h: 'a', fc: 100, p: 1, c: 9, r: 0 },
    { h: 'b', fc: -1, p: 5, c: 1, r: 2 },
    { h: 'c', fc: 300, p: 3, c: 3, r: 7 },
  ];
  assert.deepStrictEqual(A.sortActiveRows(rows, 'fans', 1).map((x) => x.h), ['c', 'a', 'b'], '粉丝降序，未知沉底');
  assert.deepStrictEqual(A.sortActiveRows(rows, 'fans', -1).map((x) => x.h), ['b', 'a', 'c'], '粉丝升序');
  assert.deepStrictEqual(A.sortActiveRows(rows, 'p', 1).map((x) => x.h), ['b', 'c', 'a']);
  assert.deepStrictEqual(A.sortActiveRows(rows, 'r', -1).map((x) => x.h), ['a', 'b', 'c']);
  assert.ok(content.includes('data-act="colsort" data-key="'));
  assert.ok(content.includes("if (panelSortKey === key) panelSortDir = panelSortDir === 1 ? -1 : 1;"));
  assert.ok(content.includes("panelSortDir === 1 ? '▼' : '▲'"), '排序方向箭头指示');
  assert.ok(panelCss.includes('.cols button.colsort.on { color: #2563eb; font-weight: 700; }'));
  // 置顶「你」行单独拼在排序行之前
  const render = slice(content, '  function render() {', '  function renderDiag() {');
  assert.ok(render.indexOf("rowHtml({ h: selfKey, name: t('你')") < render.indexOf('for (let i = 0; i < shown.length; i++)'));
  assert.ok(render.includes('if (panelSortKey) { const sorted = sortActiveRows(rows, panelSortKey, panelSortDir);'));
});

test('另有 N 位：点击展开全部/收起 + 极简搜人框过滤', () => {
  assert.ok(content.includes("act === 'more'") && content.includes('panelExpanded = !panelExpanded;'));
  assert.ok(content.includes('const shown = panelExpanded ? filtered : filtered.slice(0, LIMIT);'));
  assert.ok(content.includes("t('另有 ') + hiddenN + t(' 位未显示') + ' · ' + t('展开全部')"));
  assert.ok(content.includes("moreBtn.textContent = panelExpanded\n          ? t('收起列表')"));
  assert.ok(content.includes('class="moresearch" type="search"'));
  assert.ok(content.includes('panelQuery = String(searchInp.value || \'\').trim().toLowerCase();'));
  assert.ok(content.includes('glanceFilterActive(rows, {')) && assert.ok(content.includes("String(x.h || '').includes(q)"));
  assert.ok(content.includes("esc(t('没有符合筛选的用户'))"), '筛选空状态引导（统一批）');
});

test('清空移进 ⚙ 设置并二次确认：首点武装变红、3s 内再点才清，底栏无清空', () => {
  assert.ok(content.includes('if (!clearArmAt || Date.now() - clearArmAt > 3000) {'));
  assert.ok(content.includes("btn.classList.add('armed');") && content.includes("btn.textContent = t('确认清空？');"));
  assert.ok(content.includes('clearArmAt = 0;') && content.includes("btn.textContent = t('清空');"));
  assert.ok(panelCss.includes('.setbtn.armed { background: #dc2626;'));
  assert.ok(content.includes('data-setact="clear"'), '清空钮在设置弹层');
  assert.ok(!content.includes('<a data-act="clear"'), '底栏清空文字已去掉');
  // 真清逻辑原样保留（force 直写口径不回退）
  const clearSeg = slice(content, "} else if (act === 'clear') {", "} else if (act === 'unignore') {");
  assert.ok(clearSeg.includes('state.authors = {};') && clearSeg.includes('persist(true);'));
});

test('自动补全直观小开关：滑块状态 + 落盘口径不变', () => {
  assert.ok(content.includes('<span class="autolab">自动补全</span><span class="switch" aria-hidden="true"><i></i></span>'));
  assert.ok(panelCss.includes('.ft a[data-act="auto"].on .switch { background: #3b82f6; }'));
  assert.ok(panelCss.includes('.ft a[data-act="auto"].on .switch i { transform: translateX(12px); }'));
  assert.ok(content.includes("el.classList.toggle('on', !!state.ui.auto);"));
  assert.ok(content.includes("el.setAttribute('aria-pressed', String(!!state.ui.auto));"));
  assert.ok(content.includes('SET.saveSettings({ autoSync: state.ui.auto })'), '落盘键不变');
});

test('共用顶栏：选中 Tab 品牌蓝/未选中浅暖灰，图标钮统一 24×24 线性', () => {
  assert.ok(panelCss.includes('.tabs { display: flex;') && panelCss.includes('background: #f3ede3; gap: 3px; }'));
  assert.ok(panelCss.includes('.tab.on { background: #3b82f6; color: #fff; font-weight: 700;'));
  assert.ok((panelCss.match(/width: 24px; height: 24px/g) || []).length >= 2, 'edge+act 均 24×24');
  assert.ok(panelCss.includes('button.act svg, button.edge svg { display: block; width: 15px; height: 15px; }'));
  assert.ok(!content.includes("rfB.textContent = '↻'"), '刷新字形换线性 SVG');
  assert.ok(content.includes('M20 12a8 8 0 1 1-2.3-5.6'), '刷新线性图标');
  assert.ok((content.match(/stroke-width="1\.8"/g) || []).length >= 8, '顶栏图标线宽统一 1.8');
});

test('面板滚动条 4px 细圆角半透明暖灰，hover 加深（两页签）', () => {
  assert.ok(panelCss.includes('.list::-webkit-scrollbar { width: 4px; }'));
  assert.ok(panelCss.includes('.pane-hot .list::-webkit-scrollbar { width: 4px; }'));
  assert.ok((panelCss.match(/background: rgba\(124,115,105,\.28\); border-radius: 999px;/g) || []).length >= 2);
  assert.ok((panelCss.match(/::-webkit-scrollbar-thumb:hover \{ background: rgba\(124,115,105,\.5\); \}/g) || []).length >= 2);
});

test('暗色可读：数值/增速/汇总/页签暗色提亮覆盖', () => {
  assert.ok(panelCss.includes('.wrap[data-theme="dark"] .n.p { color: #60a5fa; }'));
  assert.ok(panelCss.includes('.wrap[data-theme="dark"] .n.c { color: #34d399; }'));
  assert.ok(panelCss.includes('.wrap[data-theme="dark"] .n.r { color: #f472b6; }'));
  assert.ok(panelCss.includes('.wrap[data-theme="dark"] .pane-hot .vel.vhi { color: #fbbf24; }'));
  assert.ok(panelCss.includes('.wrap[data-theme="dark"] .sum b { color: var(--xh-warm-fg); }'));
  assert.ok(panelCss.includes('.wrap[data-theme="dark"] .tab.on { color: #fff; }'));
});

test('新文案三语同步（en/ja 词典齐全）', () => {
  const en = JSON.parse(src('i18n-en.json')), ja = JSON.parse(src('i18n-ja.json'));
  for (const k of ['按增速', '按浏览', '定位原帖', '复制链接', '展开全部', '收起列表',
    '搜索用户', '头像', '点击排序', '升序', '降序', '确认清空？']) {
    assert.ok(en[k], 'en 缺 ' + k);
    assert.ok(ja[k], 'ja 缺 ' + k);
  }
  assert.strictEqual(Object.keys(en).length, Object.keys(ja).length, 'en/ja 键数一致');
});

console.log('batch19i ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
