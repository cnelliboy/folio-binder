// folio card database: every English Pokémon TCG card, compiled from the open
// PokemonTCG/pokemon-tcg-data project (see scripts/build_db.py).

export const TYPE_COLORS: Record<string, string> = {
  Grass: "#5f9e4b",
  Fire: "#e0623a",
  Water: "#3f8fd2",
  Lightning: "#e9b92f",
  Psychic: "#a35bbf",
  Fighting: "#b86a3c",
  Darkness: "#3c4650",
  Metal: "#8b979f",
  Fairy: "#e17fb0",
  Dragon: "#b49634",
  Colorless: "#b8b6a8",
};

export type CardSet = {
  idx: number;
  id: string;
  name: string;
  series: string;
  printedTotal: number;
  total: number;
  releaseDate: string;
  code: string;
  scrydex: boolean;
};

export type Card = {
  id: string;
  set: CardSet;
  number: string;
  name: string;
  supertype: string;
  subtypes: string[];
  types: string[];
  typeMask: number;
  hp: number;
  rarity: string;
  artist: string;
  dex: number;
  imgStem?: string;
  /** search haystack, lowercased and accent-free */
  hay: string;
  nameKey: string;
  order: number;
  numSort: number;
  custom?: { image: string };
};

export type Db = {
  updated: string;
  sets: CardSet[];
  cards: Card[];
  byId: Map<string, Card>;
  types: string[];
  rarities: string[];
  series: string[];
};

type RawDb = {
  updated: string;
  types: string[];
  supertypes: string[];
  rarities: string[];
  artists: string[];
  subtypes: string[];
  sets: [string, string, string, number, number, string, string, number][];
  cards: (string | number | number[] | { k?: string; i?: string })[][];
};

export const fold = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();

function inlined(id: string): string | null {
  const el = typeof document !== "undefined" ? document.getElementById(id) : null;
  return el ? el.textContent : null;
}

/** Data files live next to the app; BASE_URL keeps them reachable when hosted under a sub-path. */
const dataUrl = (file: string) => `${import.meta.env.BASE_URL}data/${file}`;

async function fetchJson<T>(url: string, onProgress?: (loaded: number) => void): Promise<T> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Could not load ${url} (${res.status})`);
  if (!onProgress || !res.body) return res.json();
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let loaded = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    loaded += value.length;
    onProgress(loaded);
  }
  const all = new Uint8Array(loaded);
  let o = 0;
  for (const c of chunks) {
    all.set(c, o);
    o += c.length;
  }
  return JSON.parse(new TextDecoder().decode(all));
}

// pokemontcg.io set id -> [TCGdex set id, number zero-pad width, number exceptions, TCGdex series id]
export type TcgdexEntry = [string, number, Record<string, string> | 0, string];
let tcgdexMap: Record<string, TcgdexEntry> = {};
async function loadTcgdexMap() {
  const text = inlined("folio-map");
  try {
    tcgdexMap = text ? JSON.parse(text) : await fetchJson(dataUrl("tcgdex-map.json"));
  } catch {
    tcgdexMap = {};
  }
}
export function tcgdexIds(card: Card): { set: string; serie: string; local: string; id: string } | null {
  const m = tcgdexMap[card.set.id];
  if (!m || card.custom) return null;
  const [set, pad, exceptions, serie] = m;
  const local = (exceptions && exceptions[card.number]) || (pad && /^\d+$/.test(card.number) ? card.number.padStart(pad, "0") : card.number);
  return { set, serie, local, id: `${set}-${local}` };
}

export async function loadDb(onProgress?: (loaded: number) => void): Promise<Db> {
  const mapReady = loadTcgdexMap();
  const text = inlined("folio-db");
  const raw: RawDb = text ? JSON.parse(text) : await fetchJson<RawDb>(dataUrl("cards.json"), onProgress);
  await mapReady;
  const sets: CardSet[] = raw.sets.map((s, idx) => ({
    idx,
    id: s[0],
    name: s[1],
    series: s[2],
    printedTotal: s[3],
    total: s[4],
    releaseDate: s[5],
    code: s[6],
    scrydex: s[7] === 1,
  }));
  const setHay = sets.map((s) => fold(`${s.name} ${s.code} ${s.id} ${s.series}`));
  const cards: Card[] = new Array(raw.cards.length);
  const byId = new Map<string, Card>();
  raw.cards.forEach((r, order) => {
    const set = sets[r[0] as number];
    const number = r[1] as string;
    const extra = (r[10] as { k?: string; i?: string } | undefined) ?? {};
    const typeMask = r[5] as number;
    const types = raw.types.filter((_, i) => typeMask & (1 << i));
    const subtypes = (r[4] as number[]).map((i) => raw.subtypes[i]);
    const rarity = raw.rarities[r[7] as number];
    const artist = raw.artists[r[8] as number];
    const supertype = raw.supertypes[r[3] as number];
    const name = r[2] as string;
    const numMatch = /(\d+)/.exec(number);
    const card: Card = {
      id: `${set.id}-${extra.k ?? number}`,
      set,
      number,
      name,
      supertype,
      subtypes,
      types,
      typeMask,
      hp: r[6] as number,
      rarity,
      artist,
      dex: r[9] as number,
      imgStem: extra.i,
      nameKey: fold(name),
      hay: "",
      order,
      numSort: numMatch ? parseInt(numMatch[1], 10) : 0,
    };
    card.hay = `${card.nameKey} | ${setHay[set.idx]} | ${fold(number)} ${fold(number)}/${set.printedTotal} | ${fold(
      artist,
    )} | ${fold(rarity)} | ${fold(subtypes.join(" "))} ${fold(supertype)} ${fold(types.join(" "))}`;
    cards[order] = card;
    byId.set(card.id, card);
  });
  const series: string[] = [];
  for (let i = sets.length - 1; i >= 0; i--) if (!series.includes(sets[i].series)) series.push(sets[i].series);
  return { updated: raw.updated, sets, cards, byId, types: raw.types, rarities: raw.rarities.filter(Boolean), series };
}

// ---------- images ----------
export function cardImage(card: Card, size: "small" | "large" = "small"): string {
  if (card.custom) return card.custom.image;
  if (card.imgStem?.startsWith("http")) return size === "large" ? card.imgStem.replace(/\/small$/, "/large") : card.imgStem;
  if (card.set.scrydex) return `https://images.scrydex.com/pokemon/${encodeURIComponent(card.id)}/${size}`;
  const stem = encodeURIComponent(card.imgStem ?? card.number);
  return `https://images.pokemontcg.io/${card.set.id}/${stem}${size === "large" ? "_hires" : ""}.png`;
}
/** Every place a card's picture can come from, best first. */
export function cardImages(card: Card, size: "small" | "large" = "small"): string[] {
  if (card.custom) return [card.custom.image];
  const out = [cardImage(card, size)];
  if (!card.set.scrydex) out.push(`https://images.scrydex.com/pokemon/${encodeURIComponent(card.id)}/${size}`);
  const t = tcgdexIds(card);
  if (t) out.push(`https://assets.tcgdex.net/en/${t.serie}/${t.set}/${encodeURIComponent(t.local)}/${size === "large" ? "high" : "low"}.webp`);
  // Last, the same picture through a public image relay, for networks or blockers that stop the card hosts.
  out.push(`https://wsrv.nl/?url=${encodeURIComponent(out[0].replace(/^https:\/\//, ""))}`);
  return out;
}
export function setSymbol(set: CardSet) {
  return set.scrydex
    ? `https://images.scrydex.com/pokemon/${set.id}-symbol/symbol`
    : `https://images.pokemontcg.io/${set.id}/symbol.png`;
}
export function setLogo(set: CardSet) {
  return set.scrydex
    ? `https://images.scrydex.com/pokemon/${set.id}-logo/logo`
    : `https://images.pokemontcg.io/${set.id}/logo.png`;
}

// ---------- details (attacks, abilities…), lazy per set ----------
export type CardDetails = {
  ef?: string;
  lv?: string;
  ab?: [string, string, string][];
  at?: [string, number[], string, string][];
  wk?: [string, string][];
  rs?: [string, string][];
  rt?: number;
  ru?: string[];
  fl?: string;
  rm?: string;
  tr?: [string, string];
  lg?: string;
};
const detailCache = new Map<string, Promise<Record<string, CardDetails>>>();
export function loadSetDetails(setId: string): Promise<Record<string, CardDetails>> {
  let p = detailCache.get(setId);
  if (!p) {
    const text = inlined(`folio-det-${setId}`);
    p = text
      ? Promise.resolve(JSON.parse(text))
      : import.meta.env.MODE === "single"
        ? Promise.resolve({}) // the one-file build gets card text from the price API instead
        : fetchJson<Record<string, CardDetails>>(dataUrl(`details/${setId}.json`)).catch(() => ({}));
    detailCache.set(setId, p);
  }
  return p;
}
export async function loadDetails(card: Card): Promise<CardDetails | null> {
  if (card.custom) return null;
  const all = await loadSetDetails(card.set.id);
  return all[card.id.slice(card.set.id.length + 1)] ?? null;
}

// ---------- search ----------
export type SortKey = "relevance" | "newest" | "oldest" | "name" | "number" | "hp";
export type Query = {
  text: string;
  setId: string;
  type: string;
  supertype: string;
  rarity: string;
  sort: SortKey;
};
export const emptyQuery: Query = { text: "", setId: "", type: "", supertype: "", rarity: "", sort: "relevance" };

export function searchCards(db: Db, q: Query): Card[] {
  const text = fold(q.text.trim());
  const tokens = text.split(/\s+/).filter(Boolean);
  const typeBit = q.type ? 1 << db.types.indexOf(q.type) : 0;
  let dexWanted = 0;
  let numWanted: { n: string; total: number } | null = null;
  const textTokens: string[] = [];
  const unpad = (n: string) => n.replace(/^0+(?=\w)/, "");
  for (const t of tokens) {
    const dex = /^#(\d+)$/.exec(t);
    // "4/102", "004/102", and subset numbers printed like "TG01/TG30" or "SV107/SV122"
    const printed = /^([a-z]*\d+[a-z]*)\/[a-z]*(\d+)$/.exec(t);
    if (dex) dexWanted = parseInt(dex[1], 10);
    else if (printed) numWanted = { n: unpad(printed[1]), total: parseInt(printed[2], 10) };
    else textTokens.push(t);
  }
  const out: Card[] = [];
  const score = new Map<Card, number>();
  for (const c of db.cards) {
    if (q.setId && c.set.id !== q.setId) continue;
    if (typeBit && !(c.typeMask & typeBit)) continue;
    if (q.supertype && c.supertype !== q.supertype) continue;
    if (q.rarity && c.rarity !== q.rarity) continue;
    if (dexWanted && c.dex !== dexWanted) continue;
    if (numWanted && (unpad(fold(c.number)) !== numWanted.n || c.set.printedTotal !== numWanted.total)) continue;
    let ok = true;
    for (const t of textTokens)
      if (!c.hay.includes(t)) {
        ok = false;
        break;
      }
    if (!ok) continue;
    out.push(c);
    if (textTokens.length) {
      const phrase = textTokens.join(" ");
      const n = c.nameKey;
      const s =
        n === phrase ? 0 : n.startsWith(phrase) ? 1 : n.includes(` ${phrase}`) ? 2 : n.includes(phrase) ? 3 : 4;
      score.set(c, s);
    }
  }
  const newest = (a: Card, b: Card) => b.set.idx - a.set.idx || a.order - b.order;
  const sort = q.sort === "relevance" && !textTokens.length ? (q.setId ? "number" : "newest") : q.sort;
  const cmp: Record<SortKey, (a: Card, b: Card) => number> = {
    relevance: (a, b) => (score.get(a) ?? 4) - (score.get(b) ?? 4) || newest(a, b),
    newest,
    oldest: (a, b) => a.set.idx - b.set.idx || a.order - b.order,
    name: (a, b) => a.name.localeCompare(b.name) || newest(a, b),
    number: (a, b) => a.set.idx - b.set.idx || a.order - b.order,
    hp: (a, b) => b.hp - a.hp || newest(a, b),
  };
  return out.sort(cmp[sort]);
}

/** Heuristic: should this card render with a foil shimmer? */
export function isFoil(card: Card): boolean {
  const r = card.rarity;
  return /holo|rare (ultra|secret|rainbow|shiny|prism|shining|prime|break|ace)|illustration|hyper|ultra|shiny|radiant|amazing|legend|star|mega|gallery|double rare|ace spec/i.test(
    r,
  );
}

export function formatDate(d: string) {
  const [y, m, day] = d.split("-").map(Number);
  if (!y) return d;
  return new Date(y, (m || 1) - 1, day || 1).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}
