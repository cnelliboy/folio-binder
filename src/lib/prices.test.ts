import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { jsonResponse, makeCard } from "../test/fixtures";

const CACHE_KEY = "folio.prices.v1";
const HOUR = 60 * 60 * 1000;

/** A fresh copy of the price module (it keeps its cache in module state) with the tiny card db loaded. */
async function fresh() {
  vi.resetModules();
  const { tinyDb } = await import("../test/tinyDb");
  const db = await tinyDb();
  const prices = await import("./prices");
  return { db, prices };
}

const tcgdexCard = (over: Record<string, unknown> = {}) => ({
  id: "base1-4",
  name: "Charizard",
  attacks: [{ name: "Fire Spin", cost: ["Fire", "Fire", "Fire", "Fire"], damage: 100, effect: "Discard 2 Energy" }],
  pricing: {
    tcgplayer: { updated: "2026-12-01", holofoil: { marketPrice: 420.5, lowPrice: 300 }, "reverse-holofoil": { marketPrice: 0 } },
    cardmarket: { updated: "2026-12-01", trend: 380, avg: 390, "trend-holo": 50 },
  },
  ...over,
});

const ptcgCard = (id: string, market: number) => ({
  id,
  tcgplayer: { url: "https://tcgplayer.example", updatedAt: "2026/12/01", prices: { holofoil: { market, low: market / 2 } } },
  cardmarket: { url: "https://cm.example", prices: { trendPrice: market * 0.9, averageSellPrice: market } },
  legalities: { unlimited: "Legal", expanded: "Legal" },
  attacks: [{ name: "Fire Spin", cost: ["Fire"], damage: "100", text: "" }],
});

beforeEach(() => localStorage.clear());
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("normalizing API answers", () => {
  it("reads TCGplayer and Cardmarket prices from pokemontcg.io", async () => {
    const { prices } = await fresh();
    const info = prices.fromPokemonTcg(ptcgCard("base1-4", 400));
    expect(info.source).toBe("pokemontcg.io");
    expect(info.tcg?.variants.holofoil).toMatchObject({ market: 400, low: 200 });
    expect(info.cm).toMatchObject({ trend: 360, avg: 400 });
    expect(info.details?.lg).toBe("EU");
    expect(info.details?.at?.[0]).toEqual(["Fire Spin", [1], "100", ""]);
  });

  it("drops zero, negative and missing prices", async () => {
    const { prices } = await fresh();
    const info = prices.fromPokemonTcg({
      id: "x",
      tcgplayer: { prices: { normal: { market: 0, low: -1, mid: null }, holofoil: { market: Number.NaN } } },
      cardmarket: { prices: { trendPrice: 0, averageSellPrice: 0 } },
    });
    expect(info.tcg).toBeUndefined();
    expect(info.cm).toBeUndefined();
  });

  it("maps TCGdex variant names onto TCGplayer's", async () => {
    const { prices } = await fresh();
    const info = prices.fromTcgdex("base1-4", {
      pricing: { tcgplayer: { "1st-edition-holofoil": { marketPrice: 9000 }, reverse: { midPrice: 2 }, unit: "USD" } },
    })!;
    expect(Object.keys(info.tcg!.variants).sort()).toEqual(["1stEditionHolofoil", "reverseHolofoil"]);
  });

  it("returns nothing from TCGdex when a card has no prices", async () => {
    const { prices } = await fresh();
    expect(prices.fromTcgdex("x", { id: "x" })).toBeNull();
    expect(prices.fromTcgdex("x", { pricing: { tcgplayer: { holofoil: { marketPrice: 0 } } } })).toBeNull();
  });

  it("reads card text from TCGdex", async () => {
    const { prices } = await fresh();
    const info = prices.fromTcgdex("base1-4", tcgdexCard())!;
    expect(info.details?.at?.[0]).toEqual(["Fire Spin", [1, 1, 1, 1], "100", "Discard 2 Energy"]);
  });
});

describe("variant labels and money", () => {
  it("names known and unknown printings", async () => {
    const { prices } = await fresh();
    expect(prices.variantLabel("reverseHolofoil")).toBe("Reverse Holo");
    expect(prices.variantLabel("shadowlessHolofoil")).toBe("Shadowless Holofoil");
  });
  it("formats dollars, short for big amounts", async () => {
    const { prices } = await fresh();
    expect(prices.fmtUsd(4.5)).toBe("$4.50");
    expect(prices.fmtUsd(1234.56)).toBe("$1,234.56");
    expect(prices.fmtUsd(1234.56, true)).toBe("$1,235");
    expect(prices.fmtEur(3)).toBe("€3.00");
  });
});

describe("defaultVariant", () => {
  const info = (...vs: string[]) => ({
    id: "x",
    source: "TCGdex" as const,
    fetchedAt: 0,
    tcg: { variants: Object.fromEntries(vs.map((v) => [v, { market: 1 }])) },
  });
  it("prefers the holo for holo rarities", async () => {
    const { prices } = await fresh();
    expect(prices.defaultVariant(makeCard({ rarity: "Rare Holo" }), info("normal", "reverseHolofoil", "holofoil"))).toBe("holofoil");
  });
  it("prefers the plain printing for commons", async () => {
    const { prices } = await fresh();
    expect(prices.defaultVariant(makeCard({ rarity: "Common" }), info("reverseHolofoil", "normal"))).toBe("normal");
  });
  it("uses the only printing there is", async () => {
    const { prices } = await fresh();
    expect(prices.defaultVariant(makeCard({ rarity: "Common" }), info("reverseHolofoil"))).toBe("reverseHolofoil");
    expect(prices.defaultVariant(makeCard(), info())).toBeUndefined();
  });
});

describe("cache", () => {
  it("restores fresh prices and forgets stale ones", async () => {
    const now = Date.now();
    localStorage.setItem(
      CACHE_KEY,
      JSON.stringify({
        "base1-4": { id: "base1-4", source: "TCGdex", fetchedAt: now - HOUR, tcg: { variants: { holofoil: { market: 400 } } } },
        "base1-58": { id: "base1-58", source: "TCGdex", fetchedAt: now - 13 * HOUR, tcg: { variants: { normal: { market: 1 } } } },
        "base1-10": { none: now - HOUR },
        "sv3pt5-25": { none: now - 13 * HOUR },
      }),
    );
    const { prices } = await fresh();
    expect(prices.asInfo(prices.getPrice("base1-4"))?.tcg?.variants.holofoil.market).toBe(400);
    expect(prices.getPrice("base1-58")).toBeUndefined();
    expect(prices.getPrice("base1-10")).toBe("none");
    expect(prices.getPrice("sv3pt5-25")).toBeUndefined();
  });

  it("survives a corrupt cache", async () => {
    localStorage.setItem(CACHE_KEY, "{oops");
    const { prices } = await fresh();
    expect(prices.getPrice("base1-4")).toBeUndefined();
  });

  it("keeps the original time of a 'no listing' answer when saving, so it still expires", async () => {
    const then = Date.now() - 11 * HOUR;
    localStorage.setItem(CACHE_KEY, JSON.stringify({ "base1-10": { none: then } }));
    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse(tcgdexCard())));
    const { db, prices } = await fresh();
    prices.requestPrices([db.byId.get("base1-4")!], { urgent: true });
    await vi.waitFor(() => expect(JSON.parse(localStorage.getItem(CACHE_KEY) ?? "{}")["base1-4"]).toBeDefined(), { timeout: 3000 });
    expect(JSON.parse(localStorage.getItem(CACHE_KEY)!)["base1-10"]).toEqual({ none: then });
  });

  it("keeps good entries when one cached entry is damaged", async () => {
    localStorage.setItem(
      CACHE_KEY,
      JSON.stringify({
        broken: null,
        "base1-10": { none: Date.now() },
        "base1-4": { id: "base1-4", source: "TCGdex", fetchedAt: Date.now(), tcg: { variants: { holofoil: { market: 400 } } } },
      }),
    );
    const { prices } = await fresh();
    expect(prices.getPrice("base1-10")).toBe("none");
    expect(prices.asInfo(prices.getPrice("base1-4"))?.tcg?.variants.holofoil.market).toBe(400);
  });

  it("doesn't write prices back after the cache is cleared", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse(tcgdexCard())));
    const { db, prices } = await fresh();
    prices.requestPrices([db.byId.get("base1-4")!], { urgent: true });
    await vi.waitFor(() => expect(prices.asInfo(prices.getPrice("base1-4"))).toBeDefined());
    prices.clearPriceCache(); // a save is already scheduled at this point
    await new Promise((r) => setTimeout(r, 900)); // longer than the save delay
    expect(localStorage.getItem(CACHE_KEY)).toBeNull();
  });

  it("clearPriceCache empties memory and storage", async () => {
    localStorage.setItem(CACHE_KEY, JSON.stringify({ "base1-10": { none: Date.now() } }));
    const { prices } = await fresh();
    prices.clearPriceCache();
    expect(prices.getPrice("base1-10")).toBeUndefined();
    expect(localStorage.getItem(CACHE_KEY)).toBeNull();
  });
});

describe("fetching prices", () => {
  it("looks cards up on TCGdex when there is no API key", async () => {
    const fetchMock = vi.fn(async () => jsonResponse(tcgdexCard()));
    vi.stubGlobal("fetch", fetchMock);
    const { db, prices } = await fresh();
    const zard = db.byId.get("base1-4")!;
    prices.requestPrices([zard], { urgent: true });
    await vi.waitFor(() => expect(prices.asInfo(prices.getPrice("base1-4"))).toBeDefined());
    expect(String((fetchMock.mock.calls[0] as unknown[])[0])).toBe("https://api.tcgdex.net/v2/en/cards/base1-4");
    expect(prices.valueOf(zard)).toMatchObject({ usd: 420.5, variant: "holofoil" });
  });

  it("marks cards 'loading' while they are fetched, and asks only once", async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const fetchMock = vi.fn(async () => {
      await gate;
      return jsonResponse(tcgdexCard());
    });
    vi.stubGlobal("fetch", fetchMock);
    const { db, prices } = await fresh();
    const zard = db.byId.get("base1-4")!;
    prices.requestPrices([zard, zard], { urgent: true });
    await vi.waitFor(() => expect(prices.getPrice("base1-4")).toBe("loading"));
    prices.requestPrices([zard], { urgent: true });
    release();
    await vi.waitFor(() => expect(prices.asInfo(prices.getPrice("base1-4"))).toBeDefined());
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("never looks up the collector's own photos", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const { prices } = await fresh();
    prices.requestPrices([makeCard({ id: "photo-1", custom: { image: "data:" } })], { urgent: true });
    await new Promise((r) => setTimeout(r, 60));
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("records 'no listing' for unknown cards and unmapped sets", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("", { status: 404 })));
    const { db, prices } = await fresh();
    prices.requestPrices([db.byId.get("base1-58")!, db.byId.get("me9-1")!], { urgent: true });
    await vi.waitFor(() => {
      expect(prices.getPrice("base1-58")).toBe("none");
      expect(prices.getPrice("me9-1")).toBe("none");
    });
  });

  it("goes offline when there is no connection at all, then can retry", async () => {
    const fetchMock = vi.fn(async () => {
      throw new TypeError("Failed to fetch");
    });
    vi.stubGlobal("fetch", fetchMock);
    const { db, prices } = await fresh();
    const cards = [db.byId.get("base1-4")!, db.byId.get("base1-58")!, db.byId.get("sv3pt5-6")!];
    prices.requestPrices(cards, { urgent: true });
    await vi.waitFor(() => expect(cards.every((c) => prices.getPrice(c.id) === "offline")).toBe(true));
    expect(prices.useApiStatus).toBeDefined();
    // offline cards are not hammered again…
    const calls = fetchMock.mock.calls.length;
    prices.requestPrices(cards, { urgent: true });
    await new Promise((r) => setTimeout(r, 60));
    expect(fetchMock.mock.calls.length).toBe(calls);
    // …until the collector retries
    prices.retryOffline();
    expect(prices.getPrice("base1-4")).toBeUndefined();
  });

  it("allows a retry after a server hiccup", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("", { status: 500 })));
    const { db, prices } = await fresh();
    prices.requestPrices([db.byId.get("base1-4")!], { urgent: true });
    await vi.waitFor(() => expect(prices.getPrice("base1-4")).toBeUndefined());
  });

  it("keeps the old price when a forced refresh fails", async () => {
    const fetchMock = vi.fn(async () => jsonResponse(tcgdexCard()));
    vi.stubGlobal("fetch", fetchMock);
    const { db, prices } = await fresh();
    const zard = db.byId.get("base1-4")!;
    prices.requestPrices([zard], { urgent: true });
    await vi.waitFor(() => expect(prices.asInfo(prices.getPrice("base1-4"))).toBeDefined());
    fetchMock.mockImplementation(async () => new Response("", { status: 502 }));
    prices.requestPrices([zard], { urgent: true, force: true });
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    await new Promise((r) => setTimeout(r, 30));
    expect(prices.valueOf(zard).usd).toBe(420.5);
  });

  it("keeps showing the old price while a forced refresh is under way", async () => {
    const fetchMock = vi.fn(async () => jsonResponse(tcgdexCard()));
    vi.stubGlobal("fetch", fetchMock);
    const { db, prices } = await fresh();
    const zard = db.byId.get("base1-4")!;
    prices.requestPrices([zard], { urgent: true });
    await vi.waitFor(() => expect(prices.asInfo(prices.getPrice("base1-4"))).toBeDefined());
    fetchMock.mockImplementation(() => new Promise(() => {})); // never answers
    prices.requestPrices([zard], { urgent: true, force: true });
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    expect(prices.valueOf(zard).usd).toBe(420.5);
  });

  it("says the prices came from TCGdex when no key is set", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("", { status: 404 })));
    const { db, prices } = await fresh();
    let status = prices.getApiStatus();
    prices.requestPrices([db.byId.get("base1-4")!], { urgent: true });
    await vi.waitFor(() => {
      status = prices.getApiStatus();
      expect(status.state).not.toBe("loading");
      expect(prices.getPrice("base1-4")).toBe("none");
    });
    await new Promise((r) => setTimeout(r, 30));
    expect(prices.getApiStatus().detail).not.toBe("pokemontcg.io");
  });

  describe("with an API key", () => {
    beforeEach(() => localStorage.setItem("folio.apiKey", "test-key"));

    it("asks pokemontcg.io in batches of 60 with the key", async () => {
      const fetchMock = vi.fn(async (url: string) => {
        const ids = [...decodeURIComponent(url).matchAll(/id:"([^"]+)"/g)].map((m) => m[1]);
        return jsonResponse({ data: ids.map((id) => ptcgCard(id, 5)) });
      });
      vi.stubGlobal("fetch", fetchMock);
      const { prices } = await fresh();
      const cards = Array.from({ length: 61 }, (_, i) => makeCard({ id: `base1-${i}`, number: String(i) }));
      prices.requestPrices(cards, { urgent: true });
      await vi.waitFor(() => expect(cards.every((c) => prices.asInfo(prices.getPrice(c.id)))).toBe(true));
      expect(fetchMock).toHaveBeenCalledTimes(2);
      const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
      expect(url).toMatch(/^https:\/\/api\.pokemontcg\.io\/v2\/cards\?q=/);
      expect(init.headers).toEqual({ "X-Api-Key": "test-key" });
      expect(prices.getApiStatus()).toEqual({ state: "live", detail: "pokemontcg.io" });
    });

    it("falls back to TCGdex for cards pokemontcg.io does not price", async () => {
      const fetchMock = vi.fn(async (url: string) =>
        url.startsWith("https://api.pokemontcg.io") ? jsonResponse({ data: [] }) : jsonResponse(tcgdexCard()),
      );
      vi.stubGlobal("fetch", fetchMock);
      const { db, prices } = await fresh();
      prices.requestPrices([db.byId.get("base1-4")!], { urgent: true });
      await vi.waitFor(() => expect(prices.asInfo(prices.getPrice("base1-4"))?.source).toBe("TCGdex"));
    });

    it("rests pokemontcg.io for a few minutes after it fails", async () => {
      const fetchMock = vi.fn(async (url: string) =>
        url.startsWith("https://api.pokemontcg.io") ? new Response("", { status: 429 }) : jsonResponse(tcgdexCard()),
      );
      vi.stubGlobal("fetch", fetchMock);
      const { db, prices } = await fresh();
      prices.requestPrices([db.byId.get("base1-4")!], { urgent: true });
      await vi.waitFor(() => expect(prices.asInfo(prices.getPrice("base1-4"))).toBeDefined());
      expect(prices.getApiStatus().state).toBe("live");
      prices.requestPrices([db.byId.get("sv3pt5-6")!], { urgent: true });
      await vi.waitFor(() => expect(prices.asInfo(prices.getPrice("sv3pt5-6"))).toBeDefined());
      const primaryCalls = fetchMock.mock.calls.filter(([u]) => String(u).includes("pokemontcg.io")).length;
      expect(primaryCalls).toBe(1);
    });

    it("escapes quotes in ids it sends to the search query", async () => {
      const fetchMock = vi.fn(async () => jsonResponse({ data: [] }));
      vi.stubGlobal("fetch", fetchMock);
      const { prices } = await fresh();
      prices.requestPrices([makeCard({ id: 'odd"id' })], { urgent: true });
      await vi.waitFor(() => expect(fetchMock).toHaveBeenCalled());
      expect(decodeURIComponent(String((fetchMock.mock.calls[0] as unknown[])[0]))).toContain('id:"odd\\"id"');
    });
  });
});

describe("valueOf", () => {
  async function seeded(info: object) {
    localStorage.setItem(CACHE_KEY, JSON.stringify({ "base1-4": { id: "base1-4", source: "TCGdex", fetchedAt: Date.now(), ...info } }));
    return fresh();
  }

  it("uses the chosen printing when it has a price", async () => {
    const { db, prices } = await seeded({ tcg: { variants: { holofoil: { market: 400 }, normal: { market: 50 } } } });
    expect(prices.valueOf(db.byId.get("base1-4")!, "normal")).toMatchObject({ usd: 50, variant: "normal" });
    expect(prices.valueOf(db.byId.get("base1-4")!, "made-up")).toMatchObject({ usd: 400, variant: "holofoil" });
  });

  it("falls back from market to mid to low", async () => {
    const { db, prices } = await seeded({ tcg: { variants: { holofoil: { low: 3, mid: 7 } } } });
    expect(prices.valueOf(db.byId.get("base1-4")!).usd).toBe(7);
  });

  it("gives euros only when there is no dollar price", async () => {
    const { db, prices } = await seeded({ cm: { trend: 12, avg: 11, holoTrend: 30 } });
    expect(prices.valueOf(db.byId.get("base1-4")!)).toMatchObject({ usd: undefined, eur: 12 });
    expect(prices.valueOf(db.byId.get("base1-4")!, "reverseHolofoil").eur).toBe(30);
  });

  it("is empty while loading or without a listing", async () => {
    const { prices } = await fresh();
    expect(prices.valueOf(makeCard())).toEqual({});
  });
});

describe("price snapshot shipped with the app", () => {
  const SNAP = {
    updated: "2026-12-16",
    source: "TCGdex",
    cards: {
      "base1-4": [{ holofoil: 400, normal: 90 }, 350],
      "base1-58": [0, 2.5],
      "sv3pt5-6": [{ normal: 1.25 }],
    },
  };
  const serveSnapshot = (apis: (url: string) => Response | Promise<Response>) =>
    vi.fn(async (url: string) => (String(url).endsWith("data/prices.json") ? jsonResponse(SNAP) : apis(String(url))));

  it("prices cards from the snapshot when the price services are blocked", async () => {
    vi.stubGlobal("fetch", serveSnapshot(() => Promise.reject(new TypeError("Failed to fetch"))));
    const { db, prices } = await fresh();
    await prices.loadPriceSnapshot();
    const zard = db.byId.get("base1-4")!;
    prices.requestPrices([zard], { urgent: true });
    await vi.waitFor(() => expect(prices.getApiStatus().state).toBe("offline"));
    expect(prices.valueOf(zard)).toMatchObject({ usd: 400, variant: "holofoil" });
    expect(prices.valueOf(zard, "normal").usd).toBe(90);
    expect(prices.asInfo(prices.getPrice("base1-4"))?.source).toBe("snapshot");
  });

  it("gives euros for cards that only have a Cardmarket price", async () => {
    vi.stubGlobal("fetch", serveSnapshot(() => new Response("", { status: 404 })));
    const { db, prices } = await fresh();
    await prices.loadPriceSnapshot();
    expect(prices.valueOf(db.byId.get("base1-58")!)).toMatchObject({ usd: undefined, eur: 2.5 });
  });

  it("dates snapshot prices by the day the snapshot was made", async () => {
    vi.stubGlobal("fetch", serveSnapshot(() => new Response("", { status: 404 })));
    const { prices } = await fresh();
    await prices.loadPriceSnapshot();
    expect(prices.snapshotDate()).toBe("2026-12-16");
    expect(prices.asInfo(prices.getPrice("sv3pt5-6"))?.fetchedAt).toBe(Date.parse("2026-12-16"));
  });

  it("prefers a live price when one arrives", async () => {
    vi.stubGlobal("fetch", serveSnapshot(() => jsonResponse(tcgdexCard())));
    const { db, prices } = await fresh();
    await prices.loadPriceSnapshot();
    const zard = db.byId.get("base1-4")!;
    prices.requestPrices([zard], { urgent: true });
    await vi.waitFor(() => expect(prices.asInfo(prices.getPrice("base1-4"))?.source).toBe("TCGdex"));
    expect(prices.valueOf(zard).usd).toBe(420.5);
  });

  it("shows the snapshot price while the live one loads", async () => {
    vi.stubGlobal("fetch", serveSnapshot(() => new Promise<Response>(() => {})));
    const { db, prices } = await fresh();
    await prices.loadPriceSnapshot();
    prices.requestPrices([db.byId.get("base1-4")!], { urgent: true });
    await new Promise((r) => setTimeout(r, 60));
    expect(prices.valueOf(db.byId.get("base1-4")!).usd).toBe(400);
  });

  it("uses the snapshot packed into the one-file build", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const el = document.createElement("script");
    el.id = "folio-prices";
    el.type = "application/json";
    el.textContent = JSON.stringify(SNAP);
    document.head.appendChild(el);
    try {
      const { db, prices } = await fresh();
      await prices.loadPriceSnapshot();
      expect(prices.valueOf(db.byId.get("base1-4")!).usd).toBe(400);
      expect(fetchMock).not.toHaveBeenCalled();
    } finally {
      el.remove();
    }
  });

  it("carries on without a snapshot when the file is missing or broken", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("<html>", { status: 200 })));
    const { db, prices } = await fresh();
    await expect(prices.loadPriceSnapshot()).resolves.toBeUndefined();
    expect(prices.snapshotDate()).toBeNull();
    expect(prices.valueOf(db.byId.get("base1-4")!)).toEqual({});
  });

  it("tells listeners when the snapshot arrives so totals redraw", async () => {
    vi.stubGlobal("fetch", serveSnapshot(() => new Response("", { status: 404 })));
    const { prices } = await fresh();
    const seen = vi.fn();
    prices.subscribe(seen);
    await prices.loadPriceSnapshot();
    await vi.waitFor(() => expect(seen).toHaveBeenCalled());
  });
});
