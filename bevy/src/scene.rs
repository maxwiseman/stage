//! One camera and reusable entity pool per independently composited scene.
use crate::{grass::Grass, scenery};
#[cfg(not(target_arch = "wasm32"))]
use bevy::post_process::{bloom::Bloom, dof::DepthOfField};
use bevy::{
    camera::{
        Exposure, SubCameraView,
        primitives::Frustum,
        visibility::{RenderLayers, VisibilitySystems},
    },
    core_pipeline::tonemapping::Tonemapping,
    light::{CascadeShadowConfigBuilder, NotShadowCaster, SimulationLightSystems},
    mesh::VertexAttributeValues,
    prelude::*,
};
use std::collections::HashMap;

pub struct StageCameraPlugin;

impl Plugin for StageCameraPlugin {
    fn build(&self, app: &mut App) {
        app.add_systems(
            PostUpdate,
            update_stage_frusta
                .after(VisibilitySystems::UpdateFrusta)
                .before(VisibilitySystems::CheckVisibility)
                .before(SimulationLightSystems::UpdateDirectionalLightCascades),
        );
    }
}

// Bevy 0.18 builds visibility from the centered render target. Use the
// real clip matrix for shifted cameras and for cards resizing over a
// temporarily different-sized texture.
fn update_stage_frusta(
    mut views: Query<(&Camera, &GlobalTransform, &mut Projection, &mut Frustum), With<Camera3d>>,
) {
    for (camera, transform, mut projection, mut frustum) in &mut views {
        let Some(view) = camera.sub_camera_view.as_ref() else {
            continue;
        };
        if !camera.is_active {
            continue;
        }
        let clip = camera.clip_from_view();
        *frustum = Frustum::from_clip_from_world_custom_far(
            &(clip * transform.affine().inverse()),
            &transform.translation(),
            &transform.back(),
            projection.far(),
        );
        // Shadow cascades still read symmetric corners from Projection. Cover
        // the wider side there. SubCameraView computes its own aspect from size.
        if let Projection::Perspective(p) = &mut *projection {
            p.aspect_ratio =
                view.full_size.x as f32 / view.full_size.y as f32 * (1.0 + clip.z_axis.x.abs());
        }
    }
}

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
    // Mottle, diffuse transmission, clearcoat and alpha cutoff (-1 blends).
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
            clearcoat: self.extra[2].clamp(0., 1.),
            clearcoat_perceptual_roughness: 0.18,
            diffuse_transmission: self.extra[1].clamp(0., 1.),
            emissive: LinearRgba::rgb(r, g, b) * glow,
            unlit: bits & 2 != 0,
            fog_enabled: bits & 4 == 0,
            alpha_mode: if self.extra[3] > 0. {
                AlphaMode::Mask(self.extra[3])
            } else if self.extra[3] < 0. || a < 0.999 {
                AlphaMode::Blend
            } else {
                AlphaMode::Opaque
            },
            cull_mode: None,
            double_sided: true,
            ..default()
        }
    }
    fn material_key(&self) -> [u32; 12] {
        let [r, g, b, a] = self.color;
        let [rough, metal, glow, flags] = self.material;
        [
            r,
            g,
            b,
            a,
            rough,
            metal,
            glow,
            flags,
            self.extra[0],
            self.extra[1],
            self.extra[2],
            self.extra[3],
        ]
        .map(f32::to_bits)
    }
}

struct Instance {
    entity: Entity,
    // None while hidden. The material id includes the texture and shadow flags.
    shown: Option<([[f32; 4]; 3], AssetId<StandardMaterial>)>,
}

struct Pool {
    mesh: Handle<Mesh>,
    entities: Vec<Instance>,
    used: usize,
    last_frame: u64,
}

#[derive(Default)]
pub struct Environment {
    pub lights: Vec<[f32; 8]>,
    pub grass: Option<[f32; 5]>,
}

type MaterialKey = ([u32; 12], Option<AssetId<Image>>);

pub struct Scene {
    blades: Grass,
    layer: RenderLayers,
    pub camera: Entity,
    sun: Entity,
    sky: scenery::Sky,
    lawn: Handle<Image>,
    mottle: Handle<Image>,
    lamps: Vec<Entity>,
    pools: HashMap<u64, Pool>,
    materials: HashMap<MaterialKey, (Handle<StandardMaterial>, u64)>,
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
            blades: default(),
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
        environment: &Environment,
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
            Exposure {
                ev100: 10. - a[35].max(0.001).log2(),
            },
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
        let lamps = &environment.lights;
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
        let mut bare = vec![];
        for draw in items {
            let mut item = *draw.paint();
            if item.color[3] < 0.002 {
                continue;
            }
            // With point lights, Bevy's WebGL2 combination of diffuse
            // transmission and clearcoat can turn lit rubber solid black.
            // Keep its base specular and transmission. Apply the fallback
            // before the material lookup so adding/removing a lamp works.
            if cfg!(target_arch = "wasm32") && !lamps.is_empty() && item.extra[1] > 0. {
                item.extra[2] = 0.;
            }
            if item.material[3] as u32 & 8 != 0 {
                bare.push(draw);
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
            let texture = draw.texture();
            let (material, seen) = self
                .materials
                .entry((item.material_key(), texture.as_ref().map(Handle::id)))
                .or_insert_with(|| {
                    (
                        world.resource_mut::<Assets<StandardMaterial>>().add({
                            let mut m = item.surface(&self.lawn, &self.mottle);
                            if let Some(tex) = texture {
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
                let entity = world
                    .spawn((
                        self.layer.clone(),
                        Mesh3d(pool.mesh.clone()),
                        MeshMaterial3d(material.clone()),
                    ))
                    .id();
                pool.entities.push(Instance {
                    entity,
                    shown: None,
                });
            }
            let instance = &mut pool.entities[pool.used];
            pool.used += 1;
            // Static scenery is emitted on every frame. Avoid a matrix
            // decomposition and component lookups for each unchanged copy.
            let shown = (item.rows, material.id());
            if instance.shown == Some(shown) {
                continue;
            }
            instance.shown = Some(shown);
            let mut e = world.entity_mut(instance.entity);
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
        self.blades
            .sync(world, &self.layer, self.frame, a, environment.grass, &bare);
        for pool in self.pools.values_mut() {
            for instance in &mut pool.entities[pool.used..] {
                if instance.shown.take().is_some() {
                    *world.get_mut::<Visibility>(instance.entity).unwrap() = Visibility::Hidden;
                }
            }
        }
        if self.frame.is_multiple_of(120) {
            self.pools.retain(|_, pool| {
                if self.frame - pool.last_frame < 240 {
                    return true;
                }
                for instance in &pool.entities {
                    world.despawn(instance.entity);
                }
                false
            });
        }
        // A live resize can generate a full-resolution panel every frame.
        // Release obsolete texture bindings promptly, keeping ordinary paints warm.
        if self.frame.is_multiple_of(8) {
            self.materials.retain(|(_, texture), (_, seen)| {
                self.frame - *seen < if texture.is_some() { 8 } else { 240 }
            });
        }
    }
}

#[cfg(target_arch = "wasm32")]
impl Scene {
    pub fn clear(&mut self, world: &mut World) {
        for (_, pool) in self.pools.drain() {
            for e in pool.entities {
                world.despawn(e.entity);
            }
        }
        self.materials.clear();
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use bevy::camera::{CameraProjectionPlugin, primitives::Sphere};

    #[test]
    fn visibility_tracks_shifted_camera_edges_and_far_plane() {
        let mut app = App::new();
        app.add_plugins((CameraProjectionPlugin, StageCameraPlugin));
        let camera = app.world_mut().spawn(Camera3d::default()).id();
        let transform =
            GlobalTransform::from(Transform::from_xyz(3., 4., 5.).looking_at(Vec3::ZERO, Vec3::Y));
        for size in [UVec2::new(1920, 1080), UVec2::new(480, 640)] {
            for shift in [0.25, -0.25, 0.] {
                let view = SubCameraView {
                    full_size: size,
                    size,
                    offset: Vec2::new(shift * size.x as f32 * 0.5, 0.),
                };
                let projection = Projection::Perspective(PerspectiveProjection {
                    // During a resize the texture may still be narrower
                    // than the projected card, even with zero shift.
                    aspect_ratio: 0.90 * size.x as f32 / size.y as f32,
                    far: 50.,
                    ..default()
                });
                let clip = projection.get_clip_from_view_for_sub(&view);
                let mut settings = Camera::default();
                settings.computed.clip_from_view = clip;
                settings.sub_camera_view = Some(view);
                app.world_mut()
                    .entity_mut(camera)
                    .insert((settings, projection, transform));
                app.update();

                let frustum = app.world().get::<Frustum>(camera).unwrap();
                let visible = |x, y, z| {
                    let local = clip.inverse().project_point3(Vec3::new(x, y, z));
                    frustum.intersects_sphere(
                        &Sphere {
                            center: transform.transform_point(local).into(),
                            radius: 0.001,
                        },
                        true,
                    )
                };
                for side in [-1., 1.] {
                    assert!(visible(0.99 * side, 0.99, 0.01));
                    assert!(!visible(1.01 * side, 0., 0.01));
                    assert!(!visible(0., 1.01 * side, 0.01));
                }
                assert!(!visible(0., 0., 0.001)); // 100 m away
            }
        }
    }
}
