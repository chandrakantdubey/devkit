import assert from "node:assert/strict";
import { test } from "node:test";
import { SHA256_ABC, hashBoth, hashText } from "../js/tools/hash.js";

const SHA256_EMPTY = "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855";
const SHA256_CAFE = "850f7dc43910ff890f8879c0ed26fe697c93a067ad93a7d50f466a7028a9bf4e";
const SHA512_ABC = "ddaf35a193617abacc417349ae20413112e6fa4e89a97ea20a9eeee64b55d39a2192992a274fc1a836ba3c23a3feebbd454d4423643ce80e2a9ac94fa54ca49f";
const SHA512_EMPTY = "cf83e1357eefb8bdf1542850d66d8007d620e4050b5715dc83f4a921d36ce9ce47d0d13c5d85f2b0ff8318d2877eec2f63b931bd47417a81a538327af927da3e";

test("matches published SHA-256 and SHA-512 vectors", async () => {
  assert.equal((await hashText("abc", "SHA-256")).hex, SHA256_ABC);
  assert.equal((await hashText("", "SHA-256")).hex, SHA256_EMPTY);
  assert.equal((await hashText("café", "SHA-256")).hex, SHA256_CAFE);
  assert.equal((await hashText("abc", "SHA-512")).hex, SHA512_ABC);
  assert.equal((await hashText("", "SHA-512")).hex, SHA512_EMPTY);
  const both = await hashBoth("abc");
  assert.equal(both.sha256, SHA256_ABC);
  assert.equal(both.sha512, SHA512_ABC);
  assert.equal(both.bytes, 3);
});

test("rejects unknown algorithms and oversized text", async () => {
  assert.equal((await hashText("abc", "SHA-1")).ok, false);
  assert.equal((await hashText(null, "SHA-256")).ok, false);
  assert.match((await hashText("a".repeat(500_001), "SHA-256")).error, /limit/i);
  assert.match((await hashText("\uD800", "SHA-256")).error, /surrogate/i);
  assert.equal((await hashText("🙂", "SHA-256")).ok, true);
});
