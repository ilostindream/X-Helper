/* 对齐 XGuru 0.1.36 src/store/notification-parent/velocity.js：照搬，XP→XAM、data-xguru-→data-xam-；
 * host.renderVelocity/notificationMetrics 由 content.js 本地流速徽章实现，feedVelocityBadge 映射 showHeat。 */
// Store build, free. X's notification timestamp identifies the activity, not the post age.
(() => {
  'use strict';
  const xp = window.XAM;
  const normalize = text => String(text || '').replace(/\s+/g, ' ').trim().slice(0, 2000); // 第三十一轮 C：匹配键封顶与 inject 透传 slice(0,2000) 同口径，长文案不撑键
  (xp.feedTools ||= []).push(host => {
    const posts = new Map();
    const mounted = new Set();
    const footers = new Map();
    // 第三十一轮 C 多账号隔离：posts 此前无账号键，切号后同时间戳+同文案
    // 的通知行会命中上一账号事件（徽章/文章指标串号）；people/parent/
    // resurface 都有账号门，velocity 是漏网。已知账号变化即清缓存，
    // 未知（自检未就绪）不误清首批捕获。
    let owner = '';
    function checkAccount() {
      let account = '';
      try { account = String(host.activeAccount?.() || '').toLowerCase(); } catch (e) {}
      if (account && owner && account !== owner) resetFeed();
      if (account) owner = account;
    }

    function articleMetrics(card, id, post) {
      const counts = post?.observedCounts || {};
      // 计数消毒：字符串计数此前 '4'+2 拼成 '42' 再被 isFinite 判未知；
      // 负数/巨额（1e308）原样进 aria 与格式化。只认非负安全整数口径。
      const count = v => {
        const n = typeof v === 'string' && /^\d{1,15}$/.test(v) ? Number(v) : v;
        return Number.isSafeInteger(n) && n >= 0 ? n : undefined;
      };
      const rt = count(counts.retweets), quotes = count(post?.quoteCount);
      const reposts = rt !== undefined && quotes !== undefined && Number.isSafeInteger(rt + quotes) ? rt + quotes : undefined;
      let views = count(counts.views);
      if (views === undefined) {
        const cached = host.notificationMetrics(id);
        if (cached?.id === id && !xp.copilot.restrictedPost(cached)) views = count(cached.views) || undefined; // 缓存 0 视作未知，同旧口径
      }
      const values = [count(counts.replies), reposts, count(counts.likes), views];
      if (!values.some(Number.isFinite)) return false;
      const lang = host.lang();
      const color = host.isDark() ? '#a6b1ba' : '#536471';
      const key = JSON.stringify([id, values, lang, color]);
      let footer = footers.get(card);
      if (footer?.parentNode === card && footer.dataset.key === key) return true;
      if (!footer) {
        footer = document.createElement('div');
        footer.setAttribute('data-xam-ui','1'); footer.setAttribute('data-xam-owned','1');
        footer.setAttribute('data-xam-article-metrics','');
        footer.attachShadow({mode:'open'});
        footers.set(card,footer);
      }
      const labels = lang === 'en' ? ['Replies','Reposts','Likes','Views'] : lang === 'ja' ? ['返信','リポスト','いいね','表示'] : ['回复','转发','点赞','浏览量'];
      const paths = [
        'M21 11a8 8 0 0 1-8 8h-2l-5 3v-5a8 8 0 1 1 15-6Z',
        'm2 8 4-4 4 4M6 4v12a3 3 0 0 0 3 3h3m10-3-4 4-4-4m4 4V8a3 3 0 0 0-3-3h-3',
        'M12 21S2 15 2 8.5C2 3 9 1 12 6c3-5 10-3 10 2.5C22 15 12 21 12 21Z',
        'M4 21V11m5 10V3m5 18V8m5 13v-7',
      ];
      footer.dataset.key = key;
      footer.shadowRoot.innerHTML = `<style>:host{display:block;color:${color};padding:0 12px 10px;font:inherit}
        .metrics{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:4px}
        span{display:inline-flex;align-items:center;gap:5px;font:13px/18px system-ui;font-variant-numeric:tabular-nums}
        svg{flex:none;width:16px;height:16px}</style><div class="metrics">` +
        values.map((n,i) => {
          const known = Number.isFinite(n);
          const label = labels[i] + ' ' + (known ? n : '—');
          return `<span role="img" aria-label="${label}" title="${label}"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[i]}"/></svg>${known ? xp.view.formatFeedViewCount(n,lang) : '—'}</span>`;
        }).join('') + '</div>';
      if (footer.parentNode !== card) card.appendChild(footer);
      return true;
    }

    function captureNotifications(json) {
      checkAccount();
      const remember = (time, message, url, objects) => {
        // 文案只认字符串：非字符串 String() 成 '[object Object]' 会与
        // 同时间戳其它畸形条目撞键串帖。
        if (typeof message !== 'string' || !message || !time) return;
        const info = xp.copilot.parseStatusHref(url);
        const ids = new Set();
        // target_objects 数组变对象时跳过该条，不整批抛错丢同批通知；
        // 目标封顶 20（content 透传同口径），畸形巨数组不整表扫。
        for (const object of (Array.isArray(objects) ? objects.slice(0, 20) : [])) {
          if (!object || typeof object !== 'object') continue;
          const result = object.tweet_results?.result || object.tweetResults?.result;
          const tweet = result?.tweet || result || object.tweet;
          const id = String(tweet?.rest_id || tweet?.restId || tweet?.id_str || tweet?.id || '');
          if (/^\d+$/.test(id)) ids.add(id);
        }
        if (!info && !ids.size) return;
        const stamp = typeof time === 'number' || /^\d+$/.test(time) ? Number(time) : Date.parse(time);
        // 时间戳合理域：0/负数/远未来（>7 天）毒化条目不占 500 键额
        if (!Number.isFinite(stamp) || stamp <= 0 || stamp > Date.now() + 7 * 86400000) return;
        const key = stamp + '|' + normalize(message);
        const previous = posts.get(key);
        const identity = info?.url || url;
        // 同身份重捕获取 ids 并集：后批 target_objects 缺失时此前把
        // 已捕获目标 id 冲成空集，文章预览匹配随之失效。
        posts.set(key, previous === undefined ? {identity, linkInfo:info, ids:[...ids]}
          : (previous && previous.identity === identity)
            ? {identity, linkInfo:info || previous.linkInfo, ids:[...new Set([...previous.ids, ...ids])].slice(0, 20)}
            : null);
        if (posts.size > 500) posts.delete(posts.keys().next().value);
      };
      // 畸形响应守卫：null/非对象、instructions/entries 非数组、条目
      // 为 null 时此前整批抛错（调用方虽 catch，但同批好条目全丢）。
      if (!json || typeof json !== 'object') return;
      const timeline = json.data?.viewer_v2?.user_results?.result?.notification_timeline?.timeline;
      let seen = 0; // 单响应处理封顶：posts 本就只留 500 键，畸形巨响应不整表扫
      for (const instruction of Array.isArray(timeline?.instructions) ? timeline.instructions : []) {
        for (const entry of Array.isArray(instruction?.entries) ? instruction.entries : []) {
          if (++seen > 1000) break;
          const item = entry?.content?.itemContent;
          if (item?.itemType === 'TimelineNotification') {
            remember(item.timestamp_ms, item.rich_message?.text, item.notification_url?.url, item.template?.target_objects);
          }
        }
      }
      const legacy = json.globalObjects?.notifications;
      for (const item of Object.values(legacy && typeof legacy === 'object' ? legacy : {})) {
        if (++seen > 1000) break;
        if (!item || typeof item !== 'object') continue;
        remember(item.timestampMs, item.message?.text, item.url?.url, item.template?.aggregateUserActionsV1?.targetObjects);
      }
    }

    function previewPost(cover, ids) {
      const title = normalize(cover.nextElementSibling?.querySelector('[dir="auto"]')?.textContent);
      // The page serves resized previews; the response may put the same image format in the filename.
      const mediaId = url => /^https:\/\/pbs\.twimg\.com\/media\/([\w-]+)(?:\.[a-z0-9]+)?(?:[?#]|$)/i.exec(url || '')?.[1];
      const image = mediaId(cover.querySelector('img')?.getAttribute('src'));
      const matches = ids.map(id => host.metadata(id)).filter(post => {
        if (!post?.isArticle || xp.copilot.restrictedPost(post)) return false;
        const postTitle = normalize(post.articleTitle);
        const postImage = mediaId(post.mediaItems?.[0]?.url);
        if (title && postTitle && title !== postTitle) return false;
        if (image && postImage && image !== postImage) return false;
        return (title && title === postTitle) || (image && image === postImage);
      });
      return matches.length === 1 ? matches[0] : null;
    }

    function scan() {
      checkAccount();
      const keep = new Set();
      const targets = [];
      const cards = new Set();
      if (/^\/notifications(?:\/|$)/.test(location.pathname)) {
        for (const row of document.querySelectorAll('[data-testid="notification"]')) {
          const time = row.querySelector('time[datetime]');
          const header = time?.closest('[dir="ltr"], [dir="auto"]');
          if (!header || !row.contains(header) || !header.firstElementChild) continue;
          const message = [...header.children].find(child => !child.hasAttribute('data-xam-vel-badge'));
          const event = posts.get(Date.parse(time.dateTime) + '|' + normalize(message?.textContent));
          if (!event) continue;
          const {linkInfo} = event;
          const cover = row.querySelector('[data-testid="article-cover-image"]');
          const post = linkInfo ? host.metadata(linkInfo.id) : cover && previewPost(cover,event.ids);
          if (xp.copilot.restrictedPost(post)) continue;
          const card = cover?.parentElement;
          const postId = linkInfo?.id || post?.id;
          if (card && postId && articleMetrics(card,postId,post)) cards.add(card);
          if (!linkInfo || host.settings()?.feedVelocityBadge === false) continue;
          const afterTime = !card && !!row.querySelector('img[src*="pbs.twimg.com/media/"], img[src*="video_thumb/"]');
          keep.add(header);
          targets.push({ linkInfo, insertParent:header, insertBefore:afterTime ? null : header.firstChild, notification:true, afterTime });
        }
      }
      for (const [card,footer] of footers) {
        if (!cards.has(card)) {
          footer.remove();
          footers.delete(card);
        }
      }
      for (const header of mounted) {
        if (!keep.has(header)) {
          header.querySelector('[data-xam-vel-badge]')?.remove();
          mounted.delete(header);
        }
      }
      for (const header of keep) mounted.add(header);
      if (targets.length) host.renderVelocity(targets);
    }

    function resetFeed() {
      for (const header of mounted) header.querySelector('[data-xam-vel-badge]')?.remove();
      mounted.clear();
      for (const footer of footers.values()) footer.remove();
      footers.clear();
      posts.clear();
      owner = '';
    }
    return { captureNotifications, scan, resetFeed };
  });
})();
