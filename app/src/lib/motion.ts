// "Reduce motion" in the system's settings: Svelte's transitions run as scripts, so a CSS rule
// can't stop them. `transition:fly={{ y: 40, duration: calm(200) }}` = no movement then.
import { prefersReducedMotion } from "svelte/motion";

export const calm = (ms: number) => (prefersReducedMotion.current ? 0 : ms);
