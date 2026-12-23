/** `use:toBody`: move a full-screen layer to the end of the page. Used by layers that may cover
 * the app lock (a call ringing): everything inside the app is inert while it's locked. */
export function toBody(node: HTMLElement) {
  document.body.appendChild(node);
  return { destroy: () => node.remove() };
}
