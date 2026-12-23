//! How long one picture for the UI takes to make: `jpeg FRAMES.yuv WIDTH HEIGHT [OUT.jpg]`.
fn main() {
    let a: Vec<String> = std::env::args().skip(1).collect();
    let (w, h): (u32, u32) = (a[1].parse().unwrap(), a[2].parse().unwrap());
    let data = std::fs::read(&a[0]).unwrap();
    let mut times = Vec::new();
    let mut last = Vec::new();
    for frame in data.chunks_exact((w * h * 3 / 2) as usize).take(100) {
        let (y, rest) = frame.split_at((w * h) as usize);
        let (u, v) = rest.split_at((w * h / 4) as usize);
        let start = std::time::Instant::now();
        let mut out = vec![0u8; frame.len() + 4096];
        let n =
            webrtc_sys::yuv_helper::ffi::i420_to_jpeg(y, w, u, w / 2, v, w / 2, w, h, 85, &mut out);
        times.push(start.elapsed());
        last = out[..n].to_vec();
    }
    times.sort();
    println!(
        "{w}x{h}: {:.2} ms (median), {} bytes",
        times[times.len() / 2].as_secs_f64() * 1e3,
        last.len()
    );
    if let Some(p) = a.get(3) {
        std::fs::write(p, last).unwrap();
    }
}
