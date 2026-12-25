// Translate the same shade() subset as web/shader.js. EGL can run surfaceless on Mesa.
#include "render.h"
#include <epoxy/egl.h>
#include <epoxy/gl.h>
#include <stdio.h>
#include <string.h>

static EGLDisplay display;
static EGLSurface surface;
static EGLContext context;
static GHashTable *programs;
static GLuint textures[3], framebuffer;

static void free_program(gpointer value) { glDeleteProgram(GPOINTER_TO_UINT(value)); }
static bool start(void) {
    PFNEGLGETPLATFORMDISPLAYEXTPROC platform = (void *)eglGetProcAddress("eglGetPlatformDisplayEXT");
    if (platform) display = platform(EGL_PLATFORM_SURFACELESS_MESA, EGL_DEFAULT_DISPLAY, NULL);
    if (!display || !eglInitialize(display, NULL, NULL)) {
        display = eglGetDisplay(EGL_DEFAULT_DISPLAY);
        if (!eglInitialize(display, NULL, NULL)) return false;
    }
    EGLConfig config;
    EGLint count;
    const EGLint caps[] = {EGL_SURFACE_TYPE,EGL_PBUFFER_BIT,EGL_RENDERABLE_TYPE,EGL_OPENGL_ES3_BIT,EGL_NONE};
    if (!eglBindAPI(EGL_OPENGL_ES_API) || !eglChooseConfig(display,caps,&config,1,&count) || !count) return false;
    context = eglCreateContext(display, config, EGL_NO_CONTEXT, (EGLint[]){EGL_CONTEXT_CLIENT_VERSION,3,EGL_NONE});
    surface = eglCreatePbufferSurface(display, config, (EGLint[]){EGL_WIDTH,1,EGL_HEIGHT,1,EGL_NONE});
    if (!context || !surface || !eglMakeCurrent(display,surface,surface,context)) return false;
    glGenTextures(3, textures);
    glGenFramebuffers(1, &framebuffer);
    programs = g_hash_table_new_full(g_str_hash, g_str_equal, g_free, free_program);
    return true;
}

static void replace(char **text, const char *pattern, const char *with) {
    g_autoptr(GRegex) re = g_regex_new(pattern, 0, 0, NULL);
    char *edited = g_regex_replace(re, *text, -1, 0, with, 0, NULL);
    g_free(*text);
    *text = edited;
}

static GLuint compile_program(const char *source) {
    g_autofree char *body = g_strdup(source);
    replace(&body, "\\bstatic\\s+", "");
    replace(&body, "\\bfloat([234])\\b", "vec\\1");
    replace(&body, ",\\s*constant Frame\\s*&f,\\s*texture2d<float> a,\\s*texture2d<float> b", "");
    replace(&body, "\\b([ab])\\.sample\\(smp,\\s*", "texture(\\1,");
    replace(&body, "\\batan2\\b", "atan");
    replace(&body, "\\bM_PI_F\\b", "3.14159265");
    replace(&body, "\\b(in|pass|active|filter|sample|input|output)\\b", "stage_\\1");
    // Preserve subscripts, decimal fractions and the counters of integer loops.
    g_auto(GStrv) lines = g_strsplit(body, "\n", -1);
    for (char **p = lines; *p; p++)
        if (!strstr(*p, "for (int")) replace(p, "(?<![.\\[])\\b([0-9]+)\\b(?![.\\]])", "\\1.0");
    g_autofree char *math = g_strjoinv("\n", lines);
    // Readback returns the bottom row first. Use that as the origin of the Stage canvas.
    const char *vertex = "#version 300 es\nout vec2 st;\nvoid main(){"
        "st=vec2((gl_VertexID<<1)&2,gl_VertexID&2); gl_Position=vec4(st*2.-1.,0.,1.);}";
    g_autofree char *fragment = g_strconcat(
        "#version 300 es\nprecision highp float;\n"
        "struct Frame {vec2 size; float scale; float time; float p[16];};\n"
        "uniform Frame f; uniform sampler2D a,b; in vec2 st; out vec4 result;\n"
        "float saturate(float x){return clamp(x,0.,1.);}\n", math,
        "\nvoid main(){result=shade(st,st*f.size).bgra;}", NULL);
    GLuint program = glCreateProgram();
    GLint ok;
    char message[4096];
    for (int i = 0; i < 2; i++) {
        GLuint shader = glCreateShader(i ? GL_FRAGMENT_SHADER : GL_VERTEX_SHADER);
        const char *src = i ? fragment : vertex;
        glShaderSource(shader, 1, &src, NULL);
        glCompileShader(shader);
        glGetShaderiv(shader, GL_COMPILE_STATUS, &ok);
        if (!ok) glGetShaderInfoLog(shader, sizeof message, NULL, message);
        else glAttachShader(program, shader);
        glDeleteShader(shader);
        if (!ok) break;
    }
    if (ok) {
        glLinkProgram(program);
        glGetProgramiv(program, GL_LINK_STATUS, &ok);
        if (!ok) glGetProgramInfoLog(program, sizeof message, NULL, message);
    }
    if (!ok) {
        fprintf(stderr, "stage: slide shader did not compile: %s\n", message);
        glDeleteProgram(program);
        return 0;
    }
    return program;
}

cairo_surface_t *effect(Canvas *c, const float *a) {
    if ((!programs && !start()) || !eglMakeCurrent(display, surface, surface, context)) {
        fprintf(stderr, "stage: g.shader needs OpenGL ES 3 with EGL (Mesa supports headless rendering)\n");
        return NULL;
    }
    g_autofree char *source = words(c, a+8);
    GLuint program = GPOINTER_TO_UINT(g_hash_table_lookup(programs, source));
    if (!program) {
        program = compile_program(source);
        if (!program) return NULL;
        if (g_hash_table_size(programs) >= 32) g_hash_table_remove_all(programs);
        g_hash_table_insert(programs, g_steal_pointer(&source), GUINT_TO_POINTER(program));
    }
    int w = CLAMP(lround(a[6]*c->scale), 1, 8192), h = CLAMP(lround(a[7]*c->scale), 1, 8192);
    glUseProgram(program);
    glUniform2f(glGetUniformLocation(program,"f.size"), a[6], a[7]);
    glUniform1f(glGetUniformLocation(program,"f.scale"), c->scale);
    glUniform1f(glGetUniformLocation(program,"f.time"), a[12]);
    glUniform1fv(glGetUniformLocation(program,"f.p[0]"), 16, a + 13);
    glActiveTexture(GL_TEXTURE2);
    glBindTexture(GL_TEXTURE_2D, textures[2]);
    glTexImage2D(GL_TEXTURE_2D, 0, GL_RGBA8, w,h, 0, GL_RGBA, GL_UNSIGNED_BYTE, NULL);
    glBindFramebuffer(GL_FRAMEBUFFER, framebuffer);
    glFramebufferTexture2D(GL_FRAMEBUFFER,GL_COLOR_ATTACHMENT0,GL_TEXTURE_2D,textures[2],0);
    for (int i = 0; i < 2; i++) {
        int location = glGetUniformLocation(program, i ? "b" : "a");
        if (location < 0) continue;
        glUniform1i(location, i);
        glActiveTexture(GL_TEXTURE0 + i);
        glBindTexture(GL_TEXTURE_2D, textures[i]);
        glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_MIN_FILTER, GL_LINEAR);
        glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_WRAP_S, GL_CLAMP_TO_EDGE);
        glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_WRAP_T, GL_CLAMP_TO_EDGE);
        glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_SWIZZLE_R, GL_BLUE);
        glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_SWIZZLE_B, GL_RED);
        cairo_surface_t *image = layer(c, a[10+i]);
        if (image) cairo_surface_flush(image);
        uint32_t white = 0xffffffff;
        glTexImage2D(GL_TEXTURE_2D,0,GL_RGBA8, image ? cairo_image_surface_get_width(image) : 1,
                     image ? cairo_image_surface_get_height(image) : 1, 0,GL_RGBA,GL_UNSIGNED_BYTE,
                     image ? (void *)cairo_image_surface_get_data(image) : (void *)&white);
    }
    glViewport(0,0,w,h);
    glDrawArrays(GL_TRIANGLES, 0, 3);
    cairo_surface_t *out = cairo_image_surface_create(CAIRO_FORMAT_ARGB32, w, h);
    glReadPixels(0,0,w,h,GL_RGBA,GL_UNSIGNED_BYTE,cairo_image_surface_get_data(out));
    cairo_surface_mark_dirty(out);
    GLenum error = glGetError();
    eglMakeCurrent(display, EGL_NO_SURFACE, EGL_NO_SURFACE, EGL_NO_CONTEXT);
    if (error) {
        fprintf(stderr, "stage: slide shader failed (GL error %x)\n", error);
        cairo_surface_destroy(out);
        return NULL;
    }
    return out;
}
