import { ArrowAnnotateTool } from '@cornerstonejs/tools';

/**
 * Radimal: press where the arrow starts and release where it should point. cs3d drags the tail
 * out of the head (the head sits at handle 0, where you press). This drags handle 0 instead, so
 * the head follows the mouse. Stored arrows are unchanged (head still at points[0]), so saved
 * and SR arrows draw exactly as before. Registered as 'ArrowAnnotate'.
 */
class TailFirstArrowAnnotateTool extends ArrowAnnotateTool {
  constructor(...args: ConstructorParameters<typeof ArrowAnnotateTool>) {
    super(...args);
    // addNewAnnotation is an instance property set in cs3d's constructor, not a method to override.
    const addNewAnnotation = this.addNewAnnotation;
    this.addNewAnnotation = evt => {
      const annotation = addNewAnnotation(evt);
      this.editData.handleIndex = 0;
      return annotation;
    };
  }
}

export default TailFirstArrowAnnotateTool;
