// Live market prices (TCGplayer USD + Cardmarket EUR).
// Main source: TCGdex — free, no key. If the collector adds a pokemontcg.io key (that API
// needs one since the Scrydex acquisition), it is tried first in batches and TCGdex fills gaps.
// Everything is cached in memory and in localStorage for 12 hours.
import { useSyncExternalStore } from "react";
import { tcgdexIds, type Card, type CardDetails } from "./db";
import { reportNet } from "./net";

export type VariantPrice = { low?: number; mid?: number; high?: number; market?: number; directLow?: number };
export type PriceInfo = {
  id: string;
  /** "snapshot": the price file shipped with folio, used until (or instead of) a live price */
  source: "pokemontcg.io" | "TCGdex" | "snapshot";
  fetchedAt: number;
  tcg?: { url?: string; updated?: string; variants: Record<string, VariantPrice> };
  cm?: {
    url?: string;
    updated?: string;
    trend?: number;
    avg?: number;
    low?: number;
    avg1?: number;
    avg7?: number;
    avg30?: number;
    holoTrend?: number;
    holoAvg30?: number;
  };
  /** card text from the API, used when the local detail files aren't available */
  details?: CardDetails;
};
/** "offline": the price services couldn't be reached at all (not the same as "no listing"). */
export type PriceEntry = PriceInfo | "loading" | "none" | "offline" | undefined;
export type ApiStatus = { state: "idle" | "loading" | "live" | "backup" | "offline"; detail?: string };

const TTL = 12 * 60 * 60 * 1000;
const CACHE_KEY = "folio.prices.v1";
const PRIMARY = "https://api.pokemontcg.io/v2/cards";
const BACKUP = "https://api.tcgdex.net/v2/en/cards/";

export const VARIANT_LABELS: Record<string, string> = {
  normal: "Normal",
  holofoil: "Holofoil",
  reverseHolofoil: "Reverse Holo",
  "1stEditionHolofoil": "1st Edition Holo",
  "1stEditionNormal": "1st Edition",
  "1stEdition": "1st Edition",
  unlimitedHolofoil: "Unlimited Holo",
  unlimited: "Unlimited",
};
export const variantLabel = (v: string) =>
  VARIANT_LABELS[v] ?? v.replace(/([A-Z])/g, " $1").replace(/^./, (c) => c.toUpperCase());

// ---------- store ----------
const store = new Map<string, PriceEntry>();
let status: ApiStatus = { state: "idle" };
let version = 0;
const listeners = new Set<() => void>();
let emitQueued = false;
const emit = () => {
  if (emitQueued) return;
  emitQueued = true;
  // one re-render per frame, however many prices arrive
  const flushEmit = () => {
    emitQueued = false;
    version++;
    listeners.forEach((l) => l());
  };
  if (typeof requestAnimationFrame === "function") requestAnimationFrame(flushEmit);
  else setTimeout(flushEmit, 16);
};
export function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}
const getVersion = () => version;
export function usePriceVersion() {
  return useSyncExternalStore(subscribe, getVersion, getVersion);
}
export function usePrice(id: string | undefined): PriceEntry {
  usePriceVersion();
  return id ? getPrice(id) : undefined;
}
export const asInfo = (e: PriceEntry): PriceInfo | undefined => (e && typeof e === "object" ? e : undefined);
/** The live price when there is one, otherwise the shipped snapshot, otherwise the lookup state. */
export function getPrice(id: string): PriceEntry {
  const live = store.get(id);
  if (asInfo(live)) return live;
  return snapshot.get(id) ?? live;
}

// ---------- snapshot ----------
// public/data/prices.json (scripts/refresh-prices.mjs) comes from folio's own site, so it loads
// even where a network or blocker stops the price services. Live prices replace it card by card.
type SnapshotFile = { updated: string; cards: Record<string, [Record<string, number> | 0, number?]> };
const snapshot = new Map<string, PriceInfo>();
let snapshotDay: string | null = null;
export const snapshotDate = () => snapshotDay;

export async function loadPriceSnapshot(): Promise<void> {
  try {
    const inline = typeof document !== "undefined" ? document.getElementById("folio-prices")?.textContent : null;
    let file: SnapshotFile;
    if (inline) file = JSON.parse(inline);
    else {
      const res = await fetch(`${import.meta.env.BASE_URL}data/prices.json`);
      if (!res.ok) return;
      file = await res.json();
    }
    if (!file?.cards || typeof file.updated !== "string") return;
    const fetchedAt = Date.parse(file.updated);
    for (const [id, [usd, eur]] of Object.entries(file.cards)) {
      const info: PriceInfo = { id, source: "snapshot", fetchedAt };
      if (usd) info.tcg = { updated: file.updated, variants: Object.fromEntries(Object.entries(usd).map(([k, v]) => [k, { market: v }])) };
      if (eur) info.cm = { updated: file.updated, trend: eur };
      snapshot.set(id, info);
    }
    snapshotDay = file.updated;
    emit();
  } catch {
    /* no snapshot: live prices only */
  }
}
export const getApiStatus = (): ApiStatus => status;
export function useApiStatus(): ApiStatus {
  usePriceVersion();
  return status;
}

// ---------- persistence ----------
function loadCache() {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return;
    const obj = JSON.parse(raw) as Record<string, PriceInfo | { none: number }>;
    const now = Date.now();
    for (const [id, v] of Object.entries(obj)) {
      if (!v || typeof v !== "object") continue; // one damaged entry shouldn't cost the whole cache
      if ("none" in v) {
        if (now - v.none < TTL) {
          store.set(id, "none");
          noneAt.set(id, v.none); // keep the original time so the answer still expires
        }
      } else if (now - v.fetchedAt < TTL) store.set(id, v);
    }
  } catch {
    /* cache unavailable */
  }
}
let saveTimer: ReturnType<typeof setTimeout> | undefined;
const noneAt = new Map<string, number>();
function saveCache() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try {
      const out: Record<string, PriceInfo | { none: number }> = {};
      const entries = [...store.entries()].slice(-4000);
      for (const [id, v] of entries) {
        if (v === "none") out[id] = { none: noneAt.get(id) ?? Date.now() };
        else if (v && typeof v === "object") out[id] = v;
      }
      localStorage.setItem(CACHE_KEY, JSON.stringify(out));
    } catch {
      /* quota or private mode: keep the in-memory cache */
    }
  }, 800);
}
loadCache();

export function getApiKey() {
  try {
    return localStorage.getItem("folio.apiKey") ?? "";
  } catch {
    return "";
  }
}
export function setApiKey(k: string) {
  try {
    if (k) localStorage.setItem("folio.apiKey", k);
    else localStorage.removeItem("folio.apiKey");
  } catch {
    /* ignore */
  }
}
/** Forget connection failures so the next lookups try again. */
export function retryOffline() {
  for (const [id, v] of store) if (v === "offline") store.delete(id);
  primaryDownUntil = 0;
  status = { state: "idle" };
  emit();
}
export function clearPriceCache() {
  clearTimeout(saveTimer); // a save already scheduled would write the cleared prices back
  store.clear();
  noneAt.clear();
  try {
    localStorage.removeItem(CACHE_KEY);
  } catch {
    /* ignore */
  }
  emit();
}

// ---------- normalizers ----------
const num = (v: unknown) => (typeof v === "number" && isFinite(v) && v > 0 ? v : undefined);

const TYPE_IDX = ["Grass", "Fire", "Water", "Lightning", "Psychic", "Fighting", "Darkness", "Metal", "Fairy", "Dragon", "Colorless"];
const costIdx = (c: unknown) => (Array.isArray(c) ? c.map((t) => TYPE_IDX.indexOf(String(t))) : []);

function detailsFromPokemonTcg(d: any): CardDetails | undefined {
  const out: CardDetails = {};
  if (d.evolvesFrom) out.ef = d.evolvesFrom;
  if (d.abilities?.length) out.ab = d.abilities.map((a: any) => [a.name ?? "", a.text ?? "", a.type ?? ""]);
  if (d.attacks?.length) out.at = d.attacks.map((a: any) => [a.name ?? "", costIdx(a.cost), a.damage ?? "", a.text ?? ""]);
  if (d.weaknesses?.length) out.wk = d.weaknesses.map((w: any) => [w.type, w.value]);
  if (d.resistances?.length) out.rs = d.resistances.map((w: any) => [w.type, w.value]);
  if (d.convertedRetreatCost) out.rt = d.convertedRetreatCost;
  if (d.rules?.length) out.ru = d.rules;
  if (d.flavorText) out.fl = d.flavorText;
  if (d.regulationMark) out.rm = d.regulationMark;
  const lg = d.legalities ?? {};
  const L = ["standard", "expanded", "unlimited"].filter((k) => lg[k] === "Legal").map((k) => k[0].toUpperCase()).join("");
  if (L) out.lg = L;
  return Object.keys(out).length ? out : undefined;
}
function detailsFromTcgdex(d: any): CardDetails | undefined {
  const out: CardDetails = {};
  if (d.evolveFrom) out.ef = d.evolveFrom;
  if (d.abilities?.length) out.ab = d.abilities.map((a: any) => [a.name ?? "", a.effect ?? "", a.type ?? ""]);
  if (d.attacks?.length) out.at = d.attacks.map((a: any) => [a.name ?? "", costIdx(a.cost), String(a.damage ?? ""), a.effect ?? ""]);
  if (d.weaknesses?.length) out.wk = d.weaknesses.map((w: any) => [w.type, w.value ?? ""]);
  if (d.resistances?.length) out.rs = d.resistances.map((w: any) => [w.type, w.value ?? ""]);
  if (d.retreat) out.rt = d.retreat;
  if (d.effect) out.ru = [d.effect];
  if (d.description) out.fl = d.description;
  if (d.regulationMark) out.rm = d.regulationMark;
  return Object.keys(out).length ? out : undefined;
}

export function fromPokemonTcg(d: any): PriceInfo {
  const info: PriceInfo = { id: d.id, source: "pokemontcg.io", fetchedAt: Date.now(), details: detailsFromPokemonTcg(d) };
  if (d.tcgplayer?.prices) {
    const variants: Record<string, VariantPrice> = {};
    for (const [k, v] of Object.entries<any>(d.tcgplayer.prices)) {
      const p = { low: num(v.low), mid: num(v.mid), high: num(v.high), market: num(v.market), directLow: num(v.directLow) };
      if (p.market || p.mid || p.low) variants[k] = p;
    }
    if (Object.keys(variants).length) info.tcg = { url: d.tcgplayer.url, updated: d.tcgplayer.updatedAt, variants };
  }
  const c = d.cardmarket?.prices;
  if (c) {
    info.cm = {
      url: d.cardmarket.url,
      updated: d.cardmarket.updatedAt,
      trend: num(c.trendPrice),
      avg: num(c.averageSellPrice),
      low: num(c.lowPrice),
      avg1: num(c.avg1),
      avg7: num(c.avg7),
      avg30: num(c.avg30),
      holoTrend: num(c.reverseHoloTrend),
      holoAvg30: num(c.reverseHoloAvg30),
    };
    if (!info.cm.trend && !info.cm.avg) delete info.cm;
  }
  return info;
}

const TCGDEX_VARIANTS: Record<string, string> = {
  normal: "normal",
  holo: "holofoil",
  holofoil: "holofoil",
  reverse: "reverseHolofoil",
  reverseholo: "reverseHolofoil",
  reverseholofoil: "reverseHolofoil",
  "1stedition": "1stEdition",
  "1steditionnormal": "1stEditionNormal",
  "1steditionholo": "1stEditionHolofoil",
  "1steditionholofoil": "1stEditionHolofoil",
  unlimited: "unlimited",
  unlimitedholo: "unlimitedHolofoil",
  unlimitedholofoil: "unlimitedHolofoil",
};
export function fromTcgdex(id: string, d: any): PriceInfo | null {
  const p = d?.pricing;
  if (!p) return null;
  const info: PriceInfo = { id, source: "TCGdex", fetchedAt: Date.now(), details: detailsFromTcgdex(d) };
  if (p.tcgplayer) {
    const variants: Record<string, VariantPrice> = {};
    for (const [k, v] of Object.entries<any>(p.tcgplayer)) {
      if (!v || typeof v !== "object") continue;
      const key = TCGDEX_VARIANTS[k.toLowerCase().replace(/[^a-z0-9]/g, "")] ?? k;
      const vp = {
        low: num(v.lowPrice),
        mid: num(v.midPrice),
        high: num(v.highPrice),
        market: num(v.marketPrice),
        directLow: num(v.directLowPrice),
      };
      if (vp.market || vp.mid || vp.low) variants[key] = vp;
    }
    if (Object.keys(variants).length) info.tcg = { updated: p.tcgplayer.updated, variants };
  }
  const c = p.cardmarket;
  if (c) {
    info.cm = {
      updated: c.updated,
      trend: num(c.trend),
      avg: num(c.avg),
      low: num(c.low),
      avg1: num(c.avg1),
      avg7: num(c.avg7),
      avg30: num(c.avg30),
      holoTrend: num(c["trend-holo"]),
      holoAvg30: num(c["avg30-holo"]),
    };
    if (!info.cm.trend && !info.cm.avg) delete info.cm;
  }
  return info.tcg || info.cm ? info : null;
}

// ---------- fetching ----------
const cardsById = new Map<string, Card>();
const pending = new Set<string>();
/** ids being fetched right now (a forced refresh keeps showing the old price meanwhile) */
const fetching = new Set<string>();
let flushTimer: ReturnType<typeof setTimeout> | undefined;
let primaryDownUntil = 0;
let inflight = 0;

function setStatus(s: ApiStatus) {
  status = s;
  emit();
}

/** Ask for prices. Cached and in-flight ids are skipped; the rest are batched. */
export function requestPrices(cards: Card[], opts: { urgent?: boolean; force?: boolean } = {}) {
  let added = false;
  for (const c of cards) {
    if (c.custom) continue;
    const cur = store.get(c.id);
    if (!opts.force && cur !== undefined) continue;
    if (cur === "loading" || fetching.has(c.id)) continue;
    cardsById.set(c.id, c);
    if (!pending.has(c.id)) {
      pending.add(c.id);
      added = true;
    }
  }
  if (!added) return;
  clearTimeout(flushTimer);
  flushTimer = setTimeout(flush, opts.urgent ? 20 : 220);
}

async function flush() {
  const ids = [...pending];
  pending.clear();
  for (const id of ids) {
    fetching.add(id);
    if (!asInfo(store.get(id))) store.set(id, "loading");
  }
  emit();
  for (let i = 0; i < ids.length; i += 60) void fetchBatch(ids.slice(i, i + 60));
}

async function fetchBatch(ids: string[]) {
  inflight++;
  setStatus({ state: "loading" });
  let missing = ids;
  let usedPrimary = false;
  if (getApiKey() && Date.now() > primaryDownUntil) {
    try {
      const got = await fetchPrimary(ids);
      const priced = new Set<string>();
      for (const info of got) {
        if (info.tcg || info.cm) {
          store.set(info.id, info);
          priced.add(info.id);
        }
      }
      missing = ids.filter((id) => !priced.has(id));
      usedPrimary = true;
      status = { state: "live", detail: "pokemontcg.io" };
      reportNet(true);
    } catch (e) {
      primaryDownUntil = Date.now() + 5 * 60 * 1000;
      status = { state: "backup", detail: (e as Error).message };
      if (e instanceof TypeError) reportNet(false);
    }
  }
  if (missing.length) await fetchBackup(missing);
  for (const id of ids) fetching.delete(id);
  inflight--;
  if (inflight === 0 && status.state === "loading") status = { state: "live", detail: usedPrimary ? "pokemontcg.io" : "TCGdex" };
  saveCache();
  emit();
}

async function fetchPrimary(ids: string[]): Promise<PriceInfo[]> {
  const q = ids.map((id) => `id:"${id.replace(/(["\\])/g, "\\$1")}"`).join(" OR ");
  const fields = "id,tcgplayer,cardmarket,attacks,abilities,rules,weaknesses,resistances,convertedRetreatCost,flavorText,regulationMark,evolvesFrom,legalities";
  const url = `${PRIMARY}?q=${encodeURIComponent(q)}&select=${fields}&pageSize=250`;
  const key = getApiKey();
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 8000);
  try {
    const res = await fetch(url, { headers: key ? { "X-Api-Key": key } : undefined, signal: ctrl.signal, referrerPolicy: "no-referrer" });
    if (res.status === 429) throw new Error("Rate limit reached on pokemontcg.io");
    if (!res.ok) throw new Error(`pokemontcg.io answered ${res.status}`);
    const json = await res.json();
    return (json.data ?? []).map(fromPokemonTcg);
  } finally {
    clearTimeout(t);
  }
}

async function fetchBackup(ids: string[]) {
  let ok = 0;
  let failed = 0;
  let unreachable = false;
  const queue = [...ids];
  const worker = async () => {
    for (let id = queue.shift(); id; id = queue.shift()) {
      // a card that already has a price keeps it when a refresh fails
      const fail = (offline: boolean) => {
        if (asInfo(store.get(id))) return;
        if (offline) store.set(id, "offline");
        else store.delete(id); // a hiccup: allow a retry later
      };
      if (unreachable) {
        fail(true);
        continue;
      }
      const card = cardsById.get(id);
      const tid = card ? tcgdexIds(card)?.id : null;
      if (!tid) {
        markNone(id);
        continue;
      }
      try {
        const res = await fetch(BACKUP + encodeURIComponent(tid), { referrerPolicy: "no-referrer" });
        reportNet(true);
        if (res.status === 404) {
          markNone(id);
          continue;
        }
        if (!res.ok) throw new Error(String(res.status));
        const info = fromTcgdex(id, await res.json());
        if (info) {
          store.set(id, info);
          ok++;
        } else markNone(id);
      } catch (e) {
        failed++;
        if (e instanceof TypeError) {
          // no connection at all: stop here instead of hammering, until the person retries
          unreachable = true;
          reportNet(false);
          fail(true);
        } else fail(false);
      }
    }
  };
  await Promise.all(Array.from({ length: 6 }, worker));
  if (failed && !ok && status.state !== "live") status = { state: "offline", detail: "Price services unreachable" };
  else if (ok && status.state !== "live") status = { state: "live", detail: "TCGdex" };
}

function markNone(id: string) {
  store.set(id, "none");
  noneAt.set(id, Date.now());
}

// ---------- valuation ----------
const HOLO_FIRST = ["holofoil", "unlimitedHolofoil", "1stEditionHolofoil", "normal", "unlimited", "1stEditionNormal", "1stEdition", "reverseHolofoil"];
const NORMAL_FIRST = ["normal", "unlimited", "holofoil", "unlimitedHolofoil", "1stEditionNormal", "1stEdition", "1stEditionHolofoil", "reverseHolofoil"];

export function defaultVariant(card: Card, info: PriceInfo): string | undefined {
  const vs = Object.keys(info.tcg?.variants ?? {});
  if (vs.length <= 1) return vs[0];
  const order = /holo|ultra|secret|rainbow|illustration|hyper|double|shiny|gallery|vmax|vstar|ex|gx|radiant|amazing|ace/i.test(card.rarity)
    ? HOLO_FIRST
    : NORMAL_FIRST;
  return order.find((v) => vs.includes(v)) ?? vs[0];
}

export type Valuation = { usd?: number; eur?: number; variant?: string; info?: PriceInfo };
export function valueOf(card: Card, variant?: string): Valuation {
  const info = asInfo(getPrice(card.id));
  if (!info) return {};
  const v = variant && info.tcg?.variants[variant] ? variant : defaultVariant(card, info);
  const p = v ? info.tcg?.variants[v] : undefined;
  const usd = p ? (p.market ?? p.mid ?? p.low) : undefined;
  const eur = info.cm ? (variant === "reverseHolofoil" ? (info.cm.holoTrend ?? info.cm.trend) : (info.cm.trend ?? info.cm.avg)) : undefined;
  return { usd, eur: usd === undefined ? eur : undefined, variant: v, info };
}

const usdFmt = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
const usdShort = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
const eurFmt = new Intl.NumberFormat("en-US", { style: "currency", currency: "EUR" });
export const fmtUsd = (n: number, short = false) => (short && n >= 1000 ? usdShort : usdFmt).format(n);
export const fmtEur = (n: number) => eurFmt.format(n);
