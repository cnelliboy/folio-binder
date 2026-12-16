// Page turning in the whole app: what shows while a page turns, and how long turning takes.
import { screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { clearPriceCache } from "../lib/prices";
import { offlineServices, openApp } from "../test/app";

const sounds = vi.hoisted(() => ({ flips: 0 }));
vi.mock("../lib/sound", async (orig) => {
  const real = await orig<typeof import("../lib/sound")>();
  return {
    ...real,
    playFlip: () => {
      sounds.flips++;
    },
  };
});

const indicator = () => document.querySelector(".page-indicator")!.textContent!.replace(/\s+/g, " ").trim();
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Watch the turning page until it lands; return what each check saw. */
async function watchLeaf() {
  const seen: { front: boolean; back: boolean }[] = [];
  await waitFor(() => expect(document.querySelector(".leaf")).not.toBeNull());
  while (document.querySelector(".leaf")) {
    const [front, back] = Array.from(document.querySelectorAll<HTMLElement>(".leaf .face"));
    if (front && back) seen.push({ front: front.style.visibility !== "hidden", back: back.style.visibility !== "hidden" });
    await sleep(15);
  }
  return seen;
}

beforeEach(() => {
  offlineServices();
  sounds.flips = 0;
});
afterEach(() => {
  clearPriceCache();
});

describe("turning pages", () => {
  it("shows only one side of a turning page at a time", async () => {
    const user = await openApp();
    await user.click(screen.getByRole("button", { name: "Next pages" }));
    const seen = await watchLeaf();
    expect(seen.length).toBeGreaterThan(5);
    for (const s of seen) expect(s.front !== s.back).toBe(true);
    // it starts on the old page and lands on the new one
    expect(seen[0]).toEqual({ front: true, back: false });
    expect(seen[seen.length - 1]).toEqual({ front: false, back: true });
  });

  it("closing to the cover never shows the cards through it", async () => {
    const user = await openApp();
    await user.click(screen.getByRole("button", { name: "Cover" }));
    const seen = await watchLeaf();
    expect(seen.length).toBeGreaterThan(5);
    for (const s of seen) expect(s.front !== s.back).toBe(true);
    await waitFor(() => expect(indicator()).toBe("Front cover"));
  });

  it("a page turn finishes in well under a second", async () => {
    const user = await openApp();
    const t0 = performance.now();
    await user.click(screen.getByRole("button", { name: "Next pages" }));
    await waitFor(() => expect(indicator()).toBe("Pages 3–4 of 4"), { timeout: 3000, interval: 10 });
    expect(performance.now() - t0).toBeLessThan(650);
  });

  it("going to the cover from far back turns at most two pages", async () => {
    const user = await openApp();
    await user.click(screen.getByRole("button", { name: "Add pages" }));
    await waitFor(() => expect(indicator()).toBe("Pages 5–6 of 6"), { timeout: 4000 });
    await user.click(screen.getByRole("button", { name: "Add pages" }));
    await waitFor(() => expect(indicator()).toBe("Pages 7–8 of 8"), { timeout: 4000 });
    await waitFor(() => expect(document.querySelector(".leaf")).toBeNull());
    sounds.flips = 0;
    await user.click(screen.getByRole("button", { name: "Cover" }));
    await waitFor(() => expect(indicator()).toBe("Front cover"), { timeout: 6000 });
    expect(sounds.flips).toBeLessThanOrEqual(2);
  }, 20000);
});

describe("turn shadows", () => {
  it("only move and fade (transform, opacity), never change size or position", async () => {
    await openApp();
    const casts = Array.from(document.querySelectorAll<HTMLElement>(".cast"));
    expect(casts).toHaveLength(2);
    screen.getByRole("button", { name: "Next pages" }).click();
    await waitFor(() => expect(casts.some((c) => c.style.transform)).toBe(true));
    for (const c of casts) {
      expect(c.style.left).toBe("");
      expect(c.style.right).toBe("");
      expect(c.style.width).toBe("");
    }
  });
});
