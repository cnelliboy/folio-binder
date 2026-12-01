import { useRef, useState } from "react";
import { type Card } from "../lib/db";
import { fmtEur, fmtUsd, variantLabel } from "../lib/prices";
import { DEFAULT_HW, PRESETS, REASON_TEXT, type Hardware, type SafetyReport } from "../lib/safety";
import type { Binder, PageStyle } from "../lib/store";
import type { BinderValue } from "../lib/value";
import { CardImage } from "./CardImage";
import { CoverArt, THEMES } from "./Cover";
import { Icon } from "./Icon";

type Props = {
  binder: Binder;
  value: BinderValue;
  safety: SafetyReport;
  onMakeSafer: () => void;
  onShowRisk: () => void;
  tab: string;
  setTab: (t: string) => void;
  onPatch: (p: Partial<Binder>) => void;
  onSize: (n: 4 | 9 | 12) => void;
  onCoverUpload: (f: File) => void;
  onJump: (spread: number, card?: Card) => void;
  onRefresh: () => void;
  onDetails: (card: Card, page: number, slot: number) => void;
  onExport: () => void;
  onImport: (f: File) => void;
  onDelete: () => void;
  showCover: () => void;
};

const COLORS = ["#294d43", "#343e57", "#79658a", "#ba775c", "#b9a889", "#292b2a", "#8a2f35"];
const STYLES: [PageStyle, string, string][] = [
  ["sage", "Sage", "Soft pages, like your sketch"],
  ["black", "Black", "Pro binder, cards pop"],
  ["clear", "Clear", "See-through sleeves"],
];

export function Sidebar(p: Props) {
  return (
    <aside className="customizer" aria-label="Binder settings and value">
      <div className="inspector-tabs" role="tablist">
        {["Value", "Safety", "Design", "Details"].map((t) => (
          <button key={t} role="tab" aria-selected={p.tab === t} className={p.tab === t ? "active" : ""} onClick={() => p.setTab(t)}>
            {t}
          </button>
        ))}
      </div>
      {p.tab === "Value" ? (
        <ValueTab {...p} />
      ) : p.tab === "Safety" ? (
        <SafetyTab {...p} />
      ) : p.tab === "Design" ? (
        <DesignTab {...p} />
      ) : (
        <DetailsTab {...p} />
      )}
    </aside>
  );
}

function ValueTab({ value, onJump, onRefresh, onDetails }: Props) {
  const top = [...value.holdings].filter((h) => h.usd !== undefined).sort((a, b) => b.usd! - a.usd!).slice(0, 8);
  const max = Math.max(1, ...value.perSpread);
  return (
    <div className="value-tab">
      <div className="value-hero">
        <span className="label">Binder value</span>
        <strong>{value.cards > 0 && value.priced === 0 ? "$ —" : fmtUsd(value.total)}</strong>
        <span className="value-sub">
          {value.cards === 0
            ? "Add cards to see what your binder is worth."
            : `${value.priced} of ${value.cards} card${value.cards === 1 ? "" : "s"} priced at TCGplayer market`}
          {value.loading > 0 && (
            <>
              {" "}
              · <span className="spinner inline" /> {value.loading} loading
            </>
          )}
        </span>
        {value.eurOnly > 0 && (
          <span className="value-note">
            +{fmtEur(value.eurTotal)} from {value.eurOnly} card{value.eurOnly === 1 ? "" : "s"} only listed on Cardmarket
          </span>
        )}
        {value.unpriced > 0 && <span className="value-note">{value.unpriced} with no market listing</span>}
        {value.offline > 0 && <span className="value-note">{value.offline} waiting for an internet connection</span>}
        <button className="text-button" onClick={onRefresh}>
          <Icon name="refresh" size={13} /> Refresh prices
        </button>
      </div>

      {value.cards > 0 && (
        <>
          <section className="control-section">
            <div className="control-title">
              <h3>Most valuable</h3>
            </div>
            <ol className="top-cards">
              {top.map((h) => (
                <li key={`${h.page}-${h.slot}`}>
                  <button onClick={() => onJump(Math.floor(h.page / 2), h.card)} title="Turn to this card">
                    <span className="thumb">
                      <CardImage card={h.card} />
                    </span>
                    <span className="tc-name">
                      <b>{h.card.name}</b>
                      <small>
                        {h.card.set.name} · {h.variant ? variantLabel(h.variant) : h.card.number}
                      </small>
                    </span>
                    <span className="tc-val">{fmtUsd(h.usd!)}</span>
                  </button>
                  <button className="tc-info" aria-label={`Details for ${h.card.name}`} onClick={() => onDetails(h.card, h.page, h.slot)}>
                    <Icon name="info" size={14} />
                  </button>
                </li>
              ))}
              {!top.length && <li className="muted">Prices appear here as they load.</li>}
            </ol>
          </section>
          <section className="control-section">
            <div className="control-title">
              <h3>By spread</h3>
            </div>
            <div className="spread-bars">
              {value.perSpread.map((v, i) => (
                <button key={i} onClick={() => onJump(i)} title={`Turn to pages ${i * 2 + 1}–${i * 2 + 2}`}>
                  <span className="sb-label">
                    {i * 2 + 1}–{i * 2 + 2}
                  </span>
                  <span className="sb-track">
                    <span style={{ width: `${(v / max) * 100}%` }} />
                  </span>
                  <span className="sb-val">{v ? fmtUsd(v, true) : "—"}</span>
                </button>
              ))}
            </div>
          </section>
        </>
      )}
      <p className="details-note">
        Market value is TCGplayer's market price for the printing shown, in US dollars. Prices refresh every 12 hours while you use folio.
      </p>
    </div>
  );
}

function SafetyTab({ binder, safety, onPatch, onMakeSafer, onJump, onShowRisk }: Props) {
  const hw = binder.hardware ?? DEFAULT_HW;
  const preset = PRESETS.find((x) => x.hw.kind === hw.kind && x.hw.capacity === hw.capacity)?.id ?? "custom";
  const set = (patch: Partial<Hardware>) => onPatch({ hardware: { ...hw, ...patch } });
  const movable = safety.atRisk.filter((a) => a.usd >= 1).length;
  return (
    <div className="safety-tab">
      <div className="safety-hero">
        <div className={`safety-score ${safety.score >= 90 ? "good" : safety.score >= 60 ? "ok" : "bad"}`}>
          <strong>{safety.score}</strong>
          <span>/100</span>
        </div>
        <div>
          <b>{safety.valueAtRisk > 0 ? `${fmtUsd(safety.valueAtRisk)} sits in risky pockets` : "Nothing valuable in a risky pocket"}</b>
          <small>How well this layout protects what it's worth. 100 means every card of value sits where it can't get dinged.</small>
        </div>
      </div>

      <section className="control-section">
        <div className="control-title">
          <h3>Your physical binder</h3>
        </div>
        <label className="field">
          <span>Binder</span>
          <select
            value={preset}
            onChange={(e) => {
              const pr = PRESETS.find((x) => x.id === e.target.value);
              if (pr) set(pr.hw);
            }}
          >
            {PRESETS.map((pr) => (
              <option key={pr.id} value={pr.id}>
                {pr.label}
              </option>
            ))}
            {preset === "custom" && <option value="custom">Custom</option>}
          </select>
        </label>
        <div className="seg-row">
          <span>Pockets load from</span>
          <div className="seg">
            {(["side", "top"] as const).map((v) => (
              <button key={v} className={hw.loading === v ? "on" : ""} onClick={() => set({ loading: v })}>
                {v === "side" ? "Side" : "Top"}
              </button>
            ))}
          </div>
        </div>
        <div className="seg-row">
          <span>Kept on the shelf</span>
          <div className="seg">
            {(["upright", "flat"] as const).map((v) => (
              <button key={v} className={hw.storage === v ? "on" : ""} onClick={() => set({ storage: v })}>
                {v === "upright" ? "Upright" : "Lying flat"}
              </button>
            ))}
          </div>
        </div>
        <div className="fill-meter" title={`${safety.cardCount} of ${hw.capacity} cards`}>
          <span style={{ width: `${Math.min(100, safety.fill * 100)}%` }} className={safety.fill > 1 ? "over" : ""} />
        </div>
        <p className="field-hint">
          {safety.cardCount} cards in a {hw.capacity}-card binder ({Math.round(safety.fill * 100)}% full).
        </p>
      </section>

      {safety.warnings.length > 0 && (
        <section className="control-section">
          {safety.warnings.map((w) => (
            <div key={w.id} className={`warning ${w.level}`}>
              <b>{w.title}</b>
              <p>{w.detail}</p>
            </div>
          ))}
        </section>
      )}

      <section className="control-section">
        <div className="control-title">
          <h3>Cards in risky pockets</h3>
          <button className="text-button" onClick={onShowRisk}>
            Show on binder
          </button>
        </div>
        {safety.atRisk.length === 0 ? (
          <p className="muted small">
            {hw.kind === "zip" ? "Zip binders have no rings to press into cards, so every pocket counts as safe." : "Every card is in a safe pocket."}
          </p>
        ) : (
          <ol className="top-cards">
            {safety.atRisk.slice(0, 6).map((a) => (
              <li key={`${a.page}-${a.slot}`}>
                <button onClick={() => onJump(Math.floor(a.page / 2), a.card)} title={a.risk.reasons.map((r) => REASON_TEXT[r]).join(". ")}>
                  <span className="thumb">
                    <CardImage card={a.card} />
                  </span>
                  <span className="tc-name">
                    <b>{a.card.name}</b>
                    <small>
                      Page {a.page + 1} · {a.risk.reasons.map((r) => (r === "spine" ? "by the rings" : r === "outer" ? "outer page" : "bottom row")).join(", ")}
                    </small>
                  </span>
                  <span className="tc-val">{a.usd ? fmtUsd(a.usd) : "—"}</span>
                </button>
              </li>
            ))}
          </ol>
        )}
        {movable > 0 && (
          <>
            <button className="button primary wide" onClick={onMakeSafer}>
              Move valuables to safe pockets
            </button>
            <p className="field-hint">Swaps each valuable card with the cheapest card in a safe pocket nearby. This changes your card order; undo with ⌘Z.</p>
          </>
        )}
      </section>
    </div>
  );
}

function DesignTab({ binder, onPatch, onSize, onCoverUpload, showCover }: Props) {
  const fileRef = useRef<HTMLInputElement>(null);
  return (
    <>
      <section className="control-section">
        <div className="control-title">
          <h3>Cover art</h3>
          <button className="text-button" onClick={showCover}>
            View cover <Icon name="chevron" size={12} />
          </button>
        </div>
        <div className="theme-options">
          {THEMES.map((t, i) => {
            const on = binder.theme === i && !binder.coverArt;
            return (
              <button key={t} className={on ? "active" : ""} aria-pressed={on} onClick={() => onPatch({ theme: i, coverArt: undefined })}>
                <span className="theme-swatch">
                  <CoverArt theme={i} color={binder.color} />
                  {on && <Icon name="check" size={13} />}
                </span>
                {t}
              </button>
            );
          })}
        </div>
        <input
          type="file"
          accept="image/*"
          hidden
          ref={fileRef}
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (f) onCoverUpload(f);
          }}
        />
        <button className="upload-button" onClick={() => fileRef.current?.click()}>
          <Icon name="upload" size={15} />
          {binder.coverArt ? "Replace your artwork" : "Upload your own art"}
        </button>
      </section>
      <section className="control-section">
        <div className="control-title">
          <h3>Binder color</h3>
        </div>
        <div className="color-options">
          {COLORS.map((c) => (
            <button
              key={c}
              style={{ background: c }}
              className={binder.color === c ? "active" : ""}
              aria-label={`Binder color ${c}`}
              aria-pressed={binder.color === c}
              onClick={() => onPatch({ color: c })}
            >
              {binder.color === c && <Icon name="check" size={14} />}
            </button>
          ))}
          <label className="custom-color" title="Choose any color">
            <Icon name="plus" size={15} />
            <input type="color" aria-label="Custom binder color" value={binder.color} onChange={(e) => onPatch({ color: e.target.value })} />
          </label>
        </div>
      </section>
      <section className="control-section">
        <div className="control-title">
          <h3>Pages</h3>
        </div>
        <div className="style-options">
          {STYLES.map(([k, l, d]) => (
            <button key={k} className={binder.pageStyle === k ? "active" : ""} aria-pressed={binder.pageStyle === k} onClick={() => onPatch({ pageStyle: k })}>
              <span className={`style-swatch ${k}`} />
              <b>{l}</b>
              <small>{d}</small>
            </button>
          ))}
        </div>
      </section>
      <section className="control-section">
        <div className="control-title">
          <h3>Pockets per page</h3>
        </div>
        <div className="size-options">
          {([4, 9, 12] as const).map((n) => (
            <button key={n} className={binder.size === n ? "active" : ""} aria-pressed={binder.size === n} onClick={() => onSize(n)}>
              <span className="mini-grid" style={{ gridTemplateColumns: `repeat(${n === 4 ? 2 : n === 9 ? 3 : 4}, 1fr)` }}>
                {Array.from({ length: n }, (_, i) => (
                  <i key={i} />
                ))}
              </span>
              <b>{n} pockets</b>
              <small>{n === 4 ? "2 × 2" : n === 9 ? "3 × 3" : "4 × 3"}</small>
            </button>
          ))}
        </div>
        <p className="field-hint">Changing this re-flows your cards. Nothing is removed.</p>
      </section>
    </>
  );
}

function DetailsTab({ binder, value, onPatch, onExport, onImport, onDelete }: Props) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [confirm, setConfirm] = useState(false);
  return (
    <div className="details-panel">
      <label>
        Binder name
        <input maxLength={48} value={binder.title} onChange={(e) => onPatch({ title: e.target.value })} placeholder="Name your binder" />
      </label>
      <label>
        Collector name on the cover
        <input maxLength={40} value={binder.owner ?? ""} onChange={(e) => onPatch({ owner: e.target.value })} placeholder="Your name" />
      </label>
      <label>
        A little about this binder
        <textarea maxLength={180} rows={3} value={binder.description} onChange={(e) => onPatch({ description: e.target.value })} />
      </label>
      <div className="binder-stats">
        <span>
          Cards<b>{value.cards}</b>
        </span>
        <span>
          Pages<b>{binder.pages.length}</b>
        </span>
        <span>
          Empty<b>{binder.pages.length * binder.size - value.cards}</b>
        </span>
      </div>
      <div className="details-actions">
        <button className="button" onClick={onExport}>
          <Icon name="download" size={15} /> Export binder
        </button>
        <button className="button" onClick={() => fileRef.current?.click()}>
          <Icon name="upload" size={15} /> Import
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (f) onImport(f);
          }}
        />
      </div>
      <p className="details-note">Binders save in this browser automatically. Export a copy to move one to another device.</p>
      <div className="danger">
        {confirm ? (
          <>
            <span>Delete “{binder.title || "Untitled binder"}” for good?</span>
            <button className="button danger-button" onClick={onDelete}>
              Delete
            </button>
            <button className="button" onClick={() => setConfirm(false)}>
              Keep it
            </button>
          </>
        ) : (
          <button className="text-button danger-link" onClick={() => setConfirm(true)}>
            <Icon name="trash" size={13} /> Delete this binder
          </button>
        )}
      </div>
    </div>
  );
}
