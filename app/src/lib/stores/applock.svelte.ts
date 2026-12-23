import { appLockState, hasBackend, isWeb, touchKeyboard, webHasFile, type AppLockState } from "$lib/backend";
import { tick } from "svelte";
import { prefs } from "./prefs.svelte";

/** The optional app lock: whether the lock screen is up, and when to bring it back. */
class AppLock {
  state = $state<AppLockState>({ enabled: false, biometry: null });
  /** Until the state is known at start-up, the app stays covered. */
  checking = $state(hasBackend);
  locked = $state(false);
  #hiddenAt: number | null = null;
  /** Where the cursor was when the lock came up. */
  #focused: HTMLElement | null = null;
  /** Sign out of this device (set by the start page): the way out of a forgotten PIN. */
  signOut: (() => Promise<void>) | null = null;

  async start() {
    if (!hasBackend) return;
    // Web: the core takes seconds to download. Without a lock file there's no lock (it's
    // removed on sign-out), so the app shows at once instead of under the cover.
    if (isWeb && !webHasFile("app_lock.json")) this.checking = false;
    try {
      this.state = await appLockState();
      this.locked = this.state.enabled;
    } finally {
      this.checking = false;
    }
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "hidden") {
        this.#hiddenAt ??= Date.now();
        return;
      }
      const away = this.#hiddenAt === null ? 0 : Date.now() - this.#hiddenAt;
      this.#hiddenAt = null;
      const after = (prefs.settings?.app_lock_after_s ?? 60) * 1000;
      if (this.state.enabled && away >= after) this.lock();
    });
  }

  async refresh() {
    this.state = await appLockState();
  }

  lock() {
    if (this.locked) return;
    this.locked = true;
    // The app behind is inert (+layout): the cursor must leave it too.
    this.#focused = document.activeElement as HTMLElement | null;
    this.#focused?.blur?.();
  }

  unlock() {
    this.locked = false;
    const back = this.#focused;
    this.#focused = null;
    // Carry on typing where we were (phones: that would open the keyboard).
    if (!touchKeyboard && back) void tick().then(() => back.isConnected && back.focus({ preventScroll: true }));
  }

  /** Nobody is signed in: nothing to protect, and no PIN in the way of signing in again. */
  release() {
    this.state = { ...this.state, enabled: false };
    this.#focused = null;
    this.locked = false;
  }
}

export const appLock = new AppLock();
