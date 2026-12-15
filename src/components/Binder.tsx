import {
  createContext,
  memo,
  useCallback,
  useContext,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type DragEvent,
  type PointerEvent as RPointerEvent,
  type Ref,
} from "react";
import { cardImage, isFoil, type Card } from "../lib/db";
import { heat, money } from "../lib/format";
import { hoverCard, suppressHover, unhoverCard } from "../lib/hover";
import { isNetBlocked } from "../lib/net";
import { fmtUsd, usePriceVersion, valueOf } from "../lib/prices";
import { playFlip, playLand, playPull } from "../lib/sound";
import type { Binder, Slot } from "../lib/store";
import { CardImage } from "./CardImage";
import { CoverFace } from "./Cover";
import { Icon } from "./Icon";
import { CARD_MIME } from "./Library";

export const POCKET_MIME = "application/x-folio-pocket";
export type Spot = { page: number; slot: number };
export type BookApi = {
  flipTo: (spread: number) => void;
  next: () => void;
  prev: () => void;
  busy: () => boolean;
  spread: () => number;
  stage: () => HTMLElement | null;
};
export type Lens = "none" | "value";

type Ctx = {
  binder: Binder;
  resolve: (id: string) => Card | undefined;
  preview: boolean;
  selected: string | null;
  moving: Spot | null;
  dragging: boolean;
  lastPlaced: (Spot & { t: number }) | null;
  onPlace: (to: Spot, cardId: string, from?: Spot) => void;
  onPick: (at: Spot) => void;
  onRemove: (at: Spot) => void;
  onDetails: (card: Card, at: Spot) => void;
  onPocketDrag: (from: Spot | null) => void;
  onHint: (msg: string) => void;
  lens: Lens;
};
const BookCtx = createContext<Ctx>(null!);

// ---------- geometry (in pocket-width units) ----------
const CARD_AR = 63 / 88;
const GAP_X = 0.075;
const GAP_Y = 0.09;
const PAD = { top: 0.2, bottom: 0.36, outer: 0.27, spine: 0.32 };
const FRAME = 14; // binder board visible around the pages (px)
const SPINE = 30; // gap between pages for the ring mechanism (px)

export function gridFor(size: number) {
  return size === 4 ? { cols: 2, rows: 2 } : size === 12 ? { cols: 4, rows: 3 } : { cols: 3, rows: 3 };
}
function pageUnits(size: number) {
  const { cols, rows } = gridFor(size);
  return {
    w: cols + (cols - 1) * GAP_X + PAD.outer + PAD.spine,
    h: rows / CARD_AR + (rows - 1) * GAP_Y + PAD.top + PAD.bottom,
  };
}

type FlipState = { from: number; dir: 1 | -1; dragging: boolean; fast: boolean };
const easeInOut = (k: number) => (k < 0.5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2);
const easeOut = (k: number) => 1 - (1 - k) ** 3;
/** How long one page turn takes (ms): a normal turn, and each page while riffling to a far page. */
export const TURN_MS = 380;
export const RIFFLE_MS = 170;

type Props = Omit<Ctx, "onHint"> & {
  spread: number;
  onSpread: (s: number) => void;
  onHint: (msg: string) => void;
  apiRef?: Ref<BookApi>;
};

export function BinderBook(props: Props) {
  const { binder, spread, onSpread, apiRef } = props;
  const pages = binder.pages;
  const lastSpread = pages.length / 2 - 1;
  const stageRef = useRef<HTMLDivElement>(null);
  const bookRef = useRef<HTMLDivElement>(null);
    const [geo, setGeo] = useState({ u: 60, pw: 220, ph: 300 });
  const [flip, setFlip] = useState<FlipState | null>(null);
  const flipRef = useRef<FlipState | null>(null);
  const tRef = useRef(0);
  const spreadRef = useRef(spread);
  const goalRef = useRef(spread);
  const rafRef = useRef(0);
  spreadRef.current = flip ? spreadRef.current : spread;

  // ----- fit the spread into the available space -----
  useLayoutEffect(() => {
    const el = stageRef.current!;
    const measure = () => {
      const units = pageUnits(binder.size);
      const aw = el.clientWidth - 8;
      const ah = Math.max(260, el.clientHeight - 8);
      const u = Math.max(18, Math.min((aw - 2 * FRAME - SPINE) / (2 * units.w), (ah - 2 * FRAME) / units.h));
      setGeo({ u, pw: u * units.w, ph: u * units.h });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [binder.size]);

  const halfW = geo.pw + SPINE / 2;
  const bookW = 2 * halfW + 2 * FRAME;
  const bookH = geo.ph + 2 * FRAME;

  // ----- painting a flip frame: styles go straight onto the turning leaf and its two shadows,
  // so the browser never has to re-check the rest of the binder while a page turns -----
  const leafRef = useRef<HTMLDivElement>(null);
  const castL = useRef<HTMLSpanElement>(null);
  const castR = useRef<HTMLSpanElement>(null);
  const paint = useCallback(
    (t: number) => {
      const fs = flipRef.current;
      if (!fs) return;
      tRef.current = t;
      const rot = fs.dir === 1 ? -180 * t : -180 * (1 - t);
      const a = (-rot * Math.PI) / 180; // 0 = lying right, π = lying left
      const lift = Math.sin(a);
      const edge = Math.cos(a) * halfW;
      const leaf = leafRef.current;
      if (leaf) {
        leaf.style.transform = `translateZ(1px) rotateY(${rot.toFixed(2)}deg)`;
        // Show exactly one side. Browsers don't always honour backface-visibility for card
        // pictures inside the page, which let the old page's cards show through the new one.
        const faces = leaf.querySelectorAll<HTMLElement>(":scope > .face");
        const showingBack = rot < -90;
        if (faces[0]) faces[0].style.visibility = showingBack ? "hidden" : "visible";
        if (faces[1]) faces[1].style.visibility = showingBack ? "visible" : "hidden";
        const shades = leaf.querySelectorAll<HTMLElement>(".shade");
        if (shades[0]) shades[0].style.opacity = (Math.max(0, -Math.cos(a)) * 0.35 + lift * 0.18).toFixed(3);
        if (shades[1]) shades[1].style.opacity = (Math.max(0, Math.cos(a)) * 0.35 + lift * 0.18).toFixed(3);
        leaf.querySelectorAll<HTMLElement>(".gloss").forEach((g) => {
          g.style.opacity = lift.toFixed(3);
          g.style.transform = `translateX(${(t * 260 - 110).toFixed(1)}%)`;
        });
      }
      const w = `${(24 + lift * 90).toFixed(0)}px`;
      if (castR.current) {
        castR.current.style.left = `${(Math.max(0, edge) - SPINE / 2).toFixed(1)}px`;
        castR.current.style.width = w;
        castR.current.style.opacity = edge > 0 ? (lift * 0.9).toFixed(3) : "0";
      }
      if (castL.current) {
        castL.current.style.right = `${(Math.max(0, -edge) - SPINE / 2).toFixed(1)}px`;
        castL.current.style.width = w;
        castL.current.style.opacity = edge < 0 ? (lift * 0.9).toFixed(3) : "0";
      }
    },
    [halfW],
  );

  const canFlip = (dir: 1 | -1, from = spreadRef.current) => (dir === 1 ? from < lastSpread : from > -1);

  const finish = useCallback(
    (fs: FlipState, committed: boolean) => {
      flipRef.current = null;
      setFlip(null);
      suppressHover(false);
      if (committed) {
        const next = fs.from + fs.dir;
        spreadRef.current = next;
        onSpread(next);
        if (!fs.fast) playLand();
        // keep riffling toward a far target
        if (next !== goalRef.current) {
          const dir = goalRef.current > next ? 1 : -1;
          requestAnimationFrame(() => startAuto(dir, true, next));
        }
      } else goalRef.current = spreadRef.current;
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [onSpread],
  );

  const animate = useCallback(
    (to: 0 | 1, ms: number, ease: (k: number) => number) => {
      cancelAnimationFrame(rafRef.current);
      const fs = flipRef.current;
      if (!fs) return;
      const from = tRef.current;
      // Time from the first frame, on the frame clock itself, so the turn runs for exactly `ms`.
      let t0 = -1;
      const step = (now: number) => {
        if (t0 < 0) t0 = now;
        const k = Math.min(1, (now - t0) / ms);
        paint(from + (to - from) * ease(k));
        if (k < 1) rafRef.current = requestAnimationFrame(step);
        else finish(fs, to === 1);
      };
      rafRef.current = requestAnimationFrame(step);
    },
    [paint, finish],
  );

  const begin = (dir: 1 | -1, dragging: boolean, fast: boolean, from = spreadRef.current) => {
    const fs: FlipState = { from, dir, dragging, fast };
    flipRef.current = fs;
    tRef.current = 0;
    suppressHover(true);
    setFlip(fs);
    return fs;
  };

  // Called through finish → riffle; kept in a ref so finish can see the latest version.
  const startAutoRef = useRef<(dir: 1 | -1, fast: boolean, from?: number) => void>(() => {});
  function startAuto(dir: 1 | -1, fast: boolean, from?: number) {
    startAutoRef.current(dir, fast, from);
  }
  startAutoRef.current = (dir, fast, from = spreadRef.current) => {
    if (flipRef.current || !canFlip(dir, from)) return;
    begin(dir, false, fast, from);
    playFlip(fast ? 2 : 1);
    animate(1, fast ? RIFFLE_MS : TURN_MS, fast ? easeOut : easeInOut);
  };

  useLayoutEffect(() => {
    if (flip) paint(tRef.current);
  }, [flip, paint]);
  useEffect(() => () => cancelAnimationFrame(rafRef.current), []);

  const flipTo = useCallback(
    (target: number) => {
      target = Math.max(-1, Math.min(lastSpread, target));
      goalRef.current = target;
      if (flipRef.current) return;
      const s = spreadRef.current;
      if (target === s) return;
      const dir = target > s ? 1 : -1;
      const dist = Math.abs(target - s);
      if (dist > 2) {
        // jump most of the way, then riffle the last two pages so it still feels like paging through
        const near = target - dir * 2;
        spreadRef.current = near;
        onSpread(near);
        requestAnimationFrame(() => startAuto(dir, true, near));
        return;
      }
      startAuto(dir, dist > 1);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [lastSpread, onSpread],
  );

  useImperativeHandle(
    apiRef,
    () => ({
      flipTo,
      next: () => flipTo(spreadRef.current + 1),
      prev: () => flipTo(spreadRef.current - 1),
      busy: () => !!flipRef.current,
      spread: () => spreadRef.current,
      stage: () => stageRef.current,
    }),
    [flipTo],
  );

  // ----- drag the page edge to turn it -----
  const drag = useRef<{ dir: 1 | -1; x: number; started: boolean; lastX: number; lastT: number; v: number; id: number; swipe?: boolean } | null>(null);
  const tFromPointer = (clientX: number, dir: 1 | -1) => {
    const r = bookRef.current!.getBoundingClientRect();
    const scale = r.width / bookW;
    const xr = Math.max(-1, Math.min(1, (clientX - (r.left + r.width / 2)) / (halfW * scale)));
    const a = Math.acos(xr) / Math.PI;
    return dir === 1 ? a : 1 - a;
  };
  const onGrabDown = (e: RPointerEvent, dir: 1 | -1) => {
    if (e.button !== 0 || flipRef.current) return;
    if (!canFlip(dir)) {
      if (dir === 1) props.onHint("That's the last page. Use Add pages to make room for more cards.");
      return;
    }
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    drag.current = { dir, x: e.clientX, started: false, lastX: e.clientX, lastT: performance.now(), v: 0, id: e.pointerId };
  };
  const onGrabMove = (e: RPointerEvent) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    if (!d.started) {
      if (Math.abs(e.clientX - d.x) < 5) return;
      if (spreadRef.current + d.dir === -1 || spreadRef.current === -1) {
        drag.current = null; // the cover opens with a click, not a drag
        return;
      }
      d.started = true;
      goalRef.current = spreadRef.current + d.dir;
      begin(d.dir, true, false);
      playFlip(0.8);
    }
    const now = performance.now();
    d.v = (e.clientX - d.lastX) / Math.max(1, now - d.lastT);
    d.lastX = e.clientX;
    d.lastT = now;
    paint(tFromPointer(e.clientX, d.dir));
  };
  const onGrabUp = (e: RPointerEvent) => {
    const d = drag.current;
    drag.current = null;
    if (!d || d.id !== e.pointerId) return;
    if (!d.started) {
      flipTo(spreadRef.current + d.dir);
      return;
    }
    const t = tRef.current;
    const towards = d.dir === 1 ? -d.v : d.v; // px/ms in the turning direction
    const commit = towards > 0.45 || (t > 0.42 && towards > -0.3);
    animate(commit ? 1 : 0, Math.max(120, 340 * (commit ? 1 - t : t)), easeOut);
  };

  // ----- touch: swipe anywhere on the pages -----
  const swipe = useRef<{ x: number; y: number; id: number } | null>(null);
  const onBookPointerDown = (e: RPointerEvent) => {
    if (e.pointerType !== "touch" || flipRef.current) return;
    swipe.current = { x: e.clientX, y: e.clientY, id: e.pointerId };
  };
  const onBookPointerMove = (e: RPointerEvent) => {
    const s = swipe.current;
    if (s && s.id === e.pointerId && !drag.current) {
      const dx = e.clientX - s.x;
      const dy = e.clientY - s.y;
      if (Math.abs(dx) > 26 && Math.abs(dx) > Math.abs(dy) * 1.3) {
        const dir: 1 | -1 = dx < 0 ? 1 : -1;
        swipe.current = null;
        if (!canFlip(dir) || spreadRef.current + dir === -1 || spreadRef.current === -1) return;
        bookRef.current!.setPointerCapture(e.pointerId);
        drag.current = { dir, x: s.x, started: true, lastX: e.clientX, lastT: performance.now(), v: 0, id: e.pointerId, swipe: true };
        goalRef.current = spreadRef.current + dir;
        begin(dir, true, false);
        playFlip(0.8);
      }
    }
    if (drag.current?.swipe) onGrabMove(e);
  };
  const onBookPointerUp = (e: RPointerEvent) => {
    swipe.current = null;
    if (drag.current?.swipe && drag.current.id === e.pointerId) onGrabUp(e);
  };

  // ----- hold a dragged card at the page edge to turn the page -----
  const edgeTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [edgeHot, setEdgeHot] = useState<1 | -1 | 0>(0);
  const edgeEnter = (dir: 1 | -1) => {
    setEdgeHot(dir);
    clearTimeout(edgeTimer.current);
    const tick = () => {
      if (canFlip(dir) && spreadRef.current + dir >= 0) flipTo(spreadRef.current + dir);
      edgeTimer.current = setTimeout(tick, 1200);
    };
    edgeTimer.current = setTimeout(tick, 650);
  };
  const edgeLeave = () => {
    setEdgeHot(0);
    clearTimeout(edgeTimer.current);
  };
  useEffect(() => {
    if (!props.dragging) edgeLeave();
  }, [props.dragging]);

  // ----- preload the neighbouring spreads so turned pages are never blank -----
  useEffect(() => {
    if (isNetBlocked()) return;
    const ids = [...(pages[2 * spread + 2] ?? []), ...(pages[2 * spread + 3] ?? []), ...(pages[2 * spread - 1] ?? []), ...(pages[2 * spread - 2] ?? [])];
    for (const s of ids) {
      const c = s && props.resolve(s.id);
      if (c && !c.custom) {
        const img = new Image();
        img.src = cardImage(c);
        img.decode?.().catch(() => {}); // decoded ahead, so the turning page doesn't stall
      }
    }
  }, [spread, pages, props.resolve]);

  // ----- what is on each side right now -----
  const s = flip ? flip.from : spread;
  let staticL = 2 * s;
  let staticR = 2 * s + 1;
  let front = 0;
  let back = 0;
  if (flip?.dir === 1) {
    staticR = 2 * s + 3;
    front = 2 * s + 1;
    back = 2 * s + 2;
  } else if (flip?.dir === -1) {
    staticL = 2 * s - 2;
    front = 2 * s - 1;
    back = 2 * s;
  }
  const closing = flip?.dir === -1 && flip.from === 0;
  const opening = flip?.dir === 1 && flip.from === -1;
  const closed = (spread === -1 && !opening) || closing;
  const leavesLeft = Math.max(0, spread);
  const leavesRight = Math.max(0, lastSpread - spread);

  const { resolve, preview, selected, moving, dragging, lastPlaced, onPlace, onPick, onRemove, onDetails, onPocketDrag, onHint, lens } = props;
  const ctx = useMemo<Ctx>(
    () => ({ binder, resolve, preview, selected, moving, dragging, lastPlaced, onPlace, onPick, onRemove, onDetails, onPocketDrag, onHint, lens }),
    [binder, resolve, preview, selected, moving, dragging, lastPlaced, onPlace, onPick, onRemove, onDetails, onPocketDrag, onHint, lens],
  );
  const style = {
    width: bookW,
    height: bookH,
    "--u": `${geo.u}px`,
    "--half": `${halfW}px`,
    "--frame": `${FRAME}px`,
    "--spine": `${SPINE}px`,
    "--binder-color": binder.color,
    "--stack-l": stack(leavesLeft, -1, binder.pageStyle),
    "--stack-r": stack(leavesRight, 1, binder.pageStyle),
  } as CSSProperties;

  return (
    <BookCtx.Provider value={ctx}>
      <div className="book-stage" ref={stageRef}>
        <div className="book-tilt">
        <div
          ref={bookRef}
          className={`book pages-${binder.pageStyle} pockets-${binder.size} lens-${props.lens} ${closed ? "closed" : ""} ${flip ? "flipping" : ""} ${
            props.dragging ? "card-dragging" : ""
          } ${props.preview ? "preview" : ""}`}
          style={style}
          onPointerDown={onBookPointerDown}
          onPointerMove={onBookPointerMove}
          onPointerUp={onBookPointerUp}
          onPointerCancel={onBookPointerUp}
        >
          <div className="board board-l" />
          <div className="board board-r" />

          <div className="sheet left" style={{ left: FRAME, top: FRAME, width: halfW, height: geo.ph }}>
            <SheetFace index={staticL} side="left" interactive />
            <span className="cast-clip"><span className="cast" ref={castL} /></span>
          </div>
          <div className="sheet right" style={{ left: FRAME + halfW, top: FRAME, width: halfW, height: geo.ph }}>
            <SheetFace index={staticR} side="right" interactive />
            <span className="cast-clip"><span className="cast" ref={castR} /></span>
          </div>

          {flip && (
            <div ref={leafRef} className={`leaf ${flip.dragging ? "held" : ""}`} style={{ left: FRAME + halfW, top: FRAME, width: halfW, height: geo.ph }}>
              <div className="face front">
                <SheetFace index={front} side="right" interactive={false} />
                <span className="shade" />
                <span className="gloss-clip">
                  <span className="gloss" />
                </span>
              </div>
              <div className="face back">
                <SheetFace index={back} side="left" interactive={false} />
                <span className="shade" />
                <span className="gloss-clip">
                  <span className="gloss" />
                </span>
              </div>
            </div>
          )}

          <div className="spine" aria-hidden="true">
            {[0.17, 0.5, 0.83].map((y) => (
              <span key={y} className="ring" style={{ top: `${y * 100}%` }} />
            ))}
          </div>

          {spread >= 0 && !props.preview && (
            <>
              <div
                className={`grab grab-l ${canFlip(-1) ? "" : "off"} ${edgeHot === -1 ? "hot" : ""}`}
                title={spread === 0 ? "Close the binder" : "Drag or click to turn back"}
                onPointerDown={(e) => onGrabDown(e, -1)}
                onPointerMove={onGrabMove}
                onPointerUp={onGrabUp}
                onPointerCancel={onGrabUp}
                onDragEnter={() => edgeEnter(-1)}
                onDragOver={(e) => e.preventDefault()}
                onDragLeave={edgeLeave}
                onDrop={edgeLeave}
              />
              <div
                className={`grab grab-r ${canFlip(1) ? "" : "off"} ${edgeHot === 1 ? "hot" : ""}`}
                title="Drag or click to turn the page"
                onPointerDown={(e) => onGrabDown(e, 1)}
                onPointerMove={onGrabMove}
                onPointerUp={onGrabUp}
                onPointerCancel={onGrabUp}
                onDragEnter={() => edgeEnter(1)}
                onDragOver={(e) => e.preventDefault()}
                onDragLeave={edgeLeave}
                onDrop={edgeLeave}
              />
            </>
          )}
          {spread >= 0 && props.preview && (
            <>
              <div className="grab grab-l" onPointerDown={(e) => onGrabDown(e, -1)} onPointerMove={onGrabMove} onPointerUp={onGrabUp} />
              <div className="grab grab-r" onPointerDown={(e) => onGrabDown(e, 1)} onPointerMove={onGrabMove} onPointerUp={onGrabUp} />
            </>
          )}
          {spread === -1 && !flip && (
            <button className="open-cover" onClick={() => flipTo(0)} aria-label="Open the binder">
              <span>
                <Icon name="book" size={15} /> Open binder
              </span>
            </button>
          )}
          {props.dragging && spread >= 0 && (
            <>
              <span className={`edge-hint l ${edgeHot === -1 ? "hot" : ""}`}>{canFlip(-1) && spread > 0 ? "Hold to turn back" : ""}</span>
              <span className={`edge-hint r ${edgeHot === 1 ? "hot" : ""}`}>{canFlip(1) ? "Hold to turn page" : ""}</span>
            </>
          )}
        </div>
        <div className={`book-shadow ${closed ? "closed" : ""}`} style={{ width: bookW }} />
        </div>
      </div>
    </BookCtx.Provider>
  );
}

function stack(n: number, dir: 1 | -1, style: string) {
  const k = Math.min(9, Math.ceil(n / 1.5));
  if (!k) return "0 0 0 transparent";
  const a = style === "black" ? ["#2c2e2d", "#1b1c1c"] : ["#e3e7dc", "#c3cbb8"];
  return Array.from({ length: k }, (_, i) => `${dir * (i + 1) * 0.9}px ${(i + 1) * 0.55}px 0 ${a[i % 2]}`).join(", ");
}

// ---------- one face of a sheet ----------
const SheetFace = memo(function SheetFace({ index, side, interactive }: { index: number; side: "left" | "right"; interactive: boolean }) {
  const { binder } = useContext(BookCtx);
  if (index === -1) return <CoverFace binder={binder} />;
  if (index < -1 || index >= binder.pages.length) return <div className="lining" />;
  return <Paper index={index} side={side} interactive={interactive} />;
});

function Paper({ index, side, interactive }: { index: number; side: "left" | "right"; interactive: boolean }) {
  const ctx = useContext(BookCtx);
  usePriceVersion();
  const page = ctx.binder.pages[index];
  const { cols } = gridFor(ctx.binder.size);
  let total = 0;
  let filled = 0;
  const usd = page.map((s) => {
    if (!s) return 0;
    filled++;
    const c = ctx.resolve(s.id);
    const v = c ? (valueOf(c, s.v).usd ?? 0) : 0;
    total += v;
    return v;
  });
  return (
    <div className={`paper ${side}`}>
      <span className="holes" aria-hidden="true">
        {[0.17, 0.5, 0.83].map((y) => (
          <i key={y} style={{ top: `${y * 100}%` }} />
        ))}
      </span>
      <div className="pocket-grid" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
        {page.map((slot, i) => (
          <Pocket key={i} page={index} index={i} slot={slot} interactive={interactive} usd={usd[i]} />
        ))}
      </div>
      <div className="page-foot">
        <span>Page {index + 1}</span>
        {filled > 0 && total > 0 && <span className="page-value">{fmtUsd(total)}</span>}
      </div>
    </div>
  );
}


const Pocket = memo(function Pocket({
  page,
  index,
  slot,
  interactive,
  usd,
}: {
  page: number;
  index: number;
  slot: Slot;
  interactive: boolean;
  usd: number;
}) {
  const ctx = useContext(BookCtx);
  const card = slot ? ctx.resolve(slot.id) : undefined;
  const [over, setOver] = useState(false);
  const cardRef = useRef<HTMLSpanElement>(null);
  const at = { page, slot: index };
  const picked = ctx.moving?.page === page && ctx.moving.slot === index;
  const fresh = ctx.lastPlaced && ctx.lastPlaced.page === page && ctx.lastPlaced.slot === index && Date.now() - ctx.lastPlaced.t < 900;
  const accepts = (e: DragEvent) => e.dataTransfer.types.includes(CARD_MIME) || e.dataTransfer.types.includes(POCKET_MIME);

  const live = interactive && !ctx.preview;
  const dropProps = live
    ? {
        onDragOver: (e: DragEvent) => {
          if (!accepts(e)) return;
          e.preventDefault();
          e.dataTransfer.dropEffect = e.dataTransfer.types.includes(POCKET_MIME) ? "move" : "copy";
          if (!over) setOver(true);
        },
        onDragLeave: () => setOver(false),
        onDrop: (e: DragEvent) => {
          e.preventDefault();
          setOver(false);
          const fromRaw = e.dataTransfer.getData(POCKET_MIME);
          if (fromRaw) {
            const from = JSON.parse(fromRaw) as Spot & { id: string };
            if (from.page !== page || from.slot !== index) ctx.onPlace(at, from.id, { page: from.page, slot: from.slot });
          } else {
            const id = e.dataTransfer.getData(CARD_MIME);
            if (id) ctx.onPlace(at, id);
          }
        },
      }
    : {};

  const onMove = (e: React.MouseEvent) => {
    const el = cardRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const mx = (e.clientX - r.left) / r.width;
    const my = (e.clientY - r.top) / r.height;
    el.style.setProperty("--mx", mx.toFixed(3));
    el.style.setProperty("--my", my.toFixed(3));
    el.style.setProperty("--rx", `${((0.5 - my) * 14).toFixed(2)}deg`);
    el.style.setProperty("--ry", `${((mx - 0.5) * 16).toFixed(2)}deg`);
  };
  const onLeave = () => {
    unhoverCard();
    const el = cardRef.current;
    if (!el) return;
    el.style.removeProperty("--rx");
    el.style.removeProperty("--ry");
  };

  return (
    <div
      className={`pocket ${card ? "filled" : ""} ${over ? "drag-over" : ""} ${picked ? "picked" : ""} ${
        !card && (ctx.selected || ctx.moving) && live ? "ready" : ""
      } heat-${card ? heat(usd) : 0}`}
      {...dropProps}
    >
      <button
        className="pocket-btn"
        tabIndex={interactive ? 0 : -1}
        disabled={!interactive}
        draggable={!!card && live}
        aria-label={
          card
            ? `${card.name}, page ${page + 1} pocket ${index + 1}${ctx.preview ? "" : ". Click to pick up and move."}`
            : `Empty pocket ${index + 1} on page ${page + 1}`
        }
        onClick={() => {
          if (ctx.preview) {
            if (card) ctx.onDetails(card, at);
            return;
          }
          if (ctx.selected) ctx.onPlace(at, ctx.selected);
          else if (ctx.moving && !picked) {
            const fromSlot = ctx.binder.pages[ctx.moving.page][ctx.moving.slot];
            if (fromSlot) ctx.onPlace(at, fromSlot.id, ctx.moving);
          } else if (card) ctx.onPick(at);
          else ctx.onHint("Pick a card in the library, then click a pocket. Or just drag it here.");
        }}
        onDragStart={(e) => {
          if (!card) return;
          suppressHover(true);
          e.dataTransfer.setData(POCKET_MIME, JSON.stringify({ ...at, id: card.id }));
          e.dataTransfer.setData("text/plain", card.id);
          e.dataTransfer.effectAllowed = "move";
          const img = cardRef.current?.querySelector("img");
          if (img && img.complete && img.naturalWidth) e.dataTransfer.setDragImage(img, img.width / 2, img.height / 2);
          playPull();
          ctx.onPocketDrag(at);
        }}
        onDragEnd={() => {
          suppressHover(false);
          ctx.onPocketDrag(null);
        }}
        onMouseEnter={(e) => card && interactive && !ctx.selected && !ctx.moving && hoverCard(card, e.currentTarget, "binder", slot?.v)}
        onMouseMove={card && interactive ? onMove : undefined}
        onMouseLeave={onLeave}
      >
        {card ? (
          <span ref={cardRef} className={`pocket-card ${isFoil(card) ? "foil" : ""} ${fresh ? "fresh" : ""}`} key={card.id}>
            <CardImage card={card} eager />
            <span className="foil-layer" />
            <span className="glare" />
          </span>
        ) : (
          <span className="pocket-empty">
            <Icon name="plus" size={16} />
            {(ctx.selected || ctx.moving) && <span className="pocket-hint">Place here</span>}
          </span>
        )}
      </button>
      <span className="sleeve" aria-hidden="true" />
      {ctx.lens === "value" && card && usd > 0 && <span className="sticker">{money(usd)}</span>}

      {card && live && (
        <>
          <button className="pocket-x" aria-label={`Take ${card.name} out`} onClick={() => ctx.onRemove(at)}>
            <Icon name="close" size={12} />
          </button>
          <button className="pocket-i" aria-label={`Details and value for ${card.name}`} onClick={() => ctx.onDetails(card, at)}>
            <Icon name="info" size={13} />
          </button>
        </>
      )}
    </div>
  );
});

