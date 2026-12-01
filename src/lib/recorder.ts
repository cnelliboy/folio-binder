// Flip videos: record this browser tab, cropped to the binder, while folio pages through it.
// Uses tab capture (getDisplayMedia) so the real 3D page turns and card art are filmed exactly
// as they look, with folio's page-turn sounds mixed straight into the soundtrack.
import { soundStream, stopSoundStream } from "./sound";

type CropTargetCtor = { fromElement(el: Element): Promise<unknown> };

export function canRecord(): { ok: boolean; why?: string } {
  if (!navigator.mediaDevices?.getDisplayMedia) return { ok: false, why: "This browser can't record its own tab. Use Chrome, Edge or Firefox on a computer." };
  if (typeof MediaRecorder === "undefined") return { ok: false, why: "This browser can't save video recordings." };
  return { ok: true };
}

function pickType() {
  const types = ["video/mp4;codecs=avc1.42E01E,mp4a.40.2", "video/mp4", "video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm"];
  return types.find((t) => MediaRecorder.isTypeSupported(t)) ?? "";
}

export async function recordTab(stage: HTMLElement, script: () => Promise<void>): Promise<{ blob: Blob; ext: string; cropped: boolean }> {
  const display = await navigator.mediaDevices.getDisplayMedia({
    video: { frameRate: 30, displaySurface: "browser" },
    audio: false,
    preferCurrentTab: true,
    selfBrowserSurface: "include",
  } as DisplayMediaStreamOptions);
  const track = display.getVideoTracks()[0];
  let cropped = false;
  const Crop = (window as unknown as { CropTarget?: CropTargetCtor }).CropTarget;
  if (Crop && "cropTo" in track) {
    try {
      const target = await Crop.fromElement(stage);
      await (track as unknown as { cropTo(t: unknown): Promise<void> }).cropTo(target);
      cropped = true;
    } catch {
      /* full tab instead */
    }
  }
  const sound = soundStream();
  const stream = new MediaStream([track, ...(sound?.getAudioTracks() ?? [])]);
  const type = pickType();
  const rec = new MediaRecorder(stream, type ? { mimeType: type, videoBitsPerSecond: 8_000_000 } : undefined);
  const chunks: Blob[] = [];
  rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  const done = new Promise<void>((r) => (rec.onstop = () => r()));
  // if the person stops sharing from the browser bar, end cleanly
  let aborted = false;
  track.onended = () => {
    aborted = true;
    if (rec.state !== "inactive") rec.stop();
  };
  rec.start(250);
  await new Promise((r) => setTimeout(r, 500));
  try {
    if (!aborted) await script();
    await new Promise((r) => setTimeout(r, 700));
  } finally {
    if (rec.state !== "inactive") rec.stop();
    await done;
    display.getTracks().forEach((t) => t.stop());
    stopSoundStream();
  }
  const mime = rec.mimeType || type || "video/webm";
  return { blob: new Blob(chunks, { type: mime }), ext: mime.includes("mp4") ? "mp4" : "webm", cropped };
}

export function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
