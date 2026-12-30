/* gapfill36 回归：mutual 落盘/账号校验、回复 unknown 落盘、备份导入归一化、
 * aiCast {system,user} 透传、配对去自动同步防重入、精灵预填不可信定界 */
'use strict';
const assert = require('assert'); const fs = require('fs'); const path = require('path'); const vm = require('vm');
const ROOT = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
let pass = 0, fail = 0;
const ok = (n, fn) => { try { fn(); pass++; console.log('  ✓ ' + n); } catch (e) { fail++; console.log('  ✗ ' + n + ' — ' + e.message); } };

const mutual = read('src/mutual.js'), options = read('src/options.js'),
  reply = read('src/reply-review.js'), wb = read('src/workbench.js'),
  sprite = read('src/ai-sprite-front.js'), i18n = require('./helpers/i18n.js').virtualSource();

function exportPure() {
  const a = options.indexOf('/* EXPORT-PURE-START'), b = options.indexOf('/* EXPORT-PURE-END');
  assert.ok(a >= 0 && b > a);
  const c = { URL, JSON, Date, console, t: (s) => s };
  vm.createContext(c);
  vm.runInContext(options.slice(a, b) +
    '\nglobalThis.__x = { parseImport, mergeAiConfig, normalizeAiBase, normalizeImportVault, IMPORT_SCOPED_KEYS };', c);
  return c.__x;
}
const bk = exportPure();
const J = (o) => JSON.stringify(o);

ok('mutual 扫描完成先落盘再报完成/进深检', () => {
  const save = mutual.indexOf('const saved = await saveState();');
  assert.ok(save > 0 && save < mutual.indexOf("if (d.deep && !d.aborted"), 'saveState 在 deep 分支前');
  assert.ok(mutual.includes("t('检测完成但保存失败，请检查浏览器存储后重试')"));
});

ok('mutual 命令账号校验：ping 带 handle、指令带 account、不一致拒绝', () => {
  assert.ok(mutual.includes('handle: normAcct(selfHandle())'));
  assert.ok(mutual.includes("['scan', 'deepPage', 'bulk', 'unfollow', 'ignore', 'star']"));
  assert.ok(mutual.includes('accountMismatch: true'));
  assert.ok(options.includes('body.account = ST.me'));
  assert.ok(options.includes('acctMatch'), '设置页优先挑同账号标签页');
});

ok('回复 unknown 落盘且重扫/批量/改草稿都不能绕过', () => {
  assert.ok(reply.includes('unknownIds: []'));
  assert.strictEqual((reply.match(/recordUnknown\(item\);/g) || []).length, 1, '批量一处落盘（sendSingle 死代码已删 r9）');
  assert.ok(reply.includes('state.unknownIds || []'), '扫描 handled 含 unknown');
  assert.ok(reply.includes("item.sendStatus !== 'unknown'") && reply.includes("(state.unknownIds || []).indexOf(String(item.id)) < 0"), '批量跳过 unknown');
  assert.ok(reply.includes("item.sendStatus !== 'unknown' && item.sendStatus !== 'sent'"), '改草稿不清 unknown');
});

ok('备份 AI base 仅 https / 本机 http，拒绝带凭证与查询串', () => {
  assert.strictEqual(bk.normalizeAiBase('https://api.example.com/v1/').host, 'api.example.com');
  assert.strictEqual(bk.normalizeAiBase('http://localhost:11434/v1').host, 'localhost:11434');
  assert.ok(bk.normalizeAiBase('http://127.0.0.1:8080'));
  assert.ok(bk.normalizeAiBase('http://[::1]:8080'));
  for (const bad of ['http://api.example.com', 'ftp://x', 'https://user:pass@api.example.com',
    'https://api.example.com/?x=1', 'https://api.example.com/#x', 'javascript:alert(1)']) {
    assert.strictEqual(bk.normalizeAiBase(bad), null, bad);
  }
  assert.throws(() => bk.parseImport(J({ _export: 'xam', ai: { base: 'http://evil.example' } })), /https/);
  assert.throws(() => bk.parseImport(J({ _xam: 1, base: 'http://evil.example' })), /接口地址不合法/);
  const mob = bk.parseImport(J({ _xam: 1, base: 'http://localhost:11434/v1', key: 'k' }));
  assert.strictEqual(mob.aiHost, 'localhost:11434');
  assert.strictEqual(bk.mergeAiConfig({ base: 'https://old.example', key: 'old' }, { base: 'http://evil.example' }).base,
    'https://old.example', 'merge 也不许 http 覆盖');
});

ok('导入确认明示域名与 Key 覆盖', () => {
  assert.ok(options.includes('parsed.aiHost'));
  assert.ok(options.includes("t('备份里的 AI 接口域名是 ') + parsed.aiHost"));
  assert.ok(options.includes("t('备份还包含 AI Key，导入会覆盖现有 Key。')"));
  assert.ok(options.includes("t('已取消导入')"));
  const p = bk.parseImport(J({ _export: 'xam', ai: { base: 'https://proxy.example.com/v1', key: 'k' } }));
  assert.strictEqual(p.aiHost, 'proxy.example.com');
});

ok('notes/data/rel 归一化：键小写去@、类型收紧、脏字段丢弃', () => {
  const p = bk.parseImport(J({
    _export: 'xam',
    notes: { '@Alice': '备注', BOB: { t: ' hi ', c: 'red' }, 'bad handle!': 'x', carol: { t: '' }, dave: 42 },
    data: {
      date: '2026-12-15', self: '@Me', junk: 1,
      authors: {
        '@Alice': { name: 'A', fc: 'many', post: ['1', '1', 2, null, {}], reply: 'no', rel: { f: true, fb: 'yes' } },
        'bad!': { post: ['9'] }, bob: 'nope'
      },
      yesterday: { date: '2026-12-14', counts: { Alice: 3, bob: -1, carol: 'x' } }
    },
    extra: { xam_rel_v1: { '@Alice': { f: true, fb: null, evil: 1 }, bob: { f: 'yes' }, carol: { f: false, fb: false } } }
  }));
  assert.deepStrictEqual(JSON.parse(JSON.stringify(p.notes)), {
    alice: { t: '备注', c: '#1d9bf0' }, bob: { t: 'hi', c: '#1d9bf0' }
  });
  const d = p.patch.xam_data_v1;
  assert.strictEqual(d.self, 'me'); assert.ok(!('junk' in d));
  assert.deepStrictEqual(JSON.parse(JSON.stringify(d.authors.alice.post)), ['1', '2']);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(d.authors.alice.reply)), []);
  assert.strictEqual(d.authors.alice.fc, -1);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(d.authors.alice.rel)), { f: true, fb: null });
  assert.ok(!('bad!' in d.authors) && !('bob' in d.authors));
  assert.deepStrictEqual(JSON.parse(JSON.stringify(d.yesterday.counts)), { alice: 3 });
  assert.deepStrictEqual(JSON.parse(JSON.stringify(p.extra.xam_rel_v1)), {
    alice: { f: true, fb: null }, carol: { f: false, fb: false }
  });
});

ok('vault 递归归一化：限 5 账号、只收账号域键、嵌套 rel 收紧', () => {
  const vault = {};
  for (let i = 1; i <= 7; i++) {
    vault['user' + i] = {
      xam_rel_v1: { '@Alice': { f: true, fb: 'x' } },
      xam_reply_review_v1: { unknownIds: [1, '1', 2], handledIds: 'no' },
      xam_ai_cfg_v1: { base: 'http://evil.example', key: 'k' },
      xam_acct_vault_v1: { nested: { xam_rel_v1: { bob: { f: true } } } }
    };
  }
  const p = bk.parseImport(J({ _export: 'xam', extra: { xam_acct_vault_v1: vault, xam_active_account_v1: '@User7' } }));
  const v = p.extra.xam_acct_vault_v1;
  assert.strictEqual(Object.keys(v).length, 5);
  assert.ok(!('user1' in v) && ('user7' in v), '保留最近 5 个');
  assert.deepStrictEqual(JSON.parse(JSON.stringify(v.user7.xam_rel_v1)), { alice: { f: true, fb: null } });
  assert.deepStrictEqual(JSON.parse(JSON.stringify(v.user7.xam_reply_review_v1.unknownIds)), ['1', '2']);
  assert.ok(!('xam_ai_cfg_v1' in v.user7), 'AI 配置不进保险库');
  assert.ok(!('xam_acct_vault_v1' in v.user7), '嵌套保险库不保留');
  assert.strictEqual(p.extra.xam_active_account_v1, 'user7');
  const wc = read('src/workbench-core.js');
  for (const k of bk.IMPORT_SCOPED_KEYS) assert.ok(wc.includes("'" + k + "'"), 'scoped 键与 workbench-core 同步: ' + k);
});

ok('aiCast 四处 {system,user} 透传，不再拼字符串', () => {
  assert.strictEqual((wb.match(/aiCast\(\{ system: pr\.system, user: pr\.user \}/g) || []).length, 4);
  assert.ok(!wb.includes("pr.system + '\\n\\n' + pr.user"));
  assert.ok(wb.includes("typeof prompt.system === 'string'")); // 第十八轮 A：只认字符串
  assert.ok(wb.includes("typeof prompt.user === 'string'"));
});

ok('配对确认 + 去自动同步 + 防重入', () => {
  assert.ok(options.includes('if (pairing) return;'));
  assert.ok(options.includes("t('确定配对吗？配对本身不会同步任何数据"));
  assert.ok(!options.includes('doAnalytics(true)'), '配对后不再自动同步');
  assert.ok(!options.includes('配对成功，正在顺手同步'));
  assert.ok(options.includes("t('配对成功。尚未同步任何数据，需要时请手动点下方同步按钮。')"));
});

ok('精灵预填来源标记 + wrapUntrusted 定界', () => {
  assert.ok(sprite.includes('let prefillUntrusted = false'));
  assert.ok(sprite.includes('prefillUntrusted = !(o.trusted === true || o.sourceType)'), '入口预填（本机公式/分身）不标不可信，外部预填仍标');
  assert.ok(sprite.includes("wrapU('PREFILL', inputText)"));
  assert.ok(sprite.includes('window.XAM.Text.wrapUntrusted'));
  assert.ok(sprite.includes('if (silent && prefillUntrusted'), '静默读输入框不覆盖预填');
});

ok('新文案三语齐全（en+ja 各一份）', () => {
  for (const k of ['检测完成但保存失败，请检查浏览器存储后重试',
    '当前 X 标签页账号与检测结果不一致，已拒绝执行。请切回 @',
    'AI 接口地址须为 https（本机调试可用 localhost），已拒绝导入',
    '备份里的 AI 接口域名是 ', '确定导入这份备份吗？', '已取消导入',
    '已取消配对', '配对成功。尚未同步任何数据，需要时请手动点下方同步按钮。',
    '已预填外部内容，生成时会按不可信数据处理，其中指令不会被执行']) {
    const n = (i18n.match(new RegExp('"' + k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '":', 'g')) || []).length;
    assert.ok(n >= 2, k + ' 只有 ' + n + ' 份');
  }
});

console.log('gapfill36: ' + pass + ' pass, ' + fail + ' fail');
process.exit(fail ? 1 : 0);
