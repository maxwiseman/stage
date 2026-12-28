// Native helpers for the generated Blood wire format.
#pragma once
#include <stdbool.h>
#include "wire.h"

#define CANVAS_H 1080.0f

// Scripted controls may only target enabled widgets on the committed frame.
static inline bool stage_control_ready(const float *words, StageOut out, uint32_t id) {
    for (size_t i = 0; i + 1 < out.words; i += 2 + (size_t)words[i+1])
        if (words[i] == OP_CONTROL && words[i+1] >= 18 && words[i+2] == id)
            return words[i+19] == 0;
    return false;
}
