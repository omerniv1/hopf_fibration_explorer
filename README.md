# hopf_fibration_explorer

An interactive view of the Hopf fibration S³ → S². Pick a point on the base sphere and see the
circle of S³ that lies above it, drawn in R³ by stereographic projection.

![Selecting fibers on the base sphere](assets/demo.gif)

<!-- Placeholder: record a short capture of the running app and save it as assets/demo.gif. -->

## The map

Write a point of the unit 3-sphere as a pair of complex numbers, z₁ = x₁ + i x₂ and
z₂ = x₃ + i x₄, with |z₁|² + |z₂|² = 1. The Hopf map sends it to

```
π(z₁, z₂) = ( 2 Re(z₁ z̄₂),  2 Im(z₁ z̄₂),  |z₁|² − |z₂|² )
```

which is a unit vector in R³. Multiplying both z₁ and z₂ by e^{it} does not change the result, so
every point n of S² has a whole circle of preimages, its fiber. For n with colatitude θ and
azimuth φ, the fiber is

```
z₁ = cos(θ/2) e^{i(t + φ)},   z₂ = sin(θ/2) e^{it},   0 ≤ t < 2π
```

This is a great circle of S³. Any two distinct fibers are disjoint, and linked exactly once.

## The projection

S³ is projected from N = (0, 0, 0, 1) onto R³:

```
σ(x₁, x₂, x₃, x₄) = (x₁, x₂, x₃) / (1 − x₄)
```

Stereographic Projection preserves angles and sends circles to circles, or to lines if they pass
through N. The consequences visible in the viewer:

a) The fiber over n has a circular image of radius 1 / cos(θ/2).

b) The fibers over one parallel of S² fill a torus of revolution about the x₃ axis, with radii
1 / cos(θ/2) and tan(θ/2). The equator gives the clifford torus. Different parallels give nested
tori.

c) With fibers oriented by increasing t and R³ by (x₁, x₂, x₃), the linking number is +1. In linked
pair mode the readout is a numerical evaluation of the gauss integral on the two curves.

### Distortion near the pole

Lengths are scaled by 1 / (1 − x₄), which is unbounded as x₄ → 1. Since z₁ = 0 at N, the north pole
of S³ lies over the south pole of S². As the selected latitude approaches −90° the image circles
grow without bound, and at −90° the image is the x₃ axis. The size of such a curve says nothing about
the fiber: all fibers have length 2π in S³.

Curves are therefore cut at |p| = 8. A fiber that crosses this radius (latitude below about −61.5°)
is drawn as an open arc with tapered ends, the readout says that it is cut, and its linking number is
not evaluated. Samples are equally spaced along the image rather than in t, which would leave large
gaps near N. for x₄ > 0, 1 − x₄ is computed as (x₁² + x₂² + x₃²) / (1 + x₄) to avoid cancellation.

## Running it

Requires node 20.19+ or 22.12+.

```
npm install
npm run dev       # development server
npm test          # unit tests
npm run build     # type check and production bundle in dist/
```

## Layout

```
src/topology/hopf.ts           S³ and S² coordinates, the Hopf map, fibers
src/topology/stereographic.ts  projection, clipping, arc-length sampling, linking number
src/topology/hopf.test.ts      tests for both modules
src/scene/viewer.ts            Three.js scene
src/scene/basePicker.ts        base sphere drawing and point selection
src/main.ts                    controls and readouts
```

## Deployment

`.github/workflows/deploy.yml` tests, builds and publishes `dist/` to GitHub Pages on each push to
`main`. In the repository settings, set Pages → Source to "GitHub Actions" first.

The interface is set in CMU Sans Serif Medium, distributed under the SIL Open Font License 1.1.

## License

MIT, see `LICENSE`.
