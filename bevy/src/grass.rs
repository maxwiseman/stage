//! Near-field blades over the tiled ground material. Cache four-metre patches
//! so a moving camera only generates the strip entering view. Projecting bare
//! triangles onto the planting grid keeps roads clear, including curved edges.
use crate::scene::Draw;
use bevy::{
    asset::RenderAssetUsages, camera::visibility::RenderLayers, light::NotShadowCaster,
    mesh::PrimitiveTopology, prelude::*,
};
use std::{
    collections::HashMap,
    hash::{DefaultHasher, Hash, Hasher},
};

const SIDE: usize = 40;
const WIDTH: f32 = 4.;
const STEP: f32 = WIDTH / SIDE as f32;

struct Tile {
    entity: Option<Entity>,
    seen: u64,
}

#[derive(Default)]
pub struct Grass {
    tiles: HashMap<(u64, IVec2), Tile>,
    material: Option<Handle<StandardMaterial>>,
    footprint: Option<(u64, Vec<[Vec2; 3]>)>,
}

impl Grass {
    pub fn sync(
        &mut self,
        world: &mut World,
        layer: &RenderLayers,
        frame: u64,
        a: &[f32; 52],
        lawn: Option<[f32; 5]>,
        bare: &[&dyn Draw],
    ) {
        let eye = Vec3::from_slice(&a[6..]);
        let [y, height, r, g, b] = lawn.unwrap_or_default();
        let altitude = (eye.y - y).abs();
        if height > 0. && altitude < 15. {
            let color = Color::srgb(r, g, b);
            let mut materials = world.resource_mut::<Assets<StandardMaterial>>();
            let material = self.material.get_or_insert_with(|| {
                materials.add(StandardMaterial {
                    base_color: color,
                    perceptual_roughness: 1.,
                    cull_mode: None,
                    ..default()
                })
            });
            if materials.get(&*material).unwrap().base_color != color {
                materials.get_mut(&*material).unwrap().base_color = color;
            }
            let mut signature = DefaultHasher::new();
            for draw in bare {
                draw.id().hash(&mut signature);
                draw.paint()
                    .rows
                    .map(|row| row.map(f32::to_bits))
                    .hash(&mut signature);
            }
            // The road loops in the deck's coordinates. Seed the blades in
            // the unwrapped coordinates so they survive the same jump.
            a[51].to_bits().hash(&mut signature);
            let layout = signature.finish();
            let forward = (Vec3::from_slice(&a[9..]) - eye).normalize_or_zero().xz();
            let center = eye.xz() + forward * WIDTH;
            let tile = (center / WIDTH).floor().as_ivec2();
            for z in -2..=2 {
                for x in -2..=2 {
                    let cell = tile + IVec2::new(x, z);
                    let origin = cell.as_vec2() * WIDTH;
                    let distance = (origin + Vec2::splat(WIDTH * 0.5)).distance(center);
                    let fade =
                        ((10. - distance) / 4.).clamp(0., 1.) * ((15. - altitude) / 6.).min(1.);
                    if fade <= 0. {
                        continue;
                    }
                    let patch = self.tiles.entry((layout, cell)).or_insert_with(|| {
                        // Reproject roads only when the mesh ids or transforms
                        // change, not every time the camera crosses a tile.
                        if self
                            .footprint
                            .as_ref()
                            .is_none_or(|(key, _)| *key != layout)
                        {
                            self.footprint = Some((layout, project(bare)));
                        }
                        let triangles = &self.footprint.as_ref().unwrap().1;
                        let entity = blades(origin, a[51], triangles).map(|mesh| {
                            let handle = world.resource_mut::<Assets<Mesh>>().add(mesh);
                            world
                                .spawn((
                                    Mesh3d(handle),
                                    MeshMaterial3d(material.clone()),
                                    layer.clone(),
                                    NotShadowCaster,
                                ))
                                .id()
                        });
                        Tile {
                            entity,
                            seen: frame,
                        }
                    });
                    patch.seen = frame;
                    if let Some(id) = patch.entity {
                        let mut e = world.entity_mut(id);
                        e.get_mut::<Visibility>()
                            .unwrap()
                            .set_if_neq(Visibility::Visible);
                        let transform = Transform::from_xyz(origin.x, y, origin.y)
                            .with_scale(Vec3::new(1., height * fade, 1.));
                        e.get_mut::<Transform>().unwrap().set_if_neq(transform);
                    }
                }
            }
        }
        self.tiles.retain(|_, tile| {
            if tile.seen == frame {
                return true;
            }
            if frame - tile.seen > 12 {
                if let Some(id) = tile.entity {
                    world.despawn(id);
                }
                return false;
            }
            if let Some(id) = tile.entity {
                world
                    .get_mut::<Visibility>(id)
                    .unwrap()
                    .set_if_neq(Visibility::Hidden);
            }
            true
        });
    }
}

fn project(bare: &[&dyn Draw]) -> Vec<[Vec2; 3]> {
    let mut out = Vec::new();
    for draw in bare {
        let [x, _, z] = draw.paint().rows;
        let mesh = draw.mesh();
        if let Ok(triangles) = mesh.triangles() {
            out.extend(triangles.map(|tri| {
                tri.vertices.map(|v| {
                    let p = v.extend(1.);
                    Vec2::new(p.dot(x.into()), p.dot(z.into()))
                })
            }));
        }
    }
    out
}

fn blades(origin: Vec2, drift: f32, triangles: &[[Vec2; 3]]) -> Option<Mesh> {
    let mut state = (origin.x as i32 as u32).wrapping_mul(747796405)
        ^ ((origin.y + drift) as i32 as u32).wrapping_mul(2891336453)
        ^ 1729;
    let mut random = || {
        state ^= state << 13;
        state ^= state >> 17;
        state ^= state << 5;
        state as f32 / u32::MAX as f32
    };
    let mut roots = [Vec2::ZERO; SIDE * SIDE];
    for (i, point) in roots.iter_mut().enumerate() {
        *point = Vec2::new((i % SIDE) as f32 + random(), (i / SIDE) as f32 + random()) * STEP;
    }
    // Visit only cells inside each triangle's bounding box.
    let mut covered = [false; SIDE * SIDE];
    for &[a, b, c] in triangles {
        let min = a.min(b).min(c) - origin;
        let max = a.max(b).max(c) - origin;
        if min.max_element() >= WIDTH || max.min_element() <= 0. {
            continue;
        }
        let lo = (min / STEP).floor().as_uvec2();
        let hi = (max / STEP)
            .ceil()
            .as_uvec2()
            .min(UVec2::splat(SIDE as u32));
        let area = (b - a).perp_dot(c - a);
        if area.abs() < 1e-8 {
            continue;
        }
        for z in lo.y..hi.y {
            for x in lo.x..hi.x {
                let i = z as usize * SIDE + x as usize;
                let v = origin + roots[i] - a;
                let u = v.perp_dot(c - a) / area;
                let w = (b - a).perp_dot(v) / area;
                covered[i] |= u >= 0. && w >= 0. && u + w <= 1.;
            }
        }
    }
    let count = 3 * covered.iter().filter(|hidden| !**hidden).count();
    if count == 0 {
        return None;
    }
    let mut points = Vec::with_capacity(count);
    let mut colors = Vec::with_capacity(count);
    for (root, hidden) in roots.into_iter().zip(covered) {
        let wide = Vec2::from_angle(random() * std::f32::consts::TAU) * 0.012;
        let tall = 0.55 + random() * 0.7;
        let lean = wide.perp() * (random() - 0.5) * 6.;
        if hidden {
            continue;
        }
        for (p, h, v) in [
            (root - wide, 0., 0.45),
            (root + wide, 0., 0.45),
            (root + lean, tall, 1.3),
        ] {
            points.push([p.x, h, p.y]);
            colors.push([v, v, v, 1.0f32]);
        }
    }
    let mut mesh = Mesh::new(
        PrimitiveTopology::TriangleList,
        RenderAssetUsages::RENDER_WORLD,
    );
    mesh.insert_attribute(Mesh::ATTRIBUTE_NORMAL, vec![[0., 1., 0.]; points.len()]);
    mesh.insert_attribute(Mesh::ATTRIBUTE_POSITION, points);
    mesh.insert_attribute(Mesh::ATTRIBUTE_COLOR, colors);
    Some(mesh)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn bare_surfaces_exclude_blades_on_both_windings() {
        let corners = [
            Vec2::ZERO,
            Vec2::X * WIDTH,
            Vec2::splat(WIDTH),
            Vec2::Y * WIDTH,
        ];
        let [a, b, c, d] = corners;
        assert!(blades(a, 0., &[[a, b, c], [a, d, c]]).is_none());
        assert!(blades(a, 0., &[[a, b, c]]).is_some());
    }
}
