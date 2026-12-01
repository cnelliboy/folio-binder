// "Check connection": tests every outside service folio depends on, from this browser,
// so a failure can be pinned down exactly.
export type Check = { name: string; url: string; ok: boolean | null; ms?: number; detail: string };

const TIMEOUT = 12000;

async function checkJson(name: string, url: string, test: (j: any) => string | null): Promise<Check> {
  const t0 = performance.now();
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT);
  try {
    const res = await fetch(url, { signal: ctrl.signal, referrerPolicy: "no-referrer", cache: "no-store" });
    const ms = Math.round(performance.now() - t0);
    if (!res.ok) return { name, url, ok: false, ms, detail: `Answered HTTP ${res.status} ${res.statusText}` };
    const text = await res.text();
    let json: any;
    try {
      json = JSON.parse(text);
    } catch {
      return { name, url, ok: false, ms, detail: `Answered, but not with JSON: ${text.slice(0, 80)}` };
    }
    const problem = test(json);
    return problem ? { name, url, ok: false, ms, detail: problem } : { name, url, ok: true, ms, detail: "Working" };
  } catch (e) {
    const ms = Math.round(performance.now() - t0);
    const err = e as Error;
    const detail =
      err.name === "AbortError"
        ? `No answer within ${TIMEOUT / 1000} seconds`
        : `Blocked before an answer (${err.name}: ${err.message}). Usually a network filter, an ad blocker, or the browser refusing a cross-site request from this page.`;
    return { name, url, ok: false, ms, detail };
  } finally {
    clearTimeout(timer);
  }
}

function checkImage(name: string, url: string): Promise<Check> {
  return new Promise((resolve) => {
    const t0 = performance.now();
    const img = new Image();
    img.referrerPolicy = "no-referrer";
    const timer = setTimeout(() => {
      img.src = "";
      resolve({ name, url, ok: false, ms: TIMEOUT, detail: `No picture within ${TIMEOUT / 1000} seconds` });
    }, TIMEOUT);
    img.onload = () => {
      clearTimeout(timer);
      resolve({ name, url, ok: img.naturalWidth > 0, ms: Math.round(performance.now() - t0), detail: `Working (${img.naturalWidth}×${img.naturalHeight})` });
    };
    img.onerror = () => {
      clearTimeout(timer);
      resolve({ name, url, ok: false, ms: Math.round(performance.now() - t0), detail: "Picture failed to load (blocked, missing, or refused)" });
    };
    img.src = `${url}${url.includes("?") ? "&" : "?"}t=${Date.now()}`;
  });
}

export function runChecks(): Promise<Check[]> {
  return Promise.all([
    checkJson("Prices: pokemontcg.io", 'https://api.pokemontcg.io/v2/cards?q=id:"base1-4"&select=id,tcgplayer&pageSize=1', (j) =>
      !j?.data?.length ? "Answered, but returned no card" : !j.data[0].tcgplayer ? "Answered, but without TCGplayer prices" : null,
    ),
    checkJson("Prices: TCGdex (backup)", "https://api.tcgdex.net/v2/en/cards/base1-4", (j) =>
      !j?.id ? "Answered, but returned no card" : !j.pricing ? "Answered, but without prices" : null,
    ),
    checkImage("Pictures: pokemontcg.io", "https://images.pokemontcg.io/base1/4.png"),
    checkImage("Pictures: Scrydex", "https://images.scrydex.com/pokemon/base1-4/small"),
    checkImage("Pictures: TCGdex", "https://assets.tcgdex.net/en/base/base1/4/low.webp"),
  ]);
}

export function describeEnvironment() {
  return `${location.protocol === "file:" ? "Opened from a file on this computer" : `Opened from ${location.host}`} · ${navigator.userAgent.match(/(Chrome|Firefox|Safari|Edg)\/[\d.]+/g)?.join(" ") ?? navigator.userAgent}`;
}
