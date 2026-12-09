import type { ReactNode } from "react";
import { TYPE_COLORS } from "../lib/db";

export type IconName =
  | "book"
  | "grid"
  | "search"
  | "chevron"
  | "plus"
  | "close"
  | "upload"
  | "check"
  | "undo"
  | "redo"
  | "eye"
  | "download"
  | "drag"
  | "palette"
  | "info"
  | "sound"
  | "mute"
  | "settings"
  | "layers"
  | "trend"
  | "refresh"
  | "external"
  | "filter"
  | "trash"
  | "copy"
  | "spark"
  | "hand"
  | "tag"
  | "video"
  | "more";

const P: Record<IconName, ReactNode> = {
  tag: (
    <>
      <path d="M3 12.2V4a1 1 0 0 1 1-1h8.2a1 1 0 0 1 .7.3l8 8a1 1 0 0 1 0 1.4l-8.2 8.2a1 1 0 0 1-1.4 0l-8-8a1 1 0 0 1-.3-.7Z" />
      <circle cx="8" cy="8" r="1.4" />
    </>
  ),
  video: (
    <>
      <rect x="2.5" y="6" width="13" height="12" rx="2" />
      <path d="m15.5 10.5 6-3.5v10l-6-3.5" />
    </>
  ),
  more: (
    <>
      <circle cx="5" cy="12" r="1.2" />
      <circle cx="12" cy="12" r="1.2" />
      <circle cx="19" cy="12" r="1.2" />
    </>
  ),
  book: <path d="M4 3h14a2 2 0 0 1 2 2v16H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2ZM7 3v18M3 17h17" />,
  grid: (
    <>
      <rect x="3" y="3" width="7" height="7" rx="1" />
      <rect x="14" y="3" width="7" height="7" rx="1" />
      <rect x="3" y="14" width="7" height="7" rx="1" />
      <rect x="14" y="14" width="7" height="7" rx="1" />
    </>
  ),
  search: (
    <>
      <circle cx="10.5" cy="10.5" r="6.5" />
      <path d="m16 16 4 4" />
    </>
  ),
  chevron: <path d="m9 5 7 7-7 7" />,
  plus: <path d="M12 5v14M5 12h14" />,
  close: <path d="m6 6 12 12M18 6 6 18" />,
  upload: <path d="M12 16V3m-5 5 5-5 5 5M4 15v5h16v-5" />,
  check: <path d="m5 12 4 4L19 6" />,
  undo: <path d="M9 14 4 9l5-5M4 9h10.5a5.5 5.5 0 0 1 0 11H11" />,
  redo: <path d="m15 14 5-5-5-5M20 9H9.5a5.5 5.5 0 0 0 0 11H13" />,
  eye: (
    <>
      <path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12Z" />
      <circle cx="12" cy="12" r="3" />
    </>
  ),
  download: <path d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5" />,
  drag: (
    <>
      {[7, 12, 17].map((y) => (
        <g key={y}>
          <circle cx="9" cy={y} r=".7" />
          <circle cx="15" cy={y} r=".7" />
        </g>
      ))}
    </>
  ),
  palette: (
    <>
      <path d="M12 3a9 9 0 1 0 0 18h1a2 2 0 0 0 1-4c-2-1 0-3 2-3h2c5 0 4-11-6-11Z" />
      <circle cx="7" cy="10" r=".6" />
      <circle cx="11" cy="7" r=".6" />
      <circle cx="16" cy="8" r=".6" />
    </>
  ),
  info: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11v5M12 8h.01" />
    </>
  ),
  sound: <path d="M4 9v6h4l5 4V5L8 9H4Zm12.5-1a6 6 0 0 1 0 8M19 5.5a10 10 0 0 1 0 13" />,
  mute: <path d="M4 9v6h4l5 4V5L8 9H4Zm12 0 5 6m0-6-5 6" />,
  settings: (
    <>
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 0 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 0 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 0 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 0 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z" />
    </>
  ),
  layers: <path d="m12 3 9 5-9 5-9-5 9-5Zm-9 9 9 5 9-5M3 16l9 5 9-5" />,
  trend: <path d="m3 17 6-6 4 4 8-8M15 7h6v6" />,
  refresh: <path d="M20 11a8 8 0 0 0-14.6-4.5M4 4v4h4M4 13a8 8 0 0 0 14.6 4.5M20 20v-4h-4" />,
  external: <path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" />,
  filter: <path d="M4 5h16l-6 8v6l-4-2v-4L4 5Z" />,
  trash: <path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />,
  copy: (
    <>
      <rect x="8" y="8" width="12" height="12" rx="2" />
      <path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2" />
    </>
  ),
  spark: <path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M6 18l2.5-2.5M15.5 8.5 18 6" />,
  hand: <path d="M8 13V5.5a1.5 1.5 0 0 1 3 0V12m0-7.5a1.5 1.5 0 0 1 3 0V12m0-6a1.5 1.5 0 0 1 3 0v7.5a7 7 0 0 1-7 7h-.5a6 6 0 0 1-4.7-2.3L3.4 15a1.6 1.6 0 0 1 2.4-2.1L8 15" />,
};

export function Icon({ name, size = 18, className }: { name: IconName; size?: number; className?: string }) {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {P[name]}
    </svg>
  );
}

const GLYPHS: Record<string, ReactNode> = {
  Grass: <path d="M12 5c-4 2-5.5 6-4 10 3-.5 6-3 6.5-7M9 16c1-3 2.5-5 5-7" />,
  Fire: <path d="M12 4c1 3 4.5 4.5 4.5 8.5a4.5 4.5 0 0 1-9 0c0-2 1-3 2-4 0 1.5.8 2.5 1.8 2.8C11 9 11 6.5 12 4Z" />,
  Water: <path d="M12 4.5c2.5 3.5 4.5 6 4.5 8.5a4.5 4.5 0 0 1-9 0c0-2.5 2-5 4.5-8.5Z" />,
  Lightning: <path d="M13 3.5 7 13h4.5L10 20.5 17 10.5h-4.5L13 3.5Z" />,
  Psychic: (
    <>
      <path d="M4 12s3.2-5 8-5 8 5 8 5-3.2 5-8 5-8-5-8-5Z" />
      <circle cx="12" cy="12" r="2" />
    </>
  ),
  Fighting: <path d="M8 11V8a1.3 1.3 0 0 1 2.6 0v2m0-2.5a1.3 1.3 0 0 1 2.6 0V10m0-1.5a1.3 1.3 0 0 1 2.6 0V14a5 5 0 0 1-5 5h-.5A4.3 4.3 0 0 1 6 14.7V12a1.3 1.3 0 0 1 2.6 0" />,
  Darkness: <path d="M15.5 5.5a7 7 0 1 0 3 9.5 6 6 0 0 1-3-9.5Z" />,
  Metal: (
    <>
      <path d="M12 3.5 19.5 8v8L12 20.5 4.5 16V8L12 3.5Z" />
      <circle cx="12" cy="12" r="3" />
    </>
  ),
  Fairy: <path d="m12 4 2 5.5h5.5L15 13l1.8 5.5L12 15.2 7.2 18.5 9 13 4.5 9.5H10L12 4Z" />,
  Dragon: <path d="M5 16c3-1 4-4 4-7 2 2 3 2 5 1-1 2-1 4 1 5 1.5.7 3 .5 4-.5-1 3-4 4-7 3.5S6 18 5 16Z" />,
  Colorless: <path d="m12 4 1.8 6.2L20 12l-6.2 1.8L12 20l-1.8-6.2L4 12l6.2-1.8L12 4Z" />,
};

export function TypeIcon({ type, size = 16 }: { type: string; size?: number }) {
  return (
    <span
      className="type-icon"
      title={type}
      style={{ width: size, height: size, background: TYPE_COLORS[type] ?? "#999" }}
      role="img"
      aria-label={type}
    >
      <svg viewBox="0 0 24 24" width={size * 0.72} height={size * 0.72} fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        {GLYPHS[type]}
      </svg>
    </span>
  );
}
