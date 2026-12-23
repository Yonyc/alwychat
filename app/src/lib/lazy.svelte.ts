// Pages opened now and then (settings, camera, photo editor, group pages…): their code is a
// separate file, fetched after the start or at the latest when first shown, so starting the app
// doesn't read it. In a template: `{#if open && lazy.SettingsPage.C}<lazy.SettingsPage.C … />{/if}`:
// reading `C` fetches the page the first time, and shows it as soon as it's there.
import type { Component } from "svelte";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function later<C extends Component<any, any, any>>(load: () => Promise<{ default: C }>) {
  let ready = $state.raw<C | null>(null);
  let loading: Promise<unknown> | null = null;
  const fetch = (): Promise<unknown> =>
    (loading ??= load().then(
      (m) => (ready = m.default),
      (e) => {
        // Web, connection lost: tried again.
        console.warn("page not loaded", e);
        loading = null;
        setTimeout(fetch, 3000);
      },
    ));
  return {
    get C(): C | null {
      if (!ready) void fetch();
      return ready;
    },
    fetch,
  };
}

export const lazy = {
  MediaViewer: later(() => import("./components/MediaViewer.svelte")),
  ChatSettingsPage: later(() => import("./components/ChatSettingsPage.svelte")),
  CameraView: later(() => import("./components/CameraView.svelte")),
  SettingsPage: later(() => import("./components/SettingsPage.svelte")),
  PhotoEditor: later(() => import("./components/PhotoEditor.svelte")),
  UserPage: later(() => import("./components/UserPage.svelte")),
  SharedMediaPage: later(() => import("./components/SharedMediaPage.svelte")),
  ChatSearchPage: later(() => import("./components/ChatSearchPage.svelte")),
  NewChatPage: later(() => import("./components/NewChatPage.svelte")),
  SpaceSettingsPage: later(() => import("./components/SpaceSettingsPage.svelte")),
  CustomizePage: later(() => import("./components/CustomizePage.svelte")),
  CountdownsPage: later(() => import("./components/CountdownsPage.svelte")),
  EmotesPage: later(() => import("./components/EmotesPage.svelte")),
  PollCreator: later(() => import("./components/PollCreator.svelte")),
  CategoryPage: later(() => import("./components/CategoryPage.svelte")),
  FolderPage: later(() => import("./components/FolderPage.svelte")),
  EncryptionSheet: later(() => import("./components/EncryptionSheet.svelte")),
  SecurityPage: later(() => import("./components/SecurityPage.svelte")),
  RecoverySetup: later(() => import("./components/RecoverySetup.svelte")),
  ReportPage: later(() => import("./components/ReportPage.svelte")),
};

/** Once the app has been on screen for a while: the pages one by one, while nothing else
 * happens, so the first tap on them doesn't wait either. */
export function fetchPagesSoon() {
  const idle = (run: () => void) =>
    typeof requestIdleCallback === "function" ? requestIdleCallback(run, { timeout: 5000 }) : setTimeout(run, 300);
  const pages = Object.values(lazy);
  const next = () => {
    const page = pages.shift();
    if (page) void page.fetch().then(() => idle(next));
  };
  setTimeout(() => idle(next), 4000);
}
