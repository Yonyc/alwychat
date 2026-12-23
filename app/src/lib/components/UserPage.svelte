<script lang="ts">
  import { peek, remember } from "$lib/cache";
  import { tr, trc } from "$lib/i18n/index.svelte";
  import { untrack } from "svelte";
  import { friendlyError } from "$lib/errors";
  import { confirm } from "$lib/stores/confirm.svelte";
  import { contextMenu } from "$lib/stores/menu.svelte";
  import { blocked } from "$lib/stores/blocked.svelte";
  import Ban from "@lucide/svelte/icons/ban";
  import Copy from "@lucide/svelte/icons/copy";
  import Flag from "@lucide/svelte/icons/flag";
  import MessageCircle from "@lucide/svelte/icons/message-circle";
  import ShieldOff from "@lucide/svelte/icons/shield-off";
  import UserCheck from "@lucide/svelte/icons/user-check";
  import UserPlus from "@lucide/svelte/icons/user-plus";
  import UserMinus from "@lucide/svelte/icons/user-minus";
  import UserX from "@lucide/svelte/icons/user-x";
  import {
    inviteUser,
    moderate,
    openDm,
    setUserPower,
    userProfile,
    type MemberInfo,
    type RoomDetails,
    type UserResult,
  } from "$lib/backend";
  import { presence } from "$lib/stores/presence.svelte";
  import { profiles } from "$lib/stores/profiles.svelte";
  import { can, roleName, ROLES } from "$lib/roles";
  import Avatar from "./Avatar.svelte";
  import PhotoViewer from "./PhotoViewer.svelte";
  import Dialog from "./Dialog.svelte";
  import Page from "./Page.svelte";

  /** Someone's profile; with `room`, also their role there and moderation. */
  let {
    userId,
    member = null,
    room = null,
    lastAdmin = false,
    onClose,
    onOpenChat,
    onChanged,
  }: {
    userId: string;
    member?: MemberInfo | null;
    room?: RoomDetails | null;
    /** Our own page: nobody else could run the chat, so we can't step down. */
    lastAdmin?: boolean;
    onClose: () => void;
    onOpenChat?: (roomId: string) => void;
    /** What just changed about them, for whoever gave us `member`. */
    onChanged?: (change: Partial<MemberInfo>) => void;
  } = $props();

  // svelte-ignore state_referenced_locally
  let profile = $state<UserResult | null>(peek<UserResult>(`user:${userId}`) ?? null);
  const isBlocked = $derived(blocked.has(userId));
  let busy = $state(false);
  let asking = $state<"kick" | "ban" | null>(null);
  let reason = $state("");

  $effect(() => {
    userProfile(userId).then((p) => (profile = remember(`user:${userId}`, p))).catch(() => {});
    void untrack(() => blocked.refresh());
    profiles.refresh([userId], 0);
  });

  const name = $derived(member?.name ?? profile?.name ?? userId);
  const avatar = $derived(member?.avatar ?? profile?.avatar ?? null);
  let viewing = $state(false);
  const isMe = $derived(member?.is_me ?? false);
  const myPower = $derived(room?.my_power ?? 0);
  // Moderation needs a higher level than theirs (and the permission).
  const above = $derived(!!room && !!member && myPower > member.power);
  const inRoom = $derived(member?.membership === "join" || member?.membership === "invite");
  const mayRoles = $derived(!!room && can(room.levels, myPower, "m.room.power_levels"));
  const canRole = $derived(!!room && above && inRoom && mayRoles);
  // Our own role: only downwards. An owner's can't be given up (it's part of the chat itself).
  const canStepDown = $derived(!!room && isMe && member?.membership === "join" && mayRoles && myPower > 0 && myPower < 150);
  const canInvite = $derived(!!room && can(room.levels, myPower, "invite"));
  const canKick = $derived(!!room && above && inRoom && can(room.levels, myPower, "kick"));
  const canDecline = $derived(!!room && above && member?.membership === "knock" && can(room.levels, myPower, "kick"));
  const canBan = $derived(!!room && above && member?.membership !== "leave" && can(room.levels, myPower, "ban"));

  /** What someone is here, under their name. */
  const standing = $derived.by(() => {
    if (!room || !member) return "";
    if (member.membership === "leave") return room.is_space ? tr("Not in this space") : tr("Not in this group");
    if (member.membership === "ban") return trc("person", "Banned");
    if (member.membership === "knock") return tr("Asking to join");
    return roleName(member.power) + (member.membership === "invite" ? tr(" · invited") : "");
  });

  async function act(what: () => Promise<unknown>, done?: string, change?: Partial<MemberInfo>): Promise<boolean> {
    busy = true;
    try {
      await what();
      if (done) contextMenu.flash(done);
      if (change) onChanged?.(change);
      return true;
    } catch (e) {
      contextMenu.flash(friendlyError(e));
      return false;
    } finally {
      busy = false;
    }
  }

  async function changeRole(power: number) {
    if (power === member!.power) return;
    if (isMe) {
      const yes = await confirm.ask({
        title: tr("Give up your role?"),
        text: tr("You'd go from {from} to {to}. You can't take it back yourself: another admin has to give it to you again.", {
          from: roleName(member!.power),
          to: roleName(power),
        }),
        action: tr("Give it up"),
        danger: true,
      });
      if (yes !== true) return;
    } else if (power >= myPower) {
      // Someone at our level is out of our reach from then on.
      const yes = await confirm.ask({
        title: power >= 100 ? tr("Make {name} an admin?", { name }) : tr("Make {name} a moderator?", { name }),
        text:
          power >= 100
            ? tr("They'll be able to do everything you can, removing people included. You can't take it back: only they can give it up.")
            : tr("They'll have the same role as you. You can't take it back: only they or an admin can."),
        action: power >= 100 ? tr("Make admin") : tr("Make moderator"),
        danger: true,
      });
      if (yes !== true) return;
    }
    const done = isMe
      ? tr("Your role: {role}", { role: roleName(power) })
      : power >= 100
        ? tr("{name} is now an admin", { name })
        : power >= 50
          ? tr("{name} is now a moderator", { name })
          : tr("{name} is now a member", { name });
    await act(() => setUserPower(room!.id, userId, power), done, { power });
  }

  async function message() {
    await act(async () => onOpenChat?.(await openDm(userId)));
  }

  const invite = () =>
    act(
      () => inviteUser(room!.id, userId),
      member?.membership === "knock" ? tr("{name} was accepted: they still have to join", { name }) : tr("{name} was invited", { name }),
      { membership: "invite", power: member?.membership === "leave" ? 0 : (member?.power ?? 0) },
    );

  async function remove() {
    if (member?.membership !== "invite") return void (asking = "kick");
    const yes = await confirm.ask({ title: tr("Cancel the invite for {name}?", { name }), action: tr("Cancel invite"), danger: true });
    if (yes === true) await act(() => moderate(room!.id, userId, "kick"), tr("The invite for {name} was cancelled", { name }), { membership: "leave" });
  }

  async function runAsked() {
    const kind = asking!;
    const ok = await act(
      () => moderate(room!.id, userId, kind, reason || null),
      kind === "kick" ? tr("{name} was removed", { name }) : tr("{name} is banned", { name }),
      { membership: kind === "kick" ? "leave" : "ban" },
    );
    // Refused: the question stays, with the reason typed.
    if (!ok) return;
    asking = null;
    reason = "";
  }

  function toggleBlock() {
    const on = !isBlocked;
    void act(
      () => blocked.set({ user_id: userId, name, avatar }, on),
      on ? tr("{name} is blocked", { name }) : tr("{name} is unblocked", { name }),
    );
  }

  function copyId() {
    navigator.clipboard?.writeText(userId).then(() => contextMenu.flash(tr("Copied")), () => {});
  }
</script>

{#if viewing && avatar}<PhotoViewer mxc={avatar} {name} onClose={() => (viewing = false)} />{/if}

<Page title={name} {onClose}>
  <div class="head">
    {#if avatar}
      <button class="photo" onclick={() => (viewing = true)} aria-label={tr("See the photo")}><Avatar {name} mxc={avatar} size={96} /></button>
    {:else}
      <Avatar {name} mxc={avatar} size={96} />
    {/if}
    <h2>{name}</h2>
    <button class="id" onclick={copyId} title={tr("Copy")}>{userId} <Copy size={13} /></button>
    {#if profiles.statusLabel(userId)}<p class="status">{profiles.statusLabel(userId)}</p>{/if}
    {#if presence.online(userId)}<p class="online">{tr("Online")}</p>{/if}
    {#if standing}<p class="role">{standing}</p>{/if}
  </div>

  {#if member?.membership === "knock" && (canInvite || canDecline)}
    <div class="m-buttons">
      {#if canDecline}<button class="m-btn plain" disabled={busy} onclick={() => act(() => moderate(room!.id, userId, "kick"), tr("{name} was declined", { name }), { membership: "leave" })}>{tr("Decline")}</button>{/if}
      {#if canInvite}<button class="m-btn" disabled={busy} onclick={invite}><UserCheck size={18} />{tr("Accept")}</button>{/if}
    </div>
  {/if}
  {#if member?.membership === "leave" && canInvite}
    <button class="m-row" disabled={busy} onclick={invite}>
      <span class="m-icon"><UserPlus size={20} /></span><span class="m-text"><strong>{tr("Invite again")}</strong></span>
    </button>
  {/if}
  {#if !isMe && onOpenChat}
    <button class="m-row" onclick={message} disabled={busy}>
      <span class="m-icon"><MessageCircle size={20} /></span><span class="m-text"><strong>{tr("Message")}</strong></span>
    </button>
  {/if}

  {#if room && member && (canRole || canStepDown)}
    <h3 class="m-section">{isMe ? tr("Your role in {value}", { value: room.name }) : tr("Role in {value}", { value: room.name })}</h3>
    <div class="m-seg" role="group" aria-label={tr("Role")}>
      {#each ROLES as r (r.power)}
        <button
          class:on={member.power === r.power}
          aria-pressed={member.power === r.power}
          disabled={busy || r.power > myPower || (isMe && lastAdmin)}
          onclick={() => changeRole(r.power)}>{r.label}</button
        >
      {/each}
    </div>
    {#if isMe && lastAdmin}<p class="m-hint">{tr("You're the only admin. To step down, make someone else an admin first.")}</p>{/if}
  {:else if room && member && !isMe && inRoom && mayRoles}
    <p class="m-hint">{tr("You can't change the role of someone whose role is the same as yours, or higher.")}</p>
  {/if}

  {#if canKick || canBan}
    <h3 class="m-section">{tr("Moderation")}</h3>
    {#if canKick}
      <button class="m-row danger" onclick={remove} disabled={busy}>
        <span class="m-icon"><UserMinus size={20} /></span><span class="m-text"><strong>{member?.membership === "invite" ? tr("Cancel invite") : room?.is_space ? tr("Remove from the space") : tr("Remove from the group")}</strong>{#if member?.membership !== "invite"}<small>{room?.join_rule === "public" ? tr("They can join again.") : tr("They can come back if invited.")}</small>{/if}</span>
      </button>
    {/if}
    {#if canBan}
      {#if member?.membership === "ban"}
        <button class="m-row" onclick={() => act(() => moderate(room!.id, userId, "unban"), tr("{name} is unbanned", { name }), { membership: "leave" })} disabled={busy}>
          <span class="m-icon"><ShieldOff size={20} /></span><span class="m-text"><strong>{tr("Unban")}</strong><small>{tr("They can be invited or join again")}</small></span>
        </button>
      {:else}
        <button class="m-row danger" onclick={() => (asking = "ban")} disabled={busy}>
          <span class="m-icon"><Ban size={20} /></span><span class="m-text"><strong>{tr("Ban")}</strong><small>{tr("Removed, and can't come back")}</small></span>
        </button>
      {/if}
    {/if}
  {/if}

  {#if !isMe}
    <h3 class="m-section">{tr("Privacy")}</h3>
    <button class="m-row" class:danger={!isBlocked} onclick={toggleBlock} disabled={busy}>
      <span class="m-icon"><UserX size={20} /></span>
      <span class="m-text"><strong>{isBlocked ? tr("Unblock") : tr("Block")}</strong><small>{isBlocked ? tr("See their messages and invites again") : tr("Hide their messages and invites, everywhere. They aren't told.")}</small></span>
    </button>
    <button class="m-row danger" onclick={() => (contextMenu.reporting = { userId, name, roomId: room?.id ?? null })}>
      <span class="m-icon"><Flag size={20} /></span>
      <span class="m-text"><strong>{tr("Report…")}</strong><small>{tr("To your server's admins")}</small></span>
    </button>
  {/if}
</Page>

{#if asking && room}
  <Dialog
    title={asking === "kick" ? tr("Remove {name} from {room}?", { name, room: room.name }) : tr("Ban {name} from {room}?", { name, room: room.name })}
    text={[
      asking === "ban"
        ? tr("They're removed and can't come back until someone unbans them.")
        : room.join_rule === "public"
          ? tr("They can join again.")
          : tr("They can come back if invited."),
      room.is_space ? tr("They stay in the chats they already joined.") : "",
    ]
      .filter(Boolean)
      .join(" ")}
    onClose={() => (asking = null)}
  >
    <input class="m-input" bind:value={reason} placeholder={tr("Reason (optional, they'll see it)")} aria-label={tr("Reason (optional, they'll see it)")} />
    {#snippet buttons()}
      <button class="m-btn plain" onclick={() => (asking = null)}>{tr("Cancel")}</button>
      <button class="m-btn danger" disabled={busy} onclick={runAsked}>{asking === "kick" ? tr("Remove") : tr("Ban")}</button>
    {/snippet}
  </Dialog>
{/if}

<style>
  .photo {
    padding: 0;
    border: none;
    border-radius: 50%;
    background: none;
    cursor: zoom-in;
  }
  .photo:focus {
    outline: none;
  }
  .photo:focus-visible {
    outline: 2px solid var(--accent-a);
    outline-offset: 3px;
  }
  .head {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 4px;
    margin: 8px 0 18px;
    text-align: center;
  }
  h2 {
    margin: 10px 0 0;
  }
  .id {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    border: none;
    background: none;
    color: var(--muted);
    font: inherit;
    font-size: 0.9rem;
    cursor: pointer;
  }
  p {
    margin: 0;
  }
  .status {
    color: var(--text);
  }
  .online {
    color: var(--online);
    font-size: 0.9rem;
  }
  .role {
    color: var(--muted);
    font-size: 0.9rem;
  }
</style>
