/* X助手 · 后台版本检查（对齐 XGuru 商店版 0.1.26 src/store/update-check/background.js，
 * 逻辑/数值照搬；品牌与端点适配见下）
 * 诚实降级（服务器依赖未就绪）：
 * 1) MANIFEST_URL 指向 xhelper.pages.dev/version.json，该文件服务端尚未上线，
 *    该域在 host_permissions 内可达；404/网络失败时
 *    fetch 失败走原版退避（6/12/24h），'available' 状态不会产生，不假装有新版。
 *    服务端上线 version.json（{version,notes:{zh,en,ja},storeUrl,downloadUrl}）
 *    后自动生效，无需改代码。
 * 2) STORE_ID 未定（未上架/ID 未回填，与 workbench.js reviewUrl 同口径）：channel
 *    恒为 'zip'，requestUpdateCheck 商店通道不触发；'ready' 仍由原生
 *    onUpdateAvailable 驱动、'upgraded' 由 onInstalled 驱动，均不依赖服务器。
 *    上架后回填 STORE_ID 即切商店通道。ZIP 下载口径为 GitHub 仓库 releases。 */
(function (root) {
  'use strict';

  const ALARM = 'xam-version-check';
  const MANIFEST_URL = 'https://xhelper.pages.dev/version.json';
  const STORE_ID = ''; // 待上架回填（降级说明见文件头）
  const STORE_URL = STORE_ID ? `https://chromewebstore.google.com/detail/${STORE_ID}` : '';
  const ZIP_URL = 'https://github.com/ilostindream/X-Helper/releases';
  const TIMEOUT_MS = 3500;

  const getUS = () => (root.XAM && root.XAM.updateState)
    || (typeof require === 'function' ? require('./update-state-core.js') : null);

  function detectChannel(api) {
    return STORE_ID && api?.runtime?.id === STORE_ID ? 'store' : 'zip';
  }

  function requestStoreUpdateCheck(api) {
    return new Promise((resolve) => {
      if (typeof api?.runtime?.requestUpdateCheck !== 'function') {
        resolve(null);
        return;
      }
      try {
        const ret = api.runtime.requestUpdateCheck((status, details) => {
          resolve(status ? { status, details } : null);
        });
        if (ret && typeof ret.then === 'function') {
          ret.then((res) => resolve(res || null), () => resolve(null));
        }
      } catch (_) {
        resolve(null);
      }
    });
  }

  let inflight = null;

  async function checkOnce(api, opts) {
    const browser = api || (typeof chrome !== 'undefined' ? chrome : null);
    const US = getUS();
    if (!US || !browser?.storage?.local || !browser?.runtime?.getManifest) return null;
    if (inflight) return inflight;

    const run = (async () => {
      const o = opts || {};
      const now = typeof o.now === 'number' && Number.isFinite(o.now) ? o.now : Date.now(); // 第三十四轮 E：now 只认数字，null 不经 Number() 洗成 0（退避判定全错位）
      const fetchFn = o.fetchFn || (typeof fetch === 'function' ? fetch : null);
      if (!fetchFn) return null;

      const got = await browser.storage.local.get(US.STORAGE_KEY);
      const prev = US.normalizeState(got?.[US.STORAGE_KEY]);
      if (o.force !== true && !US.shouldCheckRemote(prev, now)) return prev; // 第三十六轮 E：force 只认 true，'false' 字符串不再绕过退避强检

      const currentVersion = browser.runtime.getManifest()?.version || '';
      const channel = detectChannel(browser);
      const commit = (change) => US.transact(browser.storage.local, change); // 0.1.30
      const headers = {};
      if (prev.etag) headers['if-none-match'] = prev.etag;

      const controller = typeof AbortController === 'function' ? new AbortController() : null;
      const timer = controller ? setTimeout(() => controller.abort(), typeof o.timeoutMs === 'number' && Number.isFinite(o.timeoutMs) && o.timeoutMs > 0 ? o.timeoutMs : TIMEOUT_MS) : null; // 第三十四轮 E：负超时不再立即 abort；第三十六轮 E：Infinity 经 setTimeout 溢出变 1ms 立即 abort，同回默认
      try {
        const res = await fetchFn(o.url || MANIFEST_URL, {
          method: 'GET',
          headers,
          cache: 'no-cache',
          // 第二十四轮 E：与 README/STORE「不带 Cookie」口径对齐
          // （原版未写，SW 同源默认本就不带站 Cookie，此为显式纵深，
          // 同 background xrFetch 的 credentials/referrerPolicy）
          credentials: 'omit',
          referrerPolicy: 'no-referrer',
          signal: controller ? controller.signal : undefined,
        });
        const respEtag = res?.headers?.get?.('etag') || '';
        if (res.status === 304) {
          return commit((st) => US.applyRemoteCheckNotModified(st, now, respEtag));
        }
        if (!res.ok) {
          return commit((st) => US.applyRemoteCheckFailure(st, now));
        }
        // 第二十四轮 E：回包封顶 4M 再 parse（与 background bridge/pro/xr
        // 同口径）；无 text 的测试替身回退 json()，真实 Response 走封顶路。
        const data = typeof res.text === 'function'
          ? JSON.parse((await res.text()).slice(0, 4000000))
          : await res.json();
        const remote = {
          version: data?.version,
          notes: data?.notes,
          storeUrl: data?.storeUrl || STORE_URL,
          downloadUrl: data?.downloadUrl || ZIP_URL,
          etag: respEtag || prev.etag,
        };
        const next = US.applyRemoteManifest(prev, currentVersion, remote, channel, now);
        let readyVer = '';
        if (channel === 'store' && next.status === 'available' && US.compareSemver(next.latestVersion, currentVersion) > 0) {
          const checkRes = await requestStoreUpdateCheck(browser);
          if (checkRes?.status === 'update_available') {
            readyVer = US.cleanVersion(checkRes.details?.version) || next.latestVersion;
          }
        }
        return commit((st) => {
          if (st.status === 'ready' && US.compareSemver(st.latestVersion, remote.version) > 0) {
            return US.applyRemoteCheckNotModified(st, now, respEtag);
          }
          const fresh = US.applyRemoteManifest(st, currentVersion, remote, channel, now);
          return readyVer ? US.applyNativeUpdateAvailable(fresh, currentVersion, readyVer, now) : fresh;
        });
      } catch (_) {
        return commit((st) => US.applyRemoteCheckFailure(st, now)).catch(() => null);
      } finally {
        if (timer) clearTimeout(timer);
      }
    })();

    inflight = run.finally(() => { inflight = null; });
    return inflight;
  }

  function install(api) {
    const browser = api || (typeof chrome !== 'undefined' ? chrome : null);
    if (!browser?.alarms?.onAlarm || !browser?.storage?.local) return null;
    const delayInMinutes = 2 + Math.floor(Math.random() * 4);
    // install 随每次 SW 唤醒执行：无条件 create 会把已排期的 alarm 推迟
    // 2-6 分钟，用户活跃期 SW 频繁唤醒时 6h 周期检查可能永远等不到触发。
    // 已有同名 alarm 直接沿用其排期，只在缺失时创建（周期口径不变）。
    let alarmCreated = false;
    const createAlarm = () => {
      if (alarmCreated) return; alarmCreated = true; // 回调与 Promise 双路只建一次
      try {
        browser.alarms.create(ALARM, { delayInMinutes, periodInMinutes: 360 });
      } catch (_) {}
    };
    try {
      if (typeof browser.alarms.get === 'function') {
        const got = browser.alarms.get(ALARM, (existing) => { if (!existing) createAlarm(); });
        if (got && typeof got.then === 'function') got.then((existing) => { if (!existing) createAlarm(); }, createAlarm);
      } else createAlarm();
    } catch (_) { createAlarm(); }
    const wake = () => checkOnce(browser).catch(() => {});
    browser.alarms.onAlarm.addListener((alarm) => {
      if (alarm && alarm.name === ALARM) wake();
    });
    browser.runtime?.onStartup?.addListener?.(wake);
    browser.runtime?.onInstalled?.addListener?.(wake);
    return { checkOnce: (opts) => checkOnce(browser, opts) };
  }

  if (typeof chrome !== 'undefined' && chrome.alarms && chrome.runtime && typeof module === 'undefined') {
    install(chrome);
  }

  const mod = { ALARM, MANIFEST_URL, STORE_ID, STORE_URL, ZIP_URL, detectChannel, checkOnce, install };
  if (typeof module !== 'undefined' && module.exports) module.exports = mod;
  else (root.XAM ||= {}).updateCheck = mod;
})(globalThis);
