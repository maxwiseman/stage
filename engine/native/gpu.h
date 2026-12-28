// Device-level adapter for the Blood planner. Call on the render thread.
// WebGPU handles returned by these functions are borrowed.
#pragma once
#include <stdbool.h>
#include <webgpu/wgpu.h>
#ifdef __cplusplus
extern "C" {
#endif
typedef struct StageGPU StageGPU;
StageGPU *stage_gpu_create(const char *wgsl);
bool stage_gpu_load(StageGPU *, const void *data, size_t size);
void stage_gpu_free(StageGPU *);
float stage_gpu_fixed_scale(unsigned width, unsigned height, float quality);
void stage_gpu_budget(StageGPU *, float load, unsigned pixels, float cost, float *quality, float *scale);
// Hosts can create surfaces and query capabilities on this same instance.
WGPUInstance stage_gpu_instance(StageGPU *);
WGPUAdapter stage_gpu_adapter(StageGPU *);
WGPUDevice stage_gpu_device(StageGPU *);
WGPUQueue stage_gpu_queue(StageGPU *);
// Copy a final BGRA8 frame to a CPU compositor (Cairo or Win2D).
bool stage_gpu_readback(StageGPU *, WGPUTexture, unsigned w, unsigned h, uint8_t *out, size_t length);
// Diagnostic pass for the standalone GPU contract check.
WGPUTexture stage_gpu_probe(StageGPU *, unsigned w, unsigned h, float value);

// One resource cache per deck instance. No platform UI types in this API.
typedef struct StageScene StageScene;
typedef bool (*StageDecode)(StageScene *, int32_t key, const void *, size_t, unsigned flags);
StageScene *stage_scene_create(StageGPU *, const void *pack, size_t bytes, StageDecode);
void stage_scene_free(StageScene *);
// Vertices are XYZ + normal (6 floats). Already uploaded keys are cheap.
bool stage_scene_mesh(StageScene *, int32_t key, const float *, size_t vertices, const uint32_t *, size_t indices);
// Straight RGBA8, tightly packed: sRGB color, or plain numbers when `flags` has
// bit 5 (32) set for normal, roughness and metal maps. Bits 0-4 are the filter
// and wrap modes, and bit 6 (64) asks for a mip chain. Decoders pass the flags
// on unchanged and must not apply a color profile to numbers. Passing NULL
// returns a renderable BGRA8 sRGB texture for a host to draw into on the
// device's queue.
WGPUTexture stage_scene_image(StageScene *, int32_t key, unsigned w, unsigned h, const void *pixels, unsigned flags);
// Upload each solid label on use, with a distinct key <= -1000000.
// Provide one such key per TEXT3 command, or zero for an empty label.
WGPUTexture stage_scene_draw(StageScene *, unsigned slot, unsigned w, unsigned h,
    float quality, float density, const float *words, size_t count, const uint8_t *text, size_t bytes, const float *glyphs, size_t labels);
// Accumulate several temporal samples at one pose for an offscreen picture.
WGPUTexture stage_scene_samples(StageScene *, unsigned slot, unsigned w, unsigned h,
    float quality, float density, const float *words, size_t count, const uint8_t *text, size_t bytes,
    const float *glyphs, size_t labels, unsigned samples);
#ifdef __cplusplus
}
#endif
