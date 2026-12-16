import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  blankPages,
  binderFileName,
  load,
  newBinder,
  reducer,
  reflow,
  sampleBinder,
  sanitizeBinder,
  useBinders,
  type Binder,
  type Slot,
} from "./store";

const KEY = "folio.binders.v2";
const card = (id: string, v?: string): Slot => ({ id, ...(v ? { v } : {}) });

function stateWith(...binders: Binder[]) {
  return { binders, activeId: binders[0].id, past: [] as Slot[][][], future: [] as Slot[][][] };
}

describe("blankPages", () => {
  it("makes empty pages of the right size", () => {
    const pages = blankPages(4, 3);
    expect(pages).toHaveLength(3);
    pages.forEach((p) => expect(p).toEqual([null, null, null, null]));
  });
  it("does not share one array between pages", () => {
    const pages = blankPages(9);
    pages[0][0] = card("a");
    expect(pages[1][0]).toBeNull();
  });
});

describe("reflow", () => {
  it("keeps every card in order when moving to a bigger page", () => {
    const pages = blankPages(4, 4);
    pages[0][3] = card("a");
    pages[1][0] = card("b", "holofoil");
    pages[3][2] = card("c");
    const out = reflow(pages, 9);
    expect(out.flat().filter(Boolean)).toEqual([card("a"), card("b", "holofoil"), card("c")]);
    expect(out[0].slice(0, 3)).toEqual([card("a"), card("b", "holofoil"), card("c")]);
    out.forEach((p) => expect(p).toHaveLength(9));
  });
  it("always gives at least 4 pages", () => {
    expect(reflow(blankPages(9, 2), 12)).toHaveLength(4);
  });
  it("adds pages in pairs so spreads stay whole", () => {
    const many = Array.from({ length: 50 }, (_, i) => card(`c${i}`));
    const out = reflow([many], 9); // 50 cards / 9 = 6 pages
    expect(out).toHaveLength(6);
    const more = reflow([[...many, card("x"), card("y"), card("z"), card("w"), card("v")]], 9); // 55 → 7 → 8
    expect(more).toHaveLength(8);
    expect(more.flat().filter(Boolean)).toHaveLength(55);
  });
});

describe("reducer", () => {
  it("records card moves so they can be undone and redone", () => {
    const b = newBinder(1);
    let st = stateWith(b);
    const moved = blankPages(9, 4);
    moved[0][0] = card("x");
    st = reducer(st, { type: "pages", pages: moved });
    expect(st.past).toHaveLength(1);
    st = reducer(st, { type: "undo" });
    expect(st.binders[0].pages[0][0]).toBeNull();
    expect(st.future).toHaveLength(1);
    st = reducer(st, { type: "redo" });
    expect(st.binders[0].pages[0][0]).toEqual(card("x"));
    expect(st.past).toHaveLength(1);
    expect(st.future).toHaveLength(0);
  });

  it("undo and redo with nothing to do change nothing", () => {
    const st = stateWith(newBinder(1));
    expect(reducer(st, { type: "undo" })).toBe(st);
    expect(reducer(st, { type: "redo" })).toBe(st);
  });

  it("keeps at most 50 undo steps", () => {
    let st = stateWith(newBinder(1));
    for (let i = 0; i < 60; i++) st = reducer(st, { type: "pages", pages: blankPages(9, 4) });
    expect(st.past).toHaveLength(50);
  });

  it("a new move clears the redo list", () => {
    let st = stateWith(newBinder(1));
    st = reducer(st, { type: "pages", pages: blankPages(9, 4) });
    st = reducer(st, { type: "undo" });
    st = reducer(st, { type: "pages", pages: blankPages(9, 4) });
    expect(st.future).toEqual([]);
  });

  it("unrecorded page changes leave history alone", () => {
    let st = stateWith(newBinder(1));
    st = reducer(st, { type: "pages", pages: blankPages(9, 4) });
    st = reducer(st, { type: "pages", pages: blankPages(9, 4), record: false });
    expect(st.past).toHaveLength(1);
  });

  it("undo marks the binder as updated", () => {
    vi.useFakeTimers();
    vi.setSystemTime(1000);
    let st = stateWith(newBinder(1));
    st = reducer(st, { type: "pages", pages: blankPages(9, 4) });
    vi.setSystemTime(5000);
    st = reducer(st, { type: "undo" });
    expect(st.binders[0].updated).toBe(5000);
    vi.useRealTimers();
  });

  it("a patch that re-flows pages clears history, other patches keep it", () => {
    let st = stateWith(newBinder(1));
    st = reducer(st, { type: "pages", pages: blankPages(9, 4) });
    st = reducer(st, { type: "patch", patch: { title: "Grails" } });
    expect(st.past).toHaveLength(1);
    expect(st.binders[0].title).toBe("Grails");
    st = reducer(st, { type: "patch", patch: { size: 4, pages: blankPages(4, 4) } });
    expect(st.past).toHaveLength(0);
  });

  it("adding a binder selects it", () => {
    const a = newBinder(1);
    const b = newBinder(2);
    const st = reducer(stateWith(a), { type: "add", binder: b });
    expect(st.activeId).toBe(b.id);
    expect(st.binders).toHaveLength(2);
  });

  it("removing the open binder opens the first one left", () => {
    const [a, b, c] = [newBinder(1), newBinder(2), newBinder(3)];
    const st = reducer({ ...stateWith(a, b, c), activeId: b.id }, { type: "remove", id: b.id });
    expect(st.binders.map((x) => x.id)).toEqual([a.id, c.id]);
    expect(st.activeId).toBe(a.id);
  });

  it("removing another binder keeps the open binder's undo history", () => {
    const [a, b] = [newBinder(1), newBinder(2)];
    let st = stateWith(a, b);
    st = reducer(st, { type: "pages", pages: blankPages(9, 4) });
    st = reducer(st, { type: "remove", id: b.id });
    expect(st.activeId).toBe(a.id);
    expect(st.past).toHaveLength(1);
  });

  it("removing the last binder leaves a fresh empty one", () => {
    const a = newBinder(1);
    const st = reducer(stateWith(a), { type: "remove", id: a.id });
    expect(st.binders).toHaveLength(1);
    expect(st.binders[0].id).not.toBe(a.id);
    expect(st.activeId).toBe(st.binders[0].id);
  });
});

describe("sanitizeBinder", () => {
  const base = () => newBinder(1);

  it("keeps a well-formed binder as it is", () => {
    const b = sampleBinder();
    expect(sanitizeBinder(b, base())).toEqual(b);
  });

  it("rejects data with no pages", () => {
    expect(sanitizeBinder({ title: "x" }, base())).toBeNull();
    expect(sanitizeBinder(null, base())).toBeNull();
    expect(sanitizeBinder("hello", base())).toBeNull();
  });

  it("accepts bare id strings as slots and drops junk", () => {
    const out = sanitizeBinder({ size: 4, pages: [["base1-4", null, { id: 7 }, { id: "a", v: "holofoil", extra: 1 }]] }, base())!;
    expect(out.pages[0]).toEqual([card("base1-4"), null, null, card("a", "holofoil")]);
  });

  it("fits every page to the pocket size", () => {
    const out = sanitizeBinder({ size: 4, pages: [["a", "b", "c", "d", "e"], ["a"], "not a page"] }, base())!;
    out.pages.forEach((p) => expect(p).toHaveLength(4));
    expect(out.pages[1]).toEqual([card("a"), null, null, null]);
    expect(out.pages[2]).toEqual([null, null, null, null]);
  });

  it("falls back to 9 pockets for an unknown size", () => {
    expect(sanitizeBinder({ size: 7, pages: [[]] }, base())!.size).toBe(9);
  });

  it("always has an even number of pages, at least two", () => {
    expect(sanitizeBinder({ pages: [] }, base())!.pages).toHaveLength(2);
    expect(sanitizeBinder({ pages: [[], [], []] }, base())!.pages).toHaveLength(4);
  });

  it("ignores fields of the wrong type instead of crashing later", () => {
    const out = sanitizeBinder(
      { pages: [[]], title: 42, description: null, color: { r: 1 }, theme: "x", pageStyle: "neon", customCards: "nope", coverArt: 5 },
      base(),
    )!;
    const b = base();
    expect(out.title).toBe(b.title);
    expect(out.description).toBe(b.description);
    expect(out.color).toBe(b.color);
    expect(out.theme).toBe(b.theme);
    expect(out.pageStyle).toBe(b.pageStyle);
    expect(out.customCards).toEqual([]);
    expect(out.coverArt).toBeUndefined();
  });

  it("keeps only well-formed custom photos", () => {
    const out = sanitizeBinder(
      {
        pages: [[]],
        customCards: [{ id: "photo-1", name: "Mine", image: "data:image/jpeg;base64,AA" }, { id: 3 }, null, { id: "photo-2", name: "x", image: "javascript:alert(1)" }],
      },
      base(),
    )!;
    expect(out.customCards).toEqual([{ id: "photo-1", name: "Mine", image: "data:image/jpeg;base64,AA" }]);
  });

  it("only accepts uploaded cover art (data URLs)", () => {
    expect(sanitizeBinder({ pages: [[]], coverArt: "data:image/jpeg;base64,AA" }, base())!.coverArt).toBe("data:image/jpeg;base64,AA");
    expect(sanitizeBinder({ pages: [[]], coverArt: "https://evil.example/x.png" }, base())!.coverArt).toBeUndefined();
  });

  it("only accepts hex colors", () => {
    expect(sanitizeBinder({ pages: [[]], color: "#abcdef" }, base())!.color).toBe("#abcdef");
    expect(sanitizeBinder({ pages: [[]], color: "red;background:url(x)" }, base())!.color).toBe(base().color);
  });

  it("keeps a hex strap color and drops anything else", () => {
    expect(sanitizeBinder({ pages: [[]], accent: "#e4c23f" }, base())!.accent).toBe("#e4c23f");
    expect(sanitizeBinder({ pages: [[]], accent: "url(x)" }, base())!.accent).toBeUndefined();
    expect("accent" in sanitizeBinder({ pages: [[]] }, base())!).toBe(false);
  });
});

describe("load", () => {
  beforeEach(() => localStorage.clear());

  it("starts with the sample binder when nothing is saved", () => {
    const st = load();
    expect(st.binders).toHaveLength(1);
    expect(st.binders[0].title).toBe("Into the green");
    expect(st.activeId).toBe(st.binders[0].id);
  });

  it("starts with the sample binder when the save is corrupt", () => {
    localStorage.setItem(KEY, "{not json");
    expect(load().binders[0].title).toBe("Into the green");
  });

  it("keeps a save it can't read aside, since the sample binder is saved over it moments later", () => {
    localStorage.setItem(KEY, "{not json");
    load();
    expect(localStorage.getItem("folio.binders.backup")).toBe("{not json");
  });

  it("keeps a save with no usable binders aside too", () => {
    const raw = JSON.stringify({ binders: [{ title: "pages lost" }], activeId: "x" });
    localStorage.setItem(KEY, raw);
    load();
    expect(localStorage.getItem("folio.binders.backup")).toBe(raw);
  });

  it("doesn't make a backup when the save loads fine", () => {
    localStorage.setItem(KEY, JSON.stringify({ binders: [newBinder(1)], activeId: "" }));
    load();
    expect(localStorage.getItem("folio.binders.backup")).toBeNull();
  });

  it("restores saved binders and the open one", () => {
    const a = newBinder(1);
    const b = newBinder(2);
    localStorage.setItem(KEY, JSON.stringify({ binders: [a, b], activeId: b.id }));
    const st = load();
    expect(st.binders.map((x) => x.id)).toEqual([a.id, b.id]);
    expect(st.activeId).toBe(b.id);
  });

  it("opens the first binder when the saved open one is gone", () => {
    const a = newBinder(1);
    localStorage.setItem(KEY, JSON.stringify({ binders: [a], activeId: "missing" }));
    expect(load().activeId).toBe(a.id);
  });

  it("moves the old green sample binder to the black look once", () => {
    const old = { ...newBinder(1), color: "#294d43", pageStyle: "sage" };
    localStorage.setItem(KEY, JSON.stringify({ binders: [old], activeId: old.id }));
    expect(load().binders[0]).toMatchObject({ color: "#121214", pageStyle: "black" });
    // the collector may pick green again afterwards; it must stick
    localStorage.setItem(KEY, JSON.stringify({ binders: [old], activeId: old.id }));
    expect(load().binders[0]).toMatchObject({ color: "#294d43", pageStyle: "sage" });
  });

  it("repairs a damaged binder instead of crashing the app", () => {
    const good = newBinder(1);
    const broken = { ...newBinder(2), customCards: "oops", title: 5, pages: [[{ id: "a" }], [], []] };
    localStorage.setItem(KEY, JSON.stringify({ binders: [good, broken, { nonsense: true }], activeId: good.id }));
    const st = load();
    expect(st.binders).toHaveLength(2);
    const fixed = st.binders[1];
    expect(fixed.customCards).toEqual([]);
    expect(typeof fixed.title).toBe("string");
    expect(fixed.pages.length % 2).toBe(0);
    fixed.pages.forEach((p) => expect(p).toHaveLength(fixed.size));
  });
});

describe("useBinders", () => {
  afterEach(() => vi.useRealTimers());

  it("saves changes to this browser shortly after they happen", () => {
    vi.useFakeTimers();
    const { result } = renderHook(() => useBinders());
    act(() => result.current.patch({ title: "Saved title" }));
    expect(localStorage.getItem(KEY)).toBeNull();
    act(() => vi.advanceTimersByTime(450));
    const saved = JSON.parse(localStorage.getItem(KEY)!);
    expect(saved.binders[0].title).toBe("Saved title");
    expect(saved.activeId).toBe(result.current.binder.id);
  });

  it("exposes undo and redo availability", () => {
    const { result } = renderHook(() => useBinders());
    expect(result.current.canUndo).toBe(false);
    act(() => result.current.setPages(blankPages(9, 4)));
    expect(result.current.canUndo).toBe(true);
    act(() => result.current.undo());
    expect(result.current.canRedo).toBe(true);
  });

  it("keeps working when storage is full", () => {
    vi.useFakeTimers();
    const spy = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("full", "QuotaExceededError");
    });
    const { result } = renderHook(() => useBinders());
    act(() => result.current.patch({ title: "Still here" }));
    expect(() => act(() => vi.advanceTimersByTime(450))).not.toThrow();
    expect(result.current.binder.title).toBe("Still here");
    spy.mockRestore();
  });
});

describe("binderFileName", () => {
  it("turns the title into a tidy file name", () => {
    expect(binderFileName("Into the green")).toBe("into-the-green.folio.json");
  });
  it("drops characters that are not allowed in file names", () => {
    expect(binderFileName('  Grails: 1st/2nd * "Ed"? ')).toBe("grails-1st-2nd-ed.folio.json");
  });
  it("uses a default for an empty title", () => {
    expect(binderFileName("   ")).toBe("my-binder.folio.json");
    expect(binderFileName("???")).toBe("my-binder.folio.json");
  });
  it("keeps accented and non-Latin letters", () => {
    expect(binderFileName("Pokémon ポケモン")).toBe("pokémon-ポケモン.folio.json");
  });
});
