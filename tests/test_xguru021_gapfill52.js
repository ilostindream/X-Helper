/* 回归：今日发布明细正文（details.full_text）+ 头部字号显式锁定 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const SC = require('../src/earnings-sync-core.js');
const wb = fs.readFileSync(path.join(__dirname, '..', 'src', 'workbench.js'), 'utf8');
const css = fs.readFileSync(path.join(__dirname, '..', 'src', 'workbench.css'), 'utf8');
const eu = fs.readFileSync(path.join(__dirname, '..', 'src', 'earnings-ui.js'), 'utf8');
let pass = 0, fail = 0;
const ok = (n, fn) => { try { fn(); pass++; console.log('  ✓ ' + n); } catch (e) { fail++; console.log('  ✗ ' + n + ' — ' + e.message); } };
const now = Date.now();
const fx = { data: { viewer: { user_results: { result: { core: { screen_name: 'me' }, tweets_results: [
  { result: { rest_id: '1', details: { created_at_ms: now, full_text: '短帖正文 https://t.co/abc' },
    organic_metrics_total: [{ metric_type: 'Impressions', metric_value: 136 }] } },
  { result: { rest_id: '2', details: { created_at_ms: now, full_text: '回复正文', in_reply_to_status_id_str: '9' },
    organic_metrics_total: [{ metric_type: 'Impressions', metric_value: 7 }] } },
  { result: { rest_id: '3', details: { created_at_ms: now, full_text: '' },
    url_entities: [{ expanded_url: 'https://x.com/i/article/42' }],
    article: { article_results: { result: { rest_id: '42', title: '文章标题' } } },
    organic_metrics_total: [{ metric_type: 'Impressions', metric_value: 50 }] } },
] } } } } };
const posts = SC.parseContent(fx);
ok('details.full_text 正文解析（去尾部 t.co）', () => assert.strictEqual(posts[0].text, '短帖正文'));
ok('回复正文与 kind', () => { assert.strictEqual(posts[1].text, '回复正文'); assert.strictEqual(posts[1].kind, 'reply'); });
ok('文章标题兜底正文', () => { assert.strictEqual(posts[2].text, '文章标题'); assert.strictEqual(posts[2].kind, 'article'); });
ok('旧空正文本地归档回填', () => assert.ok(wb.includes('postArchive[String(p.id)]')));
ok('合并时空正文不冲旧文', () => assert.ok(eu.includes('!p.text && old.text')));
ok('头部按钮字体继承', () => assert.ok(css.includes('.xwb-card .xwb-tools .xwb-ico{width:26px;height:26px;border-radius:8px}')));
ok('名字/粉丝字号显式锁定', () => {
  assert.ok(css.includes('.xwb-card .xwb-namerow>b{font-size:14px'));
  assert.ok(css.includes('.xwb-card .xwb-acct-stat{font-size:11px'));
});
ok('收益柱高/字号对齐原版', () => {
  assert.ok(css.includes('height:118px;margin-top:10px'));
  assert.ok(css.includes('.xwb-money b{font-size:23px'));
  assert.ok(css.includes('.xwb-barval{font-size:12px'));
  assert.ok(css.includes('.xwb-barlegend{display:flex;flex-wrap:wrap;gap:4px 12px;justify-content:center;margin-top:6px;color:var(--mute);font-size:11px}'));
});
ok('精灵/气泡尺寸对齐原版', () => {
  assert.ok(css.includes('width:46px;height:46px;flex:none'));
  assert.ok(css.includes('max-width:82px'));
  assert.ok(css.includes('font-size:9.5px;line-height:1.25'));
});
ok('本期曝光数值/占比条/贴纸对齐原版', () => {
  assert.ok(css.includes('.xwb-expo-grid b{font-size:20px'));
  assert.ok(css.includes('.xwb-rbar-track{position:relative;height:18px;background:transparent;')); // Stone 要求去灰保持透明，与原版 .ratio 灰底差异见 CSS 注释（第八轮 C 区）
  assert.ok(css.includes('border-radius:9px;overflow:hidden;display:flex'));
  assert.ok(css.includes('transform:rotate(12deg)'));
  assert.ok(css.includes('.xwb-paycal-days b{font-size:21px'));
  assert.ok(css.includes('.xwb-chart{position:relative;height:52px'));
});
console.log('gapfill52: ' + pass + ' pass, ' + fail + ' fail');
process.exit(fail ? 1 : 0);
