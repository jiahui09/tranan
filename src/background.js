/**
 * 后台事件页 / Service Worker。
 *
 * Chrome 121+ 使用 service_worker，Firefox 使用 background.scripts。
 * 同一份代码通过 browser/chrome 命名空间访问 WebExtension API。
 */

import { lookupWord, normalizeQuery } from "./dictionary.js";
import {
  HISTORY_KEY,
  mergeHistory,
  sanitizeHistory,
} from "./history.js";

const browserRuntime = globalThis.browser?.runtime;
const isFirefox =
  browserRuntime?.getURL?.("")?.startsWith("moz-extension:") === true;
const ext = isFirefox ? globalThis.browser : globalThis.chrome;

const CONTENT_FILES = ["src/cloud-ui.js", "src/content.js"];
const CACHE_LIMIT = 50;
const FALLBACK_URL = "src/lookup.html";
const FALLBACK_WINDOW_KEY = "fallbackWindowId";

const lookupCache = new Map();
const pendingByTab = new Map();
let fallbackWindowId = null;

function logError(...args) {
  console.error("[云窗词典]", ...args);
}

/* ---------------------------------------------------------------------------
 * 最近查询记录
 * ------------------------------------------------------------------------- */

async function readHistory() {
  try {
    const result = await ext.storage.local.get(HISTORY_KEY);
    return sanitizeHistory(result?.[HISTORY_KEY]);
  } catch (error) {
    logError("读取最近查询记录失败", error);
    return [];
  }
}

async function writeHistory(history) {
  try {
    await ext.storage.local.set({ [HISTORY_KEY]: history });
  } catch (error) {
    logError("写入最近查询记录失败", error);
  }
}

async function rememberWord(word) {
  const history = mergeHistory(await readHistory(), word);
  await writeHistory(history);
  return history;
}

async function clearHistory() {
  try {
    await ext.storage.local.remove(HISTORY_KEY);
  } catch (error) {
    logError("清空最近查询记录失败", error);
  }
  return { ok: true, recent: [] };
}

/* ---------------------------------------------------------------------------
 * 缓存与查询
 * ------------------------------------------------------------------------- */

function getCached(key) {
  if (!lookupCache.has(key)) return undefined;

  const value = lookupCache.get(key);
  // 刷新 LRU 顺序
  lookupCache.delete(key);
  lookupCache.set(key, value);
  return value;
}

function setCached(key, value) {
  if (lookupCache.has(key)) lookupCache.delete(key);
  lookupCache.set(key, value);

  while (lookupCache.size > CACHE_LIMIT) {
    lookupCache.delete(lookupCache.keys().next().value);
  }
}

async function handleLookup(rawWord) {
  const word = normalizeQuery(rawWord);
  if (!word) {
    return {
      ok: false,
      code: "EMPTY",
      message: "请输入要查询的英文单词。",
    };
  }

  const key = word.toLowerCase();
  const cached = getCached(key);

  if (cached) {
    return {
      ok: true,
      data: cached,
      recent: await rememberWord(cached.word || word),
      cached: true,
    };
  }

  const result = await lookupWord(word);

  if (!result.ok) return result;

  setCached(key, result.data);
  const recent = await rememberWord(result.data.word || word);

  return { ok: true, data: result.data, recent };
}

/* ---------------------------------------------------------------------------
 * 消息路由
 * ------------------------------------------------------------------------- */

async function openOptionsPage() {
  try {
    await ext.runtime.openOptionsPage();
    return { ok: true };
  } catch (error) {
    logError("打开设置页失败", error);
    return {
      ok: false,
      code: "OPEN_OPTIONS",
      message: "无法打开设置页，请在扩展管理中打开。",
    };
  }
}

async function handleMessage(message) {
  if (!message || typeof message.type !== "string") {
    return { ok: false, code: "BAD_MESSAGE", message: "无法识别的请求。" };
  }

  switch (message.type) {
    case "CLOUD_DICT_LOOKUP":
      return handleLookup(message.word);

    case "CLOUD_DICT_HISTORY_GET":
      return { ok: true, recent: await readHistory() };

    case "CLOUD_DICT_HISTORY_CLEAR":
      return clearHistory();

    case "CLOUD_DICT_OPEN_OPTIONS":
      return openOptionsPage();

    default:
      return {
        ok: false,
        code: "BAD_MESSAGE",
        message: "无法识别的请求。",
      };
  }
}

function isAllowedSender(sender) {
  return !sender?.id || sender.id === ext.runtime.id;
}

// Firefox 的 browser 命名空间原生支持 Promise 响应；Chrome 使用回调 + return true。
const nativeBrowserRuntime = isFirefox ? browserRuntime : null;
if (nativeBrowserRuntime?.onMessage) {
  nativeBrowserRuntime.onMessage.addListener((message, sender) => {
    if (!isAllowedSender(sender)) {
      return Promise.resolve({
        ok: false,
        code: "FORBIDDEN",
        message: "拒绝跨扩展请求。",
      });
    }
    return handleMessage(message).catch((error) => {
      logError("消息处理失败", error);
      return {
        ok: false,
        code: "INTERNAL",
        message: "扩展内部错误，请稍后重试。",
      };
    });
  });
} else {
  ext.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (!isAllowedSender(sender)) {
      sendResponse({
        ok: false,
        code: "FORBIDDEN",
        message: "拒绝跨扩展请求。",
      });
      return false;
    }

    handleMessage(message)
      .then(sendResponse)
      .catch((error) => {
        logError("消息处理失败", error);
        sendResponse({
          ok: false,
          code: "INTERNAL",
          message: "扩展内部错误，请稍后重试。",
        });
      });

    return true;
  });
}

/* ---------------------------------------------------------------------------
 * 注入 / 呼出云窗
 * ------------------------------------------------------------------------- */

async function pingContent(tabId) {
  try {
    const response = await ext.tabs.sendMessage(tabId, {
      type: "CLOUD_DICT_PING",
    });
    return Boolean(response?.ok);
  } catch {
    return false;
  }
}

async function setFallbackWindowId(id) {
  fallbackWindowId = typeof id === "number" ? id : null;

  try {
    const session = ext.storage.session;
    if (!session) return;

    if (fallbackWindowId === null) {
      await session.remove(FALLBACK_WINDOW_KEY);
    } else {
      await session.set({ [FALLBACK_WINDOW_KEY]: fallbackWindowId });
    }
  } catch {
    // 会话存储不可用时，仅使用内存中的窗口 id。
  }
}

async function getFallbackWindowId() {
  if (fallbackWindowId !== null) return fallbackWindowId;

  try {
    const stored = await ext.storage.session?.get(FALLBACK_WINDOW_KEY);
    const id = stored?.[FALLBACK_WINDOW_KEY];
    if (typeof id === "number") fallbackWindowId = id;
  } catch {
    // ignore
  }

  return fallbackWindowId;
}

async function openFallbackWindow() {
  const knownId = await getFallbackWindowId();

  if (knownId !== null) {
    try {
      const existing = await ext.windows.get(knownId);
      if (existing) {
        await ext.windows.update(knownId, { focused: true });
        return;
      }
    } catch {
      // 窗口已被关闭，继续创建新窗口。
    }
    await setFallbackWindowId(null);
  }

  try {
    const created = await ext.windows.create({
      url: ext.runtime.getURL(FALLBACK_URL),
      type: "popup",
      width: 440,
      height: 620,
      focused: true,
    });
    await setFallbackWindowId(created?.id);
  } catch (error) {
    logError("打开独立查询窗失败", error);
  }
}

async function summonInTab(tabId) {
  if (await pingContent(tabId)) {
    try {
      await ext.tabs.sendMessage(tabId, { type: "CLOUD_DICT_TOGGLE" });
      return;
    } catch (error) {
      logError("切换云窗失败，尝试重新注入", error);
    }
  }

  try {
    await ext.scripting.executeScript({
      target: { tabId },
      files: CONTENT_FILES,
    });
    await ext.tabs.sendMessage(tabId, { type: "CLOUD_DICT_SHOW" });
  } catch (error) {
    logError("当前页面不允许注入云窗，打开独立查询窗", error);
    await openFallbackWindow();
  }
}

/**
 * 同一个标签页的连续呼出排队执行，避免重复注入。
 */
function enqueueTab(tabId, task) {
  const previous = pendingByTab.get(tabId) ?? Promise.resolve();
  const next = previous.catch(() => undefined).then(task);

  pendingByTab.set(tabId, next);

  return next.finally(() => {
    if (pendingByTab.get(tabId) === next) pendingByTab.delete(tabId);
  });
}

async function getActiveTab() {
  const tabs = await ext.tabs.query({ active: true, currentWindow: true });
  return Array.isArray(tabs) ? tabs[0] : null;
}

async function summonForTab(tab) {
  let targetTab = tab;

  if (!targetTab || typeof targetTab.id !== "number") {
    targetTab = await getActiveTab();
  }

  if (!targetTab || typeof targetTab.id !== "number") {
    await openFallbackWindow();
    return;
  }

  await enqueueTab(targetTab.id, () => summonInTab(targetTab.id));
}

async function summonActiveTab() {
  const tab = await getActiveTab();
  if (!tab || typeof tab.id !== "number") {
    await openFallbackWindow();
    return;
  }
  await enqueueTab(tab.id, () => summonInTab(tab.id));
}

ext.commands.onCommand.addListener((command) => {
  if (command !== "lookup") return;
  summonActiveTab().catch((error) => logError("快捷键呼出失败", error));
});

ext.action.onClicked.addListener((tab) => {
  summonForTab(tab).catch((error) => logError("图标呼出失败", error));
});

ext.windows.onRemoved.addListener((windowId) => {
  if (windowId === fallbackWindowId) fallbackWindowId = null;
});
