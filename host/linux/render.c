// Stage canvas commands. Headless shots and GTK use the same fonts and compositor.
#include "render.h"
#include <gdk/gdk.h>
#include <stdio.h>
#include <string.h>

Canvas canvases[VIEWS];

PangoLayout *layout(const char *text, const char *face, double size, double weight, double width, double tracking) {
    static PangoContext *context;
    if (!context) {
        context = pango_font_map_create_context(pango_cairo_font_map_get_default());
        pango_context_set_round_glyph_positions(context, FALSE);
        cairo_font_options_t *options = cairo_font_options_create();
        cairo_font_options_set_hint_metrics(options, CAIRO_HINT_METRICS_OFF);
        pango_cairo_context_set_font_options(context, options);
        cairo_font_options_destroy(options);
    }
    PangoLayout *line = pango_layout_new(context);
    PangoFontDescription *font = pango_font_description_new();
    if (!face || !*face || !strcmp(face, "rounded")) face = "Sans";
    if (!strcmp(face, "mono")) face = "Monospace";
    // Missing condensed faces need a narrower fallback than the default Sans.
    g_autofree char *fallback = g_str_has_suffix(face, " Condensed") ?
        g_strdup_printf("%s,Roboto Condensed,Liberation Sans,Sans", face) : NULL;
    pango_font_description_set_family(font, fallback ? fallback : face);
    pango_font_description_set_absolute_size(font, size * PANGO_SCALE);
    pango_font_description_set_weight(font, (PangoWeight)weight);
    pango_layout_set_font_description(line, font);
    pango_font_description_free(font);
    if (width > 0) pango_layout_set_width(line, width * PANGO_SCALE);
    if (tracking) {
        PangoAttrList *attrs = pango_attr_list_new();
        pango_attr_list_insert(attrs, pango_attr_letter_spacing_new(size * tracking * PANGO_SCALE));
        pango_layout_set_attributes(line, attrs);
        pango_attr_list_unref(attrs);
    }
    pango_layout_set_text(line, text, -1);
    return line;
}

static StageMeasure measure(const float *a, const uint8_t *text) {
    g_autofree char *value = g_strndup((const char *)text + (size_t)a[6], a[7]);
    g_autofree char *font = g_strndup((const char *)text + (size_t)a[8], a[9]);
    g_autoptr(PangoLayout) l = layout(value, font, a[1], a[2], a[3], a[5]);
    int w;
    pango_layout_get_size(l, &w, NULL);
    return (StageMeasure){a[0], (float)w / PANGO_SCALE, pango_layout_get_line_count(l) * a[1] * a[4]};
}

static void color(cairo_t *cr, const float *c) {
    cairo_set_source_rgba(cr, c[0], c[1], c[2], c[3]);
}
static void label(cairo_t *cr, Canvas *c, const float *a) {
    g_autofree char *value = words(c, a + 16);
    g_autofree char *font = words(c, a + 18);
    g_autoptr(PangoLayout) l = layout(value, font, a[6], a[7], a[9], a[11]);
    double dy = a[6] * a[10];
    double y = a[20] == 0 ? .81 * a[6] : a[20] == 1 ? .345 * a[6] - (pango_layout_get_line_count(l)-1) * dy / 2 : 0;
    color(cr, a + 12);
    for (GSList *p = pango_layout_get_lines_readonly(l); p; p = p->next, y += dy) {
        PangoRectangle rect;
        pango_layout_line_get_extents(p->data, NULL, &rect);
        cairo_move_to(cr, -.5 * a[8] * rect.width / PANGO_SCALE, y);
        pango_cairo_show_layout_line(cr, p->data);
    }
}

static const char *symbol(const char *name) {
    static const char *const icons[][2] = {
        {"heart", "♡"}, {"heart.fill", "♥"}, {"eye", "◉"}, {"checkmark", "✓"}, {"play.fill", "▶"},
        {"pause.fill", "Ⅱ"}, {"arrow.right", "→"}, {"arrow.left", "←"}, {"arrow.counterclockwise", "↺"},
        {"paperplane.fill", "➤"}, {"equal", "="}, {"scope", "◎"}, {"plus", "+"}, {"minus", "−"},
        {"xmark", "×"}, {"arrow.clockwise", "↻"}, {"clock", "◷"}, {"stop.fill", "■"},
        {"arrow.up", "↑"}, {"arrow.down", "↓"}, {"arrow.trianglehead.clockwise", "↻"},
        {"arrow.trianglehead.counterclockwise", "↺"}, {"exclamationmark.octagon.fill", "⚠"},
        {"hand.point.right.fill", "☞"}, {"scissors", "✂"}, {"paintbrush.pointed.fill", "✎"},
        {"wind", "≋"}, {"point.topleft.down.to.point.bottomright.curvepath", "↝"}
    };
    for (unsigned i = 0; i < G_N_ELEMENTS(icons); i++) if (!strcmp(icons[i][0], name)) return icons[i][1];
    return "";
}

char *caption(Canvas *c, const float *a) {
    g_autofree char *label = words(c, a+9), *name = words(c, a+11);
    const char *glyph = symbol(name);
    if (!*glyph) return g_steal_pointer(&label);
    if (!*label) return g_strdup(glyph);
    return g_strconcat(glyph, "  ", label, NULL);
}

static void rounded(cairo_t *cr, double x, double y, double w, double h, double r) {
    r = CLAMP(r, 0, MIN(w, h) / 2);
    if (r <= 0) { cairo_rectangle(cr, x, y, w, h); return; }
    cairo_new_sub_path(cr);
    cairo_arc(cr, x+w-r, y+r, r, -M_PI_2, 0);
    cairo_arc(cr, x+w-r, y+h-r, r, 0, M_PI_2);
    cairo_arc(cr, x+r, y+h-r, r, M_PI_2, M_PI);
    cairo_arc(cr, x+r, y+r, r, M_PI, 3*M_PI_2);
    cairo_close_path(cr);
}

static void rect(cairo_t *cr, const float *a) {
    double w = a[6], h = a[7], x = cos(a[17]), y = sin(a[17]);
    double d = (fabs(x * w) + fabs(y * h)) / 2;
    cairo_pattern_t *gradient = cairo_pattern_create_linear(-x*d, -y*d, x*d, y*d);
    cairo_pattern_add_color_stop_rgba(gradient, 0, a[9], a[10], a[11], a[12]);
    cairo_pattern_add_color_stop_rgba(gradient, 1, a[13], a[14], a[15], a[16]);
    cairo_set_source(cr, gradient);
    cairo_pattern_destroy(gradient);
    if (a[23] > 0) {
        // Average concentric silhouettes for a soft edge without a full-screen filter pass.
        cairo_save(cr);
        cairo_rectangle(cr, -w/2-a[23], -h/2-a[23], w+2*a[23], h+2*a[23]);
        cairo_clip(cr);
        cairo_push_group(cr);
        cairo_set_operator(cr, CAIRO_OPERATOR_ADD);
        for (int i = -8; i <= 8; i++) {
            double p = a[23] * i / 8;
            if (w + 2*p <= 0 || h + 2*p <= 0) continue;
            cairo_save(cr);
            rounded(cr, -w/2-p, -h/2-p, w+2*p, h+2*p, a[8]+p);
            cairo_clip(cr);
            cairo_paint_with_alpha(cr, exp(-i*i/32.) / 9.6944);
            cairo_restore(cr);
        }
        cairo_pop_group_to_source(cr);
        cairo_paint(cr);
        cairo_restore(cr);
    } else {
        rounded(cr, -w/2, -h/2, w, h, a[8]);
        cairo_fill(cr);
    }
    if (a[18] > 0) {
        rounded(cr, -w/2, -h/2, w, h, a[8]);
        color(cr, a + 19);
        cairo_set_line_width(cr, a[18]);
        cairo_stroke(cr);
    }
}

static void glass(cairo_t *cr, const float *a) {
    rounded(cr, a[1], a[2], a[3], a[4], a[5]);
    if (a[11]) cairo_set_source_rgba(cr, .04, .08, .14, a[10] ? .58 : .84);
    else cairo_set_source_rgba(cr, 1, 1, 1, a[10] ? .58 : .87);
    cairo_fill_preserve(cr);
    color(cr, a + 6);
    cairo_fill_preserve(cr);
    cairo_set_source_rgba(cr, 1, 1, 1, .46);
    cairo_set_line_width(cr, 2);
    cairo_stroke(cr);
}

// Keep the panel and its contents together until their matching widgets finish fading.
typedef struct { cairo_pattern_t *paint; double alpha; bool seen; } Panel;

static void free_panel(gpointer item) {
    Panel *panel = item;
    cairo_pattern_destroy(panel->paint);
    g_free(panel);
}

static void draw_panel(Canvas *c, cairo_t *cr, Panel *panel) {
    cairo_save(cr);
    cairo_set_source(cr, panel->paint);
    cairo_paint_with_alpha(cr, fade(&panel->alpha, c->view->in.dt, panel->seen));
    cairo_restore(cr);
}

ControlTone control_tone(Canvas *c, const float *a, int prior) {
    double x = a[2] + a[4]/2, y = a[3] + a[5]/2;
    double left = a[2], right = left + a[4];
    const float *p = c->view->words;
    const float *panel = NULL;
    for (size_t i = 0; i + 1 < c->view->out.words; i += 2 + (size_t)p[i+1]) {
        const float *b = p + i + 2;
        if (p[i] == OP_GLASS && x >= b[1] && x < b[1]+b[3] && y >= b[2] && y < b[2]+b[4]) panel = b;
        // Equal buttons on a row of choices should share a tone. Otherwise
        // the one over brighter scenery can look like a suggested answer.
        if (p[i] == OP_CONTROL && a[1] == 0 && b[1] == 0 && b[3] == a[3] && b[4] == a[4] && b[5] == a[5]) {
            left = MIN(left, b[2]);
            right = MAX(right, b[2] + b[4]);
        }
    }
    if (panel) return (ControlTone){.dark = panel[11] > .5};
    x = (left + right) / 2;
    cairo_surface_flush(c->picture);
    unsigned w = cairo_image_surface_get_width(c->picture), h = cairo_image_surface_get_height(c->picture);
    int row = cairo_image_surface_get_stride(c->picture);
    const unsigned char *data = cairo_image_surface_get_data(c->picture);
    double sum = 0;
    for (int i = -3; i <= 3; i++) for (int j = -1; j <= 1; j++) {
        unsigned px = CLAMP((int)((x+i*(right-left)/8)*c->scale), 0, (int)w-1);
        unsigned py = CLAMP((int)((y+j*a[5]/4)*c->scale), 0, (int)h-1);
        const unsigned char *b = data + py*row + px*4;
        sum += .2126*b[2] + .7152*b[1] + .0722*b[0];
    }
    // Hysteresis keeps a button over moving scenery from flickering.
    double threshold = prior < 0 ? .44 : prior ? .52 : .36;
    return (ControlTone){.dark = sum < threshold * 21 * 255, .bare = true};
}

static void pill(cairo_t *cr, double x, double y, double w, double h, const float *ink) {
    if (w <= 0 || h <= 0) return;
    rounded(cr, x-w/2, y-h/2, w, h, h/2);
    color(cr, ink);
    cairo_fill(cr);
}

static void say(cairo_t *cr, const char *label, double x, double y, double room, double size, const float *ink) {
    g_autoptr(PangoLayout) text = layout(label, "", size, 600, 0, 0);
    int w;
    pango_layout_get_size(text, &w, NULL);
    cairo_save(cr);
    cairo_translate(cr, x, y);
    double k = MIN(1., MAX(1.,room) * PANGO_SCALE / MAX(w,1));
    cairo_scale(cr, k, k);
    color(cr, ink);
    cairo_move_to(cr, -.5*w/PANGO_SCALE, .345*size);
    pango_cairo_show_layout_line(cr, pango_layout_get_line_readonly(text, 0));
    cairo_restore(cr);
}

// Offscreen controls, also used in the presenter's previews. Live controls are GTK widgets.
static void standin(cairo_t *cr, Canvas *c, const float *a, ControlTone tone) {
    unsigned kind = a[1];
    double w = a[4], h = a[5], x = a[2] + w/2, y = a[3] + h/2;
    const float white[] = {1,1,1,1}, black[] = {.1,.12,.16,1}, blue[] = {0,.45,1,1};
    bool dark = tone.dark;
    const float *accent = a[16] > 0 ? a+13 : blue;
    const float *paper = .3*accent[0]+.59*accent[1]+.11*accent[2] > .72 ? black : white;
    const float *ink = dark ? white : black;
    const float track[] = {ink[0], ink[1], ink[2], .17};
    if (kind == 2) {
        double u = a[8] > a[7] ? CLAMP((a[6]-a[7])/(a[8]-a[7]), 0, 1) : 0;
        double left = a[2], dx = h/3 + (w-2*h/3)*u;
        pill(cr, x, y, w, h/6, track);
        pill(cr, left+dx/2, y, dx, h/6, accent);
        pill(cr, left+dx, y+h*.03, h*.72, h*.62, (float[]){0,0,0,.13});
        pill(cr, left+dx, y, h*.67, h*.56, white);
    } else if (kind == 4) {
        double z = MIN(h/36, w/54);
        pill(cr, x, y, z*54, z*24, a[6] ? accent : track);
        pill(cr, x+(a[6] ? 10 : -10)*z, y, z*32, z*20, white);
    } else {
        g_autofree char *label = caption(c, a);
        // A label can straddle a light object and dark ground. Give bare
        // controls enough backing even on the less typical half of the image.
        const float *base = dark ? (float[]){.16,.19,.24,.82} : (float[]){.83,.86,.89,.88};
        if (kind != 5) pill(cr, x, y, w, h, kind == 1 ? accent : tone.bare ? base : track);
        if (kind == 3) {
            g_auto(GStrv) parts = g_strsplit(label, "\n", -1);
            unsigned count = g_strv_length(parts);
            if (!count) return;
            double each = w / count;
            const float *tab = tone.bare ? ink : (float[]){ink[0],ink[1],ink[2],.29};
            const float *selected_ink = !a[7] ? paper : !tone.bare ? ink : dark ? black : white;
            for (unsigned i = 0; i < count; i++) {
                bool selected = i == (unsigned)a[6];
                double mid = a[2] + each * (i+.5);
                if (selected) pill(cr, mid, y, each, h, a[7] ? tab : accent);
                say(cr, parts[i], mid, y, each - .4*h, .4*h, selected ? selected_ink : ink);
            }
        } else {
            const float *fg = kind == 1 ? paper : ink;
            say(cr, label, x, y, w - .48*h, h*.4, (float[]){fg[0], fg[1], fg[2], a[17] ? .35f : 1.f});
        }
    }
}

static void controls(cairo_t *cr, Canvas *c) {
    // Sample the untouched picture for every control, as GTK does. An earlier
    // button drawn into the PNG must not change the tone of its neighbours.
    typedef struct { const float *args; ControlTone tone; } Standin;
    g_autoptr(GArray) list = g_array_new(FALSE, FALSE, sizeof(Standin));
    const float *p = c->view->words;
    for (size_t i = 0; i + 1 < c->view->out.words; i += 2 + (size_t)p[i+1]) {
        if (p[i] != OP_CONTROL) continue;
        const float *a = p + i + 2;
        Standin item = {a, control_tone(c, a, -1)};
        g_array_append_val(list, item);
    }
    for (unsigned i = 0; i < list->len; i++) {
        Standin item = g_array_index(list, Standin, i);
        standin(cr, c, item.args, item.tone);
    }
}

static cairo_surface_t *asset(Canvas *c, const float *at) {
    g_autofree char *name = words(c, at);
    g_autofree char *path = g_path_is_absolute(name) ? g_strdup(name) : g_build_filename(c->folder, name, NULL);
    cairo_surface_t *img = g_hash_table_lookup(c->images, path);
    if (!img) {
        g_autoptr(GdkPixbuf) pixbuf = gdk_pixbuf_new_from_file(path, NULL);
        if (!pixbuf) { fprintf(stderr, "stage: cannot read image %s\n", path); return NULL; }
        img = cairo_image_surface_create(CAIRO_FORMAT_ARGB32, gdk_pixbuf_get_width(pixbuf), gdk_pixbuf_get_height(pixbuf));
        cairo_t *cr = cairo_create(img);
        gdk_cairo_set_source_pixbuf(cr, pixbuf, 0, 0);
        cairo_paint(cr);
        cairo_destroy(cr);
        g_hash_table_insert(c->images, g_steal_pointer(&path), img);
    }
    return img;
}

static void picture(cairo_t *cr, cairo_surface_t *img, double w, double h, double radius, double alpha, const float *ink) {
    rounded(cr, -w/2, -h/2, w, h, radius);
    cairo_clip(cr);
    cairo_translate(cr, -w/2, -h/2);
    cairo_scale(cr, w / cairo_image_surface_get_width(img), h / cairo_image_surface_get_height(img));
    if (ink) {
        color(cr, ink);
        cairo_mask_surface(cr, img, 0, 0);
    } else {
        cairo_set_source_surface(cr, img, 0, 0);
        cairo_pattern_set_extend(cairo_get_source(cr), CAIRO_EXTEND_PAD);
        cairo_paint_with_alpha(cr, alpha);
    }
}

// Walk a sheet or nested layer. Scenes and layers each consume through their closing command.
static bool draw(Canvas *c, cairo_t *cr, size_t *pos, bool live) {
    const float *p = c->view->words;
    size_t end = c->view->out.words;
    cairo_set_line_cap(cr, CAIRO_LINE_CAP_ROUND);
    while (*pos + 1 < end) {
        size_t i = *pos, n = p[i+1];
        int op = p[i];
        if (n > end - i - 2) return false;
        const float *a = p + i + 2;
        *pos = i + n + 2;
        if (op == OP_LAYER_END || op == OP_GLASS_END) break;
        if (op == OP_CLIP) {
            cairo_save(cr);
            cairo_rectangle(cr, a[0], a[1], a[2], a[3]);
            cairo_clip(cr);
            continue;
        }
        if (op == OP_UNCLIP) { cairo_restore(cr); continue; }
        if (op == OP_MESHDATA && !mesh(c, a, n)) return false;
        if (op == OP_LAYER_BEGIN) {
            int w = CLAMP(lround(a[1]*c->scale),1,8192), h = CLAMP(lround(a[2]*c->scale),1,8192);
            cairo_surface_t *sub = cairo_image_surface_create(CAIRO_FORMAT_ARGB32, w, h);
            cairo_t *child = cairo_create(sub);
            cairo_scale(child, w/a[1], h/a[2]);
            bool ok = draw(c, child, pos, false);
            cairo_destroy(child);
            g_hash_table_replace(c->layers, GUINT_TO_POINTER((unsigned)a[0]), sub);
            if (!ok) return false;
            continue;
        }
        if (op == OP_SCENE) {
            while (*pos + 1 < end && p[*pos] != OP_SCENE_END) *pos += 2 + (size_t)p[*pos + 1];
            if (*pos + 1 >= end || n != SCENE_WORDS) return false;
            size_t count = *pos - i - 2;
            *pos += 2;
            if (a[2] <= 0 || a[3] <= 0 || a[5] <= 0) continue;
            cairo_surface_t *img = scene(c, a, count);
            if (!img) { fprintf(stderr, "stage: scene render failed\n"); return false; }
            cairo_save(cr);
            cairo_translate(cr, a[0]+a[2]/2, a[1]+a[3]/2);
            picture(cr, img, a[2], a[3], a[4], a[5], NULL);
            cairo_restore(cr);
            cairo_surface_destroy(img);
            continue;
        }
        if (op == OP_GLASS) {
            if (live) {
                cairo_save(cr);
                cairo_rectangle(cr, a[1]-2, a[2]-2, a[3]+4, a[4]+4);
                cairo_clip(cr);
                cairo_push_group(cr);
            }
            glass(cr, a);
            bool ok = draw(c, cr, pos, false);
            if (live) {
                gpointer key = GUINT_TO_POINTER((unsigned)a[0]);
                Panel *panel = g_hash_table_lookup(c->panels, key);
                if (!panel) {
                    panel = g_new0(Panel, 1);
                    g_hash_table_insert(c->panels, key, panel);
                } else cairo_pattern_destroy(panel->paint);
                panel->paint = cairo_pop_group(cr);
                panel->seen = true;
                cairo_restore(cr);
                draw_panel(c, cr, panel);
            }
            if (!ok) return false;
            continue;
        }
        if (op < OP_RECT || op > OP_VIEW) continue;
        cairo_save(cr);
        if (op == OP_LINE || op == OP_TRI) {
            cairo_move_to(cr, a[0], a[1]);
            cairo_line_to(cr, a[2], a[3]);
            if (op == OP_TRI) {
                cairo_line_to(cr, a[4], a[5]);
                color(cr, a+6);
                cairo_fill(cr);
            } else {
                cairo_set_line_width(cr, a[4]);
                color(cr, a+5);
                cairo_stroke(cr);
            }
        } else if (fabs(a[0]*a[3]-a[1]*a[2]) > 1e-12) {
            cairo_transform(cr, &(cairo_matrix_t){a[0],a[1],a[2],a[3],a[4],a[5]});
            double w = a[6], h = a[7];
            if (op == OP_RECT) rect(cr, a);
            if (op == OP_ARC) {
                double start = a[8]-M_PI_2;
                color(cr, a+10);
                cairo_set_line_width(cr, h);
                cairo_new_path(cr); // Text leaves a current point, which an arc would join with a line.
                cairo_arc(cr, 0, 0, MAX(0,w-h/2), start, start + a[9]);
                cairo_stroke(cr);
            }
            if (op == OP_TEXT) label(cr, c, a);
            if (op == OP_SYMBOL) {
                g_autofree char *name = words(c, a+12);
                const char *s = symbol(name);
                say(cr, *s ? s : "●", 0, 0, w, w, a+8);
            }
            if (w > 0 && h > 0 && (op == OP_MASK || op == OP_IMAGE || op == OP_LAYER || op == OP_VIEW || op == OP_SHADER)) {
                cairo_surface_t *img = NULL;
                unsigned id = a[10];
                if (op == OP_VIEW && id < VIEWS) img = canvases[id].picture;
                if (op == OP_LAYER) img = layer(c, id);
                if (op == OP_SHADER) img = effect(c, a);
                if (op == OP_MASK || op == OP_IMAGE) img = asset(c, op == OP_MASK ? a+12 : a+11);
                if (img) {
                    if (op == OP_IMAGE && a[10]) {
                        double iw = cairo_image_surface_get_width(img), ih = cairo_image_surface_get_height(img);
                        double k = MIN(w/iw, h/ih);
                        w = k*iw;
                        h = k*ih;
                    }
                    bool plain = op == OP_MASK || op == OP_SHADER;
                    picture(cr, img, w, h, plain ? 0 : a[8], plain ? 1 : a[9], op == OP_MASK ? a+8 : NULL);
                    if (op == OP_VIEW && id == LIVE && canvases[LIVE].window) {
                        cairo_scale(cr, canvases[LIVE].scale, canvases[LIVE].scale);
                        controls(cr, &canvases[LIVE]);
                    }
                    if (op == OP_SHADER) cairo_surface_destroy(img);
                } else if (op == OP_IMAGE || op == OP_MASK || op == OP_SHADER) return false;
            }
        }
        cairo_restore(cr);
    }
    if (live) {
        GHashTableIter it;
        gpointer item;
        g_hash_table_iter_init(&it, c->panels);
        while (g_hash_table_iter_next(&it, NULL, &item)) {
            Panel *panel = item;
            if (!panel->seen) draw_panel(c, cr, panel);
            panel->seen = false;
            if (!panel->alpha) g_hash_table_iter_remove(&it);
        }
    }
    return cairo_status(cr) == CAIRO_STATUS_SUCCESS;
}

static void invalidate(Canvas *c) {
    g_clear_pointer(&c->history.commands, g_bytes_unref);
    g_clear_pointer(&c->history.text, g_bytes_unref);
    g_clear_pointer(&c->still, cairo_surface_destroy);
    c->history.count = 0;
}

// Compare a complete preview or the audience's first scene. Text and asset
// names live in a second stream. Avoid retaining large geometry uploads.
unsigned repeats(Canvas *c, const float *a, size_t n, unsigned w, unsigned h, float quality, float density) {
    if (!n) { invalidate(c); return 0; }
    History *p = &c->history;
    size_t bytes = n * sizeof(float), t = c->view->out.text;
    if (p->count && p->w == w && p->h == h && p->quality == quality && p->density == density &&
        g_bytes_get_size(p->commands) == bytes && g_bytes_get_size(p->text) == t &&
        !memcmp(g_bytes_get_data(p->commands, NULL), a, bytes) &&
        (!t || !memcmp(g_bytes_get_data(p->text, NULL), c->view->text, t))) return ++p->count;
    invalidate(c);
    if (bytes + t < (1 << 20)) {
        *p = (History){g_bytes_new(a, bytes), g_bytes_new(c->view->text, t), w, h, 1, quality, density};
    }
    return p->count;
}

static bool frame(unsigned id, unsigned height, const char *png) {
    Canvas *c = canvases + id;
    if (!png && height && id == LIVE && c->window) return true; // the desk can reuse the audience image
    int64_t start = g_get_monotonic_time();
    c->window = !height;
    c->scale = height ? height / (double)CANVAS_H : c->view->in.scale;
    int w = MAX(1, lround(c->view->in.w * c->scale)), h = MAX(1, lround(CANVAS_H * c->scale));
    if (!png && (id == NEXT || id == PROPOSAL) &&
        repeats(c, c->view->words, c->view->out.words, w, h, 0, 1) > 1) return true;
    c->samples = png ? 24 : 1;
    if (png && g_getenv("STAGE_SHOT_SAMPLES")) c->samples = CLAMP(atoi(g_getenv("STAGE_SHOT_SAMPLES")), 1, 24);
    c->camera = 0;
    c->automatic = c->held = false;
    cairo_surface_t *image = cairo_image_surface_create(CAIRO_FORMAT_ARGB32, w, h);
    cairo_t *cr = cairo_create(image);
    cairo_scale(cr, c->scale, c->scale);
    cairo_paint(cr);
    size_t pos = 0;
    bool ok = draw(c, cr, &pos, c->window);
    if (!c->camera) g_clear_pointer(&c->readback, wgpuBufferRelease);
    if (id == LIVE && !c->camera && c->history.count) invalidate(c);
    if (ok) {
        if (c->picture) cairo_surface_destroy(c->picture);
        c->picture = image;
        if (!c->window) controls(cr, c);
        scene_load(c, g_get_monotonic_time() - start);
    } else {
        invalidate(c);
        if (cairo_status(cr)) fprintf(stderr, "stage: draw failed (%s)\n", cairo_status_to_string(cairo_status(cr)));
        cairo_surface_destroy(image);
    }
    cairo_destroy(cr);
    if (!ok) return false;
    if (c->window) present_frame(c);
    if (png) {
        if (g_getenv("STAGE_SHOT_TIMING"))
            fprintf(stderr, "stage: %u render samples including readback in %.2f ms\n",
                    c->camera ? c->samples : 1, (g_get_monotonic_time() - start) / 1000.0);
        cairo_status_t status = cairo_surface_write_to_png(c->picture, png);
        if (status) fprintf(stderr, "stage: could not save %s: %s\n", png, cairo_status_to_string(status));
        return !status;
    }
    return true;
}

static void reset(unsigned id, const char *folder, const char *models) {
    Canvas *c = canvases + id;
    c->folder = folder;
    c->models = models;
    stage_scene_free(c->scene);
    c->scene = NULL;
    g_clear_pointer(&c->readback, wgpuBufferRelease);
    invalidate(c);
    if (!folder) g_clear_pointer(&c->picture, cairo_surface_destroy);
    g_hash_table_remove_all(c->layers);
    g_hash_table_remove_all(c->images);
    g_hash_table_remove_all(c->labels);
    g_hash_table_remove_all(c->panels);
}

const Adapter *stage_linux(View *views) {
    static const Adapter adapter = {reset, measure, frame, open_windows, poll_windows, visible, presenter_keys, window_id};
    for (unsigned i = 0; i < VIEWS; i++) {
        Canvas *c = canvases + i;
        c->id = i;
        c->view = views + i;
        c->layers = g_hash_table_new_full(g_direct_hash, g_direct_equal, NULL, (GDestroyNotify)cairo_surface_destroy);
        c->images = g_hash_table_new_full(g_str_hash, g_str_equal, g_free, (GDestroyNotify)cairo_surface_destroy);
        c->labels = g_hash_table_new_full(g_str_hash, g_str_equal, g_free, free_letter_mesh);
        c->panels = g_hash_table_new_full(g_direct_hash, g_direct_equal, NULL, free_panel);
    }
    return &adapter;
}
