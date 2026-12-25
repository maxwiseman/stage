// Stage's AppKit compositor uses the very same queue as the renderer. There
// is no CPU readback, drawable copy, or Metal implementation of any shader.
#include "gpu.h"

#ifdef __APPLE__
void *stage_metal_open(const char *source, const void *pack, size_t length, void **queue) {
    StageGPU *gpu = stage_gpu_create(source);
    if (!gpu) return NULL;
    *queue = wgpuQueueGetNativeMetalCommandQueue(stage_gpu_queue(gpu));
    if (!*queue || (length && !stage_gpu_load(gpu, pack, length))) {
        stage_gpu_free(gpu);
        return NULL;
    }
    return gpu;
}

void *stage_metal_texture(WGPUTexture texture) {
    return texture ? wgpuTextureGetNativeMetalTexture(texture) : NULL;
}
#endif
