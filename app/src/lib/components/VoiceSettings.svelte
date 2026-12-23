<script lang="ts">
  import { playCue, type CallCue } from "$lib/callSounds";
  import { tr } from "$lib/i18n/index.svelte";
  import { percent } from "$lib/format";
  // Settings → Voice & video (after Discord's): devices, a mic test, audio processing,
  // push-to-talk key, camera with preview. Saved on this device (call preferences).
  import Mic from "@lucide/svelte/icons/mic";
  import Video from "@lucide/svelte/icons/video";
  import Headphones from "@lucide/svelte/icons/headphones";
  import { oneSidedNode } from "$lib/oneSidedMic";
  import { onDestroy } from "svelte";
  import { bluetoothNames, isAndroid, touchKeyboard, nativeCameraPreview, nativeDevices, type NativeDevice } from "$lib/backend";
  import { nativeVideo } from "$lib/stores/nativeVideo.svelte";
  import NativeVideo from "./NativeVideo.svelte";
  import { keyName } from "$lib/keys";
  import { deviceError } from "$lib/deviceErrors";
  import { friendlyError } from "$lib/errors";
  import { call, SCREEN_CHOICES, type CallPrefs, type ScreenCodec, type ScreenData, type ScreenQuality } from "$lib/stores/call.svelte";

  let inputs = $state<NativeDevice[]>([]);
  let outputs = $state<NativeDevice[]>([]);
  let cameras = $state<NativeDevice[]>([]);
  /** The device lists couldn't be read / the mic test / the camera preview failed: each said
   * next to its own control. */
  let error = $state<string | null>(null);
  let micError = $state<string | null>(null);
  let cameraError = $state<string | null>(null);
  // Browsers that can't route audio to another device (WebKit, Android) get no speaker list.
  const canPickOutput = $derived(call.native || (!isAndroid && "setSinkId" in HTMLMediaElement.prototype));

  async function load() {
    try {
      if (call.native) {
        const d = await nativeDevices();
        inputs = d.inputs;
        outputs = d.outputs;
        cameras = d.cameras;
        return;
      }
      // Device names are only given once the page may use the microphone.
      await navigator.mediaDevices
        ?.getUserMedia({ audio: true })
        .then((s) => s.getTracks().forEach((t) => t.stop()))
        .catch(() => {});
      const list = (await navigator.mediaDevices?.enumerateDevices()) ?? [];
      const of = (kind: MediaDeviceKind, fallback: string) =>
        list
          .filter((d) => d.kind === kind && d.deviceId && d.deviceId !== "default")
          .map((d, i) => ({ id: d.deviceId, name: d.label || `${fallback} ${i + 1}` }));
      inputs = of("audioinput", tr("Microphone"));
      outputs = of("audiooutput", tr("Speaker"));
      cameras = of("videoinput", tr("Camera"));
    } catch (e) {
      error = friendlyError(e);
    }
  }
  void load();

  function set(change: Partial<CallPrefs>) {
    void call.setPrefs(change);
  }

  /** Every cue, to listen to in Settings. */
  const CUE_NAMES: [CallCue, string][] = [
    ["join", tr("You join")],
    ["leave", tr("You leave")],
    ["peerJoin", tr("Someone joins")],
    ["peerLeave", tr("Someone leaves")],
    ["mute", tr("Mute")],
    ["unmute", tr("Unmute")],
    ["deafen", tr("Deafen")],
    ["undeafen", tr("Undeafen")],
    ["screen", tr("Screen share")],
  ];

  // ── Mic test: a live level meter ──
  let testing = $state(false);
  let level = $state(0);
  let stopTest: (() => void) | null = null;
  let testGain: GainNode | null = null;
  // "Hear myself": the test's sound played back (what others get, after Microphone volume).
  let hearing = $state(false);
  let monitor: GainNode | null = null;
  $effect(() => {
    const on = hearing;
    monitor?.gain.setTargetAtTime(on ? 1 : 0, monitor.context.currentTime, 0.02);
  });
  async function toggleListen() {
    hearing = !hearing;
    if (hearing && !testing) await toggleTest();
  }
  $effect(() => {
    const v = call.prefs.micVolume;
    testGain?.gain.setTargetAtTime(v, testGain.context.currentTime, 0.03);
  });
  async function toggleTest() {
    if (testing) return endTest();
    micError = null;
    try {
      const p = call.prefs;
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          // The native engine's device IDs aren't the browser's: test the default there.
          deviceId: !call.native && p.inputDevice ? { exact: p.inputDevice } : undefined,
          echoCancellation: p.echoCancellation,
          noiseSuppression: p.noiseSuppression,
          autoGainControl: p.autoGain,
        },
      });
      const ctx = new AudioContext();
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 1024;
      // The meter shows the level after "Microphone volume", as others will hear it.
      const gain = ctx.createGain();
      gain.gain.value = call.prefs.micVolume;
      testGain = gain;
      const source = ctx.createMediaStreamSource(stream);
      // Same fix as in calls: a mic heard on one side only (UMC22 input 1) goes to both.
      let fixed: AudioNode = source;
      try {
        fixed = source.connect(await oneSidedNode(ctx));
      } catch {
        // No AudioWorklet here: test the raw sound.
      }
      fixed.connect(gain).connect(analyser);
      const out = ctx.createGain();
      out.gain.value = hearing ? 1 : 0;
      monitor = out;
      gain.connect(out).connect(ctx.destination);
      // The chosen speaker, where the browser can route audio (not WebKit / the native engine).
      const sink = !call.native ? p.outputDevice : null;
      const withSink = ctx as AudioContext & { setSinkId?: (id: string) => Promise<void> };
      if (sink && withSink.setSinkId) await withSink.setSinkId(sink).catch(() => {});
      const data = new Float32Array(analyser.fftSize);
      let frame = 0;
      const tick = () => {
        analyser.getFloatTimeDomainData(data);
        let sum = 0;
        for (const v of data) sum += v * v;
        // RMS in dB, -60…0 → 0…1.
        const db = 20 * Math.log10(Math.sqrt(sum / data.length) || 1e-6);
        level = Math.max(0, Math.min(1, (db + 60) / 60));
        frame = requestAnimationFrame(tick);
      };
      tick();
      testing = true;
      stopTest = () => {
        cancelAnimationFrame(frame);
        stream.getTracks().forEach((t) => t.stop());
        void ctx.close();
        testGain = null;
        monitor = null;
        level = 0;
      };
    } catch (e) {
      hearing = false;
      micError = deviceError("microphone", e);
    }
  }
  function endTest() {
    stopTest?.();
    stopTest = null;
    testing = false;
    hearing = false;
  }

  // ── Camera preview ──
  let preview = $state<MediaStream | null>(null);
  // Linux app: through the native capture (the webview's camera access isn't the one calls use).
  let nativePreview = $state(false);
  async function togglePreview() {
    if (preview || nativePreview) return endPreview();
    cameraError = null;
    if (call.native) {
      try {
        await nativeCameraPreview(true, call.prefs.cameraDevice, (key, jpeg) => nativeVideo.push(key, jpeg));
        nativePreview = true;
      } catch (e) {
        cameraError = deviceError("camera", e);
      }
      return;
    }
    try {
      const id = call.prefs.cameraDevice;
      preview = await navigator.mediaDevices.getUserMedia({
        video: !call.native && id ? { deviceId: { exact: id } } : true,
      });
    } catch (e) {
      cameraError = deviceError("camera", e);
    }
  }
  function endPreview() {
    preview?.getTracks().forEach((t) => t.stop());
    preview = null;
    if (nativePreview) void nativeCameraPreview(false, null, () => {}).catch(() => {});
    nativePreview = false;
  }
  function stream(el: HTMLVideoElement, s: MediaStream) {
    el.srcObject = s;
  }

  // ── Push-to-talk key ──
  let listening = $state(false);
  function captureKey(e: KeyboardEvent) {
    if (!listening) return;
    e.preventDefault();
    e.stopPropagation();
    if (e.code !== "Escape") set({ pttKey: e.code, pttKeyLabel: e.key });
    listening = false;
  }

  onDestroy(() => {
    endTest();
    endPreview();
  });

  let btNamesNote = $state<string | null>(null);
  /** Turning names on asks Android's "Nearby devices" permission first. */
  async function toggleBtNames(box: HTMLInputElement) {
    btNamesNote = null;
    if (!box.checked) return call.setBtNames(false);
    const granted = await bluetoothNames().catch(() => false);
    box.checked = granted;
    call.setBtNames(granted);
    if (!granted) btNamesNote = tr("Not allowed. You can allow “Nearby devices” in Android's settings → Apps → AlwyChat → Permissions.");
  }
</script>

<svelte:window onkeydown={captureKey} />

<h3 class="m-section">{tr("Voice")}</h3>
<div class="pair">
  <label class="field">
    <span>{tr("Microphone")}</span>
    <select class="m-input" value={call.prefs.inputDevice ?? ""} onchange={(e) => set({ inputDevice: e.currentTarget.value || null })}>
      <option value="">{tr("System default")}</option>
      {#each inputs as d (d.id)}<option value={d.id}>{d.name}</option>{/each}
    </select>
  </label>
  {#if canPickOutput}
    <label class="field">
      <span>{tr("Speaker")}</span>
      <select class="m-input" value={call.prefs.outputDevice ?? ""} onchange={(e) => set({ outputDevice: e.currentTarget.value || null })}>
        <option value="">{tr("System default")}</option>
        {#each outputs as d (d.id)}<option value={d.id}>{d.name}</option>{/each}
      </select>
    </label>
  {/if}
</div>
{#if error}<p class="m-error">{error}</p>{/if}

<div class="test">
  <button class="m-btn" class:plain={!testing} class:on={testing} aria-pressed={testing} onclick={toggleTest}><Mic size={16} />{testing ? tr("Stop test") : tr("Test microphone")}</button>
  <div class="meter" aria-label={tr("Microphone level")} role="meter" aria-valuenow={Math.round(level * 100)} aria-valuemin={0} aria-valuemax={100}>
    {#each Array(40) as _, i (i)}<span class:lit={testing && level * 40 > i} class:loud={i >= 32}></span>{/each}
  </div>
  <button class="m-btn" class:plain={!hearing} class:on={hearing} aria-pressed={hearing} onclick={toggleListen} title={tr("Use headphones, or the speakers will echo")}>
    <Headphones size={16} />{hearing ? tr("Stop hearing myself") : tr("Hear myself")}
  </button>
</div>
{#if micError}<p class="m-error" role="alert">{micError}</p>{/if}
<!-- The Linux engine names devices in its own way: the web view can't open the same one. -->
{#if call.native && (call.prefs.inputDevice || call.prefs.outputDevice)}
  <p class="m-hint">{tr("This test uses your computer's default microphone and speaker, not the ones chosen above. Calls do use the chosen ones.")}</p>
{/if}
<div class="m-row slider">
  <span class="m-text"><strong>{tr("Microphone volume")}</strong><small>{tr("Raise it if people hear you too quietly")}</small></span>
  <input
    class="cue-level"
    type="range"
    min="0"
    max="4"
    step="0.1"
    value={call.prefs.micVolume}
    aria-label={tr("Microphone volume")}
    oninput={(e) => set({ micVolume: Number(e.currentTarget.value) })}
    ondblclick={() => set({ micVolume: 1 })}
  />
  <span class="cue-value">{percent(call.prefs.micVolume)}</span>
</div>
<p class="m-hint">{tr("Speak: the bars should move. “Hear myself” plays your voice back as others will hear it (use headphones). Changes apply to a call in progress too.")}</p>

<h3 class="m-section">{tr("Sounds")}</h3>
<div class="m-row slider">
  <span class="m-text"><strong>{tr("Call sounds")}</strong><small>{tr("A sound when you or others join or leave, mute or deafen")}</small></span>
  <input
    class="cue-level"
    type="range"
    min="0"
    max="1"
    step="0.05"
    value={call.prefs.callSoundLevel}
    aria-label={tr("Call sounds volume")}
    oninput={(e) => set({ callSoundLevel: Number(e.currentTarget.value) })}
    onchange={(e) => playCue("peerJoin", Number(e.currentTarget.value))}
  />
  <span class="cue-value">{call.prefs.callSoundLevel < 0.01 ? tr("Off") : percent(call.prefs.callSoundLevel)}</span>
</div>
<div class="m-row join-sounds">
  <span class="m-text"><strong>{tr("Listen")}</strong><small>{tr("Tap one to hear it")}</small></span>
  <div class="chips">
    {#each CUE_NAMES as [cue, name] (cue)}
      <button class="chip" onclick={() => playCue(cue, Math.max(call.prefs.callSoundLevel, 0.2))}>{name}</button>
    {/each}
  </div>
</div>

<h3 class="m-section">{tr("Audio processing")}</h3>
<label class="m-row toggle">
  <span class="m-text"><strong>{tr("Echo cancellation")}</strong><small>{tr("Stops others hearing themselves through your speakers")}</small></span>
  <input type="checkbox" role="switch" checked={call.prefs.echoCancellation} onchange={(e) => set({ echoCancellation: e.currentTarget.checked })} />
</label>
<label class="m-row toggle">
  <span class="m-text"><strong>{tr("Noise suppression")}</strong><small>{tr("Filters background noise (keyboard, fan, street)")}</small></span>
  <input type="checkbox" role="switch" checked={call.prefs.noiseSuppression} onchange={(e) => set({ noiseSuppression: e.currentTarget.checked })} />
</label>
<label class="m-row toggle">
  <span class="m-text"><strong>{tr("Automatic gain")}</strong><small>{tr("Keeps your voice at an even volume")}</small></span>
  <input type="checkbox" role="switch" checked={call.prefs.autoGain} onchange={(e) => set({ autoGain: e.currentTarget.checked })} />
</label>

<h3 class="m-section">{tr("Push to talk")}</h3>
<label class="m-row toggle">
  <span class="m-text"><strong>{tr("Push to talk")}</strong><small>{touchKeyboard ? tr("Your mic is open only while you hold the talk button") : tr("Your mic is open only while you hold the talk button or the key below")}</small></span>
  <input type="checkbox" role="switch" checked={call.prefs.pushToTalk} onchange={(e) => call.setPushToTalk(e.currentTarget.checked)} />
</label>
{#if !touchKeyboard}
  <div class="m-row">
    <span class="m-text"><strong>{tr("Key")}</strong><small>{tr("Works while AlwyChat is the active window")}</small></span>
    <button class="m-btn key" class:plain={!listening} class:on={listening} onclick={() => (listening = !listening)}>
      {listening ? tr("Press a key… (Esc to cancel)") : keyName(call.prefs.pttKey, call.prefs.pttKeyLabel)}
    </button>
  </div>
{/if}

{#if isAndroid}
  <h3 class="m-section">{tr("During calls")}</h3>
  <label class="m-row toggle">
    <span class="m-text">
      <strong>{tr("Picture-in-picture")}</strong>
      <small>{tr("Going home during a call shrinks it into a small window over your other apps. Off: the call keeps going in the background, your camera too.")}</small>
    </span>
    <input type="checkbox" role="switch" checked={call.prefs.pip} onchange={(e) => call.setPip(e.currentTarget.checked)} />
  </label>

  <h3 class="m-section">{tr("Bluetooth headsets")}</h3>
  <label class="m-row toggle">
    <span class="m-text">
      <strong>{tr("Better sound while muted")}</strong>
      <small>{tr("While your mic is off, your earbuds leave their call mode and play everything in full quality (the call, videos, music).")}</small>
      <small class="warn">{tr("Downside: unmuting takes about a second, so your first words can be cut, and the call may play from the phone for a moment. Not great with push to talk.")}</small>
    </span>
    <input type="checkbox" role="switch" checked={call.prefs.btListenMode} onchange={(e) => call.setBtListenMode(e.currentTarget.checked)} />
  </label>
  <label class="m-row toggle">
    <span class="m-text">
      <strong>{tr("Show headset names")}</strong>
      <small>{tr("“Galaxy Buds” instead of “Bluetooth” in a call's audio menu.")}</small>
      <small class="warn">{btNamesNote ?? tr("Downside: Android asks for the “Nearby devices” permission, which would also let the app find Bluetooth devices around you. AlwyChat only reads your headset's name.")}</small>
    </span>
    <input type="checkbox" role="switch" checked={call.prefs.btNames} onchange={(e) => toggleBtNames(e.currentTarget)} />
  </label>
{/if}

{#if call.canShareScreen}
  <h3 class="m-section">{tr("Screen sharing")}</h3>
  <label class="field">
    <span>{tr("Screen sharing starts with")}</span>
    <select class="m-input" value={call.prefs.screenDefault} onchange={(e) => call.setScreenDefault(e.currentTarget.value as ScreenQuality | "last")}>
      <option value="last">{tr("The quality I used last")}</option>
      {#each SCREEN_CHOICES as c (c.id)}<option value={c.id}>{c.label()} · {c.hint()}</option>{/each}
    </select>
  </label>
  <label class="field">
    <span>{tr("Screen sharing codec")}</span>
    <select class="m-input" value={call.prefs.screenCodec} onchange={(e) => call.setScreenEncoding({ screenCodec: e.currentTarget.value as ScreenCodec })}>
      <option value="auto">{tr("Automatic · H.264 on the graphics card when it can")}</option>
      <!-- Linux's engine can't send a backup VP8 copy for viewers without AV1 (iPhones before
           the 15 Pro): AV1 only where LiveKit adds that copy by itself. -->
      {#if !call.native}<option value="av1">{tr("AV1 · about 40% less data for the same picture")}</option>{/if}
      <option value="h264">{tr("H.264 · graphics card when possible")}</option>
      <option value="vp8">{tr("VP8 · processor")}</option>
    </select>
  </label>
  {#if call.prefs.screenCodec === "av1" && !call.native}
    <p class="m-hint">{tr("Every viewer can watch AV1. Only recent graphics cards make it (NVIDIA RTX 40, AMD RX 7000, Intel Arc); otherwise the processor does, which can make a 60 fps game choppy. Your share's card shows what is really used.")}</p>
  {/if}
  <label class="field">
    <span>{tr("Screen sharing data use")}</span>
    <select class="m-input" value={call.prefs.screenData} onchange={(e) => call.setScreenEncoding({ screenData: e.currentTarget.value as ScreenData })}>
      <option value="low">{tr("Low · for slow connections (softer picture)")}</option>
      <option value="normal">{tr("Normal")}</option>
      <option value="high">{tr("High · sharper, needs a fast connection")}</option>
    </select>
  </label>
{/if}

<h3 class="m-section">{tr("Video")}</h3>
<label class="field">
  <span>{tr("Camera")}</span>
  <select class="m-input" value={call.prefs.cameraDevice ?? ""} onchange={(e) => (endPreview(), set({ cameraDevice: e.currentTarget.value || null }))}>
    <option value="">{call.native ? tr("First camera") : tr("System default")}</option>
    {#each cameras as d (d.id)}<option value={d.id}>{d.name}</option>{/each}
  </select>
</label>
<div class="preview">
  {#if nativePreview}
    <NativeVideo frames="local:preview" mirror />
  {:else if preview}
    <!-- svelte-ignore a11y_media_has_caption -->
    <video use:stream={preview} autoplay playsinline muted></video>
  {:else}
    <button class="m-btn plain" onclick={togglePreview}><Video size={16} />{tr("Preview camera")}</button>
  {/if}
</div>
{#if preview || nativePreview}<button class="m-btn plain" onclick={endPreview}>{tr("Stop preview")}</button>{/if}
{#if cameraError}<p class="m-error" role="alert">{cameraError}</p>{/if}

<style>
  .pair {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
    gap: 12px;
  }
  .field {
    display: flex;
    flex-direction: column;
    gap: 6px;
    min-width: 0;
  }
  .field + .field,
  .m-hint + .field {
    margin-top: 14px;
  }
  .pair > .field {
    margin-top: 0;
  }
  .field > span {
    font-size: 0.85rem;
    font-weight: 600;
  }
  select {
    width: 100%;
  }
  .test {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 10px 14px;
    margin-top: 16px;
  }
  .m-btn {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    white-space: nowrap;
  }
  .m-btn.on {
    background: var(--accent);
    color: #fff;
  }
  .meter {
    flex: 1;
    min-width: 160px;
    display: flex;
    gap: 3px;
    height: 22px;
    align-items: stretch;
  }
  .meter span {
    flex: 1;
    border-radius: 2px;
    background: var(--surface-hover);
    transition: background 0.06s;
  }
  .meter span.lit {
    background: #3ba55d;
  }
  .meter span.lit.loud {
    background: #faa61a;
  }
  .toggle {
    cursor: pointer;
  }
  .key {
    min-width: 120px;
    justify-content: center;
    font-variant-numeric: tabular-nums;
  }
  .preview {
    display: grid;
    place-items: center;
    aspect-ratio: 16 / 9;
    max-width: 480px;
    margin: 12px 0 8px;
    border-radius: 14px;
    overflow: hidden;
    background: var(--surface-2);
  }
  .preview video {
    width: 100%;
    height: 100%;
    object-fit: cover;
    transform: scaleX(-1);
  }
  /* Option names are whole sentences here: two lines rather than "Volume du m…". On narrow
     screens the slider gets a line of its own. */
  .m-row > .m-text > strong {
    white-space: normal;
  }
  @media (max-width: 480px) {
    .m-row.slider {
      flex-wrap: wrap;
      gap: 8px 14px;
    }
    .m-row.slider > .m-text {
      flex-basis: 100%;
    }
    .m-row.slider > .cue-level {
      flex: 1;
    }
  }
  .cue-level {
    width: min(160px, 35vw);
    accent-color: var(--accent-a);
  }
  .cue-value {
    min-width: 3.2em;
    color: var(--muted);
    font-size: 0.85rem;
    text-align: right;
  }
  .join-sounds {
    flex-wrap: wrap;
  }
  .chips {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }
  .chip {
    padding: 6px 12px;
    border: 1px solid var(--border);
    border-radius: 999px;
    background: none;
    color: inherit;
    font: inherit;
    font-size: 0.85rem;
    cursor: pointer;
  }
  .chip:active {
    border-color: var(--accent-a);
    background: color-mix(in srgb, var(--accent-a) 18%, transparent);
  }
  .warn {
    color: var(--warning, #d9a400);
  }
</style>
