# folio. Binder Studio

A Pokémon card binder you can actually page through. Search every English card
ever printed (20,776 cards, 177 sets, through Delta Reign, Nov 2026), drag cards
into sleeves, turn pages in 3D, and see what each card and the whole binder is worth.

Live at **https://cnelliboy.github.io/folio-binder/**

## Only in folio

Three things no other binder or collection app does:

- **Binder Safety Check** (Safety tab). Tell folio what binder you really own (zip, D-ring, round-ring,
  side- or top-loading, stored upright or flat) and it scores the layout: which pockets sit by the rings,
  on the outer pages, or in the sag row, how many dollars are in those pockets, and whether the binder is
  over capacity. One button moves your valuable cards into safer pockets (undo with ⌘Z).
- **Lenses** (Value / Risk above the binder). Value puts a price sticker on every card and lights up the
  money pages; Risk hatches the pockets where a card can get dinged and shows the dollars at risk.
- **Flip video** (button above the binder). folio pages through your binder on its own, with page-turn
  sounds, while the browser records the tab and crops it to the binder. You get an MP4/WebM ready for
  TikTok, Reels or a trade post. Needs Chrome, Edge or Firefox on a computer.

## Open it

**Quickest:** download `folio.html` and double-click it so it opens in Chrome,
Safari, Edge or Firefox. It is the whole app in one 1.5 MB file, card database
included. Card pictures and live prices come from the internet, so they won't
appear inside a file preview (for example the one in Claude) that blocks outside
requests; folio shows a notice when that happens.

**From source:**

```bash
npm install
npm run dev          # http://localhost:5173
npm run build        # static site in dist/, deploy anywhere (Vercel, Netlify, GitHub Pages)
npm run build:single # one-file app in dist-single/folio.html
npm run data         # pull the newest sets and rebuild the database
```

## What's inside

| Feature | Where |
| --- | --- |
| Card database: every English card, instant search by name, set, artist, rarity, `4/102`, `#25` | `public/data/cards.json`, `src/lib/db.ts` |
| Library opens on ~240 popular chase cards; search reaches all 20,776 | `src/lib/popular.ts` |
| Attacks, abilities, rules, flavor text (per set on demand on the web build; from the price API in folio.html) | `public/data/details/*.json` |
| Live prices: TCGplayer (USD) + Cardmarket (EUR) from pokemontcg.io, automatic backup to TCGdex | `src/lib/prices.ts`, `public/data/tcgdex-map.json` |
| Card pictures from three hosts in turn: pokemontcg.io, Scrydex, TCGdex | `src/lib/db.ts` (`cardImages`) |
| 3D page turns: click, drag the page edge, swipe, ← →, or hold a dragged card at the edge | `src/components/Binder.tsx` |
| Sleeves with light sheen, holo shimmer and card lift on hover, slide-in when placed, page-turn sounds | `Binder.tsx`, `src/lib/sound.ts`, `src/styles.css` |
| Hover any card for market value, price range, other printings, 7-day momentum and card details | `src/components/HoverCard.tsx` |
| Binder value: header total, per-page values, most valuable cards, value by spread, printing choice per card | `src/lib/value.ts`, `src/components/Sidebar.tsx` |
| Binder Safety Check, Value/Risk lenses, safer-pocket mover | `src/lib/safety.ts`, `Sidebar.tsx`, `Binder.tsx` |
| Flip video recorder (tab capture, crop to binder, sound) | `src/lib/recorder.ts`, `src/components/FlipVideo.tsx` |
| Several binders, saved in the browser; export/import JSON; undo/redo; add a whole set at once | `src/lib/store.ts`, `src/App.tsx` |

## Prices

Prices come from the free [Pokémon TCG API](https://pokemontcg.io) (about 1,000
lookups a day without a key; paste a free key in Settings for 20,000). If it is
unreachable, folio switches to [TCGdex](https://tcgdex.dev) on its own (98.8% of
cards are mapped). Prices are cached for 12 hours. Market value means TCGplayer's
market price for the printing shown; cards with only a Cardmarket listing are
shown in euros and kept out of the dollar total.

## Data

Card data: [PokemonTCG/pokemon-tcg-data](https://github.com/PokemonTCG/pokemon-tcg-data) (MIT).
Card images load from images.pokemontcg.io / images.scrydex.com at runtime and are
not bundled. Pokémon and card artwork are © The Pokémon Company / Nintendo /
Creatures / GAME FREAK; folio is an unofficial fan tool.

Typeface: [Archivo](https://github.com/Omnibus-Type/Archivo) by Omnibus-Type, SIL Open Font License
(`src/assets/ARCHIVO-LICENSE.txt`), bundled so the app needs no font service.
