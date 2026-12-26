/* 对齐 XGuru 0.1.45 src/store/notification-parent/resurface.js：照搬为基线，XP→XAM、缓存键/dataset xam 前缀、精灵图换咱们 ai-wizard.svg、无上报；宿主接线见 content.js authorCardHost（ownPosts/openDraft/copilotFeedBtn 映射）。 */
// Store build, free. Consume only observations already made by the page.
(() => {
  'use strict';
  const {copilot:C, view:V, resurfaceRules:rules} = window.XAM;
  const lower = value => String(value || '').toLowerCase();
  const onPage = () => /^\/home\/?$/.test(location.pathname) || /^\/notifications(?:\/|$)/.test(location.pathname);
  const keyFor = owner => 'xam:resurface:' + owner; // 适配：缓存键 xam 前缀

  function interactions(json, owner, byId, own) {
    const events = [];
    function read(item, rest) {
      if (!item || typeof item !== 'object') return;
      const group = rest ? item.template?.aggregateUserActionsV1 : item.template;
      const icon = rest ? item.icon?.id : item.notification_icon;
      const message = rest ? item.message?.text : item.rich_message?.text;
      // 分类文案兜底补日语（图标缺失时 ja 通知此前全漏，同 people 口径）
      const kind = /^(heart|favorite|like)_icon$/.test(icon) || /赞了你的|liked your|いいねしました/i.test(message) ? 'like'
        : /^(retweet|repost)_icon$/.test(icon) || /转[发帖]了你的|reposted your|retweeted your|リポストしました/i.test(message) ? 'repost' : '';
      if (!kind) return;
      const objects = rest ? group?.targetObjects : group?.target_objects;
      // An aggregate for several posts doesn't map each actor to each post.
      if (objects?.length > 1 || /你的\s*\d+\s*个帖子|\d+ of your posts/i.test(message)) return;
      const obj = objects?.[0];
      const result = obj?.tweet_results?.result || obj?.tweetResults?.result || obj?.tweet;
      const tw = result?.tweet || result;
      const target = String(tw?.rest_id || tw?.restId || tw?.id_str || tw?.id || '');
      const link = C.parseStatusHref(rest ? item.url?.url : item.notification_url?.url);
      if (target && link && link.id !== target) return;
      const postId = target || link?.id;
      if (!postId || !own(postId)) return;
      const time = rest ? item.timestampMs : item.timestamp_ms;
      const at = Number(time) || Date.parse(time);
      const actors = rest ? group?.fromUsers : group?.from_users;
      if (!Array.isArray(actors)) return;
      for (const actor of actors.slice(0, 100)) { // 互动者封顶同 content 透传口径
        const user = rest ? json.globalObjects.users?.[actor.user?.id] : actor.user_results?.result || actor.userResults?.result;
        const name = user?.core?.screen_name || user?.core?.screenName || user?.legacy?.screen_name || user?.screen_name;
        if (!name || lower(name) === owner) continue;
        const actorId = String(user.rest_id || user.restId || user.id_str || actor.user?.id || '');
        events.push({postId,actorId,kind,at});
      }
    }
    // 第三十一轮 C 畸形守卫：instructions/entries/globalObjects 变
    // 对象时此前 for-of 抛错、宿主 catch 后整批互动事件全丢（velocity
    // 已有同口径守卫，此处漏网）；单响应处理封顶防畸形巨响应整表扫。
    let seen = 0;
    const legacy = json?.globalObjects?.notifications;
    for (const item of Object.values(legacy && typeof legacy === 'object' && !Array.isArray(legacy) ? legacy : {})) {
      if (++seen > 1000) break;
      read(item,true);
    }
    const timeline = json?.data?.viewer_v2?.user_results?.result?.notification_timeline?.timeline;
    for (const step of Array.isArray(timeline?.instructions) ? timeline.instructions : []) {
      const entries = Array.isArray(step?.entries) ? step.entries : (step?.entry ? [step.entry] : []);
      for (const entry of entries) {
        if (++seen > 1000) break;
        const item = entry?.content?.itemContent;
        if (item?.itemType === 'TimelineNotification') read(item,false);
      }
    }
    for (const post of (byId && typeof byId.values === 'function' ? byId.values() : [])) {
      if (!post.interactionAuthorId || !post.authorHandle || lower(post.authorHandle) === owner ||
          post.isRetweet || post.protected || C.restrictedPost(post)) continue;
      for (const [kind,postId] of [['reply',post.inReplyToStatusId],['quote',post.quotedStatusId]]) {
        if (postId && own(postId)) events.push({postId,actorId:post.interactionAuthorId,kind,at:post.createdAt});
      }
    }
    return events;
  }

  const css = `
    :host{all:initial;position:fixed;left:16px;bottom:clamp(16px,13vh,136px);z-index:2147483500;
      width:min(320px,calc(100vw - 32px));font:14px/1.45 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;
      --bg:#fff;--fg:#0f1419;--muted:#536471;--soft:#f0f6fb;--line:#d7e3ec;--link:#0674bb}
    :host([data-dark]){--bg:#15202b;--fg:#f7f9f9;--muted:#b2c1cc;--soft:#213346;--line:#394e60;--link:#54bcff}
    section{border:1px solid var(--line);border-radius:16px;background:var(--bg);color:var(--fg);padding:16px;
      box-shadow:var(--xam-scroll-shadow,0 6px 28px #0c466827);max-height:65vh;overflow:auto} /* 第三十四轮 B：滚动期阴影降级 */
    header,footer{display:flex;align-items:center;gap:12px}
    header{gap:8px;position:relative}header img{width:52px;height:52px;object-fit:contain;flex:none}
    #title{display:block;padding-right:28px;font-weight:750;font-size:17px;text-wrap:balance}header p{font-size:13px;margin-top:4px;text-wrap:balance}
    header .close{position:absolute;top:-4px;right:-4px}
    button,a{font:inherit;font-weight:650;cursor:pointer;color:var(--link);text-decoration:none;border:0;background:none;padding:0}
    button.close{margin-left:auto;font:22px/28px sans-serif;width:28px;color:var(--muted);border-radius:50%}
    button.close:hover{background:var(--soft)}p{margin:4px 0 0;color:var(--muted)}
    article{padding:12px;background:var(--soft);border-radius:12px;margin:12px 0}
    small{font-size:13px;color:var(--muted)}strong{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;
      overflow:hidden;word-break:keep-all;overflow-wrap:anywhere;text-wrap:balance;margin-top:4px;font-size:15px}
    footer{margin-top:16px;gap:20px}footer button{background:#087ac0;color:white;border-radius:24px;padding:8px 20px}
    footer button:hover{background:#056aa9}a:hover{text-decoration:underline}
    .tab{border:1px solid var(--line);border-radius:24px;background:var(--bg);padding:4px 16px 4px 8px;box-shadow:0 4px 16px #0c466820}
    .tab:not([hidden]){display:flex;align-items:center;gap:8px}
    .tab img{width:32px;height:32px;object-fit:contain}
    :host([data-folded]){width:auto;bottom:16px}
    @media(prefers-reduced-motion:no-preference){section{animation:enter .24s ease-out}@keyframes enter{from{transform:translateX(-110%)}}}
    @media(max-width:600px),(max-height:540px){:host{bottom:12px}section{padding:12px}}
  `;

  function cardFor({post,days,people}, close, write) {
    const {L,esc} = V;
    const age = Math.floor((Date.now()-post.createdAt)/86400000);
    const el = document.createElement('div');
    el.dataset.xamResurface = post.id;
    const spirit = chrome.runtime.getURL('src/assets/ai-wizard.svg') /* 适配：原版 insight-spirit.png 品牌资产未入仓，用咱们精灵图（已在 WAR） */;
    const mascot = '<img alt="" draggable="false" src="' + esc(spirit) + '">';
    const root = el.attachShadow({mode:'open'});
    root.innerHTML = `<style>${css}</style><section role="region" aria-labelledby="title" aria-live="polite">
      <header>${mascot}<div>
        <span id="title">${L('老帖又有新互动','New activity on an older post')}</span>
        <p>${L(`近 7 天有 ${days} 天收到互动，来自 ${people} 人`,`${people} people interacted on ${days} of the last 7 days`,`直近7日で${days}日、${people}人から反応がありました`)}</p>
      </div><button class="close" aria-label="${L('关闭','Dismiss')}">×</button></header>
      <article><small>${L(`${age} 天前发布`,`Posted ${age} days ago`,`${age}日前に投稿`)}</small>
      <strong>${esc(post.articleTitle || post.title || post.text)}</strong></article>
      <p>${L('有新想法、新观点或新进展吗？','Any new ideas, perspectives or updates?')}<br>
      ${L('引用原帖接着聊，让更多人看到它。','Quote your post to keep the conversation going and reach more people.')}</p>
      <footer><button>${L('写引用帖','Quote post')}</button>
      <a href="${esc(post.url)}" target="_blank" rel="noopener noreferrer">${L('查看原帖','View original')}</a></footer></section>`;
    const tab = document.createElement('button');
    tab.className = 'tab';
    tab.innerHTML = mascot + esc(L('老帖新互动','New activity'));
    tab.hidden = true;
    root.appendChild(tab);
    const section = root.querySelector('section');
    tab.onclick = () => {
      tab.hidden = true;
      section.hidden = false;
      el.removeAttribute('data-folded');
      root.querySelector('.close').focus();
    };
    root.querySelector('.close').onclick = close;
    root.querySelector('footer button').onclick = write;
    root.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
    return el;
  }

  (window.XAM.feedTools ||= []).push(host => {
    const ownerNow = () => lower(host.activeAccount());
    const posts = () => host.ownPosts?.() || [];
    const mine = (node, owner) => node && lower(node.authorHandle) === owner;
    let card, shownFor, timer, pageOwner, pagePath, foldTimer;
    const missingPosts = new Set();
    const close = () => { clearTimeout(foldTimer); card?.remove(); card = null; };
    const resetFeed = () => { clearTimeout(timer); pageOwner = null; missingPosts.clear(); close(); };
    const syncTheme = dark => card?.toggleAttribute('data-dark', dark);
    const visible = owner => onPage() && owner === ownerNow() && document.visibilityState === 'visible';
    function source(id, owner, saved) {
      const node = host.metadata(id);
      if ((node?.authorHandle && !mine(node,owner)) || C.restrictedPost(node) || C.restrictedPost(saved) ||
          node?.protected || node?.inReplyToScreenName || saved?.isQuote || saved?.isRetweet || saved?.quotedStatusId) return;
      if (!saved && !mine(node,owner)) return;
      const post = {...saved,...node};
      const text = post.text || saved?.text || post.articleTitle || post.title;
      if (!text || post.isRetweet || /^RT\s+@/i.test(text)) return;
      return {...post,id,text,createdAt:post.createdAt || saved?.createdAt,kind:saved?.kind || (post.isArticle ? 'article' : 'post'),
        authorHandle:owner,url:`https://x.com/${owner}/status/${id}`};
    }

    // A shared lock covers read, selection and claim across tabs. Never show on a failed write.
    async function transact(owner, patch, display = false) {
      if (!owner || !host.local || !navigator.locks) return;
      const key = keyFor(owner);
      try {
        await navigator.locks.request('xam:resurface', async () => {
          const previous = (await host.local.get(key))[key];
          const now = Date.now();
          let state = rules.update(previous,patch,now);
          let selected;
          if (display && state.events.length && visible(owner) && !card && host.settings()?.copilotFeedBtn !== false) {
            const own = new Map(posts().map(p=>[p.id,p]));
            const ids = new Set(state.events.map(e=>e.postId));
            missingPosts.clear();
            const candidates = [];
            for (const id of ids) {
              const post = source(id,owner,own.get(id));
              if (post) candidates.push(post);
              else missingPosts.add(id);
            }
            selected = rules.pick(state,candidates,now);
            if (selected && host.remindersAllowed('copilotAutoPeek',selected.lastAt)) {
              state = rules.markShown(state,selected.post.id,now);
            } else selected = null;
          }
          if ((previous || state.events.length || patch.quotes?.length) && JSON.stringify(previous) !== JSON.stringify(state)) await host.local.set({[key]:state});
          if (!selected || !visible(owner)) return;
          const {post} = selected;
          shownFor = owner;
          card = cardFor(selected,close,async () => {
            try {
              const current = (await host.local.get(key))[key];
              if (!card || card.dataset.xamResurface !== post.id) return;
              close();
              if (!visible(owner) || rules.blocked(current,post.id) || C.restrictedPost(host.metadata(post.id))) return;
              host.openDraft({...post,isReply:false},'quote',{mode:'quote',quoteSelf:true,cacheOnly:true});
            } catch (error) { /* 适配：无 logBridge 上报，本地静默 */ }
          });
          syncTheme(host.isDark());
          document.body.appendChild(card);
          foldTimer = setTimeout(() => {
            if (!card || card.matches(':hover,:focus-within')) return;
            card.setAttribute('data-folded','');
            card.shadowRoot.querySelector('section').hidden = true;
            card.shadowRoot.querySelector('.tab').hidden = false;
          },15000);
        });
      } catch (error) { /* 适配：无 logBridge 上报，本地静默 */ }
    }

    function history(rows) {
      const ids = new Set(posts().map(p=>p.id));
      return rows.filter(p=>p.quotedStatusId && !p.isRetweet).map(p=>({postId:p.quotedStatusId,quoteId:p.id,
        at:ids.has(p.quotedStatusId) ? p.createdAt : 0}));
    }
    function observeOwnPosts(author,rows) {
      const owner = ownerNow();
      if (owner && owner===lower(author)) return transact(owner,{quotes:history(rows)});
    }
    function schedule(owner) {
      if (!owner || !visible(owner) || card) return;
      clearTimeout(timer);
      timer = setTimeout(() => {
        if (visible(owner)) void transact(owner,{quotes:history(posts())},true);
      },650);
    }
    function observeGraph(byId, json) {
      // A home timeline can supply missing originals after the local history was read.
      if (missingPosts.size && pageOwner && !card) {
        for (const id of byId.keys()) {
          if (missingPosts.has(id)) { schedule(pageOwner); break; }
        }
      }
      if (!json) {
        let hasQuote = false;
        for (const p of byId.values()) if (p.quotedStatusId) { hasQuote=true; break; }
        if (!hasQuote) return;
      }
      const owner = ownerNow();
      if (!owner) return;
      const ownIds = new Set(posts().map(p=>p.id));
      const own = id => ownIds.has(id) || mine(byId.get(id) || host.metadata(id),owner);
      const quotes = [];
      for (const p of byId.values()) {
        if (p.quotedStatusId && mine(p,owner) && !p.isRetweet) {
          quotes.push({postId:p.quotedStatusId,quoteId:p.id,at:own(p.quotedStatusId) ? p.createdAt : 0});
        }
      }
      const events = json ? interactions(json,owner,byId,own) : [];
      if (events.length || quotes.length) {
        void transact(owner,{events,quotes});
        if (events.length) schedule(owner);
      }
    }
    function observeQuote(author,quoteId,postId) {
      const owner = ownerNow();
      if (!owner || lower(author)!==owner || !postId) return;
      const self = mine(host.metadata(postId),owner) || posts().some(p=>p.id===postId);
      return transact(owner,{quotes:[{postId,quoteId,at:self ? Date.now() : 0}]});
    }
    function scan() {
      const owner = onPage() && ownerNow();
      if (!owner) return resetFeed();
      if (pageOwner !== owner || pagePath !== location.pathname) {
        resetFeed();
        pageOwner = owner;
        pagePath = location.pathname;
        schedule(owner);
      }
      if (card && (!host.remindersAllowed('copilotAutoPeek') || host.settings()?.copilotFeedBtn===false)) close();
    }
    document.addEventListener('visibilitychange',()=>{ if (onPage() && !document.hidden) schedule(ownerNow()); });
    chrome.storage?.onChanged?.addListener((changes,area)=>{
      if (area!=='local') return;
      if (!card) {
        if (!pageOwner) return;
        const events = changes[keyFor(pageOwner)]?.newValue?.events;
        const loaded = changes['acct:'+pageOwner]?.newValue?.posts;
        if (events?.length || (missingPosts.size && loaded?.some(p=>missingPosts.has(p.id)))) schedule(pageOwner);
        return;
      }
      const change = changes[keyFor(shownFor)];
      if (change && (!change.newValue || rules.blocked(change.newValue,card.dataset.xamResurface))) close();
    });
    return {observeGraph,observeOwnPosts,observeQuote,scan,resetFeed,syncTheme};
  });
})();
