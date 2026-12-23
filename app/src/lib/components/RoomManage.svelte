<script lang="ts">
  import MuteChooser from "./MuteChooser.svelte";
  import { mutes } from "$lib/stores/mutes.svelte";
  import { laterTime } from "$lib/format";
  import { tr, trn } from "$lib/i18n/index.svelte";
  import Bell from "@lucide/svelte/icons/bell";
  import ChevronRight from "@lucide/svelte/icons/chevron-right";
  import Flag from "@lucide/svelte/icons/flag";
  import Link from "@lucide/svelte/icons/link";
  import Lock from "@lucide/svelte/icons/lock";
  import LogOut from "@lucide/svelte/icons/log-out";
  import X from "@lucide/svelte/icons/x";
  import ImageIcon from "@lucide/svelte/icons/image";
  import { mediaUrl } from "$lib/media";
  import { pickBanner } from "$lib/pickImage";
  import Pencil from "@lucide/svelte/icons/pencil";
  import ShieldCheck from "@lucide/svelte/icons/shield-check";
  import UserPlus from "@lucide/svelte/icons/user-plus";
  import Users from "@lucide/svelte/icons/users";
  import Ban from "@lucide/svelte/icons/ban";
  import { friendlyError } from "$lib/errors";
  import { confirm } from "$lib/stores/confirm.svelte";
  import { contextMenu } from "$lib/stores/menu.svelte";
  import { blocked } from "$lib/stores/blocked.svelte";
  import {
    enableRoomEncryption,
    leaveRoom,
    members as loadMembers,
    reportRoom,
    setHistoryVisibility,
    setJoinRule,
    setNotifyMode,
    setRoomAvatar,
    setSpaceBanner,
    spaceBanner,
    setRoomName,
    setRoomTopic,
    userProfile,
    type MemberInfo,
    type RoomDetails,
    type UserResult,
  } from "$lib/backend";
  import { chatList } from "$lib/stores/chatList.svelte";
  import { nav } from "$lib/stores/nav.svelte";
  import { spaces } from "$lib/stores/spaces.svelte";
  import { can, onlyAdmin } from "$lib/roles";
  import AvatarEdit from "./AvatarEdit.svelte";
  import { saved as savedMessages } from "$lib/stores/saved.svelte";
  import Dialog from "./Dialog.svelte";
  import LeaveSpaceDialog, { chatsInside, type Inside } from "./LeaveSpaceDialog.svelte";
  import MembersPage from "./MembersPage.svelte";
  import RolesPage from "./RolesPage.svelte";
  import TopicField, { TOPIC_MAX } from "./TopicField.svelte";
  import TopicText from "./TopicText.svelte";

  /**
   * The settings every chat and space has: photo, name, topic (header), then members, invites,
   * notifications, who can join / read history, encryption, roles, link, leave, report.
   * `part`: the header, or the rest (so a page can put its own sections in between).
   */
  let {
    room,
    part,
    reload,
    onLeft,
  }: {
    room: RoomDetails;
    /** "body": everything below the header; or one group of it. */
    part: "header" | "body" | "people" | "notify" | "privacy" | "leave";
    reload: () => void;
    onLeft?: () => void;
  } = $props();

  const may = (key: string) => can(room.levels, room.my_power, key);

  // A space's banner (AlwyChat's own room state; other apps don't show it).
  let banner = $state<string | null>(null);
  const loadBanner = () => (room.is_space ? spaceBanner(room.id).then((b) => (banner = b)).catch(() => {}) : Promise.resolve());
  $effect(() => {
    if (part === "header") void loadBanner();
  });
  async function chooseBanner() {
    const picked = await pickBanner().catch((e) => (contextMenu.flash(friendlyError(e)), null));
    if (!picked) return;
    URL.revokeObjectURL(picked.preview);
    await act(() => setSpaceBanner(room.id, picked.data));
    await loadBanner();
  }
  let editing = $state<{ name: string; topic: string } | null>(null);
  let page = $state<"members" | "invite" | "roles" | null>(null);
  let reporting = $state(false);
  let reason = $state("");
  let busy = $state(false);

  /** The server's copy (name, photo…) reaches this device with the next sync: look again. */
  function refresh() {
    reload();
    setTimeout(reload, 1500);
    setTimeout(reload, 4000);
  }

  /** True if it worked. These pages are long: the result shows at the bottom of the screen,
   * wherever we are, not at the end of the page. */
  async function act(what: () => Promise<unknown>, done?: string): Promise<boolean> {
    busy = true;
    try {
      await what();
      if (done) contextMenu.flash(done);
      refresh();
      return true;
    } catch (e) {
      contextMenu.flash(friendlyError(e));
      return false;
    } finally {
      busy = false;
    }
  }

  async function saveText() {
    const e = editing!;
    const saved = await act(async () => {
      // A 1:1 chat's name can be emptied: it shows the person's name again.
      if ((e.name.trim() || room.is_dm) && e.name.trim() !== (room.has_name ? room.name : "")) await setRoomName(room.id, e.name);
      if (e.topic.trim() !== (room.topic ?? "")) await setRoomTopic(room.id, e.topic);
    });
    if (saved) editing = null;
  }

  /** The menu goes back to what is really in force when the server refuses. */
  async function choose(select: HTMLSelectElement, current: () => string, save: (value: string) => Promise<void>) {
    if (!(await act(() => save(select.value)))) select.value = current();
  }

  // Spaces this chat could be open to: its parents we know of, or the one it already allows.
  const accessSpaces = $derived(room.allow_spaces.length ? room.allow_spaces : room.parent_spaces);
  const spaceName = (id: string) => spaces.list.find((s) => s.id === id)?.name ?? tr("the space");

  /** Leaving a space we have chats in: which of those to leave too. */
  let leavingSpace = $state<{ inside: Inside; question: { title: string; text: string; other?: string } } | null>(null);
  let leaving = $state(false);

  /** What leaving means here, from who else is in it. */
  function leaveQuestion(list: MemberInfo[] | null) {
    const others = list?.filter((m) => m.membership === "join" && !m.is_me);
    if (room.is_dm) {
      const name = list?.find((m) => !m.is_me)?.name ?? room.name;
      const theirs = others?.length === 0 ? "" : tr("{name} keeps their copy.", { name }) + " ";
      return {
        title: tr("Leave your chat with {name}?", { name }),
        text: `${tr("It disappears from your chats, with its messages.")} ${theirs}${tr("To talk again, start a new chat.")}`,
      };
    }
    const title = tr("Leave {name}?", { name: room.name });
    if (others?.length === 0)
      return {
        title,
        text: room.is_space
          ? tr("You're the only one in this space. Once you leave, nobody can come back: it's gone for good.")
          : tr("You're the only one in this group. Once you leave, nobody can come back: it's gone for good, with its messages."),
      };
    if (list && onlyAdmin(list))
      return {
        title,
        text: room.is_space
          ? tr("You're the only admin of this space. If you leave, nobody can change its settings, remove people or choose another admin. Choose someone to take over first.")
          : tr("You're the only admin of this group. If you leave, nobody can change its settings, remove people or choose another admin. Choose someone to take over first."),
        other: tr("Choose an admin"),
      };
    return {
      title,
      text:
        room.join_rule === "public"
          ? tr("You can join again later.")
          : room.join_rule === "restricted" && accessSpaces.length
            ? tr("You can join again as long as you're in {spaceName}.", { spaceName: spaceName(accessSpaces[0]) })
            : tr("You'll need a new invite to come back."),
    };
  }

  /** Our own notes: a private chat with nobody else in it. */
  const notes = $derived(savedMessages.is(room.id));

  async function startLeave() {
    if (leaving) return;
    leaving = true;
    try {
      if (notes) {
        const yes = await confirm.ask({
          title: tr("Delete your saved messages?"),
          text: tr("Everything you kept there is lost, on all your devices. It can't be undone."),
          action: tr("Delete"),
          danger: true,
        });
        if (yes !== true) return;
        await leaveRoom(room.id);
        onLeft?.();
        return;
      }
      // Not being able to look must not keep us in: the question then says less.
      const soon = <T,>(load: Promise<T>) => Promise.race([load.catch(() => null), new Promise<null>((r) => setTimeout(() => r(null), 5000))]);
      const [list, inside] = await Promise.all([soon(loadMembers(room.id)), room.is_space ? soon(chatsInside(room.id)) : null]);
      const question = leaveQuestion(list);
      if (inside?.chats.length || inside?.categories.length) {
        leavingSpace = { inside, question };
        return;
      }
      const answer = await confirm.ask({ ...question, action: question.other ? tr("Leave anyway") : tr("Leave"), danger: true });
      if (answer === "other") page = "members";
      if (answer !== true) return;
      await leaveRoom(room.id);
      onLeft?.();
    } catch (e) {
      contextMenu.flash(tr("Couldn't leave: {e}", { e: friendlyError(e) }));
    } finally {
      leaving = false;
    }
  }

  async function encrypt() {
    const yes = await confirm.ask({
      title: tr("Turn on encryption?"),
      text: tr("It can't be turned off. Bots, bridges and people who join later may not be able to read older messages."),
      action: tr("Turn on"),
    });
    if (yes === true) await act(() => enableRoomEncryption(room.id), tr("Encryption is on"));
  }

  async function report() {
    if (!(await act(() => reportRoom(room.id, reason), tr("Reported, thanks")))) return;
    reporting = false;
    reason = "";
  }

  /** Block or unblock the other person (1:1 chats), as on their profile. */
  async function toggleBlock(user: UserResult) {
    const on = !blocked.has(user.user_id);
    await act(
      () => blocked.set(user, on),
      on ? tr("{name} is blocked", { name: user.name }) : tr("{name} is unblocked", { name: user.name }),
    );
  }

  const link = $derived(
    `https://matrix.to/#/${encodeURIComponent(room.alias ?? room.id)}${room.alias ? "" : `?via=${room.id.split(":")[1]}`}`,
  );
  const historyLabels: Record<string, string> = {
    shared: tr("Members (all of it)"),
    invited: tr("Members, since they were invited"),
    joined: tr("Members, since they joined"),
    world_readable: tr("Anyone, even outside the group"),
  };
  function copyLink() {
    navigator.clipboard?.writeText(link).then(
      () => contextMenu.flash(tr("Link copied")),
      () => contextMenu.flash(tr("Couldn't copy the link")),
    );
  }

  // People waiting for an answer ("Ask to join").
  let asking = $state(0);
  const askable = $derived(room.join_rule === "knock");
  $effect(() => {
    if (!askable || (part !== "body" && part !== "people")) return void (asking = 0);
    void room;
    loadMembers(room.id).then((l) => (asking = l.filter((m) => m.membership === "knock").length), () => {});
  });

  /** "Off" asks for how long. */
  let muting = $state(false);
  type Mode = "default" | "all" | "mentions" | "mute";
  const mode = $derived<Mode>(room.notify_custom ? room.notify : "default");
  /** Just chosen: lit at once, until the saved choice says the same. */
  let wanted = $state<Mode | null>(null);
  $effect(() => {
    if (wanted === mode) wanted = null;
  });
  const shownMode = $derived(wanted ?? mode);
  async function chooseMode(next: Mode, save: () => Promise<unknown>) {
    wanted = next;
    if (!(await act(save))) wanted = null;
    // Changed elsewhere meanwhile: show what it really is.
    else setTimeout(() => wanted === next && (wanted = null), 6000);
  }
  /** Another mode ends a timed mute first (its end would otherwise switch it back later). */
  async function notifyMode(mode: "default" | "all" | "mentions") {
    if (mutes.roomUntil(room.id)) await mutes.unmuteRoom(room.id);
    await setNotifyMode(room.id, mode);
  }

  /** The other person (1:1 chats): their own profile photo and name. */
  let dmUser = $state<UserResult | null>(null);
  const dmUserId = $derived(room.is_dm ? (chatList.rooms.find((r) => r.id === room.id)?.dm_user ?? null) : null);
  $effect(() => {
    const other = dmUserId;
    if (!other || (part !== "header" && part !== "leave")) return;
    userProfile(other).then((p) => (dmUser = p), () => {});
    if (part === "leave") void blocked.refresh();
  });
  /** Just removed: hidden at once (the details only change once the server's copy syncs back). */
  let removed = $state(false);
  $effect(() => {
    if (!room.avatar) removed = false;
  });
  const removePhoto = () => act(() => setRoomAvatar(room.id, null)).then((ok) => (removed = ok));
  const photo = $derived(removed ? null : room.avatar);
  /** A 1:1 chat without its own photo shows the other person's (as in the chat list). The list's
   * summary still has the old chat photo right after a removal: then their profile photo. */
  const dmPhoto = $derived.by(() => {
    if (!room.is_dm || photo) return null;
    const summary = chatList.rooms.find((r) => r.id === room.id)?.avatar ?? null;
    return summary && summary !== room.avatar ? summary : (dmUser?.avatar ?? null);
  });
</script>

{#if part === "header"}
  {#if room.is_space && (banner || may("com.alwy.chat.room.banner"))}
    <div class="banner" class:empty={!banner}>
      {#if banner}<img src={mediaUrl(banner, 600)} alt="" />{/if}
      {#if may("com.alwy.chat.room.banner")}
        <div class="banner-actions">
          <button class="edit" disabled={busy} onclick={chooseBanner}><ImageIcon size={14} /> {banner ? tr("Change banner") : tr("Add a banner")}</button>
          {#if banner}<button class="edit" disabled={busy} onclick={() => act(() => setSpaceBanner(room.id, null)).then(loadBanner)}><X size={14} /> {tr("Remove")}</button>{/if}
        </div>
      {/if}
    </div>
  {/if}
  <div class="header">
    <AvatarEdit
      name={room.name}
      mxc={photo ?? dmPhoto}
      square={room.is_space}
      saved={notes}
      disabled={!may("m.room.avatar")}
      onPicked={async (data) => {
        // Refused: AvatarEdit says why and takes the new photo away again.
        await setRoomAvatar(room.id, data);
        removed = false;
        refresh();
      }}
    />
    {#if editing}
      <input class="m-input" bind:value={editing.name} placeholder={room.is_dm ? tr("Chat name (empty: their name)") : tr("Name")} maxlength="80" disabled={!may("m.room.name")} />
      {#if !room.is_dm}
        <TopicField bind:value={editing.topic} placeholder={tr("Topic")} disabled={!may("m.room.topic")} />
      {/if}
      <div class="m-buttons">
        <button class="m-btn plain" onclick={() => (editing = null)}>{tr("Cancel")}</button>
        <button class="m-btn" disabled={busy || (editing.topic.length > TOPIC_MAX && editing.topic !== room.topic)} onclick={saveText}>{tr("Save")}</button>
      </div>
    {:else}
      <h2>{savedMessages.title(room.id, room.name)}</h2>
      {#if room.topic}<TopicText topic={room.topic} />{/if}
      <p class="meta">
        {#if room.encrypted}<Lock size={13} /> {tr("Encrypted ·")}{/if}
        {notes ? tr("Notes only you can see") : trn(room.members, "{n} member", "{n} members")}
      </p>
      {#if room.is_dm}
        <!-- Messenger-style: a shared name and photo for a 1:1 chat (both people see them). -->
        <div class="dm-edits">
          {#if may("m.room.name")}
            <button class="edit" onclick={() => (editing = { name: room.has_name ? room.name : "", topic: "" })}><Pencil size={14} /> {room.has_name ? tr("Rename chat") : tr("Name this chat")}</button>
          {/if}
          {#if !photo && dmPhoto}
            <p class="no-photo">{tr("No chat photo: their profile photo is shown")}</p>
          {/if}
          {#if photo && may("m.room.avatar")}
            <button class="edit" disabled={busy} onclick={removePhoto}><X size={14} /> {tr("Remove chat photo")}</button>
          {/if}
        </div>
      {:else}
        <div class="dm-edits">
          {#if may("m.room.name") || may("m.room.topic")}
            <button class="edit" onclick={() => (editing = { name: room.name, topic: room.topic ?? "" })}><Pencil size={14} /> {tr("Edit name and topic")}</button>
          {/if}
          {#if photo && may("m.room.avatar")}
            <button class="edit" disabled={busy} onclick={removePhoto}><X size={14} /> {tr("Remove photo")}</button>
          {/if}
        </div>
      {/if}
    {/if}
  </div>
{:else}
  {@const all = part === "body"}
  {#if (all || part === "people") && !room.is_dm}
    {#if all}<h3 class="m-section">{tr("People")}</h3>{/if}
    <button class="m-row" onclick={() => (page = "members")}>
      <span class="m-icon"><Users size={20} /></span><span class="m-text"><strong>{tr("Members")}</strong>{#if asking}<small class="asking">{trn(asking, "{n} person is asking to join", "{n} people are asking to join")}</small>{/if}</span>
      <span class="m-end">{room.members}</span><ChevronRight size={18} />
    </button>
    {#if may("invite")}
      <button class="m-row" onclick={() => (page = "invite")}>
        <span class="m-icon"><UserPlus size={20} /></span><span class="m-text"><strong>{tr("Invite people")}</strong></span>
      </button>
    {/if}
    {#if room.join_rule === "public" || room.alias}
      <button class="m-row" onclick={copyLink}>
        <span class="m-icon"><Link size={20} /></span><span class="m-text"><strong>{tr("Copy link")}</strong><small>{link}</small>{#if room.join_rule === "invite"}<small>{tr("Only people you invited can use it.")}</small>{/if}</span>
      </button>
    {/if}
  {/if}

  {#if (all || part === "notify") && !room.is_space}
    {#if all}<h3 class="m-section">{tr("Notifications")}</h3>{/if}
    <div class="m-seg" role="group" aria-label={tr("Notifications")}>
      <button class:on={shownMode === "default"} aria-pressed={shownMode === "default"} disabled={busy} onclick={() => chooseMode("default", () => notifyMode("default"))}>{tr("Default")}</button>
      <button class:on={shownMode === "all"} aria-pressed={shownMode === "all"} disabled={busy} onclick={() => chooseMode("all", () => notifyMode("all"))}>{tr("All")}</button>
      <button class:on={shownMode === "mentions"} aria-pressed={shownMode === "mentions"} disabled={busy} onclick={() => chooseMode("mentions", () => notifyMode("mentions"))}>{tr("Mentions")}</button>
      <button class:on={shownMode === "mute"} aria-pressed={shownMode === "mute"} disabled={busy} onclick={() => (muting = true)}>{tr("Off")}</button>
    </div>
    {@const notify = shownMode === "default" ? room.notify : shownMode}
    {@const until = mutes.roomUntil(room.id)}
    <p class="m-hint"><Bell size={12} />
      {notify === "all" ? tr("Every message notifies you.") : notify === "mentions" ? tr("Only mentions and your keywords notify you.") : until ? tr("No notifications or unread badge until {time}.", { time: laterTime(until) }) : tr("No notifications or unread badge.")}
      {#if shownMode === "default"}{room.is_dm ? tr("(Your default for 1:1 chats.)") : tr("(Your default for groups.)")}{/if}
    </p>
    {#if muting}
      <MuteChooser title={tr("Mute {name}", { name: savedMessages.title(room.id, room.name) })} onPick={(until) => chooseMode("mute", () => mutes.muteRoom(room.id, until))} onClose={() => (muting = false)} />
    {/if}
  {/if}

  {#if (all || part === "privacy") && !room.is_dm}
    <h3 class="m-section">{tr("Privacy")}</h3>
    <div class="m-row">
      <span class="m-text"><span>{tr("Who can join")}</span></span>
      <select
        class="m-select"
        disabled={busy || !may("m.room.join_rules")}
        value={room.join_rule}
        onchange={(e) => choose(e.currentTarget, () => room.join_rule, (v) => setJoinRule(room.id, v, accessSpaces))}
      >
        <option value="invite">{tr("Invite only")}</option>
        {#if accessSpaces.length}<option value="restricted">{tr("Members of {spaceName}", { spaceName: spaceName(accessSpaces[0]) })}</option>{/if}
        <option value="knock">{tr("Ask to join")}</option>
        <option value="public">{tr("Anyone with the link")}</option>
        {#if !["invite", "restricted", "knock", "public"].includes(room.join_rule)}<option value={room.join_rule}>{room.join_rule}</option>{/if}
      </select>
    </div>
    {#if room.join_rule === "knock"}
      <p class="m-hint">{tr("People ask from another app (AlwyChat can't ask yet). You accept or decline them in Members.")}</p>
    {/if}
    {#if !room.is_space}
      <div class="m-row">
        <span class="m-text"><span>{tr("Who can read the history")}</span></span>
        <select
          class="m-select"
          disabled={busy || !may("m.room.history_visibility")}
          value={room.history}
          onchange={(e) => choose(e.currentTarget, () => room.history, (v) => setHistoryVisibility(room.id, v))}
        >
          {#each Object.entries(historyLabels) as [value, label] (value)}<option {value}>{label}</option>{/each}
        </select>
      </div>
    {/if}
  {/if}

  {#if (all || part === "privacy") && !room.is_space}
    <h3 class="m-section">{tr("Security")}</h3>
    {#if room.encrypted}
      <div class="m-row">
        <span class="m-icon"><ShieldCheck size={20} /></span>
        <span class="m-text"><strong>{tr("End-to-end encrypted")}</strong><small>{room.is_dm ? tr("Messages can only be read by the people in this chat.") : tr("Messages can only be read by the people in this group.")}</small></span>
      </div>
    {:else}
      <button class="m-row" disabled={busy || !may("m.room.encryption")} onclick={encrypt}>
        <span class="m-icon"><Lock size={20} /></span>
        <span class="m-text"><strong>{tr("Turn on encryption")}</strong><small>{tr("Not encrypted. Once on, it can't be turned off.")}</small></span>
      </button>
    {/if}
  {/if}

  {#if (all || part === "privacy") && !room.is_dm}
    <button class="m-row" onclick={() => (page = "roles")}>
      <span class="m-icon"><ShieldCheck size={20} /></span>
      <span class="m-text"><strong>{tr("Roles & permissions")}</strong><small>{may("m.room.power_levels") ? tr("Who can invite, remove, change settings…") : tr("See who can do what")}</small></span>
      <ChevronRight size={18} />
    </button>
  {/if}

  {#if all || part === "leave"}
  {#if all}<h3 class="m-section">{tr("Leave")}</h3>{/if}
  {#if room.is_dm && dmUserId}
    {@const user = dmUser ?? { user_id: dmUserId, name: room.name, avatar: null }}
    {@const on = blocked.has(dmUserId)}
    <button class="m-row" class:danger={!on} disabled={busy} onclick={() => toggleBlock(user)}>
      <span class="m-icon"><Ban size={20} /></span>
      <span class="m-text"><strong>{on ? tr("Unblock {name}", { name: user.name }) : tr("Block {name}", { name: user.name })}</strong><small>{on ? tr("See their messages and invites again") : tr("Hide their messages and invites, everywhere. They aren't told.")}</small></span>
    </button>
  {/if}
  <button class="m-row danger" onclick={startLeave} disabled={leaving}>
    <span class="m-icon"><LogOut size={20} /></span><span class="m-text"><strong>{notes ? tr("Delete saved messages") : room.is_space ? tr("Leave space") : room.is_dm ? tr("Leave chat") : tr("Leave group")}</strong></span>
  </button>
  {#if !notes}
  <button class="m-row danger" onclick={() => (reporting = true)}>
    <span class="m-icon"><Flag size={20} /></span><span class="m-text"><strong>{room.is_space ? tr("Report space") : room.is_dm ? tr("Report chat") : tr("Report group")}</strong><small>{tr("To your server's admins")}</small></span>
  </button>
  {/if}
  {/if}

  {#if leavingSpace}
    <LeaveSpaceDialog
      spaceId={room.id}
      inside={leavingSpace.inside}
      {...leavingSpace.question}
      onOther={() => ((leavingSpace = null), (page = "members"))}
      onClose={() => (leavingSpace = null)}
      onLeft={() => ((leavingSpace = null), onLeft?.())}
    />
  {/if}
  {#if reporting}
    <!-- Closed by mistake, the text typed is still there next time. -->
    <Dialog title={tr("Report {name}?", { name: room.name })} text={tr("Your server's admins get your message.")} onClose={() => (reporting = false)}>
      <input class="m-input" bind:value={reason} placeholder={tr("What's wrong?")} aria-label={tr("What's wrong?")} />
      {#snippet buttons()}
        <button class="m-btn plain" onclick={() => (reporting = false)}>{tr("Cancel")}</button>
        <button class="m-btn danger" disabled={busy || !reason.trim()} onclick={report}>{tr("Report")}</button>
      {/snippet}
    </Dialog>
  {/if}
{/if}

{#if page === "members" || page === "invite"}
  <MembersPage {room} startInviting={page === "invite"} onClose={() => (page = null)} onOpenChat={(id) => ((page = null), nav.openChat(id))} onChanged={reload} />
{:else if page === "roles"}
  <RolesPage {room} onClose={() => (page = null)} onChanged={reload} />
{/if}

<style>
  .no-photo {
    flex-basis: 100%;
    margin: 0;
    color: var(--muted);
    font-size: 0.85rem;
    text-align: center;
  }
  .banner {
    position: relative;
    aspect-ratio: 3;
    margin: 0 0 4px;
    border-radius: 16px;
    overflow: hidden;
    background: linear-gradient(135deg, var(--accent-a), var(--accent-b));
  }
  .banner.empty {
    aspect-ratio: 6;
    background: var(--surface-hover);
  }
  .banner img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    display: block;
  }
  .banner-actions {
    position: absolute;
    right: 8px;
    bottom: 8px;
    display: flex;
    gap: 6px;
  }
  .banner-actions .edit {
    background: rgb(0 0 0 / 0.55);
    color: #fff;
  }
  .header {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 6px;
    margin: 8px 0 10px;
    text-align: center;
  }
  .header .m-input {
    margin-top: 6px;
  }
  .header .m-buttons {
    width: 100%;
  }
  h2 {
    margin: 10px 0 0;
  }
  .meta {
    display: flex;
    align-items: center;
    gap: 5px;
    margin: 0;
    color: var(--muted);
    font-size: 0.9rem;
  }
  .dm-edits {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 6px;
  }
  .edit {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    margin-top: 4px;
    padding: 6px 12px;
    border: none;
    border-radius: 999px;
    background: var(--surface);
    color: var(--text);
    font: inherit;
    font-size: 0.9rem;
    cursor: pointer;
  }
  .m-hint :global(svg) {
    vertical-align: -1px;
  }
  .asking {
    color: var(--accent-a);
    font-weight: 600;
  }
</style>
