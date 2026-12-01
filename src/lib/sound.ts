// Tiny synthesized foley: page turns, sleeve slides and a soft landing thud.
// No audio files; everything is shaped noise through Web Audio.
let ctx: AudioContext | null = null;
let noise: AudioBuffer | null = null;
/** extra output that a video recording can listen to */
let tap: MediaStreamAudioDestinationNode | null = null;
const out = (a: AudioContext): AudioNode => {
  if (!tap) return a.destination;
  // send to the speakers and to the recording
  const g = a.createGain();
  g.connect(a.destination);
  g.connect(tap);
  return g;
};
/** Start mirroring sound effects into a stream (for flip videos). Works even when muted. */
export function soundStream(): MediaStream | null {
  const wasMuted = muted;
  muted = false;
  const a = audio();
  muted = wasMuted;
  if (!a) return null;
  if (!tap) tap = a.createMediaStreamDestination();
  return tap.stream;
}
export function stopSoundStream() {
  tap = null;
}
let muted = (() => {
  try {
    return localStorage.getItem("folio.muted") === "1";
  } catch {
    return false;
  }
})();

export const isMuted = () => muted;
export function setMuted(m: boolean) {
  muted = m;
  try {
    localStorage.setItem("folio.muted", m ? "1" : "0");
  } catch {
    /* ignore */
  }
}

function audio() {
  if (muted && !tap) return null;
  try {
    if (!ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const d = noise.getChannelData(0);
      let last = 0;
      for (let i = 0; i < d.length; i++) {
        // slightly brown noise: softer, more papery than white
        last = (last + 0.06 * (Math.random() * 2 - 1)) / 1.02;
        d[i] = last * 3.2 + (Math.random() * 2 - 1) * 0.18;
      }
    }
    if (ctx.state === "suspended") void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

function burst(opts: { dur: number; from: number; to: number; q: number; gain: number; type?: BiquadFilterType; delay?: number }) {
  const a = audio();
  if (!a || !noise) return;
  const t0 = a.currentTime + (opts.delay ?? 0);
  const src = a.createBufferSource();
  src.buffer = noise;
  src.playbackRate.value = 0.8 + Math.random() * 0.4;
  const f = a.createBiquadFilter();
  f.type = opts.type ?? "bandpass";
  f.Q.value = opts.q;
  f.frequency.setValueAtTime(opts.from, t0);
  f.frequency.exponentialRampToValueAtTime(opts.to, t0 + opts.dur);
  const g = a.createGain();
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(opts.gain, t0 + opts.dur * 0.18);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + opts.dur);
  src.connect(f).connect(g).connect(out(a));
  src.start(t0, Math.random() * 0.5, opts.dur + 0.05);
}

/** A plastic pocket page swinging over the rings. */
export function playFlip(speed = 1) {
  const d = 0.42 / speed;
  burst({ dur: d, from: 700, to: 2600, q: 0.9, gain: 0.32 });
  burst({ dur: d * 0.7, from: 3800, to: 6000, q: 2.5, gain: 0.07, delay: d * 0.25 });
}
/** The page settling on the stack. */
export function playLand() {
  const a = audio();
  if (!a) return;
  const t0 = a.currentTime;
  const o = a.createOscillator();
  o.type = "sine";
  o.frequency.setValueAtTime(140, t0);
  o.frequency.exponentialRampToValueAtTime(60, t0 + 0.12);
  const g = a.createGain();
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(0.12, t0 + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.16);
  o.connect(g).connect(out(a));
  o.start(t0);
  o.stop(t0 + 0.2);
  burst({ dur: 0.09, from: 1800, to: 900, q: 1.2, gain: 0.12 });
}
/** A card sliding into a sleeve. */
export function playSlide() {
  burst({ dur: 0.16, from: 5200, to: 2400, q: 1.4, gain: 0.12, type: "bandpass" });
}
/** A card pulled out of a sleeve. */
export function playPull() {
  burst({ dur: 0.13, from: 2400, to: 5200, q: 1.4, gain: 0.1, type: "bandpass" });
}
