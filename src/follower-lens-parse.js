/* 账号情报 · 纯逻辑层（已本地化）
 *
 * 只放「从 GraphQL 结构 / 文本里提取用户画像」的纯函数：质量标签、内容方向、
 * 粉丝量分级、关注比、互动率、近 7 天粉丝变化。所有 DOM / 渲染都不在这里。
 * 暴露在 window.XAM.FLParse，供 follower-lens.js（内容脚本渲染层）调用。
 *
 * 字段解析集中在此，X 改版时只改本文件即可。
 */
(function (root) {
  const t = (s) => { try { const g = (typeof window !== 'undefined' && window) || (typeof globalThis !== 'undefined' && globalThis); const f = g && g.XAM && g.XAM.t; return f ? f(s) : s; } catch (e) { return s; } }; // i18n v1.9.127
  const num = (v) => {
    if (typeof v === 'number') return Number.isFinite(v) && v >= 0 ? v : 0;
    if (typeof v === 'string' && /^\d+$/.test(v.trim())) return parseInt(v, 10);
    return 0;
  };
  const numOrNull = (v) => {
    // 超大值按未知：400 位数字串 parseInt=Infinity 此前冒充粉丝数进分级/比率
    if (typeof v === 'number') return Number.isFinite(v) && v >= 0 && v <= 1e12 ? Math.floor(v) : null;
    if (typeof v === 'string' && /^\d+$/.test(v.trim())) {
      const n = parseInt(v, 10);
      return Number.isFinite(n) && n <= 1e12 ? n : null;
    }
    return null;
  };
  const firstNum = (...vs) => { for (const v of vs) { const n = numOrNull(v); if (n != null) return n; } return null; };
  const firstBool = (...vs) => { for (const v of vs) if (typeof v === 'boolean') return v; return null; };
  // 第三十八轮 C：core 字段畸形真值（数字/对象）此前用 || 遮蔽 legacy 有效值，
  // 整条用户被丢或昵称/简介变空。字符串字段只认非空字符串，逐个候选回退。
  const firstStr = (...vs) => { for (const v of vs) if (typeof v === 'string' && v.trim()) return v; return ''; };
  // 注册时间归一到毫秒：ISO/legacy 日期串、毫秒数、秒级数（第十五轮 A 同口径
  // [1e9,1e11) 换算，秒级此前 new Date() 落 1970 误标「老号」）；无效=null。
  const createdMs = (v) => {
    if (typeof v === 'number' || (typeof v === 'string' && /^\d+(\.\d+)?$/.test(v.trim()))) {
      const n = Number(v);
      if (!Number.isFinite(n) || n <= 0) return null;
      return n >= 1e9 && n < 1e11 ? n * 1000 : (n >= 1e11 ? n : null);
    }
    if (typeof v === 'string' && v.trim()) { const ms = Date.parse(v); return Number.isFinite(ms) && ms > 0 ? ms : null; }
    return null;
  };

  function readUser(u) {
    if (!u || typeof u !== 'object') return null;
    const legacy = u.legacy || {};
    const core = u.core || {};
    const handle = firstStr(core.screen_name, legacy.screen_name, u.screen_name); // 扁平旧版 user 对象同认（inject pickUser 同口径）
    if (typeof handle !== 'string' || !/^[A-Za-z0-9_]{1,15}$/.test(handle)) return null;
    const rc = u.relationship_counts || {};
    const followers = firstNum(rc.followers, legacy.followers_count, u.followers_count);
    const following = firstNum(rc.following, legacy.friends_count, u.friends_count);
    // 粉丝字段缺失不再连带丢弃整条推文；未知按 0 展示但作者仍可识别
    const rp = u.relationship_perspectives || {};
    const tc = u.tweet_counts || {};
    const bio = firstStr(u.profile_bio && u.profile_bio.description, legacy.description, u.description).slice(0, 1000);
    return {
      handle: String(handle).toLowerCase(),
      name: firstStr(core.name, legacy.name, u.name).slice(0, 100),
      bio,
      followers, following, // 未知=null，不写假 0
      tweets: firstNum(tc.tweets, legacy.statuses_count, u.statuses_count),
      createdAt: [core.created_at, legacy.created_at, u.created_at].find((v) => createdMs(v) != null) ?? null,
      // 裸 https:// / 带空格引号的头像 URL 此前直达悬停卡 img，破图或截断属性
      avatar: [u.avatar && u.avatar.image_url, legacy.profile_image_url_https, u.profile_image_url_https].find((x) => typeof x === 'string' && /^https:\/\/[^\s"'<>\/][^\s"'<>]*$/.test(x)) || '',
      // 字段缺失是未知(null)，不能写 false 覆盖先前已确认的关系
      followedBy: firstBool(rp.followed_by, legacy.followed_by, u.followed_by, u.relationship && u.relationship.followed_by, u.viewer_relationship && u.viewer_relationship.followed_by),
      iFollow: firstBool(rp.following, legacy.following, u.following, u.relationship && u.relationship.following, u.viewer_relationship && u.viewer_relationship.following),
    };
  }

  function readTweet(t, author) {
    if (!t || typeof t !== 'object') return null;
    const legacy = t.legacy || {};
    // id 只认数字串/整数：对象/布尔/数组此前 String() 成 "[object Object]"/
    // "true"/"1,2" 冒充 id，不同推文在去重表里互相覆盖。
    const tidRaw = [t.rest_id, t.id_str, t.id].find((v) =>
      (typeof v === 'string' && /^\d{1,25}$/.test(v.trim())) ||
      (typeof v === 'number' && Number.isInteger(v) && v > 0));
    if (tidRaw == null) return null;
    const tid = String(tidRaw).trim();
    const views = firstNum(t.views && typeof t.views === 'object' ? t.views.count : t.views,
      t.view_count, t.views_count, t.impression_count,
      legacy.ext_views && legacy.ext_views.count, legacy.views && legacy.views.count, legacy.view_count);
    return {
      id: tid,
      author,
      views,
      createdAt: firstStr(legacy.created_at, t.created_at) || null,
      text: (() => { const nt = t.note_tweet && t.note_tweet.note_tweet_results && t.note_tweet.note_tweet_results.result && t.note_tweet.note_tweet_results.result.text;
        const raw = firstStr(nt, legacy.full_text, t.full_text, t.text);
        return raw && !/^\s*RT @/.test(raw) ? raw.slice(0, 4000) : ''; })(), // 转推正文不算作者的（小写 rt @ 是本人手写，不误杀）
      interactions: (firstNum(t.favorite_count, t.like_count, legacy.favorite_count) || 0)
        + (firstNum(t.retweet_count, t.repost_count, legacy.retweet_count) || 0)
        + (firstNum(t.reply_count, t.replies, legacy.reply_count) || 0)
        + (firstNum(t.quote_count, legacy.quote_count) || 0),
    };
  }

  // 返回 { users: [...], tweets: [...] }
  function extract(json) {
    const users = [];
    const tweets = [];
    let budget = 400000;
    (function walk(node, depth) {
      if (!node || typeof node !== 'object' || depth > 24 || budget-- <= 0) return;
      if (Array.isArray(node)) { for (let i = 0; i < node.length; i++) walk(node[i], depth + 1); return; }
      if (node.__typename === 'TweetWithVisibilityResults' && node.tweet) node = node.tweet;
      // 无 __typename 的用户节点（旧版 legacy.user 形状）也认：有 screen_name
      // 且带粉丝/关注/推文/简介/关系任一核心字段；纯提及实体（只有
      // screen_name+name）不收，免得 users 表被 @ 提及灌满空画像。
      const userShaped = node.__typename === 'User' || (() => {
        const lg = node.legacy || {}, cr = node.core || {};
        if (!firstStr(cr.screen_name, lg.screen_name, node.screen_name)) return false;
        return [node.relationship_counts, node.relationship_perspectives, node.tweet_counts, node.profile_bio]
          .some((x) => x && typeof x === 'object')
          || ['followers_count', 'friends_count', 'statuses_count', 'description', 'profile_image_url_https', 'followed_by', 'following']
            .some((k) => lg[k] != null || node[k] != null);
      })();
      if (userShaped) {
        const u = readUser(node);
        if (u) users.push(u);
      } else if (node.__typename === 'Tweet' || (((node.rest_id || node.id_str || node.id)) && (node.legacy || node.core)
        && !(node.legacy && node.legacy.screen_name) && !(node.core && node.core.screen_name))) {
        // 无 __typename 时 id+legacy 也认推文（readTweet 本就认 t.id，门控此前漏）；
        // 带 screen_name 的是用户节点，不冒充推文进 tweets 表。
        const au = (node.core && node.core.user_results && node.core.user_results.result)
          || node.user || (node.legacy && node.legacy.user) || null;
        const author = au && readUser(au);
        const t = readTweet(node, author ? author.handle : null);
        if (t && (t.text || t.views != null)) tweets.push(t);
      }
      for (const k in node) walk(node[k], depth + 1);
    })(json, 0);
    // 同一用户/推文常在响应多处重复出现：按 handle/id 去重，保留信息更全的一条
    const uBy = new Map();
    for (const u of users) { const old = uBy.get(u.handle);
      if (!old) { uBy.set(u.handle, u); continue; }
      // 字段级合并：后到记录只补缺失/更新计数，不用未知覆盖已知
      if (!old.name && u.name) old.name = u.name;
      if (!old.bio && u.bio) old.bio = u.bio;
      if (!old.avatar && u.avatar) old.avatar = u.avatar;
      if (!old.createdAt && u.createdAt) old.createdAt = u.createdAt;
      if (u.followers != null) old.followers = u.followers;
      if (u.following != null) old.following = u.following;
      if (old.tweets == null && u.tweets != null) old.tweets = u.tweets;
      if (u.followedBy != null) old.followedBy = u.followedBy;
      if (u.iFollow != null) old.iFollow = u.iFollow; }
    const tBy = new Map();
    for (const t of tweets) { const old = tBy.get(t.id);
      if (!old) { tBy.set(t.id, t); continue; }
      if (t.views != null) old.views = old.views == null ? t.views : Math.max(old.views, t.views);
      if (t.text && t.text.length > (old.text || '').length) old.text = t.text;
      old.interactions = Math.max(old.interactions || 0, t.interactions || 0);
      if (!old.author && t.author) old.author = t.author;
      if (!old.createdAt && t.createdAt) old.createdAt = t.createdAt; }
    return { users: [...uBy.values()], tweets: [...tBy.values()] };
  }

  const ratioOf = (u) => (!u || !Number.isFinite(u.followers) || !Number.isFinite(u.following)
    || u.followers < 0 || u.following < 0 ? null : u.following > 0 ? u.followers / u.following : u.followers);

  function engagementOf(stat) {
    if (!stat || !Number.isFinite(stat.views) || !Number.isFinite(stat.interactions)
      || stat.views < 2000 || stat.interactions < 0) return null; // 负互动不算低活跃证据
    return stat.interactions / stat.views;
  }

  // 质量标签。阈值是经验值，放在这里方便调。按展示优先级排序。
  function tags(user, stat, now, cfg, extra) {
    if (!user || typeof user !== 'object') return [];
    const on = Object.assign({}, DEFAULTS.tags, (cfg && cfg.tags) || {}); // 部分 cfg 只关指定项
    const out = [];
    const { followers, following } = user;
    const ratio = ratioOf(user);

    if (on.relation) {
      if (user.followedBy && user.iFollow) out.push({ key: 'relation', text: t('互关'), cls: 'rel' });
      else if (user.followedBy) out.push({ key: 'relation', text: t('关注了你'), cls: 'rel' });
    }
    if (on.domain && extra && extra.domain && typeof extra.domain.name === 'string' && extra.domain.name.trim())
      out.push({ key: 'domain', text: extra.domain.name, cls: 'dom', dom: extra.domain.key }); // 无名方向此前 text=undefined 渲染成字面 "undefined"
    if (on.bigV && followers >= 10000 && ratio != null && ratio >= 10) out.push({ key: 'bigV', text: t('大V'), cls: 'hi' });
    if (on.farm && following >= 1000 && ratio != null && ratio > 0.8 && ratio < 1.25 && followers < 5000)
      out.push({ key: 'farm', text: t('疑似互粉号'), cls: 'warn' });

    const created = createdMs(user.createdAt);
    const days = created != null && Number.isFinite(now) ? (now - created) / 86400000 : null;
    if (on.newAcct && days !== null && days >= 0 && days < 90) out.push({ key: 'newAcct', text: t('新号'), cls: 'warn' });

    const er = engagementOf(stat);
    if (er !== null) {
      if (on.engaged && er >= 0.03) out.push({ key: 'engaged', text: t('高互动'), cls: 'hi' });
      else if (on.lowActive && er < 0.001 && followers >= 5000)
        out.push({ key: 'lowActive', text: t('低活跃'), cls: 'warn' });
    }
    // 老号信息量最低，排最后（徽标最多展示前 3 个）
    if (on.oldAcct && days !== null && days > 365 * 8) out.push({ key: 'oldAcct', text: t('老号'), cls: '' });
    return out;
  }

  // ---- 粉丝质量指数(0-100)：名片上的大数字。纯启发式、全部来自公开数字，只是参考，不是判决 ----

  // 粉丝量分级 0..4，用于徽标配色
  function tier(followers) {
    const n = Number(followers);
    if (!Number.isFinite(n) || n < 0) return 0; // Infinity 此前直达最高档 t4
    if (n >= 1e6) return 4;
    if (n >= 1e5) return 3;
    if (n >= 1e4) return 2;
    if (n >= 1e3) return 1;
    return 0;
  }

  // 1 万以内显示精确值，以上用 "万"、"亿"
  function uiLang() { try { const g = (typeof window !== 'undefined' && window) || (typeof globalThis !== 'undefined' && globalThis); return (g && g.XAM && g.XAM.I18n && g.XAM.I18n.getLang()) || 'zh'; } catch (e) { return 'zh'; } }
  function fmt(n) {
    if (!Number.isFinite(n) || n < 0) return '—';
    const T = (typeof window !== 'undefined' && window.XAM && window.XAM.Text) || (typeof globalThis !== 'undefined' && globalThis.XAM && globalThis.XAM.Text);
    if (T) return T.count(n, uiLang(), { precise: true, upperK: true });
    const lang = uiLang();
    // 回退同 text-core precise 口径（向零截断，0.1.24 fmtCount）
    const prec = (unit, d) => { const f = Math.pow(10, d); return (Math.floor((n + 1e-9) / (unit / f)) / f).toFixed(d).replace(/\.?0+$/, ''); };
    if (lang === 'en') {
      if (n < 1000) return String(Math.trunc(n));
      if (n < 1e6) return prec(1e3, n < 1e4 ? 1 : 0) + 'K';
      if (n < 1e9) return prec(1e6, 2) + 'M';
      return prec(1e9, 2) + 'B';
    }
    if (n < 10000) return String(Math.trunc(n));
    if (n < 1e8) return prec(1e4, n < 1e5 ? 2 : 1) + '万';
    return prec(1e8, 2) + (lang === 'ja' ? '億' : '亿');
  }

  function fmtRatio(r) {
    if (!Number.isFinite(r) || r < 0) return '—';
    if (r >= 1000) return Math.round(r).toLocaleString('en-US'); // 1e21 此前显示 "1e+21"
    if (r >= 100) return String(Math.round(r));
    if (r >= 10) return r.toFixed(0);
    const s = r.toFixed(1);
    return s === '10.0' ? '10' : s; // 9.96 进位后与 10 的写法一致
  }

  // 淡化条件：疑似互粉号或低活跃号（且对应标签开关打开）
  function shouldDim(tagList) {
    return (Array.isArray(tagList) ? tagList : []).some((t) => t && (t.key === 'farm' || t.key === 'lowActive'));
  }

  // 历史变化：在 history(数组 [[ts, followers], ...]) 里找约 7 天前的基准点
  function deltaFrom(history, current, now) {
    if (!Array.isArray(history) || history.length < 2 || !Number.isFinite(current) || current < 0 || current > 1e10 || !Number.isFinite(now)) return null;
    const MIN_AGE = 3 * 86400e3; const MAX_AGE = 14 * 86400e3;
    const WEEK = 7 * 86400e3;
    let best = null;
    for (const entry of history) {
      if (!Array.isArray(entry)) continue;
      const [ts, f] = entry;
      if (!Number.isFinite(ts) || !Number.isFinite(f) || f < 0 || f > 1e10 || ts > now) continue; // 第十四轮 C：超大基准不造天文涨跌
      const age = now - ts;
      if (age < MIN_AGE || age > MAX_AGE) continue;
      if (!best || Math.abs(age - WEEK) < Math.abs(now - best.ts - WEEK)) best = { ts, f };
    }
    if (!best) return null;
    return { days: Math.max(1, Math.round((now - best.ts) / 86400e3)), diff: current - best.f, base: best.f };
  }

  // ---- 内容方向：按账号简介和刷到过的推文，判断博主主要做什么 ----
  // 词典来自对真实时间线样本的观察：这个圈子几乎人人带 "AI"，能区分的是 "用 AI 做什么"。
  // weight < 1 的方向(泛词多)需要更多证据才显示。拉丁词按单词边界匹配，中文词按子串匹配。
  const DOMAINS = [
    { key: 'code', name: 'AI编程', weight: 1, kw: ['vibe coding', 'vibecoding', 'vibe coder', 'cursor', 'claude code', 'codex', 'copilot', 'windsurf', '程序员', '开发者', '独立开发', '全栈', '前端', '后端', 'coding', 'developer', 'software engineer', '软件工程师', 'ai engineer', 'engineering', 'code', 'coder', 'programmer', 'unity', '开源项目', '编程', '写代码', '程序猿', 'github'] },
    { key: 'agent', name: '智能体', weight: 1, kw: ['agent', '智能体', '工作流', 'workflow', 'mcp', 'fde', 'skills', 'skill', '自动化', 'n8n', 'dify', 'coze', 'langchain', 'openclaw', 'multi-agent'] },
    { key: 'video', name: 'AI视频', weight: 1, kw: ['ai视频', 'ai电影', '视频生成', '短视频', '可灵', '即梦', 'sora', 'veo', 'runway', 'kling', 'seedance', '海螺', '剪辑', '影视', '视效', '分镜', '数字人', 'video generation', 'ai video', '电影'] },
    { key: 'design', name: 'AI设计', weight: 1, kw: ['设计师', '设计', 'midjourney', '生图', '绘画', '绘图', '插画', '视觉', '海报', 'comfyui', 'stable diffusion', 'flux', 'nano banana', 'figma', 'ui', 'ux', 'design', 'designer', '文生图', '美术'] },
    { key: 'model', name: '大模型', weight: 1, kw: ['大模型', 'llm', '研究员', '算法', '模型评测', '论文', '本地模型', '强化学习', 'rl', 'research', 'researcher', '机器学习', 'deep learning', 'transformer', '预训练', '微调', 'fine-tuning', 'ai研究', 'frontier'] },
    { key: 'biz', name: '出海变现', weight: 1, kw: ['出海', '变现', '副业', '赚钱', '赚美金', '美金', '美刀', 'saas', '增长黑客', 'seo', '一人公司', '一人事业', 'mrr', '月入', '创业', 'startup', 'indie', 'build in public', 'building in public', 'arr', '营收'] },
    { key: 'tools', name: 'AI工具', weight: 1, fallback: true, kw: ['ai工具', '工具实战', '工具分享', '好用工具', '效率工具', '提效', '薅羊毛', 'tools', '实用技巧', '教程', '横评', '实测'] },
    { key: 'creator', name: '自媒体', weight: 1, kw: ['自媒体', '涨粉', '运营', '内容创作', '公众号', '小红书', '抖音', '社群', '博主', '创作者', 'newsletter', 'youtube', 'youtuber', '播客', '写作'] },
    { key: 'invest', name: '投资', weight: 1, kw: ['美股', 'a股', '港股', '股票', '投资', '投研', '基金', '量化', '期权', '财经', '宏观', '财报', '交易', 'investor', 'invest', 'stock', 'trading', '全球资产'] },
    { key: 'web3', name: 'Web3', weight: 1, kw: ['web3', 'crypto', 'btc', '比特币', 'eth', '以太坊', 'defi', 'nft', '链上', 'solana', '空投', 'airdrop', '铭文', 'gamefi', '币圈', 'meme', '加密', 'dex', 'alpha'] },
    { key: 'product', name: '产品', weight: 0.8, kw: ['产品经理', '产品', 'pm', 'apm', 'product manager', 'product', '用户体验'] },
    { key: 'life', name: '成长', weight: 0.5, fallback: true, kw: ['学习', '成长', '读书', '随笔', '日常', '生活', '思考', '复盘', '记录', '认知', '感悟', '长期主义', 'life', 'journal'] },
    { key: 'ai', name: 'AI', weight: 0.4, fallback: true, kw: ['ai', 'aigc', '人工智能', 'gpt', 'chatgpt', 'claude', 'gemini', 'deepseek', 'grok', 'openai', 'anthropic'] },
  ];
  const DOMAIN_MIN = 3;   // 加权得分达到才显示：简介命中 1 个词 = 3 分，推文命中 1 条 = 1 分

  const escRx = (w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  function compileDomain(d) {
    return { key: d.key, name: d.name, builtin: !!d.builtin, weight: d.weight, fallback: !!d.fallback, rxs: d.kw.map((w) => /^[\x00-\x7f]+$/.test(w) ? new RegExp('(?<![a-z0-9])' + escRx(w.toLowerCase()) + '(?![a-z0-9])') : new RegExp(escRx(w.toLowerCase()))) };
  }
  const BUILTIN = DOMAINS.map((d) => compileDomain(Object.assign({}, d, { builtin: true })));

  // 自定义方向：每行 "名称=关键词1,关键词2"。排在内置之前，权重 1.2（你写的优先）
  const customCache = { text: null, rows: [] };
  function parseCustomDomains(text) {
    if (customCache.text === text) return customCache.rows.slice();     // 词典没变就复用，别每个账号都重新编译
    const out = [];
    String(text || '').slice(0, 20000).split(/\r?\n/).slice(0, 50).forEach((line, i) => {
      const m = line.match(/^\s*([^=]{1,16}?)\s*[=＝]\s*(.+)$/);
      if (!m) return;
      const kw = m[2].split(/[,，、]/).map((x) => x.trim().slice(0, 40)).filter(Boolean).slice(0, 50);
      if (kw.length) out.push(compileDomain({ key: 'custom' + i, name: m[1].trim(), weight: 1.2, kw }));
    });
    customCache.text = text; customCache.rows = out;
    return out.slice();
  }

  // 每个方向命中了几个不同的词。"ai 视频" 这种中间有空格的先去掉空格
  function domainHits(text, domains) {
    // 先去掉链接和 @账号名(里面的词不是内容，比如 @t3dotcodes)，再把 "ai 视频" 这种中间的空格去掉
    // URL 只吃 ASCII 段：中文推文链接后常紧跟汉字无空格，\S+ 此前把整句
    // 后文（含方向关键词）一起吞掉；全角＠提及同理剥除；ai+空格拼词
    // 覆盖假名/谚文（ai 動画、ai 영상）。
    const t = String(text || '').slice(0, 20000).toLowerCase().replace(/https?:\/\/[\x21-\x7e]+/g, ' ').replace(/[@\uff20][a-z0-9_]+/g, ' ').replace(/ai\s+(?=[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7a3])/g, 'ai');
    const out = {};
    for (const d of domains) { let n = 0; for (const rx of d.rxs) if (rx.test(t)) n++; if (n) out[d.key] = n; }
    return out;
  }

  // bio: 简介文本；tweetScores: { 方向key: 命中的推文条数 }(累计)；custom: 自定义词典文本
  // 返回 [{key,name,score}] 从高到低，只含够分数的
  function pickDomains(bio, tweetScores, custom) {
    const domains = [...parseCustomDomains(custom), ...BUILTIN];
    const hits = domainHits(bio, domains);
    const ts = tweetScores || {};
    const rows = [];
    domains.forEach((d, order) => {
      const raw = Math.min(hits[d.key] || 0, 2) * 3 + Math.min(ts[d.key] || 0, 6);
      const score = raw * d.weight;
      if (score >= DOMAIN_MIN) rows.push({ key: d.key, name: d.builtin ? t(d.name) : d.name, score, order, fallback: d.fallback });
    });
    // 兜底方向(AI工具、成长、泛 AI)只在没有更具体方向时才作数
    const specific = rows.filter((r) => !r.fallback);
    const list = specific.length ? specific : rows;
    // 自定义方向与内置同名（如都叫「AI编程」）此前两行同名并列，悬停卡
    // 显示「AI编程 · AI编程」；按展示名去重，留分数高者（自定义权重优先）。
    const seenName = new Set();
    return list.sort((a, b) => b.score - a.score || a.order - b.order)
      .filter((r) => !seenName.has(r.name) && seenName.add(r.name))
      .map(({ key, name, score }) => ({ key, name, score }));
  }

  // 一条推文属于哪些方向(用来累计 tweetScores)
  function tweetDomains(text, custom) {
    return Object.keys(domainHits(text, [...parseCustomDomains(custom), ...BUILTIN]));
  }

  const DEFAULTS = {
    enabled: true,
    tags: {
      relation: true, bigV: true, farm: true, newAcct: true, oldAcct: true,
      engaged: true, lowActive: true, domain: true,
    },
    customDomains: '',
  };

  const api = {
    readUser, readTweet, extract,
    tags, tier, fmt, fmtRatio, ratioOf, engagementOf, shouldDim, deltaFrom,
    pickDomains, tweetDomains, parseCustomDomains, DOMAINS, DEFAULTS,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else { root.XAM = root.XAM || {}; root.XAM.FLParse = api; }
})(typeof window !== 'undefined' ? window : globalThis);
