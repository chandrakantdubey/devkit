import assert from "node:assert/strict";
import { test } from "node:test";
import { SAMPLE_BASE64, SAMPLE_TEXT, decodeBase64, encodeBase64 } from "../js/tools/base64.js";

test("encodes known ASCII and Unicode vectors", () => {
  assert.deepEqual(encodeBase64(""), { ok: true, output: "", bytes: 0 });
  assert.equal(encodeBase64("f").output, "Zg==");
  assert.equal(encodeBase64("fo").output, "Zm8=");
  assert.equal(encodeBase64("foo").output, "Zm9v");
  assert.equal(encodeBase64("hello").output, "aGVsbG8=");
  assert.equal(encodeBase64("café").output, "Y2Fmw6k=");
  assert.equal(encodeBase64("🙂").output, "8J+Zgg==");
  assert.equal(encodeBase64("开发").output, "5byA5Y+R");
  assert.equal(encodeBase64(SAMPLE_TEXT).output, SAMPLE_BASE64);
});

test("round-trips Unicode, URL-safe alphabet, and whitespace", () => {
  for (const text of ["hello", "café", "🙂", "开发", "line\nbreak", SAMPLE_TEXT]) {
    const encoded = encodeBase64(text);
    assert.equal(decodeBase64(encoded.output).output, text);
    const urlSafe = encodeBase64(text, { urlSafe: true });
    assert.equal(urlSafe.output.includes("+"), false);
    assert.equal(urlSafe.output.includes("/"), false);
    assert.equal(urlSafe.output.includes("="), false);
    assert.equal(decodeBase64(urlSafe.output).output, text);
  }
  assert.equal(encodeBase64("🙂", { urlSafe: true }).output, "8J-Zgg");
  assert.equal(decodeBase64("8J-Zgg").output, "🙂");
  assert.equal(decodeBase64("Y2Fm\nw6k=").output, "café");
});

test("rejects unpaired surrogates and ill-formed UTF-8", () => {
  assert.match(encodeBase64("\uD800").error, /surrogate/i);
  assert.match(encodeBase64("a\uD800b").error, /surrogate/i);
  assert.match(encodeBase64("\uDFFF").error, /surrogate/i);
  assert.equal(encodeBase64("🙂").ok, true);
  assert.match(decodeBase64("7aCA").error, /UTF-8/);
  const encoded = encodeBase64("ÿ", { urlSafe: true });
  assert.equal(decodeBase64(encoded.output).output, "ÿ");
});

test("rejects malformed Base64 and non-UTF-8 bytes", () => {
  assert.equal(decodeBase64("   \n").empty, true);
  assert.equal(decodeBase64("@@@@").ok, false);
  assert.match(decodeBase64("a").error, /length/i);
  assert.match(decodeBase64("/w==").error, /UTF-8/);
  assert.equal(decodeBase64(null).ok, false);
  assert.equal(encodeBase64(null).ok, false);
  assert.match(decodeBase64("A".repeat(500_001)).error, /limit/i);
});
