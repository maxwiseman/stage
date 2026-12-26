#pragma once
#include "host.h"
#include "gpu.h"
#include <cairo.h>
#include <glib.h>
#include <math.h>
#include <pango/pangocairo.h>

typedef struct {
    GBytes *commands, *text;
    unsigned w, h, count;
    float quality, density;
} History;

typedef struct {
    View *view;
    unsigned id, camera, samples;
    const char *folder, *models;
    StageScene *scene;
    WGPUBuffer readback;
    GHashTable *layers, *images, *labels, *panels;
    History history;
    cairo_surface_t *picture, *still;
    double scale;
    bool window, automatic, held;
} Canvas;

extern Canvas canvases[VIEWS];
static inline double fade(double *alpha, double dt, bool shown) {
    double t = *alpha = CLAMP(*alpha + dt / (shown ? .28 : -.18), 0, 1);
    return t * t * (3 - 2 * t);
}
static inline char *words(const Canvas *c, const float *pair) {
    size_t at = (size_t)pair[0], n = (size_t)pair[1];
    return at + n <= c->view->out.text ? g_strndup((const char *)c->view->text + at, n) : g_strdup("");
}
static inline cairo_surface_t *layer(Canvas *c, uint32_t id) {
    return g_hash_table_lookup(c->layers, GUINT_TO_POINTER(id));
}

bool mesh(Canvas *, const float *a, size_t n);
unsigned repeats(Canvas *, const float *words, size_t n, unsigned w, unsigned h, float quality, float density);
cairo_surface_t *scene(Canvas *, const float *a, size_t n);
void scene_load(const Canvas *, int64_t micros);
int32_t letter_mesh(Canvas *, const float *a);
void free_letter_mesh(gpointer);
PangoLayout *layout(const char *text, const char *face, double size, double weight, double width, double tracking);
cairo_surface_t *effect(Canvas *, const float *a);
typedef struct { bool dark, bare; } ControlTone;
ControlTone control_tone(Canvas *, const float *a, int prior);
char *caption(Canvas *, const float *a);
void open_windows(const char *title, bool presenter, bool foreground);
bool poll_windows(void);
bool visible(void);
unsigned presenter_keys(bool pending);
unsigned window_id(unsigned view);
void present_frame(Canvas *);
