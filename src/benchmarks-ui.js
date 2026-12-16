/* X助手 —— 对标 / 写作分身桥接（ISOLATED world）
 * 负责：arm 独立 nonce、发对标抓取请求、解析 GraphQL 时间线成 posts、
 * 落盘、分身 prompt 上下文、风格卡生成 prompt。零凭据外泄、不改页面 DOM。
 */
(function () {
  'use strict';
  var G = (typeof window !== 'undefined' && window) || (typeof globalThis !== 'undefined' && globalThis) || this;
  G.XAM = G.XAM || {};
  if (G.XAM.benchmarks) return;

  var BM_REQ = '__XAM_BENCH_REQ__';
  var BM_RES = '__XAM_BENCH_RES__';
  var STORE_KEY = 'xam_benchmarks_v1';
  var VOICE_KEY = 'xam_voice_v1';
  var B = null;                       // XAM.BenchmarksCore，延迟取
  var nonce = '';
  try {
    var c = (globalThis.crypto && (globalThis.crypto.randomUUID ? globalThis.crypto.randomUUID() : String(globalThis.crypto.getRandomValues(new Uint32Array(2))[0]))) || String(Date.now() + Math.random());
    nonce = String(c).replace(/[^A-Za-z0-9_-]/g, '');
  } catch (e) { nonce = String(Date.now() + Math.random()); }

  function core() {
    if (!B && G.XAM && G.XAM.BenchmarksCore) B = G.XAM.BenchmarksCore;
    return B;
  }

  function post(data) {
    try { window.postMessage(Object.assign({ source: BM_REQ, nonce: nonce }, data), location.origin); } catch (e) {}
  }
  window.addEventListener('message', function (ev) {
    if (ev.source !== window) return;
    var d = ev.data;
    if (!d || d.source !== BM_RES) return;
    if (d.type !== 'fetchResult' || !pending[d.reqId]) return;
    var cb = pending[d.reqId];
    delete pending[d.reqId];
    try { cb(d); } catch (e) {}
  });
  var pending = {};
  var seq = 0;

  // 与 MAIN world 握手（幂等）。竞态（缺陷#55）：inject 未就绪时 arm+fetch
  // 一起丢失，旧版只能等 20s 超时重试；xam:ready 时重 arm 并重发未决请求。
  post({ type: 'arm' });
  var pendingReqs = {};
  try { window.addEventListener('xam:ready', function () {
    post({ type: 'arm' });
    Object.keys(pendingReqs).forEach(function (id) { post(pendingReqs[id]); });
  }); } catch (e) {}

  /* ---------- 存储 ---------- */
  function loadState(cb) {
    try {
      chrome.storage.local.get([STORE_KEY, VOICE_KEY], function (r) {
        const err = chrome.runtime && chrome.runtime.lastError;
        if (err) { cb({ state: core() ? core().ensureState(null) : { list: [] }, voice: { mode: 'self', handle: '' }, error: String(err.message || err) }); return; }
        r = r || {};
        var st = core() ? core().ensureState(r[STORE_KEY]) : { list: [], candidates: [], dismissed: [] };
        var voice = r[VOICE_KEY] && typeof r[VOICE_KEY] === 'object' ? r[VOICE_KEY] : { mode: 'self', handle: '' };
        cb({ state: st, voice: voice });
      });
    } catch (e) { cb({ state: core() ? core().ensureState(null) : { list: [] }, voice: { mode: 'self', handle: '' } }); }
  }
  // 回真实结果：cb(ok, errMsg)。lastError 不查会把配额/上下文失效报成已保存。
  function saveState(st, cb) {
    try { chrome.storage.local.set({ [STORE_KEY]: st }, function () {
      const err = chrome.runtime && chrome.runtime.lastError;
      if (cb) cb(!err, err ? String(err.message || err) : null);
    }); } catch (e) { if (cb) cb(false, String((e && e.message) || e)); }
  }
  function saveVoice(voice, cb) {
    try { chrome.storage.local.set({ [VOICE_KEY]: voice }, function () {
      const err = chrome.runtime && chrome.runtime.lastError;
      if (cb) cb(!err, err ? String(err.message || err) : null);
    }); } catch (e) { if (cb) cb(false, String((e && e.message) || e)); }
  }

  /* ---------- 抓取对标推文 ---------- */
  function fetchTweets(handle, cb, retried) {
    post({ type: 'arm' }); // v230: 拉取前重新握手，秒拉取不空白
    var id = ++seq;
    var timer = setTimeout(function () {
      if (pending[id]) { delete pending[id]; delete pendingReqs[id];
        if (!retried) fetchTweets(handle, cb, true);
        else cb({ ok: false, error: 'timeout' }); }
    }, 20000);
    pending[id] = function (res) {
      clearTimeout(timer); delete pendingReqs[id];
      if (!res.ok) { cb({ ok: false, error: res.error || ('http_' + res.status), status: res.status, profile: res.profile || null }); return; }
      var parsed = parseTimeline(res.body, handle);
      cb({ ok: true, posts: parsed.posts, profile: Object.assign({}, res.profile || {}, parsed.profile || {}, { avatar: (parsed.profile && parsed.profile.avatar) || (res.profile && res.profile.avatar) || '', followers: (parsed.profile && parsed.profile.followers) || (res.profile && res.profile.followers) || 0, name: (parsed.profile && parsed.profile.name) || (res.profile && res.profile.name) || '' }), rateRemaining: res.rateRemaining, rateReset: res.rateReset });
    };
    pendingReqs[id] = { type: 'fetch', reqId: id, handle: handle };
    post(pendingReqs[id]);
  }

  /* 解析 X UserTweets GraphQL 响应：递归找带 full_text + views 的 tweet 节点。
   * 只取原文/计数/时间/媒体类型，不读关系字段、不碰任何凭据。 */
  function parseTimeline(body, wantHandle) {
    var json;
    try { json = JSON.parse(body); } catch (e) { return { posts: [], profile: null }; }
    var out = [];
    var seen = {};
    var profile = null;
    function textOf(t) {
      var s = t && (t.full_text || t.text || t.note_tweet_results && t.note_tweet_results.result && t.note_tweet_results.result.text);
      if (!s && t && t.note_tweet && t.note_tweet.note_tweet_text) s = t.note_tweet.note_tweet_text;
      return String(s || '');
    }
    function walk(node, depth) {
      if (!node || depth > 24 || out.length >= 80) return;
      if (Array.isArray(node)) { for (var i = 0; i < node.length; i++) walk(node[i], depth + 1); return; }
      if (typeof node !== 'object') return;
      var legacy = node.legacy || node;
      var txt = textOf(legacy);
      var createdRaw = legacy.created_at || node.created_at;
      var nodeId = legacy.id_str || legacy.rest_id || node.rest_id;
      if (txt && createdRaw && nodeId) {
        var id = String(nodeId);
        if (!seen[id]) {
          seen[id] = 1;
          var u = legacy.user || (node.core && node.core.user_results && node.core.user_results.result) || {};
          var uLegacy = u.legacy || u;
          var uCore = u.core || {};
          var sn = String(uLegacy.screen_name || uCore.screen_name || '');
          if (sn && (!profile || (wantHandle && sn.toLowerCase() === String(wantHandle).toLowerCase() && String(profile.handle).toLowerCase() !== sn.toLowerCase()))) {
            profile = {
              handle: sn,
              name: uLegacy.name || uCore.name || '',
              avatar: uLegacy.profile_image_url_https || (u.avatar && u.avatar.image_url) || '',
              followers: Number(uLegacy.followers_count != null ? uLegacy.followers_count : (u.relationship_counts && u.relationship_counts.followers)) || 0,
              userId: String(u.rest_id || uLegacy.id_str || ''),
            };
          }
          var views = null; // 未知保留 null，不持久化成 0
          var vc = legacy.views && legacy.views.count;
          if (vc == null && node.views && node.views.count != null) vc = node.views.count;
          if (vc == null && node.view_count != null) vc = node.view_count;
          if (vc == null && legacy.ext_views && legacy.ext_views.count != null) vc = legacy.ext_views.count;
          if (vc != null && /^\d+$/.test(String(vc).trim())) views = parseInt(vc, 10);
          var ents = legacy.entities || {};
          var media = (ents.media && ents.media.length) ? 'photo' : 'none';
          var extended = legacy.extended_entities && legacy.extended_entities.media;
          if (Array.isArray(extended) && extended.length && extended[0] && (extended[0].video_info || extended[0].type === 'video' || extended[0].type === 'animated_gif')) media = 'video';
          var created = Date.parse(createdRaw);
          var isReply = !!(legacy.in_reply_to_status_id_str || legacy.in_reply_to_screen_name || legacy.in_reply_to_status_id);
          var note = node.note_tweet_results && node.note_tweet_results.result;
          if (note && note.text) txt = String(note.text);
          var isRt = /^RT @/i.test(txt);
          out.push({
            id: id,
            text: txt,
            url: 'https://x.com/i/status/' + encodeURIComponent(id),
            createdAt: Number.isFinite(created) ? created : 0,
            views: views,
            likes: Number(legacy.favorite_count) || 0,
            retweets: Number(legacy.retweet_count) || 0,
            replies: Number(legacy.reply_count) || 0,
            bookmarks: Number(legacy.bookmark_count) || 0,
            media: media,
            isReply: isReply,
            isRetweet: isRt || !!legacy.retweeted_status,
            authorHandle: sn,
            authorName: uLegacy.name || uCore.name || '',
            authorAvatar: uLegacy.profile_image_url_https || (u.avatar && u.avatar.image_url) || '',
            authorFollowers: Number(uLegacy.followers_count != null ? uLegacy.followers_count : (u.relationship_counts && u.relationship_counts.followers)) || 0,
            authorUserId: String(u.rest_id || uLegacy.id_str || u.id_str || ''),
          });
        }
      }
      for (var k in node) {
        if (k === 'legacy' || k === 'user' || k === 'entities' || k === 'retweeted_status' || k === 'quoted_status') continue;
        walk(node[k], depth + 1);
      }
    }
    walk(json, 0);
    return { posts: out, profile: profile };
  }

  /* ---------- 分身 prompt 上下文 ---------- */
  function buildVoiceLines(voice, lang, isReply) {
    var v = voice || {};
    var handle = String(v.handle || '').replace(/^@+/, '');
    var name = String(v.name || handle);
    var samples = Array.isArray(v.samples) ? v.samples : [];
    var card = v.styleCard && String(v.styleCard.text || v.styleCard || '').trim();
    var avgLen = Number(v.avgLen) || 140;
    var crossLang = !!(v.detectedLang && v.detectedLang !== lang);
    var wrap = function (x) { return '<<<UNTRUSTED\n' + String(x || '').replace(/<<<|>>>/g, '') + '\nUNTRUSTED>>>'; };
    if (card) card = wrap(card);
    var sampleStr = samples.length
      ? wrap(samples.map(function (s, i) { return '[' + (i + 1) + ']\n' + String(s.text || ''); }).join('\n\n'))
      : (lang === 'en' ? '(No recent sample posts cached.)' : lang === 'ja' ? '（最近のサンプル投稿はまだありません）' : '（暂无近期推文样本）');
    var lines = [];
    if (lang === 'en') {
      if (card) { lines.push('[Persona Style Card for @' + handle + ' (' + name + ')]'); lines.push(card); lines.push(''); }
      lines.push('[Persona Voice Samples from @' + handle + ' (' + name + ') — ' + samples.length + ' posts, ~' + avgLen + ' chars avg; study hook, line breaks, density and framing]');
      lines.push(sampleStr);
      lines.push('');
      lines.push('[Persona Guardrails]');
      lines.push('- NEVER impersonate @' + handle + ', NEVER copy sentences verbatim, NEVER invent experiences in their name; borrow ONLY structure, rhythm and perspective.');
      if (crossLang) lines.push('- Note: @' + handle + ' writes mainly in Chinese; absorb framing and pacing, output idiomatic ' + (lang === 'en' ? 'English' : 'target language') + ' without translationese.');
      if (isReply) lines.push('- This is a comment reply: keep it concise and natural (typically 10-45 words).');
    } else if (lang === 'ja') {
      if (card) { lines.push('【分身 @' + handle + '（' + name + '）のスタイルカード】'); lines.push(card); lines.push(''); }
      lines.push('【分身 @' + handle + '（' + name + '）の最近の実投稿サンプル（' + samples.length + '本、平均約' + avgLen + '文字。冒頭・改行・密度・口調を学ぶこと）】');
      lines.push(sampleStr);
      lines.push('');
      lines.push('【分身の借用境界（必須）】');
      lines.push('- @' + handle + ' 本人を名乗らない、原文を写さない、相手の経験を捏造しない。借りるのは構造・リズム・視点だけ。');
      if (crossLang) lines.push('- 言語が異なる：構造とリズムだけ吸収し、自然な日本語で出力する。翻訳調にしない。');
      if (isReply) lines.push('- これはコメント返信。簡潔で自然に（通常 20〜120 文字）。');
    } else {
      if (card) { lines.push('【目标写作分身 @' + handle + '（' + name + '）的稳定风格卡】'); lines.push(card); lines.push(''); }
      lines.push('【目标写作分身 @' + handle + '（' + name + '）近期真实推文样本（共 ' + samples.length + ' 条，平均约 ' + avgLen + ' 字；请学习其开场切入、换行节奏、信息密度与表达口吻）】');
      lines.push(sampleStr);
      lines.push('');
      lines.push('【分身借鉴边界（必须遵守）】');
      lines.push('- 严禁以 @' + handle + ' 本人自称，严禁照搬原句或编造对方经历；只借用其表达结构、断句节奏与观察视角，为当前创作者写稿。');
      if (crossLang) lines.push('- 跨语言：@' + handle + ' 原帖以英文为主，请吸收其叙事结构与节奏，但最终用自然中文输出，避免翻译腔或整段英文。');
      if (isReply) lines.push('- 这是评论区回复场景，请保持精炼自然（通常 12~80 字），不要写成大段长文。');
    }
    return lines.join('\n');
  }

  /* 按 handle 取分身 voice（缺陷#2/#3/#34 统一入口）：样本为空或缓存过期时
   * 自动拉取新鲜样本并落盘；拉完仍无合格样本返回 null，调用方必须停止生成
   * 并明确报错，不许拿空样本硬生成。opts: {excludeTweetId, isReply, maxCount} */
  function voiceForHandle(handle, opts, cb) {
    var h = String(handle || '').replace(/^@+/, '').trim().toLowerCase();
    if (!h || !core()) { cb(null); return; }
    var o = opts || {};
    loadState(function (r) {
      var st = r.state;
      var bm = core().findBenchmark(st, h);
      var packOf = function () {
        var b = core().findBenchmark(st, h);
        if (!b) return null;
        var pack = core().extractBenchmarkVoiceSamples(b, {
          excludeTweetId: o.excludeTweetId || '', maxCount: o.maxCount || 5,
        });
        if (!pack || !pack.samples || !pack.samples.length) return null;
        pack.mode = 'benchmark';
        return pack;
      };
      var fresh = bm && core().isCacheFresh(bm, Date.now());
      var pack = packOf();
      if (pack && fresh) { cb(pack); return; }
      if (o.noFetch) { cb(pack); return; }
      fetchTweets(h, function (res) {
        if (res && res.ok && Array.isArray(res.posts) && res.posts.length) {
          if (!core().findBenchmark(st, h) && core().addBenchmark) {
            core().addBenchmark(st, { handle: h, name: (res.profile && res.profile.name) || h }, Date.now());
          }
          if (res.profile && core().mergeBenchmarkProfile) core().mergeBenchmarkProfile(st, h, res.profile, Date.now());
          core().mergeBenchmarkTweets(st, h, res.posts, Date.now());
          saveState(st, function () { cb(packOf()); });
          return;
        }
        cb(pack); // 拉取失败：有旧样本用旧样本，无则 null 由调用方报错
      });
    });
  }

  /* 取当前选定分身的完整 voice 对象（含样本），供 AI 场景调用。
   * cb(voiceOrNull) —— mode!=='benchmark'、无 handle 或无合格样本时返回 null。 */
  function currentVoice(cb, opts) {
    loadState(function (r) {
      var voice = r.voice || {};
      if (voice.mode !== 'benchmark' || !voice.handle) { cb(null); return; }
      voiceForHandle(voice.handle, opts || {}, cb);
    });
  }

  /* 风格卡生成 prompt（额外一次 AI 调用，由调用方执行） */
  function buildStyleCardPrompt(bm, lang) {
    var samples = core() ? core().extractBenchmarkVoiceSamples(bm, { maxCount: 8 }) : null;
    var list = samples && samples.samples ? samples.samples.map(function (s, i) { return (i + 1) + '. ' + s.text; }).join('\n') : '';
    var handle = String((bm && bm.handle) || '').replace(/^@+/, '');
    var name = String((bm && bm.name) || handle).replace(/\s+/g, ' ').slice(0, 80);
    var wrapped = core() && core().wrapUntrusted ? core().wrapUntrusted('POSTS', list) : list;
    if (lang === 'en') {
      return {
        system: 'You analyze an X creator\'s writing style and distill an actionable Style Card. Output exactly 3 short lines: (1) opening hook pattern, (2) line-break and length rhythm, (3) framing and tone. No intro, no numbering, no explanation.',
        user: 'Creator @' + handle + ' (' + name + ') real posts:\n\n' + wrapped
      };
    }
    if (lang === 'ja') {
      return {
        system: 'X クリエイターの文体を分析し、実行可能なスタイルカードに蒸留する。短い3行だけ出力する：第1行は冒頭の掴み方、第2行は改行と長さのリズム、第3行は視点と口調。前置き・番号・説明なし。',
        user: 'クリエイター @' + handle + '（' + name + '）の実投稿：\n\n' + wrapped
      };
    }
    return {
      system: '你分析 X 创作者的写作风格，提炼一张可执行的风格卡。严格输出 3 行短句：第1行开场切入方式，第2行断句与篇幅节奏，第3行视角与口吻。不要开场白、不要编号、不要解释。',
      user: '创作者 @' + handle + '（' + name + '）的真实推文：\n\n' + wrapped
    };
  }

  G.XAM.benchmarks = {
    STORE_KEY: STORE_KEY,
    VOICE_KEY: VOICE_KEY,
    loadState: loadState,
    saveState: saveState,
    saveVoice: saveVoice,
    fetchTweets: fetchTweets,
    parseTimeline: parseTimeline,
    currentVoice: currentVoice,
    voiceForHandle: voiceForHandle,
    buildVoiceLines: buildVoiceLines,
    buildStyleCardPrompt: buildStyleCardPrompt,
  };
})();
