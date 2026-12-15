import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createRef, useState } from "react";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { emptyQuery, type Card, type Db, type Query } from "../lib/db";
import { tinyDb } from "../test/tinyDb";
import { Library } from "./Library";

let db: Db;
beforeAll(async () => {
  vi.stubGlobal("fetch", vi.fn(() => new Promise(() => {})));
  db = await tinyDb();
});

function Harness(props: { onAddMany?: (c: Card[]) => void; customCards?: Card[]; onQuery?: (q: Query) => void }) {
  const [query, setQuery] = useState<Query>(emptyQuery);
  return (
    <Library
      db={db}
      query={query}
      setQuery={(q) => {
        props.onQuery?.(q);
        setQuery(q);
      }}
      inBinder={new Map()}
      selected={null}
      onSelect={() => {}}
      onAddMany={props.onAddMany ?? (() => {})}
      onDetails={() => {}}
      onDragCard={() => {}}
      customCards={props.customCards ?? []}
      popular={db.cards.slice(0, 3)}
      onUploadPhotos={() => {}}
      searchRef={createRef()}
    />
  );
}

describe("Library", () => {
  it("opens on popular cards", () => {
    render(<Harness />);
    expect(screen.getByText("Popular cards")).toBeTruthy();
    expect(screen.getByText(`${db.cards.length} cards`)).toBeTruthy();
  });

  it("counts matches as you type and can clear the search", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    const box = screen.getByRole("textbox", { name: /search every pokémon card/i });
    await user.type(box, "charizard");
    expect(await screen.findByText("5 matches")).toBeTruthy();
    await user.clear(box);
    await user.type(box, "4/102");
    expect(await screen.findByText("2 matches")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Clear search" }));
    expect((box as HTMLInputElement).value).toBe("");
    expect(await screen.findByText("Popular cards")).toBeTruthy();
  });

  it("says when nothing matches and offers a way back", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.type(screen.getByRole("textbox", { name: /search/i }), "zzzz");
    expect(await screen.findByText("No cards match that search.")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Clear search and filters" }));
    expect(await screen.findByText("Popular cards")).toBeTruthy();
  });

  it("filters by energy type and shows how many filters are on", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(screen.getByRole("button", { name: /filters/i }));
    await user.click(screen.getByRole("button", { name: "Fire" }));
    expect(await screen.findByText("5 matches")).toBeTruthy();
    expect(screen.getByRole("button", { name: /filters · 1/i })).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Clear filters" }));
    expect(await screen.findByText("Popular cards")).toBeTruthy();
  });

  it("browses a set and adds it to the binder", async () => {
    const user = userEvent.setup();
    const onAddMany = vi.fn();
    render(<Harness onAddMany={onAddMany} />);
    await user.click(screen.getByRole("tab", { name: "Sets" }));
    await user.click(screen.getByText("Astral Radiance Trainer Gallery"));
    const banner = (await screen.findByText("Astral Radiance Trainer Gallery", { selector: "b" })).closest(".set-banner") as HTMLElement;
    await user.click(within(banner).getByRole("button", { name: /add 1 cards to binder/i }));
    expect(onAddMany).toHaveBeenCalledWith([db.byId.get("swsh10tg-TG01")]);
  });

  it("shows the collector's own photos", async () => {
    const user = userEvent.setup();
    const photo = { ...db.cards[0], id: "photo-1", name: "My Charizard", custom: { image: "data:image/png;base64,AA" } };
    render(<Harness customCards={[photo]} />);
    await user.click(screen.getByRole("tab", { name: "Sets" }));
    await user.click(screen.getByText(/my card photos/i));
    expect(await screen.findByText("1 match")).toBeTruthy();
  });
});
