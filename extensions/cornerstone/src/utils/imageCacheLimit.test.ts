import { cache } from '@cornerstonejs/core';
import {
  initImageCacheLimit,
  IPAD_STACK_IMAGE_CACHE_BYTES,
  IPHONE_STACK_IMAGE_CACHE_BYTES,
  restoreFullImageCacheForVolumes,
  STACK_IMAGE_CACHE_BYTES,
  volumesExceedDeviceCache,
} from './imageCacheLimit';

let mockVolumes = [];
jest.mock('@cornerstonejs/core', () => {
  let max = 0;
  return {
    cache: {
      getMaxCacheSize: () => max,
      setMaxCacheSize: n => (max = n),
      getVolumes: () => mockVolumes,
    },
  };
});

const GB = 1024 * 1024 * 1024;

describe('image cache limit', () => {
  it('starts stack reading at 2 GB', () => {
    initImageCacheLimit(undefined);
    expect(cache.getMaxCacheSize()).toBe(STACK_IMAGE_CACHE_BYTES);
  });

  describe('on iPhone and iPad', () => {
    const realUA = navigator.userAgent;
    const setDevice = (userAgent: string, maxTouchPoints: number) => {
      Object.defineProperty(navigator, 'userAgent', { value: userAgent, configurable: true });
      Object.defineProperty(navigator, 'maxTouchPoints', {
        value: maxTouchPoints,
        configurable: true,
      });
    };
    const setScreen = (width: number, height: number) => {
      Object.defineProperty(screen, 'width', { value: width, configurable: true });
      Object.defineProperty(screen, 'height', { value: height, configurable: true });
    };
    beforeEach(() => setScreen(1024, 1366));
    afterEach(() => setDevice(realUA, 0));

    it('starts at 512 MB on an iPhone', () => {
      setDevice('Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15', 5);
      initImageCacheLimit(undefined);
      expect(cache.getMaxCacheSize()).toBe(IPHONE_STACK_IMAGE_CACHE_BYTES);
      expect(IPHONE_STACK_IMAGE_CACHE_BYTES).toBe(512 * 1024 * 1024);
    });

    it('starts at 768 MB on an iPad, which reports a Mac user agent', () => {
      setDevice('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15', 5);
      initImageCacheLimit(undefined);
      expect(cache.getMaxCacheSize()).toBe(IPAD_STACK_IMAGE_CACHE_BYTES);
      expect(IPAD_STACK_IMAGE_CACHE_BYTES).toBe(768 * 1024 * 1024);
    });

    it('treats an iPad that still sends an iPad user agent as an iPad', () => {
      setDevice('Mozilla/5.0 (iPad; CPU OS 15_8 like Mac OS X) AppleWebKit/605.1.15', 5);
      initImageCacheLimit(undefined);
      expect(cache.getMaxCacheSize()).toBe(IPAD_STACK_IMAGE_CACHE_BYTES);
    });

    it('leaves desktop Safari (a Mac without touch) at 2 GB', () => {
      setDevice('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15', 0);
      initImageCacheLimit(undefined);
      expect(cache.getMaxCacheSize()).toBe(STACK_IMAGE_CACHE_BYTES);
    });

    it('gives an iPhone in desktop-website mode (touch Mac UA, phone screen) the iPhone tier', () => {
      setDevice('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15', 5);
      setScreen(430, 932);
      initImageCacheLimit(undefined);
      expect(cache.getMaxCacheSize()).toBe(IPHONE_STACK_IMAGE_CACHE_BYTES);
    });

    it('gives volumes twice the device tier on iPad and iPhone, not 3 GB', () => {
      setDevice('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15', 5);
      initImageCacheLimit(undefined);
      restoreFullImageCacheForVolumes();
      expect(cache.getMaxCacheSize()).toBe(1.5 * GB);

      setDevice('Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15', 5);
      initImageCacheLimit(undefined);
      restoreFullImageCacheForVolumes();
      expect(cache.getMaxCacheSize()).toBe(1 * GB);
    });

    it('warns only when the open volumes pass the iOS volume ceiling', () => {
      setDevice('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15', 5);
      initImageCacheLimit(undefined);
      // 512x512x2800 Int16 = 1.37 GB: just under iPad's 1.5 GB
      const ct = { numVoxels: 512 * 512 * 2800, dataType: 'Int16Array' };
      mockVolumes = [ct, undefined];
      expect(volumesExceedDeviceCache()).toBe(false);
      mockVolumes = [{ ...ct, dataType: 'Float32Array' }]; // 2.7 GB
      expect(volumesExceedDeviceCache()).toBe(true);
      mockVolumes = [ct, { numVoxels: 512 * 512 * 400, dataType: 'Int16Array' }]; // two together
      expect(volumesExceedDeviceCache()).toBe(true);

      setDevice('Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15', 5);
      initImageCacheLimit(undefined);
      mockVolumes = [ct]; // over iPhone's 1 GB
      expect(volumesExceedDeviceCache()).toBe(true);
      mockVolumes = [];
    });

    it('still uses a configured limit as is', () => {
      setDevice('Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15', 5);
      initImageCacheLimit(1 * GB);
      expect(cache.getMaxCacheSize()).toBe(1 * GB);
    });
  });

  it('gives a session that opens a volume the full 3 GB, as before', () => {
    initImageCacheLimit(undefined);
    restoreFullImageCacheForVolumes();
    expect(cache.getMaxCacheSize()).toBe(3 * GB);
  });

  it('never warns on desktop, whatever the volume size', () => {
    initImageCacheLimit(undefined);
    mockVolumes = [{ numVoxels: 512 * 512 * 5000, dataType: 'Float32Array' }];
    expect(volumesExceedDeviceCache()).toBe(false);
    mockVolumes = [];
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
