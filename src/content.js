/**
 * 注入到页面中的桥接脚本。
 *
 * 负责创建/显示云窗、与后台通信、读取本地最近记录。
 */
(() => {
  "use strict";

  // 同一页面重复注入时只复用已有实例。
  if (globalThis.__cloudWindowDictBridge) {
    globalThis.__cloudWindowDictBridge.show();
    return;
  }

  const UI = globalThis.CloudWindowDictUI;
  if (!UI || typeof UI.create !== "function") {
    console.error("[云窗词典] UI 脚本未加载");
    return;
  }

  const browserRuntime = globalThis.browser?.runtime;
  const isFirefox =
    browserRuntime?.getURL?.("")?.startsWith("moz-extension:") === true;
  const runtime = isFirefox ? browserRuntime : globalThis.chrome?.runtime;
  if (!runtime) {
    console.error("[云窗词典] 扩展运行时不可用");
    return;
  }

  let ui = null;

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

  function ensureUI() {
    if (ui) return ui;

    ui = UI.create({
      mode: "page",
      onLookup: (word) =>
        sendMessage({ type: "CLOUD_DICT_LOOKUP", word }),
      onOpenOptions: () => {
        sendMessage({ type: "CLOUD_DICT_OPEN_OPTIONS" }).catch(() => {
          // 设置页打不开时静默失败，不影响查词。
        });
      },
      onClearHistory: () =>
        sendMessage({ type: "CLOUD_DICT_HISTORY_CLEAR" }),
    });

    return ui;
  }

  async function loadRecent() {
    try {
      const response = await sendMessage({ type: "CLOUD_DICT_HISTORY_GET" });
      if (response?.ok && Array.isArray(response.recent)) {
        ensureUI().setRecent(response.recent);
      }
    } catch {
      // 读取历史失败不影响查询。
    }
  }

  function show() {
    const instance = ensureUI();
    loadRecent();
    instance.show();
  }

  function toggle() {
    const instance = ensureUI();
    if (instance.isVisible()) {
      instance.hide();
      return;
    }
    loadRecent();
    instance.show();
  }

  function handleRuntimeMessage(message, _sender, sendResponse) {
    if (!message || typeof message.type !== "string") return false;

    switch (message.type) {
      case "CLOUD_DICT_PING":
        sendResponse({ ok: true });
        return false;

      case "CLOUD_DICT_SHOW":
        show();
        sendResponse({ ok: true });
        return false;

      case "CLOUD_DICT_TOGGLE":
        toggle();
        sendResponse({ ok: true });
        return false;

      default:
        return false;
    }
  }

  const onMessage = (
    isFirefox ? browserRuntime : globalThis.chrome.runtime
  ).onMessage;
  onMessage.addListener(handleRuntimeMessage);

  globalThis.__cloudWindowDictBridge = {
    show,
    toggle,
    focus() {
      ensureUI().focus();
    },
  };
})();
