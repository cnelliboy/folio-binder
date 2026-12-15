// The library opens on the cards collectors chase most; search reaches everything else.
import type { Card, Db } from "./db";

/** All-time grails, always first. */
const PINNED = [
  "base1-4", "sv3pt5-199", "swsh7-215", "sv8pt5-161", "neo4-107", "base5-4", "swsh7-218", "sma-SV49",
  "sv4pt5-234", "swsh11-186", "swsh12-186", "me2-125", "sv2-269", "sv8-238", "swsh8-271", "swsh8-269",
  "swsh7-212", "swsh7-209", "swsh7-205", "neo1-9", "gym2-2", "ex15-100", "pop5-17", "swsh4-188",
  "swsh9-174", "swsh45sv-SV107", "sv3pt5-203", "base1-2", "base1-15", "base1-10", "base1-58", "cel25c-4_A",
];

const TOP = ["Charizard", "Pikachu", "Umbreon", "Mew", "Mewtwo", "Rayquaza", "Lugia", "Gengar", "Eevee", "Espeon", "Sylveon",
  "Glaceon", "Leafeon", "Vaporeon", "Jolteon", "Flareon", "Gardevoir", "Greninja", "Giratina"];
const MID = ["Lucario", "Blastoise", "Venusaur", "Dragonite", "Gyarados", "Snorlax", "Arceus", "Mimikyu", "Charmander", "Squirtle",
  "Bulbasaur", "Garchomp", "Tyranitar", "Ho-Oh", "Celebi", "Darkrai", "Zekrom", "Reshiram", "Moltres", "Zapdos", "Articuno",
  "Alakazam", "Lapras", "Dragapult", "Miraidon", "Koraidon", "Terapagos", "Ogerpon", "Iono", "Lillie", "Marnie", "Erika",
  "Cynthia", "Misty", "Psyduck", "Pecharunt", "Latias", "Latios", "Suicune", "Entei", "Raikou", "Groudon", "Kyogre", "Palkia",
  "Dialga", "Ceruledge", "Gholdengo"];

const RARITY: Record<string, number> = {
  "Special Illustration Rare": 10, "Rare Holo Star": 9, "Mega Hyper Rare": 8, "Illustration Rare": 7, "Rare Secret": 7,
  "Rare Shining": 7, "Hyper Rare": 6, "Rare Shiny": 6, "Shiny Ultra Rare": 6, "Rare Shiny GX": 6, "Rare Rainbow": 5,
  "Rare Ultra": 5, "Ultra Rare": 5, "Shiny Rare": 5, "Trainer Gallery Rare Holo": 5, "Classic Collection": 5,
  "Mega Attack Rare": 5, "Amazing Rare": 4, "Radiant Rare": 4, "Rare Holo EX": 4, "Rare Holo VMAX": 3, "Rare Holo VSTAR": 3,
  "Rare Holo GX": 3, "Rare Holo LV.X": 3, "Rare Prime": 3, LEGEND: 3, "Double Rare": 2, "Rare Holo V": 2, Promo: 2, "Rare Holo": 2,
};
const VINTAGE = new Set(["Base", "Gym", "Neo", "E-Card", "Legendary Collection"]);

const matcher = (names: string[]) => new RegExp(`(^|[\\s'’-])(${names.map((n) => n.replace(/[-]/g, "\\-")).join("|")})($|[\\s'’,&-])`);
const topRe = matcher(TOP);
const midRe = matcher(MID);

export function popularCards(db: Db, limit = 240): Card[] {
  const out: Card[] = [];
  const seen = new Set<string>();
  for (const id of PINNED) {
    if (out.length >= limit) return out;
    const c = db.byId.get(id);
    if (c) {
      out.push(c);
      seen.add(id);
    }
  }
  const scored: [number, Card][] = [];
  const lastSet = db.sets.length || 1;
  for (const c of db.cards) {
    if (seen.has(c.id)) continue;
    let w = RARITY[c.rarity] ?? 0;
    if (c.rarity === "Rare Holo" && VINTAGE.has(c.set.series)) w = c.set.series === "Base" ? 9 : 8;
    if (!w) continue;
    const nw = topRe.test(c.name) ? 3 : midRe.test(c.name) ? 2 : 0;
    if (!nw) continue;
    scored.push([w * nw + (c.set.idx / lastSet) * 1.5, c]);
  }
  scored.sort((a, b) => b[0] - a[0]);
  for (const [, c] of scored) {
    if (out.length >= limit) break;
    out.push(c);
  }
  return out;
}
