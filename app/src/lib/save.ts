import { fileAction, saveMedia } from "$lib/backend";
import { friendlyError } from "$lib/errors";
import { tr, trn } from "$lib/i18n/index.svelte";

// The iPhone app answers "Photos" / "Files" instead of a path.
const home = (path: string) => (path === "Photos" ? tr("Photos") : path === "Files" ? tr("Files") : path.replace(/^\/home\/[^/]+/, "~"));
const folder = (path: string) => home(path.includes("/") ? path.slice(0, path.lastIndexOf("/")) : path);

export { home as savedWhere };

/** Save photos/videos to the gallery folder, one after the other; returns a message for a toast.
 * `onProgress`: how many are done (saved or not). */
export async function saveToGallery(media: string[], onProgress?: (done: number) => void): Promise<string> {
  let lastPath = "";
  let failed = 0;
  let error = "";
  for (const [i, m] of media.entries()) {
    try {
      lastPath = await saveMedia(m, true);
    } catch (e) {
      failed++;
      error = friendlyError(e);
    }
    onProgress?.(i + 1);
  }
  const saved = media.length - failed;
  if (saved === 0) return tr("Couldn't save: {error}", { error });
  if (media.length === 1) return tr("Saved to {value}", { value: home(lastPath) });
  const done = trn(saved, "Saved {n} item to {folder}", "Saved {n} items to {folder}", { folder: folder(lastPath) });
  return failed ? `${done}. ${trn(failed, "{n} couldn't be saved: {error}", "{n} couldn't be saved: {error}", { error })}` : done;
}

/** Open or save a file message; returns a message for a toast, or null (opened, or cancelled). */
export async function runFileAction(media: string, action: "open" | "save_as" | "downloads"): Promise<string | null> {
  try {
    const result = await fileAction(media, action);
    if (!result) return null;
    // Where it went; just "Saved" when Android's own picker chose the place.
    const path = result.replace(/^Saved( to )?/, "");
    return path ? tr("Saved to {value}", { value: home(path) }) : tr("Saved");
  } catch (e) {
    if (/could run a program/.test(String(e)))
      return tr("This kind of file could run a program, so AlwyChat doesn't open it. Save it, and open it yourself only if you trust it.");
    const error = friendlyError(e);
    return action === "open" ? tr("Couldn't open the file: {e}", { e: error }) : tr("Couldn't save the file: {e}", { e: error });
  }
}
