// Keep scheduling, dimensions and scene algorithms in the Blood engine.
// This adapter only manages WebGPU objects for the resulting pass list.
#include "gpu.h"
#include "engine.h"
#include <stdatomic.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#ifdef _WIN32
#define WIN32_LEAN_AND_MEAN
#define NOMINMAX
#include <windows.h>
#else
#include <time.h>
#endif
#include <zlib.h>

enum { SLOTS = 110, PASSES = 90, VIEWS = 128, UNIFORMS = 64, OUTPUT = 3, BEFORE = 60, AFTER = 61, SCENE_WORDS = 68 };
typedef struct {
    WGPUTexture texture;
    WGPUTextureView view;
    WGPUTextureFormat format;
    unsigned width, height;
} Image;

typedef struct {
    WGPUBindGroup group;
    uint64_t epoch;
    WGPUTextureView destination;
} Binding;

typedef struct {
    WGPUComputePipeline compute;
    WGPURenderPipeline draw;
    WGPUBindGroupLayout layout;
    Binding bindings[2]; // The two orientations of the temporal history.
} Pipeline;

// Accumulated light for one view, and the uniforms that placed it there.
typedef struct {
    Image image[2];
    float last[UNIFORMS];
    unsigned current;
    double drawn;
} History;

typedef struct {
    float *words;
    size_t capacity;
    uint64_t assets;
} ShadowCache;

struct StageGPU {
    WGPUInstance instance;
    WGPUAdapter adapter;
    WGPUDevice device;
    WGPUQueue queue;
    WGPUShaderModule shader;
    WGPUBuffer uniform;
    WGPUBuffer readback;
    WGPUSampler sampler, repeat, ground, comparison;
    WGPUSampler filters[9];
    WGPUBuffer storage[SLOTS];
    uint32_t index_count[SLOTS];
    Pipeline pipes[PASSES];
    WGPURenderPipeline shrink[2]; // Mip levels of sRGB color and linear data
    // A small preview should never evict the audience's full-size targets.
    // Only two scratch sets, regardless of how many views have been seen.
    Image assets[SLOTS], full[SLOTS], small[SLOTS], *images, outputs[VIEWS];
    ShadowCache shadows[2];
    uint64_t scene_revision;
    bool cache_shadows, shadow_stats;
    History history[VIEWS];
    stage_engine_Budget budget;
    uint64_t epoch;
    StageScene *scene;
    size_t scene_size;
    atomic_bool failed;
};

static WGPUStringView string(const char *s) { return (WGPUStringView){s, WGPU_STRLEN}; }
static void message(const char *where, WGPUStringView info) {
    fprintf(stderr, "stage: %s: %.*s\n", where, (int)info.length, info.data ? info.data : "");
}
static void adapter_ready(WGPURequestAdapterStatus status, WGPUAdapter a, WGPUStringView info, void *user, void *unused) {
    if (status == WGPURequestAdapterStatus_Success) ((StageGPU *)user)->adapter = a;
    else message("GPU adapter", info);
}
static void device_ready(WGPURequestDeviceStatus status, WGPUDevice d, WGPUStringView info, void *user, void *unused) {
    if (status == WGPURequestDeviceStatus_Success) ((StageGPU *)user)->device = d;
    else message("GPU device", info);
}
static void gpu_error(WGPUDevice const *d, WGPUErrorType type, WGPUStringView info, void *user, void *unused) {
    message("GPU error", info);
    ((StageGPU *)user)->failed = true;
}
static void device_lost(WGPUDevice const *d, WGPUDeviceLostReason reason, WGPUStringView info, void *user, void *unused) {
    if (reason != WGPUDeviceLostReason_Destroyed) {
        message("GPU lost", info);
        ((StageGPU *)user)->failed = true;
    }
}

static void drop_image(Image *i) {
    if (i->view) wgpuTextureViewRelease(i->view);
    if (i->texture) wgpuTextureRelease(i->texture);
    *i = (Image){0};
}

void stage_gpu_free(StageGPU *g) {
    if (!g) return;
    if (g->device) wgpuDevicePoll(g->device, true, NULL);
    for (int i = 0; i < 2; i++) free(g->shadows[i].words);
    for (int i = 0; i < SLOTS; i++) {
        drop_image(&g->assets[i]);
        drop_image(&g->full[i]);
        drop_image(&g->small[i]);
        if (g->storage[i]) wgpuBufferRelease(g->storage[i]);
    }
    for (int i = 0; i < VIEWS; i++) {
        drop_image(&g->outputs[i]);
        drop_image(&g->history[i].image[0]);
        drop_image(&g->history[i].image[1]);
    }
    for (int i = 0; i < PASSES; i++) {
        Pipeline *p = &g->pipes[i];
        for (int j=0; j<2; j++)
            if (p->bindings[j].group) wgpuBindGroupRelease(p->bindings[j].group);
        if (p->layout) wgpuBindGroupLayoutRelease(p->layout);
        if (p->compute) wgpuComputePipelineRelease(p->compute);
        if (p->draw) wgpuRenderPipelineRelease(p->draw);
    }
    for (int i = 0; i < 2; i++) if (g->shrink[i]) wgpuRenderPipelineRelease(g->shrink[i]);
    if (g->uniform) wgpuBufferRelease(g->uniform);
    if (g->readback) wgpuBufferRelease(g->readback);
    if (g->sampler) wgpuSamplerRelease(g->sampler);
    if (g->repeat) wgpuSamplerRelease(g->repeat);
    for (unsigned i=2; i<=8; i*=2)
        if (g->filters[i]) wgpuSamplerRelease(g->filters[i]);
    if (g->comparison) wgpuSamplerRelease(g->comparison);
    if (g->shader) wgpuShaderModuleRelease(g->shader);
    if (g->queue) wgpuQueueRelease(g->queue);
    if (g->device) wgpuDeviceRelease(g->device);
    if (g->adapter) wgpuAdapterRelease(g->adapter);
    if (g->instance) wgpuInstanceRelease(g->instance);
    free(g);
}

StageGPU *stage_gpu_create(const char *wgsl) {
    StageGPU *g = calloc(1, sizeof *g);
    if (!g) return NULL;
    const char *cache = getenv("STAGE_SHADOW_CACHE");
    g->cache_shadows = !cache || strcmp(cache, "0");
    g->shadow_stats = getenv("STAGE_SHADOW_STATS") != NULL;
#ifdef __linux__
    // The scene shaders load depth textures. wgpu's GLES backend cannot
    // translate that operation. Keep EGL for the separate 2D shader adapter.
    WGPUInstanceExtras extras = {.chain.sType = (WGPUSType)WGPUSType_InstanceExtras,
                                 .backends = WGPUInstanceBackend_Vulkan};
    WGPUInstanceDescriptor instance = WGPU_INSTANCE_DESCRIPTOR_INIT;
    instance.nextInChain = &extras.chain;
    g->instance = wgpuCreateInstance(&instance);
#else
    g->instance = wgpuCreateInstance(NULL);
#endif
    if (!g->instance) goto fail;
    WGPURequestAdapterOptions opts = WGPU_REQUEST_ADAPTER_OPTIONS_INIT;
    opts.powerPreference = WGPUPowerPreference_HighPerformance;
#ifdef __APPLE__
    opts.backendType = WGPUBackendType_Metal;
#endif
    // wgpu-native resolves adapter and device requests synchronously.
    wgpuInstanceRequestAdapter(g->instance, &opts, (WGPURequestAdapterCallbackInfo){
        .mode=WGPUCallbackMode_AllowSpontaneous, .callback=adapter_ready, .userdata1=g});
    if (!g->adapter) goto fail;
    WGPUAdapterInfo info = WGPU_ADAPTER_INFO_INIT;
    if (wgpuAdapterGetInfo(g->adapter, &info) != WGPUStatus_Success) goto fail;
    message("GPU adapter", info.device);
    bool cpu = info.adapterType == WGPUAdapterType_CPU;
    wgpuAdapterInfoFreeMembers(info);
#ifdef __linux__
    // A Linux shot can run on a headless builder with Mesa's Vulkan ICD.
    if (cpu) fprintf(stderr, "stage: using software WebGPU, rendering may be slow\n");
#else
    if (cpu) goto fail;
#endif
    WGPUDeviceDescriptor desc = WGPU_DEVICE_DESCRIPTOR_INIT;
    desc.uncapturedErrorCallbackInfo.callback = gpu_error;
    desc.uncapturedErrorCallbackInfo.userdata1 = g;
    desc.deviceLostCallbackInfo = (WGPUDeviceLostCallbackInfo){
        .mode=WGPUCallbackMode_AllowSpontaneous, .callback=device_lost, .userdata1=g};
    wgpuAdapterRequestDevice(g->adapter, &desc, (WGPURequestDeviceCallbackInfo){
        .mode=WGPUCallbackMode_AllowSpontaneous, .callback=device_ready, .userdata1=g});
    if (!g->device) goto fail;
    g->queue = wgpuDeviceGetQueue(g->device);
    WGPUShaderSourceWGSL source = WGPU_SHADER_SOURCE_WGSL_INIT;
    source.code = string(wgsl);
    WGPUShaderModuleDescriptor module = WGPU_SHADER_MODULE_DESCRIPTOR_INIT;
    module.nextInChain = &source.chain;
    g->shader = wgpuDeviceCreateShaderModule(g->device, &module);
    if (g->failed || !g->shader) goto fail;
    WGPUBufferDescriptor buf = WGPU_BUFFER_DESCRIPTOR_INIT;
    buf.usage = WGPUBufferUsage_Uniform | WGPUBufferUsage_CopyDst;
    buf.size = 2 * UNIFORMS * sizeof(float);
    g->uniform = wgpuDeviceCreateBuffer(g->device, &buf);
    WGPUSamplerDescriptor smp = WGPU_SAMPLER_DESCRIPTOR_INIT;
    smp.magFilter = smp.minFilter = WGPUFilterMode_Linear;
    smp.mipmapFilter = WGPUMipmapFilterMode_Linear;
    g->sampler = wgpuDeviceCreateSampler(g->device, &smp);
    smp.addressModeU = smp.addressModeV = WGPUAddressMode_Repeat;
    g->repeat = wgpuDeviceCreateSampler(g->device, &smp);
    for (unsigned i=2; i<=8; i*=2) {
        smp.maxAnisotropy = i;
        g->filters[i] = wgpuDeviceCreateSampler(g->device, &smp);
    }
    smp.maxAnisotropy = 1;
    smp.addressModeU = smp.addressModeV = WGPUAddressMode_ClampToEdge;
    smp.compare = WGPUCompareFunction_LessEqual;
    g->comparison = wgpuDeviceCreateSampler(g->device, &smp);
    if (!g->failed) return g;
fail:
    stage_gpu_free(g);
    return NULL;
}

WGPUInstance stage_gpu_instance(StageGPU *g) { return g->instance; }
WGPUAdapter stage_gpu_adapter(StageGPU *g) { return g->adapter; }
WGPUDevice stage_gpu_device(StageGPU *g) { return g->device; }
WGPUQueue stage_gpu_queue(StageGPU *g) { return g->queue; }

float stage_gpu_fixed_scale(unsigned width, unsigned height, float quality) {
    return stage_fixed_scale(width, height, quality);
}

void stage_gpu_budget(StageGPU *g, float load, unsigned pixels, float cost, float *quality, float *scale) {
    stage_budget(&g->budget, load, pixels, cost);
    *quality = g->budget.quality;
    *scale = g->budget.scale;
}

static bool target(StageGPU *g, Image *i, unsigned format, unsigned w, unsigned h) {
    static const WGPUTextureFormat formats[] = { WGPUTextureFormat_Undefined,
        WGPUTextureFormat_BGRA8Unorm, WGPUTextureFormat_RGBA16Float, WGPUTextureFormat_Depth32Float, WGPUTextureFormat_R8Unorm };
    if (!format || format > 4 || !w || !h) return false;
    if (i->width == w && i->height == h && i->format == formats[format]) return true;
    drop_image(i);
    g->epoch++;
    i->width = w;
    i->height = h;
    i->format = formats[format];
    WGPUTextureDescriptor desc = WGPU_TEXTURE_DESCRIPTOR_INIT;
    desc.size = (WGPUExtent3D){w, h, 1};
    desc.format = i->format;
    desc.usage = WGPUTextureUsage_RenderAttachment | WGPUTextureUsage_TextureBinding;
    if (format == 2) desc.usage |= WGPUTextureUsage_StorageBinding;
    if (format == 1) desc.usage |= WGPUTextureUsage_CopySrc;
    i->texture = wgpuDeviceCreateTexture(g->device, &desc);
    if (!i->texture || g->failed) return false;
    i->view = wgpuTextureCreateView(i->texture, NULL);
    return i->view && !g->failed;
}
static bool pipeline(StageGPU *g, unsigned id, bool compute, Image *color, bool depth, bool translucent, bool motion) {
    Pipeline *p = &g->pipes[id];
    if (p->layout) return compute ? p->compute != NULL : p->draw != NULL;
    char vs[16], fs[16];
    snprintf(vs, sizeof vs, "%ss%u", compute ? "c" : "v", id);
    snprintf(fs, sizeof fs, "fs%u", id);
    if (compute) {
        WGPUComputePipelineDescriptor d = WGPU_COMPUTE_PIPELINE_DESCRIPTOR_INIT;
        d.compute.module = g->shader;
        d.compute.entryPoint = string(vs);
        p->compute = wgpuDeviceCreateComputePipeline(g->device, &d);
        if (!p->compute || g->failed) return false;
        p->layout = wgpuComputePipelineGetBindGroupLayout(p->compute, 0);
    } else {
        WGPURenderPipelineDescriptor d = WGPU_RENDER_PIPELINE_DESCRIPTOR_INIT;
        d.vertex.module = g->shader;
        d.vertex.entryPoint = string(vs);
        WGPUColorTargetState t = WGPU_COLOR_TARGET_STATE_INIT;
        if (color) t.format = color->format;
        WGPUBlendState blend = WGPU_BLEND_STATE_INIT;
        if (translucent) {
            blend.color.srcFactor = WGPUBlendFactor_One;
            blend.color.dstFactor = WGPUBlendFactor_OneMinusSrcAlpha;
            blend.alpha = blend.color;
            t.blend = &blend;
        }
        WGPUFragmentState f = WGPU_FRAGMENT_STATE_INIT;
        f.module = g->shader;
        f.entryPoint = string(fs);
        WGPUColorTargetState targets[] = {t,t};
        f.targetCount = motion ? 2 : color ? 1 : 0;
        f.targets = color ? targets : NULL;
        d.fragment = &f;
        WGPUDepthStencilState z = WGPU_DEPTH_STENCIL_STATE_INIT;
        z.format = WGPUTextureFormat_Depth32Float;
        z.depthWriteEnabled = translucent ? WGPUOptionalBool_False : WGPUOptionalBool_True;
        z.depthCompare = WGPUCompareFunction_LessEqual;
        if (depth) d.depthStencil = &z;
        p->draw = wgpuDeviceCreateRenderPipeline(g->device, &d);
        if (!p->draw || g->failed) return false;
        p->layout = wgpuRenderPipelineGetBindGroupLayout(p->draw, 0);
    }
    return p->layout && !g->failed;
}

static Image *image(StageGPU *g, unsigned slot, unsigned id) {
    History *h = &g->history[slot];
    if (id == OUTPUT) return &g->outputs[slot];
    if (id == BEFORE) return &h->image[!h->current];
    if (id == AFTER) return &h->image[h->current];
    return g->assets[id].texture ? &g->assets[id] : &g->images[id];
}

static void remember(StageGPU *g, unsigned slot, float *u) {
    History *h = &g->history[slot];
#ifdef _WIN32
    LARGE_INTEGER counter, frequency;
    QueryPerformanceFrequency(&frequency);
    QueryPerformanceCounter(&counter);
    double now = (double)counter.QuadPart / frequency.QuadPart;
#else
    struct timespec t;
    clock_gettime(CLOCK_MONOTONIC, &t);
    double now = t.tv_sec+t.tv_nsec*1e-9;
#endif
    float gap = now-h->drawn;
    h->drawn = now;
    stage_history(u, UNIFORMS, h->last, UNIFORMS, gap);
    float both[2*UNIFORMS];
    memcpy(both, u, UNIFORMS*sizeof(float));
    memcpy(both+UNIFORMS, u[41] ? h->last : u, UNIFORMS*sizeof(float));
    wgpuQueueWriteBuffer(g->queue, g->uniform, 0, both, sizeof both);
    memcpy(h->last, u, UNIFORMS*sizeof(float));
    h->current = !h->current;
}

static WGPUBindGroup bindings(StageGPU *g, Pipeline *p, unsigned slot, Image *output, unsigned n, const float *list) {
    // The planner assigns an immutable binding layout to each shader ID.
    // Retain both history bindings. Different cameras can use the same
    // orientation, so still check the view and the target generation.
    WGPUTextureView dest = p->compute ? output->view : NULL;
    Binding *cached = &p->bindings[0];
    for (unsigned j=0; j<n; j++) {
        if (list[j] == BEFORE || list[j] == AFTER) {
            dest = image(g, slot, list[j])->view;
            cached = &p->bindings[g->history[slot].current];
        }
    }
    if (cached->group && cached->epoch == g->epoch && cached->destination == dest) return cached->group;
    WGPUBindGroupEntry b[SLOTS];
    for (unsigned j=0; j<n; j++) {
        unsigned i = (unsigned)list[j];
        if (i >= SLOTS) return NULL;
        b[j] = WGPU_BIND_GROUP_ENTRY_INIT;
        b[j].binding = i;
        if (!i) b[j].buffer = g->uniform;
        else if (i == 1) b[j].sampler = g->sampler;
        else if (i == 2) b[j].textureView = output->view;
        else if (i == 19) b[j].sampler = g->repeat;
        else if (i == 30) b[j].sampler = g->ground;
        else if (i == 31) b[j].sampler = g->comparison;
        else if (g->storage[i]) b[j].buffer = g->storage[i];
        else if (image(g,slot,i)->view) b[j].textureView = image(g,slot,i)->view;
        else return NULL;
    }
    WGPUBindGroupDescriptor d = WGPU_BIND_GROUP_DESCRIPTOR_INIT;
    d.layout = p->layout;
    d.entryCount = n;
    d.entries = b;
    if (cached->group) wgpuBindGroupRelease(cached->group);
    cached->group = wgpuDeviceCreateBindGroup(g->device, &d);
    cached->epoch = g->epoch;
    cached->destination = dest;
    return cached->group;
}

static void dispatch(WGPUCommandEncoder e, Pipeline *p, WGPUBindGroup bg, unsigned x, unsigned y) {
    WGPUComputePassEncoder pass = wgpuCommandEncoderBeginComputePass(e, NULL);
    wgpuComputePassEncoderSetPipeline(pass, p->compute);
    wgpuComputePassEncoderSetBindGroup(pass, 0, bg, 0, NULL);
    wgpuComputePassEncoderDispatchWorkgroups(pass, x, y, 1);
    wgpuComputePassEncoderEnd(pass);
    wgpuComputePassEncoderRelease(pass);
}

static WGPURenderPassEncoder begin_draw(WGPUCommandEncoder e, Image *color, Image *depth, Image *motion, unsigned flags) {
    WGPURenderPassColorAttachment c = WGPU_RENDER_PASS_COLOR_ATTACHMENT_INIT;
    if (color) c.view = color->view;
    c.loadOp = (flags&1) ? WGPULoadOp_Load : WGPULoadOp_Clear;
    c.storeOp = WGPUStoreOp_Store;
    c.clearValue.a = flags&2 ? 0 : 1;
    WGPURenderPassDescriptor d = WGPU_RENDER_PASS_DESCRIPTOR_INIT;
    WGPURenderPassColorAttachment colors[] = {c,c};
    if (motion) colors[1].view = motion->view;
    d.colorAttachments = color ? colors : NULL;
    d.colorAttachmentCount = motion ? 2 : color ? 1 : 0;
    WGPURenderPassDepthStencilAttachment z = WGPU_RENDER_PASS_DEPTH_STENCIL_ATTACHMENT_INIT;
    if (depth) {
        z.view = depth->view;
        z.depthLoadOp = (flags&4) ? WGPULoadOp_Load : c.loadOp;
        z.depthStoreOp = WGPUStoreOp_Store;
        z.depthClearValue = 1;
        d.depthStencilAttachment = &z;
    }
    return wgpuCommandEncoderBeginRenderPass(e, &d);
}
static void end_draw(WGPURenderPassEncoder pass) {
    wgpuRenderPassEncoderEnd(pass);
    wgpuRenderPassEncoderRelease(pass);
}
static void draw(WGPURenderPassEncoder pass, Pipeline *p, WGPUBindGroup bg, unsigned count,
                 unsigned instances, WGPUBuffer indices) {
    wgpuRenderPassEncoderSetPipeline(pass, p->draw);
    wgpuRenderPassEncoderSetBindGroup(pass, 0, bg, 0, NULL);
    if (indices) {
        wgpuRenderPassEncoderSetIndexBuffer(pass, indices, WGPUIndexFormat_Uint32, 0, (uint64_t)count*4);
        wgpuRenderPassEncoderDrawIndexed(pass, count, instances, 0, 0, 0);
    } else {
        wgpuRenderPassEncoderDraw(pass, count, instances, 0, 0);
    }
}

static WGPUTexture render(StageGPU *g, unsigned slot, unsigned w, unsigned h, float quality,
                          float density, const float *args, unsigned count);

// Average each level from the one before. sRGB views do this in linear light.
static bool mipmaps(StageGPU *g, Image *img) {
    bool data = img->format == WGPUTextureFormat_RGBA8Unorm;
    WGPURenderPipeline *p = g->shrink+data;
    if (!*p) {
        WGPURenderPipelineDescriptor d = WGPU_RENDER_PIPELINE_DESCRIPTOR_INIT;
        d.vertex.module = g->shader;
        d.vertex.entryPoint = string("vs61");
        WGPUColorTargetState t = WGPU_COLOR_TARGET_STATE_INIT;
        t.format = img->format;
        WGPUFragmentState f = WGPU_FRAGMENT_STATE_INIT;
        f.module = g->shader;
        f.entryPoint = string("fs61");
        f.targetCount = 1;
        f.targets = &t;
        d.fragment = &f;
        *p = wgpuDeviceCreateRenderPipeline(g->device,&d);
        if (!*p || g->failed) return false;
    }
    WGPUCommandEncoder e = wgpuDeviceCreateCommandEncoder(g->device,NULL);
    WGPUBindGroupLayout layout = wgpuRenderPipelineGetBindGroupLayout(*p,0);
    WGPUTextureViewDescriptor v = WGPU_TEXTURE_VIEW_DESCRIPTOR_INIT;
    v.mipLevelCount = 1;
    WGPUTextureView from = wgpuTextureCreateView(img->texture,&v);
    unsigned levels = wgpuTextureGetMipLevelCount(img->texture);
    for (unsigned i=1; i<levels; i++) {
        v.baseMipLevel = i;
        Image to = {.view = wgpuTextureCreateView(img->texture,&v)};
        WGPUBindGroupEntry b[] = {WGPU_BIND_GROUP_ENTRY_INIT,WGPU_BIND_GROUP_ENTRY_INIT};
        b[0].binding = 1;
        b[0].sampler = g->sampler;
        b[1].binding = 90;
        b[1].textureView = from;
        WGPUBindGroupDescriptor d = WGPU_BIND_GROUP_DESCRIPTOR_INIT;
        d.layout = layout;
        d.entryCount = 2;
        d.entries = b;
        WGPUBindGroup group = wgpuDeviceCreateBindGroup(g->device,&d);
        WGPURenderPassEncoder pass = begin_draw(e,&to,NULL,NULL,0);
        wgpuRenderPassEncoderSetPipeline(pass,*p);
        wgpuRenderPassEncoderSetBindGroup(pass,0,group,0,NULL);
        wgpuRenderPassEncoderDraw(pass,3,1,0,0);
        end_draw(pass);
        wgpuBindGroupRelease(group);
        wgpuTextureViewRelease(from);
        from = to.view;
    }
    wgpuTextureViewRelease(from);
    wgpuBindGroupLayoutRelease(layout);
    WGPUCommandBuffer commands = wgpuCommandEncoderFinish(e,NULL);
    wgpuCommandEncoderRelease(e);
    wgpuQueueSubmit(g->queue,1,&commands);
    wgpuCommandBufferRelease(commands);
    return !g->failed;
}
#include "scene.inc"

static bool upload(StageGPU *g, const uint32_t h[6], const unsigned char *bytes);

// Procedural meshes have a fixed topology but no asset file.
static bool indices(StageGPU *g, unsigned slot, unsigned w, unsigned h, unsigned copies) {
    if (slot >= SLOTS) return false;
    if (g->index_count[slot]) return true;
    uint32_t data[3072];
    unsigned n = stage_indices(w,h,copies, data, sizeof data / sizeof *data);
    return n && upload(g, (uint32_t[]){slot,4,0,0,0,n*4}, (const unsigned char *)data);
}

static WGPUTexture render(StageGPU *g, unsigned slot, unsigned w, unsigned h, float quality, float density,
                             const float *args, unsigned count) {
    if (!g || g->failed || slot >= VIEWS) return NULL;
    float plan[2048];
    bool small = w*h <= 960*540;
    ShadowCache *cache = &g->shadows[small];
    StageScene *s = g->scene;
    unsigned size;
    if (s && g->cache_shadows) {
        if (cache->capacity < 2*s->used) {
            size_t capacity = 2*s->capacity;
            float *words = calloc(capacity, sizeof *words);
            if (!words) return NULL;
            free(cache->words);
            *cache = (ShadowCache){ .words=words, .capacity=capacity };
        }
        if (cache->assets != s->revision) cache->words[0] = 0;
        // Only a submitted frame can publish its new shadow contents.
        cache->assets = 0;
        size = stage_cached_plan(w,h,quality,density,args,count,s->data,s->used,
                                 cache->words,cache->capacity,plan,2048);
    } else size = stage_plan(w, h, quality, density, args, count, plan, 2048);
    if (size <= UNIFORMS || size > 2048) return NULL;
    wgpuDevicePoll(g->device, false, NULL);
    Image *set = small ? g->small : g->full;
    if (g->images != set) {
        g->images = set;
        g->epoch++;
    }
    if (g->scene) {
        // Optional probe textures have fixed bindings even for analytic skies.
        if (plan[29] >= 0 && (!g->assets[12].texture || (unsigned)plan[29]%32 >= g->assets[56].height/32 || plan[29]/32 >= g->assets[56].height/32)) {
            fprintf(stderr,"stage: missing HDR probe %g in the deck's gpu/assets.stagepack\n",plan[29]);
            return NULL;
        }
        const unsigned probes[] = {12,56};
        for (unsigned n=0; n<2; n++) {
            unsigned i=probes[n];
            if (g->assets[i].texture) continue;
            if (!target(g,&g->images[i],2,1,1)) return NULL;
        }
        unsigned taps = plan[41];
        if (taps > 8 || !g->filters[taps]) return NULL;
        if (g->ground != g->filters[taps]) {
            g->ground = g->filters[taps];
            g->epoch++;
        }
    }
    remember(g, slot, plan);
    WGPUCommandEncoder e = wgpuDeviceCreateCommandEncoder(g->device, NULL);
    WGPURenderPassEncoder pass = NULL;
    unsigned active_color = 0, active_depth = 0;
    for (unsigned j=UNIFORMS; j<size;) {
        if (size-j < 5) goto fail;
        const float *a = plan+j;
        unsigned op = a[0], id = a[1];
        // Preserve attachments on tile GPUs. A load of the same pair can
        // continue the pass even when the shader and pipeline change.
        if (pass && (op != 3 || !((unsigned)a[4] & 1) ||
                     active_color != a[2] || active_depth != a[3])) {
            end_draw(pass);
            pass = NULL;
        }
        if (op == 4) {
            if (!indices(g,id,a[2],a[3],a[4])) goto fail;
            j += 5;
            continue;
        }
        if (op == 1) {
            if (id >= SLOTS || g->assets[id].texture || !target(g, image(g,slot,id), a[2], a[3], a[4])) goto fail;
            // The other half of the pair is read before it is ever written.
            if (id == AFTER && !target(g, image(g,slot,BEFORE), a[2], a[3], a[4])) goto fail;
            j += 5;
            continue;
        }
        bool compute = op == 2; // workgroup dimensions follow the destination
        unsigned header = compute ? 6 : 8;
        if (size-j < header || (!compute && op != 3) || id >= PASSES) goto fail;
        unsigned dst = a[2], z = compute ? 0 : (unsigned)a[3], n = a[header-1];
        if ((!dst && !z) || dst >= SLOTS || z >= SLOTS || n > SLOTS || n > size-j-header) goto fail;
        Image *color = dst ? image(g, slot, dst) : NULL;
        if (!pipeline(g, id, compute, color, z != 0, !compute && ((unsigned)a[4] & 16), dst==5 && g->scene)) goto fail;
        Pipeline *p = &g->pipes[id];
        bool indexed = !compute && ((unsigned)a[4] & 8);
        unsigned arg = a[5];
        if (indexed && (arg >= SLOTS || !g->index_count[arg])) goto fail;
        WGPUBindGroup bg = bindings(g, p, slot, color, n, a+header);
        if (!bg) goto fail;
        if (compute) dispatch(e, p, bg, a[3], a[4]);
        else {
            if (!pass) {
                active_color = dst;
                active_depth = z;
                pass = begin_draw(e, color, z ? &g->images[z] : NULL, dst==5 && g->scene ? &g->images[86] : NULL, a[4]);
                if (!pass) goto fail;
            }
            if ((unsigned)a[4]&32) {
                wgpuRenderPassEncoderSetPipeline(pass,p->draw);
                wgpuRenderPassEncoderSetBindGroup(pass,0,bg,0,NULL);
                if (!g->scene || !draw_objects(g->scene,pass,p,id,arg,a[6])) goto fail;
            } else draw(pass, p, bg, indexed ? g->index_count[arg] : arg, a[6], indexed ? g->storage[arg] : NULL);
        }
        if (g->failed) goto fail;
        j += header+n;
    }
    if (pass) end_draw(pass);
    WGPUCommandBuffer commands = wgpuCommandEncoderFinish(e, NULL);
    wgpuCommandEncoderRelease(e);
    wgpuQueueSubmit(g->queue, 1, &commands);
    wgpuCommandBufferRelease(commands);
    if (s && g->cache_shadows && !g->failed) {
        cache->assets = s->revision;
        if (g->shadow_stats)
            fprintf(stderr,"stage: shadows active=%u reused=%u\n",(unsigned)cache->words[0],(unsigned)cache->words[1]);
    }
    return g->failed ? NULL : g->outputs[slot].texture;
fail:
    if (pass) end_draw(pass);
    wgpuCommandEncoderRelease(e);
    return NULL;
}

// SPK1 contains immutable textures with complete mip chains, or raw vertex
// storage. Load each resource once. Never decode or map it during a draw.
static bool upload(StageGPU *g, const uint32_t h[6], const unsigned char *bytes) {
    unsigned slot=h[0], kind=h[1], w=h[2], height=h[3], levels=h[4], n=h[5];
    if (slot<12 || slot>=SLOTS || slot==19 || slot==30 || slot==31 || g->assets[slot].texture || g->storage[slot]) return false;
    if (kind==3 || kind==4) {
        if (!n || n%4) return false;
        WGPUBufferDescriptor d = WGPU_BUFFER_DESCRIPTOR_INIT;
        d.size = n;
        d.usage = (kind==3 ? WGPUBufferUsage_Storage : WGPUBufferUsage_Index) | WGPUBufferUsage_CopyDst;
        if (kind==4) g->index_count[slot] = n/4;
        g->storage[slot] = wgpuDeviceCreateBuffer(g->device,&d);
        if (g->failed || !g->storage[slot]) return false;
        wgpuQueueWriteBuffer(g->queue,g->storage[slot],0,bytes,n);
        return !g->failed;
    }
    if ((kind!=1 && kind!=2 && kind!=5) || w>8192 || height>8192 || !w || !height || !levels || levels>14) return false;
    Image *img = &g->assets[slot];
    img->height=height;
    img->width=w;
    WGPUTextureDescriptor d = WGPU_TEXTURE_DESCRIPTOR_INIT;
    d.size = (WGPUExtent3D){w,height,1};
    d.format = kind==1 ? WGPUTextureFormat_RGBA8Unorm : kind==5 ? WGPUTextureFormat_RGB9E5Ufloat : WGPUTextureFormat_RGBA16Float;
    d.usage = WGPUTextureUsage_CopyDst | WGPUTextureUsage_TextureBinding;
    d.mipLevelCount = levels;
    img->texture = wgpuDeviceCreateTexture(g->device,&d);
    if (g->failed || !img->texture) return false;
    img->view = wgpuTextureCreateView(img->texture,NULL);
    for (unsigned level=0; level<levels; level++) {
        WGPUTexelCopyTextureInfo dest = WGPU_TEXEL_COPY_TEXTURE_INFO_INIT;
        dest.texture = img->texture;
        dest.mipLevel = level;
        WGPUTexelCopyBufferLayout layout = WGPU_TEXEL_COPY_BUFFER_LAYOUT_INIT;
        layout.bytesPerRow = w*(kind==2 ? 8 : 4);
        unsigned len = layout.bytesPerRow*height;
        if (n<len) return false;
        wgpuQueueWriteTexture(g->queue, &dest, bytes, len, &layout, &(WGPUExtent3D){w,height,1});
        n -= len;
        bytes += len;
        if (w>1) w /= 2;
        if (height>1) height /= 2;
    }
    return n==0 && !g->failed;
}

bool stage_gpu_load(StageGPU *g, const void *data, size_t size) {
    if (size<8 || memcmp(data,"SPK1",4)) return false;
    const unsigned char *src = data;
    uint32_t length;
    memcpy(&length,src+4,4);
    if (!length || length > 256*1024*1024) return false;
    unsigned char *buf = malloc(length);
    if (!buf) return false;
    uLongf len = length;
    bool ok = uncompress(buf,&len,src+8,size-8)==Z_OK && len==length;
    size_t pos=0;
    while (ok && pos<len) {
        uint32_t h[6];
        if (len-pos<sizeof h) { ok=false; break; }
        memcpy(h,buf+pos,sizeof h);
        pos += sizeof h;
        ok = h[5]<=len-pos && upload(g,h,buf+pos);
        pos += h[5];
    }
    free(buf);
    return ok;
}


WGPUTexture stage_gpu_probe(StageGPU *g, unsigned w, unsigned h, float value) {
    return render(g,0,w,h,1,1,&value,1);
}

static void readback_ready(WGPUMapAsyncStatus status, WGPUStringView message, void *result, void *unused) {
    *(bool *)result = status == WGPUMapAsyncStatus_Success;
}

// Win2D and Cairo both accept tightly packed BGRA8. The GPU copy needs
// 256-byte rows even when the destination is an odd-sized thumbnail.
bool stage_gpu_readback(StageGPU *gpu, WGPUTexture texture, unsigned w, unsigned h, uint8_t *out, size_t length) {
    if (!gpu || !texture || !out || !w || !h || w > 8192 || h > 8192 || length < (size_t)w * h * 4 ||
        wgpuTextureGetWidth(texture) != w || wgpuTextureGetHeight(texture) != h) return false;
    WGPUDevice device = stage_gpu_device(gpu);
    unsigned stride = (w * 4 + 255) & ~255u;
    WGPUBufferDescriptor desc = WGPU_BUFFER_DESCRIPTOR_INIT;
    desc.usage = WGPUBufferUsage_CopyDst | WGPUBufferUsage_MapRead;
    desc.size = (uint64_t)stride * h;
    // These compositors draw one view at a time. Keep the largest staging
    // allocation for the next frame, even when a thumbnail draws between them.
    if (!gpu->readback || wgpuBufferGetSize(gpu->readback) < desc.size) {
        if (gpu->readback) wgpuBufferRelease(gpu->readback);
        gpu->readback = wgpuDeviceCreateBuffer(device, &desc);
    }
    WGPUBuffer buf = gpu->readback;
    if (!buf) return false;
    WGPUCommandEncoder enc = wgpuDeviceCreateCommandEncoder(device, NULL);
    if (!enc) return false;
    WGPUTexelCopyTextureInfo src = WGPU_TEXEL_COPY_TEXTURE_INFO_INIT;
    src.texture = texture;
    WGPUTexelCopyBufferInfo dest = WGPU_TEXEL_COPY_BUFFER_INFO_INIT;
    dest.buffer = buf;
    dest.layout.bytesPerRow = stride;
    wgpuCommandEncoderCopyTextureToBuffer(enc, &src, &dest, &(WGPUExtent3D){w,h,1});
    WGPUCommandBuffer cmd = wgpuCommandEncoderFinish(enc, NULL);
    wgpuCommandEncoderRelease(enc);
    if (!cmd) return false;
    wgpuQueueSubmit(stage_gpu_queue(gpu), 1, &cmd);
    wgpuCommandBufferRelease(cmd);
    bool ok = false;
    wgpuBufferMapAsync(buf, WGPUMapMode_Read, 0, desc.size, (WGPUBufferMapCallbackInfo){
        .mode = WGPUCallbackMode_AllowSpontaneous, .callback = readback_ready, .userdata1 = &ok});
    wgpuDevicePoll(device, true, NULL);
    if (ok) {
        const uint8_t *data = wgpuBufferGetConstMappedRange(buf, 0, desc.size);
        if (data) {
            if (stride == w * 4) memcpy(out, data, (size_t)stride * h);
            else for (unsigned y = 0; y < h; y++) memcpy(out + y * w * 4, data + y * stride, w * 4);
        } else ok = false;
        wgpuBufferUnmap(buf);
    }
    if (!ok) {
        wgpuBufferRelease(buf);
        gpu->readback = NULL;
    }
    return ok;
}
