// Windows, input, decks and background jobs. The Blood app calls the `sg_*` functions; it owns every
// decision, and this file only does what needs AppKit.
#import "render.h"
#import <QuartzCore/QuartzCore.h>
#import <dlfcn.h>
#import <sys/stat.h>

enum { WORDS = 6 << 20, TEXT = 1 << 20 };
enum { VIEW_LIVE, VIEW_NEXT, VIEW_PROPOSAL, VIEW_UI, VIEW_COUNT };
enum { KEY_RETURN = 1 << 5, KEY_ESCAPE = 1 << 6 };

#pragma mark Decks

typedef struct {
    DeckSize size;
    DeckInit init;
    DeckFrame frame;
    int32_t (*trapped)(void);
    const char *(*trapMessage)(void);
    uint64_t bytes;
    __unsafe_unretained NSString *dir, *models;
} Deck;

typedef struct {
    int deck; // -1 when empty
    uint8_t *state, *saved;
    float *words;
    uint8_t *text;
    StageOut out;
    StageInput in;
    bool failed;
    bool rendered;
} View;

static void *worlds;
static uint32_t (*simulate)(void *, float, const float *, size_t, float *, size_t);
static Deck decks[256];
static NSMutableArray *deckDirs;
static int deckCount;
static View views[VIEW_COUNT];
static ViewResources *resources[VIEW_COUNT];
static Renderer *renderer;
static NSString *lastTrap = @"";

static bool viewReserve(View *v, uint64_t bytes) {
    free(v->state);
    free(v->saved);
    v->state = calloc(1, bytes + 64);
    v->saved = calloc(1, bytes + 64);
    if (!v->words) v->words = malloc(WORDS * sizeof(float));
    if (!v->text) v->text = malloc(TEXT);
    return v->state && v->saved && v->words && v->text;
}

static bool findMeasure(const StageInput *in, uint32_t id) {
    for (uint32_t i = 0; i < in->n_measure; i++)
        if (in->measure[i].id == id) return true;
    return false;
}

// Answers the text sizes a frame asked for. Returns how many were new.
static int answerMeasures(StageInput *in, const float *words, size_t count, const uint8_t *text, size_t ntext) {
    int fresh = 0;
    for (size_t i = 0; i + 1 < count;) {
        size_t n = (size_t)words[i + 1];
        if ((int)words[i] == OP_MEASURE) {
            const float *a = words + i + 2;
            uint32_t id = (uint32_t)a[0];
            if (!findMeasure(in, id)) {
                CGSize s = [renderer measure:a text:text length:ntext];
                if (in->n_measure == MAX_MEASURE) in->n_measure = 0;
                in->measure[in->n_measure++] = (StageMeasure){id, s.width, s.height};
                fresh++;
            }
        }
        i += 2 + n;
    }
    return fresh;
}

static void knownMeshes(int view) {
    StageInput *in = &views[view].in;
    in->n_mesh = 0;
    for (NSNumber *k in resources[view].meshes)
        if (in->n_mesh < MAX_MESH) in->mesh[in->n_mesh++] = k.unsignedIntValue;
}

// Runs one frame of a deck. A frame that needs a text size it does not have yet is run again from the
// same state, so layout is right the first time it is seen.
static bool viewRun(int which) {
    View *v = &views[which];
    v->rendered = false;
    if (v->deck < 0) return false;
    Deck *d = &decks[v->deck];
    v->in.physics = which == VIEW_LIVE;
    knownMeshes(which);
    memcpy(v->saved, v->state, d->bytes);
    for (int pass = 0; pass < 4; pass++) {
        if (pass) memcpy(v->state, v->saved, d->bytes);
        v->out = (StageOut){0, 0};
        d->frame(v->state, &v->in, v->words, WORDS, v->text, TEXT, &v->out);
        if ((d->trapped && d->trapped()) || !v->out.words || v->out.words > WORDS || v->out.text > TEXT) {
            // The slide crashed inside its own sandbox: keep the last good state and say so.
            memcpy(v->state, v->saved, d->bytes);
            const char *m = d->trapMessage ? d->trapMessage() : NULL;
            if (!m || !*m) m = "invalid frame";
            NSString *msg = @(m ? m : "");
            if (![msg isEqual:lastTrap]) fprintf(stderr, "stage: slide trapped: %s\n", m);
            lastTrap = msg;
            v->failed = true;
            v->out = (StageOut){0, 0};
            return false;
        }
        if (!answerMeasures(&v->in, v->words, v->out.words, v->text, v->out.text)) break;
    }
    // Layout can run the deck several times. Submit only the committed result.
    if (v->in.physics && v->out.words) {
        v->in.n_body = simulate(worlds, v->in.dt, v->words, v->out.words, v->in.bodies[0], 32*11);
    }
    v->failed = false;
    return true;
}

static Commands commandsOf(int which) {
    View *v = &views[which];
    return (Commands){v->words, v->out.words, v->text, v->out.text};
}

static bool matchesBytes(NSData *saved, const void *data, size_t bytes) {
    return saved && saved.length == bytes && (!bytes || !memcmp(saved.bytes, data, bytes));
}

#pragma mark Windows

static bool nested;       // inside AppKit event handling, where only the display link still runs
static bool ticked, quitting, pendingProposal;
static bool uiDirty;
static uint32_t uiHits;
static CFTimeInterval lastTick;

// The audience's window. AppKit greys out controls in windows that are not in front, which would happen on the
// big screen whenever the presenter uses their own window, so this one always draws them as active. The
// selectors are AppKit's own hooks for that; if they ever go away, controls simply grey out again.
@interface StageWindow : NSWindow
@end
@implementation StageWindow
- (BOOL)_hasActiveAppearance { return YES; }
- (BOOL)_hasActiveAppearanceIgnoringKeyFocus { return YES; }
- (BOOL)_hasActiveControls { return YES; }
- (BOOL)_hasKeyAppearance { return YES; }
- (BOOL)hasKeyAppearance { return YES; }
- (BOOL)hasMainAppearance { return YES; }
@end

@interface StageButton : NSButton
@end
@implementation StageButton
- (BOOL)acceptsFirstResponder { return NO; }
- (BOOL)acceptsFirstMouse:(NSEvent *)e { return YES; }
@end

// Overriding mouseDown:, even like this, makes AppKit track the drag its older way. The newer way measures wrongly
// in a magnified view: the knob runs ahead of the pointer or does not move at all.
@interface StageSlider : NSSlider
@end
@implementation StageSlider
- (void)mouseDown:(NSEvent *)e { [super mouseDown:e]; }
@end

@interface FlippedView : NSView
@property(nonatomic) NSMutableSet<NSView *> *leaving; // children that are fading out and take no clicks
@end
@implementation FlippedView
- (BOOL)isFlipped { return YES; }
- (NSView *)hitTest:(NSPoint)p {
    NSView *v = [super hitTest:p];
    for (NSView *u = v; u && u != self; u = u.superview)
        if ([self.leaving containsObject:u]) return nil;
    return v == self ? nil : v;
}
@end

// A native view and how far it has faded in. The deck only says what should be there; this does the rest.
@interface Presence : NSObject {
  @public
    NSView *view;
    float shown;         // 0..1, in time
    GlassGhost *content; // what was last drawn on it, for glass
    NSString *fitted;    // the words, symbol and width a control's text was last sized for
    BOOL bare;           // a control straight on the picture, with no panel under it
}
@end
@implementation Presence
@end
static const float kFadeIn = 0.28f, kFadeOut = 0.18f; // seconds
static const CGFloat kTallest = 36; // points: AppKit draws no control taller than this, so bigger ones are magnified
static const CGFloat kType = 14.5, kSmallest = 9; // points: a control's words, and as small as they shrink to fit

@interface SurfaceView : NSView
@property(nonatomic) BOOL passthrough;
@end
@implementation SurfaceView
- (CALayer *)makeBackingLayer {
    CAMetalLayer *l = [CAMetalLayer layer];
    l.device = renderer.device;
    l.pixelFormat = MTLPixelFormatBGRA8Unorm;
    l.framebufferOnly = YES;
    CGColorSpaceRef srgb = CGColorSpaceCreateWithName(kCGColorSpaceSRGB);
    l.colorspace = srgb;
    CGColorSpaceRelease(srgb);
    return l;
}
- (BOOL)wantsUpdateLayer { return YES; }
- (NSView *)hitTest:(NSPoint)p { return self.passthrough ? nil : [super hitTest:p]; }
@end

// One window: a drawn layer, native views above it, and a second drawn layer for content on glass.
@interface Pane : NSObject <NSWindowDelegate>
@property(nonatomic) NSWindow *window;
@property(nonatomic) SurfaceView *base, *overlay;
@property(nonatomic) FlippedView *natives;
@property(nonatomic) NSMutableDictionary<NSNumber *, Presence *> *controls;
@property(nonatomic) int view;
@property(nonatomic) BOOL fading;
@property(nonatomic, readonly) BOOL dark;
- (void)render;
- (void)sync:(Commands)c;
@end

@interface RootView : NSView
@property(nonatomic, weak) Pane *pane;
@end

static Pane *stagePane, *uiPane;

static uint32_t keyBit(unsigned short code, NSString *chars, uint32_t *letter) {
    *letter = 0;
    switch (code) {
        case 123: return 1 << 0;
        case 124: return 1 << 1;
        case 126: return 1 << 2;
        case 125: return 1 << 3;
        case 49: return 1 << 4;
        case 36: case 76: return KEY_RETURN;
        case 53: return KEY_ESCAPE;
        case 116: return 1 << 7;
        case 121: return 1 << 8;
        case 48: return 1 << 9;
        case 51: return 1 << 10;
    }
    if (chars.length == 0) return 0;
    unichar ch = [chars.lowercaseString characterAtIndex:0];
    if (ch >= '0' && ch <= '9') return 1u << (11 + ch - '0');
    if (ch >= 'a' && ch <= 'z') *letter = 1u << (ch - 'a');
    return 0;
}

@implementation RootView
- (BOOL)acceptsFirstResponder { return YES; }
- (BOOL)acceptsFirstMouse:(NSEvent *)e { return YES; }
- (BOOL)isFlipped { return YES; }
- (void)updateTrackingAreas {
    for (NSTrackingArea *a in self.trackingAreas) [self removeTrackingArea:a];
    [self addTrackingArea:[[NSTrackingArea alloc] initWithRect:self.bounds
        options:NSTrackingMouseMoved | NSTrackingActiveInActiveApp | NSTrackingInVisibleRect owner:self userInfo:nil]];
    [super updateTrackingAreas];
}
- (StageInput *)input { return &views[self.pane.view].in; }
- (void)point:(NSEvent *)e {
    NSPoint p = [self convertPoint:e.locationInWindow fromView:nil];
    StageInput *in = self.input;
    float k = CANVAS_H / self.bounds.size.height;
    in->px = p.x * k;
    in->py = p.y * k;
}
- (void)mouseMoved:(NSEvent *)e { [self point:e]; }
- (void)mouseDragged:(NSEvent *)e { [self point:e]; }
- (void)mouseDown:(NSEvent *)e {
    [self point:e];
    self.input->down |= 1;
    self.input->pressed |= 1;
}
- (void)mouseUp:(NSEvent *)e {
    [self point:e];
    self.input->down &= ~1u;
    self.input->released |= 1;
}
- (void)scrollWheel:(NSEvent *)e {
    float d = e.scrollingDeltaY * (e.hasPreciseScrollingDeltas ? 1 : 12) * CANVAS_H / self.bounds.size.height;
    self.input->wheel += d;
}
- (void)keyDown:(NSEvent *)e {
    uint32_t letter, bit = keyBit(e.keyCode, e.charactersIgnoringModifiers, &letter);
    if (self.pane == uiPane && pendingProposal && (bit == KEY_RETURN || bit == KEY_ESCAPE)) {
        if (!e.isARepeat) uiHits |= bit;
        return;
    }
    if (bit == KEY_ESCAPE && (self.window.styleMask & NSWindowStyleMaskFullScreen)) {
        [self.window toggleFullScreen:nil];
        return;
    }
    StageInput *in = &views[VIEW_LIVE].in;
    in->keys |= bit;
    in->letters |= letter;
    if (!e.isARepeat) {
        in->hits |= bit;
        in->letter_hits |= letter;
    }
}
- (void)keyUp:(NSEvent *)e {
    uint32_t letter, bit = keyBit(e.keyCode, e.charactersIgnoringModifiers, &letter);
    views[VIEW_LIVE].in.keys &= ~bit;
    views[VIEW_LIVE].in.letters &= ~letter;
}
@end

static StageCtl *controlEvent(StageInput *in, uint32_t id) {
    for (uint32_t i = 0; i < in->n_ctl; i++)
        if (in->ctl[i].id == id) return &in->ctl[i];
    return NULL;
}

static void control(StageInput *in, uint32_t id, float value) {
    StageCtl *event = controlEvent(in, id);
    if (!event) {
        if (in->n_ctl >= MAX_CTL) return;
        event = &in->ctl[in->n_ctl++];
    }
    *event = (StageCtl){id, value, 1};
}

static BOOL hasScene(Commands c) {
    for (size_t i=0; i+1<c.count; i+=2+(size_t)c.words[i+1])
        if (c.words[i] == OP_SCENE) return YES;
    return NO;
}
static bool stats, traceFrames;
static int sceneRate = 60;

// Let a hot or power-limited Mac rest between pictures. Wait for sustained
// recovery before returning to the normal cadence.
static void updatePowerBudget(double now) {
    static double next, coolUntil;
    if (now < next) return;
    next = now + 1;
    NSProcessInfo *info = NSProcessInfo.processInfo;
    if (info.thermalState >= NSProcessInfoThermalStateSerious) coolUntil = now + 30;
    int rate = info.isLowPowerModeEnabled || now < coolUntil ? 30 : 60;
    if (stats && rate != sceneRate) fprintf(stderr, "stage: power budget %d fps\n", rate);
    sceneRate = rate;
}
static double frameStart;
// GPU completions can bunch up or miss a refresh. Measure the spacing of
// actual presentations separately from the cost of the main loop.
static struct {
    double since, last, gaps[256], work[256];
    unsigned shown, dropped, frames;
} pacing;

static int compareTime(const void *a, const void *b) {
    double x = *(const double *)a, y = *(const double *)b;
    return (x > y) - (x < y);
}

static void presented(double time, SceneFrame frame) {
    if (!time) {
        pacing.dropped++;
        return;
    }
    if (time <= pacing.last) return;
    if (!pacing.last) {
        pacing.since = pacing.last = time;
        return;
    }
    pacing.gaps[pacing.shown++] = (time - pacing.last) * 1000;
    pacing.last = time;
    double elapsed = time - pacing.since;
    unsigned n = pacing.shown, m = pacing.frames;
    if (elapsed < 1 && n < 256) return;
    qsort(pacing.gaps, n, sizeof(double), compareTime);
    qsort(pacing.work, m, sizeof(double), compareTime);
    fprintf(stderr, "stage: %.1f audience fps, scene scale %.2f, display p95 %.2f max %.2f ms, %u dropped, main p50 %.2f p95 %.2f ms\n",
            n / elapsed, frame.width ? frame.scale : 1, pacing.gaps[(n - 1) * 95 / 100], pacing.gaps[n - 1],
            pacing.dropped, m ? pacing.work[m / 2] : 0, m ? pacing.work[(m - 1) * 95 / 100] : 0);
    if (frame.width) {
        const char *names[] = {"Low", "Medium", "High"};
        float density = fmaxf(.76f,frame.scale);
        fprintf(stderr, "stage: %s%s %ux%u output, %ux%u shaded%s\n", frame.automatic ? "Auto " : "",
                names[MIN(frame.quality, 2)], frame.width, frame.height,
                (unsigned)roundf(frame.width*density),(unsigned)roundf(frame.height*density),frame.held ? " held" : "");
    }
    pacing.since = time;
    pacing.shown = pacing.dropped = pacing.frames = 0;
}

static void adjustDetail(double took, double interval, SceneFrame frame) {
    static double samples[256], sum, since, last, previousInterval;
    static unsigned n;
    static SceneFrame prior;
    double now = CACurrentMediaTime();
    // Compositing a cached still says nothing about available scene headroom.
    if (frame.held) return;
    BOOL changed = prior.automatic != frame.automatic || prior.quality != frame.quality || prior.scale != frame.scale ||
                   prior.width != frame.width || prior.height != frame.height;
    BOOL restart = previousInterval != interval || now-last > 0.4;
    if (changed || restart || !since) {
        // Start a fresh window after a cadence change, resize, pause or preset
        // change. Stale measurements must not affect the new setting.
        if (frame.automatic && (!prior.automatic || restart))
            [renderer sampleSceneLoad:0];
        prior = frame;
        previousInterval = interval;
        since = now;
        sum = n = 0;
    }
    last = now;
    if (took <= 0 || !isfinite(took)) return;
    samples[n++] = MIN(took, 4 * interval);
    sum += samples[n-1];
    if (now-since < 1 && n < 256) return;
    qsort(samples, n, sizeof(double), compareTime);
    double median = samples[n/2];
    if (frame.width) {
        if (stats)
            fprintf(stderr, "stage: scene and composite %.2f ms, median %.2f ms, budget %.2f ms\n",
                    1000*sum/n, 1000*median, 1000*interval);
        if (frame.automatic) {
            // In power-saving mode allow the GPU to run more slowly. Don't
            // invest its extra time in higher detail or a denser shading grid.
            double load = median / interval;
            if (interval > 1.0 / 60) load = MAX(.75, load);
            [renderer sampleSceneLoad:load];
        }
    }
    sum = n = 0;
    since = now;
}

@implementation Pane {
    CFTimeInterval _synced, _judgedAt;
    // Controls straight on the picture are light or dark together, whichever can be read on what is behind them.
    BOOL _dark, _judged, _judging;
    unsigned _round; // which set of bare controls a measurement was for
}
- (instancetype)initWithView:(int)view title:(NSString *)title frame:(NSRect)frame {
    self = [super init];
    _view = view;
    _controls = [NSMutableDictionary new];
    _dark = _judged = view == VIEW_UI; // the presenter window is always dark
    _window = [[(view == VIEW_LIVE ? StageWindow.class : NSWindow.class) alloc] initWithContentRect:frame
        styleMask:NSWindowStyleMaskTitled | NSWindowStyleMaskClosable | NSWindowStyleMaskMiniaturizable | NSWindowStyleMaskResizable |
                  NSWindowStyleMaskFullSizeContentView
        backing:NSBackingStoreBuffered defer:NO];
    _window.title = title;
    _window.titlebarAppearsTransparent = YES;
    _window.titleVisibility = NSWindowTitleHidden;
    _window.releasedWhenClosed = NO;
    _window.collectionBehavior = NSWindowCollectionBehaviorFullScreenPrimary;
    _window.minSize = view == VIEW_LIVE ? NSMakeSize(640, 360) : NSMakeSize(860, 540);
    _window.delegate = self;
    // A deck looks the same on every Mac, whatever its light or dark setting.
    _window.appearance = [NSAppearance appearanceNamed:view == VIEW_UI ? NSAppearanceNameDarkAqua : NSAppearanceNameAqua];
    RootView *root = [[RootView alloc] initWithFrame:NSMakeRect(0, 0, frame.size.width, frame.size.height)];
    root.pane = self;
    _base = [[SurfaceView alloc] initWithFrame:root.bounds];
    _natives = [[FlippedView alloc] initWithFrame:root.bounds];
    _natives.leaving = [NSMutableSet new];
    _overlay = [[SurfaceView alloc] initWithFrame:root.bounds];
    _overlay.passthrough = YES;
    _base.passthrough = YES;
    for (NSView *v in @[ _base, _natives, _overlay ]) {
        v.autoresizingMask = NSViewWidthSizable | NSViewHeightSizable;
        v.wantsLayer = YES;
        [root addSubview:v];
    }
    _overlay.layer.opaque = NO;
    _window.contentView = root;
    [_window makeFirstResponder:root];
    return self;
}
- (void)windowWillClose:(NSNotification *)n {
    if (self == stagePane) quitting = true;
}
- (void)windowDidResignKey:(NSNotification *)n {
    views[VIEW_LIVE].in.keys = views[VIEW_LIVE].in.letters = 0;
}
- (void)windowDidResize:(NSNotification *)n {
    if (self.window.inLiveResize) [self render];
}

- (void)render {
    views[self.view].rendered = false;
    CGFloat scale = self.window.backingScaleFactor;
    NSSize size = self.window.contentView.bounds.size;
    CGSize px = CGSizeMake(round(size.width * scale), round(size.height * scale));
    if (px.width < 8 || px.height < 8) return;
    CAMetalLayer *base = (CAMetalLayer *)_base.layer, *over = (CAMetalLayer *)_overlay.layer;
    if (!CGSizeEqualToSize(base.drawableSize, px)) {
        base.contentsScale = over.contentsScale = scale;
        base.drawableSize = over.drawableSize = px;
    }
    Commands c = commandsOf(self.view);
    if (c.count == 0) return;
    [self sync:c];
    bool glass = false;
    NSMutableDictionary *alphas = [NSMutableDictionary new];
    NSMutableArray *ghosts = [NSMutableArray new];
    for (NSNumber *key in _controls) {
        Presence *p = _controls[key];
        if (!p->content || !p->content->words.length) continue;
        glass = true;
        alphas[key] = @(p->view.alphaValue);
        p->content->alpha = p->view.alphaValue;
        if ([_natives.leaving containsObject:p->view]) [ghosts addObject:p->content];
    }
    renderer.glassAlpha = alphas;
    renderer.ghosts = ghosts;
    id<CAMetalDrawable> d = [base nextDrawable];
    if (!d) return;
    id<CAMetalDrawable> o = glass ? [over nextDrawable] : nil;
    id<MTLCommandBuffer> cb = [renderer.queue commandBuffer];
    BOOL used = NO;
    // Passing an overlay, even an unused one, is what tells the renderer that native views are real here.
    static id<MTLTexture> scrap;
    if (!o) scrap = [renderer target:scrap width:8 height:8];
    BOOL stage = self == stagePane;
    // Include scene work in auto-scaling, not just the final composite.
    CFTimeInterval start = stage ? CACurrentMediaTime() : 0;
    // A previous drawable can still be waiting for display. Put a timestamp
    // on this queue *after* that wait, immediately before Stage's GPU work.
    id<MTLCommandBuffer> begin = stage && hasScene(c) ? [renderer.queue commandBuffer] : nil;
    [begin commit];
    resources[self.view].live = stage;
    [renderer draw:c resources:resources[self.view] base:d.texture overlay:o ? o.texture : scrap buffer:cb usedOverlay:&used];
    if (stage) [self judge:c buffer:cb];
    if (stage) {
        SceneFrame frame = resources[self.view].sceneFrame;
        static unsigned frames;
        unsigned serial = ++frames;
        double step = views[VIEW_LIVE].in.dt;
        if (stats) [d addPresentedHandler:^(id<MTLDrawable> drawable) {
            double time = drawable.presentedTime;
            if (traceFrames)
                fprintf(stderr, "stage: present %u %.6f %.6f %.6f %u %.3f %d\n",
                        serial, time, step, frame.time, frame.quality, frame.scale, frame.held);
            dispatch_async(dispatch_get_main_queue(), ^{ presented(time, frame); });
        }];
        double interval = 1.0 / MAX(self.window.screen.maximumFramesPerSecond, 30);
        if (frame.width) interval = MAX(interval, 1.0 / sceneRate);
        [cb addCompletedHandler:^(id<MTLCommandBuffer> b) {
            double took = b.GPUEndTime - b.GPUStartTime;
            double before = begin.GPUEndTime;
            if (before <= 0) before = start;
            if (before > 0) took = MAX(took, b.GPUEndTime - before);
            if (traceFrames) fprintf(stderr, "stage: gpu %u %.3f\n", serial, took*1000);
            dispatch_async(dispatch_get_main_queue(), ^{ adjustDetail(took, interval, frame); });
        }];
    }
    BOOL pace = stage && resources[self.view].sceneFrame.width;
    if (pace) [cb presentDrawable:d afterMinimumDuration:1.0/sceneRate];
    else [cb presentDrawable:d];
    _overlay.hidden = !used || !o;
    if (o && used) {
        if (pace) [cb presentDrawable:o afterMinimumDuration:1.0/sceneRate];
        else [cb presentDrawable:o];
    }
    [cb commit];
    views[self.view].rendered = true;
}

// Measures how bright the picture is behind the bare controls, twice a second. The answer comes a frame or two later.
- (void)judge:(Commands)c buffer:(id<MTLCommandBuffer>)cb {
    BOOL any = NO;
    for (Presence *p in _controls.allValues) any |= p->bare && ![_natives.leaving containsObject:p->view];
    if (!any && _judged) {
        _judged = NO;
        _round++;
    }
    CFTimeInterval now = CACurrentMediaTime();
    if (!any || _judging || (_judged && now - _judgedAt < 0.5)) return;
    unsigned round = _round;
    _judging = YES;
    _judgedAt = now;
    [renderer brightness:c under:StageBare(&c, views[self.view].in.w) resources:resources[self.view] buffer:cb then:^(double bright) {
        dispatch_async(dispatch_get_main_queue(), ^{
            self->_judging = NO;
            if (round != self->_round) return; // those controls have gone
            // Once chosen, it takes a clear change to switch, so a picture near the middle does not flicker.
            self->_dark = bright < (!self->_judged ? kDim : self->_dark ? kDim + 0.08 : kDim - 0.08);
            self->_judged = YES;
        });
    }];
}

- (void)changed:(NSControl *)sender {
    StageInput *in = &views[self.view].in;
    uint32_t id = (uint32_t)sender.tag;
    if ([sender isKindOfClass:NSSegmentedControl.class]) control(in, id, ((NSSegmentedControl *)sender).selectedSegment);
    else if ([sender isKindOfClass:NSSwitch.class]) control(in, id, ((NSSwitch *)sender).state == NSControlStateValueOn);
    else control(in, id, sender.floatValue);
}
- (void)clicked:(NSButton *)sender { control(&views[self.view].in, (uint32_t)sender.tag, 1); }

static CGFloat ease(float t) { return t * t * (3 - 2 * t); }

// Makes the native views match what the frame declared, reusing the ones that are still there.
- (void)sync:(Commands)c {
    float k = self.window.contentView.bounds.size.height / CANVAS_H;
    NSMutableSet *seen = [NSMutableSet new];
    CFTimeInterval now = CACurrentMediaTime();
    float dt = MIN(now - _synced, 0.05);
    _synced = now;
    [NSAnimationContext beginGrouping];
    NSAnimationContext.currentContext.duration = 0;
    // Panels first: a control goes inside the panel under it, wherever in the frame that panel was drawn.
    for (size_t i = 0; i + 1 < c.count; i += 2 + (size_t)c.words[i + 1]) {
        int op = (int)c.words[i];
        const float *a = c.words + i + 2;
        if (op == OP_META) {
            NSString *title = StageString(&c, a[3], a[4]);
            if (![self.window.contentView.accessibilityLabel isEqual:title]) self.window.contentView.accessibilityLabel = title;
        }
        if (op != OP_GLASS) continue;
        NSNumber *key = @((uint32_t)a[0]);
        [seen addObject:key];
        {
            Presence *p = _controls[key];
            NSGlassEffectView *g = (NSGlassEffectView *)(p ? p->view : nil);
            if (![g isKindOfClass:NSGlassEffectView.class]) {
                [g removeFromSuperview];
                g = [[NSGlassEffectView alloc] init];
                g.contentView = [[FlippedView alloc] init];
                g.alphaValue = 0;
                [_natives addSubview:g positioned:NSWindowBelow relativeTo:nil];
                p = _controls[key] = [Presence new];
                p->view = g;
                p->content = [GlassGhost new];
            }
            size_t from = i + 2 + (size_t)c.words[i + 1], to = from;
            while (to + 1 < c.count && (int)c.words[to] != OP_GLASS_END) to += 2 + (size_t)c.words[to + 1];
            size_t bytes = (to - from) * sizeof(float);
            if (!matchesBytes(p->content->words, c.words + from, bytes))
                p->content->words = [NSData dataWithBytes:c.words + from length:bytes];
            if (!matchesBytes(p->content->text, c.text, c.textCount))
                p->content->text = [NSData dataWithBytes:c.text length:c.textCount];
            NSRect r = NSMakeRect(a[1] * k, a[2] * k, a[3] * k, a[4] * k);
            if (!NSEqualRects(g.frame, r)) g.frame = r;
            CGFloat radius = MIN(a[5] * k, r.size.height / 2);
            if (g.cornerRadius != radius) g.cornerRadius = radius;
            NSGlassEffectViewStyle style = a[10] > 0.5 ? NSGlassEffectViewStyleClear : NSGlassEffectViewStyleRegular;
            if (g.style != style) g.style = style;
            NSAppearanceName appearance = a[11] > 0.5 ? NSAppearanceNameDarkAqua : NSAppearanceNameAqua;
            if (![g.appearance.name isEqual:appearance]) g.appearance = [NSAppearance appearanceNamed:appearance];
            NSColor *tint = a[9] > 0 ? [NSColor colorWithSRGBRed:a[6] green:a[7] blue:a[8] alpha:a[9]] : nil;
            if (g.tintColor != tint && ![g.tintColor isEqual:tint]) g.tintColor = tint;
        }
    }
    for (size_t i = 0; i + 1 < c.count; i += 2 + (size_t)c.words[i + 1]) {
        if ((int)c.words[i] != OP_CONTROL) continue;
        const float *a = c.words + i + 2;
        NSNumber *key = @((uint32_t)a[0]);
        [seen addObject:key];
        [self control:a commands:&c key:key scale:k];
    }
    _fading = NO;
    for (NSNumber *key in _controls.allKeys) {
        Presence *p = _controls[key];
        BOOL here = [seen containsObject:key];
        // A bare control waits, unseen, until it is known whether it should be light or dark.
        if (!here || !p->bare || _judged || p->shown > 0) p->shown = here ? MIN(p->shown + dt / kFadeIn, 1) : p->shown - dt / kFadeOut;
        if (p->shown <= 0 && !here) {
            [p->view removeFromSuperview];
            [_natives.leaving removeObject:p->view];
            [_controls removeObjectForKey:key];
            continue;
        }
        if (here) [_natives.leaving removeObject:p->view];
        else [_natives.leaving addObject:p->view];
        if (!here || p->shown < 1) _fading = YES;
        CGFloat u = ease(p->shown);
        // Inside a panel that is itself fading, a control only makes up the difference.
        for (NSView *v = p->view.superview; v && v != _natives; v = v.superview)
            if ([v isKindOfClass:NSGlassEffectView.class])
                for (Presence *q in _controls.allValues)
                    if (q->view == v) u = q->shown > 0 ? MIN(u / ease(q->shown), 1) : 1;
        if (p->view.alphaValue != u) p->view.alphaValue = u;
    }
    [NSAnimationContext endGrouping];
}

- (void)control:(const float *)a commands:(const Commands *)c key:(NSNumber *)key scale:(float)k {
    int kind = (int)a[1];
    NSString *label = StageString(c, a[9], a[10]), *symbol = StageString(c, a[11], a[12]);
    Presence *p = _controls[key];
    NSControl *v = (NSControl *)(p ? p->view : nil);
    NSString *mark = [NSString stringWithFormat:@"%d", kind];
    if (v && ![v.identifier isEqual:mark]) {
        [v removeFromSuperview];
        v = nil;
    }
    // Apple's rule for glass is that controls belong inside it, never beside it: that is what gives them its light
    // or dark look and keeps them legible.
    const float *under = StagePanel(c, a[2] + a[4] / 2, a[3] + a[5] / 2);
    NSGlassEffectView *panel = under ? (NSGlassEffectView *)_controls[@((uint32_t)under[0])]->view : nil;
    NSView *home = panel ? panel.contentView : _natives;
    if (!v) {
        if (kind == 2) {
            NSSlider *s = [StageSlider sliderWithValue:a[6] minValue:a[7] maxValue:a[8] target:self action:@selector(changed:)];
            s.continuous = YES;
            v = s;
        } else if (kind == 3) {
            NSSegmentedControl *s = [NSSegmentedControl segmentedControlWithLabels:[label componentsSeparatedByString:@"\n"]
                trackingMode:NSSegmentSwitchTrackingSelectOne target:self action:@selector(changed:)];
            s.segmentDistribution = NSSegmentDistributionFillEqually;
            s.borderShape = NSControlBorderShapeCapsule;
            v = s;
        } else if (kind == 4) {
            NSSwitch *s = [NSSwitch new];
            s.target = self;
            s.action = @selector(changed:);
            v = s;
        } else {
            StageButton *b = [StageButton buttonWithTitle:label target:self action:@selector(clicked:)];
            b.bezelStyle = kind == 5 ? NSBezelStyleAccessoryBarAction : NSBezelStyleGlass;
            b.borderShape = NSControlBorderShapeCapsule;
            if (kind == 1) b.tintProminence = NSTintProminencePrimary;
            if (kind == 5) b.showsBorderOnlyWhileMouseInside = YES;
            v = b;
        }
        v.identifier = mark;
        v.refusesFirstResponder = YES;
        v.tag = key.unsignedIntValue;
        v.alphaValue = 0;
        v.controlSize = NSControlSizeExtraLarge;
        p = _controls[key] = [Presence new];
        p->view = v;
    }
    if (v.superview != home) [home addSubview:v];
    p->bare = !panel;
    NSAppearanceName look = panel ? nil : _dark ? NSAppearanceNameDarkAqua : NSAppearanceNameAqua;
    if (look ? ![v.appearance.name isEqual:look] : v.appearance != nil) v.appearance = look ? [NSAppearance appearanceNamed:look] : nil;
    NSRect r = NSMakeRect((a[2] - (under ? under[1] : 0)) * k, (a[3] - (under ? under[2] : 0)) * k, a[4] * k, a[5] * k);
    if (!NSEqualRects(v.frame, r)) {
        v.frame = r;
        // Magnify by shrinking the bounds, which AppKit draws at full resolution. Not buttons: they fill any height
        // with larger type, and a magnified one loses the swell and glow of pressed glass and has soft symbols.
        CGFloat zoom = kind == 2 || kind == 3 || kind == 4 ? r.size.height / kTallest : 0;
        if (kind == 4) zoom = MIN(zoom, r.size.width / v.intrinsicContentSize.width);
        if (zoom > 0) [v setBoundsSize:NSMakeSize(r.size.width / zoom, r.size.height / zoom)];
    }
    // The deck's value wins, except while someone is using the control. AppKit returns from sendEvent between drag
    // events and can keep a knob highlighted after release, so let it track until the button is up. The frame that
    // takes an edit still declares the value from before it, and writing that back would cut the animation short.
    BOOL held = v.isHighlighted && (NSEvent.pressedMouseButtons & 1);
    BOOL busy = nested || held || controlEvent(&views[self.view].in, (uint32_t)v.tag);
    // Words that do not fit are set smaller, never cut off.
    NSString *fit = kind == 2 || kind == 4 ? nil : [NSString stringWithFormat:@"%@\t%@\t%.1f\t%.1f", label, symbol, v.bounds.size.width, v.bounds.size.height];
    if (v.enabled != (a[17] < 0.5)) v.enabled = a[17] < 0.5;
    if (kind == 2) {
        NSSlider *s = (NSSlider *)v;
        if (s.minValue != a[7]) s.minValue = a[7];
        if (s.maxValue != a[8]) s.maxValue = a[8];
        if (![s.accessibilityLabel isEqual:label]) s.accessibilityLabel = label;
        if (!busy && fabsf(s.floatValue - a[6]) > 1e-5f) s.floatValue = a[6];
        if (a[16] > 0) {
            NSColor *tint = [NSColor colorWithSRGBRed:a[13] green:a[14] blue:a[15] alpha:a[16]];
            if (![s.trackFillColor isEqual:tint]) s.trackFillColor = tint;
        }
    } else if (kind == 3) {
        NSSegmentedControl *s = (NSSegmentedControl *)v;
        if (![p->fitted isEqual:fit]) {
            p->fitted = fit;
            NSArray<NSString *> *parts = [label componentsSeparatedByString:@"\n"];
            s.segmentCount = parts.count;
            [parts enumerateObjectsUsingBlock:^(NSString *part, NSUInteger n, BOOL *stop) { [s setLabel:part forSegment:n]; }];
            CGFloat room = v.bounds.size.width / parts.count - 16;
            for (CGFloat size = kType;; size -= 0.5) {
                NSFont *font = [NSFont systemFontOfSize:size weight:NSFontWeightMedium];
                CGFloat widest = 0;
                for (NSString *part in parts) widest = MAX(widest, [part sizeWithAttributes:@{NSFontAttributeName: font}].width);
                s.font = font;
                if (widest <= room || size <= kSmallest) break;
            }
        }
#if __MAC_OS_X_VERSION_MAX_ALLOWED >= 270000
        if (@available(macOS 27.0, *)) {
            NSSegmentedControlRole role = a[7] > 0.5 ? NSSegmentedControlRoleTabs : NSSegmentedControlRoleValueSelection;
            if (s.role != role) s.role = role;
        }
#endif
        if (a[16] > 0) {
            NSColor *tint = [NSColor colorWithSRGBRed:a[13] green:a[14] blue:a[15] alpha:a[16]];
            if (![s.selectedSegmentBezelColor isEqual:tint]) s.selectedSegmentBezelColor = tint;
        }
        if (!busy && s.selectedSegment != (NSInteger)a[6]) s.selectedSegment = (NSInteger)a[6];
    } else if (kind == 4) {
        NSSwitch *s = (NSSwitch *)v;
        if (![s.accessibilityLabel isEqual:label]) s.accessibilityLabel = label;
        NSControlStateValue state = a[6] > 0.5 ? NSControlStateValueOn : NSControlStateValueOff;
        if (!busy && s.state != state) s.state = state;
    } else {
        NSButton *b = (NSButton *)v;
        if (![b.accessibilityLabel isEqual:label]) {
            b.accessibilityLabel = label;
            // AppKit sets a symbol tight against the words; a thin space lets them breathe at this size.
            b.title = symbol.length && label.length ? [@"\u2009" stringByAppendingString:label] : label;
        }
        if (![p->fitted isEqual:fit]) {
            p->fitted = fit;
            b.imagePosition = !symbol.length ? NSNoImage : label.length ? NSImageLeading : NSImageOnly;
            b.imageHugsTitle = YES;
            NSImage *img = symbol.length ? [NSImage imageWithSystemSymbolName:symbol accessibilityDescription:symbol] : nil;
            // Measured here because AppKit's own natural width allows for words it means to wrap or cut off.
            CGFloat zoom = r.size.height / kTallest;
            CGFloat room = r.size.width - (label.length ? MAX(28, r.size.height * 0.6) : r.size.width * 0.4);
            for (CGFloat size = kType;; size -= 0.5) {
                b.font = [NSFont systemFontOfSize:size * zoom weight:NSFontWeightSemibold];
                b.image = [img imageWithSymbolConfiguration:[NSImageSymbolConfiguration configurationWithPointSize:size * zoom weight:NSFontWeightSemibold]];
                CGFloat need = ceil([b.title sizeWithAttributes:@{NSFontAttributeName: b.font}].width);
                if (img) need += b.image.size.width + (label.length ? 4 : 0);
                if (need <= room || size <= kSmallest) break;
            }
        }
        if (kind == 1) {
            NSColor *tint = a[16] > 0 ? [NSColor colorWithSRGBRed:a[13] green:a[14] blue:a[15] alpha:a[16]] : NSColor.controlAccentColor;
            if (![b.bezelColor isEqual:tint]) b.bezelColor = tint;
        }
    }
}
@end

static void prepareInput(int which, float dt) {
    View *v = &views[which];
    Pane *p = which == VIEW_LIVE ? stagePane : uiPane;
    NSSize s = p ? p.window.contentView.bounds.size : NSMakeSize(1920, 1080);
    v->in.dt = dt;
    v->in.t += dt;
    v->in.h = CANVAS_H;
    v->in.w = s.height > 0 ? CANVAS_H * s.width / s.height : 1920;
    v->in.scale = s.height / CANVAS_H * (p ? p.window.backingScaleFactor : 1);
}
static void clearEdges(StageInput *in) {
    in->pressed = in->released = in->hits = in->letter_hits = in->go = in->n_ctl = 0;
    in->wheel = 0;
}

// STAGE_WINDOW_PNG=/path/live.png keeps a picture of the audience window with its real glass and controls, once a
// second. An app may photograph its own windows without permission to record the screen. The call has left the SDK
// headers but not the system, so without it there is simply no picture.
static void photograph(void) {
    static const char *path;
    static CGImageRef (*grab)(CGRect, uint32_t, uint32_t, uint32_t);
    static CFTimeInterval last;
    static dispatch_once_t once;
    dispatch_once(&once, ^{
        path = getenv("STAGE_WINDOW_PNG");
        if (path) grab = dlsym(RTLD_DEFAULT, "CGWindowListCreateImage");
    });
    if (!grab || CACurrentMediaTime() - last < 1) return;
    last = CACurrentMediaTime();
    CGImageRef img = grab(CGRectNull, 1 << 3, (uint32_t)stagePane.window.windowNumber, 1);
    if (!img) return;
    NSBitmapImageRep *rep = [[NSBitmapImageRep alloc] initWithCGImage:img];
    [[rep representationUsingType:NSBitmapImageFileTypePNG properties:@{}] writeToFile:@(path) atomically:YES];
    CGImageRelease(img);
}

@interface Ticker : NSObject <NSApplicationDelegate> {
    double _period, _error;
}
@end
@implementation Ticker
- (void)tick:(CADisplayLink *)link {
    if (stats && !nested) frameStart = CACurrentMediaTime();
    CFTimeInterval now = link.targetTimestamp;
    if (resources[VIEW_LIVE].sceneFrame.width) updatePowerBudget(now);
    double elapsed = lastTick > 0 ? now - lastTick : 1.0 / 60;
    lastTick = now;
    double dt = MIN(MAX(elapsed, 0.0), 0.05);
    // targetTimestamp can alternate long and short intervals even when
    // Metal shows consecutive frames at the same cadence. Estimate the
    // interval and gradually pay back the difference. Keep the scene
    // clock within 25 ms of real elapsed time and reset after suspension.
    if (resources[VIEW_LIVE].sceneFrame.width && elapsed > 0 && elapsed < .1) {
        if (!_period) _period = dt;
        _period += (dt - _period) * .08;
        double due = dt + _error;
        double step = _period + _error * .04;
        dt = fmin(.05, fmax(0, fmin(due + .025, fmax(due - .025, step))));
        _error = due - dt;
    } else {
        _period = _error = 0;
    }
    [renderer beginFrame];
    prepareInput(VIEW_LIVE, dt);
    // Keep navigation, physics and the presenter mirror live. A covered
    // CAMetalLayer can still hand out drawables that will never be shown.
    BOOL visible = ((stagePane.window.occlusionState | uiPane.window.occlusionState) & NSWindowOcclusionStateVisible) != 0;
    if (viewRun(VIEW_LIVE) && visible) {
        [stagePane render];
        {
            // Mixed decks get their normal refresh rate on other slides.
            BOOL scene = resources[VIEW_LIVE].sceneFrame.width != 0;
            float rate = scene ? sceneRate : 120;
            if (link.preferredFrameRateRange.preferred != rate) {
                link.preferredFrameRateRange = CAFrameRateRangeMake(MIN(60,rate),rate,rate);
                _period = _error = 0;
            }
        }
    }
    photograph();
    clearEdges(&views[VIEW_LIVE].in);
    ticked = true;
    if (!nested) {
        NSEvent *e = [NSEvent otherEventWithType:NSEventTypeApplicationDefined location:NSZeroPoint modifierFlags:0 timestamp:0
                                    windowNumber:0 context:nil subtype:0 data1:0 data2:0];
        [NSApp postEvent:e atStart:NO];
    }
}
- (NSApplicationTerminateReply)applicationShouldTerminate:(NSApplication *)a {
    quitting = true;
    return NSTerminateCancel;
}
- (void)showPresenter:(id)sender { [uiPane.window makeKeyAndOrderFront:nil]; }
- (void)chooseQuality:(NSMenuItem *)sender {
    renderer.qualityOverride = sender.representedObject;
    for (NSMenuItem *item in sender.menu.itemArray)
        if (!item.isSeparatorItem) item.state = item == sender ? NSControlStateValueOn : NSControlStateValueOff;
}
@end

static Ticker *ticker;
static CADisplayLink *displayLink;

static void buildMenu(void) {
    NSMenu *bar = [NSMenu new];
    NSMenuItem *app = [bar addItemWithTitle:@"" action:nil keyEquivalent:@""];
    app.submenu = [[NSMenu alloc] initWithTitle:@"Stage"];
    [app.submenu addItemWithTitle:@"Hide Stage" action:@selector(hide:) keyEquivalent:@"h"];
    [app.submenu addItem:NSMenuItem.separatorItem];
    [app.submenu addItemWithTitle:@"Quit Stage" action:@selector(terminate:) keyEquivalent:@"q"];
    NSMenuItem *quality = [bar addItemWithTitle:@"Quality" action:nil keyEquivalent:@""];
    quality.submenu = [[NSMenu alloc] initWithTitle:@"Quality"];
    NSMenuItem *follow = [quality.submenu addItemWithTitle:@"Deck Default" action:@selector(chooseQuality:) keyEquivalent:@""];
    follow.target = ticker;
    follow.state = NSControlStateValueOn;
    [quality.submenu addItem:NSMenuItem.separatorItem];
    NSArray *modes = @[@"Auto", @"Low", @"Medium", @"High"];
    for (NSInteger i = 0; i < (NSInteger)modes.count; i++) {
        NSMenuItem *item = [quality.submenu addItemWithTitle:modes[i] action:@selector(chooseQuality:) keyEquivalent:@""];
        item.target = ticker;
        item.representedObject = @(i - 1);
    }
    NSMenuItem *win = [bar addItemWithTitle:@"" action:nil keyEquivalent:@""];
    win.submenu = [[NSMenu alloc] initWithTitle:@"Window"];
    NSMenuItem *full = [win.submenu addItemWithTitle:@"Enter Full Screen" action:@selector(toggleFullScreen:) keyEquivalent:@"f"];
    full.keyEquivalentModifierMask = NSEventModifierFlagCommand | NSEventModifierFlagControl;
    NSMenuItem *pres = [win.submenu addItemWithTitle:@"Presenter View" action:@selector(showPresenter:) keyEquivalent:@"p"];
    pres.target = ticker;
    [win.submenu addItemWithTitle:@"Minimize" action:@selector(performMiniaturize:) keyEquivalent:@"m"];
    NSApp.mainMenu = bar;
}

#pragma mark Functions called from Blood

static NSString *str(const uint8_t *p, size_t n) { return [[NSString alloc] initWithBytes:p length:n encoding:NSUTF8StringEncoding] ?: @""; }

int32_t sg_init(void) {
    @autoreleasepool {
        const char *folder = getenv("STAGE_GPU_DIR");
        if (!folder) return 0;
        NSString *path = [@(folder) stringByAppendingPathComponent:@"engine.dylib"];
        void *engine = dlopen(path.fileSystemRepresentation, RTLD_NOW | RTLD_LOCAL);
        uint32_t (*size)(void) = engine ? dlsym(engine,"stage_worlds_size") : NULL;
        if (!size || !(simulate = dlsym(engine, "stage_simulate")) || !(worlds = calloc(1,size()))) {
            fprintf(stderr, "stage: unable to initialize Stage physics from %s\n", path.UTF8String);
            return 0;
        }
        renderer = [[Renderer alloc] init];
        if (!renderer) return 0;
        deckDirs = [NSMutableArray new];
        for (int i = 0; i < VIEW_COUNT; i++) {
            views[i].deck = -1;
            views[i].in = (StageInput){.w = 1920, .h = CANVAS_H, .scale = 1, .mode = i == VIEW_NEXT || i == VIEW_PROPOSAL};
            resources[i] = [ViewResources new];
        }
        viewReserve(&views[VIEW_UI], 16);
        return 1;
    }
}

// Opens the audience window, and the presenter window on the other display when there is one.
void sg_open(const uint8_t *title, size_t n, uint32_t presenter, uint32_t foreground) {
    @autoreleasepool {
        const char *setting = getenv("STAGE_FRAME_STATS");
        stats = setting != NULL;
        traceFrames = setting && !strcmp(setting,"trace");
        [NSApplication sharedApplication];
        [NSApp setActivationPolicy:NSApplicationActivationPolicyRegular];
        ticker = [Ticker new];
        NSApp.delegate = ticker;
        buildMenu();
        NSScreen *main = NSScreen.mainScreen, *other = nil;
        for (NSScreen *s in NSScreen.screens)
            if (s != main) other = s;
        NSRect r = main.visibleFrame;
        float w = MIN(1280, r.size.width * 0.8), h = w * 9 / 16;
        NSRect stage = NSMakeRect(NSMidX(r) - w / 2, NSMidY(r) - h / 2, w, h);
        if (other) stage = NSInsetRect(other.visibleFrame, 80, 80);
        NSString *name = str(title, n);
        stagePane = [[Pane alloc] initWithView:VIEW_LIVE title:name frame:stage];
        if (presenter) {
            float pw = MIN(1280, r.size.width * 0.72), ph = pw * 0.625;
            NSRect ui = other ? NSMakeRect(NSMidX(r) - pw / 2, NSMidY(r) - ph / 2, pw, ph)
                              : NSMakeRect(NSMaxX(r) - pw - 24, NSMinY(r) + 24, pw, ph);
            uiPane = [[Pane alloc] initWithView:VIEW_UI title:[@"Presenter: " stringByAppendingString:name] frame:ui];
        }
        [NSApp finishLaunching];
        if (foreground) {
            [uiPane.window makeKeyAndOrderFront:nil];
            [stagePane.window makeKeyAndOrderFront:nil];
            [NSApp activate];
        } else {
            [uiPane.window orderBack:nil];
            [stagePane.window orderBack:nil];
        }
        if (other && foreground) [stagePane.window toggleFullScreen:nil];
        displayLink = [stagePane.window.contentView displayLinkWithTarget:ticker selector:@selector(tick:)];
        displayLink.preferredFrameRateRange = CAFrameRateRangeMake(60, 120, 120);
        [displayLink addToRunLoop:NSRunLoop.mainRunLoop forMode:NSRunLoopCommonModes];
    }
}

// Handles events until the next display refresh. Returns 0 once the presentation should end.
int32_t sg_poll(void) {
    @autoreleasepool {
        if (frameStart) {
            if (pacing.frames < 256) pacing.work[pacing.frames++] = (CACurrentMediaTime() - frameStart) * 1000;
            frameStart = 0;
        }
        ticked = false;
        while (!ticked && !quitting) {
            // The timeout keeps the app responsive while its window is hidden and the display link rests.
            NSEvent *e = [NSApp nextEventMatchingMask:NSEventMaskAny untilDate:[NSDate dateWithTimeIntervalSinceNow:0.25]
                                               inMode:NSDefaultRunLoopMode dequeue:YES];
            if (!e) break;
            if (e.type == NSEventTypeApplicationDefined) continue;
            nested = true;
            [NSApp sendEvent:e];
            nested = false;
        }
        return quitting ? 0 : 1;
    }
}

int32_t sg_deck_load(const uint8_t *path, size_t n, const uint8_t *dir, size_t dn) {
    @autoreleasepool {
        NSString *p = str(path, n);
        void *h = dlopen(p.fileSystemRepresentation, RTLD_NOW | RTLD_LOCAL);
        if (!h) {
            fprintf(stderr, "stage: %s\n", dlerror());
            return -1;
        }
        Deck d = {0};
        d.size = (DeckSize)dlsym(h, "deck_size");
        d.init = (DeckInit)dlsym(h, "deck_init");
        d.frame = (DeckFrame)dlsym(h, "deck_frame");
        d.trapped = (int32_t (*)(void))dlsym(h, "blood_cdylib_last_trap");
        d.trapMessage = (const char *(*)(void))dlsym(h, "blood_last_trap_msg");
        if (!d.size || !d.init || !d.frame || deckCount == 256) {
            fprintf(stderr, "stage: %s is not a deck\n", p.UTF8String);
            return -1;
        }
        d.bytes = d.size();
        NSString *folder = str(dir, dn);
        [deckDirs addObject:folder];
        d.dir = folder;
        NSString *models = [NSString stringWithContentsOfFile:[p stringByAppendingString:@".models"]
                                                   encoding:NSUTF8StringEncoding error:nil] ?: @"";
        [deckDirs addObject:models];
        d.models = models;
        decks[deckCount] = d;
        return deckCount++;
    }
}

// Puts a deck in a view. `keep` carries the running state over, which is only safe when the new deck's state
// is the old one's with nothing or more after it; the app decides that.
void sg_view_deck(uint32_t which, int32_t deck, uint32_t keep) {
    @autoreleasepool {
        View *v = &views[which];
        v->rendered = false;
        if (which == VIEW_LIVE && simulate && (!keep || deck < 0)) {
            v->in.n_body = simulate(worlds, 0, NULL, 0, v->in.bodies[0], 32*11);
        }
        if (deck < 0) {
            v->deck = -1;
            [renderer.views removeObjectForKey:@(which)];
            return;
        }
        Deck *d = &decks[deck];
        uint64_t had = v->deck < 0 ? 0 : decks[v->deck].bytes;
        if (!keep || had != d->bytes) {
            NSData *old = keep && had < d->bytes ? [NSData dataWithBytes:v->state length:had] : nil;
            viewReserve(v, d->bytes);
            d->init(v->state);
            memcpy(v->state, old.bytes, old.length);
        }
        v->deck = deck;
        resources[which] = [ViewResources new];
        resources[which].directory = d->dir;
        resources[which].models = d->models;
        resources[which].viewID = which;
    }
}

// Copies the live state into a preview, or clears the preview when the decks do not match.
void sg_view_copy(uint32_t to, uint32_t from, uint32_t same) {
    View *a = &views[to], *b = &views[from];
    if (a->deck < 0 || b->deck < 0) return;
    uint64_t n = decks[b->deck].bytes;
    decks[a->deck].init(a->state);
    if (same && n <= decks[a->deck].bytes) memcpy(a->state, b->state, n);
    a->in.t = b->in.t;
}

void sg_view_send(uint32_t which, uint32_t go, uint32_t hits, uint32_t letter_hits) {
    views[which].in.go = go;
    views[which].in.hits |= hits;
    views[which].in.letter_hits |= letter_hits;
}

// Steps a view without a window. Used for previews and image export.
int32_t sg_view_step(uint32_t which, float dt, float aspect, uint32_t keys, uint32_t letters) {
    @autoreleasepool {
        View *v = &views[which];
        StageInput *in = &v->in;
        in->dt = dt;
        in->t += dt;
        in->h = CANVAS_H;
        in->w = CANVAS_H * aspect;
        in->hits |= keys & ~in->keys;
        in->letter_hits |= letters & ~in->letters;
        in->keys = keys;
        in->letters = letters;
        bool ok = viewRun(which);
        clearEdges(in);
        return ok;
    }
}

void sg_view_click(uint32_t which, float x, float y) {
    StageInput *in = &views[which].in;
    in->px = x;
    in->py = y;
    in->pressed |= 1;
    in->released |= 1;
}
int32_t sg_view_control(uint32_t which, uint32_t id, float value) {
    View *v = &views[which];
    if (!stage_control_ready(v->words, v->out, id)) return 0;
    control(&v->in, id, value);
    return 1;
}

// Preview decks can animate, but many emit the exact same still for a
// whole slide. Compare both streams, including labels and asset names.
@interface PreviewFrame : NSObject
@property(nonatomic) NSData *words, *text;
@property(nonatomic, weak) ViewResources *resources;
@end
@implementation PreviewFrame
@end

static bool samePreview(uint32_t which, Commands c, ViewResources *res) {
    static PreviewFrame *previous[VIEW_COUNT];
    PreviewFrame *p = previous[which];
    size_t bytes = c.count * sizeof(float);
    // Skip caching unusually large streams such as first-frame geometry.
    if (bytes + c.textCount > (1 << 20)) {
        previous[which] = nil;
        return false;
    }
    if (p.resources == res && matchesBytes(p.words, c.words, bytes) && matchesBytes(p.text, c.text, c.textCount)) return true;
    if (!p) p = previous[which] = [PreviewFrame new];
    p.resources = res;
    p.words = [NSData dataWithBytes:c.words length:bytes];
    p.text = [NSData dataWithBytes:c.text length:c.textCount];
    return false;
}

// Draws a view's last frame into the texture that OP_VIEW shows.
void sg_view_render(uint32_t which, uint32_t height) {
    @autoreleasepool {
        Commands c = commandsOf(which);
        if (c.count == 0) return;
        NSUInteger w = lroundf(height * views[which].in.w / CANVAS_H);
        ViewResources *res = resources[which];
        BOOL mirror = which == VIEW_LIVE && stagePane;
        if (mirror && !views[which].rendered) return;
        id<MTLTexture> old = renderer.views[@(which)];
        if ((which == VIEW_NEXT || which == VIEW_PROPOSAL) && samePreview(which, c, res) &&
            old.width == w && old.height == height) return;
        id<MTLTexture> t = [renderer target:old width:w height:height];
        renderer.views[@(which)] = t;
        id<MTLCommandBuffer> cb = [renderer.queue commandBuffer];
        renderer.dark = which == VIEW_UI || (mirror && stagePane.dark);
        if (mirror) [renderer mirror:c resources:res target:t buffer:cb];
        else [renderer draw:c resources:res base:t overlay:nil buffer:cb usedOverlay:NULL];
        [cb commit];
        uiDirty = true;
    }
}

int32_t sg_view_png(uint32_t which, uint32_t height, const uint8_t *path, size_t n) {
    @autoreleasepool {
        // Reuse the command buffer for all samples without stepping physics.
        int frames = hasScene(commandsOf(which)) ? 24 : 1;
        const char *samples = getenv("STAGE_SHOT_SAMPLES");
        if (samples) frames = MAX(1, MIN(frames, atoi(samples)));
        double start = getenv("STAGE_SHOT_TIMING") ? CACurrentMediaTime() : 0;
        for (int i = 0; i < frames; i++) sg_view_render(which, height);
        id<MTLTexture> t = renderer.views[@(which)];
        if (!t) return 0;
        Commands c = commandsOf(which);
        NSArray<NSValue *> *bare = StageBare(&c, views[which].in.w);
        if (bare.count && which != VIEW_UI) {
            // Judge the picture as the audience window does, then lay the stand-ins over it again.
            __block double bright = 1;
            id<MTLCommandBuffer> look = [renderer.queue commandBuffer];
            [renderer brightness:c under:bare resources:resources[which] buffer:look then:^(double b) { bright = b; }];
            [look commit];
            [look waitUntilCompleted];
            if (bright < kDim) {
                renderer.dark = YES;
                id<MTLCommandBuffer> again = [renderer.queue commandBuffer];
                [renderer mirror:c resources:resources[which] target:t buffer:again];
                [again commit];
            }
        }
        NSUInteger row = t.width * 4;
        id<MTLBuffer> buf = [renderer.device newBufferWithLength:row * t.height options:0];
        id<MTLCommandBuffer> cb = [renderer.queue commandBuffer];
        id<MTLBlitCommandEncoder> b = [cb blitCommandEncoder];
        [b copyFromTexture:t sourceSlice:0 sourceLevel:0 sourceOrigin:MTLOriginMake(0, 0, 0) sourceSize:MTLSizeMake(t.width, t.height, 1)
                  toBuffer:buf destinationOffset:0 destinationBytesPerRow:row destinationBytesPerImage:row * t.height];
        [b endEncoding];
        [cb commit];
        [cb waitUntilCompleted];
        if (start) fprintf(stderr, "stage: %d render samples including readback in %.2f ms\n",
                           frames, (CACurrentMediaTime()-start)*1000);
        if (cb.error) fprintf(stderr, "stage: gpu: %s\n", cb.error.localizedDescription.UTF8String);
        CGColorSpaceRef srgb = CGColorSpaceCreateWithName(kCGColorSpaceSRGB);
        CGContextRef ctx = CGBitmapContextCreate(buf.contents, t.width, t.height, 8, row, srgb,
                                                 kCGImageAlphaNoneSkipFirst | kCGBitmapByteOrder32Little);
        CGImageRef img = CGBitmapContextCreateImage(ctx);
        NSBitmapImageRep *rep = [[NSBitmapImageRep alloc] initWithCGImage:img];
        NSData *png = [rep representationUsingType:NSBitmapImageFileTypePNG properties:@{}];
        CGImageRelease(img);
        CGContextRelease(ctx);
        CGColorSpaceRelease(srgb);
        return [png writeToFile:str(path, n) atomically:YES];
    }
}

// Copies what the deck last said about itself: numbers, then title, notes, next title and key.
size_t sg_view_meta(uint32_t which, float *nums, size_t nn, uint8_t *out, size_t cap) {
    View *v = &views[which];
    for (size_t i = 0; i + 1 < v->out.words; i += 2 + (size_t)v->words[i + 1]) {
        if ((int)v->words[i] != OP_META) continue;
        const float *a = v->words + i + 2;
        size_t at = 0;
        for (size_t k = 0; k < nn && k < 3; k++) nums[k] = a[k];
        for (int k = 0; k < 4; k++) {
            size_t len = (size_t)a[4 + k * 2];
            if (at + len > cap) len = 0;
            memcpy(out + at, v->text + (size_t)a[3 + k * 2], len);
            at += len;
            if (3 + (size_t)k < nn) nums[3 + k] = len;
        }
        return at;
    }
    return 0;
}

// Tells the running deck, and the preview of what comes next, how a slide being made is getting on.
void sg_draft(uint32_t on, uint32_t after, uint32_t done, float progress, float left, const uint8_t *text, size_t n) {
    StageDraft d = {.on = on, .after = after, .done = done, .progress = progress, .left = left};
    size_t fit = MIN(n, sizeof d.text);
    while (fit > 0 && fit < n && (text[fit] & 0xC0) == 0x80) fit--; // never half a character
    memcpy(d.text, text, fit);
    d.bytes = (uint32_t)fit;
    views[VIEW_LIVE].in.draft = views[VIEW_NEXT].in.draft = d;
}

int32_t sg_view_failed(uint32_t which) { return views[which].failed; }

// The presenter window is drawn by the app itself: it reads this input and hands back commands.
uint32_t sg_ui_visible(void) {
    return (uiPane.window.occlusionState & NSWindowOcclusionStateVisible) != 0;
}

void sg_ui_input(StageInput *in) {
    View *v = &views[VIEW_UI];
    // One clock for both windows, however often a frame asks.
    v->in.t = views[VIEW_LIVE].in.t;
    prepareInput(VIEW_UI, 0);
    v->in.dt = views[VIEW_LIVE].in.dt;
    knownMeshes(VIEW_UI);
    *in = v->in;
}
int32_t sg_ui_commit(const float *words, size_t n, const uint8_t *text, size_t tn, uint32_t height) {
    @autoreleasepool {
        View *v = &views[VIEW_UI];
        if (n > WORDS || tn > TEXT) return 0;
        // OP_VIEW's pixels can change without its command changing. Native
        // fades also need more draws after a button appears or disappears.
        if (!height && v->rendered && !uiDirty && !uiPane.fading && n == v->out.words && tn == v->out.text &&
            (!n || !memcmp(v->words, words, n * sizeof(float))) && (!tn || !memcmp(v->text, text, tn))) {
            clearEdges(&v->in);
            return 0;
        }
        v->rendered = false;
        memcpy(v->words, words, n * sizeof(float));
        memcpy(v->text, text, tn);
        v->out = (StageOut){(uint32_t)n, (uint32_t)tn};
        int fresh = answerMeasures(&v->in, v->words, n, v->text, tn);
        if (fresh) return fresh;
        if (height) {
            v->in.w = 1728;
            sg_view_render(VIEW_UI, height);
        } else if (sg_ui_visible()) {
            [uiPane render];
            uiDirty = false;
        }
        clearEdges(&v->in);
        return 0;
    }
}
uint32_t sg_ui_keys(uint32_t pending) {
    uint32_t hits = uiHits;
    uiHits = 0;
    pendingProposal = pending;
    return hits;
}
uint32_t sg_ui_focused(void) { return uiPane.window.isKeyWindow; }

#pragma mark Background commands

static NSTask *jobs[64];
static NSString *jobLogs[64];

// Starts a command (arguments separated by newlines) and returns its slot. Output is collected in a file.
int32_t sg_job_start(const uint8_t *argv, size_t n, const uint8_t *cwd, size_t cn, const uint8_t *log, size_t ln) {
    @autoreleasepool {
        for (int i = 0; i < 64; i++) {
            if (jobs[i]) continue;
            NSArray<NSString *> *parts = [str(argv, n) componentsSeparatedByString:@"\n"];
            NSTask *t = [NSTask new];
            t.executableURL = [NSURL fileURLWithPath:@"/usr/bin/env"];
            t.arguments = parts;
            t.currentDirectoryURL = [NSURL fileURLWithPath:str(cwd, cn)];
            NSString *file = str(log, ln);
            [NSFileManager.defaultManager createFileAtPath:file contents:nil attributes:nil];
            NSFileHandle *h = [NSFileHandle fileHandleForWritingAtPath:file];
            t.standardOutput = h;
            t.standardError = h;
            t.standardInput = NSFileHandle.fileHandleWithNullDevice;
            NSError *err = nil;
            if (![t launchAndReturnError:&err]) {
                fprintf(stderr, "stage: %s\n", err.localizedDescription.UTF8String);
                return -1;
            }
            jobs[i] = t;
            jobLogs[i] = file;
            return i;
        }
        return -1;
    }
}
// -1 while running, otherwise the exit status; the slot is free again afterwards.
int32_t sg_job_poll(int32_t i) {
    if (i < 0 || i >= 64 || !jobs[i]) return 255;
    if (jobs[i].isRunning) return -1;
    int32_t code = jobs[i].terminationStatus;
    jobs[i] = nil;
    return code;
}
int32_t sg_job_wait(int32_t i) {
    if (i < 0 || i >= 64 || !jobs[i]) return 255;
    [jobs[i] waitUntilExit];
    return sg_job_poll(i);
}
uint32_t sg_window_id(uint32_t which) { return (uint32_t)(which == VIEW_UI ? uiPane : stagePane).window.windowNumber; }
