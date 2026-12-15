// Shared helpers for tests that render the whole app with the real card catalog and pretend price services.
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { vi } from "vitest";
import App from "../App";

const PUBLIC = resolve(import.meta.dirname, "../../public");
const files = new Map<string, string>();
const publicFile = (path: string) => {
  if (!files.has(path)) files.set(path, readFileSync(resolve(PUBLIC, path), "utf8"));
  return files.get(path)!;
};

/** Every card costs $10 on TCGdex, pokemontcg.io says "slow down", and /public is served like the dev server. */
export function offlineServices() {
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

export async function openApp() {
  const user = userEvent.setup();
  render(<App />);
  await screen.findByRole("complementary", { name: "Card library" }, { timeout: 20_000 });
  return user;
}

export const summary = () => within(screen.getByRole("region", { name: "Binder" })).getByText(/\d+ cards? · \d+ pages/);
export const filled = () => screen.queryAllByRole("button", { name: /, page \d+ pocket \d+\. Click to pick up/ });
export const toast = () => screen.getByRole("status");

