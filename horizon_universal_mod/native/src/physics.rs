//! Pure Rust physics and shape generation for the Horizon Universal remote.
//!
//! Nothing here knows about Minecraft or the JVM: every function takes plain numbers and
//! returns flat vectors, so it can be unit tested and called through JNI (see `lib.rs`).
//! Coordinates are in blocks, velocities in blocks per game tick (20 ticks = 1 second).

/// Small, fast, deterministic RNG (SplitMix64). Deterministic so a given seed always gives
/// the same volcano / wave, which keeps multiplayer and replays consistent.
#[derive(Clone, Debug)]
pub struct Rng(u64);

impl Rng {
    pub fn new(seed: u64) -> Self {
        Rng(seed ^ 0x9E37_79B9_7F4A_7C15)
    }

    pub fn next_u64(&mut self) -> u64 {
        self.0 = self.0.wrapping_add(0x9E37_79B9_7F4A_7C15);
        let mut z = self.0;
        z = (z ^ (z >> 30)).wrapping_mul(0xBF58_476D_1CE4_E5B9);
        z = (z ^ (z >> 27)).wrapping_mul(0x94D0_49BB_1331_11EB);
        z ^ (z >> 31)
    }

    /// Uniform in [0, 1).
    pub fn f64(&mut self) -> f64 {
        (self.next_u64() >> 11) as f64 / (1u64 << 53) as f64
    }

    /// Uniform in [lo, hi).
    pub fn range(&mut self, lo: f64, hi: f64) -> f64 {
        lo + (hi - lo) * self.f64()
    }
}

/// Hash based 2D value noise in [0, 1], smooth between integer lattice points.
pub fn value_noise(x: f64, z: f64, seed: u64) -> f64 {
    fn lattice(ix: i64, iz: i64, seed: u64) -> f64 {
        let mut r = Rng::new(seed ^ (ix as u64).wrapping_mul(0x632B_E59B_D9B4_E019) ^ (iz as u64).wrapping_mul(0x8CB9_2BA7_2F3D_8DD7));
        r.f64()
    }
    let (x0, z0) = (x.floor(), z.floor());
    let (fx, fz) = (x - x0, z - z0);
    let (sx, sz) = (fx * fx * (3.0 - 2.0 * fx), fz * fz * (3.0 - 2.0 * fz));
    let (ix, iz) = (x0 as i64, z0 as i64);
    let a = lattice(ix, iz, seed);
    let b = lattice(ix + 1, iz, seed);
    let c = lattice(ix, iz + 1, seed);
    let d = lattice(ix + 1, iz + 1, seed);
    let top = a + (b - a) * sx;
    let bottom = c + (d - c) * sx;
    top + (bottom - top) * sz
}

/// Fractal (3 octave) noise in roughly [0, 1].
pub fn fbm(x: f64, z: f64, seed: u64) -> f64 {
    let mut sum = 0.0;
    let mut amp = 0.5;
    let mut freq = 1.0;
    for octave in 0..3u64 {
        sum += amp * value_noise(x * freq, z * freq, seed.wrapping_add(octave * 1013));
        amp *= 0.5;
        freq *= 2.0;
    }
    sum / 0.875
}

fn clamp_len(v: [f64; 3], max: f64) -> [f64; 3] {
    let len = (v[0] * v[0] + v[1] * v[1] + v[2] * v[2]).sqrt();
    if len > max && len > 0.0 {
        let k = max / len;
        [v[0] * k, v[1] * k, v[2] * k]
    } else {
        v
    }
}

// ---------------------------------------------------------------------------------------------
// Black hole
// ---------------------------------------------------------------------------------------------

/// Velocity change for every entity around a black hole.
///
/// `positions` is a flat list `x, y, z` per entity. Returns `dvx, dvy, dvz, consumed` per entity,
/// where `consumed` is 1.0 when the entity crossed the event horizon and should be destroyed.
/// Gravity follows an inverse square law, softened near the centre, with a tangential swirl
/// so things spiral in like an accretion disk instead of falling straight.
pub fn black_hole_forces(positions: &[f64], center: [f64; 3], mass: f64, horizon: f64) -> Vec<f64> {
    let mut out = Vec::with_capacity(positions.len() / 3 * 4);
    for p in positions.chunks_exact(3) {
        let d = [center[0] - p[0], center[1] - p[1], center[2] - p[2]];
        let dist2 = d[0] * d[0] + d[1] * d[1] + d[2] * d[2];
        let dist = dist2.sqrt().max(1e-6);
        if dist <= horizon {
            out.extend_from_slice(&[0.0, 0.0, 0.0, 1.0]);
            continue;
        }
        let accel = mass / dist2.max(1.0);
        let n = [d[0] / dist, d[1] / dist, d[2] / dist];
        // Swirl: perpendicular to the radial direction in the horizontal plane.
        let swirl = [-n[2], 0.0, n[0]];
        let swirl_k = 0.45 * accel;
        let dv = [
            n[0] * accel + swirl[0] * swirl_k,
            n[1] * accel + 0.02, // tiny lift so things do not just drag on the ground
            n[2] * accel + swirl[2] * swirl_k,
        ];
        let dv = clamp_len(dv, 1.5);
        out.extend_from_slice(&[dv[0], dv[1], dv[2], 0.0]);
    }
    out
}

/// Random block offsets inside a ball of `radius` for the black hole to devour this tick.
/// Returns flat `dx, dy, dz` triples, at most `budget` of them, closer blocks more likely.
pub fn black_hole_blocks(radius: f64, budget: usize, seed: u64) -> Vec<i32> {
    let mut rng = Rng::new(seed);
    let mut out = Vec::with_capacity(budget * 3);
    let r = radius.max(1.0);
    for _ in 0..budget {
        // Biased toward the centre: r * u^0.6 instead of the uniform-volume u^(1/3).
        let dir = random_unit(&mut rng);
        let rr = r * rng.f64().powf(0.6);
        out.push((dir[0] * rr).round() as i32);
        out.push((dir[1] * rr).round() as i32);
        out.push((dir[2] * rr).round() as i32);
    }
    out
}

fn random_unit(rng: &mut Rng) -> [f64; 3] {
    let z = rng.range(-1.0, 1.0);
    let t = rng.range(0.0, std::f64::consts::TAU);
    let s = (1.0 - z * z).sqrt();
    [s * t.cos(), z, s * t.sin()]
}

/// Points on a flat, rotating accretion disk for particles: flat `x, y, z` offsets.
pub fn accretion_disk(inner: f64, outer: f64, count: usize, tick: u64, seed: u64) -> Vec<f64> {
    let mut rng = Rng::new(seed);
    let mut out = Vec::with_capacity(count * 3);
    for _ in 0..count {
        let r = rng.range(inner, outer);
        // Keplerian-ish: inner rings spin faster.
        let speed = 0.6 / r.max(0.5).sqrt();
        let a = rng.range(0.0, std::f64::consts::TAU) + tick as f64 * speed;
        out.push(r * a.cos());
        out.push(rng.range(-0.15, 0.15) * r * 0.2);
        out.push(r * a.sin());
    }
    out
}

// ---------------------------------------------------------------------------------------------
// Tsunami
// ---------------------------------------------------------------------------------------------

/// The front of a tsunami wave at `step` blocks from where it started, in wave-local coords.
///
/// Returns flat `forward, lateral, up` triples. `forward` is along the travel direction,
/// `lateral` across it, `up` is measured from the ground of that column. The wave is tallest in
/// the middle, tapers to the sides, grows in the first steps then slowly loses height,
/// and its crest curls forward.
pub fn tsunami_front(step: i32, half_width: i32, max_height: i32, seed: u64) -> Vec<i32> {
    let mut out = Vec::new();
    if step < 0 {
        return out;
    }
    let grow = ((step as f64) / 6.0).min(1.0);
    let decay = (1.0 - (step as f64) / 160.0).max(0.25);
    let peak = max_height as f64 * grow * decay;
    for lateral in -half_width..=half_width {
        let side = lateral as f64 / half_width.max(1) as f64;
        let ripple = 0.85 + 0.3 * value_noise(lateral as f64 * 0.15, step as f64 * 0.1, seed);
        let h = (peak * (1.0 - side * side * 0.7) * ripple).round() as i32;
        if h <= 0 {
            continue;
        }
        // Three block thick body; the crest leans one block further forward.
        for thickness in 0..3 {
            let f = step - thickness;
            if f < 0 {
                continue;
            }
            for up in 0..h {
                out.extend_from_slice(&[f, lateral, up]);
            }
        }
        if h >= 4 {
            out.extend_from_slice(&[step + 1, lateral, h - 1]);
            out.extend_from_slice(&[step + 1, lateral, h - 2]);
        }
    }
    out
}

/// Push given to entities hit by the wave: `forward, up` speed for a wave of this height.
pub fn tsunami_push(height: f64) -> [f64; 2] {
    let forward = (0.25 + height * 0.06).min(1.4);
    [forward, 0.18 + height * 0.01]
}

// ---------------------------------------------------------------------------------------------
// Volcano
// ---------------------------------------------------------------------------------------------

/// Block materials the volcano generator uses. Java maps these to Minecraft blocks.
pub mod material {
    pub const STONE: i32 = 0; // basalt / blackstone mix
    pub const BLACKSTONE: i32 = 1;
    pub const MAGMA: i32 = 2;
    pub const LAVA: i32 = 3;
    pub const OBSIDIAN: i32 = 4;
    pub const AIR: i32 = 5;
}

/// A whole volcano as flat `dx, dy, dz, material` quads, sorted bottom-up so it can be built
/// over several ticks and look like it rises out of the ground.
pub fn volcano(radius: i32, height: i32, seed: u64) -> Vec<i32> {
    use material::*;
    let mut rng = Rng::new(seed);
    let r = radius.max(4) as f64;
    let crater = (r * 0.2).max(2.0);
    let mut out = Vec::new();
    for dx in -radius..=radius {
        for dz in -radius..=radius {
            let dist = ((dx * dx + dz * dz) as f64).sqrt();
            // Bumpy, non circular outline.
            let wobble = 0.85 + 0.3 * fbm(dx as f64 * 0.12, dz as f64 * 0.12, seed);
            let edge = r * wobble;
            if dist > edge {
                continue;
            }
            let t = 1.0 - dist / edge;
            let mut h = (height as f64 * t.powf(1.4)) + 2.0 * (fbm(dx as f64 * 0.3, dz as f64 * 0.3, seed + 7) - 0.5);
            let in_crater = dist < crater;
            let crater_floor = height as f64 * 0.7;
            if in_crater {
                h = crater_floor;
            }
            let top = h.round() as i32;
            for dy in 0..=top {
                let surface = dy == top;
                let m = if in_crater && surface {
                    LAVA
                } else if surface && rng.f64() < 0.06 {
                    MAGMA
                } else if dist < crater + 1.5 && dy > top - 3 {
                    OBSIDIAN
                } else if rng.f64() < 0.35 {
                    BLACKSTONE
                } else {
                    STONE
                };
                out.extend_from_slice(&[dx, dy, dz, m]);
            }
            // Lava streams running down the slopes.
            if !in_crater && top > 1 && fbm(dx as f64 * 0.5, dz as f64 * 0.5, seed + 99) > 0.78 {
                out.extend_from_slice(&[dx, top + 1, dz, LAVA]);
            }
            // Clear the air above the crater so the lava lake is open to the sky.
            if in_crater {
                for dy in (top + 1)..=(height + 2) {
                    out.extend_from_slice(&[dx, dy, dz, AIR]);
                }
            }
        }
    }
    // Bottom-up build order.
    let mut quads: Vec<[i32; 4]> = out.chunks_exact(4).map(|c| [c[0], c[1], c[2], c[3]]).collect();
    quads.sort_by_key(|q| (q[1], q[0] * q[0] + q[2] * q[2]));
    quads.into_iter().flatten().collect()
}

/// Launch velocities for lava bombs thrown out of the crater: flat `vx, vy, vz` triples.
pub fn eruption_bombs(count: usize, power: f64, seed: u64) -> Vec<f64> {
    let mut rng = Rng::new(seed);
    let mut out = Vec::with_capacity(count * 3);
    for _ in 0..count {
        let angle = rng.range(0.0, std::f64::consts::TAU);
        let spread = rng.range(0.1, 0.55) * power;
        out.push(angle.cos() * spread);
        out.push(rng.range(0.8, 1.6) * power);
        out.push(angle.sin() * spread);
    }
    out
}

// ---------------------------------------------------------------------------------------------
// Tornado
// ---------------------------------------------------------------------------------------------

/// Velocity change for entities around a tornado whose base is at `center`.
/// Flat `x, y, z` in, flat `dvx, dvy, dvz` out. Strong spin, gentle pull and an updraft,
/// all fading out past `radius` and above `top` blocks of height.
pub fn tornado_forces(positions: &[f64], center: [f64; 3], radius: f64, strength: f64, top: f64) -> Vec<f64> {
    let mut out = Vec::with_capacity(positions.len());
    for p in positions.chunks_exact(3) {
        let dx = p[0] - center[0];
        let dz = p[2] - center[2];
        let height = p[1] - center[1];
        let dist = (dx * dx + dz * dz).sqrt().max(0.3);
        // Funnel widens with height.
        let funnel = radius * (0.35 + 0.65 * (height / top).clamp(0.0, 1.0));
        if dist > funnel * 2.0 || height < -3.0 || height > top + 4.0 {
            out.extend_from_slice(&[0.0, 0.0, 0.0]);
            continue;
        }
        let falloff = (1.0 - dist / (funnel * 2.0)).max(0.0);
        let k = strength * falloff;
        let (nx, nz) = (dx / dist, dz / dist);
        let spin = [-nz * k * 0.9, nx * k * 0.9];
        let pull = [-nx * k * 0.35, -nz * k * 0.35];
        let lift = if height < top { k * 0.55 } else { -0.1 };
        let dv = clamp_len([spin[0] + pull[0], lift, spin[1] + pull[1]], 1.2);
        out.extend_from_slice(&dv);
    }
    out
}

/// Where the tornado drifts this tick: `dx, dz` in blocks.
pub fn tornado_wander(tick: u64, seed: u64) -> [f64; 2] {
    let t = tick as f64 * 0.01;
    let a = value_noise(t, 0.5, seed) * std::f64::consts::TAU * 2.0;
    [a.cos() * 0.18, a.sin() * 0.18]
}

// ---------------------------------------------------------------------------------------------
// Meteors, lightning storm, earthquake
// ---------------------------------------------------------------------------------------------

/// Meteor shower: flat `start_dx, start_dy, start_dz, vx, vy, vz` per meteor, starting high
/// above the target and aimed so they land scattered around it.
pub fn meteor_shower(count: usize, spread: f64, seed: u64) -> Vec<f64> {
    let mut rng = Rng::new(seed);
    let mut out = Vec::with_capacity(count * 6);
    for _ in 0..count {
        let target = [rng.range(-spread, spread), 0.0, rng.range(-spread, spread)];
        let start = [target[0] + rng.range(-40.0, 40.0), rng.range(70.0, 110.0), target[2] + rng.range(-40.0, 40.0)];
        let ticks = rng.range(40.0, 80.0);
        out.extend_from_slice(&[
            start[0],
            start[1],
            start[2],
            (target[0] - start[0]) / ticks,
            (target[1] - start[1]) / ticks,
            (target[2] - start[2]) / ticks,
        ]);
    }
    out
}

/// Lightning strike points for a storm: flat `dx, dz` pairs in rings around the target.
pub fn lightning_ring(count: usize, radius: f64, seed: u64) -> Vec<f64> {
    let mut rng = Rng::new(seed);
    let mut out = Vec::with_capacity(count * 2);
    for i in 0..count {
        let ring = 1.0 + (i % 3) as f64;
        let a = rng.range(0.0, std::f64::consts::TAU);
        let r = radius * ring / 3.0 + rng.range(-2.0, 2.0);
        out.push(a.cos() * r);
        out.push(a.sin() * r);
    }
    out
}

/// Earthquake fissures: random-walk cracks from the epicentre. Flat `dx, dz, depth` triples.
pub fn quake_fissures(cracks: usize, length: usize, seed: u64) -> Vec<i32> {
    let mut rng = Rng::new(seed);
    let mut out = Vec::new();
    for _ in 0..cracks {
        let mut a = rng.range(0.0, std::f64::consts::TAU);
        let (mut x, mut z) = (0.0f64, 0.0f64);
        for i in 0..length {
            a += rng.range(-0.35, 0.35);
            x += a.cos();
            z += a.sin();
            let depth = ((1.0 - i as f64 / length as f64) * 12.0).max(2.0) as i32;
            out.extend_from_slice(&[x.round() as i32, z.round() as i32, depth]);
            // Make the crack two blocks wide.
            out.extend_from_slice(&[(x + a.sin()).round() as i32, (z - a.cos()).round() as i32, depth / 2 + 1]);
        }
    }
    out
}

// ---------------------------------------------------------------------------------------------
// The 4th dimension
// ---------------------------------------------------------------------------------------------

/// Points along the 32 edges of a tesseract (4D hypercube), rotated in the XW and YZ planes and
/// projected from 4D to 3D with perspective along W. Flat `x, y, z` triples.
///
/// This is the shape players see spinning around them in the Quarta Dimensão: the inner cube
/// "turning inside out" through the outer one is the 4th dimension leaking into 3D.
pub fn tesseract(angle_xw: f64, angle_yz: f64, size: f64, points_per_edge: usize) -> Vec<f64> {
    let mut verts = [[0.0f64; 4]; 16];
    for (i, v) in verts.iter_mut().enumerate() {
        for (axis, c) in v.iter_mut().enumerate() {
            *c = if (i >> axis) & 1 == 1 { 1.0 } else { -1.0 };
        }
    }
    let (sxw, cxw) = angle_xw.sin_cos();
    let (syz, cyz) = angle_yz.sin_cos();
    let project = |v: [f64; 4]| -> [f64; 3] {
        // Rotate XW
        let x = v[0] * cxw - v[3] * sxw;
        let w = v[0] * sxw + v[3] * cxw;
        // Rotate YZ
        let y = v[1] * cyz - v[2] * syz;
        let z = v[1] * syz + v[2] * cyz;
        // Perspective from 4D: camera at w = 3.
        let k = size / (3.0 - w);
        [x * k, y * k, z * k]
    };
    let mut out = Vec::new();
    let steps = points_per_edge.max(2);
    for i in 0..16usize {
        for axis in 0..4 {
            let j = i ^ (1 << axis);
            if j < i {
                continue; // each edge once
            }
            let (a, b) = (verts[i], verts[j]);
            for s in 0..steps {
                let t = s as f64 / (steps - 1) as f64;
                let p = [
                    a[0] + (b[0] - a[0]) * t,
                    a[1] + (b[1] - a[1]) * t,
                    a[2] + (b[2] - a[2]) * t,
                    a[3] + (b[3] - a[3]) * t,
                ];
                out.extend_from_slice(&project(p));
            }
        }
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn rng_is_deterministic_and_in_range() {
        let mut a = Rng::new(42);
        let mut b = Rng::new(42);
        for _ in 0..1000 {
            let x = a.f64();
            assert_eq!(x, b.f64());
            assert!((0.0..1.0).contains(&x));
        }
    }

    #[test]
    fn black_hole_pulls_toward_center_and_consumes() {
        let f = black_hole_forces(&[10.0, 0.0, 0.0, 0.5, 0.0, 0.0], [0.0, 0.0, 0.0], 20.0, 1.0);
        assert_eq!(f.len(), 8);
        assert!(f[0] < 0.0, "entity at +x must be pulled to -x");
        assert_eq!(f[3], 0.0);
        assert_eq!(f[7], 1.0, "entity inside the horizon is consumed");
        let speed = (f[0] * f[0] + f[1] * f[1] + f[2] * f[2]).sqrt();
        assert!(speed <= 1.5 + 1e-9);
    }

    #[test]
    fn black_hole_blocks_stay_in_radius() {
        let b = black_hole_blocks(6.0, 500, 1);
        assert_eq!(b.len(), 1500);
        for c in b.chunks_exact(3) {
            let d = ((c[0] * c[0] + c[1] * c[1] + c[2] * c[2]) as f64).sqrt();
            assert!(d <= 7.0);
        }
    }

    #[test]
    fn tsunami_has_body_and_grows() {
        let early = tsunami_front(1, 10, 12, 3);
        let later = tsunami_front(10, 10, 12, 3);
        assert!(!later.is_empty());
        let max_up = |v: &Vec<i32>| v.chunks_exact(3).map(|c| c[2]).max().unwrap_or(0);
        assert!(max_up(&later) > max_up(&early));
        assert!(later.chunks_exact(3).all(|c| c[1].abs() <= 10));
    }

    #[test]
    fn volcano_is_a_cone_with_lava_crater() {
        let v = volcano(16, 20, 9);
        assert!(v.len() % 4 == 0 && !v.is_empty());
        let quads: Vec<&[i32]> = v.chunks_exact(4).collect();
        assert!(quads.iter().any(|q| q[3] == material::LAVA && q[0] == 0 && q[2] == 0));
        // Sorted bottom-up.
        assert!(quads.windows(2).all(|w| w[0][1] <= w[1][1]));
        // Taller in the middle than at the rim.
        let top_at = |x: i32, z: i32| quads.iter().filter(|q| q[0] == x && q[2] == z && q[3] != material::AIR).map(|q| q[1]).max();
        assert!(top_at(5, 0).unwrap() > top_at(13, 0).unwrap_or(0));
    }

    #[test]
    fn tornado_lifts_inside_and_ignores_far() {
        let f = tornado_forces(&[2.0, 1.0, 0.0, 100.0, 1.0, 0.0], [0.0, 0.0, 0.0], 6.0, 0.6, 30.0);
        assert!(f[1] > 0.0);
        assert_eq!(&f[3..6], &[0.0, 0.0, 0.0]);
    }

    #[test]
    fn meteors_land_near_target() {
        let m = meteor_shower(20, 15.0, 5);
        for c in m.chunks_exact(6) {
            assert!(c[1] > 60.0 && c[4] < 0.0);
            let ticks = -c[1] / c[4];
            let land_x = c[0] + c[3] * ticks;
            assert!(land_x.abs() <= 15.0 + 1e-6);
        }
    }

    #[test]
    fn tesseract_has_32_edges() {
        let t = tesseract(0.3, 0.7, 2.0, 5);
        assert_eq!(t.len(), 32 * 5 * 3);
        assert!(t.iter().all(|c| c.is_finite()));
    }
}
