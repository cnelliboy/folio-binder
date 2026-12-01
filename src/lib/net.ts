// Notices when card pictures and prices can't reach the internet at all
// (for example inside a preview window that blocks outside requests).
import { useSyncExternalStore } from "react";

let imgOk = 0;
let imgFail = 0;
let netOk = 0;
let netFail = 0;
export const netCounts = () => ({ imgOk, imgFail, netOk, netFail });
let blocked = false;
let retryToken = 0;
const ls = new Set<() => void>();
let pending = false;
function emit() {
  if (pending) return;
  pending = true;
  setTimeout(() => {
    pending = false;
    ls.forEach((l) => l());
  }, 120);
}
function recompute() {
  // only pictures decide this: a price service refusing a request must never hide card art
  const next = imgOk === 0 && imgFail >= 8;
  if (next !== blocked) {
    blocked = next;
    emit();
  }
}
export function reportImage(ok: boolean) {
  if (ok) imgOk++;
  else imgFail++;
  recompute();
}
export function reportNet(ok: boolean) {
  if (ok) netOk++;
  else netFail++;
  recompute();
}
export function retryNetwork() {
  imgOk = imgFail = netOk = netFail = 0;
  blocked = false;
  retryToken++;
  emit();
}
const sub = (l: () => void) => {
  ls.add(l);
  return () => ls.delete(l);
};
export const isNetBlocked = () => blocked;
export const useNetBlocked = () => useSyncExternalStore(sub, () => blocked, () => blocked);
export const useRetryToken = () => useSyncExternalStore(sub, () => retryToken, () => retryToken);
