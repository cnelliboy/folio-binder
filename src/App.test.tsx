// Whole-app tests: the real App, the real card catalog from /public, and pretend price services.
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import App from "./App";
import { clearPriceCache } from "./lib/prices";

const PUBLIC = resolve(import.meta.dirname, "../public");
const files = new Map<string, string>();
const publicFile = (path: string) => {
  if (!files.has(path)) files.set(path, readFileSync(resolve(PUBLIC, path), "utf8"));
  return files.get(path)!;
};

/** Every card costs $10 on TCGdex, pokemontcg.io says "slow down", and /public is served like the dev server. */
function offlineServices() {
  const fetchMock = vi.fn(async (input: string | URL | Request) => {
    const url = String(input instanceof Request ? input.url : input);
    if (url.startsWith("https://api.tcgdex.net/v2/en/cards/")) {
      const id = decodeURIComponent(url.split("/").pop()!);
      return new Response(JSON.stringify({ id, pricing: { tcgplayer: { holofoil: { marketPrice: 10 }, normal: { marketPrice: 10 } } } }), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    }
    if (url.startsWith("https://api.pokemontcg.io/")) return new Response("", { status: 429 });
    if (/^https?:/.test(url)) return new Response("", { status: 404 });
    try {
      return new Response(publicFile(url.replace(/^\.?\/?/, "")), { status: 200, headers: { "content-type": "application/json" } });
    } catch {
      return new Response("not found", { status: 404 });
    }
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

async function openApp() {
  const user = userEvent.setup();
  render(<App />);
  await screen.findByRole("complementary", { name: "Card library" }, { timeout: 20_000 });
  return user;
}

const summary = () => within(screen.getByRole("region", { name: "Binder" })).getByText(/\d+ cards? · \d+ pages/);
const filled = () => screen.queryAllByRole("button", { name: /, page \d+ pocket \d+\. Click to pick up/ });
const toast = () => screen.getByRole("status");

beforeEach(() => {
  offlineServices();
});
afterEach(() => {
  clearPriceCache();
});

describe("the whole app", () => {
  it("opens on the sample binder", async () => {
    await openApp();
    expect(summary().textContent).toMatch(/12 cards · 4 pages/);
    expect(filled()).toHaveLength(9); // pages 1 and 2
    expect(screen.queryByText("Card pictures aren't loading")).toBeNull();
  });

  it("shows the binder's value once prices arrive", async () => {
    await openApp();
    await waitFor(() => expect(screen.getByRole("region", { name: "Binder" }).textContent).toMatch("$120.00"), { timeout: 8000 });
  });

  it("places a searched card in a pocket, then undoes and redoes it", async () => {
    const user = await openApp();
    await user.type(screen.getByRole("textbox", { name: "Search every Pokémon card" }), "4/102");
    await user.click(await screen.findByRole("button", { name: /^Charizard, Base 4\./ }));
    expect(screen.getByText("Tap a pocket to place Charizard.")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Empty pocket 4 on page 1" }));
    expect(screen.getByRole("button", { name: "Charizard, page 1 pocket 4. Click to pick up and move." })).toBeTruthy();
    expect(summary().textContent).toMatch(/13 cards/);

    await user.click(screen.getByRole("button", { name: "Undo" }));
    expect(screen.getByRole("button", { name: "Empty pocket 4 on page 1" })).toBeTruthy();
    expect(summary().textContent).toMatch(/12 cards/);
    await user.click(screen.getByRole("button", { name: "Redo" }));
    expect(summary().textContent).toMatch(/13 cards/);
  });

  it("undoes with the keyboard, but not while typing in the search box", async () => {
    const user = await openApp();
    await user.click(screen.getAllByRole("button", { name: /^Take .+ out$/ })[0]);
    expect(summary().textContent).toMatch(/11 cards/);
    await user.click(screen.getByRole("textbox", { name: "Search every Pokémon card" }));
    await user.keyboard("{Control>}z{/Control}");
    expect(summary().textContent).toMatch(/11 cards/);
    await user.click(screen.getByRole("region", { name: "Binder" }));
    await user.keyboard("{Control>}z{/Control}");
    expect(summary().textContent).toMatch(/12 cards/);
    await user.keyboard("{Control>}{Shift>}z{/Shift}{/Control}");
    expect(summary().textContent).toMatch(/11 cards/);
  });

  it("takes a card out with a message, and undo puts it back", async () => {
    const user = await openApp();
    const [first] = screen.getAllByRole("button", { name: /^Take .+ out$/ });
    const name = first.getAttribute("aria-label")!.replace(/^Take (.+) out$/, "$1");
    await user.click(first);
    expect(toast().textContent).toMatch(`${name} taken out.`);
    expect(filled()).toHaveLength(8);
    await user.click(screen.getByRole("button", { name: "Undo" }));
    expect(filled()).toHaveLength(9);
  });

  it("moves a card by picking it up and clicking an empty pocket", async () => {
    const user = await openApp();
    const card = screen.getByRole("button", { name: /, page 2 pocket 1\. Click/ });
    const name = card.getAttribute("aria-label")!.split(",")[0];
    await user.click(card);
    expect(screen.getByText(`Moving ${name}. Tap another pocket to swap.`)).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Empty pocket 9 on page 2" }));
    expect(screen.getByRole("button", { name: `${name}, page 2 pocket 9. Click to pick up and move.` })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Empty pocket 1 on page 2" })).toBeTruthy();
    expect(summary().textContent).toMatch(/12 cards/);
  });

  it("Escape puts a selected card back down", async () => {
    const user = await openApp();
    await user.click(screen.getByRole("button", { name: /, page 1 pocket 1\. Click/ }));
    expect(screen.getByText(/^Moving .+\. Tap another pocket to swap\.$/)).toBeTruthy();
    await user.keyboard("{Escape}");
    expect(screen.queryByText(/^Moving /)).toBeNull();
  });

  it("clicking an empty pocket with nothing chosen gives a hint", async () => {
    const user = await openApp();
    await user.click(screen.getByRole("button", { name: "Empty pocket 4 on page 1" }));
    expect(toast().textContent).toMatch("Pick a card in the library, then click a pocket.");
  });

  it("adds two pages at the back", async () => {
    const user = await openApp();
    await user.click(screen.getByRole("button", { name: "Add pages" }));
    expect(summary().textContent).toMatch(/12 cards · 6 pages/);
    expect(within(screen.getByRole("group", { name: "Jump to spread" })).getAllByRole("button")).toHaveLength(3);
  });

  it("changing pocket size keeps every card", async () => {
    const user = await openApp();
    await user.click(screen.getByRole("tab", { name: "Style" }));
    await user.click(screen.getAllByRole("button", { name: /^4\b/ })[0]);
    expect(toast().textContent).toMatch("re-flowed to 4 pockets");
    expect(summary().textContent).toMatch(/12 cards · 4 pages/);
    expect(filled()).toHaveLength(8);
  });

  it("imports a binder file and rejects a file that isn't one", async () => {
    const user = await openApp();
    await user.click(screen.getByRole("tab", { name: "Info" }));
    const input = document.querySelector<HTMLInputElement>('input[type=file][accept*="json"]')!;
    expect(input).not.toBeNull();

    await user.upload(input, new File(["not json at all"], "junk.json", { type: "application/json" }));
    await waitFor(() => expect(toast().textContent).toMatch("That file isn't a folio binder export."));

    const pages = Array.from({ length: 2 }, () => Array(9).fill(null));
    pages[0][0] = { id: "base1-4" };
    const good = JSON.stringify({ folio: 2, binder: { title: "Trade binder", size: 9, pages, color: "#000", customCards: [] } });
    await user.upload(input, new File([good], "trade.json", { type: "application/json" }));
    await waitFor(() => expect(toast().textContent).toMatch("Imported “Trade binder”."));
    expect(screen.getByRole("button", { name: /^Trade binder/ })).toBeTruthy();
    expect(summary().textContent).toMatch(/1 card · 2 pages/);
  });

  it("saves and removes a pokemontcg.io key in Settings", async () => {
    const user = await openApp();
    await user.click(screen.getByRole("button", { name: "Settings" }));
    const dialog = screen.getByRole("dialog", { name: "Settings" });
    await user.type(within(dialog).getByRole("textbox"), "  my-key  ");
    await user.click(within(dialog).getByRole("button", { name: "Save" }));
    expect(toast().textContent).toMatch("API key saved in this browser.");
    expect(screen.queryByRole("dialog", { name: "Settings" })).toBeNull();

    await user.click(screen.getByRole("button", { name: "Settings" }));
    const again = screen.getByRole("dialog", { name: "Settings" });
    expect((within(again).getByRole("textbox") as HTMLInputElement).value).toBe("my-key");
    await user.clear(within(again).getByRole("textbox"));
    await user.click(within(again).getByRole("button", { name: "Save" }));
    expect(toast().textContent).toMatch("API key removed.");
  });

  it("makes a new binder from the binder menu and switches back", async () => {
    const user = await openApp();
    await user.click(screen.getByRole("button", { name: /^Into the green/ }));
    await user.click(screen.getByRole("menuitem", { name: /New binder/ }));
    expect(toast().textContent).toMatch("New binder ready.");
    expect(summary().textContent).toMatch(/0 cards/);
    await user.click(screen.getByRole("button", { expanded: false, name: /binder/i }));
    await user.click(screen.getByRole("menuitem", { name: /Into the green/ }));
    expect(summary().textContent).toMatch(/12 cards/);
  });

  it("keeps changes after the app is opened again", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
      const { unmount } = render(<App />);
      await screen.findByRole("complementary", { name: "Card library" }, { timeout: 20_000 });
      await user.click(screen.getAllByRole("button", { name: /^Take .+ out$/ })[0]);
      expect(summary().textContent).toMatch(/11 cards/);
      await act(async () => vi.advanceTimersByTime(2000));
      unmount();
      render(<App />);
      await screen.findByRole("complementary", { name: "Card library" }, { timeout: 20_000 });
      expect(summary().textContent).toMatch(/11 cards/);
    } finally {
      vi.useRealTimers();
    }
  });

  it("a picked-up card that undo takes away doesn't leave the pockets stuck", async () => {
    const user = await openApp();
    await user.type(screen.getByRole("textbox", { name: "Search every Pokémon card" }), "4/102");
    await user.click(await screen.findByRole("button", { name: /^Charizard, Base 4\./ }));
    await user.click(screen.getByRole("button", { name: "Empty pocket 4 on page 1" }));
    await user.click(screen.getByRole("button", { name: /^Charizard, page 1 pocket 4\./ })); // pick it up
    await user.click(screen.getByRole("button", { name: "Undo" })); // Charizard leaves the binder
    expect(screen.queryByText(/^Moving /)).toBeNull();
    // the next click on a card picks it up again
    const card = screen.getByRole("button", { name: /, page 1 pocket 1\. Click/ });
    await user.click(card);
    expect(screen.getByText(/^Moving .+\. Tap another pocket to swap\.$/)).toBeTruthy();
  });

  it("changing pocket size puts a picked-up card back down", async () => {
    const user = await openApp();
    await user.click(screen.getByRole("button", { name: /, page 2 pocket 5\. Click/ }));
    await user.click(screen.getByRole("tab", { name: "Style" }));
    await user.click(screen.getAllByRole("button", { name: /^4\b/ })[0]);
    expect(screen.queryByText(/^Moving /)).toBeNull();
    // the next click on a card picks that card up
    await user.click(screen.getByRole("button", { name: /, page 1 pocket 1\. Click/ }));
    expect(screen.getByText(/^Moving .+\. Tap another pocket to swap\.$/)).toBeTruthy();
  });

  it("dropping a card on a pocket that already holds it keeps its chosen printing and says nothing odd", async () => {
    const user = await openApp();
    await user.type(screen.getByRole("textbox", { name: "Search every Pokémon card" }), "4/102");
    await user.click(await screen.findByRole("button", { name: /^Charizard, Base 4\./ }));
    await user.click(screen.getByRole("button", { name: "Empty pocket 4 on page 1" }));
    const undoCount = () => (screen.getByRole("button", { name: "Undo" }) as HTMLButtonElement).disabled;
    await user.click(screen.getByRole("button", { name: /^Charizard, Base 4\./ }));
    await user.click(screen.getByRole("button", { name: /^Charizard, page 1 pocket 4\./ }));
    expect(screen.queryByText(/Charizard replaced Charizard/)).toBeNull();
    expect(screen.queryByText("Tap a pocket to place Charizard.")).toBeNull();
    // one undo takes Charizard out, because the second drop changed nothing
    expect(undoCount()).toBe(false);
    await user.click(screen.getByRole("button", { name: "Undo" }));
    expect(screen.getByRole("button", { name: "Empty pocket 4 on page 1" })).toBeTruthy();
  });

  it("opens a card's details from its pocket and closes them with Escape", async () => {
    const user = await openApp();
    const [info] = screen.getAllByRole("button", { name: /^Details and value for / });
    const name = info.getAttribute("aria-label")!.replace("Details and value for ", "");
    await user.click(info);
    const drawer = screen.getByRole("dialog", { name: `${name} details` });
    expect(within(drawer).getByRole("button", { name: /Add another copy/ })).toBeTruthy();
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog", { name: `${name} details` })).toBeNull();
  });

  it("adds a card from its details to the pages you're looking at", async () => {
    const user = await openApp();
    await user.type(screen.getByRole("textbox", { name: "Search every Pokémon card" }), "4/102");
    await user.click((await screen.findAllByRole("button", { name: "Details for Charizard" }))[0]);
    await user.click(within(screen.getByRole("dialog", { name: "Charizard details" })).getByRole("button", { name: /Add to binder/ }));
    expect(toast().textContent).toMatch("Charizard added to page 1.");
    expect(screen.getByRole("button", { name: "Charizard, page 1 pocket 4. Click to pick up and move." })).toBeTruthy();
    expect(screen.queryByRole("dialog", { name: "Charizard details" })).toBeNull();
  });

  it("preview mode hides the editing tools and opens details on click", async () => {
    const user = await openApp();
    await user.click(screen.getByRole("button", { name: "Preview" }));
    expect(screen.queryByRole("complementary", { name: "Card library" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Undo" })).toBeNull();
    expect(screen.queryAllByRole("button", { name: /^Take .+ out$/ })).toHaveLength(0);
    const card = screen.getByRole("button", { name: /, page 1 pocket 1$/ });
    await user.click(card);
    expect(screen.getByRole("dialog", { name: /details$/ })).toBeTruthy();
    await user.keyboard("{Escape}");
    await user.click(screen.getByRole("button", { name: "Edit" }));
    expect(screen.getByRole("complementary", { name: "Card library" })).toBeTruthy();
  });
});
