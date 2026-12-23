#import "glyphs.h"

typedef struct { simd_float2 *p; int n, cap; } Loop;

static void add(Loop *l, simd_float2 p) {
    if (l->n && simd_distance(l->p[l->n - 1], p) < 1e-4f) return;
    if (l->n == l->cap) l->p = realloc(l->p, (l->cap = l->cap ? l->cap * 2 : 32) * sizeof *l->p);
    l->p[l->n++] = p;
}
static float area(const simd_float2 *p, int n) {
    float a = 0;
    for (int i = 0; i < n; i++) {
        simd_float2 q = p[(i + 1) % n];
        a += p[i].x * q.y - q.x * p[i].y;
    }
    return a / 2;
}
static float cross2(simd_float2 a, simd_float2 b, simd_float2 c) { return (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x); }

static void vertex(NSMutableData *v, float x, float y, float z, simd_float3 n) {
    float f[6] = {x, y, z, n.x, n.y, n.z};
    [v appendBytes:f length:sizeof f];
}

// Cuts a polygon into triangles by clipping ears. `ids` maps loop positions to vertices.
static void clip(const simd_float2 *pts, int *ids, int n, void (^emit)(int, int, int)) {
    int guard = n * n;
    int i = 0;
    while (n > 3 && guard-- > 0) {
        int a = ids[(i + n - 1) % n], b = ids[i % n], c = ids[(i + 1) % n];
        BOOL ear = cross2(pts[a], pts[b], pts[c]) > 1e-9f;
        for (int k = 0; ear && k < n; k++) {
            simd_float2 p = pts[ids[k]];
            if (simd_equal(p, pts[a]) || simd_equal(p, pts[b]) || simd_equal(p, pts[c])) continue;
            if (cross2(pts[a], pts[b], p) >= 0 && cross2(pts[b], pts[c], p) >= 0 && cross2(pts[c], pts[a], p) >= 0) ear = NO;
        }
        if (ear || guard < n) {
            emit(a, b, c);
            int at = i % n;
            memmove(ids + at, ids + at + 1, (size_t)(n - at - 1) * sizeof *ids);
            n--;
            i = at ? at - 1 : n - 1;
        } else {
            i++;
        }
    }
    if (n == 3) emit(ids[0], ids[1], ids[2]);
}

static void solid(Loop *loops, int count, float depth, float bevel, NSMutableData *verts, NSMutableData *index) {
    int total = 0;
    for (int l = 0; l < count; l++) {
        Loop *lp = &loops[l];
        if (lp->n > 1 && simd_distance(lp->p[0], lp->p[lp->n - 1]) < 1e-4f) lp->n--;
        if ((area(lp->p, lp->n) > 0) != (l == 0)) // outside runs anticlockwise, holes clockwise
            for (int i = 0; i < lp->n / 2; i++) {
                simd_float2 t = lp->p[i];
                lp->p[i] = lp->p[lp->n - 1 - i];
                lp->p[lp->n - 1 - i] = t;
            }
        total += lp->n;
    }
    enum { STEPS = 4 };
    simd_float2 *face = malloc((size_t)total * sizeof *face);
    int at = 0;
    for (int l = 0; l < count; l++) {
        Loop *lp = &loops[l];
        for (int i = 0; i < lp->n; i++) {
            simd_float2 p = lp->p[i], q = lp->p[(i + 1) % lp->n], o = lp->p[(i + lp->n - 1) % lp->n], r = lp->p[(i + 2) % lp->n];
            simd_float2 d = simd_normalize(q - p), before = simd_normalize(p - o), after = simd_normalize(r - q);
            simd_float2 n = {d.y, -d.x}, nb = {before.y, -before.x}, na = {after.y, -after.x};
            // Gentle turns are curves and get a shared normal; sharp ones stay corners.
            simd_float2 n0 = simd_dot(n, nb) > 0.8f ? simd_normalize(n + nb) : n, n1 = simd_dot(n, na) > 0.8f ? simd_normalize(n + na) : n;
            simd_float2 m0 = n + nb, m1 = n + na;
            m0 /= MAX(simd_dot(m0, n), 0.5f);
            m1 /= MAX(simd_dot(m1, n), 0.5f);
            face[at + i] = p - m0 * bevel;
            uint32_t base = (uint32_t)(verts.length / 24);
            for (int s = 0; s < STEPS * 2; s++) {
                BOOL front = s >= STEPS;
                float u = (front ? s - STEPS : STEPS - 1 - s) / (float)(STEPS - 1) * (float)M_PI_2;
                float in = bevel * (1 - cosf(u)), z = (depth / 2 - bevel + bevel * sinf(u)) * (front ? 1 : -1);
                simd_float2 a = p - m0 * in, b = q - m1 * in;
                vertex(verts, a.x, a.y, z, simd_make_float3(n0.x * cosf(u), n0.y * cosf(u), sinf(u) * (front ? 1 : -1)));
                vertex(verts, b.x, b.y, z, simd_make_float3(n1.x * cosf(u), n1.y * cosf(u), sinf(u) * (front ? 1 : -1)));
            }
            for (uint32_t s = 0; s < STEPS * 2 - 1; s++) {
                uint32_t k = base + s * 2, t[6] = {k, k + 1, k + 2, k + 1, k + 3, k + 2};
                [index appendBytes:t length:sizeof t];
            }
        }
        at += lp->n;
    }
    // Holes are joined to the outside with a bridge so the face becomes one polygon.
    int *ids = malloc((size_t)(total + count * 2) * sizeof *ids), n = loops[0].n;
    for (int i = 0; i < n; i++) ids[i] = i;
    BOOL *done = calloc((size_t)count, sizeof *done);
    for (int round = 1; round < count; round++) {
        int best = -1, bh = 0, start = 0, bestStart = 0;
        float bx = -1e9f;
        for (int l = 0; l < count; l++) {
            if (l && !done[l])
                for (int i = 0; i < loops[l].n; i++)
                    if (face[start + i].x > bx) {
                        bx = face[start + i].x;
                        best = l;
                        bh = i;
                        bestStart = start;
                    }
            start += loops[l].n;
        }
        done[best] = YES;
        simd_float2 h = face[bestStart + bh];
        int join = -1;
        float near = 1e9f;
        for (int i = 0; i < n; i++) {
            simd_float2 p = face[ids[i]];
            float dist = simd_distance(p, h);
            if (dist >= near) continue;
            BOOL blocked = NO;
            for (int k = 0; k < n && !blocked; k++) {
                simd_float2 a = face[ids[k]], b = face[ids[(k + 1) % n]];
                if (simd_equal(a, p) || simd_equal(b, p)) continue;
                blocked = cross2(h, p, a) * cross2(h, p, b) < 0 && cross2(a, b, h) * cross2(a, b, p) < 0;
            }
            if (!blocked) {
                near = dist;
                join = i;
            }
        }
        if (join < 0) continue;
        int hn = loops[best].n;
        memmove(ids + join + hn + 2 + 1, ids + join + 1, (size_t)(n - join - 1) * sizeof *ids);
        for (int i = 0; i <= hn; i++) ids[join + 1 + i] = bestStart + (bh + i) % hn;
        ids[join + hn + 2] = ids[join];
        n += hn + 2;
    }
    uint32_t base = (uint32_t)(verts.length / 24);
    for (int i = 0; i < total; i++) {
        vertex(verts, face[i].x, face[i].y, depth / 2, simd_make_float3(0, 0, 1));
        vertex(verts, face[i].x, face[i].y, -depth / 2, simd_make_float3(0, 0, -1));
    }
    clip(face, ids, n, ^(int a, int b, int c) {
        uint32_t t[6] = {base + a * 2, base + b * 2, base + c * 2, base + a * 2 + 1, base + c * 2 + 1, base + b * 2 + 1};
        [index appendBytes:t length:sizeof t];
    });
    free(done);
    free(ids);
    free(face);
}

void StageExtrude(CTLineRef line, float em, float depth, int align, NSMutableData *verts, NSMutableData *index) {
    double width = CTLineGetTypographicBounds(line, NULL, NULL, NULL);
    float shift = align == 1 ? -width / 2 : align == 2 ? -width : 0;
    for (id item in (__bridge NSArray *)CTLineGetGlyphRuns(line)) {
        CTRunRef run = (__bridge CTRunRef)item;
        CTFontRef font = (__bridge CTFontRef)((__bridge NSDictionary *)CTRunGetAttributes(run))[(id)kCTFontAttributeName];
        for (CFIndex g = 0; g < CTRunGetGlyphCount(run); g++) {
            CGGlyph glyph;
            CGPoint at;
            CTRunGetGlyphs(run, CFRangeMake(g, 1), &glyph);
            CTRunGetPositions(run, CFRangeMake(g, 1), &at);
            CGPathRef raw = CTFontCreatePathForGlyph(font, glyph, NULL);
            if (!raw) continue;
            CGPathRef flat = CGPathCreateCopyByFlattening(raw, em * 0.002);
            CGPathRef clean = CGPathCreateCopyByNormalizing(flat, false);
            NSArray *parts = CFBridgingRelease(CGPathCreateSeparateComponents(clean, false));
            for (id part in parts) {
                Loop store[16] = {0}, *loops = store;
                __block int count = 0;
                CGPathApplyWithBlock((__bridge CGPathRef)part, ^(const CGPathElement *e) {
                    if (e->type == kCGPathElementMoveToPoint && count < 16) count++;
                    if (count == 0 || e->type == kCGPathElementCloseSubpath) return;
                    add(&loops[count - 1], simd_make_float2((e->points[0].x + at.x + shift) / em, (e->points[0].y + at.y) / em));
                });
                int kept = 0, big = 0;
                for (int l = 0; l < count; l++) {
                    if (loops[l].n < 3) { free(loops[l].p); continue; }
                    loops[kept++] = loops[l];
                }
                for (int l = 1; l < kept; l++)
                    if (fabsf(area(loops[l].p, loops[l].n)) > fabsf(area(loops[big].p, loops[big].n))) big = l;
                if (kept) {
                    Loop t = loops[0];
                    loops[0] = loops[big];
                    loops[big] = t;
                    solid(loops, kept, depth, MIN(0.018f, depth * 0.3f), verts, index);
                }
                for (int l = 0; l < kept; l++) free(loops[l].p);
            }
            CGPathRelease(clean);
            CGPathRelease(flat);
            CGPathRelease(raw);
        }
    }
}
