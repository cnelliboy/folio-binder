import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type DragEvent } from "react";
import { BinderBook, gridFor, POCKET_MIME, type BookApi, type Lens, type Spot } from "./components/Binder";
import { DetailsDrawer } from "./components/Details";
import { Diagnostics } from "./components/Diagnostics";
import { FlipVideo } from "./components/FlipVideo";
import { HoverCard } from "./components/HoverCard";
import { Icon } from "./components/Icon";
import { Library } from "./components/Library";
import { Sidebar } from "./components/Sidebar";
import { emptyQuery, loadDb, type Card, type CardSet, type Db, type Query } from "./lib/db";
import { unhoverCard } from "./lib/hover";
import { retryNetwork, useNetBlocked } from "./lib/net";
import { popularCards } from "./lib/popular";
import { clearPriceCache, fmtUsd, getApiKey, requestPrices, retryOffline, setApiKey, useApiStatus, usePriceVersion } from "./lib/prices";
import { isMuted, playPull, playSlide, setMuted } from "./lib/sound";
import { blankPages, newBinder, reflow, shrinkImage, uid, useBinders, type Binder, type Slot } from "./lib/store";
import { makeSafer, safetyReport } from "./lib/safety";
import { binderValue } from "./lib/value";

/** A callback whose identity never changes but always runs the latest code (keeps memoized children from re-rendering). */
function useEvt<A extends unknown[], R>(fn: (...a: A) => R): (...a: A) => R {
  const ref = useRef(fn);
  ref.current = fn;
  return useCallback((...a: A) => ref.current(...a), []);
}

const PHOTO_SET: CardSet = { idx: -1, id: "photos", name: "My photos", series: "", printedTotal: 0, total: 0, releaseDate: "", code: "", scrydex: false };

export default function App() {
  const [db, setDb] = useState<Db | null>(null);
  const [loadErr, setLoadErr] = useState("");
  const [loaded, setLoaded] = useState(0);
  useEffect(() => {
    loadDb(setLoaded)
      .then(setDb)
      .catch((e) => setLoadErr((e as Error).message));
  }, []);
  if (!db) return <Loading loaded={loaded} error={loadErr} />;
  return <Studio db={db} />;
}

function Loading({ loaded, error }: { loaded: number; error: string }) {
  return (
    <div className="loading-screen">
      <div className="loading-binder" aria-hidden="true">
        <span />
        <span />
        <span />
      </div>
      <b>folio.</b>
      {error ? (
        <p className="error">
          {error}. If you opened the source folder directly, run <code>npm run dev</code>, or open the single-file folio.html.
        </p>
      ) : (
        <p>
          Opening the card catalog… {loaded > 0 && <span className="mono">{(loaded / 1024).toFixed(0)} KB</span>}
        </p>
      )}
    </div>
  );
}

function Studio({ db }: { db: Db }) {
  const bs = useBinders();
  const { binder } = bs;
  const [spread, setSpread] = useState(0);
  const [query, setQuery] = useState<Query>(emptyQuery);
  const [selected, setSelected] = useState<string | null>(null);
  const [moving, setMoving] = useState<Spot | null>(null);
  const [dragging, setDragging] = useState<"library" | "pocket" | null>(null);
  const [lastPlaced, setLastPlaced] = useState<(Spot & { t: number }) | null>(null);
  const [details, setDetails] = useState<{ card: Card; at?: Spot } | null>(null);
  const [tab, setTab] = useState("Value");
  const [preview, setPreview] = useState(false);
  const [toast, setToast] = useState("");
  const [menu, setMenu] = useState<"" | "binders" | "settings">("");
  const [diag, setDiag] = useState(false);
  const [lens, setLens] = useState<Lens>("none");
  const [flipVideo, setFlipVideo] = useState(false);
  const [recording, setRecording] = useState(false);
  const [muted, setMutedState] = useState(isMuted());
  const [libraryDrop, setLibraryDrop] = useState(false);
  const book = useRef<BookApi>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  usePriceVersion();
  const api = useApiStatus();
  const netBlocked = useNetBlocked();
  const popular = useMemo(() => popularCards(db), [db]);

  const notify = useCallback((m: string) => {
    setToast(m);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(""), 3600);
  }, []);

  // ----- card lookup, including the collector's own photos -----
  const customCards = useMemo<Card[]>(
    () =>
      binder.customCards.map((c, i) => ({
        id: c.id,
        set: PHOTO_SET,
        number: String(i + 1),
        name: c.name,
        supertype: "",
        subtypes: [],
        types: [],
        typeMask: 0,
        hp: 0,
        rarity: "",
        artist: "",
        dex: 0,
        hay: c.name.toLowerCase(),
        nameKey: c.name.toLowerCase(),
        order: i,
        numSort: i,
        custom: { image: c.image },
      })),
    [binder.customCards],
  );
  const resolve = useCallback(
    (id: string) => (id.startsWith("photo-") ? customCards.find((c) => c.id === id) : db.byId.get(id)),
    [db, customCards],
  );

  const value = binderValue(binder, resolve);
  const safety = safetyReport(binder, resolve);
  const inBinder = useMemo(() => {
    const m = new Map<string, number>();
    for (const page of binder.pages) for (const s of page) if (s) m.set(s.id, (m.get(s.id) ?? 0) + 1);
    return m;
  }, [binder.pages]);
  const lastSpread = binder.pages.length / 2 - 1;

  // fetch prices for everything in the binder
  useEffect(() => {
    const cards = [...inBinder.keys()].map(resolve).filter(Boolean) as Card[];
    requestPrices(cards);
  }, [inBinder, resolve]);

  // a new binder opens at its first spread
  useEffect(() => {
    setSpread(0);
    setSelected(null);
    setMoving(null);
  }, [binder.id]);
  useEffect(() => {
    if (spread > lastSpread) setSpread(Math.max(0, lastSpread));
  }, [spread, lastSpread]);

  // ----- binder edits -----
  const clonePages = () => binder.pages.map((p) => [...p]);
  const place = useEvt((to: Spot, id: string, from?: Spot) => {
      const card = resolve(id);
      if (!card) return;
      const pages = binder.pages.map((p) => [...p]);
      const prev = pages[to.page][to.slot];
      if (from) {
        pages[to.page][to.slot] = pages[from.page][from.slot];
        pages[from.page][from.slot] = prev;
      } else pages[to.page][to.slot] = { id };
      bs.setPages(pages);
      playSlide();
      setLastPlaced({ ...to, t: Date.now() });
      setSelected(null);
      setMoving(null);
      requestPrices([card], { urgent: true });
      if (!from && prev) notify(`${card.name} replaced ${resolve(prev.id)?.name ?? "a card"}.`);
  });
  const remove = useEvt((at: Spot) => {
      const pages = binder.pages.map((p) => [...p]);
      const gone = pages[at.page][at.slot];
      pages[at.page][at.slot] = null;
      bs.setPages(pages);
      playPull();
      setMoving(null);
      unhoverCard();
      if (gone) notify(`${resolve(gone.id)?.name ?? "Card"} taken out. Undo with ⌘Z.`);
  });
  const onPick = useEvt((at: Spot) => {
    setMoving(at);
    setSelected(null);
  });
  const onPocketDetails = useEvt((card: Card, at: Spot) => setDetails({ card, at }));
  const onPocketDrag = useEvt((from: Spot | null) => setDragging(from ? "pocket" : null));
  const onLibSelect = useEvt((c: Card | null) => {
    setSelected(c?.id ?? null);
    setMoving(null);
  });
  const onLibDetails = useEvt((c: Card) => setDetails({ card: c }));
  const onLibDrag = useEvt((c: Card | null) => setDragging(c ? "library" : null));

  /** Put cards into the next empty pockets after the last filled one, adding pages as needed. */
  const addMany = useEvt((cards: Card[], startAtCurrent = false) => {
    if (!cards.length) return;
    const size = binder.size;
    let flat: Slot[] = binder.pages.flat();
    let start: number;
    if (startAtCurrent) {
      const from = Math.max(0, spread) * 2 * size;
      start = flat.findIndex((s, i) => i >= from && !s);
      if (start < 0) start = flat.findIndex((s) => !s);
    } else {
      let last = -1;
      flat.forEach((s, i) => s && (last = i));
      start = last + 1;
    }
    if (start < 0) start = flat.length;
    const slots: number[] = [];
    for (let i = start; slots.length < cards.length; i++) if (i >= flat.length || !flat[i]) slots.push(i);
    const needed = slots[slots.length - 1] + 1;
    if (needed > flat.length) {
      const pagesNeeded = Math.ceil(needed / size);
      const even = pagesNeeded + (pagesNeeded % 2);
      flat = [...flat, ...Array<Slot>(even * size - flat.length).fill(null)];
    }
    cards.forEach((c, i) => (flat[slots[i]] = { id: c.id }));
    const pages = Array.from({ length: flat.length / size }, (_, p) => flat.slice(p * size, (p + 1) * size));
    bs.setPages(pages);
    playSlide();
    requestPrices(cards);
    const firstPage = Math.floor(slots[0] / size);
    const lastPage = Math.floor(slots[slots.length - 1] / size);
    setLastPlaced({ page: firstPage, slot: slots[0] % size, t: Date.now() });
    notify(
      cards.length === 1
        ? `${cards[0].name} added to page ${firstPage + 1}.`
        : `${cards.length} cards added on pages ${firstPage + 1}–${lastPage + 1}.`,
    );
    const target = Math.floor(firstPage / 2);
    if (target !== spread) setTimeout(() => book.current?.flipTo(target), 60);
  });

  const addPages = () => {
    bs.setPages([...clonePages(), ...blankPages(binder.size, 2)]);
    setTimeout(() => book.current?.flipTo(binder.pages.length / 2), 60);
    notify("Two fresh pages added at the back.");
  };

  const changeSize = (n: 4 | 9 | 12) => {
    if (n === binder.size) return;
    bs.patch({ size: n, pages: reflow(binder.pages, n) });
    setSpread(0);
    notify(`Pages re-flowed to ${n} pockets. Every card is still here.`);
  };

  // ----- keyboard -----
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = /INPUT|TEXTAREA|SELECT/.test((e.target as HTMLElement).tagName);
      if (e.key === "/" && !typing) {
        e.preventDefault();
        searchRef.current?.focus();
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z" && !typing) {
        e.preventDefault();
        if (e.shiftKey) bs.redo();
        else bs.undo();
      } else if (e.key === "ArrowRight" && !typing && !details) book.current?.next();
      else if (e.key === "ArrowLeft" && !typing && !details) book.current?.prev();
      else if (e.key === "Escape") {
        setSelected(null);
        setMoving(null);
        setMenu("");
        if (preview && !details) setPreview(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [bs, details, preview]);

  // ----- files -----
  const uploadPhotos = useEvt(async (files: File[]) => {
    const added: { id: string; name: string; image: string }[] = [];
    let failed = 0;
    for (const f of files) {
      if (!f.type.startsWith("image/") || f.size > 12 * 1024 * 1024) {
        failed++;
        continue;
      }
      try {
        const image = await shrinkImage(f, 700, 0.86);
        added.push({ id: `photo-${uid()}`, name: f.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ") || "My card", image });
      } catch {
        failed++;
      }
    }
    if (added.length) {
      bs.patch({ customCards: [...binder.customCards, ...added] });
      setQuery({ ...query, setId: "__mine", text: "" });
      setSelected(added[0].id);
    }
    notify(
      `${added.length ? `${added.length} photo${added.length === 1 ? "" : "s"} added. Click a pocket to place it.` : "No photos added."}${
        failed ? " Some files could not be opened (JPG, PNG, WEBP or GIF up to 12 MB)." : ""
      }`,
    );
  });
  const uploadCover = async (f: File) => {
    try {
      const art = await shrinkImage(f, 1100, 0.85);
      bs.patch({ coverArt: art });
      book.current?.flipTo(-1);
    } catch (e) {
      notify((e as Error).message);
    }
  };
  const exportBinder = () => {
    const blob = new Blob([JSON.stringify({ folio: 2, binder }, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${binder.title.trim().replace(/\s+/g, "-").toLowerCase() || "my-binder"}.folio.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    notify("Binder exported. Import it on any device to pick up where you left off.");
  };
  const importBinder = async (f: File) => {
    try {
      const data = JSON.parse(await f.text());
      const b = (data.binder ?? data) as Partial<Binder> & { pages?: unknown };
      if (!Array.isArray(b.pages)) throw new Error("bad");
      const size = ([4, 9, 12] as const).includes(b.size as 4) ? (b.size as 4 | 9 | 12) : 9;
      const pages = (b.pages as unknown[][]).map((p) =>
        Array.from({ length: size }, (_, i) => {
          const s = p[i] as Slot | string | null;
          if (!s) return null;
          if (typeof s === "string") return { id: s };
          return typeof s.id === "string" ? { id: s.id, ...(s.v ? { v: s.v } : {}) } : null;
        }),
      );
      if (pages.length % 2) pages.push(Array(size).fill(null));
      const fresh: Binder = { ...newBinder(bs.binders.length + 1), ...b, size, pages, id: uid(), customCards: b.customCards ?? [] } as Binder;
      bs.add(fresh);
      notify(`Imported “${fresh.title}”.`);
    } catch {
      notify("That file isn't a folio binder export.");
    }
  };

  // ----- drag a pocket card back to the library to take it out -----
  const libDropProps = {
    onDragOver: (e: DragEvent) => {
      if (!e.dataTransfer.types.includes(POCKET_MIME)) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = "move";
      setLibraryDrop(true);
    },
    onDragLeave: (e: DragEvent) => {
      if (!(e.currentTarget as HTMLElement).contains(e.relatedTarget as Node)) setLibraryDrop(false);
    },
    onDrop: (e: DragEvent) => {
      setLibraryDrop(false);
      const raw = e.dataTransfer.getData(POCKET_MIME);
      if (!raw) return;
      e.preventDefault();
      const from = JSON.parse(raw) as Spot;
      remove(from);
    },
  };

  const selectedCard = selected ? resolve(selected) : undefined;
  const movingCard = moving ? resolve(binder.pages[moving.page]?.[moving.slot]?.id ?? "") : undefined;
  const { cols, rows } = gridFor(binder.size);
  const statusLabel =
    netBlocked
      ? "Offline"
      : api.state === "live" || api.state === "idle"
      ? "Live prices"
      : api.state === "loading"
        ? "Updating prices"
        : api.state === "backup"
          ? "Backup prices"
          : "Prices offline";

  return (
    <div className={`app ${preview ? "preview-mode" : ""} ${recording ? "recording" : ""}`} style={{ "--binder-color": binder.color } as CSSProperties}>
      <header className="app-header">
        <a href="#" className="brand" aria-label="folio home" onClick={(e) => e.preventDefault()}>
          <span className="brand-icon">
            <Icon name="book" size={22} />
          </span>
          folio<span className="brand-period">.</span>
        </a>
        <span className="header-divider" />
        <div className="menu-wrap">
          <button className="binder-switch" onClick={() => setMenu(menu === "binders" ? "" : "binders")} aria-expanded={menu === "binders"}>
            <span className="dot" style={{ background: binder.color }} />
            {binder.title || "Untitled binder"}
            <Icon name="chevron" size={13} className="rot90" />
          </button>
          {menu === "binders" && (
            <div className="menu" role="menu">
              <span className="menu-label">My binders</span>
              {bs.binders.map((b) => {
                const v = binderValue(b, resolve);
                return (
                  <button
                    key={b.id}
                    role="menuitem"
                    className={b.id === binder.id ? "current" : ""}
                    onClick={() => {
                      bs.select(b.id);
                      setMenu("");
                    }}
                  >
                    <span className="dot" style={{ background: b.color }} />
                    <span className="mi-name">{b.title || "Untitled binder"}</span>
                    <span className="mi-meta">
                      {v.cards} cards{v.total ? ` · ${fmtUsd(v.total, true)}` : ""}
                    </span>
                  </button>
                );
              })}
              <hr />
              <button
                role="menuitem"
                onClick={() => {
                  bs.add(newBinder(bs.binders.length + 1));
                  setMenu("");
                  setTab("Details");
                  notify("New binder ready. Give it a name in Details.");
                }}
              >
                <Icon name="plus" size={15} /> New binder
              </button>
              <button
                role="menuitem"
                onClick={() => {
                  bs.add({ ...binder, id: uid(), title: `${binder.title} copy`, created: Date.now() });
                  setMenu("");
                }}
              >
                <Icon name="copy" size={15} /> Duplicate this binder
              </button>
            </div>
          )}
        </div>
        <div className="header-right">
          <button className={`api-pill ${netBlocked ? "offline" : api.state}`} title={`${api.detail ?? ""} · click to check the connection`} onClick={() => setDiag(true)}>
            <span className="pulse" />
            {statusLabel}
          </button>
          <button
            className="icon-button"
            aria-label={muted ? "Turn sounds on" : "Turn sounds off"}
            title={muted ? "Sounds off" : "Sounds on"}
            onClick={() => {
              setMuted(!muted);
              setMutedState(!muted);
            }}
          >
            <Icon name={muted ? "mute" : "sound"} size={16} />
          </button>
          <div className="menu-wrap">
            <button className="icon-button" aria-label="Settings" onClick={() => setMenu(menu === "settings" ? "" : "settings")}>
              <Icon name="settings" size={16} />
            </button>
            {menu === "settings" && (
              <Settings
                onClose={() => setMenu("")}
                notify={notify}
                onCheck={() => {
                  setMenu("");
                  setDiag(true);
                }}
              />
            )}
          </div>
          <div className="avatar" title={binder.owner || "Collector"}>
            {(binder.owner || "Collector")
              .split(/\s+/)
              .map((w) => w[0])
              .join("")
              .slice(0, 2)
              .toUpperCase()}
          </div>
        </div>
      </header>

      {netBlocked && (
        <div className="net-banner" role="alert">
          <Icon name="info" size={18} />
          <p>
            <b>Card pictures aren't loading.</b> Run the connection check to see which card services this browser can reach, then copy
            the results.
          </p>
          <button className="button primary" onClick={() => setDiag(true)}>
            Check connection
          </button>
          <button
            className="button"
            onClick={() => {
              retryOffline();
              retryNetwork();
              requestPrices([...inBinder.keys()].map(resolve).filter(Boolean) as Card[], { force: true, urgent: true });
            }}
          >
            <Icon name="refresh" size={14} /> Try again
          </button>
        </div>
      )}

      <main className="studio">
        {!preview && (
          <div className={`library-drop ${libraryDrop ? "hot" : ""} ${dragging === "pocket" ? "armed" : ""}`} {...libDropProps}>
            <Library
              db={db}
              query={query}
              setQuery={setQuery}
              inBinder={inBinder}
              selected={selected}
              onSelect={onLibSelect}
              onAddMany={addMany}
              onDetails={onLibDetails}
              onDragCard={onLibDrag}
              customCards={customCards}
              popular={popular}
              onUploadPhotos={uploadPhotos}
              searchRef={searchRef}
            />
            {dragging === "pocket" && (
              <div className="remove-zone">
                <Icon name="trash" size={20} />
                Drop here to take the card out
              </div>
            )}
          </div>
        )}

        <section className="binder-workspace" aria-label="Binder">
          <div className="mat-head">
            <div className="mat-title">
              <h1>{binder.title || "Untitled binder"}</h1>
              <p>
                {binder.description || "A binder in progress."} <span className="mat-meta">· {cols}×{rows} pockets, {binder.pages.length} pages</span>
              </p>
            </div>
            <button className="value-sticker" onClick={() => setTab("Value")} title="See the value breakdown">
              <strong>{value.cards > 0 && value.priced === 0 ? "$ —" : fmtUsd(value.total)}</strong>
              <small>
                {value.cards} cards
                {value.loading > 0
                  ? ` · ${value.loading} pricing…`
                  : value.offline > 0 && value.priced === 0
                    ? " · prices offline"
                    : value.priced < value.cards
                      ? ` · ${value.priced} priced`
                      : ""}
              </small>
            </button>
          </div>
          <div className="canvas-toolbar">
            <div className="tabs-mini" role="group" aria-label="View">
              <button className={spread >= 0 ? "on" : ""} onClick={() => spread < 0 && book.current?.flipTo(0)}>
                Pages
              </button>
              <button className={spread < 0 ? "on" : ""} onClick={() => book.current?.flipTo(-1)}>
                Cover
              </button>
            </div>
            <div className="tabs-mini" role="group" aria-label="Lens">
              <span className="tabs-label">Lens</span>
              {(
                [
                  ["none", "Off"],
                  ["value", "Value"],
                  ["risk", "Risk"],
                ] as const
              ).map(([k, l]) => (
                <button key={k} className={lens === k ? "on" : ""} aria-pressed={lens === k} onClick={() => setLens(k)}>
                  {l}
                  {k === "risk" && safety.atRisk.some((a) => a.usd >= 5 && a.risk.level >= 2) && <i className="alert-dot" />}
                </button>
              ))}
            </div>
            <span className="tool-spacer" />
            <button className="tool-button" onClick={() => setFlipVideo(true)} title="Film a flip-through of this binder">
              <span className="rec-dot" /> Flip video
            </button>
            {!preview && (
              <>
                <button className="icon-button" title="Undo (⌘Z)" aria-label="Undo" disabled={!bs.canUndo} onClick={bs.undo}>
                  <Icon name="undo" size={16} />
                </button>
                <button className="icon-button" title="Redo (⇧⌘Z)" aria-label="Redo" disabled={!bs.canRedo} onClick={bs.redo}>
                  <Icon name="redo" size={16} />
                </button>
              </>
            )}
            <button
              className={`tool-button ${preview ? "on" : ""}`}
              onClick={() => {
                setPreview(!preview);
                setSelected(null);
                setMoving(null);
              }}
            >
              <Icon name="eye" size={15} /> {preview ? "Edit" : "Preview"}
            </button>
          </div>

          <div className="canvas">
            <BinderBook
              apiRef={book}
              binder={binder}
              resolve={resolve}
              spread={spread}
              onSpread={setSpread}
              preview={preview}
              selected={selected}
              moving={moving}
              dragging={dragging !== null}
              lastPlaced={lastPlaced}
              onPlace={place}
              onPick={onPick}
              onRemove={remove}
              onDetails={onPocketDetails}
              onPocketDrag={onPocketDrag}
              onHint={notify}
              lens={lens}
              risk={safety.pocketRisk}
            />
          </div>

          <div className="page-controls">
            <button className="icon-button previous" aria-label="Previous pages" disabled={spread < 0} onClick={() => book.current?.prev()}>
              <Icon name="chevron" size={16} />
            </button>
            <span className="page-indicator">
              {spread < 0 ? (
                "Front cover"
              ) : (
                <>
                  Pages{" "}
                  <b>
                    {spread * 2 + 1}–{spread * 2 + 2}
                  </b>{" "}
                  of {binder.pages.length}
                </>
              )}
            </span>
            <button className="icon-button" aria-label="Next pages" disabled={spread >= lastSpread} onClick={() => book.current?.next()}>
              <Icon name="chevron" size={16} />
            </button>
            <div className="page-dots" role="group" aria-label="Jump to spread">
              {Array.from({ length: lastSpread + 1 }, (_, i) => {
                const filled = binder.pages[i * 2].some(Boolean) || binder.pages[i * 2 + 1]?.some(Boolean);
                return (
                  <button
                    key={i}
                    className={`${i === spread ? "on" : ""} ${filled ? "filled" : ""}`}
                    aria-label={`Pages ${i * 2 + 1}–${i * 2 + 2}`}
                    onClick={() => book.current?.flipTo(i)}
                  />
                );
              })}
            </div>
            {!preview && (
              <button className="add-page" onClick={addPages}>
                <Icon name="plus" size={14} />
                Add pages
              </button>
            )}
          </div>

          {!preview && (
            <div className={`canvas-tip ${selectedCard || movingCard ? "has-selection" : ""}`}>
              <Icon name={selectedCard || movingCard ? "hand" : "drag"} size={16} />
              <span>
                {selectedCard
                  ? `${selectedCard.name} is in your hand. Click any pocket to slide it in.`
                  : movingCard
                    ? `Moving ${movingCard.name}. Click another pocket to swap, or drag it to the library to take it out.`
                    : "Drag cards into pockets. Grab a page edge to turn it, or use ← →. Hover any card for its value."}
              </span>
              {(selectedCard || movingCard) && (
                <button
                  aria-label="Put the card down"
                  onClick={() => {
                    setSelected(null);
                    setMoving(null);
                  }}
                >
                  <Icon name="close" size={14} />
                </button>
              )}
            </div>
          )}
          <div className="workspace-footer">
            <span>
              <span className="green-dot" />
              {value.cards} cards in this binder
            </span>
            <span>{binder.pages.length * binder.size - value.cards} empty pockets</span>
          </div>
        </section>

        {!preview && (
          <Sidebar
            binder={binder}
            value={value}
            safety={safety}
            onShowRisk={() => setLens("risk")}
            onMakeSafer={() => {
              const res = makeSafer(binder, resolve);
              if (!res) return notify("Nothing to move: every safer pocket already holds a more valuable card. Add a page to make room.");
              bs.setPages(res.pages);
              setLens("risk");
              notify(`Moved ${res.moved} card${res.moved === 1 ? "" : "s"} (${fmtUsd(res.movedValue)}) into safer pockets. Undo with ⌘Z.`);
            }}
            tab={tab}
            setTab={setTab}
            onPatch={bs.patch}
            onSize={changeSize}
            onCoverUpload={uploadCover}
            onJump={(s) => book.current?.flipTo(s)}
            onRefresh={() => {
              requestPrices([...inBinder.keys()].map(resolve).filter(Boolean) as Card[], { force: true, urgent: true });
              notify("Fetching the latest market prices…");
            }}
            onDetails={(card, page, slot) => setDetails({ card, at: { page, slot } })}
            onExport={exportBinder}
            onImport={importBinder}
            onDelete={() => {
              bs.remove(binder.id);
              notify("Binder deleted.");
            }}
            showCover={() => book.current?.flipTo(-1)}
          />
        )}
      </main>

      <footer>
        <span>
          folio. <span>A home for your collection.</span>
        </span>
        <span>
          {db.cards.length.toLocaleString()} cards from {db.sets.length} sets <i /> Card data: Pokémon TCG API <i /> Prices: TCGplayer & Cardmarket
        </span>
      </footer>

      <HoverCard />
      {details && (
        <DetailsDrawer
          db={db}
          card={details.card}
          variant={details.at ? binder.pages[details.at.page]?.[details.at.slot]?.v : undefined}
          inBinder={inBinder.has(details.card.id)}
          onVariant={
            details.at
              ? (v) => {
                  const at = details.at!;
                  const pages = clonePages();
                  const s = pages[at.page][at.slot];
                  if (s) pages[at.page][at.slot] = { ...s, v };
                  bs.setPages(pages);
                }
              : undefined
          }
          onAdd={() => {
            addMany([details.card], true);
            setDetails(null);
          }}
          onFindPrintings={() => {
            setQuery({ ...emptyQuery, text: details.card.name, sort: "newest" });
            setDetails(null);
          }}
          onClose={() => setDetails(null)}
        />
      )}
      {toast && (
        <div className="toast" role="status">
          <Icon name="check" size={17} />
          {toast}
        </div>
      )}
      {menu && <div className="menu-scrim" onClick={() => setMenu("")} />}
      {diag && <Diagnostics onClose={() => setDiag(false)} />}
      {flipVideo && (
        <FlipVideo
          title={binder.title}
          spreads={lastSpread + 1}
          stage={() => book.current?.stage() ?? null}
          onRecording={(on) => {
            setRecording(on);
            if (on) {
              setSelected(null);
              setMoving(null);
              unhoverCard();
            }
          }}
          prepare={(cover) => setSpread(cover ? -1 : 0)}
          run={async ({ cover, spreads, pace }) => {
            const api = book.current;
            if (!api) return;
            const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
            const settle = async () => {
              await wait(60);
              while (api.busy()) await wait(40);
            };
            await wait(900 * pace);
            if (cover) {
              api.flipTo(0);
              await settle();
              await wait(1100 * pace);
            }
            for (let s = 1; s < Math.min(spreads, lastSpread + 1); s++) {
              api.next();
              await settle();
              await wait(1000 * pace);
            }
          }}
          onClose={() => setFlipVideo(false)}
        />
      )}
    </div>
  );
}

function Settings({ onClose, notify, onCheck }: { onClose: () => void; notify: (m: string) => void; onCheck: () => void }) {
  const [key, setKey] = useState(getApiKey());
  return (
    <div className="menu settings" role="dialog" aria-label="Settings">
      <span className="menu-label">Live prices</span>
      <label className="settings-field">
        pokemontcg.io API key <span className="muted">(optional)</span>
        <input value={key} onChange={(e) => setKey(e.target.value)} placeholder="Paste a free key for higher limits" spellCheck={false} />
      </label>
      <p className="field-hint">
        Prices come from TCGdex, which needs no key. If you have a pokemontcg.io key, folio uses it first and fills any gaps from
        TCGdex.
      </p>
      <div className="settings-actions">
        <button
          className="button primary"
          onClick={() => {
            setApiKey(key.trim());
            notify(key.trim() ? "API key saved in this browser." : "API key removed.");
            onClose();
          }}
        >
          Save
        </button>
        <button
          className="button"
          onClick={() => {
            clearPriceCache();
            notify("Price cache cleared. Fresh prices load as you browse.");
            onClose();
          }}
        >
          <Icon name="refresh" size={14} /> Clear price cache
        </button>
        <button className="button" onClick={onCheck}>
          <Icon name="info" size={14} /> Check connection
        </button>
      </div>
    </div>
  );
}
