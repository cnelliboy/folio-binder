// A hand-made miniature of public/data/cards.json, injected the way the one-file build inlines data.
import { loadDb, type Db } from "../lib/db";

export const TINY_RAW = {
  version: 1,
  updated: "2026-11-06",
  types: ["Grass", "Fire", "Water", "Lightning", "Psychic", "Fighting", "Darkness", "Metal", "Fairy", "Dragon", "Colorless"],
  supertypes: ["Pokémon", "Trainer", "Energy"],
  rarities: ["", "Common", "Rare Holo", "Special Illustration Rare", "Rare Holo Star", "Trainer Gallery Rare Holo", "Rare Shiny"],
  artists: ["", "Mitsuhiro Arita", "Ken Sugimori", "Naoki Saito"],
  subtypes: ["Basic", "Stage 2", "Supporter"],
  sets: [
    ["base1", "Base", "Base", 102, 102, "1999-01-09", "BS", 0],
    ["sv3pt5", "151", "Scarlet & Violet", 165, 207, "2023-09-22", "MEW", 0],
    ["swsh10tg", "Astral Radiance Trainer Gallery", "Sword & Shield", 30, 30, "2022-05-27", "ASR", 0],
    ["swsh45sv", "Shining Fates Shiny Vault", "Sword & Shield", 122, 122, "2021-02-19", "SHF", 0],
    ["me9", "Delta Reign", "Mega Evolution", 100, 120, "2026-11-14", "DRI", 1],
  ],
  cards: [
    [0, "4", "Charizard", 0, [1], 2, 120, 2, 1, 6],
    [0, "58", "Pikachu", 0, [0], 8, 40, 1, 2, 25],
    [0, "10", "Mewtwo", 0, [0], 16, 60, 2, 2, 150],
    [1, "25", "Pikachu", 0, [0], 8, 60, 1, 3, 25],
    [1, "199", "Charizard ex", 0, [1], 2, 330, 3, 3, 6],
    [1, "6", "Charizard", 0, [1], 2, 180, 2, 3, 6],
    [2, "TG01", "Flabébé", 0, [0], 256, 40, 5, 3, 669],
    [3, "SV107", "Charizard VMAX", 0, [1], 2, 330, 6, 3, 6],
    [4, "1", "Erika's Oddish", 0, [0], 1, 70, 1, 3, 43, { i: "https://images.scrydex.com/pokemon/me9-1/small" }],
    [0, "4", "Charizard", 0, [1], 2, 120, 4, 1, 6, { k: "4_A", i: "4_A" }],
    [1, "100", "Professor's Research", 1, [2], 0, 0, 1, 2, 0],
  ],
};

export const TINY_MAP = {
  base1: ["base1", 0, 0, "base"],
  sv3pt5: ["sv03.5", 3, 0, "sv"],
  swsh10tg: ["swsh10", 0, { TG01: "TG01" }, "swsh"],
};

function inline(id: string, data: unknown) {
  document.getElementById(id)?.remove();
  const el = document.createElement("script");
  el.type = "application/json";
  el.id = id;
  el.textContent = JSON.stringify(data);
  document.head.appendChild(el);
}

export async function tinyDb(): Promise<Db> {
  inline("folio-db", TINY_RAW);
  inline("folio-map", TINY_MAP);
  try {
    return await loadDb();
  } finally {
    document.getElementById("folio-db")?.remove();
    document.getElementById("folio-map")?.remove();
  }
}
