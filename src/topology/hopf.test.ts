import { describe, expect, it } from 'vitest';
import {
  baseVector,
  basePoint,
  fiberPoint,
  hopfProject,
  offsetAlongMeridian,
  type BasePoint,
  type Vec3,
  type Vec4,
} from './hopf';
import {
  CLIP_RADIUS,
  hopfTorus,
  linkingNumber,
  stereographic,
  traceFiber,
} from './stereographic';

const TAU = 2 * Math.PI;

function distance(p: readonly number[], q: readonly number[]): number {
  return Math.hypot(...p.map((value, i) => value - q[i]));
}

function inverseStereographic([x, y, z]: Vec3): Vec4 {
  const s = x * x + y * y + z * z;
  return [(2 * x) / (s + 1), (2 * y) / (s + 1), (2 * z) / (s + 1), (s - 1) / (s + 1)];
}

const thetas = [0, 1e-9, 0.4, 1.1, Math.PI / 2, 2.2, 2.9, Math.PI - 1e-9, Math.PI];
const phis = [0, 0.7, 2.5, Math.PI, 4.4, 6.1];
const bases: BasePoint[] = thetas.flatMap((theta) => phis.map((phi) => ({ theta, phi })));
const parameters = Array.from({ length: 24 }, (_, i) => (i * TAU) / 24);

describe('Hopf map', () => {
  it('sends the reference points of S^3 where the convention says', () => {
    expect(hopfProject([1, 0, 0, 0])).toEqual([0, 0, 1]);
    expect(hopfProject([0, 0, 0, 1])).toEqual([0, 0, -1]);
    expect(distance(hopfProject([Math.SQRT1_2, 0, Math.SQRT1_2, 0]), [1, 0, 0])).toBeLessThan(1e-15);
    expect(distance(hopfProject([0, Math.SQRT1_2, Math.SQRT1_2, 0]), [0, 1, 0])).toBeLessThan(1e-15);
  });

  it('keeps fiber points on S^3 and projects them back to n', () => {
    for (const base of bases) {
      const n = baseVector(base);
      for (const t of parameters) {
        const q = fiberPoint(base, t);
        expect(Math.abs(Math.hypot(...q) - 1)).toBeLessThan(1e-14);
        expect(distance(hopfProject(q), n)).toBeLessThan(1e-14);
      }
    }
  });

  it('round-trips vectors through spherical angles, including near the poles', () => {
    const vectors: Vec3[] = [[0, 0, 1], [0, 0, -1], [1e-10, -2e-10, 1], [3e-10, 0, -1], [0.6, 0, -0.8]];
    for (const n of vectors) expect(distance(baseVector(basePoint(n)), n)).toBeLessThan(1e-15);
  });

  it('traces a closed unit-speed great circle', () => {
    const steps = 1000;
    for (const base of bases) {
      expect(distance(fiberPoint(base, 0), fiberPoint(base, TAU))).toBeLessThan(1e-14);
      const antipode = fiberPoint(base, Math.PI).map((x) => -x);
      expect(distance(fiberPoint(base, 0), antipode)).toBeLessThan(1e-14);
      for (const t of parameters) {
        const chord = distance(fiberPoint(base, t), fiberPoint(base, t + TAU / steps));
        expect(chord).toBeCloseTo(2 * Math.sin(Math.PI / steps), 12);
      }
    }
  });

  it('offsets base points by the requested angular distance', () => {
    for (const base of bases) {
      for (const delta of [-1.5, 0.2, 1.5, Math.PI]) {
        const chord = distance(baseVector(base), baseVector(offsetAlongMeridian(base, delta)));
        expect(chord).toBeCloseTo(2 * Math.abs(Math.sin(delta / 2)), 12);
      }
    }
  });
});

describe('stereographic projection', () => {
  it('inverts and reports the conformal factor', () => {
    for (const base of bases) {
      for (const t of parameters) {
        const q = fiberPoint(base, t);
        const { point, scale, clamped } = stereographic(q);
        if (clamped) continue;
        expect(distance(inverseStereographic(point), q)).toBeLessThan(1e-13);
        expect(scale / ((1 + Math.hypot(...point) ** 2) / 2)).toBeCloseTo(1, 12);
      }
    }
  });

  it('stays finite and inside the clipping ball at and around the pole', () => {
    expect(stereographic([0, 0, 0, 1])).toEqual({
      point: [0, 0, CLIP_RADIUS],
      scale: (1 + CLIP_RADIUS ** 2) / 2,
      clamped: true,
    });
    for (let exponent = 0; exponent >= -320; exponent -= 4) {
      const eps = 10 ** exponent;
      const { point, scale } = stereographic([Math.sin(eps), 0, 0, Math.cos(eps)]);
      expect(Number.isFinite(scale)).toBe(true);
      expect(point.every(Number.isFinite)).toBe(true);
      expect(Math.hypot(...point)).toBeLessThanOrEqual(CLIP_RADIUS * (1 + 1e-12));
    }
  });

  it('keeps full precision near the pole, where 1 - x4 cancels', () => {
    const eps = 1e-7;
    const { point } = stereographic([Math.sin(eps), 0, 0, Math.cos(eps)], 1e12);
    expect(point[0] * Math.tan(eps / 2)).toBeCloseTo(1, 14);
  });
});

describe('fiber traces in R^3', () => {
  it('are finite, equally spaced and within the ball for every base point', () => {
    for (const base of bases) {
      const { points, inPlaneNormals, planeNormal } = traceFiber(base, 128);
      expect([...points, ...inPlaneNormals, planeNormal].flat().every(Number.isFinite)).toBe(true);
      const steps = points.slice(1).map((p, i) => distance(p, points[i]));
      expect(Math.max(...steps) / Math.min(...steps)).toBeLessThan(1 + 1e-6);
      for (const p of points) expect(Math.hypot(...p)).toBeLessThanOrEqual(CLIP_RADIUS * (1 + 1e-9));
    }
  });

  it('close up below the clipping latitude and end on the ball above it', () => {
    const thetaClip = 2 * Math.asin((CLIP_RADIUS ** 2 - 1) / (CLIP_RADIUS ** 2 + 1));
    for (const phi of phis) {
      const inside = traceFiber({ theta: thetaClip - 1e-6, phi }, 128);
      expect(inside.closed).toBe(true);
      expect(distance(inside.points[0], inside.points[128])).toBeLessThan(1e-9);

      for (const theta of [thetaClip + 1e-6, 2.9, Math.PI - 1e-9, Math.PI]) {
        const outside = traceFiber({ theta, phi }, 128);
        expect(outside.closed).toBe(false);
        expect(Math.hypot(...outside.points[0])).toBeCloseTo(CLIP_RADIUS, 6);
        expect(Math.hypot(...outside.points[128])).toBeCloseTo(CLIP_RADIUS, 6);
      }
    }
  });

  it('lie in the reported plane, on the torus over their parallel', () => {
    for (const base of bases) {
      const { points, planeNormal, inPlaneNormals } = traceFiber(base, 64);
      const { majorRadius, minorRadius } = hopfTorus(base.theta);
      points.forEach((p, i) => {
        const offPlane = p[0] * planeNormal[0] + p[1] * planeNormal[1] + p[2] * planeNormal[2];
        expect(Math.abs(offPlane)).toBeLessThan(1e-12);
        expect(Math.hypot(...inPlaneNormals[i])).toBeCloseTo(1, 12);
        if (base.theta > 3) return; // Torus radii exceed 1e9 here; the equation loses all digits.
        const residual = (Math.hypot(p[0], p[1]) - majorRadius) ** 2 + p[2] ** 2 - minorRadius ** 2;
        expect(Math.abs(residual)).toBeLessThan(1e-10);
      });
    }
  });

  it('degenerate to the x3 axis over the south pole', () => {
    const { points } = traceFiber({ theta: Math.PI, phi: 1.3 }, 64);
    for (const p of points) expect(Math.hypot(p[0], p[1])).toBeLessThan(1e-12);
    expect(points[0][2]).toBeCloseTo(-CLIP_RADIUS, 9);
    expect(points[64][2]).toBeCloseTo(CLIP_RADIUS, 9);
  });
});

describe('linking', () => {
  it('is +1 for every pair of distinct fibers', () => {
    const closedBases: BasePoint[] = [0, 0.5, 1.2, 1.9, 2.5].flatMap((theta) =>
      (theta === 0 ? [0] : [0, 1.3, 3.9]).map((phi) => ({ theta, phi })),
    );
    const curves = closedBases.map((base) => traceFiber(base, 96).points);
    for (let i = 0; i < curves.length; i++) {
      for (let j = i + 1; j < curves.length; j++) {
        expect(linkingNumber(curves[i], curves[j])).toBeCloseTo(1, 9);
      }
    }
  });

  it('changes sign with orientation and vanishes for separated circles', () => {
    const a = traceFiber({ theta: 0.8, phi: 0 }, 96).points;
    const b = traceFiber({ theta: 1.7, phi: 2 }, 96).points;
    const far = b.map(([x, y, z]): Vec3 => [x + 20, y, z]);
    expect(linkingNumber(a, [...b].reverse())).toBeCloseTo(-1, 9);
    expect(linkingNumber(a, far)).toBeCloseTo(0, 9);
  });

  it('resolves nearby fibers at the smallest separation the viewer offers', () => {
    for (const theta of [0, 0.6, 1.5, 2.4]) {
      const base = { theta, phi: 0.3 };
      const partner = offsetAlongMeridian(base, (-10 * Math.PI) / 180);
      const link = linkingNumber(traceFiber(base, 96).points, traceFiber(partner, 96).points);
      expect(link).toBeCloseTo(1, 9);
    }
  });
});
