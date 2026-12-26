/* 对齐 XGuru 0.1.36 src/pro/post-deep-read/styles.js：照搬为基线，命名空间 XP→XAM；
 * write-options 补 --ok（原版由 .wrap 变量提供，咱们 dialog 自带变量集）；
 * .share-layout.no-long 为非 Pro 隐藏长图区后的单栏适配；勿整文件覆盖。 */
(function (root) {
  'use strict';

  (root.XAM ||= {}).postDeepReadStyles = `
    ${root.XAM.writingVoiceChoiceStyles || ''}
    ${root.XAM.writingStyleChoiceStyles || ''}
    ${root.XAM.share?.actionButtonStyles || ''}
    :host{all:initial;overflow-wrap:anywhere}/* 第十六轮 A 文本：偏离原版样式根 */
    *{box-sizing:border-box}
    [hidden]{display:none!important}
    dialog{
      --bg:#fff;--fg:#17202a;--muted:#536471;--border:#e1e7ed;--surface:#f6f8fb;
      --blue:#006bb0;--blue-button:#087aba;--insight:#e6f4ff;--insight-line:#2988c4;
      padding:0;width:min(1120px,calc(100% - 32px));max-width:none;max-height:calc(100dvh - 32px);
      border:1px solid var(--border);border-radius:20px;background:var(--bg);color:var(--fg);
      font:15px/1.5 -apple-system,BlinkMacSystemFont,"PingFang SC","Segoe UI",sans-serif;
      box-shadow:var(--xam-scroll-shadow,0 24px 80px #0005);overflow:hidden; /* 第三十四轮 B：滚动期阴影降级 */
    }
    dialog.dark{
      --bg:#151a21;--fg:#edf3f8;--muted:#aab9ca;--border:#303b48;--surface:#1d2631;
      --blue:#8ccfff;--blue-button:#087aba;--insight:#16354e;--insight-line:#509dd3;color-scheme:dark;
    }
    dialog[open]{display:flex;flex-direction:column}
    dialog.reading{width:min(560px,calc(100vw - 24px),calc((100dvh - 24px)*.75));aspect-ratio:3/4;max-height:calc(100dvh - 24px)}
    dialog::backdrop{background:#19233265}
    dialog.dark::backdrop{background:#02060a9e}
    header,footer{display:flex;flex:none;align-items:center;gap:10px;padding:13px 20px}
    header svg{width:38px;height:36px;flex:none}
    h2,h3,p,blockquote,ul{margin:0}
    h2{font-size:clamp(19px,3vw,24px);line-height:1.25}
    header sup{border-radius:20px;padding:1px 9px;color:#221d16;background:#ffbf30;font-weight:800;font-style:italic;line-height:20px}
    .free{display:inline-block;border-radius:20px;padding:2px 9px;background:#a8ebd9;color:#103d35;font-weight:750;white-space:nowrap;font-size:13px}
    button{cursor:pointer;border:0;font:inherit;color:inherit}
    button:focus-visible{outline:2px solid var(--blue);outline-offset:3px}
    .close{margin-inline-start:auto;flex:none;width:34px;height:34px;border-radius:50%;background:transparent;font-size:25px;line-height:1}
    .close:hover,.retry:hover{background:var(--surface)}
    main{display:block;min-height:0;overflow:auto;scrollbar-gutter:stable;padding:0 20px;overscroll-behavior:contain}
    .reading main{flex:1;scrollbar-width:thin;scrollbar-color:var(--border) transparent}
    .source{
      display:flex;align-items:center;gap:12px;min-width:0;padding:10px 12px;
      border:1px solid var(--border);border-radius:12px;background:var(--surface);
    }
    .avatar{
      position:relative;display:grid;place-items:center;flex:none;width:44px;height:44px;
      border-radius:50%;overflow:hidden;background:var(--insight);color:var(--blue);font-weight:750;
    }
    .avatar img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
    .byline{min-width:0;flex:1;overflow-wrap:anywhere}
    .byline span,.analysis-heading span{color:var(--muted);font-size:13px}
    .byline p{margin-top:2px}
    .preview{display:block;width:min(24%,150px);max-height:68px;aspect-ratio:16/9;object-fit:cover;border-radius:8px}
    .result[aria-busy="true"]{height:100%;display:grid;place-items:center;padding:12px}
    .reading-wait{display:grid;justify-items:center;gap:15px;margin-bottom:54px}
    .reading-spirit{display:grid;place-items:center;width:76px;height:76px;border-radius:24px;background:var(--insight);line-height:0}
    .reading-spirit svg{width:47px;height:45px}
    .reading-wait .status{padding:0}
    .status{padding-block:36px;text-align:center;color:var(--muted)}
    .retry{margin:0 auto 20px;display:block;padding:8px 18px;border-radius:8px;border:1px solid var(--border);background:transparent}
    .map{display:grid;justify-items:center;gap:14px;padding:18px 0}
    .insight{
      max-width:90%;text-align:center;font-size:19px;font-weight:750;overflow-wrap:anywhere;line-height:1.35;
    }
    .map-branches{width:100%;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px}
    .map-column{display:grid;align-content:start;gap:14px}
    .branch{--stroke:#7b61a8;--leaf:#f8f4fc;min-width:0;display:grid;gap:5px}
    .structure{--stroke:#486d9c;--leaf:#f4f8fd}
    .discussion{--stroke:#28746d;--leaf:#edf8f5}
    .writingAngle{--stroke:#946126;--leaf:#fff9ef}
    .dark .opening{--stroke:#ab9cdf;--leaf:#27233b}
    .dark .structure{--stroke:#86a6d5;--leaf:#202b3e}
    .dark .discussion{--stroke:#6ac7ba;--leaf:#1a322f}
    .dark .writingAngle{--stroke:#d4a46d;--leaf:#382a20}
    .branch h3{font-size:14px;color:var(--stroke);line-height:1.35}
    .branch ul{display:grid;gap:5px;list-style:none;padding:0 0 0 12px}
    .branch li{
      position:relative;padding:6px 8px;border-radius:7px;overflow-wrap:anywhere;line-height:1.35;
      font-size:13px;background:var(--leaf);
    }
    .branch li::before{content:"";position:absolute;top:-5px;bottom:0;left:-6px;width:6px;border-left:1px solid var(--stroke);opacity:.75}
    .branch li:last-child::before{bottom:50%;border-bottom:1px solid var(--stroke)}
    .branch li:not(:last-child)::after{content:"";position:absolute;top:50%;left:-6px;width:6px;border-top:1px solid var(--stroke);opacity:.75}
    .analysis{padding:12px 0 14px;border-top:1px solid var(--border)}
    .analysis h3{font-size:17px}
    blockquote{margin-top:10px;border-inline-start:3px solid var(--insight-line);padding-inline-start:10px;color:var(--blue);overflow-wrap:anywhere}
    .analysis p{margin-top:8px;overflow-wrap:anywhere}
    .citation,.reference{display:inline}
    .reference{color:inherit;text-decoration:underline dashed var(--blue) 1px;text-underline-offset:4px}
    .reference:hover,.reference:focus-visible{color:var(--blue)}
    .source-popover{
      position:fixed;z-index:3;display:flex;align-items:flex-start;gap:9px;
      width:min(302px,calc((100dvh - 24px)*.75 - 16px),calc(100vw - 40px));padding:9px;background:var(--surface);
      border:1px solid var(--border);border-radius:12px;box-shadow:0 7px 22px #0005;color:var(--fg);
    }
    .source-popover .avatar{width:32px;height:32px}
    .citation-content{min-width:0;max-height:100%;flex:1;font-size:13px;overflow:auto}
    .citation-handle{margin-inline-start:4px;color:var(--muted)}
    .citation-body{display:block;margin-top:3px;max-height:93px;overflow:auto;white-space:pre-wrap}
    .source-jump{color:var(--blue);text-decoration:none;padding-inline:4px}
    .source-popover::after{content:"";position:absolute;left:clamp(8px,var(--tip-x),calc(100% - 8px));top:100%;width:8px;height:8px;
      transform:translate(-50%,-4px) rotate(45deg);background:var(--surface);border-right:1px solid var(--border);border-bottom:1px solid var(--border)}
    footer{position:relative;justify-content:flex-end;border-top:1px solid var(--border);flex-wrap:wrap}
    .refresh{margin-inline-end:auto;background:transparent;color:var(--blue);padding:5px 0}
    .refresh-status:empty{display:none}
    .refresh-status{order:1;width:100%;font-size:13px;color:var(--muted)}
    .reading-actions{display:flex;gap:8px;max-width:100%;min-width:0;margin-inline-start:auto}
    .icon-action{display:inline-flex;align-items:center;justify-content:center;gap:7px;max-width:100%;min-width:0}
    .icon-action > svg{width:16px;height:16px;flex:none}
    .icon-action > span{min-width:0;overflow-wrap:anywhere}
    .primary,.secondary{font-weight:650;padding:9px 16px;border-radius:9px}
    .primary{background:var(--blue-button);color:#fff}
    .secondary{background:transparent;border:1px solid var(--border)}
    button:not(:disabled):hover{filter:brightness(1.12)}
    button:disabled{opacity:.45;cursor:default}
    .share-layout{display:grid;grid-template-columns:minmax(220px,.8fr) minmax(0,1.2fr);gap:20px;padding:6px 0 18px}
    .write-pane{display:flex;flex-direction:column;min-width:0;padding-inline-start:18px;border-inline-start:1px solid var(--border)}
    .long-preview h3,.write-pane h3{margin-bottom:10px}
    .long-image{min-height:140px;max-height:min(520px,62vh);overflow:auto;background:var(--surface);
      border:1px solid var(--border);border-radius:12px;display:grid;align-items:start;justify-items:center}
    .long-image img{width:min(100%,330px);display:block}
    .share-actions{display:flex;gap:8px;flex-wrap:wrap;margin-top:10px}
    .write-options{--line:var(--border);--soft:var(--surface);--mute:var(--muted);--gold:#d89e00;--bad:#c44d54;--ok:#00ba7c;margin-bottom:12px}
    .write-options .cp-voice-sec{margin-bottom:12px}
    .write-options .cp-voice-head{margin-bottom:5px}
    .write-options .cp-voice-lbl{color:var(--muted);font-size:12px;font-weight:700}
    .write-options .cp-voice-strip{flex-wrap:wrap;overflow:visible;padding:2px 0 0}
    .write-options .desk-spirit,.write-options .desk-spirit svg{display:block;width:22px;height:22px}
    .write-options .cp-tpl-row{grid-auto-flow:row;grid-template-columns:repeat(auto-fit,minmax(74px,1fr));gap:6px;margin:0}
    .write-options .cp-tpl-lb{white-space:normal;overflow-wrap:anywhere}
    .write-options .cp-tpl-default{margin-right:0}
    .dark .write-options .cp-tpl-error{color:#ff9ba1}
    .write-pane textarea{flex:1;width:100%;min-height:150px;padding:12px;color:var(--fg);background:var(--surface);
      border:1px solid var(--border);border-radius:10px;resize:vertical;font:inherit}
    .write-toolbar{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px 14px;
      margin-top:12px;padding-top:12px;border-top:1px solid var(--border)}
    .attach-label{display:flex;align-items:center;gap:6px}
    .attach-label input{margin:0;accent-color:var(--blue-button)}
    .compose-actions{display:flex;justify-content:flex-end;gap:8px;max-width:100%;margin-inline-start:auto}
    .compose-actions button.b{justify-content:center;flex:0 1 auto;min-width:0}
    .compose-actions button.b:hover{filter:none}
    .compose-actions button.b > svg{flex:none;width:15px;height:15px}
    .compose-actions button.b > span{min-width:0;overflow-wrap:anywhere}
    .share-status{margin-top:10px;color:var(--muted)}
    .share-status:empty{display:none}
    @media(max-width:720px){
      header,footer{padding-inline:14px}
      main{padding-inline:14px}
      .share-layout{grid-template-columns:minmax(0,1fr)}
      .write-pane{padding-inline-start:0;border-inline-start:0}
    }
    @media(max-width:420px){
      .reading-actions .icon-action{padding-inline:10px}
      .compose-actions{width:100%}
      .compose-actions button.b{flex:1;height:auto;min-height:40px;padding:4px 8px;gap:5px;font-size:13px;white-space:normal}
    }
    .share-layout.no-long{grid-template-columns:minmax(0,1fr)}
  `;
  root.XAM.styles=(root.XAM.styles||'')+`
    .desk-deep-read{display:grid;gap:10px}
    .desk-deep-read h4,.desk-deep-read p{margin:0}
    .desk-deep-read>.chip-xs{justify-self:start}
    .desk-deep-read input{max-width:100%;padding:8px 10px;color:inherit;background:transparent;
      border:1px solid var(--border,#81858d);border-radius:8px;font:inherit}
    .desk-deep-read-filters{display:flex;gap:4px;flex-wrap:wrap}
    .desk-deep-read-row{display:flex;align-items:center;gap:8px;text-align:start;color:inherit;
      background:transparent;border:0;border-bottom:1px solid var(--border,#81858d55);padding:8px 0;cursor:pointer}
    .desk-deep-read-row>img{width:56px;height:44px;object-fit:cover;border-radius:6px}
    .desk-deep-read-details{display:grid;gap:3px;flex:1;min-width:0}
    .desk-deep-read-row strong,.desk-deep-read-row small{overflow-wrap:anywhere}
    .desk-deep-read-row small{opacity:.8;display:flex;align-items:center;gap:4px}
    .desk-deep-read-row em{font-style:normal;font-size:10px;justify-self:start;padding:1px 5px;border-radius:4px;background:#7391ad22}
    .desk-deep-read-row .avatar{position:relative;width:16px;height:16px;display:grid;place-items:center;
      border-radius:50%;overflow:hidden;background:#5795cc35;flex:none;font-size:9px}
    .desk-deep-read-row .avatar img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
  `;
})(globalThis);
