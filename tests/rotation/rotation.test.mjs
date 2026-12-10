// V19: On rotation logic. Expected values are hand-derived from D19: index = floor(now / 300000) mod n,
// re-ticked at the next 5-minute boundary; the server gate hides placeholders in production.
import { test } from "node:test";
import assert from "node:assert/strict";
import { BUCKET_MS, bucketIndex, delayToNext, hasPlaceholder, gateRows } from "../../lib/rotation.js";

test("bucket is five minutes", () => {
  assert.equal(BUCKET_MS, 300000);
});

test("bucket index on a fake clock, n = 3 (hand-derived)", () => {
  const cases = [
    [0, 0],
    [1, 0],
    [299999, 0], // last ms of bucket 0 (ceil would say 1)
    [300000, 1], // first ms of bucket 1
    [599999, 1],
    [600000, 2],
    [899999, 2],
    [900000, 0], // 3 mod 3: wraps
    [1500000, 2], // bucket 5 mod 3
  ];
  for (const [now, want] of cases) assert.equal(bucketIndex(now, 3), want, `now=${now}`);
});

test("bucket index for a real epoch time, n = 3 and n = 4", () => {
  // 1700000000000 / 300000 = 5666666.666..., floor 5666666. 5666666 = 3 * 1888888 + 2 = 4 * 1416666 + 2.
  assert.equal(bucketIndex(1700000000000, 3), 2);
  assert.equal(bucketIndex(1700000000000, 4), 2);
});

test("one row is always index 0; no rows is null", () => {
  assert.equal(bucketIndex(123456789, 1), 0);
  assert.equal(bucketIndex(123456789, 0), null);
});

test("delay to the next boundary", () => {
  assert.equal(delayToNext(0), 300000); // exactly on a boundary: a full bucket away
  assert.equal(delayToNext(1), 299999);
  assert.equal(delayToNext(299999), 1);
  assert.equal(delayToNext(300000), 300000);
  assert.equal(delayToNext(450000), 150000);
  assert.equal(delayToNext(1700000000000), 100000); // 1700000000000 mod 300000 = 200000
});

test("the bucket changes exactly at now + delayToNext (server and client agree for one time)", () => {
  for (const now of [0, 1, 123456, 299999, 300000, 1700000000000, 1700000123456]) {
    const at = now + delayToNext(now);
    assert.notEqual(bucketIndex(at, 7), bucketIndex(now, 7), `now=${now}`);
    assert.equal(bucketIndex(at - 1, 7), bucketIndex(now, 7), `now=${now}`);
  }
});

test("pure: same inputs, same output, and it never reads the real clock", () => {
  const real = Date.now;
  Date.now = () => {
    throw new Error("Date.now read");
  };
  try {
    assert.equal(bucketIndex(900000, 3), bucketIndex(900000, 3));
    assert.equal(delayToNext(450000), delayToNext(450000));
  } finally {
    Date.now = real;
  }
});

const real = (n) => ({ title: `t${n}`, artist: `a${n}`, url: `https://open.spotify.com/track/x${n}`, cover: null, placeholder: false });
const fake = (n) => ({ title: `p${n}`, artist: `pa${n}`, url: null, cover: null, placeholder: true });

test("hasPlaceholder", () => {
  assert.equal(hasPlaceholder([real(1), real(2)]), false);
  assert.equal(hasPlaceholder([real(1), fake(2)]), true);
  assert.equal(hasPlaceholder([]), false);
});

test("gate: production + any placeholder hides the card", () => {
  assert.equal(gateRows([fake(1), fake(2), fake(3)], "production"), null);
  assert.equal(gateRows([real(1), fake(2)], "production"), null);
});

test("gate: renders real rows in production, and anything outside production", () => {
  const rows = [real(1), real(2)];
  assert.deepEqual(gateRows(rows, "production"), rows);
  const mixed = [real(1), fake(2)];
  assert.deepEqual(gateRows(mixed, "preview"), mixed);
  assert.deepEqual(gateRows(mixed, "development"), mixed);
  assert.deepEqual(gateRows(mixed, undefined), mixed);
});

test("gate: no rows is null in every environment", () => {
  for (const env of ["production", "preview", undefined]) assert.equal(gateRows([], env), null);
  assert.equal(gateRows(undefined, "preview"), null);
});
