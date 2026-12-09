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
  pageStyle: PageStyle;
  size: 4 | 9 | 12;
  pages: Slot[][];
  customCards: CustomCard[];
  created: number;
  updated: number;
};

type State = {
  binders: Binder[];
  activeId: string;
  past: Slot[][][];
  future: Slot[][][];
};

const KEY = "folio.binders.v2";
const LOOK_KEY = "folio.look.v3";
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
    color: "#121214",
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
  const colors = ["#2b2140", "#1c2336", "#1f2c25", "#3b1c24", "#121214"];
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

function load(): State {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as { binders: Binder[]; activeId: string };
      if (parsed.binders?.length) {
        // the old green sample binder moves to the new black look once
        const restyle = !localStorage.getItem(LOOK_KEY);
        const binders = parsed.binders.map((b) => {
          const out = { ...sampleBinder(), ...b, customCards: b.customCards ?? [] };
          if (restyle && b.color === "#294d43" && b.pageStyle === "sage") Object.assign(out, { color: "#121214", pageStyle: "black" });
          return out;
        });
        localStorage.setItem(LOOK_KEY, "1");
        const activeId = binders.some((b) => b.id === parsed.activeId) ? parsed.activeId : binders[0].id;
        return { binders, activeId, past: [], future: [] };
      }
    }
  } catch {
    /* fall through to the sample */
  }
  const b = sampleBinder();
  return { binders: [b], activeId: b.id, past: [], future: [] };
}

type Action =
  | { type: "pages"; pages: Slot[][]; record?: boolean }
  | { type: "patch"; patch: Partial<Binder> }
  | { type: "undo" }
  | { type: "redo" }
  | { type: "select"; id: string }
  | { type: "add"; binder: Binder }
  | { type: "remove"; id: string };

function reducer(st: State, a: Action): State {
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
        binders: replace({ ...active, pages: prev }),
        past: st.past.slice(0, -1),
        future: [active.pages, ...st.future],
      };
    }
    case "redo": {
      const nxt = st.future[0];
      if (!nxt) return st;
      return { ...st, binders: replace({ ...active, pages: nxt }), past: [...st.past, active.pages], future: st.future.slice(1) };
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
      return { ...st, binders: rest, activeId: st.activeId === a.id ? rest[0].id : st.activeId, past: [], future: [] };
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
