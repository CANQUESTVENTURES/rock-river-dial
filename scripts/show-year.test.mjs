import assert from "node:assert/strict";
import test from "node:test";
import { isShowYear } from "../src/lib/show-year.ts";

test("the newest year to browse follows the calendar", () => {
  const dec = new Date("2026-12-31T23:59:59Z");
  const jan = new Date("2027-01-01T00:00:00Z");
  assert.equal(isShowYear(2026, dec), true);
  assert.equal(isShowYear(2027, dec), false);
  assert.equal(isShowYear(2027, jan), true);
  assert.equal(isShowYear(2028, jan), false);
  for (const now of [dec, jan]) {
    assert.equal(isShowYear(0, now), true);
    assert.equal(isShowYear(1930, now), true);
    assert.equal(isShowYear(1929, now), false);
  }
});
