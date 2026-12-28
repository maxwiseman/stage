// C API shared by the Apple and GTK builds of JavaScriptCore. No WebView,
// DOM or server. Only Stage's fixed adapter is JS. A deck is import-free Wasm.
#include "runtime.h"
#include "engine.h"
#include <JavaScriptCore/JavaScript.h>
#include <math.h>

struct StageModule {
    JSGlobalContextRef ctx;
    JSObjectRef step, buffer;
    size_t bytes;
    uint8_t initial[];
};

// JavaScriptCore cannot expose WebAssembly.Memory directly. Use one ordinary
// buffer per module. Views keep separate state and can share all scratch space.
// Read back typed arrays after every call (Wasm memory can grow).
static const char adapter[] =
    "(function(code, input, output, words, text, limit, wordCount, byteCount) {"
    "  const e = new WebAssembly.Instance(new WebAssembly.Module(code), {}).exports;"
    "  e.__wasm_call_ctors?.();"
    "  const size = Number(e.deck_size());"
    "  if (!Number.isSafeInteger(size) || size <= 0 || size > limit) throw Error('Invalid state size');"
    "  if (typeof e.deck_frame !== 'function') throw Error('Missing deck_frame');"
    "  const alloc = n => { const p = e.blood_alloc(n,16) >>> 0; if (!p) throw Error('Allocation failed'); return p; };"
    "  const s=alloc(size), i=alloc(input), w=alloc(words*4), t=alloc(text), o=alloc(output);"
    "  const data = new Uint8Array(size + output + words*4 + text);"
    "  const view = (start,n) => new Uint8Array(e.memory.buffer,start,n);"
    "  e.deck_init(s);"
    "  data.set(view(s,size));"
    "  return {size, buffer:data.buffer, step:()=>{"
    "    view(s,size).set(data.subarray(0,size));"
    "    view(i,input).set(data.subarray(size,size+input));"
    "    view(o,output).fill(0);"
    "    e.deck_frame(s,i,w,words,t,text,o);"
    "    const plan=new Uint32Array(e.memory.buffer,o,output/4);"
    "    const nw=plan[wordCount],nt=plan[byteCount];"
    "    if (!nw || nw>words || nt>text) throw Error('Invalid frame size');"
    "    data.set(view(s,size)); data.set(view(o,output),size);"
    "    data.set(view(w,nw*4),size+output); data.set(view(t,nt),size+output+nw*4);"
    "  }};"
    "})";

static void explain(JSContextRef ctx, JSValueRef error) {
    if (!error) return;
    JSStringRef message = JSValueToStringCopy(ctx, error, NULL);
    if (!message) return;
    char s[1024];
    JSStringGetUTF8CString(message, s, sizeof s);
    fprintf(stderr, "stage: WebAssembly: %s\n", s);
    JSStringRelease(message);
}

static JSValueRef field(JSContextRef ctx, JSObjectRef obj, const char *key) {
    JSStringRef name = JSStringCreateWithUTF8CString(key);
    JSValueRef result = JSObjectGetProperty(ctx, obj, name, NULL);
    JSStringRelease(name);
    return result;
}

static void release(void *data, void *context) { (void)context; free(data); }

static StageModule *open_module(const char *path) {
    FILE *file = fopen(path,"rb");
    if (!file) return NULL;
    long length = fseek(file,0,SEEK_END) ? -1 : ftell(file);
    rewind(file);
    void *code = length >= 8 ? malloc(length) : NULL;
    bool valid = code && fread(code,1,length,file) == (size_t)length && !memcmp(code,"\0asm",4);
    fclose(file);
    if (!valid) { free(code); return NULL; }

    JSGlobalContextRef ctx = JSGlobalContextCreate(NULL);
    JSValueRef error = NULL;
    JSObjectRef source = JSObjectMakeArrayBufferWithBytesNoCopy(ctx,code,length,release,NULL,&error);
    if (error || !source) goto failed;
    JSStringRef script = JSStringCreateWithUTF8CString(adapter);
    JSValueRef fn = JSEvaluateScript(ctx,script,NULL,NULL,1,&error);
    JSStringRelease(script);
    if (error || !fn) goto failed;
    JSValueRef args[] = {source,JSValueMakeNumber(ctx,sizeof(StageInput)),JSValueMakeNumber(ctx,sizeof(StageOut)),
                         JSValueMakeNumber(ctx,MAX_WORDS),JSValueMakeNumber(ctx,MAX_TEXT),JSValueMakeNumber(ctx,MAX_STATE),
                         JSValueMakeNumber(ctx,offsetof(StageOut,words)/4),JSValueMakeNumber(ctx,offsetof(StageOut,text)/4)};
    JSValueRef value = JSObjectCallAsFunction(ctx,JSValueToObject(ctx,fn,NULL),NULL,sizeof args/sizeof *args,args,&error);
    if (error || !value) goto failed;
    JSObjectRef deck = JSValueToObject(ctx,value,NULL);
    size_t bytes = JSValueToNumber(ctx,field(ctx,deck,"size"),NULL);
    JSObjectRef step = JSValueToObject(ctx,field(ctx,deck,"step"),NULL);
    JSObjectRef buffer = JSValueToObject(ctx,field(ctx,deck,"buffer"),NULL);
    StageModule *mod = malloc(sizeof *mod + bytes);
    if (!mod) goto failed;
    JSValueProtect(ctx,step);
    JSValueProtect(ctx,buffer);
    *mod = (StageModule){ctx,step,buffer,bytes};
    void *data = JSObjectGetArrayBufferBytesPtr(ctx,buffer,&error);
    if (!data) {
        JSValueUnprotect(ctx,buffer);
        JSValueUnprotect(ctx,step);
        free(mod);
        goto failed;
    }
    memcpy(mod->initial,data,bytes);
    return mod;
failed:
    explain(ctx,error);
    JSGlobalContextRelease(ctx);
    return NULL;
}

static void close_module(StageModule *mod) {
    if (!mod) return;
    JSValueUnprotect(mod->ctx,mod->step);
    JSValueUnprotect(mod->ctx,mod->buffer);
    JSGlobalContextRelease(mod->ctx);
    free(mod);
}

static size_t size_of(StageModule *mod) { return mod->bytes; }
static void init(StageModule *mod, void *state) { memcpy(state,mod->initial,mod->bytes); }
static const char *trap(void) {
    if (!blood_cdylib_last_trap()) return NULL;
    const char *why = blood_last_trap_msg();
    return why ? why : "native engine failure";
}

static bool pass(StageModule *mod, void *state, StageInput *in, float *words, uint8_t *text,
                 StageOut *out, void *worlds, float *canvas) {
    *out = (StageOut){0};
    if (in->attempt >= LAYOUT_PASSES) return false;
    JSContextRef ctx = mod->ctx;
    uint8_t *bytes = JSObjectGetArrayBufferBytesPtr(ctx,mod->buffer,NULL);
    if (!bytes) return false;
    memcpy(bytes,state,mod->bytes);
    memcpy(bytes+mod->bytes,in,sizeof *in);
    JSValueRef error = NULL;
    JSObjectCallAsFunction(ctx,mod->step,NULL,0,NULL,&error);
    if (error) { explain(ctx,error); return false; }
    // The pointer is valid only until the next call into JavaScriptCore.
    bytes = JSObjectGetArrayBufferBytesPtr(ctx,mod->buffer,NULL);
    if (!bytes) return false;
    StageOut plan;
    memcpy(&plan,bytes+mod->bytes,sizeof plan);
    if (!plan.words || plan.words > MAX_WORDS || plan.text > MAX_TEXT ||
        plan.physics_start > plan.physics_end || plan.physics_end > plan.words) return false;
    const uint8_t *commands = bytes+mod->bytes+sizeof plan;
    memcpy(words,commands,plan.words*sizeof *words);
    // Use one validator for rehearsal, layout and playback. A zero-length
    // destination validates without doing geometry work.
    float unused;
    bool paint = canvas && !plan.retry;
    uint32_t valid = stage_canvas(words,plan.words,paint ? canvas : &unused,paint ? plan.words : 0);
    if (trap() || !valid) return false;
    memcpy(text,commands+plan.words*sizeof *words,plan.text);
    if (plan.retry) {
        if (++in->attempt >= LAYOUT_PASSES) return false;
    } else {
        if (in->physics && !in->mode && plan.simulate) {
            in->n_body = stage_simulate(worlds,in->dt,words+plan.physics_start,
                plan.physics_end-plan.physics_start,(float *)in->bodies,MAX_BODIES*MOTION_WORDS);
            if (trap() || in->n_body > MAX_BODIES) return false;
        }
        memcpy(state,bytes,mod->bytes);
    }
    *out = plan;
    return true;
}

const StageRuntime *stage_runtime_api(void) {
    static const StageRuntime api = {open_module, close_module, size_of, init, pass,
                                     sizeof(stage_engine_Worlds), stage_plan, trap, stage_canvas};
    return &api;
}
