#import "render.h"
#import "glyphs.h"
#import "model.h"
#import "bevy.h"
#import <dlfcn.h>
#import <CoreText/CoreText.h>
#import <simd/simd.h>

static const char kShaders[] = {
#embed "shaders.metal"
    , 0};

static const NSUInteger kSamples = 4;
static const NSUInteger kShadow = 3072;
// The second shadow map covers this many times the ground at half the size; far_shadow_at knows both.
static const float kWider = 5;
enum { kBloom = 5 };

typedef struct { simd_float4 m, place, c0, c1, edge, p, q; } Quad2;
typedef struct { float x, y, r, g, b, a; } Tri2;
typedef struct {
    simd_float4x4 view_proj, inv_view_proj, sun_proj, far_proj;
    simd_float4 eye, sun_dir, sun_col, sky, horizon, ground, view_size, params, lens;
} Scene3;
typedef struct { simd_float4 r0, r1, r2, col, mat, more; } Inst3;
typedef struct { simd_float4 middle, shape, col, ring, area; } Blades;
typedef struct { simd_float4 pos, col; } Light3;

@implementation ViewResources
- (instancetype)init {
    self = [super init];
    _meshes = [NSMutableDictionary new];
    _targets = [NSMutableArray new];
    _layers = [NSMutableDictionary new];
    return self;
}
@end

// A model file as last read, and when it was last looked at.
@interface ModelFile : NSObject {
  @public
    NSDictionary<NSString *, NSArray<Mesh *> *> *parts;
    NSDate *changed;
    uint64_t looked;
    NSMutableSet<NSString *> *missing;
}
@end
@implementation ModelFile
@end

@interface SceneTargets : NSObject {
  @public
    NSUInteger w, h;
    id<MTLTexture> color, zbuf, hdr, depth, shadow, wide, bare, ao, aoBlur, lens, out;
    id<MTLTexture> down[kBloom], up[kBloom];
}
@end
@implementation SceneTargets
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
}
@end
@implementation Sheet
@end

NSString *StageString(const Commands *c, float off, float len) {
    size_t o = (size_t)off, n = (size_t)len;
    if (o + n > c->textCount) return @"";
    return [[NSString alloc] initWithBytes:c->text + o length:n encoding:NSUTF8StringEncoding] ?: @"";
}

static float linear1(float c) { return c <= 0.04045f ? c / 12.92f : powf((c + 0.055f) / 1.055f, 2.4f); }
static simd_float4 linear4(const float *c, float a) { return simd_make_float4(linear1(c[0]), linear1(c[1]), linear1(c[2]), a); }
static simd_float3 vec3(const float *p) { return simd_make_float3(p[0], p[1], p[2]); }

static simd_float4x4 look(simd_float3 eye, simd_float3 at, simd_float3 up) {
    simd_float3 z = simd_normalize(eye - at);
    simd_float3 x = simd_cross(up, z);
    if (simd_length_squared(x) < 1e-6f) x = simd_make_float3(1, 0, 0);
    x = simd_normalize(x);
    simd_float3 y = simd_cross(z, x);
    return (simd_float4x4){{{x.x, y.x, z.x, 0}, {x.y, y.y, z.y, 0}, {x.z, y.z, z.z, 0},
                            {-simd_dot(x, eye), -simd_dot(y, eye), -simd_dot(z, eye), 1}}};
}
static simd_float4x4 perspective(float fov, float aspect, float n, float f) {
    float s = 1 / tanf(fov * 0.5f);
    return (simd_float4x4){{{s / aspect, 0, 0, 0}, {0, s, 0, 0}, {0, 0, f / (n - f), -1}, {0, 0, n * f / (n - f), 0}}};
}
static simd_float4x4 orthographic(float r, float n, float f) {
    return (simd_float4x4){{{1 / r, 0, 0, 0}, {0, 1 / r, 0, 0}, {0, 0, 1 / (n - f), 0}, {0, 0, n / (n - f), 1}}};
}

@implementation Renderer {
    id<MTLRenderPipelineState> _quad, _tri, _mesh, _model, _depth, _shadowPipe, _farShadow, _barePipe, _grass, _lens, _sky, _panel, _ao, _aoBlur, _bright, _down, _up, _post;
    id<MTLDepthStencilState> _depthWrite, _depthRead, _depthOff;
    id<MTLTexture> _black, _white;
    NSMutableDictionary<NSString *, TextEntry *> *_texts;
    NSMutableDictionary<NSString *, id> *_images;
    NSMutableDictionary<NSString *, Mesh *> *_text3;
    NSMutableDictionary<NSString *, id> *_custom;
    NSMutableDictionary<NSString *, ModelFile *> *_models;
    NSMutableDictionary<NSNumber *, id<MTLTexture>> *_msaa;
    id<MTLLibrary> _library;
    uint64_t _frame, _meshSerial;
    BevyDraw _bevy;
}

- (id<MTLRenderPipelineState>)pipe:(id<MTLLibrary>)lib v:(NSString *)v f:(NSString *)f format:(MTLPixelFormat)fmt
                           samples:(NSUInteger)samples depth:(BOOL)depth blend:(int)blend {
    MTLRenderPipelineDescriptor *d = [MTLRenderPipelineDescriptor new];
    // `+` asks for the version that reads a model's colours and texture.
    BOOL skin = [v hasSuffix:@"+"];
    MTLFunctionConstantValues *k = [MTLFunctionConstantValues new];
    [k setConstantValue:&skin type:MTLDataTypeBool atIndex:0];
    d.vertexFunction = [lib newFunctionWithName:skin ? [v substringToIndex:v.length - 1] : v constantValues:k error:NULL];
    d.fragmentFunction = f ? [lib newFunctionWithName:f constantValues:k error:NULL] : nil;
    d.rasterSampleCount = samples;
    d.colorAttachments[0].pixelFormat = fmt;
    if (depth) d.depthAttachmentPixelFormat = MTLPixelFormatDepth32Float;
    if (blend) {
        MTLRenderPipelineColorAttachmentDescriptor *c = d.colorAttachments[0];
        c.blendingEnabled = YES;
        c.sourceRGBBlendFactor = c.sourceAlphaBlendFactor = MTLBlendFactorOne;
        c.destinationRGBBlendFactor = c.destinationAlphaBlendFactor =
            blend == 2 ? MTLBlendFactorOne : MTLBlendFactorOneMinusSourceAlpha;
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

- (instancetype)init {
    self = [super init];
    const char *path = getenv("STAGE_BEVY_LIB");
    if (path && *path) {
        // Both renderers submit to one queue. Bevy finishes encoding before
        // the host submits its 2D pass, so no CPU readback or wait is needed.
        void *lib = dlopen(path, RTLD_NOW | RTLD_LOCAL);
        BevyQueue queue = lib ? (BevyQueue)dlsym(lib, "stage_bevy_queue") : NULL;
        _bevy = lib ? (BevyDraw)dlsym(lib, "stage_bevy_draw") : NULL;
        if (!queue || !_bevy) {
            fprintf(stderr, "stage: unable to load Bevy: %s\n", dlerror());
            return nil;
        }
        _queue = (__bridge id<MTLCommandQueue>)queue();
        _device = _queue.device;
        _usesBevy = YES;
    } else {
        _device = MTLCreateSystemDefaultDevice();
        _queue = [_device newCommandQueue];
    }
    if (!_queue) return nil;
    _detail = 1;
    NSError *err = nil;
    id<MTLLibrary> lib = [_device newLibraryWithSource:@(kShaders) options:nil error:&err];
    if (!lib) {
        fprintf(stderr, "stage: shaders: %s\n", err.localizedDescription.UTF8String);
        return nil;
    }
    _library = lib;
    const MTLPixelFormat out = MTLPixelFormatBGRA8Unorm, hdr = MTLPixelFormatRGBA16Float;
    _quad = [self pipe:lib v:@"vs_quad" f:@"fs_quad" format:out samples:kSamples depth:NO blend:1];
    _tri = [self pipe:lib v:@"vs_tri" f:@"fs_tri" format:out samples:kSamples depth:NO blend:1];
    _mesh = [self pipe:lib v:@"vs_mesh" f:@"fs_mesh" format:hdr samples:kSamples depth:YES blend:1];
    _model = [self pipe:lib v:@"vs_mesh+" f:@"fs_mesh" format:hdr samples:kSamples depth:YES blend:1];
    _grass = [self pipe:lib v:@"vs_grass" f:@"fs_grass" format:hdr samples:kSamples depth:YES blend:0];
    _depth = [self pipe:lib v:@"vs_depth" f:nil format:MTLPixelFormatInvalid samples:1 depth:YES blend:0];
    _farShadow = [self pipe:lib v:@"vs_far_shadow" f:nil format:MTLPixelFormatInvalid samples:1 depth:YES blend:0];
    _barePipe = [self pipe:lib v:@"vs_bare" f:@"fs_bare" format:MTLPixelFormatR8Unorm samples:1 depth:NO blend:0];
    _lens = [self pipe:lib v:@"vs_full" f:@"fs_lens" format:hdr samples:1 depth:NO blend:0];
    _panel = [self pipe:lib v:@"vs_panel" f:@"fs_panel" format:hdr samples:kSamples depth:YES blend:1];
    _sky = [self pipe:lib v:@"vs_sky" f:@"fs_sky" format:hdr samples:kSamples depth:YES blend:0];
    _shadowPipe = [self pipe:lib v:@"vs_shadow" f:nil format:MTLPixelFormatInvalid samples:1 depth:YES blend:0];
    _ao = [self pipe:lib v:@"vs_full" f:@"fs_ao" format:MTLPixelFormatR8Unorm samples:1 depth:NO blend:0];
    _aoBlur = [self pipe:lib v:@"vs_full" f:@"fs_ao_blur" format:MTLPixelFormatR8Unorm samples:1 depth:NO blend:0];
    _bright = [self pipe:lib v:@"vs_full" f:@"fs_bright" format:hdr samples:1 depth:NO blend:0];
    _down = [self pipe:lib v:@"vs_full" f:@"fs_down" format:hdr samples:1 depth:NO blend:0];
    _up = [self pipe:lib v:@"vs_full" f:@"fs_up" format:hdr samples:1 depth:NO blend:2];
    _post = [self pipe:lib v:@"vs_full" f:@"fs_post" format:out samples:1 depth:NO blend:0];
    MTLDepthStencilDescriptor *ds = [MTLDepthStencilDescriptor new];
    _depthOff = [_device newDepthStencilStateWithDescriptor:ds];
    ds.depthCompareFunction = MTLCompareFunctionLessEqual;
    _depthRead = [_device newDepthStencilStateWithDescriptor:ds];
    ds.depthWriteEnabled = YES;
    _depthWrite = [_device newDepthStencilStateWithDescriptor:ds];
    _black = [self solid:0];
    _white = [self solid:0xffffffff];
    _views = [NSMutableDictionary new];
    _texts = [NSMutableDictionary new];
    _images = [NSMutableDictionary new];
    _text3 = [NSMutableDictionary new];
    _custom = [NSMutableDictionary new];
    _models = [NSMutableDictionary new];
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
    NSString *key = [NSString stringWithFormat:@"%g|%g|%g|%g|%g|%g|%@|%@", a[6], a[7], a[8], a[9], a[10], a[11], font, str];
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

- (id<MTLTexture>)image:(NSString *)path resources:(ViewResources *)res buffer:(id<MTLCommandBuffer>)cb {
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
    float cw = CANVAS_H * base.width / base.height;
    Sheet *top = overlay ? [self sheet:cw h:CANVAS_H pw:overlay.width ph:overlay.height] : nil;
    Sheet *s = [self sheet:cw h:CANVAS_H pw:base.width ph:base.height];
    [self walk:&cmds from:0 to:cmds.count sheet:s overlay:top resources:res buffer:cb];
    [self flush:s to:base clear:MTLClearColorMake(0, 0, 0, 1) buffer:cb];
    if (top)
        for (GlassGhost *g in _ghosts) {
            Commands old = {g->words.bytes, g->words.length / sizeof(float), g->text.bytes, g->text.length};
            top->alpha = g->alpha;
            [self walk:&old from:0 to:old.count sheet:top overlay:nil resources:res buffer:cb];
            top->alpha = 1;
        }
    BOOL any = top && top->batches.count > 0;
    if (any) [self flush:top to:overlay clear:MTLClearColorMake(0, 0, 0, 0) buffer:cb];
    if (used) *used = any;
}

- (void)walk:(const Commands *)c from:(size_t)i to:(size_t)end sheet:(Sheet *)base overlay:(Sheet *)top
    resources:(ViewResources *)res buffer:(id<MTLCommandBuffer>)cb {
    Sheet *s = base;
    while (i + 1 < end) {
        int op = (int)c->words[i];
        size_t n = (size_t)c->words[i + 1];
        const float *a = c->words + i + 2;
        if (i + 2 + n > end) break;
        size_t next = i + 2 + n;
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
                id<MTLTexture> t = [self image:StageString(c, a[12], a[13]) resources:res buffer:cb];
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
                id<MTLTexture> t = op == OP_IMAGE ? [self image:StageString(c, a[11], a[12]) resources:res buffer:cb]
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
            case OP_MESHDATA: res.meshes[@((uint32_t)a[0])] = [self mesh:a]; break;
            case OP_SCENE: {
                size_t stop = skipTo(c, i, OP_SCENE, OP_SCENE_END);
                float w = a[2], h = a[3];
                id<MTLTexture> t = [self scene:c args:a from:next to:stop pw:lroundf(w * s->view.z * _detail) ph:lroundf(h * s->view.z * _detail) resources:res buffer:cb];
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
                NSNumber *key = @((uint32_t)a[0]);
                NSUInteger pw = lroundf(a[1] * s->view.z), ph = lroundf(a[2] * s->view.z);
                id<MTLTexture> t = res.layers[key];
                if (!t || t.width != pw || t.height != ph)
                    t = res.layers[key] = [self texture:MTLPixelFormatBGRA8Unorm w:pw h:ph samples:1 mips:YES transient:NO];
                Sheet *sub = [self sheet:a[1] h:a[2] pw:t.width ph:t.height];
                [self walk:c from:next to:stop sheet:sub overlay:nil resources:res buffer:cb];
                [self flush:sub to:t clear:MTLClearColorMake(0, 0, 0, 0) buffer:cb];
                if (t.mipmapLevelCount > 1) {
                    id<MTLBlitCommandEncoder> blit = [cb blitCommandEncoder];
                    [blit generateMipmapsForTexture:t];
                    [blit endEncoding];
                }
                next = MIN(stop + 2, end);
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
    float white[4] = {1, 1, 1, 1}, ink[4] = {0.1, 0.12, 0.16, 1};
    float m[6] = {1, 0, 0, 1, x + w / 2, y + h / 2};
    if (kind == 2) {
        float u = a[8] > a[7] ? (a[6] - a[7]) / (a[8] - a[7]) : 0;
        Quad2 q = quad(m, 0, 0, w, h * 0.16);
        q.c0 = q.c1 = simd_make_float4(0.2, 0.2, 0.2, 0.35);
        q.p.y = h;
        push(s, q, nil);
        float k[6] = {1, 0, 0, 1, x + w * u, y + h / 2};
        q = quad(k, 0, 0, h * 0.9, h * 0.6);
        q.c0 = q.c1 = simd_make_float4(1, 1, 1, 1);
        q.p.y = h;
        push(s, q, nil);
        return;
    }
    if (kind == 4) {
        float ph = h * 0.6f, pw = ph * 1.9f;
        Quad2 q = quad(m, 0, 0, pw, ph);
        q.c0 = q.c1 = a[6] > 0.5 ? simd_make_float4(0.2, 0.78, 0.35, 1) : simd_make_float4(0, 0, 0, 0.2);
        q.p.y = ph / 2;
        push(s, q, nil);
        float k[6] = {1, 0, 0, 1, x + w / 2 + (a[6] > 0.5 ? 1 : -1) * (pw - ph) / 2, y + h / 2};
        q = quad(k, 0, 0, ph * 0.84f, ph * 0.84f);
        q.c0 = q.c1 = simd_make_float4(1, 1, 1, 1);
        q.p.y = ph / 2;
        push(s, q, nil);
        return;
    }
    Quad2 q = quad(m, 0, 0, w, h);
    float tint[4] = {a[13], a[14], a[15], a[16]};
    q.c0 = q.c1 = kind == 1 ? (a[16] > 0 ? premul(tint) : simd_make_float4(0.0, 0.48, 1.0, 1)) : simd_make_float4(0.8, 0.8, 0.8, 0.8);
    q.p.y = h / 2;
    if (kind != 5) push(s, q, nil);
    NSString *label = [StageString(c, a[9], a[10]) stringByReplacingOccurrencesOfString:@"\n" withString:@"   "];
    NSData *bytes = [label dataUsingEncoding:NSUTF8StringEncoding];
    Commands t = {.text = bytes.bytes, .textCount = bytes.length};
    const float *col = kind == 1 ? white : ink;
    float ta[21] = {1, 0, 0, 1, x + w / 2, y + h / 2, h * 0.42f, 600, 1, 0, 1.2, 0, col[0], col[1], col[2], col[3], 0, bytes.length, 0, 0, 1};
    [self text:ta commands:&t sheet:s];
}

#pragma mark 3D

- (Mesh *)mesh:(const float *)a {
    size_t nv = (size_t)a[1], ni = (size_t)a[2];
    if (nv == 0 || ni == 0) return nil;
    Mesh *m = [Mesh new];
    m->verts = [_device newBufferWithBytes:a + 3 length:nv * 24 options:0];
    m->index = [_device newBufferWithLength:ni * 4 options:0];
    uint32_t *out = m->index.contents;
    const float *src = a + 3 + nv * 6;
    for (size_t i = 0; i < ni; i++) out[i] = MIN((uint32_t)src[i], nv - 1);
    m->count = ni;
    [m measure:a + 3 count:nv];
    return m;
}

// The shapes of one part of a model file, reading the file again when it changes on disk.
- (NSArray<Mesh *> *)model:(NSString *)path part:(NSString *)part resources:(ViewResources *)res {
    if (!path.isAbsolutePath) path = [res.directory stringByAppendingPathComponent:path];
    ModelFile *f = _models[path];
    if (!f || _frame - f->looked > 60) {
        NSDate *changed = [NSFileManager.defaultManager attributesOfItemAtPath:path error:NULL].fileModificationDate;
        if (!f || (changed && ![changed isEqual:f->changed])) {
            NSString *why = nil;
            NSDictionary *parts = StageLoadModel(path, _device, _queue, &why);
            if (!parts) fprintf(stderr, "stage: cannot read model %s: %s\n", path.UTF8String, why.UTF8String);
            NSDictionary *old = f ? f->parts : nil;
            f = _models[path] = [ModelFile new];
            f->parts = parts ?: old;
            f->changed = changed;
            f->missing = [NSMutableSet new];
        }
        f->looked = _frame;
    }
    if (!f->parts) return nil;
    if (part.length) {
        NSArray *found = f->parts[part];
        if (!found && ![f->missing containsObject:part]) {
            [f->missing addObject:part];
            fprintf(stderr, "stage: no part \"%s\" in %s; it has %s\n", part.UTF8String, path.lastPathComponent.UTF8String,
                    [f->parts.allKeys componentsJoinedByString:@", "].UTF8String);
        }
        return found;
    }
    NSMutableArray *all = [NSMutableArray new];
    for (NSArray *p in f->parts.allValues) [all addObjectsFromArray:p];
    return all;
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
    m->verts = [_device newBufferWithBytes:verts.bytes length:verts.length options:0];
    m->index = [_device newBufferWithBytes:index.bytes length:index.length options:0];
    m->count = index.length / 4;
    [m measure:verts.bytes count:verts.length / 24];
    if (_text3.count > 64) [_text3 removeAllObjects];
    return _text3[key] = m;
}

- (SceneTargets *)sceneTargets:(NSUInteger)w h:(NSUInteger)h resources:(ViewResources *)res {
    NSUInteger slot = res.nextTarget++;
    SceneTargets *t = slot < res.targets.count ? res.targets[slot] : nil;
    if (t && t->w == w && t->h == h) return t;
    SceneTargets *n = [SceneTargets new];
    n->w = w;
    n->h = h;
    const MTLPixelFormat hdr = MTLPixelFormatRGBA16Float;
    n->color = [self texture:hdr w:w h:h samples:kSamples mips:NO transient:YES];
    n->zbuf = [self texture:MTLPixelFormatDepth32Float w:w h:h samples:kSamples mips:NO transient:YES];
    n->hdr = [self texture:hdr w:w h:h samples:1 mips:NO transient:NO];
    n->depth = [self texture:MTLPixelFormatDepth32Float w:w h:h samples:1 mips:NO transient:NO];
    n->out = [self texture:MTLPixelFormatBGRA8Unorm w:w h:h samples:1 mips:NO transient:NO];
    n->ao = [self texture:MTLPixelFormatR8Unorm w:w / 2 h:h / 2 samples:1 mips:NO transient:NO];
    n->aoBlur = [self texture:MTLPixelFormatR8Unorm w:w / 2 h:h / 2 samples:1 mips:NO transient:NO];
    NSUInteger shadow = h < 500 ? kShadow / 2 : kShadow;
    BOOL keep = t && t->shadow.width == shadow;
    n->shadow = keep ? t->shadow : [self texture:MTLPixelFormatDepth32Float w:shadow h:shadow samples:1 mips:NO transient:NO];
    n->wide = keep ? t->wide : [self texture:MTLPixelFormatDepth32Float w:shadow / 2 h:shadow / 2 samples:1 mips:NO transient:NO];
    n->bare = keep ? t->bare : [self texture:MTLPixelFormatR8Unorm w:1024 h:1024 samples:1 mips:NO transient:NO];
    n->lens = [self texture:hdr w:w / 2 h:h / 2 samples:1 mips:NO transient:NO];
    for (int i = 0; i < kBloom; i++) {
        NSUInteger bw = w >> (i + 1), bh = h >> (i + 1);
        n->down[i] = [self texture:hdr w:bw h:bh samples:1 mips:NO transient:NO];
        n->up[i] = n->down[i];
    }
    if (slot < res.targets.count) res.targets[slot] = n;
    else [res.targets addObject:n];
    return n;
}

- (id<MTLRenderCommandEncoder>)pass:(id<MTLTexture>)to load:(MTLLoadAction)load pipe:(id<MTLRenderPipelineState>)p buffer:(id<MTLCommandBuffer>)cb {
    MTLRenderPassDescriptor *rp = [MTLRenderPassDescriptor new];
    rp.colorAttachments[0].texture = to;
    rp.colorAttachments[0].loadAction = load;
    rp.colorAttachments[0].storeAction = MTLStoreActionStore;
    id<MTLRenderCommandEncoder> e = [cb renderCommandEncoderWithDescriptor:rp];
    [e setRenderPipelineState:p];
    return e;
}

static Inst3 instance(const float *m, const float *col, float alpha, float rough, float metal, float emissive, float flags) {
    Inst3 i;
    i.r0 = simd_make_float4(m[0], m[3], m[6], m[9]);
    i.r1 = simd_make_float4(m[1], m[4], m[7], m[10]);
    i.r2 = simd_make_float4(m[2], m[5], m[8], m[11]);
    i.col = linear4(col, alpha);
    i.mat = simd_make_float4(rough, metal, emissive, flags);
    i.more = 0;
    return i;
}

// The inward-facing sides of what the camera sees, as planes; a point is inside where every dot product is positive.
// For the sun, the fifth is behind it, where things still cast shadows, so `seen` can leave that one out.
static void sidesOf(simd_float4x4 vp, simd_float4 out[5]) {
    simd_float4x4 r = simd_transpose(vp);
    simd_float4 raw[5] = {r.columns[3] + r.columns[0], r.columns[3] - r.columns[0], r.columns[3] + r.columns[1], r.columns[3] - r.columns[1], r.columns[2]};
    for (int k = 0; k < 5; k++) out[k] = raw[k] / simd_length(raw[k].xyz);
}
static BOOL seen(const simd_float4 *sides, int n, simd_float3 at, float radius) {
    for (int k = 0; k < n; k++)
        if (simd_dot(sides[k].xyz, at) + sides[k].w < -radius) return NO;
    return YES;
}
// Which cameras miss this instance: 1 for the viewer, 2 and 4 for the near and wide shadow maps.
static float missing(const simd_float4 (*sides)[5], const Mesh *m, const Inst3 *i) {
    simd_float4 p = simd_make_float4(m->bounds.xyz, 1);
    simd_float3 x = simd_make_float3(i->r0.x, i->r1.x, i->r2.x), y = simd_make_float3(i->r0.y, i->r1.y, i->r2.y), z = simd_make_float3(i->r0.z, i->r1.z, i->r2.z);
    float grow = simd_max(simd_length(x), simd_max(simd_length(y), simd_length(z)));
    simd_float3 at = simd_make_float3(simd_dot(i->r0, p), simd_dot(i->r1, p), simd_dot(i->r2, p));
    float r = m->bounds.w * grow * 1.1f;
    return (seen(sides[0], 5, at, r) ? 0 : 1) + (seen(sides[1], 4, at, r) ? 0 : 2) + (seen(sides[2], 4, at, r) ? 0 : 4);
}

typedef struct { __unsafe_unretained id thing; float depth; Inst3 inst; BOOL panel; } Drawn;

// Picks the shader for a shape's surface and gives it what only that shape has.
- (void)surface:(Mesh *)m encoder:(id<MTLRenderCommandEncoder>)e {
    [e setRenderPipelineState:m->skin ? _model : _mesh];
    if (!m->skin) return;
    [e setVertexBuffer:m->skin offset:0 atIndex:4];
    [e setFragmentTexture:m->tex ?: _white atIndex:0];
}

- (id<MTLTexture>)scene:(const Commands *)c args:(const float *)a from:(size_t)i to:(size_t)end pw:(NSUInteger)pw ph:(NSUInteger)ph
              resources:(ViewResources *)res buffer:(id<MTLCommandBuffer>)cb {
    if (pw < 8 || ph < 8) return nil;
    pw = MIN(pw, 8192);
    ph = MIN(ph, 8192);
    // A panel samples a layer still being encoded on this command buffer.
    // Composite that scene on Metal, where the layer is immediately available.
    BOOL useBevy = _bevy != NULL;
    for (size_t j = i; useBevy && j + 1 < end; j += 2 + (size_t)c->words[j + 1]) {
        if ((int)c->words[j] == OP_PANEL) useBevy = NO;
    }
    BevyStream stream = {c->words + i, end - i, c->text, c->textCount, res.directory.fileSystemRepresentation};
    SceneTargets *t = useBevy ? nil : [self sceneTargets:pw h:ph resources:res];
    NSMutableData *items = useBevy ? [NSMutableData dataWithCapacity:1024 * sizeof(BevyItem)] : nil;
    const float *cam = a + 6, *sun = a + 17, *sky = a + 24, *fx = a + 34;
    simd_float3 eye = vec3(cam), at = vec3(cam + 3), up = vec3(cam + 6);
    float n = MAX(fx[4], 1e-3f), f = MAX(fx[5], n * 2);
    Scene3 sc;
    simd_float4x4 proj = perspective(cam[9], (float)pw / ph, n, f);
    if (cam[10] != 0) { // slide the picture sideways or up without changing perspective
        proj.columns[2].x = cam[10];
    }
    sc.view_proj = simd_mul(proj, look(eye, at, up));
    sc.inv_view_proj = simd_inverse(sc.view_proj);
    simd_float3 l = simd_normalize(vec3(sun));
    simd_float3 focus = vec3(fx + 6);
    float reach = MAX(fx[9], 0.1f), texel = 2 * reach / (useBevy ? kShadow : t->shadow.width);
    simd_float4x4 sunView = look(focus + l * reach * 3, focus, fabsf(l.y) > 0.98f ? simd_make_float3(0, 0, 1) : simd_make_float3(0, 1, 0));
    // Lock the shadow grid to whole texels so shadows do not shimmer while the focus moves.
    sunView.columns[3].x = roundf(sunView.columns[3].x / texel) * texel;
    sunView.columns[3].y = roundf(sunView.columns[3].y / texel) * texel;
    sc.sun_proj = simd_mul(orthographic(reach, 0.01f, reach * 6), sunView);
    simd_float4x4 farView = look(focus + l * reach * kWider * 3, focus, fabsf(l.y) > 0.98f ? simd_make_float3(0, 0, 1) : simd_make_float3(0, 1, 0));
    float coarse = texel * kWider * 2;
    farView.columns[3].x = roundf(farView.columns[3].x / coarse) * coarse;
    farView.columns[3].y = roundf(farView.columns[3].y / coarse) * coarse;
    sc.far_proj = simd_mul(orthographic(reach * kWider, 0.01f, reach * kWider * 6), farView);
    sc.eye = simd_make_float4(eye, fx[16]);
    sc.sun_dir = simd_make_float4(l, texel);
    sc.sun_col = linear4(sun + 3, 0) * sun[6];
    sc.sun_col.w = MAX(fx[10], 0);
    sc.sky = linear4(sky, sky[9]);
    sc.horizon = linear4(sky + 3, fx[0]);
    sc.ground = linear4(sky + 6, 0);
    sc.view_size = simd_make_float4(pw, ph, 1.0f / pw, 1.0f / ph);
    sc.params = simd_make_float4(n, f, fx[11], fx[12]);
    sc.lens = simd_make_float4(fx[14] * 0.5f * ph / CANVAS_H, MAX(fx[15], n), fx[17], 0);
    BOOL clear = fx[3] > 0.5f;

    NSMutableDictionary<NSValue *, NSMutableData *> *solid = [NSMutableDictionary new];
    NSMutableArray *order = [NSMutableArray new], *keep = [NSMutableArray new];
    NSMutableData *late = [NSMutableData new];
    Light3 lights[16];
    int nl = 0;
    const float *grass = NULL;
    simd_float4 sides[3][5];
    sidesOf(sc.view_proj, sides[0]);
    sidesOf(sc.sun_proj, sides[1]);
    sidesOf(sc.far_proj, sides[2]);
    const simd_float4(*sides_p)[5] = sides; // blocks cannot capture arrays
    void (^add)(Mesh *, Inst3) = ^(Mesh *m, Inst3 inst) {
        inst.more.w = missing(sides_p, m, &inst);
        if (items) {
            // Keep off-camera casters inside the shadow volumes. Hold the
            // mesh until Rust finishes borrowing its vertex/index buffers.
            if ((int)inst.more.w == 7 || (((int)inst.more.w & 1) && ((int)inst.mat.w & 1))) return;
            if (!m->bevyID) m->bevyID = ++self->_meshSerial;
            BevyItem item = {
                .id = m->bevyID, .vertices = m->verts.contents,
                .indices = m->index.contents, .vertexCount = m->verts.length / 24, .indexCount = m->count
            };
            static_assert(sizeof(BevyItem) - offsetof(BevyItem, rows) == sizeof(Inst3));
            memcpy((uint8_t *)&item + offsetof(BevyItem, rows), &inst, sizeof inst);
            [items appendBytes:&item length:sizeof item];
            [keep addObject:m];
            return;
        }
        if (inst.col.w < 0.999f) {
            Drawn d = {.thing = m, .inst = inst};
            d.depth = simd_length(simd_make_float3(inst.r0.w, inst.r1.w, inst.r2.w) - eye);
            if (inst.col.w > 0.002f && !((int)inst.more.w & 1)) {
                [late appendBytes:&d length:sizeof d];
                [keep addObject:m]; // `late` does not hold on to it
            }
            return;
        }
        NSValue *key = [NSValue valueWithNonretainedObject:m];
        if (!solid[key]) {
            solid[key] = [NSMutableData new];
            [order addObject:m];
        }
        [solid[key] appendBytes:&inst length:sizeof inst];
    };
    while (i + 1 < end) {
        int op = (int)c->words[i];
        size_t nargs = (size_t)c->words[i + 1];
        const float *b = c->words + i + 2;
        if (i + 2 + nargs > end) break;
        i += 2 + nargs;
        if (op == OP_MESHDATA) {
            res.meshes[@((uint32_t)b[0])] = [self mesh:b];
        } else if (op == OP_LIGHT && nl < 16) {
            lights[nl].pos = simd_make_float4(b[0], b[1], b[2], b[3]);
            lights[nl++].col = linear4(b + 4, 0) * b[7];
        } else if (op == OP_MESH) {
            Mesh *m = res.meshes[@((uint32_t)b[0])];
            Inst3 inst = instance(b + 1, b + 13, b[16], b[17], b[18], b[19], b[20]);
            inst.more = simd_make_float4(b[21], b[22], b[23], 0);
            if (m) add(m, inst);
        } else if (op == OP_MODEL && !useBevy) {
            NSString *part = StageString(c, b[21], b[22]);
            for (Mesh *m in [self model:StageString(c, b[19], b[20]) part:part resources:res]) {
                float at[12];
                memcpy(at, b, sizeof at);
                if (part.length == 0) { // the whole file, each part where it stands
                    simd_float4x4 w = {{simd_make_float4(vec3(b), 0), simd_make_float4(vec3(b + 3), 0), simd_make_float4(vec3(b + 6), 0), simd_make_float4(vec3(b + 9), 1)}};
                    w = simd_mul(w, m->rest);
                    for (int k = 0; k < 12; k++) at[k] = w.columns[k / 3][k % 3];
                }
                Inst3 inst = instance(at, b + 12, b[15], m->rough, m->metal, m->glow + b[18], b[16]);
                inst.col *= m->color;
                inst.more = simd_make_float4(0, b[17], m->coat, 0);
                add(m, inst);
            }
        } else if (op == OP_GRASS) {
            grass = b;
        } else if (op == OP_TEXT3) {
            Mesh *m = [self text3:StageString(c, b[23], b[24]) font:StageString(c, b[25], b[26]) weight:b[21] depth:b[20] align:(int)b[22]];
            if (!m) continue;
            [keep addObject:m];
            add(m, instance(b, b + 12, b[15], b[16], b[17], b[18], b[19]));
        } else if (op == OP_PANEL) {
            id<MTLTexture> tex = res.layers[@((uint32_t)b[12])];
            float col[3] = {1, 1, 1};
            if (!tex) continue;
            Drawn d = {.thing = tex, .panel = YES, .inst = instance(b, col, b[13], 1, 0, b[14], 0)};
            d.depth = simd_length(simd_make_float3(d.inst.r0.w, d.inst.r1.w, d.inst.r2.w) - eye);
            [late appendBytes:&d length:sizeof d];
        }
    }
    if (useBevy) {
        uint32_t slot = (uint32_t)res.nextTarget++ * 8 + res.viewID;
        return (__bridge id<MTLTexture>)_bevy(slot, (uint32_t)pw, (uint32_t)ph, a,
            items.bytes, items.length / sizeof(BevyItem), &stream);
    }
    sc.ground.w = nl;

    NSMutableData *all = [NSMutableData new];
    NSMutableArray<NSNumber *> *starts = [NSMutableArray new];
    for (Mesh *m in order) {
        [starts addObject:@(all.length / sizeof(Inst3))];
        [all appendData:solid[[NSValue valueWithNonretainedObject:m]]];
    }
    NSUInteger lateStart = all.length / sizeof(Inst3), lateCount = late.length / sizeof(Drawn);
    Drawn *ld = late.mutableBytes;
    qsort_b(ld, lateCount, sizeof(Drawn), ^int(const void *x, const void *y) {
        float p = ((const Drawn *)x)->depth, q = ((const Drawn *)y)->depth;
        return p < q ? 1 : p > q ? -1 : 0;
    });
    for (NSUInteger k = 0; k < lateCount; k++) [all appendBytes:&ld[k].inst length:sizeof(Inst3)];
    id<MTLBuffer> ib = [_device newBufferWithLength:MAX(all.length, sizeof(Inst3)) options:0];
    memcpy(ib.contents, all.bytes, all.length);

    // Draws the solid shapes that `wanted` picks, as runs of neighbouring instances.
    void (^solids)(id<MTLRenderCommandEncoder>, BOOL, BOOL (^)(const Inst3 *)) = ^(id<MTLRenderCommandEncoder> e, BOOL shaded, BOOL (^wanted)(const Inst3 *)) {
        const Inst3 *insts = ib.contents;
        for (NSUInteger k = 0; k < order.count; k++) {
            Mesh *m = order[k];
            NSUInteger p = starts[k].unsignedIntegerValue, stop = k + 1 < order.count ? starts[k + 1].unsignedIntegerValue : lateStart;
            if (shaded) [self surface:m encoder:e];
            [e setVertexBuffer:m->verts offset:0 atIndex:0];
            while (p < stop) {
                if (!wanted(insts + p)) { p++; continue; }
                NSUInteger q = p;
                while (q < stop && wanted(insts + q)) q++;
                [e drawIndexedPrimitives:MTLPrimitiveTypeTriangle indexCount:m->count indexType:MTLIndexTypeUInt32 indexBuffer:m->index
                       indexBufferOffset:0 instanceCount:q - p baseVertex:0 baseInstance:p];
                p = q;
            }
        }
    };
    BOOL (^visible)(const Inst3 *) = ^BOOL(const Inst3 *x) { return !((int)x->more.w & 1); };
    void (^depthPass)(id<MTLTexture>, id<MTLRenderPipelineState>, BOOL (^)(const Inst3 *)) = ^(id<MTLTexture> to, id<MTLRenderPipelineState> pipe, BOOL (^wanted)(const Inst3 *)) {
        MTLRenderPassDescriptor *rp = [MTLRenderPassDescriptor new];
        rp.depthAttachment.texture = to;
        rp.depthAttachment.loadAction = MTLLoadActionClear;
        rp.depthAttachment.storeAction = MTLStoreActionStore;
        id<MTLRenderCommandEncoder> e = [cb renderCommandEncoderWithDescriptor:rp];
        [e setRenderPipelineState:pipe];
        [e setDepthStencilState:self->_depthWrite];
        if (to != t->depth) [e setDepthClipMode:MTLDepthClipModeClamp];
        [e setVertexBuffer:ib offset:0 atIndex:1];
        [e setVertexBytes:&sc length:sizeof sc atIndex:2];
        solids(e, NO, wanted);
        [e endEncoding];
    };
    depthPass(t->shadow, _shadowPipe, ^BOOL(const Inst3 *x) { return !((int)x->mat.w & 1) && !((int)x->more.w & 2); });
    depthPass(t->wide, _farShadow, ^BOOL(const Inst3 *x) { return !((int)x->mat.w & 1) && !((int)x->more.w & 4); });

    // What the camera sees, as depth alone. Creases are found in it before anything is lit.
    BOOL creased = fx[12] > 0, blurred = sc.lens.x > 0.3f;
    if (creased || blurred) depthPass(t->depth, _depth, visible);
    id<MTLRenderCommandEncoder> e;
    id<MTLTexture> ao = _white;
    if (creased) {
        e = [self pass:t->ao load:MTLLoadActionDontCare pipe:_ao buffer:cb];
        [e setFragmentBytes:&sc length:sizeof sc atIndex:0];
        [e setFragmentTexture:t->depth atIndex:0];
        [e drawPrimitives:MTLPrimitiveTypeTriangle vertexStart:0 vertexCount:3];
        [e endEncoding];
        e = [self pass:t->aoBlur load:MTLLoadActionDontCare pipe:_aoBlur buffer:cb];
        [e setFragmentBytes:&sc length:sizeof sc atIndex:0];
        [e setFragmentTexture:t->ao atIndex:0];
        [e setFragmentTexture:t->depth atIndex:1];
        [e drawPrimitives:MTLPrimitiveTypeTriangle vertexStart:0 vertexCount:3];
        [e endEncoding];
        ao = t->aoBlur;
    }

    // Grass is too small to see from high up, so it shrinks away as the camera climbs.
    float lush = grass ? 1 - simd_smoothstep(22.0f, 60.0f, eye.y - grass[0]) : 0;
    const float zoom = simd_clamp(0.6f / cam[9], 0.8f, 3.0f), rings[4] = {0, 13 * zoom, 38 * zoom, 130 * zoom};
    simd_float4 area = simd_make_float4(eye.x, eye.z, rings[3], 0);
    if (lush > 0) {
        MTLRenderPassDescriptor *rp = [MTLRenderPassDescriptor new];
        rp.colorAttachments[0].texture = t->bare;
        rp.colorAttachments[0].loadAction = MTLLoadActionClear;
        rp.colorAttachments[0].storeAction = MTLStoreActionStore;
        e = [cb renderCommandEncoderWithDescriptor:rp];
        [e setRenderPipelineState:_barePipe];
        [e setVertexBuffer:ib offset:0 atIndex:1];
        [e setVertexBytes:&area length:sizeof area atIndex:2];
        solids(e, NO, ^BOOL(const Inst3 *x) { return ((int)x->mat.w & 8) != 0; });
        [e endEncoding];
    }

    MTLRenderPassDescriptor *rp = [MTLRenderPassDescriptor new];
    rp.colorAttachments[0].texture = t->color;
    rp.colorAttachments[0].resolveTexture = t->hdr;
    rp.colorAttachments[0].loadAction = MTLLoadActionClear;
    rp.colorAttachments[0].storeAction = MTLStoreActionMultisampleResolve;
    rp.colorAttachments[0].clearColor = MTLClearColorMake(0, 0, 0, 0);
    rp.depthAttachment.texture = t->zbuf;
    rp.depthAttachment.loadAction = MTLLoadActionClear;
    rp.depthAttachment.storeAction = MTLStoreActionDontCare;
    e = [cb renderCommandEncoderWithDescriptor:rp];
    [e setVertexBuffer:ib offset:0 atIndex:1];
    [e setVertexBytes:&sc length:sizeof sc atIndex:2];
    [e setFragmentBuffer:ib offset:0 atIndex:1];
    [e setFragmentBytes:&sc length:sizeof sc atIndex:2];
    [e setFragmentBytes:lights length:sizeof lights atIndex:3];
    [e setFragmentTexture:t->shadow atIndex:1];
    [e setFragmentTexture:t->wide atIndex:2];
    [e setFragmentTexture:ao atIndex:3];
    [e setDepthStencilState:_depthWrite];
    [e setFrontFacingWinding:MTLWindingCounterClockwise];
    solids(e, YES, visible);
    if (lush > 0) {
        [e setRenderPipelineState:_grass];
        [e setVertexTexture:t->shadow atIndex:1];
        [e setVertexTexture:t->wide atIndex:2];
        [e setVertexTexture:t->bare atIndex:3];
        const float gaps[3] = {0.06f * zoom, 0.17f * zoom, 0.5f * zoom};
        const int side = 32, rows[3] = {4, 3, 2};
        Blades b = {.col = linear4(grass + 2, 0), .area = area};
        for (int k = 0; k < 3; k++) {
            float gap = gaps[k], tile = gap * side, out = rings[k + 1] / 0.8f; // each ring fades out while the next fades in
            if (k == 2) out = rings[3];
            b.shape = simd_make_float4(grass[1] * (1 + 0.25f * k), 0.011f * (1 + k), grass[0], fx[16]);
            b.col.w = rows[k];
            b.ring = simd_make_float4(k ? rings[k] / 0.8f : 0, out, 2 * tanf(cam[9] * 0.5f) / ph, lush);
            int x0 = floorf((eye.x - out) / tile), x1 = ceilf((eye.x + out) / tile), z0 = floorf((eye.z - out) / tile), z1 = ceilf((eye.z + out) / tile);
            for (int z = z0; z <= z1; z++)
                for (int x = x0; x <= x1; x++) {
                    simd_float2 mid = simd_make_float2(x * tile, z * tile);
                    float away = simd_length(mid - simd_make_float2(eye.x, eye.z)), wide = tile * 0.75f + grass[1];
                    if (away - wide > out || (k && away + wide < rings[k])) continue;
                    if (!seen(sides[0], 5, simd_make_float3(mid.x, grass[0], mid.y), wide)) continue;
                    b.middle = simd_make_float4(mid, gap, side);
                    [e setVertexBytes:&b length:sizeof b atIndex:0];
                    [e drawPrimitives:MTLPrimitiveTypeTriangleStrip vertexStart:0 vertexCount:rows[k] * 2 - 1 instanceCount:side * side];
                }
        }
    }
    if (!clear) {
        [e setDepthStencilState:_depthRead];
        [e setRenderPipelineState:_sky];
        [e drawPrimitives:MTLPrimitiveTypeTriangle vertexStart:0 vertexCount:3];
    }
    [e setDepthStencilState:_depthRead];
    for (NSUInteger k = 0; k < lateCount; k++) {
        if (ld[k].panel) {
            [e setRenderPipelineState:_panel];
            [e setFragmentTexture:ld[k].thing atIndex:0];
            [e drawPrimitives:MTLPrimitiveTypeTriangleStrip vertexStart:0 vertexCount:4 instanceCount:1 baseInstance:lateStart + k];
        } else {
            Mesh *m = ld[k].thing;
            [self surface:m encoder:e];
            [e setCullMode:MTLCullModeBack];
            [e setVertexBuffer:m->verts offset:0 atIndex:0];
            [e drawIndexedPrimitives:MTLPrimitiveTypeTriangle indexCount:m->count indexType:MTLIndexTypeUInt32 indexBuffer:m->index
                   indexBufferOffset:0 instanceCount:1 baseVertex:0 baseInstance:lateStart + k];
            [e setCullMode:MTLCullModeNone];
        }
    }
    [e endEncoding];

    id<MTLTexture> lens = _black;
    if (blurred) {
        e = [self pass:t->lens load:MTLLoadActionDontCare pipe:_lens buffer:cb];
        [e setFragmentBytes:&sc length:sizeof sc atIndex:0];
        [e setFragmentTexture:t->hdr atIndex:0];
        [e setFragmentTexture:t->depth atIndex:1];
        [e drawPrimitives:MTLPrimitiveTypeTriangle vertexStart:0 vertexCount:3];
        [e endEncoding];
        lens = t->lens;
    }
    id<MTLTexture> bloom = _black;
    if (fx[2] > 0) {
        for (int k = 0; k < kBloom; k++) {
            e = [self pass:t->down[k] load:MTLLoadActionDontCare pipe:k ? _down : _bright buffer:cb];
            [e setFragmentTexture:k ? t->down[k - 1] : t->hdr atIndex:0];
            [e drawPrimitives:MTLPrimitiveTypeTriangle vertexStart:0 vertexCount:3];
            [e endEncoding];
        }
        for (int k = kBloom - 1; k > 0; k--) {
            e = [self pass:t->down[k - 1] load:MTLLoadActionLoad pipe:_up buffer:cb];
            [e setFragmentTexture:t->down[k] atIndex:0];
            [e drawPrimitives:MTLPrimitiveTypeTriangle vertexStart:0 vertexCount:3];
            [e endEncoding];
        }
        bloom = t->down[0];
    }
    simd_float4 post = simd_make_float4(fx[1], fx[2], fx[13], 0);
    e = [self pass:t->out load:MTLLoadActionDontCare pipe:_post buffer:cb];
    [e setFragmentBytes:&post length:sizeof post atIndex:0];
    [e setFragmentTexture:t->hdr atIndex:0];
    [e setFragmentTexture:lens atIndex:1];
    [e setFragmentTexture:bloom atIndex:2];
    [e drawPrimitives:MTLPrimitiveTypeTriangle vertexStart:0 vertexCount:3];
    [e endEncoding];
    return t->out;
}
@end
