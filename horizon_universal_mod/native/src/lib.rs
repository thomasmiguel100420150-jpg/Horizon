//! JNI bridge: exposes `physics` to the Java class `app.horizon.universal.NativeCore`.
//!
//! Every export catches Rust panics and turns errors into a `null` return, because unwinding
//! into the JVM would crash Minecraft. The Java side treats `null` as "nothing to do".

pub mod physics;

use jni::objects::{JClass, JDoubleArray};
use jni::sys::{jdouble, jdoubleArray, jint, jintArray, jlong, jstring};
use jni::JNIEnv;
use std::panic::{catch_unwind, AssertUnwindSafe};

fn guard<T, F: FnOnce() -> Option<T>>(f: F) -> Option<T> {
    catch_unwind(AssertUnwindSafe(f)).ok().flatten()
}

fn read_doubles(env: &mut JNIEnv, arr: &JDoubleArray) -> Option<Vec<f64>> {
    if arr.is_null() {
        return Some(Vec::new());
    }
    let len = env.get_array_length(arr).ok()? as usize;
    let mut buf = vec![0.0; len];
    env.get_double_array_region(arr, 0, &mut buf).ok()?;
    Some(buf)
}

fn to_doubles(env: &mut JNIEnv, data: &[f64]) -> jdoubleArray {
    let make = || -> Option<jdoubleArray> {
        let out = env.new_double_array(data.len() as i32).ok()?;
        env.set_double_array_region(&out, 0, data).ok()?;
        Some(out.into_raw())
    };
    make().unwrap_or(std::ptr::null_mut())
}

fn to_ints(env: &mut JNIEnv, data: &[i32]) -> jintArray {
    let make = || -> Option<jintArray> {
        let out = env.new_int_array(data.len() as i32).ok()?;
        env.set_int_array_region(&out, 0, data).ok()?;
        Some(out.into_raw())
    };
    make().unwrap_or(std::ptr::null_mut())
}

fn n(v: jint) -> usize {
    v.clamp(0, 1_000_000) as usize
}

#[no_mangle]
pub extern "system" fn Java_app_horizon_universal_NativeCore_version<'l>(env: JNIEnv<'l>, _c: JClass<'l>) -> jstring {
    let text = format!("horizon_universal {} (Rust, {})", env!("CARGO_PKG_VERSION"), std::env::consts::ARCH);
    env.new_string(text).map(|s| s.into_raw()).unwrap_or(std::ptr::null_mut())
}

#[no_mangle]
pub extern "system" fn Java_app_horizon_universal_NativeCore_blackHoleForces<'l>(
    mut env: JNIEnv<'l>, _c: JClass<'l>, positions: JDoubleArray<'l>,
    cx: jdouble, cy: jdouble, cz: jdouble, mass: jdouble, horizon: jdouble,
) -> jdoubleArray {
    guard(|| {
        let p = read_doubles(&mut env, &positions)?;
        let out = physics::black_hole_forces(&p, [cx, cy, cz], mass, horizon);
        Some(to_doubles(&mut env, &out))
    })
    .unwrap_or(std::ptr::null_mut())
}

#[no_mangle]
pub extern "system" fn Java_app_horizon_universal_NativeCore_blackHoleBlocks<'l>(
    mut env: JNIEnv<'l>, _c: JClass<'l>, radius: jdouble, budget: jint, seed: jlong,
) -> jintArray {
    guard(|| Some(to_ints(&mut env, &physics::black_hole_blocks(radius, n(budget), seed as u64)))).unwrap_or(std::ptr::null_mut())
}

#[no_mangle]
pub extern "system" fn Java_app_horizon_universal_NativeCore_accretionDisk<'l>(
    mut env: JNIEnv<'l>, _c: JClass<'l>, inner: jdouble, outer: jdouble, count: jint, tick: jlong, seed: jlong,
) -> jdoubleArray {
    guard(|| Some(to_doubles(&mut env, &physics::accretion_disk(inner, outer, n(count), tick as u64, seed as u64))))
        .unwrap_or(std::ptr::null_mut())
}

#[no_mangle]
pub extern "system" fn Java_app_horizon_universal_NativeCore_tsunamiFront<'l>(
    mut env: JNIEnv<'l>, _c: JClass<'l>, step: jint, half_width: jint, max_height: jint, seed: jlong,
) -> jintArray {
    guard(|| Some(to_ints(&mut env, &physics::tsunami_front(step, half_width, max_height, seed as u64)))).unwrap_or(std::ptr::null_mut())
}

#[no_mangle]
pub extern "system" fn Java_app_horizon_universal_NativeCore_tsunamiPush<'l>(mut env: JNIEnv<'l>, _c: JClass<'l>, height: jdouble) -> jdoubleArray {
    guard(|| Some(to_doubles(&mut env, &physics::tsunami_push(height)))).unwrap_or(std::ptr::null_mut())
}

#[no_mangle]
pub extern "system" fn Java_app_horizon_universal_NativeCore_volcano<'l>(
    mut env: JNIEnv<'l>, _c: JClass<'l>, radius: jint, height: jint, seed: jlong,
) -> jintArray {
    guard(|| Some(to_ints(&mut env, &physics::volcano(radius.clamp(4, 64), height.clamp(4, 96), seed as u64)))).unwrap_or(std::ptr::null_mut())
}

#[no_mangle]
pub extern "system" fn Java_app_horizon_universal_NativeCore_eruptionBombs<'l>(
    mut env: JNIEnv<'l>, _c: JClass<'l>, count: jint, power: jdouble, seed: jlong,
) -> jdoubleArray {
    guard(|| Some(to_doubles(&mut env, &physics::eruption_bombs(n(count), power, seed as u64)))).unwrap_or(std::ptr::null_mut())
}

#[no_mangle]
pub extern "system" fn Java_app_horizon_universal_NativeCore_tornadoForces<'l>(
    mut env: JNIEnv<'l>, _c: JClass<'l>, positions: JDoubleArray<'l>,
    cx: jdouble, cy: jdouble, cz: jdouble, radius: jdouble, strength: jdouble, top: jdouble,
) -> jdoubleArray {
    guard(|| {
        let p = read_doubles(&mut env, &positions)?;
        let out = physics::tornado_forces(&p, [cx, cy, cz], radius, strength, top);
        Some(to_doubles(&mut env, &out))
    })
    .unwrap_or(std::ptr::null_mut())
}

#[no_mangle]
pub extern "system" fn Java_app_horizon_universal_NativeCore_tornadoWander<'l>(mut env: JNIEnv<'l>, _c: JClass<'l>, tick: jlong, seed: jlong) -> jdoubleArray {
    guard(|| Some(to_doubles(&mut env, &physics::tornado_wander(tick as u64, seed as u64)))).unwrap_or(std::ptr::null_mut())
}

#[no_mangle]
pub extern "system" fn Java_app_horizon_universal_NativeCore_meteorShower<'l>(
    mut env: JNIEnv<'l>, _c: JClass<'l>, count: jint, spread: jdouble, seed: jlong,
) -> jdoubleArray {
    guard(|| Some(to_doubles(&mut env, &physics::meteor_shower(n(count), spread, seed as u64)))).unwrap_or(std::ptr::null_mut())
}

#[no_mangle]
pub extern "system" fn Java_app_horizon_universal_NativeCore_lightningRing<'l>(
    mut env: JNIEnv<'l>, _c: JClass<'l>, count: jint, radius: jdouble, seed: jlong,
) -> jdoubleArray {
    guard(|| Some(to_doubles(&mut env, &physics::lightning_ring(n(count), radius, seed as u64)))).unwrap_or(std::ptr::null_mut())
}

#[no_mangle]
pub extern "system" fn Java_app_horizon_universal_NativeCore_quakeFissures<'l>(
    mut env: JNIEnv<'l>, _c: JClass<'l>, cracks: jint, length: jint, seed: jlong,
) -> jintArray {
    guard(|| Some(to_ints(&mut env, &physics::quake_fissures(n(cracks), n(length), seed as u64)))).unwrap_or(std::ptr::null_mut())
}

#[no_mangle]
pub extern "system" fn Java_app_horizon_universal_NativeCore_tesseract<'l>(
    mut env: JNIEnv<'l>, _c: JClass<'l>, angle_xw: jdouble, angle_yz: jdouble, size: jdouble, points_per_edge: jint,
) -> jdoubleArray {
    guard(|| Some(to_doubles(&mut env, &physics::tesseract(angle_xw, angle_yz, size, n(points_per_edge).min(64)))))
        .unwrap_or(std::ptr::null_mut())
}
