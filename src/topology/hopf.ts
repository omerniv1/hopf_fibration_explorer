/**
 * The Hopf map pi: S^3 -> S^2 and its fibers.
 *
 * A point of S^3 is stored as (x1, x2, x3, x4) with z1 = x1 + i x2 and z2 = x3 + i x4,
 * |z1|^2 + |z2|^2 = 1. The projection is
 *
 *   pi(z1, z2) = (2 Re(z1 conj z2), 2 Im(z1 conj z2), |z1|^2 - |z2|^2).
 *
 * Multiplying (z1, z2) by a common phase e^{it} leaves pi unchanged, so each fiber is the
 * orbit of that action: a great circle of S^3.
 */

export type Vec3 = readonly [number, number, number];
export type Vec4 = readonly [number, number, number, number];

/** Spherical angles on S^2: colatitude theta in [0, pi] from +z, azimuth phi in radians. */
export interface BasePoint {
  readonly theta: number;
  readonly phi: number;
}

export function baseVector({ theta, phi }: BasePoint): Vec3 {
  return [Math.sin(theta) * Math.cos(phi), Math.sin(theta) * Math.sin(phi), Math.cos(theta)];
}

/**
 * Accepts any nonzero vector. atan2 keeps full precision near the poles, where acos(z) would
 * not. At the poles phi is arbitrary and comes out as 0 or pi.
 */
export function basePoint([x, y, z]: Vec3): BasePoint {
  return { theta: Math.atan2(Math.hypot(x, y), z), phi: Math.atan2(y, x) };
}

export function hopfProject([x1, x2, x3, x4]: Vec4): Vec3 {
  return [
    2 * (x1 * x3 + x2 * x4),
    2 * (x2 * x3 - x1 * x4),
    x1 * x1 + x2 * x2 - x3 * x3 - x4 * x4,
  ];
}

/**
 * Point at parameter t on the fiber over (theta, phi):
 *
 *   z1 = cos(theta/2) e^{i(t + phi)},  z2 = sin(theta/2) e^{it},  t in [0, 2 pi).
 */
export function fiberPoint({ theta, phi }: BasePoint, t: number): Vec4 {
  const a = Math.cos(theta / 2);
  const b = Math.sin(theta / 2);
  return [a * Math.cos(t + phi), a * Math.sin(t + phi), b * Math.cos(t), b * Math.sin(t)];
}

/**
 * The point of S^2 at signed angular distance delta along the meridian (positive southward),
 * continuing past the pole if necessary. Distinct from the input for 0 < |delta| < 2 pi.
 */
export function offsetAlongMeridian({ theta, phi }: BasePoint, delta: number): BasePoint {
  const s = Math.sin(theta + delta);
  return basePoint([s * Math.cos(phi), s * Math.sin(phi), Math.cos(theta + delta)]);
}
