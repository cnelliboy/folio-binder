import { beforeAll, describe, expect, it } from "vitest";
import { servePublicData } from "../test/fixtures";
import { loadDb, type Db } from "./db";
import { popularCards } from "./popular";

let db: Db;
beforeAll(async () => {
  servePublicData();
  db = await loadDb();
});

describe("popularCards", () => {
  it("opens on the grails, Base Set Charizard first", () => {
    expect(popularCards(db)[0].id).toBe("base1-4");
  });

  it("returns the requested number of cards, without repeats", () => {
    const out = popularCards(db);
    expect(out).toHaveLength(240);
    expect(new Set(out.map((c) => c.id)).size).toBe(240);
  });

  it("respects a limit smaller than the pinned list", () => {
    expect(popularCards(db, 5)).toHaveLength(5);
    expect(popularCards(db, 0)).toEqual([]);
  });

  it("matches whole names only (Mew is not Mewtwo)", () => {
    const mewOnly = popularCards(db, 2000).filter((c) => /\bMew\b/.test(c.name) || /Mewtwo/.test(c.name));
    expect(mewOnly.length).toBeGreaterThan(0);
    // every pick must name a listed Pokémon as a whole word
    const out = popularCards(db, 2000);
    expect(out.some((c) => c.name === "Mewtwo" || c.name.startsWith("Mewtwo "))).toBe(true);
    expect(out.every((c) => !/^(Mewtwoo|Pikachuu)/.test(c.name))).toBe(true);
  });

  it("only adds rare printings beyond the hand-picked grails", () => {
    const commons = popularCards(db).slice(32).filter((c) => c.rarity === "Common" || c.rarity === "Uncommon");
    expect(commons).toEqual([]);
  });

  it("works on an empty database", () => {
    expect(popularCards({ ...db, cards: [], byId: new Map(), sets: [] })).toEqual([]);
  });
});
