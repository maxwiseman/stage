// Stage's AppKit compositor uses the very same queue as the renderer. There
// is no CPU readback, drawable copy, or Metal implementation of any shader.
#include "gpu.h"

#ifdef __APPLE__
void *stage_metal_open(const char *source, const void *pack, size_t length, void **queue) {
    StageGPU *gpu = stage_gpu_create(source);
    if (!gpu) return NULL;
    *queue = wgpuQueueGetNativeMetalCommandQueue(stage_gpu_queue(gpu));
    if (!*queue || !stage_gpu_load(gpu, pack, length)) {
        stage_gpu_free(gpu);
        return NULL;
    }
    return gpu;
}

void *stage_metal_draw(void *gpu, uint32_t slot, uint32_t kind, uint32_t w, uint32_t h,
                       const float *params, uint32_t n) {
    WGPUTexture t = stage_gpu_render(gpu, slot, kind, w, h, params, n);
    return t ? wgpuTextureGetNativeMetalTexture(t) : NULL;
}
#endif
