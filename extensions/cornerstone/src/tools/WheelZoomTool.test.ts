const mockViewport = {
  camera: null as any,
  getCamera() {
    return this.camera;
  },
  setCamera(update) {
    this.camera = { ...this.camera, ...update };
  },
  render: jest.fn(),
};

// Stand-in for cs3d's ZoomTool: drag and pinch both read the shared
// `invert` flag (as in cs3d 5.6.8); the callbacks record what they saw.
jest.mock('@cornerstonejs/tools', () => ({
  ZoomTool: class {
    configuration: Record<string, any> = { invert: false };
    seen: boolean[] = [];
    mouseDragCallback = () => this.seen.push(this.configuration.invert);
    touchDragCallback = () => this.seen.push(this.configuration.invert);
  },
}));
jest.mock('@cornerstonejs/core', () => ({
  getEnabledElement: () => ({ viewport: mockViewport }),
}));

import WheelZoomTool from './WheelZoomTool';

const wheel = (direction, world = [10, 0, 0]) => ({
  detail: { element: {}, wheel: { direction }, points: { world } },
});

beforeEach(() => {
  localStorage.clear();
  mockViewport.camera = { parallelScale: 100, focalPoint: [0, 0, 0], position: [0, 0, 50] };
});

it('zooms in 3.75% per notch around the centre by default (3.10 feel)', () => {
  new WheelZoomTool().mouseWheelCallback(wheel(-1));

  expect(mockViewport.camera.parallelScale).toBeCloseTo(100 / 1.0375);
  expect(mockViewport.camera.focalPoint).toEqual([0, 0, 0]);
});

it('scales the step with Zoom Speed; scrolling down zooms out', () => {
  localStorage.setItem('zoomSpeed', '0.4'); // 4x

  new WheelZoomTool().mouseWheelCallback(wheel(1));

  expect(mockViewport.camera.parallelScale).toBeCloseTo(100 / (1 - 0.15));
});

it('keeps the point under the cursor fixed when Zoom Toward Cursor is on', () => {
  localStorage.setItem('zoomTowardCursor', 'true');

  new WheelZoomTool().mouseWheelCallback(wheel(-1, [10, 0, 0]));

  // cursor at x=10 sat 10/100 of the half-height from centre; it must stay there
  const { parallelScale, focalPoint, position } = mockViewport.camera;
  expect((10 - focalPoint[0]) / parallelScale).toBeCloseTo(10 / 100);
  expect(position[0]).toBeCloseTo(focalPoint[0]);
});

it('Invert Zoom flips mouse drag only, not pinch or wheel', () => {
  const tool = new WheelZoomTool() as any;
  tool.configuration.invertDrag = true;

  tool.mouseDragCallback({});
  tool.touchDragCallback({});
  expect(tool.seen).toEqual([true, false]);
  expect(tool.configuration.invert).toBe(false); // restored after the drag

  tool.mouseWheelCallback(wheel(-1));
  expect(mockViewport.camera.parallelScale).toBeCloseTo(100 / 1.0375);
});

it('leaves mouse drag alone when Invert Zoom is off', () => {
  const tool = new WheelZoomTool() as any;
  tool.mouseDragCallback({});
  expect(tool.seen).toEqual([false]);
});

it('Invert Scroll Wheel flips wheel zoom (wheel on Zoom)', () => {
  const tool = new WheelZoomTool() as any;
  tool.configuration.invertWheel = true;

  tool.mouseWheelCallback(wheel(-1)); // scroll up: now zooms out
  expect(mockViewport.camera.parallelScale).toBeCloseTo(100 / (1 - 0.0375));

  tool.mouseDragCallback({});
  expect(tool.seen).toEqual([false]); // drag not affected
});
