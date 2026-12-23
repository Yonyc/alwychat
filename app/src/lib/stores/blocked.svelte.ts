// Who we blocked (ignored), shared by everything that shows it: a person's page, the chat with
// them, its settings. The same list as Settings → Blocked people.
import { ignoredUsers, setIgnored, type UserResult } from "$lib/backend";
import { peek, remember } from "$lib/cache";

class Blocked {
  list = $state.raw<UserResult[]>(peek<UserResult[]>("blocked") ?? []);

  has(userId: string | null | undefined): boolean {
    return !!userId && this.list.some((u) => u.user_id === userId);
  }

  /** Read it again (also changed from our other devices). False on an error: what we had
   * stays. */
  refresh() {
    return ignoredUsers().then(
      (l) => ((this.list = remember("blocked", l)), true),
      () => false,
    );
  }

  /** Shown at once; put back if the server refuses (then it throws). */
  async set(user: UserResult, on: boolean) {
    const before = this.list;
    const others = before.filter((u) => u.user_id !== user.user_id);
    this.list = remember("blocked", on ? [...others, user] : others);
    try {
      await setIgnored(user.user_id, on);
    } catch (e) {
      this.list = remember("blocked", before);
      throw e;
    }
  }
}

export const blocked = new Blocked();
