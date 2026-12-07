(() => {
  "use strict";

  const browserRuntime = globalThis.browser?.runtime;
  const isFirefox =
    browserRuntime?.getURL?.("")?.startsWith("moz-extension:") === true;
  const browserApi = isFirefox ? globalThis.browser : null;
  const ext = browserApi || globalThis.chrome;

  const shortcutEl = document.getElementById("shortcut");
  const changeShortcutButton = document.getElementById("changeShortcut");
  const shortcutStatus = document.getElementById("shortcutStatus");
  const historyCount = document.getElementById("historyCount");
  const clearHistoryButton = document.getElementById("clearHistory");
  const historyStatus = document.getElementById("historyStatus");
  const versionEl = document.getElementById("version");

  const HISTORY_KEY = "recentWords";

  function setStatus(element, message, isError = false) {
    element.textContent = message;
    element.classList.toggle("error", isError);
  }

  function getAllCommands() {
    if (browserApi?.commands?.getAll) {
      return browserApi.commands.getAll();
    }

    return new Promise((resolve) => {
      ext.commands.getAll((commands) => {
        void ext.runtime.lastError;
        resolve(Array.isArray(commands) ? commands : []);
      });
    });
  }

  function openTab(url) {
    if (browserApi?.tabs?.create) {
      return browserApi.tabs.create({ url });
    }

    return new Promise((resolve, reject) => {
      ext.tabs.create({ url }, (tab) => {
        const lastError = ext.runtime.lastError;
        if (lastError) {
          reject(new Error(lastError.message || "无法打开页面"));
          return;
        }
        resolve(tab);
      });
    });
  }

  function getStorage(key) {
    if (browserApi?.storage?.local) {
      return browserApi.storage.local.get(key);
    }

    return new Promise((resolve) => {
      ext.storage.local.get(key, (result) => {
        void ext.runtime.lastError;
        resolve(result || {});
      });
    });
  }

  function removeStorage(key) {
    if (browserApi?.storage?.local) {
      return browserApi.storage.local.remove(key);
    }

    return new Promise((resolve, reject) => {
      ext.storage.local.remove(key, () => {
        const lastError = ext.runtime.lastError;
        if (lastError) {
          reject(new Error(lastError.message || "无法清空记录"));
          return;
        }
        resolve();
      });
    });
  }

  async function refreshShortcut() {
    try {
      const commands = await getAllCommands();
      const command = commands.find((item) => item.name === "lookup");
      const shortcut = (command?.shortcut || "").trim();

      shortcutEl.textContent = shortcut || "未设置";
      shortcutEl.classList.toggle("unset", shortcut === "");
    } catch {
      shortcutEl.textContent = "读取失败";
      shortcutEl.classList.add("unset");
    }
  }

  async function refreshHistoryCount() {
    try {
      const result = await getStorage(HISTORY_KEY);
      const words = result?.[HISTORY_KEY];
      const count = Array.isArray(words)
        ? words.filter((word) => typeof word === "string" && word.trim()).length
        : 0;

      historyCount.textContent =
        count > 0 ? `最近记录：${count} 个单词` : "最近记录：暂无";
    } catch {
      historyCount.textContent = "最近记录：读取失败";
    }
  }

  async function openShortcutSettings() {
    setStatus(shortcutStatus, "");

    if (browserApi?.commands?.openShortcutSettings) {
      try {
        await browserApi.commands.openShortcutSettings();
        return;
      } catch {
        // 继续尝试通用路径。
      }
    }

    if (typeof ext.commands?.openShortcutSettings === "function") {
      try {
        await ext.commands.openShortcutSettings();
        return;
      } catch {
        // 继续尝试打开 Chrome 风格地址。
      }
    }

    if (browserApi) {
      setStatus(
        shortcutStatus,
        "无法自动打开快捷键页。请在 about:addons → 扩展 → 齿轮 → 管理扩展快捷键 中修改。",
        true,
      );
      return;
    }

    try {
      await openTab("chrome://extensions/shortcuts");
    } catch {
      setStatus(
        shortcutStatus,
        "无法自动打开快捷键页。Chrome / Edge 请访问 chrome://extensions/shortcuts；Firefox 请在 about:addons 的扩展设置中管理快捷键。",
        true,
      );
    }
  }

  async function clearRecentHistory() {
    clearHistoryButton.disabled = true;
    setStatus(historyStatus, "");

    try {
      await removeStorage(HISTORY_KEY);
      setStatus(historyStatus, "已清空最近查询记录。");
      await refreshHistoryCount();
    } catch {
      setStatus(historyStatus, "清空失败，请稍后重试。", true);
    } finally {
      clearHistoryButton.disabled = false;
    }
  }

  changeShortcutButton.addEventListener("click", () => {
    openShortcutSettings();
  });

  clearHistoryButton.addEventListener("click", () => {
    clearRecentHistory();
  });

  window.addEventListener("focus", () => {
    refreshShortcut();
    refreshHistoryCount();
  });

  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) {
      refreshShortcut();
      refreshHistoryCount();
    }
  });

  try {
    versionEl.textContent = ext.runtime.getManifest().version;
  } catch {
    versionEl.textContent = "0.1.0";
  }

  refreshShortcut();
  refreshHistoryCount();
})();
