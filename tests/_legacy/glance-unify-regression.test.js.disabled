/* 动态速览统一批（Stone 定，本批改完再定版）：顶栏两页签一致 5 图标
 * < 返回/↻ 刷新/⚙ 设置/⌄ 收起/× 关闭；底栏左更新时间、右页签专属
 * （活跃=自动补全开关，热点=排序胶囊），设置/诊断/清空收进 ⚙；
 * 今日活跃互关标记/只看有互动/点行跳主页/★对标持久化+筛选；
 * 本页热点最低增速门槛/已处理标记/忽略作者/悬停复制+写引用（不自动发送）；
 * 两页新鲜度说明+空状态引导；en/ja 键集一致。 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const src = (f) => fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8');
const content = src('content.js');
const settings = src('settings.js');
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

// 纯判定真执行（glance helpers 切片，含状态归一/筛选/引用 URL）
const helpers = slice(content, '  function glanceVelClass(vph) {', '  // 流速徽章三档');
const sb = { console };
vm.runInNewContext(helpers + '\nthis.__api={glanceIsMutual,glanceHasInteraction,glanceNormState,glanceFilterActive,glanceHotKeep,glanceQuoteUrl};', sb);
const A = sb.__api;

test('互关标记只认双侧显式 true，null/单侧不推断', () => {
  assert.strictEqual(A.glanceIsMutual({ f: true, fb: true }), true);
  assert.strictEqual(A.glanceIsMutual({ f: true, fb: null }), false);
  assert.strictEqual(A.glanceIsMutual({ f: null, fb: true }), false);
  assert.strictEqual(A.glanceIsMutual(null), false);
  assert.ok(content.includes('mutual: glanceIsMutual(getRel(h))'));
  assert.ok(content.includes('class="mutual"') && panelCss.includes('.mutual {'));
});

test('只看有互动 = 今日评+转>0；筛选与搜索/★ 可叠加', () => {
  assert.strictEqual(A.glanceHasInteraction({ p: 5, c: 0, r: 0 }), false);
  assert.strictEqual(A.glanceHasInteraction({ p: 0, c: 1, r: 0 }), true);
  assert.strictEqual(A.glanceHasInteraction({ p: 0, c: 0, r: 2 }), true);
  const rows = [
    { h: 'alice', name: 'Alice', p: 3, c: 0, r: 0 },
    { h: 'bob', name: 'Bob', p: 1, c: 2, r: 0 },
    { h: 'carol', name: 'Carol', p: 0, c: 0, r: 1 },
  ];
  assert.deepStrictEqual(A.glanceFilterActive(rows, { onlyInteract: true }).map((x) => x.h), ['bob', 'carol']);
  assert.deepStrictEqual(A.glanceFilterActive(rows, { onlyStar: true, stars: { alice: 1, carol: 1 } }).map((x) => x.h), ['alice', 'carol']);
  assert.deepStrictEqual(A.glanceFilterActive(rows, { onlyInteract: true, onlyStar: true, stars: { alice: 1, carol: 1 } }).map((x) => x.h), ['carol']);
  assert.deepStrictEqual(A.glanceFilterActive(rows, { query: '@bo' }).map((x) => x.h), ['bob']);
  assert.ok(content.includes("mkChip('interact', t('只看有互动')"));
  assert.ok(content.includes("mkChip('star', '★ ' + t('只看对标')"));
});

test('★/已处理/忽略状态归一：非法键丢弃、handle 小写、封顶', () => {
  const st = A.glanceNormState({
    stars: { '@Alice': 1, 'bad handle!': 1, bob: 0 },
    ignored: { Carol: true },
    done: { '12345': 1700000000000, abc: 1, '999': -5 },
  });
  const eq = (a, b) => assert.strictEqual(JSON.stringify(a), JSON.stringify(b));
  eq(st.stars, { alice: 1 });
  eq(st.ignored, { carol: 1 });
  eq(st.done, { '12345': 1700000000000 });
  eq(A.glanceNormState(null), { stars: {}, done: {}, ignored: {} });
  eq(A.glanceNormState([1, 2]), { stars: {}, done: {}, ignored: {} });
  // 持久化：本地键 + 跨标签页同步 + 载入恢复
  assert.ok(content.includes("const GLANCE_KEY = 'xam_glance_v1'"));
  assert.ok(content.includes('chrome.storage.local.set({ [GLANCE_KEY]: glanceState })'));
  assert.ok(content.includes('glanceState = glanceNormState(res && res[GLANCE_KEY])'));
  assert.ok(content.includes('glanceState = glanceNormState(ch[GLANCE_KEY].newValue)'));
});

test('点行跳主页（新标签），★/后台同步为行悬停钮不触发跳页', () => {
  assert.ok(content.includes("act === 'profile'"));
  assert.ok(content.includes("window.open('https://x.com/' + hh, '_blank', 'noopener')"));
  assert.ok(content.includes('data-act="profile" role="button"'));
  assert.ok(content.includes('data-act="star"') && content.includes('data-act="sync"'));
  assert.ok(content.includes("if (glanceState.stars[hh]) delete glanceState.stars[hh];"));
});

test('顶栏两页签一致 5 图标：< 返回/↻ 刷新/⚙ 设置/⌄ 收起/× 关闭，24×24 线性', () => {
  // 骨架顺序：edge(<) 在模板首位，refresh/gear 插入 toggle(⌄) 前，close(×) 在后
  const hd = slice(content, 'wrap.innerHTML = `', '<div class="sum">');
  const order = ['data-act="edge"', 'data-act="toggle"', 'data-act="close"'].map((k) => hd.indexOf(k));
  assert.ok(order[0] >= 0 && order[0] < order[1] && order[1] < order[2], '模板内 edge<toggle<close');
  assert.ok(content.includes('hd.insertBefore(rfB, toggleBtn); hd.insertBefore(gearB, toggleBtn);'), '刷新/齿轮在收起钮前');
  assert.ok(!content.includes('hotback'), '无第六个返回钮');
  assert.ok(content.includes("if (gear) gear.hidden = false;") && content.includes("if (rf) rf.hidden = false;"), '两页签都常显刷新/齿轮');
  assert.ok(hd.includes('<path d="M15 5l-7 7 7 7"/>'), '首钮 < 返回箭头不漏');
  assert.ok(panelCss.includes('button.edge { display: inline-flex;') && panelCss.includes('width: 24px; height: 24px'));
  assert.ok(panelCss.includes('button.act { display: inline-flex; align-items: center; justify-content: center; width: 24px; height: 24px;'));
  // 刷新按当前页签、齿轮两页签共用、首钮返回优先
  assert.ok(content.includes("if (panelTabCur === 'hot') renderRank(true);"));
  assert.ok(content.includes('else { scheduleScan(0); render(); }'));
  assert.ok(content.includes('rankSavedScrollY !== null') && content.includes('rankGoBack();'));
});

test('底栏统一：左更新时间、右页签专属；设置/诊断/清空文字去掉、收进 ⚙', () => {
  const ft = slice(content, '<div class="ft">', '</div>\n    `;');
  assert.ok(ft.includes('hdmeta-st') && ft.includes('hdmeta-at'), '左更新时间');
  assert.ok(ft.includes('data-act="auto"') && ft.includes('自动补全'), '活跃右=自动补全开关保留');
  assert.ok(ft.includes('data-act="ranksort"'), '热点右=排序胶囊');
  assert.ok(!ft.includes('data-act="diag"') && !ft.includes('data-act="set"') && !ft.includes('data-act="clear"'), '底栏无诊断/设置/清空文字');
  assert.ok(content.includes('data-setact="diag"') && content.includes('data-setact="clear"'), '诊断/清空在 ⚙ 弹层内');
  assert.ok(content.includes("t('动态速览设置')"), '齿轮弹层为动态速览设置');
});

test('本页热点最低增速门槛：设置键默认 0、归一夹取、采集/冻结榜双过滤、⚙ 可调', () => {
  assert.ok(settings.includes('rankMinVph: 0,'));
  assert.ok(settings.includes('s.rankMinVph = clampInt(s.rankMinVph, 0, 1000000, 0);'));
  assert.strictEqual(A.glanceHotKeep({ vph: 50, hk: 'a' }, { minVph: 80 }), false);
  assert.strictEqual(A.glanceHotKeep({ vph: 80, hk: 'a' }, { minVph: 80 }), true, '边界含');
  assert.strictEqual(A.glanceHotKeep({ vph: 1, hk: 'a' }, { minVph: 0 }), true, '0=不设门槛');
  assert.strictEqual(A.glanceHotKeep({ vph: 999, hk: 'Bob' }, { ignored: { bob: 1 } }), false, '忽略作者过滤');
  assert.ok(content.includes('glanceHotKeep(cand, { minVph: S.rankMinVph || 0, ignored: glanceState.ignored })'));
  assert.ok(content.includes('data-set="minvph"') && content.includes('patch.rankMinVph = n;'));
});

test('已抢评/已处理标记 + 忽略作者：悬停钮、行标记、持久化、⚙ 清除忽略', () => {
  assert.ok(content.includes("mkAct('done', isDone ? t('取消已处理标记') : t('标记已抢评 / 已处理')"));
  assert.ok(content.includes("chip.className = 'donechip'; chip.textContent = t('已处理');"));
  assert.ok(content.includes('glanceState.done[id] = Date.now();'));
  assert.ok(content.includes("mkAct('ignore', t('忽略作者')"));
  assert.ok(content.includes('glanceState.ignored[hk] = 1;'));
  assert.ok(content.includes('data-setact="unignore"') && content.includes('glanceState.ignored = {};'));
  assert.ok(panelCss.includes('.pane-hot .row.done { opacity: .55; }'));
});

test('悬停复制链接/写引用：引用只开编辑器、绝不自动发送', () => {
  assert.strictEqual(A.glanceQuoteUrl('alice', '123'),
    'https://x.com/intent/post?url=' + encodeURIComponent('https://x.com/alice/status/123'));
  assert.strictEqual(A.glanceQuoteUrl('', '123'),
    'https://x.com/intent/post?url=' + encodeURIComponent('https://x.com/i/status/123'));
  assert.ok(content.includes("mkAct('copy', t('复制链接')"));
  assert.ok(content.includes("mkAct('quote', t('写引用')"));
  const quoteSeg = slice(content, "} else if (kind === 'quote') {", "} else if (kind === 'done') {");
  assert.ok(quoteSeg.includes("window.open(glanceQuoteUrl(hh, id), '_blank', 'noopener')"));
  assert.ok(!/\.click\(\)|send|submit|postMessage/.test(quoteSeg), '引用路径无任何发送动作');
});

test('两页新鲜度说明 + 空状态引导文案', () => {
  assert.ok(content.includes("freshH.textContent = t('按本页已加载推文的浏览增速排行"));
  assert.ok(content.includes("freshA.textContent = t('本机记录的今日发 / 评 / 转"));
  assert.ok(content.includes("esc(t('还没有今日活跃数据'))"));
  assert.ok(content.includes("esc(t('没有符合筛选的用户'))"));
  assert.ok(content.includes("t('本页还没有可排行的推文。向下滚动加载带浏览量的推文后点顶栏刷新"));
  assert.ok(content.includes("t('当前页面不在热点生效范围内。"));
});

test('新文案 en/ja 同步且键集一致', () => {
  const en = JSON.parse(src('i18n-en.json')), ja = JSON.parse(src('i18n-ja.json'));
  assert.deepStrictEqual(Object.keys(en).sort(), Object.keys(ja).sort(), 'en/ja 键集一致');
  for (const k of ['返回 / 贴边隐藏', '刷新当前页签', '动态速览设置', '只看有互动', '只看对标',
    '标记 ★ 对标', '写引用', '忽略作者', '最低增速 /h', '清空今日活跃数据', '清除忽略',
    '还没有今日活跃数据', '没有符合筛选的用户']) {
    assert.ok(en[k], 'en 缺 ' + k);
    assert.ok(ja[k], 'ja 缺 ' + k);
  }
});

console.log('glance-unify ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
