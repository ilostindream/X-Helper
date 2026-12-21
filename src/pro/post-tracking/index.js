/* 对齐 XGuru 0.1.30 src/pro/post-tracking/index.js：照搬为基线，命名空间 XP→XAM、品牌换 X助手、消息/缓存键 xam 前缀；与原版的偏离点见文件内注，勿整文件覆盖。 */
// Private Pro feature. The server serializes probes across tabs. Never infer a
// crossing from a rounded label or from the feed cache's historical maximum.
(function(root) {
  'use strict';
  const xp=root.XAM ||= {};
  const validId=id=>typeof id==='string' && /^[1-9]\d{0,19}$/.test(id);
  const denied=code=>{throw Object.assign(Error(code),{code})};
  const proErrors=['subscription_inactive','device_revoked','invalid_token','device_limit_reached'];
  const typeOf=post=>post.isArticle?'article':post.quotedStatusId || post.isQuote?'quote':'post';

  function milestone(label,current,target) {
    const metric={label,value:current.toLocaleString('en-US')};
    // Compare the leased goal, not a possibly edited or rounded value in the panel.
    if(Number.isSafeInteger(target) && target>0 && current>=target) {
      metric.target=target.toLocaleString('en-US');
      metric.over=current===target?null:(current-target).toLocaleString('en-US');
    }
    return metric;
  }

  function contentCopy(post,L) {
    const kind=typeOf(post);
    if(kind==='article') return {
      title:L('追踪文章','Track article'),link:L('查看文章','View article'),
      reached:L('文章追踪达标','Article goal reached'),
    };
    if(kind==='quote') return {
      title:L('追踪引用帖','Track quote post'),link:L('查看引用帖','View quote post'),
      reached:L('引用帖已达标','Quote post goal reached'),
    };
    return {title:L('追踪帖子','Track post'),link:L('查看原帖','View post'),reached:L('帖子追踪达标','Post goal reached')};
  }

  // No article body, quoted content or media credentials leave the X tab.
  function emailPreview(post) {
    if(post.unavailable || post.sensitive || post.protected || post.isRetweet ||
        !/^[a-z0-9_]{1,15}$/i.test(post.authorHandle||'')) return;
    const type=typeOf(post);
    const source=type==='article'?post.articleTitle:post.text;
    const text=Array.from((source||'').replace(/(?:https?:\/\/|www\.)\S+/gi,' ').replace(/[\x00-\x1f\s]+/g,' ').trim()).slice(0,140).join('');
    let thumbnail;
    for(const item of post.mediaItems||[]) {
      if(!item?.url || item.url.length>512) continue;
      try {
        const url=new URL(item.url);
        if(url.origin!=='https://pbs.twimg.com' || url.username || url.password ||
            !/^\/(?:media|card_img|ext_tw_video_thumb|tweet_video_thumb|amplify_video_thumb)\/[\w/-]+(?:\.(?:png|jpe?g|webp|gif))?$/i.test(url.pathname)) continue;
        const format=url.searchParams.get('format');
        thumbnail=url.origin+url.pathname+(/^(?:png|jpe?g|webp|gif)$/i.test(format)?'?format='+format:'');
        break;
      } catch {}
    }
    return {type,author:post.authorHandle,text,...(thumbnail?{thumbnail}:{})};
  }

  function create(host,ui=xp.trackingDialog.create(xp.view,host.isDark,host.getPortal)) {
    const {L}=xp.view;
    const panel=xp.trackingPanel;
    let generation=0, opening=null, polling=false, editing=null, waiting=null, shownFor=null;
    const notices=[];
    const owner=()=>host.activeAccount()?.toLowerCase();
    const email=()=>host.settings()?.proEmail || '';
    function scope() {
      const account=owner();
      if(!account) denied('x_required');
      return {account,email:email(),generation};
    }
    function guard(s) {
      if(s.cancelled) denied('cancelled');
      if(s.generation!==generation || s.account!==owner() || s.email!==email()) denied('account_changed');
    }
    function describe(code) {
      const messages={
        x_required:L('请先登录 X，再试一次。','Sign in to X first.'),
        login_required:L('请先登录X助手，再回到 X 继续。','Sign in to X Helper, then return to X.'),
        different_account:L('请使用插件绑定的邮箱登录X助手。','Sign in with the email linked to your X Helper extension.'),
        reloaded:L('插件已更新，请刷新 X 页面后继续。','X Helper was reloaded. Refresh X to continue.'),
        account_changed:L('账号已切换，请重新打开帖子。','Account changed. Open the post again.'),
        unreadable:L('暂时读不到这条帖子的最新数据，请稍后重试。','The latest counts are unavailable. Try again later.'),
        invalid_tracking:L('目标需高于最新数据，请重新设置。','Choose a goal above the latest count.'),
        tracking_changed:L('追踪设置已变更，请重新打开。','Tracking changed. Reopen the settings.'),
        tracking_full:L('请先停止不再需要的追踪。','Stop tracking an older post first.'),
        mail_unavailable:L('暂时无法使用邮件通知，请稍后重试或只选插件通知。','Email is unavailable. Retry later or select only in-app alerts.'),
        membership:L('需要有效的 Pro 会员才能追踪。','An active Pro membership is required.'),
      };
      return messages[code] || L('暂时无法确认追踪状态，请重试。','Could not check tracking. Try again.');
    }
    function runtimeLost() {
      try {
        const runtime=root.chrome?.runtime;
        return !!runtime?.getURL && (!runtime.id || runtime.getURL('').startsWith('chrome-extension://invalid'));
      } catch {return true}
    }
    async function sendOnce(s,input) {
      guard(s);
      if(runtimeLost()) denied('reloaded');
      if(!host.membership.active()) denied('subscription_inactive');
      const result=await host.send({type:'xam:post-tracking',owner:s.account,email:s.email,lang:host.lang(),input});
      guard(s);
      if(!result && runtimeLost()) denied('reloaded');
      if(!result?.ok) denied(result?.code||'connection');
      if(!host.membership.active()) denied('subscription_inactive');
      return result;
    }
    async function request(s,input) {
      try {return await sendOnce(s,input)}
      catch(error) {
        // Only reads are retried. A missing reply may follow a successful save,
        // stop, lease or sample. Never replay those requests.
        if(!['list','get'].includes(input.action) || error.code!=='connection') throw error;
        xp.log?.recordLocal?.('warn','tracking.retry',{action:input.action});
        await new Promise(resolve=>root.setTimeout(resolve,450));
        return sendOnce(s,input);
      }
    }
    async function ensureMember(s,interactive) {
      if(host.membership.active()) return;
      if(s.email && s.account) {
        await host.membership.verify();
        guard(s);
      }
      if(!host.membership.active() && interactive) await upgrade(s);
    }
    async function login(s,reason) {
      if(waiting) denied('login_required');
      const prompt=ui.notify(describe(reason));
      const result=await host.send({type:'xam:account-start',lang:host.lang()});
      if(!result?.ok) denied('connection');
      // A re-login can leave local settings byte-for-byte identical.
      // Recheck the actual cookie when the original tab regains focus.
      await new Promise(resolve=>{
        const finish=()=>{
          clearTimeout(timer);
          prompt?.close?.();
          root.removeEventListener('focus',finish);
          document.removeEventListener('visibilitychange',visible);
          waiting=null;
          resolve();
        };
        const visible=()=>{if(!document.hidden) finish()};
        const timer=setTimeout(finish,900000);
        waiting=finish;
        root.addEventListener('focus',finish);
        document.addEventListener('visibilitychange',visible);
      });
      if(!s.email) s.email=email();
      guard(s);
    }
    async function upgrade(s) {
      const valid=()=>s.account===owner() && (!s.email || s.email===email()) && s.generation===generation;
      const dialog=host.membership.open(valid,{showLogin:true,settingOverrides:{proActive:false}});
      if(!dialog) denied('connection');
      await new Promise(resolve=>dialog.addEventListener('close',resolve,{once:true}));
      if(!valid()) denied('account_changed');
      if(!host.membership.active()) denied('cancelled');
      if(!s.email) s.email=email();
    }
    async function authorized(s,input,beforePrompt) {
      let signedIn=false,upgraded=false;
      for(;;) {
        try {return await request(s,input);}
        catch(error) {
          guard(s);
          if(['login_required','different_account'].includes(error.code) && !signedIn) {
            signedIn=true;
            beforePrompt?.();
            await login(s,error.code);
            continue;
          }
          if(!proErrors.includes(error.code)) throw error;
          if(upgraded) denied('membership');
          beforePrompt?.();
          upgraded=true;
          if(host.membership.active() && await host.membership.verify()!==false) denied('connection');
          guard(s);
          await upgrade(s);
          guard(s);
        }
      }
    }
    async function read(s,id) {
      guard(s);
      const post=await host.readPost(id,s.account);
      guard(s);
      if(!post || post.id!==id || post.unavailable || post.sensitive || !post.authorHandle ||
          !Object.keys(post.observedCounts||{}).length) denied('unreadable');
      return post;
    }
    function feedPreview(id,target) {
      const meta=host.metadata?.(id);
      if(meta?.sensitive || meta?.unavailable) return {id};
      // Use visible content only. The timeline's rounded counts aren't valid goals.
      let post=meta;
      if(!post?.authorHandle || !(post.text || post.articleTitle)) {
        // X can recycle a timeline node between opening the menu and clicking.
        try {post=host.extract?.(target)} catch {return {id}}
      }
      if(post?.id!==id || post.sensitive || post.unavailable) return {id};
      return {id,authorHandle:post.authorHandle,createdAt:post.createdAt,text:post.text,articleTitle:post.articleTitle,
        articlePreview:post.articlePreview,isArticle:post.isArticle,isQuote:!!(post.quotedStatusId || post.isQuote || post.hasQuoted),
        mediaItems:post.mediaItems,protected:post.protected,isRetweet:post.isRetweet};
    }
    async function open(id,interactive=true,anchor,source) {
      if(opening) return false;
      const start={account:owner(),email:email(),generation};
      opening=start;
      let editor;
      const dismiss=()=>{
        if(!editor) return;
        editor.close();
        editor=null;
        if(opening===start) editing=null;
      };
      try {
        // An expired or free installation can always open the existing Pro
        // panel, even before X has populated its profile or the post metrics.
        if(interactive && !host.membership.active()) await ensureMember(start,true);
        if(opening!==start) return false;
        if(!validId(id)) denied('unreadable');
        const s=scope();
        let row=source?.row,post=source?.post,ready=false,mailQuota;
        const cancel=()=>{
          s.cancelled=true;
          if(opening===start) opening=null;
          if(editing===s) editing=null;
        };
        const submit=async change=>{
          try {
            guard(s);
            if(!ready) denied('connection');
            const input={...change,id,revision:row?.revision};
            let fresh;
            if(change.action==='save') {
              fresh=await read(s,id);
              input.values=fresh.observedCounts;
              input.kind=fresh.isArticle?'article':'post';
            }
            const result=await authorized(s,input);
            if(fresh && (result.row?.id!==id || !result.row.revision)) denied('connection');
            editing=null;
            panel?.changed(id,result,fresh,!row && !!fresh,anchor);
            return '';
          } catch(e){return describe(e.code)}
        };
        const state=()=>({post,row,mailQuota,title:contentCopy(post,L).title,ready});
        const show=()=>ui.show({...state(),email:s.email,submit,cancel});
        // Only a local, signed-in Pro click has a visible preview to reuse.
        // Keep non-interactive callers behind the original authorization gate.
        // 适配（第二轮深挖）：咱们身份=owner+本地 license、无邮箱登录态，
        // email 恒 ''，预览门只看 membership（原版 s.email 门会让已开通
        // 用户永远走不到可见预览，与 background license 身份口径一致）。
        if(source && host.membership.active()) {
          post=post || feedPreview(id,source.target);
          editing=s;
          editor=show();
        }
        const get=interactive?authorized:request;
        const settings=get(s,{action:'get',id},dismiss);
        // Observe a failed X read immediately, but decide whether the user can
        // still stop an existing tracker only after its settings arrive.
        const loadPost=()=>read(s,id).then(value=>{
          post=value;
          editor?.update(state());
        },error=>error);
        const pending=editor && loadPost();
        const result=await settings;
        guard(s);
        row=result.row ?? null;
        mailQuota=result.mailQuota;
        editor?.update(state());
        const error=await (pending || loadPost());
        guard(s);
        if(error) {
          if(!row || error.code!=='unreadable') throw error;
          post={id,unavailable:true,isArticle:row.kind==='article',observedCounts:{}};
        }
        ready=true;
        editing=s;
        if(editor) editor.update(state());
        else show();
        return true;
      } catch(error) {
        dismiss();
        if(opening!==start) return false;
        if(interactive && !['cancelled','account_changed'].includes(error.code)) {
          const retry=()=>{if(start.account===owner() && start.email===email() && start.generation===generation) open(id,true,anchor,source)};
          if(error.code==='reloaded') ui.notify(describe(error.code),()=>root.location.reload(),{actionLabel:L('刷新 X 页面','Reload X')});
          else ui.notify(describe(error.code),error.code==='x_required'?null:retry);
        }
        return false;
      } finally {if(opening===start) opening=null;}
    }
    function deliver() {
      if(document.hidden) return;
      for(const {s,at,alert} of notices.splice(0)) {
        if(s.generation!==generation || s.account!==owner() || s.email!==email() || !host.membership.active()) continue;
        if(!host.remindersAllowed('postTracking',at)) continue;
        shownFor=s;
        ui.reached(alert);
      }
    }
    async function resume() {
      checkOwner();
      if(waiting || opening) return;
      panel?.refresh();
      if(notices.length) {
        try {
          // Website logout can leave an activated extension unchanged.
          await request(notices[0].s,{action:'list'});
          deliver();
        } catch(error) {
          if(error.code!=='connection') resetFeed(error.code);
        }
      }
      return poll();
    }
    async function poll() {
      // 适配（第二轮深挖）：同上，poll 门去 email（license 身份），
      // 频控不变：60s interval + background automatic 45s running 闸 +
      // remindersAllowed（spiritPause/分类开关）三层照原版。
      if(polling || waiting || opening || !owner() || !host.membership.active()) return;
      polling=true;
      try {
        const s=scope();
        const {job,goals}=await request(s,{action:'next'});
        if(!job || !validId(job.id)) return;
        const post=await read(s,job.id);
        const sample={action:'sample',id:job.id,lease:job.lease,values:post.observedCounts};
        if(job.mail===true && (!goals || Object.keys(goals).some(k=>sample.values[k]>=goals[k]))) {
          const preview=emailPreview(post);
          if(preview) sample.preview=preview;
        }
        const {hits,mailFailed}=await request(s,sample);
        panel?.refresh();
        if(!hits?.length) return;
        const at=Date.now();
        if(!host.remindersAllowed('postTracking',at)) return;
        const labels=ui.labels();
        const metrics=hits.map(k=>milestone(labels[k],sample.values[k],goals?.[k]));
        const {reached,link}=contentCopy(post,L);
        notices.push({s,at,alert:{id:job.id,info:panel?.previewPost(post),reached,link,metrics,mailFailed}});
        deliver();
      } catch(error) {
        if(['account_changed','different_account','login_required',...proErrors].includes(error.code)) resetFeed(error.code);
        // Without fresh data the server keeps all unobserved goals armed.
      }
      finally {polling=false;}
    }
    function resetFeed(reason) {
      generation++;
      opening=null;
      editing=shownFor=null;
      notices.length=0;
      waiting?.();
      ui.clear();
      panel?.reset(reason);
    }
    function checkOwner() {
      if(editing && !ui.open()) editing=null;
      const s=editing || shownFor || notices[0]?.s;
      if(s && (s.account!==owner() || s.email!==email() || !host.membership.active())) return resetFeed();
      if((shownFor || notices.length) && !host.remindersAllowed('postTracking',Date.now())) {
        notices.length=0;
        shownFor=null;
        ui.dismiss?.();
      }
    }
    if(typeof document!=='undefined') {
      document.addEventListener('visibilitychange',()=>{
        if(document.hidden) return panel?.hide();
        resume();
      });
      root.setInterval(()=>{if(document.hidden) {checkOwner();poll()} else resume()},60000);
      root.setTimeout(poll,5000);
    }
    const tool={
      scan:checkOwner, reminderChanged:checkOwner, resetFeed, poll, open,
      headerAction:{
        label:()=>L('X助手帮我','X Helper Assistant'),
        style:'.xam-wm-extra sup {font:italic 800 11px/17px system-ui;border-radius:10px;background:#ffbf30;color:#241a00;padding:0 7px}',
        markup:()=>xp.trackingDialog.chart+'<span>'+L('追踪帖子','Track post')+'</span>'+xp.proUi.badge,
        open:(target,ev,anchor)=>ev.isTrusted && open(target?.linkInfo?.id,true,anchor,{target}),
      },
      assistantName:'tracking',
      async assistant(action,id) {
        if(action==='open') return {opened:await open(id,false)};
        const s=scope();
        const {rows,mailQuota}=await request(s,{action:'list'});
        return mailQuota?{rows,mailQuota}:rows;
      },
    };
    panel?.connect({
      labels:ui.labels,describe,open,fly:host.flySpirit,
      list:async interactive=>{
        await ensureMember({account:owner(),email:email(),generation},interactive);
        const s=scope();
        const response=await (interactive?authorized:request)(s,{action:'list'});
        if(!Array.isArray(response.rows)) denied('connection');
        return {rows:response.rows.filter(r=>validId(r.id)),preview:id=>read(s,id)};
      }
    });
    return tool;
  }
  if(typeof module!=='undefined' && module.exports) module.exports={create,emailPreview};
  else (xp.feedTools ||= []).push(create);
})(globalThis);
