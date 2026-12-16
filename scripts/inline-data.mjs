// Packs the card database into dist-single/index.html and writes folio.html,
// one file that runs straight from disk (double-click to open).
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const root = new URL("..", import.meta.url).pathname;
const data = join(root, "public", "data");
const html = readFileSync(join(root, "dist-single", "index.html"), "utf8");
const safe = (s) => s.replace(/</g, "\\u003c");
const tag = (id, json) => `<script type="application/json" id="${id}">${safe(json)}</script>`;

let blocks = tag("folio-db", readFileSync(join(data, "cards.json"), "utf8"));
blocks += tag("folio-map", readFileSync(join(data, "tcgdex-map.json"), "utf8"));
// last known prices, so the file shows values even where the price services are blocked
if (existsSync(join(data, "prices.json"))) blocks += tag("folio-prices", readFileSync(join(data, "prices.json"), "utf8"));
// Attack/ability text is not bundled here: it arrives with each card's prices.
const out = html.replace("</body>", `${blocks}\n</body>`);
writeFileSync(join(root, "dist-single", "folio.html"), out);
console.log(`folio.html written: ${(out.length / 1048576).toFixed(1)} MB`);
