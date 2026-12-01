import type { Card } from "./db";
import { getPrice, valueOf } from "./prices";
import type { Binder } from "./store";

export type Holding = { card: Card; page: number; slot: number; variant?: string; usd?: number; eur?: number };
export type BinderValue = {
  total: number;
  cards: number;
  priced: number;
  loading: number;
  eurOnly: number;
  eurTotal: number;
  unpriced: number;
  offline: number;
  perSpread: number[];
  holdings: Holding[];
};

export function binderValue(binder: Binder, resolve: (id: string) => Card | undefined): BinderValue {
  const out: BinderValue = { total: 0, cards: 0, priced: 0, loading: 0, eurOnly: 0, eurTotal: 0, unpriced: 0, offline: 0, perSpread: [], holdings: [] };
  binder.pages.forEach((page, p) => {
    const spread = Math.floor(p / 2);
    out.perSpread[spread] ??= 0;
    page.forEach((s, i) => {
      if (!s) return;
      const card = resolve(s.id);
      if (!card) return;
      out.cards++;
      const v = valueOf(card, s.v);
      const entry = card.custom ? "none" : getPrice(card.id);
      const h: Holding = { card, page: p, slot: i, variant: v.variant, usd: v.usd, eur: v.eur };
      out.holdings.push(h);
      if (v.usd !== undefined) {
        out.total += v.usd;
        out.perSpread[spread] += v.usd;
        out.priced++;
      } else if (v.eur !== undefined) {
        out.eurOnly++;
        out.eurTotal += v.eur;
      } else if (entry === "loading" || entry === undefined) out.loading++;
      else if (entry === "offline") out.offline++;
      else out.unpriced++;
    });
  });
  return out;
}
