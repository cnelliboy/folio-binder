import type { Binder } from "../lib/store";

export const THEMES = ["Forest", "Dusk", "Clay", "Midnight"];

/** Drawn landscape covers, layered like screen-printed binder art. */
export function CoverArt({ theme, color }: { theme: number; color: string }) {
  const id = `ca${theme}`;
  const scenes = [
    // Forest: moonlit pines
    <>
      <defs>
        <linearGradient id={`${id}s`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#1d3a31" />
          <stop offset="1" stopColor="#5d8a6c" />
        </linearGradient>
      </defs>
      <rect width="300" height="420" fill={`url(#${id}s)`} />
      <circle cx="205" cy="92" r="34" fill="#e8e6c8" opacity=".9" />
      <path d="M0 250 60 205l40 25 55-50 60 45 45-30 40 30v195H0Z" fill="#3f6b55" />
      {Array.from({ length: 9 }, (_, i) => {
        const x = i * 38 - 10;
        const h = 90 + ((i * 37) % 50);
        return <path key={i} d={`M${x} 330 ${x + 22} ${330 - h} ${x + 44} 330Z`} fill="#264a3c" />;
      })}
      <path d="M0 320c60-18 120-10 180 0s90 10 120 4v96H0Z" fill="#183428" />
      {Array.from({ length: 7 }, (_, i) => {
        const x = i * 50 - 14;
        const h = 120 + ((i * 53) % 60);
        return <path key={i} d={`M${x} 420 ${x + 28} ${420 - h} ${x + 56} 420Z`} fill="#11271e" />;
      })}
    </>,
    // Dusk: rolling hills
    <>
      <rect width="300" height="420" fill="#6f5a83" />
      <circle cx="90" cy="130" r="44" fill="#f0c6b4" opacity=".85" />
      <ellipse cx="230" cy="420" rx="210" ry="170" fill="#c2a2bc" />
      <ellipse cx="40" cy="430" rx="230" ry="150" fill="#53405d" />
      <ellipse cx="260" cy="460" rx="180" ry="90" fill="#3b2d45" />
    </>,
    // Clay: dunes and a low sun
    <>
      <rect width="300" height="420" fill="#d59b77" />
      <circle cx="205" cy="95" r="40" fill="#f3d8bf" />
      <path d="M0 230c80-40 160 30 300-30v190H0Z" fill="#c07c5c" />
      <path d="M0 290c90 10 170-60 300-20v150H0Z" fill="#8e5342" />
      <path d="M0 360c110-30 190 20 300-10v70H0Z" fill="#6c3c30" />
    </>,
    // Midnight: peaks
    <>
      <rect width="300" height="420" fill="#2b3549" />
      {Array.from({ length: 40 }, (_, i) => (
        <circle key={i} cx={(i * 71) % 300} cy={(i * 37) % 200} r={i % 5 === 0 ? 1.3 : 0.7} fill="#dfe3d0" opacity=".7" />
      ))}
      <circle cx="210" cy="80" r="22" fill="#d8d6bd" />
      <path d="M0 300 70 190l45 60 60-110 70 120 55-70v230H0Z" fill="#44566a" />
      <path d="m175 140 22 40-14-6-8 16-10-22Z" fill="#c9d0d6" opacity=".8" />
      <path d="M0 340 90 260l70 60 70-40 70 50v110H0Z" fill="#202d3b" />
    </>,
  ];
  return (
    <svg className="cover-art" viewBox="0 0 300 420" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      {scenes[theme % 4]}
      <rect width="300" height="420" fill={color} opacity=".18" style={{ mixBlendMode: "multiply" }} />
    </svg>
  );
}

export function CoverFace({ binder }: { binder: Binder }) {
  return (
    <div className="cover-face" style={{ background: binder.color }}>
      {binder.coverArt ? <img className="cover-art" src={binder.coverArt} alt="" /> : <CoverArt theme={binder.theme} color={binder.color} />}
      <div className="cover-scrim" />
      <div className="cover-text">
        <span className="cover-small">THE PERSONAL COLLECTION{binder.owner ? ` OF ${binder.owner.toUpperCase()}` : ""}</span>
        <div>
          <span className="cover-line" />
          <h2>{binder.title || "Untitled binder"}</h2>
          {binder.description && <p>{binder.description}</p>}
        </div>
        <span className="cover-bottom">
          FOLIO <span>VOL. 01</span>
        </span>
      </div>
      <span className="cover-emboss" />
    </div>
  );
}
