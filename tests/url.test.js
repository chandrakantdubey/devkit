import assert from "node:assert/strict";
import { test } from "node:test";
import { SAMPLE_URL, decodeUrl, encodeUrl } from "../js/tools/url.js";

test("encodes components and full URIs differently", () => {
  assert.equal(encodeUrl("a b", "component").output, "a%20b");
  assert.equal(encodeUrl("a/b", "component").output, "a%2Fb");
  assert.equal(encodeUrl("café", "component").output, "caf%C3%A9");
  assert.equal(encodeUrl("https://example.com/a b?q=1", "full").output, "https://example.com/a%20b?q=1");
  const component = encodeUrl(SAMPLE_URL, "component").output;
  const full = encodeUrl(SAMPLE_URL, "full").output;
  assert.match(component, /%3A%2F%2F/);
  assert.match(full, /^https:\/\/example\.com\/search\?q=/);
  assert.doesNotMatch(full, /%3A/);
});

test("decodes percent-encoding and form plus signs", () => {
  assert.equal(decodeUrl("a%20b", { mode: "component" }).output, "a b");
  assert.equal(decodeUrl("%C3%A9", { mode: "component" }).output, "é");
  assert.equal(decodeUrl("a+b", { mode: "component" }).output, "a+b");
  assert.equal(decodeUrl("a+b", { mode: "component", plusAsSpace: true }).output, "a b");
  assert.equal(decodeUrl("a+b", { mode: "full", plusAsSpace: true }).output, "a+b");
  assert.equal(decodeUrl(encodeUrl(SAMPLE_URL, "full").output, { mode: "full" }).output, SAMPLE_URL);
});

test("rejects malformed escapes and unpaired surrogates", () => {
  assert.match(decodeUrl("%ZZ", { mode: "component" }).error, /hex digits/);
  assert.match(decodeUrl("%", { mode: "full" }).error, /hex digits/);
  assert.match(decodeUrl("%2", { mode: "component" }).error, /hex digits/);
  assert.match(decodeUrl("%%41", { mode: "component" }).error, /hex digits/);
  assert.match(decodeUrl("%C3", { mode: "component" }).error, /UTF-8/);
  assert.match(decodeUrl("%C0%AF", { mode: "component" }).error, /UTF-8/);
  assert.match(decodeUrl("%ED%A0%80", { mode: "component" }).error, /UTF-8/);
  assert.equal(decodeUrl("%00", { mode: "component" }).output, "\u0000");

  const reserved = decodeUrl("%3A%2F", { mode: "full" });
  assert.equal(reserved.output, "%3A%2F");
  assert.match(reserved.note, /Component mode/);
  assert.equal(decodeUrl("%3A%2F", { mode: "component" }).output, ":/");

  assert.equal(encodeUrl("\uD800", "component").ok, false);
  assert.equal(encodeUrl("\uD800", "full").ok, false);
  assert.match(encodeUrl("a\uDC00b", "component").error, /surrogate/i);
  assert.equal(encodeUrl("café", "component").output, "caf%C3%A9");
  assert.equal(decodeUrl("%ZZ", { mode: "component" }).ok, false);
  assert.equal(decodeUrl("%", { mode: "full" }).ok, false);
  assert.equal(encodeUrl("a", "query").ok, false);
  assert.equal(decodeUrl("%20", {}).ok, false);
  assert.match(decodeUrl("x".repeat(500_001), { mode: "component" }).error, /limit/i);
});
