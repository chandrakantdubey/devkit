import assert from "node:assert/strict";
import { test } from "node:test";
import { testRegex } from "../js/tools/regex.js";

test("finds matches, groups, and flags", () => {
  const numbers = testRegex("\\d+", "", "a12 b34");
  assert.equal(numbers.addedGlobal, true);
  assert.deepEqual(numbers.matches.map((match) => [match.index, match.value]), [[1, "12"], [5, "34"]]);

  const groups = testRegex("(\\w+)=(\\d+)", "g", "id=4");
  assert.deepEqual(groups.matches[0].groups, ["id", "4"]);
  assert.equal(groups.addedGlobal, false);

  const named = testRegex("(?<num>\\d+)", "g", "a4");
  assert.equal(named.matches[0].named.num, "4");
  assert.equal(Object.getPrototypeOf(named.matches[0].named), null);

  assert.equal(testRegex("^b", "m", "a\nb").matches[0].value, "b");
  assert.equal(testRegex("^b", "", "a\nb").matches.length, 0);
  assert.equal(testRegex(".", "s", "\n").matches[0].value, "\n");
  assert.equal(testRegex(".", "", "\n").matches.length, 0);
  assert.equal(testRegex("\\p{L}+", "u", "café 1").matches[0].value, "café");
});

test("stops empty matches and rejects bad patterns", () => {
  const zeros = testRegex("a*", "", "bbb");
  assert.equal(zeros.ok, true);
  assert.ok(zeros.matches.length > 0);
  assert.ok(zeros.matches.length <= 8);

  assert.equal(testRegex("", "g", "abc").empty, true);
  assert.equal(testRegex("[", "g", "abc").ok, false);
  assert.equal(testRegex("a", "y", "a").ok, false);
  assert.equal(testRegex("a", "gg", "a").ok, false);
  const withoutUnicode = testRegex("\\p{L}+", "", "café");
  const matchedLetters = withoutUnicode.ok && withoutUnicode.matches.some((match) => match.value === "café");
  assert.equal(matchedLetters, false);
  assert.match(testRegex("a".repeat(1001), "", "a").error, /1,000/);
  assert.match(testRegex("a", "", "b".repeat(20_001)).error, /20,000/);

  for (const pattern of ["(", "*", "+", "?", "\\", "(?", "(?<1a>a)", "[a-"]) {
    const result = testRegex(pattern, "g", "abc");
    assert.equal(result.ok, false, pattern);
    assert.equal(typeof result.error, "string");
  }

  const exact = testRegex("a", "g", "a".repeat(500));
  assert.equal(exact.matches.length, 500);
  assert.equal(exact.truncated, false);
  const over = testRegex("a", "g", "a".repeat(501));
  assert.equal(over.matches.length, 500);
  assert.equal(over.truncated, true);

  const namedProto = testRegex("(?<__proto__>a)", "g", "a");
  assert.equal(namedProto.ok, true);
  assert.equal(Object.prototype.a, undefined);
  assert.equal(Object.hasOwn(namedProto.matches[0].named, "__proto__"), true);
  assert.equal(namedProto.matches[0].named["__proto__"], "a");
});
