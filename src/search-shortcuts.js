/* X-Helper · X 搜索框快捷语法展开器（零依赖纯本地）
 * 对标 Tweet Hunter X：输入 /me、/hits、/media、/links、/today 等自动展开成高级搜索语法。
 * 暴露：window.XAM.SearchShortcuts.expand(input, myHandle)
 */
(function (root) {
  'use strict';

  var SHORTCUTS = [
    { cmd: '/me', label: '我发过的帖子', fn: function (h, rest) { return 'from:' + h + (rest ? ' ' + rest : ''); } },
    { cmd: '/hits', label: '我的高赞帖（>=50 赞）', fn: function (h, rest) { return 'from:' + h + ' min_faves:50' + (rest ? ' ' + rest : ''); } },
    { cmd: '/viral', label: '我的大爆帖（>=200 赞）', fn: function (h, rest) { return 'from:' + h + ' min_faves:200' + (rest ? ' ' + rest : ''); } },
    { cmd: '/media', label: '我的带图/视频帖', fn: function (h, rest) { return 'from:' + h + ' filter:media' + (rest ? ' ' + rest : ''); } },
    { cmd: '/links', label: '我的带外链帖', fn: function (h, rest) { return 'from:' + h + ' filter:links' + (rest ? ' ' + rest : ''); } },
    { cmd: '/noreply', label: '只看我的原创主帖', fn: function (h, rest) { return 'from:' + h + ' -filter:replies' + (rest ? ' ' + rest : ''); } },
    { cmd: '/zh', label: '中文高赞（>=100 赞）', fn: function (_, rest) { return (rest ? rest + ' ' : '') + 'lang:zh min_faves:100 -filter:replies'; } }
  ];

  function expand(rawInput, myHandle) {
    var input = String(rawInput || '').trim();
    if (!input || input[0] !== '/') return null;
    var parts = input.split(/\s+/);
    var cmd = parts[0].toLowerCase();
    var rest = parts.slice(1).join(' ');
    var cleanHandle = String(myHandle || '').trim().replace(/^@+/, '');

    for (var i = 0; i < SHORTCUTS.length; i++) {
      if (SHORTCUTS[i].cmd === cmd) {
        if (SHORTCUTS[i].cmd !== '/zh' && !cleanHandle) return null;
        return SHORTCUTS[i].fn(cleanHandle, rest);
      }
    }
    return null;
  }

  function list() {
    return SHORTCUTS.map(function (s) { return { cmd: s.cmd, label: s.label }; });
  }

  var api = { expand: expand, list: list };
  if (root) {
    root.XAM = root.XAM || {};
    root.XAM.SearchShortcuts = api;
  }
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
