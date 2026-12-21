/* 对齐 XGuru 0.1.30 src/store/xbti/art.js：照搬为基线，命名空间 XP→XAM、品牌换 X助手、消息/缓存键 xam 前缀；与原版的偏离点见文件内注，勿整文件覆盖。 */
(function(root) {
  'use strict';
  const xp=root.XAM, x=xp.xbti;
  const asset = path=>{try {return chrome.runtime.getURL(path);} catch {return '';}};
  const scene = typeId=>asset('src/store/xbti/scenes/'+(/^P(0[1-9]|1[012])$/.test(typeId)?typeId:'P03')+'.webp');
  const title = (p,en)=>en && p.typeEn || p.type;
  // round4 A 全新/升级模拟：旧版/缺字段 profile 无 tags 时原版同款写法在
  // hover/mini/canvas 直接抛错崩首屏；缺失归一为空数组，合法数据口径不变。
  const labels = (p,en)=>{const tags=Array.isArray(p?.tags)?p.tags:[];return en && Array.isArray(p?.tagsEn) && p.tagsEn.length === tags.length ? p.tagsEn : tags;};
  // X serves separate files for its small UI thumbnails. Never scale those up
  // unless both the original and the large square variant are unavailable.
  function avatarSources(raw) {
    let url;
    try {url=new URL(raw);} catch {return [];}
    if (url.origin!=='https://pbs.twimg.com' || url.username || url.password ||
        !/^\/(?:profile_images\/\d+|sticky\/default_profile_images)\/[\w.-]+$/.test(url.pathname)) return [];
    url.hash='';
    const fallback=url.href;
    url.searchParams.delete('name');
    const suffix=/_(?:mini|normal|bigger|reasonably_small|(?:\d{2,4})?x\d{2,4})(?=\.[a-z0-9]+$|$)/i;
    url.pathname=url.pathname.replace(suffix,'');
    const original=url.href;
    url.pathname=url.pathname.replace(/(\.[a-z0-9]+)?$/i,'_400x400$1');
    return [...new Set([original,url.href,fallback])];
  }
  function showAvatar(img,raw) {
    const sources=avatarSources(raw);
    sources.push(asset('icons/icon128.png'));
    function next() {
      if (!sources.length) return;
      img.onerror=sources.length>1 ? next : null;
      img.src=sources.shift();
    }
    next();
  }
  // 原版 share.loadBitmap（content/share.js）失败/超时一律返回 null 不抛错，
  // draw/loadAvatar 的回退链按此契约写；咱们适配层 loadBitmap 失败抛错，
  // 在 xbti 边界收敛回原版契约（适配层对齐后本垫片可删，行为不变）。
  const loadBitmap=(url,signal)=>Promise.resolve()
    .then(()=>xp.share.loadBitmap(url,signal)).catch(()=>null);
  async function loadAvatar(raw,signal) {
    for (const url of avatarSources(raw)) {
      if (signal.aborted) break;
      const photo=await loadBitmap(url,signal);
      if (photo) return photo;
    }
    return null;
  }

  function fit(c,text,width) {
    const chars=Array.from(String(text));
    if (c.measureText(chars.join('')).width<=width) return text;
    while (chars.length && c.measureText(chars.join('')+'…').width>width) chars.pop();
    return chars.join('')+'…';
  }

  // Exactly the same bitmap is previewed, downloaded and sent to the composer.
  async function draw(profile,avatar,en) {
    const load = loadBitmap;
    const signal = AbortSignal.timeout(10000);
    const [bg,photo,logo]=await Promise.all([load(scene(profile.typeId),signal),loadAvatar(avatar,signal),
      load(asset('icons/icon128.png'),signal)]);
    if (!bg) x.fail('art');
    const canvas=document.createElement('canvas');
    canvas.width=1440; canvas.height=900;
    const c=canvas.getContext('2d');
    c.drawImage(bg,0,0,1440,900);
    const wash=c.createLinearGradient(0,0,720,0);
    wash.addColorStop(0,'#fffefa8f'); wash.addColorStop(.72,'#fffefa70'); wash.addColorStop(1,'#fffefa00');
    c.fillStyle=wash; c.fillRect(0,0,720,900);
    const ink='#102344', blue='#0068cb';
    const font=(w,s)=>{ c.font=w+' '+s+'px -apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft YaHei",sans-serif'; };
    const write=(v,x,y,w,color=ink)=>{ c.fillStyle=color; c.fillText(fit(c,v,w),x,y); };
    const circle=(r,color)=>{ c.beginPath(); c.arc(144,158,r,0,2*Math.PI); c.fillStyle=color; c.fill(); };
    circle(76,'white'); circle(69,'#179fff');
    c.save(); c.clip();
    if (photo) {
      const size=Math.min(photo.width,photo.height);
      c.imageSmoothingQuality='high';
      c.drawImage(photo,(photo.width-size)/2,(photo.height-size)/2,size,size,75,89,138,138);
    }
    else {
      c.textAlign='center'; font(800,62);
      write(Array.from(profile.name || profile.handle)[0].toUpperCase(),144,180,118,'white');
    }
    c.restore();
    font(720,43); write(profile.name || profile.handle,245,151,348);
    font(500,30); write('@'+profile.handle,245,193,354,'#43556d');
    font(750,32); write(en?'MY XBTI':'我的 XBTI',78,321,480,blue);
    const type=title(profile,en);
    font(850,108);
    if (c.measureText(type).width>514) font(850,Math.floor(108*514/c.measureText(type).width));
    write(type,70,438,530);
    // Fit up to five labels into the left safe zone even with long translated tags.
    const words=labels(profile,en).slice(0,5);
    for (let row=0;row<3;row++) {
      const pair=words.slice(2*row,2*row+2);
      let left=76;
      for (const [i,label] of pair.entries()) {
        font(650,29);
        const width=pair.length===1 ? 448 : 231;
        const size=Math.max(20,Math.min(29,Math.floor(29*(width-38)/Math.max(1,c.measureText(label).width))));
        font(650,size);
        const w=Math.min(width,Math.ceil(c.measureText(label).width)+40),y=486+row*70;
        c.beginPath(); c.roundRect(left,y,w,56,28); c.fillStyle='#ffffffdf'; c.fill();
        write(label,left+20,y+28+size*.36,w-38,['#0065ba','#743bbd','#007d60'][(row*2+i)%3]);
        left+=w+12;
      }
    }
    if (logo) c.drawImage(logo,78,765,58,58);
    font(750,33); write(en?'X Helper':'X助手',148,806,317);
    for (const bitmap of [bg,photo,logo]) bitmap?.close?.();
    return canvas;
  }

  function png(canvas) {
    return new Promise((resolve,reject)=>canvas.toBlob(blob=>blob ? resolve(blob) : reject(new Error('png')),'image/png'));
  }

  Object.assign(x,{asset,scene,title,labels,avatarSources,showAvatar,draw,png});
})(globalThis);
