/* 对齐 XGuru 0.1.30 src/store/xbti/recommend.js：照搬为基线，命名空间 XP→XAM、品牌换 X助手、消息/缓存键 xam 前缀；与原版的偏离点见文件内注，勿整文件覆盖。 */
// Private, on-device matching. Never persist a creator's profile on a radar item.
(function(root) {
  'use strict';
  const x=root.XAM.xbti;
  // Keys refer to the catalog, independent of the UI language. Use phrases,
  // not the individual tokens of a label (AI writing != AI coding).
  const aliases={
    I01:['indie hacker','indie developer'], D01:['vibe coding','AI coding','AI 辅助编程','Claude Code','Codex'],
    D02:['n8n','AI 工作流','agent workflow','AI workflow','自动化工作流'],
    D03:['AI agent','AI agents','智能体'], D04:['大语言模型','LLM','LLMs'],
    D07:['开源项目','open source'], D09:['产品出海','网站出海'], D10:['自媒体运营'],
    D11:['X 涨粉','推特运营','X 增长','Twitter growth','X monetization'],
    D17:['股市','stock market'], D18:['Web3','比特币','Bitcoin'], D21:['摄影作品','影像作品'],
    D23:['旅行','旅行攻略','travel guide'], D32:['SEO'], D36:['ETF'], D44:['找工作','招聘'],
    Q08:['Grok'], Q12:['agent skills','Claude Skills'], Q24:['Twitter','推特','X 平台'],
    Q28:['AI 辅助写作'], Q29:['文生图','AI 画图','text to image'],
    Q31:['浏览器扩展','Chrome extension','Chrome 插件'], Q32:['open source'],
    Q36:['创作者分成','X 收益'], Q40:['podcasts'], Q41:['摄影作品'],
    S01:['自动化工作流','workflow automation'], S02:['开发插件','extension development'],
    F01:['亲测','实测','hands on review'], F02:['教程','step by step','tutorial'],
    F03:['case study'], F04:['build in public'], F08:['复盘','retrospective']
  };
  function phrase(value) {
    const text=String(value||'').normalize('NFKC').trim();
    if (text.length<2 || /^(ai|ml|x|app|post|tech)$/i.test(text)) return null;
    const part=text.replace(/[.*+?^$()|[\]\\]/g,'\\$&').replace(/[\s-]+/g,'[\\s-]*');
    const left=/^[a-z0-9]/i.test(text)?'(?<![a-z0-9_])':'';
    const right=/[a-z0-9]$/i.test(text)?'(?![a-z0-9_])':'';
    return new RegExp(left+part+right,'i');
  }
  function content(post) {
    return [post?.text,post?.translatedText,post?.articleTitle,post?.title,post?.noteExcerpt]
      .filter(t=>typeof t==='string').map(t=>t.slice(0,1800)).join('\n')
      .normalize('NFKC').replace(/https?:\/\/\S+|@[a-z0-9_]+/gi,' ');
  }
  function matcher(profile,en=false) {
    if (!profile?.confirmed || !profile.tags?.length) return;
    const rules=profile.tags.slice(0,5).map((tag,i)=>{
      const id=profile.tagIds?.[i]||'';
      const translated=profile.tagsEn?.[i];
      return {label:en && translated || tag,weight:/^[IF]/.test(id)?4:8,
        patterns:[tag,translated,...(aliases[id]||[])].map(phrase).filter(Boolean)};
    }).sort((a,b)=>b.weight-a.weight);
    return post=>{
      let best;
      const seen=new Set();
      for (const [text,scale] of [[content(post),1],[content(post?.quoted),.75]]) {
        if (!text) continue;
        for (const rule of rules) {
          const cue=rule.patterns.map(pattern=>pattern.exec(text)?.[0]).find(Boolean);
          if (!cue) continue;
          const weight=rule.weight*scale;
          seen.add(cue.toLowerCase().replace(/[\s-]/g,''));
          if (!best || weight>best.weight) best={label:rule.label,weight,cue};
        }
      }
      if (best && seen.size>1) best.weight+=2;
      return best;
    };
  }
  x.matcher=matcher;
})(globalThis);
