// Prove that Stage's compositor can consume a Blood-driven GPU frame on the
// same Metal queue. This readback belongs to the test only.
#import <Foundation/Foundation.h>
#import <Metal/Metal.h>
#include "gpu.h"

int main(int argc, const char **argv) {
    @autoreleasepool {
        if (argc < 3) return 2;
        NSString *code = [NSString stringWithContentsOfFile:@(argv[1]) encoding:NSUTF8StringEncoding error:nil];
        if (!code) return 3;
        StageGPU *gpu = stage_gpu_create(code.UTF8String);
        if (!gpu) return 4;
        id<MTLCommandQueue> queue = (__bridge id<MTLCommandQueue>)wgpuQueueGetNativeMetalCommandQueue(stage_gpu_queue(gpu));
        if (!queue) return 5;
        for (int k=0; k<3; k++) {
            unsigned w = k == 1 ? 320 : 256, h = k == 1 ? 192 : 144;
            float value = k == 1 ? 0.25f : 0.75f;
            WGPUTexture raw = stage_gpu_render(gpu, 0, 0, w,h,&value,1);
            if (!raw) return 6;
            id<MTLTexture> t = (__bridge id<MTLTexture>)wgpuTextureGetNativeMetalTexture(raw);
            if (!t || queue.device != t.device || t.width != w || t.height != h) return 7;
            id<MTLBuffer> pixels = [queue.device newBufferWithLength:w*h*4 options:MTLResourceStorageModeShared];
            id<MTLCommandBuffer> b = [queue commandBuffer];
            id<MTLBlitCommandEncoder> copy = [b blitCommandEncoder];
            [copy copyFromTexture:t sourceSlice:0 sourceLevel:0 sourceOrigin:MTLOriginMake(0,0,0) sourceSize:MTLSizeMake(w,h,1)
                         toBuffer:pixels destinationOffset:0 destinationBytesPerRow:w*4 destinationBytesPerImage:w*h*4];
            [copy endEncoding];
            [b commit];
            [b waitUntilCompleted];
            if (b.error) { NSLog(@"%@", b.error); return 8; }
            const unsigned char *p = pixels.contents;
            const unsigned char *mid = p+4*(w*(h/2)+w/2);
            printf("%s %ux%u BGRA %u %u %u %u\n",queue.device.name.UTF8String,w,h,mid[0],mid[1],mid[2],mid[3]);
            if (labs(mid[0]-lroundf(255*value))>1 || abs(mid[1]-128)>2 || abs(mid[2]-128)>2 || mid[3]!=255 ||
                p[0] || p[1] || p[2] || p[3]!=255) return 9;
            NSData *data = [NSData dataWithBytes:p length:w*h*4];
            if (![data writeToFile:[NSString stringWithFormat:@"%s%d.bgra",argv[2],k] atomically:YES]) return 10;
        }
        stage_gpu_free(gpu);
    }
    return 0;
}
