// Optional Bevy backend. These buffers are only borrowed for one scene call.
// See bevy/src/metal.rs for the Rust side. A vertex is xyz + normal, and
// rows, colour, material and extras match Inst3.
#pragma once
#include <stddef.h>
#include <stdint.h>

typedef struct {
    uint64_t id;
    const float *vertices;
    const uint32_t *indices;
    size_t vertexCount, indexCount;
    float rows[3][4], color[4], material[4], extra[4];
} BevyItem;

typedef struct {
    const float *words;
    size_t count;
    const uint8_t *text;
    size_t textCount;
    const char *directory;
} BevyStream;

typedef void *(*BevyQueue)(void);
typedef void *(*BevyDraw)(uint32_t slot, uint32_t w, uint32_t h, const float *scene,
                          const BevyItem *items, size_t count, const BevyStream *stream);
