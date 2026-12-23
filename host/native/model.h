#pragma once
#import <Metal/Metal.h>
#import <simd/simd.h>

// A shape on the GPU.
@interface Mesh : NSObject {
  @public
    id<MTLBuffer> verts, index;
    NSUInteger count;
    uint64_t bevyID; // unique across asset reloads, even if an address gets reused
    simd_float4 bounds; // middle and radius of a ball around it
    // Only shapes from model files have what follows.
    id<MTLBuffer> skin; // texture coordinates and colour of each corner
    id<MTLTexture> tex;
    simd_float4 color; // linear
    float rough, metal, glow, coat;
    simd_float4x4 rest; // where the part it belongs to stands in the file
}
- (void)measure:(const float *)verts count:(NSUInteger)n;
@end

// Reads a .glb file: its shapes, by the name of the outermost object each belongs to. On failure, says why.
NSDictionary<NSString *, NSArray<Mesh *> *> *StageLoadModel(NSString *path, id<MTLDevice> device, id<MTLCommandQueue> queue, NSString **why);
