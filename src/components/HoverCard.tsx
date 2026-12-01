import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { formatDate, loadDetails, setSymbol, type Card, type CardDetails } from "../lib/db";
import { useHover } from "../lib/hover";
import { asInfo, defaultVariant, fmtEur, fmtUsd, usePrice, variantLabel, type PriceInfo } from "../lib/prices";
import { CardImage } from "./CardImage";
import { Icon, TypeIcon } from "./Icon";

/** Card text: from the bundled per-set files when present, otherwise from the price API's answer. */
export function useDetails(card: Card | undefined) {
  const [d, setD] = useState<{ id: string; v: CardDetails | null } | null>(null);
  const fromApi = asInfo(usePrice(card?.id))?.details;
  useEffect(() => {
    if (!card) return;
    let live = true;
    void loadDetails(card).then((v) => live && setD({ id: card.id, v }));
    return () => {
      live = false;
    };
  }, [card]);
  const local = d && card && d.id === card.id ? d.v : undefined;
  return local ?? fromApi ?? (local === null ? null : undefined);
}

export function HoverCard() {
  const h = useHover();
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number; side: "left" | "right" } | null>(null);

  useLayoutEffect(() => {
    if (!h || !ref.current) return setPos(null);
    const el = ref.current;
    const w = el.offsetWidth;
    const ht = el.offsetHeight;
    const gap = 14;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const r = h.rect;
    let side: "left" | "right" = r.right + gap + w <= vw - 8 ? "right" : "left";
    let left = side === "right" ? r.right + gap : r.left - gap - w;
    if (left < 8) {
      side = "right";
      left = Math.max(8, Math.min(vw - w - 8, r.left + r.width / 2 - w / 2));
    }
    const top = Math.max(8, Math.min(vh - ht - 8, r.top + r.height / 2 - ht / 2));
    setPos({ left, top, side });
  }, [h]);

  if (!h) return null;
  return createPortal(
    <div
      ref={ref}
      className={`hover-card ${pos ? "shown" : ""} from-${pos?.side ?? "right"}`}
      style={pos ? { left: pos.left, top: pos.top } : { left: -9999, top: 0 }}
      role="tooltip"
    >
      <HoverBody card={h.card} variant={h.variant} />
    </div>,
    document.body,
  );
}

function HoverBody({ card, variant }: { card: Card; variant?: string }) {
  const price = usePrice(card.id);
  const details = useDetails(card);
  const info = asInfo(price);
  return (
    <>
      <div className="hc-art">
        <CardImage card={card} eager />
      </div>
      <div className="hc-body">
        <div className="hc-set">
          {!card.custom && <img src={setSymbol(card.set)} alt="" onError={(e) => (e.currentTarget.style.display = "none")} />}
          <span>{card.set.name}</span>
          <span className="hc-num">
            {card.number}
            {card.set.printedTotal ? `/${card.set.printedTotal}` : ""}
          </span>
        </div>
        <h3>
          {card.name}
          {card.hp > 0 && <small>{card.hp} HP</small>}
        </h3>
        <div className="hc-tags">
          {card.types.map((t) => (
            <TypeIcon key={t} type={t} size={18} />
          ))}
          {card.rarity && <span className="tag rarity">{card.rarity}</span>}
          {card.subtypes.slice(0, 2).map((s) => (
            <span key={s} className="tag">
              {s}
            </span>
          ))}
        </div>

        <PriceBlock card={card} price={price} info={info} variant={variant} />

        {details && (details.ab?.length || details.at?.length || details.ru?.length) ? (
          <div className="hc-moves">
            {details.ab?.slice(0, 1).map((a) => (
              <div key={a[0]} className="move ability">
                <span className="move-kind">{a[2] || "Ability"}</span>
                <b>{a[0]}</b>
              </div>
            ))}
            {details.at?.slice(0, 3).map((a) => (
              <div key={a[0]} className="move">
                <span className="cost">
                  {a[1].map((t, i) => (
                    <i key={i} className={`e e${t}`} />
                  ))}
                </span>
                <b>{a[0]}</b>
                <span className="dmg">{a[2]}</span>
              </div>
            ))}
            {!details.at?.length && !details.ab?.length && details.ru?.[0] && <p className="rule">{details.ru[0]}</p>}
          </div>
        ) : null}

        <dl className="hc-facts">
          {card.artist && (
            <>
              <dt>Illustrator</dt>
              <dd>{card.artist}</dd>
            </>
          )}
          <dt>Released</dt>
          <dd>{formatDate(card.set.releaseDate)}</dd>
          {card.dex > 0 && (
            <>
              <dt>Pokédex</dt>
              <dd>#{String(card.dex).padStart(4, "0")}</dd>
            </>
          )}
          {details?.rm && (
            <>
              <dt>Regulation</dt>
              <dd>{details.rm}</dd>
            </>
          )}
        </dl>
      </div>
    </>
  );
}

function PriceBlock({ card, price, info, variant }: { card: Card; price: ReturnType<typeof usePrice>; info?: PriceInfo; variant?: string }) {
  if (card.custom) return <div className="hc-price muted">Your own photo · no market price</div>;
  if (price === "offline")
    return <div className="hc-price muted">Prices can't load without an internet connection.</div>;
  if (price === "loading" || price === undefined)
    return (
      <div className="hc-price loading">
        <span className="sk sk-l" />
        <span className="sk sk-s" />
      </div>
    );
  if (!info)
    return (
      <div className="hc-price muted">
        No market price listed for this card yet.
      </div>
    );
  const v = variant && info.tcg?.variants[variant] ? variant : defaultVariant(card, info);
  const main = v ? info.tcg?.variants[v] : undefined;
  const mainVal = main ? (main.market ?? main.mid ?? main.low) : undefined;
  const others = Object.entries(info.tcg?.variants ?? {}).filter(([k]) => k !== v);
  const cm = info.cm;
  const momentum = cm?.avg7 && cm?.avg30 ? (cm.avg7 - cm.avg30) / cm.avg30 : undefined;
  return (
    <div className="hc-price">
      {mainVal !== undefined ? (
        <>
          <div className="hc-market">
            <span className="label">
              Market value{v ? ` · ${variantLabel(v)}` : ""}
            </span>
            <strong>{fmtUsd(mainVal)}</strong>
          </div>
          {main && (main.low || main.high) && (
            <div className="hc-range">
              {main.low !== undefined && (
                <span>
                  Low <b>{fmtUsd(main.low)}</b>
                </span>
              )}
              {main.mid !== undefined && (
                <span>
                  Mid <b>{fmtUsd(main.mid)}</b>
                </span>
              )}
              {main.high !== undefined && (
                <span>
                  High <b>{fmtUsd(main.high)}</b>
                </span>
              )}
            </div>
          )}
        </>
      ) : (
        cm && (
          <div className="hc-market">
            <span className="label">Cardmarket trend</span>
            <strong>{fmtEur(cm.trend ?? cm.avg ?? 0)}</strong>
          </div>
        )
      )}
      {others.length > 0 && (
        <div className="hc-variants">
          {others.slice(0, 3).map(([k, p]) => (
            <span key={k}>
              {variantLabel(k)} <b>{fmtUsd(p.market ?? p.mid ?? p.low ?? 0)}</b>
            </span>
          ))}
        </div>
      )}
      {cm && mainVal !== undefined && (cm.trend || cm.avg30) && (
        <div className="hc-cm">
          <span>
            Cardmarket {cm.trend ? <b>{fmtEur(cm.trend)}</b> : null}
            {cm.avg30 ? <> · 30-day avg {fmtEur(cm.avg30)}</> : null}
          </span>
          {momentum !== undefined && Math.abs(momentum) >= 0.01 && (
            <span className={`momentum ${momentum > 0 ? "up" : "down"}`}>
              <Icon name="trend" size={12} />
              {momentum > 0 ? "+" : ""}
              {Math.round(momentum * 100)}% this week
            </span>
          )}
        </div>
      )}
      <div className="hc-source">
        {info.tcg ? "TCGplayer" : "Cardmarket"} via {info.source}
        {info.tcg?.updated || info.cm?.updated ? ` · updated ${shortDate(info.tcg?.updated ?? info.cm?.updated ?? "")}` : ""}
      </div>
    </div>
  );
}

export function shortDate(s: string) {
  const d = new Date(s.replace(/\//g, "-"));
  if (isNaN(d.getTime())) return s;
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}
