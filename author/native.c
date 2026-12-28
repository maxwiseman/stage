// Rehearsal and presentation load the same native runtime. The worker owns
// one independent simulation and supplies estimated metrics between passes.
#include "../host/runtime/runtime.h"
#include <signal.h>
#include <unistd.h>

static const StageRuntime *runtime;
static StageModule *module;
static void *worlds;
static const char *error;

static int32_t report(const char *message) {
    error = message;
    return -1;
}

uint64_t sa_error(uint8_t *dst, size_t n) {
    const char *message = error ? error : "Unknown deck error";
    size_t len = strlen(message);
    if (len > n) len = n;
    memcpy(dst, message, len);
    return len;
}

int32_t sa_load(void) {
    runtime = stage_runtime();
    if (!runtime) return report("Cannot load the Stage runtime");
    worlds = calloc(1, runtime->worlds_size);
    return worlds ? 0 : report("Could not allocate physics worlds");
}

void sa_close(void) {
    if (module) runtime->close(module);
    module = NULL;
    free(worlds);
    worlds = NULL;
}

int32_t sa_init(const uint8_t *deck, size_t length, uint8_t *state, size_t n) {
    memset(worlds, 0, runtime->worlds_size);
    if (module) runtime->close(module);
    char *name = strndup((const char *)deck, length);
    module = name ? runtime->open(name) : NULL;
    free(name);
    if (!module) return report("Could not open WebAssembly deck");
    if (n != runtime->size(module)) return report("Deck header and module do not match");
    runtime->init(module, state);
    return 0;
}

int32_t sa_frame(uint8_t *state, size_t n, StageInput *in,
                 float *words, size_t nw, uint8_t *text, size_t nt, StageOut *out) {
    if (n != runtime->size(module) || nw < MAX_WORDS || nt < MAX_TEXT) return report("Invalid frame buffers");
    return runtime->pass(module, state, in, words, text, out, worlds, NULL)
        ? 0 : report("WebAssembly slide trapped or emitted an invalid frame");
}

int32_t sa_plan(uint32_t w, uint32_t h, float quality, const float *scene, size_t n, float *out, size_t cap) {
    uint32_t count = runtime->plan(w, h, quality, 1, scene, n, out, cap);
    const char *message = runtime->trap();
    return message ? report(message) : (int32_t)count;
}

// A stuck frame must not block subsequent presenter suggestions.
void sa_timeout(uint32_t seconds) {
    signal(SIGALRM, SIG_DFL);
    alarm(seconds);
}
