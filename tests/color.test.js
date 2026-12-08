import assert from "node:assert/strict";
import { test } from "node:test";
import { convertColor } from "../js/tools/color.js";

test("converts primary colors between HEX, RGB, and HSL", () => {
  const red = convertColor("#ff0000");
  assert.equal(red.hex, "#ff0000");
  assert.equal(red.rgb, "rgb(255, 0, 0)");
  assert.equal(red.hsl, "hsl(0, 100%, 50%)");
  assert.equal(convertColor("#FF0000").hex, "#ff0000");
  assert.equal(convertColor("#f00").hex, "#ff0000");
  assert.equal(convertColor("ff0000").hex, "#ff0000");

  assert.equal(convertColor("#00ff00").hsl, "hsl(120, 100%, 50%)");
  assert.equal(convertColor("#0000ff").hsl, "hsl(240, 100%, 50%)");
  assert.equal(convertColor("#ffffff").hsl, "hsl(0, 0%, 100%)");
  assert.equal(convertColor("#000000").hsl, "hsl(0, 0%, 0%)");
  assert.equal(convertColor("#808080").hsl, "hsl(0, 0%, 50%)");
  assert.equal(convertColor("#abc").hex, "#aabbcc");
});

test("accepts rgb() and hsl() syntax, including alpha", () => {
  assert.equal(convertColor("rgb(255, 0, 0)").hex, "#ff0000");
  assert.equal(convertColor("rgb(255,0,0)").hex, "#ff0000");
  assert.equal(convertColor("rgb(100%, 0%, 0%)").hex, "#ff0000");
  assert.equal(convertColor("rgb(255 0 0)").hex, "#ff0000");
  assert.equal(convertColor("hsl(120, 100%, 50%)").hex, "#00ff00");
  assert.equal(convertColor("hsl(120 100% 50%)").hex, "#00ff00");
  assert.equal(convertColor("hsl(120deg, 100%, 50%)").hex, "#00ff00");
  assert.equal(convertColor("hsl(-120, 100%, 50%)").hex, "#0000ff");

  const faded = convertColor("rgb(255, 0, 0, 0.5)");
  assert.equal(faded.hex, "#ff000080");
  assert.equal(faded.rgb, "rgba(255, 0, 0, 0.5)");
  assert.equal(faded.a, 0.5);
});

test("round-trips a mixed color and rejects values it cannot parse", () => {
  const color = convertColor("#1f6b45");
  assert.equal(color.hex, "#1f6b45");
  assert.equal(color.rgb, "rgb(31, 107, 69)");
  const back = convertColor(color.hsl);
  assert.ok(Math.abs(back.r - 31) <= 1);
  assert.ok(Math.abs(back.g - 107) <= 1);
  assert.ok(Math.abs(back.b - 69) <= 1);

  assert.equal(convertColor("").empty, true);
  assert.equal(convertColor("  #00ff00  ").hex, "#00ff00");
  assert.equal(convertColor("red").ok, false);
  assert.equal(convertColor("#gg0000").ok, false);
  assert.equal(convertColor("rgb(256, 0, 0)").ok, false);
  assert.equal(convertColor("hsl(10, 120%, 50%)").ok, false);
  assert.equal(convertColor(null).ok, false);
});
