// Boundary between the POSIX command host and its load-on-demand GTK/Cairo adapter.
// ./stage check, the socket clients and Blood's tests need no display libraries.
#pragma once
#include "../runtime/view.h"

enum { LIVE = VIEW_LIVE, NEXT = VIEW_NEXT, PROPOSAL = VIEW_PROPOSAL, UI = VIEW_UI, VIEWS = VIEW_COUNT };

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
