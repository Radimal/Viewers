const mockViewport = { id: 'vp-right', slices: 1, getNumberOfSlices() { return this.slices; } };

jest.mock('@cornerstonejs/tools', () => ({
  StackScrollTool: class {
    configuration: Record<string, any> = { invert: false };
    scrolled = 0;
    mouseWheelCallback() {
      this.scrolled += 1;
    }
  },
}));
jest.mock('@cornerstonejs/core', () => ({
  getEnabledElement: () => ({ viewport: mockViewport }),
}));

import SeriesWheelStackScrollTool from './SeriesWheelStackScrollTool';

const wheel = direction => ({ detail: { element: {}, wheel: { direction } } });
const runCommand = jest.fn();

beforeEach(() => {
  jest.useFakeTimers();
  runCommand.mockClear();
  mockViewport.slices = 1;
  SeriesWheelStackScrollTool.commandsManager = { runCommand };
});

it('steps the hovered single-image viewport to the next series', () => {
  new SeriesWheelStackScrollTool().mouseWheelCallback(wheel(1));

  expect(runCommand).toHaveBeenCalledWith('updateViewportDisplaySet', {
    viewportId: 'vp-right',
    direction: 1,
    excludeNonImageModalities: true,
  });
});

it('flips direction with Invert Scroll Wheel', () => {
  const tool = new SeriesWheelStackScrollTool();
  tool.configuration.invert = true;

  tool.mouseWheelCallback(wheel(1));

  expect(runCommand.mock.calls[0][1].direction).toBe(-1);
});

it('moves one series per flick, then again after the cooldown', () => {
  const tool = new SeriesWheelStackScrollTool();
  tool.mouseWheelCallback(wheel(1));
  tool.mouseWheelCallback(wheel(1));
  expect(runCommand).toHaveBeenCalledTimes(1);

  jest.advanceTimersByTime(300);
  tool.mouseWheelCallback(wheel(1));
  expect(runCommand).toHaveBeenCalledTimes(2);
});

it('scrolls slices as before on a multi-image stack', () => {
  mockViewport.slices = 40;
  const tool = new SeriesWheelStackScrollTool();

  tool.mouseWheelCallback(wheel(1));

  expect(runCommand).not.toHaveBeenCalled();
  expect((tool as any).scrolled).toBe(1);
});
