/* 对齐 XGuru 0.1.36 src/store/share-highlights.js：照搬（原版编辑器内嵌高光计算抽出，
 * summary 回退放宽至 impV），仅命名空间换咱们的。纯本地计算：固定窗口、同完整 UTC 日结尾、缺日不跳不挪。 */
(function(root) {
  'use strict';
  const format=n=>n.toLocaleString('en-US');
  const DAY=86400000;
  // Fixed windows ending on the same completed UTC day. Never skip holes
  // or move the endpoint backwards to find a more flattering comparison.
  function highlight(acct,model) {
    if(!acct || typeof acct!=='object' || !model || typeof model!=='object') return null;
    const trend=model.trendTotal;
    const end=Date.parse(trend?.to);
    if(!Number.isFinite(end)) return null;
    const synced=acct.updated?.overview;
    const offset=trend.estimated || (synced>0 && synced<end+DAY) ? 1 : 0;
    const key=i=>new Date(end-(offset+i)*DAY).toISOString().slice(0,10);
    const rows=Array.from({length:60},(_,i)=>acct.daily?.[key(i)]);
    const read=(metric,start,days)=>{
      const values=rows.slice(start,start+days).map(row=>row?.[metric]);
      return values.every(n=>Number.isSafeInteger(n)&&n>=0)?values.reverse():null;
    };
    const total=series=>series.reduce((sum,n)=>sum+n,0);
    let summary=null;
    for(const days of [7,14,30,3]){
      for(const metric of ['imp','impV']){
        const current=read(metric,0,days);
        if(!current) continue;
        const sum=total(current);
        if(!Number.isSafeInteger(sum)) continue;
        const base={metric,days,current,sum,from:key(days-1),to:key(0)};
        if(days===7 && (metric==='imp' || rows.slice(0,7).every(row=>row?.imp==null))) summary={...base,previous:null,prev:null,delta:null,pct:null};
        const previous=read(metric,days,days);
        if(!previous) continue;
        const prev=total(previous), delta=sum-prev;
        if(!Number.isSafeInteger(prev)||delta<=0) continue;
        const rate=prev?100*delta/prev:null;
        const pct=rate===null?null:rate<0.1?'<0.1%':format(Math.round(rate*10)/10)+'%';
        return {...base,previous,prev,delta,pct};
      }
    }
    return summary;
  }

  function metricName(stats,zh) {
    return stats?.metric==='impV'?(zh?'认证曝光':'verified views'):(zh?'曝光':'views');
  }
  function changeText(stats,zh) {
    if(!stats || typeof stats!=='object') return '';
    const {days,delta,pct,sum}=stats, metric=metricName(stats,zh);
    // 畸形 stats（非 highlight 出口）不抛、不把字符串字段拼进文案
    if(!Number.isSafeInteger(days)||days<=0||!Number.isSafeInteger(sum)||sum<0) return '';
    if(delta && (!Number.isSafeInteger(delta)||delta<0)) return '';
    if(!delta) return zh?`近 ${days} 天有 ${format(sum)} 次${metric}。`:`I got ${format(sum)} ${metric} in the last ${days} days.`;
    const count=format(delta);
    if(zh) {
      const rate=pct&&/^(<0\.1%|[\d,]+(\.\d+)?%)$/.test(pct)?`，涨了 ${pct.replace('<','不到 ')}`:'';
      return `这 ${days} 天比前 ${days} 天多了 ${count} 次${metric}${rate}！`;
    }
    return `I got ${count} more ${metric} in the last ${days} days than in the previous ${days}${pct&&/^(<0\.1%|[\d,]+(\.\d+)?%)$/.test(pct)?', up '+pct:''}.`;
  }

  const api={highlight,metricName,changeText};
  (root.XAM ||= {}).shareHighlights=api;
  if(typeof module!=='undefined' && module.exports) module.exports=api;
})(globalThis);
