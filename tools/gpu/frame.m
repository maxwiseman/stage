// Headless renderer for fixed-quality stills and GPU timing, independent of AppKit.
// One space-separated uniform list per line on stdin. Writes raw BGRA8 frames.
#import <Foundation/Foundation.h>
#import <Metal/Metal.h>
#include "gpu.h"
#include <stdio.h>

int main(int argc, char **argv) {
    @autoreleasepool {
        if (argc != 7) {
            fprintf(stderr,"frame SHADER PACK WIDTH HEIGHT OUTPUT.bgra REPEATS < parameters.txt\n");
            return 2;
        }
        NSString *code=[NSString stringWithContentsOfFile:@(argv[1]) encoding:NSUTF8StringEncoding error:nil];
        NSData *pack=[NSData dataWithContentsOfFile:@(argv[2])];
        if (!code || !pack) return 3;
        StageGPU *gpu=stage_gpu_create(code.UTF8String);
        if (!gpu || !stage_gpu_load(gpu,pack.bytes,pack.length)) return 4;
        id<MTLCommandQueue> queue=(__bridge id<MTLCommandQueue>)wgpuQueueGetNativeMetalCommandQueue(stage_gpu_queue(gpu));
        unsigned w=atoi(argv[3]),h=atoi(argv[4]), repeats=MAX(1,atoi(argv[6]));
        if (!w || !h || w>8192 || h>8192 || !queue) return 5;
        id<MTLBuffer> data=[queue.device newBufferWithLength:w*h*4 options:MTLResourceStorageModeShared];
        FILE *out=fopen(argv[5],"wb");
        if (!out) return 6;
        char line[2048];
        while (fgets(line,sizeof line,stdin)) @autoreleasepool {
            float params[62]={};
            int n=0;
            char *s=line;
            for (;;) {
                char *end;
                float x=strtof(s,&end);
                if (s==end || n==62) break;
                params[n++]=x;
                s=end;
            }
            if (!n) continue;
            id<MTLCommandBuffer> start=[queue commandBuffer];
            [start commit];
            WGPUTexture raw=NULL;
            for (unsigned i=0;i<repeats;i++) {
                raw=stage_gpu_render(gpu,0,1,w,h,params,n);
                if (!raw) return 7;
            }
            id<MTLTexture> t=(__bridge id<MTLTexture>)wgpuTextureGetNativeMetalTexture(raw);
            if (!t || queue.device!=t.device) return 8;
            id<MTLCommandBuffer> b=[queue commandBuffer];
            id<MTLBlitCommandEncoder> copy=[b blitCommandEncoder];
            [copy copyFromTexture:t sourceSlice:0 sourceLevel:0 sourceOrigin:MTLOriginMake(0,0,0) sourceSize:MTLSizeMake(w,h,1)
                         toBuffer:data destinationOffset:0 destinationBytesPerRow:w*4 destinationBytesPerImage:w*h*4];
            [copy endEncoding];
            [b commit];
            [b waitUntilCompleted];
            if (b.error) { NSLog(@"%@",b.error); return 9; }
            if (repeats>1) printf("%.2f ms/frame (%u frames, GPU queue)\n",1000*(b.GPUStartTime-start.GPUEndTime)/repeats,repeats);
            if (fwrite(data.contents,1,w*h*4,out)!=w*h*4) return 10;
        }
        fclose(out);
        stage_gpu_free(gpu);
    }
    return 0;
}
