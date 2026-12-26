/* 对齐 XGuru 0.1.36 src/store/notification-parent/index.js（0.1.36 post-summary 内联摘要+clipped 防截断照搬）：照搬为基线，命名空间 XP→XAM、品牌换 X助手、消息/缓存键 xam 前缀；与原版的偏离点见文件内注，勿整文件覆盖。 */
// Store build, free. Inline context for replies in X's notification timeline.
(() => {
  'use strict';
  const xp = window.XAM;
  const capG = (s, n) => { const T = (typeof window !== 'undefined' ? window : globalThis).XAM && (typeof window !== 'undefined' ? window : globalThis).XAM.Text; if (T && T.capGraphemes) return T.capGraphemes(s, n); const str = String(s == null ? '' : s); return str.length <= n ? str : [...str].slice(0, n).join(''); }; // 第十六轮 A：封顶按字素簇，slice 劈 emoji/ZWJ 留 � // 偏离原版：封顶口径
  const { copilot: C, radar: R, view: { L } } = xp;
  const inNotifications = () => /^\/notifications(?:\/|$)/.test(location.pathname);
  const styles = `
    :host { display:block; min-width:0; margin:6px 0 8px; font:inherit; font-size:14px; line-height:1.35; color:#536471; --link:#0875bf; overflow-wrap:anywhere; } /* 第十六轮 A 文本 */
    :host([data-dark]) { color:#a6b1ba; --link:#1da1f2; }
    .parent { position:relative; display:grid; gap:7px 4px; grid-template-columns:minmax(0,1fr) auto; align-items:center; padding-inline-start:13px; }
    .parent::before { content:""; position:absolute; inset-block:1px; inset-inline-start:0; width:3px; background:#1d9bf0; border-radius:4px; }
    .parent-text { overflow:hidden; overflow-wrap:anywhere; unicode-bidi:plaintext; /* 第十六轮 A 文本：RTL 原帖方向 */ display:-webkit-box; -webkit-box-orient:vertical; -webkit-line-clamp:2; }
    a { color:var(--link); text-decoration:none; }
    a:hover { text-decoration:underline; }
    .reply-link { position:absolute; inset:0; border-radius:4px; }
    .reply-link:is(:hover,:focus-visible) { background:#1d9bf00c; }
    .reply-link:is(:hover,:focus-visible) ~ .post-summary { color:var(--link); }
    .post-summary { grid-column:1/-1; min-width:0; display:-webkit-box; -webkit-box-orient:vertical; -webkit-line-clamp:2;
      line-height:20px; overflow:hidden; overflow-wrap:anywhere; pointer-events:none; }
    .parent:has(.post-summary) { min-height:28px; }
    .post-summary .parent-text { display:inline; }
    .post-summary .parent-text::after { content:"\\2060"; }
    .post-summary .parent-link { position:relative; z-index:1; display:inline-grid; place-items:center;
      margin-inline-start:4px; vertical-align:middle; pointer-events:auto; }
    .post-summary .parent-link::after { content:""; position:absolute; inset:-4px; }
    .post-summary.clipped { position:relative; padding-inline-end:19px; }
    .post-summary.clipped .parent-link { position:absolute; inset-inline-end:0; inset-block-end:2px; }
    .parent > .parent-link { grid-area:1/2; align-self:center; display:grid; place-items:center; width:28px; min-height:28px; z-index:1; }
    .tip-post-badge { display:grid; place-items:center; box-sizing:border-box; width:15px; height:15px; border-radius:4px;
      background:#1d9bf01a; border:1px solid #1d9bf03d; color:#167fbc; }
    .tip-post-badge svg { width:10px; height:10px; }
    :host([data-dark]) .tip-post-badge { background:#6cc4ff24; border-color:#6cc4ff47; color:#76c8ff; }
    .parent-link:is(:hover,:focus-visible) .tip-post-badge { background:#1d9bf033; border-color:#1d9bf094; color:#0c7abf; }
    :host([data-dark]) .parent-link:is(:hover,:focus-visible) .tip-post-badge { background:#1d9bf04d; border-color:#76c8ffb8; color:#d4efff; }
    a:focus-visible { outline:2px solid var(--link); outline-offset:2px; }
    .article-card { display:block; margin-top:10px; overflow:hidden; border:1px solid #cfd9de; border-radius:14px;
      color:#0f1419; font-size:15px; line-height:20px; }
    :host([data-dark]) .article-card { border-color:#2f3336; color:#e7e9ea; }
    .article-card:hover { text-decoration:none; background:#8797a310; }
    .article-cover { position:relative; overflow:hidden; border-radius:13px 13px 8px 8px; }
    .article-cover img { display:block; width:100%; aspect-ratio:5/2; object-fit:cover; border-radius:inherit; }
    .article-badge { position:absolute; bottom:12px; inset-inline-start:12px; padding:1px 5px; border-radius:4px;
      font-size:11px; line-height:18px; font-weight:700; color:white; background:#000a; }
    .article-copy { display:grid; gap:4px; padding:10px 12px 12px; }
    .article-card .parent-text { font-size:16px; font-weight:700; }
    .article-preview { display:-webkit-box; -webkit-box-orient:vertical; -webkit-line-clamp:4; overflow:hidden; overflow-wrap:anywhere; }
    .post-summary ~ .parent-media { grid-column:1/-1; }
    .parent-media, .cp-rail { display:flex; align-items:center; min-width:0; gap:4px; }
    .cp-rail { flex:0 1 auto; }
    .media-count { font-size:13px; white-space:nowrap; }
    button { border:0; padding:0; font:inherit; cursor:pointer; }
    .cp-gallery-item { position:relative; z-index:1; display:grid; place-items:center; flex:0 1 84px; width:84px; min-width:0;
      aspect-ratio:1; border-radius:9px; overflow:hidden; background:#8797a322; }
    .cp-gallery-item:only-child { width:144px; flex-basis:144px; aspect-ratio:16/9; }
    .cp-gallery-item:nth-child(n+5) { display:none; }
    .cp-gallery-item img { position:absolute; inset:0; width:100%; height:100%; object-fit:cover; }
    .cp-gallery-item:hover img { filter:brightness(.88); }
    .play { position:relative; border-radius:50%; width:30px; height:30px; background:#000b; display:grid; place-items:center; }
    .play::before { content:""; border:6px solid transparent; border-inline-start:10px solid white; margin-inline-start:8px; }
    .cp-media-badge { position:absolute; bottom:4px; right:4px; padding:1px 4px; font:12px/16px system-ui; color:white; border-radius:4px; background:#000b; }
    .image-error { color:inherit; font-size:12px; }
    .cp-lightbox { position:fixed; inset:0; box-sizing:border-box; margin:0; width:100vw; height:100dvh; max-width:none;
      max-height:none; padding:16px; border:0; color:white; background:transparent; }
    .cp-lightbox[open] { display:grid; grid-template-rows:auto minmax(0,1fr) auto; gap:12px; }
    .cp-lightbox::backdrop { background:rgba(5,10,16,.94); }
    .cp-light-toolbar, .cp-light-nav { display:flex; align-items:center; gap:14px; }
    .cp-light-nav { justify-content:center; font-variant-numeric:tabular-nums; }
    .cp-light-toolbar a { color:white; }
    .cp-light-toolbar button { margin-inline-start:auto; }
    .cp-lightbox button { color:white; background:#fff2; font-size:20px; width:36px; height:36px; border-radius:50%; }
    .cp-lightbox button:disabled { opacity:.35; }
    .cp-lightbox button:hover:enabled { background:#fff4; }
    .cp-light-stage { display:flex; overflow:auto; overscroll-behavior:contain; }
    .cp-light-stage img { margin:auto; max-width:100%; max-height:100%; cursor:zoom-in; }
    .cp-light-stage.detail img { flex:none; min-width:100%; max-width:none; max-height:none; cursor:zoom-out; }
    .cp-light-stage span:not(:empty) { margin:auto; }
    video { width:100%; height:100%; }
    .video-error { align-self:center; text-align:center; }
  `;

  function add(parent, tag, cls, text) {
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text) el.textContent = text;
    parent.appendChild(el);
    return el;
  }

  function link(parent, cls, href, label) {
    const el = add(parent, 'a', cls, label);
    el.href = href;
    el.target = '_blank';
    el.rel = 'noopener noreferrer';
    return el;
  }

  function playVideo(tile, url) {
    const dialog = add(tile.closest('.cp-gallery'), 'dialog', 'cp-lightbox');
    dialog.setAttribute('aria-label', L('视频预览', 'Video preview'));
    const bar = add(dialog, 'div', 'cp-light-toolbar');
    link(bar, '', tile.href, L('在 X 上播放 ↗', 'Watch on X ↗'));
    const close = add(bar, 'button', '', '✕');
    close.setAttribute('data-close', '');
    close.setAttribute('aria-label', L('关闭', 'Close'));
    const player = add(dialog, 'video');
    player.controls = true;
    player.playsInline = true;
    player.autoplay = true;
    player.addEventListener('error', () => {
      player.hidden = true;
      link(dialog, 'video-error', tile.href, L('视频未能加载，在 X 上播放 ↗', 'Video unavailable. Watch on X ↗'));
    }, { once: true });
    close.addEventListener('click', e => { if (e.isTrusted === false) return; dialog.close(); }); // open shadow：合成 click 不关灯箱
    dialog.addEventListener('click', e => { if (e.target === dialog) dialog.close(); });
    dialog.addEventListener('close', () => {
      player.pause();
      player.removeAttribute('src');
      player.load();
      dialog.remove();
    }, { once: true });
    dialog.showModal();
    player.src = url;
  }

  function renderTile(rail, item, i, total, post) {
    const movie = item.type !== 'image';
    const tile = movie ? link(rail, 'cp-gallery-item is-video', post + '/video/' + (i + 1))
      : add(rail, 'button', 'cp-gallery-item');
    if (/^https:\/\/pbs\.twimg\.com\//i.test(item.url)) {
      const img = add(tile, 'img');
      img.loading = 'lazy';
      img.alt = item.alt || '';
      img.addEventListener('error', () => {
        img.hidden = true;
        if (movie) return;
        tile.classList.add('image-error');
        tile.setAttribute('aria-label', L('图片未能加载，查看原帖', 'Image unavailable. View post'));
        add(tile, 'span', '', L('查看原帖', 'View post'));
      }, { once: true });
      img.src = item.url;
    }
    if (movie) {
      tile.dataset.post = tile.href;
      add(tile, 'span', 'play');
      const time = item.type === 'gif' ? 'GIF' : R.formatMediaDuration(item.durationMs);
      if (time) add(tile, 'span', 'cp-media-badge', time);
      tile.setAttribute('aria-label', L('播放视频', 'Play video') + (time ? ' ' + time : ''));
      const url = C.videoSourceFor(item);
      if (url) tile.addEventListener('click', e => {
        if (e.isTrusted === false) return; // 合成 click 不开视频灯箱（同 ai-sprite gallery 口径）
        if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
        e.preventDefault();
        playVideo(tile, url);
      });
      return;
    }
    tile.type = 'button';
    tile.setAttribute('aria-label', L('查看大图', 'View image') + ' ' + (i + 1) + ' / ' + total);
    tile.addEventListener('click', e => {
      if (e.isTrusted === false) return; // 合成 click 不开大图/不跳原帖
      if (tile.classList.contains('image-error')) tile.closest('.parent').querySelector('.parent-link').click();
      else xp.showGalleryImage(tile);
    });
  }

  function renderArticle(shadow, parent, post) {
    const card = link(shadow, 'article-card parent-link', post);
    const item = parent.mediaItems[0];
    const cover = item && /^https:\/\/pbs\.twimg\.com\//i.test(item.url) && add(card, 'div', 'article-cover');
    const copy = add(card, 'div', 'article-copy');
    const title = add(copy, 'div', 'parent-text', cover ? parent.title : parent.text);
    title.dir = 'auto';
    if (parent.preview) add(copy, 'div', 'article-preview', parent.preview).dir = 'auto';
    if (!cover) return;
    const img = add(cover, 'img');
    img.alt = '';
    img.loading = 'lazy';
    add(cover, 'span', 'article-badge', L('【文章】', '[Article]'));
    img.addEventListener('error', () => {
      cover.remove();
      title.textContent = parent.text;
    }, { once:true });
    img.src = item.url;
  }

  function renderPost(shadow, parent, post, replyUrl) {
    const row = add(shadow, 'div', 'parent cp-gallery');
    row.dataset.post = post;
    // Separate anchors keep keyboard and modified clicks independent of the gallery.
    const reply = add(row, 'a', 'reply-link');
    reply.href = replyUrl;
    reply.title = L('查看并回复这条评论', 'View and reply to this comment');
    reply.setAttribute('aria-label', reply.title);
    const summary = parent.text && add(row, 'div', 'post-summary');
    if (summary) {
      summary.dir = 'auto';
      add(summary, 'span', 'parent-text', parent.text);
    }
    const original = link(summary || row, 'parent-link', post);
    original.title = L('查看原帖', 'View original post');
    original.setAttribute('aria-label', original.title);
    original.innerHTML = xp.view.TIP_POST_BADGE_HTML;
    const items = parent.mediaItems;
    if (items.length) {
      const media = add(row, 'div', 'parent-media');
      const rail = add(media, 'div', 'cp-rail');
      items.forEach((item, i) => renderTile(rail, item, i, items.length, post));
      if (items.length > 1) {
        const allPhotos = items.every(item => item.type === 'image');
        add(media, 'span', 'media-count', items.length + (allPhotos ? L(' 张', ' photos') : L(' 项', ' items')));
      }
    }
  }

  function applyTheme(node, dark) {
    if (node.hasAttribute('data-dark') === dark) return;
    if (dark) node.setAttribute('data-dark', '');
    else node.removeAttribute('data-dark');
  }

  function render(parent, dark, replyUrl) {
    const node = document.createElement('div');
    node.setAttribute('data-xam-ui', '1');
    node.setAttribute('data-xam-owned', '1'); // 删/加 mutation 不自激脏扫描（同作者卡）
    node.setAttribute('data-xam-notification-parent', parent.id);
    applyTheme(node, dark);
    const shadow = node.attachShadow({ mode:'open' });
    add(shadow, 'style', '', styles);
    const post = 'https://x.com/' + (parent.authorHandle || 'i') + '/status/' + parent.id;
    if (parent.isArticle) renderArticle(shadow, parent, post);
    else renderPost(shadow, parent, post, replyUrl);
    // Keep X's row navigation outside this surface. Native anchor defaults and
    // video controls must still work, including keyboard and modified clicks.
    for (const event of ['click','auxclick','pointerdown','mousedown','keydown','keyup']) {
      shadow.addEventListener(event, e => e.stopPropagation());
    }
    return node;
  }

  function replyAnchor(target, afterReply) {
    const card = target.tweetContainer;
    if (!card || target.isQuoted || !target.timeEl || !card.contains(target.timeEl)) return null;
    const actions = [...card.querySelectorAll('[role="group"]')].find(group => !C.isInsideQuotedCard(group, card));
    if (!target.isReply && !actions) return null;
    let last = null;
    for (const el of card.querySelectorAll('[data-testid="tweetText"], [lang], [data-testid="tweetPhoto"], [data-testid="videoPlayer"]')) {
      if (target.headerRow?.contains(el) || el.contains(target.headerRow) || C.isInsideQuotedCard(el, card)) continue;
      if (el.closest('[role="group"], form, [data-xam-ui]') || /^(?:回复|回覆|回復|Replying\s+to)\s*@/i.test(el.textContent.trim())) continue;
      if (!afterReply) return el;
      if (!last?.contains(el)) last = el;
    }
    // Keep the article outside the reply's text, photo grid and video player.
    if (last && actions) {
      while (last.parentElement !== card && !last.parentElement.contains(actions)) last = last.parentElement;
    }
    return last;
  }

  const inPosition = (row, anchor) => row.parent.isArticle ? anchor.nextSibling === row.node : row.node.nextSibling === anchor;

  const isArticle = post => post?.isArticle || post?.kind === 'article';
  const isPhoto = item => item?.type === 'image' && /^https:\/\/pbs\.twimg\.com\//i.test(item.url);

  function directParent(host, replyId) {
    const reply = host.metadata(replyId);
    const id = String(reply?.inReplyToStatusId || '');
    if (!/^\d+$/.test(id) || id === replyId || reply.isRetweet || reply.parentUnavailable ||
        C.restrictedPost(reply) || String(reply.id) !== replyId) return null;
    let source = host.metadata(id);
    if (C.restrictedPost(source) || source?.isRetweet) return null;
    const cached = !source?.mediaItems?.length || (isArticle(source) && !source.articlePreview) ? host.cachedPost?.(id) : null;
    if (cached && (String(cached.id) !== id || C.restrictedPost(cached) || cached.isRetweet)) return null;
    if (!source?.text && !source?.articleTitle && !source?.mediaItems?.length) source = cached || source;
    if (!source || C.restrictedPost(source) || source.isRetweet || String(source.id) !== id) return null;
    const author = source.authorHandle || cached?.authorHandle || '';
    const authorHandle = /^[a-z0-9_]{1,15}$/i.test(author) ? author : '';
    const article = isArticle(source) ? source : isArticle(cached) ? cached : null;
    // 第三十一轮 C：父帖文本封顶——摘要只显示 2 行钳制，但全文此前进
    // DOM 与每轮 scan 的 key JSON 序列化，长帖/畸形巨文本拖慢通知列表。
    const text = capG(String(source.title || source.text || '').replace(/https:\/\/t\.co\/\w+/g, '').trim(), 2000);
    if (article) {
      const saved = isArticle(cached) ? cached : null;
      const cover = article.mediaItems?.find?.(isPhoto) || saved?.mediaItems?.find?.(isPhoto);
      const title = capG(article.articleTitle || article.title || saved?.articleTitle || saved?.title || text, 300);
      const excerpt = article.articlePreview || saved?.articlePreview || saved?.articleExcerpt?.text ||
        (text.startsWith(title + ' — ') ? text.slice(title.length + 3) : text);
      const preview = excerpt === title ? '' : capG(excerpt, 650);
      if (!cover && !title && !preview) return null;
      const heading = L('【文章】' + title, ('[Article] ' + title).trim());
      return { id, authorHandle, isArticle:true, title, preview, text:heading, mediaItems:cover ? [cover] : [] };
    }
    // 媒体去重+封顶：重复项此前重复挂 tile（CSS 只露 4 个、灯箱却能翻
    // 到重复图），畸形巨数组逐项建 DOM/img；url/alt 长度同封。
    const seenMedia = new Set();
    const mediaItems = [];
    let mediaIdx = 0;
    for (const item of (Array.isArray(source.mediaItems) ? source.mediaItems : [])) {
      mediaIdx++;
      if (!(item?.type === 'video' || item?.type === 'gif' || isPhoto(item))) continue;
      const url = typeof item.url === 'string' ? item.url : '';
      if (url.length > 500) continue;
      const mkey = url ? item.type + '|' + url : item.type + '|#' + mediaIdx; // 无 url 视频不互吞
      if (seenMedia.has(mkey)) continue;
      seenMedia.add(mkey);
      mediaItems.push(typeof item.alt === 'string' && item.alt.length > 200 ? {...item, alt:item.alt.slice(0, 200)} : item);
      if (mediaItems.length >= 20) break;
    }
    return text || mediaItems.length ? { id, authorHandle, text, mediaItems } : null;
  }

  function create(host) {
    const rows = new Map();
    // Keep the original-post link visible when Chromium clamps the inline excerpt.
    const observer = typeof ResizeObserver === 'function' && new ResizeObserver(entries => {
      /* r54a 分相批量：全摘→全读→全写，一批至多一次重排 */
      const targets = [];
      for (const { target } of entries) { target.classList.remove('clipped'); targets.push(target); }
      const clipped = targets.map(target => {
        const link = target.querySelector('.parent-link');
        if (!link) return false;
        return link.getBoundingClientRect().bottom > target.getBoundingClientRect().bottom + 1;
      });
      targets.forEach((target, i) => target.classList.toggle('clipped', clipped[i]));
    });
    function remove(card) {
      const row = rows.get(card);
      if (!row) return;
      row.node.shadowRoot.querySelector('.cp-lightbox')?.close();
      if (observer && row.summary) observer.unobserve(row.summary);
      row.node.remove();
      rows.delete(card);
    }

    function resetFeed() {
      for (const card of rows.keys()) remove(card);
    }

    function syncTheme(dark) {
      for (const row of rows.values()) applyTheme(row.node, dark);
    }

    function scan(targets, _canWrite, _changedCells, opts) {
      const account = inNotifications() && host.activeAccount();
      if (!account) return resetFeed();
      const dark = host.isDark();
      const lang = host.lang();
      const keep = new Set();
      for (const target of targets || []) {
        const replyId = String(target.linkInfo?.id || '');
        const card = target.tweetContainer;
        if (!/^\d+$/.test(replyId) || keep.has(card)) continue;
        const parent = directParent(host, replyId);
        const anchor = parent && replyAnchor(target, parent.isArticle);
        if (!anchor) continue;
        keep.add(card);
        const replyUrl = target.linkInfo.url;
        const key = JSON.stringify([account, replyUrl, lang, parent,
          parent.mediaItems.map(item => C.videoSourceFor(item))]);
        const old = rows.get(card);
        if (old?.key === key && inPosition(old, anchor) && old.timeEl === target.timeEl) {
          applyTheme(old.node, dark);
          continue;
        }
        remove(card);
        const node = render(parent, dark, replyUrl);
        anchor.parentNode.insertBefore(node, parent.isArticle ? anchor.nextSibling : anchor);
        const summary = node.shadowRoot.querySelector('.post-summary');
        if (observer && summary) observer.observe(summary, { box:'border-box' });
        rows.set(card, { node, summary, account, key, replyId, parent, timeEl: target.timeEl, anchor });
      }
      // partial（宿主脏集子集）：只清理覆盖 article 内失效行与已脱离 DOM
      // 的行，子集外父帖卡不动——此前子集扫描删光其余卡，与作者卡同构
      // ping-pong（原版宿主传全量 targets 才可全删；同 notification-people
      // changedCells 口径）。全量扫描才全局清理。
      const partial = Boolean(opts && opts.partial);
      let covered = null;
      if (partial) {
        covered = new Set();
        for (const t of targets || []) if (t && t.tweetContainer) covered.add(t.tweetContainer);
        if (opts.covered) for (const art of opts.covered) if (art) covered.add(art);
      }
      for (const card of rows.keys()) {
        if (keep.has(card)) continue;
        if (covered && card.isConnected && !covered.has(card)) continue;
        remove(card);
      }
    }

    function parentForReply(id) {
      const account = inNotifications() && host.activeAccount();
      if (!account) return null;
      for (const [card, row] of rows) {
        if (row.replyId !== String(id) || row.account !== account || !inPosition(row, row.anchor) ||
            !card.contains(row.timeEl) || !card.contains(row.node) || !C.replyVisible(row.node)) continue;
        const link = row.timeEl.closest('a[href*="/status/"]');
        if (C.parseStatusHref(link?.getAttribute('href'))?.id !== row.replyId ||
            directParent(host, row.replyId)?.id !== row.parent.id) continue;
        const rect = row.node.getBoundingClientRect();
        if (rect.bottom <= 0 || rect.top >= window.innerHeight || rect.right <= 0 || rect.left >= window.innerWidth) continue;
        return row.parent;
      }
      return null;
    }

    return { scan, resetFeed, syncTheme, parentForReply };
  }

  (xp.feedTools ||= []).push(create);
})();
