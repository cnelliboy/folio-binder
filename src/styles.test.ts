// Rules in the stylesheet that page turning depends on. jsdom doesn't lay out or paint,
// so these guard the CSS itself: they came from real browsers dropping or misdrawing cards.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const css = readFileSync(resolve(process.cwd(), "src/styles.css"), "utf8");
/** The declarations of the first rule whose selector list is exactly `selector`. */
function rule(selector: string) {
  const at = css.search(new RegExp(`(^|\\n)${selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*\\{`));
  if (at < 0) return null;
  const open = css.indexOf("{", at);
  return css.slice(open + 1, css.indexOf("}", open));
}

describe("styles for page turning", () => {
  it("leaves cards flat while they rest, so they can't be drawn over or through a turning page", () => {
    const body = rule(".pocket-card");
    expect(body).not.toBeNull();
    expect(body).toMatch(/transform:\s*none/);
    expect(body).not.toMatch(/rotate[XY]|translateZ|perspective/);
  });

  it("doesn't restyle every pocket when a turn starts or ends, which made pictures blink", () => {
    expect(css).not.toMatch(/\.book\.flipping \.pocket-btn/);
  });
});

describe("styles that keep page turns smooth (and flip videos from stuttering)", () => {
  it("animates turn shadows on the GPU instead of resizing them", () => {
    const cast = rule(".cast");
    expect(cast).toMatch(/will-change:\s*transform,\s*opacity/);
    expect(css).toMatch(/\n\.face \.shade \{[^}]*will-change:\s*opacity/);
  });

  it("has no sweeping gloss inside the turning page, which repainted every card each frame", () => {
    expect(css).not.toMatch(/\.gloss\b/);
  });

  it("uses no blur filters behind price tags", () => {
    expect(css).not.toMatch(/backdrop-filter/);
  });
});

describe("plain look", () => {
  it("has no lavender or violet left in it", () => {
    expect(css).not.toMatch(/#b7a4f0|#8b5cf6|#6366f1|#7c3aed/i);
  });

  it("is light by default", () => {
    expect(css).toMatch(/color-scheme:\s*light/);
  });
});
