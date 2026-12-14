'use strict';
const fs=require('fs'),path=require('path');
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
let pass=0,fail=0;const ok=(c,n)=>{if(c)pass++;else{fail++;console.log('FAIL: '+n);}};
const wb=read('src/workbench.js'),css=read('src/workbench.css'),set=read('src/settings.js'),ct=read('src/content.js');
ok(wb.includes("openPanelSettings()"),'齿轮打开面板内设置');
ok(!wb.includes("$('xwbSetup').addEventListener('click', () => {\n      try { chrome.runtime.openOptionsPage();"),'齿轮不再直跳设置页');
for(const s of ['通用设置','小精灵设置','面板显示方式','嵌入右侧栏','悬浮弹窗','跟随浏览器','统计时区','推文流速徽章','清空数据','小精灵设定','自动弹出','推文旁快捷入口','评论区自动巡检','AI 模型','X Grok','Pro 云端','自定义 API'])
  ok(wb.includes(s),'设置页含: '+s);
ok(wb.includes('wbDraft')&&wb.includes('savePanelSettings')&&wb.includes('clearPanelData'),'草稿/保存/清空接线');
ok(wb.includes('xam_ai_sprite_state_v1'),'小精灵设定落盘到精灵状态');
ok(css.includes('.xwb-root.xwb-dock')&&css.includes('.xwb-switch'),'嵌入模式与开关样式');
ok(/\.xwb-set-segs\{[^}]*align-self:flex-start[^}]*display:inline-flex[^}]*flex-wrap:wrap/.test(css),'语言分段轨道贴合内容不撑满整行');
ok(/\.xwb-set-seg\{flex:none[^}]*padding:6px 12px/.test(css)&&!/\.xwb-set-seg\{flex:1/.test(css),'语言蓝底贴合文字宽度（非等宽flex:1）');
ok(/\.xwb-patrol-segs\{display:flex;/.test(css)&&/\.xwb-patrol-seg\{flex:1[^}]*text-align:center/.test(css)&&/\.xwb-patrol-voices\{[^}]*flex-wrap:nowrap[^}]*overflow-x:auto/.test(css),'巡检分段等宽居中、chips单行横滑');
ok(/\.xwb-set-tab\{[^}]*justify-content:center[^}]*text-align:center/.test(css),'通用/小精灵设置按钮文字居中');
ok(wb.includes('xwb-set-persona-card')&&wb.includes('MASCOT_MINI_SVG')&&wb.includes('创作小精灵将严格遵循自定义的创作设定要求')&&wb.includes('例如：口语化短句'),'小精灵设定卡图标标题说明示例占位');
ok(css.includes('.xwb-set-persona-card')&&css.includes('.xwb-set-persona-icon'),'小精灵设定卡样式');
ok(set.includes("wbDisplayMode: 'float'")&&set.includes("timezone: 'Asia/Shanghai'")&&set.includes('aiSpriteTweetEntry')&&set.includes('aiEngineMode'),'设置默认值');
ok(ct.includes('xam-sprite-entry')&&ct.includes('aiSpriteTweetEntry'),'推文旁快捷入口接线');
const bg=read('src/background.js'),mf=read('manifest.json');
ok(wb.includes("a === 'set-full'")&&wb.includes("sendMessage({ type: 'xam_open_options' }"),'打开完整设置经后台消息打开options页');
ok(!wb.includes('chrome.runtime.openOptionsPage()'),'工作台内容脚本不直调openOptionsPage（内容脚本无此API）');
ok(bg.includes("msg.type === 'xam_open_options'")&&bg.includes('chrome.runtime.openOptionsPage'),'后台处理xam_open_options并打开设置页');
ok(mf.includes('"options_page": "src/options.html"'),'manifest声明options页');
console.log(pass+' pass, '+fail+' fail');if(fail)process.exit(1);
// 会员页 + 写作面板跟随（追加断言，独立计数输出）
(function(){
  let p2=0,f2=0;const ok2=(c,n)=>{if(c)p2++;else{f2++;console.log('FAIL: '+n);}};
  const sf=read('src/ai-sprite-front.js');
  for(const s of ['¥18','¥45','¥128','xhelper.yoxp.com/pricing','mem-activate','License','renderMembership'])
    ok2(wb.includes(s),'会员页含: '+s);
  ok2(!wb.includes('终身 ¥')&&!wb.includes('¥288'),'会员页无终身价');
  ok2(sf.includes('bindFollowCard')&&sf.includes('ResizeObserver')&&sf.includes('childList: true'),'跟随重绑/尺寸观察');
  ok2(sf.includes("if (document.getElementById('xam-workbench-root')) startFollow();"),'任意入口跟随主面板');
  console.log('member/follow: '+p2+' pass, '+f2+' fail');
  if(f2)process.exit(1);
})();
