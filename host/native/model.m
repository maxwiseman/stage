#import "model.h"
#import <AppKit/AppKit.h>

@implementation Mesh
- (void)measure:(const float *)v count:(NSUInteger)n {
    simd_float3 lo = INFINITY, hi = -INFINITY;
    for (NSUInteger i = 0; i < n; i++) {
        simd_float3 p = simd_make_float3(v[i * 6], v[i * 6 + 1], v[i * 6 + 2]);
        lo = simd_min(lo, p);
        hi = simd_max(hi, p);
    }
    bounds = n ? simd_make_float4((lo + hi) / 2, simd_length(hi - lo) / 2) : 0;
}
@end

// JSON access that survives a malformed file: anything of the wrong type or out of range is nil.
static NSDictionary *dict(id x) { return [x isKindOfClass:NSDictionary.class] ? x : nil; }
static NSArray *list(id x) { return [x isKindOfClass:NSArray.class] ? x : nil; }
static float num(id x, float other) { return [x isKindOfClass:NSNumber.class] ? [x floatValue] : other; }
static int64_t whole(id x, int64_t other) { return [x isKindOfClass:NSNumber.class] ? [x longLongValue] : other; }
static NSDictionary *item(id all, id index) {
    int64_t i = whole(index, -1);
    return i >= 0 && i < (int64_t)list(all).count ? dict(list(all)[i]) : nil;
}

@interface GlbFile : NSObject {
  @public
    NSDictionary *json;
    NSData *bin;
}
@end
@implementation GlbFile

// The numbers of an accessor, `want` per element and padded with 1, as floats. The limit on their count
// keeps every index exact in a float.
- (NSMutableData *)floats:(id)index want:(int)want {
    NSDictionary *a = item(json[@"accessors"], index), *v = item(json[@"bufferViews"], a[@"bufferView"]);
    if (!a || !v || a[@"sparse"]) return nil;
    int have = (int)whole(@{@"SCALAR" : @1, @"VEC2" : @2, @"VEC3" : @3, @"VEC4" : @4}[a[@"type"] ?: @""], 0);
    int type = (int)whole(a[@"componentType"], 0), size = type == 5126 || type == 5125 ? 4 : type == 5123 ? 2 : type == 5121 ? 1 : 0;
    int64_t n = whole(a[@"count"], 0), start = whole(v[@"byteOffset"], 0) + whole(a[@"byteOffset"], 0), stride = whole(v[@"byteStride"], 0);
    if (stride == 0) stride = have * size;
    if (!have || !size || n <= 0 || n > (1 << 24) || start < 0 || stride < have * size || stride > 4096) return nil;
    if (start + stride * (n - 1) + have * size > (int64_t)bin.length) return nil;
    NSMutableData *out = [NSMutableData dataWithLength:n * want * 4];
    float *o = out.mutableBytes;
    const uint8_t *from = (const uint8_t *)bin.bytes + start;
    BOOL unit = whole(a[@"normalized"], 0) != 0;
    for (int64_t i = 0; i < n; i++)
        for (int k = 0; k < want; k++) {
            const uint8_t *p = from + i * stride + k * size;
            float x = 1;
            if (k < have) {
                if (type == 5126) memcpy(&x, p, 4);
                else if (type == 5125) { uint32_t u; memcpy(&u, p, 4); x = u; }
                else if (type == 5123) { uint16_t u; memcpy(&u, p, 2); x = unit ? u / 65535.0f : u; }
                else x = unit ? *p / 255.0f : *p;
            }
            o[i * want + k] = x;
        }
    return out;
}

static simd_float4x4 placeOf(NSDictionary *node) {
    simd_float4x4 m = matrix_identity_float4x4;
    NSArray *all = list(node[@"matrix"]);
    if (all.count == 16) {
        for (int i = 0; i < 16; i++) m.columns[i / 4][i % 4] = num(all[i], 0);
        return m;
    }
    NSArray *t = list(node[@"translation"]), *r = list(node[@"rotation"]), *s = list(node[@"scale"]);
    if (r.count == 4) m = simd_matrix4x4(simd_quaternion(num(r[0], 0), num(r[1], 0), num(r[2], 0), num(r[3], 1)));
    if (s.count == 3) for (int i = 0; i < 3; i++) m.columns[i] *= num(s[i], 1);
    if (t.count == 3) m.columns[3] = simd_make_float4(num(t[0], 0), num(t[1], 0), num(t[2], 0), 1);
    return m;
}

- (id<MTLTexture>)texture:(id)index device:(id<MTLDevice>)device queue:(id<MTLCommandQueue>)queue {
    NSDictionary *view = item(json[@"bufferViews"], item(json[@"images"], item(json[@"textures"], index)[@"source"])[@"bufferView"]);
    int64_t start = whole(view[@"byteOffset"], 0), n = whole(view[@"byteLength"], 0);
    if (!view || start < 0 || n <= 0 || start + n > (int64_t)bin.length) return nil;
    NSBitmapImageRep *rep = [NSBitmapImageRep imageRepWithData:[bin subdataWithRange:NSMakeRange(start, n)]];
    NSUInteger w = rep.pixelsWide, h = rep.pixelsHigh;
    if (w == 0 || h == 0 || w > 8192 || h > 8192) return nil;
    NSMutableData *px = [NSMutableData dataWithLength:w * h * 4];
    CGColorSpaceRef space = CGColorSpaceCreateWithName(kCGColorSpaceSRGB);
    CGContextRef ctx = CGBitmapContextCreate(px.mutableBytes, w, h, 8, w * 4, space, kCGImageAlphaPremultipliedFirst | kCGBitmapByteOrder32Little);
    CGColorSpaceRelease(space);
    CGContextDrawImage(ctx, CGRectMake(0, 0, w, h), rep.CGImage);
    CGContextRelease(ctx);
    MTLTextureDescriptor *d = [MTLTextureDescriptor texture2DDescriptorWithPixelFormat:MTLPixelFormatBGRA8Unorm width:w height:h mipmapped:YES];
    id<MTLTexture> t = [device newTextureWithDescriptor:d];
    [t replaceRegion:MTLRegionMake2D(0, 0, w, h) mipmapLevel:0 withBytes:px.bytes bytesPerRow:w * 4];
    if (t.mipmapLevelCount > 1) {
        id<MTLCommandBuffer> cb = [queue commandBuffer];
        id<MTLBlitCommandEncoder> blit = [cb blitCommandEncoder];
        [blit generateMipmapsForTexture:t];
        [blit endEncoding];
        [cb commit];
    }
    return t;
}

- (Mesh *)piece:(NSDictionary *)p at:(simd_float4x4)m device:(id<MTLDevice>)device queue:(id<MTLCommandQueue>)queue {
    NSDictionary *at = dict(p[@"attributes"]);
    NSData *pos = [self floats:at[@"POSITION"] want:3], *nrm = [self floats:at[@"NORMAL"] want:3];
    if (!pos || whole(p[@"mode"], 4) != 4) return nil; // only triangles
    NSUInteger n = pos.length / 12;
    const float *ps = pos.bytes, *ns = nrm.length == pos.length ? nrm.bytes : NULL;

    NSData *order = p[@"indices"] ? [self floats:p[@"indices"] want:1] : nil;
    if (p[@"indices"] && !order) return nil;
    NSUInteger count = order ? order.length / 4 : n;
    count -= count % 3;
    if (count == 0) return nil;
    NSMutableData *index = [NSMutableData dataWithLength:count * 4];
    uint32_t *ix = index.mutableBytes;
    for (NSUInteger i = 0; i < count; i++) ix[i] = order ? MIN((uint32_t)((const float *)order.bytes)[i], (uint32_t)n - 1) : (uint32_t)i;

    simd_float3x3 turn = simd_matrix(m.columns[0].xyz, m.columns[1].xyz, m.columns[2].xyz);
    float size = simd_determinant(turn);
    simd_float3x3 upright = fabsf(size) > 1e-12f ? simd_transpose(simd_inverse(turn)) : turn;
    if (size < 0) for (NSUInteger i = 0; i + 2 < count; i += 3) { uint32_t k = ix[i]; ix[i] = ix[i + 1]; ix[i + 1] = k; }
    NSMutableData *verts = [NSMutableData dataWithLength:n * 24];
    simd_float3 *sum = ns ? NULL : calloc(n, sizeof(simd_float3));
    if (sum)
        for (NSUInteger i = 0; i + 2 < count; i += 3) {
            simd_float3 q[3];
            for (int k = 0; k < 3; k++) q[k] = simd_make_float3(ps[ix[i + k] * 3], ps[ix[i + k] * 3 + 1], ps[ix[i + k] * 3 + 2]);
            simd_float3 up = simd_cross(q[1] - q[0], q[2] - q[0]) * (size < 0 ? -1 : 1);
            for (int k = 0; k < 3; k++) sum[ix[i + k]] += up;
        }
    float *v = verts.mutableBytes;
    for (NSUInteger i = 0; i < n; i++) {
        simd_float4 a = simd_mul(m, simd_make_float4(ps[i * 3], ps[i * 3 + 1], ps[i * 3 + 2], 1));
        simd_float3 u = simd_mul(upright, ns ? simd_make_float3(ns[i * 3], ns[i * 3 + 1], ns[i * 3 + 2]) : sum[i]);
        float len = simd_length(u);
        u = len > 1e-12f ? u / len : simd_make_float3(0, 1, 0);
        float row[6] = {a.x, a.y, a.z, u.x, u.y, u.z};
        memcpy(v + i * 6, row, sizeof row);
    }
    free(sum);

    NSDictionary *mat = item(json[@"materials"], p[@"material"]), *pbr = dict(mat[@"pbrMetallicRoughness"]), *image = dict(pbr[@"baseColorTexture"]);
    NSDictionary *extra = dict(mat[@"extensions"]);
    NSData *uv = image ? [self floats:at[[NSString stringWithFormat:@"TEXCOORD_%lld", whole(image[@"texCoord"], 0)]] want:2] : nil;
    NSData *col = [self floats:at[@"COLOR_0"] want:3];
    NSMutableData *skin = [NSMutableData dataWithLength:n * 12];
    for (NSUInteger i = 0; i < n; i++) {
        uint8_t *s = (uint8_t *)skin.mutableBytes + i * 12;
        if (uv.length == n * 8) memcpy(s, (const float *)uv.bytes + i * 2, 8);
        for (int k = 0; k < 3; k++) {
            float c = col.length == n * 12 ? ((const float *)col.bytes)[i * 3 + k] : 1;
            s[8 + k] = (uint8_t)lroundf(sqrtf(simd_clamp(c, 0.0f, 1.0f)) * 255);
        }
        s[11] = 255;
    }

    Mesh *out = [Mesh new];
    out->verts = [device newBufferWithBytes:verts.bytes length:verts.length options:0];
    out->index = [device newBufferWithBytes:index.bytes length:index.length options:0];
    out->skin = [device newBufferWithBytes:skin.bytes length:skin.length options:0];
    out->count = count;
    [out measure:verts.bytes count:n];
    NSArray *base = list(pbr[@"baseColorFactor"]), *lit = list(mat[@"emissiveFactor"]);
    out->color = 1;
    if (base.count == 4) for (int k = 0; k < 4; k++) out->color[k] = num(base[k], 1);
    if (![mat[@"alphaMode"] isEqual:@"BLEND"]) out->color.w = 1;
    out->rough = num(pbr[@"roughnessFactor"], 1);
    out->metal = mat ? num(pbr[@"metallicFactor"], 1) : 0;
    for (id x in lit) out->glow = MAX(out->glow, num(x, 0));
    out->glow *= num(dict(extra[@"KHR_materials_emissive_strength"])[@"emissiveStrength"], 1);
    out->coat = num(dict(extra[@"KHR_materials_clearcoat"])[@"clearcoatFactor"], 0);
    if (uv) out->tex = [self texture:image[@"index"] device:device queue:queue];
    return out;
}

- (void)node:(NSDictionary *)node at:(simd_float4x4)m depth:(int)depth into:(NSMutableArray<Mesh *> *)out device:(id<MTLDevice>)device
       queue:(id<MTLCommandQueue>)queue {
    if (!node || depth > 32) return;
    for (id p in list(item(json[@"meshes"], node[@"mesh"])[@"primitives"])) {
        Mesh *piece = dict(p) ? [self piece:p at:m device:device queue:queue] : nil;
        if (piece) [out addObject:piece];
    }
    for (id k in list(node[@"children"])) {
        NSDictionary *child = item(json[@"nodes"], k);
        [self node:child at:simd_mul(m, placeOf(child)) depth:depth + 1 into:out device:device queue:queue];
    }
}
@end

NSDictionary<NSString *, NSArray<Mesh *> *> *StageLoadModel(NSString *path, id<MTLDevice> device, id<MTLCommandQueue> queue, NSString **why) {
    NSError *err = nil;
    NSData *data = [NSData dataWithContentsOfFile:path options:0 error:&err];
    if (!data) {
        *why = err.localizedDescription;
        return nil;
    }
    const uint8_t *b = data.bytes;
    uint32_t head[5] = {0};
    if (data.length >= sizeof head) memcpy(head, b, sizeof head);
    if (head[0] != 0x46546C67 || head[1] != 2 || head[4] != 0x4E4F534A || 20 + (uint64_t)head[3] > data.length) {
        *why = @"not a .glb file (binary glTF 2.0)";
        return nil;
    }
    GlbFile *f = [GlbFile new];
    f->json = dict([NSJSONSerialization JSONObjectWithData:[data subdataWithRange:NSMakeRange(20, head[3])] options:0 error:NULL]);
    uint64_t at = 20 + (uint64_t)head[3];
    uint32_t chunk[2] = {0};
    if (at + 8 <= data.length) memcpy(chunk, b + at, 8);
    f->bin = chunk[0] && at + 8 + chunk[0] <= data.length ? [data subdataWithRange:NSMakeRange(at + 8, chunk[0])] : [NSData data];
    for (id x in list(f->json[@"extensionsRequired"]))
        if (![@[ @"KHR_materials_clearcoat", @"KHR_materials_emissive_strength" ] containsObject:x]) {
            *why = [NSString stringWithFormat:@"it needs %@, which the app cannot read; export it without that", x];
            return nil;
        }
    NSDictionary *scene = item(f->json[@"scenes"], f->json[@"scene"] ?: @0);
    NSMutableDictionary<NSString *, NSArray<Mesh *> *> *parts = [NSMutableDictionary new];
    for (id k in list(scene[@"nodes"])) {
        NSDictionary *node = item(f->json[@"nodes"], k);
        NSMutableArray<Mesh *> *pieces = [NSMutableArray new];
        [f node:node at:matrix_identity_float4x4 depth:0 into:pieces device:device queue:queue];
        for (Mesh *m in pieces) m->rest = placeOf(node);
        NSString *name = [node[@"name"] isKindOfClass:NSString.class] ? node[@"name"] : [NSString stringWithFormat:@"%@", k];
        if (pieces.count) parts[name] = [parts[name] ?: @[] arrayByAddingObjectsFromArray:pieces];
    }
    if (parts.count == 0) {
        *why = @"no triangles in it";
        return nil;
    }
    return parts;
}
