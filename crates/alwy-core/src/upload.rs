//! Sending photos, videos and files: HD/compressed policy, thumbnails, albums.

use std::io::Cursor;

use image::{DynamicImage, ImageDecoder, ImageReader, codecs::jpeg::JpegEncoder};
use matrix_sdk::{
    attachment::{AttachmentInfo, BaseFileInfo, BaseImageInfo, BaseVideoInfo, Thumbnail},
    ruma::{UInt, events::RoomAccountDataEventType},
};
use matrix_sdk_ui::timeline::{AttachmentConfig, AttachmentSource};
use serde::{Deserialize, Serialize};
use serde_json::json;

use crate::{Error, Result};

/// Longest side of a compressed photo, and of a thumbnail.
const COMPRESSED_MAX_SIDE: u32 = 2048;
const THUMBNAIL_MAX_SIDE: u32 = 800;
const COMPRESSED_QUALITY: u8 = 82;
const THUMBNAIL_QUALITY: u8 = 75;
/// Per-chat media preferences (room account data, private, synced between our devices).
use crate::names::MEDIA_PREFS;

/// One file to send, as described by the UI (the bytes travel separately).
#[derive(Debug, Deserialize)]
pub struct OutgoingFile {
    pub filename: String,
    pub mime: Option<String>,
    pub caption: Option<String>,
    /// Set on every photo of an album, so we can show them as one grid.
    pub gallery: Option<GalleryRef>,
    /// Shown once, then deleted (AlwyChat only, see view_once.rs).
    #[serde(default)]
    pub view_once: bool,
    /// A video's picture size, length and preview, read by the UI (its player can; we can't
    /// decode video here). Without them other apps show a blank box of the wrong shape.
    #[serde(default)]
    pub video: Option<VideoMeta>,
    /// The message this answers (an event ID).
    #[serde(default)]
    pub reply_to: Option<String>,
    /// Mentions picked while typing the caption: those people are notified.
    #[serde(default)]
    pub mentions: Vec<crate::mentions::MentionInput>,
}

#[derive(Debug, Default, Deserialize)]
pub struct VideoMeta {
    pub width: Option<u32>,
    pub height: Option<u32>,
    pub duration_ms: Option<u64>,
    /// A JPEG preview frame, base64…
    #[serde(default)]
    pub thumbnail: Option<String>,
    /// …or as the last `thumbnail_len` bytes after the file's own (raw uploads).
    #[serde(default)]
    pub thumbnail_len: usize,
}

/// Longest side of a video preview we accept from the UI.
const VIDEO_THUMBNAIL_MAX_BYTES: usize = 2 * 1024 * 1024;

/// The preview frame as a thumbnail, with its blurhash. `None` if it isn't a readable JPEG.
fn video_thumbnail(jpeg: Vec<u8>) -> Option<(Thumbnail, Option<String>)> {
    if jpeg.is_empty() || jpeg.len() > VIDEO_THUMBNAIL_MAX_BYTES {
        return None;
    }
    let image = image::load_from_memory_with_format(&jpeg, image::ImageFormat::Jpeg).ok()?;
    let blurhash = crate::blurhash::of_image(&image);
    Some((
        Thumbnail {
            height: UInt::from(image.height()),
            width: UInt::from(image.width()),
            size: UInt::new(jpeg.len() as u64)?,
            data: jpeg,
            content_type: mime::IMAGE_JPEG,
        },
        blurhash,
    ))
}

/// "12.5 MB" for error messages.
pub(crate) fn megabytes(bytes: u64) -> String {
    let mb = bytes as f64 / 1_048_576.0;
    if mb >= 10.0 {
        format!("{mb:.0} MB")
    } else {
        format!("{mb:.1} MB")
    }
}

/// `com.alwy.chat.gallery`: which album a photo belongs to (other clients just show the photos).
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GalleryRef {
    pub id: String,
    pub index: u32,
    pub count: u32,
}

impl crate::Core {
    /// Send one photo/video/file to the open chat. Photos follow the chat's HD setting
    /// (else the app default): compressed photos are resized and re-encoded as JPEG.
    pub async fn send_file(
        &self,
        room_id: &str,
        mut file: OutgoingFile,
        mut bytes: Vec<u8>,
    ) -> Result<()> {
        let timeline = self.sending_timeline(room_id).await?;
        // A video's preview frame: after the file's bytes, or base64 in its description.
        let video = file.video.take();
        let preview = video.as_ref().and_then(|v| {
            if v.thumbnail_len > 0 && v.thumbnail_len < bytes.len() {
                Some(bytes.split_off(bytes.len() - v.thumbnail_len))
            } else {
                use base64::Engine;
                base64::engine::general_purpose::STANDARD
                    .decode(v.thumbnail.as_deref()?)
                    .ok()
            }
        });
        let hd = self
            // (`room_id` can be a thread's first message.)
            .chat_media_hd(timeline.room().room_id().as_str())
            .await?
            .unwrap_or(self.settings().hd_media);

        let mime = file
            .mime
            .filter(|m| !m.is_empty() && m != "application/octet-stream")
            .unwrap_or_else(|| guess_mime(&file.filename, &bytes).to_owned());
        let (caption, mentions) =
            crate::mentions::caption(file.caption.as_deref().unwrap_or(""), &file.mentions);
        let mut config = AttachmentConfig {
            caption,
            mentions,
            in_reply_to: crate::timeline::reply_target(file.reply_to.as_deref())?,
            extra_content: {
                let mut map = serde_json::Map::new();
                if let Some(g) = file.gallery {
                    map.insert(crate::names::GALLERY.to_owned(), json!(g));
                }
                if file.view_once {
                    map.insert(crate::names::VIEW_ONCE.to_owned(), json!(true));
                }
                (!map.is_empty()).then_some(map)
            },
            ..Default::default()
        };

        // The server's limit (unknown offline: then the server itself will say).
        let max = self.max_upload_size().await.unwrap_or(u64::MAX);
        let (bytes, mime, filename) = if is_processable_image(&mime) {
            let filename = file.filename.clone();
            let processed = crate::rt::blocking(move || prepare_image(bytes, &mime, hd, max))
                .await
                .map_err(|e| Error::Upload(e.to_string()))??;
            config.info = Some(AttachmentInfo::Image(BaseImageInfo {
                width: Some(UInt::from(processed.width)),
                height: Some(UInt::from(processed.height)),
                size: UInt::new(processed.bytes.len() as u64),
                // A view-once photo gives nothing away before it's opened.
                blurhash: if file.view_once {
                    None
                } else {
                    processed.blurhash.clone()
                },
                ..Default::default()
            }));
            if !file.view_once {
                config.thumbnail = processed.thumbnail;
            }
            let filename = if processed.reencoded {
                with_extension(&filename, "jpg")
            } else {
                filename
            };
            (processed.bytes, processed.mime, filename)
        } else {
            if bytes.len() as u64 > max {
                return Err(Error::TooLarge {
                    size: bytes.len() as u64,
                    max,
                });
            }
            let size = UInt::new(bytes.len() as u64);
            config.info = Some(if mime.starts_with("video/") {
                let video = video.unwrap_or_default();
                // A view-once video gives nothing away before it's opened.
                let preview = match preview.filter(|_| !file.view_once) {
                    Some(jpeg) => crate::rt::blocking(move || video_thumbnail(jpeg))
                        .await
                        .ok()
                        .flatten(),
                    None => None,
                };
                let (thumbnail, blurhash) = preview.unzip();
                config.thumbnail = thumbnail;
                AttachmentInfo::Video(BaseVideoInfo {
                    size,
                    width: video.width.filter(|w| *w > 0).map(UInt::from),
                    height: video.height.filter(|h| *h > 0).map(UInt::from),
                    duration: video
                        .duration_ms
                        .filter(|d| *d > 0)
                        .map(std::time::Duration::from_millis),
                    blurhash: blurhash.flatten(),
                })
            } else {
                AttachmentInfo::File(BaseFileInfo { size })
            });
            (bytes, mime, file.filename)
        };

        let mime: mime::Mime = mime.parse().unwrap_or(mime::APPLICATION_OCTET_STREAM);
        timeline
            .send_attachment(AttachmentSource::Data { bytes, filename }, mime, config)
            .use_send_queue()
            .await
            .map_err(|e| Error::Upload(e.to_string()))
    }

    /// The biggest file the homeserver takes, in bytes (asked once, then remembered).
    pub async fn max_upload_size(&self) -> Result<u64> {
        Ok(self.client()?.load_or_fetch_max_upload_size().await?.into())
    }

    /// The chat's own HD choice, or `None` to follow the app default.
    pub async fn chat_media_hd(&self, room_id: &str) -> Result<Option<bool>> {
        let room = self.room(room_id)?;
        let Some(raw) = room
            .account_data(RoomAccountDataEventType::from(MEDIA_PREFS))
            .await?
        else {
            return Ok(None);
        };
        let content: serde_json::Value = raw.get_field("content")?.unwrap_or_default();
        Ok(content.get("hd").and_then(|v| v.as_bool()))
    }

    /// Set (or clear, with `None`) the chat's HD choice.
    pub async fn set_chat_media_hd(&self, room_id: &str, hd: Option<bool>) -> Result<()> {
        let room = self.room(room_id)?;
        let content = match hd {
            Some(hd) => json!({ "hd": hd }),
            None => json!({}),
        };
        crate::offline::write_room_data(&room, MEDIA_PREFS, content).await
    }
}

struct PreparedImage {
    bytes: Vec<u8>,
    mime: String,
    width: u32,
    height: u32,
    thumbnail: Option<Thumbnail>,
    reencoded: bool,
    /// Blurry preview drawn by apps while the photo loads.
    blurhash: Option<String>,
}

/// Decode once (applying the camera's EXIF rotation), maybe compress, and make a thumbnail.
fn prepare_image(bytes: Vec<u8>, mime: &str, hd: bool, max: u64) -> Result<PreparedImage> {
    let image = decode_oriented(&bytes)?;
    let (width, height) = (image.width(), image.height());
    let blurhash = crate::blurhash::of_image(&image);

    let thumbnail = (width.max(height) > THUMBNAIL_MAX_SIDE)
        .then(|| {
            let small = image.thumbnail(THUMBNAIL_MAX_SIDE, THUMBNAIL_MAX_SIDE);
            let data = encode_jpeg(&small, THUMBNAIL_QUALITY).ok()?;
            Some(Thumbnail {
                height: UInt::from(small.height()),
                width: UInt::from(small.width()),
                size: UInt::new(data.len() as u64)?,
                data,
                content_type: mime::IMAGE_JPEG,
            })
        })
        .flatten();

    // HD keeps the original bytes (EXIF kept; viewers rotate) while the server takes them.
    if hd && bytes.len() as u64 <= max {
        return Ok(PreparedImage {
            bytes,
            mime: mime.to_owned(),
            width,
            height,
            thumbnail,
            reencoded: false,
            blurhash: blurhash.clone(),
        });
    }

    // Re-encode, smaller each step until the server takes it. An HD photo over the limit
    // starts at full size and high quality, so it loses as little as possible.
    let longest = width.max(height);
    let steps: &[(u32, u8)] = if hd {
        &[
            (u32::MAX, 92),
            (4096, 88),
            (COMPRESSED_MAX_SIDE, COMPRESSED_QUALITY),
            (1600, 75),
            (1280, 70),
            (1024, 65),
        ]
    } else {
        &[
            (COMPRESSED_MAX_SIDE, COMPRESSED_QUALITY),
            (1600, 75),
            (1280, 70),
            (1024, 65),
        ]
    };
    let mut result = None;
    for &(side, quality) in steps {
        let resized = if longest > side {
            image.resize(side, side, image::imageops::FilterType::Lanczos3)
        } else {
            image.clone()
        };
        let jpeg = encode_jpeg(&resized, quality)?;
        let fits = jpeg.len() as u64 <= max;
        result = Some((resized, jpeg));
        if fits {
            break;
        }
    }
    let Some((resized, jpeg)) = result else {
        return Err(Error::Upload("empty photo".into()));
    };
    if jpeg.len() as u64 > max {
        return Err(Error::TooLarge {
            size: jpeg.len() as u64,
            max,
        });
    }
    // Small originals can be smaller than our re-encode (e.g. PNG screenshots): keep them.
    if !hd && jpeg.len() >= bytes.len() && resized.width() == width && bytes.len() as u64 <= max {
        return Ok(PreparedImage {
            bytes,
            mime: mime.to_owned(),
            width,
            height,
            thumbnail,
            reencoded: false,
            blurhash: blurhash.clone(),
        });
    }
    Ok(PreparedImage {
        width: resized.width(),
        height: resized.height(),
        bytes: jpeg,
        mime: "image/jpeg".to_owned(),
        thumbnail,
        reencoded: true,
        blurhash,
    })
}

fn decode_oriented(bytes: &[u8]) -> Result<DynamicImage> {
    let bad = |e: image::ImageError| Error::Upload(format!("unreadable image: {e}"));
    let mut decoder = ImageReader::new(Cursor::new(bytes))
        .with_guessed_format()
        .map_err(|e| Error::Upload(e.to_string()))?
        .into_decoder()
        .map_err(bad)?;
    let orientation = decoder.orientation().map_err(bad)?;
    let mut image = DynamicImage::from_decoder(decoder).map_err(bad)?;
    image.apply_orientation(orientation);
    Ok(image)
}

fn encode_jpeg(image: &DynamicImage, quality: u8) -> Result<Vec<u8>> {
    let mut out = Vec::new();
    // JPEG has no alpha: flatten to RGB first.
    image
        .to_rgb8()
        .write_with_encoder(JpegEncoder::new_with_quality(&mut out, quality))
        .map_err(|e| Error::Upload(e.to_string()))?;
    Ok(out)
}

/// Photos we can decode and resize. GIFs stay untouched (animation).
fn is_processable_image(mime: &str) -> bool {
    matches!(mime, "image/jpeg" | "image/png" | "image/webp")
}

fn guess_mime(filename: &str, bytes: &[u8]) -> &'static str {
    let ext = filename
        .rsplit_once('.')
        .map(|(_, e)| e.to_ascii_lowercase())
        .unwrap_or_default();
    match ext.as_str() {
        "jpg" | "jpeg" => "image/jpeg",
        "png" => "image/png",
        "webp" => "image/webp",
        "gif" => "image/gif",
        "mp4" | "m4v" => "video/mp4",
        "webm" => "video/webm",
        "mov" => "video/quicktime",
        "mp3" => "audio/mpeg",
        "ogg" | "oga" => "audio/ogg",
        "pdf" => "application/pdf",
        "txt" => "text/plain",
        _ => crate::media::sniff(bytes),
    }
}

fn with_extension(filename: &str, ext: &str) -> String {
    match filename.rsplit_once('.') {
        Some((stem, _)) if !stem.is_empty() => format!("{stem}.{ext}"),
        _ => format!("{filename}.{ext}"),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn png(width: u32, height: u32) -> Vec<u8> {
        let img = DynamicImage::new_rgb8(width, height);
        let mut out = Vec::new();
        img.write_to(&mut Cursor::new(&mut out), image::ImageFormat::Png)
            .unwrap();
        out
    }

    /// A detailed photo (noise compresses badly), as PNG.
    fn noisy_png(width: u32, height: u32) -> Vec<u8> {
        let mut seed = 0x2545_f491_u32;
        let img = image::RgbImage::from_fn(width, height, |_, _| {
            seed ^= seed << 13;
            seed ^= seed >> 17;
            seed ^= seed << 5;
            image::Rgb([seed as u8, (seed >> 8) as u8, (seed >> 16) as u8])
        });
        let mut out = Vec::new();
        DynamicImage::ImageRgb8(img)
            .write_to(&mut Cursor::new(&mut out), image::ImageFormat::Png)
            .unwrap();
        out
    }

    #[test]
    fn photos_over_the_server_limit_are_shrunk_to_fit() {
        let original = noisy_png(3000, 2000);
        let max = 1_500_000;
        assert!(original.len() as u64 > max);
        // HD: the original is too big, so it is re-encoded until it fits.
        let p = prepare_image(original.clone(), "image/png", true, max).unwrap();
        assert!(p.bytes.len() as u64 <= max, "{} > {max}", p.bytes.len());
        assert_eq!(p.mime, "image/jpeg");
        // Nothing can fit a tiny limit: a clear error, not a failed upload later.
        let e = prepare_image(original, "image/png", false, 1_000)
            .err()
            .unwrap();
        assert!(e.to_string().starts_with("too big for your server"), "{e}");
    }

    #[test]
    fn compressed_photos_are_resized_with_a_thumbnail() {
        let p = prepare_image(png(4000, 3000), "image/png", false, u64::MAX).unwrap();
        assert_eq!((p.width, p.height), (2048, 1536));
        assert_eq!(p.mime, "image/jpeg");
        assert!(p.reencoded);
        let t = p.thumbnail.unwrap();
        assert_eq!((u64::from(t.width), u64::from(t.height)), (800, 600));
    }

    #[test]
    fn hd_keeps_the_original_bytes() {
        let original = png(3000, 1000);
        let p = prepare_image(original.clone(), "image/png", true, u64::MAX).unwrap();
        assert_eq!(p.bytes, original);
        assert_eq!((p.width, p.height), (3000, 1000));
        assert!(p.thumbnail.is_some());
    }

    #[test]
    fn small_images_get_no_thumbnail() {
        let p = prepare_image(png(400, 300), "image/png", false, u64::MAX).unwrap();
        assert!(p.thumbnail.is_none());
    }

    #[test]
    fn video_previews() {
        let frame = encode_jpeg(&DynamicImage::new_rgb8(800, 450), 80).unwrap();
        let (thumb, blurhash) = video_thumbnail(frame.clone()).unwrap();
        assert_eq!(
            (u64::from(thumb.width), u64::from(thumb.height)),
            (800, 450)
        );
        assert_eq!(thumb.data, frame);
        assert!(blurhash.is_some());
        // Not a picture, nothing, or far too big: sent without a preview.
        assert!(video_thumbnail(b"not a jpeg".to_vec()).is_none());
        assert!(video_thumbnail(Vec::new()).is_none());
        // What the UI sends with a video.
        let file: OutgoingFile = serde_json::from_str(
            r#"{"filename":"a.mp4","mime":"video/mp4","caption":null,"gallery":null,
                "video":{"width":1280,"height":720,"duration_ms":4000,"thumbnail_len":20756}}"#,
        )
        .unwrap();
        let video = file.video.unwrap();
        assert_eq!((video.width, video.duration_ms), (Some(1280), Some(4000)));
        assert_eq!(video.thumbnail_len, 20756);
    }

    #[test]
    fn guesses_types() {
        assert_eq!(guess_mime("IMG_1.JPG", &[]), "image/jpeg");
        assert_eq!(guess_mime("clip.mov", &[]), "video/quicktime");
        assert_eq!(with_extension("photo.png", "jpg"), "photo.jpg");
    }
}
