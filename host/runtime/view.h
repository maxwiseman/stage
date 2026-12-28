// Desktop playback shared by AppKit and GTK. Window adapters own resources
// and font metrics. Only the live view owns a physics timeline.
#pragma once
#include "../native/stage.h"

enum { VIEW_LIVE, VIEW_NEXT, VIEW_PROPOSAL, VIEW_UI, VIEW_COUNT };
typedef struct {
    StageInput in;
    StageOut out;
    float *words, *canvas;
    uint8_t *text;
    int deck;
    void *state;
    bool failed, rendered;
} View;
extern View views[VIEW_COUNT];

bool init_views(void);
void close_views(void);
bool viewRun(unsigned which);
bool plan_canvas(View *view);
int answerMeasures(StageInput *, const float *, size_t, const uint8_t *, size_t);

void platform_reset(unsigned which, const char *folder, const char *models);
void platform_prepare(unsigned which);
StageMeasure platform_measure(const float *args, const uint8_t *text, size_t length);

static inline StageCtl *controlEvent(StageInput *in, uint32_t id) {
    for (uint32_t i = 0; i < in->n_ctl; i++)
        if (in->ctl[i].id == id) return &in->ctl[i];
    return NULL;
}

static inline void control(StageInput *in, uint32_t id, float value) {
    StageCtl *event = controlEvent(in, id);
    if (!event) {
        if (in->n_ctl >= MAX_CTL) return;
        event = &in->ctl[in->n_ctl++];
    }
    *event = (StageCtl){id, value, 1};
}

static inline void clearEdges(StageInput *in) {
    in->pressed = in->released = in->hits = in->letter_hits = in->go = in->n_ctl = 0;
    in->wheel = 0;
}
