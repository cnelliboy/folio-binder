# folio. Binder Studio

A Pokémon card binder you can actually page through. Search every English card
ever printed (20,776 cards, 177 sets, through Delta Reign, Nov 2026), drag cards
into sleeves, turn pages in 3D, and see what each card and the whole binder is worth.

Live at **https://cnelliboy.github.io/folio-binder/**

## Extras

- **Plain covers** (Style tab): a solid cover with a stitched edge and an elastic strap. Pick a
  colorway (Black, Navy, Red… or Pikachu, Charizard, Gengar, Umbreon and more), set your own cover
  and strap colors, or use a photo.
- **Prices on cards** (tag button above the binder): a price tag on every card in the binder.
- **Flip video** (camera button above the binder): folio pages through your binder on its own, with
  page-turn sounds, while the browser records the tab and crops it to the binder. You get an MP4/WebM
  ready for TikTok, Reels or a trade post. Needs Chrome, Edge or Firefox on a computer.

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

## Tests

```bash
npm test             # unit + component tests (Vitest, jsdom), ~2 s
npm run test:e2e     # the real app in Chromium (Playwright); card services are mocked
npm run typecheck    # app and tests
```

Unit tests sit next to the code they cover (`src/lib/*.test.ts`, `src/components/*.test.tsx`).
`src/test/tinyDb.ts` is a hand-made miniature card database for fast, exact tests; a few tests
also run against the real `public/data/cards.json`. The browser tests in `e2e/` answer every
price lookup with $10 and every picture with a blank PNG, so they never touch the internet.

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
| Plain cover colorways | `src/components/Cover.tsx` |
| Flip video recorder (tab capture, crop to binder, sound) | `src/lib/recorder.ts`, `src/components/FlipVideo.tsx` |
| Several binders, saved in the browser; export/import JSON; undo/redo; add a whole set at once | `src/lib/store.ts`, `src/App.tsx` |

## Prices

Live prices come from [TCGdex](https://tcgdex.dev) (free, no key; 98.8% of cards are
mapped). With a free [Pokémon TCG API](https://pokemontcg.io) key pasted in Settings,
that is tried first. Prices are cached for 12 hours.

folio also ships a snapshot of every card's price (`public/data/prices.json`, about
170 KB compressed), served from its own site and packed into `folio.html`. Where a
network, ad blocker or preview window blocks the price services, folio shows those
prices and says which day they are from. Refresh it with `npm run prices`
(about 3 minutes); `npm run data` does it too. Market value means TCGplayer's
market price for the printing shown; cards with only a Cardmarket listing are
shown in euros and kept out of the dollar total.

## Data

Card data: [PokemonTCG/pokemon-tcg-data](https://github.com/PokemonTCG/pokemon-tcg-data) (MIT).
Card images load from images.pokemontcg.io / images.scrydex.com at runtime and are
not bundled. Pokémon and card artwork are © The Pokémon Company / Nintendo /
Creatures / GAME FREAK; folio is an unofficial fan tool.
