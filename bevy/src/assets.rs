//! Decode the portable part of Stage scenes. Named GLB roots are pivots:
//! positioning an individual part replaces its root transform. A whole model
//! retains it. Child transforms and material factors apply in both cases.
use crate::scene::{Draw, Paint};
use bevy::{
    asset::RenderAssetUsages,
    mesh::{Indices, PrimitiveTopology},
    prelude::*,
};
use std::{collections::HashMap, sync::Arc};

#[derive(Clone)]
pub struct Piece {
    id: u64,
    geometry: Arc<Mesh>,
    paint: Paint,
    pub texture: Option<Handle<Image>>,
}
impl Draw for Piece {
    fn id(&self) -> u64 {
        self.id
    }
    fn paint(&self) -> &Paint {
        &self.paint
    }
    fn mesh(&self) -> Mesh {
        self.geometry.as_ref().clone()
    }
    fn texture(&self) -> Option<Handle<Image>> {
        self.texture.clone()
    }
}
struct Part {
    name: String,
    rest: Mat4,
    local: Mat4,
    piece: Piece,
}
#[derive(Default)]
pub struct Library {
    serial: u64,
    models: HashMap<String, Vec<Part>>,
    #[cfg(target_arch = "wasm32")]
    shapes: HashMap<u32, Piece>,
}
fn matrix(a: &[f32]) -> Mat4 {
    let col = |i: usize| Vec3::from_slice(&a[i..]);
    Mat4::from_cols(
        col(0).extend(0.),
        col(3).extend(0.),
        col(6).extend(0.),
        col(9).extend(1.),
    )
}
fn rows(m: Mat4) -> [[f32; 4]; 3] {
    let m = m.transpose();
    [m.x_axis.into(), m.y_axis.into(), m.z_axis.into()]
}
pub fn light(a: &[f32]) -> [f32; 8] {
    let c = linear(&a[4..]);
    [
        a[0],
        a[1],
        a[2],
        a[3],
        c[0] * a[7],
        c[1] * a[7],
        c[2] * a[7],
        0.,
    ]
}

pub fn model_names<'a>(a: &[f32], text: &'a [u8]) -> (&'a str, &'a str) {
    let string = |i: usize| {
        let start = a[i] as usize;
        text.get(start..start.saturating_add(a[i + 1] as usize))
            .and_then(|bytes| std::str::from_utf8(bytes).ok())
            .unwrap_or("")
    };
    (string(19), string(21))
}

pub fn linear(a: &[f32]) -> [f32; 4] {
    Color::srgba(a[0], a[1], a[2], a[3])
        .to_linear()
        .to_f32_array()
}
pub fn geometry(pos: Vec<[f32; 3]>, norm: Option<Vec<[f32; 3]>>, ix: Vec<u32>) -> Mesh {
    let mut mesh = Mesh::new(
        PrimitiveTopology::TriangleList,
        RenderAssetUsages::RENDER_WORLD,
    );
    mesh.insert_attribute(Mesh::ATTRIBUTE_POSITION, pos);
    mesh.insert_indices(Indices::U32(ix));
    if let Some(norm) = norm {
        mesh.insert_attribute(Mesh::ATTRIBUTE_NORMAL, norm)
    } else {
        mesh.compute_smooth_normals()
    }
    mesh
}
impl Library {
    fn add(&mut self, mesh: Mesh) -> Piece {
        self.serial += 1;
        Piece {
            id: self.serial | (1 << 63),
            geometry: Arc::new(mesh),
            paint: Paint {
                rows: rows(Mat4::IDENTITY),
                color: [1.; 4],
                material: [0.5, 0., 0., 0.],
                extra: [0.; 4],
            },
            texture: None,
        }
    }
    #[cfg(target_arch = "wasm32")]
    pub fn clear(&mut self) {
        self.shapes.clear();
        self.models.clear();
    }
    pub fn model(&mut self, path: String, data: &[u8]) -> Result<(), String> {
        let file = gltf::Gltf::from_slice(data).map_err(|e| format!("{path}: {e}"))?;
        let bin = file.blob.as_deref().ok_or("missing GLB buffer")?;
        let scene = file
            .default_scene()
            .or_else(|| file.scenes().next())
            .ok_or("missing GLB scene")?;
        let mut parts = vec![];
        for root in scene.nodes() {
            let name = root.name().unwrap_or("").to_owned();
            let rest = Mat4::from_cols_array_2d(&root.transform().matrix());
            let mut stack = vec![(root, Mat4::IDENTITY, 0)];
            while let Some((node, local, depth)) = stack.pop() {
                if depth > 32 {
                    return Err("excessive node nesting".into());
                }
                for child in node.children() {
                    let m = Mat4::from_cols_array_2d(&child.transform().matrix());
                    stack.push((child, local * m, depth + 1));
                }
                let Some(mesh) = node.mesh() else { continue };
                for prim in mesh.primitives() {
                    if prim.mode() != gltf::mesh::Mode::Triangles {
                        continue;
                    }
                    let reader = prim.reader(|_| Some(bin));
                    let pos: Vec<_> = reader
                        .read_positions()
                        .ok_or("missing positions")?
                        .collect();
                    let ix = reader
                        .read_indices()
                        .map(|v| v.into_u32().collect())
                        .unwrap_or_else(|| (0..pos.len() as u32).collect());
                    let mut geo = geometry(pos, reader.read_normals().map(Iterator::collect), ix);
                    if let Some(c) = reader.read_colors(0) {
                        geo.insert_attribute(
                            Mesh::ATTRIBUTE_COLOR,
                            c.into_rgba_f32().collect::<Vec<_>>(),
                        )
                    }
                    let mat = prim.material();
                    let pbr = mat.pbr_metallic_roughness();
                    let mut piece = self.add(geo);
                    piece.paint.color = pbr.base_color_factor();
                    if mat.alpha_mode() != gltf::material::AlphaMode::Blend {
                        piece.paint.color[3] = 1.
                    }
                    let glow = Vec3::from_array(mat.emissive_factor()).max_element()
                        * mat.emissive_strength().unwrap_or(1.);
                    piece.paint.material =
                        [pbr.roughness_factor(), pbr.metallic_factor(), glow, 0.];
                    parts.push(Part {
                        name: name.clone(),
                        rest,
                        local,
                        piece,
                    });
                }
            }
        }
        if parts.is_empty() {
            return Err(format!("{path}: empty model"));
        }
        self.models.insert(path, parts);
        Ok(())
    }
    pub fn place(&self, path: &str, name: &str, a: &[f32], out: &mut Vec<Piece>) {
        let Some(parts) = self.models.get(path) else {
            return;
        };
        let base = matrix(a);
        let tint = linear(&a[12..]);
        for part in parts.iter().filter(|p| name.is_empty() || name == p.name) {
            let mut piece = part.piece.clone();
            let m = if name.is_empty() {
                base * part.rest
            } else {
                base
            };
            piece.paint.rows = rows(m * part.local);
            for (ch, t) in piece.paint.color.iter_mut().zip(tint) {
                *ch *= t
            }
            piece.paint.material[2] += a[18];
            piece.paint.material[3] = a[16];
            piece.paint.extra[1] = a[17];
            out.push(piece);
        }
    }
}
#[cfg(target_arch = "wasm32")]
impl Library {
    pub fn upload(&mut self, a: &[f32]) {
        let [id, n, m, ..] = *a else { return };
        let Some(verts) = a[3..].get(..(n as usize).saturating_mul(6)) else {
            return;
        };
        let ix = &a[3 + verts.len()..];
        if ix.len() != m as usize || ix.iter().any(|i| *i < 0. || *i >= n) {
            return;
        }
        let pos = verts
            .chunks_exact(6)
            .map(|v| [v[0], v[1], v[2]])
            .collect::<Vec<_>>();
        let norm = verts.chunks_exact(6).map(|v| [v[3], v[4], v[5]]).collect();
        let mesh = geometry(pos, Some(norm), ix.iter().map(|i| *i as u32).collect());
        let piece = self.add(mesh);
        self.shapes.insert(id as u32, piece);
    }
    pub fn shape(&self, a: &[f32]) -> Option<Piece> {
        let mut p = self.shapes.get(&(a[0] as u32))?.clone();
        p.paint = Paint {
            rows: rows(matrix(&a[1..])),
            color: linear(&a[13..]),
            material: [a[17], a[18], a[19], a[20]],
            extra: [a[21], a[22], a[23], 0.],
        };
        Some(p)
    }
    pub fn panel(&mut self, a: &[f32], texture: Handle<Image>) -> Piece {
        let mut p = self.shapes.get(&0).cloned().unwrap_or_else(|| {
            let p = self.add(Mesh::from(Rectangle::new(1., 1.)));
            self.shapes.insert(0, p.clone());
            p
        });
        p.paint.rows = rows(matrix(a));
        p.paint.material[3] = 7.;
        p.paint.color[3] = a[13].min(0.998);
        p.texture = Some(texture);
        p
    }
}
