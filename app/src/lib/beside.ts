// Something opened from a message (the reaction bar): above it when there's room in the chat,
// else below, and always whole inside the window.
import { bodySize, inBody } from "$lib/layout";

const GAP = 6;
const MARGIN = 8;

/** `use:beside={{ anchor, end }}` on a `position: fixed` element. `end`: lined up with the
 * anchor's right edge. Follows scrolling, and gets the class `above` when it's over the anchor. */
export function beside(node: HTMLElement, options: { anchor: HTMLElement; end?: boolean }) {
  let above: boolean | null = null;
  function place() {
    const { anchor, end } = options;
    if (!anchor.isConnected) return;
    const a = anchor.getBoundingClientRect();
    const at = inBody({ clientX: a.left, clientY: a.top });
    const size = bodySize();
    const w = node.offsetWidth;
    const h = node.offsetHeight;
    // Not over the header when it can be helped: the chat's list starts lower than the window.
    const area = anchor.closest(".scroller")?.getBoundingClientRect();
    const top = area ? inBody({ clientX: 0, clientY: area.top }).y : 0;
    const roomAbove = at.y - GAP - top;
    const roomBelow = size.height - MARGIN - (at.y + a.height + GAP);
    // It stays on its side when it grows (the full emoji picker), if it still fits there.
    if (above === null || h > (above ? roomAbove : roomBelow))
      above = h <= roomAbove || (h > roomBelow && roomAbove > roomBelow);
    node.classList.toggle("above", above);
    const y = above ? at.y - GAP - h : at.y + a.height + GAP;
    const x = end ? at.x + a.width - w : at.x;
    node.style.top = `${Math.max(MARGIN, Math.min(y, size.height - h - MARGIN))}px`;
    node.style.left = `${Math.max(MARGIN, Math.min(x, size.width - w - MARGIN))}px`;
  }
  place();
  const grown = new ResizeObserver(place);
  grown.observe(node);
  window.addEventListener("scroll", place, true);
  window.addEventListener("resize", place);
  return {
    destroy() {
      grown.disconnect();
      window.removeEventListener("scroll", place, true);
      window.removeEventListener("resize", place);
    },
  };
}
