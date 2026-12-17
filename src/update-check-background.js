/* X助手 · 后台版本检查（对齐 XGuru 商店版 0.1.26 src/store/update-check/background.js，
 * 逻辑/数值照搬；品牌与端点适配见下）
 * 诚实降级（服务器依赖未就绪）：
 * 1) MANIFEST_URL 指向 xhelper.pages.dev/version.json，该文件服务端尚未上线，
 *    且该域仅在 optional_host_permissions（用户配对 Pro 时才授权）；未授权/404 时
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
      const now = Number.isFinite(Number(o.now)) ? Number(o.now) : Date.now();
      const fetchFn = o.fetchFn || (typeof fetch === 'function' ? fetch : null);
      if (!fetchFn) return null;

      const got = await browser.storage.local.get(US.STORAGE_KEY);
      const prev = US.normalizeState(got?.[US.STORAGE_KEY]);
      if (!o.force && !US.shouldCheckRemote(prev, now)) return prev;

      const currentVersion = browser.runtime.getManifest()?.version || '';
      const channel = detectChannel(browser);
      const headers = {};
      if (prev.etag) headers['if-none-match'] = prev.etag;

      const controller = typeof AbortController === 'function' ? new AbortController() : null;
      const timer = controller ? setTimeout(() => controller.abort(), Number(o.timeoutMs) || TIMEOUT_MS) : null;
      try {
        const res = await fetchFn(o.url || MANIFEST_URL, {
          method: 'GET',
          headers,
          cache: 'no-cache',
          signal: controller ? controller.signal : undefined,
        });
        const respEtag = res?.headers?.get?.('etag') || '';
        if (res.status === 304) {
          const next = US.applyRemoteCheckNotModified(prev, now, respEtag);
          await browser.storage.local.set({ [US.STORAGE_KEY]: next });
          return next;
        }
        if (!res.ok) {
          const next = US.applyRemoteCheckFailure(prev, now);
          await browser.storage.local.set({ [US.STORAGE_KEY]: next });
          return next;
        }
        const data = await res.json();
        const remote = {
          version: data?.version,
          notes: data?.notes,
          storeUrl: data?.storeUrl || STORE_URL,
          downloadUrl: data?.downloadUrl || ZIP_URL,
          etag: respEtag || prev.etag,
        };
        let next = US.applyRemoteManifest(prev, currentVersion, remote, channel, now);
        if (channel === 'store' && next.status === 'available' && US.compareSemver(next.latestVersion, currentVersion) > 0) {
          const checkRes = await requestStoreUpdateCheck(browser);
          if (checkRes?.status === 'update_available') {
            const readyVer = US.cleanVersion(checkRes.details?.version) || next.latestVersion;
            next = US.applyNativeUpdateAvailable(next, currentVersion, readyVer, now);
          }
        }
        await browser.storage.local.set({ [US.STORAGE_KEY]: next });
        return next;
      } catch (_) {
        const next = US.applyRemoteCheckFailure(prev, now);
        await browser.storage.local.set({ [US.STORAGE_KEY]: next }).catch(() => {});
        return next;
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
    try {
      browser.alarms.create(ALARM, { delayInMinutes, periodInMinutes: 360 });
    } catch (_) {}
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
