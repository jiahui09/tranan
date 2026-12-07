import { test } from "node:test";
import assert from "node:assert/strict";

import { mergeHistory, sanitizeHistory } from "../src/history.js";

test("mergeHistory puts the newest word first", () => {
  assert.deepEqual(mergeHistory(["alpha", "beta"], "gamma"), [
    "gamma",
    "alpha",
    "beta",
  ]);
});

test("mergeHistory dedupes case-insensitively and keeps canonical casing", () => {
  assert.deepEqual(mergeHistory(["Alpha", "beta"], "alpha"), [
    "alpha",
    "beta",
  ]);
});

test("mergeHistory respects the maximum length", () => {
  const result = mergeHistory(["a", "b", "c"], "d", 3);
  assert.deepEqual(result, ["d", "a", "b"]);
});

test("mergeHistory ignores blank words and invalid existing values", () => {
  assert.deepEqual(mergeHistory(["alpha", null, 42, " alpha "], "  "), [
    "alpha",
  ]);
});

test("sanitizeHistory removes invalid and duplicate entries and caps length", () => {
  assert.deepEqual(
    sanitizeHistory(["one", "", "TWO", "two", null, 3, "three"], 2),
    ["one", "TWO"],
  );
  assert.deepEqual(sanitizeHistory("not an array"), []);
});
