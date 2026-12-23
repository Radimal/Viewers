import { legacyViewportOperations } from './LegacyViewportOperations';

// Reset must recreate the LUT for inverted (MONOCHROME1) images: cs3d's
// resetProperties restores pre-invert transfer function nodes while the
// invert flag stays true, so without the recreate the image flips visually.
describe('legacy reset MONOCHROME1 LUT repair', () => {
  const makeViewport = invert => ({
    resetProperties: jest.fn(),
    resetCamera: jest.fn(),
    getProperties: jest.fn(() => ({ invert, voiRange: { lower: 10, upper: 90 } })),
    setVOI: jest.fn(),
  });

  it('recreates the LUT when the reset state is inverted', () => {
    const vp = makeViewport(true);
    legacyViewportOperations.reset(vp);
    expect(vp.resetProperties).toHaveBeenCalled();
    expect(vp.setVOI).toHaveBeenCalledWith(
      { lower: 10, upper: 90 },
      { forceRecreateLUTFunction: true }
    );
    expect(vp.resetCamera).toHaveBeenCalled();
  });

  it('leaves non-inverted images alone', () => {
    const vp = makeViewport(false);
    legacyViewportOperations.reset(vp);
    expect(vp.setVOI).not.toHaveBeenCalled();
    expect(vp.resetCamera).toHaveBeenCalled();
  });
});

describe('legacy reset before the first image loads', () => {
  it('does nothing instead of crashing on a stack viewport with no image yet', () => {
    const vp = {
      getCornerstoneImage: () => undefined,
      resetProperties: jest.fn(),
      resetCamera: jest.fn(),
    };
    legacyViewportOperations.reset(vp);
    expect(vp.resetProperties).not.toHaveBeenCalled();
    expect(vp.resetCamera).not.toHaveBeenCalled();
  });

  it('resets once the image is there', () => {
    const vp = {
      getCornerstoneImage: () => ({}),
      resetProperties: jest.fn(),
      resetCamera: jest.fn(),
      getProperties: () => ({ invert: false }),
    };
    legacyViewportOperations.reset(vp);
    expect(vp.resetProperties).toHaveBeenCalled();
    expect(vp.resetCamera).toHaveBeenCalled();
  });
});

// cs3d's 3D resetProperties lands the series' DICOM window on the preset asynchronously,
// rendering the volume white: 3D reset restores the stored defaults and opening camera itself.
describe('legacy reset on a 3D viewport', () => {
  it('restores the stored defaults and the opening camera, never resetProperties', () => {
    const defaults = { preset: 'CT-Bone', voiRange: { lower: -3024, upper: 3071 } };
    const initialCamera = { viewPlaneNormal: [0, -1, 0] };
    const vp = {
      type: 'volume3d',
      initialCamera,
      getVolumeId: () => 'vol',
      getDefaultProperties: jest.fn(() => defaults),
      setProperties: jest.fn(),
      setCamera: jest.fn(),
      resetCamera: jest.fn(),
      resetProperties: jest.fn(),
    };
    legacyViewportOperations.reset(vp);
    expect(vp.getDefaultProperties).toHaveBeenCalledWith('vol');
    expect(vp.setProperties).toHaveBeenCalledWith(defaults);
    expect(vp.setCamera).toHaveBeenCalledWith(initialCamera);
    expect(vp.resetCamera).toHaveBeenCalled();
    expect(vp.resetProperties).not.toHaveBeenCalled();
  });
});

describe('legacy reset on a 3D viewport with no stored preset', () => {
  it('keeps the cs3d resetProperties path', () => {
    const vp = {
      type: 'volume3d',
      getVolumeId: () => 'vol',
      getDefaultProperties: () => ({}),
      setProperties: jest.fn(),
      resetProperties: jest.fn(),
      resetCamera: jest.fn(),
      getProperties: () => ({ invert: false }),
    };
    legacyViewportOperations.reset(vp);
    expect(vp.resetProperties).toHaveBeenCalled();
    expect(vp.setProperties).not.toHaveBeenCalled();
  });
});
