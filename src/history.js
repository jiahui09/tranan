export const HISTORY_KEY = "recentWords";
export const MAX_HISTORY = 8;

/**
 * 清理历史记录：只保留非空字符串，大小写不敏感去重，并限制长度。
 * @param {unknown} value
 * @param {number} max
 * @returns {string[]}
 */
export function sanitizeHistory(value, max = MAX_HISTORY) {
  if (!Array.isArray(value)) return [];

  const result = [];
  const seen = new Set();

  for (const item of value) {
    if (typeof item !== "string") continue;
    const word = item.trim();
    if (!word) continue;

    const key = word.toLowerCase();
    if (seen.has(key)) continue;

    seen.add(key);
    result.push(word);
    if (result.length >= max) break;
  }

  return result;
}

/**
 * 把一个词放到历史记录最前面。
 * @param {unknown} existing
 * @param {unknown} word
 * @param {number} max
 * @returns {string[]}
 */
export function mergeHistory(existing, word, max = MAX_HISTORY) {
  const history = sanitizeHistory(existing, max);
  const text = typeof word === "string" ? word.trim() : "";
  if (!text) return history;

  const key = text.toLowerCase();
  return [text, ...history.filter((item) => item.toLowerCase() !== key)].slice(
    0,
    max,
  );
}
