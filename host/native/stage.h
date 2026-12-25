// The contract between a deck (a Blood shared library), the Blood app and the native window host.
// `sdk/wire.blood` is the Blood side of the same numbers; change both together.
#pragma once
#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

#define CANVAS_H 1080.0f
#define SCENE_WORDS 67 // Camera and world settings, before the nested commands

enum {
    OP_META = 1, OP_MEASURE = 2, OP_RENDER_COST = 3,
    OP_RECT = 10, OP_ARC = 11, OP_LINE = 12, OP_TRI = 13, OP_TEXT = 14, OP_SYMBOL = 15, OP_IMAGE = 16,
    OP_LAYER = 17, OP_SHADER = 18, OP_MASK = 19, OP_CLIP = 20, OP_UNCLIP = 21, OP_VIEW = 22,
    OP_SCENE = 30, OP_MESH = 31, OP_LIGHT = 32, OP_MESHDATA = 33, OP_TEXT3 = 34, OP_PANEL = 35, OP_SCENE_END = 36,
    OP_MODEL = 37, OP_GRASS = 38, OP_PROCEDURAL = 39,
    OP_LAYER_BEGIN = 40, OP_LAYER_END = 41,
    OP_CONTROL = 50, OP_GLASS = 51, OP_GLASS_END = 52, OP_BODY = 60, // 27 fields, plus tether (5) or planar discs (3 each)
    OP_RAIL = 62, // XY profile, extruded across Z
    OP_SIMULATION = 61, // world, dt, reset, record, sample, optional xyz shift
};

#define MAX_CTL 24
#define MAX_MESH 256
#define MAX_MEASURE 128

typedef struct { uint32_t id; float value; uint32_t event; } StageCtl;
typedef struct { uint32_t id; float w, h; } StageMeasure;

// A slide an agent is making. `text` holds its title and steps, one a line.
typedef struct {
    uint32_t on, after, done, bytes;
    float progress, left;
    uint8_t text[1024];
} StageDraft;

typedef struct {
    float t, dt, w, h;
    float px, py, wheel, scale;
    uint32_t down, pressed, released;
    uint32_t keys, hits, letters, letter_hits;
    uint32_t go;     // slide key to jump to, 0 for none
    uint32_t mode;   // 0 live, 1 preview
    uint32_t n_ctl, n_mesh, n_measure;
    StageCtl ctl[MAX_CTL];
    uint32_t mesh[MAX_MESH];
    StageMeasure measure[MAX_MEASURE];
    StageDraft draft;
    uint32_t physics, n_body;
    float bodies[32][11]; // ID, position, velocity, xyzw

} StageInput;

typedef struct { uint32_t words, text; } StageOut;

// Scripted controls may only target enabled widgets on the committed frame.
static inline bool stage_control_ready(const float *words, StageOut out, uint32_t id) {
    for (size_t i = 0; i + 1 < out.words; i += 2 + (size_t)words[i+1])
        if (words[i] == OP_CONTROL && words[i+1] >= 18 && words[i+2] == id)
            return words[i+19] == 0;
    return false;
}

typedef uint64_t (*DeckSize)(void);
typedef void (*DeckInit)(void *state);
typedef void (*DeckFrame)(void *state, const StageInput *in, float *words, size_t nwords, uint8_t *text, size_t ntext,
                          StageOut *out);
