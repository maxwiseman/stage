// Device-level adapter for the Blood planner. Call on the render thread.
// Textures and queues returned by these functions are borrowed.
#pragma once
#include <stdbool.h>
#include <webgpu/wgpu.h>
typedef struct StageGPU StageGPU;
StageGPU *stage_gpu_create(const char *wgsl);
bool stage_gpu_load(StageGPU *, const void *data, size_t size);
void stage_gpu_free(StageGPU *);
bool stage_gpu_prepare(StageGPU *, unsigned w, unsigned h);
float stage_gpu_fixed_scale(unsigned width, unsigned height, float quality);
void stage_gpu_budget(StageGPU *, float load, unsigned pixels, float cost, float *quality, float *scale);
WGPUQueue stage_gpu_queue(StageGPU *);
WGPUTexture stage_gpu_render(StageGPU *, unsigned slot, unsigned kind, unsigned w,
                             unsigned h, const float *args, unsigned count);
