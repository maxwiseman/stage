//! Simulation is a separate Bevy world. A single committed deck frame supplies
//! the set of bodies to retain, independent of cameras, layout retries and previews.
use avian3d::prelude::*;
use bevy::{prelude::*, time::TimeUpdateStrategy};
use std::{
    collections::{HashMap, HashSet},
    time::Duration,
};

const BODY: usize = 60;
const SIMULATION: usize = 61;
const LIMIT: usize = 32;
const STRIDE: usize = 11;
struct Simulation {
    app: App,
    bodies: HashMap<u32, (Entity, [f32; 5])>,
    targets: HashMap<u32, (Vec3, Quat)>,
}
impl Simulation {
    fn new() -> Self {
        let mut app = App::new();
        app.add_plugins((MinimalPlugins, TransformPlugin, PhysicsPlugins::default()))
            .insert_resource(Time::<Fixed>::from_hz(120.))
            .insert_resource(TimeUpdateStrategy::ManualDuration(Duration::ZERO));
        app.finish();
        app.cleanup();
        app.update();
        Self {
            app,
            bodies: default(),
            targets: default(),
        }
    }
    // Move the coordinate origin between steps without rebuilding the world.
    // Driven velocities use the previous target as well as the body transform.
    // Leaving either behind would turn a scenery wrap into a huge velocity.
    fn shift(&mut self, delta: Vec3) {
        let world = self.app.world_mut();
        for &(entity, _) in self.bodies.values() {
            let mut body = world.entity_mut(entity);
            body.get_mut::<Transform>().unwrap().translation += delta;
            body.get_mut::<Position>().unwrap().0 += delta;
        }
        for (target, _) in self.targets.values_mut() {
            *target += delta;
        }
    }
    fn update(&mut self, dt: f32, commands: &[[f32; 24]], out: &mut [f32]) -> usize {
        let world = self.app.world_mut();
        // Only complete fixed steps move a driven surface. At high display
        // rates (or in slow motion) a frame can contain no fixed step.
        let duration = Duration::from_secs_f32(dt.clamp(0., 0.1));
        let clock = world.resource::<Time<Fixed>>();
        let steps = (clock.overstep() + duration).as_nanos() / clock.timestep().as_nanos();
        let elapsed = steps as f32 * clock.timestep().as_secs_f32();
        // A 0.42x clock at 60Hz sometimes skips a fixed tick. Interpolate
        // the target to the actual end of the last fixed tick. Chasing the
        // entire frame target instead would make a constant drive judder.
        let fraction = if steps == 0 {
            0.
        } else {
            ((elapsed - clock.overstep().as_secs_f32()) / duration.as_secs_f32()).clamp(0., 1.)
        };
        let mut seen = HashSet::new();
        for a in commands {
            let id = a[0] as u32;
            if !seen.insert(id) {
                continue;
            }
            let shape = [a[1], a[2], a[3], a[4], a[5]];
            if let Some(&(e, old)) = self.bodies.get(&id)
                && (shape != old || a[16] != 0.)
            {
                world.despawn(e);
                self.bodies.remove(&id);
                self.targets.remove(&id);
            }
            let mass = a[12].max(0.001);
            let velocity = Vec3::from_slice(&a[9..]);
            let target = Vec3::from_slice(&a[6..]);
            let orientation = Quat::from_rotation_y(a[23]);
            let (entity, _) = *self.bodies.entry(id).or_insert_with(|| {
                let body = match a[1] as i32 {
                    1 => RigidBody::Static,
                    2 | 3 => RigidBody::Kinematic,
                    _ => RigidBody::Dynamic,
                };
                let size = Vec3::from_slice(&a[3..]).max(Vec3::splat(0.001));
                let collider = if a[2] as u32 & 1 == 1 {
                    Collider::sphere(size.x)
                } else {
                    Collider::cuboid(size.x, size.y, size.z)
                };
                let e = world
                    .spawn((
                        body,
                        collider,
                        Transform::from_translation(target).with_rotation(orientation),
                        LinearVelocity(velocity),
                        SleepingDisabled,
                    ))
                    .id();
                if a[2] >= 2. {
                    world.entity_mut(e).insert(LockedAxes::ROTATION_LOCKED);
                }
                (e, shape)
            });
            let mut e = world.entity_mut(entity);
            e.insert((
                Mass(mass),
                Friction::new(a[13].max(0.)),
                Restitution::new(a[14].clamp(0., 1.)),
                GravityScale(a[15]),
                ConstantForce(Vec3::from_slice(&a[20..])),
            ));
            if a[1] == 2. {
                e.insert(LinearVelocity(velocity));
            }
            if a[1] == 3. {
                let (from, rotation) = self
                    .targets
                    .insert(id, (target, orientation))
                    .unwrap_or((target, orientation));
                if elapsed > 0. {
                    let tr = e.get::<Transform>().unwrap();
                    let linear = (from.lerp(target, fraction) - tr.translation) / elapsed;
                    let angular = (rotation.slerp(orientation, fraction) * tr.rotation.inverse())
                        .to_scaled_axis()
                        / elapsed;
                    e.insert((LinearVelocity(linear), AngularVelocity(angular)));
                }
            }
            if a[1] == 0. {
                e.get_mut::<LinearVelocity>().unwrap().0 += Vec3::from_slice(&a[17..]) / mass;
            }
        }
        self.targets.retain(|id, _| seen.contains(id));
        self.bodies.retain(|id, (e, _)| {
            if seen.contains(id) {
                true
            } else {
                world.despawn(*e);
                false
            }
        });
        world.insert_resource(TimeUpdateStrategy::ManualDuration(duration));
        self.app.update();
        let world = self.app.world();
        // Stable wire order matters to consumers, including recordings.
        let mut ids: Vec<_> = self.bodies.keys().copied().collect();
        ids.sort_unstable();
        for (row, id) in out.chunks_exact_mut(STRIDE).zip(ids) {
            let entity = self.bodies[&id].0;
            let e = world.entity(entity);
            let tr = e.get::<Transform>().unwrap();
            row[0] = id as f32;
            // Extrapolate the unused fraction for display only. Contacts and
            // integration always use the unmodified fixed-step pose.
            let velocity = e.get::<LinearVelocity>().unwrap().0;
            let pose = tr.translation
                + velocity * world.resource::<Time<Fixed>>().overstep().as_secs_f32();
            row[1..4].copy_from_slice(&pose.to_array());
            row[4..7].copy_from_slice(&velocity.to_array());
            row[7..11].copy_from_slice(&tr.rotation.to_array());
        }
        self.bodies.len()
    }
}
thread_local! {
    static LIVE: std::cell::RefCell<HashMap<u32, Simulation>>=Default::default();
}

#[derive(Default)]
struct Step {
    key: u32,
    dt: f32,
    reset: bool,
    shift: Vec3,
    record: u32,
    sample: u32,
    commands: Vec<[f32; 24]>,
}
impl Step {
    fn submit(
        &mut self,
        worlds: &mut HashMap<u32, Simulation>,
        seen: &mut HashSet<u32>,
        out: &mut [f32],
    ) -> usize {
        if self.commands.is_empty() || (!seen.contains(&self.key) && seen.len() >= LIMIT) {
            return 0;
        }
        seen.insert(self.key);
        if self.reset {
            worlds.remove(&self.key);
        }
        let sim = worlds.entry(self.key).or_insert_with(Simulation::new);
        if self.shift != Vec3::ZERO {
            sim.shift(self.shift);
        }
        let mut poses = [0.; LIMIT * STRIDE];
        let n = sim.update(self.dt, &self.commands, &mut poses);
        self.commands.clear();
        let mut used = 0;
        for row in poses[..n * STRIDE].chunks_exact(STRIDE) {
            if used + STRIDE > out.len() {
                break;
            }
            if self.record != 0 && (self.sample == 0 || row[0] as u32 != self.record) {
                continue;
            }
            out[used..used + STRIDE].copy_from_slice(row);
            if self.record != 0 {
                out[used] = self.sample as f32
            }
            used += STRIDE;
        }
        used
    }
}

#[cfg_attr(target_arch = "wasm32", wasm_bindgen::prelude::wasm_bindgen)]
pub fn simulate(dt: f32, mut words: &[f32], out: &mut [f32]) -> usize {
    LIVE.with_borrow_mut(|worlds| {
        let mut step = Step { dt, ..default() };
        let mut used = 0;
        let mut seen = HashSet::new();
        let mut steps = 0;
        while words.len() >= 2 {
            let (op, n) = (words[0] as usize, words[1] as usize);
            words = &words[2..];
            if n > words.len() {
                break;
            }
            let args = &words[..n];
            words = &words[n..];
            match (op, n) {
                (SIMULATION, 5 | 8) if args.iter().all(|x| x.is_finite()) => {
                    if steps >= 256 {
                        break;
                    }
                    steps += 1;
                    used += step.submit(worlds, &mut seen, &mut out[used..]);
                    step.key = args[0] as u32;
                    step.dt = args[1];
                    step.reset = args[2] != 0.;
                    step.record = args[3] as u32;
                    step.sample = args[4] as u32;
                    step.shift = if n == 8 {
                        Vec3::from_slice(&args[5..])
                    } else {
                        Vec3::ZERO
                    };
                }
                (BODY, 23 | 24)
                    if step.commands.len() < LIMIT && args.iter().all(|x| x.is_finite()) =>
                {
                    let mut command = [0.; 24];
                    command[..n].copy_from_slice(args);
                    step.commands.push(command);
                }
                _ => {}
            }
        }
        used += step.submit(worlds, &mut seen, &mut out[used..]);
        worlds.retain(|id, _| seen.contains(id));
        used / STRIDE
    })
}
#[cfg(target_os = "macos")]
#[unsafe(no_mangle)]
unsafe extern "C" fn stage_simulate(dt: f32, words: *const f32, n: usize, out: *mut f32) -> u32 {
    // The host provides a completed frame and 32 writable Motion records.
    let input = if n == 0 {
        &[]
    } else {
        unsafe { std::slice::from_raw_parts(words, n) }
    };
    simulate(dt, input, unsafe {
        std::slice::from_raw_parts_mut(out, LIMIT * STRIDE)
    }) as u32
}

#[cfg(test)]
mod tests {
    use super::*;
    fn platform(grip: f32) -> [f32; 24] {
        let mut base = [0.; 24];
        base[0] = 2.;
        base[1] = 3.;
        base[3..6].copy_from_slice(&[2., 0.2, 2.]);
        base[7] = 0.9;
        base[13] = grip;
        base
    }
    fn rider(grip: f32) -> [f32; 24] {
        let mut ball = [0.; 24];
        ball[0] = 1.;
        ball[2] = 3.;
        ball[3] = 0.35;
        ball[7] = 1.35;
        ball[11] = 8.;
        ball[12] = 1.;
        ball[13] = grip;
        ball[15] = 1.;
        ball
    }
    #[test]
    fn wrapping_a_platform_preserves_contact_and_velocity() {
        let mut sim = Simulation::new();
        let mut base = platform(0.5);
        let mut ball = rider(0.5);
        let mut out = [0.; 22];
        base[8] = 47.6;
        ball[8] = base[8];
        sim.update(0., &[base, ball], &mut out);
        // Leave a fractional tick in the accumulator before crossing the seam.
        for dt in [0.017, 0.019, 0.05, 0.004, 0.016] {
            base[8] += dt * 8.;
            if base[8] > 48. {
                base[8] -= 48.;
                sim.shift(Vec3::new(0., 0., -48.));
            }
            sim.update(dt, &[base, ball], &mut out);
            assert!((out[3] - base[8]).abs() < 0.001, "{out:?}");
            assert!((out[2] - 1.35).abs() < 0.001);
            assert!((out[6] - 8.).abs() < 0.01 && (out[17] - 8.).abs() < 0.01);
        }
    }

    #[test]
    fn slow_motion_kinematics_and_roof_grip() {
        for grip in [0., 1.] {
            let mut sim = Simulation::new();
            let mut base = platform(grip);
            let ball = rider(grip);
            let mut out = [0.; 22];
            sim.update(0., &[base, ball], &mut out);
            let dt = 0.42 / 60.;
            for i in 1..=120 {
                base[8] = i as f32 * dt * 8.;
                sim.update(dt, &[base, ball], &mut out);
                if i > 1 {
                    assert!((out[17] - 8.).abs() < 0.01, "{out:?}")
                }
            }
            for i in 1..=200 {
                base[8] += (8. - 9.5 * i as f32 * dt).max(0.) * dt;
                sim.update(dt, &[base, ball], &mut out);
            }
            if grip == 0. {
                assert!(out[2] < 0. && (out[6] - 8.).abs() < 0.01)
            } else {
                assert!(out[2] > 1.3 && out[6].abs() < 0.1, "{out:?}")
            }
        }
    }

    #[test]
    fn only_grip_deflects_a_rider_on_a_turning_platform() {
        let radius = 10.;
        for grip in [0., 0.9] {
            let mut sim = Simulation::new();
            let mut base = platform(grip);
            base[3] = 20.;
            base[5] = 20.;
            let mut ball = rider(grip);
            ball[11] = 5.;
            let mut out = [0.; 22];
            sim.update(0., &[base, ball], &mut out);
            for frame in 1..=120 {
                let angle = frame as f32 / 120.;
                base[6] = radius * (1. - angle.cos());
                base[8] = radius * angle.sin();
                base[23] = angle;
                sim.update(1. / 60., &[base, ball], &mut out);
            }
            assert!((out[2] - 1.35).abs() < 0.01);
            if grip == 0. {
                assert!(out[1].abs() < 0.01 && (out[3] - 10.).abs() < 0.01);
            } else {
                assert!((out[1] - base[6]).hypot(out[3] - base[8]) < 0.1, "{out:?}");
            }
        }
    }

    #[test]
    fn drop_collide_reset_and_impulse() {
        let mut sim = Simulation::new();
        let mut ball = [0.; 24];
        ball[0] = 1.;
        ball[2] = 1.;
        ball[3] = 0.5;
        ball[7] = 3.;
        ball[12] = 2.;
        ball[15] = 1.;
        let mut floor = [0.; 24];
        floor[0] = 2.;
        floor[1] = 1.;
        floor[3..6].copy_from_slice(&[20., 1., 20.]);
        let mut out = [0.; 22];
        let get = |a: [f32; 22]| if a[0] == 1. { a[2] } else { a[13] };
        for _ in 0..120 {
            sim.update(1. / 60., &[ball, floor], &mut out);
        }
        assert!((get(out) - 1.).abs() < 0.04, "{out:?}");
        ball[16] = 1.;
        ball[17] = 6.;
        assert_eq!(sim.update(1. / 60., &[ball], &mut out), 1);
        assert!(out[2] > 2.9 && (out[4] - 3.).abs() < 0.01);
    }
}
