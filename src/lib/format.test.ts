// Dates are checked on New York time, where a UTC-midnight bug shows up as the day before.
process.env.TZ = "America/New_York";

import { describe, expect, it } from "vitest";
import { heat, money, shortDate } from "./format";

describe("money (price stickers on cards)", () => {
  it.each([
    [0.5, "$0.50"],
    [12.345, "$12.35"],
    [150.4, "$150"],
    [1234, "$1.2k"],
    [25_000, "$25.0k"],
  ])("%s → %s", (n, label) => expect(money(n)).toBe(label));
  it("picks the style after rounding, so a price never reads $100.00 or $1000", () => {
    expect(money(99.996)).toBe("$100");
    expect(money(999.6)).toBe("$1.0k");
  });
});

describe("heat (glow on valuable pockets)", () => {
  it.each([
    [0, 0],
    [2.99, 0],
    [3, 1],
    [19.99, 1],
    [20, 2],
    [100, 3],
  ])("$%s → level %s", (usd, level) => expect(heat(usd)).toBe(level));
});

describe("shortDate (when a price was updated)", () => {
  it("shows a plain date as that same day wherever you are", () => {
    // pokemontcg.io sends "2026/12/01"; in New York that must not turn into Nov 30
    expect(shortDate("2026/12/01")).toBe("Dec 1");
    expect(shortDate("2026-12-01")).toBe("Dec 1");
  });
  it("shows a full timestamp in local time", () => {
    expect(shortDate("2026-12-01T15:00:00.000Z")).toBe("Dec 1");
  });
  it("returns text it can't read unchanged", () => {
    expect(shortDate("yesterday")).toBe("yesterday");
  });
});
