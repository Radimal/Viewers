import { StackScrollTool } from '@cornerstonejs/tools';
import { getEnabledElement } from '@cornerstonejs/core';

// ponytail: one series per gesture: a step needs this long with no wheel input, so a trackpad
// swipe's momentum (events every ~16 ms for 1-2 s) or a free-spinning wheel moves one series.
// Make it a preference if readers find it too slow or too twitchy.
const SERIES_STEP_QUIET_MS = 150;

/** User preference, read per event so toggling it needs no reload. */
const wheelStepsSeries = () => {
  try {
    return localStorage.getItem('wheelStepsSeries') === 'true';
  } catch (e) {
    return false;
  }
};

/**
 * Radimal: cs3d's StackScroll, except (when the "Scroll Wheel Changes Series on
 * Single Images" preference is on — off by default) the wheel over a single-image viewport
 * (e.g. one radiograph view per series) steps that viewport to the next or
 * previous series in thumbnail order, with no click needed. Multi-image stacks
 * scroll as before. The "Invert Scroll Wheel" preference (configuration.invert)
 * flips the series direction too. When the wheel drives Zoom, this never sees wheel events.
 * Registered under the stock 'StackScroll' name so bindings, toolbar and hotkeys
 * need no changes.
 */
class SeriesWheelStackScrollTool extends StackScrollTool {
  static commandsManager;
  lastWheelAt = 0;

  mouseWheelCallback(evt) {
    const { element, wheel } = evt.detail;
    const viewport = getEnabledElement(element)?.viewport as any;
    // Bound image count, not getNumberOfSlices(): native viewports report 1 slice while
    // a CT is still binding (see viewportDataShape.getViewportSliceCount).
    if (!wheelStepsSeries() || viewport?.getImageIds?.()?.length !== 1) {
      return super.mouseWheelCallback(evt);
    }

    // The event's own timestamp, not handler time: momentum events queued behind a series
    // switch's render would otherwise arrive "late" and look like a new gesture.
    const now = evt.detail.event?.timeStamp ?? performance.now();
    const quiet = now - this.lastWheelAt >= SERIES_STEP_QUIET_MS;
    this.lastWheelAt = now;
    if (!quiet) {
      return;
    }

    // excludeNonImageModalities also leaves an SR/SEG viewport alone (its stack is the
    // referenced image series, so it can look like a single image).
    SeriesWheelStackScrollTool.commandsManager?.runCommand('updateViewportDisplaySet', {
      viewportId: viewport.id,
      direction: wheel.direction * (this.configuration.invert ? -1 : 1),
      excludeNonImageModalities: true,
    });
  }
}

export default SeriesWheelStackScrollTool;
