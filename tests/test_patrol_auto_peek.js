/* 自动巡检探头触发链回归：此前只有通知页被动候选、通知接口又被跳过，探头永不弹。
 * 现在首页/通知页按间隔主动只读抓 mentions，受开关/免打扰/间隔/每日上限约束。 */
const fs = require('fs'); const path = require('path');
const root = path.join(__dirname, '..');
const rr = fs.readFileSync(path.join(root, 'src/reply-review.js'), 'utf8');
const core = require(path.join(root, 'src/reply-review-core.js'));
let pass = 0, fail = 0;
const t = (name, cond) => { if (cond) { pass++; } else { fail++; console.log('FAIL', name); } };

// 触发链：定时 tick 调用 autoCheck，首页与通知页都允许
t('tick 调用 autoCheck', rr.includes('autoCheck();'));
t('任意可见页可弹（不限首页/通知页）', !rr.includes('function onAutoRoute()') && rr.includes("document.visibilityState !== 'visible'"));
t('自动抓通知双路 All+Mentions', rr.includes('const res = await fetchPatrolDual();') && rr.includes("{ auto: true }"));
t('抓取成功后才落账', rr.indexOf('state.lastAutoCheckAt = Date.now();') > rr.indexOf('const res = await fetchMentions();'));
t('抓取失败2分钟重试不烧间隔', rr.includes("autoDiag('fetch-failed'") && rr.includes('nextAutoCheckAt = Date.now() + 2 * 60000'));
t('检查cadence最多15分钟', rr.includes('Math.min(R.normInterval ? R.normInterval(settings.replyReviewIntervalMinutes) : 60, 15)'));
t('间隔用设置值', rr.includes('normInterval(settings.replyReviewIntervalMinutes)'));
t('自动开关/频控守卫', rr.includes('settings.replyReviewAuto === false') && rr.includes('!canPeek(Date.now())'));
t('弹窗打开时不抢', rr.includes("root.querySelector('[aria-modal=\"true\"]')"));
t('自动模式不弹扫描舞台', rr.includes("if (!auto) showScanScanning('drafting');"));
t('自动空结果静默', rr.includes('if (manual) showScanResult({ empty: true });'));
t('探头配额只记一次', (rr.match(/markPeek\(Date\.now\(\), force\)/g) || []).length === 4 && // 含全 AI 账号不弹探头分支，每条执行路径仍只记一次
  !rr.includes('scanning = true; markPeek'));
t('selfHandle 未识别暂存回放', rr.includes('pendingIngest') && rr.includes('buf.forEach(ingest)'));
t('切号清候选', rr.includes('candidates = new Map(); myPosts = new Set(); currentItems = [];'));

// 频控纯逻辑：默认开、免打扰/间隔/每日上限/关闭都拦
const now = Date.now(); const today = '2026-12-15';
t('默认可巡检', core.canPeek({}, {}, now, today) === true);
t('关闭自动不巡检', core.canPeek({}, { replyReviewAuto: false }, now, today) === false);
t('免打扰中不巡检', core.canPeek({ mutedUntil: now + 3600000 }, {}, now, today) === false);
t('间隔内不巡检', core.canPeek({ lastPeekAt: now - 10 * 60000 }, { replyReviewIntervalMinutes: 60 }, now, today) === false);
t('间隔后可巡检', core.canPeek({ lastPeekAt: now - 61 * 60000 }, { replyReviewIntervalMinutes: 60 }, now, today) === true);
t('每日上限拦', core.canPeek({ peekDay: today, peekCount: 4 }, { replyReviewDailyLimit: 4 }, now, today) === false);
t('低打扰每日1批', core.canPeek({ peekDay: today, peekCount: 1 }, { replyReviewFreq: 'low' }, now, today) === false);

console.log(`test_patrol_auto_peek: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
