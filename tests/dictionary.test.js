import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import {
  lookupWord,
  normalizeQuery,
  parseEntries,
} from "../src/dictionary.js";

const fixture = JSON.parse(
  readFileSync(new URL("./fixtures/serendipity.json", import.meta.url), "utf8"),
);

function jsonResponse(payload, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => payload,
  };
}

test("normalizeQuery trims, collapses whitespace and strips control characters", () => {
  assert.equal(normalizeQuery("  hello   world  "), "hello world");
  assert.equal(normalizeQuery("a\u0000b\u200bc"), "a b c");
  assert.equal(normalizeQuery(null), "");
  assert.equal(normalizeQuery("   "), "");
  assert.equal(normalizeQuery("a".repeat(80)).length, 64);
});

test("parseEntries extracts word, phonetic, meanings and source", () => {
  const parsed = parseEntries(fixture);

  assert.ok(parsed);
  assert.equal(parsed.word, "serendipity");
  assert.equal(parsed.phonetic, "/ˌsɛ.ɹən.ˈdɪ.pɪ.ti/");
  assert.equal(parsed.meanings.length, 1);
  assert.equal(parsed.meanings[0].partOfSpeech, "noun");
  assert.equal(parsed.meanings[0].posLabel, "名词");
  assert.equal(parsed.meanings[0].definitions.length, 2);
  assert.equal(
    parsed.meanings[0].definitions[0].definition,
    "A combination of events which have come together by chance to make a surprisingly good or wonderful outcome.",
  );
  assert.equal(parsed.source.url, "https://en.wiktionary.org/wiki/serendipity");
  assert.equal(parsed.source.licenseName, "CC BY-SA 3.0");
});

test("parseEntries merges meanings with the same part of speech and dedupes definitions", () => {
  const parsed = parseEntries([
    {
      word: "test",
      meanings: [
        {
          partOfSpeech: "noun",
          definitions: [{ definition: "A thing." }],
        },
      ],
    },
    {
      word: "test",
      meanings: [
        {
          partOfSpeech: "noun",
          definitions: [
            { definition: "A thing." },
            { definition: "Another thing.", example: "This is an example." },
          ],
        },
      ],
    },
  ]);

  assert.ok(parsed);
  assert.equal(parsed.meanings.length, 1);
  assert.equal(parsed.meanings[0].definitions.length, 2);
  assert.equal(
    parsed.meanings[0].definitions[1].example,
    "This is an example.",
  );
});

test("parseEntries drops unsafe source URLs and returns null for invalid payloads", () => {
  const parsed = parseEntries([
    {
      word: "unsafe",
      sourceUrls: ["javascript:alert(1)", "https://en.wiktionary.org/wiki/unsafe"],
      license: { name: "Unsafe license", url: "javascript:alert(1)" },
      meanings: [
        {
          partOfSpeech: "noun",
          definitions: [{ definition: "Something." }],
        },
      ],
    },
  ]);

  assert.ok(parsed);
  assert.equal(parsed.source.url, "https://en.wiktionary.org/wiki/unsafe");
  assert.equal(
    parsed.source.licenseUrl,
    "https://creativecommons.org/licenses/by-sa/3.0/",
  );

  assert.equal(parseEntries([]), null);
  assert.equal(parseEntries("not an array"), null);
  assert.equal(parseEntries([{ word: "empty" }]), null);
});

test("lookupWord returns parsed data on success and encodes spaces", async () => {
  let requestedUrl = "";

  const result = await lookupWord("  Ice   cream  ", {
    fetchImpl: async (url) => {
      requestedUrl = url;
      return jsonResponse(fixture);
    },
  });

  assert.equal(result.ok, true);
  assert.equal(result.data.word, "serendipity");
  assert.equal(
    requestedUrl,
    "https://api.dictionaryapi.dev/api/v2/entries/en/Ice%20cream",
  );
});

test("lookupWord rejects empty input without calling the API", async () => {
  let called = false;

  const result = await lookupWord("   ", {
    fetchImpl: async () => {
      called = true;
      return jsonResponse(fixture);
    },
  });

  assert.equal(result.ok, false);
  assert.equal(result.code, "EMPTY");
  assert.equal(called, false);
});

test("lookupWord maps 404 and empty payloads to NOT_FOUND", async () => {
  const notFound = await lookupWord("nope", {
    fetchImpl: async () => jsonResponse({}, 404),
  });
  assert.equal(notFound.ok, false);
  assert.equal(notFound.code, "NOT_FOUND");

  const emptyPayload = await lookupWord("nope", {
    fetchImpl: async () => jsonResponse([]),
  });
  assert.equal(emptyPayload.ok, false);
  assert.equal(emptyPayload.code, "NOT_FOUND");
});

test("lookupWord maps HTTP errors and bad JSON", async () => {
  const serverError = await lookupWord("word", {
    fetchImpl: async () => jsonResponse({}, 500),
  });
  assert.equal(serverError.ok, false);
  assert.equal(serverError.code, "HTTP");

  const badJson = await lookupWord("word", {
    fetchImpl: async () => ({
      ok: true,
      status: 200,
      json: async () => {
        throw new SyntaxError("bad json");
      },
    }),
  });
  assert.equal(badJson.ok, false);
  assert.equal(badJson.code, "BAD_RESPONSE");
});

test("lookupWord maps network errors and timeouts", async () => {
  const network = await lookupWord("word", {
    fetchImpl: async () => {
      throw new TypeError("Failed to fetch");
    },
  });
  assert.equal(network.ok, false);
  assert.equal(network.code, "NETWORK");

  const timeout = await lookupWord("word", {
    fetchImpl: (_url, init) =>
      new Promise((_resolve, reject) => {
        init.signal.addEventListener(
          "abort",
          () => {
            const error = new Error("Aborted");
            error.name = "AbortError";
            reject(error);
          },
          { once: true },
        );
      }),
    timeoutMs: 25,
  });
  assert.equal(timeout.ok, false);
  assert.equal(timeout.code, "TIMEOUT");
});
