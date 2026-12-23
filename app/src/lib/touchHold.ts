// A long-press opens a menu or a sheet while the finger is still on the screen. Without care,
// whatever appears under that finger takes it: Android's WebView marks it hovered (a menu item
// looks pre-selected) and lifting the finger can click it. So when a long-press opens something,
// the page ignores that finger until it lifts (`html[data-held]`, app.css) and the click its
// release produces is dropped.
//
// The finger is followed with touch events: they keep coming until it lifts, while pointer
// events may already have been cancelled by the long-press.
import { isIOS } from "$lib/backend";

let touching = false;
let held = false;
let dropClickUntil = 0;
let safety: ReturnType<typeof setTimeout> | undefined;

/** The finger that just long-pressed opened something: ignore it until it lifts. */
export function holdUntilLift() {
  if (!touching || held) return;
  held = true;
  document.documentElement.dataset.held = "";
  // Never left on if the end of the touch got lost.
  clearTimeout(safety);
  safety = setTimeout(release, 15_000);
}

function release() {
  clearTimeout(safety);
  held = false;
  delete document.documentElement.dataset.held;
}

function touchEnd(e: TouchEvent) {
  if (e.touches.length) return;
  touching = false;
  if (!held) return;
  dropClickUntil = performance.now() + 400;
  // After this event and the click it may cause have gone through.
  requestAnimationFrame(release);
}

/** What keeps its own long-press (the system's text selection). */
const isTextField = (t: Element | null) => !!t?.closest?.("input, textarea, [contenteditable]:not([contenteditable=false])");

/** iPhone: WebKit never sends `contextmenu` for a finger, so no long-press menu would open. We
 * send it ourselves after a still press, and every `oncontextmenu` works as on Android. Things
 * with a shorter timer of their own (messages, call tiles) have called `holdUntilLift` by then:
 * nothing opens twice. */
const IOS_PRESS_MS = 500;
function watchIosPress() {
  const opts = { capture: true, passive: true };
  let timer: ReturnType<typeof setTimeout> | undefined;
  let x = 0;
  let y = 0;
  const cancel = () => clearTimeout(timer);
  window.addEventListener(
    "touchstart",
    (e) => {
      cancel();
      const target = e.target as Element | null;
      if (e.touches.length !== 1 || !target || isTextField(target)) return;
      ({ clientX: x, clientY: y } = e.touches[0]);
      timer = setTimeout(() => {
        if (held || !target.isConnected) return;
        const menu = new MouseEvent("contextmenu", { bubbles: true, cancelable: true, view: window, button: 2, clientX: x, clientY: y });
        // Only when something opened: elsewhere a slow tap stays a tap.
        if (!target.dispatchEvent(menu)) holdUntilLift();
      }, IOS_PRESS_MS);
    },
    opts,
  );
  window.addEventListener(
    "touchmove",
    (e) => Math.hypot(e.touches[0].clientX - x, e.touches[0].clientY - y) > 10 && cancel(),
    opts,
  );
  for (const type of ["touchend", "touchcancel", "scroll"]) window.addEventListener(type, cancel, opts);
  // A real one after all (a mouse on an iPad).
  window.addEventListener("contextmenu", (e) => e.isTrusted && cancel(), { capture: true });
}

/** Once, from the root layout. */
export function watchTouchHold() {
  const opts = { capture: true, passive: true };
  if (isIOS) watchIosPress();
  window.addEventListener("touchstart", () => (touching = true), opts);
  window.addEventListener("touchend", touchEnd, opts);
  window.addEventListener("touchcancel", touchEnd, opts);
  // Android's long-press. Text fields keep the system's own selection menu.
  window.addEventListener(
    "contextmenu",
    (e) => {
      // (Ours, on iPhone, holds only if a menu opened: see watchIosPress.)
      if (!e.isTrusted || isTextField(e.target as Element | null)) return;
      holdUntilLift();
    },
    { capture: true },
  );
  window.addEventListener(
    "click",
    (e) => {
      if (performance.now() > dropClickUntil) return;
      dropClickUntil = 0;
      e.preventDefault();
      e.stopPropagation();
    },
    { capture: true },
  );
}
