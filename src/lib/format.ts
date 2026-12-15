// Small display helpers shared by the binder pockets, the hover card and the details drawer.

/** Glow level for a pocket by the card's dollar value. */
export const heat = (usd: number) => (usd >= 100 ? 3 : usd >= 20 ? 2 : usd >= 3 ? 1 : 0);

/** Short price sticker: $0.50, $150, $1.2k. Rounds first so $999.60 reads $1.0k, not $1000. */
export function money(n: number) {
  const cents = Math.round(n * 100) / 100;
  if (Math.round(cents) >= 1000) return `$${(cents / 1000).toFixed(1)}k`;
  if (cents >= 100) return `$${Math.round(cents)}`;
  return `$${cents.toFixed(2)}`;
}

/**
 * "Dec 1" from a price service's update date. A bare day ("2026/12/01") is read as that day where
 * you are; `new Date("2026-12-01")` would read it as midnight in London, which is Nov 30 in New York.
 */
export function shortDate(s: string) {
  const day = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/.exec(s.trim());
  const d = day ? new Date(+day[1], +day[2] - 1, +day[3]) : new Date(s.replace(/\//g, "-"));
  if (isNaN(d.getTime())) return s;
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}
