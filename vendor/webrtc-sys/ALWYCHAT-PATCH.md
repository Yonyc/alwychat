# webrtc-sys 0.3.52, patched for AlwyChat

A copy of the `webrtc-sys` crate (LiveKit, Apache-2.0) with one addition, used through
`[patch.crates-io]` in the workspace `Cargo.toml`:

- `audio_track::ffi::set_audio_track_volume(id, volume)`: the playback volume of one remote audio
  track (libwebrtc's `AudioSourceInterface::SetVolume`), for per-person volume in native calls
  (`crates/alwy-call`). Changed files: `src/audio_track.cpp`, `src/audio_track.rs`,
  `include/livekit/audio_track.h`.

When updating LiveKit: copy the new `webrtc-sys` here and re-apply these three small changes (or
drop this folder if upstream exposes a per-track volume).

Second addition (2026-12-21): `OneSidedMicFix` in `include/livekit/adm_proxy.h`, registered by
`AdmProxy` with the platform ADM in front of WebRTC's own audio transport (`src/adm_proxy.cpp`,
the two `RegisterAudioCallback` calls). A mic on one side of a stereo input (Behringer UMC22:
input 1 = left only) was sent left-only or, mixed down, at half level; once one channel has
stayed silent (~-50 dB under the other) for ~1 s while the other carried sound, the live channel
is copied to both. Re-apply when updating.

Also `set_mic_gain(gain)` (`src/audio_track.rs`, `audio_track.cpp`): the "Microphone volume" setting,
applied by `OneSidedMicFix` to every recorded frame (0–10, clamped to 16-bit).

Fourth change (2026-12-21): `src/nvidia/h264_decoder_impl.cpp` and `h265_decoder_impl.cpp` retried
`NvDecoder::Decode` "while no frame came out" with no limit. A damaged packet never gives a frame,
so the decoder thread spun at 100 % for good (black video; the app froze waiting on it). Now three
tries, then `WEBRTC_VIDEO_CODEC_ERROR`, which makes WebRTC ask the sender for a keyframe.

Fifth change (2026-12-23): `set_capture_max_fps(fps)` (`src/desktop_capturer.{rs,cpp}`,
`include/livekit/desktop_capturer.h`) passes the share's frame rate to WebRTC's own
`SetMaxFrameRate`, so the desktop doesn't hand over (and the PipeWire thread copy) more frames
than the share uses.

Sixth change (same day): `i420_to_jpeg` (`src/jpeg.cpp`, `include/livekit/jpeg.h`, declared in
`src/yuv_helper.rs`, listed in `build.rs`): pictures for the UI are made with the libjpeg-turbo that
WebRTC already contains (4-5 times faster than the pure-Rust encoder used before).
