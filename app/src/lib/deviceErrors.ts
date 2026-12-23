// Why the microphone, the camera or a screen share didn't start, for people. Browsers give
// names (NotFoundError…), the Linux engine plain English texts.
import { friendlyError } from "$lib/errors";
import { tr } from "$lib/i18n/index.svelte";

export type CallDevice = "microphone" | "camera" | "screen";

export function deviceError(device: CallDevice, e: unknown): string {
  const name = (e as { name?: string } | null)?.name ?? "";
  const text = String(e);
  if (device !== "screen") {
    const mic = device === "microphone";
    if (name === "NotAllowedError") {
      return mic ? tr("AlwyChat isn't allowed to use the microphone") : tr("AlwyChat isn't allowed to use the camera");
    }
    // Overconstrained: the chosen device isn't there any more.
    if (name === "NotFoundError" || name === "OverconstrainedError" || /no camera found|requested device not found/i.test(text)) {
      return mic ? tr("No microphone found. Plug one in or choose another one.") : tr("No camera found. Plug one in or choose another one.");
    }
    // (os error 16: "device or resource busy", whatever the system's language.)
    if (name === "NotReadableError" || /os error 16\b|resource busy/i.test(text)) {
      return mic ? tr("Another app is using the microphone.") : tr("Another app is using the camera.");
    }
    return mic ? tr("Couldn't start the microphone: {e}", { e: friendlyError(e) }) : tr("Couldn't start the camera: {e}", { e: friendlyError(e) });
  }
  return tr("Couldn't share your screen: {e}", { e: friendlyError(e) });
}
