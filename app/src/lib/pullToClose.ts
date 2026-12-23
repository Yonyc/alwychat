// Sheets from the bottom: a finger pulling down while the list is at its top drags the sheet
// (let go past 90 px = closed); with a mouse, scrolling up past the top closes it.

/** `use:pullToClose={{ onClose }}` on the sheet, which moves by `--drag` (px) and has the class
 * `dragging` meanwhile. Whatever scrolls inside it scrolls first. */
export function pullToClose(node: HTMLElement, options: { onClose: () => void }) {
  let startY: number | null = null;
  let drag = 0;

  /** Nothing between the finger and the sheet is scrolled down. */
  const atTop = (target: EventTarget | null) => {
    for (let el = target as HTMLElement | null; el && node.contains(el); el = el.parentElement) if (el.scrollTop > 0) return false;
    return true;
  };
  const set = (px: number) => {
    drag = px;
    node.style.setProperty("--drag", `${px}px`);
    node.classList.toggle("dragging", px > 0);
  };
  const start = (e: TouchEvent) => (startY = e.touches.length === 1 && atTop(e.target) ? e.touches[0].clientY : null);
  const move = (e: TouchEvent) => {
    if (startY === null) return;
    const dy = e.touches[0].clientY - startY;
    if (dy <= 0 || !atTop(e.target)) return drag ? set(0) : undefined;
    if (e.cancelable) e.preventDefault();
    set(dy);
  };
  const end = () => {
    startY = null;
    if (drag > 90) options.onClose();
    else if (drag) set(0);
  };

  let pulled = 0;
  let idle: ReturnType<typeof setTimeout> | undefined;
  const wheel = (e: WheelEvent) => {
    if (e.deltaY >= 0 || !atTop(e.target)) return void (pulled = 0);
    pulled -= e.deltaY;
    clearTimeout(idle);
    idle = setTimeout(() => (pulled = 0), 400);
    if (pulled > 300) options.onClose();
  };
  node.addEventListener("touchstart", start, { passive: true });
  node.addEventListener("touchmove", move, { passive: false });
  node.addEventListener("touchend", end);
  node.addEventListener("touchcancel", end);
  node.addEventListener("wheel", wheel, { passive: true });
  // The listeners go away with the sheet itself.
  return {
    update: (next: { onClose: () => void }) => void (options = next),
    destroy: () => clearTimeout(idle),
  };
}
