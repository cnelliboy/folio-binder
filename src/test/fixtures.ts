import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { vi } from "vitest";
import type { Card, CardSet } from "../lib/db";

export function makeSet(over: Partial<CardSet> = {}): CardSet {
  return {
    idx: 0,
    id: "base1",
    name: "Base",
    series: "Base",
    printedTotal: 102,
    total: 102,
    releaseDate: "1999-01-09",
    code: "BS",
    scrydex: false,
    ...over,
  };
}

export function makeCard(over: Partial<Card> = {}): Card {
  const set = over.set ?? makeSet();
  const number = over.number ?? "4";
  return {
    id: `${set.id}-${number}`,
    set,
    number,
    name: "Charizard",
    supertype: "Pokémon",
    subtypes: ["Stage 2"],
    types: ["Fire"],
    typeMask: 2,
    hp: 120,
    rarity: "Rare Holo",
    artist: "Mitsuhiro Arita",
    dex: 6,
    hay: "charizard",
    nameKey: "charizard",
    order: 0,
    numSort: 4,
    ...over,
  };
}

const PUBLIC = resolve(__dirname, "../../public");

/** Serve files from /public to fetch(), the way the dev server does. */
export function servePublicData() {
  const fetchMock = vi.fn(async (url: string | URL) => {
    const path = String(url).replace(/^\/?/, "");
    try {
      const body = readFileSync(resolve(PUBLIC, path), "utf8");
      return new Response(body, { status: 200, headers: { "content-type": "application/json" } });
    } catch {
      return new Response("not found", { status: 404 });
    }
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

export function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}
