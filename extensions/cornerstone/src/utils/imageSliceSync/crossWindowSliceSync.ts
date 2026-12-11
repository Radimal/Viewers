import { Enums, getEnabledElement, metaData, utilities } from '@cornerstonejs/core';
import { areViewportsCompatibleForSync, getViewportMetadata } from './autoImageSliceSync';

/**
 * Radimal: slice sync across viewer windows (one per monitor).
 *
 * When the reader scrolls a viewport, this window posts where that slice is in the body. Every
 * other window moves its viewports that show a compatible series (the same rules as in-window
 * auto sync: same patient and study, similar length, matching anatomy and orientation, plus the
 * same frame of reference and plane) to the same position.
 *
 * Only the viewport the reader is driving posts: the one their wheel, pointer or touch input
 * landed on, or the active viewport for keys. It stays armed however long its images take to
 * load, until input lands elsewhere or a message from another window moves this one, so a moved
 * window never echoes back. Its first slice after new content (a new series or plane) is not
 * posted, so loading a series doesn't move the other windows.
 */
const CHANNEL = 'radimal_slice_sync';
const SLICE_EVENTS = [Enums.Events.STACK_NEW_IMAGE, Enums.Events.VOLUME_NEW_IMAGE];
const { STACK, ORTHOGRAPHIC, PLANAR_NEXT } = Enums.ViewportType;
const SLICE_VIEWPORT_TYPES = new Set<string>([STACK, ORTHOGRAPHIC, PLANAR_NEXT]);

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const ipp = imageId => metaData.get('imagePlaneModule', imageId)?.imagePositionPatient;

type SlicePositions = { normal: number[]; along: number[]; index: number[] };
const slicePositionCache = new WeakMap<string[], SlicePositions | null>();

/** Acquired slices sorted by position along the acquisition normal; cached per image list. */
function slicePositions(imageIds: string[]): SlicePositions | null {
  if (!slicePositionCache.has(imageIds)) {
    const iop = metaData.get('imagePlaneModule', imageIds[0])?.imageOrientationPatient;
    let result = null;
    if (iop?.length === 6) {
      const normal = [
        iop[1] * iop[5] - iop[2] * iop[4],
        iop[2] * iop[3] - iop[0] * iop[5],
        iop[0] * iop[4] - iop[1] * iop[3],
      ];
      const slices = imageIds
        .map((imageId, index) => ({ position: ipp(imageId), index }))
        .filter(({ position }) => position)
        .map(({ position, index }) => ({ along: dot(position, normal), index }))
        .sort((a, b) => a.along - b.along);
      result = slices.length
        ? { normal, along: slices.map(s => s.along), index: slices.map(s => s.index) }
        : null;
    }
    slicePositionCache.set(imageIds, result);
  }
  return slicePositionCache.get(imageIds);
}

const SAME_POSITION_MM = 0.01;

/** Sorted-array position of the slice nearest `along` (binary search). */
function nearestSorted(sorted: number[], along: number): number {
  let lo = 0;
  let hi = sorted.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (sorted[mid] < along) {
      lo = mid + 1;
    } else {
      hi = mid;
    }
  }
  return lo > 0 && along - sorted[lo - 1] < sorted[lo] - along ? lo - 1 : lo;
}

/** Image indices (ascending) of every image at the same position as sorted entry `k`. */
function samePosition({ along, index }: SlicePositions, k: number): number[] {
  let first = k;
  let last = k;
  while (first > 0 && along[k] - along[first - 1] < SAME_POSITION_MM) {
    first--;
  }
  while (last < along.length - 1 && along[last + 1] - along[k] < SAME_POSITION_MM) {
    last++;
  }
  return index.slice(first, last + 1).sort((x, y) => x - y);
}

/**
 * Image index of the acquired slice nearest `point`, or -1. When several images share a position
 * (DWI b-values, phases), stay on `currentIndex` if it is there, else take the image with the
 * same place in its group as the current one, so a remote scroll never switches b-value or phase.
 */
export function nearestSliceIndex(imageIds: string[], point, currentIndex = -1): number {
  const slices = imageIds.length ? slicePositions(imageIds) : null;
  if (!slices) {
    return -1;
  }
  const group = samePosition(slices, nearestSorted(slices.along, dot(point, slices.normal)));
  if (group.length === 1 || group.includes(currentIndex)) {
    return group.length === 1 ? group[0] : currentIndex;
  }
  const current = currentIndex >= 0 ? ipp(imageIds[currentIndex]) : null;
  const rank = current
    ? samePosition(slices, nearestSorted(slices.along, dot(current, slices.normal))).indexOf(
        currentIndex
      )
    : -1;
  return group[Math.min(Math.max(rank, 0), group.length - 1)];
}

/** Focal point and plane normal; a native PlanarViewport has no getCamera, only a view reference. */
function viewPlaneOf(viewport): { focalPoint: number[]; viewPlaneNormal: number[] } | null {
  if (typeof viewport.getCamera === 'function') {
    const { focalPoint, viewPlaneNormal } = viewport.getCamera();
    return focalPoint && viewPlaneNormal ? { focalPoint, viewPlaneNormal } : null;
  }
  const ref = viewport.getViewReference?.();
  return ref?.cameraFocalPoint && ref?.viewPlaneNormal
    ? { focalPoint: ref.cameraFocalPoint, viewPlaneNormal: ref.viewPlaneNormal }
    : null;
}

/** Move one viewport to the slice at `point`; returns false if it can't navigate. */
function moveViewportTo(viewport, point, normal): boolean {
  const imageIds = viewport.getImageIds?.() ?? [];
  const slices = imageIds.length ? slicePositions(imageIds) : null;
  let target = point;
  let referencedImageId;
  // Snap to a real acquired slice only when viewing in the acquisition plane. A reformat (a
  // sagittal of an axial scan) has no acquired slices along its normal: go to the point itself.
  if (slices && Math.abs(dot(slices.normal, normal)) > 0.99) {
    const index = nearestSliceIndex(imageIds, point, viewport.getCurrentImageIdIndex?.() ?? -1);
    if (viewport.type === STACK) {
      if (viewport.getCurrentImageIdIndex() !== index) {
        utilities.jumpToSlice(viewport.element, { imageIndex: index });
      }
      return true;
    }
    referencedImageId = imageIds[index];
    target = ipp(referencedImageId);
  } else if (viewport.type === STACK) {
    return false;
  }
  // A volume's slice index doesn't follow its image order: navigate by world position.
  if (typeof viewport.jumpToWorld === 'function') {
    viewport.jumpToWorld(target);
  } else if (typeof viewport.setViewReference === 'function') {
    // Native PlanarViewport (useNextViewports) has no jumpToWorld.
    viewport.setViewReference(
      referencedImageId
        ? { referencedImageId, cameraFocalPoint: target }
        : { cameraFocalPoint: target }
    );
    viewport.render();
  } else {
    return false;
  }
  return true;
}

/**
 * The viewport element for input on `node`. Anywhere in a viewport's pane counts: the slice
 * scrollbars are siblings of the cornerstone element, not inside it.
 */
function viewportElementOf(node) {
  const pane = node?.closest?.('.viewport-wrapper');
  const element = pane?.querySelector('.cornerstone-viewport-element');
  if (element) {
    return element;
  }
  for (let el = node; el && el !== document; el = el.parentElement) {
    try {
      if (getEnabledElement(el)) {
        return el;
      }
    } catch {
      // not a viewport element
    }
  }
  return null;
}

export default function setupCrossWindowSliceSync({ servicesManager }) {
  if (typeof BroadcastChannel === 'undefined') {
    return;
  }
  const { viewportGridService, displaySetService, cornerstoneViewportService } =
    servicesManager.services;
  const channel = new BroadcastChannel(CHANNEL);

  // The viewport element the reader is driving, or null.
  let driven = null;
  const onPointerInput = evt => {
    driven = viewportElementOf(evt.target);
  };
  const onKey = () => {
    driven =
      cornerstoneViewportService.getCornerstoneViewport(viewportGridService.getActiveViewportId())
        ?.element ?? null;
  };
  const listen = { capture: true, passive: true };
  ['wheel', 'pointerdown', 'touchstart'].forEach(type =>
    window.addEventListener(type, onPointerInput, listen)
  );
  window.addEventListener('keydown', onKey, listen);

  // What each viewport element shows (image list + plane); a change means new content.
  const contentKeys = new WeakMap();

  const onSliceChanged = evt => {
    const element = evt.target;
    const viewport = getEnabledElement(element)?.viewport;
    if (!viewport || !SLICE_VIEWPORT_TYPES.has(viewport.type)) {
      return;
    }
    const plane = viewPlaneOf(viewport);
    if (!plane) {
      return;
    }
    const { focalPoint, viewPlaneNormal } = plane;
    const imageIds = viewport.getImageIds?.() ?? [];
    const key = `${imageIds.length}|${imageIds[0]}|${viewPlaneNormal.map(v => v.toFixed(2))}`;
    const isNewContent = contentKeys.get(element) !== key;
    contentKeys.set(element, key);
    if (isNewContent && element === driven) {
      // A series or plane was just loaded here. Loading also jumps to its starting slice, which
      // isn't the reader scrolling: wait for their next input on it.
      driven = null;
    }
    if (element !== driven) {
      return;
    }
    const gridViewport = viewportGridService.getState().viewports.get(viewport.id);
    const metadata = gridViewport && getViewportMetadata(gridViewport, displaySetService);
    if (!metadata?.FrameOfReferenceUID) {
      return;
    }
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
    // This window is about to move without its reader: nothing here may post it back.
    driven = null;
    viewportGridService.getState().viewports.forEach(gridViewport => {
      try {
        const local = getViewportMetadata(gridViewport, displaySetService);
        const viewport = cornerstoneViewportService.getCornerstoneViewport(
          gridViewport.viewportOptions?.viewportId ?? gridViewport.viewportId
        );
        if (
          !local ||
          !viewport ||
          !SLICE_VIEWPORT_TYPES.has(viewport.type) ||
          local.FrameOfReferenceUID !== metadata.FrameOfReferenceUID ||
          !areViewportsCompatibleForSync(metadata, local) ||
          // Same plane, either scan direction.
          !viewPlaneOf(viewport) ||
          Math.abs(dot(viewPlaneOf(viewport).viewPlaneNormal, normal)) < 0.99
        ) {
          return;
        }
        moveViewportTo(viewport, point, normal);
      } catch (error) {
        // One viewport failing must not stop the others following.
        console.warn('Cross-window slice sync: could not move viewport', error);
      }
    });
  };
}
