// Snapshot of market prices for every card, served from folio's own site so prices show
// even where a network or blocker stops the price APIs. Live prices replace it when reachable.
//
//   node scripts/refresh-prices.mjs            (about 10 minutes for ~20,000 cards)
//
// Writes public/data/prices.json:
//   { updated, source, cards: { "<card id>": [ { "<variant>": usd, … } | 0, eurTrend? ] } }
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const root = new URL("..", import.meta.url).pathname;
const data = join(root, "public", "data");
const db = JSON.parse(readFileSync(join(data, "cards.json"), "utf8"));
const map = JSON.parse(readFileSync(join(data, "tcgdex-map.json"), "utf8"));
const CONCURRENCY = Number(process.env.CONCURRENCY || 8);

// same names the app uses (src/lib/prices.ts)
const VARIANTS = {
  normal: "normal", holo: "holofoil", holofoil: "holofoil", reverse: "reverseHolofoil", reverseholo: "reverseHolofoil",
  reverseholofoil: "reverseHolofoil", "1stedition": "1stEdition", "1steditionnormal": "1stEditionNormal",
  "1steditionholo": "1stEditionHolofoil", "1steditionholofoil": "1stEditionHolofoil", unlimited: "unlimited",
  unlimitedholo: "unlimitedHolofoil", unlimitedholofoil: "unlimitedHolofoil",
};
const num = (v) => (typeof v === "number" && isFinite(v) && v > 0 ? Math.round(v * 100) / 100 : undefined);

/** pokemontcg.io id → TCGdex id, as tcgdexIds() in src/lib/db.ts does it */
const jobs = [];
for (const r of db.cards) {
  const set = db.sets[r[0]];
  const number = r[1];
  const extra = r[10] ?? {};
  const id = `${set[0]}-${extra.k ?? number}`;
  const m = map[set[0]];
  if (!m) continue;
  const [tset, pad, exceptions] = m;
  const local = (exceptions && exceptions[number]) || (pad && /^\d+$/.test(number) ? number.padStart(pad, "0") : number);
  jobs.push([id, `${tset}-${local}`]);
}

function parse(d) {
  const p = d?.pricing;
  if (!p) return null;
  const usd = {};
  for (const [k, v] of Object.entries(p.tcgplayer ?? {})) {
    if (!v || typeof v !== "object") continue;
    const price = num(v.marketPrice) ?? num(v.midPrice) ?? num(v.lowPrice);
    if (price) usd[VARIANTS[k.toLowerCase().replace(/[^a-z0-9]/g, "")] ?? k] = price;
  }
  const eur = num(p.cardmarket?.trend) ?? num(p.cardmarket?.avg);
  if (!Object.keys(usd).length && !eur) return null;
  return eur ? [Object.keys(usd).length ? usd : 0, eur] : [usd];
}

async function get(tid, tries = 3) {
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetch(`https://api.tcgdex.net/v2/en/cards/${encodeURIComponent(tid)}`);
      if (res.status === 404) return null;
      if (res.ok) return parse(await res.json());
    } catch {
      /* retry */
    }
    await new Promise((r) => setTimeout(r, 1000 * (i + 1)));
  }
  throw new Error(`gave up on ${tid}`);
}

const out = {};
let done = 0;
let failed = 0;
const queue = [...jobs];
const t0 = Date.now();
await Promise.all(
  Array.from({ length: CONCURRENCY }, async () => {
    for (let job = queue.shift(); job; job = queue.shift()) {
      try {
        const v = await get(job[1]);
        if (v) out[job[0]] = v;
      } catch {
        failed++;
      }
      if (++done % 1000 === 0) console.log(`${done}/${jobs.length} · ${Object.keys(out).length} priced · ${Math.round((Date.now() - t0) / 1000)} s`);
    }
  }),
);
if (failed > jobs.length * 0.05) {
  console.error(`${failed} cards failed; keeping the old snapshot.`);
  process.exit(1);
}
const sorted = Object.fromEntries(Object.entries(out).sort(([a], [b]) => (a < b ? -1 : 1)));
const json = JSON.stringify({ updated: new Date().toISOString().slice(0, 10), source: "TCGdex", cards: sorted });
writeFileSync(join(data, "prices.json"), json);
console.log(`prices.json: ${Object.keys(sorted).length} of ${jobs.length} cards priced, ${failed} failed, ${(json.length / 1048576).toFixed(2)} MB`);
