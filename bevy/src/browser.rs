//! Bevy owns the browser's GPU and animation loop. Keep the last complete
//! frame until a fresh one arrives. Mesh uploads are independent of dropped frames.
use crate::{
    assets::{Library, Piece, light, model_names},
    scene::{Draw, Environment, Scene},
};
use bevy::{
    asset::RenderAssetUsages,
    camera::Viewport,
    prelude::*,
    render::{
        Render, RenderApp, RenderSystems, render_asset::RenderAssets, renderer::RenderQueue,
        texture::GpuImage,
    },
    window::WindowResolution,
};
use std::{cell::RefCell, collections::HashMap};
use wasm_bindgen::prelude::*;
use wgpu::{Extent3d, TextureDimension, TextureFormat};

#[derive(Default)]
struct Player {
    library: Library,
    scenes: Vec<Scene>,
    handles: HashMap<u32, (Handle<Image>, Extent3d)>,
    images: HashMap<u32, Image>,
    updates: HashMap<AssetId<Image>, Vec<u8>>,
    pending: Option<(Vec<f32>, Vec<u8>)>,
    reset: bool,
}
thread_local! {static PLAYER:RefCell<Player>=RefCell::new(Player::default());}

#[wasm_bindgen]
pub fn start() {
    let mut app = App::new();
    app.add_plugins(DefaultPlugins.set(WindowPlugin {
        primary_window: Some(Window {
            canvas: Some("#world".into()),
            resolution: WindowResolution::new(1280, 720).with_scale_factor_override(1.),
            prevent_default_event_handling: false,
            ..default()
        }),
        ..default()
    }))
    .add_plugins(crate::scene::StageCameraPlugin)
    .add_systems(Update, render);
    app.sub_app_mut(RenderApp).add_systems(
        Render,
        refresh_layers.in_set(RenderSystems::PrepareResources),
    );
    app.run();
}

// Replacing an Image at the same asset id leaves existing material bindings
// sampling the old allocation. Write new pixels to the bound texture instead.
fn refresh_layers(images: Res<RenderAssets<GpuImage>>, queue: Res<RenderQueue>) {
    PLAYER.with_borrow_mut(|p| {
        p.updates.retain(|id, pixels| {
            let Some(image) = images.get(*id) else {
                return true;
            };
            queue.write_texture(
                image.texture.as_image_copy(),
                pixels,
                wgpu::TexelCopyBufferLayout {
                    offset: 0,
                    bytes_per_row: Some(4 * image.size.width),
                    rows_per_image: None,
                },
                image.size,
            );
            false
        });
    });
}

#[wasm_bindgen]
pub fn reset_assets() {
    PLAYER.with_borrow_mut(|p| {
        p.library.clear();
        p.images.clear();
        p.updates.clear();
        p.handles.clear();
        p.pending = None;
        p.reset = true;
    });
}
#[wasm_bindgen]
pub fn model(path: String, bytes: &[u8]) -> Result<(), String> {
    PLAYER.with_borrow_mut(|p| p.library.model(path, bytes))
}
#[wasm_bindgen]
pub fn mesh(a: &[f32]) {
    PLAYER.with_borrow_mut(|p| p.library.upload(a));
}
#[wasm_bindgen]
pub fn bitmap(id: u32, w: u32, h: u32, pixels: Vec<u8>) {
    if w == 0 || h == 0 || w > 8192 || h > 8192 || pixels.len() != w as usize * h as usize * 4 {
        return;
    }
    let image = Image::new(
        Extent3d {
            width: w,
            height: h,
            depth_or_array_layers: 1,
        },
        TextureDimension::D2,
        pixels,
        TextureFormat::Rgba8UnormSrgb,
        RenderAssetUsages::RENDER_WORLD,
    );
    PLAYER.with_borrow_mut(|p| {
        p.images.insert(id, image);
    });
}
#[wasm_bindgen]
pub fn present(words: Vec<f32>, text: Vec<u8>) {
    PLAYER.with_borrow_mut(|p| p.pending = Some((words, text)));
}
fn render(world: &mut World) {
    PLAYER.with_borrow_mut(|p| {
        let Some((words, text)) = p.pending.take() else {
            return;
        };
        if p.reset {
            for s in &mut p.scenes {
                s.clear(world)
            }
            p.reset = false;
        }
        let window = world.query::<&Window>().single(world).unwrap();
        let full = window.physical_size();
        if full.min_element() == 0 {
            return;
        }
        let mut images = world.resource_mut::<Assets<Image>>();
        for (id, mut image) in p.images.drain() {
            let size = image.texture_descriptor.size;
            if let Some((handle, old_size)) = p.handles.get(&id) {
                if *old_size == size {
                    p.updates.insert(handle.id(), image.data.take().unwrap());
                    continue;
                }
                p.updates.remove(&handle.id());
            }
            // A resized layer needs a new texture and material binding.
            p.handles.insert(id, (images.add(image), size));
        }
        let mut slot = 0;
        let mut settings = None;
        let mut items: Vec<Piece> = vec![];
        let mut env = Environment::default();
        let mut rest = words.as_slice();
        while rest.len() >= 2 {
            let (op, n) = (rest[0] as u32, rest[1] as usize);
            rest = &rest[2..];
            if n > rest.len() {
                break;
            }
            let a = &rest[..n];
            rest = &rest[n..];
            match op {
                30 if n == 52 => {
                    settings = Some(<&[f32; 52]>::try_from(a).unwrap());
                    items.clear();
                    env = Environment::default();
                }
                31 if n == 24 => items.extend(p.library.shape(a)),
                32 if n == 8 && env.lights.len() < 16 => env.lights.push(light(a)),
                38 => env.grass = a.try_into().ok(),
                35 if n == 15 => {
                    if let Some((t, _)) = p.handles.get(&(a[12] as u32)) {
                        items.push(p.library.panel(a, t.clone()))
                    }
                }
                37 if n == 24 => {
                    let (path, name) = model_names(a, &text);
                    p.library.place(
                        &mut world.resource_mut::<Assets<Image>>(),
                        path,
                        name,
                        a,
                        &mut items,
                    )
                }
                36 if slot < 8 => {
                    let Some(a) = settings.take() else { continue };
                    let scale = full.as_vec2() / Vec2::new(1920., 1080.);
                    let pos = (Vec2::from_slice(a) * scale).round().as_uvec2().min(full);
                    let size = (Vec2::from_slice(&a[2..]) * scale)
                        .round()
                        .as_uvec2()
                        .min(full - pos);
                    if size.min_element() < 2 {
                        continue;
                    }
                    if slot == p.scenes.len() {
                        p.scenes.push(Scene::new(world, slot))
                    }
                    let s = &mut p.scenes[slot];
                    s.sync(world, size, a, items.iter().map(|p| p as &dyn Draw), &env);
                    let mut camera = world.get_mut::<Camera>(s.camera).unwrap();
                    camera.is_active = true;
                    camera.order = slot as isize;
                    camera.viewport = Some(Viewport {
                        physical_position: pos,
                        physical_size: size,
                        ..default()
                    });
                    slot += 1;
                }
                _ => {}
            }
        }
        for s in &p.scenes[slot..] {
            world.get_mut::<Camera>(s.camera).unwrap().is_active = false;
        }
    });
}
