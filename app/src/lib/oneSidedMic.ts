// A microphone on one side of a stereo input: audio interfaces such as the Behringer UMC22 put
// input 1 on the left channel only. With the browser's processing off, the call carried it
// left-only (others heard it in one ear); mixed down to mono it's at half level. This LiveKit
// processor copies the live channel to both once one side has stayed silent while the other
// carried sound (same rule as the Linux engine's patch, vendor/webrtc-sys `OneSidedMicFix`).
// A mono track (the browser's processing on: it already mixed it down) passes unchanged.
// The "Microphone volume" setting is applied here too (a gain after that step).
import type { AudioProcessorOptions, Track, TrackProcessor } from "livekit-client";

const WORKLET = `
class OneSided extends AudioWorkletProcessor {
  held = [0, 0];
  candidate = -2;
  steady = 0;
  live = -1;
  // ~1 s of 128-sample blocks at 48 kHz, decay ~3 s.
  blocks = Math.round(sampleRate / 128);
  decay = Math.pow(0.9985, 128 / (sampleRate / 100));
  process(inputs, outputs) {
    const input = inputs[0], out = outputs[0];
    if (!input.length) return true;
    if (input.length < 2) {
      for (const ch of out) ch.set(input[0]);
      return true;
    }
    for (let c = 0; c < 2; c++) {
      let peak = 0;
      for (const v of input[c]) peak = Math.max(peak, Math.abs(v));
      this.held[c] = peak > this.held[c] ? peak : this.held[c] * this.decay;
    }
    const [l, r] = this.held, floor = 300 / 32768;
    let seen = -2;
    if (l > floor && r * 300 < l) seen = 0;
    else if (r > floor && l * 300 < r) seen = 1;
    else if (l > floor && r > floor) seen = -1;
    if (seen !== -2) {
      if (seen !== this.candidate) { this.candidate = seen; this.steady = 0; }
      else if (this.steady < this.blocks) this.steady++;
      else this.live = seen;
    }
    for (let c = 0; c < out.length; c++) out[c].set(input[this.live < 0 ? Math.min(c, input.length - 1) : this.live]);
    return true;
  }
}
registerProcessor("alwy-one-sided", OneSided);
`;

const loaded = new WeakSet<BaseAudioContext>();

/** "Microphone volume" (gain, 1 = unchanged) of every live processed microphone. */
let micGain = 1;
const gains = new Set<GainNode>();
export function setMicGain(gain: number) {
  micGain = gain;
  for (const node of gains) node.gain.setTargetAtTime(gain, node.context.currentTime, 0.03);
}
export const micGainNow = () => micGain;

/** The fix as a node of its own (the mic test in settings uses it too). */
export async function oneSidedNode(ctx: BaseAudioContext): Promise<AudioWorkletNode> {
  if (!loaded.has(ctx)) {
    const url = URL.createObjectURL(new Blob([WORKLET], { type: "text/javascript" }));
    try {
      await ctx.audioWorklet.addModule(url);
    } finally {
      URL.revokeObjectURL(url);
    }
    loaded.add(ctx);
  }
  return new AudioWorkletNode(ctx, "alwy-one-sided", {
    numberOfInputs: 1,
    numberOfOutputs: 1,
    outputChannelCount: [2],
    channelCount: 2,
    channelCountMode: "explicit",
    // A mono track arrives on both sides (then it's never "one-sided").
    channelInterpretation: "speakers",
  });
}

export function oneSidedMic(): TrackProcessor<Track.Kind.Audio, AudioProcessorOptions> {
  let source: MediaStreamAudioSourceNode | null = null;
  let node: AudioWorkletNode | null = null;
  let dest: MediaStreamAudioDestinationNode | null = null;
  let gain: GainNode | null = null;
  const processor: TrackProcessor<Track.Kind.Audio, AudioProcessorOptions> = {
    name: "one-sided-mic",
    async init({ track, audioContext: ctx }) {
      source = ctx.createMediaStreamSource(new MediaStream([track]));
      node = await oneSidedNode(ctx);
      dest = ctx.createMediaStreamDestination();
      dest.channelCount = 2;
      gain = ctx.createGain();
      gain.gain.value = micGain;
      gains.add(gain);
      source.connect(node).connect(gain).connect(dest);
      processor.processedTrack = dest.stream.getAudioTracks()[0];
    },
    async restart(opts) {
      await processor.destroy();
      await processor.init(opts);
    },
    async destroy() {
      source?.disconnect();
      node?.disconnect();
      gain?.disconnect();
      if (gain) gains.delete(gain);
      processor.processedTrack?.stop();
      source = node = dest = gain = null;
      processor.processedTrack = undefined;
    },
  };
  return processor;
}
