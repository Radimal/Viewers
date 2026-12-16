jest.mock('@cornerstonejs/core', () => ({
  Enums: {
    Events: {},
    ViewportType: { STACK: 'stack', ORTHOGRAPHIC: 'orthographic', PLANAR_NEXT: 'planarNext' },
  },
  metaData: {
    // imageId "z" is an axial slice at height z; "noiop:*" has no orientation.
    get: (_type, id) =>
      id.startsWith('noiop')
        ? { imagePositionPatient: [0, 0, 0] }
        : { imagePositionPatient: [5, 5, Number(id)], imageOrientationPatient: [1, 0, 0, 0, 1, 0] },
  },
  utilities: {},
  getEnabledElement: () => null,
}));
jest.mock('./autoImageSliceSync', () => ({}));

import { nearestSliceIndex } from './crossWindowSliceSync';

it('finds the acquired slice nearest a point along the scan normal', () => {
  const ids = ['0', '3', '6', '9'];
  // In-plane offset (x, y) doesn't matter, only the distance along the normal.
  expect(nearestSliceIndex(ids, [100, -40, 4])).toBe(1);
  expect(nearestSliceIndex(ids, [0, 0, 4.6])).toBe(2);
  expect(nearestSliceIndex(ids, [0, 0, 50])).toBe(3); // past the end: last slice
  expect(nearestSliceIndex(ids, [0, 0, -50])).toBe(0); // before the start: first slice
});

it('returns the image index when the series is stored in reverse order', () => {
  expect(nearestSliceIndex(['9', '6', '3', '0'], [0, 0, 2])).toBe(2);
});

it('returns -1 with no slices or no orientation', () => {
  expect(nearestSliceIndex([], [0, 0, 0])).toBe(-1);
  expect(nearestSliceIndex(['noiop:1'], [0, 0, 0])).toBe(-1);
});

it('keeps the same b-value or phase when several images share a position', () => {
  // Two images per position (e.g. b=0 then b=1000), interleaved.
  const ids = ['0', '0', '3', '3', '6', '6'];
  expect(nearestSliceIndex(ids, [0, 0, 3], 3)).toBe(3); // already there: stay put
  expect(nearestSliceIndex(ids, [0, 0, 3], 0)).toBe(2); // came from b=0: the b=0 image
  expect(nearestSliceIndex(ids, [0, 0, 3], 1)).toBe(3); // came from b=1000: the b=1000 image
  expect(nearestSliceIndex(ids, [0, 0, 6], 3)).toBe(5); // came from b=1000: the b=1000 image
});
