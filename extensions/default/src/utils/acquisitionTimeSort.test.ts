import { acquiredAt, compareAcquisitionTime } from './acquisitionTimeSort';

const ds = (SeriesNumber, image) => ({
  SeriesNumber,
  SeriesInstanceUID: `s${SeriesNumber}`,
  instances: [image],
});

it('orders thumbnails by when the image was taken, untimed last', () => {
  const sets = [
    ds(1, { AcquisitionDate: '20261118', AcquisitionTime: '190210' }),
    ds(2, { AcquisitionDate: '20261118', AcquisitionTime: '173005.5' }),
    ds(3, {}), // no time recorded
    ds(4, { ContentDate: '20261118', ContentTime: '18:31:00' }), // content time, with colons
    ds(5, { AcquisitionDateTime: '20261118173004' }),
    ds(6, { AcquisitionDate: '20261117', AcquisitionTime: '235959' }), // the day before
  ];
  expect(sets.sort(compareAcquisitionTime).map(s => s.SeriesNumber)).toEqual([6, 5, 2, 4, 1, 3]);
});

it('breaks ties by series number', () => {
  const t = { AcquisitionDate: '20261118', AcquisitionTime: '173000' };
  expect([ds(9, t), ds(2, t)].sort(compareAcquisitionTime).map(s => s.SeriesNumber)).toEqual([
    2, 9,
  ]);
});

it('reads dotted dates and drops UTC offsets', () => {
  const at = image => acquiredAt(ds(1, image));
  expect(at({ AcquisitionDate: '2026.11.18', AcquisitionTime: '173000' })).toBe(20261118173000);
  expect(at({ AcquisitionDate: '2026-11-18', AcquisitionTime: '17:30:00.25' })).toBe(
    20261118173000.25
  );
  expect(at({ AcquisitionDateTime: '202611181730+0100' })).toBe(20261118173000);
  expect(at({ AcquisitionDateTime: '20261118173004.5-0500' })).toBe(20261118173004.5);
  expect(at({ AcquisitionDate: '2026', AcquisitionTime: '1730' })).toBeUndefined();
});

it('marks untimed display sets to stay last', () => {
  expect(compareAcquisitionTime.keepLast(ds(1, {}))).toBe(true);
  expect(compareAcquisitionTime.keepLast(ds(1, { AcquisitionDateTime: '20261118173004' }))).toBe(
    false
  );
});
