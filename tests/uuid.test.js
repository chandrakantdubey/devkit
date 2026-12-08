import assert from "node:assert/strict";
import { test } from "node:test";
import { generateUuid, generateUuids, isUuidV4, uuidFromBytes } from "../js/tools/uuid.js";

test("sets the version and variant bits without changing the input", () => {
  const bytes = new Uint8Array(16);
  assert.equal(uuidFromBytes(bytes), "00000000-0000-4000-8000-000000000000");
  assert.equal(bytes[6], 0);
  assert.equal(bytes[8], 0);
  const filled = new Uint8Array(16).fill(0xff);
  assert.equal(uuidFromBytes(filled), "ffffffff-ffff-4fff-bfff-ffffffffffff");
  assert.throws(() => uuidFromBytes(new Uint8Array(15)), /16 bytes/);
});

test("recognizes version 4 ids and rejects other versions", () => {
  assert.equal(isUuidV4("ffffffff-ffff-4fff-bfff-ffffffffffff"), true);
  assert.equal(isUuidV4("FFFFFFFF-FFFF-4FFF-BFFF-FFFFFFFFFFFF"), true);
  assert.equal(isUuidV4("00000000-0000-1000-8000-000000000000"), false);
  assert.equal(isUuidV4("00000000-0000-4000-0000-000000000000"), false);
  assert.equal(isUuidV4("not-a-uuid"), false);
  assert.equal(isUuidV4(null), false);
});

test("generates unique lowercase UUID v4 values with Web Crypto", () => {
  const seen = new Set();
  for (let index = 0; index < 20; index += 1) {
    const value = generateUuid();
    assert.equal(value, value.toLowerCase());
    assert.equal(isUuidV4(value), true);
    seen.add(value);
  }
  assert.equal(seen.size, 20);
  const batch = generateUuids(3);
  assert.equal(batch.ok, true);
  assert.equal(batch.uuids.length, 3);
});

test("rejects counts outside 1 to 50", () => {
  for (const count of [0, -1, 51, 1.5, Number.NaN, "2", null]) {
    assert.equal(generateUuids(count).ok, false);
  }
});
