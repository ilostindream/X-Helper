const assert = require('assert');
const fs = require('fs');
const C = require('../src/workbench-core.js');
let n = 0; const ok = (c, m) => { assert(c, m); n++; };
// route scope
ok(C.panelRouteAllowed('/home') && C.panelRouteAllowed('/explore') && C.panelRouteAllowed('/notifications'), 'main routes allowed');
ok(!C.panelRouteAllowed('/messages') && !C.panelRouteAllowed('/messages/123'), 'messages hidden');
ok(!C.panelRouteAllowed('/settings/account') && !C.panelRouteAllowed('/compose/post'), 'settings/compose hidden');
ok(!C.panelRouteAllowed('/i/account_analytics') && !C.panelRouteAllowed('/i/jf/creators'), 'analytics hidden');
// IME
ok(C.isImeEvent({ isComposing: true }) && C.isImeEvent({ keyCode: 229 }) && C.isImeEvent({ key: 'Process' }), 'ime detected');
ok(!C.isImeEvent({ key: 'Enter' }) && !C.isImeEvent(null), 'ime false');
// badge semantics
ok(C.tabBadge(3, false) === '3' && C.tabBadge(12, false) === '9+', 'badge cap');
ok(C.tabBadge(3, true) === '' && C.tabBadge(0, false) === '', 'badge hidden current/zero');
// ui prefs
const u = C.normalizeUiPrefs({ tab: 'hot', collapsed: 1, bmRange: 30, bmSort: 'bad', hitDays: 99, studioKind: 'draft' });
ok(u.tab === 'hot' && u.collapsed && u.bmRange === 30 && u.bmSort === 'views' && u.hitDays === 7 && u.studioKind === 'draft', 'prefs normalize');
ok(C.normalizeUiPrefs(null).tab === 'me', 'prefs default');
// error classify
ok(C.classifyError(new Error('AbortError timeout')) === 'timeout', 'err timeout');
ok(C.classifyError('HTTP 429 rate limit') === 'rate-limit', 'err 429');
ok(C.classifyError('QUOTA exceeded') === 'quota' && C.classifyError('Failed to fetch') === 'network', 'err quota/network');
// wiring
const wb = fs.readFileSync(__dirname + '/../src/workbench.js', 'utf8');
ok(wb.includes('xam_ui_v1') && wb.includes('saveUiPrefs()'), 'prefs wired');
ok(wb.includes('panelRouteAllowed(location.pathname)'), 'route wired');
ok(wb.includes('C.isImeEvent(e)'), 'ime wired');
ok(wb.includes('set-unmute') && wb.includes('set-peek-normal'), 'mute status wired');
ok(wb.includes('maxlength="2000"'), 'persona 2000');
ok(wb.includes('checkMetricAlerts()')&&wb.includes('everyVisible(wbTick, 60000)'), 'metric recheck');
const i18n = fs.readFileSync(__dirname + '/../src/i18n-core.js', 'utf8');
ok((i18n.match(/自动弹出已免打扰至/g) || []).length >= 2, 'i18n mute en/ja');
console.log('test_xguru021_gapfill4: ' + n + ' passed');
// import whitelist + reduced motion scope
const opt = fs.readFileSync(__dirname + '/../src/options.js', 'utf8');
ok(opt.includes('EXPORT_HISTORY_KEYS.concat(EXPORT_UI_KEYS)') && opt.includes('Number(j._ver) > 2'), 'import whitelist+ver');
for (const f of ['workbench.css','reply-review.css','ai-sprite-front.css']) {
  const css = fs.readFileSync(__dirname + '/../src/' + f, 'utf8');
  ok(css.includes('xam-reduced-global') && !css.includes('@media (prefers-reduced-motion:reduce){*{'), f + ' reduced scoped');
}
console.log('gapfill4 extra passed');
