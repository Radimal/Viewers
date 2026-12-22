jest.mock('@cornerstonejs/tools', () => ({
  ArrowAnnotateTool: class {
    static toolName = 'ArrowAnnotate';
    editData;
    addNewAnnotation = () => {
      this.editData = { handleIndex: 1 }; // cs3d drags the tail (handle 1)
      return { annotationUID: 'a' };
    };
  },
}));

import TailFirstArrowAnnotateTool from './TailFirstArrowAnnotateTool';

describe('TailFirstArrowAnnotateTool', () => {
  it('drags the head (handle 0) while drawing, so the arrow points where the drag ends', () => {
    const tool = new TailFirstArrowAnnotateTool();
    expect(tool.addNewAnnotation({} as never)).toEqual({ annotationUID: 'a' });
    expect(tool.editData.handleIndex).toBe(0);
  });

  it('keeps the ArrowAnnotate tool name', () => {
    expect(TailFirstArrowAnnotateTool.toolName).toBe('ArrowAnnotate');
  });
});
