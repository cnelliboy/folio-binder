import { describe, expect, it } from "vitest";
import { addCards, spreadOf, swapOrPlace } from "./layout";
import { blankPages, type Slot } from "./store";

const ids = (pages: Slot[][]) => pages.map((p) => p.map((s) => s?.id ?? "."));

describe("addCards", () => {
  it("fills the pockets right after the last card", () => {
    const pages = blankPages(4, 2);
    pages[0][0] = { id: "a" };
    pages[0][2] = { id: "b" }; // gap at [0][1] stays a gap
    const out = addCards(pages, 4, ["x", "y"]);
    expect(ids(out.pages)).toEqual([
      ["a", ".", "b", "x"],
      ["y", ".", ".", "."],
    ]);
    expect(out.slots).toEqual([3, 4]);
  });

  it("starts at the first pocket of an empty binder", () => {
    const out = addCards(blankPages(9, 2), 9, ["x"]);
    expect(out.slots).toEqual([0]);
  });

  it("adds whole spreads when the binder runs out of room", () => {
    const pages = blankPages(4, 2);
    pages.forEach((p) => p.fill({ id: "full" }));
    const out = addCards(pages, 4, ["x"]);
    expect(out.pages).toHaveLength(4);
    expect(out.pages[2][0]).toEqual({ id: "x" });
    out.pages.forEach((p) => expect(p).toHaveLength(4));
  });

  it("can fill from a given page, skipping occupied pockets", () => {
    const pages = blankPages(4, 4);
    pages[2][0] = { id: "a" };
    const out = addCards(pages, 4, ["x", "y"], 2);
    expect(out.slots).toEqual([9, 10]);
    expect(ids(out.pages)[2]).toEqual(["a", "x", "y", "."]);
  });

  it("wraps back to the first empty pocket when the pages after the start are full", () => {
    const pages = blankPages(4, 2);
    pages[1].fill({ id: "full" });
    const out = addCards(pages, 4, ["x"], 1);
    expect(out.slots).toEqual([0]);
  });

  it("does nothing for an empty list", () => {
    const pages = blankPages(4, 2);
    const out = addCards(pages, 4, []);
    expect(out.slots).toEqual([]);
    expect(out.pages).toBe(pages);
  });

  it("does not change the pages it was given", () => {
    const pages = blankPages(4, 2);
    addCards(pages, 4, ["x"]);
    expect(pages[0][0]).toBeNull();
  });

  it("handles a set bigger than the whole binder", () => {
    const many = Array.from({ length: 100 }, (_, i) => `c${i}`);
    const out = addCards(blankPages(9, 4), 9, many);
    expect(out.pages.flat().filter(Boolean)).toHaveLength(100);
    expect(out.pages.length % 2).toBe(0);
    expect(out.pages).toHaveLength(12); // 100 / 9 = 11.1 → 12 pages
  });
});

describe("swapOrPlace", () => {
  it("drops a library card into a pocket", () => {
    const { pages, replaced } = swapOrPlace(blankPages(4, 2), { page: 1, slot: 2 }, "x");
    expect(pages[1][2]).toEqual({ id: "x" });
    expect(replaced).toBeNull();
  });

  it("reports the card it replaced", () => {
    const start = blankPages(4, 2);
    start[0][0] = { id: "old", v: "holofoil" };
    const { replaced } = swapOrPlace(start, { page: 0, slot: 0 }, "x");
    expect(replaced).toEqual({ id: "old", v: "holofoil" });
  });

  it("swaps two pockets, keeping each card's printing", () => {
    const start = blankPages(4, 2);
    start[0][0] = { id: "a", v: "reverseHolofoil" };
    start[1][3] = { id: "b" };
    const { pages, replaced } = swapOrPlace(start, { page: 1, slot: 3 }, "a", { page: 0, slot: 0 });
    expect(pages[1][3]).toEqual({ id: "a", v: "reverseHolofoil" });
    expect(pages[0][0]).toEqual({ id: "b" });
    expect(replaced).toBeNull(); // a swap loses nothing
  });

  it("moves a card into an empty pocket", () => {
    const start = blankPages(4, 2);
    start[0][0] = { id: "a" };
    const { pages } = swapOrPlace(start, { page: 0, slot: 1 }, "a", { page: 0, slot: 0 });
    expect(pages[0]).toEqual([null, { id: "a" }, null, null]);
  });

  it("dropping a card on its own pocket changes nothing", () => {
    const start = blankPages(4, 2);
    start[0][0] = { id: "a" };
    const { pages } = swapOrPlace(start, { page: 0, slot: 0 }, "a", { page: 0, slot: 0 });
    expect(pages[0][0]).toEqual({ id: "a" });
  });

  it("does not change the pages it was given", () => {
    const start = blankPages(4, 2);
    swapOrPlace(start, { page: 0, slot: 0 }, "x");
    expect(start[0][0]).toBeNull();
  });
});

describe("spreadOf", () => {
  it("pairs pages into spreads", () => {
    expect([0, 1, 2, 3, 4].map(spreadOf)).toEqual([0, 0, 1, 1, 2]);
  });
});
