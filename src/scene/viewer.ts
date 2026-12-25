import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import type { BasePoint, Vec3 } from '../topology/hopf';
import { CLIP_RADIUS, hopfTorus, traceFiber } from '../topology/stereographic';

export interface FiberStyle {
  readonly base: BasePoint;
  /** Any CSS color that THREE.Color parses. */
  readonly color: string;
  readonly tubeRadius: number;
}

const MAX_FIBERS = 112;
const SEGMENTS = 128;
const SIDES = 8;
const TAPER_SEGMENTS = 10;
const VERTICES_PER_FIBER = (SEGMENTS + 1) * SIDES;
const INDICES_PER_FIBER = SEGMENTS * SIDES * 6;
const RING = Array.from({ length: SIDES }, (_, j) => {
  const angle = (2 * Math.PI * j) / SIDES;
  return [Math.cos(angle), Math.sin(angle)] as const;
});

export class FiberViewer {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(40, 1, 0.05, 200);
  private readonly controls: OrbitControls;
  private readonly tubes = createTubeGeometry();
  private readonly surface: THREE.Mesh<THREE.BufferGeometry, THREE.MeshLambertMaterial>;
  private readonly marker: THREE.Mesh;
  private leftInset = 0;
  private needsRender = true;

  constructor(private readonly canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });

    // R^3 coordinates are used unchanged, with x3 pointing up on screen.
    this.camera.up.set(0, 0, 1);
    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = true;
    this.controls.minDistance = 1.5;
    this.controls.maxDistance = 40;
    this.controls.addEventListener('change', () => (this.needsRender = true));

    const headlight = new THREE.DirectionalLight(0xffffff, 1.6);
    headlight.position.set(-2, 3, 4);
    this.camera.add(headlight);
    this.scene.add(this.camera, new THREE.HemisphereLight(0xffffff, 0xcfcac0, 1.7));

    const tubeMesh = new THREE.Mesh(
      this.tubes,
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75 }),
    );
    tubeMesh.frustumCulled = false;

    this.surface = new THREE.Mesh(
      new THREE.BufferGeometry(),
      new THREE.MeshLambertMaterial({
        color: 0x8d8878,
        transparent: true,
        opacity: 0.16,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    this.surface.visible = false;

    this.marker = new THREE.Mesh(
      new THREE.SphereGeometry(0.085, 24, 16),
      new THREE.MeshStandardMaterial({ color: 0x1c1b19, roughness: 0.6 }),
    );
    this.marker.visible = false;
    this.scene.add(tubeMesh, this.surface, this.marker);

    this.resetView();
    new ResizeObserver(() => this.resize()).observe(canvas);
    this.renderer.setAnimationLoop(() => {
      this.controls.update();
      if (!this.needsRender) return;
      this.needsRender = false;
      this.renderer.render(this.scene, this.camera);
    });
  }

  setFibers(fibers: readonly FiberStyle[]): void {
    const count = Math.min(fibers.length, MAX_FIBERS);
    const color = new THREE.Color();
    for (let i = 0; i < count; i++) {
      writeTube(this.tubes, i, fibers[i], color.set(fibers[i].color));
    }
    for (const name of ['position', 'normal', 'color']) {
      const attribute = this.tubes.getAttribute(name) as THREE.BufferAttribute;
      attribute.clearUpdateRanges();
      attribute.addUpdateRange(0, count * VERTICES_PER_FIBER * 3);
      attribute.needsUpdate = true;
    }
    this.tubes.setDrawRange(0, count * INDICES_PER_FIBER);
    this.needsRender = true;
  }

  /** Shows the torus over a parallel, or hides it for null. Returns whether it is visible. */
  setTorus(theta: number | null): boolean {
    this.surface.visible = false;
    this.needsRender = true;
    if (theta === null) return false;
    const { majorRadius, minorRadius } = hopfTorus(theta);
    if (minorRadius < 0.01 || majorRadius + minorRadius > CLIP_RADIUS) return false;
    this.surface.geometry.dispose();
    this.surface.geometry = new THREE.TorusGeometry(majorRadius, minorRadius, 48, 96);
    this.surface.visible = true;
    return true;
  }

  setMarker(point: Vec3 | null): void {
    this.marker.visible = point !== null;
    if (point) this.marker.position.set(...point);
    this.needsRender = true;
  }

  /** Width in pixels covered on the left; the scene is centered in what remains. */
  setLeftInset(pixels: number): void {
    this.leftInset = pixels;
    this.resize();
  }

  resetView(): void {
    this.camera.position.set(6.2, -6.2, 5.4);
    this.controls.target.set(0, 0, 0);
    this.controls.update();
    this.needsRender = true;
  }

  private resize(): void {
    const { clientWidth: width, clientHeight: height } = this.canvas;
    if (width === 0 || height === 0) return;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    // Hold the horizontal field of view on narrow screens instead of cropping the figure.
    const visibleAspect = (width - this.leftInset) / height;
    this.camera.fov = visibleAspect < 1 ? Math.min(75, 40 / visibleAspect) : 40;
    this.camera.setViewOffset(width, height, -this.leftInset / 2, 0, width, height);
    this.needsRender = true;
  }
}

/** One buffer holding MAX_FIBERS tubes of identical topology, rewritten in place. */
function createTubeGeometry(): THREE.BufferGeometry {
  const geometry = new THREE.BufferGeometry();
  for (const name of ['position', 'normal', 'color']) {
    const attribute = new THREE.BufferAttribute(
      new Float32Array(MAX_FIBERS * VERTICES_PER_FIBER * 3),
      3,
    );
    attribute.setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute(name, attribute);
  }
  const indices = new Uint32Array(MAX_FIBERS * INDICES_PER_FIBER);
  let k = 0;
  for (let fiber = 0; fiber < MAX_FIBERS; fiber++) {
    for (let i = 0; i < SEGMENTS; i++) {
      for (let j = 0; j < SIDES; j++) {
        const ring = fiber * VERTICES_PER_FIBER + i * SIDES;
        const a = ring + j;
        const b = ring + ((j + 1) % SIDES);
        indices.set([a, a + SIDES, b, b, a + SIDES, b + SIDES], k);
        k += 6;
      }
    }
  }
  geometry.setIndex(new THREE.BufferAttribute(indices, 1));
  return geometry;
}

/**
 * Each fiber is a plane curve, so (in-plane normal, plane normal) is a twist-free frame that
 * also closes up. Open arcs taper to a point to show that the curve continues past the cut.
 */
function writeTube(
  geometry: THREE.BufferGeometry,
  index: number,
  { base, tubeRadius }: FiberStyle,
  color: THREE.Color,
): void {
  const positions = geometry.getAttribute('position').array as Float32Array;
  const normals = geometry.getAttribute('normal').array as Float32Array;
  const colors = geometry.getAttribute('color').array as Float32Array;
  const { closed, points, inPlaneNormals, planeNormal } = traceFiber(base, SEGMENTS);

  const [bx, by, bz] = planeNormal;
  const { r, g, b } = color;
  let k = index * VERTICES_PER_FIBER * 3;
  for (let i = 0; i <= SEGMENTS; i++) {
    const [px, py, pz] = points[i];
    const [mx, my, mz] = inPlaneNormals[i];
    const taper = closed ? 1 : Math.min(1, Math.min(i, SEGMENTS - i) / TAPER_SEGMENTS);
    const radius = tubeRadius * taper;
    for (const [c, s] of RING) {
      const nx = c * mx + s * bx;
      const ny = c * my + s * by;
      const nz = c * mz + s * bz;
      normals[k] = nx;
      normals[k + 1] = ny;
      normals[k + 2] = nz;
      positions[k] = px + radius * nx;
      positions[k + 1] = py + radius * ny;
      positions[k + 2] = pz + radius * nz;
      colors[k] = r;
      colors[k + 1] = g;
      colors[k + 2] = b;
      k += 3;
    }
  }
}
