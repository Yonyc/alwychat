// AlwyChat patch: I420 pictures to JPEG with the libjpeg-turbo that WebRTC already contains.
#include "livekit/jpeg.h"

#include <algorithm>
#include <csetjmp>
#include <cstdio>
#include <cstdlib>
#include <vector>

// WebRTC's copy has its functions renamed, so it never mixes with the system's libjpeg.
#define MANGLE_JPEG_NAMES
#include "third_party/libjpeg_turbo/src/jpeglib.h"

namespace livekit_ffi {

namespace {
struct JpegError {
  jpeg_error_mgr base;
  jmp_buf back;
};

// One row of a plane, from video range (offset, scale/256) to JPEG's 0-255, its last pixel
// repeated up to `padded`.
void full_range(const uint8_t* from, uint8_t* to, size_t width, size_t padded,
                int offset, int scale, int middle) {
  for (size_t i = 0; i < width; i++) {
    const int value = (((from[i] - offset) * scale + 128) >> 8) + middle;
    to[i] = static_cast<uint8_t>(std::clamp(value, 0, 255));
  }
  std::fill(to + width, to + padded, to[width - 1]);
}
}  // namespace

// Both formats are 4:2:0 YCbCr: only the range is converted, no RGB in between.
size_t i420_to_jpeg(rust::Slice<const uint8_t> y, uint32_t stride_y,
                    rust::Slice<const uint8_t> u, uint32_t stride_u,
                    rust::Slice<const uint8_t> v, uint32_t stride_v,
                    uint32_t width, uint32_t height, int32_t quality,
                    rust::Slice<uint8_t> out) {
  const size_t half_w = (width + 1) / 2, half_h = (height + 1) / 2;
  if (width == 0 || height == 0 || out.empty() ||
      y.size() < size_t{stride_y} * (height - 1) + width ||
      u.size() < size_t{stride_u} * (half_h - 1) + half_w ||
      v.size() < size_t{stride_v} * (half_h - 1) + half_w) {
    return 0;
  }
  // 16 rows of luma and 8 of each colour at a time, sides rounded up to whole blocks.
  const size_t pad_w = (size_t{width} + 15) & ~size_t{15}, pad_half = pad_w / 2;
  std::vector<uint8_t> rows(pad_w * 16 + pad_half * 16);
  JSAMPROW luma[16], cb[8], cr[8];
  for (size_t i = 0; i < 16; i++) luma[i] = rows.data() + i * pad_w;
  for (size_t i = 0; i < 8; i++) {
    cb[i] = rows.data() + pad_w * 16 + i * pad_half;
    cr[i] = cb[i] + pad_half * 8;
  }
  JSAMPARRAY planes[3] = {luma, cb, cr};

  jpeg_compress_struct jpeg;
  JpegError error;
  jpeg.err = jpeg_std_error(&error.base);
  // The library's own answer to an error is exit().
  error.base.error_exit = [](j_common_ptr c) {
    longjmp(reinterpret_cast<JpegError*>(c->err)->back, 1);
  };
  error.base.output_message = [](j_common_ptr) {};
  unsigned char* const start = out.data();
  unsigned char* data = start;
  unsigned long size = out.size();
  jpeg_create_compress(&jpeg);
  if (setjmp(error.back)) {
    jpeg_destroy_compress(&jpeg);
    return 0;
  }
  jpeg_mem_dest(&jpeg, &data, &size);
  jpeg.image_width = width;
  jpeg.image_height = height;
  jpeg.input_components = 3;
  jpeg.in_color_space = JCS_YCbCr;
  jpeg_set_defaults(&jpeg);  // 4:2:0
  jpeg_set_quality(&jpeg, quality, TRUE);
  jpeg.raw_data_in = TRUE;
  jpeg_start_compress(&jpeg, TRUE);
  for (size_t top = 0; top < height; top += 16) {
    for (size_t i = 0; i < 16; i++) {
      const size_t row = std::min<size_t>(top + i, height - 1);
      full_range(y.data() + row * stride_y, luma[i], width, pad_w, 16, 298, 0);
    }
    for (size_t i = 0; i < 8; i++) {
      const size_t row = std::min<size_t>(top / 2 + i, half_h - 1);
      full_range(u.data() + row * stride_u, cb[i], half_w, pad_half, 128, 291, 128);
      full_range(v.data() + row * stride_v, cr[i], half_w, pad_half, 128, 291, 128);
    }
    jpeg_write_raw_data(&jpeg, planes, 16);
  }
  jpeg_finish_compress(&jpeg);
  jpeg_destroy_compress(&jpeg);
  if (data != start) {  // it didn't fit: the library took a buffer of its own
    free(data);
    return 0;
  }
  return size;
}

}  // namespace livekit_ffi
