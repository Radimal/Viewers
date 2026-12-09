import { cache } from '@cornerstonejs/core';

const ONE_GB = 1024 * 1024 * 1024;

// Radimal: cornerstone keeps up to 3 GB of decoded images by default. Chrome and Edge run out of
// memory for one tab around there on large CTs, even on 32 GB machines ("Array buffer allocation
// failed", RADIMAL-VIEWER-M), so stack reading starts at 2 GB.
export const STACK_IMAGE_CACHE_BYTES = 2 * ONE_GB;
// cornerstone's own default, which every reader had before.
const VOLUME_IMAGE_CACHE_BYTES = 3 * ONE_GB;

let configured = false;

/** Set the limit once at startup. A configured appConfig.maxCacheSize is final. */
export function initImageCacheLimit(maxCacheSize?: number): void {
  configured = Boolean(maxCacheSize);
  cache.setMaxCacheSize(maxCacheSize || STACK_IMAGE_CACHE_BYTES);
}

/**
 * Volume slices are ordinary cache entries, evicted oldest-first alongside stack images and
 * labelmaps. Any limit under 3 GB would evict them sooner than before and leave gaps in MPR (why
 * the Nov 25 Safari cap was reverted), so a session that opens a volume gets the full 3 GB back.
 * ponytail: volume sessions get no memory saving; pin volume slices against eviction instead if
 * Sentry still shows MPR sessions running out.
 */
export function restoreFullImageCacheForVolumes(): void {
  if (!configured && cache.getMaxCacheSize() < VOLUME_IMAGE_CACHE_BYTES) {
    cache.setMaxCacheSize(VOLUME_IMAGE_CACHE_BYTES);
  }
}
