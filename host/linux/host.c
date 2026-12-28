// Native counterparts of host/native.blood. Gtk and WebGPU stay in renderer.so.
#include "host.h"
#include <dlfcn.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

static const Adapter *ui;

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
    if (!adapter || !init_views()) return 0;
    ui = adapter(views);
    return ui != NULL;
}

void platform_reset(unsigned which, const char *folder, const char *models) {
    ui->reset(which, folder, models);
}
StageMeasure platform_measure(const float *a, const uint8_t *text, size_t length) {
    (void)length;
    return ui->measure(a, text);
}
void platform_prepare(unsigned which) { (void)which; }

void sg_view_render(uint32_t which, uint32_t height) {
    if (views[which].out.words) ui->draw(which, height, NULL);
}
int32_t sg_view_png(uint32_t which, uint32_t height, const uint8_t *path, size_t n) {
    char *file = strndup((const char *)path, n);
    bool ok = views[which].out.words && ui->draw(which, height, file);
    free(file);
    return ok;
}

void sg_open(const uint8_t *title, size_t n, uint32_t presenter, uint32_t foreground) {
    char *name = strndup((const char *)title, n);
    ui->open(name, presenter, foreground);
    free(name);
}
int32_t sg_poll(void) {
    static bool presented;
    if (!ui->poll()) return 0;
    if (viewRun(LIVE)) {
        if (ui->draw(LIVE, 0, NULL)) presented = true;
        else {
            // A live edit can recover while the last good image stays up.
            // On startup, report the renderer failure instead of a blank window.
            if (!presented) exit(1);
            views[LIVE].failed = true;
        }
    }
    clearEdges(&views[LIVE].in);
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
    if (n > MAX_WORDS || tn > MAX_TEXT) return 0;
    View *v = &views[UI];
    memcpy(v->words, words, n * sizeof(float));
    memcpy(v->text, text, tn);
    v->out = (StageOut){n, tn};
    unsigned fresh = answerMeasures(&v->in, words, n, text, tn);
    if (fresh) return fresh;
    if (!plan_canvas(v)) return 0;
    if (height) v->in.w = 1728;
    if (height || ui->visible()) ui->draw(UI, height, NULL);
    clearEdges(&v->in);
    return 0;
}
