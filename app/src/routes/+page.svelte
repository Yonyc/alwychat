<script lang="ts">
  import logo from "$lib/assets/logo.svg";
  import { tr } from "$lib/i18n/index.svelte";
  import { onMount } from "svelte";
  import { fade, fly } from "svelte/transition";
  import {
    cancelLogin,
    discoverServer,
    endSession,
    hasBackend,
    isBubble,
    isWeb,
    login,
    logout,
    onLoginPage,
    openLoginPage,
    prepareLogin,
    onSessionEnded,
    restoreSession,
    holdUntilRestored,
    warmUpWeb,
    webHasSession,
    type Account,
    type ServerInfo,
  } from "$lib/backend";
  // The app itself (most of the code) loads only once someone is signed in: the sign-in and
  // invite screens show without waiting for it.
  // An Android chat bubble's window shows just its chat.
  const loadApp = (): Promise<typeof import("$lib/components/ChatsScreen.svelte")> =>
    isBubble ? import("$lib/components/BubbleScreen.svelte") : import("$lib/components/ChatsScreen.svelte");
  let appModule = $state<Awaited<ReturnType<typeof loadApp>> | null>(null);
  $effect(() => {
    if (view === "signed-in" && !appModule) loadApp().then((m) => (appModule = m));
  });
  import { dropInvite, pendingInvite, takeInviteFromAddress } from "$lib/invite";
  import { afterNavigate, replaceState } from "$app/navigation";
  import { hideSplash } from "$lib/splash";
  import { friendlyError } from "$lib/errors";
  import { appLock } from "$lib/stores/applock.svelte";

  type View = "loading" | "signed-out" | "waiting" | "signed-in";

  let view = $state<View>("loading");
  // Keep the logo up while there's nothing to show yet (restoring a session without a kept
  // account, the app lock check); a few seconds at most, then the "Opening your chats…" text.
  $effect(() => {
    if ((view !== "loading" || slow) && !(view === "signed-in" && !appModule) && !appLock.checking) hideSplash();
  });
  /** The local restore is quick: only say something if it isn't. */
  let slow = $state(false);
  setTimeout(() => (slow = true), 1200);
  // Builds may preset another server (VITE_DEFAULT_MATRIX_SERVER, e.g. in a gitignored .env.local).
  // The web version also asks the site that hosts it (`config.json`, the Docker image's
  // DEFAULT_MATRIX_SERVER), remembered for the next visit so it's there at once.
  const SITE_SERVER = "alwychat.siteServer";
  const siteServer = () => {
    try {
      return localStorage.getItem(SITE_SERVER);
    } catch {
      return null;
    }
  };
  /** What was typed: a server, or someone's whole address (@name:server). */
  let typed = $state((isWeb && siteServer()) || import.meta.env.VITE_DEFAULT_MATRIX_SERVER || "matrix.org");
  /** The person typed a server: the site's choice no longer replaces it. */
  let serverTyped = false;
  if (isWeb)
    fetch(new URL("config.json", document.baseURI), { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((config: { default_server?: string } | null) => {
        const preset = config?.default_server?.trim();
        if (!preset) return;
        try {
          localStorage.setItem(SITE_SERVER, preset);
        } catch {}
        if (!serverTyped) typed = preset;
      })
      .catch(() => {});
  /** The server to use: the part after the colon of a whole address (its port too). */
  const server = $derived(/^@[^:\s]*:(\S+)$/.exec(typed.trim())?.[1] ?? typed.trim());
  let account = $state<Account | null>(null);
  let error = $state<string | null>(null);
  /** "… (server lookup)": which step the server didn't answer, on a line of its own. */
  const errorParts = $derived(/^(.*[.!?]) \(([^()]+)\)$/s.exec(error ?? ""));
  /** From an invite link (/register?token=…): offer to create an account on this app's server. */
  const fromLink = takeInviteFromAddress();
  // The token is kept: no need to show it in the address bar (once the router is ready).
  afterNavigate(() => {
    if (fromLink && location.pathname === "/register") replaceState("/", {});
  });
  let invite = $state(pendingInvite());

  // The server is looked up while typing (after a pause): sign-in only starts on one that
  // exists and supports what AlwyChat needs (browser sign-in, sliding sync).
  type Check =
    | { state: "checking"; for: string }
    | { state: "ok"; for: string; info: ServerInfo }
    | { state: "missing" | "unsupported" | "hint"; for: string; reason: string; detail?: string };
  let check = $state<Check | null>(null);
  let checkTimer: ReturnType<typeof setTimeout> | undefined;
  let firstCheck = true;
  async function lookUp(name: string): Promise<Check> {
    try {
      const info = await discoverServer(name);
      if (!info.oauth_issuer) {
        return { state: "unsupported", for: name, reason: tr("AlwyChat can't sign in on this server. Try another one, or ask whoever runs it.") };
      }
      if (!info.sliding_sync) {
        return { state: "unsupported", for: name, reason: tr("This server needs an update before AlwyChat can use it. Ask whoever runs it.") };
      }
      return { state: "ok", for: name, info };
    } catch (e) {
      // Anything more precise than "no answer" (certificate, time-out…) is shown too: it left
      // nothing to go on when a server that works elsewhere failed on one phone.
      const detail = friendlyError(e);
      const vague = detail === tr("Can't reach your server. Check your connection.") || /HTTP 4\d\d/.test(detail);
      const reason =
        navigator.onLine === false
          ? tr("No connection. AlwyChat will try again by itself.")
          : serverTyped
            ? tr("No chat server found at {name}. Check the spelling, or your connection.", { name })
            : tr("Can't reach {name}. Check your connection: AlwyChat keeps trying by itself.", { name });
      return { state: "missing", for: name, reason, detail: vague ? undefined : detail };
    }
  }
  /** Goes up to look the same server up again: after a failure every few seconds, and as soon as
   * the network or the person is back. */
  let attempt = $state(0);
  let lastAttempt = 0;
  $effect(() => {
    const name = server;
    const again = attempt !== lastAttempt;
    lastAttempt = attempt;
    clearTimeout(checkTimer);
    let stale = false;
    if (!hasBackend || !name) return void (check = null);
    const isServer = /^[^\s@]+$/.test(name) && /\S\.\S|localhost/.test(name);
    // Trying again by itself keeps the message on screen (no flicker).
    if (!again) check = isServer ? { state: "checking", for: name } : null;
    // The preset server is looked up at once; typed ones after a pause.
    checkTimer = setTimeout(async () => {
      if (!isServer) {
        const reason = name.includes("@")
          ? tr("This is your server's address, not your email. For example: matrix.org")
          : tr("A server's address has a dot, like matrix.org. It's the part after the colon in your address, @name:matrix.org.");
        return void (check = { state: "hint", for: name, reason });
      }
      const result = await lookUp(name);
      if (stale) return;
      check = result;
      // Web: register the app and prepare the attempt now, so the button opens the server's
      // page without any wait.
      if (result.state === "ok") prepareLogin(name, invite);
    }, firstCheck || again ? 0 : name.includes("@") || !isServer ? 1000 : 600);
    firstCheck = false;
    return () => (stale = true);
  });
  $effect(() => {
    if (view !== "signed-out" || check?.state !== "missing") return;
    const retry = () => document.visibilityState === "visible" && attempt++;
    const timer = setTimeout(retry, 5000);
    window.addEventListener("online", retry);
    document.addEventListener("visibilitychange", retry);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("online", retry);
      document.removeEventListener("visibilitychange", retry);
    };
  });
  // Usable while the server is still being looked up: signing in then just finishes that first.
  const ready = $derived(!!check && check.for === server && (check.state === "ok" || check.state === "checking"));

  onMount(async () => {
    if (!hasBackend) return void (view = "signed-out");
    // Never a full sign-out here: that would delete this device's keys on a false alarm.
    onSessionEnded(async () => {
      await endSession().catch(() => {});
      keepAccount(null);
      account = null;
      view = "signed-out";
      appLock.release();
      error = tr("Your session ended. Please sign in again.");
    });
    // Someone is (probably) signed in: fetch the app's code while the session is restored.
    if (!isWeb || webHasSession()) loadApp().then((m) => (appModule = m));
    // Web, nobody signed in here: show sign-in now, the core keeps loading behind it.
    if (isWeb && !webHasSession()) {
      view = "signed-out";
      warmUpWeb();
      return;
    }
    // Web: the core takes seconds to download and start. The account we had last time goes on
    // screen right away (chat list from what was kept) and the app's commands wait for the restore.
    const kept = isWeb ? keptAccount() : null;
    const restoring = restoreSession();
    if (kept) {
      holdUntilRestored(restoring);
      account = kept;
      view = "signed-in";
    }
    let restored: Account | null = null;
    try {
      restored = await restoring;
    } catch (e) {
      error = friendlyError(e);
    }
    const same = kept && restored && JSON.stringify(kept) === JSON.stringify(restored);
    if (!same) account = restored;
    keepAccount(restored);
    view = restored ? "signed-in" : "signed-out";
    if (!restored) appLock.release();
    // Already signed in: the invite was for someone new.
    if (restored) forgetInvite();
  });

  const ACCOUNT_KEY = "alwychat.account";
  function keptAccount(): Account | null {
    try {
      const a = JSON.parse(localStorage.getItem(ACCOUNT_KEY) ?? "null");
      return a && typeof a.user_id === "string" && typeof a.device_id === "string" ? a : null;
    } catch {
      return null;
    }
  }
  function keepAccount(a: Account | null) {
    try {
      if (a) localStorage.setItem(ACCOUNT_KEY, JSON.stringify(a));
      else localStorage.removeItem(ACCOUNT_KEY);
    } catch {}
  }

  function forgetInvite() {
    dropInvite();
    invite = null;
  }

  /** The server's sign-in page once the app has asked the browser to show it (apps only). */
  let loginPage = $state<string | null>(null);
  let copied = $state(false);
  async function copyLoginPage() {
    if (!loginPage) return;
    try {
      await navigator.clipboard.writeText(loginPage);
      copied = true;
    } catch (e) {
      error = friendlyError(e);
    }
  }

  async function signIn(event: SubmitEvent) {
    event.preventDefault();
    error = null;
    if (!ready) return;
    view = "waiting";
    loginPage = null;
    copied = false;
    const stop = isWeb ? () => {} : await onLoginPage((url) => (loginPage = url)).catch(() => () => {});
    try {
      account = await login(server, invite ?? undefined);
      keepAccount(account);
      forgetInvite();
      view = "signed-in";
    } catch (e) {
      if (view === "waiting") error = friendlyError(e);
      view = "signed-out";
    } finally {
      stop();
    }
  }

  function cancelSignIn() {
    view = "signed-out";
    cancelLogin().catch(() => {});
  }

  let signingOut: Promise<void> | null = null;
  /** Once, however often it's asked: on a slow server a second tap would start a second one. */
  const signOut = () => (signingOut ??= doSignOut().finally(() => (signingOut = null)));
  async function doSignOut() {
    error = null;
    try {
      await logout();
    } catch (e) {
      error = friendlyError(e);
    }
    // What was kept to open things instantly goes with the account.
    const [{ chatList }, { chat }] = await Promise.all([import("$lib/stores/chatList.svelte"), import("$lib/stores/chat.svelte")]);
    chatList.reset(true);
    chat.forget();
    keepAccount(null);
    account = null;
    view = "signed-out";
    appLock.release();
  }
  // The lock screen's way out of a forgotten PIN.
  appLock.signOut = signOut;
</script>

{#snippet problem()}
  {#if check && check.state !== "ok" && check.state !== "checking"}
    <p class="check {check.state}" aria-live="polite">{check.reason}</p>
    {#if check.detail}<p class="check detail">{tr("Details: {detail}", { detail: check.detail })}</p>{/if}
    {#if check.state === "missing"}
      <button type="button" class="again" onclick={() => ((check = { state: "checking", for: server }), attempt++)}>{tr("Try again")}</button>
    {/if}
  {/if}
{/snippet}

{#if view === "signed-in" && account && appModule}
  <appModule.default {account} onSignOut={signOut} />
{:else if view === "signed-in"}
  <main class="hidden"></main>
{:else}
<main class:hidden={view === "loading" && !slow}>
  <div class="brand">
    <img src={logo} alt="" width="56" height="56" />
    <h1>{tr("AlwyChat")}</h1>
  </div>

  {#if !hasBackend}
    <p class="error">
      {tr("This page is the app's interface only. Run")} <code>pnpm tauri dev</code> {tr("and use the AlwyChat window (a web version comes later).")}
    </p>
  {/if}

  {#key view}
    <section in:fly={{ y: 12, duration: 250 }}>
      {#if view === "loading"}
        {#if slow}<p class="muted" in:fade>{tr("Opening your chats…")}</p>{/if}
      {:else if view === "signed-out" && invite !== null}
        <form class="invite" onsubmit={signIn}>
          <h2>{tr("You're invited")}</h2>
          <p>{tr("Create your account on {server} to chat with your friends.", { server: server })}</p>
          <button disabled={!hasBackend || !ready}>{tr("Create my account")}</button>
          {@render problem()}
          <p class="muted">{tr("Your browser will open your server's page, then bring you back here.")}</p>
          <button type="button" class="ghost" onclick={forgetInvite}>{tr("I already have an account")}</button>
        </form>
      {:else if view === "signed-out"}
        <form onsubmit={signIn}>
          <label for="server">{tr("Your server")}</label>
          <div class="row">
            <input
              id="server"
              bind:value={typed}
              oninput={() => ((serverTyped = true), (error = null))}
              placeholder="matrix.org"
              type="text"
              inputmode="url"
              enterkeyhint="go"
              autocapitalize="off"
              autocomplete="off"
              autocorrect="off"
              spellcheck="false"
            />
            <button disabled={!hasBackend || !ready}>{tr("Sign in")}</button>
          </div>
          {#if check?.state === "checking"}
            <p class="check" aria-live="polite">{tr("Looking for the server…")}</p>
          {:else if check?.state === "ok"}
            <p class="check ok" aria-live="polite">✓ {tr("Found {host}", { host: new URL(check.info.homeserver).host })}</p>
          {:else}
            {@render problem()}
          {/if}
          <p class="muted">{tr("Your browser will open your server's sign-in page.")}</p>
        </form>
      {:else if view === "waiting"}
        <div class="waiting">
          <div class="spinner" aria-hidden="true"></div>
          {#if loginPage || isWeb}
            <p>{tr("Finish signing in in your browser…")}</p>
            <p class="muted">{tr("This window will update by itself.")}</p>
          {:else}
            <p>{tr("Connecting to {server}…", { server: server })}</p>
          {/if}
          {#if loginPage}
            <p class="muted">{tr("The browser didn't open, or you closed it?")}</p>
            <button class="ghost" onclick={() => loginPage && openLoginPage(loginPage).catch((e) => (error = friendlyError(e)))}>{tr("Open the sign-in page again")}</button>
            <button class="ghost" onclick={copyLoginPage}>{copied ? tr("Link copied: paste it in your browser") : tr("Copy the link")}</button>
          {/if}
          <button class="ghost" onclick={cancelSignIn}>{tr("Cancel")}</button>
        </div>
      {/if}
    </section>
  {/key}

  {#if error}
    <p class="error" role="alert" transition:fade>{errorParts?.[1] ?? error}</p>
    {#if errorParts}<p class="check detail">{tr("Details: {detail}", { detail: errorParts[2] })}</p>{/if}
  {/if}
</main>
{/if}

<style>
  main {
    max-width: 420px;
    margin: 12vh auto;
    padding: 0 1.5rem;
  }
  .brand {
    display: flex;
    align-items: center;
    gap: 14px;
  }
  .brand img {
    border-radius: 14px;
    box-shadow: 0 8px 24px rgb(91 91 214 / 0.35);
  }
  h1 {
    font-size: 2rem;
    background: linear-gradient(90deg, #7b5cff, #ff5c8a);
    background-clip: text;
    color: transparent;
  }
  .check {
    margin: 8px 2px 0;
    font-size: 0.85rem;
    color: var(--muted);
  }
  .check.detail {
    margin-top: 2px;
    font-size: 0.75rem;
    overflow-wrap: anywhere;
  }
  .check.ok {
    color: var(--ok);
  }
  .check.missing,
  .check.unsupported {
    color: var(--danger);
  }
  label {
    display: block;
    margin-bottom: 0.5rem;
    color: var(--muted);
  }
  .row {
    display: flex;
    gap: 0.5rem;
  }
  input,
  button {
    font: inherit;
    padding: 0.65rem 1rem;
    border-radius: 999px;
    border: 1px solid var(--border);
    background: var(--surface);
    color: inherit;
  }
  input {
    flex: 1;
    min-width: 0;
  }
  button {
    /* A darker end than the brand's pink: white has to be readable on all of it. */
    background: linear-gradient(90deg, #6a48f5, #d6336c);
    color: white;
    font-weight: 600;
    border: none;
    cursor: pointer;
    transition: transform 0.12s ease, opacity 0.12s ease;
  }
  button:active {
    transform: scale(0.96);
  }
  button:disabled {
    opacity: 0.5;
  }
  .muted {
    color: var(--muted);
    margin: 0.4rem 0 0;
  }
  .waiting {
    text-align: center;
  }
  .invite {
    display: grid;
    gap: 0.6rem;
  }
  .invite h2 {
    margin: 0.5rem 0 0;
    font-size: 1.3rem;
  }
  .invite p {
    margin: 0;
  }
  .invite .ghost {
    margin-top: 0.8rem;
  }
  .again {
    min-height: 40px;
    margin: 4px 0 0;
    padding: 0.4rem 0.9rem;
    border: 1px solid var(--border);
    background: var(--surface);
    color: var(--text);
    font-size: 0.9rem;
    justify-self: start;
  }
  .ghost {
    margin-top: 1.5rem;
    background: var(--surface);
    color: var(--text);
    font-weight: 400;
    border: 1px solid var(--border);
  }
  .spinner {
    width: 36px;
    height: 36px;
    margin: 1rem auto;
    border-radius: 50%;
    border: 3px solid var(--border);
    border-top-color: #ff5c8a;
    animation: spin 0.8s linear infinite;
  }
  @keyframes spin {
    to {
      transform: rotate(360deg);
    }
  }
  .error {
    color: var(--danger);
  }
  main.hidden {
    visibility: hidden;
  }
</style>
