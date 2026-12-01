import { useEffect, useRef, useState } from "react";
import { canRecord, download, recordTab } from "../lib/recorder";
import { Icon } from "./Icon";

type Props = {
  title: string;
  spreads: number;
  stage: () => HTMLElement | null;
  /** pages through the binder; resolves when finished */
  run: (opts: { cover: boolean; spreads: number; pace: number }) => Promise<void>;
  /** jump instantly to the starting position before filming */
  prepare: (cover: boolean) => void;
  onRecording: (on: boolean) => void;
  onClose: () => void;
};

type Phase = { kind: "setup" } | { kind: "asking" } | { kind: "recording" } | { kind: "done"; url: string; blob: Blob; ext: string; cropped: boolean } | { kind: "error"; msg: string };

export function FlipVideo({ title, spreads, stage, run, prepare, onRecording, onClose }: Props) {
  const support = canRecord();
  const [cover, setCover] = useState(true);
  const [count, setCount] = useState(Math.min(spreads, 6));
  const [pace, setPace] = useState(1);
  const [phase, setPhase] = useState<Phase>({ kind: "setup" });
  const urlRef = useRef<string | null>(null);
  useEffect(() => () => void (urlRef.current && URL.revokeObjectURL(urlRef.current)), []);
  const fileName = (ext: string) => `${title.trim().replace(/\s+/g, "-").toLowerCase() || "my-binder"}-flip.${ext}`;

  const start = async () => {
    const el = stage();
    if (!el) return;
    prepare(cover);
    setPhase({ kind: "asking" });
    try {
      onRecording(true);
      const res = await recordTab(el, async () => {
        setPhase({ kind: "recording" });
        await run({ cover, spreads: count, pace });
      });
      onRecording(false);
      if (!res.blob.size) throw new Error("The recording came out empty. Try again and pick “This tab” when the browser asks.");
      const url = URL.createObjectURL(res.blob);
      urlRef.current = url;
      setPhase({ kind: "done", url, blob: res.blob, ext: res.ext, cropped: res.cropped });
      download(res.blob, fileName(res.ext));
    } catch (e) {
      onRecording(false);
      const err = e as Error;
      setPhase({
        kind: "error",
        msg:
          err.name === "NotAllowedError"
            ? "Recording was cancelled. When the browser asks what to share, choose “This tab”."
            : err.message || "The recording didn't work in this browser.",
      });
    }
  };

  if (phase.kind === "asking" || phase.kind === "recording")
    return (
      <div className="rec-indicator" role="status">
        <span className="rec-dot" />
        {phase.kind === "asking" ? "Choose “This tab” to start filming" : "Filming your binder…"}
      </div>
    );

  return (
    <div className="drawer-scrim" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <section className="diag flipvid" role="dialog" aria-modal="true" aria-label="Record a flip video">
        <button className="icon-button drawer-close" onClick={onClose} aria-label="Close">
          <Icon name="close" size={16} />
        </button>
        <h2>Record a flip video</h2>
        {!support.ok ? (
          <p>{support.why}</p>
        ) : phase.kind === "done" ? (
          <>
            <video className="flipvid-preview" src={phase.url} controls autoPlay muted playsInline />
            <p className="muted small">
              Saved as {fileName(phase.ext)} ({(phase.blob.size / 1048576).toFixed(1)} MB)
              {phase.cropped ? "" : ". This browser filmed the whole tab; crop it in your phone's editor if you like"}.
            </p>
            <div className="drawer-actions">
              <button className="button primary" onClick={() => download(phase.blob, fileName(phase.ext))}>
                <Icon name="download" size={15} /> Save again
              </button>
              <button className="button" onClick={() => setPhase({ kind: "setup" })}>
                Record another
              </button>
            </div>
          </>
        ) : (
          <>
            <p>
              folio pages through your binder on its own while your browser films this tab, with the page-turn sounds. Your browser will ask
              what to share: pick <b>This tab</b>.
            </p>
            {phase.kind === "error" && <p className="warning high">{phase.msg}</p>}
            <div className="seg-row">
              <span>Open from the cover</span>
              <div className="seg">
                <button className={cover ? "on" : ""} onClick={() => setCover(true)}>
                  Yes
                </button>
                <button className={!cover ? "on" : ""} onClick={() => setCover(false)}>
                  No
                </button>
              </div>
            </div>
            <div className="seg-row">
              <span>Spreads</span>
              <div className="seg">
                {[3, 6, 10, spreads]
                  .filter((n, i, a) => n <= spreads && a.indexOf(n) === i)
                  .map((n) => (
                    <button key={n} className={count === n ? "on" : ""} onClick={() => setCount(n)}>
                      {n === spreads ? `All ${n}` : n}
                    </button>
                  ))}
              </div>
            </div>
            <div className="seg-row">
              <span>Pace</span>
              <div className="seg">
                {(
                  [
                    [1.5, "Slow"],
                    [1, "Normal"],
                    [0.6, "Quick"],
                  ] as const
                ).map(([v, l]) => (
                  <button key={l} className={pace === v ? "on" : ""} onClick={() => setPace(v)}>
                    {l}
                  </button>
                ))}
              </div>
            </div>
            <p className="muted small">About {Math.round((cover ? 3 : 1) + count * (1.6 * pace + 0.8))} seconds of video.</p>
            <div className="drawer-actions">
              <button className="button primary" onClick={start}>
                <span className="rec-dot" /> Start recording
              </button>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
