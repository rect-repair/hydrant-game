#pragma once
#include <stdint.h>

// Detect motion, not which half of the travel the knob is in.
// Keep a reference across small moves, so slow turns accumulate.
struct PotMotion {
  int smooth8 = -1;
  int anchor = 0;
  int value = 0;
  int direction = 0;
  uint32_t movedAt = 0;

  void update(int raw, uint32_t now) {
    if (smooth8 < 0) {
      smooth8 = raw * 8;
      anchor = value = raw;
      return;
    }
    smooth8 += (raw * 8 - smooth8) / 4;
    value = (smooth8 + 4) / 8;
    const int delta = value - anchor;
    if (delta >= 3 || delta <= -3) {
      direction = delta > 0 ? 1 : -1;
      movedAt = now;
      anchor = value;
    } else if (now - movedAt >= 180) {
      direction = 0;
    }
  }
};
