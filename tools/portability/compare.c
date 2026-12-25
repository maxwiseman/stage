// Replay Inertia's inputs through the native Mac C ABI and compare every command.
#include "inertia-native.h"
#include "engine.h"
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <math.h>
enum { N = 6 << 20, T = 1 << 20 };
static float words[N], expected[N];
static uint8_t text[T], strings[T];
int main(void) {
    inertia_State state={0};
    stage_Input in;
    uint32_t header[3], tested=0, lengths=0, textdiff=0, diffs=0, structural=0;
    size_t values=0, changed=0, bytes=0, commands=0;
    float worst=0;
    static stage_engine_Worlds worlds;
    float poses[32*11];
    uint32_t count=0;
    deck_init(&state);
    while (fread(&in,sizeof in,1,stdin)) {
        if(fread(header,sizeof header,1,stdin)!=1 || header[1]>N || header[2]>T) return 2;
        if(fread(expected,sizeof(float),header[1],stdin)!=header[1] || fread(strings,1,header[2],stdin)!=header[2]) return 2;
        if (count != in.n_body || memcmp(poses,in.bodies,count*11*sizeof(float))) {
            fprintf(stderr,"Different physics poses on call %u\n", tested+1);
            return 7;
        }
        inertia_State saved=state;
        stage_Out o={0};
        deck_frame(&state,&in,words,N,text,T,&o);
        if (!o.words || o.words>N || o.text>T || blood_cdylib_last_trap()) return 3;
        tested++;
        if(o.words!=header[1] || o.text!=header[2]) lengths++;
        else {
            bytes+=o.text;
            if(memcmp(text,strings,o.text)) textdiff++;
            int diff=0;
            for(size_t i=0;i<o.words;){
                if(i+2>o.words) return 4;
                const uint32_t n=(uint32_t)words[i+1];
                if(i+2+n>o.words) return 5;
                if(words[i]!=expected[i] || words[i+1]!=expected[i+1]) structural++;
                commands++;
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
        if(header[0]) state=saved;
        else count=stage_simulate(&worlds,in.dt,words,o.words,poses,32*11);
    }
    printf("%u calls, %zu commands, %zu text bytes, %zu numeric arguments.\n",tested,commands,bytes,values);
    printf("%u length mismatches, %u command header mismatches, %u text mismatches.\n",lengths,structural,textdiff);
    printf("Numeric differences in %u calls, %zu values, max absolute delta %g.\n",diffs,changed,worst);
    return !tested || structural || lengths || textdiff || diffs;
}
