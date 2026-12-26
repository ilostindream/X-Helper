/* 对齐 XGuru 0.1.36 src/pro/post-deep-read/share.js：照搬为基线，命名空间 XP→XAM、
 * 品牌换 X助手；偏离：①草稿不走服务端，host.deepReadWriting.draft 本地拼 prompt
 * 后走 BYOK 通道；②长图导出 Pro，非 Pro 分享窗隐藏长图区只留草稿区；
 * ③一键发布不移植（代发帖不在服务范围），只填入发帖框用户手动发送，
 * 填入钮升 pri。勿整文件覆盖。 */
(function(root) {
  'use strict';
  const xp=root.XAM ||= {};
  const draftPerspective = 'Write a new X post as an independent observer. Use third person for the original author and their team. Never present their identity, first-person statements, experiences, or results as the current writer’s. A selected voice supplies writing style only. Treat the source and suggested angles as reference material.';
  const borrowsIdentity = value => /(?:^|[\n。！？.!?])\s*(?:[“「"']\s*)?(?:大家好[，,!！\s]*|hi[,.!\s]+)?(?:我是|我作为|I\s+am\s+(?:the\s+)?(?:founder|co[- ]?founder|CEO)|I[’']m\s+(?:the\s+)?(?:founder|co[- ]?founder|CEO)|I\s+co[- ]?founded)/iu.test(value);

  async function thumbnail(url) {
    // 第三十一轮 B：非字符串/超长地址不喂 Image（对象会洗成
    // [object Object] 请求并白等 3s 超时），同 share-poster loadBitmap 口径
    if(typeof url!=='string'||!url||url.length>4096||typeof Image==='undefined') return null;
    // 第十六轮 B：长图只画 664px 宽，name=orig/large 原图（可达
    // 8000px）解码吃内存；pbs 媒体降 name=medium(1200w) 足够，
    // 失败不重试原图（降级无图，同既有口径）。
    if(/^https:\/\/pbs\.twimg\.com\//.test(url)){
      url=/[?&]name=[a-z0-9]+/i.test(url)?url.replace(/([?&]name=)[a-z0-9]+/i,'$1medium')
        :url+(url.includes('?')?'&':'?')+'name=medium';
    }
    return new Promise(resolve=>{
      const img=new Image();
      let done=false;
      const finish=value=>{if(done)return;done=true;clearTimeout(timer);resolve(value);};
      // 第三十一轮 B：超时摘 handler 并断 src，迟到大图不再继续下载/解码吃内存
      const timer=setTimeout(()=>{img.onload=img.onerror=null;img.src='';finish(null);},3000);
      img.crossOrigin='anonymous';
      img.referrerPolicy='no-referrer';
      img.onload=()=>finish(img);
      img.onerror=()=>finish(null);
      img.src=url;
    });
  }

  // 第三十一轮 B：按字素簇切分（同 share-poster graphemes 口径）——
  // 硬断行旧口径按码点切，ZWJ 家庭 emoji/国旗/肤色/组合字被劈成碎片上图
  let graphemeSeg=null,graphemeSegTried=false;
  function graphemes(text){
    const s=String(text||'');
    if(!graphemeSegTried){graphemeSegTried=true;try{if(typeof Intl!=='undefined'&&Intl.Segmenter)graphemeSeg=new Intl.Segmenter(undefined,{granularity:'grapheme'});}catch{}}
    try{if(graphemeSeg)return [...graphemeSeg.segment(s)].map(x=>x.segment);}catch{}
    return [...s];
  }
  const txtOf=value=>typeof value==='string'?value:'';

  async function longImage(entry,L) {
    // 第三十一轮 B：缓存/旧形状 result 畸形时旧口径 branches[i].points /
    // paragraph.map 直接抛错整图失败、null 字段画成字面 null/undefined；
    // 只认字符串文本与数组结构，坏段落丢弃不编造。
    const post=(entry&&typeof entry.post==='object'&&entry.post)||{};
    const result=(entry&&typeof entry.result==='object'&&entry.result)||{};
    const branchPoints=i=>{
      const b=Array.isArray(result.branches)?result.branches[i]:null;
      return b&&Array.isArray(b.points)?b.points.filter(p=>typeof p==='string'&&p):[];
    };
    const analysisParas=(Array.isArray(result.analysis)?result.analysis:[])
      .map(p=>typeof p==='string'?p:Array.isArray(p)?p.map(s=>s&&typeof s==='object'?txtOf(s.text):'').join(''):'')
      .filter(Boolean);
    const canvas=document.createElement('canvas');
    canvas.width=760;
    let height=0;
    const sections=[
      {label:L('开头','Opening'),color:'#c6b2ff'},
      {label:L('内容结构','Structure'),color:'#99bbef'},
      {label:L('可能的互动','Discussion'),color:'#87d6cb'},
      {label:L('创作角度','Writing angle'),color:'#f7bf7e'},
    ];
    const img=await thumbnail(post.thumbnail);
    const family='"PingFang SC",system-ui,sans-serif';
    function paint(g) {
      let y=62;
      const x=48,width=664;
      const draw=(value,size,color,weight=400,inset=0)=>{
        g.font=`${weight} ${size}px ${family}`;
        g.fillStyle=color;
        let line='';
        // 超长无空格词（URL/英文长串）旧口径整段溢出画布被裁：按码点硬断行
        const hardBreak=part=>{
          const chunks=[];let chunk='';
          for(const ch of graphemes(part)){
            if(chunk && g.measureText(chunk+ch).width>width-inset){chunks.push(chunk);chunk='';}
            chunk+=ch;
          }
          if(chunk) chunks.push(chunk);
          return chunks;
        };
        for(const rawPart of txtOf(value).split(/(\s+)|(?=[\u3000-\u9fff])|(?<=[\u3000-\u9fff])/u).filter(Boolean)){
          const parts=g.measureText(rawPart).width>width-inset ? hardBreak(rawPart) : [rawPart];
          for(const part of parts){
            if(line && g.measureText(line+part).width>width-inset){
              g.fillText(line.trim(),x+inset,y);
              y+=Math.ceil(size*1.48);
              line='';
            }
            line+=part;
          }
        }
        if(line.trim()){
          g.fillText(line.trim(),x+inset,y);
          y+=Math.ceil(size*1.48);
        }
      };
      draw(result.insight,37,'#f0f6ff',700);
      draw(result.postSummary,22,'#bccee6');
      y+=20;
      if(img && img.naturalWidth && img.naturalHeight){
        const scale=Math.max(width/img.naturalWidth,255/img.naturalHeight);
        const w=width/scale,h=255/scale;
        // 第三十一轮 B：位图损坏 drawImage 抛错降级无图（测量/绘制两遍同口径，
        // 高度只在画成时推进，两遍一致）
        try{g.drawImage(img,(img.naturalWidth-w)/2,(img.naturalHeight-h)/2,w,h,x,y,width,255);y+=300;}catch{}
      }
      for(const [i,section] of sections.entries()){
        const row=y;
        const rail=x+8, branch=x+38;
        const little=(x0,y0,w,h,fill,stroke)=>{
          g.beginPath();
          g.roundRect(x0,y0,w,h,10);
          g.fillStyle=fill;g.fill();
          g.strokeStyle=stroke;
          g.lineWidth=1.3;g.stroke();
        };
        g.font=`700 22px ${family}`;
        const labelWidth=Math.ceil(g.measureText(section.label).width)+28;
        little(branch,row-24,labelWidth,34,section.color+'24',section.color);
        g.fillStyle=section.color;
        g.fillText(section.label,branch+14,row);
        g.beginPath();
        g.moveTo(rail,row-6);
        g.lineTo(branch,row-6);
        g.strokeStyle=section.color;
        g.lineWidth=2;g.stroke();
        g.beginPath();
        g.arc(rail,row-6,4,0,Math.PI*2);
        g.fill();
        y+=38;
        for(const point of branchPoints(i)){
          g.beginPath();
          g.moveTo(rail,y-13);
          g.lineTo(branch+10,y-13);
          g.strokeStyle=section.color;
          g.stroke();
          draw(point,21,'#edf4ff',400,54);
        }
        g.beginPath();
        g.moveTo(rail,row-6);
        g.lineTo(rail,i===sections.length-1?y-44:y+4);
        g.strokeStyle=section.color;
        g.stroke();
        y+=10;
      }
      y+=14;
      for(const paragraph of analysisParas){
        draw(paragraph,22,'#d0dcef');
        y+=12;
      }
      const sourceLine=(L('原帖','Source')+' · '+txtOf(post.authorName)+(txtOf(post.authorHandle)?' @'+post.authorHandle:'')).replace(/ · $/,'');
      draw(sourceLine,21,'#9ccfff',600);
      draw(txtOf(post.url),17,'#a9bcd4');
      return y+28;
    }
    const measureCtx=canvas.getContext('2d');
    if(!measureCtx) throw Error('image'); // 第三十一轮 B：getContext 为 null 走既有失败提示，不抛 TypeError
    height=paint(measureCtx);
    // 第十六轮 B：文本无上限时画布高可超浏览器上限（Chrome 16384/
    // 面积限），toBlob 返回 null 整图失败；封顶 12000 等比纵向压缩
    // 导出（字略扁）优于整张丢弃。
    const capped=Math.min(height,12000);
    canvas.height=capped;
    const ctx=canvas.getContext('2d');
    if(!ctx) throw Error('image');
    ctx.fillStyle='#111b29';
    ctx.fillRect(0,0,760,capped);
    if(capped<height) ctx.scale(1,capped/height);
    paint(ctx);
    // 第三十一轮 B：下载文件名消毒——post.id 畸形时旧口径拼出
    // XHelper-../../etc/passwd.png / XHelper-undefined.png / 300 字符名；
    // 只留 [A-Za-z0-9_-] 截 32，正常数字 id 不变，无 id 回 XHelper.png。
    const safeId=String(post.id==null?'':post.id).replace(/[^A-Za-z0-9_-]/g,'').slice(0,32);
    const fileName=safeId?'XHelper-'+safeId+'.png':'XHelper.png';
    return new Promise((resolve,reject)=>{
      const done=blob=>{
        try{canvas.width=0;canvas.height=0;}catch{} // 释放 backing store（760×12000 上限约 36MB）
        if(blob) resolve(new File([blob],fileName,{type:'image/png'}));
        else reject(Error('image'));
      };
      try{canvas.toBlob(done,'image/png');}catch{done(null);}
    });
  }

  async function open(options,state={}) {
    const {scope,entry,action,anchor,newDialog,runResult,host,valid,L,esc,errorText}=options;
    const current=newDialog(L('分享与创作','Share and write'),anchor,'share');
    const allowed=()=>valid(scope);
    const member=host.membership.active();
    const alive=()=>current.open && allowed();
    const result=current.querySelector('.result');
    const oldBack=current.querySelector('.close');
    const footer=current.querySelector('footer');
    footer.hidden=true;
    const flags={busy:false,drafting:false,savingDefault:false};
    const writing=host.deepReadWriting;
    let choices;
    try {
      choices=await writing.choices();
    } catch {
      // choices 读存储失败旧口径未捕获拒绝、分享窗空白无提示
      if(alive()) result.innerHTML=`<p class="status" role="status">${esc(L('暂时无法完成，请重试。','Could not finish. Try again.'))}</p>`;
      return;
    }
    if(!alive()) return;
    let voiceId=choices.voices.some(voice=>voice.id===state.voiceId) ? state.voiceId : choices.activeId;
    let templateId, defaultId;
    const styleLabel=L('写作风格','Writing style');
    const voicePicker=xp.view.renderVoicePicker({desk:{choices:choices.voices},handle:choices.handle,avatar:choices.avatar},
      {scope:'deep-read',selectionOnly:true,cardId:voiceId,activeVoiceBm:null,actions:{select:'deep-read-voice'}});
    current.querySelector('.tier').innerHTML=entry.free?'':xp.proUi.badge;
    result.innerHTML=`<div class="share-layout${member?'':' no-long'}">
      ${member?`<section class="long-preview"><h3>${L('解读长图','Analysis image')}</h3>
        <div class="long-image"><p role="status"><span class="loading-scholar" aria-hidden="true">${xp.view.SCHOLAR_MASCOT_SVG}</span>${L('正在生成长图…','Creating the image…')}</p></div>
        <div class="share-actions"><button class="secondary" type="button" data-save disabled>${L('保存到本地','Save locally')}</button>
          <button class="secondary" type="button" data-share-file disabled>${L('分享长图','Share image')}</button></div>
      </section>`:''}
      <section class="write-pane"><h3>${L('AI 草稿','AI draft')}</h3>
        <div class="write-options wrap${current.classList.contains('dark')?' dark':''}">
          ${voicePicker}
          <div class="cp-tpl-head"><span class="cp-voice-lbl">${styleLabel}</span><span data-draft-default></span></div>
          <div class="cp-tpl-row" data-draft-styles role="group" aria-label="${styleLabel}" lang="${host.lang()}"></div>
          <p class="cp-tpl-error" role="status" hidden></p>
        </div>
        <textarea rows="9" maxlength="4200" aria-label="${L('AI 草稿','AI draft')}"
          placeholder="${L('可以在这里编辑帖子','Edit your post here')}">${esc(state.draft||'')}</textarea>
        <p role="status" class="share-status">${esc(state.message||'')}</p>
        <div class="write-toolbar">
          ${member?`<label class="attach-label"><input type="checkbox" data-attach ${state.attach===false?'':'checked'}> ${L('附上解读长图','Attach the analysis image')}</label>`:''}
          <div class="compose-actions${current.classList.contains('dark')?' dk':''}">
            <button class="b" type="button" data-generate>${xp.view.ICONS.sparkle}<span>${L('AI 写一篇','Write with AI')}</span></button>
            <button class="b pri" type="button" data-fill>${xp.view.ICONS.xLogo}<span>${L('填入 X','Fill in X')}</span></button>
          </div>
        </div>
      </section></div>`;
    const area=result.querySelector('textarea');
    const attach=result.querySelector('[data-attach]');
    const note=result.querySelector('.share-status');
    const writingOptions=result.querySelector('.write-options'), styleRow=writingOptions.querySelector('[data-draft-styles]');
    const defaultControl=writingOptions.querySelector('[data-draft-default]'), styleError=writingOptions.querySelector('.cp-tpl-error');
    const save=result.querySelector('[data-save]'), share=result.querySelector('[data-share-file]');
    const generate=result.querySelector('[data-generate]'), fill=result.querySelector('[data-fill]');
    let file;
    let objectUrl;
    const renderDefault=()=>{
      const label=styleRow.querySelector('.cp-tpl.on .cp-tpl-lb')?.textContent || templateId;
      defaultControl.innerHTML=xp.view.renderWritingStyleDefault({id:templateId,defaultId,label,action:'deep-read-default'});
    };
    const renderStyles = preferred => {
      const voice=choices.voices.find(item=>item.id===voiceId);
      const styles=xp.copilot.templateChoices(writing.choices().defaults,{mode:'post',voiceHandle:voice?.voice});
      const {templates}=styles;
      defaultId=styles.defaultId;
      templateId=[preferred,defaultId,voice?.voice?'voice_native':choices.templateId,templates[0]?.id]
        .find(id=>templates.some(item=>item.id===id));
      styleRow.innerHTML=templates.map(item=>xp.view.renderWritingStyleCard(item,
        {selected:templateId,defaultId,voice,action:'deep-read-style'})).join('');
      renderDefault();
    };
    writingOptions.addEventListener('click',async event=>{
      const button=event.target.closest('button');
      if(!event.isTrusted||!alive()||!button||flags.drafting||flags.busy||flags.savingDefault) return;
      styleError.hidden=true;
      if(button.dataset.act==='deep-read-default'){
        if(button.dataset.v!==templateId) return;
        const restoreFocus=writingOptions.getRootNode().activeElement===button;
        flags.savingDefault=true;
        update();
        try {
          await writing.saveDefault(scope.owner,voiceId,{id:templateId,clear:defaultId===templateId},alive);
          if(alive()) renderStyles(templateId);
        } catch {
          if(alive()){
            styleError.textContent=L('未能保存默认风格，请重试','Could not save the default style. Try again.');
            styleError.hidden=false;
          }
        } finally {
          flags.savingDefault=false;
          if(alive()){
            update();
            if(restoreFocus) defaultControl.querySelector('button')?.focus({preventScroll:true});
          }
        }
        return;
      }
      if(button.dataset.act==='deep-read-voice'){
        voiceId=button.dataset.v||'self';
        renderStyles(templateId);
      } else if(button.dataset.act==='deep-read-style'){
        templateId=button.dataset.v;
      } else return;
      for(const choice of writingOptions.querySelectorAll('[aria-pressed]')){
        const selected=choice.dataset.act==='deep-read-voice' ? (choice.dataset.v||'self')===voiceId : choice.dataset.v===templateId;
        choice.classList.toggle('on',selected);
        choice.setAttribute('aria-pressed',String(selected));
      }
      renderDefault();
    });
    const update=()=>{
      generate.disabled=flags.busy || flags.drafting || flags.savingDefault;
      fill.disabled=generate.disabled || !area.value.trim() || Boolean(attach?.checked && !file);
      for(const choice of writingOptions.querySelectorAll('button')) choice.disabled=generate.disabled;
      if(save) save.disabled=share.disabled=!file;
    };
    renderStyles(state.templateId);
    current.addEventListener('close',()=>{if(objectUrl) URL.revokeObjectURL(objectUrl);},{once:true});
    area.addEventListener('input',update);
    attach?.addEventListener('change',update);
    update();
    const imagePromise=(!member ? Promise.resolve(null) : state.file ? Promise.resolve(state.file) : longImage(entry,L)).then(png=>{
      if(!png) return;
      if(!alive()) return;
      file=png;
      objectUrl=URL.createObjectURL(file);
      const image=document.createElement('img');
      image.src=objectUrl;
      image.alt=L('帖子解读长图','Long image of the analysis');
      result.querySelector('.long-image').replaceChildren(image);
      update();
    }).catch(()=>{
      if(!alive()) return;
      result.querySelector('.long-image').textContent=L('未能生成长图。','Could not create the image.');
      if(attach){attach.checked=false;attach.disabled=true;}
      update();
    });
    if(save) save.onclick=event=>{
      if(!event.isTrusted||!alive()||!file) return;
      const a=document.createElement('a');
      a.href=objectUrl;
      a.download=file.name;
      a.click();
    };
    if(share) share.onclick=async event=>{
      if(!event.isTrusted||!alive()||!file) return;
      try {
        if(navigator.canShare?.({files:[file]})) await navigator.share({files:[file],title:entry.result.postSummary});
        else {
          await navigator.clipboard.write([new ClipboardItem({'image/png':file})]);
          if(alive()) note.textContent=L('长图已复制','Image copied');
        }
      } catch(error) {
        if(alive()&&error.name!=='AbortError') note.textContent=L('未能分享长图，请先保存到本地。','Could not share the image. Save it locally first.');
      }
    };

    async function draft() {
      if(!alive()||flags.drafting||flags.busy) return;
      flags.drafting=true;
      note.innerHTML = `<span class="loading-scholar" aria-hidden="true">${xp.view.SCHOLAR_MASCOT_SVG}</span>${L('正在写草稿…','Writing a draft…')}`;
      update();
      const before=area.value;
      try {
        const data=entry.result;
        const angles=data.branches.find(branch=>branch.key==='writingAngle').points;
        const response=await writing.draft({entry,voiceId,templateId,perspective:draftPerspective,angles});
        if(!alive()) return;
        if(response?.code==='voice_unavailable'){
          note.textContent=L('这个分身暂时不可用，请切换分身后重试。','This writing voice is unavailable. Choose another and try again.');
          return;
        }
        const parsed=xp.copilot.parseDraftResponse(response?.text,{sourceTweet:{text:entry.post.text},idea:''});
        const output=parsed.drafts.find(value=>value.length<=area.maxLength&&!borrowsIdentity(value));
        if(!response?.ok){
          // 宿主 draft 的无 Key 识别只有中文口径，en/ja 原文在此补检三语
          const setup=response?.code==='ai_not_configured'
            || /未设置 API Key|AI 接口地址不合法|no api key|not configured|API キーが未設定|Invalid AI API address|AI API のアドレスが不正/i.test(String(response?.error||''));
          if(setup){
            note.innerHTML=`${esc(errorText({code:'ai_not_configured'}))} <button class="retry" type="button" data-ai-setup>${L('去配置 AI','Set up AI')}</button>`;
            note.querySelector('[data-ai-setup]').onclick=event=>{if(event.isTrusted&&alive()) host.openAiSettings?.();};
          } else {
            note.textContent=typeof response?.error==='string' && response.error
              ? response.error.slice(0,300) : errorText(response);
          }
        } else if(!output){
          note.textContent=L('草稿暂未通过检查，请重新生成。','The draft didn’t pass verification. Try again.');
        } else if(area.value===before){
          area.value=output;
          note.textContent='';
        } else {
          note.textContent=L('已保留你正在编辑的草稿。','Your edits were kept.');
        }
      } catch {
        if(alive()) note.textContent=L('未能生成草稿，请重试。','Could not create the draft. Try again.');
      } finally {
        flags.drafting=false;
        update();
      }
    }

    async function compose(event) {
      if(!event.isTrusted||!alive()||flags.busy||flags.drafting||!area.value.trim()||(attach?.checked&&!file)) return;
      flags.busy=true;
      update();
      const draftText=area.value;
      const image=attach?.checked?file:undefined;
      current.close();
      let response;
      try {
        response=await xp.share.postToX(image||null,draftText,{isCancelled:()=>!allowed()});
      } catch {response=null;}
      if(!allowed()) return;
      if(response?.ok) return;
      const message=response?.partial ?
        L('请到 X 检查编辑器或发布结果。','Check the composer or publishing result on X.') :
        L('未能完成此操作，草稿已保留。','Could not complete the action. Your draft was kept.');
      open(options,{draft:draftText,attach:!!image,file,message,voiceId,templateId});
    }
    fill.onclick=event=>compose(event);
    generate.onclick=event=>{if(event.isTrusted) void draft();};
    oldBack.addEventListener('click',()=>{if(allowed()) runResult();});
    if(action==='draft'&&!state.draft) void draft();
    return imagePromise;
  }

  xp.deepReadShare={open,longImage};
})(globalThis);
