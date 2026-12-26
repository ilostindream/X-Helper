/* 对齐 XGuru 0.1.30 src/pro/post-tracking/dialog.js：照搬为基线，命名空间 XP→XAM、品牌换 X助手、消息/缓存键 xam 前缀；与原版的偏离点见文件内注，勿整文件覆盖。 */
// Private Pro controls. Kept inside a shadow root so X cannot restyle the form.
(function(root) {
  'use strict';
  const xp=root.XAM ||= {};
  const capG = (s, n) => { const T = (typeof window !== 'undefined' ? window : globalThis).XAM && (typeof window !== 'undefined' ? window : globalThis).XAM.Text; if (T && T.capGraphemes) return T.capGraphemes(s, n); const str = String(s == null ? '' : s); return str.length <= n ? str : [...str].slice(0, n).join(''); }; // 第十六轮 A：封顶按字素簇，slice 劈 emoji/ZWJ 留 � // 偏离原版：封顶口径
  const fields=['views','likes','retweets','replies'];
  const chart='<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m2 18 7-8 5 4 8-10"/></svg>';
  const mailIcon='<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="5" width="20" height="14" rx="2"/><path d="m3 6 9 7 9-7"/></svg>';
  const stopIcon='<svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9.5" stroke="currentColor" stroke-width="1.8" fill="none"/><rect x="8" y="8" width="8" height="8" rx="1.5" fill="currentColor"/></svg>';
  const css=`
    :host{all:initial;overflow-wrap:anywhere;/* 第十六轮 A 文本 */--bg:white;--group:#f6f8fa;--input:white;--fg:#0f1419;--muted:#536471;--line:#d9e1e6;--blue:#1187d1;--warn:#c22842}
    :host(.dark){--bg:#101419;--group:#1a1e23;--input:#13171c;--fg:#f0f2f4;--muted:#9caab8;--line:#343a41;--blue:#1d9bf0;--warn:#ff8394;color-scheme:dark}
    *{box-sizing:border-box}
    dialog{background:var(--bg);color:var(--fg);border:1px solid var(--line);border-radius:22px;box-shadow:var(--xam-scroll-shadow,0 18px 68px #0005); /* 第三十三轮 B 滚动期降大阴影 */font:14px/1.4 -apple-system,BlinkMacSystemFont,"PingFang SC","Segoe UI",sans-serif}
    dialog{width:min(610px,96vw);max-width:96vw;max-height:94dvh;overflow:auto;scrollbar-gutter:stable;overscroll-behavior:contain;padding:20px 24px;margin:auto}
    dialog::backdrop{background:#0009;backdrop-filter:var(--xam-scroll-backdrop-off,blur(2px))} /* 第三十三轮 B 滚动期停毛玻璃 */
    header,footer,.preview,.channel,.hint,.steps,.steps span{display:flex;align-items:center;gap:10px}
    header{margin-bottom:13px}
    header svg{width:54px;height:44px;flex:none;overflow:visible}
    h2,h3,p{margin:0}h2{font-size:23px}sup{font:italic 800 13px/20px system-ui;color:#1d1704;background:#ffbf30;border-radius:14px;padding:0 9px}
    h3{font-size:17px;margin-top:15px}small,.muted,.steps{color:var(--muted);font-weight:400;font-size:13px}
    button,input{font:inherit;color:inherit}button{cursor:pointer;background:transparent;border:1px solid var(--line);padding:8px 18px;border-radius:22px;font-weight:650}
    :focus-visible{outline:2px solid var(--blue);outline-offset:2px}button:hover{background:#80808020}button:disabled{opacity:.55;cursor:default}
    .close{margin-left:auto;color:var(--muted);font-size:25px;line-height:1;padding:4px 7px;border:0}
    .preview,.box{border:1px solid var(--line);border-radius:13px;background:var(--group);overflow:hidden}
    .preview{--thumb:128px;min-height:calc(22px + var(--thumb) * 9 / 16);padding:10px;font-size:15px;gap:14px}
    .preview p{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;overflow-wrap:any}
    .preview small{display:block;margin-bottom:4px;overflow-wrap:anywhere}
    .preview>div{min-width:0}
    .preview .pt-thumb{width:var(--thumb);height:auto;aspect-ratio:16/9;order:-1}
    .preview .copy{flex:1}
    .ghost,input.ghost:disabled,.preview .ghost{
      display:block;background:linear-gradient(105deg,var(--line) 26%,var(--shine) 46%,var(--line) 66%);
      background-size:240% 100%;border:0;border-radius:6px;color:transparent;opacity:1;cursor:default
    }
    form{--shine:#edf2f6}
    :host(.dark) form{--shine:#495461}
    @media(prefers-reduced-motion:no-preference){
      .ghost{animation:tracking-shimmer 1.35s ease-in-out infinite;animation-play-state:var(--xam-scroll-anim,running)} /* 第三十三轮 B 滚动期暂停骨架微光，spinner 不在此列 */
      @keyframes tracking-shimmer{from{background-position:120% 0}to{background-position:-120% 0}}
    }
    .preview .copy .ghost{height:13px;width:92%;margin:7px 0}
    .preview .copy .ghost:first-child{width:38%;height:10px;margin-bottom:11px}
    .preview .copy .ghost:last-child{width:65%}
    .current .ghost{width:44px;height:15px;align-self:center}
    .current{min-height:1.4em}
    .channel input.ghost{border-radius:14px}
    .channel input.ghost:before{display:none}
    .box{--inset:14px;margin-top:9px}
    form{container-type:inline-size}
    .metrics{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;margin-top:12px}
    .metric{position:relative;text-align:center;font-variant-numeric:tabular-nums;background:var(--group);border:1px solid var(--line);border-radius:14px}
    .metric:has(.name input:checked){border-color:var(--blue);box-shadow:inset 0 0 0 1px var(--blue);background:#1d9bf016}
    .metric:has(.name:hover input:enabled){border-color:var(--blue)}
    .name{display:flex;flex-direction:column;align-items:center;padding:22px 0 8px;font-weight:600}
    .name:has(input:disabled){cursor:default}
    .art{position:relative;overflow:hidden;width:min(88px,68%);aspect-ratio:4/3;margin-bottom:3px;pointer-events:none}
    .art img{position:absolute;top:0;left:0;width:200%}
    .metric-views img,.metric-replies img{left:-100%}
    .metric-retweets img,.metric-replies img{top:-100%}
    .current{display:flex;align-items:baseline;justify-content:center;gap:4px;font-size:18px;font-weight:700}
    .current small,.goal{font-size:12px;color:var(--muted)}
    label,input[type=checkbox]{cursor:pointer}
    input[type=checkbox]{margin:0;width:18px;height:18px;accent-color:var(--blue);flex:none}
    .name input{position:absolute;top:9px;right:9px;appearance:none;display:grid;place-items:center;background:var(--input);border:1.5px solid #8392a1;border-radius:5px}
    .name input:checked{background:#0787ef;border-color:#0787ef}
    .name input:checked::after{content:"";width:5px;height:9px;border:solid white;border-width:0 2px 2px 0;transform:translateY(-1px) rotate(42deg)}
    .goal{display:block;margin:0 9px 10px}
    .goal small{color:#078253;margin-left:5px;font-size:inherit;font-weight:600}
    :host(.dark) .goal small{color:#4bddab}
    .metric:not(:has(:checked)) .goal small{display:none}
    input[type=text]{display:block;width:100%;min-width:0;height:32px;margin-top:4px;background:var(--input);border-radius:8px;border:1px solid #808b95;padding:0 4px;text-align:center;color:var(--fg);font-size:14px;font-variant-numeric:tabular-nums}
    input:disabled{opacity:.48;cursor:default}
    .channel+.channel{border-top:1px solid var(--line)}
    .channel{min-height:45px;flex-wrap:wrap;gap:9px;margin-inline:var(--inset);padding:6px 0;font-size:15px}
    .channel svg{width:19px;height:19px}
    .channel small{max-width:44%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .channel input{appearance:none;width:42px;border-radius:14px;height:24px;background:#79828c;margin-left:auto;padding:3px}
    .channel input:checked{background:#00b982}
    .channel input:before{content:"";display:block;background:white;border-radius:50%;width:18px;height:18px}
    .channel input:checked:before{transform:translateX(18px)}
    .mail-quota{display:flex;flex-wrap:wrap;gap:5px 20px;margin-inline:var(--inset);padding:0 0 10px 28px;font-size:13px;color:var(--muted);font-variant-numeric:tabular-nums}
    .mail-quota .ghost{display:inline-block;width:4.5em;height:12px;vertical-align:middle}
    .mail-quota span{white-space:nowrap}
    .mail-quota b{color:var(--fg);font-weight:600}
    .mail-quota .low,.mail-quota .low b{color:#a84b00}
    :host(.dark) .mail-quota .low,:host(.dark) .mail-quota .low b{color:#ffb15d}
    .mail-quota div{flex-basis:100%}
    .hint{padding:10px var(--inset);gap:12px;border-top:1px solid var(--line);background:#1d9bf010}
    .tab{flex:none;display:grid;place-items:center;width:42px;height:36px;border:2px solid var(--blue);border-radius:7px;background:var(--input);overflow:hidden}
    .tab:before{content:"";width:100%;height:8px;background:radial-gradient(circle at 5px 4px,white 1px,transparent 1.5px),radial-gradient(circle at 10px 4px,white 1px,transparent 1.5px),var(--blue)}
    .tab svg{width:16px;height:16px;margin:4px}
    .steps{margin-top:4px;gap:8px;flex-wrap:wrap}
    .steps span{gap:5px}
    .steps svg{flex:none;width:15px;height:15px}
    @container(max-width:470px){.box{--inset:10px}.steps{flex-direction:column;align-items:start;gap:3px}.steps>svg{display:none}.hint{gap:9px}}
    footer{justify-content:flex-end;margin-top:14px}
    .stop,.pending{display:inline-flex;align-items:center;gap:6px}
    .stop{margin-right:auto;color:var(--warn);border:0;padding-inline:2px}
    @media(prefers-reduced-motion:no-preference){
      .stop:enabled:is(:hover,:focus-visible) svg{animation:stopPulse .42s ease-out}
      @keyframes stopPulse{40%{transform:scale(1.15) rotate(-12deg)}75%{transform:scale(.96) rotate(4deg)}}
    }
    .primary{color:white;background:#138fe1;border-color:transparent;padding-inline:23px}.primary:hover{background:#107ec9}
    footer .primary{display:grid;place-items:center}
    footer .primary span{grid-area:1/1}
    .pending,footer .primary[aria-busy] span:first-child{visibility:hidden}
    footer button[aria-busy]{opacity:1;cursor:wait}
    .primary[aria-busy] .pending{visibility:visible}
    .stop[aria-busy] svg{display:none}
    .stop[aria-busy]:before,.pending:before{content:"";box-sizing:border-box;width:16px;height:16px;border:2px solid currentColor;border-right-color:transparent;border-radius:50%;animation:spin .75s linear infinite}
    .stop[aria-busy]:before{margin-inline:1px}
    @keyframes spin{to{transform:rotate(360deg)}}
    .notice{width:min(360px,92vw);text-align:center;padding:24px}
    .notice .close{position:absolute;top:10px;right:10px}
    .notice h2{font-size:18px}
    .notice p{color:var(--muted);margin:8px 0 20px;overflow-wrap:anywhere}
    .notice .mark{display:grid;place-items:center;margin:0 auto 12px;border-radius:50%;width:44px;height:44px;background:#ffb60026;color:#a35800;font:bold 26px system-ui}
    :host(.dark) .mark{color:#ffc14a}
    .notice.success{width:min(280px,92vw)}
    .notice.success .mark{color:#00ad79;background:#00ad7924}
    .notice.success::backdrop{background:transparent;backdrop-filter:none}
    @container(max-width:510px){.metrics{grid-template-columns:repeat(2,minmax(0,1fr))}.art{width:min(72px,60%)}.name{padding:14px 0 5px}}
    @media(max-width:450px){dialog{padding:14px}.preview{--thumb:92px}.channel small{max-width:33%}footer{gap:6px;flex-wrap:wrap}button,.primary{padding-inline:11px}}
    @media(max-height:700px){dialog{padding-block:12px}.preview{--thumb:90px}.art{width:68px}h3,footer{margin-top:9px}.channel{min-height:38px}}
  `;

  function suggested(n) {
    if (!Number.isSafeInteger(n)) return '';
    const unit=10**Math.floor(Math.log10(Math.max(1,n)));
    return (Math.floor(n/unit)+1)*unit;
  }
  function readNumber(text) {
    const s=text.trim();
    if(!/^(?:\d+|\d{1,3}(?:,\d{3})+)$/.test(s)) return null;
    const n=Number(s.replaceAll(',',''));
    return Number.isSafeInteger(n) && n>0 ? n : null;
  }
  function quotaInfo(quota) {
    const valid=p=>Number.isSafeInteger(p?.limit) && p.limit>0 && Number.isSafeInteger(p.remaining) &&
      p.remaining>=0 && p.remaining<=p.limit && Number.isFinite(Date.parse(p.resetsAt));
    if(!valid(quota?.daily) || !valid(quota?.monthly)) return null;
    const {daily,monthly}=quota;
    return {dailyLow:daily.remaining*10<daily.limit,monthlyLow:monthly.remaining*10<monthly.limit,
      resume:!monthly.remaining?monthly.resetsAt:!daily.remaining?daily.resetsAt:null};
  }
  function create(V,isDark,getPortal) {
    const {L,esc}=V;
    const labels=()=>({views:L('曝光量','Views'),likes:L('点赞数','Likes'),retweets:L('转发数','Reposts'),replies:L('评论数','Replies')});
    const mascot=()=>V.renderPeekSpirit('week');
    const alerts=xp.trackingNotice.create(getPortal,isDark);
    let active,notice;
    function mount(name) {
      const host=document.createElement('div');
      host.id='xam-tracking-'+name;
      host.classList.toggle('dark',isDark());
      const shadow=host.attachShadow({mode:'open'});
      shadow.innerHTML='<style>'+css+xp.trackingMedia.css+'</style>';
      document.body.appendChild(host);
      return shadow;
    }
    function notify(text,retry,{title=L('追踪提示','Tracking'),focus,success=false,actionLabel}={}) {
      notice?.close();
      const box=mount('notice');
      const dialog=document.createElement('dialog');
      notice=dialog;
      dialog.className=success?'notice success':'notice';
      dialog.setAttribute('aria-labelledby','notice-title');
      if(!success) {
        dialog.setAttribute('role','alertdialog');
        dialog.setAttribute('aria-describedby','notice-message');
      }
      const action=actionLabel || (retry?L('重试','Retry'):focus?L('返回设置','Back to settings'):L('知道了','Got it'));
      dialog.innerHTML=`<button class="close" aria-label="${L('关闭','Close')}">×</button>
        <span class="mark" aria-hidden="true">${success?'✓':'!'}</span>
        <h2 id="notice-title">${esc(title)}</h2>
        ${success?'':'<p id="notice-message">'+esc(text)+'</p><button class="primary" autofocus>'+esc(action)+'</button>'}`;
      dialog.querySelector('.close').onclick=()=>dialog.close();
      if(!success) dialog.querySelector('.primary').onclick=ev=>{if(ev.isTrusted===false) return; dialog.close();retry?.()}; // 合成 click 不重试
      const timer=success?setTimeout(()=>dialog.close(),1600):null;
      dialog.onclose=()=>{
        clearTimeout(timer);
        box.host.remove();
        if(notice===dialog){notice=null;focus?.focus()}
      };
      box.appendChild(dialog);
      dialog.showModal();
      return dialog;
    }
    function tabHint() {
      return `<aside class="hint" id="tracking-notification-hint">
        <span class="tab" aria-hidden="true">${V.ICONS.xLogo}</span>
        <div><strong>${L('两种通知都需要至少一个已登录的 X 标签页','Keep a signed-in X tab open for either notification method')}</strong>
          <div class="steps">
            <span><svg aria-hidden="true" viewBox="0 0 16 16"><circle cx="8" cy="8" r="8" fill="#da8a14"/><path d="M6 5v6m4-6v6" stroke="white" stroke-width="2" stroke-linecap="round"/></svg>${L('关闭所有 X 标签页后暂停检查','Closing all X tabs pauses checks')}</span>
            <svg aria-hidden="true" viewBox="0 0 16 16"><path d="M2 8h12m-5-5 5 5-5 5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>
            <span><svg aria-hidden="true" viewBox="0 0 16 16"><circle cx="8" cy="8" r="8" fill="#00ad79"/><path d="M6 4v8l6-4z" fill="white"/></svg>${L('重新打开后自动继续','Reopening X resumes checks')}</span>
          </div>
        </div>
      </aside>`;
    }
    function preview(node,post) {
      if(!post.unavailable && !post.authorHandle && !post.text && !post.articleTitle) {
        node.innerHTML='<span class="pt-thumb ghost"></span><div class="copy"><span class="ghost"></span><span class="ghost"></span><span class="ghost"></span></div>';
        return;
      }
      const ago=post.createdAt?' · '+V.fmtAgo(post.createdAt,Date.now()):'';
      const author=post.unavailable?L('暂时无法读取帖子','Post unavailable'):post.authorHandle?'@'+post.authorHandle+ago:'';
      node.innerHTML='<div class="copy"><small>'+esc(author)+'</small><p>'+esc(capG(post.articleTitle||post.articlePreview||post.text||'',160))+'</p></div>';
      const media=post.previewMedia || xp.trackingMedia.select(post);
      if(!post.observedCounts && !media) node.insertAdjacentHTML('afterbegin','<span class="pt-thumb ghost" aria-hidden="true"></span>');
      else xp.trackingMedia.mount(node,media,post.id);
    }
    function show({post,row,title,email,submit,cancel,ready,mailQuota}) {
      // 第十九轮 C：记下打开前焦点，成功通知链（设置窗关→成功窗开→
      // 自动关）结束后回焦触发钮，不掉 body。
      const returnFocus=document.activeElement&&document.activeElement!==document.body
        ?document.activeElement:null;
      notice?.close();
      active?.close();
      const box=mount('dialog');
      const dialog=document.createElement('dialog');
      active=dialog;
      dialog.setAttribute('aria-labelledby','tracking-title');
      let current={},renderedPost;
      const touched=new Set();
      const spirits=V.copilotIconUrl({iconPath:'src/pro/post-tracking/goal-spirits.webp'});
      const names=labels();
      const cards=fields.map(k=>`<div class="metric metric-${k}">
          <label class="name">
            <input type="checkbox" name="${k}">
            <span class="art" aria-hidden="true"><img src="${esc(spirits)}" alt="" draggable="false"></span>
            ${names[k]}
            <span class="current"><small>${L('当前','Current')}</small><span></span></span>
          </label>
          <label class="goal">${L('提醒目标','Goal')}<small hidden>${L('已达标','Met')}</small>
            <input type="text" name="${k}Target" inputmode="numeric" autocomplete="off"
              aria-label="${names[k]} ${L('提醒目标','goal')}">
          </label>
        </div>`).join('');
      const channel=(key,icon,label,info)=>`<label class="channel">${icon}${label}${info?'<small>'+esc(info)+'</small>':''}<input type="checkbox" role="switch" name="${key}"></label>`;
      dialog.innerHTML=`<form>
        <header>${mascot()}<h2 id="tracking-title">${esc(title)}</h2><sup>Pro</sup><button type="button" class="close" aria-label="${L('关闭','Close')}">×</button></header>
        <div class="preview"></div>
        <h3>${L('达标提醒','Goals')}</h3><p class="muted">${L('每项首次达到目标时，提醒一次','One alert the first time each goal is reached.')}</p>
        <div class="metrics">${cards}</div>
        <h3 id="tracking-notifications">${L('通知方式','Notifications')}　<small>${L('可多选','Select one or both')}</small></h3>
        <div class="box" role="group" aria-labelledby="tracking-notifications" aria-describedby="tracking-notification-hint">
          ${channel('plugin',V.ICONS.bell,L('插件通知','In X Helper'))}
          ${channel('mail',mailIcon,L('邮件通知','Email'),email.replace(/^(.).*@/,'$1***@'))}
          <div id="mail-quota" class="mail-quota" role="status"></div>
          ${tabHint()}
        </div>
        <footer>
        <button type="button" class="cancel">${L('取消','Cancel')}</button>
        <button type="submit" class="primary"><span></span><span class="pending">${L('保存中…','Saving…')}</span></button></footer>
      </form>`;
      box.appendChild(dialog);
      const form=dialog.querySelector('form');
      const input=name=>form.elements.namedItem(name);
      input('mail').setAttribute('aria-describedby','mail-quota');
      const quotaBox=form.querySelector('.mail-quota');
      function renderQuota(quota) {
        const info=quotaInfo(quota);
        if(!info) {
          if(ready) quotaBox.textContent=L('暂时无法查看剩余邮件额度','Email balance unavailable');
          else quotaBox.innerHTML=`<span>${L('今日剩余','Left today')} <i class="ghost"></i></span>
            <span>${L('本月剩余','Left this month')} <i class="ghost"></i></span>`;
          return;
        }
        const amount=(period,label,low)=>{
          const {remaining,limit}=period;
          return `<span class="${low?'low':''}">${label} <b>${remaining} / ${limit}</b>${L(' 封','')}</span>`;
        };
        quotaBox.innerHTML=amount(quota.daily,L('今日剩余','Left today'),info.dailyLow)+
          amount(quota.monthly,L('本月剩余','Left this month'),info.monthlyLow);
        quotaBox.title=L('同一会员的所有设备和 X 账号共享额度，按 UTC 零点重置',
          'Shared across your devices and X accounts. Resets at midnight UTC.');
        if(info.resume) {
          const time=new Date(info.resume).toLocaleString(L('zh-CN','en-US','ja-JP') /* 第二十轮 B：ja 此前回退 en-US 日期 */,{timeZone:V.getTimezone?.(),month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'}); // 0.1.31 dialog.js:275 按设置时区
          const note=document.createElement('div');
          note.className='low';
          note.textContent=L(`邮件额度已用完，${time} 恢复。插件通知不受影响`,
            `Email alerts resume ${time}. In-app alerts are unaffected.`);
          quotaBox.appendChild(note);
        }
      }
      const primary=form.querySelector('.primary');
      const stop=document.createElement('button');
      stop.type='button';
      stop.className='stop';
      stop.innerHTML=stopIcon+L('停止追踪','Stop tracking');
      const markMet=k=>{
        const goal=input(k+'Target');
        goal.parentElement.querySelector('small').hidden=!row?.done.includes(k) || readNumber(goal.value)!==row.targets[k];
      };
      function update(next) {
        ({post,row,title,ready}=next);
        renderQuota(next.mailQuota);
        form.setAttribute('aria-busy',String(!ready));
        form.querySelector('h2').textContent=title;
        if(renderedPost!==post) {
          preview(form.querySelector('.preview'),post);
          renderedPost=post;
        }
        current=post.observedCounts ?? row?.values ?? {};
        for(const k of fields) {
          const n=current[k], saved=row?.targets[k], box=input(k), goal=input(k+'Target');
          const count=box.parentElement.querySelector('.current');
          const unknown=n==null && !post.observedCounts;
          count.title=n??'';
          count.lastElementChild.classList.toggle('ghost',unknown);
          count.lastElementChild.textContent=unknown?'':n==null?'—':V.formatFeedViewCount(n);
          const loading=row===undefined || (unknown && saved==null);
          box.classList.toggle('ghost',loading);
          goal.classList.toggle('ghost',loading);
          goal.placeholder=loading?'':'—';
          if(!touched.has(k)) {
            box.checked=saved!=null || (row===null && n!=null && ['views','likes'].includes(k));
            goal.value=box.checked?(saved ?? suggested(n)).toLocaleString('en-US'):'';
          }
          box.disabled=loading || post.unavailable || (n==null && !box.checked);
          goal.disabled=box.disabled || !box.checked;
          markMet(k);
        }
        for(const k of ['plugin','mail']) {
          const toggle=input(k);
          toggle.classList.toggle('ghost',row===undefined);
          toggle.disabled=row===undefined || post.unavailable;
          if(!touched.has(k)) toggle.checked=row!==undefined && (row?.[k]??true);
        }
        if(row && !stop.isConnected) form.querySelector('footer').prepend(stop);
        if(!row) stop.remove();
        stop.disabled=primary.disabled=!ready;
        primary.firstElementChild.textContent=row?L('保存修改','Save changes'):L('开始追踪','Start tracking');
        if(post.unavailable) primary.remove();
      }
      for(const k of ['plugin','mail']) input(k).onchange=()=>touched.add(k);
      for(const k of fields) {
        const goal=input(k+'Target');
        goal.oninput=()=>{touched.add(k);markMet(k)};
        input(k).onchange=()=>{
          touched.add(k);
          goal.disabled=!input(k).checked;
          if(!goal.disabled){if(!goal.value) goal.value=suggested(current[k]);goal.select();}
        };
        goal.onfocus=()=>{touched.add(k);goal.value=goal.value.replaceAll(',','')};
        goal.onblur=()=>{const n=readNumber(goal.value);if(n) goal.value=n.toLocaleString('en-US')};
      }
      let busy=false;
      async function send(data,button) {
        if(busy || !ready) return;
        busy=true;
        const stop=data.action==='stop';
        button.setAttribute('aria-busy','true');
        const enabled=form.querySelectorAll('button:enabled,input:enabled');
        enabled.forEach(el=>{el.disabled=true});
        let error;
        try {
          error=await submit(data);
        } catch {
          error=L('请稍后重试。','Please try again later.');
        } finally {
          busy=false;
          button.removeAttribute('aria-busy');
          enabled.forEach(el=>{el.disabled=false});
        }
        if(active!==dialog || !dialog.open) return;
        if(error) return notify(error,null,{title:stop?L('未能停止追踪','Could not stop tracking'):L('未能保存追踪设置','Could not save tracking settings'),focus:button});
        dialog.close();
        const title=stop?L('已停止追踪','Tracking stopped'):row?L('追踪设置已保存','Tracking settings saved'):L('已开始追踪','Tracking started');
        notify('',null,{title,success:true,
          focus:returnFocus?.isConnected?returnFocus:null});
      }
      form.onsubmit=ev=>{
        ev.preventDefault();
        if(ev.isTrusted===false) return; // open shadow 页面可达：合成 submit 不保存追踪设置
        if(busy || !ready || post.unavailable) return;
        const targets={};
        for(const k of fields) {
          if(!input(k).checked) continue;
          const el=input(k+'Target'), n=readNumber(el.value);
          if(!n || (n!==row?.targets[k] && !(n>current[k]))) {
            return notify(L('请输入高于当前值的整数目标。','Enter a whole number above the current value.'),null,
              {title:L(`请调整${names[k]}目标`,`Check your ${names[k].toLowerCase()} goal`),focus:el});
          }
          targets[k]=n;
        }
        const plugin=input('plugin').checked, mail=input('mail').checked;
        if(!Object.keys(targets).length) return notify(L('请至少勾选一项指标。','Select at least one metric.'),null,
          {title:L('请选择追踪指标','Choose a metric'),focus:form.querySelector('.name input:enabled')});
        if(!(plugin||mail)) return notify(L('插件通知和邮件通知至少开启一种。','Turn on in-app or email notifications, or both.'),null,
          {title:L('请选择通知方式','Choose how to get notified'),focus:input('plugin')});
        send({action:'save',targets,plugin,mail},form.querySelector('.primary'));
      };
      stop.onclick=ev=>{if(ev.isTrusted===false) return; send({action:'stop'},stop)}; // 合成 click 不停追踪
      form.querySelector('.close').onclick=form.querySelector('.cancel').onclick=()=>{cancel();dialog.close()};
      dialog.oncancel=ev=>{if(busy) ev.preventDefault();else cancel()};
      dialog.onclose=()=>{
        box.querySelector('.pt-player[open]')?.close();box.host.remove();
        if(active===dialog) active=null;
        // 取消/Esc 关闭后原生回焦失效（host 已摘）时手动回焦触发钮；
        // 成功链由 notify 的 focus 接管，此处焦点在 notice 内不抢。
        if(returnFocus?.isConnected&&(!document.activeElement||document.activeElement===document.body)
          &&!notice?.open) returnFocus.focus({preventScroll:true});
      };
      const warnMail=()=>{
        if(ready && row?.mailFailed) notify(L('请检查邮箱，或改用插件通知。','Check your mailbox or use in-app notifications.'),null,
          {title:L('上次邮件未能送达','Last email could not be delivered'),focus:input('mail')});
      };
      update({post,row,title,ready,mailQuota});
      dialog.showModal();
      warnMail();
      return {
        update(next){if(active===dialog && dialog.open){update(next);warnMail()}},
        close(){dialog.close()}
      };
    }
    function clear() {notice?.close();active?.close();alerts.clear();}
    return {show,notify,reached:alerts.show,clear,dismiss:alerts.clear,labels,open:()=>!!active?.open};
  }
  const api={create,chart,fields,readNumber,suggested,quotaInfo};
  if(typeof module!=='undefined' && module.exports) module.exports=api;
  else xp.trackingDialog=api;
})(globalThis);
