//! One camera and reusable entity pool per independently composited scene.
use crate::scenery;
#[cfg(not(target_arch = "wasm32"))]
use bevy::post_process::{bloom::Bloom, dof::DepthOfField};
use bevy::{
    camera::{Exposure, SubCameraView, visibility::RenderLayers},
    core_pipeline::tonemapping::Tonemapping,
    light::{CascadeShadowConfigBuilder, NotShadowCaster},
    mesh::VertexAttributeValues,
    prelude::*,
};
use std::collections::HashMap;

pub trait Draw {
    fn id(&self) -> u64;
    fn paint(&self) -> &Paint;
    fn mesh(&self) -> Mesh;
    fn texture(&self) -> Option<Handle<Image>> {
        None
    }
}

#[derive(Clone, Copy)]
#[repr(C)]
pub struct Paint {
    pub rows: [[f32; 4]; 3],
    pub color: [f32; 4],
    pub material: [f32; 4],
    pub extra: [f32; 4],
}
impl Paint {
    // Generate surface coordinates on first upload. The deck scales a unit
    // floor to world size, but turf tiles always span eight metres.
    fn prepare(&self, mut mesh: Mesh) -> Mesh {
        let lawn = self.material[3] as u32 & 16 != 0;
        if (lawn || self.extra[0] > 0.)
            && let Some(VertexAttributeValues::Float32x3(points)) =
                mesh.attribute(Mesh::ATTRIBUTE_POSITION)
        {
            let scale = if lawn { self.rows[0][0] } else { 1. };
            let uv: Vec<_> = points
                .iter()
                .map(|p| [p[0] * scale / 8., p[2] * scale / 8.])
                .collect();
            mesh.insert_attribute(Mesh::ATTRIBUTE_UV_0, uv);
        }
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

struct Pool {
    mesh: Handle<Mesh>,
    entities: Vec<Entity>,
    used: usize,
    last_frame: u64,
}

pub struct Scene {
    layer: RenderLayers,
    pub camera: Entity,
    sun: Entity,
    sky: scenery::Sky,
    lawn: Handle<Image>,
    mottle: Handle<Image>,
    lamps: Vec<Entity>,
    pools: HashMap<u64, Pool>,
    materials: HashMap<([u32; 9], Option<AssetId<Image>>), (Handle<StandardMaterial>, u64)>,
    pub frame: u64,
}

impl Scene {
    #[cfg(target_os = "macos")]
    pub fn mesh_count(&self) -> usize {
        self.pools.len()
    }
    pub fn new(world: &mut World, index: usize) -> Self {
        let layer = RenderLayers::layer(index);
        let sky = scenery::Sky::new(world, layer.clone());
        let lawn = scenery::surface_texture(world, true);
        let mottle = scenery::surface_texture(world, false);
        let camera = world
            .spawn((
                Camera3d::default(),
                layer.clone(),
                Tonemapping::None,
                if cfg!(target_arch = "wasm32") {
                    Msaa::Off
                } else {
                    Msaa::Sample4
                },
                Exposure { ev100: 10.0 },
            ))
            .id();
        let sun = world
            .spawn((
                DirectionalLight::default(),
                layer.clone(),
                CascadeShadowConfigBuilder {
                    num_cascades: if cfg!(target_arch = "wasm32") { 1 } else { 3 },
                    first_cascade_far_bound: 16.,
                    maximum_distance: 120.,
                    ..default()
                }
                .build(),
            ))
            .id();
        Self {
            layer,
            camera,
            sun,
            sky,
            lawn,
            mottle,
            lamps: Vec::new(),
            pools: default(),
            materials: default(),
            frame: 0,
        }
    }

    pub fn sync<'a>(
        &mut self,
        world: &mut World,
        size: UVec2,
        a: &[f32; 52],
        items: impl IntoIterator<Item = &'a dyn Draw>,
        lamps: &[[f32; 8]],
    ) {
        self.frame += 1;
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
        #[cfg(not(target_arch = "wasm32"))]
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
        ));
        camera.insert((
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
                self.lamps.push(world.spawn(self.layer.clone()).id());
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
        for draw in items {
            let item = draw.paint();
            if item.color[3] < 0.002 {
                continue;
            }
            let pool = self.pools.entry(draw.id()).or_insert_with(|| Pool {
                mesh: world
                    .resource_mut::<Assets<Mesh>>()
                    .add(item.prepare(draw.mesh())),
                entities: Vec::new(),
                used: 0,
                last_frame: self.frame,
            });
            pool.last_frame = self.frame;
            let (material, seen) = self
                .materials
                .entry((item.material_key(), draw.texture().map(|h| h.id())))
                .or_insert_with(|| {
                    (
                        world.resource_mut::<Assets<StandardMaterial>>().add({
                            let mut m = item.surface(&self.lawn, &self.mottle);
                            if let Some(tex) = draw.texture() {
                                m.base_color_texture = Some(tex);
                            }
                            m
                        }),
                        self.frame,
                    )
                });
            *seen = self.frame;
            let casts = item.material[3] as u32 & 1 == 0;
            if pool.used == pool.entities.len() {
                pool.entities.push(
                    world
                        .spawn((
                            self.layer.clone(),
                            Mesh3d(pool.mesh.clone()),
                            MeshMaterial3d(material.clone()),
                        ))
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
    }
}

#[cfg(target_arch = "wasm32")]
impl Scene {
    pub fn clear(&mut self, world: &mut World) {
        for (_, pool) in self.pools.drain() {
            for e in pool.entities {
                world.despawn(e);
            }
        }
        self.materials.clear();
    }
}
