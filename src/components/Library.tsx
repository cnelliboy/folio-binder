import { memo, useDeferredValue, useEffect, useMemo, useRef, useState, type DragEvent } from "react";
import { fold, searchCards, setLogo, setSymbol, type Card, type CardSet, type Db, type Query, type SortKey } from "../lib/db";
import { hoverCard, suppressHover, unhoverCard } from "../lib/hover";
import { fmtEur, fmtUsd, requestPrices, usePrice, valueOf } from "../lib/prices";
import { CardImage } from "./CardImage";
import { Icon, TypeIcon } from "./Icon";

export const CARD_MIME = "application/x-folio-card";

type Props = {
  db: Db;
  query: Query;
  setQuery: (q: Query) => void;
  inBinder: Map<string, number>;
  selected: string | null;
  onSelect: (card: Card | null) => void;
  onAddMany: (cards: Card[]) => void;
  onDetails: (card: Card) => void;
  onDragCard: (card: Card | null) => void;
  customCards: Card[];
  popular: Card[];
  onUploadPhotos: (files: File[]) => void;
  searchRef: React.RefObject<HTMLInputElement | null>;
};

const SORTS: [SortKey, string][] = [
  ["relevance", "Best match"],
  ["newest", "Newest first"],
  ["oldest", "Oldest first"],
  ["name", "Name A–Z"],
  ["number", "Set number"],
  ["hp", "Highest HP"],
];

export function Library(p: Props) {
  const { db, query, setQuery } = p;
  const [mode, setMode] = useState<"cards" | "sets">("cards");
  const [showFilters, setShowFilters] = useState(false);
  const deferred = useDeferredValue(query);
  const browsing = !deferred.text.trim() && !deferred.setId && !deferred.type && !deferred.supertype && !deferred.rarity;
  const results = useMemo(() => {
    if (deferred.setId === "__mine") return p.customCards;
    if (browsing) return p.popular;
    return searchCards(db, deferred);
  }, [db, deferred, p.customCards, p.popular, browsing]);
  const activeSet = query.setId && query.setId !== "__mine" ? db.sets.find((s) => s.id === query.setId) : undefined;
  const filterCount = [query.type, query.supertype, query.rarity].filter(Boolean).length;
  const fileInput = useRef<HTMLInputElement>(null);

  return (
    <aside className="library" aria-label="Card library">
      <div className="panel-heading">
        <h2>Card library</h2>
        <span className="count-badge" title={`Database updated ${db.updated}`}>
          {db.cards.length.toLocaleString()} cards
        </span>
      </div>
      <label className="search-field">
        <Icon name="search" size={17} />
        <input
          ref={p.searchRef}
          value={query.text}
          onChange={(e) => setQuery({ ...query, text: e.target.value })}
          placeholder="Search any card, set, artist or 4/102"
          aria-label="Search every Pokémon card"
          spellCheck={false}
        />
        {query.text ? (
          <button className="clear-search" aria-label="Clear search" onClick={() => setQuery({ ...query, text: "" })}>
            <Icon name="close" size={14} />
          </button>
        ) : (
          <kbd>/</kbd>
        )}
      </label>

      <div className="library-modes">
        <div className="segmented small" role="tablist">
          <button role="tab" aria-selected={mode === "cards"} className={mode === "cards" ? "active" : ""} onClick={() => setMode("cards")}>
            Cards
          </button>
          <button role="tab" aria-selected={mode === "sets"} className={mode === "sets" ? "active" : ""} onClick={() => setMode("sets")}>
            Sets
          </button>
        </div>
        <button
          className={`filter-toggle ${showFilters || filterCount ? "on" : ""}`}
          onClick={() => setShowFilters(!showFilters)}
          aria-expanded={showFilters}
        >
          <Icon name="filter" size={14} />
          Filters{filterCount ? ` · ${filterCount}` : ""}
        </button>
      </div>

      {showFilters && (
        <div className="filters">
          <div className="type-chips" role="group" aria-label="Energy type">
            {db.types.map((t) => (
              <button
                key={t}
                className={query.type === t ? "on" : ""}
                aria-pressed={query.type === t}
                onClick={() => setQuery({ ...query, type: query.type === t ? "" : t })}
                title={t}
              >
                <TypeIcon type={t} size={20} />
              </button>
            ))}
          </div>
          <div className="filter-row">
            <select value={query.supertype} onChange={(e) => setQuery({ ...query, supertype: e.target.value })} aria-label="Card kind">
              <option value="">All kinds</option>
              <option>Pokémon</option>
              <option>Trainer</option>
              <option>Energy</option>
            </select>
            <select value={query.rarity} onChange={(e) => setQuery({ ...query, rarity: e.target.value })} aria-label="Rarity">
              <option value="">Any rarity</option>
              {db.rarities.map((r) => (
                <option key={r}>{r}</option>
              ))}
            </select>
          </div>
          <div className="filter-row">
            <select value={query.sort} onChange={(e) => setQuery({ ...query, sort: e.target.value as SortKey })} aria-label="Sort">
              {SORTS.map(([k, l]) => (
                <option key={k} value={k}>
                  {l}
                </option>
              ))}
            </select>
            {filterCount > 0 && (
              <button className="text-button" onClick={() => setQuery({ ...query, type: "", supertype: "", rarity: "" })}>
                Clear filters
              </button>
            )}
          </div>
        </div>
      )}

      {mode === "sets" ? (
        <SetBrowser
          db={db}
          text={query.text}
          onPick={(s) => {
            setQuery({ ...query, setId: s.id, text: "", sort: "relevance" });
            setMode("cards");
          }}
          mineCount={p.customCards.length}
          onPickMine={() => {
            setQuery({ ...query, setId: "__mine", text: "" });
            setMode("cards");
          }}
        />
      ) : (
        <>
          {activeSet && (
            <div className="set-banner">
              <img src={setLogo(activeSet)} alt={activeSet.name} onError={(e) => (e.currentTarget.style.display = "none")} />
              <div>
                <b>{activeSet.name}</b>
                <small>
                  {activeSet.series} · {activeSet.releaseDate.slice(0, 4)} · {activeSet.total} cards
                </small>
              </div>
              <button className="icon-button" aria-label="Show all sets again" onClick={() => setQuery({ ...query, setId: "" })}>
                <Icon name="close" size={14} />
              </button>
              <button className="add-set" onClick={() => p.onAddMany(results)}>
                <Icon name="layers" size={14} /> Add {results.length === activeSet.total ? "whole set" : `${results.length} cards`} to binder
              </button>
            </div>
          )}
          {query.setId === "__mine" && (
            <div className="set-banner mine">
              <div>
                <b>My card photos</b>
                <small>Photos you added. They stay in this binder.</small>
              </div>
              <button className="icon-button" aria-label="Back to all cards" onClick={() => setQuery({ ...query, setId: "" })}>
                <Icon name="close" size={14} />
              </button>
            </div>
          )}
          <div className="library-meta">
            <span>
              {browsing ? (
                <>
                  <b>Popular cards</b> · search to find any of {db.cards.length.toLocaleString()}
                </>
              ) : (
                `${results.length.toLocaleString()} match${results.length === 1 ? "" : "es"}`
              )}
            </span>
            {deferred !== query && <span className="spinner" aria-label="Searching" />}
          </div>
          <VirtualGrid
            cards={results}
            inBinder={p.inBinder}
            selected={p.selected}
            onSelect={p.onSelect}
            onDetails={p.onDetails}
            onDragCard={p.onDragCard}
          />
          {results.length === 0 && (
            <div className="empty-results">
              <Icon name="search" />
              <p>No cards match that search.</p>
              <button onClick={() => setQuery({ ...query, text: "", type: "", supertype: "", rarity: "", setId: "" })}>Clear search and filters</button>
            </div>
          )}
        </>
      )}

      <input
        type="file"
        ref={fileInput}
        hidden
        multiple
        accept="image/jpeg,image/png,image/webp,image/gif"
        onChange={(e) => {
          const files = Array.from(e.target.files || []);
          e.target.value = "";
          p.onUploadPhotos(files);
        }}
      />
      <div className="library-foot">
        <button className="text-button" onClick={() => fileInput.current?.click()}>
          <Icon name="upload" size={14} /> Add your own card photos
        </button>
        <span>Data {db.updated.slice(0, 7)}</span>
      </div>
    </aside>
  );
}

// ---------- virtualized grid ----------
const GAP_X = 10;
const GAP_Y = 14;
const LABEL_H = 38;

function VirtualGrid(p: {
  cards: Card[];
  inBinder: Map<string, number>;
  selected: string | null;
  onSelect: (c: Card | null) => void;
  onDetails: (c: Card) => void;
  onDragCard: (c: Card | null) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ w: 280, h: 600, top: 0 });
  useEffect(() => {
    const el = ref.current!;
    const ro = new ResizeObserver(() => {
      const cs = getComputedStyle(el);
      const padX = parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight);
      setBox((b) => ({ ...b, w: el.clientWidth - padX, h: el.clientHeight }));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  useEffect(() => {
    ref.current?.scrollTo({ top: 0 });
  }, [p.cards]);

  const cols = Math.max(2, Math.floor((box.w + GAP_X) / (80 + GAP_X)));
  const tileW = (box.w - GAP_X * (cols - 1)) / cols;
  const rowH = tileW / 0.716 + LABEL_H + GAP_Y;
  const rows = Math.ceil(p.cards.length / cols);
  const first = Math.max(0, Math.floor(box.top / rowH) - 2);
  const last = Math.min(rows, Math.ceil((box.top + box.h) / rowH) + 2);
  const visible = p.cards.slice(first * cols, last * cols);

  // fetch prices for what is on screen once scrolling settles
  const visKey = visible.length ? visible[0].id + visible.length + visible[visible.length - 1].id : "";
  useEffect(() => {
    const t = setTimeout(() => {
      const onScreen = p.cards.slice(Math.floor(box.top / rowH) * cols, Math.ceil((box.top + box.h) / rowH) * cols);
      requestPrices(onScreen);
    }, 350);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visKey]);

  return (
    <div
      className="library-grid"
      ref={ref}
      onScroll={(e) => {
        const top = e.currentTarget.scrollTop;
        // only re-render when a new row comes into view
        setBox((b) => (Math.floor(b.top / rowH) !== Math.floor(top / rowH) ? { ...b, top } : b));
        unhoverCard();
      }}
    >
      <div style={{ height: rows * rowH, position: "relative" }}>
        {visible.map((card, i) => {
          const idx = first * cols + i;
          const r = Math.floor(idx / cols);
          const c = idx % cols;
          return (
            <Tile
              key={card.id}
              card={card}
              style={{ position: "absolute", top: r * rowH, left: c * (tileW + GAP_X), width: tileW }}
              count={p.inBinder.get(card.id) ?? 0}
              selected={p.selected === card.id}
              onSelect={p.onSelect}
              onDetails={p.onDetails}
              onDragCard={p.onDragCard}
            />
          );
        })}
      </div>
    </div>
  );
}

const Tile = memo(function Tile(p: {
  card: Card;
  style: React.CSSProperties;
  count: number;
  selected: boolean;
  onSelect: (c: Card | null) => void;
  onDetails: (c: Card) => void;
  onDragCard: (c: Card | null) => void;
}) {
  const { card } = p;
  return (
    <div className={`tile ${p.selected ? "selected" : ""}`} style={p.style}>
      <button
        className="tile-art"
        draggable
        aria-pressed={p.selected}
        aria-label={`${card.name}, ${card.set.name} ${card.number}. Drag into a pocket, or select then click a pocket.`}
        onClick={() => p.onSelect(p.selected ? null : card)}
        onDoubleClick={() => p.onDetails(card)}
        onMouseEnter={(e) => hoverCard(card, e.currentTarget, "library")}
        onMouseLeave={unhoverCard}
        onDragStart={(e: DragEvent<HTMLButtonElement>) => {
          suppressHover(true);
          e.dataTransfer.setData(CARD_MIME, card.id);
          e.dataTransfer.setData("text/plain", card.id);
          e.dataTransfer.effectAllowed = "copy";
          const img = e.currentTarget.querySelector("img");
          if (img && img.complete && img.naturalWidth) e.dataTransfer.setDragImage(img, img.width / 2, img.height / 2);
          p.onDragCard(card);
        }}
        onDragEnd={() => {
          suppressHover(false);
          p.onDragCard(null);
        }}
      >
        <CardImage card={card} />
        {p.count > 0 && (
          <span className="in-binder" title={`In this binder${p.count > 1 ? ` ×${p.count}` : ""}`}>
            <Icon name="check" size={11} />
            {p.count > 1 ? p.count : null}
          </span>
        )}
        <PriceChip card={card} />
      </button>
      <button className="tile-info" aria-label={`Details for ${card.name}`} onClick={() => p.onDetails(card)}>
        <Icon name="info" size={14} />
      </button>
      <b title={card.name}>{card.name}</b>
      <small>
        {card.set.code || card.set.id.toUpperCase()} · {card.number}
      </small>
    </div>
  );
});

function PriceChip({ card }: { card: Card }) {
  const entry = usePrice(card.id);
  if (!entry || typeof entry !== "object") return null;
  const v = valueOf(card);
  if (v.usd === undefined && v.eur === undefined) return null;
  return <span className="price-chip">{v.usd !== undefined ? fmtUsd(v.usd, true) : fmtEur(v.eur!)}</span>;
}

// ---------- set browser ----------
function SetBrowser({
  db,
  text,
  onPick,
  mineCount,
  onPickMine,
}: {
  db: Db;
  text: string;
  onPick: (s: CardSet) => void;
  mineCount: number;
  onPickMine: () => void;
}) {
  const f = fold(text.trim());
  const groups = useMemo(() => {
    const out: [string, CardSet[]][] = [];
    for (const series of db.series) {
      const sets = db.sets
        .filter((s) => s.series === series && (!f || fold(`${s.name} ${s.code} ${s.id} ${s.series}`).includes(f)))
        .reverse();
      if (sets.length) out.push([series, sets]);
    }
    return out;
  }, [db, f]);
  return (
    <div className="set-browser">
      {mineCount > 0 && (
        <button className="set-row mine" onClick={onPickMine}>
          <span className="set-sym">
            <Icon name="upload" size={14} />
          </span>
          <span className="set-name">My card photos</span>
          <span className="set-meta">{mineCount}</span>
        </button>
      )}
      {groups.map(([series, sets]) => (
        <section key={series}>
          <h4>{series}</h4>
          {sets.map((s) => (
            <button key={s.id} className="set-row" onClick={() => onPick(s)}>
              <span className="set-sym">
                <img src={setSymbol(s)} alt="" loading="lazy" onError={(e) => (e.currentTarget.style.visibility = "hidden")} />
              </span>
              <span className="set-name">{s.name}</span>
              <span className="set-meta">
                {s.releaseDate.slice(0, 4)} · {s.total}
              </span>
            </button>
          ))}
        </section>
      ))}
      {!groups.length && <p className="empty-results">No set by that name.</p>}
    </div>
  );
}
