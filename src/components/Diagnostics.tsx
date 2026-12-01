import { useEffect, useRef, useState } from "react";
import { describeEnvironment, runChecks, type Check } from "../lib/diagnose";
import { Icon } from "./Icon";

export function Diagnostics({ onClose }: { onClose: () => void }) {
  const [checks, setChecks] = useState<Check[] | null>(null);
  const [copied, setCopied] = useState(false);
  const textRef = useRef<HTMLTextAreaElement>(null);
  const run = () => {
    setChecks(null);
    setCopied(false);
    void runChecks().then(setChecks);
  };
  useEffect(() => {
    run();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const report = checks
    ? [`folio connection check · ${new Date().toLocaleString()}`, describeEnvironment(), ...checks.map((c) => `${c.ok ? "OK  " : "FAIL"} ${c.name} (${c.ms ?? "?"} ms): ${c.detail}`)].join("\n")
    : "";
  const pricesOk = checks?.slice(0, 2).some((c) => c.ok);
  const picsOk = checks?.slice(2).some((c) => c.ok);

  return (
    <div className="drawer-scrim" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <section className="diag" role="dialog" aria-modal="true" aria-label="Connection check">
        <button className="icon-button drawer-close" onClick={onClose} aria-label="Close">
          <Icon name="close" size={16} />
        </button>
        <h2>Connection check</h2>
        <p className="muted">{describeEnvironment()}</p>
        <ul className="diag-list">
          {(checks ?? [null, null, null, null, null]).map((c, i) => (
            <li key={i} className={c ? (c.ok ? "ok" : "bad") : "wait"}>
              <span className="diag-dot">{c ? <Icon name={c.ok ? "check" : "close"} size={13} /> : <span className="spinner inline" />}</span>
              <span>
                <b>{c?.name ?? "Checking…"}</b>
                {c && <small>{c.detail}</small>}
              </span>
              {c?.ms !== undefined && <span className="diag-ms">{c.ms} ms</span>}
            </li>
          ))}
        </ul>
        {checks && (
          <p className="diag-verdict">
            {pricesOk && picsOk
              ? "Everything folio needs is reachable from this browser."
              : !pricesOk && !picsOk
                ? "This browser can't reach any of the card services. A network filter (school, work, router), a VPN or an ad blocker is the usual cause. Try another network or turn the blocker off for this page."
                : !picsOk
                  ? "Prices work, but every picture host is blocked from this browser."
                  : "Pictures work, but both price services are blocked from this browser."}
          </p>
        )}
        <textarea ref={textRef} className="diag-text" readOnly value={report} rows={4} aria-label="Results to copy" />
        <div className="drawer-actions">
          <button className="button" onClick={run}>
            <Icon name="refresh" size={14} /> Run again
          </button>
          <button
            className="button primary"
            disabled={!checks}
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(report);
              } catch {
                textRef.current?.select();
                document.execCommand("copy");
              }
              setCopied(true);
            }}
          >
            <Icon name="copy" size={14} /> {copied ? "Copied" : "Copy results"}
          </button>
        </div>
      </section>
    </div>
  );
}
