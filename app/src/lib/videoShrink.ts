/** Re-encode a video so it fits under a size limit (the homeserver's max upload size), with the
 * webview's own encoders (WebCodecs) through mediabunny, loaded only when needed. */

/** Whether this webview can re-encode video at all. */
export const canShrinkVideo = () => typeof VideoEncoder !== "undefined" && typeof VideoDecoder !== "undefined";

export class ShrinkError extends Error {
  constructor(public reason: "too_long" | "unsupported" | "failed", detail?: string) {
    super(detail ?? reason);
  }
}

/** Shorter side of the picture for a given video bitrate: less data, fewer pixels. */
function shortSideFor(bitrate: number) {
  if (bitrate >= 4_000_000) return 1080;
  if (bitrate >= 2_000_000) return 720;
  if (bitrate >= 1_000_000) return 540;
  if (bitrate >= 500_000) return 480;
  return 360;
}

/**
 * `source` is a File/Blob or a URL the webview can fetch with ranges (Android's picked files).
 * Returns an MP4 of at most `maxBytes`. `onProgress` gets 0–1.
 */
export async function shrinkVideo(
  source: Blob | string,
  maxBytes: number,
  onProgress?: (p: number) => void,
  signal?: AbortSignal,
): Promise<Blob> {
  if (!canShrinkVideo()) throw new ShrinkError("unsupported");
  const mb = await import("mediabunny");
  const aac = await mb.canEncodeAudio("aac").catch(() => false);
  // Room for the container and the encoder overshooting its target.
  let budget = maxBytes * 0.9;
  for (let attempt = 0; attempt < 3; attempt++) {
    const input = new mb.Input({
      source: typeof source === "string" ? new mb.UrlSource(source) : new mb.BlobSource(source),
      formats: mb.ALL_FORMATS,
    });
    try {
      const duration = await input.computeDuration();
      const video = await input.getPrimaryVideoTrack();
      if (!video || !duration) throw new ShrinkError("failed", "no video track");
      const hasAudio = !!(await input.getPrimaryAudioTrack());
      const audioRate = hasAudio ? (budget * 8) / duration > 1_000_000 ? 96_000 : 64_000 : 0;
      const videoRate = Math.floor((budget * 8) / duration - audioRate);
      // Below this, a picture isn't worth watching: better to say so (cut it shorter).
      if (videoRate < 150_000) throw new ShrinkError("too_long");

      const short = Math.min(shortSideFor(videoRate), Math.min(video.displayWidth, video.displayHeight));
      const portrait = video.displayHeight > video.displayWidth;
      const output = new mb.Output({
        format: new mb.Mp4OutputFormat({ fastStart: "in-memory" }),
        target: new mb.BufferTarget(),
      });
      const conversion = await mb.Conversion.init({
        input,
        output,
        // One side given: the other follows the picture's shape.
        video: { ...(portrait ? { width: short } : { height: short }), bitrate: videoRate },
        // AAC plays everywhere (older iPhones don't take Opus in MP4); Opus where there's no AAC encoder.
        audio: hasAudio ? { bitrate: audioRate, forceTranscode: true, ...(aac ? { codec: "aac" as const } : {}) } : undefined,
        showWarnings: false,
      });
      if (!conversion.isValid) {
        const why = conversion.discardedTracks.map((t) => t.reason).join(", ");
        throw new ShrinkError("unsupported", why);
      }
      if (signal) signal.addEventListener("abort", () => void conversion.cancel(), { once: true });
      conversion.onProgress = (p) => onProgress?.(p);
      await conversion.execute();
      const buffer = (output.target as InstanceType<typeof mb.BufferTarget>).buffer;
      if (!buffer) throw new ShrinkError("failed", "empty output");
      if (buffer.byteLength <= maxBytes) return new Blob([buffer], { type: "video/mp4" });
      // The encoder overshot: aim lower by how much it missed, and try again.
      budget *= (maxBytes / buffer.byteLength) * 0.92;
    } catch (e) {
      if (e instanceof ShrinkError || signal?.aborted) throw e;
      throw new ShrinkError("failed", String(e));
    } finally {
      input.dispose();
    }
  }
  throw new ShrinkError("failed", "still too big");
}
