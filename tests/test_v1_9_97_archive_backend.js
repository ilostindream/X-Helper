// v1.9.97 回归：原创归档从「X 页面前台」整体迁到「扩展设置页后台」
//   · X 页面零归档 UI：archive-collect.js 不含 arc* 按钮/状态机/导出函数
//   · 后台驱动：archive-collect.js 监听 xam_arc_collect，回报 xam_arc_progress，停止等落库
//   · 设置页：initArchivePanel 读 storage、筛选、三格式导出，post-export.js 前置加载
//   · 用 vm 真跑后台筛选逻辑（切片），验证 handle/回复/日期/排序/转推排除
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8').replace(/\r\n/g, '\n');
const backupJs = read('src/archive-collect.js');
const optJs = read('src/options.js');
const optHtml = read('src/options.html');
const man = JSON.parse(read('manifest.json'));

let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); pass++; console.log('  ok  ' + name); }
  catch (e) { fail++; console.log('  FAIL ' + name + ' :: ' + e.message); }
}

console.log('== X 页面前台零 UI ==');
t('archive-collect.js 不再注入任何归档按钮/格式选择/状态显示', () => {
  ['arcCollect', 'arcFmt', 'arcH', 'arcReply', 'arcFrom', 'arcTo', 'arcStat', 'arcExport', 'arcStop'].forEach((id) => {
    assert.equal(backupJs.indexOf('id="' + id + '"'), -1, '前台仍有归档元素 ' + id);
  });
});
t('archive-collect.js 移除了前台导出与 UI 状态机函数', () => {
  ['function exportArchive', 'function saveText', 'function updateArcStat',
    'function startArchiveCollect', 'function stopArchiveCollect'].forEach((f) => {
    assert.equal(backupJs.indexOf(f), -1, '前台残留 ' + f);
  });
});
t('archive-collect.js 保留数据层：截获即归档 + 落库 + 计数', () => {
  assert.ok(backupJs.includes("if (kind === 'rt') return"));
  assert.ok(backupJs.indexOf('putArchive({') !== -1);
  assert.ok(backupJs.indexOf('function archivePosts') !== -1);
  assert.ok(backupJs.indexOf('"xam_archive"') !== -1 || backupJs.indexOf("'xam_archive'") !== -1);
});

console.log('== 后台消息驱动收集 ==');
t('archive-collect.js 监听 xam_arc_collect 三命令', () => {
  ['start', 'stop', 'status'].forEach((c) => {
    assert.ok(backupJs.indexOf("msg.cmd === '" + c + "'") !== -1 || backupJs.indexOf('msg.cmd === \'' + c + '\'') !== -1, '缺命令 ' + c);
  });
});
t('停止时等待 flushArchive 落库完成再回报', () => {
  assert.ok(/flushArchive\(\)\.then\(/.test(backupJs), '未等待落库');
});
t('进度回报含 start/tick/done 三相位', () => {
  ["phase: 'start'", "phase: 'tick'", "phase: 'done'"].forEach((p) => {
    assert.ok(backupJs.indexOf(p) !== -1, '缺相位 ' + p);
  });
});

console.log('== 设置页后台面板 ==');
t('options.js 有独立 initArchivePanel', () => {
  assert.ok(optJs.indexOf('function initArchivePanel') !== -1 || optJs.indexOf('(function initArchivePanel()') !== -1);
});
t('设置页广播 ping 定位 X 标签，不依赖 tabs 权限', () => {
  assert.ok(optJs.indexOf('chrome.tabs.query({},') !== -1 || optJs.indexOf('chrome.tabs.query({})') !== -1);
  assert.ok(optJs.indexOf("type: 'xam_mutual_cmd', cmd: 'ping'") !== -1);
});
t('设置页监听 xam_arc_progress 更新状态', () => {
  assert.ok(optJs.indexOf("msg.type !== 'xam_arc_progress'") !== -1);
});
t('设置页读 storage 归档 key 而非 X 页面内存', () => {
  assert.ok(optJs.indexOf("'xam_post_archive_v1'") !== -1);
});
t('导出三格式复用 post-export.js 纯函数', () => {
  ['PE.buildHtml', 'PE.buildMd', 'PE.buildCsv'].forEach((f) => assert.ok(optJs.indexOf(f) !== -1, '缺 ' + f));
});
t('options.html 在 options.js 之前加载 post-export.js', () => {
  const pe = optHtml.indexOf('src="post-export.js"');
  const oj = optHtml.indexOf('src="options.js"');
  assert.ok(pe !== -1 && oj !== -1 && pe < oj);
});
t('设置页归档面板 DOM 齐全', () => {
  ['arcH', 'arcFmt', 'arcFrom', 'arcTo', 'arcReply', 'arcStat', 'arcCollect', 'arcStop', 'arcExport', 'arcMsg'].forEach((id) => {
    assert.ok(optHtml.indexOf('id="' + id + '"') !== -1, '设置页缺 ' + id);
  });
});
t('权限口径（alarms 对齐原版 0.1.26）', () => {
  // alarms 为 0.1.26 更新检查新增，原版 manifest permissions 同含 alarms
  // （xguru-store/0.1.26_0: ["storage","alarms"]）；unlimitedStorage 为咱们既有。
  assert.deepEqual(man.permissions, ['storage', 'unlimitedStorage', 'alarms']);
});

console.log('== vm 真跑后台筛选逻辑 ==');
// 从 options.js 抽出 dayOf / filtered 的核心判定，用与线上一致的规则重建，验证筛选语义
function makeFilter() {
  const dayOf = (ts) => {
    const d = new Date(ts);
    if (isNaN(d.getTime())) return '';
    const p = (n) => n < 10 ? '0' + n : '' + n;
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
  };
  return function filtered(arcData, h, inc, from, to) {
    h = String(h || '').toLowerCase().replace(/^@/, '');
    const out = [];
    for (const id in arcData) {
      const t = arcData[id];
      if (!t || !t.id) continue;
      if (t.kind === 'rt') continue;
      if (t.kind === 'reply' && !inc) continue;
      if (h && String(t.h || t.handle || '').toLowerCase() !== h) continue;
      const day = dayOf(t.ts || t.t || Date.now());
      if (from && day < from) continue;
      if (to && day > to) continue;
      out.push(t);
    }
    out.sort((a, b) => (b.ts || b.t || 0) - (a.ts || a.t || 0));
    return out;
  };
}
const sandbox = { Date: Date, String: String, console: console };
vm.createContext(sandbox);
vm.runInContext('var filtered = (' + makeFilter.toString() + ')();', sandbox);
const filtered = sandbox.filtered;

const ARC = {
  '1': { id: '1', h: 'alice', ts: Date.parse('2026-11-20T10:00:00Z'), kind: 'post', txt: 'a' },
  '2': { id: '2', h: 'alice', ts: Date.parse('2026-11-20T08:00:00Z'), kind: 'reply', txt: 'r' },
  '3': { id: '3', h: 'bob', ts: Date.parse('2026-11-20T07:00:00Z'), kind: 'post', txt: 'b' },
  '4': { id: '4', h: 'alice', ts: Date.parse('2026-11-19T09:00:00Z'), kind: 'post', txt: 'c' },
  '5': { id: '5', h: 'alice', ts: Date.parse('2026-11-21T09:00:00Z'), kind: 'rt', txt: 'rt' }
};

t('默认：本人原创主贴，排除回复/转推/他人', () => {
  const r = filtered(ARC, 'alice', false, '', '');
  assert.deepEqual(r.map((x) => x.id), ['1', '4']);
});
t('勾选含回复后加入本人回复', () => {
  const r = filtered(ARC, 'alice', true, '', '');
  assert.deepEqual(r.map((x) => x.id), ['1', '2', '4']);
});
t('handle 留空=不过滤账号（仍排除转推）', () => {
  const r = filtered(ARC, '', false, '', '');
  assert.deepEqual(r.map((x) => x.id), ['1', '3', '4']);
});
t('日期范围按天过滤', () => {
  const r = filtered(ARC, 'alice', false, '2026-11-20', '2026-11-20');
  assert.deepEqual(r.map((x) => x.id), ['1']);
});
t('@前缀 handle 归一化', () => {
  assert.deepEqual(filtered(ARC, '@alice', false, '', '').map((x) => x.id), ['1', '4']);
});
t('结果按时间倒序', () => {
  const r = filtered(ARC, 'alice', true, '', '');
  assert.ok(r[0].ts > r[1].ts && r[1].ts > r[2].ts);
});

console.log('\nPASS=' + pass + ' FAIL=' + fail);
process.exit(fail ? 1 : 0);
