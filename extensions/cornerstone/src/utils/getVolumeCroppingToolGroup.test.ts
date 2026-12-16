import getVolumeCroppingToolGroup, { getVolumeCroppingState } from './getVolumeCroppingToolGroup';

jest.mock('@cornerstonejs/tools', () => ({
  Enums: { ToolModes: { Active: 'Active', Passive: 'Passive', Disabled: 'Disabled' } },
}));
jest.mock('../initCornerstoneTools', () => ({
  toolNames: { VolumeCropping: 'VolumeCropping' },
}));

const makeGroup = ({
  mode = undefined,
  primary = 'TrackballRotate',
  viewportIds = ['v3d'],
} = {}) => ({
  hasTool: name => name === 'VolumeCropping',
  getToolOptions: () => (mode ? { mode } : undefined),
  getActivePrimaryMouseButtonTool: () => primary,
  getViewportIds: () => viewportIds,
});

describe('getVolumeCroppingState', () => {
  it('reports the state that the user sees', () => {
    expect(getVolumeCroppingState(makeGroup())).toBe('Disabled');
    expect(getVolumeCroppingState(makeGroup({ mode: 'Disabled' }))).toBe('Disabled');
    expect(getVolumeCroppingState(makeGroup({ mode: 'Active', primary: 'VolumeCropping' }))).toBe(
      'Active'
    );
    // CS3D keeps Active mode while a SHIFT binding remains; another primary tool means Passive.
    expect(getVolumeCroppingState(makeGroup({ mode: 'Active' }))).toBe('Passive');
  });
});

describe('getVolumeCroppingToolGroup', () => {
  it('uses the viewport group, else the first populated group with the tool', () => {
    const empty = makeGroup({ viewportIds: [] });
    const populated = makeGroup();
    const service = {
      getToolGroupForViewport: id => (id === 'v3d' ? populated : undefined),
      getToolGroupIds: () => ['empty', 'populated'],
      getToolGroup: id => (id === 'empty' ? empty : populated),
    };
    expect(getVolumeCroppingToolGroup(service as never, 'v3d')).toBe(populated);
    expect(getVolumeCroppingToolGroup(service as never, 'mpr')).toBe(populated);
  });
});

describe('getVolumeCroppingToolGroup without a 3D viewport', () => {
  it('returns a group whose crop is still on, so the button can turn it off', () => {
    const on = makeGroup({ mode: 'Active', viewportIds: [] });
    const service = {
      getToolGroupForViewport: () => undefined,
      getToolGroupIds: () => ['on'],
      getToolGroup: () => on,
    };
    expect(getVolumeCroppingToolGroup(service as never, 'mpr')).toBe(on);
    const off = makeGroup({ viewportIds: [] });
    service.getToolGroup = () => off;
    expect(getVolumeCroppingToolGroup(service as never, 'mpr')).toBeUndefined();
  });
});
