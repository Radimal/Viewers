/**
 * Radimal: no onboarding tour. Stock OHIF's basicViewerTour describes stock
 * mouse bindings, and the 3.13 "What's new" intro was retired after the
 * cutover (2026-10-28): it is marked seen in localStorage per origin, so it
 * kept showing on new hosts and after storage was cleared.
 */
export default {
  'ohif.tours': [],
};
