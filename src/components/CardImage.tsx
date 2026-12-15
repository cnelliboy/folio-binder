import { memo, useLayoutEffect, useRef, useState } from "react";
import { cardImages, TYPE_COLORS, type Card } from "../lib/db";
import { reportImage, useRetryToken } from "../lib/net";

/**
 * Card art. Tries each image host in turn (pokemontcg.io → Scrydex → TCGdex → an image relay);
 * if none can be reached it draws a stand-in with the card's name and set.
 */
export const CardImage = memo(function CardImage({ card, size = "small", eager = false }: { card: Card; size?: "small" | "large"; eager?: boolean }) {
  const retry = useRetryToken();
  const key = `${card.id}|${size}|${retry}`;
  const [st, setSt] = useState({ key, i: 0, ok: false, failed: false });
  const imgRef = useRef<HTMLImageElement>(null);
  const cur = st.key === key ? st : { key, i: 0, ok: false, failed: false };
  if (cur !== st) setSt(cur);
  const chain = cardImages(card, size);

  // cached images are already complete: show them without a fade
  useLayoutEffect(() => {
    const img = imgRef.current;
    if (img && img.complete && img.naturalWidth > 0 && !cur.ok) setSt((s) => ({ ...s, ok: true }));
  });

  if (cur.failed) return <CardStandIn card={card} />;
  return (
    <span className={`card-img ${cur.ok ? "ok" : ""}`}>
      <img
        ref={imgRef}
        src={chain[cur.i]}
        alt={`${card.name}, ${card.set.name} ${card.number}`}
        loading={eager ? "eager" : "lazy"}
        // Binder pockets decode with the page: an async decode let a turned page show empty sleeves for a moment.
        decoding={eager ? "sync" : "async"}
        referrerPolicy="no-referrer"
        draggable={false}
        onLoad={() => {
          if (!card.custom) reportImage(true);
          setSt((s) => (s.key === key ? { ...s, ok: true } : s));
        }}
        onError={() => {
          setSt((s) => {
            if (s.key !== key) return s;
            if (s.i + 1 < chain.length) return { ...s, i: s.i + 1 };
            reportImage(false);
            return { ...s, failed: true };
          });
        }}
      />
    </span>
  );
});

/** Drawn when no image host can be reached (offline, or a brand-new card). */
export function CardStandIn({ card }: { card: Card }) {
  const color = TYPE_COLORS[card.types[0]] ?? (card.supertype === "Trainer" ? "#8d8a7a" : "#9aa38f");
  return (
    <span className="card-standin" style={{ ["--t" as string]: color }}>
      <span className="standin-top">
        <b>{card.name}</b>
        {card.hp > 0 && <em>{card.hp} HP</em>}
      </span>
      <span className="standin-art" />
      <span className="standin-meta">
        {card.set.name}
        <br />
        {card.number}
        {card.set.printedTotal ? `/${card.set.printedTotal}` : ""} {card.rarity ? `· ${card.rarity}` : ""}
      </span>
    </span>
  );
}
