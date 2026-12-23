// The current day, for labels that depend on it ("14:32" becomes "Tue" at midnight). A list left
// open for days would keep yesterday's times otherwise.

class Today {
  /** Pass it to `shortTime(ms, today.now)`: only changes with the day. */
  now = $state(Date.now());

  constructor() {
    if (typeof document === "undefined") return;
    // Timers stop while a computer sleeps: looked at again when the app is back, too.
    setInterval(() => this.#check(), 60_000);
    window.addEventListener("focus", () => this.#check());
    document.addEventListener("visibilitychange", () => this.#check());
  }

  #check() {
    if (new Date().toDateString() !== new Date(this.now).toDateString()) this.now = Date.now();
  }
}

export const today = new Today();
