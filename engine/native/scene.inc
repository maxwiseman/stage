// Dynamic resources for the indexed passes in engine/scene.blood.
// Included in the device adapter to share its queue, encoder and pipelines.
enum { HEADER = 208, ROW = 48, PART = 48, BUCKETS = 521, FIRST = 48, FLAT = 1<<24 };
// Row flags in engine/scene.blood. A mapped image uses bits 5 and 6 of its
// sampler flags for linear data and a mip chain.
enum { NO_CAST = 1, BARE = 8, MASKED = 64, HILL = 128, OUT_WIDE = 256, OUT_NEAR = 512, OUT_FAR = 1024,
       SKY_SKIP = 8192, LINEAR = 32, MIPS = 64 };
typedef struct Geometry {
    int32_t key;
    WGPUBuffer vertices, indices;
    uint32_t count;
    WGPUBindGroup sets[PASSES-FIRST];
    int32_t texture;
    uint64_t last_label_use;
    struct Geometry *next;
} Geometry;
typedef struct MapImage {
    int32_t key;
    Image image;
    WGPUSampler sampler;
    struct MapImage *next;
} MapImage;
// Base color, normal and occlusion-roughness-metal maps used together.
typedef struct { int32_t image[3]; } MapSet;
struct StageScene {
    StageGPU *gpu;
    Geometry *meshes[BUCKETS];
    MapImage *maps;
    MapSet *skins;
    size_t skin_count;
    bool physical;
    float *parts, *data;
    size_t length, capacity, used;
    uint64_t draw, revision;
    float *previous[VIEWS];
    size_t allocated[VIEWS];
};

static Geometry *find_mesh(StageScene *s, int32_t key) {
    for (Geometry *m = s->meshes[(uint32_t)key % BUCKETS]; m; m=m->next)
        if (m->key==key) return m;
    return NULL;
}
static void forget_sets(Geometry *m) {
    for (unsigned j=0;j<PASSES-FIRST;j++) if (m->sets[j]) {
        wgpuBindGroupRelease(m->sets[j]);
        m->sets[j]=NULL;
    }
}
static void free_geometry(Geometry *m) {
    forget_sets(m);
    if (m->vertices) wgpuBufferRelease(m->vertices);
    if (m->indices) wgpuBufferRelease(m->indices);
    free(m);
}

// Solid text can change every frame. Hosts resubmit its geometry on use,
// unlike meshes advertised as resident to the SDK.
static void keep_labels(StageScene *s, const float *glyphs, size_t n) {
    s->draw++;
    for (size_t i=0; i<n; i++) {
        Geometry *m=glyphs[i] ? find_mesh(s,glyphs[i]) : NULL;
        if (m) m->last_label_use=s->draw;
    }
    if (s->draw%64) return;
    for (unsigned i=0;i<BUCKETS;i++) {
        Geometry **link=&s->meshes[i];
        while (*link) {
            Geometry *m=*link;
            if (m->last_label_use && s->draw-m->last_label_use>=64) {
                *link=m->next;
                free_geometry(m);
            } else link=&m->next;
        }
    }
}

void stage_scene_free(StageScene *s) {
    if (!s) return;
    for (unsigned i=0;i<BUCKETS;i++) while (s->meshes[i]) {
        Geometry *m=s->meshes[i];
        s->meshes[i]=m->next;
        free_geometry(m);
    }
    while (s->maps) {
        MapImage *t=s->maps;
        s->maps=t->next;
        drop_image(&t->image);
        if (t->sampler) wgpuSamplerRelease(t->sampler);
        free(t);
    }
    for (unsigned i=0;i<VIEWS;i++) free(s->previous[i]);
    free(s->skins);
    free(s->data);
    free(s->parts);
    free(s);
}

static WGPUBuffer scene_buffer(StageGPU *g, WGPUBufferUsage usage, size_t n, const void *data) {
    WGPUBufferDescriptor d=WGPU_BUFFER_DESCRIPTOR_INIT;
    d.size=n;
    d.usage=usage|WGPUBufferUsage_CopyDst;
    WGPUBuffer b=wgpuDeviceCreateBuffer(g->device,&d);
    if (b && data) wgpuQueueWriteBuffer(g->queue,b,0,data,n);
    return b;
}
static bool geometry(StageScene *s, int32_t key, const float *v, size_t nv, const uint32_t *ix, size_t ni) {
    if (!nv || !ni || nv>1<<24 || ni>1<<26 || find_mesh(s,key)) return false;
    unsigned index=(uint32_t)key%BUCKETS;
    Geometry *m=calloc(1,sizeof *m);
    if (!m) return false;
    m->key=key;
    m->next=s->meshes[index];
    s->meshes[index]=m;
    m->vertices=scene_buffer(s->gpu,WGPUBufferUsage_Storage,nv*48,v);
    m->indices=scene_buffer(s->gpu,WGPUBufferUsage_Index,ni*4,ix);
    m->count=ni;
    return m->vertices && m->indices && !s->gpu->failed;
}
bool stage_scene_mesh(StageScene *s, int32_t key, const float *v, size_t nv, const uint32_t *ix, size_t ni) {
    if (find_mesh(s,key)) return true;
    if (!nv || nv>1<<24) return false;
    float *packed=malloc(nv*48);
    if (!packed) return false;
    for (size_t i=0;i<nv;i++,v+=6)
        memcpy(packed+i*12,(float[]){v[0],v[1],v[2],0,v[3],v[4],v[5],0,1,1,1,1},48);
    bool ok=geometry(s,key,packed,nv,ix,ni);
    free(packed);
    return ok;
}

static MapImage *find_map(StageScene *s, int32_t key) {
    for (MapImage *m=s->maps;m;m=m->next) if (m->key==key) return m;
    return NULL;
}
WGPUTexture stage_scene_image(StageScene *s, int32_t key, unsigned w, unsigned h, const void *pixels, unsigned flags) {
    if (!w || !h || w>8192 || h>8192) return NULL;
    StageGPU *g=s->gpu;
    // Negative keys are model textures. Their alpha can change a shadow.
    if (key<0) s->revision=++g->scene_revision;
    MapImage *t=find_map(s,key);
    if (!t) {
        t=calloc(1,sizeof *t);
        if (!t) return NULL;
        t->key=key;
        t->next=s->maps;
        s->maps=t;
        WGPUSamplerDescriptor desc=WGPU_SAMPLER_DESCRIPTOR_INIT;
        WGPUAddressMode wrap[]={WGPUAddressMode_Repeat,WGPUAddressMode_ClampToEdge,WGPUAddressMode_MirrorRepeat,WGPUAddressMode_Repeat};
        desc.addressModeU=wrap[(flags>>1)&3];
        desc.addressModeV=wrap[(flags>>3)&3];
        desc.magFilter=desc.minFilter=flags&1 ? WGPUFilterMode_Nearest : WGPUFilterMode_Linear;
        desc.mipmapFilter=WGPUMipmapFilterMode_Linear;
        if ((flags&MIPS) && !(flags&1)) desc.maxAnisotropy=8;
        t->sampler=wgpuDeviceCreateSampler(g->device,&desc);
    }
    Image *img=&t->image;
    if (img->width!=w || img->height!=h) {
        if (img->texture) {
            Geometry *panel=find_mesh(s,0);
            if (panel) forget_sets(panel);
            drop_image(img);
        }
        WGPUTextureDescriptor d=WGPU_TEXTURE_DESCRIPTOR_INIT;
        d.size=(WGPUExtent3D){w,h,1};
        d.format=!pixels ? WGPUTextureFormat_BGRA8UnormSrgb :
            flags&LINEAR ? WGPUTextureFormat_RGBA8Unorm : WGPUTextureFormat_RGBA8UnormSrgb;
        if (pixels && (flags&MIPS))
            for (unsigned side=w>h ? w : h; side>1; side/=2) d.mipLevelCount++;
        d.usage=WGPUTextureUsage_TextureBinding|WGPUTextureUsage_CopyDst|WGPUTextureUsage_RenderAttachment;
        img->width=w;
        img->height=h;
        img->format=d.format;
        img->texture=wgpuDeviceCreateTexture(g->device,&d);
        if (!img->texture || g->failed) return NULL;
        img->view=wgpuTextureCreateView(img->texture,NULL);
        if (!pixels) {
            // Establish WebGPU initialization before the host paints the
            // borrowed texture. A deferred security clear would erase it.
            WGPUCommandEncoder e=wgpuDeviceCreateCommandEncoder(g->device,NULL);
            end_draw(begin_draw(e,img,NULL,NULL,2));
            WGPUCommandBuffer cmd=wgpuCommandEncoderFinish(e,NULL);
            wgpuQueueSubmit(g->queue,1,&cmd);
            wgpuCommandBufferRelease(cmd);
            wgpuCommandEncoderRelease(e);
        }
    }
    if (pixels) {
        WGPUTexelCopyTextureInfo dest=WGPU_TEXEL_COPY_TEXTURE_INFO_INIT;
        dest.texture=img->texture;
        WGPUTexelCopyBufferLayout layout=WGPU_TEXEL_COPY_BUFFER_LAYOUT_INIT;
        layout.bytesPerRow=w*4;
        wgpuQueueWriteTexture(g->queue,&dest,pixels,(size_t)w*h*4,&layout,&(WGPUExtent3D){w,h,1});
        if ((flags&MIPS) && !mipmaps(g,img)) return NULL;
    }
    return img->texture;
}

StageScene *stage_scene_create(StageGPU *g, const void *data, size_t n, StageDecode decode) {
    StageScene *s=calloc(1,sizeof *s);
    if (!s) return NULL;
    s->gpu=g;
    s->revision=++g->scene_revision;
    float panel[]={-.5,.5,0,0, 0,0,1,0, 1,1,1,1, -.5,-.5,0,0, 0,0,1,1, 1,1,1,1,
                   .5,-.5,0,1, 0,0,1,1, 1,1,1,1, .5,.5,0,1, 0,0,1,0, 1,1,1,1};
    uint32_t white=0xffffffff, flat=0xffff8080;
    if (!geometry(s,0,panel,4,(uint32_t[]){0,1,2,0,2,3},6) ||
        !stage_scene_image(s,0,1,1,&white,0) || !stage_scene_image(s,FLAT,1,1,&flat,LINEAR)) goto fail;
    if (!n) return s;
    const uint8_t *src=data;
    if (n<4 || memcmp(src,"SGM2",4)) goto fail;
    size_t i=4;
    int32_t images=0;
    while (i<n) {
        uint32_t header[4];
        if (n-i<sizeof header) goto fail;
        memcpy(header,src+i,sizeof header);
        i+=sizeof header;
        if (header[0]==1) { // image: number of bytes, sampler and format flags
            size_t length=header[1];
            if (!length || length>n-i || !decode || !decode(s,-++images,src+i,length,header[2])) goto fail;
            i+=(length+3)&~(size_t)3;
        } else if (header[0]==2) { // image numbers from one, or zero for a default
            MapSet *skins=realloc(s->skins,(s->skin_count+1)*sizeof *skins);
            if (!skins) goto fail;
            s->skins=skins;
            MapSet *skin=skins+s->skin_count++;
            for (int k=0;k<3;k++) {
                if (header[k+1]>(uint32_t)images) goto fail;
                skin->image[k]=header[k+1] ? -(int32_t)header[k+1] : k==1 ? FLAT : 0;
            }
        } else if (header[0]==3) { // geometry: vertex and index bytes
            size_t v=header[1],ix=header[2];
            if (n-i<PART*4) goto fail;
            float *table=realloc(s->parts,(s->length+PART)*4);
            if (!table) goto fail;
            s->parts=table;
            float *row=table+s->length;
            memcpy(row,src+i,PART*4);
            s->length+=PART;
            i+=PART*4;
            if (v%48 || ix%4 || v+ix>n-i || !(row[2]<0 && row[2]>-1000000) ||
                !(row[3]<=0 && -row[3]<=s->skin_count)) goto fail;
            if (!geometry(s,row[2],(const float *)(src+i),v/48,(const uint32_t *)(src+i+v),ix/4)) goto fail;
            i+=v+ix;
        } else goto fail;
        if (i>n) goto fail;
    }
    return s;
fail:
    stage_scene_free(s);
    return NULL;
}

// Shadow and ground mask passes read positions. Masked shadows also need the
// base color map, and a physical surface reads all three.
static unsigned mesh_bindings(unsigned id) {
    if (id>=75 && id<=79) return 3;
    if (id==51 || id==53 || id==59 || id==62 || id==63 || id==70) return 3;
    return id==57 || id==58 || id==81 ? 5 : 1;
}
static bool skips(StageScene *s, unsigned id, const float *r) {
    unsigned flags=r[19];
    bool masked=s->physical && (flags&MASKED);
    if (id>=75 && id<=79) return flags&(NO_CAST|SKY_SKIP);
    switch (id) {
        case 48: return (flags&(NO_CAST|OUT_WIDE)) || masked;
        case 54: return (flags&(NO_CAST|OUT_NEAR)) || masked;
        case 60: return (flags&(NO_CAST|OUT_FAR)) || masked;
        case 59: return (flags&(NO_CAST|OUT_WIDE)) || !masked;
        case 62: return (flags&(NO_CAST|OUT_NEAR)) || !masked;
        case 63: return (flags&(NO_CAST|OUT_FAR)) || !masked;
        case 49: case 64: return !(flags&BARE);
        case 69: return !(flags&HILL);
        case 70: return r[27]; // What is behind the camera still shows in a reflection.
        default: return r[26] || r[27]!=(id==53 || id==58 ? 1 : id==81 || id==82 ? 2 : 0);
    }
}

static bool draw_objects(StageScene *s, WGPURenderPassEncoder pass, Pipeline *p, unsigned id) {
    unsigned slot=id-FIRST;
    if (id<FIRST || id>=PASSES) return false;
    for (size_t i=HEADER;i<s->used;) {
        const float *r=s->data+i;
        uint32_t first=(i-HEADER)/ROW;
        i+=ROW;
        while (i<s->used && s->data[i+19]==r[19] && !memcmp(r+24,s->data+i+24,16)) i+=ROW;
        if (skips(s,id,r)) continue;
        Geometry *m=find_mesh(s,r[24]);
        if (!m) return false;
        if (!m->sets[slot] || m->texture!=r[25]) {
            if (m->texture!=r[25]) forget_sets(m);
            m->texture=r[25];
            // Panels own a single image. Model parts refer to a set of maps.
            int32_t panel[]={m->texture,FLAT,0};
            const int32_t *maps=m->texture<0 ? s->skins[-m->texture-1].image : panel;
            MapImage *t=find_map(s,maps[0]), *bump=find_map(s,maps[1]), *finish=find_map(s,maps[2]);
            if (!t || !bump || !finish) return false;
            MapImage *sampler=maps[0] ? t : maps[1]!=FLAT ? bump : finish;
            WGPUBindGroupEntry entries[5];
            for (int j=0;j<5;j++) {
                entries[j]=WGPU_BIND_GROUP_ENTRY_INIT;
                entries[j].binding=j;
            }
            entries[0].buffer=m->vertices;
            entries[1].textureView=t->image.view;
            entries[2].sampler=sampler->sampler;
            entries[3].textureView=bump->image.view;
            entries[4].textureView=finish->image.view;
            WGPUBindGroupDescriptor d=WGPU_BIND_GROUP_DESCRIPTOR_INIT;
            d.layout=wgpuRenderPipelineGetBindGroupLayout(p->draw,1);
            d.entryCount=mesh_bindings(id);
            d.entries=entries;
            m->sets[slot]=wgpuDeviceCreateBindGroup(s->gpu->device,&d);
            wgpuBindGroupLayoutRelease(d.layout);
            if (!m->sets[slot]) return false;
        }
        wgpuRenderPassEncoderSetBindGroup(pass,1,m->sets[slot],0,NULL);
        wgpuRenderPassEncoderSetIndexBuffer(pass,m->indices,WGPUIndexFormat_Uint32,0,(uint64_t)m->count*4);
        wgpuRenderPassEncoderDrawIndexed(pass,m->count,(i-HEADER)/ROW-first,0,0,first);
    }
    return true;
}

WGPUTexture stage_scene_draw(StageScene *s, unsigned slot, unsigned w, unsigned h,
    float quality, float density, const float *words, size_t count, const uint8_t *text, size_t bytes, const float *glyphs, size_t labels) {
    StageGPU *g=s->gpu;
    if (slot>=VIEWS || count<SCENE_WORDS) return NULL;
    keep_labels(s,glyphs,labels);
    if (!s->capacity) {
        s->capacity=HEADER+2048*ROW;
        s->data=malloc(s->capacity*4);
        if (!s->data) return NULL;
    }
    for (;;) {
        size_t floats = 1+13*((s->capacity-HEADER)/ROW);
        if (s->allocated[slot]<floats) {
            float *prior=calloc(floats,sizeof(float));
            if (!prior) return NULL;
            free(s->previous[slot]);
            s->previous[slot]=prior;
            s->allocated[slot]=floats;
        }
        s->used=stage_scene(words,count,text,bytes,s->parts,s->length,glyphs,labels,s->previous[slot],floats,s->data,s->capacity);
        if (!s->used) return NULL;
        if (s->used<=s->capacity) break;
        float *data=realloc(s->data,s->used*4);
        if (!data) return NULL;
        s->data=data;
        s->capacity=s->used;
    }
    if (s->data[62]) {
        fprintf(stderr,"stage: missing model or part (%g placements)\n",s->data[62]);
        return NULL;
    }
    if (g->scene_size<s->capacity) {
        if (g->storage[80]) wgpuBufferRelease(g->storage[80]);
        g->storage[80]=scene_buffer(g,WGPUBufferUsage_Storage,s->capacity*4,NULL);
        if (!g->storage[80]) return NULL;
        g->scene_size=s->capacity;
        g->epoch++;
    }
    wgpuQueueWriteBuffer(g->queue,g->storage[80],0,s->data,s->used*4);
    g->scene=s;
    s->physical=words[56]>=0;
    WGPUTexture result=render(g,slot,w,h,quality,density,words,count);
    g->scene=NULL;
    return result;
}
