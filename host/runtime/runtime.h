// Native playback and rehearsal use the same module loader, frame transaction
// and native solver. Load only when needed so building a deck needs no GUI.
#pragma once
#include "../native/stage.h"
#include <dlfcn.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

typedef struct StageModule StageModule;
typedef struct {
    StageModule *(*open)(const char *path);
    void (*close)(StageModule *);
    size_t (*size)(StageModule *);
    void (*init)(StageModule *, void *state);
    // One pass. A retry never writes state or steps physics.
    bool (*pass)(StageModule *, void *state, StageInput *, float *, uint8_t *, StageOut *, void *worlds, float *canvas);
    size_t worlds_size;
    uint32_t (*plan)(uint32_t, uint32_t, float, float, const float *, size_t, float *, size_t);
    const char *(*trap)(void);
    uint32_t (*canvas)(const float *, size_t, float *, size_t);
} StageRuntime;

static inline const StageRuntime *stage_runtime(void) {
    static const StageRuntime *api;
    if (api) return api;
    const char *dir = getenv("STAGE_GPU_DIR");
    if (!dir) return NULL;
#ifdef __APPLE__
    const char *file = "/stage-runtime.dylib";
#else
    const char *file = "/stage-runtime.so";
#endif
    char path[strlen(dir) + strlen(file) + 1];
    strcpy(path, dir);
    strcat(path, file);
    void *lib = dlopen(path, RTLD_NOW | RTLD_LOCAL);
    const StageRuntime *(*load)(void) = lib ? dlsym(lib, "stage_runtime_api") : NULL;
    if (!load) {
        fprintf(stderr, "stage: cannot load %s: %s\n", path, dlerror());
        if (lib) dlclose(lib);
        return NULL;
    }
    return api = load();
}
