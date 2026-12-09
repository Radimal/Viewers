import { cache } from '@cornerstonejs/core';
import {
  initImageCacheLimit,
  restoreFullImageCacheForVolumes,
  STACK_IMAGE_CACHE_BYTES,
} from './imageCacheLimit';

jest.mock('@cornerstonejs/core', () => {
  let max = 0;
  return {
    cache: {
      getMaxCacheSize: () => max,
      setMaxCacheSize: n => (max = n),
    },
  };
});

const GB = 1024 * 1024 * 1024;

describe('image cache limit', () => {
  it('starts stack reading at 2 GB', () => {
    initImageCacheLimit(undefined);
    expect(cache.getMaxCacheSize()).toBe(STACK_IMAGE_CACHE_BYTES);
  });

  it('gives a session that opens a volume the full 3 GB, as before', () => {
    initImageCacheLimit(undefined);
    restoreFullImageCacheForVolumes();
    expect(cache.getMaxCacheSize()).toBe(3 * GB);
  });

  it('never changes a configured limit, smaller or larger', () => {
    initImageCacheLimit(1 * GB);
    restoreFullImageCacheForVolumes();
    expect(cache.getMaxCacheSize()).toBe(1 * GB);

    initImageCacheLimit(5 * GB);
    restoreFullImageCacheForVolumes();
    expect(cache.getMaxCacheSize()).toBe(5 * GB);
  });

  it('never lowers a limit something else raised (dynamic volumes set 5 GB)', () => {
    initImageCacheLimit(undefined);
    cache.setMaxCacheSize(5 * GB);
    restoreFullImageCacheForVolumes();
    expect(cache.getMaxCacheSize()).toBe(5 * GB);
  });
});
