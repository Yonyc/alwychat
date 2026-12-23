<script lang="ts">
  // The in-app camera (Messenger / Snapchat style): tap the shutter for a photo, hold it to film
  // (up to a minute, sound included), flip between cameras, torch where the phone has one.
  // The moment the finger lifts, the picture freezes and can be used or retaken; turning it into
  // a file goes on behind it. The shot then waits in the composer like a picked photo.
  import { tr } from "$lib/i18n/index.svelte";
  import { onBack } from "$lib/back.svelte";
  import { onMount } from "svelte";
  import { fade } from "svelte/transition";
  import X from "@lucide/svelte/icons/x";
  import SwitchCamera from "@lucide/svelte/icons/switch-camera";
  import Zap from "@lucide/svelte/icons/zap";
  import ZapOff from "@lucide/svelte/icons/zap-off";
  import RotateCcw from "@lucide/svelte/icons/rotate-ccw";
  import Check from "@lucide/svelte/icons/check";
  import LoaderCircle from "@lucide/svelte/icons/loader-circle";
  import { isAndroid, systemStatus } from "$lib/backend";
  import { focusTrap } from "$lib/focusTrap";
  import { calm } from "$lib/motion";

  let {
    onShot,
    onClose,
    onFallback,
  }: {
    /** The photo (JPEG) or video taken, with a file name. */
    onShot: (blob: Blob, name: string) => void;
    onClose: () => void;
    /** The system camera app instead (shown when this one can't start). */
    onFallback?: () => void;
  } = $props();

  /** Holding the shutter longer than this films. */
  const HOLD_MS = 280;
  const MAX_VIDEO_MS = 60_000;
  /** Filming shorter than this was meant as a tap: a photo instead. */
  const MIN_VIDEO_MS = 700;

  let video = $state<HTMLVideoElement>();
  let facing = $state<"user" | "environment">("environment");
  let stream: MediaStream | null = null;
  let error = $state<string | null>(null);
  /** The person (or the phone) said no: only the phone's settings can change that for good. */
  let refused = $state(false);
  /** The picture is moving: until then the shutter would do nothing. */
  let ready = $state(false);
  let starts = 0;
  let torchAvailable = $state(false);
  let torch = $state(false);
  let flash = $state(false);
  let recording = $state(false);
  /** 0–1 of the longest video. */
  let progress = $state(0);
  /** The shot being looked at: on screen at once (its frozen frame), a file a moment later. */
  interface Shot {
    name: string;
    isVideo: boolean;
    /** Null until it's ready. */
    blob: Blob | null;
    /** The finished video, to play it. */
    url: string | null;
  }
  let shot = $state.raw<Shot | null>(null);
  /** "Use" was tapped before the file was ready: it goes as soon as it is. */
  let using = $state(false);
  /** The last shot failed (the camera still works). */
  let problem = $state<string | null>(null);
  /** The frozen frame. */
  let still = $state<HTMLCanvasElement>();

  /** One hold of the shutter, from asking for the microphone to the end of the video. */
  interface Take {
    mic: MediaStream | null;
    recorder: MediaRecorder | null;
    startedAt: number;
    /** Let go, or too short: whatever still comes from it is thrown away. */
    dropped: boolean;
    /** Its shot, once ended. */
    film: Shot | null;
  }
  let take: Take | null = null;
  let holdTimer: ReturnType<typeof setTimeout> | undefined;
  /** The finger holding the shutter. */
  let pressed: number | null = null;
  /** Held, and the microphone hasn't answered yet. */
  let waitingMic = $state(false);
  /** Filming without the microphone (refused, or none). */
  let silent = $state(false);
  let gone = false;

  $effect(() => onBack(() => (shot ? retake() : onClose())));

  function stopStream() {
    for (const track of stream?.getTracks() ?? []) track.stop();
    stream = null;
  }

  async function start() {
    stopStream();
    const mine = ++starts;
    error = null;
    refused = false;
    ready = false;
    torch = false;
    try {
      const next = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: facing, width: { ideal: 1920 }, height: { ideal: 1080 } },
        audio: false,
      });
      // Closed, or switched to the other camera, while this one was starting.
      if (mine !== starts) return next.getTracks().forEach((t) => t.stop());
      stream = next;
      if (video) video.srcObject = stream;
      const track = stream.getVideoTracks()[0];
      // Taken away meanwhile (another app, the phone): its last frame would stay on screen.
      track?.addEventListener("ended", () => {
        if (stream !== next) return;
        error = tr("The camera stopped");
        // What was filmed until then is kept (the recorder goes on alone with the microphone).
        if (take?.recorder) endFilm(take);
      });
      const caps = (track?.getCapabilities?.() ?? {}) as MediaTrackCapabilities & { torch?: boolean };
      torchAvailable = !!caps.torch;
    } catch (e) {
      if (mine !== starts) return;
      refused = (e as DOMException)?.name === "NotAllowedError";
      error = refused ? tr("The camera isn't allowed for AlwyChat") : tr("The camera couldn't start");
      console.warn("camera", e);
    }
  }

  // Back from the phone's settings: maybe it's allowed now. Or the camera was cut meanwhile.
  function returned() {
    if (document.visibilityState !== "visible") return;
    if (refused || stream?.getVideoTracks()[0]?.readyState === "ended") void start();
  }

  onMount(() => {
    void start();
    return () => {
      starts++;
      gone = true;
      clearTimeout(holdTimer);
      dropTake();
      stopStream();
      if (shot?.url) URL.revokeObjectURL(shot.url);
    };
  });

  async function flip() {
    facing = facing === "user" ? "environment" : "user";
    await start();
  }

  async function toggleTorch() {
    const track = stream?.getVideoTracks()[0];
    if (!track) return;
    try {
      await track.applyConstraints({ advanced: [{ torch: !torch } as MediaTrackConstraintSet] });
      torch = !torch;
    } catch (e) {
      console.warn("torch", e);
    }
  }

  /** Local date and time for file names, as phone cameras do: 20261103_234405. */
  function stamp() {
    const d = new Date();
    const two = (n: number) => String(n).padStart(2, "0");
    return `${d.getFullYear()}${two(d.getMonth() + 1)}${two(d.getDate())}_${two(d.getHours())}${two(d.getMinutes())}${two(d.getSeconds())}`;
  }

  /** The picture as it is now, on screen in place of the moving one (null: a photo of nothing). */
  function freeze(name: string, isVideo: boolean): Shot | null {
    const context = still?.getContext("2d");
    if (ready && video?.videoWidth && still && context) {
      still.width = video.videoWidth;
      still.height = video.videoHeight;
      context.drawImage(video, 0, 0);
    } else if (!isVideo) return null;
    using = false;
    problem = null;
    // (The shutter leaves the screen: it won't hear the finger lift.)
    pressed = null;
    return (shot = { name, isVideo, blob: null, url: null });
  }

  /** The file of `of` is ready (null: it failed). Retaken meanwhile: nothing to do. */
  function finish(of: Shot, blob: Blob | null) {
    if (shot !== of || gone) return;
    if (!blob?.size) {
      retake();
      problem = of.isVideo ? tr("That video couldn't be saved. Try again.") : tr("That photo couldn't be saved. Try again.");
      return;
    }
    shot = { ...of, blob, url: of.isVideo ? URL.createObjectURL(blob) : null };
    if (using) use();
  }

  /** Longer than any phone takes: something is stuck. */
  const ENCODE_MAX_MS = 20_000;
  function takePhoto() {
    const mine = freeze(`IMG_${stamp()}.jpg`, false);
    if (!mine) {
      problem = tr("The camera isn't ready yet. Try again in a moment.");
      return;
    }
    flash = true;
    setTimeout(() => (flash = false), 120);
    setTimeout(() => shot === mine && finish(mine, null), ENCODE_MAX_MS);
    try {
      still!.toBlob((blob) => finish(mine, blob), "image/jpeg", 0.92);
    } catch (e) {
      console.warn("photo", e);
      finish(mine, null);
    }
  }

  /** MP4 first: iPhones (and FluffyChat there) can't play WebM. */
  function videoType() {
    for (const type of ["video/mp4;codecs=avc1,mp4a", "video/mp4", "video/webm;codecs=vp9,opus", "video/webm"]) {
      if (MediaRecorder.isTypeSupported(type)) return type;
    }
    return "";
  }

  const stopMic = (t: Take) => {
    for (const track of t.mic?.getTracks() ?? []) track.stop();
    t.mic = null;
  };

  /** Nothing more is wanted from the hold under way. */
  function dropTake() {
    const t = take;
    take = null;
    waitingMic = recording = false;
    progress = 0;
    if (!t) return;
    t.dropped = true;
    if (t.recorder?.state === "recording") t.recorder.stop();
    stopMic(t);
  }

  async function startRecording() {
    const mine: Take = (take = { mic: null, recorder: null, startedAt: 0, dropped: false, film: null });
    waitingMic = true;
    // The microphone only while filming (no mic light while just looking).
    mine.mic = await navigator.mediaDevices
      .getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } })
      .catch((e) => (console.warn("camera: microphone", e), null));
    // Let go while the mic was being asked for: a photo was taken then.
    if (mine.dropped || !stream) return stopMic(mine);
    waitingMic = false;
    silent = !mine.mic;
    const chunks: Blob[] = [];
    try {
      const type = videoType();
      const tracks = [...stream.getVideoTracks(), ...(mine.mic?.getAudioTracks() ?? [])];
      const recorder = new MediaRecorder(new MediaStream(tracks), { mimeType: type || undefined, videoBitsPerSecond: 2_500_000 });
      mine.recorder = recorder;
      recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data);
      recorder.onstop = () => {
        stopMic(mine);
        if (mine.dropped || gone) return;
        // (Without a shot: it stopped by itself, the camera was cut. What was filmed is kept.)
        const film = mine.film ?? endFilm(mine);
        if (film) finish(film, new Blob(chunks, { type: mimeOf(recorder) }));
      };
      recorder.start(1000);
    } catch (e) {
      console.warn("camera: filming", e);
      dropTake();
      // Lifting the finger isn't a photo then.
      pressed = null;
      problem = tr("Couldn't start filming. Photos still work.");
      return;
    }
    recording = true;
    mine.startedAt = performance.now();
    progress = 0;
    const tick = () => {
      if (!recording || take !== mine) return;
      progress = Math.min(1, (performance.now() - mine.startedAt) / MAX_VIDEO_MS);
      if (progress >= 1) endFilm(mine);
      else requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  const mimeOf = (recorder: MediaRecorder) => (recorder.mimeType || videoType() || "video/webm").split(";")[0];

  /** The end of a video: frozen on its last frame until it can be played back. */
  function endFilm(t: Take): Shot | null {
    if (take === t) take = null;
    recording = false;
    progress = 0;
    t.film = freeze(`VID_${stamp()}.${mimeOf(t.recorder!) === "video/mp4" ? "mp4" : "webm"}`, true);
    if (t.recorder!.state === "recording") t.recorder!.stop();
    return t.film;
  }

  function press(event: PointerEvent) {
    if (shot || !ready || error || !event.isPrimary) return;
    dropTake();
    clearTimeout(holdTimer);
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    pressed = event.pointerId;
    problem = null;
    holdTimer = setTimeout(() => void startRecording(), HOLD_MS);
  }

  function release(event: PointerEvent) {
    if (pressed !== event.pointerId) return;
    pressed = null;
    clearTimeout(holdTimer);
    // The camera was cut: what was filmed until then comes by itself (`onstop`).
    if (error) return recording ? undefined : dropTake();
    if (take && recording && performance.now() - take.startedAt >= MIN_VIDEO_MS) endFilm(take);
    else {
      // A photo: of this moment, whatever the microphone is doing.
      takePhoto();
      dropTake();
    }
  }

  function retake() {
    if (shot?.url) URL.revokeObjectURL(shot.url);
    shot = null;
    using = false;
  }

  function use() {
    if (!shot || gone) return;
    using = true;
    if (!shot.blob) return;
    // (Closing takes a moment: a second tap mustn't add it twice.)
    gone = true;
    onShot(shot.blob, shot.name);
    onClose();
  }
</script>

<svelte:document onvisibilitychange={returned} />

<div class="camera" role="dialog" aria-modal="true" aria-label={tr("Camera")} use:focusTrap transition:fade={{ duration: calm(120) }}>
  <!-- svelte-ignore a11y_media_has_caption -->
  <video bind:this={video} class:mirror={facing === "user"} autoplay playsinline muted hidden={!!shot || !!error} onloadeddata={() => (ready = true)}></video>
  <canvas bind:this={still} class="review" hidden={!shot} aria-label={shot?.isVideo ? tr("The video you filmed") : tr("The photo you took")}></canvas>
  {#if shot?.url}
    <!-- Over its last frame, which shows until it plays. -->
    <!-- svelte-ignore a11y_media_has_caption -->
    <video class="review" src={shot.url} autoplay loop playsinline></video>
  {/if}
  {#if flash}<div class="flash"></div>{/if}

  <header>
    <button class="round" onclick={() => (shot ? retake() : onClose())} aria-label={shot ? tr("Retake") : tr("Close")}><X size={24} /></button>
    {#if recording}<span class="rec">● {Math.round(progress * 60)} s{silent ? ` · ${tr("No sound")}` : ""}</span>{/if}
    {#if torchAvailable && !shot}
      <button class="round" onclick={toggleTorch} aria-label={torch ? tr("Torch off") : tr("Torch on")} aria-pressed={torch}>
        {#if torch}<Zap size={22} />{:else}<ZapOff size={22} />{/if}
      </button>
    {/if}
  </header>

  {#if error && !shot}
    <div class="error">
      <p>{error}</p>
      {#if refused && isAndroid}
        <button class="text" onclick={() => void systemStatus("appSettings").catch((e) => console.warn("settings", e))}>{tr("Open the phone's settings")}</button>
      {/if}
      <button class="text" class:plain={refused && isAndroid} onclick={() => void start()}>{tr("Try again")}</button>
      {#if onFallback}<button class="text plain" onclick={() => (onClose(), onFallback?.())}>{tr("Use the camera app")}</button>{/if}
    </div>
  {:else if !ready && !shot}
    <div class="error" aria-label={tr("Loading…")}><span class="spin"><LoaderCircle size={36} /></span></div>
  {/if}

  <footer>
    {#if shot}
      <button class="round big" onclick={retake} aria-label={tr("Retake")}><RotateCcw size={26} /></button>
      <button class="round big accent" onclick={use} disabled={using} aria-label={using ? tr("Loading…") : tr("Use")} title={tr("Use")}>
        {#if using}<span class="spin"><LoaderCircle size={28} /></span>{:else}<Check size={30} />{/if}
      </button>
    {:else}
      <span class="spacer"></span>
      <button
        class="shutter"
        class:recording
        class:held={waitingMic}
        style:--progress={progress}
        onpointerdown={press}
        onpointerup={release}
        onpointercancel={release}
        oncontextmenu={(e) => e.preventDefault()}
        aria-label={tr("Tap for a photo, hold to film")}
        disabled={!ready || !!error}
      ></button>
      <button class="round" onclick={flip} aria-label={tr("Switch camera")} disabled={recording || waitingMic}><SwitchCamera size={24} /></button>
    {/if}
  </footer>
  {#if !shot && problem}
    <p class="hint problem" role="alert">{problem}</p>
  {:else if !shot && ready && !error && !recording}
    <p class="hint">{waitingMic ? tr("Starting the microphone…") : tr("Tap for a photo, hold to film")}</p>
  {/if}
</div>

<style>
  .camera {
    position: fixed;
    inset: 0;
    z-index: 80;
    background: #000;
    color: #fff;
    touch-action: none;
    user-select: none;
  }
  /* Black under the phone's bars too. */
  :global(html.edges) .camera {
    box-shadow:
      0 calc(-1 * var(--edge-top)) #000,
      0 var(--edge-bottom) #000;
  }
  video,
  .review {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
  .review {
    object-fit: contain;
  }
  .mirror {
    transform: scaleX(-1);
  }
  .flash {
    position: absolute;
    inset: 0;
    background: #fff;
    opacity: 0.8;
  }
  header {
    position: absolute;
    top: 0;
    left: 0;
    right: 0;
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: max(12px, var(--safe-top)) calc(12px + var(--window-controls)) 12px 12px;
  }
  .rec {
    padding: 4px 10px;
    border-radius: 999px;
    background: #e5484d;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
  }
  footer {
    position: absolute;
    left: 0;
    right: 0;
    bottom: 0;
    display: flex;
    align-items: center;
    justify-content: space-around;
    padding: 24px 24px max(32px, var(--safe-bottom));
  }
  .spacer {
    width: 48px;
  }
  .round {
    width: 48px;
    height: 48px;
    border: none;
    border-radius: 50%;
    display: grid;
    place-items: center;
    background: rgb(0 0 0 / 0.45);
    color: #fff;
    cursor: pointer;
  }
  .round.big {
    width: 64px;
    height: 64px;
  }
  .round:disabled {
    opacity: 0.4;
  }
  .round.accent {
    background: var(--accent);
    opacity: 1;
  }
  /* The ring fills while filming. */
  .shutter {
    --progress: 0;
    width: 78px;
    height: 78px;
    border-radius: 50%;
    border: none;
    padding: 0;
    cursor: pointer;
    background:
      radial-gradient(circle, #fff 0 58%, transparent 59%),
      conic-gradient(#e5484d calc(var(--progress) * 360deg), rgb(255 255 255 / 0.55) 0);
    transition: transform 0.15s ease;
  }
  .shutter.recording {
    transform: scale(1.18);
    background:
      radial-gradient(circle, #e5484d 0 40%, transparent 41%),
      conic-gradient(#e5484d calc(var(--progress) * 360deg), rgb(255 255 255 / 0.55) 0);
  }
  .shutter.held {
    transform: scale(1.18);
  }
  .shutter:disabled {
    opacity: 0.4;
  }
  .hint {
    position: absolute;
    left: 0;
    right: 0;
    bottom: calc(max(32px, var(--safe-bottom)) + 100px);
    margin: 0;
    text-align: center;
    font-size: 0.85rem;
    opacity: 0.8;
    text-shadow: 0 1px 3px #000;
  }
  .hint.problem {
    width: fit-content;
    max-width: calc(100% - 48px);
    margin-inline: auto;
    padding: 8px 14px;
    border-radius: 14px;
    background: #e5484d;
    font-size: 0.9rem;
    font-weight: 600;
    opacity: 1;
    text-shadow: none;
  }
  .error {
    position: absolute;
    inset: 0;
    display: grid;
    place-content: center;
    justify-items: center;
    gap: 12px;
    padding: 24px;
    text-align: center;
    /* The close and shutter buttons around it stay reachable. */
    pointer-events: none;
  }
  .error > * {
    pointer-events: auto;
  }
  .spin {
    display: grid;
    animation: spin 0.8s linear infinite;
  }
  @keyframes spin {
    to {
      transform: rotate(360deg);
    }
  }
  .text {
    border: none;
    border-radius: 999px;
    padding: 10px 18px;
    background: var(--accent);
    color: #fff;
    font: inherit;
    cursor: pointer;
  }
  .text.plain {
    background: rgb(255 255 255 / 0.16);
  }
</style>
