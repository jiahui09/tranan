/**
 * 词典数据层。
 *
 * 这个模块不依赖 WebExtension API，可以在 Node 中直接测试。
 */

const API_BASE = "https://api.dictionaryapi.dev/api/v2/entries/en";
const MAX_QUERY_LENGTH = 64;
const DEFAULT_TIMEOUT_MS = 10_000;

export const POS_LABELS = {
  noun: "名词",
  verb: "动词",
  adjective: "形容词",
  adverb: "副词",
  pronoun: "代词",
  preposition: "介词",
  conjunction: "连词",
  interjection: "感叹词",
  determiner: "限定词",
  article: "冠词",
  numeral: "数词",
  particle: "小品词",
  auxiliary: "助动词",
  abbreviation: "缩写",
  prefix: "前缀",
  suffix: "后缀",
  phrase: "短语",
  idiom: "习语",
  "proper noun": "专有名词",
};

function cleanText(value) {
  return typeof value === "string" ? value.trim() : "";
}

function safeHttpUrl(value) {
  const text = cleanText(value);
  if (!text) return "";

  try {
    const url = new URL(text);
    if (url.protocol !== "https:" && url.protocol !== "http:") return "";
    return url.href;
  } catch {
    return "";
  }
}

/**
 * 清理用户输入：去控制字符、折叠空白、限制长度。
 * @param {unknown} raw
 * @returns {string}
 */
export function normalizeQuery(raw) {
  if (typeof raw !== "string") return "";

  return raw
    .replace(/[\u0000-\u001f\u007f\u200b-\u200d\ufeff]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, MAX_QUERY_LENGTH)
    .trim();
}

/**
 * 将 Free Dictionary API 的原始响应转换成 UI 直接可用的数据。
 * 会合并同词性的释义、去重、过滤不安全链接。
 *
 * @param {unknown} rawEntries
 * @param {string} fallbackWord
 * @returns {{word: string, phonetic: string, meanings: Array<{partOfSpeech: string, posLabel: string, definitions: Array<{definition: string, example: string}>}>, source: {url: string, urls: string[], licenseName: string, licenseUrl: string}} | null}
 */
export function parseEntries(rawEntries, fallbackWord = "") {
  if (!Array.isArray(rawEntries) || rawEntries.length === 0) return null;

  const entries = rawEntries.filter((entry) => entry && typeof entry === "object");
  if (entries.length === 0) return null;

  let word = "";
  let phonetic = "";
  let license = null;
  const sourceUrls = [];
  const meaningsByPos = new Map();

  for (const entry of entries) {
    if (!word) word = cleanText(entry.word);

    if (!phonetic) {
      phonetic = cleanText(entry.phonetic);
      if (!phonetic && Array.isArray(entry.phonetics)) {
        for (const item of entry.phonetics) {
          const text = cleanText(item?.text);
          if (text) {
            phonetic = text;
            break;
          }
        }
      }
    }

    if (Array.isArray(entry.meanings)) {
      for (const meaning of entry.meanings) {
        const partOfSpeech = cleanText(meaning?.partOfSpeech);
        if (!partOfSpeech || !Array.isArray(meaning.definitions)) continue;

        if (!meaningsByPos.has(partOfSpeech)) {
          meaningsByPos.set(partOfSpeech, {
            partOfSpeech,
            posLabel: POS_LABELS[partOfSpeech.toLowerCase()] || "",
            definitions: [],
            seen: new Set(),
          });
        }

        const group = meaningsByPos.get(partOfSpeech);
        for (const definition of meaning.definitions) {
          if (!definition || typeof definition !== "object") continue;

          const text = cleanText(definition.definition);
          if (!text) continue;

          const dedupeKey = text.toLowerCase();
          if (group.seen.has(dedupeKey)) continue;
          group.seen.add(dedupeKey);

          group.definitions.push({
            definition: text,
            example: cleanText(definition.example),
          });
        }
      }
    }

    if (Array.isArray(entry.sourceUrls)) {
      for (const sourceUrl of entry.sourceUrls) {
        const safeUrl = safeHttpUrl(sourceUrl);
        if (safeUrl && !sourceUrls.includes(safeUrl)) sourceUrls.push(safeUrl);
      }
    }

    if (!license && entry.license && typeof entry.license === "object") {
      const name = cleanText(entry.license.name);
      const url = safeHttpUrl(entry.license.url);
      if (name || url) license = { name, url };
    }
  }

  const meanings = [];
  for (const group of meaningsByPos.values()) {
    if (group.definitions.length === 0) continue;
    meanings.push({
      partOfSpeech: group.partOfSpeech,
      posLabel: group.posLabel,
      definitions: group.definitions,
    });
  }

  if (meanings.length === 0) return null;

  return {
    word: word || normalizeQuery(fallbackWord),
    phonetic,
    meanings,
    source: {
      url: sourceUrls[0] || "",
      urls: sourceUrls,
      licenseName: license?.name || "CC BY-SA 3.0",
      licenseUrl:
        license?.url || "https://creativecommons.org/licenses/by-sa/3.0/",
    },
  };
}

/**
 * 查询一个英文单词。
 *
 * @param {unknown} rawQuery
 * @param {{fetchImpl?: typeof fetch, timeoutMs?: number}} [options]
 */
export async function lookupWord(rawQuery, options = {}) {
  const word = normalizeQuery(rawQuery);
  if (!word) {
    return {
      ok: false,
      code: "EMPTY",
      message: "请输入要查询的英文单词。",
    };
  }

  const fetchImpl =
    typeof options.fetchImpl === "function" ? options.fetchImpl : globalThis.fetch;
  const timeoutMs =
    Number.isFinite(options.timeoutMs) && options.timeoutMs > 0
      ? options.timeoutMs
      : DEFAULT_TIMEOUT_MS;

  if (typeof fetchImpl !== "function") {
    return {
      ok: false,
      code: "NETWORK",
      message: "当前环境不支持网络请求。",
    };
  }

  const controller =
    typeof AbortController === "function" ? new AbortController() : null;
  const timer = controller
    ? setTimeout(() => controller.abort(), timeoutMs)
    : null;

  try {
    const response = await fetchImpl(
      `${API_BASE}/${encodeURIComponent(word)}`,
      {
        method: "GET",
        headers: { Accept: "application/json" },
        signal: controller?.signal,
      },
    );

    if (response.status === 404) {
      return {
        ok: false,
        code: "NOT_FOUND",
        word,
        message: "未找到该词，请检查拼写。",
      };
    }

    if (!response.ok) {
      return {
        ok: false,
        code: "HTTP",
        status: response.status,
        message: "词典服务暂时不可用，请稍后重试。",
      };
    }

    let payload;
    try {
      payload = await response.json();
    } catch {
      return {
        ok: false,
        code: "BAD_RESPONSE",
        message: "词典返回了无法识别的数据，请稍后重试。",
      };
    }

    const parsed = parseEntries(payload, word);
    if (!parsed) {
      return {
        ok: false,
        code: "NOT_FOUND",
        word,
        message: "未找到该词，请检查拼写。",
      };
    }

    return { ok: true, data: parsed };
  } catch (error) {
    if (
      error &&
      (error.name === "AbortError" || error.name === "TimeoutError")
    ) {
      return {
        ok: false,
        code: "TIMEOUT",
        message: "查询超时，请检查网络后重试。",
      };
    }

    return {
      ok: false,
      code: "NETWORK",
      message: "网络请求失败，请检查网络连接后重试。",
    };
  } finally {
    if (timer) clearTimeout(timer);
  }
}
