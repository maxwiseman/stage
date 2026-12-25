// GTK 3 audience and presenter windows. Keep one native widget per control ID across frames.
#include "render.h"
#include <gtk/gtk.h>
#ifdef GDK_WINDOWING_X11
#include <gdk/gdkx.h>
#endif

typedef struct {
    Canvas *canvas;
    GtkWidget *window, *overlay, *art;
    GHashTable *controls;
    bool fullscreen;
} Pane;

typedef struct {
    Pane *pane;
    GtkWidget *widget;
    GtkAllocation rect;
    unsigned id, kind;
    char *label, *look;
    bool seen, writing, dragging, edited, dark;
    double alpha;
} Control;

static Pane panes[VIEWS];
static bool quit, pending, tick;
static unsigned keys;

static void edit(Control *ctl, float value) {
    if (ctl->writing || !gtk_widget_is_sensitive(ctl->widget)) return;
    ctl->edited = true;
    control(&ctl->pane->canvas->view->in, ctl->id, value);
}
static void click(GtkWidget *w, Control *ctl) { edit(ctl, 1); }
static void value(GtkRange *w, Control *ctl) { edit(ctl, gtk_range_get_value(w)); }
static void toggle(GtkSwitch *w, GParamSpec *ps, Control *ctl) { edit(ctl, gtk_switch_get_active(w)); }
static gboolean track(GtkWidget *w, GdkEventButton *event, Control *ctl) {
    ctl->dragging = event->type != GDK_BUTTON_RELEASE;
    return FALSE;
}
static void choose(GtkWidget *w, Control *ctl) {
    if (ctl->writing) return;
    unsigned choice = GPOINTER_TO_UINT(g_object_get_data(G_OBJECT(w), "segment"));
    edit(ctl, choice);
    gtk_toggle_button_set_active(GTK_TOGGLE_BUTTON(w), TRUE);
}

static void destroy(gpointer ptr) {
    Control *ctl = ptr;
    gtk_widget_destroy(ctl->widget);
    g_free(ctl->label);
    g_free(ctl->look);
    g_free(ctl);
}

static Control *make(Pane *pane, const float *a, const char *label) {
    Control *ctl = g_new0(Control, 1);
    ctl->id = a[0];
    ctl->kind = a[1];
    ctl->pane = pane;
    ctl->label = g_strdup(label);
    GtkWidget *w;
    if (ctl->kind == 2) {
        w = gtk_scale_new_with_range(GTK_ORIENTATION_HORIZONTAL, a[7], MAX(a[7]+.0001, a[8]), .001);
        gtk_scale_set_draw_value(GTK_SCALE(w), FALSE);
        gtk_range_set_round_digits(GTK_RANGE(w), -1);
        g_signal_connect(w, "value-changed", G_CALLBACK(value), ctl);
        g_signal_connect(w, "button-press-event", G_CALLBACK(track), ctl);
        g_signal_connect(w, "button-release-event", G_CALLBACK(track), ctl);
    } else if (ctl->kind == 3) {
        w = gtk_box_new(GTK_ORIENTATION_HORIZONTAL, 0);
        gtk_box_set_homogeneous(GTK_BOX(w), TRUE);
        gtk_style_context_add_class(gtk_widget_get_style_context(w), "linked");
        g_auto(GStrv) labels = g_strsplit(label, "\n", -1);
        for (unsigned i = 0; labels[i]; i++) {
            GtkWidget *button = gtk_toggle_button_new_with_label(labels[i]);
            gtk_widget_set_focus_on_click(button, FALSE);
            g_object_set_data(G_OBJECT(button), "segment", GUINT_TO_POINTER(i));
            g_signal_connect(button, "clicked", G_CALLBACK(choose), ctl);
            gtk_box_pack_start(GTK_BOX(w), button, TRUE, TRUE, 0);
        }
    } else if (ctl->kind == 4) {
        w = gtk_switch_new();
        g_signal_connect(w, "notify::active", G_CALLBACK(toggle), ctl);
    } else {
        w = gtk_button_new_with_label(label);
        g_signal_connect(w, "clicked", G_CALLBACK(click), ctl);
    }
    ctl->widget = w;
    gtk_widget_set_focus_on_click(w, FALSE);
    if (*label) atk_object_set_name(gtk_widget_get_accessible(w), label);
    g_object_set_data(G_OBJECT(w), "control", ctl);
    gtk_overlay_add_overlay(GTK_OVERLAY(pane->overlay), w);
    gtk_widget_show_all(w);
    g_hash_table_insert(pane->controls, GUINT_TO_POINTER(ctl->id), ctl);
    return ctl;
}

static gboolean position(GtkOverlay *overlay, GtkWidget *child, GtkAllocation *r, Pane *pane) {
    Control *ctl = g_object_get_data(G_OBJECT(child), "control");
    if (!ctl) return FALSE;
    *r = ctl->rect;
    return TRUE;
}

static void style(Control *ctl, const float *a, ControlTone tone) {
    bool dark = tone.dark;
    int h = ctl->rect.height;
    const float *tint = a[16] > 0 ? a+13 : (float[]){.03,.47,.94};
    int r = lround(tint[0]*255), g = lround(tint[1]*255), b = lround(tint[2]*255);
    g_autofree char *key = g_strdup_printf("%d/%d/%d/%d/%d/%d/%d/%d", h, ctl->rect.width, r,g,b,dark,tone.bare,(int)a[7]);
    if (!g_strcmp0(ctl->look, key)) return;
    g_free(ctl->look);
    ctl->look = g_steal_pointer(&key);
    const char *ink = dark ? "white" : "#17191c";
    const char *strong = .3*r+.59*g+.11*b > 183 ? "#17191c" : "white";
    const char *track = dark ? "rgba(255,255,255,.19)" : "rgba(20,30,42,.13)";
    g_autofree char *accent = g_strdup_printf("rgb(%d,%d,%d)", r,g,b);
    const char *base = tone.bare ? (dark ? "rgba(40,48,60,.82)" : "rgba(212,219,227,.88)") : track;
    const char *selected = accent, *selected_ink = strong;
    if (ctl->kind == 3 && a[7] > 0) {
        selected = tone.bare ? ink : dark ? "rgba(255,255,255,.38)" : "rgba(0,0,0,.28)";
        selected_ink = !tone.bare ? ink : dark ? "#17191c" : "white";
    }
    int size = MAX(8, lround(h * .40));
    if (ctl->kind != 2 && ctl->kind != 4) {
        g_autoptr(PangoLayout) l = layout(ctl->label, "", size, 600, 0, 0);
        int natural;
        pango_layout_get_pixel_size(l, &natural, NULL);
        int room = ctl->rect.width / MAX(1,pango_layout_get_line_count(l)) - h*.36;
        if (natural > room && natural) size = MAX(8, size * room / natural);
    }
    g_autofree char *css = g_strdup_printf(
        "* { min-height:0; min-width:0; margin:0; padding:0; border:0; box-shadow:none; text-shadow:none; "
        "background-image:none; font-size:%dpx; font-weight:600; }"
        "button { border-radius:%dpx; color:%s; background-color:%s; }"
        "button:checked { color:%s; background-color:%s; } button:hover { box-shadow:inset 0 0 0 500px rgba(0,0,0,.08); }"
        "button:active { box-shadow:inset 0 0 0 500px rgba(0,0,0,.21); } button:disabled { opacity:.42; }"
        "scale { padding:0 %dpx; } scale trough { background-color:%s; min-height:%dpx; border-radius:99px; }"
        "scale highlight { background-color:%s; border-radius:99px; }"
        "scale slider { background-color:white; border-radius:99px; min-height:%dpx; min-width:%dpx; margin:-%dpx; "
        "box-shadow:0 1px 4px rgba(0,0,0,.35); }"
        "switch { background-color:%s; border-radius:99px; color:transparent; padding:2px; }"
        "switch:checked { background-color:%s; } switch slider { background-color:white; border-radius:99px; }",
        size, ctl->kind == 3 ? h/4 : h/2, ctl->kind == 1 ? strong : ink,
        ctl->kind == 1 ? accent : ctl->kind == 5 ? "transparent" : base, selected_ink, selected,
        h/4, track, MAX(3,h/7), accent, MAX(9,h/2), MAX(10,h*2/3), h/5, track, accent);
    GtkCssProvider *provider = gtk_css_provider_new();
    gtk_css_provider_load_from_data(provider, css, -1, NULL);
    GList *items = ctl->kind == 3 ? gtk_container_get_children(GTK_CONTAINER(ctl->widget)) : g_list_append(NULL, ctl->widget);
    for (GList *p = items; p; p = p->next) {
        GtkStyleContext *context = gtk_widget_get_style_context(p->data);
        GtkStyleProvider *before = g_object_get_data(G_OBJECT(p->data), "style");
        if (before) gtk_style_context_remove_provider(context, before);
        gtk_style_context_add_provider(context, GTK_STYLE_PROVIDER(provider), GTK_STYLE_PROVIDER_PRIORITY_APPLICATION);
        g_object_set_data(G_OBJECT(p->data), "style", provider);
    }
    g_list_free(items);
    g_object_unref(provider);
}

static void update(Pane *pane, const float *a) {
    Control *ctl = g_hash_table_lookup(pane->controls, GUINT_TO_POINTER((unsigned)a[0]));
    g_autofree char *label = caption(pane->canvas, a);
    if (!ctl || ctl->kind != (unsigned)a[1] || (ctl->kind == 3 && strcmp(ctl->label, label))) {
        ctl = make(pane, a, label);
    } else if (strcmp(ctl->label, label)) {
        g_free(ctl->label);
        ctl->label = g_strdup(label);
        g_clear_pointer(&ctl->look, g_free);
        if (GTK_IS_BUTTON(ctl->widget)) gtk_button_set_label(GTK_BUTTON(ctl->widget), label);
        atk_object_set_name(gtk_widget_get_accessible(ctl->widget), label);
    }
    GtkWidget *w = ctl->widget;
    ctl->seen = true;
    ctl->writing = true;
    double k = gtk_widget_get_allocated_height(pane->art) / (double)CANVAS_H;
    GtkAllocation r = {lround(a[2]*k), lround(a[3]*k), MAX(1,lround(a[4]*k)), MAX(1,lround(a[5]*k))};
    if (ctl->kind == 4) {
        int h = MAX(1, MIN(r.height * 2 / 3, r.width * 4 / 9)), width = h * 9 / 4;
        r.x += (r.width - width) / 2;
        r.y += (r.height - h) / 2;
        r.width = width;
        r.height = h;
    }
    if (memcmp(&r, &ctl->rect, sizeof r)) {
        ctl->rect = r;
        gtk_widget_queue_allocate(pane->overlay);
    }
    ControlTone tone = control_tone(pane->canvas, a, ctl->look ? ctl->dark : -1);
    ctl->dark = tone.dark;
    style(ctl, a, tone);
    gtk_widget_set_sensitive(w, !a[17]);
    // The frame that consumes an edit still describes the old value.
    if (!ctl->edited && !ctl->dragging) {
        if (ctl->kind == 2) {
            GtkAdjustment *adj = gtk_range_get_adjustment(GTK_RANGE(w));
            double span = MAX(a[8]-a[7], .0001);
            if (gtk_adjustment_get_lower(adj) != a[7] || gtk_adjustment_get_upper(adj) != a[8])
                gtk_adjustment_configure(adj, a[6], a[7], a[7]+span, span/1000, span/10, 0);
            gtk_range_set_value(GTK_RANGE(w), a[6]);
        }
        if (ctl->kind == 4 && gtk_switch_get_active(GTK_SWITCH(w)) != (a[6] > .5))
            gtk_switch_set_active(GTK_SWITCH(w), a[6] > .5);
        if (ctl->kind == 3) {
            GList *list = gtk_container_get_children(GTK_CONTAINER(w));
            unsigned index = 0;
            for (GList *p = list; p; p = p->next)
                gtk_toggle_button_set_active(GTK_TOGGLE_BUTTON(p->data), index++ == (unsigned)a[6]);
            g_list_free(list);
        }
    }
    ctl->writing = ctl->edited = false;
}

static gboolean backdrop(GtkWidget *area, cairo_t *cr, Pane *pane) {
    cairo_surface_t *img = pane->canvas->picture;
    if (!img) return FALSE;
    cairo_scale(cr, gtk_widget_get_allocated_width(area)/(double)cairo_image_surface_get_width(img),
                    gtk_widget_get_allocated_height(area)/(double)cairo_image_surface_get_height(img));
    cairo_set_source_surface(cr, img, 0, 0);
    cairo_paint(cr);
    return TRUE;
}

void present_frame(Canvas *c) {
    Pane *p = panes + c->id;
    const float *words = c->view->words;
    for (size_t i = 0; i + 1 < c->view->out.words; i += 2 + (size_t)words[i+1])
        if (words[i] == OP_CONTROL) update(p, words + i + 2);
    GHashTableIter it;
    g_hash_table_iter_init(&it, p->controls);
    gpointer ptr;
    while (g_hash_table_iter_next(&it, NULL, &ptr)) {
        Control *ctl = ptr;
        double opacity = fade(&ctl->alpha, c->view->in.dt, ctl->seen);
        if (!ctl->seen && !ctl->alpha) { g_hash_table_iter_remove(&it); continue; }
        if (!ctl->seen) gtk_widget_set_sensitive(ctl->widget, FALSE);
        gtk_widget_set_opacity(ctl->widget, opacity);
        ctl->seen = false;
    }
    gtk_widget_queue_draw(p->art);
}

static gboolean pointer(GtkWidget *art, GdkEvent *event, Pane *pane) {
    StageInput *in = &pane->canvas->view->in;
    double x, y, k = CANVAS_H / gtk_widget_get_allocated_height(art);
    if (gdk_event_get_coords(event, &x, &y)) { in->px = x*k; in->py = y*k; }
    switch (event->type) {
        case GDK_BUTTON_PRESS: in->down = in->pressed = 1; break;
        case GDK_BUTTON_RELEASE: in->down = 0; in->released = 1; break;
        case GDK_SCROLL:
            in->wheel -= 30 * k * (event->scroll.direction == GDK_SCROLL_SMOOTH ? event->scroll.delta_y :
                                  event->scroll.direction == GDK_SCROLL_UP ? -1 : 1);
            break;
        default: return FALSE;
    }
    return TRUE;
}

static gboolean key(GtkWidget *win, GdkEventKey *event, Pane *pane) {
    unsigned k = gdk_keyval_to_lower(event->keyval), bit = 0, letter = 0;
    bool press = event->type == GDK_KEY_PRESS;
    if (event->state & GDK_CONTROL_MASK) {
        if (k == GDK_KEY_q && press) quit = true;
        if (k == GDK_KEY_p && press && panes[UI].window) gtk_window_present(GTK_WINDOW(panes[UI].window));
        return FALSE;
    }
    if (k == GDK_KEY_F11 || (k == GDK_KEY_Escape && pane->fullscreen)) {
        if (press) {
            if (pane->fullscreen) gtk_window_unfullscreen(GTK_WINDOW(win));
            else gtk_window_fullscreen(GTK_WINDOW(win));
            pane->fullscreen = !pane->fullscreen;
        }
        return TRUE;
    }
    const unsigned codes[] = {GDK_KEY_Left, GDK_KEY_Right, GDK_KEY_Up, GDK_KEY_Down, GDK_KEY_space,
        GDK_KEY_Return, GDK_KEY_Escape, GDK_KEY_Page_Up, GDK_KEY_Page_Down, GDK_KEY_Tab, GDK_KEY_Delete};
    if (k == GDK_KEY_KP_Enter) k = GDK_KEY_Return;
    if (k == GDK_KEY_BackSpace) k = GDK_KEY_Delete;
    for (unsigned i = 0; i < G_N_ELEMENTS(codes); i++) if (k == codes[i]) bit = 1u << i;
    if (k >= '0' && k <= '9') bit = 2048u << (k-'0');
    if (k >= 'a' && k <= 'z') letter = 1u << (k-'a');
    if (pane == panes+UI && pending && (bit == 32 || bit == 64)) {
        if (press) keys |= bit;
        return TRUE;
    }
    StageInput *in = &canvases[LIVE].view->in;
    if (press) {
        in->hits |= bit & ~in->keys;
        in->letter_hits |= letter & ~in->letters;
        in->keys |= bit;
        in->letters |= letter;
    } else {
        in->keys &= ~bit;
        in->letters &= ~letter;
    }
    return bit || letter;
}

static gboolean unfocus(GtkWidget *w, GdkEvent *e, Pane *p) {
    StageInput *in = &canvases[LIVE].view->in;
    in->keys = in->letters = p->canvas->view->in.down = 0;
    return FALSE;
}
static gboolean closed(GtkWidget *window, GdkEvent *e, Pane *p) {
    if (p == panes+LIVE) quit = true;
    else gtk_widget_hide(window);
    return TRUE;
}
static gboolean pulse(gpointer unused) { tick = true; return G_SOURCE_CONTINUE; }

static void create(unsigned id, const char *name, GdkRectangle rect, bool foreground) {
    Pane *p = panes + id;
    p->canvas = canvases + id;
    p->window = gtk_window_new(GTK_WINDOW_TOPLEVEL);
    p->art = gtk_drawing_area_new();
    p->overlay = gtk_overlay_new();
    p->controls = g_hash_table_new_full(g_direct_hash, g_direct_equal, NULL, destroy);
    gtk_widget_add_events(p->art, GDK_POINTER_MOTION_MASK | GDK_BUTTON_PRESS_MASK |
                          GDK_BUTTON_RELEASE_MASK | GDK_SCROLL_MASK | GDK_SMOOTH_SCROLL_MASK);
    g_signal_connect(p->art, "draw", G_CALLBACK(backdrop), p);
    g_signal_connect(p->art, "event", G_CALLBACK(pointer), p);
    g_signal_connect(p->overlay, "get-child-position", G_CALLBACK(position), p);
    g_signal_connect(p->window, "delete-event", G_CALLBACK(closed), p);
    g_signal_connect(p->window, "key-press-event", G_CALLBACK(key), p);
    g_signal_connect(p->window, "key-release-event", G_CALLBACK(key), p);
    g_signal_connect(p->window, "focus-out-event", G_CALLBACK(unfocus), p);
    gtk_container_add(GTK_CONTAINER(p->overlay), p->art);
    gtk_container_add(GTK_CONTAINER(p->window), p->overlay);
    GtkWindow *win = GTK_WINDOW(p->window);
    gtk_window_set_title(win, name);
    gtk_window_set_focus_on_map(win, foreground);
    gtk_window_set_default_size(win, rect.width, rect.height);
    gtk_window_move(win, rect.x, rect.y);
    gtk_widget_show_all(p->window);
}

void open_windows(const char *title, bool presenter, bool foreground) {
    if (!gtk_init_check(NULL, NULL)) {
        fprintf(stderr, "stage: present needs a desktop display. Use stage shot for a headless PNG.\n");
        exit(1);
    }
    GdkDisplay *display = gdk_display_get_default();
    GdkMonitor *main = gdk_display_get_primary_monitor(display);
    if (!main) main = gdk_display_get_monitor(display, 0);
    GdkRectangle r;
    gdk_monitor_get_workarea(main, &r);
    int w = MIN(1280, MIN(r.width*.8, r.height*1.44)), h = w*9/16;
    if (presenter) {
        int pw = MIN(1280, MIN(r.width*.72, r.height*1.34)), ph = pw*5/8;
        g_autofree char *name = g_strconcat("Presenter: ", title, NULL);
        create(UI, name, (GdkRectangle){r.x+r.width-pw-24,r.y+r.height-ph-24,pw,ph}, foreground);
    }
    GdkRectangle audience = {r.x+(r.width-w)/2,r.y+(r.height-h)/2,w,h};
    GdkMonitor *other = NULL;
    for (int i = 0; i < gdk_display_get_n_monitors(display); i++)
        if (gdk_display_get_monitor(display,i) != main) other = gdk_display_get_monitor(display,i);
    if (other) gdk_monitor_get_workarea(other, &audience);
    create(LIVE, title, audience, foreground);
    if (other && foreground) {
        gtk_window_fullscreen(GTK_WINDOW(panes[LIVE].window));
        panes[LIVE].fullscreen = true;
    }
    // On software WebGPU a frame can take longer than the timer interval.
    // Let GTK finish pending layout and paint events before another deck frame.
    g_timeout_add_full(GDK_PRIORITY_REDRAW + 1, 16, pulse, NULL, NULL);
}

bool visible(void) { return panes[UI].window && gtk_widget_get_mapped(panes[UI].window); }
unsigned presenter_keys(bool active) {
    unsigned hits = keys;
    pending = active;
    keys = 0;
    return hits;
}
unsigned window_id(unsigned view) {
#ifdef GDK_WINDOWING_X11
    GdkWindow *win = gtk_widget_get_window(panes[view].window);
    if (GDK_IS_X11_WINDOW(win)) return GDK_WINDOW_XID(win);
#endif
    return 0;
}

static void size(Pane *pane) {
    int h = MAX(1, gtk_widget_get_allocated_height(pane->art));
    StageInput *in = &pane->canvas->view->in;
    in->scale = h * gtk_widget_get_scale_factor(pane->art) / CANVAS_H;
    in->w = CANVAS_H * gtk_widget_get_allocated_width(pane->art) / h;
}

bool poll_windows(void) {
    static gint64 last, saved;
    tick = false;
    while (!tick && !quit) g_main_context_iteration(NULL, TRUE);
    if (quit) return false;
    gint64 now = g_get_monotonic_time();
    StageInput *in = &canvases[LIVE].view->in;
    in->dt = last ? MIN(.05, (now-last) / 1e6) : 1. / 60;
    in->t += in->dt;
    last = now;
    size(panes + LIVE);
    if (visible()) size(panes + UI);
    const char *file = g_getenv("STAGE_WINDOW_PNG");
    if (!saved) saved = now;
    if (file && canvases[LIVE].picture && now-saved > G_USEC_PER_SEC) {
        gtk_container_check_resize(GTK_CONTAINER(panes[LIVE].window));
        GtkWidget *root = panes[LIVE].overlay;
        int w = gtk_widget_get_allocated_width(root), h = gtk_widget_get_allocated_height(root);
        cairo_surface_t *image = cairo_image_surface_create(CAIRO_FORMAT_ARGB32, w, h);
        cairo_t *cr = cairo_create(image);
        gtk_widget_draw(root, cr);
        cairo_destroy(cr);
        cairo_surface_write_to_png(image, file);
        cairo_surface_destroy(image);
        saved = now;
    }
    return true;
}
