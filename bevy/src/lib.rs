//! Portable asset and scene adapters.
//! Stage's shared scene renderer and fixed-step simulation. The platform
//! adapters own the app runner and devices, never the simulation clock.
mod assets;
#[cfg(target_arch = "wasm32")]
mod browser;
#[cfg(target_os = "macos")]
mod metal;
mod physics;
mod scene;
mod scenery;
