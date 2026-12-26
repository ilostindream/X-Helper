/* 对齐 XGuru 0.1.36 src/store/notification-people/index.js（0.1.36 紧凑卡/单人内联/账号缎带/显示方式设置照搬；作者话题 xp.authorTopic 不跟、缺席即无话题签）：照搬为基线，命名空间 XP→XAM、品牌换 X助手、消息/缓存键 xam 前缀；与原版的偏离点见文件内注，勿整文件覆盖。 */
// Store build, free. Notification actor cards and profile follow feedback.
(() => {
  'use strict';
  const xp = window.XAM;
  const { L, ICONS, fmtCount } = xp.view;
  const native = xp.notificationActions;
  const spiritStyles = `
    .follow-spirit { position:absolute; right:6px; top:9px; width:46px; height:42px; pointer-events:none;
      transform-origin:50% 70%; filter:drop-shadow(0 2px 2px #0070c526); }
    .follow-spirit svg { width:100%; height:100%; overflow:visible; }
    .follow-spirit[data-pose=wave] { animation:spirit-jump 1.28s both; }
    .follow-spirit[data-pose=love] { animation:spirit-love 1.36s both; }
    @media (prefers-reduced-motion:reduce) { .follow-spirit { display:none; } }
    .paw { transform-origin:72px 49px; animation:wave-paw .31s .2s ease-in-out 3; }
    .tear { animation:tear .4s .26s ease-in 2 both; }
    .heart { transform-origin:center; transform-box:fill-box; animation:send-heart .8s .19s ease-out both; }
    .heart.small { animation-delay:.48s; }
    @keyframes spirit-jump {
      0% { opacity:0; transform:translate(var(--launch-x,-12px),var(--launch-y,73px)) scale(.18,.1); }
      6% { opacity:1; transform:translate(var(--launch-x,-12px),calc(var(--launch-y,73px) * .8)) scale(.68,.86) rotate(-14deg); }
      21% { transform:translate(-2px,-4px) scale(1.04) rotate(9deg); }
      30% { transform:translateY(2px) scale(1.08,.88); }
      43%,67% { transform:translateY(-1px) rotate(-6deg); }
      55%,82% { opacity:1; transform:none; }
      100% { opacity:0; transform:translateY(6px) scale(.55); }
    }
    @keyframes wave-paw { 0%,100% {transform:rotate(-15deg)} 50% {transform:rotate(27deg)} }
    @keyframes tear { from {opacity:0;transform:translateY(-3px)} 32%,65% {opacity:1} to {opacity:0;transform:translateY(13px)} }
    @keyframes spirit-love {
      0% { transform:scale(.3); opacity:0; }
      12%,78% { transform:none; opacity:1; }
      18%,48% { transform:translateY(-2px) rotate(-9deg) scale(1.06); }
      33% { transform:rotate(3deg) scale(.98); }
      100% { transform:translateY(5px) scale(.6); opacity:0; }
    }
    @keyframes send-heart {
      0% { opacity:0; transform:translate(0,0) scale(.1); }
      25% { opacity:1; transform:translate(-9px,-10px) scale(1.1) rotate(-12deg); }
      68% { opacity:1; transform:translate(-23px,-18px) scale(.95) rotate(8deg); }
      100% { opacity:0; transform:translate(-34px,-24px) scale(.48); }
    }
  `;
  const styles = `
    :host { display:block; min-width:0; width:100%; contain:inline-size; position:relative; color:#0f1419; overflow-wrap:anywhere; /* 第十六轮 A 文本：偏离原版样式根 */
      --muted:#536471; --edge:#cfd9de; --tile:#fff; --hover:#f7f9f9; --fade:#fff; --control:#fff; }
    :host([data-dark]) { color:#e7e9ea; --muted:#8b98a5; --edge:#2f3336;
      --tile:#090a0b; --hover:#16181c; --fade:#000; --control:#2f3336; }
    .rail { display:flex; gap:4px; overflow-x:auto; overscroll-behavior-x:contain; scroll-snap-type:x mandatory;
      scrollbar-width:none; direction:ltr; user-select:none; padding-right:12px; scroll-padding-right:12px; }
    .rail.dragging { scroll-snap-type:none; cursor:grabbing; }
    /* A transient narrow viewport must not collapse the entire scroll range. */
    .card {
      position:relative; box-sizing:border-box; flex:0 0 auto; min-width:150px; height:56px; scroll-snap-align:start;
      border:1px solid var(--edge); background:var(--tile); border-radius:14px; overflow:hidden; }
    .profile { display:grid; grid-template-columns:32px auto; grid-template-rows:18px 16px;
      align-content:center; align-items:center; column-gap:4px; row-gap:2px; text-decoration:none; color:inherit;
      padding:0 8px; height:100%; box-sizing:border-box; border-radius:inherit; }
    .card:only-child { min-width:146px; }
    .card:last-child { scroll-snap-align:end; }
    .card:hover { background:var(--hover); }
    a:focus-visible, button:focus-visible { outline:2px solid #1d9bf0; outline-offset:-3px; }
    img { width:32px; height:32px; grid-row:1 / 3; object-fit:cover; border-radius:50%; }
    .name { display:flex; align-items:center; width:0; min-width:100%; gap:3px; font-size:15px; line-height:18px; font-weight:700; }
    .name span { min-width:0; max-width:100%; overflow:hidden; white-space:nowrap; text-overflow:ellipsis; }
    .inline .stats .topic { order:-1; flex:none; padding:1px 4px; border-radius:6px; background:#e6efff; color:#254e89; font:600 10px/14px system-ui,sans-serif; }
    :host([data-dark]) .topic { background:#20344f; color:#c5ddff; }
    .card:not(.inline):has(.topic) .topic { max-width:52%; }
    .card:not(.inline):has(.topic):has(.account-ribbon) { --badge-space:0px; --content-top:18px; }
    .card:not(.inline):has(.topic):has(.account-ribbon) .profile { grid-template-rows:16px 15px; row-gap:1px; }
    .verified { flex:none; display:flex; }
    .gold path:first-child { fill:#e5b22b; }
    .gold path:last-child { fill:#151515; }
    .gray path:first-child { fill:#829aab; }
    .stats { display:flex; align-items:baseline; gap:4px; box-sizing:border-box; white-space:nowrap;
      font-size:11px; line-height:16px; font-variant-numeric:tabular-nums; }
    .stats[lang=zh] span { word-spacing:-0.25em; }
    .profile:has(.stats[lang=en]) { grid-template-columns:32px minmax(140px,auto); }
    button.account-ribbon { position:absolute; z-index:1; top:0; right:0; width:auto; height:14px; padding:0 5px;
      border:0; border-radius:0 0 0 6px; background:#fff0cc; color:#171717; box-shadow:none; cursor:help;
      font:400 10px/14px system-ui,sans-serif; white-space:nowrap; }
    button.risk-ribbon { background:#fcf1f5; font-size:11px; }
    .inline button.risk-ribbon { height:16px; line-height:16px; }
    .card:not(.inline):has(.risk-ribbon) { --content-top:12px; }
    .card:not(.inline) :is(.profile,.actions) { padding-top:var(--content-top,0px); }
    button.creator-ribbon { background:#f4e3bc; }
    .card:has(.creator-ribbon):not(.inline) .name { box-sizing:border-box; padding-right:var(--badge-space); }
    .card:has(.creator-ribbon):not(.inline) { --badge-space:54px; min-width:160px; }
    .card:has(.creator-ribbon):has(.stats[lang=en]):not(.inline) { --badge-space:148px; min-width:280px; }
    .card.inline { display:flex; align-items:center; flex-wrap:wrap; gap:6px; height:auto; min-height:32px;
      min-width:min(172px,100%); max-width:100%; border:0; border-radius:0; background:transparent; }
    .inline-slot { display:grid; max-width:100%; }
    .inline-slot > * { grid-area:1 / 1; }
    .inline .profile { display:flex; align-items:center; flex-wrap:wrap; gap:8px; height:auto; padding:0; }
    .inline .name { order:1; width:auto; min-width:0; font-size:13px; }
    .inline .stats { flex:1; justify-content:space-between; flex-direction:row-reverse; font-size:13px; gap:8px; }
    .inline .account-ribbon { position:relative; border-radius:8px; }
    .inline .actions { position:relative; inset:auto; justify-content:space-between; border-radius:8px; }
    .card.inline .follow-spirit { left:auto; right:5px; top:6px; width:26px; height:24px; }
    .inline:has(.follow-spirit) .account-ribbon { visibility:hidden; }
    .account-tip { position:fixed; inset:auto; margin:0; box-sizing:border-box; width:max-content; max-width:min(420px,calc(100vw - 16px));
      padding:8px 12px; border:1px solid var(--edge); border-radius:10px; background:var(--tile); color:inherit;
      box-shadow:0 3px 14px #0003; font:13px/1.5 system-ui,sans-serif; pointer-events:none; }
    .account-tip strong { display:block; margin-bottom:2px; }
    .account-tip[hidden] { display:none; } /* 第十轮 C：popover 不可用（Chromium 112/113）时走 hidden 降级 */
    .stats span { color:var(--muted); }
    .edge { position:absolute; inset-block:0; width:32px; pointer-events:none; display:grid; place-items:center; }
    .edge[hidden] { display:none; }
    .back { left:-28px; }
    .next { right:0; background:linear-gradient(to left,var(--fade),transparent); }
    button { cursor:pointer; display:grid; place-items:center; padding:0; width:28px; height:28px;
      border-radius:50%; border:1px solid var(--edge); background:var(--control); color:inherit; box-shadow:0 1px 5px #0002; }
    .edge button { pointer-events:auto; }
    button:not(.follow,.account-ribbon):hover { color:#1d9bf0; }
    .edge button::after { content:""; width:7px; height:7px; border:solid currentColor; border-width:2px 2px 0 0; }
    .back button::after { transform:translateX(2px) rotate(-135deg); }
    .next button::after { transform:translateX(-2px) rotate(45deg); }
    /* Replace both text rows with shortcuts while keeping the avatar accessible. */
    .actions { position:absolute; inset:0 0 0 42px; display:flex; justify-content:center; align-items:center; gap:4px;
      background:var(--hover);
      opacity:0; transform:translateY(5px); pointer-events:none; }
    .actions button { width:24px; height:24px; background:var(--tile); box-shadow:none; }
    .actions .follow { width:auto; min-width:44px; padding:0 6px; border-radius:16px; border:0; color:var(--fade);
      background:#0f1419; font:700 13px/1 system-ui,sans-serif; }
    :host([data-dark]) .actions .follow { background:#eff3f4; }
    .actions .follow:hover { opacity:.85; }
    .actions .following { font-size:12px; }
    .actions:has(.long-label) { gap:4px; }
    .actions .long-label { font-size:11px; padding-inline:4px; white-space:nowrap; }
    .actions svg { width:16px; height:16px; }
    .card:is(:hover,:has(:focus-visible)) .actions { opacity:1; transform:none; }
    .rail:not(.dragging,.sliding) .card:is(:hover,:has(:focus-visible)) :is(.name,.stats) { visibility:hidden; }
    .card:is(:hover,:has(:focus-visible)) .actions button { pointer-events:auto; }
    .rail:is(.dragging,.sliding) .actions { opacity:0; }
    .rail:is(.dragging,.sliding) .actions button { pointer-events:none; }
    .actions .follow:disabled { cursor:wait; opacity:.65; }
    ${spiritStyles}
    .card .follow-spirit { left:8px; right:auto; width:32px; height:30px; top:12px; --launch-x:0px; --launch-y:12px; }
    .card:has(.follow-spirit) img { opacity:0; }
    .account-menu { position:fixed; inset:auto; margin:0; padding:4px 0; border:none; border-radius:16px;
      width:min(264px,calc(100vw - 16px)); max-height:calc(100dvh - 24px); overflow-y:auto; overscroll-behavior:contain;
      color:#0f1419; background:#fff; box-shadow:0 0 15px #65778633,0 2px 5px #65778626; font:inherit; }
    .account-menu::backdrop { background:transparent; }
    :host([data-dark]) .account-menu { background:#161616; color:#e7e9ea; box-shadow:0 3px 18px #0008,0 0 0 1px #ffffff12; }
    .account-menu button { display:flex; align-items:center; gap:12px; padding:10px 16px; width:100%; height:auto;
      min-height:43px; box-sizing:border-box; border:0; border-radius:0; box-shadow:none; background:none;
      text-align:left; font:700 15px/1.3 system-ui,sans-serif; }
    .account-menu button:hover { color:inherit; background:#8899aa1a; }
    .account-menu svg { width:19px; height:19px; flex:none; }
    .account-menu span { overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
    .feedback { position:absolute; bottom:5px; left:50%; transform:translateX(-50%); border-radius:12px;
      color:white; background:#0878bf; padding:6px 10px; font-size:13px; text-align:center; pointer-events:none; z-index:2; }
    @media (prefers-reduced-motion:no-preference) { .actions { transition:opacity .15s ease,transform .15s ease; } }
  `;

  function add(parent, tag, cls, text) {
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text) el.textContent = text;
    parent.appendChild(el);
    return el;
  }

  // The count can include people X did not expose. Use only real profile links,
  // in X's order, and leave the original summary and time completely untouched.
  function peopleFor(list, host) {
    const people = new Map();
    for (const anchor of list.querySelectorAll('a[href]')) {
      const match = /^(?:https:\/\/(?:www\.)?(?:x|twitter)\.com)?\/([a-z0-9_]{1,15})\/?$/i.exec(anchor.getAttribute('href'));
      const img = anchor.querySelector('img');
      if (!img) continue;
      if (!match) return [];
      const handle = match[1], key = handle.toLowerCase();
      const original = img.getAttribute('src') || '';
      if (!/^https:\/\/(?:pbs\.twimg\.com\/profile_images|(?:abs|pbs)\.twimg\.com\/sticky\/default_profile_images)\//i.test(original)) return [];
      if (original.length > 500) return [];
      const profile = host.authorProfile(key);
      // X can render the 24px mini version in its list. Upgrade only the same image.
      const avatar = profile?.avatar === original.replace(/_mini(?=\.)/,'_normal') ? profile.avatar : original;
      // 同 handle 重复锚点保留首见（后见覆盖会让畸形列表尾项顶替头像/档案）
      if (people.has(key)) continue;
      people.set(key, { handle, avatar, original, name:String(profile?.name || '').slice(0, 80), verified:profile?.verified === true,
        badge:profile?.verifiedType, muting:profile?.muting, following:profile?.isFollowing, followsMe:profile?.followedBy,
        followingCount:Number.isSafeInteger(profile?.following) && profile.following>=0 ? profile.following : null,
        followers:Number.isSafeInteger(profile?.followers) && profile.followers>=0 ? profile.followers : null });
      if (people.size > 50) return []; // 长列表提前降级，不扫完整表
    }
    const result=[...people.values()];
    // 长列表降级：聚合通知暴露人数异常多时不挂数百张卡（每轮 scan 还要
    // JSON.stringify 全表作 key），返回空让 X 原生头像列表原样显示，
    // 不藏人、不卡列表。正常聚合远低于此。
    if (result.length > 50) return [];
    if (result.length===1) {
      const person=result[0];
      person.topic=String(xp.authorTopic?.(host.authorProfile(person.handle.toLowerCase()) || {handle:person.handle},host.lang()) || '').slice(0, 80);
    }
    return result;
  }

  // Read the notification summary after the actor list, never the attached post.
  function summaryAfter(list, notification) {
    for (let node = list; node && node !== notification; node = node.parentNode) {
      for (let sibling = node.nextSibling; sibling; sibling = sibling.nextSibling) {
        if (sibling.nodeType === 3 && !sibling.textContent.trim()) continue;
        if (!sibling.hasAttribute?.('data-xam-ui') && sibling.textContent?.trim()) return sibling;
      }
    }
    return null;
  }

  function isInteractionNotification(summary) {
    // 第三十一轮 C：分类补日语（此前 ja 界面通知全判非互动、缎带永不
    // 出现）与英文 replied to you；摘要封顶 500 字再匹配，畸形长文本
    // 不在每轮 scan 全文跑正则（动词在摘要前段，昵称上限远小于此）。
    const text = String(summary || '').slice(0, 500);
    if (/新[帖貼推]文?子?通知|new (?:post|tweet) notifications?|新しい(?:ポスト|投稿)の通知|新着(?:ポスト|投稿)/i.test(text)) return false;
    return /(?:关注|關注|跟隨|跟随|追蹤|喜欢|喜歡|点赞|點讚|赞|讚|转发|轉發|转帖|轉推|轉貼|转推|引用|回复|回覆|提及|提到)了?\s*(?:你|您)|(?:回复|回覆)\s*@|\b(?:followed you|(?:liked|reposted|retweeted|quoted|replied to) your|replied to you|mentioned you)\b|あなたをフォローしました|あなたの(?:ポスト|投稿)にいいねしました|あなたの(?:ポスト|投稿)を(?:リポスト|引用)しました|あなた(?:の(?:ポスト|投稿))?に返信しました|あなたをメンションしました/i.test(text);
  }

  function addAccountRibbon(tile, person) {
    const { followers, followingCount } = person;
    if (followers === null) return;
    const risk = xp.authorCardFormat.followBackLabel(followingCount, followers, L('zh','en','ja'));
    if (!risk && followers < 100_000) return;
    const ribbon = add(tile, 'button', risk ? 'account-ribbon risk-ribbon' : 'account-ribbon creator-ribbon',
      risk || L('大佬来了', 'Top creator', '大物登場'));
    ribbon.type = 'button';
    const tip = add(tile, 'div', 'account-tip');
    tip.id = 'ribbon-' + person.handle;
    // 第十轮 C：Popover API 要 Chromium 114+，manifest 下限是 112；
    // 112/113 上 showPopover/:popover-open 不存在（matches 还会抛
    // SyntaxError），且无 popover UA 隐藏样式提示会常显。可用才走
    // popover 顶层，不可用降级 hidden 开关（定位口径不变）。
    const canPopover = typeof tip.showPopover === 'function' && typeof tip.hidePopover === 'function';
    if (canPopover) tip.setAttribute('popover', 'manual');
    else tip.hidden = true;
    tip.setAttribute('role', 'tooltip');
    ribbon.setAttribute('aria-describedby', tip.id);
    add(tip, 'strong', '', risk ? L('粉丝数超过 1,000，且关注数 ≥ 粉丝数', 'More than 1,000 followers, and following ≥ followers', 'フォロワー1,000超、フォロー数 ≥ フォロワー数') : L('粉丝数 ≥ 10 万', 'Followers ≥ 100,000', 'フォロワー10万以上'));
    if (risk) add(tip, 'span', '', L('回关前，可以看看对方近期是否频繁求互关或发布推广内容',
      'Before following back, check recent posts for repeated follow requests or promotions',
      'フォローバック前に、最近の投稿で相互フォロー依頼や宣伝が多くないか確認を'));
    const rail = tile.parentNode;
    let shownAt = 0;
    // 渲染实证第三轮：键盘 Tab 到 rail 视口外的缎带时，浏览器先把卡滚入
    // 视口再 focus，show() 后紧跟的 scroll 事件立刻把 popover 关掉
    // （实测 focus 后 200ms 已关）；打开后 350ms 内的 scroll 视为这次
    // 焦点滚动不关，之后滚动仍照原版口径关。
    function hideOnScroll() { if (Date.now() - shownAt >= 350) hide(); }
    function tipOpen() { return canPopover ? tip.matches(':popover-open') : !tip.hidden; }
    function show() {
      // hover/focus 已开时 click 再调 showPopover 会抛 InvalidStateError
      if (!tipOpen()) { if (canPopover) tip.showPopover(); else tip.hidden = false; }
      shownAt = Date.now();
      window.addEventListener('scroll', hideOnScroll, { capture: true, passive: true });
      rail.addEventListener('scroll', hideOnScroll, { passive: true });
      window.addEventListener('resize', hide, { passive: true });
      const anchor = ribbon.getBoundingClientRect();
      const box = tip.getBoundingClientRect();
      tip.style.left = Math.max(8, Math.min(innerWidth - box.width - 8, anchor.left + (anchor.width - box.width) / 2)) + 'px';
      tip.style.top = (anchor.top >= box.height + 8 ? anchor.top - box.height - 4 : anchor.bottom + 4) + 'px';
    }
    function hide() {
      if (!tipOpen()) return;
      if (canPopover) tip.hidePopover(); else tip.hidden = true;
      window.removeEventListener('scroll', hideOnScroll, true);
      rail.removeEventListener('scroll', hideOnScroll);
      window.removeEventListener('resize', hide);
    }
    ribbon.addEventListener('pointerenter', show);
    ribbon.addEventListener('pointerleave', hide);
    ribbon.addEventListener('focus', show);
    ribbon.addEventListener('blur', hide);
    ribbon.addEventListener('click', show);
    ribbon.addEventListener('keydown', event => { if (event.key === 'Escape' && tipOpen()) { event.preventDefault(); event.stopPropagation(); hide(); } }); // Esc 分层：tooltip 开着才消费，焦点留在缎带钮
    return hide;
  }

  function card(rail, person, open, interaction, single) {
    const tile = add(rail, 'div', single ? 'card inline' : 'card');
    tile.setAttribute('data-account',person.handle.toLowerCase());
    const content = single ? add(tile, 'div', 'inline-slot') : tile;
    const link = add(content, 'a', 'profile');
    link.href = 'https://x.com/' + person.handle;
    link.setAttribute('aria-label', person.name || '@' + person.handle);
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    if (!single) {
      const img = add(link, 'img');
      img.alt = '';
      // 第十六轮 B：此前 avatar===original（常态）无 error 处理，
      // 已删账号头像 404 留破图；先回退原图，再挂换无图占位（tile 留名/数据）。
      img.addEventListener('error', () => {
        if (person.avatar !== person.original && img.src !== person.original) { img.src = person.original; return; }
        img.remove();
      });
      img.src = person.avatar;
    }
    if (!single) {
      const name = add(link, 'div', 'name');
      add(name, 'span', '', person.name).dir = 'auto';
      if (person.verified || person.badge) {
        const color = person.badge === 'Business' ? ' gold' : person.badge === 'Government' ? ' gray' : '';
        add(name, 'span', 'verified' + color).innerHTML = ICONS.verified;
      }
    }
    const stats = add(link, 'div', 'stats');
    stats.lang = L('zh', 'en', 'ja');
    function addStat(cls, count, label) {
      const stat = add(stats, 'div', cls);
      add(stat, 'strong', '', fmtCount(count).replace(/\.0(?=\D$)/, ''));
      add(stat, 'span', '', ' ' + label);
      if (count !== null) stat.title = count.toLocaleString('en-US') + ' ' + label;
    }
    addStat('followers', person.followers, L('粉丝', person.followers === 1 ? 'follower' : 'followers', 'フォロワー'));
    addStat('following-count', person.followingCount, L('关注', 'following', 'フォロー中'));
    if (single && person.topic) add(stats,'span','topic',person.topic).title=person.topic;
    const actions = add(content,'div','actions');
    function shortcut(action, label, text) {
      const button = add(actions, 'button', action, text);
      button.type = 'button';
      button.title = label;
      button.setAttribute('aria-label', label + ' @' + person.handle);
      button.addEventListener('click', e => {
        if (e.isTrusted && !rail.classList.contains('dragging')) open(person,action,button);
      });
      return button;
    }
    shortcut('more',L('更多','More')).innerHTML =
      '<svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><circle cx="4" cy="10" r="1.5"/><circle cx="10" cy="10" r="1.5"/><circle cx="16" cy="10" r="1.5"/></svg>';
    shortcut('message',L('私信','Message')).innerHTML =
      '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><path d="M3 13.5A7.5 7.5 0 1 1 6.5 17L2 18Z"/></svg>';
    const more=actions.querySelector('.more');
    more.setAttribute('aria-haspopup','dialog');
    more.setAttribute('aria-expanded','false');
    renderFollow(shortcut('follow','',''), person);
    if (interaction) return addAccountRibbon(tile, person);
  }

  function renderFollow(button,person) {
    const label = person.following==='requested' ? L('已请求','Requested') : person.following ?
      L('已关注','Following') : person.followsMe ? L('回关','Follow back') : L('关注','Follow');
    button.textContent=label;
    button.title=person.following===true ? L('取消关注','Unfollow') : label;
    button.setAttribute('aria-label',button.title+' @'+person.handle);
    button.className='follow'+(person.following?' following':'')+(label.length>8?' long-label':'');
    button.disabled=false;
  }

  const poses = {
    wave:`
      <path stroke="white" stroke-width="5" d="M33 34l6-3m17 3-6-3"/>
      <path stroke="white" stroke-width="3.5" d="M39 49q5-6 10 0"/>
      <path class="tear" fill="#bef4ff" d="M34 35q-10 12 0 12t0-12"/>
      <ellipse fill="#60c9ff" cx="24" cy="55" rx="9" ry="7"/>
      <g class="paw"><ellipse fill="#63d4ff" cx="73" cy="41" rx="10" ry="11"/>
        <path stroke="#1db3ff" stroke-width="3" d="M68 26q7-3 14 2"/></g>
    `,
    love:`
      <path stroke="white" stroke-width="4.5" d="M30 36q4-9 9 0m9 0q4-9 9 0M38 45q6 8 12 0"/>
      <ellipse fill="#65d6ff" cx="23" cy="53" rx="10" ry="8"/>
      <ellipse fill="#65d6ff" cx="64" cy="55" rx="9" ry="7"/>
      <path class="heart" fill="#ff3683" d="M19 38C8 25-6 43 19 57C44 43 30 25 19 38"/>
      <path class="heart small" fill="#ff8cbc" d="M21 45C14 37 5 48 21 57C37 48 28 37 21 45"/>
    `,
  };

  function followSpirit(container,following) {
    if(window.matchMedia('(prefers-reduced-motion: reduce)').matches)return;
    const pose=following?'love':'wave';
    const el=add(container,'span','follow-spirit');
    el.setAttribute('aria-hidden','true');
    el.dataset.pose=pose;
    el.innerHTML=`<svg viewBox="0 0 88 80" fill="none" stroke-linecap="round">
      <path fill="#1d9bf0" d="${xp.view.MINI_SPIRIT_OUTLINE}"/>
      <path stroke="#81dcff" stroke-width="3.5" d="M39 19q5-5 11-3"/>
      <path fill="#ffc32d" d="M15 9q1 10 10 11-9 1-10 11Q14 21 5 20q9-1 10-11"/>
      <path stroke="#ffabc5" stroke-width="5" d="M28 43h4m26 0h4"/>
      ${poses[pose]}
    </svg>`;
    const cleanup=e=>{if(e.target===el)(container.host||el).remove();};
    el.addEventListener('animationend',cleanup);
    el.addEventListener('animationcancel',cleanup);
  }

  function profileSpirit(bar,button,following,inHoverCard) {
    const rect=button.getBoundingClientRect();
    if(!rect.width || !rect.height || window.matchMedia('(prefers-reduced-motion: reduce)').matches)return;
    // A zero-size sibling follows the row when scrolling. Keep X's button
    // contents, accessible name and hit area intact.
    const layer=add(bar,'span');
    layer.setAttribute('data-xam-ui','1'); layer.setAttribute('data-xam-owned','1');
    layer.setAttribute('data-xam-profile-spirit','');
    layer.setAttribute('aria-hidden','true');
    layer.style.cssText='position:absolute;left:0;top:0;width:0;height:0;pointer-events:none;z-index:3';
    // The avatar card can clip overflow above its top edge.
    const below=rect.top<112 || (inHoverCard && rect.top-bar.getBoundingClientRect().top<62);
    const origin=layer.getBoundingClientRect();
    layer.style.left=rect.left+rect.width/2-origin.left+'px';
    layer.style.top=(below?rect.bottom:rect.top)-origin.top+'px';
    const shadow=layer.attachShadow({mode:'open'});
    const offset=below?(inHoverCard?12:6):-59;
    add(shadow,'style','',spiritStyles+`
      .follow-spirit { left:-29px; right:auto; top:${offset}px; width:58px; height:53px;
        --launch-x:0px; --launch-y:${below?-50:50}px; }
    `);
    followSpirit(shadow,following);
    return layer;
  }

  function notify(button,text) {
    const shadow=button.getRootNode();
    shadow.querySelector('.feedback')?.remove();
    const item=add(shadow,'div','feedback',text);
    item.setAttribute('role','status');
    setTimeout(()=>item.remove(),2300);
  }

  // Mouse users can start sliding without an always-visible arrow. Leave
  // touch, trackpad, keyboard navigation and ordinary link clicks native.
  function enableDrag(rail) {
    let start;
    rail.addEventListener('dragstart', e => e.preventDefault());
    rail.addEventListener('pointerdown', e => {
      if (e.pointerType !== 'mouse' || e.button !== 0 || rail.scrollWidth <= rail.clientWidth) return;
      start = {x:e.clientX, left:rail.scrollLeft};
    });
    rail.addEventListener('pointermove', e => {
      if (!start || !(e.buttons & 1)) return;
      const dx = start.x - e.clientX;
      if (!rail.hasPointerCapture(e.pointerId)) {
        if (Math.abs(dx) < 6) return;
        rail.setPointerCapture(e.pointerId);
        // Don't let focus pull the starting card back into view after a drag.
        rail.querySelector(':focus')?.blur();
        rail.classList.add('dragging');
      }
      rail.scrollLeft = start.left + dx;
    });
    const end = () => {
      start = null;
      rail.classList.remove('dragging');
    };
    for (const type of ['pointerup','pointercancel','lostpointercapture','pointerleave']) rail.addEventListener(type,end);
  }

  function enableScrolling(shadow, rail) {
    enableDrag(rail);
    function control(cls, step, label) {
      const edge = add(shadow, 'div', 'edge ' + cls);
      edge.hidden = true;
      const button = add(edge, 'button');
      button.type = 'button';
      button.setAttribute('aria-label',label);
      button.addEventListener('click', () => {
        const stride = rail.children[1].offsetLeft - rail.children[0].offsetLeft;
        rail.scrollBy({left:step * stride, behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'});
      });
      return edge;
    }
    const back = control('back', -1, L('上一个账号','Previous account'));
    const next = control('next', 1, L('下一个账号','Next account'));
    let hideTimer;
    function hideControls() {
      clearTimeout(hideTimer);
      rail.classList.remove('sliding');
      // 键盘 Tab 到边缘钮后 500ms 自动隐藏会把焦点打回 body：焦点在
      // 边缘钮内时不藏，失焦后下一次 scroll/计时再藏。
      const ae = shadow.activeElement;
      if (ae && (back.contains(ae) || next.contains(ae))) return;
      back.hidden = next.hidden = true;
    }
    rail.addEventListener('scroll', () => {
      clearTimeout(hideTimer);
      if (rail.scrollWidth <= rail.clientWidth) return hideControls();
      rail.classList.add('sliding');
      back.hidden = rail.scrollLeft <= 1;
      next.hidden = rail.scrollLeft + rail.clientWidth >= rail.scrollWidth - 1;
      hideTimer = setTimeout(hideControls, 500);
    }, {passive:true});
    return hideControls;
  }

  function mount(list, people, dark, key, interaction, summary, open) {
    const node = document.createElement('div');
    node.setAttribute('data-xam-ui','1'); node.setAttribute('data-xam-owned','1');
    node.setAttribute('data-xam-notification-people','');
    if (dark) node.setAttribute('data-dark','');
    const shadow = node.attachShadow({mode:'open'});
    add(shadow, 'style', '', styles);
    const rail = add(shadow, 'div', 'rail');
    rail.setAttribute('role','group');
    rail.setAttribute('aria-label',L('相关账号','Accounts in this notification'));
    const single = people.length === 1;
    const dismissTips = people.map(person => card(rail, person, open, interaction, single)).filter(Boolean);
    const hideControls = people.length > 1 ? enableScrolling(shadow, rail) : null;
    for (const event of ['click','auxclick','pointerdown','mousedown','keydown','keyup']) {
      shadow.addEventListener(event, e=>e.stopPropagation());
    }
    const display = list.style.display;
    if (single) {
      const after = summary || list;
      after.parentNode.insertBefore(node, after.nextSibling);
    } else {
      list.parentNode.insertBefore(node, list);
      list.style.display = 'none';
    }
    return { node, key, people, remove() {
      for (const dismiss of dismissTips) dismiss();
      shadow.querySelector('dialog')?.close();
      hideControls?.();
      if (!single && list.style.display === 'none') list.style.display = display || '';
      node.remove();
    }};
  }

  function renderSetting(settings) {
    const mode = settings.notificationPeopleStyle === 'native' ? 'native' : 'cards';
    const title = L('通知显示方式', 'Notification style', '通知の表示方法');
    function option(value, label, shapes) {
      const selected = mode === value;
      return `<button type="button" class="mode-card${selected ? ' on' : ''}" data-act="set-choice" data-v="${value}" aria-pressed="${selected}">
        <svg class="mode-svg" viewBox="0 0 132 56" aria-hidden="true">
          <rect class="ms-bg" x="1" y="1" width="130" height="54" rx="6"/>
          ${shapes}
        </svg>
        <span class="mode-name">${label}</span>
      </button>`;
    }
    const cards = [8, 68].map(x => `<g transform="translate(${x} 16)">
      <rect class="ms-card" width="56" height="24" rx="5"/><circle class="ms-hl-bar" cx="11" cy="12" r="6"/>
      <rect class="ms-g" x="21" y="7" width="22" height="3" rx="1.5"/><rect class="ms-g" x="21" y="14" width="28" height="3" rx="1.5"/>
    </g>`).join('');
    const avatars = [22, 46, 70].map(x => `<circle class="ms-hl-bar" cx="${x}" cy="19" r="9"/>`).join('') +
      '<rect class="ms-g" x="13" y="35" width="95" height="4" rx="2"/><rect class="ms-g" x="13" y="44" width="66" height="3" rx="1.5"/>';
    return `<div class="set-field"><div class="set-lbl">${title}</div>
      <div class="mode-grid" role="group" aria-label="${title}" data-set-choice="notificationPeopleStyle" data-val="${mode}">
        ${option('cards', L('账号卡片', 'Account cards', 'アカウントカード'), cards)}
        ${option('native', L('X 原生头像', 'X avatars', 'X標準アバター'), avatars)}
      </div></div>`;
  }
  xp.notificationPeople = {renderSetting};

  function create(host) {
    const rows = new Map();
    const overrides=new Map();
    let owner,stopFollow;
    const inNotifications = () => /^\/notifications(?:\/|$)/.test(location.pathname);
    native.claim(host);
    function open(list,account,person,action,button) {
      const {handle}=person;
      const key=handle.toLowerCase();
      const anchor=[...list.querySelectorAll('a[href]')].find(a=>
        a.pathname?.toLowerCase().replace(/\/$/,'')==='/'+key && a.origin===location.origin);
      const current=()=>inNotifications() && host.activeAccount()===account && button.isConnected &&
        anchor?.isConnected && list.contains(anchor) && anchor.pathname.toLowerCase().replace(/\/$/,'')==='/'+key;
      if(!current())return;
      const url='https://x.com/'+handle;
      if(action==='more')return native.menu(button,person,key=>open(list,account,person,key,button));
      if(action==='copy'){
        host.copy(url).then(ok=>{
          if(current())notify(button,ok?L('链接已复制','Link copied'):L('复制失败，请重试','Could not copy link'));
        });
        return;
      }
      if(action==='about'||action==='view'){
        window.open(url+(action==='about'?'/about':'/lists'),'_blank','noopener,noreferrer');
        return;
      }
      if(action==='follow'){
        if(stopFollow)return;
        if(person.following==='requested'){
          window.open(url,'_blank','noopener,noreferrer');
          return;
        }
        const tile=button.closest('.card');
        const wasFollowing=person.following===true;
        const wasFocused=button.getRootNode().activeElement===button;
        tile.querySelector('.follow-spirit')?.remove();
        button.disabled=true;
        button.textContent='…';
        stopFollow=native.follow(anchor,handle,wasFollowing,current,(state,pressed)=>{
          stopFollow=null;
          // Follow and follow-back share the same outcome. A request or a
          // pre-existing relationship is not a completed change.
          if(pressed && typeof state==='boolean' && state!==wasFollowing && current()){
            followSpirit(tile,state);
          }
          if(state===null){
            renderFollow(button,person);
            if(wasFocused && button.isConnected && !button.getRootNode().activeElement) button.focus({preventScroll:true});
            if(current())notify(button,L('请在个人主页确认关注状态','Check follow status on profile'));
            return;
          }
overrides.set(key,{state,previous:host.authorProfile(key)?.isFollowing});
          for(const row of rows.values()){
            const peer=row.people.find(p=>p.handle.toLowerCase()===key);
            if(!peer)continue;
            peer.following=state;
            renderFollow(row.node.shadowRoot.querySelector('[data-account="'+key+'"] .follow'),peer);
          }
          // 禁用期间焦点掉 body 且用户没 Tab 走（shadow 内无焦点）才回焦
          if(wasFocused && button.isConnected && !button.disabled
            && !button.getRootNode().activeElement) button.focus({preventScroll:true});
        });
        return;
      }
      native.openProfile(account,handle,action).catch(()=>false).then(opened=>{
        if(!opened && current())notify(button,L('无法打开新标签页，请重试','Could not open a new tab'));
      });
    }
    function resetFeed() {
      stopFollow?.();
      stopFollow=null;
      overrides.clear();
      for (const row of rows.values()) row.remove();
      rows.clear();
    }
    function syncTheme(dark) {
      for (const {node} of rows.values()) {
        if (node.hasAttribute('data-dark') === dark) continue;
        if (dark) node.setAttribute('data-dark','');
        else node.removeAttribute('data-dark');
      }
    }
    function scan(_targets, _canWrite, changedCells) {
      if (!inNotifications() || host.settings()?.notificationPeopleStyle === 'native') return resetFeed();
      const account = host.activeAccount();
      if (!account) return resetFeed();
      if(owner!==account){resetFeed();owner=account;changedCells=null;}
      const keep = new Set();
      const dark = host.isDark();
      const selector = '[data-testid="notification"]';
      const notifications = changedCells
        ? [...changedCells].filter(cell => cell.isConnected).flatMap(cell => [...cell.querySelectorAll(selector)])
        : document.querySelectorAll(selector);
      for (const notification of notifications) {
        const list = notification.querySelector('ul, [role="list"]');
        // X uses the same actor list for likes, follows, reposts and new-post
        // alerts. The post author's header and the attachment are not actors.
        if (!list || list.closest('[data-testid="tweet"], [data-xam-ui]')) continue;
        const people = peopleFor(list,host);
        if (!people.length) continue;
        keep.add(list);
        const summary = summaryAfter(list, notification);
        const interaction = isInteractionNotification(summary?.textContent.trim() || '');
        const key = JSON.stringify([account,host.lang(),interaction,people]);
        const old = rows.get(list);
        if (old?.key === key && (people.length === 1 ? old.node.previousSibling === (summary || list) : old.node.nextSibling === list)) continue;
        const previousRail=old?.node.shadowRoot.querySelector('.rail');
        for(const p of people){
          const id=p.handle.toLowerCase(),override=overrides.get(id);
          if(!override)continue;
          if(p.following===override.previous)p.following=override.state;
          else overrides.delete(id);
        }
        const offset=previousRail?.scrollLeft;
        // 重挂载保高：档案更新改 key 时删旧挂新，格高瞬时塌陷会让虚拟
        // 列表按旧高定位的下一格压上来（文字叠加）；新节点先撑旧高，
        // 下一帧再放开到自然高。
        const prevH=old?.node?.offsetHeight||0;
        old?.remove();
        const row=mount(list,people,dark,key,interaction,summary,(...args)=>open(list,account,...args));
        if(prevH&&row.node.offsetHeight&&row.node.offsetHeight<prevH){
          row.node.style.minHeight=prevH+'px';
          requestAnimationFrame(()=>{row.node.style.minHeight='';});
        }
        if(offset)row.node.shadowRoot.querySelector('.rail').scrollLeft=offset;
        rows.set(list,row);
      }
      for (const [list,row] of rows) {
        if (keep.has(list)) continue;
        if (changedCells && list.isConnected && !changedCells.has(list.closest('[data-testid="cellInnerDiv"]'))) continue;
        row.remove();
        rows.delete(list);
      }
      syncTheme(dark);
    }
    function settingsChanged(previous, next) {
      if (previous?.notificationPeopleStyle !== next?.notificationPeopleStyle) scan();
    }
    return {scan,resetFeed,syncTheme,settingsChanged};
  }
  (xp.feedTools ||= []).push(create);
  xp.feedTools.push(host=>native.profileFollow(host,profileSpirit));
})();
