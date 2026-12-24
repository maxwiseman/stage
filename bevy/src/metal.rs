//! The AppKit bridge borrows native buffers only for a single draw.
use crate::assets::{Library, Piece, geometry, light, model_names};
use crate::scene::{Draw, Paint, Scene};
use bevy::{
    camera::{ManualTextureViewHandle, RenderTarget},
    prelude::*,
    render::{
        RenderPlugin,
        pipelined_rendering::PipelinedRenderingPlugin,
        render_resource::Texture,
        renderer::{RenderDevice, RenderQueue},
        texture::{ManualTextureView, ManualTextureViews},
    },
    window::ExitCondition,
};
use foreign_types::ForeignType;
use std::{collections::HashMap, ffi::c_void, ptr, slice};
use std::{
    ffi::{CStr, c_char},
    path::{Path, PathBuf},
    time::SystemTime,
};
use wgpu::{TextureFormat, TextureUsages, hal::api::Metal};

// Same layout as host/native/bevy.h. The host keeps the buffers alive through render().
#[repr(C)]
struct Item {
    id: u64,
    vertices: *const [f32; 6],
    indices: *const u32,
    vertex_count: usize,
    index_count: usize,
    paint: Paint,
}
impl Draw for Item {
    fn id(&self) -> u64 {
        self.id
    }
    fn paint(&self) -> &Paint {
        &self.paint
    }
    fn mesh(&self) -> Mesh {
        // SAFETY: Stage hands us immutable, CPU-visible Metal buffers with
        // counts computed from the backing allocations, valid for this call.
        let vertices = unsafe { slice::from_raw_parts(self.vertices, self.vertex_count) };
        let indices = unsafe { slice::from_raw_parts(self.indices, self.index_count) };
        let positions: Vec<_> = vertices.iter().map(|v| [v[0], v[1], v[2]]).collect();
        let normals: Vec<_> = vertices.iter().map(|v| [v[3], v[4], v[5]]).collect();
        geometry(positions, Some(normals), indices.to_vec())
    }
}
// One texture per scene slot. Preserve the old view until Stage has
// submitted its composite, even if another camera draws in the same frame.
struct Output {
    texture: Texture,
    size: UVec2,
}
impl Output {
    fn new(world: &mut World, handle: ManualTextureViewHandle, size: UVec2) -> Self {
        // The 2D compositor samples gamma-encoded pixels. Bevy draws through
        // an sRGB view while Stage reads the same bytes as plain BGRA.
        let format = TextureFormat::Bgra8UnormSrgb;
        let texture = world
            .resource::<RenderDevice>()
            .create_texture(&wgpu::TextureDescriptor {
                label: Some("Stage scene"),
                size: wgpu::Extent3d {
                    width: size.x,
                    height: size.y,
                    depth_or_array_layers: 1,
                },
                mip_level_count: 1,
                sample_count: 1,
                dimension: wgpu::TextureDimension::D2,
                format: TextureFormat::Bgra8Unorm,
                usage: TextureUsages::RENDER_ATTACHMENT | TextureUsages::TEXTURE_BINDING,
                view_formats: &[format],
            });
        let texture_view = texture.create_view(&wgpu::TextureViewDescriptor {
            format: Some(format),
            ..default()
        });
        world.resource_mut::<ManualTextureViews>().insert(
            handle,
            ManualTextureView {
                texture_view,
                size,
                view_format: format,
            },
        );
        Self { texture, size }
    }

    fn metal(&self) -> *mut c_void {
        // SAFETY: the app owns the texture, the caller only samples it, and
        // all GPU work is submitted serially to the very same Metal queue.
        unsafe {
            self.texture
                .as_hal::<Metal>()
                .unwrap()
                .raw_handle()
                .as_ptr()
                .cast()
        }
    }
}
#[repr(C)]
struct Stream {
    words: *const f32,
    count: usize,
    text: *const u8,
    text_count: usize,
    directory: *const c_char,
}

// A changed model replaces the old geometry only after a successful decode.
#[derive(Default)]
struct Models {
    library: Library,
    checked: HashMap<PathBuf, (u64, Option<SystemTime>)>,
}
impl Models {
    fn read(
        &mut self,
        frame: u64,
        directory: &Path,
        mut words: &[f32],
        text: &[u8],
    ) -> (Vec<Piece>, Vec<[f32; 8]>) {
        let mut items = Vec::new();
        let mut lights = Vec::new();
        while words.len() >= 2 {
            let (op, n) = (words[0] as u32, words[1] as usize);
            words = &words[2..];
            if n > words.len() {
                break;
            }
            let a = &words[..n];
            words = &words[n..];
            match op {
                32 if n == 8 && lights.len() < 16 => lights.push(light(a)),
                37 if n == 24 => {
                    let (path, name) = model_names(a, text);
                    let file = directory.join(path);
                    let key = file.to_string_lossy();
                    let old = self.checked.get(&file);
                    if old.is_none_or(|(last, _)| frame - last > 60) {
                        let modified = file.metadata().and_then(|m| m.modified()).ok();
                        if old.is_none_or(|(_, date)| *date != modified) {
                            let result = std::fs::read(&file)
                                .map_err(|e| e.to_string())
                                .and_then(|bytes| self.library.model(key.to_string(), &bytes));
                            if let Err(e) = result {
                                eprintln!("stage-bevy: {key}: {e}")
                            }
                        }
                        self.checked.insert(file.clone(), (frame, modified));
                    }
                    self.library.place(&key, name, a, &mut items);
                }
                _ => {}
            }
        }
        (items, lights)
    }
}

struct Renderer {
    models: Models,
    app: App,
    scene: Scene,
    targets: HashMap<u32, Output>,
}

impl Renderer {
    fn new() -> Self {
        let mut app = App::new();
        app.add_plugins(
            DefaultPlugins
                .set(WindowPlugin {
                    primary_window: None,
                    exit_condition: ExitCondition::DontExit,
                    ..default()
                })
                .set(RenderPlugin {
                    synchronous_pipeline_compilation: true,
                    ..default()
                })
                .disable::<PipelinedRenderingPlugin>(),
        );
        while app.plugins_state() != bevy::app::PluginsState::Ready {
            bevy::tasks::tick_global_task_pools_on_main_thread();
        }
        app.finish();
        app.cleanup();
        let scene = Scene::new(app.world_mut(), 0);
        Self {
            app,
            scene,
            models: default(),
            targets: default(),
        }
    }
    fn queue(&self) -> *mut c_void {
        // SAFETY: only inspect the handle. The Metal device and queue live
        // for the lifetime of this app. No guard survives an app.update().
        let q = self.app.world().resource::<RenderQueue>();
        let metal = unsafe { q.as_hal::<Metal>() }.expect("Stage requires a Metal adapter");
        metal.as_raw().lock().as_ptr().cast()
    }

    fn render(
        &mut self,
        slot: u32,
        size: UVec2,
        a: &[f32; 52],
        items: &[Item],
        models: &[Piece],
        lamps: &[[f32; 8]],
    ) -> *mut c_void {
        let world = self.app.world_mut();
        let handle = ManualTextureViewHandle(slot);
        if self.targets.get(&slot).is_none_or(|t| t.size != size) {
            self.targets.insert(slot, Output::new(world, handle, size));
        }
        world
            .entity_mut(self.scene.camera)
            .insert(RenderTarget::TextureView(handle));
        let all = items
            .iter()
            .map(|x| x as &dyn Draw)
            .chain(models.iter().map(|x| x as &dyn Draw));
        self.scene.sync(world, size, a, all, lamps);
        self.app.update();
        if self.scene.frame == 1 {
            // Settle initial asset extraction before the first frame or one-shot PNG.
            for _ in 0..3 {
                self.app.update();
            }
            eprintln!(
                "stage-bevy: rendered {} instances ({} meshes) at {}x{}",
                items.len() + models.len(),
                self.scene.mesh_count(),
                size.x,
                size.y
            );
        }
        self.targets[&slot].metal()
    }
}

// The native host only calls us on the AppKit thread. No cross-thread
// pointers or deck-owned state are captured by the ECS.
thread_local! {
    static ENGINE: std::cell::RefCell<Renderer> = std::cell::RefCell::new(Renderer::new());
}

#[unsafe(no_mangle)]
extern "C" fn stage_bevy_queue() -> *mut c_void {
    ENGINE.with_borrow(|engine| engine.queue())
}

#[unsafe(no_mangle)]
unsafe extern "C" fn stage_bevy_draw(
    slot: u32,
    w: u32,
    h: u32,
    settings: *const [f32; 52],
    items: *const Item,
    count: usize,
    stream: *const Stream,
) -> *mut c_void {
    if settings.is_null() || w == 0 || h == 0 {
        return ptr::null_mut();
    }
    // SAFETY: pointers are borrowed only for this call. An empty buffer
    // can supply a null pointer, so do not construct a slice in that case.
    let items = if count == 0 {
        &[]
    } else {
        unsafe { slice::from_raw_parts(items, count) }
    };
    let stream = unsafe { &*stream };
    let words = unsafe { slice::from_raw_parts(stream.words, stream.count) };
    let text = if stream.text_count == 0 {
        &[]
    } else {
        unsafe { slice::from_raw_parts(stream.text, stream.text_count) }
    };
    let directory = if stream.directory.is_null() {
        ""
    } else {
        unsafe { CStr::from_ptr(stream.directory) }
            .to_str()
            .unwrap_or("")
    };
    ENGINE.with_borrow_mut(|engine| {
        let (models, lights) =
            engine
                .models
                .read(engine.scene.frame, Path::new(directory), words, text);
        engine.render(
            slot,
            UVec2::new(w, h),
            unsafe { &*settings },
            items,
            &models,
            &lights,
        )
    })
}
