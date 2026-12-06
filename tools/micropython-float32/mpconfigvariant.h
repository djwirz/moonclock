// MicroPython unix-port variant: the standard variant with single-precision
// floats, as the Pico's rp2 port uses (ADR 0002). Copied into
// ports/unix/variants/float32 by tools/build_micropython_float32.sh.
#define MICROPY_CONFIG_ROM_LEVEL (MICROPY_CONFIG_ROM_LEVEL_EXTRA_FEATURES)

#include "../mpconfigvariant_common.h"

#undef MICROPY_FLOAT_IMPL
#define MICROPY_FLOAT_IMPL (MICROPY_FLOAT_IMPL_FLOAT)
