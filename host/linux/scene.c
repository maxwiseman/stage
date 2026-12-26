// The same Blood scene planner, WGSL shaders and native WebGPU queue as the Mac.
// Copy only the final BGRA8 texture into Cairo. A shot doesn't need a display server.
#include "render.h"
#include <gdk-pixbuf/gdk-pixbuf.h>
#include <stdio.h>
#include <string.h>

static StageGPU *gpu;
static float quality, scale, cost;
static unsigned pixels;
static struct { int64_t since, samples[128]; unsigned count; } timing;

static bool add_shader(GString *source, const char *path) {
    g_autofree char *wgsl = NULL;
    if (!g_file_get_contents(path, &wgsl, NULL, NULL)) return false;
    g_string_append_c(source, '\n');
    g_string_append(source, wgsl);
    return true;
}

static bool open_gpu(void) {
    const char *dir = g_getenv("STAGE_DECK_GPU");
    g_autofree char *base = g_build_filename(g_getenv("STAGE_GPU_DIR"), "stage.wgsl", NULL);
    g_autoptr(GString) source = g_string_new(NULL);
    if (!add_shader(source, base)) return false;
    g_autoptr(GDir) files = g_dir_open(dir, 0, NULL);
    if (files) {
        GList *list = NULL;
        const char *file;
        while ((file = g_dir_read_name(files)))
            if (g_str_has_suffix(file, ".wgsl")) list = g_list_prepend(list, g_build_filename(dir, file, NULL));
        list = g_list_sort(list, (GCompareFunc)g_strcmp0);
        bool ok = true;
        for (GList *p = list; p; p = p->next) ok &= add_shader(source, p->data);
        g_list_free_full(list, g_free);
        if (!ok) return false;
    }
    gpu = stage_gpu_create(source->str);
    if (!gpu) {
        fprintf(stderr, "stage: no WebGPU device. Install a Vulkan driver or Mesa lavapipe for headless shots.\n");
        return false;
    }
    g_autofree char *pack = g_build_filename(dir, "assets.stagepack", NULL);
    if (g_file_test(pack, G_FILE_TEST_EXISTS)) {
        g_autoptr(GMappedFile) data = g_mapped_file_new(pack, FALSE, NULL);
        if (!data || !stage_gpu_load(gpu, g_mapped_file_get_contents(data), g_mapped_file_get_length(data))) {
            fprintf(stderr, "stage: could not load %s\n", pack);
            stage_gpu_free(gpu);
            gpu = NULL;
            return false;
        }
    }
    return true;
}

// The model compiler embeds the original PNG/JPEG. The engine accepts tightly packed, straight RGBA.
static bool decode(StageScene *scene, int32_t key, const void *bytes, size_t n, unsigned flags) {
    g_autoptr(GdkPixbufLoader) loader = gdk_pixbuf_loader_new();
    if (!gdk_pixbuf_loader_write(loader, bytes, n, NULL) || !gdk_pixbuf_loader_close(loader, NULL)) return false;
    GdkPixbuf *img = gdk_pixbuf_loader_get_pixbuf(loader);
    if (!img) return false;
    g_autoptr(GdkPixbuf) rgba = gdk_pixbuf_add_alpha(img, FALSE, 0, 0, 0);
    int w = gdk_pixbuf_get_width(rgba), h = gdk_pixbuf_get_height(rgba);
    return gdk_pixbuf_get_rowstride(rgba) == w * 4 &&
           stage_scene_image(scene, key, w, h, gdk_pixbuf_read_pixels(rgba), flags);
}

static bool begin(Canvas *c) {
    if (c->scene) return true;
    if (!gpu && !open_gpu()) return false;
    g_autofree char *path = NULL;
    if (c->models && !g_file_get_contents(c->models, &path, NULL, NULL)) return false;
    g_autoptr(GMappedFile) data = NULL;
    if (path && *path && !(data = g_mapped_file_new(path, FALSE, NULL))) return false;
    c->scene = stage_scene_create(gpu, data ? g_mapped_file_get_contents(data) : NULL,
                                 data ? g_mapped_file_get_length(data) : 0, decode);
    return c->scene != NULL;
}

bool mesh(Canvas *c, const float *a, size_t n) {
    if (n < 3 || !begin(c)) return false;
    unsigned key = a[0], nv = a[1], ni = a[2];
    if (!nv || !ni || nv > (n - 3) / 6 || ni != n - 3 - nv * 6) return false;
    StageInput *in = &c->view->in;
    for (unsigned i = 0; i < in->n_mesh; i++) if (in->mesh[i] == key) return true;
    g_autofree uint32_t *ix = g_new(uint32_t, ni);
    for (unsigned i = 0; i < ni; i++) ix[i] = MIN((unsigned)a[3 + nv * 6 + i], nv - 1);
    if (!stage_scene_mesh(c->scene, key, a + 3, nv, ix, ni)) return false;
    if (in->n_mesh < MAX_MESH) in->mesh[in->n_mesh++] = key;
    return true;
}

// Cairo holds premultiplied sRGB. Unpremultiply before the engine applies its linear-light blend.
static bool panel(Canvas *c, unsigned id) {
    cairo_surface_t *image = layer(c, id);
    if (!image) return false;
    cairo_surface_flush(image);
    int w = cairo_image_surface_get_width(image), h = cairo_image_surface_get_height(image);
    int row = cairo_image_surface_get_stride(image);
    g_autofree uint8_t *rgba = g_malloc_n((size_t)w * h, 4);
    uint8_t *p = rgba;
    for (int y = 0; y < h; y++) {
        const uint8_t *src = cairo_image_surface_get_data(image) + y * row;
        for (int x = 0; x < w; x++, src += 4, p += 4) {
            unsigned a = p[3] = src[3];
            for (int k = 0; k < 3; k++) p[k] = a ? (255 * src[2-k] + a / 2) / a : 0;
        }
    }
    return stage_scene_image(c->scene, id, w, h, rgba, 10);
}

static void mapped(WGPUMapAsyncStatus status, WGPUStringView message, void *result, void *unused) {
    *(bool *)result = status == WGPUMapAsyncStatus_Success;
}

static cairo_surface_t *readback(Canvas *c, WGPUTexture texture, unsigned w, unsigned h) {
    WGPUDevice device = stage_gpu_device(gpu);
    unsigned stride = (w * 4 + 255) & ~255u;
    uint64_t size = (uint64_t)stride * h;
    // Readback finishes before the next camera. Insets can reuse the
    // full view's buffer, mapping only the range they just copied.
    if (!c->readback || wgpuBufferGetSize(c->readback) < size) {
        g_clear_pointer(&c->readback, wgpuBufferRelease);
        WGPUBufferDescriptor desc = WGPU_BUFFER_DESCRIPTOR_INIT;
        desc.usage = WGPUBufferUsage_CopyDst | WGPUBufferUsage_MapRead;
        desc.size = size;
        c->readback = wgpuDeviceCreateBuffer(device, &desc);
        if (!c->readback) return NULL;
    }
    WGPUBuffer buf = c->readback;
    WGPUCommandEncoder enc = wgpuDeviceCreateCommandEncoder(device, NULL);
    WGPUTexelCopyTextureInfo src = WGPU_TEXEL_COPY_TEXTURE_INFO_INIT;
    src.texture = texture;
    WGPUTexelCopyBufferInfo dest = WGPU_TEXEL_COPY_BUFFER_INFO_INIT;
    dest.buffer = buf;
    dest.layout.bytesPerRow = stride;
    wgpuCommandEncoderCopyTextureToBuffer(enc, &src, &dest, &(WGPUExtent3D){w,h,1});
    WGPUCommandBuffer cmd = wgpuCommandEncoderFinish(enc, NULL);
    wgpuQueueSubmit(stage_gpu_queue(gpu), 1, &cmd);
    wgpuCommandBufferRelease(cmd);
    wgpuCommandEncoderRelease(enc);
    bool ok = false;
    wgpuBufferMapAsync(buf, WGPUMapMode_Read, 0, size, (WGPUBufferMapCallbackInfo){
        .mode = WGPUCallbackMode_AllowSpontaneous, .callback = mapped, .userdata1 = &ok});
    wgpuDevicePoll(device, true, NULL);
    cairo_surface_t *image = NULL;
    if (ok) {
        image = cairo_image_surface_create(CAIRO_FORMAT_ARGB32, w, h);
        const uint8_t *data = wgpuBufferGetConstMappedRange(buf, 0, size);
        uint8_t *out = cairo_image_surface_get_data(image);
        if (stride == w * 4) memcpy(out, data, size);
        else for (unsigned y = 0; y < h; y++) memcpy(out + y * w * 4, data + y * stride, w * 4);
        cairo_surface_mark_dirty(image);
        wgpuBufferUnmap(buf);
    } else g_clear_pointer(&c->readback, wgpuBufferRelease);
    return image;
}

static int compare_times(const void *left, const void *right) {
    int64_t a = *(const int64_t *)left, b = *(const int64_t *)right;
    return (a > b) - (a < b);
}

// Synchronous WebGPU readback includes the queue wait. Use the same one-second
// median and 60 Hz target as the other players. Skip manual presets and stills.
void scene_load(const Canvas *c, int64_t micros) {
    if (!c->window || c->id != LIVE || !gpu) return;
    if (!c->automatic || (c->held && c->camera == 1)) {
        if (timing.since) stage_gpu_budget(gpu, 0, pixels, cost, &quality, &scale);
        timing.count = timing.since = 0;
        return;
    }
    int64_t now = g_get_monotonic_time();
    if (!timing.since) timing.since = now;
    timing.samples[timing.count++] = micros;
    if (now - timing.since < G_USEC_PER_SEC && timing.count < G_N_ELEMENTS(timing.samples)) return;
    qsort(timing.samples, timing.count, sizeof(int64_t), compare_times);
    float load = timing.samples[timing.count / 2] * (60.0 / G_USEC_PER_SEC);
    stage_gpu_budget(gpu, MIN(4, load), pixels, cost, &quality, &scale);
    timing.count = 0;
    timing.since = now;
}

cairo_surface_t *scene(Canvas *c, const float *a, size_t n) {
    if (n < SCENE_WORDS || !begin(c)) return NULL;
    unsigned slot = c->id + 8 * c->camera++;
    if (c->window) {
        unsigned size = lround(c->view->in.w * CANVAS_H * c->scale * c->scale);
        float hint = c->view->words[0] == OP_RENDER_COST ? c->view->words[2] : 1;
        if (size != pixels || hint != cost) {
            timing.count = timing.since = 0;
            stage_gpu_budget(gpu, -1, pixels = size, cost = hint, &quality, &scale);
        }
        if (a[52] < 0) c->automatic = true;
    }
    float level = a[52] >= 0 ? a[52] : c->window ? quality : c->samples > 1 || c->id == LIVE ? 2 : 0;
    unsigned w = CLAMP(lround(a[2] * c->scale), 1, 8192), h = CLAMP(lround(a[3] * c->scale), 1, 8192);
    float density = c->window ? (a[52] < 0 ? scale : stage_gpu_fixed_scale(w, h, level)) : 1;
    float resize = fminf(1, density / .76f);
    w = MAX(1, lroundf(w * resize));
    h = MAX(1, lroundf(h * resize));
    g_autoptr(GArray) labels = g_array_new(FALSE, FALSE, sizeof(float));
    bool has_panel = false;
    for (size_t i = SCENE_WORDS; i + 1 < n;) {
        int op = a[i];
        size_t count = a[i + 1];
        const float *b = a + i + 2;
        if (count > n - i - 2) return NULL;
        if (op == OP_MESHDATA && !mesh(c, b, count)) return NULL;
        if (op == OP_PANEL && count == 15) {
            if (!panel(c, b[12])) return NULL;
            has_panel = true;
        }
        if (op == OP_TEXT3 && count == 27) {
            float id = letter_mesh(c, b);
            g_array_append_val(labels, id);
        }
        i += 2 + count;
    }
    // Panels refer to separately drawn layers that may be changing. For other
    // scenes the first view can rest once four full jitter cycles have settled.
    bool first = c->window && slot == LIVE;
    unsigned frames = first ? repeats(c, a, has_panel ? 0 : n, w, h, level, density) : 0;
    if (frames > 64 && c->still) {
        c->held = true;
        return cairo_surface_reference(c->still);
    }
    WGPUTexture result = stage_scene_samples(c->scene, slot, w, h, level, density / resize, a, n,
        c->view->text, c->view->out.text, (const float *)labels->data, labels->len, c->samples);
    if (!result) return NULL;
    static bool announced;
    cairo_surface_t *image = readback(c, result, w, h);
    if (image && frames == 64) c->still = cairo_surface_reference(image);
    if (image && !announced) {
        fprintf(stderr, "stage: WebGPU rendered %ux%u\n", w, h);
        announced = true;
    }
    return image;
}
