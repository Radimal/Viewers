import { cache } from '@cornerstonejs/core';

const ONE_GB = 1024 * 1024 * 1024;

// Radimal: cornerstone keeps up to 3 GB of decoded images by default. Chrome and Edge run out of
// memory for one tab around there on large CTs, even on 32 GB machines ("Array buffer allocation
// failed", RADIMAL-VIEWER-M), so stack reading starts at 2 GB.
export const STACK_IMAGE_CACHE_BYTES = 2 * ONE_GB;
// iOS/iPadOS Safari (and every iOS browser, all WebKit) kills a tab far below 2 GB and reloads it:
// readers see the viewer refresh, then "A problem repeatedly occurred", typically while scrolling
// through ultrasound cine clips, whose frames pile up in the cache. Desktop Safari is unaffected.
// Two tiers by device type: Safari doesn't expose RAM (no navigator.deviceMemory), and iPhones
// (4-8 GB) get less per tab than iPads (3-16 GB). A reported echo study has 910x1260 colour clips
// of 134-587 MB each once decoded; an iPad crashed after about two of them under the old 2 GB cap.
// 768 MB still holds the largest of those clips whole, so cine never refetches on iPad. Frames are
// evicted one at a time, oldest first, so a clip larger than the cap still plays (refetching).
// ponytail: one figure for every iPad, including 3 GB base models; lower it if Sentry shows iPads
// still losing WebGL contexts.
export const IPHONE_STACK_IMAGE_CACHE_BYTES = 512 * 1024 * 1024;
export const IPAD_STACK_IMAGE_CACHE_BYTES = 768 * 1024 * 1024;
// cornerstone's own default, which every reader had before.
const VOLUME_IMAGE_CACHE_BYTES = 3 * ONE_GB;

let configured = false;
let volumeBytes = VOLUME_IMAGE_CACHE_BYTES;

/** Starting stack cache for this device. */
export function defaultStackImageCacheBytes(): number {
  const ua = navigator.userAgent || '';
  // iPadOS, and iPhone with "Request Desktop Website", report a Mac user agent: a touch-capable
  // "Mac" is one of the two, told apart by screen size (largest iPhone is 956 points tall).
  const touchMac = /Macintosh/.test(ua) && navigator.maxTouchPoints > 1;
  const phoneScreen = Math.max(screen.width, screen.height) < 1024;
  if (/iPhone|iPod/.test(ua) || (touchMac && phoneScreen)) {
    return IPHONE_STACK_IMAGE_CACHE_BYTES;
  }
  return /iPad/.test(ua) || touchMac ? IPAD_STACK_IMAGE_CACHE_BYTES : STACK_IMAGE_CACHE_BYTES;
}

/** Set the limit once at startup. A configured appConfig.maxCacheSize is final. */
export function initImageCacheLimit(maxCacheSize?: number): void {
  const bytes = maxCacheSize || defaultStackImageCacheBytes();
  configured = Boolean(maxCacheSize);
  // iPhone/iPad: 3 GB gets the tab killed, so volumes get twice the stack tier (1 GB / 1.5 GB),
  // room for a 1000-slice 512x512 16-bit CT (~525 MB). ponytail: fixed ceiling, not sized per volume; size it
  // from the volume's dimensions if iOS readers report MPR gaps on bigger volumes.
  volumeBytes = bytes < STACK_IMAGE_CACHE_BYTES ? 2 * bytes : VOLUME_IMAGE_CACHE_BYTES;
  cache.setMaxCacheSize(bytes);
}

/**
 * Volume slices are ordinary cache entries, evicted oldest-first alongside stack images and
 * labelmaps. Any limit under 3 GB would evict them sooner than before and leave gaps in MPR (why
 * the Nov 25 Safari cap was reverted), so a session that opens a volume gets the full 3 GB back
 * (iPhone/iPad get a smaller volume ceiling, see initImageCacheLimit).
 * ponytail: volume sessions get no memory saving; pin volume slices against eviction instead if
 * Sentry still shows MPR sessions running out.
 */
export function restoreFullImageCacheForVolumes(): void {
  if (!configured && cache.getMaxCacheSize() < volumeBytes) {
    cache.setMaxCacheSize(volumeBytes);
  }
}

/**
 * iPhone/iPad only: true when the open volumes can't all fit under the device's volume ceiling, so
 * slices get evicted and MPR may silently have gaps. Stack images are older and go first, so only
 * the volumes themselves are counted; a volume just under the ceiling doesn't warn.
 */
export function volumesExceedDeviceCache(): boolean {
  if (configured || volumeBytes >= VOLUME_IMAGE_CACHE_BYTES) {
    return false;
  }
  const total = cache.getVolumes().reduce((sum, volume) => {
    if (!volume?.numVoxels) {
      return sum; // still being created
    }
    const bytesPerVoxel = globalThis[volume.dataType]?.BYTES_PER_ELEMENT ?? 4;
    const components = volume.voxelManager?.numberOfComponents ?? 1;
    return sum + volume.numVoxels * bytesPerVoxel * components;
  }, 0);
  return total > volumeBytes;
}
