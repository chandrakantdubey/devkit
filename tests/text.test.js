import assert from "node:assert/strict";
import { test } from "node:test";
import { SAMPLE_TEXT, inspectText } from "../js/tools/text.js";

test("counts code points, words, lines, and UTF-8 bytes", () => {
  assert.deepEqual(inspectText(""), {
    ok: true, characters: 0, words: 0, lines: 0, bytes: 0, codeUnits: 0, unpairedSurrogate: false,
  });
  const cafe = inspectText("café 🙂");
  assert.equal(cafe.characters, 6);
  assert.equal(cafe.bytes, 10);
  assert.equal(cafe.words, 2);
  assert.equal(cafe.lines, 1);
  assert.ok(cafe.codeUnits > cafe.characters);

  assert.equal(inspectText("one   two\nthree").words, 3);
  assert.equal(inspectText("a\nb\n").lines, 3);
  assert.equal(inspectText("   ").words, 0);

  const sample = inspectText(SAMPLE_TEXT);
  assert.equal(sample.characters, 27);
  assert.equal(sample.words, 6);
  assert.equal(sample.lines, 2);
  assert.equal(sample.bytes, 33);
  assert.equal(sample.unpairedSurrogate, false);

  const lone = inspectText("\uD800");
  assert.equal(lone.characters, 1);
  assert.equal(lone.bytes, 3);
  assert.equal(lone.unpairedSurrogate, true);
  assert.equal(inspectText("🙂").unpairedSurrogate, false);
});

test("rejects non-text and oversized input", () => {
  assert.equal(inspectText(null).ok, false);
  assert.match(inspectText("x".repeat(500_001)).error, /limit/i);
});
