//! Decode the portable part of Stage scenes. Named GLB roots are pivots:
//! positioning an individual part replaces its root transform. A whole model
//! retains it. Child transforms and material factors apply in both cases.
use crate::scene::{Draw, Paint};
use bevy::{
    asset::RenderAssetUsages,
    image::{ImageAddressMode, ImageFilterMode, ImageSampler, ImageSamplerDescriptor},
    mesh::{Indices, PrimitiveTopology},
    prelude::*,
};
use gltf::texture::{MagFilter, MinFilter, WrappingMode};
use std::{collections::HashMap, io::Cursor, sync::Arc};
use wgpu::{Extent3d, TextureDimension, TextureFormat};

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
    map: Option<usize>,
}
struct Model {
    parts: Vec<Part>,
    // Browser assets can arrive before Bevy creates the world. Upload on
    // first placement, once per GLB texture, sharing handles across parts.
    maps: HashMap<usize, Image>,
}

#[derive(Default)]
pub struct Library {
    serial: u64,
    models: HashMap<String, Model>,
    panel: Option<Piece>,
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
fn base_color_map(texture: gltf::Texture, bin: &[u8]) -> Result<Image, String> {
    let gltf::image::Source::View { view, mime_type } = texture.source().source() else {
        return Err("embed the base color map in the GLB".into());
    };
    let format = match mime_type {
        "image/png" => image::ImageFormat::Png,
        "image/jpeg" => image::ImageFormat::Jpeg,
        _ => return Err(format!("unsupported base color map: {mime_type}")),
    };
    let bytes = bin
        .get(view.offset()..view.offset().saturating_add(view.length()))
        .ok_or("truncated GLB image")?;
    let mut reader = image::ImageReader::with_format(Cursor::new(bytes), format);
    let mut limits = image::Limits::default();
    limits.max_image_width = Some(8192);
    limits.max_image_height = Some(8192);
    reader.limits(limits);
    let mut pixels = reader.decode().map_err(|e| e.to_string())?.into_rgba8();
    let (width, height) = pixels.dimensions();
    let mut map = Image::new_uninit(
        Extent3d {
            width,
            height,
            depth_or_array_layers: 1,
        },
        TextureDimension::D2,
        TextureFormat::Rgba8UnormSrgb,
        RenderAssetUsages::RENDER_WORLD,
    );
    let sampler = texture.sampler();
    let address = |mode| match mode {
        WrappingMode::Repeat => ImageAddressMode::Repeat,
        WrappingMode::MirroredRepeat => ImageAddressMode::MirrorRepeat,
        WrappingMode::ClampToEdge => ImageAddressMode::ClampToEdge,
    };
    let mut settings = ImageSamplerDescriptor::linear();
    settings.address_mode_u = address(sampler.wrap_s());
    settings.address_mode_v = address(sampler.wrap_t());
    if sampler.mag_filter() == Some(MagFilter::Nearest) {
        settings.mag_filter = ImageFilterMode::Nearest;
    }
    use MinFilter::*;
    if matches!(
        sampler.min_filter(),
        Some(Nearest | NearestMipmapLinear | NearestMipmapNearest)
    ) {
        settings.min_filter = ImageFilterMode::Nearest;
    }
    if matches!(
        sampler.min_filter(),
        Some(NearestMipmapNearest | LinearMipmapNearest)
    ) {
        settings.mipmap_filter = ImageFilterMode::Nearest;
    }
    map.sampler = ImageSampler::Descriptor(settings);
    let mut data = Vec::new();
    if !matches!(sampler.min_filter(), Some(Nearest | Linear)) {
        while pixels.width() > 1 || pixels.height() > 1 {
            data.extend_from_slice(&pixels);
            pixels = image::imageops::thumbnail(
                &pixels,
                (pixels.width() / 2).max(1),
                (pixels.height() / 2).max(1),
            );
            map.texture_descriptor.mip_level_count += 1;
        }
    }
    map.data = Some(if data.is_empty() {
        pixels.into_raw()
    } else {
        data.extend_from_slice(&pixels);
        data
    });
    Ok(map)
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
        let mut maps = HashMap::new();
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
                    let reader = prim.reader(|buffer| (buffer.index() == 0).then_some(bin));
                    let pos: Vec<_> = reader
                        .read_positions()
                        .ok_or("missing positions")?
                        .collect();
                    let ix: Vec<u32> = reader
                        .read_indices()
                        .map(|v| v.into_u32().collect())
                        .unwrap_or_else(|| (0..pos.len() as u32).collect());
                    if ix.iter().any(|i| *i as usize >= pos.len()) {
                        return Err("GLB vertex index out of bounds".into());
                    }
                    let mut geo = geometry(pos, reader.read_normals().map(Iterator::collect), ix);
                    if let Some(c) = reader.read_colors(0) {
                        geo.insert_attribute(
                            Mesh::ATTRIBUTE_COLOR,
                            c.into_rgba_f32().collect::<Vec<_>>(),
                        )
                    }
                    let mat = prim.material();
                    let pbr = mat.pbr_metallic_roughness();
                    let map = if let Some(info) = pbr.base_color_texture() {
                        let uv = reader
                            .read_tex_coords(info.tex_coord())
                            .ok_or("missing texture coordinates")?
                            .into_f32()
                            .collect::<Vec<_>>();
                        if uv.len() != geo.count_vertices() {
                            return Err("incomplete GLB texture coordinates".into());
                        }
                        geo.insert_attribute(Mesh::ATTRIBUTE_UV_0, uv);
                        let index = info.texture().index();
                        if let std::collections::hash_map::Entry::Vacant(entry) = maps.entry(index)
                        {
                            entry.insert(base_color_map(info.texture(), bin)?);
                        }
                        Some(index)
                    } else {
                        None
                    };
                    let mut piece = self.add(geo);
                    piece.paint.extra[2] = mat
                        .extension_value("KHR_materials_clearcoat")
                        .and_then(|ext| ext.get("clearcoatFactor"))
                        .and_then(|v| v.as_f64())
                        .unwrap_or_default() as f32;
                    piece.paint.color = pbr.base_color_factor();
                    match mat.alpha_mode() {
                        gltf::material::AlphaMode::Opaque => piece.paint.color[3] = 1.,
                        gltf::material::AlphaMode::Blend => piece.paint.extra[3] = -1.,
                        gltf::material::AlphaMode::Mask => {
                            piece.paint.extra[3] = mat.alpha_cutoff().unwrap_or(0.5)
                        }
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
                        map,
                    });
                }
            }
        }
        if parts.is_empty() {
            return Err(format!("{path}: empty model"));
        }
        self.models.insert(path, Model { parts, maps });
        Ok(())
    }
    pub fn place(
        &mut self,
        images: &mut Assets<Image>,
        path: &str,
        name: &str,
        a: &[f32],
        out: &mut Vec<Piece>,
    ) {
        let Some(model) = self.models.get_mut(path) else {
            return;
        };
        if !model.maps.is_empty() {
            let handles: HashMap<_, _> = model
                .maps
                .drain()
                .map(|(id, map)| (id, images.add(map)))
                .collect();
            for part in &mut model.parts {
                part.piece.texture = part.map.map(|id| handles[&id].clone());
            }
        }
        let base = matrix(a);
        let tint = linear(&a[12..]);
        for part in model
            .parts
            .iter()
            .filter(|p| name.is_empty() || name == p.name)
        {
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
}
impl Library {
    pub fn panel(&mut self, a: &[f32], texture: Handle<Image>) -> Piece {
        let mut p = self.panel.clone().unwrap_or_else(|| {
            let p = self.add(Mesh::from(Rectangle::new(1., 1.)));
            self.panel = Some(p.clone());
            p
        });
        p.paint.rows = rows(matrix(a));
        p.paint.material[3] = 7.;
        p.paint.color = [a[14], a[14], a[14], a[13]];
        p.paint.extra[3] = -1.; // The layer itself may have transparent pixels.
        p.texture = Some(texture);
        p
    }
}
