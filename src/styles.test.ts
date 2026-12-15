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
