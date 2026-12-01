// Binder safety check: where in *this* binder could a card get damaged, and how much
// money sits in those pockets. Grounded in the collector guidance on binder dings:
// round rings press spine-side cards into the metal, overfilled ring binders let top
// pages slip over the rings, ring binders stored upright sag onto the bottom row, and
// top-loading pockets let cards slide out when tipped.
import type { Card } from "./db";
import { valueOf } from "./prices";
import type { Binder, Slot } from "./store";

export type RingKind = "zip" | "dring" | "oring";
export type Hardware = { kind: RingKind; loading: "side" | "top"; storage: "upright" | "flat"; capacity: number };

export const PRESETS: { id: string; label: string; hw: Omit<Hardware, "loading" | "storage"> }[] = [
  { id: "zip9", label: "Zip binder, 9-pocket · 360 cards", hw: { kind: "zip", capacity: 360 } },
  { id: "zip12", label: "Zip binder, 12-pocket · 480 cards", hw: { kind: "zip", capacity: 480 } },
  { id: "zipxl", label: "Large zip binder · 720 cards", hw: { kind: "zip", capacity: 720 } },
  { id: "d15", label: "1.5-inch D-ring · about 225 cards", hw: { kind: "dring", capacity: 225 } },
  { id: "d2", label: "2-inch D-ring · about 300 cards", hw: { kind: "dring", capacity: 300 } },
  { id: "d3", label: "3-inch D-ring · about 400 cards", hw: { kind: "dring", capacity: 400 } },
  { id: "o2", label: "Round-ring binder · about 300 cards", hw: { kind: "oring", capacity: 300 } },
];
export const DEFAULT_HW: Hardware = { kind: "zip", loading: "side", storage: "upright", capacity: 360 };

export type Reason = "spine" | "outer" | "sag";
export const REASON_TEXT: Record<Reason, string> = {
  spine: "Next to the rings: closing the binder can press this card into the metal",
  outer: "On an outer page: top pages slip over the rings and pick up dents",
  sag: "Bottom row of a ring binder stored upright: pages sag onto these cards",
};
export type PocketRisk = { level: 0 | 1 | 2 | 3; reasons: Reason[] };
export type Warning = { id: string; level: "high" | "medium" | "info"; title: string; detail: string };
export type AtRisk = { card: Card; page: number; slot: number; usd: number; risk: PocketRisk };
export type SafetyReport = {
  hw: Hardware;
  cardCount: number;
  binderCount: number;
  fill: number; // cards / capacity
  pocketRisk: PocketRisk[][];
  warnings: Warning[];
  atRisk: AtRisk[];
  valueAtRisk: number;
  safePockets: number;
  score: number; // 0–100, value-weighted: a card in a safe pocket counts fully, a level-3 pocket not at all
};

function gridCols(size: number) {
  return size === 4 ? 2 : size === 12 ? 4 : 3;
}

export function riskOf(hw: Hardware, size: number, pageCount: number, page: number, slot: number): PocketRisk {
  const cols = gridCols(size);
  const rows = size / cols;
  const col = slot % cols;
  const row = Math.floor(slot / cols);
  const rightPage = page % 2 === 1; // spreads show pages[2s] on the left, pages[2s+1] on the right
  const spineCol = rightPage ? 0 : cols - 1;
  const reasons: Reason[] = [];
  let level = 0;
  if (hw.kind !== "zip" && col === spineCol) {
    reasons.push("spine");
    level += hw.kind === "oring" ? 2 : 1;
  }
  // the first and last pages sit against the covers, where pages slip over the rings
  if (hw.kind !== "zip" && pageCount > 2 && (page === 0 || page === pageCount - 1)) {
    reasons.push("outer");
    level += hw.kind === "oring" ? 2 : 1;
  }
  if (hw.kind !== "zip" && hw.storage === "upright" && row === rows - 1) {
    reasons.push("sag");
    level += 1;
  }
  return { level: Math.min(3, level) as PocketRisk["level"], reasons };
}

export function safetyReport(binder: Binder, resolve: (id: string) => Card | undefined): SafetyReport {
  const hw = binder.hardware ?? DEFAULT_HW;
  const size = binder.size;
  const pageCount = binder.pages.length;
  const pocketRisk = binder.pages.map((_, p) => Array.from({ length: size }, (_, i) => riskOf(hw, size, pageCount, p, i)));
  let cardCount = 0;
  let total = 0;
  let safeValue = 0;
  const atRisk: AtRisk[] = [];
  let safePockets = 0;
  binder.pages.forEach((page, p) =>
    page.forEach((s, i) => {
      const r = pocketRisk[p][i];
      if (!s) {
        if (r.level === 0) safePockets++;
        return;
      }
      cardCount++;
      const card = resolve(s.id);
      const usd = card ? (valueOf(card, s.v).usd ?? 0) : 0;
      total += usd;
      safeValue += usd * (1 - r.level / 3);
      if (r.level > 0 && card) atRisk.push({ card, page: p, slot: i, usd, risk: r });
    }),
  );
  atRisk.sort((a, b) => b.usd * b.risk.level - a.usd * a.risk.level);
  const warnings: Warning[] = [];
  const fill = cardCount / hw.capacity;
  const binderCount = Math.max(1, Math.ceil(cardCount / hw.capacity));
  if (hw.kind === "zip") {
    if (cardCount > hw.capacity)
      warnings.push({
        id: "split",
        level: "medium",
        title: `This layout needs ${binderCount} binders`,
        detail: `${cardCount} cards won't fit in one ${hw.capacity}-card binder. Plan where to split it, so a set doesn't get cut in half.`,
      });
  } else {
    if (fill > 1)
      warnings.push({
        id: "overfill",
        level: "high",
        title: `Overfilled by ${cardCount - hw.capacity} cards`,
        detail: "Overloaded ring binders let the top pages slip over the rings, and closing the cover dents them. Move some pages to a second binder.",
      });
    else if (fill > 0.9)
      warnings.push({
        id: "nearfull",
        level: "medium",
        title: "Nearly full",
        detail: "Ring binders close badly when packed. Leave a little room so pages lie flat.",
      });
    if (hw.kind === "oring")
      warnings.push({
        id: "oring",
        level: "medium",
        title: "Round rings are the riskiest kind",
        detail: "Collectors blame round (O) rings for most binder dings. A D-ring or ringless zip binder keeps pages flat and away from the metal.",
      });
    if (hw.storage === "upright")
      warnings.push({
        id: "upright",
        level: "info",
        title: "Stored upright",
        detail: "Ring binder pages hang from the rings and can sag onto the bottom row. Lying the binder flat avoids it.",
      });
  }
  if (hw.loading === "top")
    warnings.push({
      id: "toploading",
      level: "medium",
      title: "Top-loading pockets",
      detail: "Cards can slide out of top-loading pockets when the binder is tipped. Side-loading pages hold them in.",
    });
  const valueAtRisk = atRisk.reduce((n, a) => n + a.usd, 0);
  return {
    hw,
    cardCount,
    binderCount,
    fill,
    pocketRisk,
    warnings,
    atRisk,
    valueAtRisk,
    safePockets,
    score: total > 0 ? Math.round((safeValue / total) * 100) : 100,
  };
}

/**
 * Move the most valuable cards out of risky pockets: each one swaps with the cheapest card
 * (or an empty pocket) in the safest pocket available, nearest spread first. When the binder
 * has no fully safe pocket left, cards still move to a pocket with less risk than the one
 * they're in. Returns the new pages and a summary, or null when nothing is worth moving.
 */
export function makeSafer(binder: Binder, resolve: (id: string) => Card | undefined, minValue = 1) {
  const report = safetyReport(binder, resolve);
  const pages: Slot[][] = binder.pages.map((p) => [...p]);
  const value = (s: Slot) => {
    if (!s) return 0;
    const c = resolve(s.id);
    return c ? (valueOf(c, s.v).usd ?? 0) : 0;
  };
  const key = (p: number, i: number) => `${p}:${i}`;
  const locked = new Set<string>(); // pockets that already received a valuable card
  let moved = 0;
  let movedValue = 0;
  for (const a of report.atRisk) {
    if (a.usd < minValue) continue;
    if (pages[a.page][a.slot] !== binder.pages[a.page][a.slot] || locked.has(key(a.page, a.slot))) continue;
    let best: { page: number; slot: number } | null = null;
    let bestScore = Infinity;
    report.pocketRisk.forEach((row, p) =>
      row.forEach((r, i) => {
        if (r.level >= a.risk.level || locked.has(key(p, i))) return;
        const v = value(pages[p][i]);
        if (v >= a.usd) return;
        // safest pocket first, then empty pockets and cheap cards, then close to where the card is
        const score = r.level * 1e6 + v * 10 + Math.abs(Math.floor(p / 2) - Math.floor(a.page / 2)) * 3;
        if (score < bestScore) {
          bestScore = score;
          best = { page: p, slot: i };
        }
      }),
    );
    if (!best) continue;
    const t = best as { page: number; slot: number };
    locked.add(key(t.page, t.slot));
    const tmp = pages[t.page][t.slot];
    pages[t.page][t.slot] = pages[a.page][a.slot];
    pages[a.page][a.slot] = tmp;
    moved++;
    movedValue += a.usd;
  }
  return moved ? { pages, moved, movedValue } : null;
}
