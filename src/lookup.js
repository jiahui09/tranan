/**
 * 独立查询小窗入口。核心交互与页面内云窗共用 cloud-ui.js。
 */
(() => {
  "use strict";

  const UI = globalThis.CloudWindowDictUI;
  if (!UI || typeof UI.create !== "function") {
    document.body.textContent = "云窗词典加载失败，请重新打开。";
    return;
  }

  const browserRuntime = globalThis.browser?.runtime;
  const isFirefox =
    browserRuntime?.getURL?.("")?.startsWith("moz-extension:") === true;
  const runtime = isFirefox ? browserRuntime : globalThis.chrome?.runtime;

  if (!runtime) {
    document.body.textContent = "云窗词典运行时不可用。";
    return;
  }

  function sendMessage(message) {
    if (isFirefox) {
      return browserRuntime.sendMessage(message);
    }

    return new Promise((resolve, reject) => {
      try {
        globalThis.chrome.runtime.sendMessage(message, (response) => {
          const lastError = globalThis.chrome.runtime.lastError;
          if (lastError) {
            reject(new Error(lastError.message || "扩展后台无响应"));
            return;
          }
          resolve(response);
        });
      } catch (error) {
        reject(error);
      }
    });
  }

  const ui = UI.create({
    mode: "window",
    onLookup: (word) => sendMessage({ type: "CLOUD_DICT_LOOKUP", word }),
    onOpenOptions: () => {
      sendMessage({ type: "CLOUD_DICT_OPEN_OPTIONS" }).catch(() => {});
    },
    onClearHistory: () =>
      sendMessage({ type: "CLOUD_DICT_HISTORY_CLEAR" }),
    onClose: () => {
      try {
        window.close();
      } catch {
        // ignore
      }
    },
  });

  ui.show();

  sendMessage({ type: "CLOUD_DICT_HISTORY_GET" })
    .then((response) => {
      if (response?.ok && Array.isArray(response.recent)) {
        ui.setRecent(response.recent);
      }
    })
    .catch(() => {
      // 历史记录读取失败不影响查询。
    });
})();
