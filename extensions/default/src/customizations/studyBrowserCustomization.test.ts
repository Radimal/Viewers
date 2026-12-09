// Only the sort functions are under test; skip the modules the menu items pull in.
jest.mock('../utils/layerConfigurationUtils', () => ({ isCPURenderedViewport: () => false }));
jest.mock('../utils/radimalCaseStatus', () => ({ hasCase: () => true }));

import customization from './studyBrowserCustomization';

const sort = customization['studyBrowser.sortFunctions'].find(
  s => s.label === 'Acquisition Time'
).sortFunction;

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
  expect(sets.sort(sort).map(s => s.SeriesNumber)).toEqual([6, 5, 2, 4, 1, 3]);
});

it('breaks ties by series number', () => {
  const t = { AcquisitionDate: '20261118', AcquisitionTime: '173000' };
  expect([ds(9, t), ds(2, t)].sort(sort).map(s => s.SeriesNumber)).toEqual([2, 9]);
});
