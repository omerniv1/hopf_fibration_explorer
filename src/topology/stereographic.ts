/**
 * Stereographic projection of S^3 from N = (0, 0, 0, 1) onto the equatorial R^3,
 *
 *   sigma(x1, x2, x3, x4) = (x1, x2, x3) / (1 - x4),
 *
 * and the images of Hopf fibers under it. sigma is conformal with local scale 1 / (1 - x4).
 * N has z1 = 0, so it lies on the fiber over the south pole (0, 0, -1) of S^2.
 */

import { fiberPoint, type BasePoint, type Vec3, type Vec4 } from './hopf';

/** Curves are cut where they leave the ball |p| <= CLIP_RADIUS in R^3. */
export const CLIP_RADIUS = 8;

export interface Projected {
  readonly point: Vec3;
  /** Conformal factor |d sigma| = 1 / (1 - x4) = (1 + |p|^2) / 2. */
  readonly scale: number;
  /** True if the exact image lies outside the ball and was moved radially onto it. */
  readonly clamped: boolean;
}

/** Expects a unit vector. Finite for every such input, including N itself. */
export function stereographic(q: Vec4, maxRadius = CLIP_RADIUS): Projected {
  const [x1, x2, x3, x4] = q;
  const r2 = x1 * x1 + x2 * x2 + x3 * x3;
  // 1 - x4 cancels as x4 -> 1. On the unit sphere it equals r^2 / (1 + x4), which does not.
  const gap = x4 > 0 ? r2 / (1 + x4) : 1 - x4;
  const maxScale = (1 + maxRadius * maxRadius) / 2;
  if (gap * maxScale >= 1) {
    return { point: [x1 / gap, x2 / gap, x3 / gap], scale: 1 / gap, clamped: false };
  }
  // N has no preferred direction. +x3 is the limit along its own fiber as t -> pi/2 from below.
  // hypot, because r2 loses digits or underflows this close to N.
  const r = Math.hypot(x1, x2, x3);
  const point: Vec3 =
    r > 0
      ? [(maxRadius * x1) / r, (maxRadius * x2) / r, (maxRadius * x3) / r]
      : [0, 0, maxRadius];
  return { point, scale: maxScale, clamped: true };
}

/** The torus over the parallel at colatitude theta: circles about the x3 axis in R^3. */
export interface HopfTorus {
  /** 1 / cos(theta/2). Also the radius of every fiber on the torus (Villarceau circles). */
  readonly majorRadius: number;
  /** tan(theta/2). Satisfies major^2 - minor^2 = 1. */
  readonly minorRadius: number;
}

export function hopfTorus(theta: number): HopfTorus {
  const a = halfAngleCos(theta);
  return { majorRadius: 1 / a, minorRadius: Math.sin(theta / 2) / a };
}

export interface FiberTrace {
  /** False if the curve leaves the clipping ball and is drawn as an open arc. */
  readonly closed: boolean;
  /** Fiber parameters, increasing. For a closed trace the last is the first plus 2 pi. */
  readonly t: readonly number[];
  readonly points: readonly Vec3[];
  /** Unit vectors in the plane of the curve, perpendicular to it. */
  readonly inPlaneNormals: readonly Vec3[];
  /** Unit normal of the plane containing the curve. */
  readonly planeNormal: Vec3;
}

/**
 * Samples the part of a fiber's image inside the clipping ball, equally spaced in R^3.
 *
 * With a = cos(theta/2), b = sin(theta/2) and u = t + pi/2, the image has speed
 * 1 / (1 + b cos u). Integrating from u = 0 (the point nearest the origin) gives arc length
 *
 *   l(u) = (2/a) atan(a tan(u/2) / (1 + b)).
 *
 * The image is a circle of radius 1/a, and a*l is the angle travelled along it. Uniform steps
 * in t would instead leave large gaps near the pole. As a -> 0 the circle becomes the x3 axis.
 */
export function traceFiber(
  base: BasePoint,
  segments: number,
  maxRadius = CLIP_RADIUS,
): FiberTrace {
  const { theta, phi } = base;
  const a = halfAngleCos(theta);
  const b = Math.sin(theta / 2);

  // |p| <= maxRadius is equivalent to x4 = -b cos(u) <= cut.
  const cut = (maxRadius * maxRadius - 1) / (maxRadius * maxRadius + 1);
  const closed = b <= cut;
  const uEnd = closed ? Math.PI : Math.acos(-cut / b);
  const halfAngleEnd = closed
    ? Math.PI / 2
    : Math.atan2(a * Math.sin(uEnd / 2), (1 + b) * Math.cos(uEnd / 2));

  // At u = 0 the image is at a/(1+b) * inward with unit tangent `tangent`.
  const inward: Vec3 = [Math.sin(phi), -Math.cos(phi), 0];
  const tangent: Vec3 = [a * Math.cos(phi), a * Math.sin(phi), b];

  const t: number[] = [];
  const points: Vec3[] = [];
  const inPlaneNormals: Vec3[] = [];
  for (let i = 0; i <= segments; i++) {
    const half = halfAngleEnd * ((2 * i) / segments - 1);
    const u = 2 * Math.atan2((1 + b) * Math.sin(half), a * Math.cos(half));
    const ti = u - Math.PI / 2;
    const c = Math.cos(2 * half);
    const s = Math.sin(2 * half);
    t.push(ti);
    points.push(stereographic(fiberPoint(base, ti), maxRadius).point);
    inPlaneNormals.push([
      c * inward[0] + s * tangent[0],
      c * inward[1] + s * tangent[1],
      s * tangent[2],
    ]);
  }
  return {
    closed,
    t,
    points,
    inPlaneNormals,
    planeNormal: [-b * Math.cos(phi), -b * Math.sin(phi), a],
  };
}

/**
 * Linking number of two disjoint closed polygons (last vertex equal to the first), as the
 * Gauss integral. Each pair of edges contributes the signed solid angle of the parallelogram
 * of difference vectors, so the sum is an integer up to rounding.
 *
 * With fibers oriented by increasing t and R^3 by (x1, x2, x3), distinct fibers give +1.
 */
export function linkingNumber(curveA: readonly Vec3[], curveB: readonly Vec3[]): number {
  let sum = 0;
  for (let i = 0; i + 1 < curveA.length; i++) {
    for (let j = 0; j + 1 < curveB.length; j++) {
      const p = subtract(curveB[j], curveA[i]);
      const q = subtract(curveB[j], curveA[i + 1]);
      const r = subtract(curveB[j + 1], curveA[i + 1]);
      const s = subtract(curveB[j + 1], curveA[i]);
      sum += halfSolidAngle(p, q, r) + halfSolidAngle(r, s, p);
    }
  }
  return sum / (2 * Math.PI);
}

/** Half the signed solid angle of triangle pqr seen from the origin (Van Oosterom-Strackee). */
function halfSolidAngle(p: Vec3, q: Vec3, r: Vec3): number {
  const lp = Math.sqrt(dot(p, p));
  const lq = Math.sqrt(dot(q, q));
  const lr = Math.sqrt(dot(r, r));
  const triple =
    p[0] * (q[1] * r[2] - q[2] * r[1]) +
    p[1] * (q[2] * r[0] - q[0] * r[2]) +
    p[2] * (q[0] * r[1] - q[1] * r[0]);
  return Math.atan2(triple, lp * lq * lr + dot(p, q) * lr + dot(q, r) * lp + dot(r, p) * lq);
}

/** cos(theta/2), kept positive so that 1/a and atan2(0, a) stay defined at theta = pi. */
function halfAngleCos(theta: number): number {
  return Math.max(Math.cos(theta / 2), 1e-16);
}

function subtract(p: Vec3, q: Vec3): Vec3 {
  return [p[0] - q[0], p[1] - q[1], p[2] - q[2]];
}

function dot(p: Vec3, q: Vec3): number {
  return p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
}
