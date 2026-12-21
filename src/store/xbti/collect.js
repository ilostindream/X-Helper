/* 对齐 XGuru 0.1.31 src/store/xbti/collect.js：照搬为基线，命名空间 XP→XAM、品牌换 X助手、消息/缓存键 xam 前缀；与原版的偏离点见文件内注，勿整文件覆盖。 */
// Store build only. Work with the signed-in creator's posts, never the home feed.
(function(root) {
  'use strict';
  const xp = root.XAM ||= {};
  const day = 86400000;
  const fail = code => { throw Object.assign(new Error(code),{code}); };
  const clean = (v,n) => typeof v === 'string' ? v.trim().slice(0,n) : '';
  const count = v => Number.isSafeInteger(v) && v >= 0 ? v : undefined;
  const lower = v => String(v || '').toLowerCase();

  function productScore(p) {
    const text=[p.title,p.articleTitle,p.originalText,p.text,p.noteExcerpt,p.articleExcerpt?.text,p.article].filter(Boolean).join(' ');
    const built=/我(?:们)?(?:自己|刚刚?|最近|独立|新|的)?(?:做了|开发|发布|上线|写了|维护|推出|更新|打造|上架|开源)|我(?:们)?的(?:应用|产品|插件|工具|软件|网站|小程序)|\b(?:i|we)(?:'ve)? (?:built|made|created|launched|released|shipped|developed)|\b(?:my|our) (?:app|product|extension)\b/i.test(text);
    const release=/独立开发|新版本|产品更新|正式上线|开源了|上架了|发布了|版本更新|应用商店|changelog|buildinpublic|\bv\d+\.\d+/i.test(text);
    return built?3:release?2:0;
  }

  function productCandidates(posts) {
    const urls=new Set(),primary=[],rest=[];
    for(const post of posts.filter(productScore).sort((a,b)=>productScore(b)-productScore(a))){
      const raw=post.publicLinks?.[0]||post.originalText?.match(/https:\/\/[^\s]+/)?.[0];
      let key='';
      try{
        const u=new URL(raw);
        if(!/^(?:t\.co|x\.com|twitter\.com)$/.test(u.hostname)){
          key=/^(?:apps\.apple\.com|play\.google\.com|github\.com|chromewebstore\.google\.com)$/.test(u.hostname)?u.href:u.hostname;
        }
      }catch{ /* Unlinked launches remain eligible. */ }
      if(key&&!urls.has(key)){urls.add(key); primary.push(post);}
      else rest.push(post);
    }
    return [...primary,...rest].sort((a,b)=>productScore(b)-productScore(a));
  }

  function sample(rows, now = Date.now()) {
    const posts = (Array.isArray(rows)?rows:[]).filter(p => p && typeof p==='object' && /^\d{1,25}$/.test(p.id) && p.createdAt >= now-90*day && p.createdAt <= now &&
      !p.isReply && !p.isRetweet && !p.inReplyToStatusId && p.kind !== 'reply' && !/^RT @/i.test(p.text) &&
      !p.sensitive && !p.protected && !p.unavailable && (p.text || p.articleTitle || p.title || p.media === 'image'));
    const latest = posts.sort((a,b)=>b.createdAt-a.createdAt);
    const selected = new Set();
    const top = (key,n,items=latest) => items.filter(p=>p[key]>0).sort((a,b)=>b[key]-a[key]).slice(0,n);
    const groups = ['impressions','bookmarks','follows'].map(key=>top(key,9));
    const articles = latest.filter(p=>p.articleId || p.kind==='article' || p.isArticle);
    const featured = [...new Set([...top('impressions',2,articles),...top('bookmarks',2,articles),
      ...top('follows',1,articles),...articles])].slice(0,5);
    for (const p of featured) selected.add(p);
    // Reserve space for launches that did not top the engagement charts.
    const candidates=productCandidates(latest);
    for (const p of candidates.slice(0,8)) selected.add(p);
    for (let i=0;i<7;i++) for (const group of groups) if (group[i]) selected.add(group[i]);
    for (const p of latest.slice(0,5)) selected.add(p);
    for (let i=0;i<6;i++) {
      const piece = latest.find(p=>!selected.has(p) && Math.floor((now-p.createdAt)/(15*day))===i);
      if (piece && selected.size<42) selected.add(piece);
    }
    for (const group of groups) for (const p of group) if (selected.size<42) selected.add(p);
    for (const p of latest) if (selected.size<42) selected.add(p);
    return [...new Set([...candidates.filter(p=>selected.has(p)),...selected])];
  }

  function bodyFor(json,id) {
    const stack = [json];
    while (stack.length) {
      const v = stack.pop();
      if (!v || typeof v !== 'object') continue;
      if (String(v.rest_id || v.restId) === id && v.article) {
        const a = v.article.article_results?.result || v.article.articleResults?.result || v.article;
        const blocks = (a.content_state || a.contentState)?.blocks;
        return clean(a.plain_text || a.plainText || (Array.isArray(blocks) && blocks.map(b=>b.text).join('\n')),6400);
      }
      for (const child of Object.values(v)) if (child && typeof child==='object') stack.push(child);
    }
    return '';
  }

  function read(json,owner,userId,rows,onlyId) {
    const graph = xp.copilot.extractTweetGraphFromJson(json);
    for (const item of xp.radar.extractTimelineTweets(json)) {
      if (onlyId && item.id!==onlyId) continue;
      const node = graph.byId.get(item.id);
      if (lower(item.authorHandle)!==owner || (item.authorUserId && String(item.authorUserId)!==userId) ||
          item.isRetweet || item.isReply || node?.protected || (node && xp.copilot.restrictedPost(node))) {
        rows.delete(item.id);
        continue;
      }
      const saved = rows.get(item.id);
      rows.set(item.id,{...item,...saved,text:item.text || saved?.text,originalText:node?.originalText || saved?.originalText,mediaItems:item.mediaItems?.length?item.mediaItems:saved?.mediaItems,
        impressions:saved?.impressions ?? item.views,article:bodyFor(json,item.id) || saved?.article});
    }
  }

  function project(rows) {
    const seen = new Set();
    return (Array.isArray(rows)?rows:[]).filter(p=>p&&typeof p==='object').map(p=>{
      const photos = [];
      for (const item of Array.isArray(p.mediaItems) ? p.mediaItems : []) { if(!item||typeof item!=='object') continue;
        if (item.type!=='image' || p.media==='video' || seen.size>=4) continue;
        const raw=String(item.url || '');
        if (/[?&]format=(gif|mp4|webm)/i.test(raw)) continue;
        const url = raw.split('?')[0];
        if (!/^https:\/\/pbs\.twimg\.com\/media\/[\w-]+(?:\.(jpe?g|png|webp))?$/i.test(url) || seen.has(url)) continue;
        photos.push(url);
        seen.add(url);
        break;
      }
      const raw=p.originalText || p.noteExcerpt || p.text || p.articleTitle || p.title || '';
      const links=(Array.isArray(p.publicLinks)?p.publicLinks:[]).filter(url=>typeof url==='string'&&!raw.includes(url)).join(' ').slice(0,300);
      const text=links?clean(raw,899-links.length)+' '+links:clean(raw,900);
      return {id:String(p.id),date:p.createdAt,text,
        article:clean(p.article || p.articleExcerpt?.text || p.articlePreview,6400),
        views:count(p.impressions),bookmarks:count(p.bookmarks),follows:count(p.follows),photos};
    });
  }

  async function collect(api, owner, valid, progress) {
    const check = () => { if (!valid()) fail('account_changed'); };
    check();
    if (api.profile(owner)?.protected) fail('protected');
    await api.syncPosts(90);
    check();
    const result = await api.recent(owner);
    check();
    const {acct} = api.current();
    const me = result?.profile || api.profile(owner);
    if (me?.protected) fail('protected');
    if (!me || lower(me.handle)!==owner || !/^\d{1,25}$/.test(me.userId) ||
        (acct.userId && String(acct.userId)!==String(me.userId))) fail(result?.rateLimited?'rate_limited':'identity');
    const userId = String(me.userId);
    const rows = new Map((acct.posts || []).map(p=>[String(p.id),p]));
    if (result?.tweetsBody) read(JSON.parse(result.tweetsBody),owner,userId,rows);
    const chosen = sample([...rows.values()]);
    progress(chosen.length);
    // Serial bounded enrichment. Stop as soon as X applies a rate limit.
    let images = 0, articles = 0;
    for (const p of chosen) {
      const long = p.kind==='article' || p.isArticle || p.articleId;
      const needArticle = long && articles++<5 && !p.article;
      const needImage = p.media==='image' && !p.mediaItems?.length && images++<5;
      if (!needArticle && !needImage) continue;
      check();
      const detail = await api.detail(String(p.id));
      check();
      if (detail?.status===429 || detail?.rateLimited) break;
      if (detail?.ok && detail.body) read(JSON.parse(detail.body),owner,userId,rows,String(p.id));
    }
    const posts = project(chosen.map(p=>rows.get(String(p.id))).filter(Boolean));
    if (posts.length<3) fail('not_enough_posts');
    return {userId,name:clean(me.name || acct.displayName || owner,100),avatar:me.avatar,bio:clean(me.bio,600),
      website:clean(me.website?.url || me.website,450),posts};
  }

  xp.xbti = {sample,collect,project,bodyFor,fail};
})(globalThis);
