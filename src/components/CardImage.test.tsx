// Card pictures: how they are asked for, and what happens when a host can't be reached.
import { fireEvent, render } from "@testing-library/react";
import { beforeAll, describe, expect, it } from "vitest";
import type { Db } from "../lib/db";
import { tinyDb } from "../test/tinyDb";
import { CardImage } from "./CardImage";

let db: Db;
beforeAll(async () => {
  db = await tinyDb();
});
const card = () => db.byId.get("base1-4")!;

describe("CardImage", () => {
  it("decodes binder pictures with the page, so a turned page is never drawn without its cards", () => {
    const { container } = render(<CardImage card={card()} eager />);
    const img = container.querySelector("img")!;
    expect(img.getAttribute("loading")).toBe("eager");
    expect(img.getAttribute("decoding")).toBe("sync");
  });

  it("keeps library pictures lazy, so a long list doesn't hold up the page", () => {
    const { container } = render(<CardImage card={card()} />);
    const img = container.querySelector("img")!;
    expect(img.getAttribute("loading")).toBe("lazy");
    expect(img.getAttribute("decoding")).toBe("async");
  });

  it("tries every host, then the image relay, before drawing a stand-in", () => {
    const { container } = render(<CardImage card={card()} eager />);
    const tried: string[] = [];
    for (let i = 0; i < 10 && container.querySelector("img"); i++) {
      const img = container.querySelector("img")!;
      tried.push(img.getAttribute("src")!);
      fireEvent.error(img);
    }
    expect(tried.at(-1)).toMatch(/^https:\/\/wsrv\.nl\/\?url=/);
    expect(new Set(tried).size).toBe(tried.length);
    expect(container.querySelector(".card-standin")).not.toBeNull();
  });
});
