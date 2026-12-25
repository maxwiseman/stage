// Use the same Pango fonts for flat labels and solid letters in a scene.
#include "render.h"

typedef struct { float x, y; } Point;
typedef struct { Point a, b; } Edge;
typedef struct { float bottom, top; } Crossing;
typedef struct { int32_t id; GArray *vertices, *indices; } Solid;

void free_letter_mesh(gpointer item) {
    Solid *s = item;
    g_array_unref(s->vertices);
    g_array_unref(s->indices);
    g_free(s);
}

static void quad(Solid *s, Point a, Point b, Point c, Point d, float z0, float z1, float nx, float ny, float nz) {
    uint32_t i = s->vertices->len;
    float v[4][6] = {{a.x,a.y,z0,nx,ny,nz}, {b.x,b.y,z0,nx,ny,nz},
                     {c.x,c.y,z1,nx,ny,nz}, {d.x,d.y,z1,nx,ny,nz}};
    uint32_t ix[6] = {i, i+1, i+2, i, i+2, i+3};
    g_array_append_vals(s->vertices, v, 4);
    g_array_append_vals(s->indices, ix, 6);
}

static int compare_y(gconstpointer a, gconstpointer b) {
    float d = *(const float *)a - *(const float *)b;
    return (d > 0) - (d < 0);
}

static int compare_x(gconstpointer a, gconstpointer b) {
    const Crossing *p = a, *q = b;
    float d = (p->bottom + p->top) - (q->bottom + q->top);
    return (d > 0) - (d < 0);
}

static void extrude(Solid *s, PangoLayout *line, float em, float z, int align) {
    int width;
    pango_layout_get_size(line, &width, NULL);
    double x = .5 * align * width / PANGO_SCALE;
    double baseline = pango_layout_get_baseline(line) / (double)PANGO_SCALE;
    cairo_surface_t *surface = cairo_recording_surface_create(CAIRO_CONTENT_ALPHA, NULL);
    cairo_t *cr = cairo_create(surface);
    cairo_set_tolerance(cr, em * .002);
    pango_cairo_layout_path(cr, line);
    cairo_path_t *path = cairo_copy_path_flat(cr);
    cairo_destroy(cr);
    cairo_surface_destroy(surface);

    g_autoptr(GArray) edges = g_array_new(FALSE, FALSE, sizeof(Edge));
    g_autoptr(GArray) ys = g_array_new(FALSE, FALSE, sizeof(float));
    Point curr = {0}, start = {0};
    double area = 0;
    for (int i = 0; i < path->num_data; i += path->data[i].header.length) {
        cairo_path_data_t *p = path->data + i;
        Point next = p->header.type == CAIRO_PATH_CLOSE_PATH ? start :
            (Point){(p[1].point.x - x) / em, (baseline - p[1].point.y) / em};
        if (p->header.type == CAIRO_PATH_MOVE_TO) start = next;
        else if (curr.x != next.x || curr.y != next.y) {
            Edge edge = {curr, next};
            g_array_append_val(edges, edge);
            g_array_append_val(ys, next.y);
            area += curr.x * next.y - next.x * curr.y;
        }
        curr = next;
    }
    cairo_path_destroy(path);
    for (unsigned i = 0; i < edges->len; i++) {
        Edge e = g_array_index(edges, Edge, i);
        Point a = area < 0 ? e.b : e.a, b = area < 0 ? e.a : e.b;
        float dx = b.x - a.x, dy = b.y - a.y, length = hypotf(dx, dy);
        quad(s, a, b, b, a, -z, z, dy / length, -dx / length, 0);
    }
    // Within a band bounded by adjacent vertex heights, each filled span is a
    // trapezoid. Pair intersections left to right to leave counters open.
    g_array_sort(ys, compare_y);
    g_autoptr(GArray) hits = g_array_new(FALSE, FALSE, sizeof(Crossing));
    for (unsigned j = 1; j < ys->len; j++) {
        float lo = g_array_index(ys, float, j-1), hi = g_array_index(ys, float, j);
        if (lo == hi) continue;
        g_array_set_size(hits, 0);
        for (unsigned i = 0; i < edges->len; i++) {
            Edge e = g_array_index(edges, Edge, i);
            if (MAX(e.a.y,e.b.y) <= lo || MIN(e.a.y,e.b.y) >= hi) continue;
            float slope = (e.b.x - e.a.x) / (e.b.y - e.a.y);
            Crossing hit = {e.a.x + slope * (lo - e.a.y), e.a.x + slope * (hi - e.a.y)};
            g_array_append_val(hits, hit);
        }
        g_array_sort(hits, compare_x);
        for (unsigned i = 1; i < hits->len; i += 2) {
            Crossing left = g_array_index(hits, Crossing, i-1), right = g_array_index(hits, Crossing, i);
            Point a = {left.bottom, lo}, b = {right.bottom, lo}, c = {right.top, hi}, d = {left.top, hi};
            quad(s, a, b, c, d, z, z, 0, 0, 1);
            quad(s, d, c, b, a, -z, -z, 0, 0, -1);
        }
    }
}

int32_t letter_mesh(Canvas *c, const float *a) {
    static int32_t serial;
    g_autofree char *text = words(c, a + 23), *font = words(c, a + 25);
    g_autofree char *key = g_strdup_printf("%g|%g|%g|%s|%s", a[20], a[21], a[22], font, text);
    Solid *s = g_hash_table_lookup(c->labels, key);
    if (!s) {
        s = g_new0(Solid, 1);
        s->id = -1000000 - (++serial);
        s->vertices = g_array_new(FALSE, FALSE, 6 * sizeof(float));
        s->indices = g_array_new(FALSE, FALSE, sizeof(uint32_t));
        g_autoptr(PangoLayout) line = layout(text, font, 100, a[21], 0, 0);
        extrude(s, line, 100, a[20] / 2, a[22]);
        if (g_hash_table_size(c->labels) >= 64) g_hash_table_remove_all(c->labels);
        g_hash_table_insert(c->labels, g_steal_pointer(&key), s);
    }
    return s->indices->len && stage_scene_mesh(c->scene, s->id, (const float *)s->vertices->data,
        s->vertices->len, (const uint32_t *)s->indices->data, s->indices->len) ? s->id : 0;
}
