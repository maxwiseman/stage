// Native counterparts of host/native.blood. Gtk and WebGPU stay in renderer.so.
#include "host.h"
#include <dlfcn.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

typedef struct {
    DeckInit init;
    DeckFrame frame;
    int32_t (*trapped)(void);
    const char *(*message)(void);
    size_t size;
    char *folder, *models;
} Deck;

static Deck decks[256];
static unsigned loaded;
static View views[VIEWS];
static const Adapter *ui;
static void *worlds;
static uint32_t (*simulate)(void *, float, const float *, size_t, float *, size_t);

static void reserve(View *v) {
    if (!v->words) v->words = malloc(WORDS * sizeof(float));
    if (!v->text) v->text = malloc(TEXT);
    if (!v->words || !v->text) abort();
}

int32_t sg_init(void) {
    const char *dir = getenv("STAGE_GPU_DIR");
    if (!dir) return 0;
    char path[strlen(dir) + 20];
    sprintf(path, "%s/renderer.so", dir);
    void *lib = dlopen(path, RTLD_NOW | RTLD_LOCAL);
    if (!lib) {
        fprintf(stderr, "stage: %s\n", dlerror());
        return 0;
    }
    const Adapter *(*adapter)(View *) = dlsym(lib, "stage_linux");
    uint32_t (*size)(void) = dlsym(lib, "stage_worlds_size");
    simulate = dlsym(lib, "stage_simulate");
    if (!adapter || !size || !simulate || !(worlds = calloc(1, size()))) return 0;
    for (int i = 0; i < VIEWS; i++) {
        views[i].deck = -1;
        views[i].in = (StageInput){.w = 1920, .h = CANVAS_H, .scale = 1, .mode = i == NEXT || i == PROPOSAL};
    }
    reserve(&views[UI]);
    ui = adapter(views);
    return ui != NULL;
}

int32_t sg_deck_load(const uint8_t *path, size_t n, const uint8_t *dir, size_t dn) {
    char *file = malloc(n + sizeof ".models");
    memcpy(file, path, n);
    file[n] = 0;
    void *lib = dlopen(file, RTLD_NOW | RTLD_LOCAL);
    if (!lib) {
        fprintf(stderr, "stage: %s\n", dlerror());
        free(file);
        return -1;
    }
    DeckSize size = dlsym(lib, "deck_size");
    Deck d = {.init = dlsym(lib, "deck_init"), .frame = dlsym(lib, "deck_frame"),
              .trapped = dlsym(lib, "blood_cdylib_last_trap"), .message = dlsym(lib, "blood_last_trap_msg")};
    if (!size || !d.init || !d.frame || loaded >= sizeof decks / sizeof *decks) {
        fprintf(stderr, "stage: cannot load deck %s\n", file);
        dlclose(lib);
        free(file);
        return -1;
    }
    d.size = size();
    d.folder = strndup((const char *)dir, dn);
    d.models = strcat(file, ".models");
    decks[loaded] = d;
    return loaded++;
}

void sg_view_deck(uint32_t which, int32_t deck, uint32_t keep) {
    View *v = &views[which];
    if (which == LIVE && (!keep || deck < 0))
        v->in.n_body = simulate(worlds, 0, NULL, 0, v->in.bodies[0], 32 * 11);
    size_t prior = v->deck < 0 ? 0 : decks[v->deck].size;
    v->deck = deck;
    v->in.n_measure = v->in.n_mesh = v->out.words = v->out.text = 0;
    if (deck < 0) {
        ui->reset(which, NULL, NULL);
        return;
    }
    Deck *d = &decks[deck];
    if (!keep || prior != d->size) {
        reserve(v);
        void *state = calloc(1, d->size);
        d->init(state);
        if (keep && prior && prior < d->size) memcpy(state, v->state, prior);
        free(v->state);
        v->state = state;
        free(v->saved);
        v->saved = malloc(d->size);
    }
    ui->reset(which, d->folder, d->models);
}

void sg_view_copy(uint32_t to, uint32_t from, uint32_t same) {
    View *a = &views[to], *b = &views[from];
    if (a->deck < 0 || b->deck < 0) return;
    decks[a->deck].init(a->state);
    size_t n = decks[b->deck].size;
    if (same && n <= decks[a->deck].size) memcpy(a->state, b->state, n);
    a->in.t = b->in.t;
}

static unsigned measure(View *v) {
    StageInput *in = &v->in;
    unsigned fresh = 0;
    for (size_t i = 0; i + 1 < v->out.words; i += 2 + (size_t)v->words[i + 1]) {
        if (v->words[i] != OP_MEASURE) continue;
        const float *a = v->words + i + 2;
        unsigned j = 0;
        while (j < in->n_measure && in->measure[j].id != (uint32_t)a[0]) j++;
        if (j < in->n_measure) continue;
        if (in->n_measure == MAX_MEASURE) in->n_measure = 0;
        in->measure[in->n_measure++] = ui->measure(a, v->text);
        fresh++;
    }
    return fresh;
}

static void consume(StageInput *in) {
    in->pressed = in->released = in->hits = in->letter_hits = in->go = in->n_ctl = 0;
    in->wheel = 0;
}

// Retry text layout from the same state. Only the committed frame steps physics.
static bool run(unsigned which) {
    View *v = &views[which];
    if (v->deck < 0) return false;
    Deck *d = &decks[v->deck];
    v->in.physics = which == LIVE;
    memcpy(v->saved, v->state, d->size);
    for (int pass = 0; pass < 4; pass++) {
        if (pass) memcpy(v->state, v->saved, d->size);
        v->out = (StageOut){0};
        d->frame(v->state, &v->in, v->words, WORDS, v->text, TEXT, &v->out);
        if ((d->trapped && d->trapped()) || !v->out.words || v->out.words > WORDS || v->out.text > TEXT) {
            memcpy(v->state, v->saved, d->size);
            if (!v->failed) fprintf(stderr, "stage: slide trapped: %s\n", d->message ? d->message() : "invalid frame");
            v->out = (StageOut){0};
            v->failed = true;
            return false;
        }
        if (!measure(v)) break;
    }
    if (v->in.physics) v->in.n_body = simulate(worlds, v->in.dt, v->words, v->out.words, v->in.bodies[0], 32 * 11);
    v->failed = false;
    return true;
}

int32_t sg_view_step(uint32_t which, float dt, float aspect, uint32_t keys, uint32_t letters) {
    StageInput *in = &views[which].in;
    in->t += dt;
    in->dt = dt;
    in->w = CANVAS_H * aspect;
    in->hits |= keys & ~in->keys;
    in->letter_hits |= letters & ~in->letters;
    in->keys = keys;
    in->letters = letters;
    bool ok = run(which);
    consume(in);
    return ok;
}
void sg_view_send(uint32_t which, uint32_t go, uint32_t hits, uint32_t letter_hits) {
    views[which].in.go = go;
    views[which].in.hits |= hits;
    views[which].in.letter_hits |= letter_hits;
}
void sg_view_click(uint32_t which, float x, float y) {
    StageInput *in = &views[which].in;
    in->px = x;
    in->py = y;
    in->pressed = in->released = 1;
}
int32_t sg_view_control(uint32_t which, uint32_t id, float value) {
    View *v = &views[which];
    if (!stage_control_ready(v->words, v->out, id)) return 0;
    control(&v->in, id, value);
    return 1;
}
int32_t sg_view_failed(uint32_t which) { return views[which].failed; }
void sg_view_render(uint32_t which, uint32_t height) {
    if (views[which].out.words) ui->draw(which, height, NULL);
}
int32_t sg_view_png(uint32_t which, uint32_t height, const uint8_t *path, size_t n) {
    char *file = strndup((const char *)path, n);
    bool ok = views[which].out.words && ui->draw(which, height, file);
    free(file);
    return ok;
}

size_t sg_view_meta(uint32_t which, float *nums, size_t nn, uint8_t *out, size_t cap) {
    View *v = &views[which];
    for (size_t i = 0; i + 1 < v->out.words; i += 2 + (size_t)v->words[i + 1]) {
        if (v->words[i] != OP_META) continue;
        const float *a = v->words + i + 2;
        size_t at = 0;
        for (int k = 0; k < 3 && (size_t)k < nn; k++) nums[k] = a[k];
        for (int k = 0; k < 4; k++) {
            size_t n = a[4 + k * 2];
            if (at + n > cap) n = 0;
            memcpy(out + at, v->text + (size_t)a[3 + k * 2], n);
            at += n;
            if (3 + (size_t)k < nn) nums[3 + k] = n;
        }
        return at;
    }
    return 0;
}
void sg_draft(uint32_t on, uint32_t after, uint32_t done, float progress, float left, const uint8_t *text, size_t n) {
    StageDraft d = {.on = on, .after = after, .done = done, .progress = progress, .left = left};
    size_t fit = n < sizeof d.text ? n : sizeof d.text;
    while (fit && fit < n && (text[fit] & 0xc0) == 0x80) fit--;
    memcpy(d.text, text, fit);
    d.bytes = fit;
    views[LIVE].in.draft = views[NEXT].in.draft = d;
}

void sg_open(const uint8_t *title, size_t n, uint32_t presenter, uint32_t foreground) {
    char *name = strndup((const char *)title, n);
    ui->open(name, presenter, foreground);
    free(name);
}
int32_t sg_poll(void) {
    static bool presented;
    if (!ui->poll()) return 0;
    if (run(LIVE)) {
        if (ui->draw(LIVE, 0, NULL)) presented = true;
        else {
            // A live edit can recover while the last good image stays up.
            // On startup, report the renderer failure instead of a blank window.
            if (!presented) exit(1);
            views[LIVE].failed = true;
        }
    }
    consume(&views[LIVE].in);
    return 1;
}
uint32_t sg_window_id(uint32_t which) { return ui->window(which); }
uint32_t sg_ui_visible(void) { return ui->visible(); }
uint32_t sg_ui_keys(uint32_t pending) { return ui->keys(pending); }
void sg_ui_input(StageInput *in) {
    views[UI].in.t = views[LIVE].in.t;
    views[UI].in.dt = views[LIVE].in.dt;
    *in = views[UI].in;
}
int32_t sg_ui_commit(const float *words, size_t n, const uint8_t *text, size_t tn, uint32_t height) {
    if (n > WORDS || tn > TEXT) return 0;
    View *v = &views[UI];
    memcpy(v->words, words, n * sizeof(float));
    memcpy(v->text, text, tn);
    v->out = (StageOut){n, tn};
    unsigned fresh = measure(v);
    if (fresh) return fresh;
    if (height) v->in.w = 1728;
    if (height || ui->visible()) ui->draw(UI, height, NULL);
    consume(&v->in);
    return 0;
}
