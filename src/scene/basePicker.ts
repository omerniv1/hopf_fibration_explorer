import { baseVector, basePoint, type BasePoint, type Vec3 } from '../topology/hopf';

export interface BaseMark {
  readonly base: BasePoint;
  readonly color: string;
  readonly radius: number;
}

const DEG = Math.PI / 180;
const GRATICULE_STEP = 30 * DEG;

/**
 * Orthographic drawing of the base sphere. Dragging inside the disc selects a point on the
 * visible hemisphere; dragging outside it turns the sphere.
 */
export class BaseSpherePicker {
  private readonly context: CanvasRenderingContext2D;
  private marks: readonly BaseMark[] = [];
  private azimuth = 35 * DEG;
  private elevation = 22 * DEG;
  private drag: 'select' | 'turn' | null = null;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly onSelect: (base: BasePoint) => void,
  ) {
    const context = canvas.getContext('2d');
    if (!context) throw new Error('2D canvas is not available');
    this.context = context;

    canvas.addEventListener('pointerdown', (event) => {
      canvas.setPointerCapture(event.pointerId);
      const [x, y] = this.toDisc(event);
      this.drag = Math.hypot(x, y) <= 1 ? 'select' : 'turn';
      if (this.drag === 'select') this.select(x, y);
    });
    canvas.addEventListener('pointermove', (event) => {
      if (this.drag === 'select') {
        this.select(...this.toDisc(event));
      } else if (this.drag === 'turn') {
        this.azimuth -= event.movementX * 0.012;
        this.elevation += event.movementY * 0.012;
        this.elevation = Math.max(-Math.PI / 2, Math.min(Math.PI / 2, this.elevation));
        this.draw();
      }
    });
    const endDrag = () => (this.drag = null);
    canvas.addEventListener('pointerup', endDrag);
    canvas.addEventListener('pointercancel', endDrag);
    new ResizeObserver(() => this.draw()).observe(canvas);
  }

  setMarks(marks: readonly BaseMark[]): void {
    this.marks = marks;
    this.draw();
  }

  private get discRadius(): number {
    return Math.min(this.canvas.clientWidth, this.canvas.clientHeight) * 0.4;
  }

  /** Screen basis in S^2 coordinates: right, up, and toward the viewer. */
  private viewBasis(): [Vec3, Vec3, Vec3] {
    const ca = Math.cos(this.azimuth);
    const sa = Math.sin(this.azimuth);
    const ce = Math.cos(this.elevation);
    const se = Math.sin(this.elevation);
    return [
      [-sa, ca, 0],
      [-se * ca, -se * sa, ce],
      [ce * ca, ce * sa, se],
    ];
  }

  private toDisc(event: PointerEvent): [number, number] {
    const rect = this.canvas.getBoundingClientRect();
    return [
      (event.clientX - rect.left - rect.width / 2) / this.discRadius,
      -(event.clientY - rect.top - rect.height / 2) / this.discRadius,
    ];
  }

  private select(x: number, y: number): void {
    const length = Math.max(1, Math.hypot(x, y));
    const u = x / length;
    const v = y / length;
    const w = Math.sqrt(Math.max(0, 1 - u * u - v * v));
    const [right, up, toward] = this.viewBasis();
    this.onSelect(
      basePoint([
        u * right[0] + v * up[0] + w * toward[0],
        u * right[1] + v * up[1] + w * toward[1],
        u * right[2] + v * up[2] + w * toward[2],
      ]),
    );
  }

  private draw(): void {
    const { canvas, context } = this;
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    const ratio = window.devicePixelRatio;
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    context.setTransform(ratio, 0, 0, ratio, (width * ratio) / 2, (height * ratio) / 2);

    const radius = this.discRadius;
    const [right, up, toward] = this.viewBasis();
    const project = (base: BasePoint): Vec3 => {
      const [x, y, z] = baseVector(base);
      return [
        radius * (x * right[0] + y * right[1] + z * right[2]),
        -radius * (x * up[0] + y * up[1] + z * up[2]),
        x * toward[0] + y * toward[1] + z * toward[2],
      ];
    };

    const front = new Path2D();
    const back = new Path2D();
    const addCurve = (at: (s: number) => BasePoint) => {
      let previous = project(at(0));
      for (let i = 1; i <= 72; i++) {
        const next = project(at(i / 72));
        const path = previous[2] + next[2] >= 0 ? front : back;
        path.moveTo(previous[0], previous[1]);
        path.lineTo(next[0], next[1]);
        previous = next;
      }
    };
    for (let k = 1; k < 6; k++) {
      addCurve((s) => ({ theta: k * GRATICULE_STEP, phi: s * 2 * Math.PI }));
    }
    for (let k = 0; k < 12; k++) {
      addCurve((s) => ({ theta: s * Math.PI, phi: k * GRATICULE_STEP }));
    }
    context.lineWidth = 1;
    context.strokeStyle = '#e9e5db';
    context.stroke(back);
    context.strokeStyle = '#c4bfb2';
    context.stroke(front);
    context.strokeStyle = '#1c1b19';
    context.beginPath();
    context.arc(0, 0, radius, 0, 2 * Math.PI);
    context.stroke();

    const projected = this.marks.map((mark) => ({ mark, at: project(mark.base) }));
    // Hollow marks are on the far side.
    for (const { mark, at } of projected) {
      context.beginPath();
      context.arc(at[0], at[1], mark.radius, 0, 2 * Math.PI);
      context.fillStyle = at[2] >= 0 ? mark.color : '#f7f5ef';
      context.strokeStyle = mark.color;
      context.fill();
      context.stroke();
    }
  }
}
