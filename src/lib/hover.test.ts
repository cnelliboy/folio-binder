import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { makeCard } from "../test/fixtures";

let hover: typeof import("./hover");
beforeEach(async () => {
  vi.useFakeTimers();
  vi.resetModules();
  vi.stubGlobal("fetch", vi.fn(() => new Promise(() => {})));
  hover = await import("./hover");
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function pocket() {
  const el = document.createElement("div");
  document.body.appendChild(el);
  return el;
}

describe("hover card", () => {
  it("appears after a short pause, not instantly", () => {
    const { result } = renderHook(() => hover.useHover());
    const card = makeCard();
    act(() => hover.hoverCard(card, pocket(), "binder", "holofoil"));
    expect(result.current).toBeNull();
    act(() => vi.advanceTimersByTime(300));
    expect(result.current).toMatchObject({ card, where: "binder", variant: "holofoil" });
  });

  it("moves quickly from one card to the next", () => {
    const { result } = renderHook(() => hover.useHover());
    act(() => {
      hover.hoverCard(makeCard({ id: "a" }), pocket(), "library");
      vi.advanceTimersByTime(300);
    });
    act(() => {
      hover.hoverCard(makeCard({ id: "b" }), pocket(), "library");
      vi.advanceTimersByTime(70);
    });
    expect(result.current?.card.id).toBe("b");
  });

  it("does not show for a card that left the page", () => {
    const { result } = renderHook(() => hover.useHover());
    const el = pocket();
    act(() => hover.hoverCard(makeCard(), el, "binder"));
    el.remove();
    act(() => vi.advanceTimersByTime(300));
    expect(result.current).toBeNull();
  });

  it("hides shortly after the pointer leaves", () => {
    const { result } = renderHook(() => hover.useHover());
    act(() => {
      hover.hoverCard(makeCard(), pocket(), "binder");
      vi.advanceTimersByTime(300);
    });
    act(() => hover.unhoverCard());
    expect(result.current).not.toBeNull();
    act(() => vi.advanceTimersByTime(100));
    expect(result.current).toBeNull();
  });

  it("is hidden and ignored during drags", () => {
    const { result } = renderHook(() => hover.useHover());
    act(() => {
      hover.hoverCard(makeCard(), pocket(), "binder");
      vi.advanceTimersByTime(300);
    });
    act(() => hover.suppressHover(true));
    expect(result.current).toBeNull();
    act(() => {
      hover.hoverCard(makeCard(), pocket(), "binder");
      vi.advanceTimersByTime(300);
    });
    expect(result.current).toBeNull();
    act(() => {
      hover.suppressHover(false);
      hover.hoverCard(makeCard(), pocket(), "binder");
      vi.advanceTimersByTime(300);
    });
    expect(result.current).not.toBeNull();
  });
});
