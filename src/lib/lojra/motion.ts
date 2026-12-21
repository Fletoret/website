// Motion helpers for the games. CSS animations are muted for reduced-motion
// users in lojra.css; these cover the Svelte (JS-driven) transitions.
import { cubicOut } from 'svelte/easing';
import { fly } from 'svelte/transition';

export function reducedMotion(): boolean {
  return typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** A duration in ms, or 0 when the player prefers less motion. */
export const ms = (duration: number) => (reducedMotion() ? 0 : duration);

/** The "Si luhet" dialog: a bottom sheet on phones, a gentle rise elsewhere. */
export function sheet(node: Element) {
  const phone = matchMedia('(max-width: 600px)').matches;
  return fly(
    node,
    phone
      ? { y: '100%', opacity: 1, duration: ms(320), easing: cubicOut }
      : { y: 16, duration: ms(220), easing: cubicOut },
  );
}

/** Panels that replace one another mid-game (end screen, keyboard). */
export function rise(node: Element, { delay = 0 }: { delay?: number } = {}) {
  return fly(node, { y: 16, delay: ms(delay), duration: ms(320), easing: cubicOut });
}
