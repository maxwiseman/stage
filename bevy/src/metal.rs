//! The AppKit bridge borrows native buffers only for a single draw.
use crate::assets::{Library, Piece, geometry, light, model_names};
use crate::scene::{Draw, Environment, Paint, Scene};
use ::metal::{MTLTextureType, TextureRef};
use bevy::{
    camera::{ManualTextureViewHandle, RenderTarget},
    prelude::*,
    render::{
        RenderApp, RenderPlugin,
        pipelined_rendering::PipelinedRenderingPlugin,
        render_asset::RenderAssets,
        render_resource::Texture,
        renderer::{RenderDevice, RenderQueue},
        texture::{GpuImage, ManualTextureView, ManualTextureViews},
    },
    window::ExitCondition,
};
use foreign_types::{ForeignType, ForeignTypeRef};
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
        // SAFETY: Stage hands us immutable, CPU-visible geometry buffers with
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
    requested: UVec2,
}

// A moving split or a window drag can otherwise allocate two whole sets
// of render targets per refresh. Keep the previous texture within 1/8 of
// the requested size. A stable frame or an export always gets exact pixels.
fn keep_size(size: UVec2, previous: UVec2, requested: UVec2, live: bool) -> bool {
    size == requested
        || (live
            && requested != previous
            && size.x.abs_diff(requested.x) <= requested.x / 8
            && size.y.abs_diff(requested.y) <= requested.y / 8)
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
        Self {
            texture,
            size,
            requested: size,
        }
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
    panels: *const Panel,
    panel_count: usize,
    live: u32,
}

#[repr(C)]
struct Panel {
    key: u32,
    texture: *mut c_void,
}

// The compositor submits the straight-alpha layer and its mips before
// stage_bevy_draw on the same queue. Wrap that allocation once, then sample
// the latest pixels in place. A resize supplies a new allocation and handle.
impl Panel {
    unsafe fn import(&self, app: &mut App) -> Handle<Image> {
        // SAFETY: the host owns a live BGRA8Unorm_sRGB texture from Bevy's
        // Metal device throughout this call. Retain a separate reference for
        // wgpu, including when the host replaces its layer on resize.
        let raw = unsafe { TextureRef::from_ptr(self.texture.cast()) }.to_owned();
        let size = wgpu::Extent3d {
            width: raw.width() as u32,
            height: raw.height() as u32,
            depth_or_array_layers: 1,
        };
        let mip_level_count = raw.mipmap_level_count() as u32;
        let format = TextureFormat::Bgra8UnormSrgb;
        let device = app.world().resource::<RenderDevice>();
        // SAFETY: the descriptor matches the initialized layer in render.m.
        // Only the host writes it and only Bevy samples this view.
        let texture: Texture = unsafe {
            let native = wgpu::hal::metal::Device::texture_from_raw(
                raw,
                format,
                MTLTextureType::D2,
                1,
                mip_level_count,
                size.into(),
            );
            device
                .wgpu_device()
                .create_texture_from_hal::<Metal>(
                    native,
                    &wgpu::TextureDescriptor {
                        label: Some("Stage slide panel"),
                        size,
                        mip_level_count,
                        sample_count: 1,
                        dimension: wgpu::TextureDimension::D2,
                        format,
                        usage: TextureUsages::TEXTURE_BINDING | TextureUsages::RENDER_ATTACHMENT,
                        view_formats: &[],
                    },
                )
                .into()
        };
        let image = GpuImage {
            texture_view: texture.create_view(&default()),
            texture,
            texture_format: format,
            texture_view_format: None,
            size,
            mip_level_count,
            had_data: false,
            sampler: device.create_sampler(&wgpu::SamplerDescriptor {
                min_filter: wgpu::FilterMode::Linear,
                mag_filter: wgpu::FilterMode::Linear,
                mipmap_filter: wgpu::FilterMode::Linear,
                anisotropy_clamp: 8,
                ..default()
            }),
        };
        let handle = app.world().resource::<Assets<Image>>().reserve_handle();
        app.sub_app_mut(RenderApp)
            .world_mut()
            .resource_mut::<RenderAssets<GpuImage>>()
            .insert(handle.id(), image);
        handle
    }
}

// A changed model replaces the old geometry only after a successful decode.
#[derive(Default)]
struct Models {
    library: Library,
    panels: HashMap<usize, (Handle<Image>, u64)>,
    checked: HashMap<PathBuf, (u64, Option<SystemTime>)>,
}
impl Models {
    fn read(
        &mut self,
        app: &mut App,
        frame: u64,
        panels: &[Panel],
        directory: &Path,
        mut words: &[f32],
        text: &[u8],
    ) -> (Vec<Piece>, Environment) {
        if !self.panels.is_empty() {
            self.panels.retain(|_, (_, seen)| frame - *seen < 8);
        }
        let mut items = Vec::new();
        let mut env = Environment::default();
        // A single GLB can place hundreds of instances. Resolve its path
        // and check its modification time just once per scene.
        let mut paths = HashMap::new();
        while words.len() >= 2 {
            let (op, n) = (words[0] as u32, words[1] as usize);
            words = &words[2..];
            if n > words.len() {
                break;
            }
            let a = &words[..n];
            words = &words[n..];
            match op {
                32 if n == 8 && env.lights.len() < 16 => env.lights.push(light(a)),
                38 => env.grass = a.try_into().ok(),
                35 if n == 15 => {
                    if let Some(panel) = panels
                        .iter()
                        .find(|p| p.key == a[12] as u32 && !p.texture.is_null())
                    {
                        let (handle, seen) = self
                            .panels
                            .entry(panel.texture as usize)
                            .or_insert_with(|| {
                                // SAFETY: draw borrows the live layer set from the compositor.
                                (unsafe { panel.import(app) }, frame)
                            });
                        *seen = frame;
                        items.push(self.library.panel(a, handle.clone()));
                    }
                }
                37 if n == 24 => {
                    let (path, name) = model_names(a, text);
                    let key = paths
                        .entry(path)
                        .or_insert_with(|| self.resolve(directory.join(path), frame));
                    self.library.place(
                        &mut app.world_mut().resource_mut::<Assets<Image>>(),
                        key,
                        name,
                        a,
                        &mut items,
                    );
                }
                _ => {}
            }
        }
        (items, env)
    }

    fn resolve(&mut self, file: PathBuf, frame: u64) -> String {
        let key = file.to_string_lossy().into_owned();
        let old = self.checked.get(&file);
        if old.is_none_or(|(last, _)| frame - last > 60) {
            let modified = file.metadata().and_then(|m| m.modified()).ok();
            if old.is_none_or(|(_, date)| *date != modified) {
                let result = std::fs::read(&file)
                    .map_err(|e| e.to_string())
                    .and_then(|bytes| self.library.model(key.clone(), &bytes));
                if let Err(e) = result {
                    eprintln!("stage: Bevy {key}: {e}")
                }
            }
            self.checked.insert(file, (frame, modified));
        }
        key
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
        app.add_plugins(crate::scene::StageCameraPlugin);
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
        live: bool,
        a: &[f32; 52],
        items: &[Item],
        models: &[Piece],
        env: &Environment,
    ) -> *mut c_void {
        let world = self.app.world_mut();
        let handle = ManualTextureViewHandle(slot);
        if let Some(t) = self.targets.get_mut(&slot)
            && keep_size(t.size, t.requested, size, live)
        {
            t.requested = size;
        } else {
            self.targets.insert(slot, Output::new(world, handle, size));
        }
        world
            .entity_mut(self.scene.camera)
            .insert(RenderTarget::TextureView(handle));
        let all = items
            .iter()
            .map(|x| x as &dyn Draw)
            .chain(models.iter().map(|x| x as &dyn Draw));
        // SubCameraView uses the slide's exact aspect, independently of
        // how many pixels we allocate for the compositor to sample.
        self.scene.sync(world, size, a, all, env);
        self.app.update();
        if self.scene.frame == 1 {
            // Settle initial asset extraction before the first frame or one-shot PNG.
            for _ in 0..3 {
                self.app.update();
            }
            eprintln!(
                "stage: Bevy rendered {} instances ({} meshes) at {}x{}",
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
    let panels = if stream.panel_count == 0 {
        &[]
    } else {
        unsafe { slice::from_raw_parts(stream.panels, stream.panel_count) }
    };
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
        let (models, env) = engine.models.read(
            &mut engine.app,
            engine.scene.frame,
            panels,
            Path::new(directory),
            words,
            text,
        );
        engine.render(
            slot,
            UVec2::new(w, h),
            stream.live != 0,
            unsafe { &*settings },
            items,
            &models,
            &env,
        )
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn animated_resize_reuses_targets_and_settles_at_exact_size() {
        let mut size = UVec2::new(1920, 1080);
        let mut previous = size;
        let mut allocations = 0;
        for i in 1..=100 {
            let request = UVec2::new(1920 - i * 10, 1080 - i * 4);
            if !keep_size(size, previous, request, true) {
                size = request;
                allocations += 1;
            }
            previous = request;
        }
        assert!(allocations < 8);
        assert!(!keep_size(size, previous, previous, true));
        assert!(!keep_size(size, size, previous, false));
    }
}
