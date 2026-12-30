'use strict';
/* 第十八轮 C（6）：调试探针脱敏锁定。
 * 1) inject.js 结构探针此前把首个用户对象 JSON 原文打控制台并提示整段
 *    发回开发者——改为字段路径+类型/长度/计数+掩码 handle 的结构摘要；
 * 2) content.js 调试 log 里的 handle/推文 id 原文改掩码，启动打点不再
 *    带 location.href（路径含 handle/推文 id、查询串含搜索词）；
 * 3) workbench today-live 诊断不再打账号指标数值原文，只打齐备/方向/位数；
 * 4) 全仓静态扫描：console 调用不许再出现 JSON.stringify 原文、对象转储
 *    （dir/table）或 location.href。 */
const fs = require('fs'), path = require('path'), assert = require('assert'), vm = require('vm');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };

ok(JSON.parse(read('manifest.json')).version === require('./helpers/version').EXPECTED_VERSION, '未升版');

/* 1) 探针行为实跑：喂含敏感值的用户对象，输出不得含任何原文 */
{
  const inject = read('src/inject.js');
  const i = inject.indexOf('let probed = false;');
  const j = inject.indexOf('\n  let hotTpl', i);
  assert.ok(i >= 0 && j > i, 'slice probe');
  const seg = inject.slice(i, j);
  const run = (debug) => {
    const logs = [];
    const ctx = vm.createContext({
      DEBUG: debug,
      console: { log: (...a) => logs.push(a) },
      P: require(path.join(ROOT, 'src/parse-core.js')), // S2-11 解析核先行
    });
    vm.runInContext(seg + '\n;globalThis.__api = { probeUserNode, probeUserShape };', ctx);
    return { api: ctx.__api, logs };
  };
  const node = {
    __typename: 'User',
    rest_id: '1234567890123',
    core: { screen_name: 'secret_handle', name: 'Secret Name', created_at_ms: 1700000000000 },
    legacy: {
      description: 'private bio text', location: 'Secret City',
      followers_count: 123456, friends_count: 654,
      profile_image_url_https: 'https://example.com/secret.jpg',
      entities: { url: { urls: [{ expanded_url: 'https://secret.example/path' }] } },
    },
    relationship_perspectives: { following: true, followed_by: false },
    verification: { is_blue_verified: true },
  };
  const { api, logs } = run(true);
  api.probeUserNode(node);
  api.probeUserNode(node); // 只探一次
  ok(logs.length === 1, '探针只打一次');
  const out = JSON.stringify(logs[0]);
  for (const secret of ['secret_handle', 'Secret Name', 'private bio', 'Secret City',
    '123456', '1700000000000', 'secret.jpg', 'secret.example', 'boolean=true', 'boolean=false'])
    ok(!out.includes(secret), '探针输出不含原文: ' + secret);
  const shape = logs[0][1];
  ok(shape.handle === 's***(len=13)', 'handle 掩码: ' + shape.handle);
  ok(shape.fields.includes('$.core.screen_name:string(len=13)'), '字段路径+类型+长度保留');
  ok(shape.fields.includes('$.legacy.followers_count:number'), '计数只报类型不报值');
  ok(shape.fields.includes('$.relationship_perspectives.following:boolean'), '关系标记只报类型不报值');
  ok(shape.fields.includes('$.__typename:string=User'), '__typename 结构枚举保留');
  ok(shape.fields.some((f) => f.startsWith('$.legacy.entities.url.urls:array(len=1)')), '数组只报计数');
  ok(String(logs[0][0]).includes('已脱敏'), '探针提示已脱敏');
  const off = run(false);
  off.api.probeUserNode(node);
  ok(off.logs.length === 0, 'DEBUG 关时探针不打');
  const cyc = { core: { screen_name: 'abc' } };
  cyc.self = cyc;
  ok(api.probeUserShape(cyc).fields.some((f) => f.includes('(cycle)')), '循环引用不挂死');
  ok(!inject.includes('JSON.stringify(node)'), 'inject 无用户对象 JSON 原文打印');
}

/* 2) content.js：maskLogId 行为 + 调用点全掩码 + 启动打点无 href */
{
  const content = read('src/content.js');
  const i = content.indexOf('const maskLogId');
  const j = content.indexOf('};', i);
  assert.ok(i >= 0 && j > i, 'slice maskLogId');
  const ctx = vm.createContext({});
  vm.runInContext(content.slice(i, j + 2) + '\n;globalThis.__mask = maskLogId;', ctx);
  ok(ctx.__mask('secret_handle') === 's***(len=13)', 'maskLogId 掩码 handle');
  ok(ctx.__mask('') === '(none)' && ctx.__mask(null) === '(none)', 'maskLogId 空值');
  for (const call of [
    "log(t('DOM 通道记录'), maskLogId(handle), kind);",
    "log(t('流速过滤隐藏推文'), maskLogId(tid),",
    "log(t('只看未关注：隐藏已关注账号推文'), maskLogId(hl));",
    "log(t('内容屏蔽隐藏评论'), maskLogId(id), rec.reason);",
    "log(t('识别到本人账号'), maskLogId(h));",
    "log(t('同步完成'), maskLogId(target),",
  ]) ok(content.includes(call), 'log 调用点已掩码: ' + call);
  const bare = content.split('\n').filter((l) => /^\s*log\(/.test(l) &&
    /, (handle|hl|h|target|tid|id)[,)]/.test(l));
  ok(bare.length === 0, 'content log 无裸 handle/id: ' + bare.join(' | '));
  ok(!/console\.\w+\([^\n]*location\.href/.test(content), '启动打点不带 location.href');
}

/* 3) workbench today-live 不打指标数值原文 */
{
  const wb = read('src/workbench.js');
  const line = wb.split('\n').find((l) => l.includes("console.info('[x-helper] today-live'"));
  ok(!!line, 'today-live 诊断保留');
  for (const raw of ['total: live.total', 'prevTotal: live.prevTotal', 'changePct: live.changePct'])
    ok(!line.includes(raw), 'today-live 不打原文: ' + raw);
  ok(line.includes('hasTotal') && line.includes('changeSign') && line.includes('source: live.source'),
    'today-live 保留齐备/方向/来源诊断');
}

/* 4) 全仓 console 静态扫描（src + mobile-ai/src，跳过注释行） */
{
  const walk = (d) => fs.readdirSync(d, { withFileTypes: true })
    .flatMap((e) => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]);
  const files = [...walk(path.join(ROOT, 'src')), ...walk(path.join(ROOT, 'mobile-ai', 'src'))]
    .filter((f) => f.endsWith('.js'));
  const bad = [];
  for (const f of files) {
    fs.readFileSync(f, 'utf8').split('\n').forEach((l, idx) => {
      const t = l.trim();
      if (t.startsWith('//') || t.startsWith('*')) return;
      if (!/console\.(log|debug|info|warn|error|dir|table|trace)\b/.test(l)) return;
      const rel = path.relative(ROOT, f) + ':' + (idx + 1);
      if (/console\.(dir|table)\b/.test(l)) bad.push(rel + ' 对象转储');
      if (/console\.\w+\([^\n]*JSON\.stringify/.test(l)) bad.push(rel + ' JSON 原文');
      if (/console\.\w+\([^\n]*location\.href/.test(l)) bad.push(rel + ' location.href');
      if (/console\.\w+\([^\n]*,\s*(state|S|settings|storage|node|authors|meta)\s*\)/.test(l))
        bad.push(rel + ' 整对象原文');
    });
  }
  ok(bad.length === 0, 'console 无原文打印: ' + bad.join(' | '));
}

console.log('r18c-probe-redaction: ' + n + ' passed, 0 failed');
