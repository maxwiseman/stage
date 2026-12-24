//! Inertia's sky gradient and ground detail, rendered as Bevy materials.
use bevy::{
    asset::RenderAssetUsages,
    image::{ImageAddressMode, ImageSampler, ImageSamplerDescriptor},
    light::NotShadowCaster,
    mesh::VertexAttributeValues,
    prelude::*,
};
use wgpu::{Extent3d, TextureDimension, TextureFormat};

pub struct Sky {
    entity: Entity,
    mesh: Handle<Mesh>,
    palette: Option<[f32; 6]>,
}

impl Sky {
    pub fn new(world: &mut World, layer: bevy::camera::visibility::RenderLayers) -> Self {
        let mesh = world
            .resource_mut::<Assets<Mesh>>()
            .add(Sphere::new(1.).mesh().uv(64, 48));
        let material = world
            .resource_mut::<Assets<StandardMaterial>>()
            .add(StandardMaterial {
                unlit: true,
                fog_enabled: false,
                cull_mode: None,
                ..default()
            });
        let entity = world
            .spawn((
                Mesh3d(mesh.clone()),
                layer,
                MeshMaterial3d(material),
                NotShadowCaster,
            ))
            .id();
        Self {
            entity,
            mesh,
            palette: None,
        }
    }

    pub fn set(&mut self, world: &mut World, eye: Vec3, a: &[f32; 52]) {
        world.entity_mut(self.entity).insert((
            Transform::from_translation(eye).with_scale(Vec3::splat(a[39] * 0.98)),
            if a[37] > 0.5 {
                Visibility::Hidden
            } else {
                Visibility::Visible
            },
        ));
        let palette: [f32; 6] = a[24..30].try_into().unwrap();
        if self.palette == Some(palette) {
            return;
        }
        self.palette = Some(palette);
        let mut assets = world.resource_mut::<Assets<Mesh>>();
        let mesh = assets.get_mut(&self.mesh).unwrap();
        let Some(VertexAttributeValues::Float32x3(points)) =
            mesh.attribute(Mesh::ATTRIBUTE_POSITION)
        else {
            return;
        };
        let sky = Color::srgb(a[24], a[25], a[26]).to_linear();
        let haze = Color::srgb(a[27], a[28], a[29]).to_linear();
        let colors: Vec<_> = points
            .iter()
            .map(|p| {
                let c = haze.mix(&sky, p[1].max(0.).powf(0.65));
                [c.red, c.green, c.blue, 1.]
            })
            .collect();
        mesh.insert_attribute(Mesh::ATTRIBUTE_COLOR, colors);
    }
}

// A seamless mip chain prevents the road and verge from shimmering as
// the camera flies away. Each tile spans 8m, a divisor of the drive loop.
pub fn surface_texture(world: &mut World, lawn: bool) -> Handle<Image> {
    let side = 512u32;
    let mut pixels = Vec::new();
    let mut state = 137u32;
    let mut random = || {
        state ^= state << 13;
        state ^= state >> 17;
        state ^= state << 5;
        state as f32 / u32::MAX as f32
    };
    for y in 0..side {
        for x in 0..side {
            let u = x as f32 * std::f32::consts::TAU / side as f32;
            let v = y as f32 * std::f32::consts::TAU / side as f32;
            let broad = (3. * u + (4. * v).cos()).sin() * (2. * v + u).cos();
            let grain = random() - 0.5;
            let value = if lawn {
                179. + 19. * broad + 69. * grain
            } else {
                217. + 8. * broad + 42. * grain
            };
            let value = value.clamp(0., 255.) as u8;
            pixels.extend([value, value, value, 255]);
        }
    }
    if lawn {
        // Narrow streaks give the turf direction at close range.
        for _ in 0..13000 {
            let x = (random() * side as f32) as u32;
            let y = (random() * side as f32) as u32;
            let length = 2 + (random() * 6.) as u32;
            let tilt = (random() - 0.5) * 1.4;
            for j in 0..length {
                let col = (x as i32 + (tilt * j as f32) as i32).rem_euclid(side as i32) as u32;
                let i = (4 * ((y + j) % side * side + col)) as usize;
                let c = (115 + 140 * j / length) as u8;
                pixels[i..i + 3].copy_from_slice(&[c, c, c.saturating_sub(20)]);
            }
        }
    }
    let mut image = Image::new(
        Extent3d {
            width: side,
            height: side,
            depth_or_array_layers: 1,
        },
        TextureDimension::D2,
        pixels,
        TextureFormat::Rgba8Unorm,
        RenderAssetUsages::RENDER_WORLD,
    );
    let data = image.data.as_mut().unwrap();
    let mut start = 0;
    let mut width = side as usize;
    while width > 1 {
        let next = data.len();
        for y in (0..width).step_by(2) {
            for x in (0..width).step_by(2) {
                for k in 0..4 {
                    let i = start + (y * width + x) * 4 + k;
                    let sum: u32 = [i, i + 4, i + width * 4, i + width * 4 + 4]
                        .into_iter()
                        .map(|n| data[n] as u32)
                        .sum();
                    data.push(((sum + 2) / 4) as u8);
                }
            }
        }
        start = next;
        width /= 2;
        image.texture_descriptor.mip_level_count += 1;
    }
    image.sampler = ImageSampler::Descriptor(ImageSamplerDescriptor {
        address_mode_u: ImageAddressMode::Repeat,
        address_mode_v: ImageAddressMode::Repeat,
        ..ImageSamplerDescriptor::linear()
    });
    world.resource_mut::<Assets<Image>>().add(image)
}
