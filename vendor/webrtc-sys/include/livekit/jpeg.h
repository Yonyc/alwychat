// AlwyChat patch: pictures for the UI (see src/jpeg.cpp).
#pragma once

#include <cstddef>
#include <cstdint>

#include "rust/cxx.h"

namespace livekit_ffi {
size_t i420_to_jpeg(rust::Slice<const uint8_t> y, uint32_t stride_y,
                    rust::Slice<const uint8_t> u, uint32_t stride_u,
                    rust::Slice<const uint8_t> v, uint32_t stride_v,
                    uint32_t width, uint32_t height, int32_t quality,
                    rust::Slice<uint8_t> out);
}  // namespace livekit_ffi
