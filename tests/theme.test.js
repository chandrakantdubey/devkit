import assert from "node:assert/strict";
import { test } from "node:test";
import { normalizeTheme } from "../js/theme.js";

test("keeps only dark, light, and system theme names", () => {
  assert.equal(normalizeTheme("dark"), "dark");
  assert.equal(normalizeTheme("light"), "light");
  assert.equal(normalizeTheme("system"), "system");
  assert.equal(normalizeTheme("blue"), "system");
  assert.equal(normalizeTheme(""), "system");
  assert.equal(normalizeTheme(null), "system");
  assert.equal(normalizeTheme(undefined), "system");
});
