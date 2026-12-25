// Boundary between the POSIX command host and its load-on-demand GTK/Cairo adapter.
// ./stage check, the socket clients and Blood's tests need no display libraries.
#pragma once
#include "../native/stage.h"

enum { LIVE, NEXT, PROPOSAL, UI, VIEWS };
enum { WORDS = 6 << 20, TEXT = 1 << 20 };

typedef struct {
    StageInput in;
    StageOut out;
    float *words;
    uint8_t *text;
    int deck;
    void *state, *saved;
    bool failed;
} View;

static inline void control(StageInput *in, uint32_t id, float value) {
    unsigned i = 0;
    while (i < in->n_ctl && in->ctl[i].id != id) i++;
    if (i == MAX_CTL) return;
    if (i == in->n_ctl) in->n_ctl++;
    in->ctl[i] = (StageCtl){id, value, 1};
}

typedef struct {
    void (*reset)(unsigned view, const char *folder, const char *models);
    StageMeasure (*measure)(const float *args, const uint8_t *text);
    // A zero height draws directly into a window. Only PNGs accumulate still samples.
    bool (*draw)(unsigned view, unsigned height, const char *png);
    void (*open)(const char *title, bool presenter, bool foreground);
    bool (*poll)(void);
    bool (*visible)(void);
    unsigned (*keys)(bool pending);
    unsigned (*window)(unsigned view);
} Adapter;
const Adapter *stage_linux(View *views);
