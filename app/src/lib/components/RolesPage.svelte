<script lang="ts">
  import { tr } from "$lib/i18n/index.svelte";
  import { friendlyError } from "$lib/errors";
  import { confirm } from "$lib/stores/confirm.svelte";
  import { contextMenu } from "$lib/stores/menu.svelte";
  import { setPermission, type RoomDetails } from "$lib/backend";
  import { PERMISSION_LABELS, can } from "$lib/roles";
  import Page from "./Page.svelte";

  /** Who may do what in a chat or space (power levels), as Everyone / Moderators / Admins. */
  let { room, onClose, onChanged }: { room: RoomDetails; onClose: () => void; onChanged: () => void } = $props();

  // svelte-ignore state_referenced_locally
  let levels = $state({ ...room.levels });
  let busy = $state<string | null>(null);

  const editable = $derived(can(room.levels, room.my_power, "m.room.power_levels"));
  const shown = $derived(
    PERMISSION_LABELS.filter(([key]) =>
      room.is_space ? !["events_default", "redact", "org.matrix.msc3401.call.member", "m.room.pinned_events", "m.room.encryption"].includes(key) : key !== "m.space.child",
    ),
  );
  const options = (key: string) => {
    if (key === "users_default")
      return [
        { power: 0, label: tr("Member") },
        { power: 50, label: tr("Moderator") },
      ];
    const all = [
      { power: 0, label: tr("Everyone") },
      { power: 50, label: tr("Moderators") },
      { power: 100, label: tr("Admins") },
    ];
    // Matrix only lets people act on those below them: "Everyone" may remove or ban nobody.
    return (key === "kick" || key === "ban") && levels[key] !== 0 ? all.slice(1) : all;
  };

  async function change(key: string, power: number, select: HTMLSelectElement) {
    const before = levels[key] ?? 50;
    // Not only for people who join later: everyone here without a role moves up at once.
    if (key === "users_default" && power > before) {
      const yes = await confirm.ask({
        title: tr("Make every member a moderator?"),
        text: room.is_space
          ? tr("Everyone in this space who is only a member becomes a moderator now, and so does everyone who joins later. They can do all that moderators can: see the list above.")
          : tr("Everyone in this group who is only a member becomes a moderator now, and so does everyone who joins later. They can do all that moderators can: see the list above."),
        action: tr("Make them moderators"),
        danger: true,
      });
      if (yes !== true) return void (select.value = String(before));
    }
    levels[key] = power;
    busy = key;
    try {
      await setPermission(room.id, key, power);
      onChanged();
    } catch (e) {
      levels[key] = before;
      select.value = String(before);
      contextMenu.flash(friendlyError(e));
    } finally {
      busy = null;
    }
  }
</script>

<Page title={tr("Roles & permissions")} {onClose}>
  <p class="m-hint">
    {editable ? tr("Admins can always do everything. Moderators have what you allow them below.") : tr("Only admins can change these.")}
  </p>
  {#each shown as [key, label] (key)}
    {@const value = levels[key] ?? 50}
    {@const opts = options(key)}
    <div class="m-row">
      <!-- A space has no theme or nicknames: its banner is what's left there. -->
      <span class="m-text"><span>{room.is_space && key === "state_default" ? tr("Change the banner and other settings") : label}</span>{#if key === "users_default"}<small>{tr("Members already here and people who join later")}</small>{/if}</span>
      <select class="m-select" aria-label={label} disabled={!editable || busy === key || value > room.my_power} value={value} onchange={(e) => change(key, Number(e.currentTarget.value), e.currentTarget)}>
        {#each opts as o (o.power)}<option value={o.power} disabled={o.power > room.my_power}>{o.label}</option>{/each}
        {#if !opts.some((o) => o.power === value)}<option value={value}>{tr("Level {value}", { value: value })}</option>{/if}
      </select>
    </div>
  {/each}
</Page>
