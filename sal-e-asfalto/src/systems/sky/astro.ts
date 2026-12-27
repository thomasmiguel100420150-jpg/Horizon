import * as THREE from 'three';
import { clamp, smoothstep, TAU } from '../../core/math';

/** Sun and moon over Santa Maré. World axes: x east, y up, z south. Clock time is solar time. */
const DEG = Math.PI / 180;
export const LATITUDE = -23 * DEG;
/** The story runs through the December solstice, so one declination serves every day. */
export const SUN_DECLINATION = -23.4 * DEG;
const MOON_DECLINATION = 19 * DEG;
/** The full moon of 22 December 1999, in days after day 0. */
const FULL_MOON_DAY = 2.7;
const SYNODIC_DAYS = 29.53;
/** Keeps a low sun lighting the streets and its shadows finite. */
const MIN_KEY_ALTITUDE = 10;
/** Soft north-eastern glow that stands in for the moon while it is down, so night stays readable. */
const NIGHT_FILL = new THREE.Vector3(0.5, 0.72, -0.48).normalize();
const moonTmp = new THREE.Vector3();

const hourAngle = (hours: number): number => (hours - 12) * 15 * DEG;
const celestial = (declination: number, angle: number, out: THREE.Vector3): THREE.Vector3 => {
  const sinLat = Math.sin(LATITUDE), cosLat = Math.cos(LATITUDE);
  const sinDec = Math.sin(declination), cosDec = Math.cos(declination);
  const up = sinLat * sinDec + cosLat * cosDec * Math.cos(angle);
  const north = cosLat * sinDec - sinLat * cosDec * Math.cos(angle);
  return out.set(-cosDec * Math.sin(angle), up, -north);
};

/** Degrees above the horizon of a unit vector. */
export const altitudeOf = (v: THREE.Vector3): number => Math.asin(clamp(v.y, -1, 1)) / DEG;

/** The astronomical sun. */
export const sunPosition = (hours: number, out: THREE.Vector3): THREE.Vector3 => celestial(SUN_DECLINATION, hourAngle(hours), out);

/** Sunrise and sunset in clock hours (upper limb on a flat horizon). */
export const sunTimes = (): { rise: number; set: number } => {
  const cos = (Math.sin(-0.833 * DEG) - Math.sin(LATITUDE) * Math.sin(SUN_DECLINATION)) / (Math.cos(LATITUDE) * Math.cos(SUN_DECLINATION));
  const half = Math.acos(clamp(cos, -1, 1)) / (15 * DEG);
  return { rise: 12 - half, set: 12 + half };
};

/**
 * The sun the game draws and lights with. The real one passes straight overhead at noon here, which flattens
 * every facade, so it leans south in proportion to its height; the horizon and the day length stay true.
 */
export const gameSun = (hours: number, out: THREE.Vector3): THREE.Vector3 => {
  sunPosition(hours, out);
  out.z += 0.36 * Math.max(0, out.y);
  return out.normalize();
};

/** Angle between moon and sun: 0 new, π full. */
export const moonElongation = (day: number, hours: number): number => {
  const e = Math.PI + ((day + hours / 24 - FULL_MOON_DAY) / SYNODIC_DAYS) * TAU;
  return ((e % TAU) + TAU) % TAU;
};
export const moonPosition = (day: number, hours: number, out: THREE.Vector3): THREE.Vector3 =>
  celestial(MOON_DECLINATION, hourAngle(hours) - moonElongation(day, hours), out);

/**
 * Direction of the one directional light: the sun by day, the moon (or the night fill) once it has set.
 * The light's intensity is zero around the switch, so the jump is never seen.
 */
export const keyDirection = (day: number, hours: number, out: THREE.Vector3): THREE.Vector3 => {
  gameSun(hours, out);
  if (altitudeOf(out) > -3) {
    if (altitudeOf(out) < MIN_KEY_ALTITUDE) {
      const flat = Math.cos(MIN_KEY_ALTITUDE * DEG) / Math.hypot(out.x, out.z);
      out.set(out.x * flat, Math.sin(MIN_KEY_ALTITUDE * DEG), out.z * flat);
    }
    return out;
  }
  moonPosition(day, hours, moonTmp);
  return out.copy(NIGHT_FILL).lerp(moonTmp, smoothstep(8, 30, altitudeOf(moonTmp))).normalize();
};
