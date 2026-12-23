//! What a call costs: joins a LiveKit room (a local test server) with the app's own engine, or as
//! a pretend person sending pictures and sound. Prints one JSON line of what was sent, received
//! and drawn; the processor use is read from outside (/proc).
//!
//! `bench me   URL TOKEN [--mic] [--cam] [--screen FPS,CODEC] [--view WxH|none] [--warm S] [--secs S]`
//! `bench peer URL TOKEN [--voice] [--cam FILE] [--screen FILE,FPS,CODEC] [--deaf]`
//! Picture files are raw I420 frames, 1280×720 (cam) or 1920×1080 (screen), played in a loop.
use std::{
    collections::HashMap,
    sync::{
        Arc, Mutex,
        atomic::{AtomicU64, Ordering},
    },
    time::{Duration, Instant},
};

use alwy_call::{
    AudioSetup, CallEvent, Encryption, NativeCall, PictureView as View, ScreenEncoder,
    ScreenQuality,
};
use livekit::{
    options::{TrackPublishOptions, VideoCodec, VideoEncoderBackend, VideoEncoding, VideoPreset},
    prelude::*,
    webrtc::{
        audio_source::native::NativeAudioSource,
        prelude::{
            AudioFrame, AudioSourceOptions, I420Buffer, RtcAudioSource, RtcVideoSource, VideoFrame,
            VideoResolution, VideoRotation,
        },
        stats::RtcStats,
        video_source::native::NativeVideoSource,
    },
};

// WebRTC's screen capture speaks D-Bus through GLib (the app links it through GTK).
#[allow(unsafe_code)]
#[link(name = "gio-2.0")]
#[link(name = "gobject-2.0")]
#[link(name = "glib-2.0")]
unsafe extern "C" {
    fn g_main_loop_new(context: *mut std::ffi::c_void, running: i32) -> *mut std::ffi::c_void;
    fn g_main_loop_run(main_loop: *mut std::ffi::c_void);
}

/// The desktop's answers to the screen picker arrive on GLib's main loop (GTK runs it in the app).
#[allow(unsafe_code)]
fn run_glib() {
    // SAFETY: the default context, run by this thread only, for the life of the process.
    std::thread::spawn(|| unsafe { g_main_loop_run(g_main_loop_new(std::ptr::null_mut(), 0)) });
}

struct Args(Vec<String>);
impl Args {
    fn has(&self, name: &str) -> bool {
        self.0.iter().any(|a| a == name)
    }
    fn get(&self, name: &str) -> Option<&str> {
        let i = self.0.iter().position(|a| a == name)?;
        self.0.get(i + 1).map(String::as_str)
    }
    fn secs(&self, name: &str, default: u64) -> Duration {
        Duration::from_secs(
            self.get(name)
                .and_then(|s| s.parse().ok())
                .unwrap_or(default),
        )
    }
}

fn encoder(name: &str) -> ScreenEncoder {
    match name {
        "vp8" => ScreenEncoder::Vp8,
        "h264" => ScreenEncoder::H264,
        "av1" => ScreenEncoder::Av1,
        _ => ScreenEncoder::Auto,
    }
}

#[tokio::main]
async fn main() {
    tracing_subscriber::fmt()
        .with_env_filter(tracing_subscriber::EnvFilter::from_default_env())
        .with_writer(std::io::stderr)
        .init();
    let args = Args(std::env::args().skip(1).collect());
    run_glib();
    let (url, token) = (args.0[1].clone(), args.0[2].clone());
    match args.0[0].as_str() {
        "me" => me(&url, &token, &args).await,
        "peer" => peer(&url, &token, &args).await,
        other => panic!("unknown role {other}"),
    }
}

/// Bytes sent and received, and what each video stream really does.
async fn traffic(room: &Room) -> (u64, u64, HashMap<String, serde_json::Value>) {
    let (mut sent, mut got, mut streams) = (0, 0, HashMap::new());
    let mut stats = Vec::new();
    for p in room.local_participant().track_publications().values() {
        if let Some(t) = p.track() {
            stats.extend(t.get_stats().await.unwrap_or_default());
        }
    }
    for person in room.remote_participants().values() {
        for p in person.track_publications().values() {
            if let Some(t) = p.track() {
                stats.extend(t.get_stats().await.unwrap_or_default());
            }
        }
    }
    for s in stats {
        match s {
            RtcStats::OutboundRtp(r) => {
                sent += r.sent.bytes_sent;
                let o = &r.outbound;
                if o.frame_width > 0 {
                    streams.insert(
                        format!("out {}{}", o.rid, r.rtc.id.chars().rev().take(4).collect::<String>()),
                        serde_json::json!({"size": format!("{}x{}", o.frame_width, o.frame_height), "fps": o.frames_per_second,
                            "by": o.encoder_implementation, "active": o.active, "limit": format!("{:?}", o.quality_limitation_reason), "encoded": o.frames_encoded}),
                    );
                }
            }
            RtcStats::InboundRtp(r) => {
                got += r.inbound.bytes_received;
                let i = &r.inbound;
                if i.frame_width > 0 {
                    streams.insert(
                        format!("in {}", r.rtc.id),
                        serde_json::json!({"size": format!("{}x{}", i.frame_width, i.frame_height), "fps": i.frames_per_second,
                            "by": i.decoder_implementation, "decoded": i.frames_decoded, "dropped": i.frames_dropped, "freezes": i.freeze_count}),
                    );
                }
            }
            _ => {}
        }
    }
    (sent, got, streams)
}

async fn me(url: &str, token: &str, args: &Args) {
    let view = args.get("--view").unwrap_or("640x360").to_owned();
    let parsed = view.split_once('x').map(|(w, h)| View {
        width: w.parse().unwrap(),
        height: h.parse().unwrap(),
        cover: false,
    });
    let (count, bytes) = (Arc::new(AtomicU64::new(0)), Arc::new(AtomicU64::new(0)));
    let known: Arc<Mutex<HashMap<String, View>>> = Arc::default();
    let shown = known.clone();
    alwy_call::set_views(HashMap::new());
    let (frames, size) = (count.clone(), bytes.clone());
    let call = NativeCall::join(
        url,
        token,
        Encryption {
            encrypt: args.has("--encrypt"),
            keys: if args.has("--encrypt") {
                vec![("me".into(), 0, vec![7; 32])]
            } else {
                vec![]
            },
        },
        args.has("--mic"),
        AudioSetup {
            noise_suppression: true,
            echo_cancellation: true,
            auto_gain: true,
            ..Default::default()
        },
        move |event| {
            // As the UI does: say where each picture is shown.
            if let (CallEvent::Members { members }, Some(view)) = (event, parsed) {
                let mut known = known.lock().unwrap();
                for key in members
                    .into_iter()
                    .flat_map(|m| [m.camera, m.screen])
                    .flatten()
                {
                    known.insert(key, view);
                }
                alwy_call::set_views(known.clone());
            }
        },
        move |_key, jpeg| {
            frames.fetch_add(1, Ordering::Relaxed);
            size.fetch_add(jpeg.len() as u64, Ordering::Relaxed);
        },
    )
    .await
    .expect("join");
    if args.has("--cam") {
        call.set_camera(true).await.expect("camera");
    }
    if let Some((fps, codec)) = args.get("--screen").and_then(|s| s.split_once(',')) {
        let fps: u32 = fps.parse().unwrap();
        // The app's choices: 60 fps → 8 Mbit/s, 30 → 5, 15 → 2.5 at the screen's own size.
        let (max_width, max_height) = if fps <= 15 {
            (3840, 2160)
        } else {
            (1920, 1080)
        };
        let quality = ScreenQuality {
            fps,
            max_bitrate: 8_000_000,
            max_width,
            max_height,
            encoder: encoder(codec),
        };
        call.set_screen(true, quality, &[]).await.expect("screen");
    }
    eprintln!("ready");
    // Hide every picture for a while, then show them again: how long until one is drawn.
    if args.has("--blink") {
        for away in [1, 8, 8] {
            tokio::time::sleep(Duration::from_secs(6)).await;
            let shown = shown.lock().unwrap().clone();
            alwy_call::set_views(HashMap::new());
            tokio::time::sleep(Duration::from_secs(away)).await;
            let (before, start) = (count.load(Ordering::Relaxed), Instant::now());
            alwy_call::set_views(shown);
            while count.load(Ordering::Relaxed) == before && start.elapsed().as_secs() < 10 {
                tokio::time::sleep(Duration::from_millis(5)).await;
            }
            println!(
                "away {away} s: back after {} ms",
                start.elapsed().as_millis()
            );
        }
    }
    tokio::time::sleep(args.secs("--warm", 10)).await;
    let (sent0, got0, _) = traffic(call.room()).await;
    let (c0, b0, t0) = (
        count.load(Ordering::Relaxed),
        bytes.load(Ordering::Relaxed),
        Instant::now(),
    );
    println!("start");
    tokio::time::sleep(args.secs("--secs", 15)).await;
    println!("stop");
    let secs = t0.elapsed().as_secs_f64();
    let (sent, got, streams) = traffic(call.room()).await;
    println!(
        "{}",
        serde_json::json!({
            "up_kbps": (sent.saturating_sub(sent0) as f64 * 8.0 / 1000.0 / secs).round(),
            "down_kbps": (got.saturating_sub(got0) as f64 * 8.0 / 1000.0 / secs).round(),
            "drawn_fps": (count.load(Ordering::Relaxed) - c0) as f64 / secs,
            "drawn_mbytes_s": (bytes.load(Ordering::Relaxed) - b0) as f64 / 1e6 / secs,
            "streams": streams,
        })
    );
    call.leave().await;
}

fn send_pictures(source: NativeVideoSource, file: &str, (w, h): (u32, u32), fps: u32) {
    let data = std::fs::read(file).expect("pictures");
    std::thread::spawn(move || {
        let size = (w * h * 3 / 2) as usize;
        let every = Duration::from_micros(1_000_000 / u64::from(fps));
        let mut due = Instant::now();
        for i in 0usize.. {
            let count = data.len() / size;
            let frame = &data[(i % count) * size..][..size];
            let mut buffer = I420Buffer::new(w, h);
            let (y, u, v) = buffer.data_mut();
            let (a, b) = ((w * h) as usize, (w * h / 4) as usize);
            y[..a].copy_from_slice(&frame[..a]);
            u[..b].copy_from_slice(&frame[a..a + b]);
            v[..b].copy_from_slice(&frame[a + b..]);
            source.capture_frame(&VideoFrame {
                rotation: VideoRotation::VideoRotation0,
                timestamp_us: std::time::SystemTime::now()
                    .duration_since(std::time::UNIX_EPOCH)
                    .unwrap()
                    .as_micros() as i64,
                frame_metadata: None,
                buffer,
            });
            due += every;
            std::thread::sleep(due.saturating_duration_since(Instant::now()));
        }
    });
}

async fn peer(url: &str, token: &str, args: &Args) {
    let _ = rustls::crypto::ring::default_provider().install_default();
    let mut options = RoomOptions::default();
    options.auto_subscribe = !args.has("--deaf");
    options.dynacast = true; // as phones and browsers do
    let (room, mut events) = Room::connect(url, token, options).await.expect("join");
    let me = room.local_participant();
    if args.has("--voice") {
        let source = NativeAudioSource::new(AudioSourceOptions::default(), 48_000, 1, 100);
        let track = LocalAudioTrack::create_audio_track(
            "microphone",
            RtcAudioSource::Native(source.clone()),
        );
        let options = TrackPublishOptions {
            source: TrackSource::Microphone,
            ..Default::default()
        };
        me.publish_track(LocalTrack::Audio(track), options)
            .await
            .expect("voice");
        tokio::spawn(async move {
            let mut t = 0f64;
            loop {
                // A buzz that comes and goes like words.
                let data: Vec<i16> = (0..480)
                    .map(|_| {
                        t += 1.0 / 48_000.0;
                        let loud = ((t * 2.3).sin() * (t * 0.7).sin()).max(0.0);
                        let voice: f64 = (1..12)
                            .map(|k| {
                                (t * 140.0 * f64::from(k) * std::f64::consts::TAU).sin()
                                    / f64::from(k)
                            })
                            .sum();
                        (voice * loud * 6000.0) as i16
                    })
                    .collect();
                let frame = AudioFrame {
                    data: data.into(),
                    sample_rate: 48_000,
                    num_channels: 1,
                    samples_per_channel: 480,
                };
                let _ = source.capture_frame(&frame).await;
            }
        });
    }
    if let Some(file) = args.get("--cam") {
        let source = NativeVideoSource::new(
            VideoResolution {
                width: 1280,
                height: 720,
            },
            false,
        );
        send_pictures(source.clone(), file, (1280, 720), 30);
        let track = LocalVideoTrack::create_video_track("camera", RtcVideoSource::Native(source));
        let options = TrackPublishOptions {
            source: TrackSource::Camera,
            video_codec: VideoCodec::VP8,
            video_encoding: Some(VideoEncoding {
                max_bitrate: 1_700_000,
                max_framerate: 30.0,
            }),
            ..Default::default()
        };
        me.publish_track(LocalTrack::Video(track), options)
            .await
            .expect("camera");
    }
    if let Some(spec) = args.get("--screen") {
        let mut parts = spec.split(',');
        let (file, fps, codec) = (
            parts.next().unwrap(),
            parts.next().unwrap().parse::<u32>().unwrap(),
            parts.next().unwrap(),
        );
        let source = NativeVideoSource::new(
            VideoResolution {
                width: 1920,
                height: 1080,
            },
            true,
        );
        send_pictures(source.clone(), file, (1920, 1080), fps);
        let track = LocalVideoTrack::create_video_track("screen", RtcVideoSource::Native(source));
        let (video_codec, video_encoder) = if codec == "h264" {
            (VideoCodec::H264, VideoEncoderBackend::Nvenc)
        } else {
            (VideoCodec::VP8, VideoEncoderBackend::Auto)
        };
        let options = TrackPublishOptions {
            source: TrackSource::Screenshare,
            video_codec,
            video_encoder,
            video_encoding: Some(VideoEncoding {
                max_bitrate: 8_000_000,
                max_framerate: f64::from(fps),
            }),
            simulcast_layers: Some(vec![VideoPreset::new(960, 540, 2_666_666, f64::from(fps))]),
            degradation_preference: Some(
                livekit::options::DegradationPreference::MaintainFramerate,
            ),
            ..Default::default()
        };
        me.publish_track(LocalTrack::Video(track), options)
            .await
            .expect("screen");
    }
    eprintln!("ready");
    let joined = Instant::now();
    while let Some(event) = events.recv().await {
        if let RoomEvent::TrackSubscribed {
            track: RemoteTrack::Video(track),
            publication,
            ..
        } = event
        {
            tokio::spawn(async move {
                use futures_util::StreamExt;
                let mut stream = livekit::webrtc::video_stream::native::NativeVideoStream::new(
                    track.rtc_track(),
                );
                let mut n = 0u32;
                while let Some(frame) = stream.next().await {
                    n += 1;
                    if n == 1 || n == 150 {
                        let b = frame.buffer.as_ref();
                        eprintln!(
                            "{} picture {n}: {}x{} after {} ms",
                            publication.name(),
                            b.width(),
                            b.height(),
                            joined.elapsed().as_millis()
                        );
                    }
                }
            });
        }
    }
}
