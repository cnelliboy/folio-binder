import type { ReactNode } from "react";
import type { Binder } from "../lib/store";

export const THEMES = ["Night town", "Garden", "Stars", "Waves"];

const INK = "#f2eff9";
const LAV = "#b7a4f0";

/** a puffy cloud: arcs over a flat base */
function cloud(x: number, y: number, s: number, k: string) {
  const d = `M${x} ${y} A${9 * s} ${9 * s} 0 0 1 ${x + 14 * s} ${y - 9 * s} A${13 * s} ${13 * s} 0 0 1 ${x + 38 * s} ${y - 12 * s} A${10 * s} ${10 * s} 0 0 1 ${x + 54 * s} ${y - 4 * s} A${7 * s} ${7 * s} 0 0 1 ${x + 62 * s} ${y} Z`;
  const curl = `M${x + 22 * s} ${y - 5 * s} q${5 * s} ${-6 * s} ${11 * s} ${-2 * s}`;
  return (
    <g key={k}>
      <path d={d} />
      <path d={curl} />
    </g>
  );
}

/** a small five-petal flower */
function flower(x: number, y: number, r: number, k: string) {
  return (
    <g key={k} stroke="none">
      {[0, 72, 144, 216, 288].map((a) => (
        <circle key={a} cx={x + Math.cos(((a - 90) * Math.PI) / 180) * r} cy={y + Math.sin(((a - 90) * Math.PI) / 180) * r} r={r * 0.78} fill={LAV} />
      ))}
      <circle cx={x} cy={y} r={r * 0.45} fill={INK} />
    </g>
  );
}

/** a half-timbered house: walls, gable roof with an overhang, windows with mullions, timber in the gable */
function house(
  x: number,
  base: number,
  w: number,
  h: number,
  roof: number,
  k: string,
  opts: { door?: boolean; chimney?: boolean; rows?: number; fill?: string } = {},
) {
  const top = base - h;
  const peak = top - roof;
  const mid = x + w / 2;
  const rows = opts.rows ?? 2;
  const cols = w > 60 ? 3 : 2;
  const ww = Math.min(13, w / (cols * 2.2));
  const wh = ww * 1.35;
  const wins: ReactNode[] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const cx = x + (w / (cols + 1)) * (c + 1);
      const cy = top + 12 + r * (wh + 12);
      if (opts.door && r === rows - 1 && c === Math.floor(cols / 2)) continue;
      wins.push(
        <g key={`${r}-${c}`}>
          <rect x={cx - ww / 2} y={cy} width={ww} height={wh} />
          <path d={`M${cx} ${cy}v${wh}M${cx - ww / 2} ${cy + wh / 2}h${ww}`} strokeWidth="0.9" />
        </g>,
      );
    }
  }
  return (
    <g key={k}>
      {opts.chimney && <path d={`M${x + w * 0.72} ${top - roof * 0.42}v${-roof * 0.5}h9v${roof * 0.7}`} fill={opts.fill ?? "none"} />}
      {opts.fill && <path d={`M${x} ${base}V${top + 3}H${x - 7}L${mid} ${peak}L${x + w + 7} ${top + 3}H${x + w}V${base}Z`} fill={opts.fill} stroke="none" />}
      <path d={`M${x} ${base}V${top}H${x + w}V${base}`} />
      <path d={`M${x - 7} ${top + 3}L${mid} ${peak}L${x + w + 7} ${top + 3}`} />
      <path d={`M${x + 3} ${top}L${mid} ${peak + 7}L${x + w - 3} ${top}`} strokeWidth="0.9" />
      <path d={`M${mid} ${peak + 7}V${top}M${mid - w * 0.22} ${top}L${mid} ${top - roof * 0.45}L${mid + w * 0.22} ${top}`} strokeWidth="0.9" />
      <path d={`M${x} ${top + 4}H${x + w}`} strokeWidth="0.9" />
      {wins}
      {opts.door && (
        <path d={`M${mid - 7} ${base}V${base - 18}a7 7 0 0 1 14 0V${base}`} />
      )}
    </g>
  );
}

/** a round, leafy tree drawn as scallops */
function bush(x: number, base: number, r: number, k: string) {
  const d = `M${x - r} ${base} A${r * 0.55} ${r * 0.55} 0 0 1 ${x - r * 0.7} ${base - r * 0.9} A${r * 0.6} ${r * 0.6} 0 0 1 ${x} ${base - r * 1.5} A${r * 0.6} ${r * 0.6} 0 0 1 ${x + r * 0.7} ${base - r * 0.9} A${r * 0.55} ${r * 0.55} 0 0 1 ${x + r} ${base}`;
  return (
    <g key={k}>
      <path d={d} />
      <path d={`M${x - r * 0.3} ${base - r * 0.6}q${r * 0.2} ${-r * 0.2} ${r * 0.4} 0M${x + r * 0.1} ${base - r * 1.05}q${r * 0.2} ${-r * 0.2} ${r * 0.4} 0`} strokeWidth="0.9" />
    </g>
  );
}

function sparkle(x: number, y: number, r: number, k: string) {
  return <path key={k} d={`M${x} ${y - r}Q${x} ${y} ${x + r} ${y}Q${x} ${y} ${x} ${y + r}Q${x} ${y} ${x - r} ${y}Q${x} ${y} ${x} ${y - r}Z`} fill={INK} stroke="none" />;
}

function bloom(x: number, y: number, r: number, k: string) {
  const petals = [0, 60, 120, 180, 240, 300].map((a) => {
    const t = (a * Math.PI) / 180;
    const px = x + Math.cos(t) * r;
    const py = y + Math.sin(t) * r;
    return <ellipse key={a} cx={(x + px) / 2} cy={(y + py) / 2} rx={r * 0.55} ry={r * 0.28} transform={`rotate(${a} ${(x + px) / 2} ${(y + py) / 2})`} />;
  });
  return (
    <g key={k}>
      {petals}
      <circle cx={x} cy={y} r={r * 0.22} stroke={LAV} />
    </g>
  );
}

function leaf(x: number, y: number, len: number, ang: number, k: string) {
  return (
    <g key={k} transform={`rotate(${ang} ${x} ${y})`}>
      <path d={`M${x} ${y}q${len * 0.5} ${-len * 0.32} ${len} 0q${-len * 0.5} ${len * 0.32} ${-len} 0Z`} />
      <path d={`M${x} ${y}h${len * 0.85}`} strokeWidth="0.8" />
    </g>
  );
}

const SCENES: ((bg: string) => ReactNode)[] = [
  // Night town: layered rooftops under clouds and a crescent moon, flowers in the sky
  (bg) => (
    <>
      <path d="M236 44a28 28 0 1 0 24 44a23 23 0 1 1-24-44Z" stroke={LAV} />
      {cloud(10, 84, 1.2, "c1")}
      {cloud(140, 58, 0.95, "c2")}
      {cloud(190, 132, 1.1, "c3")}
      {cloud(30, 150, 0.85, "c4")}
      {[
        [112, 30, 3.4],
        [276, 112, 2.8],
        [22, 112, 3],
        [150, 112, 2.4],
        [96, 186, 2.6],
        [268, 176, 3],
        [16, 214, 2.6],
      ].map(([x, y, r], i) => flower(x, y, r, `f${i}`))}
      {sparkle(70, 40, 4.5, "s1")}
      {sparkle(178, 100, 3, "s2")}
      {sparkle(250, 150, 3.5, "s3")}
      {/* back row */}
      {house(-6, 330, 70, 86, 44, "hb1", { fill: bg, rows: 2 })}
      {house(118, 316, 64, 74, 40, "hb2", { fill: bg, rows: 2, chimney: true })}
      {house(236, 326, 70, 84, 42, "hb3", { fill: bg, rows: 2 })}
      {/* tower */}
      <path d="M164 400V214h34v186Z" fill={bg} stroke="none" />
      <path d="M156 218l25-74 25 74Z" fill={bg} stroke="none" />
      <path d="M164 400V214h34v186M156 218l25-74 25 74M181 144v-14M172 236h18v16h-18zM172 270h18v16h-18zM172 304h18v16h-18z" />
      <path d="M181 236v16M181 270v16M181 304v16M164 340h34" strokeWidth="0.9" />
      {/* front row */}
      {house(10, 404, 66, 100, 50, "h1", { fill: bg, chimney: true, rows: 3, door: true })}
      {house(84, 404, 76, 124, 58, "h2", { fill: bg, rows: 4, door: true })}
      {house(206, 404, 84, 108, 52, "h3", { fill: bg, rows: 3, door: true, chimney: true })}
      {bush(80, 404, 13, "b1")}
      {bush(202, 404, 11, "b2")}
      {bush(296, 404, 15, "b3")}
      <path d="M0 404H300" />
      <path d="M60 420l24-16M240 420l-24-16" strokeWidth="0.9" />
    </>
  ),
  // Garden: big blooms on long stems, leaves and buds
  () => (
    <>
      <path d="M70 420C76 340 60 280 86 214M150 420c-6-90 10-150 4-232M226 420c4-70 30-120 24-170M30 420c10-40 0-70 14-100M276 420c-6-36 4-60-4-92" />
      {bloom(86, 200, 26, "b1")}
      {bloom(154, 170, 32, "b2")}
      {bloom(250, 236, 24, "b3")}
      {bloom(44, 308, 14, "b4")}
      {bloom(272, 318, 14, "b5")}
      {leaf(78, 300, 34, -150, "l1")}
      {leaf(74, 262, 30, -30, "l2")}
      {leaf(152, 290, 40, -160, "l3")}
      {leaf(154, 250, 36, -20, "l4")}
      {leaf(230, 330, 32, -150, "l5")}
      {leaf(236, 296, 30, -30, "l6")}
      {[
        [40, 60, 3],
        [210, 70, 3.4],
        [272, 120, 2.6],
        [24, 160, 2.4],
        [110, 96, 2.6],
        [196, 120, 2.2],
        [118, 360, 2.6],
        [190, 380, 2.6],
      ].map(([x, y, r], i) => flower(x, y, r, `f${i}`))}
      {sparkle(250, 40, 4, "s1")}
      {sparkle(60, 120, 3, "s2")}
    </>
  ),
  // Stars: a big moon, constellations and sparkles
  () => (
    <>
      <circle cx="196" cy="120" r="54" />
      <path d="M170 102a8 8 0 1 0 0 1M214 138a12 12 0 1 0 0 1M200 92a5 5 0 1 0 0 1M180 148a6 6 0 1 0 0 1" strokeWidth="0.9" />
      <path d="M150 120a46 46 0 0 0 42 52" stroke={LAV} />
      <path d="M30 230l40-26 38 14 30-34M60 330l34-40 46 18 20 44M206 296l42-24 30 30" stroke={LAV} strokeWidth="0.9" strokeDasharray="2 4" />
      {[
        [30, 230],
        [70, 204],
        [108, 218],
        [138, 184],
        [60, 330],
        [94, 290],
        [140, 308],
        [160, 352],
        [206, 296],
        [248, 272],
        [278, 302],
      ].map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r="2.6" fill={INK} stroke="none" />
      ))}
      {Array.from({ length: 34 }, (_, i) => (
        <circle key={`d${i}`} cx={(i * 83) % 300} cy={(i * 47 + 20) % 410} r={i % 3 ? 0.9 : 1.4} fill={INK} stroke="none" opacity={i % 2 ? 0.6 : 0.9} />
      ))}
      {sparkle(60, 70, 7, "s1")}
      {sparkle(118, 40, 4, "s2")}
      {sparkle(270, 220, 5, "s3")}
      {sparkle(40, 390, 4, "s4")}
      {sparkle(240, 390, 6, "s5")}
      {flower(110, 120, 3, "f1")}
      {flower(262, 46, 3, "f2")}
      {flower(196, 230, 2.6, "f3")}
    </>
  ),
  // Waves: layered scallop waves under a low sun and birds
  (bg) => (
    <>
      <circle cx="150" cy="150" r="46" stroke={LAV} />
      <path d="M90 80q10-8 20 0q10-8 20 0M196 60q8-6 16 0q8-6 16 0M214 104q6-5 12 0q6-5 12 0" />
      {Array.from({ length: 6 }, (_, row) =>
        Array.from({ length: 8 }, (_, col) => {
          const r = 26;
          const cx = col * 2 * r - (row % 2 ? 0 : r);
          const cy = 240 + row * 34;
          return (
            <g key={`${row}-${col}`}>
              <path d={`M${cx - r} ${cy + 18}V${cy}a${r} ${r} 0 0 1 ${2 * r} 0V${cy + 18}Z`} fill={bg} stroke="none" />
              <path d={`M${cx - r} ${cy}a${r} ${r} 0 0 1 ${2 * r} 0`} />
              <path d={`M${cx - r * 0.66} ${cy}a${r * 0.66} ${r * 0.66} 0 0 1 ${r * 1.32} 0`} strokeWidth="0.9" />
              <path d={`M${cx - r * 0.33} ${cy}a${r * 0.33} ${r * 0.33} 0 0 1 ${r * 0.66} 0`} strokeWidth="0.9" stroke={row === 0 ? LAV : INK} />
            </g>
          );
        }),
      )}
      {sparkle(60, 60, 4, "s1")}
      {sparkle(250, 160, 3.5, "s2")}
      {flower(40, 150, 3, "f1")}
      {flower(262, 210, 2.6, "f2")}
      {flower(110, 200, 2.4, "f3")}
    </>
  ),
];

/** Line-art covers, like a printed fabric binder: white and lavender lines on the binder color. */
export function CoverArt({ theme, color }: { theme: number; color: string }) {
  return (
    <svg className="cover-art" viewBox="0 0 300 420" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <rect width="300" height="420" fill={color} />
      <g fill="none" stroke={INK} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
        {SCENES[theme % SCENES.length](color)}
      </g>
    </svg>
  );
}

export function CoverFace({ binder }: { binder: Binder }) {
  return (
    <div className="cover-face" style={{ background: binder.color }}>
      {binder.coverArt ? <img className="cover-art" src={binder.coverArt} alt="" /> : <CoverArt theme={binder.theme} color={binder.color} />}
      {binder.coverArt && <div className="cover-scrim" />}
      <div className="cover-label">
        <b>{binder.title || "Untitled binder"}</b>
        {binder.owner && <span>{binder.owner}</span>}
      </div>
      <span className="cover-emboss" />
    </div>
  );
}
