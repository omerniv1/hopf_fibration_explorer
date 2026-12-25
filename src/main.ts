import '@fontsource/cmu-sans-serif/500.css';
import '@fontsource/cmu-sans-serif/500-italic.css';
import './style.css';
import { BaseSpherePicker } from './scene/basePicker';
import { FiberViewer, type FiberStyle } from './scene/viewer';
import {
  baseVector,
  fiberPoint,
  offsetAlongMeridian,
  type BasePoint,
} from './topology/hopf';
import {
  CLIP_RADIUS,
  hopfTorus,
  linkingNumber,
  stereographic,
  traceFiber,
} from './topology/stereographic';

const DEG = Math.PI / 180;
const SELECTED_COLOR = '#b23a1a';
const PARTNER_COLOR = '#1f4e79';
const NESTED_OFFSETS = [-35 * DEG, 0, 35 * DEG];
const LINKING_SEGMENTS = 96;

type Mode = 'pair' | 'torus' | 'nested';

function element<T extends Element>(selector: string): T {
  const found = document.querySelector<T>(selector);
  if (!found) throw new Error(`Missing element ${selector}`);
  return found;
}

const panel = element<HTMLElement>('#panel');
const controls = element<HTMLFormElement>('#controls');
const latitude = element<HTMLInputElement>('#latitude');
const longitude = element<HTMLInputElement>('#longitude');
const separation = element<HTMLInputElement>('#separation');
const fiberCount = element<HTMLInputElement>('#fiber-count');
const parameter = element<HTMLInputElement>('#parameter');
const showTorus = element<HTMLInputElement>('#show-torus');

// Kept apart from the sliders, whose step would round a point picked on the sphere.
let selected: BasePoint = { theta: 75 * DEG, phi: 40 * DEG };

const viewer = new FiberViewer(element<HTMLCanvasElement>('#scene'));
const picker = new BaseSpherePicker(element<HTMLCanvasElement>('#base-sphere'), (base) => {
  selected = base;
  latitude.value = String(90 - base.theta / DEG);
  longitude.value = String(positiveDegrees(base.phi));
  updateFibers();
});

function positiveDegrees(angle: number): number {
  return (((angle / DEG) % 360) + 360) % 360;
}

function currentMode(): Mode {
  return new FormData(controls).get('mode') as Mode;
}

/** Hue is longitude on S^2, so a fiber and its base point share a color. */
function longitudeColor(phi: number): string {
  return `hsl(${positiveDegrees(phi).toFixed(1)}, 26%, 50%)`;
}

function fibersOverParallel(theta: number, count: number): FiberStyle[] {
  return Array.from({ length: count }, (_, i) => {
    const phi = selected.phi + (2 * Math.PI * i) / count;
    return { base: { theta, phi }, color: longitudeColor(phi), tubeRadius: 0.02 };
  });
}

function visibleFibers(mode: Mode): FiberStyle[] {
  const highlight: FiberStyle = { base: selected, color: SELECTED_COLOR, tubeRadius: 0.045 };
  if (mode === 'pair') {
    // Northward, away from the projection pole, so that the partner is rarely clipped.
    const partner = offsetAlongMeridian(selected, -separation.valueAsNumber * DEG);
    return [{ base: partner, color: PARTNER_COLOR, tubeRadius: 0.045 }, highlight];
  }
  const count = fiberCount.valueAsNumber;
  const family = (mode === 'nested' ? NESTED_OFFSETS : [0])
    .map((offset) => selected.theta + offset)
    .filter((theta) => theta >= 0 && theta <= Math.PI)
    .flatMap((theta) => fibersOverParallel(theta, count).slice(theta === selected.theta ? 1 : 0));
  return [...family, highlight];
}

function updateFibers(): void {
  const mode = currentMode();
  const fibers = visibleFibers(mode);
  viewer.setFibers(fibers);
  const torusVisible = viewer.setTorus(showTorus.checked ? selected.theta : null);
  picker.setMarks(
    fibers.map(({ base, color, tubeRadius }) => ({
      base,
      color,
      radius: tubeRadius > 0.03 ? 4.5 : 2,
    })),
  );

  element('#separation-row').toggleAttribute('hidden', mode !== 'pair');
  element('#fiber-count-row').toggleAttribute('hidden', mode === 'pair');
  element('#linking-row').toggleAttribute('hidden', mode !== 'pair');
  write('#latitude-value', degrees(90 - selected.theta / DEG));
  write('#longitude-value', degrees(positiveDegrees(selected.phi)));
  write('#separation-value', degrees(separation.valueAsNumber));
  write('#fiber-count-value', fiberCount.value);

  write('#n', vector(baseVector(selected)));
  const trace = traceFiber(selected, LINKING_SEGMENTS);
  write('#image', describeImage(trace.closed));
  if (mode === 'pair') {
    const partner = traceFiber(fibers[0].base, LINKING_SEGMENTS);
    write(
      '#linking',
      trace.closed && partner.closed
        ? linkingNumber(trace.points, partner.points).toFixed(6)
        : 'not evaluated, open arc',
    );
  }
  write('#torus-note', showTorus.checked && !torusVisible ? 'not drawn at this latitude' : '');
  updateMarker();
}

function describeImage(closed: boolean): string {
  const { majorRadius } = hopfTorus(selected.theta);
  if (majorRadius > 1e6) return `straight line, cut at |p| = ${CLIP_RADIUS}`;
  const circle = `circle, r = ${majorRadius.toFixed(3)}`;
  return closed ? circle : `${circle} (cut at ${CLIP_RADIUS})`;
}

function updateMarker(): void {
  const q = fiberPoint(selected, parameter.valueAsNumber * DEG);
  const { point, scale, clamped } = stereographic(q);
  viewer.setMarker(clamped ? null : point);
  write('#parameter-value', degrees(parameter.valueAsNumber));
  write('#q', vector(q));
  write('#p', clamped ? `|p| > ${CLIP_RADIUS}` : vector(point));
  write('#scale', clamped ? `> ${scale.toFixed(1)}` : scale.toFixed(4));
}

function write(selector: string, text: string): void {
  element(selector).textContent = text;
}

function signed(value: number, digits: number): string {
  const text = Math.abs(value).toFixed(digits);
  return (value < 0 && Number(text) !== 0 ? '\u2212' : '') + text;
}

function vector(components: readonly number[]): string {
  return `(${components.map((value) => signed(value, 3)).join(', ')})`;
}

function degrees(value: number): string {
  return `${signed(value, 1)}\u00b0`;
}

let updatePending = false;
controls.addEventListener('input', (event) => {
  if (event.target === parameter) {
    updateMarker();
    return;
  }
  if (event.target === latitude || event.target === longitude) {
    selected = {
      theta: (90 - latitude.valueAsNumber) * DEG,
      phi: longitude.valueAsNumber * DEG,
    };
  }
  if (updatePending) return;
  updatePending = true;
  requestAnimationFrame(() => {
    updatePending = false;
    updateFibers();
  });
});
controls.addEventListener('submit', (event) => event.preventDefault());
element('#reset-view').addEventListener('click', () => viewer.resetView());

// On wide screens the panel overlaps the canvas; on narrow ones it sits below.
const overlay = window.matchMedia('(min-width: 721px)');
const updateInset = () => viewer.setLeftInset(overlay.matches ? panel.offsetWidth : 0);
overlay.addEventListener('change', updateInset);
updateInset();
updateFibers();
