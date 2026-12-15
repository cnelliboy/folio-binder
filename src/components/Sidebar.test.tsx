import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { newBinder } from "../lib/store";
import type { BinderValue } from "../lib/value";
import { makeCard } from "../test/fixtures";
import { Sidebar } from "./Sidebar";

const empty: BinderValue = { total: 0, cards: 0, priced: 0, loading: 0, eurOnly: 0, eurTotal: 0, unpriced: 0, offline: 0, perSpread: [0, 0], holdings: [] };

function renderSidebar(value: BinderValue, over: Partial<Parameters<typeof Sidebar>[0]> = {}) {
  const props = {
    binder: newBinder(1),
    value,
    tab: "Value",
    setTab: vi.fn(),
    onPatch: vi.fn(),
    onSize: vi.fn(),
    onCoverUpload: vi.fn(),
    onJump: vi.fn(),
    onRefresh: vi.fn(),
    onDetails: vi.fn(),
    onExport: vi.fn(),
    onImport: vi.fn(),
    onDelete: vi.fn(),
    showCover: vi.fn(),
    ...over,
  };
  render(<Sidebar {...props} />);
  return props;
}

describe("Sidebar value tab", () => {
  it("invites the collector to add cards when empty", () => {
    renderSidebar(empty);
    expect(screen.getByText("Add cards to see what your binder is worth.")).toBeTruthy();
  });

  it("lists the most valuable cards, highest first, and jumps to them", async () => {
    const cheap = makeCard({ id: "a", name: "Pikachu" });
    const grail = makeCard({ id: "b", name: "Charizard" });
    const props = renderSidebar({
      ...empty,
      cards: 3,
      priced: 2,
      loading: 1,
      total: 402,
      perSpread: [2, 400],
      holdings: [
        { card: cheap, page: 0, slot: 0, variant: "normal", usd: 2 },
        { card: grail, page: 3, slot: 1, variant: "holofoil", usd: 400 },
      ],
    });
    expect(screen.getByText(/2 of 3 priced/)).toBeTruthy();
    expect(screen.getByText(/1 loading/)).toBeTruthy();
    const items = screen.getAllByTitle("Turn to this card");
    expect(items[0].textContent).toContain("Charizard");
    expect(items[0].textContent).toContain("$400.00");
    expect(items[0].textContent).toContain("Holofoil");
    await userEvent.click(items[0]);
    expect(props.onJump).toHaveBeenCalledWith(1, grail);
  });

  it("explains euro-only, unlisted and offline cards", () => {
    renderSidebar({ ...empty, cards: 4, eurOnly: 2, eurTotal: 15, unpriced: 1, offline: 1 });
    expect(screen.getByText("+€15.00 from 2 cards only listed on Cardmarket")).toBeTruthy();
    expect(screen.getByText("1 with no market listing")).toBeTruthy();
    expect(screen.getByText("1 waiting for an internet connection")).toBeTruthy();
  });

  it("refreshes prices on request", async () => {
    const props = renderSidebar(empty);
    await userEvent.click(screen.getByRole("button", { name: /refresh prices/i }));
    expect(props.onRefresh).toHaveBeenCalled();
  });

  it("switches tabs", async () => {
    const props = renderSidebar(empty);
    await userEvent.click(screen.getByRole("tab", { name: "Style" }));
    expect(props.setTab).toHaveBeenCalledWith("Style");
  });
});
