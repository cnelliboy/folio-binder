// One shared hover state for every card on screen (library tiles and binder pockets).
import { useSyncExternalStore } from "react";
import type { Card } from "./db";
import { requestPrices } from "./prices";

export type HoverState = { card: Card; rect: DOMRect; variant?: string; where: "library" | "binder" } | null;
let state: HoverState = null;
let timer: ReturnType<typeof setTimeout> | undefined;
let suppressed = false;
const ls = new Set<() => void>();
const emit = () => ls.forEach((l) => l());

export function hoverCard(card: Card, el: HTMLElement, where: "library" | "binder", variant?: string) {
  if (suppressed) return;
  clearTimeout(timer);
  requestPrices([card], { urgent: true });
  const delay = state ? 60 : 260;
  timer = setTimeout(() => {
    if (!el.isConnected) return;
    state = { card, rect: el.getBoundingClientRect(), variant, where };
    emit();
  }, delay);
}
export function unhoverCard() {
  clearTimeout(timer);
  timer = setTimeout(() => {
    if (state) {
      state = null;
      emit();
    }
  }, 90);
}
/** Hide immediately and ignore hovers (during drags and page turns). */
export function suppressHover(on: boolean) {
  suppressed = on;
  if (on) {
    clearTimeout(timer);
    if (state) {
      state = null;
      emit();
    }
  }
}
export function useHover(): HoverState {
  return useSyncExternalStore(
    (l) => {
      ls.add(l);
      return () => ls.delete(l);
    },
    () => state,
    () => state,
  );
}
