#pragma once
#import <CoreText/CoreText.h>
#import <Foundation/Foundation.h>
#import <simd/simd.h>

// Turns laid-out text into a solid with rounded edges, one em tall and `depth` ems thick.
// `verts` receives position and normal triples, `index` 32-bit triangle corners.
void StageExtrude(CTLineRef line, float em, float depth, int align, NSMutableData *verts, NSMutableData *index);
