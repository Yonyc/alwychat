// Changing the language reloads the app: Settings → Appearance opens again after it.
const KEY = "alwychat.reopenSettings";

export function reopenSettings() {
  try {
    sessionStorage.setItem(KEY, "1");
  } catch {}
}

/** Once: whether the app was reloaded from the language setting. */
export function settingsWereOpen(): boolean {
  try {
    const was = sessionStorage.getItem(KEY) === "1";
    sessionStorage.removeItem(KEY);
    return was;
  } catch {
    return false;
  }
}
