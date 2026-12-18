/* v1.9.154：收益自动同步解析层 + 接线断言。 */
const fs = require('fs');
const path = require('path');
const S = require('../src/earnings-sync-core.js');
let pass = 0, fail = 0;
const ok = (c, name) => { if (c) pass++; else { fail++; console.log('FAIL', name); } };

const overview = { data: { viewer: { result: {
  verified_follower_count: 612,
  current_time_series: [
    { timestamp: Date.UTC(2026, 11, 10) / 1000, engagement_type: 'Displayed', count: 1000, is_engaging_user_verified: true },
    { timestamp: Date.UTC(2026, 11, 10) / 1000, engagement_type: 'Displayed', count: 9000, is_engaging_user_verified: false },
    { timestamp: Date.UTC(2026, 11, 11) / 1000, engagement_type: 'Displayed', count: 2000, is_engaging_user_verified: true },
    { timestamp: Date.UTC(2026, 11, 11) / 1000, engagement_type: 'Engaged', count: 50, is_engaging_user_verified: true },
  ],
} } } };
const o = S.parseOverview(overview);
ok(o && o.verifiedFollowers === 612, 'overview vf');
ok(o.daily['2026-12-10'].imp === 10000 && o.daily['2026-12-10'].impV === 1000, 'overview daily split');
ok(S.parseOverview({}) === null, 'overview bad shape null');
const sum = S.summarize(o.daily, Date.UTC(2026, 11, 12), Date.UTC(2026, 11, 9));
ok(sum.verifiedImpressions90d === 3000 && sum.cycleVerifiedViews === 3000 && sum.cycleTotalViews === 12000, 'summarize');
ok(Math.abs(sum.verifiedRatio - 0.25) < 1e-9, 'ratio');

const content = { data: { x: { tweets_results: [{ result: {
  rest_id: '123', // 商店版 parse.js parseContent 须有 tweetId
  legacy: { full_text: 'hello world', created_at: 'Wed Dec 10 10:00:00 +0000 2026' },
  organic_metrics_total: [
    { metric_type: 'Impressions', metric_value: 52000 },
    { metric_type: 'Likes', metric_value: 800 },
  ],
} }] } } };
const posts = S.parseContent(content);
ok(posts && posts.length === 1 && posts[0].views === 52000 && posts[0].likes === 800, 'content parse');
ok(S.parseContent({}) === null, 'content bad null');

const rewards = { payouts: [{ payout_date: '2026-11-25', amount: 42.5 }, { payout_date: '2026-11-11', amount: 30 }], enrollment_status: 'enrolled' };
const r = S.parseRewards(rewards);
ok(r && r.status === 'enrolled' && r.payouts.length === 2 && r.payouts[0].date === '2026-11-25', 'rewards parse');
ok(S.parseRewards({}) === null, 'rewards bad null');

const root = path.join(__dirname, '..');
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'manifest.json'), 'utf8'));
const allJs = manifest.content_scripts.flatMap((c) => c.js);
ok(allJs.includes('src/earnings-tap.js') && allJs.includes('src/earnings-sync-core.js') && allJs.includes('src/earnings-ui.js'), 'manifest wired');
const tap = fs.readFileSync(path.join(root, 'src/earnings-tap.js'), 'utf8');
ok(/accountoverviewdailyquery/.test(tap) && /original_content_rewards/.test(tap), 'tap ops');
ok(fs.existsSync(path.join(root, 'docs/XGURU-STUDY.md')), 'study doc');
console.log(`test_v1_9_154_earnings_sync: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
