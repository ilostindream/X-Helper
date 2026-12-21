/* 对齐 XGuru 0.1.31 src/store/xbti/view.js：照搬为基线，命名空间 XP→XAM、品牌换 X助手、消息/缓存键 xam 前缀；与原版的偏离点见文件内注，勿整文件覆盖。 */
(function(root) {
  'use strict';
  const x=root.XAM.xbti;
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  x.escape=esc;
  const goals=['followers','reach','sales','partners'];
  const names=en=>en?['Followers','Reach','Customers','Partnerships']:['精准涨粉','提升曝光','产品获客','商业合作'];
  function mini(p,en) {
    return `<img class="scene" src="${x.scene(p.typeId)}" alt=""><div class="line"><b>${esc(x.title(p,en))}</b>
      <div class="truncate">${x.labels(p,en).slice(0,3).map(esc).join(' · ')}</div></div>`;
  }
  function productList(products,en,selection) {
    const roles={自述:'Self-reported',发起人:'Initiator',开发者:'Developer',联合创始人:'Co-founder',维护者:'Maintainer',产品负责人:'Product lead',
      设计者:'Designer',团队成员:'Team member',代码贡献者:'Code contributor',文档贡献者:'Documentation contributor',
      翻译贡献者:'Translator',设计贡献者:'Design contributor',使用者:'User',推荐者:'Reviewer',其他:'Other',未知:'Unknown'};
    return (Array.isArray(products)?products:[]).slice(0,6).filter(p=>p&&typeof p==='object').map((p,i)=>{
      const name=esc(String(p.name??'').slice(0,60));
      let url;
      try { if (/^https:\/\/[a-z0-9.-]+\//i.test(p.url)) url=new URL(p.url); } catch { /* Keep the product name. */ }
      const link=url?`<a href="${esc(url.href)}" target="_blank" rel="noopener noreferrer"><b>${name}</b> <small aria-hidden="true">↗</small><small class="product-domain"> ${esc(url.hostname)}</small></a>`:`<b>${name}</b>`;
      const toggle=selection?`<button type="button" data-xb="product-${i}" role="checkbox" aria-checked="${selection.includes(i)}" aria-label="${name}">${selection.includes(i)?'✓':''}</button>`:'';
      const image=typeof p.logo==='string'&&p.logo.length<=60000&&/^data:image\/(?:png|jpeg|webp|x-icon);base64,[A-Za-z0-9+/]+=*$/.test(p.logo)?`<img alt="" src="${esc(p.logo)}">`:'';
      const icon=`<span class="product-logo" data-site="${esc(url?.href)}">${esc(Array.from(String(p.name??''))[0])}${image}</span>`;
      const manage=selection?`<button type="button" class="link" data-xb="manage-${i}">${en?'Edit':'编辑'}</button>`:'';
      const review=selection&&p.review?`<small>${en?'Check link':'请核对链接'} ${esc(p.publisher)}</small>`:'';
      return `<div class="product row">${toggle}${icon}<div style="flex:1;min-width:0">${link}<small>${(Array.isArray(p.roles)?p.roles:[]).slice(0,6).map(v=>esc(en?roles[v] || 'Other':String(v).slice(0,40))).join(' / ')}</small>${review}</div>${manage}</div>`;
    }).join('');
  }
  const base=`
    .xb{--ink:#112139;--sub:#56667c;--pale:#eff7ff;--paper:#fff;--edge:#e1e9f1;--link:#0071bf;
      color:var(--ink);font:15px/1.48 -apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft Yahei",sans-serif;letter-spacing:normal}
    .xb.night{--ink:#eff5ff;--sub:#b3c2d3;--paper:#15202b;--edge:#324457;--pale:#1e3349;--link:#65bdff;color-scheme:dark}
    .xb *{box-sizing:border-box}.xb img{display:block}.xb b{font-weight:720}
    .xb button{appearance:none;cursor:pointer;background:none;border:0;color:inherit;font:inherit;line-height:1.35;padding:6px;min-width:0}
    .xb button:hover{filter:brightness(.95);color:var(--link)}.xb button:disabled{opacity:.5;cursor:default}
    .xb button:focus-visible,.xb input:focus-visible,.xb textarea:focus-visible{outline:3px solid #39a8fb;outline-offset:2px}
    .xb .row,.xb .entry{display:flex;align-items:center;gap:9px}
    .xb .spread{justify-content:space-between}.xb .scene{width:50px;height:50px;object-fit:cover;object-position:right;border-radius:14px}
    .xb .entry{width:100%;text-align:left;padding:8px;background:var(--pale);border-radius:14px;font-size:14px}
    .xb .line{flex:1;min-width:0}.xb small{font-size:12px;color:var(--sub)}.xb .line small{margin-left:6px;font-weight:700;color:var(--link)}
    .xb .truncate{font-size:12px;color:var(--sub);white-space:nowrap;text-overflow:ellipsis;overflow:hidden;margin-top:3px}
    .xb .action{display:block;background:#139ef4;color:white;font-weight:720;font-size:16px;width:100%;border-radius:99px;padding:13px;position:relative}
    .xb .action:hover{background:#008add;color:white}.xb .soft{background:var(--pale);color:var(--link);font-weight:630;border-radius:99px;padding:10px 14px}
    .xb .link{color:var(--link);font-weight:600;padding:5px 0;font-size:14px}
    .xb .art{display:block;width:100%;aspect-ratio:1.6;overflow:hidden;background:var(--pale);border-radius:16px}
    .xb canvas{width:100%;height:auto;display:block}.xb .hint{font-size:13px;line-height:1.5;color:var(--sub);margin:8px 0}
    .xb .feedback{display:flex;align-items:center;gap:12px;text-align:left;margin:16px 0;padding:12px 16px;border-radius:16px;line-height:1.45;font-size:14px;overflow-wrap:anywhere;color:var(--link);background:var(--pale)}
    .xb .feedback.error{color:#b42332;background:#fff1f2}.xb.night .feedback.error{color:#ff99a3;background:#401f2b}
    .xb .feedback.success{color:#00694a;background:#e7f8ef}.xb.night .feedback.success{color:#76e4b7;background:#123a34}
    .xb .feedback i{flex:none;display:grid;place-items:center;width:28px;height:28px;border-radius:50%;font:700 18px/1 system-ui;background:color-mix(in srgb,currentColor 12%,transparent)}
    .xb .feedback b{display:block;font-size:15px}.xb .feedback b+span{display:block;margin-top:2px;color:var(--ink)}
    .xb .feedback:focus-visible{outline:2px solid currentColor;outline-offset:2px}
    .xb .hint:empty{display:none}.xb .soft{flex:none;white-space:nowrap}.xb .row>.action{flex:1}
    .xb .box>.action,.xb [data-xb="topics"]{margin-top:14px}.xb [data-xb="download"].soft{padding:13px 18px}
    .xb .product-logo{position:relative;display:grid;place-items:center;flex:0 0 36px;height:36px;background:#e5f3ff;color:#0067ad;font-size:17px;font-weight:750;border-radius:9px;overflow:hidden}
    .xb .product-logo img{position:absolute;inset:0;width:100%;height:100%;object-fit:contain;background:#fff}
    .xb .product-form{display:grid;gap:10px;margin:12px 0;text-align:left}.xb .product-form input{width:100%;min-width:0}
    .xb .product{font-size:14px;overflow-wrap:anywhere;padding:6px 0;text-align:left}
    .xb .product a,.xb .product a small{color:var(--link);text-decoration:none}
    .xb .product .product-domain{display:none}
    .xb .product a:is(:hover,:focus-visible) .product-domain{display:inline}
    .xb .product a:hover b{text-decoration:underline}.xb .product div>small{display:block}
    .xb .product [role=checkbox]{width:20px;height:20px;flex:none;border:1px solid var(--sub);border-radius:6px;padding:0}
    .xb .product [aria-checked=true]{background:#0071bf;color:white;border-color:transparent}
    .xb .products{margin-top:6px;max-height:210px;overflow:auto;overscroll-behavior:contain}.xb .products .product+.product{border-top:1px solid var(--edge)}
    .xb .card-actions{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:12px 0 16px}
    .xb .card-actions button{display:flex;align-items:center;justify-content:center;gap:6px;font-size:14px;padding:9px 4px;border-radius:99px;color:var(--link);background:var(--pale);font-weight:650}
    .xb .card-actions button:hover{filter:brightness(.94)}
    .xb .danger{color:#da4343}.xb.night .danger{color:#ff958e}.xb .badge{position:absolute;right:0;top:-17px;font-size:14px;border-radius:18px;border:2px solid var(--paper);background:#ffcf52;color:#6f3900;padding:3px 11px}
    .xb .border{border-top:1px solid var(--edge);margin-top:10px;padding-top:11px}.xb .close{font-size:24px;color:var(--sub);line-height:1}
    .xb .chips{display:flex;flex-wrap:wrap;gap:7px;margin:8px 0}.xb .chip{border-radius:30px;padding:6px 11px;font-size:14px;background:#e3f3ff;color:#0069b6;font-weight:620}
    .xb .chip:nth-child(3n+2){background:#efe7ff;color:#6c32b4}.xb .chip:nth-child(3n){background:#dff8ee;color:#007250}
    .xb input,.xb textarea{width:100%;border:1px solid var(--edge);background:var(--paper);border-radius:12px;font:inherit;color:inherit;padding:10px;margin-top:8px}
  `;
  const modalCss=`
    :host{all:initial;position:fixed;inset:0;z-index:2147483646}
    .veil{position:fixed;inset:0;display:grid;place-items:center;background:#0b172558;backdrop-filter:blur(4px);padding:12px}
    .box{background:var(--paper);width:min(534px,calc(100vw - 24px));max-height:calc(100dvh - 24px);border-radius:25px;padding:20px 30px 23px;overflow:auto;box-shadow:0 20px 80px #00112536}
    .xb header img{width:32px;height:32px}.xb header b{font-size:18px}.xb header small{font-size:15px}
    .xb .share-actions{margin-top:14px}
    .xb .share-actions button{display:inline-flex;align-items:center;justify-content:center;gap:7px;white-space:nowrap}
    .xb .share-actions svg{flex:none}
    @media(max-width:370px){.xb .share-actions button{padding-inline:8px;font-size:14px}}
    .xb .dots{font-size:12px;letter-spacing:2px;color:#149cfc}.xb .center{text-align:center}
    .xb .hero{justify-content:center;margin:26px 0 22px;gap:0}.hero .spirit{width:22%;aspect-ratio:1;background:url("${x.asset('icons/draft-spirits.png')}") no-repeat left center/200% auto}
    .hero .spirit:last-child{background-position:right center}
    .hero .photo{width:27%;aspect-ratio:1;border-radius:50%;object-fit:cover;box-shadow:0 2px 16px #0b376524;border:4px solid white;flex-shrink:0}
    .xb h2{font-size:25px;line-height:1.3;margin:9px 0;overflow-wrap:anywhere}.xb h3{font-size:16px;margin:0}
    .xb .heroText{color:var(--sub);margin:11px 0 29px;font-size:17px}.xb .later{margin-top:9px;color:var(--sub)}
    .xb .type{font-size:26px;line-height:1.2;margin:5px 0;font-weight:800;color:var(--link)}
    .xb .result{margin:14px 0;gap:16px}.xb .result img{width:113px;height:113px;object-fit:cover;object-position:right;border-radius:22px}
    .xb .result .hint{margin:3px 0;overflow-wrap:anywhere;display:-webkit-box;-webkit-line-clamp:4;-webkit-box-orient:vertical;overflow:hidden}
    .xb .goals{margin:10px 0 15px;display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px}
    .xb .goal{border:1.5px solid var(--edge);border-radius:14px;padding:0 0 7px;overflow:hidden;font-size:13px;font-weight:650;position:relative}
    .xb .goal i{display:block;width:100%;aspect-ratio:4/3;background:url("${x.asset('src/store/xbti/goals.webp')}") no-repeat;background-size:200% 200%;margin-bottom:5px}
    .xb .goal[aria-pressed=true]{border-color:#119bf8;box-shadow:0 0 0 1px #119bf8;color:var(--link);background:var(--pale)}
    .xb .goal[aria-pressed=true]:after{content:'✓';color:white;background:#149ff9;position:absolute;right:4px;top:4px;border-radius:50%;width:19px;line-height:19px}
    .xb .picker{display:flex;flex-wrap:wrap;gap:4px;max-height:147px;overflow:auto;margin:7px 0}
    .xb .picker button{background:var(--pale);font-size:13px;padding:6px 10px;border-radius:17px}
    .xb .spinner{width:110px;height:110px;object-fit:contain;margin:27px auto 16px;animation:float 1.6s ease-in-out infinite alternate}
    .xb .bar{height:6px;background:var(--pale);border-radius:99px;margin:20px 0;overflow:hidden}
    .xb .bar i{display:block;width:55%;height:100%;background:#159ffc;border-radius:99px;animation:look 1.5s ease-in-out infinite alternate}
    @keyframes look{to{transform:translateX(85%)}}@keyframes float{to{transform:translateY(-9px) rotate(-6deg)}}
    @media(prefers-reduced-motion:reduce){.xb .spinner,.xb .bar i{animation:none}}
    @media(max-width:470px){.xb .box{padding:14px 17px}.xb .goals{grid-template-columns:repeat(2,1fr)}.xb .goal i{margin:auto;width:86px}.xb .result img{width:82px;height:82px}.xb h2{font-size:21px}}
  `;

  function ui(s,api) {
    const en=api.lang()==='en', L=(zh,eng)=>en?eng:zh;
    const p=s.profile, skin='xb'+(api.isDark()?' night':'');
    const action=(cmd,text,cls='',disabled=false)=>`<button type="button" class="${cls}" data-xb="${cmd}"${disabled?' disabled':''}>${text}</button>`;
    const step=s.step?`<small>${L('第 4 步','Step 4')}</small><span class="dots">●●●●</span>`:'';
    const name=api.profile(s.owner)?.name || api.current().acct?.displayName || s.owner;
    const pic=file=>x.asset('icons/'+file+'.png');
    const brand=`<img src="${pic('icon128')}" alt=""><b>${L('X助手','X Helper')}</b>`;
    const later=action('close',L('稍后再说','Maybe later'),'later');
    function feedback(tone,title,detail='') {
      const icon=tone==='success'?'✓':tone==='error'?'!':'i';
      return `<div class="feedback ${tone}" role="${tone==='error'?'alert':'status'}" tabindex="-1"><i aria-hidden="true">${icon}</i>
        <div><b>${esc(title)}</b>${detail?`<span>${esc(detail)}</span>`:''}</div></div>`;
    }
    const hint=s.notice?feedback(s.tone || 'info',s.notice):'';
    const me=`<div class="hero row"><i class="spirit" aria-hidden="true"></i><img class="photo" referrerpolicy="no-referrer" alt="${esc(name)}"><i class="spirit" aria-hidden="true"></i></div>`;
    const label=t=>en?s.catalogEn[s.catalog.indexOf(t)]||t:t;
    const products=s.screen==='edit'&&s.items?s.items:p?.products||[];
    const picked=products.filter((_,i)=>!p.productIds || p.productIds.includes(i));
    function picker() {
      const q=(s.query || '').trim().toLowerCase();
      return s.catalog.map((t,i)=>s.tags.includes(t) || !label(t).toLowerCase().includes(q)?'':
        action('add-'+i,esc(label(t)),'',s.tags.length>=5)).join('') || L('没有匹配的标签','No matching tags');
    }
    function productForm(){
      const f=s.form;
      return `<div class="product-form"><h3>${L('编辑产品','Edit product')}</h3>
        <label>${L('产品名称','Product name')}<input data-field="name" maxlength="60" value="${esc(f.name)}"></label>
        <label>${L('官网或应用商店链接','Website or store URL')}<input data-field="url" type="url" maxlength="450" placeholder="https://" value="${esc(f.url)}"></label>
        <label>${L('自选图标','Custom icon')}<input type="file" accept="image/png,image/jpeg,image/webp"></label>
        ${/^data:image\/(?:png|jpeg|webp);base64,/.test(f.custom||'')?`<div class="row"><img width="40" height="40" alt="" src="${esc(f.custom)}">${action('autoicon',L('改用网站图标','Use website icon'),'link')}</div>`:''}
        <div class="row spread">${action('cancelitem',L('取消','Cancel'),'link')}${f.i>0?action('upitem',L('上移','Move up'),'link'):''}
        ${f.i>=0?action('delitem',L('移除','Remove'),'link'):''}</div>
        ${hint}${action('applyitem',L('完成','Done'),'action')}</div>`;
    }
    function edit() {
      if(s.form) return productForm();
      return `<div class="result row"><img src="${x.scene(p.typeId)}" alt=""><div><small>${L('你的 XBTI 创作类型','Your XBTI type')}</small>
        <div class="type">${esc(x.title(p,en))}</div><div class="hint">${esc(p.summary)}</div></div></div>
        ${p.sparse?`<div class="hint">${L('可参考的内容较少，请补充最符合你的标签。','Limited samples. Choose the tags that best describe you.')}</div>`:''}
        <div class="row spread"><h3>${L('身份卡标签','Card tags')}</h3><small>${L('选 3–5 个，悬停显示前 3 个','Pick 3–5. First 3 appear on hover.')}</small></div>
        <div class="chips">${s.tags.map((t,i)=>action('remove-'+i,esc(label(t))+' ×','chip')).join('')}
        ${s.tags.length<5?action('picker',s.picker?L('收起','Close'):'+ '+L('添加','Add'),'chip'):''}</div>
        ${s.picker?`<input type="search" aria-label="${L('搜索标签','Search tags')}" placeholder="${L('搜索标签','Search tags')}" value="${esc(s.query)}"><div class="picker">${picker()}</div>`:''}
        <div class="row spread border"><h3>${L('代表产品','Products')}</h3><small>${L('勾选要展示的产品','Select products to show')}</small></div>
        <div class="products">${productList(products,en,s.productIds)}</div>${products.length<6?action('newitem',L('+ 添加产品','+ Add product'),'link'):''}
        <div class="row spread border"><h3>${L('增长目标','Growth goals')}</h3><small>${L('最多选 2 项 · 仅自己可见','Pick up to 2 · Private')}</small></div>
        <div class="goals">${goals.map((g,i)=>`<button data-xb="goal-${i}" class="goal" aria-pressed="${s.goals.includes(g)}"><i style="background-position:${i%2*100}% ${i>1?100:0}%"></i>${names(en)[i]}</button>`).join('')}</div>
        <div class="row spread"><h3>${L('写作偏好','Writing preferences')}</h3><small>${L('保存时同步到创作里的写作偏好','Saves to your writing preferences')}</small></div>
        <textarea aria-label="${L('写作偏好','Writing preferences')}" rows="3" maxlength="2500">${esc(s.notes)}</textarea>
        ${hint}${action('save',s.busy?L('保存中…','Saving…'):L('保存并公开身份卡 →','Save and show my card →'),'action',s.busy||s.tags.length<3)}`;
    }
    function share() {
      const {saveLabel,fillLabel}=root.XAM.share;
      return `<div class="art" data-art></div>${hint}<div class="row share-actions">
        ${action('download',saveLabel(L),'soft',s.busy)}
        ${action('share',fillLabel(L),'action',s.busy)}</div>`;
    }
    function modal() {
      if (s.screen==='edit') return edit();
      if (s.screen==='share') return `<div class="center"><h2>${L('我的 XBTI 身份卡','My XBTI card')}</h2>${share()}</div>`;
      if (s.screen==='progress') return `<div class="center"><div class="spinner" style="background:url('${pic('loading-spirits')}') no-repeat right top/200% auto"></div>
        <h2>${esc(s.status)}</h2><div class="bar"><i></i></div><p>${esc(s.note)}</p>
        ${s.busy?action('close',L('在后台继续','Continue in background'),'later'):action('login',L('重新打开登录页','Reopen sign-in'),'link')}</div>`;
      const login=!s.email || s.login;
      if (s.storeRequired) return `<div class="center">${me}<h2>${L('生成我的 XBTI','Get my XBTI')}</h2>
        ${feedback('error',L('当前版本无法生成 XBTI','This version can’t create an XBTI card'),
          L('请使用 Chrome 应用商店版X助手。若已安装，请停用其他版本后刷新 X。','Use X Helper from the Chrome Web Store. If installed, disable other copies and refresh X.'))}
        ${action('store',L('前往 Chrome 应用商店','Open Chrome Web Store'),'action')}${later}</div>`;
      const start=p?.confirmed?L('重新生成我的 XBTI','Refresh my XBTI'):login?L('登录并生成我的 XBTI','Sign in and get my XBTI'):L('生成我的 XBTI','Get my XBTI');
      return `<div class="center">${me}<h2>${esc(name)}${L('，你是哪种创作者？',', what kind of creator are you?')}</h2>
        <div class="heroText">${L('生成身份卡，发现适合你写的热点','Get your creator card and find topics that fit you.')}</div>
        ${hint}
        ${action('start',s.tone==='error' && s.notice && !login?L('重新生成 XBTI','Try again'):'✦　'+start+`<span class="badge">${L('免费','Free')}</span>`,'action',s.busy)}
        <div class="hint" style="margin:16px auto 0;text-wrap:balance">${L('生成时会将公开简介、近 90 天代表性图文和文章节选交给 AI 分析','AI analyzes your public bio, selected posts, photos and article excerpts from the last 90 days')}</div>
        ${later}</div>`;
    }
    function panel() {
      const ready=p?.confirmed;
      if (!s.detail || !ready) return `<div class="${skin}" style="padding:4px 12px 7px">
        <button class="entry" data-xb="open">${ready?mini(p,en):`<i style="width:36px;height:36px;background:url('${pic('draft-spirits')}') no-repeat left center/200% auto"></i><div class="line"><b>${s.busy?L('正在生成 XBTI…','Generating XBTI…'):p?L('确认我的 XBTI 标签','Review my XBTI tags'):L('你是哪种创作者？','What kind of creator are you?')}</b><small>${s.storeRequired?L('查看版本要求','Check version'):p?'XBTI':L('免费生成 XBTI','Free XBTI')}</small></div>`}
        <b>›</b></button></div>`;
      return `<div class="${skin}" style="padding:3px 14px 14px">
        <div class="row spread">${action('back','‹ '+L('我的 XBTI','My XBTI'),'link') }${action('edit',L('编辑标签','Edit tags'),'link')}</div>
        <button data-xb="preview" class="art" data-art style="padding:0" aria-label="${L('放大身份卡','Preview card')}"></button>
        <div class="card-actions">${action('download',root.XAM.share.saveLabel(L),'',s.busy)}${action('preview',root.XAM.view.ICONS.xLogo+L('分享到 X','Share on X'))}</div>
        <div class="row spread border"><b>${L('代表产品','Products')}</b>${action('edit',L('管理 ›','Manage ›'),'link')}</div>
        <div class="products">${picked.length?productList(picked,en):`<small>${L('未选择展示产品','No products selected')}</small>`}</div>
        <div class="row spread border"><b>${L('增长目标','Growth goals')}</b><small>${L('仅自己可见','Private')}</small></div>
        <div class="row spread"><span>${(p.goal||'').split(',').filter(Boolean).map(g=>names(en)[goals.indexOf(g)]).join(' · ')||L('未设置','Not set')}</span>${action('edit',L('调整 ›','Edit ›'),'link')}</div>
        <div class="row spread"><b>${L('写作偏好','Writing preferences')}</b>${action('style',L('我的风格 ›','My style ›'),'link')}</div>
        ${!s.screen?hint:''}${action('topics',L('看看适合我的热点','Find topics for me'),'action')}
        <div class="center" style="text-align:center;margin-top:6px">${action('renew',L('重新生成','Refresh my XBTI'),'link')}</div></div>`;
    }
    return {picker,panel:()=>`<style>${base}</style>`+panel(),modal:()=>`<style>${base}${modalCss}</style>
      <div class="${skin} veil"><section role="dialog" aria-modal="true" aria-label="XBTI" class="box">
      <header class="row spread"><div class="row">${brand}${step}</div>
        <button class="close" data-xb="close" aria-label="${L('关闭','Close')}">×</button></header>
      ${modal()}</section></div>`};
  }
  x.ui=ui;
  x.goals=goals;
  const strip=`
    .xb.hover .truncate{white-space:normal;overflow-wrap:anywhere}
    .xb.hover .scene{width:44px;height:44px;border-radius:10px}
    .xb.hover .products{font-size:14px;padding-top:8px;overflow:visible;max-height:none}
    .xb.hover .rail{display:flex;gap:10px;overflow-x:auto;scroll-snap-type:x proximity;scrollbar-width:none}
    .xb.hover .product{flex:none;scroll-snap-align:start;max-width:95%;gap:6px}
    .xb.hover .product:not(:only-child){min-width:46%;max-width:80%}
    .xb.hover .product+.product{border:0;border-left:1px solid var(--edge);padding-left:9px}
    .xb.hover .product-logo{flex-basis:30px;height:30px}
    .xb.hover .product a{white-space:nowrap;font-size:13px}
    .xb.hover .product b{display:inline-block;max-width:115px;overflow:hidden;text-overflow:ellipsis;vertical-align:bottom}
    .xb.hover .product div>small{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:132px}
    .xb.hover .product .product-domain{display:none!important}
    .xb.hover .rail-title{display:flex;align-items:center;justify-content:space-between}
    .xb.hover .rail-title button{color:var(--sub);font-size:18px;padding:0 6px}
  `;
  x.hoverCard=(p,en,dark)=>`<style>${base}${strip}</style><div class="xb hover ${dark?'night':''}" style="margin:8px 0"><div class="entry">${mini(p,en)}</div>${p.products?.length?`<div class="products border"><div class="rail-title"><b>${en?'Products':'代表产品'}</b><span hidden><button aria-label="${en?'Previous':'上一个'}">‹</button><button aria-label="${en?'Next':'下一个'}">›</button></span></div><div class="rail">${productList(p.products,en)}</div></div>`:''}</div>`;
})(globalThis);
