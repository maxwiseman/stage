// Replay a deck's inputs through the native C ABI and compare every command.
#include "deck-native.h"
#include "engine.h"
#include "../../host/native/wire.h"
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <math.h>
_Static_assert(sizeof(stage_Input) == sizeof(StageInput), "deck input mismatch");
_Static_assert(sizeof(stage_Out) == sizeof(StageOut), "deck output mismatch");
enum { N = MAX_WORDS, T = MAX_TEXT };
static float words[N], expected[N], canvas[N], wasm_canvas[N];

// Only the fields produced for this opcode are defined. Unused plan words
// can contain different scratch data, including after a buffer grows.
static size_t fields(unsigned op) {
    switch (op) {
        case OP_RECT: case OP_ARC: return 7;
        case OP_SCENE: return 3;
        case OP_IMAGE: case OP_LAYER: case OP_VIEW: case OP_GLASS: return 2;
        case OP_CLIP: case OP_LAYER_BEGIN: case OP_CONTROL: return 1;
        default: return 0;
    }
}
static uint8_t text[T], strings[T];
int main(void) {
    DeckState state={0};
    stage_Input in;
    StageOut plan;
    uint32_t tested=0, textdiff=0, diffs=0, structural=0;
    size_t values=0, changed=0, bytes=0, commands=0;
    size_t planned=0;
    float worst=0;
    static stage_engine_Worlds worlds;
    float poses[MAX_BODIES*MOTION_WORDS];
    uint32_t count=0;
    deck_init(&state);
    while (fread(&in,sizeof in,1,stdin)) {
        if(fread(&plan,sizeof plan,1,stdin)!=1 || plan.words>N || plan.text>T) return 2;
        if(fread(expected,sizeof(float),plan.words,stdin)!=plan.words || fread(strings,1,plan.text,stdin)!=plan.text) return 2;
        if (in.physics && (count != in.n_body || memcmp(poses,in.bodies,count*MOTION_WORDS*sizeof(float)))) {
            fprintf(stderr,"Different physics poses on call %u\n", tested+1);
            return 7;
        }
        DeckState saved=state;
        stage_Out o={0};
        deck_frame(&state,&in,words,N,text,T,&o);
        if (!o.words || o.words>N || o.text>T || blood_cdylib_last_trap()) return 3;
        tested++;
        if(memcmp(&o,&plan,sizeof plan) || o.physics_start>o.physics_end || o.physics_end>o.words) {
            fprintf(stderr,"Different or invalid frame plan on call %u\n", tested);
            return 8;
        }
        if (!o.retry) {
            if (fread(wasm_canvas,sizeof(float),o.words,stdin)!=o.words) return 2;
            if (!stage_canvas(words,o.words,canvas,o.words) || blood_cdylib_last_trap()) return 10;
        }
        {
            bytes+=o.text;
            if(memcmp(text,strings,o.text)) textdiff++;
            int diff=0;
            for(size_t i=0;i<o.words;){
                if(i+2>o.words) return 4;
                const uint32_t n=(uint32_t)words[i+1];
                if(i+2+n>o.words) return 5;
                if(words[i]!=expected[i] || words[i+1]!=expected[i+1]) structural++;
                commands++;
                if (!o.retry) {
                    size_t width=fields((unsigned)words[i]);
                    for (size_t k=i;k<i+width;k++) {
                        planned++;
                        if (canvas[k] != wasm_canvas[k]) {
                            fprintf(stderr,"Canvas mismatch at call %u, op %g, field %zu: %g vs %g\n",
                                    tested,words[i],k-i,canvas[k],wasm_canvas[k]);
                            return 11;
                        }
                    }
                }
                for(size_t j=i+2;j<i+2+n;j++){
                    values++;
                    if(words[j]!=expected[j]) {
                        if (!isfinite(words[j]) || !isfinite(expected[j])) return 6;
                        changed++;
                        worst=fmaxf(worst,fabsf(words[j]-expected[j]));
                        diff=1;
                    }
                }
                i+=2+n;
            }
            diffs+=diff;
        }
        if(o.retry) state=saved;
        else if(o.simulate) {
            count=stage_simulate(&worlds,in.dt,words+o.physics_start,o.physics_end-o.physics_start,
                                 poses,MAX_BODIES*MOTION_WORDS);
            if (count>MAX_BODIES || blood_cdylib_last_trap()) return 9;
        }
    }
    printf("%u calls, %zu commands, %zu text bytes, %zu numeric arguments.\n",tested,commands,bytes,values);
    printf("%zu canvas plan fields match.\n",planned);
    printf("Frame plans match, %u command header mismatches, %u text mismatches.\n",structural,textdiff);
    printf("Numeric differences in %u calls, %zu values, max absolute delta %g.\n",diffs,changed,worst);
    return !tested || structural || textdiff || diffs;
}
