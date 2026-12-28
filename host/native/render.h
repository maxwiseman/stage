#pragma once
#import <AppKit/AppKit.h>
#import <Metal/Metal.h>
#import "stage.h"

// Actual target used for a live scene, separate from scene detail.
typedef struct {
    uint32_t width, height, quality;
    float scale, time;
    BOOL automatic, held;
} SceneFrame;

// GPU resources and caches belonging to one deck instance.
@interface ViewResources : NSObject
@property(nonatomic) NSString *directory, *models;
@property(nonatomic) NSMutableDictionary<NSNumber *, id> *meshes;
@property(nonatomic) NSMutableDictionary<NSNumber *, id<MTLTexture>> *layers;
@property(nonatomic) NSMutableDictionary<NSNumber *, id<MTLTexture>> *panels;
// Top-level scene outputs in the last window draw, keyed by command offset.
@property(nonatomic) NSMutableDictionary<NSNumber *, id<MTLTexture>> *scenes;
@property(nonatomic) NSUInteger nextTarget;
@property(nonatomic) uint32_t viewID;
@property(nonatomic) BOOL live;
@property(nonatomic) SceneFrame sceneFrame;
@end

typedef struct {
    const float *words;
    size_t count;
    const uint8_t *text;
    size_t textCount;
    const float *canvas;
} Commands;

// Gfx.new writes this optional header before all drawing commands.
static inline float renderCost(Commands c) {
    if (c.count >= 3 && c.words[0] == OP_RENDER_COST && c.words[1] == 1 &&
        c.words[2] >= .5f && c.words[2] <= 4) return c.words[2];
    return 1;
}

// A copy of the commands inside one glass panel.
@interface GlassGhost : NSObject {
  @public
    NSData *words, *text, *canvas;
    float alpha;
}
@end

@interface Renderer : NSObject
// Live audience views only. nil follows each scene's setting, -1 forces Auto.
@property(nonatomic, copy) NSNumber *qualityOverride;
@property(nonatomic, readonly) id<MTLDevice> device;
@property(nonatomic, readonly) id<MTLCommandQueue> queue;
// Textures that OP_VIEW can show: other decks' most recent frames.
@property(nonatomic) NSMutableDictionary<NSNumber *, id<MTLTexture>> *views;
// How visible each glass panel is right now, by id, for what is drawn on it. Panels not listed are fully there.
@property(nonatomic) NSDictionary<NSNumber *, NSNumber *> *glassAlpha;
// Panels the deck no longer draws but which are still fading out: the commands of their last frame.
@property(nonatomic) NSArray<GlassGhost *> *ghosts;
// Whether stand-ins for controls straight on the picture are the dark kind. Those on a panel follow the panel.
@property(nonatomic) BOOL dark;
- (void)beginFrame;
- (void)sampleSceneLoad:(float)load;
// Draws `cmds` into `base`. With `overlay`, content placed on native glass goes there instead;
// without it, glass and native controls are drawn as flat stand-ins so previews stay complete.
- (void)draw:(Commands)cmds resources:(ViewResources *)res base:(id<MTLTexture>)base overlay:(id<MTLTexture>)overlay
     buffer:(id<MTLCommandBuffer>)cb usedOverlay:(BOOL *)used;
// Recompose the live frame with stand-ins for native views. No new 3D passes.
- (void)mirror:(Commands)cmds resources:(ViewResources *)res target:(id<MTLTexture>)target buffer:(id<MTLCommandBuffer>)cb;
// How bright the frame last drawn is under `places`, 0 to 1, leaving out its words, panels and controls. No new 3D
// passes. `then` runs on a Metal thread once the buffer is done.
- (void)brightness:(Commands)cmds under:(NSArray<NSValue *> *)places resources:(ViewResources *)res buffer:(id<MTLCommandBuffer>)cb
              then:(void (^)(double))then;
- (id<MTLTexture>)target:(id<MTLTexture>)old width:(NSUInteger)w height:(NSUInteger)h;
// Measures the text of an OP_MEASURE command, in canvas units.
- (CGSize)measure:(const float *)args text:(const uint8_t *)text length:(size_t)n;
@end

NSString *StageString(const Commands *c, float off, float len);
// Follow the canvas plan to the panel owning this control, or NULL for a bare control.
const float *StagePanel(const Commands *c, const float *control);
// Where the controls are that sit straight on the picture, as fractions of a canvas `width` units wide.
NSArray<NSValue *> *StageBare(const Commands *c, float width);
// Bare controls are the dark kind on a picture dimmer than this.
static const double kDim = 0.44;
