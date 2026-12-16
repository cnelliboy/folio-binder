// Binders: multiple binders, saved in this browser, with undo/redo for card moves.
import { useCallback, useEffect, useMemo, useReducer } from "react";

export type Slot = { id: string; v?: string } | null;
export type PageStyle = "sage" | "black" | "clear";
export type CustomCard = { id: string; name: string; image: string };
export type Binder = {
  id: string;
  title: string;
  description: string;
  owner?: string;
  color: string;
  theme: number;
  coverArt?: string;
  /** strap and stitching color on the cover; unset means a darker shade of `color` */
  accent?: string;
  pageStyle: PageStyle;
  size: 4 | 9 | 12;
  pages: Slot[][];
  customCards: CustomCard[];
  created: number;
  updated: number;
};

export type State = {
  binders: Binder[];
  activeId: string;
  past: Slot[][][];
  future: Slot[][][];
};

const KEY = "folio.binders.v2";
const LOOK_KEY = "folio.look.v3";
const BACKUP_KEY = "folio.binders.backup";
export const uid = () => Math.random().toString(36).slice(2, 10);
export const blankPages = (size: number, count = 2): Slot[][] =>
  Array.from({ length: count }, () => Array<Slot>(size).fill(null));

const s = (id: string, v?: string): Slot => ({ id, ...(v ? { v } : {}) });

export function sampleBinder(): Binder {
  const pages = blankPages(9, 4);
  ["swsh12pt5gg-GG01", "swsh12pt5gg-GG02", "swsh12pt5gg-GG35", "swsh12pt5gg-GG38"].forEach((id, i) => {
    pages[0][[0, 1, 2, 5][i]] = s(id);
  });
  ["swsh12pt5gg-GG05", "swsh12pt5gg-GG06", "sv6-211", "sv3pt5-166", "swsh7-205"].forEach((id, i) => {
    pages[1][i] = s(id);
  });
  ["sv3pt5-1", "sv3pt5-2", "sv3pt5-3"].forEach((id, i) => {
    pages[2][i] = s(id);
  });
  return {
    id: uid(),
    title: "Into the green",
    description: "A little collection of my favorite full arts.",
    owner: "Chase Nelson",
    color: "#161618",
    theme: 0,
    pageStyle: "black",
    size: 9,
    pages,
    customCards: [],
    created: Date.now(),
    updated: Date.now(),
  };
}

export function newBinder(n: number): Binder {
  const colors = ["#161618", "#1d2944", "#b3242c", "#21402f", "#3a3b3e"];
  return {
    id: uid(),
    title: `Binder ${n}`,
    description: "",
    color: colors[n % colors.length],
    theme: n % 4,
    pageStyle: "black",
    size: 9,
    pages: blankPages(9, 4),
    customCards: [],
    created: Date.now(),
    updated: Date.now(),
  };
}

const SIZES = [4, 9, 12] as const;
const STYLES: PageStyle[] = ["sage", "black", "clear"];
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const str = (v: unknown, fallback: string) => (typeof v === "string" ? v : fallback);
const finite = (v: unknown, fallback: number) => (typeof v === "number" && Number.isFinite(v) ? v : fallback);
const isDataImage = (v: unknown): v is string => typeof v === "string" && /^data:image\/[a-z+.-]+;base64,/i.test(v);

function toSlot(v: unknown): Slot {
  if (typeof v === "string") return v ? { id: v } : null;
  if (isObj(v) && typeof v.id === "string" && v.id) return s(v.id, typeof v.v === "string" ? v.v : undefined);
  return null;
}

/**
 * Turn untrusted binder data (an imported file, or an older save) into a binder the app can
 * always render. Fields of the wrong type fall back to `base`; pages are fitted to the pocket size.
 * Returns null when there are no pages at all, since then it isn't a binder.
 */
export function sanitizeBinder(raw: unknown, base: Binder): Binder | null {
  if (!isObj(raw) || !Array.isArray(raw.pages)) return null;
  const size = SIZES.includes(raw.size as 4) ? (raw.size as Binder["size"]) : 9;
  const pages = raw.pages.map((p) => Array.from({ length: size }, (_, i) => (Array.isArray(p) ? toSlot(p[i]) : null)));
  while (pages.length < 2 || pages.length % 2) pages.push(Array<Slot>(size).fill(null));
  const customCards = Array.isArray(raw.customCards)
    ? raw.customCards.filter(
        (c): c is CustomCard => isObj(c) && typeof c.id === "string" && typeof c.name === "string" && isDataImage(c.image),
      ).map(({ id, name, image }) => ({ id, name, image }))
    : [];
  const out: Binder = {
    id: str(raw.id, base.id) || base.id,
    title: str(raw.title, base.title),
    description: str(raw.description, base.description),
    color: typeof raw.color === "string" && /^#[0-9a-f]{3,8}$/i.test(raw.color) ? raw.color : base.color,
    theme: finite(raw.theme, base.theme),
    pageStyle: STYLES.includes(raw.pageStyle as PageStyle) ? (raw.pageStyle as PageStyle) : base.pageStyle,
    size,
    pages,
    customCards,
    created: finite(raw.created, base.created),
    updated: finite(raw.updated, base.updated),
  };
  const owner = typeof raw.owner === "string" ? raw.owner : base.owner;
  if (owner !== undefined) out.owner = owner;
  if (isDataImage(raw.coverArt)) out.coverArt = raw.coverArt;
  if (typeof raw.accent === "string" && /^#[0-9a-f]{3,8}$/i.test(raw.accent)) out.accent = raw.accent;
  return out;
}

/** A safe download name for a binder export. */
export function binderFileName(title: string): string {
  const slug = title
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/g, "");
  return `${slug || "my-binder"}.folio.json`;
}

export function load(): State {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as { binders?: unknown; activeId?: unknown };
      // the old green sample binder moves to the new black look once
      const restyle = !localStorage.getItem(LOOK_KEY);
      const binders = (Array.isArray(parsed.binders) ? parsed.binders : []).flatMap((b) => {
        const out = sanitizeBinder(b, newBinder(1));
        if (!out) return [];
        if (restyle && out.color === "#294d43" && out.pageStyle === "sage") Object.assign(out, { color: "#121214", pageStyle: "black" });
        return [out];
      });
      if (binders.length) {
        localStorage.setItem(LOOK_KEY, "1");
        const activeId = binders.find((b) => b.id === parsed.activeId)?.id ?? binders[0].id;
        return { binders, activeId, past: [], future: [] };
      }
    }
  } catch {
    /* fall through to the sample */
  }
  // The sample binder is saved over this moments from now, so keep what couldn't be read
  // somewhere it can still be recovered from (folio.binders.backup in this browser's storage).
  if (raw) {
    try {
      localStorage.setItem(BACKUP_KEY, raw);
    } catch {
      /* storage full or blocked */
    }
  }
  const b = sampleBinder();
  return { binders: [b], activeId: b.id, past: [], future: [] };
}

export type Action =
  | { type: "pages"; pages: Slot[][]; record?: boolean }
  | { type: "patch"; patch: Partial<Binder> }
  | { type: "undo" }
  | { type: "redo" }
  | { type: "select"; id: string }
  | { type: "add"; binder: Binder }
  | { type: "remove"; id: string };

export function reducer(st: State, a: Action): State {
  const active = st.binders.find((b) => b.id === st.activeId)!;
  const replace = (b: Binder) => st.binders.map((x) => (x.id === b.id ? b : x));
  switch (a.type) {
    case "pages": {
      const next = { ...active, pages: a.pages, updated: Date.now() };
      return {
        ...st,
        binders: replace(next),
        past: a.record === false ? st.past : [...st.past.slice(-49), active.pages],
        future: a.record === false ? st.future : [],
      };
    }
    case "patch": {
      const binders = replace({ ...active, ...a.patch, updated: Date.now() });
      // a re-flow changes the page shape, so older undo steps no longer fit
      return "pages" in a.patch ? { ...st, binders, past: [], future: [] } : { ...st, binders };
    }
    case "undo": {
      const prev = st.past[st.past.length - 1];
      if (!prev) return st;
      return {
        ...st,
        binders: replace({ ...active, pages: prev, updated: Date.now() }),
        past: st.past.slice(0, -1),
        future: [active.pages, ...st.future],
      };
    }
    case "redo": {
      const nxt = st.future[0];
      if (!nxt) return st;
      return { ...st, binders: replace({ ...active, pages: nxt, updated: Date.now() }), past: [...st.past, active.pages], future: st.future.slice(1) };
    }
    case "select":
      return { ...st, activeId: a.id, past: [], future: [] };
    case "add":
      return { ...st, binders: [...st.binders, a.binder], activeId: a.binder.id, past: [], future: [] };
    case "remove": {
      const rest = st.binders.filter((b) => b.id !== a.id);
      if (!rest.length) {
        const b = newBinder(1);
        return { binders: [b], activeId: b.id, past: [], future: [] };
      }
      // closing a different binder leaves the open one's undo history alone
      if (st.activeId !== a.id) return { ...st, binders: rest };
      return { ...st, binders: rest, activeId: rest[0].id, past: [], future: [] };
    }
  }
}

export function useBinders() {
  const [st, dispatch] = useReducer(reducer, undefined, load);
  const binder = useMemo(() => st.binders.find((b) => b.id === st.activeId)!, [st]);

  useEffect(() => {
    const t = setTimeout(() => {
      try {
        localStorage.setItem(KEY, JSON.stringify({ binders: st.binders, activeId: st.activeId }));
      } catch {
        /* storage full or blocked: binder still works for this session */
      }
    }, 400);
    return () => clearTimeout(t);
  }, [st.binders, st.activeId]);

  return {
    binders: st.binders,
    binder,
    canUndo: st.past.length > 0,
    canRedo: st.future.length > 0,
    setPages: useCallback((pages: Slot[][], record = true) => dispatch({ type: "pages", pages, record }), []),
    patch: useCallback((patch: Partial<Binder>) => dispatch({ type: "patch", patch }), []),
    undo: useCallback(() => dispatch({ type: "undo" }), []),
    redo: useCallback(() => dispatch({ type: "redo" }), []),
    select: useCallback((id: string) => dispatch({ type: "select", id }), []),
    add: useCallback((binder: Binder) => dispatch({ type: "add", binder }), []),
    remove: useCallback((id: string) => dispatch({ type: "remove", id }), []),
  };
}

/** Re-flow every placed card into pages of a new pocket size, keeping order. */
export function reflow(pages: Slot[][], size: number): Slot[][] {
  const placed = pages.flat().filter(Boolean) as Slot[];
  const needed = Math.ceil(placed.length / size);
  const count = Math.max(4, needed + (needed % 2));
  return Array.from({ length: count }, (_, p) => Array.from({ length: size }, (_, i) => placed[p * size + i] ?? null));
}

/** Downscale an uploaded image so it fits comfortably in localStorage. */
export function shrinkImage(file: File, max: number, quality = 0.85): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Could not read that file"));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("That file is not an image we can open"));
      img.onload = () => {
        const scale = Math.min(1, max / Math.max(img.width, img.height));
        const c = document.createElement("canvas");
        c.width = Math.round(img.width * scale);
        c.height = Math.round(img.height * scale);
        c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
        resolve(c.toDataURL("image/jpeg", quality));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}
