'use strict';
/* r6c 深色/浅色主题一致性回归：
 * 口径：html[data-xam-theme]（content.js syncXamTheme 写入，含 panelTheme
 * 固定深浅）是权威；系统 prefers-color-scheme 只作属性缺失时的兜底，
 * 不得盖过已判定的浅色。X 页面内注入的 CSS/JS 均须守此口径
 * （share-poster/tip 已有先例：dark follows X theme）。 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
let pass = 0, fail = 0;
function ok(name, fn) {
  try { fn(); pass++; console.log('ok -', name); }
  catch (e) { fail++; console.log('FAIL -', name, '::', e.message); }
}

/* 从源码切出单个函数声明并在假 document 下执行 */
function sliceFn(src, name) {
  const i = src.indexOf('function ' + name + '(');
  assert.ok(i >= 0, '找不到 function ' + name);
  let depth = 0, j = src.indexOf('{', i);
  const start = j;
  for (; j < src.length; j++) {
    if (src[j] === '{') depth++;
    else if (src[j] === '}' && --depth === 0) break;
  }
  return src.slice(i, j + 1);
}
function runFn(src, name, env) {
  const code = sliceFn(src, name) + '\n;' + name + '();';
  return vm.runInNewContext(code, env);
}
/* env: {attr, bodyBg(null=无body), htmlBg, colorSchemeComputed, inlineCs, placeholder, prefersDark} */
function makeEnv(o) {
  const html = {
    dataset: o.attr ? { xamTheme: o.attr } : {},
    style: { colorScheme: o.inlineCs || '' },
    getAttribute: (k) => (k === 'data-xam-theme' ? (o.attr || null) : null),
  };
  const body = o.bodyBg == null ? null : { __bg: o.bodyBg };
  html.__bg = o.htmlBg || 'rgba(0, 0, 0, 0)';
  html.__cs = o.colorSchemeComputed || '';
  return {
    document: {
      documentElement: html,
      body,
      getElementById: (id) => (id === 'placeholder' && o.placeholder ? {} : null),
    },
    window: { matchMedia: () => ({ matches: !!o.prefersDark }) },
    getComputedStyle: (el) => {
      if (!el) throw new Error('getComputedStyle(null)');
      return { backgroundColor: el.__bg || '', colorScheme: el.__cs || '' };
    },
  };
}

const content = read('src/content.js');
const tooltip = read('src/tooltip-core.js');
const xrank = read('src/x-rank.js');
const reply = read('src/reply-review.js');
const obCss = read('src/onboarding-spotlight.css');

/* --- 1. bkTheme：computed color-scheme 双值不得先判 dark --- */
ok('bkTheme: color-scheme="light dark" + 白底 => light', () => {
  const v = runFn(content, 'bkTheme', makeEnv({ colorSchemeComputed: 'light dark', bodyBg: 'rgb(255, 255, 255)' }));
  assert.strictEqual(v, 'light');
});
ok('bkTheme: color-scheme="light dark" + 黑底 => dark', () => {
  const v = runFn(content, 'bkTheme', makeEnv({ colorSchemeComputed: 'light dark', bodyBg: 'rgb(0, 0, 0)' }));
  assert.strictEqual(v, 'dark');
});
ok('bkTheme: color-scheme 单值 dark + 白底 => dark（X 明示）', () => {
  const v = runFn(content, 'bkTheme', makeEnv({ colorSchemeComputed: 'dark', bodyBg: 'rgb(255, 255, 255)' }));
  assert.strictEqual(v, 'dark');
});
ok('bkTheme: data-xam-theme=light 权威，盖过黑底', () => {
  const v = runFn(content, 'bkTheme', makeEnv({ attr: 'light', bodyBg: 'rgb(0, 0, 0)', colorSchemeComputed: 'dark' }));
  assert.strictEqual(v, 'light');
});

/* --- 2. body 尚不存在（document_start）时退 documentElement，不误判 light --- */
ok('detectThemeRaw: 无 body + html 黑底 => dark', () => {
  const v = runFn(content, 'detectThemeRaw', makeEnv({ bodyBg: null, htmlBg: 'rgb(0, 0, 0)' }));
  assert.strictEqual(v, 'dark');
});
ok('detectThemeRaw: 无 body + html 透明 + inline colorScheme dark => dark', () => {
  const v = runFn(content, 'detectThemeRaw', makeEnv({ bodyBg: null, inlineCs: 'dark' }));
  assert.strictEqual(v, 'dark');
});
ok('tooltip theme: 无 body + html 黑底 => dark', () => {
  const v = runFn(tooltip, 'theme', makeEnv({ bodyBg: null, htmlBg: 'rgb(21, 32, 43)' }));
  assert.strictEqual(v, 'dark');
});
ok('x-rank bodyIsDark: 无 body + html 黑底 => true', () => {
  const v = runFn(xrank, 'bodyIsDark', makeEnv({ bodyBg: null, htmlBg: 'rgb(0, 0, 0)' }));
  assert.strictEqual(v, true);
});
ok('detectThemeRaw: placeholder 黑底不判、退 inline light', () => {
  const v = runFn(content, 'detectThemeRaw', makeEnv({ bodyBg: 'rgb(0, 0, 0)', placeholder: true, inlineCs: 'light' }));
  assert.strictEqual(v, 'light');
});

/* --- 3. reply-review 操作条：属性权威，兜底认 Dim 亮度 --- */
ok('replyBarDark: data-xam-theme=light + 系统深色 + 黑底 => false（固定浅色不被盖）', () => {
  const v = runFn(reply, 'replyBarDark', makeEnv({ attr: 'light', bodyBg: 'rgb(0, 0, 0)', prefersDark: true }));
  assert.strictEqual(v, false);
});
ok('replyBarDark: 属性缺失 + Dim 底 rgb(21,32,43) + 系统浅色 => true', () => {
  const v = runFn(reply, 'replyBarDark', makeEnv({ bodyBg: 'rgb(21, 32, 43)', prefersDark: false }));
  assert.strictEqual(v, true);
});
ok('replyBarDark: 属性缺失 + 白底 + 系统深色 => false（跟 X 不跟系统）', () => {
  const v = runFn(reply, 'replyBarDark', makeEnv({ bodyBg: 'rgb(255, 255, 255)', prefersDark: true }));
  assert.strictEqual(v, false);
});
ok('replyBarDark: data-xam-theme=dark => true', () => {
  const v = runFn(reply, 'replyBarDark', makeEnv({ attr: 'dark', bodyBg: 'rgb(255, 255, 255)' }));
  assert.strictEqual(v, true);
});
ok('replyBarDark: 属性缺失 + 透明底 + 系统深色 => true（兜底）', () => {
  const v = runFn(reply, 'replyBarDark', makeEnv({ bodyBg: 'rgba(0, 0, 0, 0)', prefersDark: true }));
  assert.strictEqual(v, true);
});
ok('reply-review 操作条改走 replyBarDark()', () => {
  assert.ok(/replyAllBar\.classList\.toggle\('dark', replyBarDark\(\)\)/.test(reply));
});

/* --- 4. onboarding-spotlight.css：prefers 块须守卫已判定浅色 --- */
ok('onboarding CSS: prefers 深色块内选择器全带 html:not([data-xam-theme="light"]) 守卫', () => {
  // 括号匹配抽 prefers 块，逐选择器断言带守卫
  const inners = [];
  const re = /@media \(prefers-color-scheme:\s*dark\)\s*\{/g;
  let m;
  while ((m = re.exec(obCss))) {
    let depth = 1, j = re.lastIndex;
    while (depth > 0 && j < obCss.length) {
      if (obCss[j] === '{') depth++;
      else if (obCss[j] === '}') depth--;
      j++;
    }
    inners.push(obCss.slice(re.lastIndex, j - 1));
  }
  assert.ok(inners.length >= 5, 'prefers 块数 ' + inners.length);
  let checked = 0;
  for (const rawInner of inners) {
    const inner = rawInner.replace(/\/\*[\s\S]*?\*\//g, '');
    for (const rule of inner.split('}')) {
      const sel = rule.split('{')[0].trim();
      if (!sel) continue;
      checked++;
      for (const s of sel.split(',')) {
        assert.ok(s.trim().startsWith('html:not([data-xam-theme="light"])'),
          '未守卫选择器: ' + s.trim());
      }
    }
  }
  assert.ok(checked >= 10, '已查选择器组 ' + checked);
});
ok('onboarding CSS: data-xam-theme 深色镜像仍在（spot-tip/cele-pro）', () => {
  assert.ok(obCss.includes('html[data-xam-theme="dark"] .xwb-spot-tip { background: #16181c'));
  assert.ok(obCss.includes('html[data-xam-theme="dark"] .xwb-cele-pro{'));
});

console.log(`\nr6c_theme_consistency: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
