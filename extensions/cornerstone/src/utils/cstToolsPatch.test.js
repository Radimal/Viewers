// Regression tests for patches/@cornerstonejs__tools@5.6.8.patch. If a cornerstone upgrade
// drops the patch, these fail. Madison's report: measurements stop showing while right-click
// still finds them.
const mockToolGroup = { _toolInstances: {} };
const mockAnnotations = [];

jest.mock('@cornerstonejs/core', () => ({
  getEnabledElement: el =>
    el ? { viewport: { element: el }, renderingEngineId: 're', viewportId: 'vp' } : undefined,
  getRenderingEngine: () => ({}),
  triggerEvent: jest.fn(),
}));
jest.mock('@cornerstonejs/tools/store/ToolGroupManager/index.js', () => ({
  getToolGroupForViewport: () => mockToolGroup,
}));
jest.mock('@cornerstonejs/tools/stateManagement/annotation/annotationState.js', () => ({
  getAnnotations: () => mockAnnotations,
}));
jest.mock('@cornerstonejs/tools/stateManagement/annotation/annotationVisibility.js', () => ({
  isAnnotationVisible: uid => uid !== 'hidden',
}));
const mockDrawnTools = [];
jest.mock('@cornerstonejs/tools/utilities/getToolsWithModesForElement.js', () => () => mockDrawnTools);
jest.mock('@cornerstonejs/tools/drawingSvg/index.js', () => ({
  draw: (_el, fn) => fn({}),
}));

import { getAnnotationNearPoint } from '@cornerstonejs/tools/utilities/getAnnotationNearPoint.js';
import { annotationRenderingEngine } from '@cornerstonejs/tools/stateManagement/annotation/AnnotationRenderingEngine.js';

describe('right-click finds only what is drawn', () => {
  const element = {};
  const tool = (mode, shown = a => a) => ({
    constructor: { toolName: 'Length' },
    mode,
    isPointNearTool: () => true,
    getHandleNearImagePoint: () => false,
    filterInteractableAnnotationsForElement: (_el, annotations) => annotations.filter(shown),
  });
  const setAnnotations = (...uids) => {
    mockAnnotations.length = 0;
    uids.forEach(annotationUID => mockAnnotations.push({ annotationUID }));
  };

  it('finds a visible measurement from an active tool', () => {
    setAnnotations('a');
    mockToolGroup._toolInstances = { Length: tool('Active') };
    expect(getAnnotationNearPoint(element, [0, 0])?.annotationUID).toBe('a');
  });

  it('skips a measurement hidden with the eye icon, finding the visible one under it', () => {
    setAnnotations('hidden', 'b');
    mockToolGroup._toolInstances = { Length: tool('Passive') };
    expect(getAnnotationNearPoint(element, [0, 0])?.annotationUID).toBe('b');
  });

  it('skips a measurement drawing filters out (e.g. another MPR slice)', () => {
    setAnnotations('other-slice');
    mockToolGroup._toolInstances = { Length: tool('Active', () => false) };
    expect(getAnnotationNearPoint(element, [0, 0])).toBeNull();
  });

  it("still finds other tools' measurements when one tool's filter throws", () => {
    setAnnotations('a');
    const broken = {
      ...tool('Active'),
      filterInteractableAnnotationsForElement: () => {
        throw new Error('filter failed');
      },
    };
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    mockToolGroup._toolInstances = { Broken: broken, Length: tool('Active') };
    expect(getAnnotationNearPoint(element, [0, 0])?.annotationUID).toBe('a');
    console.warn.mockRestore();
  });

  it('skips tools that are Disabled, since they are not drawn', () => {
    setAnnotations('a');
    mockToolGroup._toolInstances = { Length: tool('Disabled') };
    expect(getAnnotationNearPoint(element, [0, 0])).toBeNull();
  });
});

describe('one drawing error does not stop all measurement drawing', () => {
  // Real browsers run the frame callback later, so _animationFrameSet is true when it throws.
  // Queue it, as the browser does, so the test fails if the reset in the outer finally is lost.
  let frames;
  const flushFrame = () => frames.shift()?.();
  beforeEach(() => {
    frames = [];
    jest.spyOn(window, 'requestAnimationFrame').mockImplementation(cb => frames.push(cb));
    jest.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {});
  });
  afterEach(() => {
    jest.restoreAllMocks();
    annotationRenderingEngine.removeViewportElement('bad', { id: 'bad' });
  });

  it('keeps drawing other viewports after one throws', () => {
    const bad = { id: 'bad' };
    const good = { id: 'good' };
    annotationRenderingEngine.addViewportElement('bad', bad);
    annotationRenderingEngine.addViewportElement('good', good);
    frames.length = 0;
    const drawn = [];
    const triggerRender = annotationRenderingEngine._triggerRender;
    annotationRenderingEngine._triggerRender = el => {
      if (el === bad) {
        throw new Error('renderAnnotation failed');
      }
      drawn.push(el.id);
    };

    annotationRenderingEngine.renderViewport(bad);
    expect(annotationRenderingEngine._animationFrameSet).toBe(true);
    expect(flushFrame).toThrow('renderAnnotation failed');
    expect(annotationRenderingEngine._animationFrameSet).toBe(false);

    annotationRenderingEngine.renderViewport(good);
    flushFrame();
    expect(drawn).toEqual(['good']);
    annotationRenderingEngine._triggerRender = triggerRender;
    annotationRenderingEngine.removeViewportElement('good', good);
  });

  it("draws every tool in a viewport when one tool's renderAnnotation throws, then rethrows", () => {
    const drawn = [];
    mockDrawnTools.length = 0;
    mockDrawnTools.push(
      {
        renderAnnotation: () => {
          throw new Error('renderAnnotation failed');
        },
      },
      { renderAnnotation: () => drawn.push('Length') }
    );
    expect(() => annotationRenderingEngine._triggerRender({ id: 'vp' })).toThrow(
      'renderAnnotation failed'
    );
    expect(drawn).toEqual(['Length']);
  });
});
