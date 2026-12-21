/* 对齐 XGuru 0.1.30 src/store/notification-people/index.js：照搬为基线，命名空间 XP→XAM、品牌换 X助手、消息/缓存键 xam 前缀；与原版的偏离点见文件内注，勿整文件覆盖。 */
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
    :host { display:block; min-width:0; width:100%; contain:inline-size; position:relative; color:#0f1419;
      --muted:#536471; --bio:#394953; --edge:#cfd9de; --tile:#fff; --hover:#f7f9f9; --fade:#fff; --control:#fff; }
    :host([data-dark]) { color:#e7e9ea; --muted:#8b98a5; --bio:#b6bec6; --edge:#2f3336;
      --tile:#090a0b; --hover:#16181c; --fade:#000; --control:#2f3336; }
    .rail { display:flex; gap:8px; overflow-x:auto; overscroll-behavior-x:contain; scroll-snap-type:x mandatory;
      scrollbar-width:none; direction:ltr; user-select:none; padding-right:12px; scroll-padding-right:12px; }
    .rail.dragging { scroll-snap-type:none; cursor:grabbing; }
    /* A transient narrow viewport must not collapse the entire scroll range. */
    .card { --bio-height:34px; --footer-height:28px;
      position:relative; box-sizing:border-box; flex:0 0 150px; min-width:0; height:150px; scroll-snap-align:start;
      border:1px solid var(--edge); background:var(--tile); border-radius:14px; overflow:hidden; }
    .profile { display:flex; flex-direction:column; align-items:center; text-align:center; text-decoration:none; color:inherit;
      padding:8px 10px 0; height:100%; box-sizing:border-box; border-radius:inherit; }
    .card:last-child { scroll-snap-align:end; }
    .card:hover { background:var(--hover); }
    a:focus-visible, button:focus-visible { outline:2px solid #1d9bf0; outline-offset:-3px; }
    img { width:38px; height:38px; flex:none; object-fit:cover; border-radius:50%; margin-bottom:3px; }
    .name { display:flex; align-items:center; max-width:100%; gap:3px; font-size:15px; line-height:18px; font-weight:700; }
    .name span, .handle { min-width:0; max-width:100%; overflow:hidden; white-space:nowrap; text-overflow:ellipsis; }
    .verified { flex:none; display:flex; }
    .gold path:first-child { fill:#e5b22b; }
    .gold path:last-child { fill:#151515; }
    .gray path:first-child { fill:#829aab; }
    .handle { font-size:13px; line-height:16px; color:var(--muted); }
    .bio-slot { display:flex; align-items:center; justify-content:center; width:100%; flex:0 0 var(--bio-height); margin-top:auto; }
    .bio { display:-webkit-box; -webkit-box-orient:vertical; -webkit-line-clamp:2; overflow:hidden; overflow-wrap:anywhere; max-width:100%;
      font-size:13px; line-height:17px; color:var(--bio); }
    .bio.empty { color:var(--muted); }
    .followers { flex:0 0 var(--footer-height); padding-top:4px; box-sizing:border-box; white-space:nowrap;
      font-size:13px; line-height:17px; font-variant-numeric:tabular-nums; }
    .followers span { color:var(--muted); }
    .edge { position:absolute; inset-block:0; width:32px; pointer-events:none; display:grid; place-items:center; }
    .edge[hidden] { display:none; }
    .back { left:-28px; }
    .next { right:0; background:linear-gradient(to left,var(--fade),transparent); }
    button { cursor:pointer; display:grid; place-items:center; padding:0; width:28px; height:28px;
      border-radius:50%; border:1px solid var(--edge); background:var(--control); color:inherit; box-shadow:0 1px 5px #0002; }
    .edge button { pointer-events:auto; }
    button:not(.follow):hover { color:#1d9bf0; }
    .edge button::after { content:""; width:7px; height:7px; border:solid currentColor; border-width:2px 2px 0 0; }
    .back button::after { transform:translateX(2px) rotate(-135deg); }
    .next button::after { transform:translateX(-2px) rotate(45deg); }
    /* Replace just the bio on hover. Keep the count visible and hoverable. */
    .actions { position:absolute; inset:auto 0 var(--footer-height); display:flex; justify-content:center; align-items:center; gap:6px;
      height:var(--bio-height); background:var(--hover);
      opacity:0; transform:translateY(5px); pointer-events:none; }
    .actions button { background:var(--tile); box-shadow:none; }
    .actions .follow { width:auto; min-width:53px; padding:0 8px; border-radius:16px; border:0; color:var(--fade);
      background:#0f1419; font:700 13px/1 system-ui,sans-serif; }
    :host([data-dark]) .actions .follow { background:#eff3f4; }
    .actions .follow:hover { opacity:.85; }
    .actions .following { font-size:12px; }
    .actions:has(.long-label) { gap:4px; }
    .actions .long-label { font-size:11px; padding-inline:4px; white-space:nowrap; }
    .actions svg { width:16px; height:16px; }
    .card:is(:hover,:focus-within,:has([aria-expanded=true])) .actions { opacity:1; transform:none; }
    .card:is(:hover,:focus-within) .actions button { pointer-events:auto; }
    .rail:is(.dragging,.sliding) .actions { opacity:0; }
    .rail:is(.dragging,.sliding) .actions button { pointer-events:none; }
    .actions .follow:disabled { cursor:wait; opacity:.65; }
    ${spiritStyles}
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
      const profile = host.authorProfile(key);
      // X can render the 24px mini version in its list. Upgrade only the same image.
      const avatar = profile?.avatar === original.replace(/_mini(?=\.)/,'_normal') ? profile.avatar : original;
      people.set(key, { handle, avatar, original, name:profile?.name || '', verified:profile?.verified === true,
        badge:profile?.verifiedType, muting:profile?.muting, following:profile?.isFollowing, followsMe:profile?.followedBy,
        followers:Number.isSafeInteger(profile?.followers) && profile.followers>=0 ? profile.followers : null,
        bio:typeof profile?.bio === 'string' ? profile.bio.trim() : '' });
    }
    return [...people.values()];
  }

  function card(rail, person, open) {
    const tile = add(rail, 'div', 'card');
    tile.setAttribute('data-account',person.handle.toLowerCase());
    const link = add(tile, 'a', 'profile');
    link.href = 'https://x.com/' + person.handle;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    const img = add(link, 'img');
    img.alt = '';
    if (person.avatar !== person.original) {
      img.addEventListener('error', () => { img.src = person.original; }, {once:true});
    }
    img.src = person.avatar;
    const name = add(link, 'div', 'name');
    add(name, 'span', '', person.name || '@' + person.handle).dir = 'auto';
    if (person.verified || person.badge) {
      const color = person.badge === 'Business' ? ' gold' : person.badge === 'Government' ? ' gray' : '';
      add(name, 'span', 'verified' + color).innerHTML = ICONS.verified;
    }
    if (person.name) add(link, 'span', 'handle', '@' + person.handle);
    const bioSlot = add(link, 'div', 'bio-slot');
    add(bioSlot, 'span', person.bio ? 'bio' : 'bio empty', person.bio || L('暂无介绍','No bio yet')).dir = 'auto';
    const count = person.followers;
    const unit = L('粉丝', count === 1 ? 'follower' : 'followers');
    const followers = add(link, 'div', 'followers');
    add(followers, 'strong', '', fmtCount(count).replace(/\.0(?=\D$)/, ''));
    add(followers, 'span', '', ' ' + unit);
    if (count !== null) followers.title = count.toLocaleString('en-US') + ' ' + unit;
    const actions = add(tile,'div','actions');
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

  function profileSpirit(bar,button,following) {
    const rect=button.getBoundingClientRect();
    if(!rect.width || !rect.height || window.matchMedia('(prefers-reduced-motion: reduce)').matches)return;
    // A zero-size sibling follows the row when scrolling. Keep X's button
    // contents, accessible name and hit area intact.
    const layer=add(bar,'span');
    layer.setAttribute('data-xam-ui','1');
    layer.setAttribute('data-xam-profile-spirit','');
    layer.setAttribute('aria-hidden','true');
    layer.style.cssText='position:absolute;left:0;top:0;width:0;height:0;pointer-events:none;z-index:3';
    const below=rect.top<112;
    const origin=layer.getBoundingClientRect();
    layer.style.left=rect.left+rect.width/2-origin.left+'px';
    layer.style.top=(below?rect.bottom:rect.top)-origin.top+'px';
    const shadow=layer.attachShadow({mode:'open'});
    add(shadow,'style','',spiritStyles+`
      .follow-spirit { left:-29px; right:auto; top:${below?6:-59}px; width:58px; height:53px;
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

  function mount(list, people, dark, key, open) {
    const node = document.createElement('div');
    node.setAttribute('data-xam-ui','1');
    node.setAttribute('data-xam-notification-people','');
    if (dark) node.setAttribute('data-dark','');
    const shadow = node.attachShadow({mode:'open'});
    add(shadow, 'style', '', styles);
    const rail = add(shadow, 'div', 'rail');
    rail.setAttribute('role','group');
    rail.setAttribute('aria-label',L('相关账号','Accounts in this notification'));
    for (const person of people) card(rail, person, open);
    const hideControls = people.length > 1 ? enableScrolling(shadow, rail) : null;
    for (const event of ['click','auxclick','pointerdown','mousedown','keydown','keyup']) {
      shadow.addEventListener(event, e=>e.stopPropagation());
    }
    const display = list.style.display;
    list.parentNode.insertBefore(node, list);
    list.style.display = 'none';
    return { node, key, people, remove() {
      shadow.querySelector('dialog')?.close();
      hideControls?.();
      if (list.style.display === 'none') list.style.display = display || '';
      node.remove();
    }};
  }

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
    function scan() {
      if (!inNotifications()) return resetFeed();
      const account = host.activeAccount();
      if (!account) return resetFeed();
      if(owner!==account){resetFeed();owner=account;}
      const keep = new Set();
      const dark = host.isDark();
      for (const notification of document.querySelectorAll('[data-testid="notification"]')) {
        const list = notification.querySelector('ul, [role="list"]');
        // X uses the same actor list for likes, follows, reposts and new-post
        // alerts. The post author's header and the attachment are not actors.
        if (!list || list.closest('[data-testid="tweet"], [data-xam-ui]')) continue;
        const people = peopleFor(list,host);
        if (!people.length) continue;
        keep.add(list);
        const key = JSON.stringify([account,host.lang(),people]);
        const old = rows.get(list);
        if (old?.key === key && old.node.nextSibling === list) continue;
        const previousRail=old?.node.shadowRoot.querySelector('.rail');
        for(const p of people){
          const id=p.handle.toLowerCase(),override=overrides.get(id);
          if(!override)continue;
          if(p.following===override.previous)p.following=override.state;
          else overrides.delete(id);
        }
        const offset=previousRail?.scrollLeft;
        old?.remove();
        const row=mount(list,people,dark,key,(...args)=>open(list,account,...args));
        if(offset)row.node.shadowRoot.querySelector('.rail').scrollLeft=offset;
        rows.set(list,row);
      }
      for (const [list,row] of rows) {
        if (keep.has(list)) continue;
        row.remove();
        rows.delete(list);
      }
      syncTheme(dark);
    }
    return {scan,resetFeed,syncTheme};
  }
  (xp.feedTools ||= []).push(create);
  xp.feedTools.push(host=>native.profileFollow(host,profileSpirit));
})();
