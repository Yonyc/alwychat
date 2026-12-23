// The soft, dark picture behind a video that doesn't fill its box: a few pixels of the video,
// stretched. The browser's own smoothing does the blurring. (It was a second full-size copy of
// the video under a CSS blur, redrawn at every frame: half of a video call's whole cost.)

/** Pixels across: few enough that nothing recognisable is left once stretched. */
const WIDTH = 24;
/** Time between redraws: reading a video frame costs ~2 ms of the page's own thread on a PC, more
 * on a phone. Each one is mixed into the last, so the light changes softly. */
export const BACKDROP_MS = 300;
const MIX = 0.5;
const BRIGHTNESS = 0.55;

/** Draw `source` (its size in pixels) as a backdrop on `canvas`. */
export function drawBackdrop(canvas: HTMLCanvasElement, source: CanvasImageSource, width: number, height: number) {
  const ctx = canvas.getContext("2d");
  if (!ctx || !width || !height) return;
  const h = Math.max(2, Math.round((WIDTH * height) / width));
  const fresh = canvas.width !== WIDTH || canvas.height !== h;
  if (fresh) {
    canvas.width = WIDTH;
    canvas.height = h;
  }
  const mix = fresh ? 1 : MIX;
  // Fade the last picture out by `mix`, add as much of the new one, darkened.
  ctx.globalCompositeOperation = "source-over";
  ctx.globalAlpha = mix;
  ctx.fillRect(0, 0, WIDTH, h);
  ctx.globalCompositeOperation = "lighter";
  ctx.globalAlpha = mix * BRIGHTNESS;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(source, 0, 0, WIDTH, h);
}

/** Every video backdrop on screen. One is redrawn per tick, in turn: a call with eight cameras
 * costs the page no more than a call with one (each changes less often, which nobody notices). */
const waiting = new Set<() => boolean>();
let timer: ReturnType<typeof setInterval> | undefined;

function tick() {
  if (document.hidden) return;
  for (const draw of [...waiting]) {
    // To the back of the queue.
    waiting.delete(draw);
    waiting.add(draw);
    if (draw()) return;
  }
}

/** Action for a canvas next to the `<video>` it's the backdrop of. */
export function videoBackdrop(canvas: HTMLCanvasElement) {
  /** Whether it was drawn. */
  const draw = () => {
    const video = canvas.parentElement?.querySelector("video");
    if (!video || video.readyState < 2) return false;
    // The picture fills its box (our own small view): nothing of the backdrop shows.
    const box = canvas.clientWidth / canvas.clientHeight;
    if (Math.abs(box / (video.videoWidth / video.videoHeight) - 1) < 0.02) return false;
    drawBackdrop(canvas, video, video.videoWidth, video.videoHeight);
    return true;
  };
  waiting.add(draw);
  timer ??= setInterval(tick, BACKDROP_MS);
  return {
    destroy: () => {
      waiting.delete(draw);
      if (waiting.size) return;
      clearInterval(timer);
      timer = undefined;
    },
  };
}
