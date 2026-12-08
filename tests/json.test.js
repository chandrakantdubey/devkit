import assert from "node:assert/strict";
import { test } from "node:test";
import {
  SAMPLE_JSON,
  formatJson,
  minifyJson,
  summarizeJson,
  validateJson,
} from "../js/tools/json.js";

test("formats, minifies, and round-trips JSON", () => {
  const formatted = formatJson(SAMPLE_JSON, 2);
  assert.equal(formatted.ok, true);
  assert.equal(formatted.summary, "object · 4 keys");
  assert.match(formatted.output, /\n {2}"tool": "devkit"/);
  assert.match(formatted.output, /\n$/);
  assert.deepEqual(JSON.parse(formatted.output), JSON.parse(SAMPLE_JSON));

  const minified = minifyJson(`{\n  "a": 1,\n  "b": [true, null]\n}\n`);
  assert.equal(minified.output, '{"a":1,"b":[true,null]}');
  assert.equal(formatJson('{"a":1}', "\t").output, '{\n\t"a": 1\n}\n');
  assert.equal(formatJson('{"a":1}', 4).output, '{\n    "a": 1\n}\n');
});

test("describes JSON values and accepts a leading BOM", () => {
  assert.equal(validateJson("[1, 2, 3]").summary, "array · 3 items");
  assert.equal(validateJson('{"a": 1}').summary, "object · 1 key");
  assert.equal(validateJson("true").summary, "boolean");
  assert.equal(validateJson("null").summary, "null");
  assert.equal(validateJson('"café"').summary, "string");
  assert.equal(validateJson("\uFEFF{\"ok\":true}").ok, true);
  assert.equal(summarizeJson([]), "array · 0 items");
});

test("reports a location for malformed JSON", () => {
  const missing = validateJson('{\n  "a":\n}');
  assert.equal(missing.ok, false);
  assert.match(missing.error, /line 3, column 1/);
  assert.match(missing.error, /Unexpected character "}"/);

  assert.match(validateJson("{'a':1}").error, /line 1, column 2/);
  assert.match(validateJson('"abc').error, /Unterminated string/);
  assert.match(validateJson('{"a":1,}').error, /property name/);
  assert.match(validateJson("[1, 2,]").error, /closing bracket|Unexpected character/);
  assert.match(validateJson('{"a":1} trailing').error, /extra characters/);
});

test("treats blank input as empty and rejects huge input", () => {
  assert.equal(validateJson("").empty, true);
  assert.equal(validateJson(" \n\t").empty, true);
  assert.equal(validateJson(null).ok, false);
  const huge = validateJson("x".repeat(500_001));
  assert.equal(huge.ok, false);
  assert.match(huge.error, /limit/i);
});

test("rejects non-finite numbers instead of turning them into null", () => {
  const huge = formatJson("1e309");
  assert.equal(huge.ok, false);
  assert.match(huge.error, /finite/i);
  assert.equal(huge.output, undefined);
  const nested = minifyJson('{"n":1e309,"ok":true}');
  assert.equal(nested.ok, false);
  assert.equal(formatJson("[-1e309]").ok, false);
  assert.equal(validateJson("1e308").ok, true);
});

test("reports duplicate keys without dropping the warning", () => {
  const formatted = formatJson('{"a":1,"a":2}');
  assert.equal(formatted.ok, true);
  assert.equal(formatted.warning, true);
  assert.match(formatted.summary, /Duplicate key "a" was overwritten/);
  assert.equal(JSON.parse(formatted.output).a, 2);
  assert.match(validateJson('{"a":1,"\\u0061":2}').summary, /Duplicate key "a"/);
  assert.equal(validateJson('{"a":1,"b":2}').warning, false);
  const nested = validateJson('{"a":[{"b":1,"b":2}]}');
  assert.match(nested.summary, /Duplicate key "b"/);
});

test("reports malformed JSON without executing it", () => {
  assert.match(validateJson("NaN").error, /line 1/);
  assert.match(validateJson("+1").error, /line 1/);
  assert.match(validateJson("01").error, /line 1/);
  assert.match(validateJson("{/*no*/\"a\":1}").error, /line 1/);
  assert.match(validateJson('"\\x41"').error, /escape|line 1/);
  assert.match(validateJson("\"a\nb\"").error, /control character|line/);
  const deep = validateJson(`${"[".repeat(1200)}1${"]".repeat(1200)}`);
  assert.equal(typeof deep.ok, "boolean");
  assert.equal(Object.prototype.polluted, undefined);
});

test("does not pollute Object.prototype when formatting __proto__", () => {
  const result = formatJson('{"__proto__":{"polluted":true}}');
  assert.equal(result.ok, true);
  assert.equal(Object.prototype.polluted, undefined);
  assert.match(result.output, /__proto__/);
});
