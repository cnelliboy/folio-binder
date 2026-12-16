#!/usr/bin/env bash
# Rebuild folio's card database from the latest open data.
# Run from the project folder:  bash scripts/refresh-data.sh
set -euo pipefail
cd "$(dirname "$0")/.."
TMP="$(mktemp -d)"
echo "Downloading pokemon-tcg-data…"
git clone --depth 1 https://github.com/PokemonTCG/pokemon-tcg-data.git "$TMP/ptcg"
echo "Downloading TCGdex set list (for the backup price source)…"
git clone --depth 1 --filter=blob:none --sparse https://github.com/tcgdex/cards-database.git "$TMP/tcgdex"
(cd "$TMP/tcgdex" && git sparse-checkout set --no-cone '/data/*/*.ts' && git ls-tree -r --name-only HEAD data/ > "$TMP/tree.txt")
rm -rf public/data/details && mkdir -p public/data/details
python3 -I scripts/build_db.py "$TMP/ptcg" public/data
python3 -I scripts/build_tcgdex_map.py "$TMP/tcgdex" "$TMP/tree.txt" public/data/cards.json public/data/tcgdex-map.json
rm -rf "$TMP"
echo "Taking a price snapshot (about 3 minutes)…"
node scripts/refresh-prices.mjs
echo "Done. Run npm run build (or npm run build:single) to ship it."
