// Pure pocket arithmetic for placing cards, kept out of the components so it can be tested.
import type { Slot } from "./store";

export type Spot = { page: number; slot: number };

/** Pages 0–1 are spread 0, pages 2–3 spread 1, and so on. */
export const spreadOf = (page: number) => Math.floor(page / 2);

/**
 * Put cards into empty pockets, adding whole spreads at the back as needed.
 * Without `startPage` the cards go right after the last filled pocket; with it they fill
 * the first empty pockets from that page on (or the first empty pocket anywhere if those are full).
 * Returns new pages and the flat pocket index each card landed in.
 */
export function addCards(pages: Slot[][], size: number, ids: string[], startPage?: number): { pages: Slot[][]; slots: number[] } {
  if (!ids.length) return { pages, slots: [] };
  let flat: Slot[] = pages.flat();
  let start = 0;
  if (startPage !== undefined) {
    const from = Math.max(0, startPage) * size;
    start = flat.findIndex((s, i) => i >= from && !s);
    if (start < 0) start = flat.findIndex((s) => !s);
  } else {
    flat.forEach((s, i) => s && (start = i + 1));
  }
  if (start < 0) start = flat.length;
  const slots: number[] = [];
  for (let i = start; slots.length < ids.length; i++) if (i >= flat.length || !flat[i]) slots.push(i);
  const needed = slots[slots.length - 1] + 1;
  if (needed > flat.length) {
    const pagesNeeded = Math.ceil(needed / size);
    const even = pagesNeeded + (pagesNeeded % 2);
    flat = [...flat, ...Array<Slot>(even * size - flat.length).fill(null)];
  }
  ids.forEach((id, i) => (flat[slots[i]] = { id }));
  return { pages: Array.from({ length: flat.length / size }, (_, p) => flat.slice(p * size, (p + 1) * size)), slots };
}

/**
 * Drop a card on a pocket. From the library (`from` unset) it replaces whatever was there;
 * from another pocket the two pockets swap, each card keeping its chosen printing.
 */
export function swapOrPlace(pages: Slot[][], to: Spot, id: string, from?: Spot): { pages: Slot[][]; replaced: Slot } {
  const next = pages.map((p) => [...p]);
  const prev = next[to.page][to.slot];
  if (from) {
    next[to.page][to.slot] = next[from.page][from.slot];
    next[from.page][from.slot] = prev;
    return { pages: next, replaced: null };
  }
  next[to.page][to.slot] = { id };
  return { pages: next, replaced: prev };
}
