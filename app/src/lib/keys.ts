import { tr, trc } from "$lib/i18n/index.svelte";

/** Keys whose code isn't what people call them. ("Space" alone is a group of chats elsewhere.) */
const NAMES: Record<string, () => string> = {
  Space: () => trc("key", "Space bar"),
  Enter: () => trc("key", "Enter"),
  Tab: () => trc("key", "Tab"),
  Backspace: () => trc("key", "Backspace"),
  Delete: () => trc("key", "Delete"),
  CapsLock: () => trc("key", "Caps Lock"),
  ArrowUp: () => trc("key", "Up arrow"),
  ArrowDown: () => trc("key", "Down arrow"),
  ArrowLeft: () => trc("key", "Left arrow"),
  ArrowRight: () => trc("key", "Right arrow"),
  ControlLeft: () => trc("key", "Left Ctrl"),
  ControlRight: () => trc("key", "Right Ctrl"),
  ShiftLeft: () => trc("key", "Left Shift"),
  ShiftRight: () => trc("key", "Right Shift"),
  AltLeft: () => trc("key", "Left Alt"),
  AltRight: () => trc("key", "Right Alt"),
  MetaLeft: () => trc("key", "Left Super"),
  MetaRight: () => trc("key", "Right Super"),
};

/** Readable name of a keyboard key (`KeyboardEvent.code`): "Space bar", "F", "Left Ctrl"…
 * `label`: what it printed when chosen (`KeyboardEvent.key`), which follows the layout. */
export function keyName(code: string, label?: string | null): string {
  if (label && label.length === 1 && label.trim()) return label.toLocaleUpperCase();
  if (NAMES[code]) return NAMES[code]();
  if (code.startsWith("Key")) return code.slice(3);
  if (code.startsWith("Digit")) return code.slice(5);
  if (code.startsWith("Numpad")) return tr("Num {value}", { value: code.slice(6) });
  return code.replace(/([a-z])([A-Z])/g, "$1 $2");
}
