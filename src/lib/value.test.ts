import { beforeEach, describe, expect, it, vi } from "vitest";
import { makeCard, makeSet } from "../test/fixtures";
import { blankPages, newBinder } from "./store";

const CACHE_KEY = "folio.prices.v1";
const now = Date.now();
const priced = (id: string, variants: object, cm?: object) => ({ id, source: "TCGdex", fetchedAt: now, tcg: { variants }, ...(cm ? { cm } : {}) });

async function setup(cache: Record<string, unknown>) {
  localStorage.setItem(CACHE_KEY, JSON.stringify(cache));
  vi.resetModules();
  return import("./value");
}

const cards = {
  zard: makeCard({ id: "base1-4", rarity: "Rare Holo" }),
  pika: makeCard({ id: "base1-58", number: "58", name: "Pikachu", rarity: "Common" }),
  euro: makeCard({ id: "eu-1", set: makeSet({ id: "eu" }), number: "1" }),
  none: makeCard({ id: "base1-10", number: "10" }),
  waiting: makeCard({ id: "base1-11", number: "11" }),
  photo: makeCard({ id: "photo-abc", custom: { image: "data:image/jpeg;base64,AA" } }),
};
const resolve = (id: string) => Object.values(cards).find((c) => c.id === id);

beforeEach(() => localStorage.clear());

describe("binderValue", () => {
  it("adds up dollar prices per spread and lists holdings", async () => {
    const { binderValue } = await setup({
      "base1-4": priced("base1-4", { holofoil: { market: 400 }, normal: { market: 100 } }),
      "base1-58": priced("base1-58", { normal: { market: 2.5 } }),
    });
    const b = { ...newBinder(1), pages: blankPages(9, 4) };
    b.pages[0][0] = { id: "base1-4" };
    b.pages[1][4] = { id: "base1-58" };
    b.pages[2][0] = { id: "base1-4", v: "normal" };
    const v = binderValue(b, resolve);
    expect(v.total).toBe(502.5);
    expect(v.cards).toBe(3);
    expect(v.priced).toBe(3);
    expect(v.perSpread).toEqual([402.5, 100]);
    expect(v.holdings.map((h) => [h.page, h.slot, h.variant, h.usd])).toEqual([
      [0, 0, "holofoil", 400],
      [1, 4, "normal", 2.5],
      [2, 0, "normal", 100],
    ]);
  });

  it("keeps euro-only cards out of the dollar total", async () => {
    const { binderValue } = await setup({ "eu-1": { id: "eu-1", source: "TCGdex", fetchedAt: now, cm: { trend: 8 } } });
    const b = newBinder(1);
    b.pages[0][0] = { id: "eu-1" };
    const v = binderValue(b, resolve);
    expect(v).toMatchObject({ total: 0, eurOnly: 1, eurTotal: 8, priced: 0 });
  });

  it("counts cards still loading, without a listing, offline, and photos", async () => {
    const { binderValue } = await setup({ "base1-10": { none: now } });
    const b = newBinder(1);
    b.pages[0][0] = { id: "base1-10" };
    b.pages[0][1] = { id: "base1-11" };
    b.pages[0][2] = { id: "photo-abc" };
    b.pages[0][3] = { id: "gone-forever" }; // unknown ids are skipped
    const v = binderValue(b, resolve);
    expect(v).toMatchObject({ cards: 3, unpriced: 2, loading: 1, offline: 0 });
  });

  it("has a zero for every spread, even empty ones", async () => {
    const { binderValue } = await setup({});
    expect(binderValue(newBinder(1), resolve).perSpread).toEqual([0, 0]);
  });
});
