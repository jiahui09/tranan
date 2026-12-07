/**
 * 云窗 UI（经典脚本，可被 content script 和独立小窗共同使用）。
 *
 * 页面内使用 Shadow DOM，完全隔离宿主页面样式；独立窗口模式铺满窗口。
 */
(() => {
  "use strict";

  if (globalThis.CloudWindowDictUI) return;

  const HOST_ID = "cloud-window-dict-host";

  const CSS = String.raw`
:host {
  all: initial;
  position: fixed;
  inset: 0;
  z-index: 2147483647;
  display: none;
  color-scheme: light dark;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC",
    "Hiragino Sans GB", "Microsoft YaHei", "Noto Sans SC", sans-serif;
  font-size: 15px;
  line-height: 1.5;
  --cw-bg: rgba(255, 255, 255, 0.98);
  --cw-bg-soft: #f6f8fc;
  --cw-bg-hover: #edf2fb;
  --cw-text: #111827;
  --cw-muted: #667085;
  --cw-border: rgba(15, 23, 42, 0.09);
  --cw-accent: #2563eb;
  --cw-accent-soft: rgba(37, 99, 235, 0.09);
  --cw-danger: #b42318;
  --cw-shadow: 0 28px 80px -24px rgba(15, 23, 42, 0.42),
    0 2px 10px rgba(15, 23, 42, 0.08);
}

@media (prefers-color-scheme: dark) {
  :host {
    --cw-bg: rgba(17, 24, 39, 0.98);
    --cw-bg-soft: #202b3f;
    --cw-bg-hover: #27344b;
    --cw-text: #f3f6fb;
    --cw-muted: #a3afc3;
    --cw-border: rgba(255, 255, 255, 0.09);
    --cw-accent: #7aa7ff;
    --cw-accent-soft: rgba(122, 167, 255, 0.13);
    --cw-danger: #ff8f84;
    --cw-shadow: 0 32px 90px -24px rgba(0, 0, 0, 0.7),
      0 2px 12px rgba(0, 0, 0, 0.25);
  }
}

:host(.is-visible) {
  display: block;
}

*,
*::before,
*::after {
  box-sizing: border-box;
}

[hidden] {
  display: none !important;
}

button,
input {
  font: inherit;
}

button {
  border: 0;
  cursor: pointer;
}

.backdrop {
  position: fixed;
  inset: 0;
  background: rgba(15, 23, 42, 0.2);
  animation: cw-fade 120ms ease-out both;
}

@media (prefers-color-scheme: dark) {
  .backdrop {
    background: rgba(2, 6, 23, 0.5);
  }
}

.stage {
  position: fixed;
  inset: 0;
  display: flex;
  align-items: flex-start;
  justify-content: center;
  padding: max(7vh, 48px) 18px 28px;
  pointer-events: none;
}

.panel {
  position: relative;
  display: flex;
  flex-direction: column;
  width: min(620px, 100%);
  max-height: min(72vh, 760px);
  overflow: hidden;
  pointer-events: auto;
  background: var(--cw-bg);
  border: 1px solid var(--cw-border);
  border-radius: 20px;
  box-shadow: var(--cw-shadow);
  backdrop-filter: blur(20px) saturate(1.25);
  -webkit-backdrop-filter: blur(20px) saturate(1.25);
  animation: cw-pop 160ms cubic-bezier(0.2, 0.8, 0.2, 1) both;
}

:host(.is-window) .backdrop {
  display: none;
}

:host(.is-window) .stage {
  padding: 0;
}

:host(.is-window) .panel {
  width: 100%;
  max-width: none;
  height: 100%;
  max-height: none;
  border: 0;
  border-radius: 0;
  box-shadow: none;
  animation: none;
}

.search {
  display: flex;
  align-items: center;
  gap: 11px;
  flex: 0 0 auto;
  padding: 14px 16px;
  border-bottom: 1px solid var(--cw-border);
  background: linear-gradient(
    180deg,
    var(--cw-bg) 0%,
    var(--cw-bg-soft) 100%
  );
}

.logo {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 30px;
  height: 30px;
  flex: 0 0 auto;
  border-radius: 9px;
  background: linear-gradient(135deg, #68b0ff 0%, #2563eb 100%);
  color: #fff;
  font-size: 16px;
  font-weight: 650;
  box-shadow: 0 5px 14px -6px rgba(37, 99, 235, 0.75);
  user-select: none;
}

.query {
  flex: 1 1 auto;
  min-width: 0;
  padding: 5px 0;
  border: 0;
  outline: 0;
  background: transparent;
  color: var(--cw-text);
  font-size: 17px;
  line-height: 1.4;
  letter-spacing: -0.01em;
}

.query::placeholder {
  color: var(--cw-muted);
  opacity: 1;
}

.query::selection {
  background: var(--cw-accent-soft);
}

.status {
  display: flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
}

.spinner {
  display: block;
  width: 16px;
  height: 16px;
  border: 2px solid var(--cw-border);
  border-top-color: var(--cw-accent);
  border-radius: 50%;
  animation: cw-spin 0.7s linear infinite;
}

.spinner.big {
  width: 20px;
  height: 20px;
}

.close {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 30px;
  height: 30px;
  flex: 0 0 auto;
  padding: 0 0 2px;
  border-radius: 8px;
  background: transparent;
  color: var(--cw-muted);
  font-size: 22px;
  line-height: 1;
  transition: background 100ms ease, color 100ms ease;
}

.close:hover {
  background: var(--cw-bg-hover);
  color: var(--cw-text);
}

.content {
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
  scrollbar-width: thin;
  scrollbar-color: var(--cw-border) transparent;
}

.content::-webkit-scrollbar {
  width: 9px;
}

.content::-webkit-scrollbar-thumb {
  background: var(--cw-border);
  border-radius: 99px;
}

.empty {
  padding: 38px 26px 40px;
  text-align: center;
}

.empty-title {
  margin: 0;
  color: var(--cw-text);
  font-size: 18px;
  font-weight: 650;
  letter-spacing: -0.01em;
}

.empty-sub {
  max-width: 380px;
  margin: 9px auto 0;
  color: var(--cw-muted);
  font-size: 13px;
  line-height: 1.65;
}

.recent {
  max-width: 480px;
  margin: 26px auto 0;
  padding-top: 18px;
  border-top: 1px solid var(--cw-border);
  text-align: left;
}

.recent-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  color: var(--cw-muted);
  font-size: 12px;
}

.recent-label {
  font-weight: 550;
  letter-spacing: 0.01em;
}

.link {
  padding: 2px 4px;
  border-radius: 5px;
  background: transparent;
  color: var(--cw-muted);
  font-size: 12px;
  text-decoration: none;
  transition: color 100ms ease, background 100ms ease;
}

.link:hover {
  background: var(--cw-bg-hover);
  color: var(--cw-accent);
}

.chips {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 11px;
}

.chip {
  max-width: 100%;
  overflow: hidden;
  padding: 5px 11px;
  border: 1px solid var(--cw-border);
  border-radius: 999px;
  background: var(--cw-bg-soft);
  color: var(--cw-text);
  font-size: 12.5px;
  line-height: 1.45;
  text-overflow: ellipsis;
  white-space: nowrap;
  transition: background 100ms ease, border-color 100ms ease,
    color 100ms ease;
}

.chip:hover {
  border-color: var(--cw-accent);
  background: var(--cw-accent-soft);
  color: var(--cw-accent);
}

.loading {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 11px;
  padding: 48px 24px;
  color: var(--cw-muted);
  font-size: 13px;
}

.error {
  padding: 34px 26px 38px;
  text-align: center;
}

.error-title {
  margin: 0;
  color: var(--cw-text);
  font-size: 17px;
  font-weight: 650;
  overflow-wrap: anywhere;
}

.error-message {
  max-width: 420px;
  margin: 9px auto 0;
  color: var(--cw-muted);
  font-size: 13px;
  line-height: 1.65;
}

.error .primary {
  margin-top: 20px;
}

.primary,
.secondary {
  padding: 8px 16px;
  border-radius: 9px;
  background: var(--cw-accent);
  color: #fff;
  font-size: 13px;
  font-weight: 550;
  transition: filter 100ms ease, background 100ms ease;
}

.primary:hover {
  filter: brightness(1.05);
}

.secondary {
  background: var(--cw-bg-soft);
  color: var(--cw-accent);
  border: 1px solid var(--cw-border);
}

.secondary:hover {
  background: var(--cw-accent-soft);
}

.result {
  padding: 20px 22px 22px;
}

.result-head {
  padding-bottom: 15px;
  border-bottom: 1px solid var(--cw-border);
}

.word-line {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 6px 12px;
}

.word {
  margin: 0;
  color: var(--cw-text);
  font-size: 30px;
  font-weight: 700;
  line-height: 1.15;
  letter-spacing: -0.025em;
  overflow-wrap: anywhere;
}

.phonetic {
  color: var(--cw-muted);
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 13px;
  line-height: 1.45;
  overflow-wrap: anywhere;
}

.meanings {
  padding-top: 2px;
}

.meaning {
  padding-top: 16px;
}

.meaning:last-child {
  padding-bottom: 4px;
}

.pos {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  max-width: 100%;
  padding: 3px 9px;
  border-radius: 999px;
  background: var(--cw-accent-soft);
  color: var(--cw-accent);
  font-size: 12px;
  font-weight: 600;
  line-height: 1.45;
}

.pos-en {
  text-transform: capitalize;
}

.pos-zh {
  color: var(--cw-muted);
  font-weight: 500;
}

.defs {
  display: flex;
  flex-direction: column;
  gap: 12px;
  margin-top: 12px;
}

.def-item {
  display: grid;
  grid-template-columns: 22px minmax(0, 1fr);
  gap: 0 8px;
}

.def-num {
  padding-top: 1px;
  color: var(--cw-muted);
  font-size: 12.5px;
  font-variant-numeric: tabular-nums;
  text-align: right;
}

.def-main {
  min-width: 0;
}

.def-text {
  margin: 0;
  color: var(--cw-text);
  font-size: 14.5px;
  line-height: 1.6;
  overflow-wrap: anywhere;
}

.def-example {
  margin: 5px 0 0;
  padding-left: 10px;
  border-left: 2px solid var(--cw-border);
  color: var(--cw-muted);
  font-size: 12.5px;
  line-height: 1.6;
  overflow-wrap: anywhere;
}

.def-item.is-extra {
  display: none;
}

.more {
  margin: 13px 0 0 30px;
  padding: 4px 8px;
  border-radius: 6px;
  background: transparent;
  color: var(--cw-accent);
  font-size: 12.5px;
}

.more:hover {
  background: var(--cw-accent-soft);
}

.source {
  margin: 20px 0 0;
  padding-top: 13px;
  border-top: 1px solid var(--cw-border);
  color: var(--cw-muted);
  font-size: 11.5px;
  line-height: 1.6;
}

.source-link {
  color: var(--cw-accent);
  text-decoration: none;
}

.source-link:hover {
  text-decoration: underline;
}

.footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  flex: 0 0 auto;
  padding: 9px 16px;
  border-top: 1px solid var(--cw-border);
  background: var(--cw-bg-soft);
  color: var(--cw-muted);
  font-size: 11.5px;
}

.footer-hint {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.footer-actions {
  display: flex;
  align-items: center;
  gap: 10px;
  flex: 0 0 auto;
}

.settings {
  flex: 0 0 auto;
}

button:focus-visible,
.source-link:focus-visible {
  outline: 2px solid var(--cw-accent);
  outline-offset: 2px;
}

@keyframes cw-fade {
  from {
    opacity: 0;
  }
  to {
    opacity: 1;
  }
}

@keyframes cw-pop {
  from {
    opacity: 0;
    transform: translateY(-8px) scale(0.985);
  }
  to {
    opacity: 1;
    transform: translateY(0) scale(1);
  }
}

@keyframes cw-spin {
  to {
    transform: rotate(360deg);
  }
}

@media (prefers-reduced-motion: reduce) {
  .backdrop,
  .panel,
  .spinner {
    animation: none !important;
  }
}
`;

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  function button(className, text) {
    const node = el("button", className, text);
    node.type = "button";
    return node;
  }

  function applyStyles(shadow) {
    try {
      if (
        "adoptedStyleSheets" in shadow &&
        typeof CSSStyleSheet === "function"
      ) {
        const sheet = new CSSStyleSheet();
        sheet.replaceSync(CSS);
        shadow.adoptedStyleSheets = [sheet];
        return;
      }
    } catch {
      // 回退到 <style>，兼容不支持 constructable stylesheet 的环境。
    }

    const style = document.createElement("style");
    style.textContent = CSS;
    shadow.appendChild(style);
  }

  function create(options = {}) {
    const mode = options.mode === "window" ? "window" : "page";
    const onLookup =
      typeof options.onLookup === "function"
        ? options.onLookup
        : async () => ({
            ok: false,
            code: "INTERNAL",
            message: "查询功能尚未连接。",
          });
    const onOpenOptions =
      typeof options.onOpenOptions === "function"
        ? options.onOpenOptions
        : null;
    const onClearHistory =
      typeof options.onClearHistory === "function"
        ? options.onClearHistory
        : async () => ({ ok: true });
    const onClose =
      typeof options.onClose === "function" ? options.onClose : null;

    const oldHost = document.getElementById(HOST_ID);
    if (oldHost) oldHost.remove();

    const host = el("div", "");
    host.id = HOST_ID;
    if (mode === "window") host.classList.add("is-window");

    const shadow = host.attachShadow({ mode: "open" });
    applyStyles(shadow);

    const backdrop = el("div", "backdrop");
    const stage = el("div", "stage");
    const panel = el("div", "panel");
    panel.setAttribute("role", "dialog");
    panel.setAttribute("aria-modal", "true");
    panel.setAttribute("aria-label", "云窗词典");

    /* ------------------------------- 搜索栏 ------------------------------- */

    const search = el("div", "search");
    const logo = el("span", "logo", "云");
    logo.setAttribute("aria-hidden", "true");

    const input = document.createElement("input");
    input.type = "text";
    input.className = "query";
    input.placeholder = "输入英文单词，按 Enter 查询";
    input.autocomplete = "off";
    input.autocapitalize = "none";
    input.spellcheck = false;
    input.setAttribute("aria-label", "输入英文单词");

    const searchStatus = el("span", "status");
    const searchSpinner = el("span", "spinner");
    searchSpinner.setAttribute("aria-hidden", "true");
    searchStatus.appendChild(searchSpinner);
    searchStatus.hidden = true;

    const closeButton = button("close", "×");
    closeButton.setAttribute("aria-label", "关闭云窗");

    search.append(logo, input, searchStatus, closeButton);

    /* ------------------------------- 内容区 ------------------------------- */

    const content = el("div", "content");

    const emptyView = el("div", "empty");
    const emptyTitle = el("p", "empty-title", "查一个英文单词");
    const emptySub = el(
      "p",
      "empty-sub",
      "输入后按 Enter，音标、词性和释义会出现在这里。",
    );

    const recent = el("div", "recent");
    recent.hidden = true;

    const recentHead = el("div", "recent-head");
    const recentLabel = el("span", "recent-label", "最近查询");
    const clearButton = button("link clear", "清空");
    recentHead.append(recentLabel, clearButton);

    const chips = el("div", "chips");
    recent.append(recentHead, chips);
    emptyView.append(emptyTitle, emptySub, recent);

    const loadingView = el("div", "loading");
    loadingView.hidden = true;
    const loadingSpinner = el("span", "spinner big");
    loadingSpinner.setAttribute("aria-hidden", "true");
    loadingView.append(loadingSpinner, el("span", "", "正在查询…"));

    const errorView = el("div", "error");
    errorView.hidden = true;
    const errorTitle = el("p", "error-title");
    const errorMessage = el("p", "error-message");
    const retryButton = button("primary", "重试");
    errorView.append(errorTitle, errorMessage, retryButton);

    const resultView = el("div", "result");
    resultView.hidden = true;
    resultView.setAttribute("aria-live", "polite");

    content.append(emptyView, loadingView, errorView, resultView);

    /* -------------------------------- 底栏 -------------------------------- */

    const footer = el("div", "footer");
    const footerHint = el(
      "span",
      "footer-hint",
      mode === "window" ? "Esc 关闭窗口" : "Esc 关闭 · 再按快捷键隐藏",
    );
    const footerActions = el("div", "footer-actions");
    const recentButton = button("link recent-link", "最近查询");
    const settingsButton = button("link settings", "快捷键设置");
    footerActions.append(recentButton, settingsButton);
    footer.append(footerHint, footerActions);

    panel.append(search, content, footer);
    stage.append(panel);
    shadow.append(backdrop, stage);

    const parent =
      mode === "page" && document.fullscreenElement
        ? document.fullscreenElement
        : document.documentElement;

    parent.appendChild(host);

    /* ------------------------------- 状态管理 ------------------------------ */

    let visible = false;
    let previousFocus = null;
    let composing = false;
    let compositionEndedAt = 0;
    let requestSeq = 0;
    let lastQuery = "";
    let recentWords = [];
    let currentView = "empty";

    function updateRecentButton() {
      recentButton.hidden = recentWords.length === 0 || currentView === "empty";
    }

    function setView(name) {
      currentView = name;
      emptyView.hidden = name !== "empty";
      loadingView.hidden = name !== "loading";
      errorView.hidden = name !== "error";
      resultView.hidden = name !== "result";
      searchStatus.hidden = name !== "loading";
      panel.setAttribute("aria-busy", name === "loading" ? "true" : "false");
      updateRecentButton();
    }

    function setRecent(words) {
      recentWords = Array.isArray(words)
        ? words
            .filter((word) => typeof word === "string" && word.trim())
            .map((word) => word.trim())
            .slice(0, 8)
        : [];

      chips.replaceChildren();
      recent.hidden = recentWords.length === 0;

      for (const word of recentWords) {
        const chip = button("chip", word);
        chip.title = `查询 ${word}`;
        chip.addEventListener("click", () => {
          input.value = word;
          performLookup(word);
        });
        chips.append(chip);
      }

      updateRecentButton();
    }

    function renderSource(source) {
      const line = el("p", "source");
      line.append(el("span", "", "释义来源："));

      if (source?.url) {
        const sourceLink = el("a", "source-link", "Wiktionary");
        sourceLink.href = source.url;
        sourceLink.target = "_blank";
        sourceLink.rel = "noopener noreferrer";
        line.append(sourceLink);
      } else {
        line.append(el("span", "", "Wiktionary"));
      }

      line.append(el("span", "", " · "));

      const licenseName = source?.licenseName || "CC BY-SA 3.0";
      if (source?.licenseUrl) {
        const licenseLink = el("a", "source-link", licenseName);
        licenseLink.href = source.licenseUrl;
        licenseLink.target = "_blank";
        licenseLink.rel = "noopener noreferrer";
        line.append(licenseLink);
      } else {
        line.append(el("span", "", licenseName));
      }

      return line;
    }

    function renderMeaning(meaning) {
      const section = el("section", "meaning");
      const pos = el("div", "pos");
      pos.append(el("span", "pos-en", meaning.partOfSpeech || ""));

      if (meaning.posLabel) {
        pos.append(el("span", "pos-zh", meaning.posLabel));
      }

      section.append(pos);

      const definitions = Array.isArray(meaning.definitions)
        ? meaning.definitions
        : [];

      const list = el("div", "defs");
      definitions.forEach((definition, index) => {
        const item = el("div", "def-item");
        if (index >= 3) item.classList.add("is-extra");

        const number = el("span", "def-num", String(index + 1));
        const main = el("div", "def-main");
        main.append(el("p", "def-text", definition.definition || ""));

        if (definition.example) {
          main.append(el("p", "def-example", `“${definition.example}”`));
        }

        item.append(number, main);
        list.append(item);
      });

      section.append(list);

      if (definitions.length > 3) {
        let expanded = false;
        const more = button("more", `展开全部 ${definitions.length} 条释义`);

        more.addEventListener("click", () => {
          expanded = !expanded;

          list.querySelectorAll(".def-item").forEach((item, index) => {
            if (index >= 3) item.classList.toggle("is-extra", !expanded);
          });

          more.textContent = expanded
            ? "收起额外释义"
            : `展开全部 ${definitions.length} 条释义`;
        });

        section.append(more);
      }

      return section;
    }

    function renderResult(data) {
      resultView.replaceChildren();

      const head = el("div", "result-head");
      const wordLine = el("div", "word-line");
      wordLine.append(el("h2", "word", data.word || lastQuery));
      if (data.phonetic) {
        wordLine.append(el("span", "phonetic", data.phonetic));
      }
      head.append(wordLine);

      const meanings = el("div", "meanings");
      for (const meaning of data.meanings || []) {
        meanings.append(renderMeaning(meaning));
      }

      resultView.append(head, meanings, renderSource(data.source));
    }

    function showError(result) {
      const code = result?.code || "INTERNAL";
      let title = "查询失败";
      let message = result?.message || "请稍后重试。";

      if (code === "NOT_FOUND") {
        title = `未找到 “${lastQuery}”`;
        message = "请检查拼写，或换一个单词再试。";
      } else if (code === "EMPTY") {
        title = "请输入一个单词";
        message = "例如：serendipity、ephemeral、ubiquitous";
      } else if (code === "PERMISSION") {
        title = "缺少词典访问权限";
      }

      errorTitle.textContent = title;
      errorMessage.textContent = message;
      retryButton.hidden =
        !lastQuery || code === "NOT_FOUND" || code === "EMPTY";
    }

    async function performLookup(rawQuery) {
      const query = typeof rawQuery === "string" ? rawQuery.trim() : "";
      if (!query) {
        input.focus();
        return;
      }

      lastQuery = query;
      input.value = query;
      const seq = ++requestSeq;
      setView("loading");

      let result;
      try {
        result = await onLookup(query);
      } catch {
        result = {
          ok: false,
          code: "INTERNAL",
          message: "扩展后台没有响应，请刷新页面后再试。",
        };
      }

      if (seq !== requestSeq) return;

      if (!result || typeof result !== "object") {
        result = {
          ok: false,
          code: "INTERNAL",
          message: "扩展后台没有返回有效结果。",
        };
      }

      if (result.ok && result.data) {
        if (Array.isArray(result.recent)) setRecent(result.recent);
        renderResult(result.data);
        setView("result");
      } else {
        showError(result);
        setView("error");
      }
    }

    function show() {
      if (!visible) {
        const active = document.activeElement;
        previousFocus =
          active && active !== document.body && active !== document.documentElement
            ? active
            : null;
        host.classList.add("is-visible");
        visible = true;
      }

      requestAnimationFrame(() => {
        try {
          input.focus({ preventScroll: true });
          input.select();
        } catch {
          try {
            input.focus();
          } catch {
            // ignore
          }
        }
      });
    }

    function hide() {
      if (!visible) return;

      host.classList.remove("is-visible");
      visible = false;

      try {
        input.blur();
      } catch {
        // ignore
      }

      const restore = previousFocus;
      previousFocus = null;

      if (
        restore &&
        restore.isConnected &&
        typeof restore.focus === "function"
      ) {
        try {
          restore.focus({ preventScroll: true });
        } catch {
          try {
            restore.focus();
          } catch {
            // ignore
          }
        }
      }

      if (onClose) {
        try {
          onClose();
        } catch {
          // ignore
        }
      }
    }

    function toggle() {
      if (visible) hide();
      else show();
    }

    /* ------------------------------- 事件绑定 ------------------------------ */

    clearButton.addEventListener("click", async () => {
      clearButton.disabled = true;
      try {
        await onClearHistory();
      } catch {
        // ignore
      }
      setRecent([]);
      clearButton.disabled = false;
    });

    recentButton.addEventListener("click", () => {
      requestSeq += 1;
      lastQuery = "";
      input.value = "";
      setView("empty");
      input.focus();
    });

    closeButton.addEventListener("click", hide);
    settingsButton.addEventListener("click", () => {
      if (onOpenOptions) onOpenOptions();
      hide();
    });

    backdrop.addEventListener(
      "click",
      () => {
        if (mode === "page") hide();
      },
    );

    backdrop.addEventListener(
      "wheel",
      (event) => {
        event.preventDefault();
      },
      { passive: false },
    );

    stage.addEventListener(
      "wheel",
      (event) => {
        if (!content.contains(event.target)) {
          event.preventDefault();
          return;
        }

        const atTop = content.scrollTop <= 0 && event.deltaY < 0;
        const atBottom =
          content.scrollTop + content.clientHeight >= content.scrollHeight &&
          event.deltaY > 0;

        if (atTop || atBottom) event.preventDefault();
      },
      { passive: false },
    );

    input.addEventListener("compositionstart", () => {
      composing = true;
    });
    input.addEventListener("compositionend", () => {
      composing = false;
      compositionEndedAt = Date.now();
    });

    input.addEventListener("keydown", (event) => {
      if (event.key === "Enter") {
        if (
          composing ||
          event.isComposing ||
          event.keyCode === 229 ||
          Date.now() - compositionEndedAt < 120
        ) {
          return;
        }
        event.preventDefault();
        event.stopPropagation();
        performLookup(input.value);
        return;
      }

      if (event.key === "Escape") {
        if (composing) return;
        event.preventDefault();
        event.stopPropagation();
        hide();
        return;
      }

      event.stopPropagation();
    });

    input.addEventListener("keyup", (event) => {
      event.stopPropagation();
    });

    panel.addEventListener("keydown", (event) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        hide();
        return;
      }
      event.stopPropagation();
    });

    retryButton.addEventListener("click", () => {
      if (lastQuery) performLookup(lastQuery);
    });

    setView("empty");
    setRecent([]);

    return {
      show,
      hide,
      toggle,
      isVisible() {
        return visible;
      },
      setRecent,
      focus() {
        try {
          input.focus({ preventScroll: true });
        } catch {
          // ignore
        }
      },
      destroy() {
        host.remove();
        visible = false;
      },
    };
  }

  globalThis.CloudWindowDictUI = { create };
})();
