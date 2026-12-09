import { cache } from '@cornerstonejs/core';

const ONE_GB = 1024 * 1024 * 1024;

// Radimal: cornerstone keeps up to 3 GB of decoded images by default. Chrome and Edge run out of
// memory for one tab around there on large CTs, even on 32 GB machines ("Array buffer allocation
// failed", RADIMAL-VIEWER-M), so the cache starts at 2 GB.
export const DEFAULT_IMAGE_CACHE_BYTES = 2 * ONE_GB;
// cornerstone's own default, the limit every reader had before.
const MAX_IMAGE_CACHE_BYTES = 3 * ONE_GB;

function volumeBytes(volume): number {
  const bytesPerValue = globalThis[volume.dataType]?.BYTES_PER_ELEMENT ?? 4;
  const components = volume.voxelManager?.numberOfComponents ?? 1;
  return (volume.numVoxels ?? 0) * bytesPerValue * components;
}

/**
 * A volume's slices are ordinary cache entries, so a cache smaller than the open volumes evicts
 * slices and MPR shows gaps. Raise the limit to hold every cached volume, but never above the
 * 3 GB every reader had before, and never lower it.
 * ponytail: volumes stay cached after their viewport closes, so a long MPR session climbs back
 * toward 3 GB; drop closed volumes from the sum if Sentry still shows those sessions running out.
 */
export function fitImageCacheToVolumes(): void {
  const needed = cache.getVolumes().reduce((sum, volume) => sum + volumeBytes(volume), 0);
  const limit = Math.min(needed, MAX_IMAGE_CACHE_BYTES);
  if (limit > cache.getMaxCacheSize()) {
    cache.setMaxCacheSize(limit);
  }
}
