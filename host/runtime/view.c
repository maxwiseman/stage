#include "view.h"
#include "runtime.h"

typedef struct {
    StageModule *module;
    size_t bytes;
    char *path, *folder, *models;
} Deck;

View views[VIEW_COUNT];
static const StageRuntime *runtime;
static void *worlds;
static Deck *decks;
static size_t loaded;

static void reserve(View *v) {
    if (!v->words) v->words = malloc(MAX_WORDS * sizeof(float));
    if (!v->canvas) v->canvas = calloc(MAX_WORDS, sizeof(float));
    if (!v->text) v->text = malloc(MAX_TEXT);
    if (!v->words || !v->canvas || !v->text) abort();
}

bool init_views(void) {
    runtime = stage_runtime();
    if (!runtime || !(worlds = calloc(1, runtime->worlds_size))) return false;
    for (int i = 0; i < VIEW_COUNT; i++) {
        views[i].deck = -1;
        views[i].in = (StageInput){.w = 1920, .h = CANVAS_H, .scale = 1, .mode = i == VIEW_NEXT || i == VIEW_PROPOSAL};
    }
    reserve(&views[VIEW_UI]);
    return true;
}

void close_views(void) {
    for (int i = 0; i < VIEW_COUNT; i++) {
        free(views[i].state);
        free(views[i].words);
        free(views[i].canvas);
        free(views[i].text);
        views[i] = (View){0};
    }
    for (size_t i = 0; i < loaded; i++) {
        runtime->close(decks[i].module);
        free(decks[i].path);
        free(decks[i].folder);
        free(decks[i].models);
    }
    free(decks);
    decks = NULL;
    loaded = 0;
    free(worlds);
    worlds = NULL;
}

// A waiting proposal can be accepted hours later. Keep its path and index
// stable but only retain large Wasm heaps for the currently visible decks.
static void retire_unused(void) {
    for (size_t i = 0; i < loaded; i++) {
        if (!decks[i].module) continue;
        bool active = false;
        for (int j = 0; j < VIEW_COUNT; j++) active |= views[j].deck == (int)i;
        if (!active) {
            runtime->close(decks[i].module);
            decks[i].module = NULL;
        }
    }
}

int32_t sg_deck_load(const uint8_t *path, size_t n, const uint8_t *dir, size_t dn) {
    retire_unused();
    char *file = strndup((const char *)path, n);
    StageModule *module = runtime->open(file);
    if (!module) {
        fprintf(stderr, "stage: cannot load deck %s\n", file);
        free(file);
        return -1;
    }
    char *models = malloc(n + sizeof ".models");
    strcpy(models, file);
    strcat(models, ".models");
    Deck *list = realloc(decks, (loaded + 1) * sizeof *decks);
    if (!list) abort();
    decks = list;
    decks[loaded] = (Deck){module, runtime->size(module), file, strndup((const char *)dir, dn), models};
    return (int32_t)loaded++;
}

// 'keep' is the compatible field prefix, excluding any trailing C padding.
// This preserves defaults even if the new fields fit in the old allocation.
void sg_view_deck(uint32_t which, int32_t deck, uint32_t keep) {
    View *v = &views[which];
    size_t prior = v->deck < 0 ? 0 : decks[v->deck].bytes;
    Deck *d = deck < 0 ? NULL : &decks[deck];
    if (d && !d->module) {
        d->module = runtime->open(d->path);
        if (!d->module || runtime->size(d->module) != d->bytes) {
            runtime->close(d->module);
            d->module = NULL;
            fprintf(stderr, "stage: could not reopen deck %s\n", d->path);
            v->failed = true;
            return;
        }
    }
    if (!d || keep > prior || keep > d->bytes) keep = 0;
    if (which == VIEW_LIVE && !keep) {
        memset(worlds, 0, runtime->worlds_size);
        v->in.n_body = 0;
    }
    v->deck = deck;
    v->failed = v->rendered = false;
    v->in.n_measure = v->in.n_mesh = 0;
    v->out = (StageOut){0};
    if (d) {
        reserve(v);
        void *state = malloc(d->bytes);
        if (!state) abort();
        runtime->init(d->module, state);
        if (keep) memcpy(state, v->state, keep);
        free(v->state);
        v->state = state;
    }
    platform_reset(which, d ? d->folder : NULL, d ? d->models : NULL);
}

void sg_view_copy(uint32_t to, uint32_t from, uint32_t keep) {
    View *a = &views[to], *b = &views[from];
    if (a->deck < 0 || b->deck < 0) return;
    Deck *d = &decks[a->deck];
    if (a->deck == b->deck) keep = d->bytes;
    if (keep != d->bytes) runtime->init(d->module, a->state);
    if (keep && keep <= d->bytes && keep <= decks[b->deck].bytes) memcpy(a->state, b->state, keep);
    a->in.t = b->in.t;
}

static bool text_fits(const float *slice, size_t length) {
    return slice[0] >= 0 && slice[0] <= length && slice[1] >= 0 && slice[1] <= length - (size_t)slice[0];
}

int answerMeasures(StageInput *in, const float *words, size_t count, const uint8_t *text, size_t ntext) {
    int fresh = 0;
    for (size_t i = 0; i + 1 < count; i += 2 + (size_t)words[i + 1]) {
        if (words[i] != OP_MEASURE || words[i + 1] < 10) continue;
        const float *a = words + i + 2;
        if (!text_fits(a + 6, ntext) || !text_fits(a + 8, ntext)) continue;
        unsigned j = 0;
        while (j < in->n_measure && in->measure[j].id != a[0]) j++;
        if (j < in->n_measure) continue;
        if (in->n_measure == MAX_MEASURE) in->n_measure = 0;
        in->measure[in->n_measure++] = platform_measure(a, text, ntext);
        fresh++;
    }
    return fresh;
}

// The presenter draws with the same SDK, outside the deck module.
bool plan_canvas(View *v) {
    if (runtime->canvas(v->words, v->out.words, v->canvas, v->out.words) && !runtime->trap()) return true;
    v->out = (StageOut){0};
    return false;
}

bool viewRun(unsigned which) {
    View *v = &views[which];
    v->rendered = false;
    if (v->deck < 0) return false;
    platform_prepare(which);
    v->in.physics = which == VIEW_LIVE;
    v->in.attempt = 0;
    do {
        if (!runtime->pass(decks[v->deck].module, v->state, &v->in, v->words, v->text, &v->out, worlds, v->canvas)) {
            if (!v->failed) fprintf(stderr, "stage: slide trapped, keeping the last good frame\n");
            v->failed = true;
            v->out = (StageOut){0};
            return false;
        }
        if (v->out.retry) answerMeasures(&v->in, v->words, v->out.words, v->text, v->out.text);
    } while (v->out.retry);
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
    bool ok = viewRun(which);
    clearEdges(in);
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
    in->pressed |= 1;
    in->released |= 1;
}
int32_t sg_view_control(uint32_t which, uint32_t id, float value) {
    View *v = &views[which];
    if (!stage_control_ready(v->words, v->out, id)) return 0;
    control(&v->in, id, value);
    return 1;
}
int32_t sg_view_failed(uint32_t which) { return views[which].failed; }

size_t sg_view_meta(uint32_t which, float *nums, size_t nn, uint8_t *out, size_t cap) {
    View *v = &views[which];
    for (size_t i = 0; i + 1 < v->out.words; i += 2 + (size_t)v->words[i + 1]) {
        if (v->words[i] != OP_META || v->words[i + 1] < 11) continue;
        const float *a = v->words + i + 2;
        size_t at = 0;
        for (int k = 0; k < 3 && (size_t)k < nn; k++) nums[k] = a[k];
        for (int k = 0; k < 4; k++) {
            if (!text_fits(a + 3 + k * 2, v->out.text)) return 0;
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
    views[VIEW_LIVE].in.draft = views[VIEW_NEXT].in.draft = d;
}
