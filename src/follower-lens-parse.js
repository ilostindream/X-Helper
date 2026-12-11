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
  const num = (v) => (typeof v === 'number' ? v : Number(v) || 0);

  function readUser(u) {
    const legacy = u.legacy || {};
    const core = u.core || {};
    const handle = core.screen_name || legacy.screen_name;
    if (!handle) return null;
    const rc = u.relationship_counts || {};
    const followers = rc.followers ?? legacy.followers_count ?? u.followers_count;
    const following = rc.following ?? legacy.friends_count ?? u.friends_count;
    if (followers === undefined) return null;
    const rp = u.relationship_perspectives || {};
    const tc = u.tweet_counts || {};
    const bio = (u.profile_bio && u.profile_bio.description) || legacy.description || '';
    return {
      handle: String(handle).toLowerCase(),
      name: core.name || legacy.name || '',
      bio,
      followers: num(followers),
      following: num(following),
      tweets: tc.tweets ?? legacy.statuses_count ?? null,
      createdAt: core.created_at || legacy.created_at || null,
      avatar: (u.avatar && u.avatar.image_url) || legacy.profile_image_url_https || u.profile_image_url_https || '',
      followedBy: rp.followed_by === true,   // 对方关注了我
      iFollow: rp.following === true,        // 我关注了对方
    };
  }

  function readTweet(t, author) {
    const legacy = t.legacy || {};
    if (!t.rest_id || legacy.favorite_count === undefined) return null;
    const views = t.views && t.views.count !== undefined ? num(t.views.count) : 0;
    return {
      id: t.rest_id,
      author,
      views,
      createdAt: legacy.created_at || null,
      text: legacy.full_text && !/^RT @/.test(legacy.full_text) ? legacy.full_text : '',   // 转推的正文不是作者写的，不算
      interactions:
        num(legacy.favorite_count) + num(legacy.retweet_count) +
        num(legacy.reply_count) + num(legacy.quote_count),
    };
  }

  // 返回 { users: [...], tweets: [...] }
  function extract(json) {
    const users = [];
    const tweets = [];
    (function walk(node) {
      if (!node || typeof node !== 'object') return;
      if (Array.isArray(node)) { for (let i = 0; i < node.length; i++) walk(node[i]); return; }
      if (node.__typename === 'User') {
        const u = readUser(node);
        if (u) users.push(u);
      } else if (node.__typename === 'Tweet' && node.core && node.core.user_results) {
        const au = node.core.user_results.result;
        const author = au && readUser(au);
        if (author) {
          const t = readTweet(node, author.handle);
          if (t) tweets.push(t);
        }
      }
      for (const k in node) walk(node[k]);
    })(json);
    return { users, tweets };
  }

  const ratioOf = (u) => (u.following > 0 ? u.followers / u.following : u.followers);

  function engagementOf(stat) {
    if (!stat || stat.views < 2000) return null;
    return stat.interactions / stat.views;
  }

  // 质量标签。阈值是经验值，放在这里方便调。按展示优先级排序。
  function tags(user, stat, now, cfg, extra) {
    const on = (cfg && cfg.tags) || DEFAULTS.tags;
    const out = [];
    const { followers, following } = user;
    const ratio = ratioOf(user);

    if (on.relation) {
      if (user.followedBy && user.iFollow) out.push({ key: 'relation', text: t('互关'), cls: 'rel' });
      else if (user.followedBy) out.push({ key: 'relation', text: t('关注了你'), cls: 'rel' });
    }
    if (on.domain && extra && extra.domain) out.push({ key: 'domain', text: extra.domain.name, cls: 'dom', dom: extra.domain.key });
    if (on.bigV && followers >= 10000 && ratio >= 10) out.push({ key: 'bigV', text: t('大V'), cls: 'hi' });
    if (on.farm && following >= 1000 && ratio > 0.8 && ratio < 1.25 && followers < 5000)
      out.push({ key: 'farm', text: t('疑似互粉号'), cls: 'warn' });

    const days = user.createdAt ? (now - new Date(user.createdAt).getTime()) / 86400000 : null;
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
  function qualityScore(user, stat, now) {
    const ratio = ratioOf(user);
    const rScore = ratio >= 10 ? 35 : ratio >= 3 ? 28 : ratio >= 1 ? 20 : ratio >= 0.5 ? 12 : 5;
    const days = user.createdAt ? (now - new Date(user.createdAt).getTime()) / 86400000 : null;
    const aScore = days === null ? 8 : days >= 1825 ? 20 : days >= 730 ? 15 : days >= 365 ? 10 : days >= 90 ? 6 : 2;
    const er = engagementOf(stat);
    const eScore = er === null ? 15 : er >= 0.03 ? 30 : er >= 0.01 ? 24 : er >= 0.003 ? 16 : er >= 0.001 ? 9 : 3;
    const tw = user.tweets;
    const pScore = tw === null || tw === undefined ? 7 : tw >= 3000 ? 15 : tw >= 500 ? 11 : tw >= 100 ? 7 : 3;
    const farm = user.following >= 1000 && ratio > 0.8 && ratio < 1.25 && user.followers < 5000;
    const score = Math.max(0, Math.min(100, rScore + aScore + eScore + pScore - (farm ? 15 : 0)));
    const label = score >= 80 ? t('优质') : score >= 60 ? t('良好') : score >= 40 ? t('一般') : t('存疑');
    return {
      score, label, farm, er,
      parts: [
        { name: t('粉丝关注比'), got: rScore, max: 35, note: fmtRatio(ratio) },
        { name: t('互动率'), got: eScore, max: 30, note: er === null ? t('样本不足') : (er * 100).toFixed(2) + '%' },
        { name: t('账号年龄'), got: aScore, max: 20, note: days === null ? t('未知') : days >= 365 ? (days / 365).toFixed(1).replace(/\.0$/, '') + t(' 年') : Math.max(1, Math.round(days / 30.44)) + t(' 个月') },
        { name: t('内容产出'), got: pScore, max: 15, note: tw === null || tw === undefined ? t('未知') : Number(tw).toLocaleString() + t(' 条') },
      ],
    };
  }

  // 粉丝量分级 0..4，用于徽标配色
  function tier(followers) {
    if (followers >= 1e6) return 4;
    if (followers >= 1e5) return 3;
    if (followers >= 1e4) return 2;
    if (followers >= 1e3) return 1;
    return 0;
  }

  // 1 万以内显示精确值，以上用 "万"、"亿"
  function uiLang() { try { const g = (typeof window !== 'undefined' && window) || (typeof globalThis !== 'undefined' && globalThis); return (g && g.XAM && g.XAM.I18n && g.XAM.I18n.getLang()) || 'zh'; } catch (e) { return 'zh'; } }
  function fmt(n) {
    const lang = uiLang();
    if (lang === 'en') {
      if (n < 1000) return String(n);
      if (n < 1e6) return (n / 1e3).toFixed(n < 1e4 ? 1 : 0).replace(/\.0$/, '') + 'K';
      if (n < 1e9) return (n / 1e6).toFixed(2).replace(/\.?0+$/, '') + 'M';
      return (n / 1e9).toFixed(2).replace(/\.?0+$/, '') + 'B';
    }
    if (n < 10000) return String(n);
    if (n < 1e8) return (n / 1e4).toFixed(n < 1e5 ? 2 : 1).replace(/\.?0+$/, '') + '万';
    return (n / 1e8).toFixed(2).replace(/\.?0+$/, '') + (lang === 'ja' ? '億' : '亿');
  }

  function fmtRatio(r) {
    return r >= 100 ? String(Math.round(r)) : r >= 10 ? r.toFixed(0) : r.toFixed(1);
  }

  // 淡化条件：疑似互粉号或低活跃号（且对应标签开关打开）
  function shouldDim(tagList) {
    return tagList.some((t) => t.key === 'farm' || t.key === 'lowActive');
  }

  // 历史变化：在 history(数组 [[ts, followers], ...]) 里找约 7 天前的基准点
  function deltaFrom(history, current, now) {
    if (!history || history.length < 2) return null;
    const MIN_AGE = 20 * 3600e3;
    const WEEK = 7 * 86400e3;
    let best = null;
    for (const [ts, f] of history) {
      const age = now - ts;
      if (age < MIN_AGE) continue;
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
    if (customCache.text === text) return customCache.rows;     // 词典没变就复用，别每个账号都重新编译
    const out = [];
    String(text || '').split(/\r?\n/).forEach((line, i) => {
      const m = line.match(/^\s*([^=]{1,8}?)\s*[=＝]\s*(.+)$/);
      if (!m) return;
      const kw = m[2].split(/[,，、]/).map((x) => x.trim()).filter(Boolean);
      if (kw.length) out.push(compileDomain({ key: 'custom' + i, name: m[1].trim(), weight: 1.2, kw }));
    });
    customCache.text = text; customCache.rows = out;
    return out;
  }

  // 每个方向命中了几个不同的词。"ai 视频" 这种中间有空格的先去掉空格
  function domainHits(text, domains) {
    // 先去掉链接和 @账号名(里面的词不是内容，比如 @t3dotcodes)，再把 "ai 视频" 这种中间的空格去掉
    const t = String(text || '').toLowerCase().replace(/https?:\/\/\S+/g, ' ').replace(/@\w+/g, ' ').replace(/ai\s+(?=[\u4e00-\u9fff])/g, 'ai');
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
    return list.sort((a, b) => b.score - a.score || a.order - b.order).map(({ key, name, score }) => ({ key, name, score }));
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
    tags, qualityScore, tier, fmt, fmtRatio, ratioOf, engagementOf, shouldDim, deltaFrom,
    pickDomains, tweetDomains, parseCustomDomains, DOMAINS, DEFAULTS,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else { root.XAM = root.XAM || {}; root.XAM.FLParse = api; }
})(typeof window !== 'undefined' ? window : globalThis);
