jest.mock('@cornerstonejs/core', () => ({
  Enums: { Events: {}, ViewportType: { STACK: 'stack' } },
  metaData: { get: (_type, id) => ({ imagePositionPatient: [5, 5, Number(id)] }) },
  utilities: {},
  getEnabledElement: () => null,
}));
jest.mock('./autoImageSliceSync', () => ({}));

import { closestSliceIndex } from './crossWindowSliceSync';

it('finds the slice nearest a point along the plane normal, either scan direction', () => {
  const ids = ['0', '3', '6', '9'];
  // In-plane offset (x, y) doesn't matter, only the distance along the normal.
  expect(closestSliceIndex(ids, [100, -40, 4], [0, 0, 1])).toBe(1);
  expect(closestSliceIndex(ids, [0, 0, 4], [0, 0, -1])).toBe(1);
  expect(closestSliceIndex(ids, [0, 0, 50], [0, 0, 1])).toBe(3); // past the end: last slice
  expect(closestSliceIndex([], [0, 0, 0], [0, 0, 1])).toBe(-1);
});
