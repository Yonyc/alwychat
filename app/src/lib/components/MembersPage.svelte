<script lang="ts">
  import { personMenu } from "$lib/menus";
  import Shield from "@lucide/svelte/icons/shield";
  import { peek, remember } from "$lib/cache";
  import { tr, trn } from "$lib/i18n/index.svelte";
  import Link from "@lucide/svelte/icons/link";
  import UserPlus from "@lucide/svelte/icons/user-plus";
  import { friendlyError } from "$lib/errors";
  import { matches } from "$lib/fold";
  import { contextMenu } from "$lib/stores/menu.svelte";
  import { inviteUser, members as loadMembers, moderate, type MemberInfo, type RoomDetails, type UserResult } from "$lib/backend";
  import { presence } from "$lib/stores/presence.svelte";
  import { can, onlyAdmin, roleName } from "$lib/roles";
  import Avatar from "./Avatar.svelte";
  import Page from "./Page.svelte";
  import UserPage from "./UserPage.svelte";
  import UserPicker from "./UserPicker.svelte";

  /** Members of a chat or space by role, invited and banned ones, and inviting people. */
  let {
    room,
    startInviting = false,
    onClose,
    onOpenChat,
    onChanged,
  }: {
    room: RoomDetails;
    startInviting?: boolean;
    onClose: () => void;
    onOpenChat?: (roomId: string) => void;
    onChanged?: () => void;
  } = $props();

  // svelte-ignore state_referenced_locally
  const known = peek<MemberInfo[]>(`memberList:${room.id}`);
  let list = $state<MemberInfo[]>(known ?? []);
  let loaded = $state(!!known);
  let query = $state("");
  /** The person whose page is open: an ID, so the page follows the list. */
  let openId = $state<string | null>(null);
  /** As last listed: someone removed or unbanned leaves the list while their page is open. */
  let lastSeen = $state<MemberInfo | null>(null);
  const open = $derived.by((): MemberInfo | null => {
    if (!openId) return null;
    return list.find((m) => m.user_id === openId) ?? (lastSeen && { ...lastSeen, membership: "leave" });
  });
  function show(m: MemberInfo) {
    lastSeen = m;
    openId = m.user_id;
  }
  // svelte-ignore state_referenced_locally
  let inviting = $state(startInviting);
  let toInvite = $state<UserResult[]>([]);
  let busy = $state(false);
  /** Why the list couldn't be read / which invites failed. */
  let error = $state<string | null>(null);
  let inviteError = $state<string | null>(null);

  // What we just changed: the server said yes, but its copy only reaches the list with the
  // next sync. Until it does (or a few seconds pass), our version stands.
  const changed = new Map<string, { member: MemberInfo; until: number }>();
  function patched(from: MemberInfo[]): MemberInfo[] {
    for (const [id, c] of changed) {
      const now = from.find((m) => m.user_id === id);
      const same = now ? now.power === c.member.power && now.membership === c.member.membership : c.member.membership === "leave";
      if (same || c.until < Date.now()) changed.delete(id);
    }
    if (!changed.size) return from;
    return [...from.filter((m) => !changed.has(m.user_id)), ...[...changed.values()].map((c) => c.member).filter((m) => m.membership !== "leave")].sort(
      (a, b) => b.power - a.power || a.name.toLowerCase().localeCompare(b.name.toLowerCase()),
    );
  }

  function reload() {
    loadMembers(room.id)
      .then((m) => ((list = remember(`memberList:${room.id}`, patched(m))), (loaded = true), (error = null)))
      .catch((e) => ((error = friendlyError(e)), (loaded = true)));
  }
  $effect(reload);
  function refresh() {
    for (const ms of [0, 1500, 4000, 8000]) setTimeout(() => (reload(), onChanged?.()), ms);
  }

  /** Someone's role or place in the chat changed (from their page). */
  function onMember(change: Partial<MemberInfo>) {
    if (!open) return;
    const member = { ...open, ...change };
    lastSeen = member;
    changed.set(member.user_id, { member, until: Date.now() + 7000 });
    list = remember(`memberList:${room.id}`, patched(list));
    refresh();
  }

  // Our own role as listed: it changes here first when we step down.
  const myPower = $derived(list.find((m) => m.is_me)?.power ?? room.my_power);
  const here = $derived({ ...room, my_power: myPower });
  const canInvite = $derived(can(room.levels, myPower, "invite"));
  const canUnban = $derived(can(room.levels, myPower, "ban"));
  const shown = $derived(list.filter((m) => matches(query, m.name, m.user_id)));
  const groups = $derived([
    // First: they're waiting for an answer.
    { title: tr("Asking to join"), people: shown.filter((m) => m.membership === "knock") },
    { title: tr("Admins"), people: shown.filter((m) => m.membership === "join" && m.power >= 100) },
    { title: tr("Moderators"), people: shown.filter((m) => m.membership === "join" && m.power >= 50 && m.power < 100) },
    { title: tr("Members"), people: shown.filter((m) => m.membership === "join" && m.power < 50) },
    { title: tr("Invited"), people: shown.filter((m) => m.membership === "invite") },
    { title: tr("Banned"), people: shown.filter((m) => m.membership === "ban") },
  ]);
  const link = $derived(
    `https://matrix.to/#/${encodeURIComponent(room.alias ?? room.id)}${room.alias ? "" : `?via=${room.id.split(":")[1]}`}`,
  );

  async function sendInvites() {
    busy = true;
    inviteError = null;
    const failed: { user: UserResult; why: string }[] = [];
    const invited: UserResult[] = [];
    for (const u of toInvite) {
      try {
        // A ban must be lifted first (the picker says so).
        if (list.some((m) => m.user_id === u.user_id && m.membership === "ban")) await moderate(room.id, u.user_id, "unban");
        await inviteUser(room.id, u.user_id);
        invited.push(u);
      } catch (e) {
        failed.push({ user: u, why: friendlyError(e) });
      }
    }
    busy = false;
    if (invited.length) contextMenu.flash(tr("Invited {value}", { value: invited.map((u) => u.name).join(", ") }));
    // Those that failed stay chosen, to try again.
    toInvite = failed.map((f) => f.user);
    inviteError = failed.map((f) => `${f.user.name}: ${f.why}`).join("\n") || null;
    if (invited.length) refresh();
    if (!failed.length) closeInvite();
  }

  function closeInvite() {
    inviteError = null;
    toInvite = [];
    if (startInviting) onClose();
    else inviting = false;
  }

  function copyLink() {
    navigator.clipboard?.writeText(link).then(
      () => contextMenu.flash(tr("Link copied")),
      () => contextMenu.flash(tr("Couldn't copy the link")),
    );
  }
</script>

{#snippet invitePanel()}
  <UserPicker
    multiple
    bind:picked={toInvite}
    exclude={list.filter((m) => m.membership === "join" || m.membership === "invite").map((m) => m.user_id)}
    banned={list.filter((m) => m.membership === "ban").map((m) => m.user_id)}
    {canUnban}
  />
  <div class="sticky">
    {#if inviteError}<p class="m-error" role="alert">{inviteError}</p>{/if}
    <button class="m-btn" disabled={!toInvite.length || busy} onclick={sendInvites}>
      {busy ? tr("Inviting…") : toInvite.length ? trn(toInvite.length, "Invite {n} person", "Invite {n} people") : tr("Invite")}
    </button>
  </div>
{/snippet}

<Page title={inviting ? tr("Invite to {name}", { name: room.name }) : tr("Members · {members}", { members: room.members })} onClose={inviting ? closeInvite : onClose}>
  {#if inviting}
    {@render invitePanel()}
  {:else}
    {#if canInvite}
      <button class="m-row" onclick={() => (inviting = true)}>
        <span class="m-icon"><UserPlus size={20} /></span><span class="m-text"><strong>{tr("Invite people")}</strong></span>
      </button>
    {/if}
    {#if room.join_rule === "public" || room.alias}
      <button class="m-row" onclick={copyLink}>
        <span class="m-icon"><Link size={20} /></span><span class="m-text"><strong>{tr("Copy link")}</strong><small>{link}</small>{#if room.join_rule === "invite"}<small>{tr("Only people you invited can use it.")}</small>{/if}</span>
      </button>
    {/if}
    {#if list.length > 8}<input class="m-input search" type="search" placeholder={tr("Find a member")} bind:value={query} />{/if}
    {#each groups as g (g.title)}
      {#if g.people.length}
        <h3 class="m-section">{g.title} · {g.people.length}</h3>
        {#each g.people as m (m.user_id)}
          <button
            class="m-row"
            onclick={() => show(m)}
            oncontextmenu={(e) =>
              personMenu(e, { userId: m.user_id, name: m.name }, { isMe: m.is_me, roomId: room.id, extra: [{ label: tr("Role and moderation"), icon: Shield, run: () => show(m) }] })}
          >
            <span class="av">
              <Avatar name={m.name} mxc={m.avatar} size={40} />
              {#if presence.online(m.user_id)}<span class="dot"></span>{/if}
            </span>
            <span class="m-text"><strong>{m.name}{m.is_me ? tr(" (you)") : ""}</strong><small>{m.user_id}</small></span>
            {#if m.power !== 0 && m.power !== 50 && m.power !== 100}<span class="m-end">{roleName(m.power)}</span>{/if}
          </button>
        {/each}
      {/if}
    {/each}
    {#if !loaded}<p class="m-hint">{tr("Loading…")}</p>
    {:else if query.trim() && !shown.length}<p class="m-hint">{tr("No member called “{query}”", { query: query.trim() })}</p>{/if}
    {#if error}<p class="m-error" role="alert">{error}</p>{/if}
  {/if}
</Page>

{#if open}
  <UserPage
    userId={open.user_id}
    member={open}
    room={here}
    lastAdmin={onlyAdmin(list)}
    onClose={() => (openId = null)}
    {onOpenChat}
    onChanged={onMember}
  />
{/if}

<style>
  .search {
    margin: 8px 0;
  }
  .av {
    position: relative;
    display: flex;
  }
  .dot {
    position: absolute;
    right: 0;
    bottom: 0;
    width: 11px;
    height: 11px;
    border: 2px solid var(--bg);
    border-radius: 50%;
    background: #31d158;
  }
  .sticky {
    position: sticky;
    bottom: 0;
    padding: 12px 0 6px;
    background: var(--bg);
    white-space: pre-line;
  }
  .sticky .m-btn {
    width: 100%;
  }
  .sticky .m-error {
    max-height: 30vh;
    margin-top: 0;
    overflow-y: auto;
  }
</style>
