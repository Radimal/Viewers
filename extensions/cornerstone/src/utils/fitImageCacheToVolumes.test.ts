import { cache } from '@cornerstonejs/core';
import { fitImageCacheToVolumes, DEFAULT_IMAGE_CACHE_BYTES } from './fitImageCacheToVolumes';

jest.mock('@cornerstonejs/core', () => {
  let max = 0;
  let volumes = [];
  return {
    cache: {
      getVolumes: () => volumes,
      getMaxCacheSize: () => max,
      setMaxCacheSize: n => (max = n),
      __set: (m, v) => ((max = m), (volumes = v)),
    },
  };
});

const GB = 1024 * 1024 * 1024;
// An Int16 CT volume of the given size in GB.
const ct = gb => ({ dataType: 'Int16Array', numVoxels: (gb * GB) / 2 });
const set = (max, volumes) => (cache as unknown as { __set }).__set(max, volumes);

describe('fitImageCacheToVolumes', () => {
  it('keeps the 2 GB default when the open volumes fit', () => {
    set(DEFAULT_IMAGE_CACHE_BYTES, [ct(0.8), ct(0.5)]);
    fitImageCacheToVolumes();
    expect(cache.getMaxCacheSize()).toBe(DEFAULT_IMAGE_CACHE_BYTES);
  });

  it('raises the limit so a large volume keeps all its slices', () => {
    set(DEFAULT_IMAGE_CACHE_BYTES, [ct(1.5), ct(0.75)]);
    fitImageCacheToVolumes();
    expect(cache.getMaxCacheSize()).toBe(2.25 * GB);
  });

  it('never goes above the old 3 GB limit', () => {
    set(DEFAULT_IMAGE_CACHE_BYTES, [ct(2), ct(2)]);
    fitImageCacheToVolumes();
    expect(cache.getMaxCacheSize()).toBe(3 * GB);
  });

  it('never lowers a larger configured limit', () => {
    set(5 * GB, [ct(0.5)]);
    fitImageCacheToVolumes();
    expect(cache.getMaxCacheSize()).toBe(5 * GB);
  });

  it('counts RGB components', () => {
    set(DEFAULT_IMAGE_CACHE_BYTES, [
      { dataType: 'Uint8Array', numVoxels: GB, voxelManager: { numberOfComponents: 3 } },
    ]);
    fitImageCacheToVolumes();
    expect(cache.getMaxCacheSize()).toBe(3 * GB);
  });
});
