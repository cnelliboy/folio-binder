import { useEffect, useRef } from "react";
import { formatDate, setLogo, type Card, type Db } from "../lib/db";
import { asInfo, defaultVariant, fmtEur, fmtUsd, requestPrices, usePrice, variantLabel } from "../lib/prices";
import { CardImage } from "./CardImage";
import { shortDate } from "../lib/format";
import { useDetails } from "./HoverCard";
import { Icon, TypeIcon } from "./Icon";

type Props = {
  db: Db;
  card: Card;
  variant?: string;
  inBinder: boolean;
  onVariant?: (v: string) => void;
  onAdd: () => void;
  onFindPrintings: () => void;
  onClose: () => void;
};

export function DetailsDrawer({ db, card, variant, inBinder, onVariant, onAdd, onFindPrintings, onClose }: Props) {
  const price = usePrice(card.id);
  const details = useDetails(card);
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    requestPrices([card], { urgent: true });
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [card, onClose]);

  const info = asInfo(price);
  const chosen = info ? (variant && info.tcg?.variants[variant] ? variant : defaultVariant(card, info)) : undefined;
  const printings = card.custom ? 0 : db.cards.filter((c) => c.name === card.name).length;

  return (
    <div className="drawer-scrim" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <section className="drawer" role="dialog" aria-modal="true" aria-label={`${card.name} details`}>
        <button ref={closeRef} className="icon-button drawer-close" onClick={onClose} aria-label="Close details">
          <Icon name="close" size={16} />
        </button>
        <div className="drawer-art">
          <div className="drawer-card">
            <CardImage card={card} size="large" eager />
          </div>
        </div>
        <div className="drawer-body">
          {!card.custom && (
            <div className="drawer-set">
              <img src={setLogo(card.set)} alt={card.set.name} onError={(e) => (e.currentTarget.style.display = "none")} />
              <span>
                {card.set.series} · {formatDate(card.set.releaseDate)}
              </span>
            </div>
          )}
          <h2>
            {card.name} {card.hp > 0 && <small>{card.hp} HP</small>}
          </h2>
          <p className="drawer-sub">
            {card.custom ? "Your photo" : `${card.set.name} · ${card.number}/${card.set.printedTotal}`}
            {card.rarity ? ` · ${card.rarity}` : ""}
          </p>
          <div className="hc-tags">
            {card.types.map((t) => (
              <TypeIcon key={t} type={t} size={20} />
            ))}
            {[card.supertype, ...card.subtypes].filter(Boolean).map((s) => (
              <span key={s} className="tag">
                {s}
              </span>
            ))}
          </div>

          {!card.custom && (
            <section className="drawer-prices">
              <h3>Market value</h3>
              {price === "loading" || price === undefined ? (
                <div className="hc-price loading">
                  <span className="sk sk-l" />
                  <span className="sk sk-s" />
                </div>
              ) : price === "offline" ? (
                <p className="muted">Prices can't load without an internet connection.</p>
              ) : !info ? (
                <p className="muted">No marketplace lists a price for this card right now.</p>
              ) : (
                <>
                  {info.tcg && (
                    <table className="variant-table">
                      <thead>
                        <tr>
                          <th>Printing</th>
                          <th>Market</th>
                          <th>Low</th>
                          <th>High</th>
                        </tr>
                      </thead>
                      <tbody>
                        {Object.entries(info.tcg.variants).map(([k, p]) => (
                          <tr key={k} className={k === chosen ? "chosen" : ""}>
                            <td>
                              {onVariant ? (
                                <label>
                                  <input type="radio" name="variant" checked={k === chosen} onChange={() => onVariant(k)} />
                                  {variantLabel(k)}
                                </label>
                              ) : (
                                variantLabel(k)
                              )}
                            </td>
                            <td>{p.market !== undefined ? fmtUsd(p.market) : p.mid !== undefined ? fmtUsd(p.mid) : "—"}</td>
                            <td>{p.low !== undefined ? fmtUsd(p.low) : "—"}</td>
                            <td>{p.high !== undefined ? fmtUsd(p.high) : "—"}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                  {onVariant && info.tcg && Object.keys(info.tcg.variants).length > 1 && (
                    <p className="field-hint">The printing you pick is the one counted in this binder's value.</p>
                  )}
                  {info.cm && (
                    <div className="cm-row">
                      <span>Cardmarket (EU)</span>
                      {info.cm.trend !== undefined && (
                        <span>
                          Trend <b>{fmtEur(info.cm.trend)}</b>
                        </span>
                      )}
                      {info.cm.avg7 !== undefined && (
                        <span>
                          7-day <b>{fmtEur(info.cm.avg7)}</b>
                        </span>
                      )}
                      {info.cm.avg30 !== undefined && (
                        <span>
                          30-day <b>{fmtEur(info.cm.avg30)}</b>
                        </span>
                      )}
                    </div>
                  )}
                  <p className="hc-source">
                    Prices via {info.source}
                    {info.tcg?.updated ? `, TCGplayer updated ${shortDate(info.tcg.updated)}` : ""}
                    {info.cm?.updated ? `, Cardmarket updated ${shortDate(info.cm.updated)}` : ""}.
                  </p>
                  <div className="market-links">
                    {info.tcg?.url && (
                      <a href={info.tcg.url} target="_blank" rel="noreferrer">
                        TCGplayer <Icon name="external" size={13} />
                      </a>
                    )}
                    {info.cm?.url && (
                      <a href={info.cm.url} target="_blank" rel="noreferrer">
                        Cardmarket <Icon name="external" size={13} />
                      </a>
                    )}
                  </div>
                </>
              )}
            </section>
          )}

          {details && (
            <section className="drawer-text">
              {details.tr && (
                <div className="move-full">
                  <b>Ancient Trait: {details.tr[0]}</b>
                  <p>{details.tr[1]}</p>
                </div>
              )}
              {details.ab?.map((a) => (
                <div key={a[0]} className="move-full">
                  <span className="move-kind">{a[2] || "Ability"}</span>
                  <b>{a[0]}</b>
                  <p>{a[1]}</p>
                </div>
              ))}
              {details.at?.map((a) => (
                <div key={a[0] + a[2]} className="move-full">
                  <div className="move">
                    <span className="cost">
                      {a[1].map((t, i) => (
                        <i key={i} className={`e e${t}`} />
                      ))}
                    </span>
                    <b>{a[0]}</b>
                    <span className="dmg">{a[2]}</span>
                  </div>
                  {a[3] && <p>{a[3]}</p>}
                </div>
              ))}
              {details.ru?.map((r) => (
                <p key={r} className="rule">
                  {r}
                </p>
              ))}
              {(details.wk || details.rs || details.rt) && (
                <div className="wrr">
                  {details.wk && (
                    <span>
                      Weakness <b>{details.wk.map((w) => `${w[0]} ${w[1]}`).join(", ")}</b>
                    </span>
                  )}
                  {details.rs && (
                    <span>
                      Resistance <b>{details.rs.map((w) => `${w[0]} ${w[1]}`).join(", ")}</b>
                    </span>
                  )}
                  {details.rt !== undefined && (
                    <span>
                      Retreat <b>{details.rt}</b>
                    </span>
                  )}
                </div>
              )}
              {details.fl && <p className="flavor">{details.fl}</p>}
            </section>
          )}

          <dl className="hc-facts">
            {card.artist && (
              <>
                <dt>Illustrator</dt>
                <dd>{card.artist}</dd>
              </>
            )}
            {card.dex > 0 && (
              <>
                <dt>Pokédex</dt>
                <dd>#{String(card.dex).padStart(4, "0")}</dd>
              </>
            )}
            {details?.ef && (
              <>
                <dt>Evolves from</dt>
                <dd>{details.ef}</dd>
              </>
            )}
            {details?.lg && (
              <>
                <dt>Legal in</dt>
                <dd>{details.lg.split("").map((l) => ({ S: "Standard", E: "Expanded", U: "Unlimited" })[l]).join(", ")}</dd>
              </>
            )}
            {!card.custom && (
              <>
                <dt>Card id</dt>
                <dd className="mono">{card.id}</dd>
              </>
            )}
          </dl>

          <div className="drawer-actions">
            <button className="button primary" onClick={onAdd}>
              <Icon name="plus" size={15} /> {inBinder ? "Add another copy" : "Add to binder"}
            </button>
            {printings > 1 && (
              <button className="button" onClick={onFindPrintings}>
                <Icon name="layers" size={15} /> All {printings} printings
              </button>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
