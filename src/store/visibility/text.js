/* 对齐 XGuru 0.1.45 src/store/visibility/text.js：照搬为基线，原版命名空间→XAM；
 * 与原版的偏离点见文件内注，勿整文件覆盖。
 * 偏离（本地降级，Stone 2026-12-24 要求完整移植但不接 原版服务端域名 服务端）：
 *  - T 增第三参 ja（三语同步，咱们 L3 口径；原版只有 zh/en 两参）；
 *  - people 项本地走搜索建议接口（bridge-core judgeTypeahead 同口径），
 *    found/missing 文案如实写「搜索建议」，不冒充原版服务端用户搜索页抽样；
 *  - reply/ranking 本地无可靠判定（本人会话内自见回复，判不了对他人可见性），
 *    固定 unknown，reason 如实说明需服务端公开抽样，不假造结果；
 *  - quota 改 localMeta（本地自查无服务端配额）；login_required/pro_required
 *    文案去原版品牌；note 改本地口径并由 panel 实际渲染（原版未渲染）。 */
// Shared, user-facing assessment of the observations returned by the service.
(function(root) {
  function visibilityText(T) {
    const checks=[
      ['people',T('用户搜索','People search','ユーザー検索'),T('搜索用户名能否找到你','Does your account appear?','ユーザー名で見つかるか')],
      ['post',T('帖子收录','Post search','投稿検索'),T('公开帖子能否被搜到','Is a recent post searchable?','公開投稿が検索できるか')],
      ['reply',T('回复可见性','Reply visibility','返信の可視性'),T('原帖下能否看到你的回复','Is a reply visible in context?','元投稿で返信が見えるか')],
      ['ranking',T('回复排序','Reply ranking','返信の並び順'),T('对比默认和最新排序','Compare relevant and recent replies','おすすめ順と新着順の比較')],
    ];
    const found={
      // 本地降级：搜索建议命中，不等于原版用户搜索页抽样命中，文案如实区分
      people:T('在搜索建议中找到了这个账号（本地自查，未做用户搜索页抽样）。','Found the profile in search suggestions (local check; People search page not sampled).','検索候補でアカウントが見つかりました（ローカル確認、ユーザー検索ページは未抽出）。'),
      post:T('在最新搜索结果中找到了这条帖子。','The sampled post appeared in Latest search.','新着検索で投稿が見つかりました。'),
      reply:T('在原帖下找到了这条回复。','The sampled reply appeared under the original post.','元投稿で返信が見つかりました。'),
      ranking:T('在默认排序的首页中看到了这条回复。','The reply appeared on the first page sorted by relevance.','おすすめ順の1ページ目で返信が見えました。'),
    };
    const missing={
      people:T('搜索建议中没有列出该账号，可能是搜索建议封禁，也可能是账号太小排不上来（近似判断）。','The profile was absent from search suggestions. It may be suggestion-banned, or simply too small to rank (approximate).','検索候補にアカウントがありません。候補制限の可能性もありますが、小規模で順位に入らないだけかもしれません（近似判断）。'),
      post:T('最新搜索首页未找到抽查的帖子，收录可能有延迟。','The sampled post was absent from the first search page. Indexing can take time.','新着検索の1ページ目に投稿がありません。反映に時間がかかる場合があります。'),
      reply:T('两种排序的首页都没看到这条回复，可能在更后面。','The reply may appear beyond the first page in either sort order.','どちらの並び順でも1ページ目に返信がありません。後方にある可能性があります。'),
      ranking:T('这条回复在最新排序中可见，在默认排序的首页没有出现。','Visible in recent replies but absent from the first page sorted by relevance.','新着順では見えますが、おすすめ順の1ページ目にはありません。'),
    };
    const label=v=>v==='found'?T('正常','Found','正常'):v==='unknown'?T('暂无法判断','Inconclusive','判定不可'):T('需关注','Review','要確認');
    // 本地降级：reply/ranking 的 unknown 不是样本不足，是本地判不了，原因分开写
    const localUnknown={
      reply:T('回复对他人是否可见需服务端公开抽样，本地会话内只能看到自己的回复，本次未做判定。','Whether others see your replies needs server-side public sampling; your own session always shows them. Not judged locally.','返信が他人に見えるかはサーバーの公開抽出が必要です。自分のセッションでは常に見えるため、ローカルでは判定しません。'),
      ranking:T('回复排序对比需服务端公开抽样，本地无法可靠判断，本次未做判定。','Reply ranking comparison needs server-side public sampling and cannot be judged reliably locally.','返信の並び順比較はサーバーの公開抽出が必要で、ローカルでは確実に判定できません。'),
    };
    const reason=(k,v)=>v==='unknown'?(localUnknown[k]||T('样本不足或本次无法获取结果，请稍后复查。','Too little evidence. Try again later.','サンプル不足か結果を取得できませんでした。後で再確認してください。')):v==='found'?found[k]:missing[k];
    function headline(r){
      // 畸形行不编数：attention 只认非负整数，checks 缺失按无结论
      const attention=Number.isInteger(r?.attention)&&r.attention>0?r.attention:0;
      if (r?.state==='clear') return T('未发现可见性异常','No issues observed','可視性の異常なし');
      if (r?.state==='partial'||!attention) return T('部分项目暂无法判断','Incomplete sample','一部判定不可');
      if (attention===1 && r.checks?.ranking==='latest_only') return T('回复仅在最新排序中出现','Reply ranking differs','返信は新着順のみ');
      return T(attention+' 项需关注',attention+' to review',attention+' 件要確認');
    }
    const errors={
      invalid:T('请输入有效的 X 用户名或帖子链接。','Enter a valid X username or post URL.','有効な X ユーザー名か投稿リンクを入力してください。'),
      busy:T('检测请求较多，请稍后重试。','Please wait a moment before trying again.','リクエストが多いため、少し待って再試行してください。'),
      limit:T('本期检测次数已用完。','No checks left this period.','今期のチェック回数が上限に達しました。'),
      private:T('受保护的账号无法公开检测。','This account is protected.','非公開アカウントは公開チェックできません。'),
      not_found:T('未找到公开账号，请核对用户名。','Public account not found. Check the username.','公開アカウントが見つかりません。ユーザー名を確認してください。'),
      service_unavailable:T('检测服务暂不可用，请稍后再试。','The checker is unavailable. Try again later.','チェックサービスは現在利用できません。後で再試行してください。'),
      account_unavailable:T('暂时查不到这个账号的公开资料，请稍后重试。','Couldn’t retrieve this profile. Try again later.','プロフィールを取得できませんでした。後で再試行してください。'),
      post_unavailable:T('无法核实该帖及作者，请检查公开帖子链接。','Could not verify this post and author. Check the public link.','投稿と作者を確認できません。公開リンクを確認してください。'),
      account_changed:T('账号已切换，请重新打开。','Account changed. Reopen this view.','アカウントが切り替わりました。開き直してください。'),
      expired:T('保存链接已过期，请重新检测。','The saved check expired. Run another check.','保存リンクの期限が切れました。再チェックしてください。'),
      // 本地降级：无邮箱登录态，login_required 只作兜底文案，去原版品牌
      login_required:T('请确认 X 已登录后重试。','Make sure you are signed in to X and try again.','X にログインしているか確認して再試行してください。'),
      check_first:T('请先完成一次账号检测。','Check this account first.','先にアカウントをチェックしてください。'),
      mail_unavailable:T('邮件暂不可用，请选择插件提醒。','Email unavailable. Select extension reminders.','メールは利用できません。拡張機能の通知を選んでください。'),
      pro_required:T('每日自动检测需要 Pro 会员。','Daily monitoring requires Pro.','毎日の自動チェックには Pro が必要です。'),
    };
    const error=key=>errors[key]||T('暂时无法检测，请稍后重试。','Check unavailable. Please try again later.','現在チェックできません。後で再試行してください。');
    const note=T('本地自查只反映本次会话内抽样，单次变化不能证明被限流；回复可见性与排序需服务端公开抽样。','A local in-session sample cannot prove an account restriction; reply visibility and ranking need server-side public sampling.','ローカル確認はセッション内の抽出のみで、制限の証明にはなりません。返信の可視性と並び順はサーバーの公開抽出が必要です。');
    // 本地降级：无服务端配额，meta 如实写本地自查与记录保留口径（原版 quota）
    const localMeta=()=>T('本地自查不限次数，记录只存本机近 30 天','Local checks are unlimited; history stays on this device for 30 days','ローカル確認は回数無制限、履歴はこの端末に30日分のみ保存');
    function timeline(history,days,handle,today=new Date()) {
      // days 封顶防畸形回包巨额分配；history/行时间逐项验形
      days=Number.isInteger(days)?Math.min(366,Math.max(1,days)):30;
      if(!(today instanceof Date)||Number.isNaN(today.getTime())) today=new Date();
      const latest=new Map();
      for(const row of Array.isArray(history)?history:[]) {
        if(!row||typeof row.at!=='number'||!Number.isFinite(row.at)) continue;
        if(handle && row.handle && row.handle.toLowerCase()!==handle.toLowerCase()) continue;
        const key=new Date(row.at).toDateString();
        if(!latest.has(key) || row.at>latest.get(key).at) latest.set(key,row);
      }
      const legend=[['clear',T('正常','Clear','正常')],['attention',T('需关注','Review','要確認')],
        ['partial',T('待确认','Partial','未確定')],['none',T('未检测','No check','未チェック')]];
      let total=0, streak=0;
      const windowDays=Array.from({length:days},(_,i)=>{
        const day=new Date(today);
        day.setDate(today.getDate()-days+1+i);
        const row=latest.get(day.toDateString());
        if(row) total++;
        streak=row?.state==='clear'?streak+1:0;
        const stamp=[day.getMonth()+1,day.getDate()].map(n=>String(n).padStart(2,'0')).join('.');
        const label=stamp+' · '+(row?headline(row):T('未检测','Not checked','未チェック'));
        return {stamp,label,state:row?.state||'none'};
      });
      // Keep gaps between checks, but never draw empty days before the first check.
      const cells=total<3?[]:windowDays.slice(windowDays.findIndex(day=>day.state!=='none'));
      cells.forEach((cell,i)=>{
        cell.anchor=i===0 || i===Math.floor((cells.length-1)/2) || i===cells.length-1;
      });
      const count=n=>T(n+' 天',n+(n===1?' day':' days'),n+' 日');
      const title=cells.length===days?T('近 '+days+' 天健康记录','Last '+days+' days','直近'+days+'日の記録'):T('健康记录','Check history','チェック履歴');
      return {title,cells,legend,total,streak,
        stats:[[T('累计检测','Checked','累計チェック'),count(total)],[T('连续正常','Clear streak','連続正常'),count(streak)]]};
    }
    return {checks,headline,label,reason,note,error,localMeta,timeline};
  }
  if (typeof module!=='undefined' && module.exports) module.exports=visibilityText;
  else (root.XAM ||= {}).visibilityText=visibilityText;
})(globalThis);
