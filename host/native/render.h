#pragma once
#import <AppKit/AppKit.h>
#import <Metal/Metal.h>
#import "stage.h"

// GPU resources and caches belonging to one deck instance.
@interface ViewResources : NSObject
@property(nonatomic) NSString *directory;
@property(nonatomic) NSMutableDictionary<NSNumber *, id> *meshes;
@property(nonatomic) NSMutableDictionary<NSNumber *, id<MTLTexture>> *layers;
@property(nonatomic) NSMutableDictionary<NSNumber *, id<MTLTexture>> *panels;
// Top-level scene outputs in the last window draw, keyed by command offset.
@property(nonatomic) NSMutableDictionary<NSNumber *, id<MTLTexture>> *scenes;
@property(nonatomic) NSUInteger nextTarget;
@property(nonatomic) uint32_t viewID;
@property(nonatomic) BOOL live;
@end

typedef struct {
    const float *words;
    size_t count;
    const uint8_t *text;
    size_t textCount;
} Commands;

// A copy of the commands inside one glass panel.
@interface GlassGhost : NSObject {
  @public
    NSData *words, *text;
    float alpha;
}
@end

@interface Renderer : NSObject
@property(nonatomic, readonly) id<MTLDevice> device;
@property(nonatomic, readonly) id<MTLCommandQueue> queue;
// Textures that OP_VIEW can show: other decks' most recent frames.
@property(nonatomic) NSMutableDictionary<NSNumber *, id<MTLTexture>> *views;
// How visible each glass panel is right now, by id, for what is drawn on it. Panels not listed are fully there.
@property(nonatomic) NSDictionary<NSNumber *, NSNumber *> *glassAlpha;
// Panels the deck no longer draws but which are still fading out: the commands of their last frame.
@property(nonatomic) NSArray<GlassGhost *> *ghosts;
// How finely 3D scenes are drawn, as a fraction of the pixels across. Text and controls are always sharp.
@property(nonatomic) float detail;
- (instancetype)initWithEngine:(void *)engine;
- (void)beginFrame;
// Draws `cmds` into `base`. With `overlay`, content placed on native glass goes there instead;
// without it, glass and native controls are drawn as flat stand-ins so previews stay complete.
- (void)draw:(Commands)cmds resources:(ViewResources *)res base:(id<MTLTexture>)base overlay:(id<MTLTexture>)overlay
     buffer:(id<MTLCommandBuffer>)cb usedOverlay:(BOOL *)used;
// Recompose the live frame with stand-ins for native views. No new Bevy passes.
- (void)mirror:(Commands)cmds resources:(ViewResources *)res target:(id<MTLTexture>)target buffer:(id<MTLCommandBuffer>)cb;
- (id<MTLTexture>)target:(id<MTLTexture>)old width:(NSUInteger)w height:(NSUInteger)h;
// Measures the text of an OP_MEASURE command, in canvas units.
- (CGSize)measure:(const float *)args text:(const uint8_t *)text length:(size_t)n;
@end

NSString *StageString(const Commands *c, float off, float len);
