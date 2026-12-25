#import "render.h"
#import "glyphs.h"
#import "bevy.h"
#import <dlfcn.h>
#import <CoreText/CoreText.h>
#import <simd/simd.h>

static const char kShaders[] = {
#embed "shaders.metal"
    , 0};

static const NSUInteger kSamples = 4;
typedef struct { simd_float4 m, place, c0, c1, edge, p, q; } Quad2;
typedef struct { float x, y, r, g, b, a; } Tri2;

// CPU geometry for the deck's cached shapes and extruded Core Text outlines.
// Bevy uploads each unique mesh once, then reuses it across views.
@interface Mesh : NSObject {
  @public
    NSData *vertices, *indices;
    uint64_t serial;
}
@end
@implementation Mesh
@end

@implementation ViewResources {
  @public
    float lastEnvironment[23];
    uint32_t lastKind, sameFrames;
    id<MTLTexture> still;
}
- (instancetype)init {
    self = [super init];
    _meshes = [NSMutableDictionary new];
    _panels = [NSMutableDictionary new];
    _layers = [NSMutableDictionary new];
    _scenes = [NSMutableDictionary new];
    return self;
}
@end

@implementation GlassGhost
@end

@interface TextEntry : NSObject {
  @public
    id<MTLTexture> tex;
    CGSize size;   // canvas units, excluding the margin
    float ascent, scale, wanted, x, y;
    BOOL color;
    uint64_t used;
}
@end
@implementation TextEntry
@end

typedef enum { BATCH_QUADS, BATCH_TRIS, BATCH_SHADER } BatchKind;

@interface Batch : NSObject {
  @public
    BatchKind kind;
    NSUInteger start, count;
    id<MTLTexture> tex, tex2;
    MTLScissorRect clip;
    id<MTLRenderPipelineState> pipe;
    float frame[20];
}
@end
@implementation Batch
@end

// One 2D target being filled: a window layer, the glass overlay or an offscreen layer.
@interface Sheet : NSObject {
  @public
    NSMutableData *quads, *tris;
    NSMutableArray<Batch *> *batches;
    simd_float4 view; // canvas w, h, pixels per unit
    NSUInteger pw, ph;
    MTLScissorRect clip;
    NSMutableArray<NSValue *> *clips;
    float alpha; // applied to everything pushed
    BOOL plain;  // leave out words, panels and controls
    uint32_t textCache; // keep the full-size raster and thumbnail rasters independent
}
@end
@implementation Sheet
@end

NSString *StageString(const Commands *c, float off, float len) {
    size_t o = (size_t)off, n = (size_t)len;
    if (o + n > c->textCount) return @"";
    return [[NSString alloc] initWithBytes:c->text + o length:n encoding:NSUTF8StringEncoding] ?: @"";
}

const float *StagePanel(const Commands *c, float x, float y) {
    const float *found = NULL;
    for (size_t i = 0; i + 1 < c->count; i += 2 + (size_t)c->words[i + 1]) {
        const float *a = c->words + i + 2;
        if ((int)c->words[i] == OP_GLASS && x >= a[1] && x < a[1] + a[3] && y >= a[2] && y < a[2] + a[4]) found = a;
    }
    return found;
}

NSArray<NSValue *> *StageBare(const Commands *c, float width) {
    NSMutableArray *found = [NSMutableArray new];
    for (size_t i = 0; i + 1 < c->count; i += 2 + (size_t)c->words[i + 1]) {
        const float *a = c->words + i + 2;
        if ((int)c->words[i] == OP_CONTROL && !StagePanel(c, a[2] + a[4] / 2, a[3] + a[5] / 2))
            [found addObject:[NSValue valueWithRect:NSMakeRect(a[2] / width, a[3] / CANVAS_H, a[4] / width, a[5] / CANVAS_H)]];
    }
    return found;
}

static float linear1(float c) { return c <= 0.04045f ? c / 12.92f : powf((c + 0.055f) / 1.055f, 2.4f); }
static simd_float4 linear4(const float *c, float a) { return simd_make_float4(linear1(c[0]), linear1(c[1]), linear1(c[2]), a); }

typedef void *(*OpenGPU)(const char *, const void *, size_t, void **);
typedef void *(*DrawGPU)(void *, uint32_t, uint32_t, uint32_t, uint32_t, const float *, uint32_t);
typedef void (*FreeGPU)(void *);
typedef bool (*PrepareGPU)(void *, unsigned, unsigned);
typedef float (*FixedScaleGPU)(unsigned, unsigned, float);
typedef void (*BudgetGPU)(void *, float, unsigned, float, float *, float *);

@implementation Renderer {
    id<MTLRenderPipelineState> _quad, _tri, _layer;
    id<MTLTexture> _white, _backdrop;
    NSMutableDictionary<NSString *, TextEntry *> *_texts;
    NSMutableDictionary<NSString *, id> *_images;
    NSMutableDictionary<NSString *, Mesh *> *_text3;
    NSMutableDictionary<NSString *, id> *_custom;
    NSMutableDictionary<NSNumber *, id<MTLTexture>> *_msaa;
    id<MTLLibrary> _library;
    uint64_t _frame, _meshSerial;
    BevyDraw _bevy;
    BevyQueue _legacyQueue;
    id<MTLCommandQueue> _legacy;
    id<MTLEvent> _ordering;
    uint64_t _timeline;
    void *_gpu;
    DrawGPU _drawGPU;
    FreeGPU _freeGPU;
    BudgetGPU _budgetGPU;
    FixedScaleGPU _fixedScaleGPU;
    PrepareGPU _prepareGPU;
    float _autoQuality, _autoScale, _renderCost;
    uint32_t _autoPixels;
    BOOL _warned;
}

- (id<MTLRenderPipelineState>)pipe:(NSString *)v fragment:(NSString *)f layer:(BOOL)layer {
    MTLRenderPipelineDescriptor *d = [MTLRenderPipelineDescriptor new];
    d.vertexFunction = [_library newFunctionWithName:v];
    d.fragmentFunction = [_library newFunctionWithName:f];
    d.rasterSampleCount = layer ? 1 : kSamples;
    MTLRenderPipelineColorAttachmentDescriptor *c = d.colorAttachments[0];
    c.pixelFormat = layer ? MTLPixelFormatBGRA8Unorm_sRGB : MTLPixelFormatBGRA8Unorm;
    if (!layer) {
        c.blendingEnabled = YES;
        c.sourceRGBBlendFactor = c.sourceAlphaBlendFactor = MTLBlendFactorOne;
        c.destinationRGBBlendFactor = c.destinationAlphaBlendFactor = MTLBlendFactorOneMinusSourceAlpha;
    }
    NSError *err = nil;
    id<MTLRenderPipelineState> p = [_device newRenderPipelineStateWithDescriptor:d error:&err];
    if (!p) fprintf(stderr, "stage: pipeline %s/%s: %s\n", v.UTF8String, f.UTF8String, err.localizedDescription.UTF8String);
    return p;
}

- (id<MTLTexture>)solid:(uint32_t)rgba {
    MTLTextureDescriptor *d = [MTLTextureDescriptor texture2DDescriptorWithPixelFormat:MTLPixelFormatRGBA8Unorm width:1 height:1 mipmapped:NO];
    id<MTLTexture> t = [_device newTextureWithDescriptor:d];
    [t replaceRegion:MTLRegionMake2D(0, 0, 1, 1) mipmapLevel:0 withBytes:&rgba bytesPerRow:4];
    return t;
}

- (BOOL)openGPU:(NSString *)folder {
    NSString *path = [folder stringByAppendingPathComponent:@"renderer.dylib"];
    void *lib = dlopen(path.fileSystemRepresentation, RTLD_NOW | RTLD_LOCAL);
    if (!lib) {
        fprintf(stderr, "stage: unable to load Stage renderer: %s\n", dlerror());
        return NO;
    }
    OpenGPU openGPU = dlsym(lib, "stage_metal_open");
    _drawGPU = dlsym(lib, "stage_metal_draw");
    _freeGPU = dlsym(lib, "stage_gpu_free");
    _budgetGPU = dlsym(lib, "stage_gpu_budget");
    _fixedScaleGPU = dlsym(lib, "stage_gpu_fixed_scale");
    _prepareGPU = dlsym(lib, "stage_gpu_prepare");
    NSString *code = [NSString stringWithContentsOfFile:[folder stringByAppendingPathComponent:@"stage.wgsl"]
                                              encoding:NSUTF8StringEncoding error:nil];
    NSString *pack = [@(getenv("STAGE_ROOT")) stringByAppendingPathComponent:@"engine/assets/coast.stagepack"];
    NSData *assets = [NSData dataWithContentsOfFile:pack options:NSDataReadingMappedIfSafe error:nil];
    if (!openGPU || !_drawGPU || !_freeGPU || !_budgetGPU || !_fixedScaleGPU || !_prepareGPU || !code || !assets) return NO;
    void *queue = NULL;
    _gpu = openGPU(code.UTF8String, assets.bytes, assets.length, &queue);
    _queue = (__bridge id<MTLCommandQueue>)queue;
    if (!_gpu || !_queue) return NO;
    return YES;
}

- (void)prepareEnvironment:(CGSize)pixels {
    if (_gpu && !_prepareGPU(_gpu, MIN(8192, round(pixels.width)), MIN(8192, round(pixels.height))))
        fprintf(stderr, "stage: could not prepare the audience render targets\n");
}

- (BOOL)hasEnvironments { return _gpu != NULL; }

- (void)sampleEnvironmentLoad:(float)load {
    if (_gpu) _budgetGPU(_gpu, load, _autoPixels, _renderCost, &_autoQuality, &_autoScale);
}

- (void)dealloc {
    if (_gpu) _freeGPU(_gpu);
}

// A mixed deck can still draw a legacy scene or a panel. Hand off ownership
// on the GPU in both directions. Neither queue blocks the main thread.
- (void)handoffFrom:(id<MTLCommandQueue>)src to:(id<MTLCommandQueue>)dst {
    if (src == dst) return;
    id<MTLCommandBuffer> give = [src commandBuffer], take = [dst commandBuffer];
    [give encodeSignalEvent:_ordering value:++_timeline];
    [give commit];
    [take encodeWaitForEvent:_ordering value:_timeline];
    [take commit];
}

- (instancetype)initWithEngine:(void *)engine {
    self = [super init];
    _legacyQueue = dlsym(engine, "stage_bevy_queue");
    _bevy = dlsym(engine, "stage_bevy_draw");
    if (!_legacyQueue || !_bevy) {
        fprintf(stderr, "stage: missing Bevy renderer symbols\n");
        return nil;
    }
    const char *folder = getenv("STAGE_GPU_DIR");
    if (folder) {
        if (![self openGPU:@(folder)]) {
            fprintf(stderr, "stage: could not initialize the Stage GPU renderer\n");
            return nil;
        }
    } else {
        _legacy = _queue = (__bridge id<MTLCommandQueue>)_legacyQueue();
    }
    _device = _queue.device;
    if (!_queue) return nil;
    _detail = 1;
    NSError *err = nil;
    id<MTLLibrary> lib = [_device newLibraryWithSource:@(kShaders) options:nil error:&err];
    if (!lib) {
        fprintf(stderr, "stage: shaders: %s\n", err.localizedDescription.UTF8String);
        return nil;
    }
    _library = lib;
    _quad = [self pipe:@"vs_quad" fragment:@"fs_quad" layer:NO];
    _tri = [self pipe:@"vs_tri" fragment:@"fs_tri" layer:NO];
    _layer = [self pipe:@"vs_full" fragment:@"fs_layer" layer:YES];
    if (!_quad || !_tri || !_layer) return nil;
    _white = [self solid:0xffffffff];
    _views = [NSMutableDictionary new];
    _texts = [NSMutableDictionary new];
    _images = [NSMutableDictionary new];
    _text3 = [NSMutableDictionary new];
    _custom = [NSMutableDictionary new];
    _msaa = [NSMutableDictionary new];
    return self;
}

- (void)beginFrame {
    _frame++;
    if (_frame % 240 != 0) return;
    for (NSString *k in _texts.allKeys)
        if (_frame - _texts[k]->used > 600) [_texts removeObjectForKey:k];
}

- (id<MTLTexture>)texture:(MTLPixelFormat)fmt w:(NSUInteger)w h:(NSUInteger)h samples:(NSUInteger)samples mips:(BOOL)mips
              transient:(BOOL)transient {
    MTLTextureDescriptor *d = [MTLTextureDescriptor texture2DDescriptorWithPixelFormat:fmt width:MAX(w, 1) height:MAX(h, 1) mipmapped:mips];
    d.usage = MTLTextureUsageRenderTarget | (transient ? 0 : MTLTextureUsageShaderRead);
    d.storageMode = transient ? MTLStorageModeMemoryless : MTLStorageModePrivate;
    if (samples > 1) {
        d.textureType = MTLTextureType2DMultisample;
        d.sampleCount = samples;
    }
    return [_device newTextureWithDescriptor:d];
}

- (id<MTLTexture>)target:(id<MTLTexture>)old width:(NSUInteger)w height:(NSUInteger)h {
    if (old && old.width == w && old.height == h) return old;
    return [self texture:MTLPixelFormatBGRA8Unorm w:w h:h samples:1 mips:NO transient:NO];
}

#pragma mark Text

static NSFontWeight weightOf(float w) {
    static const NSFontWeight table[] = {-0.8, -0.6, -0.4, 0, 0.23, 0.3, 0.4, 0.56, 0.62};
    int i = (int)roundf(w / 100) - 1;
    return table[i < 0 ? 0 : i > 8 ? 8 : i];
}

static NSFont *fontOf(NSString *name, float size, float weight) {
    NSFontWeight w = weightOf(weight);
    NSFont *base = [NSFont systemFontOfSize:size weight:w];
    NSDictionary *designs = @{@"rounded" : NSFontDescriptorSystemDesignRounded, @"serif" : NSFontDescriptorSystemDesignSerif,
                              @"mono" : NSFontDescriptorSystemDesignMonospaced};
    if (name.length == 0) return base;
    if (designs[name]) return [NSFont fontWithDescriptor:[base.fontDescriptor fontDescriptorWithDesign:designs[name]] size:size] ?: base;
    NSFontDescriptor *d = [NSFontDescriptor fontDescriptorWithFontAttributes:@{
        NSFontFamilyAttribute : name, NSFontTraitsAttribute : @{NSFontWeightTrait : @(w)}}];
    return [NSFont fontWithDescriptor:d size:size] ?: base;
}

static CTFramesetterRef framesetter(NSString *s, NSString *font, float size, float weight, int align, float leading, float tracking,
                                    NSFont **outFont) {
    NSFont *f = fontOf(font, size, weight);
    if (outFont) *outFont = f;
    NSMutableParagraphStyle *p = [NSMutableParagraphStyle new];
    p.alignment = align == 1 ? NSTextAlignmentCenter : align == 2 ? NSTextAlignmentRight : NSTextAlignmentLeft;
    p.minimumLineHeight = p.maximumLineHeight = size * leading;
    p.lineBreakStrategy = NSLineBreakStrategyPushOut;
    NSAttributedString *a = [[NSAttributedString alloc] initWithString:s attributes:@{
        NSFontAttributeName : f, NSParagraphStyleAttributeName : p, NSKernAttributeName : @(tracking * size),
        (id)kCTForegroundColorFromContextAttributeName : @YES}];
    return CTFramesetterCreateWithAttributedString((CFAttributedStringRef)a);
}

static CGSize fit(CTFramesetterRef fs, float maxw) {
    CGSize s = CTFramesetterSuggestFrameSizeWithConstraints(fs, CFRangeMake(0, 0), NULL, CGSizeMake(maxw > 0 ? maxw : 1e5, 1e5), NULL);
    return CGSizeMake(ceil(s.width + 1), ceil(s.height));
}

- (CGSize)measure:(const float *)a text:(const uint8_t *)text length:(size_t)n {
    Commands c = {.text = text, .textCount = n};
    CTFramesetterRef fs = framesetter(StageString(&c, a[6], a[7]), StageString(&c, a[8], a[9]), a[1], a[2], 0, a[4], a[5], NULL);
    CGSize s = fit(fs, a[3]);
    CFRelease(fs);
    return s;
}

- (id<MTLTexture>)bitmap:(NSUInteger)w h:(NSUInteger)h draw:(void (^)(CGContextRef))draw {
    w = MIN(MAX(w, 1), 8192);
    h = MIN(MAX(h, 1), 8192);
    NSMutableData *px = [NSMutableData dataWithLength:w * h * 4];
    CGColorSpaceRef space = CGColorSpaceCreateWithName(kCGColorSpaceSRGB);
    CGContextRef ctx = CGBitmapContextCreate(px.mutableBytes, w, h, 8, w * 4, space, kCGImageAlphaPremultipliedFirst | kCGBitmapByteOrder32Little);
    CGColorSpaceRelease(space);
    draw(ctx);
    CGContextRelease(ctx);
    MTLTextureDescriptor *d = [MTLTextureDescriptor texture2DDescriptorWithPixelFormat:MTLPixelFormatBGRA8Unorm width:w height:h mipmapped:NO];
    id<MTLTexture> t = [_device newTextureWithDescriptor:d];
    [t replaceRegion:MTLRegionMake2D(0, 0, w, h) mipmapLevel:0 withBytes:px.bytes bytesPerRow:w * 4];
    return t;
}

static const float kMargin = 0.35f; // of the type size, so overhanging glyphs are not cut

- (void)raster:(TextEntry *)e string:(NSString *)s font:(NSString *)font args:(const float *)a scale:(float)scale {
    float size = a[6], pad = size * kMargin;
    NSFont *f = nil;
    CTFramesetterRef fs = framesetter(s, font, size, a[7], (int)a[8], a[10], a[11], &f);
    CGSize box = fit(fs, a[9]);
    e->size = box;
    e->scale = scale;
    CGPathRef path = CGPathCreateWithRect(CGRectMake(pad, pad, box.width, box.height + 4), NULL);
    CTFrameRef frame = CTFramesetterCreateFrame(fs, CFRangeMake(0, 0), path, NULL);
    NSArray *lines = (__bridge NSArray *)CTFrameGetLines(frame);
    e->color = NO;
    if (lines.count) {
        CGPoint o;
        CTFrameGetLineOrigins(frame, CFRangeMake(0, 1), &o);
        e->ascent = box.height + 4 - o.y;
        for (id line in lines)
            for (id run in (__bridge NSArray *)CTLineGetGlyphRuns((__bridge CTLineRef)line)) {
                NSDictionary *at = (__bridge NSDictionary *)CTRunGetAttributes((__bridge CTRunRef)run);
                CTFontRef rf = (__bridge CTFontRef)at[(id)kCTFontAttributeName];
                if (rf && (CTFontGetSymbolicTraits(rf) & kCTFontTraitColorGlyphs)) e->color = YES;
            }
    }
    NSUInteger pw = ceil((box.width + pad * 2) * scale), ph = ceil((box.height + pad * 2) * scale);
    e->tex = [self bitmap:pw h:ph draw:^(CGContextRef ctx) {
        CGContextScaleCTM(ctx, scale, scale);
        CGContextTranslateCTM(ctx, 0, ph / scale - (box.height + pad * 2));
        CGContextSetShouldSmoothFonts(ctx, false);
        CGContextSetRGBFillColor(ctx, 1, 1, 1, 1);
        CTFrameDraw(frame, ctx);
    }];
    CFRelease(frame);
    CGPathRelease(path);
    CFRelease(fs);
}

#pragma mark Sheets

- (Sheet *)sheet:(float)cw h:(float)ch pw:(NSUInteger)pw ph:(NSUInteger)ph {
    Sheet *s = [Sheet new];
    s->quads = [NSMutableData new];
    s->tris = [NSMutableData new];
    s->batches = [NSMutableArray new];
    s->clips = [NSMutableArray new];
    s->view = simd_make_float4(cw, ch, ph / ch, 0);
    s->pw = pw;
    s->ph = ph;
    s->clip = (MTLScissorRect){0, 0, pw, ph};
    s->alpha = 1;
    return s;
}

static Batch *batch(Sheet *s, BatchKind kind, id<MTLTexture> tex, NSUInteger start) {
    Batch *b = s->batches.lastObject;
    BOOL same = b && b->kind == kind && kind != BATCH_SHADER && (b->tex == tex || !tex || !b->tex) &&
                memcmp(&b->clip, &s->clip, sizeof s->clip) == 0;
    if (same) {
        if (tex) b->tex = tex;
        return b;
    }
    b = [Batch new];
    b->kind = kind;
    b->tex = tex;
    b->clip = s->clip;
    b->start = start;
    [s->batches addObject:b];
    return b;
}

static void push(Sheet *s, Quad2 q, id<MTLTexture> tex) {
    NSUInteger at = s->quads.length / sizeof(Quad2);
    batch(s, BATCH_QUADS, tex, at)->count++;
    q.c0 *= s->alpha;
    q.c1 *= s->alpha;
    q.edge *= s->alpha;
    [s->quads appendBytes:&q length:sizeof q];
}

static Quad2 quad(const float *m, float dx, float dy, float w, float h) {
    Quad2 q = {0};
    q.m = simd_make_float4(m[0], m[1], m[2], m[3]);
    q.place = simd_make_float4(m[4] + m[0] * dx + m[2] * dy, m[5] + m[1] * dx + m[3] * dy, w, h);
    return q;
}
static simd_float4 premul(const float *c) { return simd_make_float4(c[0] * c[3], c[1] * c[3], c[2] * c[3], c[3]); }

- (void)text:(const float *)a commands:(const Commands *)c sheet:(Sheet *)s {
    NSString *str = StageString(c, a[16], a[17]), *font = StageString(c, a[18], a[19]);
    if (str.length == 0 || a[6] <= 0) return;
    NSString *key = [NSString stringWithFormat:@"%u|%g|%g|%g|%g|%g|%g|%@|%@", s->textCache, a[6], a[7], a[8], a[9], a[10], a[11], font, str];
    float scale = s->view.z * MAX(hypotf(a[0], a[1]), 1e-3f);
    TextEntry *e = _texts[key];
    if (!e) {
        e = [TextEntry new];
        e->scale = 0;
        e->wanted = scale;
        _texts[key] = e;
    }
    BOOL exact = fabsf(e->scale - scale) < scale * 0.002f;
    BOOL steady = fabsf(e->wanted - scale) < scale * 0.0005f;
    if (!exact && (steady || e->scale < scale * 0.7f || e->scale > scale * 1.7f)) [self raster:e string:str font:font args:a scale:scale];
    e->wanted = scale;
    e->used = _frame;
    if (e->size.width < 0.5) return;
    float w = e->size.width, h = e->size.height;
    float dx = a[8] == 0 ? w / 2 : a[8] == 2 ? -w / 2 : 0;
    float dy = a[20] == 0 ? h / 2 : a[20] == 1 ? 0 : h / 2 - e->ascent;
    Quad2 q = quad(a, dx, dy, e->tex.width / e->scale, e->tex.height / e->scale);
    // Text at rest lands on whole pixels; text in motion stays smooth.
    if (a[1] == 0 && e->x == q.place.x && e->y == q.place.y) {
        float px = s->view.z, left = (q.place.x - q.place.z / 2) * px, top = (q.place.y - q.place.w / 2) * px;
        q.place.x += (roundf(left) - left) / px;
        q.place.y += (roundf(top) - top) / px;
    }
    e->x = quad(a, dx, dy, 0, 0).place.x;
    e->y = quad(a, dx, dy, 0, 0).place.y;
    q.p.x = 3;
    q.q.x = e->color;
    q.c0 = e->color ? simd_make_float4(1, 1, 1, a[15]) : premul(a + 12);
    push(s, q, e->tex);
}

- (void)symbol:(NSString *)name size:(float)size weight:(float)weight color:(const float *)col at:(const float *)m sheet:(Sheet *)s {
    float scale = s->view.z * hypotf(m[0], m[1]);
    float raster = exp2f(ceilf(log2f(MAX(size * scale, 8)) * 4) / 4);
    NSString *key = [NSString stringWithFormat:@"sym|%@|%g|%g", name, raster, weight];
    id<MTLTexture> tex = _images[key];
    if (!tex) {
        NSImage *img = [NSImage imageWithSystemSymbolName:name accessibilityDescription:nil];
        img = [img imageWithSymbolConfiguration:[NSImageSymbolConfiguration configurationWithPointSize:raster weight:weightOf(weight)]];
        if (!img) fprintf(stderr, "stage: no SF Symbol named %s\n", name.UTF8String);
        CGSize sz = img ? img.size : CGSizeMake(1, 1);
        tex = [self bitmap:ceil(sz.width) + 4 h:ceil(sz.height) + 4 draw:^(CGContextRef ctx) {
            [NSGraphicsContext saveGraphicsState];
            NSGraphicsContext.currentContext = [NSGraphicsContext graphicsContextWithCGContext:ctx flipped:NO];
            [img drawInRect:NSMakeRect(2, 2, sz.width, sz.height)];
            [NSGraphicsContext restoreGraphicsState];
        }];
        _images[key] = tex;
    }
    float k = size / raster;
    Quad2 q = quad(m, 0, 0, tex.width * k, tex.height * k);
    q.p.x = 3;
    q.c0 = premul(col);
    push(s, q, tex);
}

- (id<MTLTexture>)image:(NSString *)path resources:(ViewResources *)res {
    if (!path.isAbsolutePath) path = [res.directory stringByAppendingPathComponent:path];
    id hit = _images[path];
    if (hit) return hit == NSNull.null ? nil : hit;
    NSData *data = [NSData dataWithContentsOfFile:path];
    NSBitmapImageRep *rep = data ? [NSBitmapImageRep imageRepWithData:data] : nil;
    if (!rep) {
        fprintf(stderr, "stage: cannot read image %s\n", path.UTF8String);
        _images[path] = NSNull.null;
        return nil;
    }
    id<MTLTexture> t = [self bitmap:rep.pixelsWide h:rep.pixelsHigh draw:^(CGContextRef ctx) {
        CGContextDrawImage(ctx, CGRectMake(0, 0, CGBitmapContextGetWidth(ctx), CGBitmapContextGetHeight(ctx)), rep.CGImage);
    }];
    _images[path] = t;
    return t;
}

static NSString *const kCustomHead =
    @"#include <metal_stdlib>\nusing namespace metal;\n"
     "struct Frame { float2 size; float time; float scale; float p[16]; };\n"
     "struct FI { float4 pos [[position]]; float2 local; float2 uv; uint id [[flat]]; };\n"
     "constexpr sampler smp(filter::linear, address::clamp_to_edge);\n";
static NSString *const kCustomTail =
    @"\nfragment float4 fs_custom(FI in [[stage_in]], constant Frame &frame [[buffer(2)]],"
     " texture2d<float> a [[texture(0)]], texture2d<float> b [[texture(1)]]) {"
     " return shade(in.uv, in.uv * frame.size, frame, a, b); }\n";

- (id<MTLRenderPipelineState>)custom:(NSString *)src {
    id hit = _custom[src];
    if (hit) return hit == NSNull.null ? nil : hit;
    NSError *err = nil;
    id<MTLLibrary> lib = [_device newLibraryWithSource:[NSString stringWithFormat:@"%@#line 1\n%@%@", kCustomHead, src, kCustomTail] options:nil error:&err];
    if (!lib) {
        fprintf(stderr, "stage: slide shader did not compile:\n%s\n", err.localizedDescription.UTF8String);
        _custom[src] = NSNull.null;
        return nil;
    }
    MTLRenderPipelineDescriptor *d = [MTLRenderPipelineDescriptor new];
    d.vertexFunction = [_library newFunctionWithName:@"vs_quad"];
    d.fragmentFunction = [lib newFunctionWithName:@"fs_custom"];
    d.rasterSampleCount = kSamples;
    MTLRenderPipelineColorAttachmentDescriptor *c = d.colorAttachments[0];
    c.pixelFormat = MTLPixelFormatBGRA8Unorm;
    c.blendingEnabled = YES;
    c.sourceRGBBlendFactor = c.sourceAlphaBlendFactor = MTLBlendFactorOne;
    c.destinationRGBBlendFactor = c.destinationAlphaBlendFactor = MTLBlendFactorOneMinusSourceAlpha;
    id<MTLRenderPipelineState> p = [_device newRenderPipelineStateWithDescriptor:d error:&err];
    if (!p) fprintf(stderr, "stage: slide shader: %s\n", err.localizedDescription.UTF8String);
    _custom[src] = p ?: (id)NSNull.null;
    return p;
}

- (void)flush:(Sheet *)s to:(id<MTLTexture>)target clear:(MTLClearColor)clear buffer:(id<MTLCommandBuffer>)cb {
    NSNumber *key = @(target.width * 100000 + target.height);
    id<MTLTexture> ms = _msaa[key];
    if (!ms) {
        if (_msaa.count > 12) [_msaa removeAllObjects];
        ms = _msaa[key] = [self texture:MTLPixelFormatBGRA8Unorm w:target.width h:target.height samples:kSamples mips:NO transient:YES];
    }
    MTLRenderPassDescriptor *rp = [MTLRenderPassDescriptor new];
    rp.colorAttachments[0].texture = ms;
    rp.colorAttachments[0].resolveTexture = target;
    rp.colorAttachments[0].loadAction = MTLLoadActionClear;
    rp.colorAttachments[0].storeAction = MTLStoreActionMultisampleResolve;
    rp.colorAttachments[0].clearColor = clear;
    id<MTLRenderCommandEncoder> e = [cb renderCommandEncoderWithDescriptor:rp];
    id<MTLBuffer> qb = s->quads.length ? [_device newBufferWithBytes:s->quads.bytes length:s->quads.length options:0] : nil;
    id<MTLBuffer> tb = s->tris.length ? [_device newBufferWithBytes:s->tris.bytes length:s->tris.length options:0] : nil;
    for (Batch *b in s->batches) {
        if (b->count == 0 || b->clip.width == 0 || b->clip.height == 0) continue;
        [e setScissorRect:b->clip];
        [e setVertexBytes:&s->view length:16 atIndex:1];
        if (b->kind == BATCH_TRIS) {
            [e setRenderPipelineState:_tri];
            [e setVertexBuffer:tb offset:0 atIndex:0];
            [e drawPrimitives:MTLPrimitiveTypeTriangle vertexStart:b->start vertexCount:b->count];
            continue;
        }
        [e setRenderPipelineState:b->kind == BATCH_SHADER ? b->pipe : _quad];
        [e setVertexBuffer:qb offset:0 atIndex:0];
        [e setFragmentBuffer:qb offset:0 atIndex:0];
        [e setFragmentTexture:b->tex ?: _white atIndex:0];
        [e setFragmentTexture:b->tex2 ?: _white atIndex:1];
        if (b->kind == BATCH_SHADER) [e setFragmentBytes:b->frame length:sizeof b->frame atIndex:2];
        [e drawPrimitives:MTLPrimitiveTypeTriangleStrip vertexStart:0 vertexCount:4 instanceCount:b->count baseInstance:b->start];
    }
    [e endEncoding];
}

static size_t skipTo(const Commands *c, size_t i, int open, int close) {
    int depth = 0;
    while (i + 1 < c->count) {
        int op = (int)c->words[i];
        if (op == open) depth++;
        if (op == close && --depth == 0) return i;
        i += 2 + (size_t)c->words[i + 1];
    }
    return c->count;
}

- (void)draw:(Commands)cmds resources:(ViewResources *)res base:(id<MTLTexture>)base overlay:(id<MTLTexture>)overlay
      buffer:(id<MTLCommandBuffer>)cb usedOverlay:(BOOL *)used {
    res.nextTarget = 0;
    res.environment = (EnvironmentFrame){0};
    if (_gpu && res.live) {
        uint32_t pixels = (uint32_t)(base.width * base.height);
        float cost = renderCost(cmds);
        if (_autoPixels != pixels || _renderCost != cost) {
            _autoPixels = pixels;
            _renderCost = cost;
            [self sampleEnvironmentLoad:-1];
        }
    }
    [res.scenes removeAllObjects];
    float cw = CANVAS_H * base.width / base.height;
    Sheet *top = overlay ? [self sheet:cw h:CANVAS_H pw:overlay.width ph:overlay.height] : nil;
    Sheet *s = [self sheet:cw h:CANVAS_H pw:base.width ph:base.height];
    [self walk:&cmds from:0 to:cmds.count sheet:s overlay:top resources:res replay:NO];
    if (!res.live || !res.environment.width) res->still = nil;
    [self flush:s to:base clear:MTLClearColorMake(0, 0, 0, 1) buffer:cb];
    if (top)
        for (GlassGhost *g in _ghosts) {
            Commands old = {g->words.bytes, g->words.length / sizeof(float), g->text.bytes, g->text.length};
            top->alpha = g->alpha;
            [self walk:&old from:0 to:old.count sheet:top overlay:nil resources:res replay:NO];
            top->alpha = 1;
        }
    BOOL any = top && top->batches.count > 0;
    if (any) [self flush:top to:overlay clear:MTLClearColorMake(0, 0, 0, 0) buffer:cb];
    if (used) *used = any;
}

- (void)mirror:(Commands)cmds resources:(ViewResources *)res target:(id<MTLTexture>)target buffer:(id<MTLCommandBuffer>)cb {
    float cw = CANVAS_H * target.width / target.height;
    Sheet *s = [self sheet:cw h:CANVAS_H pw:target.width ph:target.height];
    [self walk:&cmds from:0 to:cmds.count sheet:s overlay:nil resources:res replay:YES];
    [self flush:s to:target clear:MTLClearColorMake(0, 0, 0, 1) buffer:cb];
}

- (void)brightness:(Commands)cmds under:(NSArray<NSValue *> *)places resources:(ViewResources *)res buffer:(id<MTLCommandBuffer>)cb
              then:(void (^)(double))then {
    const NSUInteger w = 128, h = 72;
    _backdrop = [self target:_backdrop width:w height:h];
    Sheet *s = [self sheet:CANVAS_H * w / h h:CANVAS_H pw:w ph:h];
    s->plain = YES;
    [self walk:&cmds from:0 to:cmds.count sheet:s overlay:nil resources:res replay:YES];
    [self flush:s to:_backdrop clear:MTLClearColorMake(0, 0, 0, 1) buffer:cb];
    id<MTLBuffer> pixels = [_device newBufferWithLength:w * h * 4 options:MTLResourceStorageModeShared];
    id<MTLBlitCommandEncoder> copy = [cb blitCommandEncoder];
    [copy copyFromTexture:_backdrop sourceSlice:0 sourceLevel:0 sourceOrigin:MTLOriginMake(0, 0, 0) sourceSize:MTLSizeMake(w, h, 1)
                 toBuffer:pixels destinationOffset:0 destinationBytesPerRow:w * 4 destinationBytesPerImage:w * h * 4];
    [copy endEncoding];
    [cb addCompletedHandler:^(id<MTLCommandBuffer> b) {
        const uint8_t *px = pixels.contents;
        double sum = 0, n = 0;
        for (NSValue *v in places) {
            NSRect r = v.rectValue;
            int x0 = MAX(floor(NSMinX(r) * w), 0), x1 = MIN(ceil(NSMaxX(r) * w), w);
            int y0 = MAX(floor(NSMinY(r) * h), 0), y1 = MIN(ceil(NSMaxY(r) * h), h);
            for (int y = y0; y < y1; y++)
                for (int x = x0; x < x1; x++, n++) {
                    const uint8_t *q = px + (y * w + x) * 4; // blue, green, red
                    sum += (0.0722 * q[0] + 0.7152 * q[1] + 0.2126 * q[2]) / 255;
                }
        }
        then(n && !b.error ? sum / n : 1);
    }];
}

- (void)walk:(const Commands *)c from:(size_t)i to:(size_t)end sheet:(Sheet *)base overlay:(Sheet *)top
    resources:(ViewResources *)res replay:(BOOL)replay {
    base->textCache = replay ? UINT32_MAX : res.viewID;
    if (top) top->textCache = base->textCache;
    Sheet *s = base;
    while (i + 1 < end) {
        int op = (int)c->words[i];
        size_t n = (size_t)c->words[i + 1];
        const float *a = c->words + i + 2;
        if (i + 2 + n > end) break;
        size_t next = i + 2 + n;
        if (s->plain && (op == OP_TEXT || op == OP_SYMBOL || op == OP_CONTROL || op == OP_GLASS)) {
            i = op == OP_GLASS ? MIN(skipTo(c, i, OP_GLASS, OP_GLASS_END) + 2, end) : next;
            continue;
        }
        switch (op) {
            case OP_RECT: {
                Quad2 q = quad(a, 0, 0, a[6], a[7]);
                q.c0 = premul(a + 9);
                q.c1 = premul(a + 13);
                q.edge = premul(a + 19);
                q.p = simd_make_float4(0, a[8], a[18], a[23]);
                q.q.x = a[17];
                push(s, q, nil);
                break;
            }
            case OP_ARC: {
                Quad2 q = quad(a, 0, 0, a[6] * 2, a[6] * 2);
                q.c0 = premul(a + 10);
                q.p.x = 2;
                q.q = simd_make_float4(a[8], a[9], a[7], 0);
                push(s, q, nil);
                break;
            }
            case OP_LINE: {
                float dx = a[2] - a[0], dy = a[3] - a[1], len = hypotf(dx, dy);
                float ux = len > 1e-5f ? dx / len : 1, uy = len > 1e-5f ? dy / len : 0;
                float m[6] = {ux, uy, -uy, ux, (a[0] + a[2]) / 2, (a[1] + a[3]) / 2};
                Quad2 q = quad(m, 0, 0, len + a[4], a[4]);
                q.c0 = q.c1 = premul(a + 5);
                q.p.y = a[4] / 2;
                push(s, q, nil);
                break;
            }
            case OP_TRI: {
                NSUInteger at = s->tris.length / sizeof(Tri2);
                batch(s, BATCH_TRIS, nil, at)->count += 3;
                simd_float4 col = premul(a + 6) * s->alpha;
                for (int k = 0; k < 3; k++) {
                    Tri2 t = {a[k * 2], a[k * 2 + 1], col.x, col.y, col.z, col.w};
                    [s->tris appendBytes:&t length:sizeof t];
                }
                break;
            }
            case OP_TEXT: [self text:a commands:c sheet:s]; break;
            case OP_SYMBOL: [self symbol:StageString(c, a[12], a[13]) size:a[6] weight:a[7] color:a + 8 at:a sheet:s]; break;
            case OP_MASK: {
                id<MTLTexture> t = [self image:StageString(c, a[12], a[13]) resources:res];
                if (!t) break;
                Quad2 q = quad(a, 0, 0, a[6], a[7]);
                q.p.x = 3; // Same alpha mask as monochrome text.
                q.c0 = premul(a + 8);
                push(s, q, t);
                break;
            }
            case OP_IMAGE:
            case OP_LAYER:
            case OP_VIEW: {
                id<MTLTexture> t = op == OP_IMAGE ? [self image:StageString(c, a[11], a[12]) resources:res]
                                 : op == OP_LAYER ? res.layers[@((uint32_t)a[10])]
                                                  : _views[@((uint32_t)a[10])];
                if (!t) break;
                float w = a[6], h = a[7];
                if (op == OP_IMAGE && a[10] == 1) { // fit inside, keeping proportions
                    float k = MIN(w / t.width, h / t.height);
                    w = t.width * k;
                    h = t.height * k;
                }
                Quad2 q = quad(a, 0, 0, w, h);
                q.c0 = simd_make_float4(1, 1, 1, a[9]);
                q.p = simd_make_float4(4, a[8], 0, 0);
                push(s, q, t);
                break;
            }
            case OP_SHADER: {
                id<MTLRenderPipelineState> p = [self custom:StageString(c, a[8], a[9])];
                Quad2 q = quad(a, 0, 0, a[6], a[7]);
                q.p.x = 4;
                if (!p) {
                    q.p.x = 0;
                    q.c0 = q.c1 = simd_make_float4(1, 0, 1, 1);
                    push(s, q, nil);
                    break;
                }
                NSUInteger at = s->quads.length / sizeof(Quad2);
                Batch *b = batch(s, BATCH_SHADER, res.layers[@((uint32_t)a[10])], at);
                b->tex2 = res.layers[@((uint32_t)a[11])];
                b->pipe = p;
                b->count = 1;
                b->frame[0] = a[6];
                b->frame[1] = a[7];
                b->frame[2] = a[12];
                b->frame[3] = s->view.z;
                memcpy(b->frame + 4, a + 13, 16 * sizeof(float));
                [s->quads appendBytes:&q length:sizeof q];
                break;
            }
            case OP_CLIP: {
                [s->clips addObject:[NSValue valueWithBytes:&s->clip objCType:@encode(MTLScissorRect)]];
                float k = s->view.z;
                float x0 = MAX(a[0] * k, s->clip.x), y0 = MAX(a[1] * k, s->clip.y);
                float x1 = MIN((a[0] + a[2]) * k, s->clip.x + s->clip.width), y1 = MIN((a[1] + a[3]) * k, s->clip.y + s->clip.height);
                s->clip = x1 > x0 && y1 > y0 ? (MTLScissorRect){x0, y0, x1 - x0, y1 - y0} : (MTLScissorRect){0, 0, 0, 0};
                break;
            }
            case OP_UNCLIP:
                if (s->clips.count) {
                    [s->clips.lastObject getValue:&s->clip];
                    [s->clips removeLastObject];
                }
                break;
            case OP_MESHDATA:
                if (!replay && n >= 3) res.meshes[@((uint32_t)a[0])] = [self mesh:a count:n];
                break;
            case OP_ENVIRONMENT: {
                if (n != 29 || a[2] <= 0 || a[3] <= 0 || a[5] <= 0) break;
                id<MTLTexture> t = replay ? res.scenes[@(i)] : nil;
                if (!replay && _gpu) {
                    float params[23];
                    memcpy(params, a + 7, 22 * sizeof(float));
                    float factor = 1;
                    BOOL automatic = params[1] < 0;
                    if (automatic) {
                        // Stills and thumbnails never inherit live presentation load.
                        params[1] = res.live ? _autoQuality : 2;
                        if (res.live) factor = _autoScale;
                    } else if (res.live) {
                        factor = _fixedScaleGPU(roundf(a[2]*s->view.z),roundf(a[3]*s->view.z),params[1]);
                    }
                    // Reconstruct directly into display pixels. Shrink the
                    // history buffers only at the emergency scale levels.
                    float outputScale = fminf(1, factor / 0.76f);
                    params[22] = factor / outputScale;
                    float px = s->view.z * outputScale;
                    if (!res.live && a[3] * px < 540) params[1] = 0;
                    uint32_t w = (uint32_t)fminf(8192, fmaxf(1, roundf(a[2] * px)));
                    uint32_t h = (uint32_t)fminf(8192, fmaxf(1, roundf(a[3] * px)));
                    uint32_t kind = (uint32_t)a[6];
                    uint32_t slot = (uint32_t)res.nextTarget++ * 8 + res.viewID;
                    // Only the first live target owns this cached picture. Wait
                    // four jitter cycles for a paused shot to converge. Glass,
                    // text and the presenter mirror keep updating independently.
                    BOOL first = res.live && slot == res.viewID;
                    if (first) {
                        if (res->still.width != w || res->still.height != h || res->lastKind != kind ||
                            memcmp(res->lastEnvironment, params, sizeof params)) {
                            memcpy(res->lastEnvironment, params, sizeof params);
                            res->lastKind = kind;
                            res->sameFrames = 0;
                        }
                        if (res->sameFrames >= 64) t = res->still;
                        else res->sameFrames++;
                    }
                    BOOL held = t != nil;
                    if (!t) t = (__bridge id<MTLTexture>)_drawGPU(_gpu, slot, kind, w, h, params, 23);
                    if (first) res->still = t;
                    if (res.live && (!res.environment.width || (automatic && !res.environment.automatic)))
                        res.environment = (EnvironmentFrame){w, h, (uint32_t)params[1], factor, params[0], automatic, held};
                    if (top && t) res.scenes[@(i)] = t;
                }
                if (!t) {
                    if (!_warned) fprintf(stderr, "stage: environment unavailable, check the deck's environments file and GPU logs\n");
                    _warned = YES;
                    break;
                }
                float m[6] = {1, 0, 0, 1, a[0]+a[2]/2, a[1]+a[3]/2};
                Quad2 q = quad(m, 0, 0, a[2], a[3]);
                q.c0 = simd_make_float4(1, 1, 1, a[5]);
                q.p = simd_make_float4(4, a[4], 0, 0);
                push(s, q, t);
                break;
            }
            case OP_SCENE: {
                if (n != 52) break;
                size_t stop = skipTo(c, i, OP_SCENE, OP_SCENE_END);
                float w = a[2], h = a[3];
                // The mirror runs on the same queue before the next audience
                // frame. Each camera still has its own texture, even in a split.
                id<MTLTexture> t = replay ? res.scenes[@(i)] :
                    [self scene:c args:a from:next to:stop pw:lroundf(w * s->view.z * _detail) ph:lroundf(h * s->view.z * _detail) resources:res];
                if (!replay && t) res.scenes[@(i)] = t;
                float m[6] = {1, 0, 0, 1, a[0] + w / 2, a[1] + h / 2};
                Quad2 q = quad(m, 0, 0, w, h);
                q.c0 = simd_make_float4(1, 1, 1, a[5]);
                q.p = simd_make_float4(4, a[4], 0, 0);
                if (t) push(s, q, t);
                next = MIN(stop + 2, end);
                break;
            }
            case OP_LAYER_BEGIN: {
                size_t stop = skipTo(c, i, OP_LAYER_BEGIN, OP_LAYER_END);
                next = MIN(stop + 2, end);
                if (replay) break; // shaders and panels can sample the original layer
                NSNumber *key = @((uint32_t)a[0]);
                NSUInteger pw = lroundf(a[1] * s->view.z), ph = lroundf(a[2] * s->view.z);
                id<MTLTexture> t = res.layers[key];
                if (!t || t.width != pw || t.height != ph)
                    t = res.layers[key] = [self texture:MTLPixelFormatBGRA8Unorm w:pw h:ph samples:1 mips:YES transient:NO];
                Sheet *sub = [self sheet:a[1] h:a[2] pw:t.width ph:t.height];
                [self walk:c from:i + 2 + n to:stop sheet:sub overlay:nil resources:res replay:NO];
                // Submit the layer before a subsequent Bevy scene can sample it.
                // The window composite is submitted last, on the same queue.
                id<MTLCommandBuffer> layer = [_queue commandBuffer];
                [self flush:sub to:t clear:MTLClearColorMake(0, 0, 0, 0) buffer:layer];
                if (t.mipmapLevelCount > 1) {
                    id<MTLBlitCommandEncoder> blit = [layer blitCommandEncoder];
                    [blit generateMipmapsForTexture:t];
                    [blit endEncoding];
                }
                [layer commit];
                break;
            }
            case OP_GLASS:
                if (top) {
                    s = top;
                    NSNumber *shown = _glassAlpha[@((uint32_t)a[0])];
                    s->alpha = shown ? shown.floatValue : 1;
                } else {
                    float m[6] = {1, 0, 0, 1, a[1] + a[3] / 2, a[2] + a[4] / 2};
                    Quad2 q = quad(m, 0, 0, a[3], a[4]);
                    BOOL dark = a[11] > 0.5;
                    q.c0 = q.c1 = dark ? simd_make_float4(0.07, 0.08, 0.10, 0.62) : simd_make_float4(0.62, 0.62, 0.62, 0.62);
                    q.edge = simd_make_float4(0.35, 0.35, 0.35, 0.35);
                    q.p = simd_make_float4(0, a[5], 1.5, 0);
                    push(s, q, nil);
                }
                break;
            case OP_GLASS_END:
                if (top) top->alpha = 1;
                s = base;
                break;
            case OP_CONTROL:
                if (!top) [self standIn:a commands:c sheet:s];
                break;
            default: break;
        }
        i = next;
    }
}

// A flat drawing of a native control, for previews and image export.
- (void)standIn:(const float *)a commands:(const Commands *)c sheet:(Sheet *)s {
    int kind = (int)a[1];
    float x = a[2], y = a[3], w = a[4], h = a[5];
    const float *panel = StagePanel(c, x + w / 2, y + h / 2);
    BOOL dark = panel ? panel[11] > 0.5 : _dark;
    float tint[4] = {a[13], a[14], a[15], a[16]};
    simd_float4 white = simd_make_float4(1, 1, 1, 1);
    simd_float4 accent = a[16] > 0 ? premul(tint) : simd_make_float4(0.0, 0.48, 1.0, 1);
    simd_float4 track = dark ? simd_make_float4(0.17, 0.17, 0.17, 0.17) : simd_make_float4(0, 0, 0, 0.1);
    simd_float4 ink = dark ? white : simd_make_float4(0.1, 0.12, 0.16, 1);
    void (^pill)(float, float, float, float, simd_float4) = ^(float cx, float cy, float pw, float ph, simd_float4 color) {
        float m[6] = {1, 0, 0, 1, cx, cy};
        Quad2 q = quad(m, 0, 0, pw, ph);
        q.c0 = q.c1 = color;
        q.p.y = MIN(pw, ph) / 2;
        push(s, q, nil);
    };
    // Words that do not fit are set smaller, as the native ones are.
    void (^say)(NSString *, float, float, float, float, simd_float4) = ^(NSString *words, float cx, float room, float size, float weight, simd_float4 color) {
        float wide = [words sizeWithAttributes:@{NSFontAttributeName: [NSFont systemFontOfSize:size weight:weight > 550 ? NSFontWeightSemibold : NSFontWeightMedium]}].width;
        if (wide > room) size *= MAX(room / wide, 0.62f);
        NSData *bytes = [words dataUsingEncoding:NSUTF8StringEncoding];
        Commands t = {.text = bytes.bytes, .textCount = bytes.length};
        float ta[21] = {1, 0, 0, 1, cx, y + h / 2 + size * 0.1f, size, weight, 1, 0, 1.2, 0, color.x, color.y, color.z, color.w, 0, bytes.length, 0, 0, 1};
        [self text:ta commands:&t sheet:s];
    };
    float cy = y + h / 2, zoom = h / 36; // the same proportions as the native ones, which are 36 points tall
    if (kind == 2) {
        float u = a[8] > a[7] ? (a[6] - a[7]) / (a[8] - a[7]) : 0, knob = 24 * zoom, at = x + knob / 2 + (w - knob) * u;
        pill(x + w / 2, cy, w, 6 * zoom, track);
        pill((x + at) / 2, cy, at - x, 6 * zoom, accent);
        pill(at, cy, knob, 20 * zoom, white);
        return;
    }
    if (kind == 4) {
        zoom = MIN(zoom, w / 54);
        BOOL on = a[6] > 0.5;
        pill(x + w / 2, cy, 54 * zoom, 24 * zoom, on ? accent : track);
        pill(x + w / 2 + (on ? 1 : -1) * 10 * zoom, cy, 32 * zoom, 20 * zoom, white);
        return;
    }
    NSString *label = StageString(c, a[9], a[10]);
    if (kind == 3) {
        NSArray<NSString *> *parts = [label componentsSeparatedByString:@"\n"];
        float each = w / parts.count;
        BOOL tabs = a[7] > 0.5;
        pill(x + w / 2, cy, w, h, track);
        for (NSUInteger i = 0; i < parts.count; i++) {
            BOOL on = i == (NSUInteger)a[6];
            float cx = x + each * (i + 0.5f);
            if (on) pill(cx, cy, tabs ? each - 6 * zoom : each, tabs ? h - 6 * zoom : h, tabs ? track : accent);
            say(parts[i], cx, each - 16 * zoom, h * 0.40f, 500, on && !tabs ? white : ink);
        }
        return;
    }
    simd_float4 fill = kind == 1 ? accent : panel ? track : dark ? simd_make_float4(0.13, 0.13, 0.13, 0.8) : simd_make_float4(0.8, 0.8, 0.8, 0.8);
    if (kind != 5) pill(x + w / 2, cy, w, h, fill);
    simd_float4 words = kind == 1 ? white : ink;
    if (a[17] > 0.5) words.w = 0.35f;
    say(label, x + w / 2, w - 24 * zoom, h * 0.40f, 600, words);
}

#pragma mark Bevy bridge

- (Mesh *)mesh:(const float *)a count:(size_t)n {
    if (n < 3) return nil;
    size_t nv = (size_t)a[1], ni = (size_t)a[2];
    if (!nv || !ni || nv > (n - 3) / 6 || ni != n - 3 - nv * 6) return nil;
    Mesh *m = [Mesh new];
    m->vertices = [NSData dataWithBytes:a + 3 length:nv * 24];
    NSMutableData *indices = [NSMutableData dataWithLength:ni * 4];
    uint32_t *out = indices.mutableBytes;
    const float *src = a + 3 + nv * 6;
    for (size_t i = 0; i < ni; i++) out[i] = MIN((uint32_t)src[i], nv - 1);
    m->indices = indices;
    m->serial = ++_meshSerial;
    return m;
}

- (Mesh *)text3:(NSString *)s font:(NSString *)font weight:(float)weight depth:(float)depth align:(int)align {
    NSString *key = [NSString stringWithFormat:@"%@|%@|%g|%g|%d", s, font, weight, depth, align];
    Mesh *hit = _text3[key];
    if (hit) return hit;
    const float em = 100;
    NSAttributedString *a = [[NSAttributedString alloc] initWithString:s attributes:@{NSFontAttributeName : fontOf(font, em, weight)}];
    CTLineRef line = CTLineCreateWithAttributedString((CFAttributedStringRef)a);
    NSMutableData *verts = [NSMutableData new], *index = [NSMutableData new];
    StageExtrude(line, em, depth, align, verts, index);
    CFRelease(line);
    if (index.length == 0) return nil;
    Mesh *m = [Mesh new];
    m->vertices = verts;
    m->indices = index;
    m->serial = ++_meshSerial;
    if (_text3.count > 64) [_text3 removeAllObjects];
    return _text3[key] = m;
}

// Convert only layers that are used as panels. Regular layer draws and
// custom shaders continue to sample the original premultiplied texture.
- (id<MTLTexture>)panel:(NSNumber *)key resources:(ViewResources *)res buffer:(id<MTLCommandBuffer>)cb {
    id<MTLTexture> layer = res.layers[key], t = res.panels[key];
    if (!layer) return nil;
    if (!t || t.width != layer.width || t.height != layer.height)
        t = res.panels[key] = [self texture:MTLPixelFormatBGRA8Unorm_sRGB w:layer.width h:layer.height samples:1 mips:YES transient:NO];
    MTLRenderPassDescriptor *pass = [MTLRenderPassDescriptor new];
    pass.colorAttachments[0].texture = t;
    pass.colorAttachments[0].loadAction = MTLLoadActionDontCare;
    pass.colorAttachments[0].storeAction = MTLStoreActionStore;
    id<MTLRenderCommandEncoder> e = [cb renderCommandEncoderWithDescriptor:pass];
    [e setRenderPipelineState:_layer];
    [e setFragmentTexture:layer atIndex:0];
    [e drawPrimitives:MTLPrimitiveTypeTriangle vertexStart:0 vertexCount:3];
    [e endEncoding];
    if (t.mipmapLevelCount > 1) {
        id<MTLBlitCommandEncoder> blit = [cb blitCommandEncoder];
        [blit generateMipmapsForTexture:t];
        [blit endEncoding];
    }
    return t;
}

- (id<MTLTexture>)scene:(const Commands *)c args:(const float *)a from:(size_t)i to:(size_t)end pw:(NSUInteger)pw ph:(NSUInteger)ph
              resources:(ViewResources *)res {
    if (pw < 8 || ph < 8) return nil;
    BevyStream stream = {c->words + i, end - i, c->text, c->textCount, res.directory.fileSystemRepresentation};
    NSMutableData *items = [NSMutableData new], *panels = [NSMutableData new];
    id<MTLCommandBuffer> convert = nil;
    // A text cache eviction must not invalidate a buffer during the call.
    __attribute__((objc_precise_lifetime)) NSMutableArray *keep = [NSMutableArray new];
    while (i + 1 < end) {
        int op = (int)c->words[i];
        size_t n = (size_t)c->words[i + 1];
        const float *b = c->words + i + 2;
        if (n > end - i - 2) break;
        i += 2 + n;
        Mesh *m = nil;
        if (op == OP_MESHDATA && n >= 3) {
            res.meshes[@((uint32_t)b[0])] = [self mesh:b count:n];
        } else if (op == OP_PANEL && n == 15) {
            uint32_t key = (uint32_t)b[12];
            if (!convert) convert = [_queue commandBuffer];
            id<MTLTexture> t = [self panel:@(key) resources:res buffer:convert];
            if (t) {
                BevyPanel panel = {key, (__bridge void *)t};
                [panels appendBytes:&panel length:sizeof panel];
            }
        } else if (op == OP_MESH && n == 24) {
            m = res.meshes[@((uint32_t)b[0])];
            b++; // Skip the mesh id. The remaining fields match OP_TEXT3.
        } else if (op == OP_TEXT3 && n == 27) {
            m = [self text3:StageString(c, b[23], b[24]) font:StageString(c, b[25], b[26]) weight:b[21] depth:b[20] align:(int)b[22]];
        }
        if (!m) continue;
        [keep addObject:m];
        BevyItem item = {
            .id = m->serial, .vertices = m->vertices.bytes, .indices = m->indices.bytes,
            .vertexCount = m->vertices.length / 24, .indexCount = m->indices.length / 4,
        };
        for (int row = 0; row < 3; row++)
            for (int col = 0; col < 4; col++) item.rows[row][col] = b[col * 3 + row];
        simd_float4 color = linear4(b + 12, b[15]);
        memcpy(item.color, &color, sizeof color);
        memcpy(item.material, b + 16, sizeof item.material);
        if (op == OP_MESH) memcpy(item.extra, b + 20, 3 * sizeof(float));
        [items appendBytes:&item length:sizeof item];
    }
    [convert commit];
    stream.panels = panels.bytes;
    stream.panelCount = panels.length / sizeof(BevyPanel);
    stream.live = res.live;
    uint32_t slot = (uint32_t)res.nextTarget++ * 8 + res.viewID;
    if (!_legacy) {
        _legacy = (__bridge id<MTLCommandQueue>)_legacyQueue();
        _ordering = [_device newEvent];
    }
    if (!_legacy || _legacy.device != _device || (_legacy != _queue && !_ordering)) {
        fprintf(stderr, "stage: legacy scene requires the same Metal device\n");
        return nil;
    }
    [self handoffFrom:_queue to:_legacy];
    id<MTLTexture> result = (__bridge id<MTLTexture>)_bevy(slot, MIN(pw, 8192), MIN(ph, 8192), a,
        items.bytes, items.length / sizeof(BevyItem), &stream);
    [self handoffFrom:_legacy to:_queue];
    return result;
}
@end
