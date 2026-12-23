//! A headless Bevy app. Stage owns time, controls and camera cuts. One update
//! renders one scene, including either half of a split view or a thumbnail.
mod scenery;
use bevy::{
    asset::RenderAssetUsages,
    camera::{Exposure, ManualTextureViewHandle, RenderTarget, SubCameraView},
    core_pipeline::tonemapping::Tonemapping,
    light::{CascadeShadowConfigBuilder, NotShadowCaster},
    mesh::{Indices, PrimitiveTopology},
    post_process::{bloom::Bloom, dof::DepthOfField},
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
use wgpu::{TextureFormat, TextureUsages, hal::api::Metal};

// Same layout as host/native/bevy.h. The host keeps the buffers alive through render().
#[repr(C)]
struct Item {
    id: u64,
    vertices: *const [f32; 6],
    colors: *const [u8; 12],
    indices: *const u32,
    vertex_count: usize,
    index_count: usize,
    rows: [[f32; 4]; 3],
    color: [f32; 4],
    material: [f32; 4],
    extra: [f32; 4],
}

impl Item {
    fn mesh(&self) -> Mesh {
        // SAFETY: Stage hands us immutable, CPU-visible Metal buffers with
        // counts computed from the backing allocations, valid for this call.
        let vertices = unsafe { slice::from_raw_parts(self.vertices, self.vertex_count) };
        let indices = unsafe { slice::from_raw_parts(self.indices, self.index_count) };
        let mut mesh = Mesh::new(
            PrimitiveTopology::TriangleList,
            RenderAssetUsages::RENDER_WORLD,
        );
        let positions: Vec<_> = vertices.iter().map(|v| [v[0], v[1], v[2]]).collect();
        let normals: Vec<_> = vertices.iter().map(|v| [v[3], v[4], v[5]]).collect();
        mesh.insert_attribute(Mesh::ATTRIBUTE_POSITION, positions);
        mesh.insert_attribute(Mesh::ATTRIBUTE_NORMAL, normals);
        if self.material[3] as u32 & 16 != 0 || self.extra[0] > 0. {
            let scale = if self.material[3] as u32 & 16 != 0 {
                self.rows[0][0]
            } else {
                1.
            };
            let uv: Vec<_> = vertices
                .iter()
                .map(|v| [v[0] * scale / 8., v[2] * scale / 8.])
                .collect();
            mesh.insert_attribute(Mesh::ATTRIBUTE_UV_0, uv);
        }
        if !self.colors.is_null() {
            // Stage packs UVs followed by square-root encoded RGB and alpha.
            let skin = unsafe { slice::from_raw_parts(self.colors, self.vertex_count) };
            let colors: Vec<_> = skin
                .iter()
                .map(|s| {
                    let decode = |c: u8| (c as f32 / 255.).powi(2);
                    [decode(s[8]), decode(s[9]), decode(s[10]), 1.0]
                })
                .collect();
            mesh.insert_attribute(Mesh::ATTRIBUTE_COLOR, colors);
        }
        mesh.insert_indices(Indices::U32(indices.to_vec()));
        mesh
    }
    fn transform(&self) -> Transform {
        let [x, y, z] = self.rows;
        let mut tr = Transform::from_matrix(
            Mat4::from_cols(x.into(), y.into(), z.into(), Vec4::W).transpose(),
        );
        if self.material[3] as u32 & 16 != 0 {
            // The floor follows the camera. Snap its UV origin to whole tiles.
            tr.translation.x = (tr.translation.x / 8.).round() * 8.;
            tr.translation.z = (tr.translation.z / 8.).round() * 8.;
        }
        tr
    }
    fn surface(&self, lawn: &Handle<Image>, mottle: &Handle<Image>) -> StandardMaterial {
        let [r, g, b, a] = self.color;
        let [rough, metal, glow, flags] = self.material;
        let bits = flags as u32;
        StandardMaterial {
            base_color: Color::linear_rgba(r, g, b, a),
            base_color_texture: if bits & 16 != 0 {
                Some(lawn.clone())
            } else if self.extra[0] > 0. {
                Some(mottle.clone())
            } else {
                None
            },
            perceptual_roughness: rough.clamp(0.089, 1.0),
            metallic: metal,
            emissive: LinearRgba::rgb(r, g, b) * glow,
            unlit: bits & 2 != 0,
            fog_enabled: bits & 4 == 0,
            alpha_mode: if a < 0.999 {
                AlphaMode::Blend
            } else {
                AlphaMode::Opaque
            },
            cull_mode: None,
            double_sided: true,
            ..default()
        }
    }
    fn material_key(&self) -> [u32; 9] {
        let [r, g, b, a] = self.color;
        let [rough, metal, glow, flags] = self.material;
        [r, g, b, a, rough, metal, glow, flags, self.extra[0]].map(f32::to_bits)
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

struct Pool {
    mesh: Handle<Mesh>,
    entities: Vec<Entity>,
    used: usize,
    last_frame: u64,
}

struct Renderer {
    app: App,
    camera: Entity,
    sun: Entity,
    sky: scenery::Sky,
    lawn: Handle<Image>,
    mottle: Handle<Image>,
    lamps: Vec<Entity>,
    targets: HashMap<u32, Output>,
    pools: HashMap<u64, Pool>,
    materials: HashMap<[u32; 9], (Handle<StandardMaterial>, u64)>,
    frame: u64,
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
        let world = app.world_mut();
        let sky = scenery::Sky::new(world);
        let lawn = scenery::surface_texture(world, true);
        let mottle = scenery::surface_texture(world, false);
        let camera = world
            .spawn((
                Camera3d::default(),
                Tonemapping::None,
                Msaa::Sample4,
                Exposure { ev100: 10.0 },
            ))
            .id();
        let sun = world
            .spawn((
                DirectionalLight::default(),
                CascadeShadowConfigBuilder {
                    num_cascades: 3,
                    first_cascade_far_bound: 16.,
                    maximum_distance: 120.,
                    ..default()
                }
                .build(),
            ))
            .id();
        Self {
            app,
            camera,
            sun,
            sky,
            lawn,
            mottle,
            lamps: Vec::new(),
            targets: default(),
            pools: default(),
            materials: default(),
            frame: 0,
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
        lamps: &[[f32; 8]],
    ) -> *mut c_void {
        self.frame += 1;
        let world = self.app.world_mut();
        let handle = ManualTextureViewHandle(slot);
        if self.targets.get(&slot).is_none_or(|t| t.size != size) {
            self.targets.insert(slot, Output::new(world, handle, size));
        }
        let point = |k: usize| Vec3::from_slice(&a[k..]);
        let color = |k: usize| Color::srgb(a[k], a[k + 1], a[k + 2]);
        let eye = point(6);
        self.sky.set(world, eye, a);
        let near = a[38].max(0.001);
        let projection = Projection::Perspective(PerspectiveProjection {
            fov: a[15],
            aspect_ratio: size.x as f32 / size.y as f32,
            near,
            far: a[39],
            near_clip_plane: Vec4::new(0., 0., -1., -near),
        });
        let mut camera = world.entity_mut(self.camera);
        let mut settings = camera.get_mut::<Camera>().unwrap();
        settings.clear_color =
            ClearColorConfig::Custom(if a[37] > 0.5 { Color::NONE } else { color(24) });
        settings.sub_camera_view = Some(SubCameraView {
            full_size: size,
            size,
            offset: Vec2::new(a[16] * size.x as f32 * 0.5, 0.),
        });
        camera.insert((
            Bloom {
                intensity: a[36] * 0.55,
                ..Bloom::NATURAL
            },
            DepthOfField {
                focal_distance: a[49].max(near),
                aperture_f_stops: 1.0,
                max_circle_of_confusion_diameter: a[48] * size.y as f32 / 1080.,
                ..default()
            },
            RenderTarget::TextureView(handle),
            projection,
            Transform::from_translation(eye).looking_at(point(9), point(12)),
            AmbientLight {
                color: Color::srgb(0.90, 0.95, 1.0),
                brightness: a[33] * 840.,
                ..default()
            },
            DistanceFog {
                color: color(27),
                falloff: FogFalloff::ExponentialSquared { density: a[34] },
                ..default()
            },
        ));
        world.entity_mut(self.sun).insert((
            DirectionalLight {
                color: color(20),
                illuminance: a[23] * 850.,
                shadows_enabled: true,
                shadow_depth_bias: 0.012,
                shadow_normal_bias: 0.65,
                ..default()
            },
            Transform::default().looking_to(-point(17), Vec3::Y),
        ));
        while self.lamps.len() > lamps.len() {
            world.despawn(self.lamps.pop().unwrap());
        }
        for (i, l) in lamps.iter().enumerate() {
            if i == self.lamps.len() {
                self.lamps.push(world.spawn_empty().id());
            }
            world.entity_mut(self.lamps[i]).insert((
                PointLight {
                    color: Color::linear_rgb(l[4], l[5], l[6]),
                    // Light RGB already includes the deck's power multiplier.
                    intensity: 4.0 * std::f32::consts::PI * 1050.,
                    range: l[3],
                    ..default()
                },
                Transform::from_translation(Vec3::from_slice(l)),
            ));
        }
        // Deck geometry is immediate mode. Reuse an entity for each copy of a
        // mesh. Hidden copies can return as the camera moves or on a slide jump.
        for pool in self.pools.values_mut() {
            pool.used = 0;
        }
        for item in items {
            if item.color[3] < 0.002 {
                continue;
            }
            let pool = self.pools.entry(item.id).or_insert_with(|| Pool {
                mesh: world.resource_mut::<Assets<Mesh>>().add(item.mesh()),
                entities: Vec::new(),
                used: 0,
                last_frame: self.frame,
            });
            pool.last_frame = self.frame;
            let (material, seen) = self
                .materials
                .entry(item.material_key())
                .or_insert_with(|| {
                    (
                        world
                            .resource_mut::<Assets<StandardMaterial>>()
                            .add(item.surface(&self.lawn, &self.mottle)),
                        self.frame,
                    )
                });
            *seen = self.frame;
            let casts = item.material[3] as u32 & 1 == 0;
            if pool.used == pool.entities.len() {
                pool.entities.push(
                    world
                        .spawn((Mesh3d(pool.mesh.clone()), MeshMaterial3d(material.clone())))
                        .id(),
                );
            }
            let mut e = world.entity_mut(pool.entities[pool.used]);
            pool.used += 1;
            e.get_mut::<Transform>()
                .unwrap()
                .set_if_neq(item.transform());
            e.get_mut::<Visibility>()
                .unwrap()
                .set_if_neq(Visibility::Visible);
            e.get_mut::<MeshMaterial3d<StandardMaterial>>()
                .unwrap()
                .set_if_neq(MeshMaterial3d(material.clone()));
            if casts == e.contains::<NotShadowCaster>() {
                if casts {
                    e.remove::<NotShadowCaster>();
                } else {
                    e.insert(NotShadowCaster);
                }
            }
        }
        for pool in self.pools.values() {
            for &id in &pool.entities[pool.used..] {
                world
                    .get_mut::<Visibility>(id)
                    .unwrap()
                    .set_if_neq(Visibility::Hidden);
            }
        }
        if self.frame.is_multiple_of(120) {
            self.pools.retain(|_, pool| {
                if self.frame - pool.last_frame < 240 {
                    return true;
                }
                for &id in &pool.entities {
                    world.despawn(id);
                }
                false
            });
            self.materials
                .retain(|_, (_, seen)| self.frame - *seen < 240);
        }
        self.app.update();
        if self.frame == 1 {
            // Settle initial asset extraction before the first frame or one-shot PNG.
            for _ in 0..3 {
                self.app.update();
            }
            eprintln!(
                "stage-bevy: rendered {} instances ({} meshes) at {}x{}",
                items.len(),
                self.pools.len(),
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
    lights: *const [f32; 8],
    nlights: usize,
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
    let lights = if nlights == 0 {
        &[]
    } else {
        unsafe { slice::from_raw_parts(lights, nlights) }
    };
    ENGINE.with_borrow_mut(|engine| {
        engine.render(slot, UVec2::new(w, h), unsafe { &*settings }, items, lights)
    })
}
