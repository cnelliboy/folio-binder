import { beforeAll, describe, expect, it } from "vitest";
import { servePublicData } from "../test/fixtures";
import { tinyDb } from "../test/tinyDb";
import {
  cardImage,
  cardImages,
  emptyQuery,
  fold,
  formatDate,
  isFoil,
  loadDb,
  loadDetails,
  searchCards,
  setLogo,
  setSymbol,
  tcgdexIds,
  type Db,
  type Query,
} from "./db";

const q = (over: Partial<Query>): Query => ({ ...emptyQuery, ...over });
const names = (cards: { id: string }[]) => cards.map((c) => c.id);

let db: Db;
beforeAll(async () => {
  db = await tinyDb();
});

describe("fold", () => {
  it("lowercases and strips accents", () => {
    expect(fold("Flabébé POKÉMON")).toBe("flabebe pokemon");
  });
});

describe("loadDb", () => {
  it("unpacks sets and cards", () => {
    expect(db.sets.map((s) => s.id)).toEqual(["base1", "sv3pt5", "swsh10tg", "swsh45sv", "me9"]);
    const zard = db.byId.get("base1-4")!;
    expect(zard).toMatchObject({ name: "Charizard", number: "4", hp: 120, rarity: "Rare Holo", artist: "Mitsuhiro Arita", dex: 6, types: ["Fire"] });
    expect(zard.subtypes).toEqual(["Stage 2"]);
    expect(zard.set.name).toBe("Base");
  });

  it("uses the alternate key for second printings with the same number", () => {
    expect(db.byId.get("base1-4_A")?.rarity).toBe("Rare Holo Star");
  });

  it("decodes the type bit mask", () => {
    expect(db.byId.get("swsh10tg-TG01")!.types).toEqual(["Fairy"]);
  });

  it("lists series newest first, without repeats, and skips the empty rarity", () => {
    expect(db.series).toEqual(["Mega Evolution", "Sword & Shield", "Scarlet & Violet", "Base"]);
    expect(db.rarities).not.toContain("");
  });

  it("reports a failed download", async () => {
    const fetchMock = servePublicData();
    const serve = fetchMock.getMockImplementation()!;
    fetchMock.mockImplementation(async (url) => (String(url).endsWith("cards.json") ? new Response("", { status: 503 }) : serve(url)));
    await expect(loadDb()).rejects.toThrow(/503/);
    db = await tinyDb(); // put the small map back for the tests below
  });
});

describe("searchCards", () => {
  it("browses newest first when nothing is typed", () => {
    const out = searchCards(db, emptyQuery);
    expect(out[0].set.id).toBe("me9");
    expect(out.at(-1)!.set.id).toBe("base1");
  });

  it("matches every word, in any order, across name, set and artist", () => {
    expect(names(searchCards(db, q({ text: "pikachu base" })))).toEqual(["base1-58"]);
    expect(names(searchCards(db, q({ text: "arita charizard" })))).toEqual(["base1-4", "base1-4_A"]);
  });

  it("ignores accents and case", () => {
    expect(names(searchCards(db, q({ text: "FLABEBE" })))).toEqual(["swsh10tg-TG01"]);
  });

  it("ranks an exact name above names that only contain it", () => {
    const out = searchCards(db, q({ text: "charizard" }));
    expect(out.slice(0, 3).every((c) => c.name === "Charizard")).toBe(true);
    expect(out.at(-1)!.name).not.toBe("Charizard");
  });

  it("finds a card by its printed number", () => {
    expect(names(searchCards(db, q({ text: "4/102" })))).toEqual(["base1-4", "base1-4_A"]);
    expect(names(searchCards(db, q({ text: "004/102" })))).toEqual(["base1-4", "base1-4_A"]);
  });

  it("finds subset cards by the number printed on them, like TG01/TG30", () => {
    expect(names(searchCards(db, q({ text: "TG01/TG30" })))).toEqual(["swsh10tg-TG01"]);
    expect(names(searchCards(db, q({ text: "sv107/sv122" })))).toEqual(["swsh45sv-SV107"]);
  });

  it("finds secret rares numbered above the set total", () => {
    expect(names(searchCards(db, q({ text: "199/165" })))).toEqual(["sv3pt5-199"]);
  });

  it("finds every printing of a Pokédex number", () => {
    expect(names(searchCards(db, q({ text: "#25" }))).sort()).toEqual(["base1-58", "sv3pt5-25"]);
  });

  it("combines filters", () => {
    expect(names(searchCards(db, q({ type: "Fire", setId: "sv3pt5" })))).toEqual(["sv3pt5-199", "sv3pt5-6"]);
    expect(names(searchCards(db, q({ supertype: "Trainer" })))).toEqual(["sv3pt5-100"]);
    expect(names(searchCards(db, q({ rarity: "Rare Shiny" })))).toEqual(["swsh45sv-SV107"]);
  });

  it("returns nothing for an unknown type instead of ignoring the filter", () => {
    expect(searchCards(db, q({ type: "Sound" }))).toEqual([]);
  });

  it("orders a set in collector order when it is picked", () => {
    expect(names(searchCards(db, q({ setId: "base1" })))).toEqual(["base1-4", "base1-58", "base1-10", "base1-4_A"]);
  });

  it("sorts by name, hp and age", () => {
    expect(searchCards(db, q({ sort: "name" }))[0].name).toBe("Charizard");
    expect(searchCards(db, q({ sort: "hp" }))[0].hp).toBe(330);
    expect(searchCards(db, q({ sort: "oldest" }))[0].set.id).toBe("base1");
  });

  it("treats a lone space as no search", () => {
    expect(searchCards(db, q({ text: "   " }))).toHaveLength(db.cards.length);
  });
});

describe("tcgdexIds", () => {
  it("pads numbers the way TCGdex names them", () => {
    expect(tcgdexIds(db.byId.get("sv3pt5-6")!)).toEqual({ set: "sv03.5", serie: "sv", local: "006", id: "sv03.5-006" });
  });
  it("leaves numbers alone when there is no padding", () => {
    expect(tcgdexIds(db.byId.get("base1-4")!)?.id).toBe("base1-4");
  });
  it("uses the exceptions list", () => {
    expect(tcgdexIds(db.byId.get("swsh10tg-TG01")!)?.local).toBe("TG01");
  });
  it("has no id for unmapped sets or the collector's own photos", () => {
    expect(tcgdexIds(db.byId.get("me9-1")!)).toBeNull();
    expect(tcgdexIds({ ...db.byId.get("base1-4")!, custom: { image: "data:" } })).toBeNull();
  });
});

describe("card pictures", () => {
  it("builds pokemontcg.io urls", () => {
    const c = db.byId.get("base1-4")!;
    expect(cardImage(c)).toBe("https://images.pokemontcg.io/base1/4.png");
    expect(cardImage(c, "large")).toBe("https://images.pokemontcg.io/base1/4_hires.png");
  });

  it("uses the image stem for alternate printings", () => {
    expect(cardImage(db.byId.get("base1-4_A")!)).toBe("https://images.pokemontcg.io/base1/4_A.png");
  });

  it("uses full urls from the data as they are, swapping in the large size", () => {
    const c = db.byId.get("me9-1")!;
    expect(cardImage(c)).toBe("https://images.scrydex.com/pokemon/me9-1/small");
    expect(cardImage(c, "large")).toBe("https://images.scrydex.com/pokemon/me9-1/large");
  });

  it("offers backup hosts in order", () => {
    expect(cardImages(db.byId.get("sv3pt5-6")!, "large")).toEqual([
      "https://images.pokemontcg.io/sv3pt5/6_hires.png",
      "https://images.scrydex.com/pokemon/sv3pt5-6/large",
      "https://assets.tcgdex.net/en/sv/sv03.5/006/high.webp",
      "https://wsrv.nl/?url=images.pokemontcg.io%2Fsv3pt5%2F6_hires.png",
    ]);
  });

  it("ends with an image relay, for networks that block the card hosts themselves", () => {
    const urls = cardImages(db.byId.get("base1-4")!);
    expect(urls.at(-1)).toBe("https://wsrv.nl/?url=images.pokemontcg.io%2Fbase1%2F4.png");
    expect(urls.filter((u) => u.startsWith("https://wsrv.nl/"))).toHaveLength(1);
  });

  it("does not list the same host twice for scrydex sets", () => {
    const urls = cardImages(db.byId.get("me9-1")!);
    expect(new Set(urls).size).toBe(urls.length);
  });

  it("shows the collector's own photo and nothing else", () => {
    expect(cardImages({ ...db.byId.get("base1-4")!, custom: { image: "data:image/png;base64,AA" } })).toEqual(["data:image/png;base64,AA"]);
  });

  it("builds set symbol and logo urls", () => {
    expect(setSymbol(db.sets[0])).toBe("https://images.pokemontcg.io/base1/symbol.png");
    expect(setLogo(db.sets[4])).toBe("https://images.scrydex.com/pokemon/me9-logo/logo");
  });
});

describe("isFoil", () => {
  it.each([
    ["Rare Holo", true],
    ["Special Illustration Rare", true],
    ["Rare Shiny", true],
    ["Common", false],
    ["Uncommon", false],
    ["Rare", false],
    ["Promo", false],
  ])("%s → %s", (rarity, foil) => {
    expect(isFoil({ ...db.byId.get("base1-4")!, rarity })).toBe(foil);
  });
});

describe("formatDate", () => {
  it("formats an ISO date", () => {
    expect(formatDate("1999-01-09")).toMatch(/1999/);
    expect(formatDate("1999-01-09")).toMatch(/Jan/);
  });
  it("returns text it cannot read unchanged", () => {
    expect(formatDate("")).toBe("");
    expect(formatDate("soon")).toBe("soon");
  });
});

describe("loadDetails", () => {
  it("returns nothing for the collector's own photos", async () => {
    expect(await loadDetails({ ...db.byId.get("base1-4")!, custom: { image: "x" } })).toBeNull();
  });

  it("loads card text from the set file once", async () => {
    const fetchMock = servePublicData();
    const real = await loadDb();
    const c = real.byId.get("base1-4")!;
    const before = fetchMock.mock.calls.length;
    const d = await loadDetails(c);
    expect(d?.at?.[0]?.[0]).toBe("Fire Spin");
    await loadDetails(real.byId.get("base1-2")!);
    expect(fetchMock.mock.calls.length - before).toBe(1);
  });
});

describe("the real card database", () => {
  let real: Db;
  beforeAll(async () => {
    servePublicData();
    real = await loadDb();
  });

  it("has every card with a unique id", () => {
    expect(real.cards.length).toBeGreaterThan(20000);
    expect(real.byId.size).toBe(real.cards.length);
  });

  it("finds Base Set Charizard by 4/102", () => {
    expect(searchCards(real, q({ text: "4/102" })).map((c) => c.id)).toContain("base1-4");
  });

  it("finds a Trainer Gallery card by the number printed on it", () => {
    const out = searchCards(real, q({ text: "TG01/TG30" }));
    expect(out.length).toBeGreaterThan(0);
    expect(out.every((c) => c.number === "TG01")).toBe(true);
  });

  it("puts Charizard first when searching charizard", () => {
    expect(searchCards(real, q({ text: "charizard" }))[0].name).toBe("Charizard");
  });

  it("searches all 20k cards quickly", () => {
    const t = performance.now();
    for (const text of ["char", "pikachu 151", "arita", "#6", "rare holo"]) searchCards(real, q({ text }));
    expect(performance.now() - t).toBeLessThan(500);
  });
});
