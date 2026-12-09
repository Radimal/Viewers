import { Enums, getEnabledElement, metaData, utilities } from '@cornerstonejs/core';
import { areViewportsCompatibleForSync, getViewportMetadata } from './autoImageSliceSync';

/**
 * Radimal: slice sync across viewer windows (one per monitor).
 *
 * When the reader scrolls a viewport, this window posts where that slice is in the body. Every
 * other window moves its viewports that show a compatible series (the same rules as in-window
 * auto sync: same patient and study, similar length, matching anatomy and orientation, plus the
 * same frame of reference and plane) to their own nearest slice.
 *
 * Only reader-driven scrolling is posted: a window that moved because of a message has had no
 * input, so it never echoes the position back. ponytail: cine and other scripted scrolling don't
 * link across windows; add a flag on those paths if readers want it.
 */
const CHANNEL = 'radimal_slice_sync';
const INPUT_WINDOW_MS = 500;
const SLICE_EVENTS = [Enums.Events.STACK_NEW_IMAGE, Enums.Events.VOLUME_NEW_IMAGE];

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** Index of the image whose plane is closest to `point` along `normal`. */
export function closestSliceIndex(imageIds: string[], point, normal): number {
  const along = dot(point, normal);
  let best = -1;
  let bestDistance = Infinity;
  imageIds.forEach((imageId, index) => {
    const ipp = metaData.get('imagePlaneModule', imageId)?.imagePositionPatient;
    const distance = ipp ? Math.abs(dot(ipp, normal) - along) : Infinity;
    if (distance < bestDistance) {
      bestDistance = distance;
      best = index;
    }
  });
  return best;
}

/** Move one viewport to its own slice nearest `point`; a volume via world position. */
function moveViewportTo(viewport, point, normal) {
  const imageIds = viewport.getImageIds?.() ?? [];
  const index = closestSliceIndex(imageIds, point, normal);
  if (index === -1) {
    return;
  }
  if (viewport.type !== Enums.ViewportType.STACK) {
    // A volume's slice index doesn't follow its image order (see the image slice sync patch).
    viewport.jumpToWorld(metaData.get('imagePlaneModule', imageIds[index]).imagePositionPatient);
  } else if (viewport.getCurrentImageIdIndex() !== index) {
    utilities.jumpToSlice(viewport.element, { imageIndex: index });
  }
}

export default function setupCrossWindowSliceSync({ servicesManager }) {
  if (typeof BroadcastChannel === 'undefined') {
    return;
  }
  const { viewportGridService, displaySetService, cornerstoneViewportService } =
    servicesManager.services;
  const channel = new BroadcastChannel(CHANNEL);

  let lastInputAt = -Infinity;
  const markInput = () => (lastInputAt = performance.now());
  ['wheel', 'keydown', 'pointerdown', 'touchmove'].forEach(type =>
    window.addEventListener(type, markInput, { capture: true, passive: true })
  );
  window.addEventListener('pointermove', evt => evt.buttons && markInput(), {
    capture: true,
    passive: true,
  });

  const onSliceChanged = evt => {
    if (performance.now() - lastInputAt > INPUT_WINDOW_MS) {
      return;
    }
    const viewport = getEnabledElement(evt.target)?.viewport;
    const gridViewport = viewport && viewportGridService.getState().viewports.get(viewport.id);
    const metadata = gridViewport && getViewportMetadata(gridViewport, displaySetService);
    if (!metadata?.FrameOfReferenceUID) {
      return;
    }
    const { focalPoint, viewPlaneNormal } = viewport.getCamera();
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { PatientName, ...sent } = metadata;
    channel.postMessage({ metadata: sent, point: focalPoint, normal: viewPlaneNormal });
  };
  // Slice events don't bubble; the capture phase still passes through document.
  SLICE_EVENTS.forEach(type => document.addEventListener(type, onSliceChanged, true));

  channel.onmessage = ({ data }) => {
    const { metadata, point, normal } = data ?? {};
    if (!metadata || !point || !normal) {
      return;
    }
    viewportGridService.getState().viewports.forEach(gridViewport => {
      const local = getViewportMetadata(gridViewport, displaySetService);
      const viewport = cornerstoneViewportService.getCornerstoneViewport(
        gridViewport.viewportOptions?.viewportId ?? gridViewport.viewportId
      );
      if (
        !local ||
        !viewport ||
        local.FrameOfReferenceUID !== metadata.FrameOfReferenceUID ||
        !areViewportsCompatibleForSync(metadata, local) ||
        // Same plane, either scan direction.
        Math.abs(dot(viewport.getCamera().viewPlaneNormal, normal)) < 0.99
      ) {
        return;
      }
      moveViewportTo(viewport, point, normal);
    });
  };
}
