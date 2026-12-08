import assert from "node:assert/strict";
import { test } from "node:test";
import { fromIso, fromUnix } from "../js/tools/timestamp.js";

test("converts the epoch and a known second value", () => {
  const epoch = fromUnix("0", "s");
  assert.equal(epoch.isoUtc, "1970-01-01T00:00:00.000Z");
  assert.equal(epoch.unixSeconds, 0);
  assert.equal(epoch.unixMilliseconds, 0);

  const known = fromUnix("1700000000", "s");
  assert.equal(known.isoUtc, "2023-11-14T22:13:20.000Z");
  assert.equal(fromUnix("1700000000000", "ms").isoUtc, known.isoUtc);
  assert.equal(fromUnix("-1", "s").isoUtc, "1969-12-31T23:59:59.000Z");
  assert.equal(fromUnix("1.5", "s").unixMilliseconds, 1500);
  assert.equal(fromUnix("1.5", "s").unixSeconds, 1);
});

test("reads ISO dates, offsets, and date-only values", () => {
  const utc = fromIso("2026-12-08T12:00:00Z");
  assert.equal(utc.isoUtc, "2026-12-08T12:00:00.000Z");
  assert.match(utc.assumption, /zone/i);
  assert.equal(fromIso("2026-12-08T17:30:00+05:30").isoUtc, utc.isoUtc);
  assert.equal(fromIso("2026-12-08 12:00:00Z").isoUtc, utc.isoUtc);

  const dateOnly = fromIso("2026-12-08");
  assert.equal(dateOnly.isoUtc, "2026-12-08T00:00:00.000Z");
  assert.match(dateOnly.assumption, /UTC/);
  assert.equal(typeof dateOnly.local, "string");
});

test("keeps extreme timestamps exact and reports lost precision", () => {
  const edge = fromUnix("8640000000000000", "ms");
  assert.equal(edge.ok, true);
  assert.equal(edge.precisionDropped, false);
  assert.equal(edge.unixMilliseconds, 8640000000000000);
  assert.equal(fromUnix("-8640000000000000", "ms").isoUtc, new Date(-8640000000000000).toISOString());
  assert.equal(fromUnix("8640000000000001", "ms").ok, false);
  assert.equal(fromUnix("-8640000000000001", "ms").ok, false);
  assert.equal(fromUnix("8640000000001", "s").ok, false);
  assert.equal(fromUnix("8640000000000", "s").ok, true);
  assert.equal(fromUnix("9".repeat(40), "ms").ok, false);
  assert.match(fromUnix("1".repeat(500_001), "ms").error, /limit/i);

  const dropped = fromUnix("0.0004", "s");
  assert.equal(dropped.unixMilliseconds, 0);
  assert.equal(dropped.precisionDropped, true);
  assert.equal(fromUnix("1.5", "s").precisionDropped, false);
  assert.equal(fromUnix("0.1", "s").unixMilliseconds, 100);
  assert.equal(fromUnix("0.1", "s").precisionDropped, false);

  const fraction = fromIso("2026-12-08T12:00:00.123456789Z");
  assert.equal(fraction.isoUtc, "2026-12-08T12:00:00.123Z");
  assert.match(fraction.assumption, /milliseconds were dropped/);
  assert.doesNotMatch(fromIso("2026-12-08T12:00:00.123000Z").assumption, /dropped/);

  const endOfDay = fromIso("2026-12-08T24:00:00Z");
  assert.equal(endOfDay.isoUtc, "2026-12-09T00:00:00.000Z");
  assert.match(endOfDay.assumption, /next day/);
  assert.equal(fromIso("2026-12-08T24:00:01Z").ok, false);
  assert.equal(fromIso("2026-12-08T12:00:00+99:99").ok, false);
});

test("rejects malformed timestamps and dates", () => {
  assert.equal(fromUnix("", "s").empty, true);
  assert.equal(fromUnix("soon", "s").ok, false);
  assert.equal(fromUnix("1", "minutes").ok, false);
  assert.equal(fromUnix("1e20", "s").ok, false);
  assert.equal(fromIso("").empty, true);
  assert.equal(fromIso("Tuesday").ok, false);
  assert.equal(fromIso("2026-13-08").ok, false);
  assert.equal(fromUnix(null, "s").ok, false);
});
