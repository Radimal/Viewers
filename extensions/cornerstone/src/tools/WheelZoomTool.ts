import { ZoomTool } from '@cornerstonejs/tools';
import { getEnabledElement } from '@cornerstonejs/core';
import { getZoomSpeed, getZoomTowardCursor } from '../utils/zoomSpeed';

/**
 * Radimal: cs3d's Zoom tool with 3.10's wheel feel. Each wheel notch scales
 * by 3.75% × the Zoom Speed preference (0.5x–4x), around the image centre
 * unless "Zoom toward cursor" is on. Drag and pinch zoom are unchanged.
 * The "Invert Zoom" preference arrives as configuration.invertDrag and flips
 * mouse-drag zoom only: cs3d's shared `invert` flag also drives pinch, so it
 * is set just for the duration of a mouse drag. Wheel and pinch are unchanged.
 * "Invert Scroll Wheel" arrives as configuration.invertWheel (set by
 * applyWheelPreferences when the wheel drives Zoom) and flips wheel zoom.
 * Registered under the stock 'Zoom' name so bindings, toolbar and hotkeys
 * need no changes.
 */
class WheelZoomTool extends ZoomTool {
  constructor(toolProps = {}, defaultToolProps?) {
    super(toolProps, defaultToolProps);
    const drag = this.mouseDragCallback;
    this.mouseDragCallback = evt =>
      this._flipInvert(this.configuration.invertDrag, () => drag(evt));
  }

  /** Runs fn with cs3d's shared `invert` flag flipped when `flip` is set. */
  _flipInvert(flip, fn) {
    if (!flip) {
      return fn();
    }
    const { invert } = this.configuration;
    this.configuration.invert = !invert;
    try {
      return fn();
    } finally {
      this.configuration.invert = invert;
    }
  }

  mouseWheelCallback(evt) {
    const { element, wheel, points } = evt.detail;
    const viewport = getEnabledElement(element)?.viewport as any;
    const camera = viewport?.getCamera?.();
    if (!camera?.parallelScale) {
      // e.g. next-generation viewports: cs3d's own wheel zoom
      return this._flipInvert(this.configuration.invertWheel, () => super.mouseWheelCallback(evt));
    }

    // 3.10: 0.0375 × (zoomSpeed / 0.1); scrolling down zooms out (up when inverted).
    const step = 0.375 * getZoomSpeed() * (this.configuration.invertWheel ? -1 : 1);
    const ratio = wheel.direction > 0 ? 1 - step : 1 + step;
    const updated: Record<string, unknown> = { parallelScale: camera.parallelScale / ratio };

    if (getZoomTowardCursor() && points?.world) {
      // Keep the world point under the cursor fixed on screen.
      const shift = camera.focalPoint.map((f, i) => (points.world[i] - f) * (1 - 1 / ratio));
      updated.focalPoint = camera.focalPoint.map((f, i) => f + shift[i]);
      updated.position = camera.position.map((p, i) => p + shift[i]);
    }

    viewport.setCamera(updated);
    viewport.render();
  }
}

export default WheelZoomTool;
