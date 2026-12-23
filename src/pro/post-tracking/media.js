/* 对齐 XGuru 0.1.30 src/pro/post-tracking/media.js：照搬为基线，命名空间 XP→XAM、品牌换 X助手、消息/缓存键 xam 前缀；与原版的偏离点见文件内注，勿整文件覆盖。 */
// Store-only tracking previews. Playback sources stay in the tweet graph's
// WeakMap. A video is requested only when the user opens its preview.
(function(root) {
  'use strict';
  const xp=root.XAM ||= {};
  const css=`
    .pt-thumb{position:relative;display:block;flex:none;width:84px;height:56px;border-radius:9px;
      overflow:hidden;background:#101820;color:white;text-decoration:none;isolation:isolate}
    .pt-thumb img{display:block;width:100%;height:100%;object-fit:cover}
    .pt-thumb .pt-count,.pt-thumb .pt-time{position:absolute;bottom:4px;right:4px;background:#000b;
      color:white;padding:1px 4px;border-radius:5px;font:600 11px/15px system-ui;font-variant-numeric:tabular-nums}
    .pt-thumb .pt-time{display:flex;align-items:center;gap:4px}
    .pt-time:before{content:"";border:solid transparent;border-width:4px 0 4px 7px;border-left-color:currentColor}
    .pt-player{padding:0;border:0;border-radius:16px;background:#101419;color:white;overflow:hidden;
      width:min(90vw,740px);max-height:92dvh;margin:auto;font:14px/1.4 system-ui}
    .pt-player::backdrop{background:#000a}
    .pt-player video{display:block;background:black;width:100%;max-height:78dvh}
    .pt-player>div{display:flex;align-items:center;justify-content:space-between;padding:8px 12px 8px 18px}
    .pt-player a{color:#67c1ff;text-decoration:none}
    .pt-player button{background:transparent;cursor:pointer;padding:0;border:0;font-size:24px;color:white;width:36px;height:36px}
  `;

  function select(post,sourceFor=xp.copilot?.videoSourceFor) {
    if(!post || post.unavailable || post.sensitive || post.protected || post.isRetweet) return null;
    const items=Array.isArray(post.mediaItems)?post.mediaItems.filter(item=>item && !item.sensitive):[];
    const safe=item=>/^https:\/\/pbs\.twimg\.com\//i.test(item.url);
    const movies=items.filter(item=>item.type==='video'||item.type==='gif');
    const photos=items.filter(item=>item.type==='image' && safe(item));
    const movie=movies.find(item=>sourceFor?.(item)) || movies.find(safe);
    if(!movie && !photos.length) return null;
    return {movie,poster:movie && safe(movie) ? movie.url : '',photos:photos.map(item=>item.url)};
  }

  function play(tile,src) {
    const {L}=xp.view;
    const dialog=document.createElement('dialog');
    dialog.className='pt-player';
    dialog.setAttribute('aria-label',L('视频预览','Video preview'));
    dialog.innerHTML='<div><a target="_blank" rel="noopener noreferrer"></a><button type="button">×</button></div><video controls playsinline autoplay></video>';
    const link=dialog.querySelector('a'), close=dialog.querySelector('button'), player=dialog.querySelector('video');
    link.href=tile.href;
    link.textContent=L('在 X 上播放 ↗','Watch on X ↗');
    close.setAttribute('aria-label',L('关闭','Close'));
    close.onclick=()=>dialog.close();
    dialog.onclick=e=>{if(e.target===dialog) dialog.close()};
    dialog.onclose=()=>{
      player.onerror=null;
      player.pause();
      player.removeAttribute('src');
      player.load();
      dialog.remove();
    };
    player.onerror=()=>{
      player.remove();
      link.textContent=L('视频未能加载，在 X 上播放 ↗','Video unavailable. Watch on X ↗');
    };
    tile.getRootNode().appendChild(dialog);
    dialog.showModal();
    player.src=src;
  }

  function mount(container,media,id,{inline=false}={}) {
    if(!media || !/^[1-9]\d{0,19}$/.test(id)) return;
    const {L}=xp.view;
    const {movie,poster,photos}=media;
    // Inline thumbnails already sit inside the original post link.
    const tile=document.createElement(inline?'span':'a');
    tile.className='pt-thumb';
    if(!inline) {
      tile.href='https://x.com/i/web/status/'+id;
      tile.target='_blank';
      tile.rel='noopener noreferrer';
    }
    const img=document.createElement('img');
    img.alt='';
    img.loading='lazy';
    img.decoding='async';
    img.referrerPolicy='no-referrer';
    tile.appendChild(img);
    container.appendChild(tile);
    const badge=document.createElement('span');
    const src=!inline && movie && xp.copilot.videoSourceFor(movie);
    let next=0;
    function photo() {
      if(next>=photos.length) {tile.remove();return}
      tile.onclick=null;
      tile.setAttribute('aria-label',L('查看原文','View on X'));
      badge.remove();
      if(photos.length>1) {
        badge.className='pt-count';
        badge.textContent=L(photos.length+' 图',photos.length+' images');
        tile.appendChild(badge);
      }
      img.onerror=photo;
      img.src=photos[next++];
    }
    if(!movie || (inline && !poster)) return photo();
    const time=movie.type==='gif'?'GIF':xp.radar.formatMediaDuration(movie.durationMs);
    badge.className='pt-time';
    badge.textContent=time || L('视频','Video');
    tile.appendChild(badge);
    tile.setAttribute('aria-label',src?L('播放视频','Play video'):L('打开原帖看视频','Open post to watch video'));
    if(src) tile.onclick=e=>{
      if(e.isTrusted===false) return; // 合成 click 不开播放器（同 ai-sprite gallery 口径）
      if(e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
      e.preventDefault();
      e.stopPropagation();
      play(tile,src);
    };
    // Preserve playback when the poster is unavailable. Use an attached
    // image before falling back to the play control alone.
    const moviePoster=()=>{
      if(next<photos.length) img.src=photos[next++];
      else img.remove();
    };
    img.onerror=src?moviePoster:photo;
    if(poster) img.src=poster;
    else moviePoster();
  }
  const api={css,select,mount};
  if(typeof module!=='undefined' && module.exports) module.exports=api;
  else xp.trackingMedia=api;
})(globalThis);
