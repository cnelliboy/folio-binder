import type { CSSProperties } from "react";
import type { Binder } from "../lib/store";

/**
 * Plain binder covers: one cover color, a stitched edge and an elastic strap in a second
 * color, like a zip or strap binder off the shelf. No drawings. The collector's own art can
 * still replace the cover.
 */
export type Colorway = { name: string; color: string; accent: string };

export const COLORWAYS: Colorway[] = [
  { name: "Black", color: "#161618", accent: "#2c2c30" },
  { name: "Charcoal", color: "#3a3b3e", accent: "#1d1e20" },
  { name: "Navy", color: "#1d2944", accent: "#121a2d" },
  { name: "Red", color: "#b3242c", accent: "#1a1a1a" },
  { name: "Forest", color: "#21402f", accent: "#13261b" },
  { name: "White", color: "#eeede9", accent: "#c8c6bf" },
  { name: "Pikachu", color: "#f2c12e", accent: "#2b2b2b" },
  { name: "Charizard", color: "#e2672c", accent: "#1f4f63" },
  { name: "Squirtle", color: "#7fb7d6", accent: "#8a5a32" },
  { name: "Bulbasaur", color: "#5aa391", accent: "#2f5c3a" },
  { name: "Gengar", color: "#5b4a86", accent: "#c8364a" },
  { name: "Umbreon", color: "#1c1d22", accent: "#e4c23f" },
  { name: "Snorlax", color: "#2f5f6b", accent: "#e6dcc3" },
  { name: "Poké Ball", color: "#d23a35", accent: "#f3f1ec" },
];

/** The strap and stitching color: the binder's own choice, or a darker shade of the cover. */
export function accentOf(b: Pick<Binder, "color" | "accent">): string {
  return b.accent ?? COLORWAYS.find((c) => c.color === b.color)?.accent ?? `color-mix(in srgb, ${b.color}, black 38%)`;
}

/** Light covers get dark lettering. */
export function isLight(hex: string): boolean {
  const m = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!m) return false;
  const n = parseInt(m[1], 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 150;
}

/** A small cover used for swatches. */
export function CoverSwatch({ color, accent }: { color: string; accent: string }) {
  return (
    <span className="cover-swatch" style={{ "--cover": color, "--strap": accent } as CSSProperties} aria-hidden="true">
      <i />
    </span>
  );
}

export function CoverFace({ binder }: { binder: Binder }) {
  const style = { "--cover": binder.color, "--strap": accentOf(binder) } as CSSProperties;
  return (
    <div className={`cover-face ${isLight(binder.color) ? "light" : ""}`} style={style}>
      {binder.coverArt && <img className="cover-art" src={binder.coverArt} alt="" />}
      <span className="cover-stitch" />
      <div className="cover-label">
        <b>{binder.title || "Untitled binder"}</b>
        {binder.owner && <span>{binder.owner}</span>}
      </div>
      <span className="cover-strap" />
    </div>
  );
}
