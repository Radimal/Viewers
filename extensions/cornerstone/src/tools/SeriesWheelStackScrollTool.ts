import { StackScrollTool } from '@cornerstonejs/tools';
import { getEnabledElement } from '@cornerstonejs/core';

// ponytail: fixed cooldown so one wheel flick (or trackpad momentum) moves one series;
// make it a preference if readers find it too slow/fast.
const SERIES_STEP_COOLDOWN_MS = 300;

/**
 * Radimal: cs3d's StackScroll, except the wheel over a single-image viewport
 * (e.g. one radiograph view per series) steps that viewport to the next or
 * previous series in thumbnail order, with no click needed. Multi-image stacks
 * scroll as before. The "Invert Scroll Wheel" preference (configuration.invert)
 * flips the series direction too. When the wheel drives Zoom, this never sees wheel events.
 * Registered under the stock 'StackScroll' name so bindings, toolbar and hotkeys
 * need no changes.
 */
class SeriesWheelStackScrollTool extends StackScrollTool {
  static commandsManager;
  lastSeriesStepAt = 0;

  mouseWheelCallback(evt) {
    const { element, wheel } = evt.detail;
    const viewport = getEnabledElement(element)?.viewport as any;
    if (viewport?.getNumberOfSlices?.() !== 1) {
      return super.mouseWheelCallback(evt);
    }

    const now = Date.now();
    if (now - this.lastSeriesStepAt < SERIES_STEP_COOLDOWN_MS) {
      return;
    }
    this.lastSeriesStepAt = now;

    SeriesWheelStackScrollTool.commandsManager?.runCommand('updateViewportDisplaySet', {
      viewportId: viewport.id,
      direction: wheel.direction * (this.configuration.invert ? -1 : 1),
      excludeNonImageModalities: true,
    });
  }
}

export default SeriesWheelStackScrollTool;
